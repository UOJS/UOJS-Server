/**
 * A shard's access levels: the ranks staff hold, in order, each with what it
 * may do. Player is the bottom and Owner the top, and both are fixed; the rest
 * are the shard's own to make, rename, reorder, delete and set permissions on.
 *
 * A level says which of the two old tiers it **follows** for anything it does
 * not set itself: "player" (nothing), "gm" (what a game master always could) or
 * "admin" (everything). Its own **set** turns single permissions on or off over
 * that. So a command a script adds later is a game master's on every level that
 * follows "gm", unless a level says otherwise.
 *
 * A permission is a word with its kind in front:
 * - `power:<name>`: one of the named powers (POWERS);
 * - `read:<area>` and `change:<area>`: the panel's and the API's reads and
 *   actions of an area (the catalogue's areas);
 * - `command:<name>`: a "[" command in the game;
 * - `action:<system>/<name>`: an action a script offers the panel.
 *
 * Ranks are positions in the order: Player is 0, and a level above another
 * outranks it. Staff act only on those of lower rank, give only lower levels,
 * and change only lower levels, granting only what they hold themselves.
 */

export type Follows = 'player' | 'gm' | 'admin';

/** A level as kept: the fixed Player and Owner are not, being always the same. */
export interface LevelDefinition {
  key: string;
  name: string;
  follows: Follows;
  /** Permissions turned on (true) or off (false) over what it follows. */
  set: Record<string, boolean>;
}

export const PLAYER = 'player';
export const OWNER = 'owner';

/** The named powers: what decides who controls the shard, each on its own. */
export const POWERS: readonly { key: string; label: string; help: string }[] = [
  {
    key: 'power:levels.give',
    label: 'Give access levels',
    help: 'Give accounts a level below their own, or take it away.',
  },
  {
    key: 'power:levels.edit',
    label: 'Make and change access levels',
    help: 'Make, rename, reorder and delete the levels below their own, and set their permissions.',
  },
  {
    key: 'power:server.restart',
    label: 'Restart or shut down the shard',
    help: 'Restart the shard, or shut it down, now or after a countdown; and cancel a countdown.',
  },
  {
    key: 'power:era.change',
    label: 'Move the world to another era',
    help: 'Move the world forward to a later era.',
  },
  {
    key: 'power:backups.restore',
    label: 'Start the world from a backup',
    help: 'Start the world from a backup at the next restart.',
  },
  {
    key: 'power:scripts.manage',
    label: 'Manage scripts',
    help: 'Switch scripts on and off, change their settings and reload them.',
  },
  {
    key: 'power:content.manage',
    label: 'Manage content and definitions',
    help: 'Reload the content, and save or delete definitions.',
  },
  {
    key: 'power:characters.delete',
    label: 'Delete and remake characters',
    help: 'Delete a character, or bring a deleted one back.',
  },
  {
    key: 'power:accounts.delete',
    label: 'Delete accounts',
    help: 'Delete an account with its characters.',
  },
  {
    key: 'power:performance.manage',
    label: 'Manage performance recording',
    help: 'Record what the server spends its time on, and change how.',
  },
  {
    key: 'power:windows.art',
    label: "Look at the client's windows",
    help: "The Windows page, drawn from the client's art.",
  },
  {
    key: 'power:api.keys',
    label: "Manage the API's keys",
    help: "Make and revoke the keys other programs reach the shard's API with.",
  },
];

/** The actions that need a power besides their area's change permission. */
export const POWER_OF_PATH: Readonly<Record<string, string>> = {
  '/api/accounts/role': 'power:levels.give',
  '/api/levels/save': 'power:levels.edit',
  '/api/levels/delete': 'power:levels.edit',
  '/api/levels/order': 'power:levels.edit',
  '/api/server/restart': 'power:server.restart',
  '/api/server/shutdown': 'power:server.restart',
  '/api/server/restart/cancel': 'power:server.restart',
  '/api/era/change': 'power:era.change',
  '/api/backups/restore': 'power:backups.restore',
  '/api/scripts/reload': 'power:scripts.manage',
  '/api/scripts/packages/connect': 'power:scripts.manage',
  '/api/scripts/packages/cancel': 'power:scripts.manage',
  '/api/scripts/packages/disconnect': 'power:scripts.manage',
  '/api/scripts/packages/add': 'power:scripts.manage',
  '/api/scripts/packages/remove': 'power:scripts.manage',
  '/api/scripts/packages/sync': 'power:scripts.manage',
  '/api/scripts/packages/update': 'power:scripts.manage',
  '/api/scripts/packages/adopt': 'power:scripts.manage',
  '/api/scripts/setting': 'power:scripts.manage',
  '/api/scripts/switch': 'power:scripts.manage',
  '/api/content/reload': 'power:content.manage',
  '/api/definitions/save': 'power:content.manage',
  '/api/definitions/delete': 'power:content.manage',
  '/api/characters/delete': 'power:characters.delete',
  '/api/characters/recreate': 'power:characters.delete',
  '/api/accounts/delete': 'power:accounts.delete',
  '/api/performance/record': 'power:performance.manage',
  '/api/performance/settings': 'power:performance.manage',
  '/api/windows/show': 'power:windows.art',
  '/api/keys/create': 'power:api.keys',
  '/api/keys/revoke': 'power:api.keys',
};

