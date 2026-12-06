import { POWERS, POWER_OF_PATH, POWER_OF_READ } from '../accounts/access-levels.ts';
import { CATALOG } from '../api/catalog.ts';

/**
 * Who may use which of the panel's and the API's reads and actions, by the
 * permissions of their access level (accounts/access-levels.ts): a read needs
 * its area's read permission, an action its area's change permission, and
 * what decides who controls the shard a power besides. What the catalogue does
 * not list is the server's own business: it needs the server area.
 */

/** What anyone signed in may read: who they are, and what the pages need to draw at all. */
export const ALWAYS: readonly string[] = ['/api/session', '/api/status'];

/** Asks whether the one asking has a permission. */
export type May = (permission: string) => boolean;

/** The permissions a read or an action needs, all of them. */
export function permissionsFor(path: string, kind: 'read' | 'action'): string[] {
  if (ALWAYS.includes(path)) return [];
  const area = CATALOG[path]?.area ?? 'server';
  const power = kind === 'read' ? POWER_OF_READ[path] : POWER_OF_PATH[path];
  return [`${kind === 'read' ? 'read' : 'change'}:${area}`, ...(power ? [power] : [])];
}

/** Whether the one asking may use a read or an action. */
export function mayUse(may: May, path: string, kind: 'read' | 'action'): boolean {
  return permissionsFor(path, kind).every(may);
}

/** Whoever may do everything: an Owner, a login service's admin, a key. */
export const MAY_ALL: May = () => true;

/**
 * Why the one asking may not use a read or an action, or undefined when they may: `hidden` where
 * their level does not reach its area at all (answered as if it were not there), else the power
 * it needs, in words.
 */
export function refusal(
  may: May,
  path: string,
  kind: 'read' | 'action',
): { hidden: true } | { hidden: false; message: string } | undefined {
  const [area, ...powers] = permissionsFor(path, kind);
  if (area === undefined) return undefined;
  if (!may(area)) return { hidden: true };
  const missing = powers.find((power) => !may(power));
  if (!missing) return undefined;
  const label = POWERS.find((power) => power.key === missing)?.label ?? missing;
  return { hidden: false, message: `Your access level may not do that: it needs “${label}”.` };
}
