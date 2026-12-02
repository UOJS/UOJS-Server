import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { World } from '../world/world.ts';

/**
 * Who is staff on a shard: "gm" for the everyday staff commands, "admin" for
 * all of them and the web panel. Kept with the world, so it is saved and
 * backed up with it, and is each shard's own where several share their
 * accounts. Roles are given on the panel's Accounts page.
 *
 * A shard with no admin offers to make the first: its panel asks for a code
 * the server writes in its log as it starts, so only someone who can read the
 * log (who runs the server) can claim it, whoever reaches the panel first.
 */

export type StaffRole = 'gm' | 'admin';

/** Where the roles are kept, among what the world keeps. */
const STORE = '~staff';

/** Where roles are kept: with a shard's world, or in the login service's database for its own admins. */
export interface RolesKeeper {
  /** The roles kept, or undefined before any were. */
  load(): { account: string; role: StaffRole }[] | undefined;
  save(roles: { account: string; role: StaffRole }[]): void;
}

/** The roles kept with a world. */
export function worldRoles(world: World): RolesKeeper {
  return {
    load: () => {
      const kept = world.scriptData.get(STORE)?.get('roles');
      return Array.isArray(kept) ? (kept as { account: string; role: StaffRole }[]) : undefined;
    },
    save: (roles) => world.setScriptData(STORE, 'roles', roles),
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

  constructor(keeper: RolesKeeper) {
    this.keeper = keeper;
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
    return this.all().find((one) => one.account.toLowerCase() === wanted)?.role ?? '';
  }

  /** 0 a player, 1 a gm, 2 an admin. */
  levelOf(account: string): number {
    const role = this.roleOf(account);
    return role === 'admin' ? 2 : role === 'gm' ? 1 : 0;
  }

  hasAdmin(): boolean {
    return this.all().some((one) => one.role === 'admin');
  }

  /** Gives an account a role, or takes it away with an empty one. */
  set(account: string, role: StaffRole | ''): void {
    const wanted = account.toLowerCase();
    const rest = this.all().filter((one) => one.account.toLowerCase() !== wanted);
    const roles = role ? [...rest, { account, role }] : rest;
    this.keeper.save(roles);
    if (this.hasAdmin()) this.code = undefined;
    this.changed(account, role);
  }

  /** Takes in the roles a config file gave, the one time they are moved from it. Returns how many. */
  takeFromConfig(roles: Readonly<Record<string, StaffRole>>): number {
    const given = Object.entries(roles).filter(([, role]) => role === 'gm' || role === 'admin');
    this.keeper.save(given.map(([account, role]) => ({ account, role })));
    return given.length;
  }

  // ---- the first admin --------------------------------------------------------------

  /** Whether the shard waits for its first admin. */
  get waitingForAdmin(): boolean {
    return !this.hasAdmin();
  }

  /** The code that makes the first admin as it stands, or undefined once there is an admin or before one was made. */
  get currentCode(): string | undefined {
    return this.hasAdmin() ? undefined : this.code;
  }

  /** The code that makes the first admin: made anew each time it is asked for, while there is no admin. */
  newCode(): string | undefined {
    if (this.hasAdmin()) return undefined;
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
    if (!code || this.hasAdmin()) return { ok: false, exhausted: false };
    const a = Buffer.from(given.trim().toUpperCase());
    const b = Buffer.from(code);
    if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true, exhausted: false };
    if (++this.wrongCodes < CODE_TRIES) return { ok: false, exhausted: false };
    return { ok: false, exhausted: true };
  }
}
