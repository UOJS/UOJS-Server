import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { World } from '../world/world.ts';
import {
  OWNER,
  PLAYER,
  cleanLevels,
  levelHas,
  levelsInOrder,
  seededLevels,
  type LevelDefinition,
  type LevelView,
  type TierOf,
} from './access-levels.ts';

/**
 * Who is staff on a shard, and at which access level (access-levels.ts): the
 * levels in order, with what each may do, and the level each staff account
 * holds. Kept with the world, so saved and backed up with it, and each shard's
 * own where several share their accounts. Levels are given on the panel's
 * Accounts page and made on its Access levels page. "gm" and "admin" are the
 * keys of Game master and Admin, the two roles there were before levels.
 *
 * A shard with no admin offers to make the first: its panel asks for a code
 * the server writes in its log as it starts, so only someone who can read the
 * log (who runs the server) can claim it, whoever reaches the panel first.
 */

/** The key of an access level held: "gm", "admin", "owner", or one a shard made. */
export type StaffRole = string;

/** Where the roles are kept, among what the world keeps. */
const STORE = '~staff';

/** Where roles are kept: with a shard's world, or in the login service's database for its own admins. */
export interface RolesKeeper {
  /** The roles kept, or undefined before any were. */
  load(): { account: string; role: StaffRole }[] | undefined;
  save(roles: { account: string; role: StaffRole }[]): void;
  /** The levels between Player and Owner, in order, or undefined before any were changed. */
  loadLevels?(): unknown;
  saveLevels?(levels: LevelDefinition[]): void;
}

/** The roles kept with a world. */
export function worldRoles(world: World): RolesKeeper {
  return {
    load: () => {
      const kept = world.scriptData.get(STORE)?.get('roles');
      return Array.isArray(kept) ? (kept as { account: string; role: StaffRole }[]) : undefined;
    },
    save: (roles) => world.setScriptData(STORE, 'roles', roles),
    loadLevels: () => world.scriptData.get(STORE)?.get('levels'),
    saveLevels: (levels) => world.setScriptData(STORE, 'levels', levels),
  };
}

/** Wrong codes taken before the code is changed for another. */
const CODE_TRIES = 10;

export class StaffRoles {
  private readonly keeper: RolesKeeper;
  /** The code that makes the first admin, while there is none. */
  private code: string | undefined;
  private wrongCodes = 0;
  /** Told when a role is given or taken away. */
  changed: (account: string, role: StaffRole | '') => void = () => undefined;
  /** Told when the levels or what they may do change: everyone's powers follow. */
  levelsChanged: () => void = () => undefined;
  /** The old tier a command or a script's action is a permission of, as the scripts say. */
  tierOf: TierOf = () => undefined;
  /** The levels where the keeper keeps none (the login service's admins). */
  private levelsHere: LevelDefinition[] | undefined;

  /** Whether this keeps a shard's levels, with an Owner at the top: the login service's admins have none. */
  private readonly owners: boolean;

  constructor(keeper: RolesKeeper, options: { owners?: boolean } = {}) {
    this.keeper = keeper;
    this.owners = options.owners ?? keeper.saveLevels !== undefined;
  }

  /** Every role, as given. */
  all(): { account: string; role: StaffRole }[] {
    return this.keeper.load() ?? [];
  }

  /** Whether the roles are kept here yet: before, they were in the config file. */
  get kept(): boolean {
    return this.keeper.load() !== undefined;
  }

  roleOf(account: string): StaffRole | '' {
    const wanted = account.toLowerCase();
    const role = this.all().find((one) => one.account.toLowerCase() === wanted)?.role ?? '';
    // A level since deleted, kept by an older copy: no level at all.
    return role && this.level(role) ? role : '';
  }

  // ---- the levels -----------------------------------------------------------------

  /** The levels between Player and Owner, in order. */
  definitions(): LevelDefinition[] {
    return (
      cleanLevels(this.keeper.loadLevels?.()) ??
      this.levelsHere ??
      (this.levelsHere = seededLevels())
    );
  }

  /** Every level in order, Player first and Owner last. */
  levels(): LevelView[] {
    return levelsInOrder(this.definitions());
  }

  /** A level by its key. */
  level(key: string): LevelView | undefined {
    return this.levels().find((one) => one.key === key);
  }

