import { bannedNow, type AccountRecord } from '../accounts/account-store.ts';
import { LoginServiceError } from '../login/protocol.ts';
import { LONGEST_BAN_MS, cleanReason, type Moderation } from '../accounts/moderation.ts';
import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The panel's and the API's moderation: timed bans with a reason, warnings, and each account's
 * history of what staff have done to it and the accounts it shares an address with
 * (accounts/moderation.ts). Warnings are shown to the player by the game's moderation script
 * (scripts/game/law/moderation.ts), through the service it offers.
 */

/** What the moderation script offers: a warning shown to a player, now or as they next log in. */
interface ModerationService {
  warn(serial: number, by: string, reason: string): { delivered: boolean } | { error: string };
}

/** How many steps of an account's history a character's page shows: the newest. */
export const CHARACTER_HISTORY = 30;

/** A step of an account's history as the panel and the API show it. */
export function historyView(account: AccountRecord): Record<string, unknown>[] {
  return [...(account.history ?? [])].reverse().map((entry) => ({ ...entry }));
}

/** What the account list says of a ban: who, when, why and until when; null for none (or one run out). */
export function banView(account: AccountRecord, now: number): Record<string, unknown> | null {
  if (!bannedNow(account, now)) return null;
  const ban = account.ban;
  return {
    by: ban?.by ?? null,
    at: ban?.at ?? null,
    reason: ban?.reason ?? null,
    until: ban?.until ?? null,
  };
}

export function buildModerationApi(deps: {
  ctx: ServerContext;
  /** Ends an account's panel sessions: a banned account signs out of the panel too. */
  endSessionsOf: (username: string) => void;
}): { reads: Record<string, Read>; actions: Record<string, Action> } {
  const { ctx } = deps;
  const { accounts, world } = ctx;
  const moderation = (): Moderation => {
    if (!ctx.moderation) throw new HttpError(503, 'The shard is still starting.');
    return ctx.moderation;
  };
  const named = (name: string): AccountRecord => {
    const account = name ? accounts.get(name) : undefined;
    if (!account) throw new HttpError(404, 'There is no such account.');
    return account;
  };
  const text = (body: Body, key: string): string =>
    typeof body[key] === 'string' ? (body[key] as string).trim() : '';
  const reached = async <T>(asked: Promise<T>): Promise<T> => {
    try {
      return await asked;
    } catch (error) {
      if (error instanceof LoginServiceError) throw new HttpError(error.status, error.message);
      throw error;
    }
  };
  /** Until when a ban asked for lasts: `minutes` from now, or `until` (an ISO time); undefined for good. */
  const untilAsked = (body: Body): number | undefined => {
    const now = accounts.now();
    if (body['minutes'] !== undefined && body['minutes'] !== null) {
      const minutes = body['minutes'];
      if (
        typeof minutes !== 'number' ||
        !Number.isInteger(minutes) ||
        minutes < 1 ||
        minutes * 60_000 > LONGEST_BAN_MS
      )
        throw new HttpError(
          400,
          `"minutes" is a whole number from 1 to ${LONGEST_BAN_MS / 60_000} (ten years); leave it out for a ban for good.`,
        );
      return now + minutes * 60_000;
    }
    if (body['until'] !== undefined && body['until'] !== null && body['until'] !== '') {
      const until = typeof body['until'] === 'string' ? Date.parse(body['until']) : NaN;
      if (Number.isNaN(until))
        throw new HttpError(400, '"until" is an ISO time, such as 2027-01-31T18:00:00Z.');
      if (until <= now)
        throw new HttpError(400, 'A ban ends after it is made: "until" is to come.');
      if (until - now > LONGEST_BAN_MS)
        throw new HttpError(
          400,
          'A timed ban lasts ten years at most; leave "until" out for a ban for good.',
        );
      return until;
    }
    return undefined;
  };

  const reads: Record<string, Read> = {
    '/api/accounts/history': (_admin, query) => {
      const account = named(query.get('account') ?? '');
      return {
        account: account.username,
        warnings: moderation().warnings(account),
        // Newest first.
        history: historyView(account),
      };
    },
    '/api/accounts/linked': (_admin, query) => {
      const account = named(query.get('account') ?? '');
      return { account: account.username, linked: moderation().linked(account) };
    },
  };

  const actions: Record<string, Action> = {
    '/api/accounts/ban': {
      run: async (body, admin) => {
        const account = named(text(body, 'account'));
        // Asked from the game, the one asking is named "game:<account>".
        const by = admin.replace(/^game:/, '');
        if (account.username.toLowerCase() === by.toLowerCase())
          throw new HttpError(400, 'You cannot ban the account you are signed in with.');
        const reason = cleanReason(body['reason']);
        if (body['banned'] === false) {
          const lifted = await reached(moderation().unban(account, by, reason));
          return lifted
            ? `${account.username} is no longer banned.`
            : `${account.username} was not banned.`;
        }
        const until = untilAsked(body);
        const ban = await reached(
          moderation().ban(account, {
            by,
            ...(reason ? { reason } : {}),
            ...(until !== undefined ? { until } : {}),
          }),
        );
        deps.endSessionsOf(account.username);
        return {
          message: ban.until
            ? `${account.username} is banned until ${new Date(ban.until).toUTCString()}.`
            : `${account.username} is banned.`,
          data: { until: ban.until ?? null },
        };
      },
      // Banning staff locks them out of the server as surely as changing their password: it asks for yours.
      sensitive: (body) => ctx.roles.roleOf(text(body, 'account')) !== '',
    },

    '/api/characters/warn': {
      run: (body, admin) => {
        const serial = typeof body['serial'] === 'number' ? body['serial'] : -1;
        const record = world.characters.get(serial);
        if (!record) throw new HttpError(404, 'There is no such character.');
        const reason = cleanReason(body['reason']);
        if (!reason) throw new HttpError(400, 'Say what the warning is for (`reason`).');
        const service = world.services.get('moderation') as ModerationService | undefined;
        if (!service)
          throw new HttpError(
            409,
            'Warnings are not offered: the moderation script is switched off.',
          );
        const done = service.warn(serial, admin.replace(/^game:/, ''), reason);
        if ('error' in done) throw new HttpError(400, done.error);
        return {
          message: done.delivered
            ? `${record.name} is warned.`
            : `${record.name} is warned, and will be shown it as they next log in.`,
          data: { delivered: done.delivered },
        };
      },
    },
  };
  return { reads, actions };
}
