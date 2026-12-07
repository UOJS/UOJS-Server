import {
  OWNER,
  PLAYER,
  POWERS,
  keyFromName,
  levelHas,
  levelsInOrder,
  nameProblem,
  type Follows,
  type LevelDefinition,
  type LevelView,
} from '../accounts/access-levels.ts';
import { AREAS } from '../api/access.ts';
import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Body, type Read, type StaffPrincipal } from './admin-api.ts';

/**
 * The panel's and the API's reads and actions for access levels
 * (accounts/access-levels.ts): the levels with who holds each, every
 * permission there is, and making, changing, ordering and deleting levels.
 *
 * Nobody changes a level as high as their own, or above it, nor gives a level
 * a permission they do not hold themselves; the shard's Owners and the login
 * service's admins may change every level but Player and Owner.
 */

/** A permission an access level can have, as the panel lists it. */
export interface PermissionInfo {
  key: string;
  kind: 'power' | 'read' | 'change' | 'command' | 'action';
  /** Where the panel lists it: "Powers", "Panel and API", or the system a command or action is of. */
  group: string;
  label: string;
  help: string;
  /** The old tier that has it unless a level says otherwise. */
  tier: 'gm' | 'admin';
}

/** What each area holds, for the permission list. */
const AREA_WORDS: Readonly<Record<string, string>> = {
  server: 'the server: its status, saving, restarts',
  players: 'who is online, help pages, messages',
  accounts: 'accounts and access levels',
  characters: 'characters: their skills, things and properties',
  world: 'the world: spawners, houses, the map, systems',
  items: 'items and creatures',
  content: 'content lists, definitions, scripts',
  settings: "the shard's settings",
  logs: 'the logs and the history of staff actions',
  backups: 'backups',
  events: 'the API’s events and webhooks',
};

const GM_AREA = new Set(['players', 'characters', 'world', 'items', 'content']);

/** Every permission an access level can have: the powers, the areas, and the systems' commands and actions. */
export function permissionList(ctx: ServerContext): PermissionInfo[] {
  const powers: PermissionInfo[] = POWERS.map((power) => ({
    key: power.key,
    kind: 'power',
    group: 'Powers',
    label: power.label,
    help: power.help,
    tier: 'admin',
  }));
  const areas: PermissionInfo[] = AREAS.flatMap((area) =>
    (['read', 'change'] as const).map((kind) => ({
      key: `${kind}:${area}`,
      kind,
      group: 'Panel and API',
      label: `${kind === 'read' ? 'See' : 'Change'} ${area}`,
      help: AREA_WORDS[area] ?? '',
      tier: GM_AREA.has(area) ? ('gm' as const) : ('admin' as const),
    })),
  );
  const scripted: PermissionInfo[] = ctx.scripts.permissions().map((one) => ({
    key: one.key,
    kind: one.kind,
    group: one.system,
    label: one.label,
    help: one.help,
    tier: one.tier,
  }));
  return [...powers, ...areas, ...scripted];
}

/** A level's permissions that it has, of those there are. */
function heldOf(ctx: ServerContext, level: LevelView, all: readonly PermissionInfo[]): string[] {
  return all.filter((one) => levelHas(level, one.key, ctx.roles.tierOf)).map((one) => one.key);
}

/**
 * Who is signed in, as the session read adds it: their level, what it may do (null for everything),
 * and the areas they may read (null for every one), which the pages go by.
 */
export function accessOf(
  ctx: ServerContext,
  actor: string,
  top: boolean,
): {
  role: string;
  level: { key: string; name: string; rank: number };
  permissions: string[] | null;
  areas: string[] | null;
} {
  const held = ctx.roles.levelHeld(actor);
  const all = permissionList(ctx);
  const everything = top || ctx.roles.hasAll(actor);
  // At the top without the Owner level here: a login service's admin, an Admin of every shard.
  const level =
    top && held.key !== OWNER
      ? { key: 'admin', name: 'Admin, of the login service', rank: ctx.roles.topRank }
      : { key: held.key, name: held.name, rank: held.rank };
  return {
    // The key of their level, as the role there was before levels: "gm", "admin", "owner" or the shard's own.
    role: level.key,
    level,
    permissions: everything ? null : heldOf(ctx, held, all),
    areas: everything
      ? null
      : AREAS.filter((area) => ctx.roles.may(actor, `read:${area}`)).map(String),
  };
}