  /** Keeps the levels between Player and Owner, in this order. */
  saveLevels(levels: LevelDefinition[]): void {
    if (this.keeper.saveLevels) this.keeper.saveLevels(levels);
    else this.levelsHere = levels;
    this.levelsChanged();
  }

  /** The level an account holds: Player for one with none. */
  levelHeld(account: string): LevelView {
    const levels = this.levels();
    const role = this.roleOf(account);
    return levels.find((one) => one.key === role) ?? levels[0]!;
  }

  /** An account's rank: 0 a player, higher for each level up, Owner the highest. */
  levelOf(account: string): number {
    return this.levelHeld(account).rank;
  }

  /** The rank of the top level, Owner's. */
  get topRank(): number {
    return this.definitions().length + 1;
  }

  /** Whether an account's level has a permission. */
  may(account: string, permission: string): boolean {
    return levelHas(this.levelHeld(account), permission, this.tierOf);
  }

  /** Whether a level has a permission. */
  levelMay(key: string, permission: string): boolean {
    const level = this.level(key);
    return level !== undefined && levelHas(level, permission, this.tierOf);
  }

  /** Whether an account holds every permission: an Owner, or a level that follows Admin and turns nothing off. */
  hasAll(account: string): boolean {
    const level = this.levelHeld(account);
    return (
      level.follows === 'all' ||
      (level.follows === 'admin' && !Object.values(level.set).includes(false))
    );
  }

  /** Whether the shard has someone who may do everything: an Owner, or an Admin. */
  hasAdmin(): boolean {
    return this.all().some((one) => one.role === OWNER || this.hasAll(one.account));
  }

  /** Whether the shard has an Owner. */
  hasOwner(): boolean {
    return this.all().some((one) => one.role === OWNER);
  }

  /** Gives an account a role, or takes it away with an empty one. */
  set(account: string, role: StaffRole | ''): void {
    const wanted = account.toLowerCase();
    const rest = this.all().filter((one) => one.account.toLowerCase() !== wanted);
    const roles = role && role !== PLAYER ? [...rest, { account, role }] : rest;
    this.keeper.save(roles);
    if (!this.codeOpen) this.code = undefined;
    this.changed(account, role);
  }

  /** Takes in the roles a config file gave, the one time they are moved from it. Returns how many. */
  takeFromConfig(roles: Readonly<Record<string, 'gm' | 'admin'>>): number {
    const given = Object.entries(roles).filter(([, role]) => role === 'gm' || role === 'admin');
    this.keeper.save(given.map(([account, role]) => ({ account, role })));
    return given.length;
  }

  // ---- the first admin --------------------------------------------------------------

  /** Whether the shard waits for its first admin. */
  get waitingForAdmin(): boolean {
    return !this.hasAdmin();
  }

  /**
   * Whether the shard waits for its Owner: one with no Owner yet, where the
   * code from the log makes one (the first admin is the Owner; on a shard from
   * before access levels, an admin claims it).
   */
  get waitingForOwner(): boolean {
    return this.owners && !this.hasOwner();
  }

  /** Whether the code from the log is still of use. */
  private get codeOpen(): boolean {
    return this.owners ? !this.hasOwner() : !this.hasAdmin();
  }

  /** The code that makes the first admin as it stands, or undefined once there is an admin or before one was made. */
  get currentCode(): string | undefined {
    return this.codeOpen ? this.code : undefined;
  }

  /** The code that makes the first admin (the Owner): made anew each time it is asked for, while there is none. */
  newCode(): string | undefined {
    if (!this.codeOpen) return undefined;
    // Easy to read and type: no 0, O, 1, I or L.
    const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(12);
    const code = [...bytes].map((byte) => letters[byte % letters.length]).join('');
    this.code = `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;
    this.wrongCodes = 0;
    return this.code;
  }

  /**
   * Whether a code given for the first admin is the one. After too many wrong,
   * the code is changed: `exhausted` says so, and the caller writes the new
   * one in the log.
   */
  checkCode(given: string): { ok: boolean; exhausted: boolean } {
    const code = this.code;
    if (!code || !this.codeOpen) return { ok: false, exhausted: false };
    const a = Buffer.from(given.trim().toUpperCase());
    const b = Buffer.from(code);
    if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true, exhausted: false };
    if (++this.wrongCodes < CODE_TRIES) return { ok: false, exhausted: false };
    return { ok: false, exhausted: true };
  }
}
