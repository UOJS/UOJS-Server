import { StaffRoles, type StaffRole } from '../../src/accounts/staff-roles.ts';
import type { LevelDefinition } from '../../src/accounts/access-levels.ts';

/**
 * Real access levels for a test, kept in memory: `grants` gives each account
 * its level's key ("gm", "admin", "owner", "counselor", "seer"). `tierOf`
 * says which old tier the scripts' commands and actions belong to, where the
 * test has scripts loaded (`scripts.permissionTier`).
 */
export function testRoles(
  grants: Readonly<Record<string, StaffRole>> = {},
  tierOf?: (permission: string) => 'gm' | 'admin' | undefined,
  /** The level of every account not in `grants`: "admin" where a test asks as whoever, as an admin. */
  everyone?: StaffRole,
): StaffRoles {
  let roles = Object.entries(grants).map(([account, role]) => ({ account, role }));
  let levels: LevelDefinition[] | undefined;
  const made = new StaffRoles(
    {
      load: () => roles,
      save: (kept) => void (roles = kept),
      loadLevels: () => levels,
      saveLevels: (kept) => void (levels = kept),
    },
    { owners: true },
  );
  if (tierOf) made.tierOf = tierOf;
  if (everyone) {
    const own = made.roleOf.bind(made);
    made.roleOf = (account) => own(account) || everyone;
  }
  return made;
}