/** The reads that need a power besides their area's read permission. */
export const POWER_OF_READ: Readonly<Record<string, string>> = {
  '/api/art': 'power:windows.art',
  '/api/windows': 'power:windows.art',
  '/api/windows/preview': 'power:windows.art',
  '/api/windows/checks': 'power:windows.art',
  '/api/keys': 'power:api.keys',
};

/** The areas a game master always had: looking after players and the world. */
export const GM_AREAS: readonly string[] = ['players', 'characters', 'world', 'items', 'content'];

/**
 * The lowest of the old tiers that has a permission without saying so: "gm" or
 * "admin". Given what the permissions are (commands and actions by what their
 * scripts say), so a level can be worked out.
 */
export type TierOf = (permission: string) => 'gm' | 'admin' | undefined;

/** The tier of the permissions the server knows by itself: the powers and the areas. */
export function builtInTier(permission: string): 'gm' | 'admin' | undefined {
  if (permission.startsWith('power:')) return 'admin';
  const [kind, area] = permission.split(':');
  if ((kind === 'read' || kind === 'change') && area)
    return GM_AREAS.includes(area) ? 'gm' : 'admin';
  return undefined;
}

/** Whether a level that follows `follows` has a permission it does not set itself. */
export function byDefault(follows: Follows, tier: 'gm' | 'admin' | undefined): boolean {
  if (follows === 'admin') return true;
  if (follows === 'player') return false;
  return tier === 'gm';
}

/** The levels a shard starts with, between Player and Owner. Game master and Admin are the old roles. */
export function seededLevels(): LevelDefinition[] {
  const on = (...keys: string[]): Record<string, boolean> =>
    Object.fromEntries(keys.map((key) => [key, true]));
  return [
    {
      key: 'counselor',
      name: 'Counselor',
      follows: 'player',
      // Answering pages and keeping the peace: looking at players, going to them, and talking to them.
      set: on(
        'read:players',
        'read:characters',
        'change:players',
        ...[
          'where',
          'who',
          'go',
          'places',
          'tele',
          'pages',
          'stuck',
          'jail',
          'warn',
          'history',
          'note',
          'speechlog',
          'pagingsquelch',
          'profile',
          'sm',
        ].map((command) => `command:${command}`),
      ),
    },
    { key: 'gm', name: 'Game master', follows: 'gm', set: {} },
    {
      key: 'seer',
      name: 'Seer',
      follows: 'gm',
      // A game master who also builds: houses and multis placed, copied and filled.
      set: on(
        'command:house',
        'command:demolish',
        'command:placemulti',
        'command:exportmulti',
        'command:checkfillables',
      ),
    },
    { key: 'admin', name: 'Admin', follows: 'admin', set: {} },
  ];
}

/** A level's key made from its name: lower case, words joined by dashes. */
export function keyFromName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
}

/** What is wrong with a level's name, if anything. */
export function nameProblem(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the level a name.';
  if (trimmed.length > 32) return 'A level’s name is at most 32 characters.';
  if (!keyFromName(trimmed)) return 'A level’s name needs a letter or a digit.';
  return undefined;
}

/** A level as the panel and the API show it. */
export interface LevelView {
  key: string;
  name: string;
  rank: number;
  /** Player and Owner: always as they are. */
  fixed: boolean;
  follows: Follows | 'all';
  set: Record<string, boolean>;
}

/** Every level in order, Player first and Owner last, with ranks. */
export function levelsInOrder(kept: readonly LevelDefinition[]): LevelView[] {
  return [
    { key: PLAYER, name: 'Player', follows: 'player' as const, set: {}, fixed: true },
    ...kept.map((level) => ({ ...level, set: { ...level.set }, fixed: false })),
    { key: OWNER, name: 'Owner', follows: 'all' as const, set: {}, fixed: true },
  ].map((level, rank) => ({ ...level, rank }));
}

/** Whether a level has a permission: Owner every one, Player none, the rest as they follow and set. */
export function levelHas(level: LevelView, permission: string, tierOf: TierOf): boolean {
  if (level.follows === 'all') return true;
  if (level.key === PLAYER) return false;
  const own = level.set[permission];
  if (own !== undefined) return own;
  return byDefault(level.follows, tierOf(permission) ?? builtInTier(permission));
}

/** Kept levels read back, with anything that does not make sense left out. */
export function cleanLevels(kept: unknown): LevelDefinition[] | undefined {
  if (!Array.isArray(kept)) return undefined;
  const seen = new Set<string>([PLAYER, OWNER]);
  const out: LevelDefinition[] = [];
  for (const one of kept) {
    if (!one || typeof one !== 'object') continue;
    const { key, name, follows, set } = one as Partial<LevelDefinition>;
    if (typeof key !== 'string' || !key || seen.has(key) || typeof name !== 'string') continue;
    if (follows !== 'player' && follows !== 'gm' && follows !== 'admin') continue;
    seen.add(key);
    const own: Record<string, boolean> = {};
    if (set && typeof set === 'object')
      for (const [permission, value] of Object.entries(set))
        if (typeof value === 'boolean') own[permission] = value;
    out.push({ key, name, follows, set: own });
  }
  return out;
}