export function buildLevelsApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const { roles } = ctx;

  /** The rank of whoever asks, and whether they are at the top (an Owner, a login service's admin, a key). */
  const whoAsks = (admin: string, staff?: StaffPrincipal) => {
    const rank = staff?.level ?? roles.levelOf(admin);
    const top = rank >= roles.topRank;
    const may = staff?.may ?? ((permission: string) => roles.may(admin, permission));
    return { rank, top, may };
  };

  const text = (body: Body, key: string): string =>
    typeof body[key] === 'string' ? (body[key] as string).trim() : '';

  /** A level between Player and Owner that whoever asks may change: below their own. */
  const changeable = (key: string, asker: { rank: number; top: boolean }): LevelView => {
    const level = roles.level(key);
    if (!level) throw new HttpError(404, `There is no access level "${key}".`);
    if (level.fixed)
      throw new HttpError(400, `${level.name} is always as it is: it cannot be changed.`);
    if (!asker.top && level.rank >= asker.rank)
      throw new HttpError(403, `Only those above ${level.name} may change it.`);
    return level;
  };

  /** The accounts that hold each level. */
  const holders = (): Map<string, string[]> => {
    const out = new Map<string, string[]>();
    for (const grant of roles.all()) {
      const named = ctx.accounts.get(grant.account)?.username ?? grant.account;
      out.set(grant.role, [...(out.get(grant.role) ?? []), named]);
    }
    return out;
  };

  /** What a level would be, checked: no permission that whoever asks does not hold themselves. */
  const checkGrants = (
    level: LevelDefinition,
    rank: number,
    asker: { top: boolean; may: (permission: string) => boolean },
  ): void => {
    if (asker.top) return;
    const view: LevelView = { ...level, rank, fixed: false };
    const beyond = permissionList(ctx).filter(
      (one) => levelHas(view, one.key, roles.tierOf) && !asker.may(one.key),
    );
    if (beyond.length > 0)
      throw new HttpError(
        403,
        `You can only give a level what you may do yourself, and ${beyond.length === 1 ? 'this is' : 'these are'} not yours: ${beyond
          .slice(0, 5)
          .map((one) => one.label)
          .join(', ')}${beyond.length > 5 ? `, and ${beyond.length - 5} more` : ''}.`,
      );
  };

  const reads: Record<string, Read> = {
    // The levels in order, with who holds each, and every permission there is.
    '/api/levels': (admin, _query, staff) => {
      const asker = whoAsks(admin, staff);
      const held = holders();
      const all = permissionList(ctx);
      return {
        levels: roles.levels().map((level) => ({
          ...level,
          holders: level.key === PLAYER ? [] : (held.get(level.key) ?? []),
          // What whoever asks may do with it: change it (and delete it), or give it.
          mayChange:
            !level.fixed &&
            (asker.top || level.rank < asker.rank) &&
            asker.may('power:levels.edit'),
          mayGive: (asker.top || level.rank < asker.rank) && asker.may('power:levels.give'),
          has: heldOf(ctx, level, all),
        })),
        permissions: all,
        you: { rank: asker.rank, top: asker.top },
        // A shard from before access levels, with admins but no Owner: one who may do everything claims it with the
        // code from the server's log. A shard of a login service has its admins at the top instead.
        ownerClaim:
          !ctx.loginService && roles.waitingForOwner && (asker.top || roles.hasAll(admin)),
      };
    },
  };

  const actions: Record<string, Action> = {
    // A level made (no `key`) or changed: its name, what it follows, and the permissions it turns on or off.
    '/api/levels/save': {
      // Which powers each level has is whose the shard is: a password, or a key with "protected".
      sensitive: true,
      run: (body, admin, asked) => {
        const asker = whoAsks(admin, asked?.staff);
        const name = text(body, 'name');
        const problem = nameProblem(name);
        if (problem) throw new HttpError(400, problem);
        const follows = text(body, 'follows') as Follows;
        if (follows !== 'player' && follows !== 'gm' && follows !== 'admin')
          throw new HttpError(400, 'A level follows Player, Game master or Admin.');
        const sent = body['set'];
        const set: Record<string, boolean> = {};
        if (sent !== undefined) {
          if (!sent || typeof sent !== 'object' || Array.isArray(sent))
            throw new HttpError(400, '"set" must say each permission true or false.');
          const entries = Object.entries(sent);
          if (entries.length > 5000) throw new HttpError(400, 'That is too many permissions.');
          for (const [permission, value] of entries) {
            if (typeof value !== 'boolean' || !/^[a-z]+:[A-Za-z0-9_./-]{1,80}$/.test(permission))
              throw new HttpError(400, `"${permission}" is not a permission to set true or false.`);
            set[permission] = value;
          }
        }
        const definitions = roles.definitions();
        const key = text(body, 'key');
        const clash = roles
          .levels()
          .find((one) => one.key !== key && one.name.toLowerCase() === name.toLowerCase());
        if (clash) throw new HttpError(409, `There is a level called ${clash.name} already.`);

        if (key) {
          const level = changeable(key, asker);
          const changed: LevelDefinition = { key: level.key, name, follows, set };
          checkGrants(changed, level.rank, asker);
          roles.saveLevels(definitions.map((one) => (one.key === key ? changed : one)));
          return { message: `${name} is saved.`, data: { key } };
        }

        // A new level: just above `above` if said, else just below whoever asks (below Owner for the top).
        let made = keyFromName(name);
        const taken = new Set(roles.levels().map((one) => one.key));
        for (let n = 2; taken.has(made); n++) made = `${keyFromName(name).slice(0, 20)}-${n}`;
        if (definitions.length >= 40) throw new HttpError(400, 'A shard has at most 40 levels.');
        const aboveKey = text(body, 'above');
        const above = aboveKey ? roles.level(aboveKey) : undefined;
        if (aboveKey && !above) throw new HttpError(404, `There is no access level "${aboveKey}".`);
        // Its place among the kept levels: index 0 is just above Player.
        const highest = asker.top ? definitions.length : asker.rank - 1;
        const at = above ? Math.min(above.rank, highest) : highest;
        if (at < 0)
          throw new HttpError(403, 'There is no place below your own level for a new one.');
        const fresh: LevelDefinition = { key: made, name, follows, set };
        checkGrants(fresh, at + 1, asker);
        roles.saveLevels([...definitions.slice(0, at), fresh, ...definitions.slice(at)]);
        return { message: `${name} is made.`, data: { key: made } };
      },
    },

    // A level deleted: only one nobody holds.
    '/api/levels/delete': {
      // Which powers each level has is whose the shard is: a password, or a key with "protected".
      sensitive: true,
      run: (body, admin, asked) => {
        const asker = whoAsks(admin, asked?.staff);
        const level = changeable(text(body, 'key'), asker);
        const held = holders().get(level.key) ?? [];
        if (held.length > 0)
          throw new HttpError(
            409,
            `${level.name} is held by ${held.slice(0, 5).join(', ')}${held.length > 5 ? ` and ${held.length - 5} more` : ''}: give ${held.length === 1 ? 'them' : 'each'} another level first.`,
          );
        roles.saveLevels(roles.definitions().filter((one) => one.key !== level.key));
        return `${level.name} is deleted.`;
      },
    },

    // The levels between Player and Owner in a new order, lowest first: those as high as whoever asks stay put.
    '/api/levels/order': {
      // Which powers each level has is whose the shard is: a password, or a key with "protected".
      sensitive: true,
      run: (body, admin, asked) => {
        const asker = whoAsks(admin, asked?.staff);
        const keys = body['keys'];
        const definitions = roles.definitions();
        if (
          !Array.isArray(keys) ||
          keys.length !== definitions.length ||
          keys.some((key) => typeof key !== 'string') ||
          new Set(keys).size !== keys.length ||
          !definitions.every((one) => keys.includes(one.key))
        )
          throw new HttpError(
            400,
            '"keys" must be every level between Player and Owner, each once.',
          );
        const ordered = (keys as string[]).map((key) =>
          definitions.find((one) => one.key === key)!,
        );
        if (!asker.top) {
          // Index i of the kept levels is rank i + 1: from their own rank up, nothing may move.
          for (let i = asker.rank - 1; i < definitions.length; i++)
            if (ordered[i]!.key !== definitions[i]!.key)
              throw new HttpError(403, 'You can only reorder the levels below your own.');
        }
        roles.saveLevels(ordered);
        return `The levels are now, lowest first: ${levelsInOrder(ordered)
          .map((one) => one.name)
          .join(', ')}.`;
      },
    },

    // The Owner level claimed on a shard from before access levels, with the code from the server's log.
    '/api/levels/claim-owner': {
      sensitive: true,
      run: (body, admin) => {
        if (ctx.loginService)
          throw new HttpError(409, "On a login service's shard its admins are at the top already.");
        if (!roles.waitingForOwner) throw new HttpError(409, 'This shard has an Owner already.');
        if (!roles.hasAll(admin))
          throw new HttpError(403, 'Only someone who may do everything may claim the Owner level.');
        const checked = roles.checkCode(text(body, 'code'));
        if (!checked.ok) {
          if (checked.exhausted)
            ctx.log.warn(
              `too many wrong codes for the Owner level: the code is now ${roles.newCode() ?? ''}`,
            );
          throw new HttpError(
            403,
            checked.exhausted
              ? 'Too many wrong codes: the server has written a new one in its log.'
              : "That is not the code. It is in the server's log, from when it started.",
          );
        }
        roles.set(admin, OWNER);
        return `You are the shard's Owner.`;
      },
    },
  };

  return { reads, actions };
}
