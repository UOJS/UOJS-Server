import type { ServerContext } from '../network/connection.ts';
import {
  MOST_UPDATE_SECONDS,
  UPDATE_REASON,
  UpdateError,
  updateRefusal,
  type SelfUpdate,
  type UpdateView,
} from '../self-update.ts';
import { RUNNING } from '../version.ts';
import { PROTECTED, UPDATE_SCOPE, scopeAllows } from '../api/access.ts';
import {
  HttpError,
  type Action,
  type ActionResult,
  type Asked,
  type Read,
  type StaffPrincipal,
} from './admin-api.ts';
import { CountdownError, timeInWords, type RestartCountdown } from './restarts.ts';

/**
 * Update now on a shard of its own (one with no login service): its Owner updates the UOJS folder
 * from the Overview's UOJS version card (self-update.ts does the work). A shard on a login service
 * says to update from the service's page, which updates the folder for every shard.
 */
export function buildUpdateApi(deps: {
  ctx: ServerContext;
  selfUpdate: SelfUpdate;
  countdown: RestartCountdown;
  /** Backs the world up, as the Backups page does: what was done, in words. */
  backup: () => Promise<string>;
  /**
   * Saves and stops the server, and ends its process to be started again on the new files; undefined
   * where it was not started in a way that allows that (the files are updated, and left to a start by hand).
   */
  exitForUpdate: (() => void) | undefined;
}): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
  view: (admin: string, staff?: StaffPrincipal, asked?: Pick<Asked, 'keyScopes'>) => UpdateView;
} {
  const { ctx, selfUpdate, countdown } = deps;
  const { config } = ctx;

  /** Whether whoever asks is at the top of the shard: its Owner, a login service's admin, a key. */
  const atTop = (admin: string, staff?: StaffPrincipal): boolean =>
    (staff?.level ?? ctx.roles.levelOf(admin)) >= ctx.roles.topRank;

  /**
   * Whether whoever asks may update UOJS, or call an update off: the Owner, a login service's admin,
   * or a key the Owner gave the "update" scope (every key ranks at the top, so that alone is not enough).
   */
  const mayUpdate = (
    admin: string,
    asked?: Pick<Asked, 'keyScopes' | 'staff'>,
    staff = asked?.staff,
  ): boolean =>
    asked?.keyScopes
      ? asked.keyScopes.includes(UPDATE_SCOPE) &&
        asked.keyScopes.includes(PROTECTED) &&
        scopeAllows(asked.keyScopes, 'server', 'write')
      : atTop(admin, staff);

  /** Players in the game now. */
  const players = (): number => [...ctx.sessions.values()].filter((conn) => conn.mobile).length;

  /** Whether the countdown this update began is gone, with the server still up: it was cancelled. */
  let begun = false;

  selfUpdate.attach({
    backup: deps.backup,
    restart: async ({ inSeconds, by }) => {
      const exit = deps.exitForUpdate;
      if (!exit) return null;
      // One under way already (the daily restart) gives way to the update's.
      if (countdown.view) countdown.cancel('the update');
      try {
        countdown.start('restart', { inSeconds, reason: UPDATE_REASON, by, act: exit });
      } catch (error) {
        if (error instanceof CountdownError) throw new Error(error.message);
        throw error;
      }
      begun = true;
      const at = countdown.view?.at ?? new Date().toISOString();
      const count = players();
      return {
        at,
        detail: `${inSeconds > 0 ? `The shard restarts in ${timeInWords(inSeconds)}` : 'The shard is restarting now'}${count === 0 ? ', with no one in the game' : count === 1 ? ', after warning the player in the game' : `, after warning the ${count} players in the game`}. It saves and stops, and has to be started again to run the new version, unless something that keeps it running starts it again.`,
      };
    },
    restartCalledOff: () => begun && !countdown.ending && countdown.view?.reason !== UPDATE_REASON,
    players,
    emit: (type, data) => ctx.world.events.emit(type, data),
    log: ctx.log,
  });

  const view = (
    admin: string,
    staff?: StaffPrincipal,
    asked?: Pick<Asked, 'keyScopes'>,
  ): UpdateView =>
    selfUpdate.view({
      why: updateRefusal({
        hosted: config.hosted,
        onService: !!config.loginService,
        allowed: config.allowPanelUpdate,
        source: RUNNING.source,
      }),
      // As the start action decides it: a key by its scopes, update and protected among them.
      mayStart: mayUpdate(admin, asked, staff),
      // A shard of its own stops, to be started again: there is nothing that does it for it.
      comesBack: false,
    });

  /** What the update refuses, as the panel and the API say it. */
  const refused = (error: unknown): never => {
    if (error instanceof UpdateError) throw new HttpError(error.status, error.message);
    throw error;
  };

  const reads: Record<string, Read> = {
    '/api/update': (admin, _query, staff, asked) => view(admin, staff, asked),
  };

  const actions: Record<string, Action> = {
    // Update now: the Owner's, with their password (or a key with the update and protected scopes).
    '/api/update/start': {
      sensitive: true,
      run: (body, admin, asked): ActionResult => {
        const shown = view(admin, asked?.staff, asked);
        if (!shown.offered) throw new HttpError(409, shown.why ?? 'UOJS cannot be updated here.');
        if (!mayUpdate(admin, asked))
          throw new HttpError(
            403,
            asked?.keyScopes
              ? `This needs a key with the "${UPDATE_SCOPE}" scope, which only the shard's Owner gives.`
              : "Only the shard's Owner may update UOJS.",
          );
        const inSeconds = body['inSeconds'] ?? 300;
        if (typeof inSeconds !== 'number' || !Number.isInteger(inSeconds))
          throw new HttpError(
            400,
            `"inSeconds" must be a whole number of seconds from 0 (now) to ${MOST_UPDATE_SECONDS}.`,
          );
        try {
          const run = selfUpdate.start({ by: admin, inSeconds });
          return {
            message:
              'Updating UOJS: it checks, backs up, updates the files and installs what is needed, then restarts after the countdown. Each step shows on the UOJS version card.',
            data: { run },
          };
        } catch (error) {
          return refused(error);
        }
      },
    },
    '/api/update/cancel': {
      run: (_body, admin, asked): ActionResult => {
        // Calling it off changes nothing, so a key needs update and server:write, not protected.
        const may = asked?.keyScopes
          ? asked.keyScopes.includes(UPDATE_SCOPE) &&
            scopeAllows(asked.keyScopes, 'server', 'write')
          : atTop(admin, asked?.staff);
        if (!may) throw new HttpError(403, "Only the shard's Owner may cancel the update.");
        try {
          const run = selfUpdate.cancel(admin);
          return { message: 'The update stops before it changes any file.', data: { run } };
        } catch (error) {
          return refused(error);
        }
      },
    },
  };

  return { reads, actions, view };
}
