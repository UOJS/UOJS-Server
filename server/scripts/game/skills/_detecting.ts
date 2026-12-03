import type { Being } from '@uojs/server/scripting';

/**
 * What searching for the hidden shares: whom a searcher may find at all,
 * and how one found is shown (detecting-hidden.ts, passive-detection.ts).
 */

/** Whether a searcher may find someone hidden at all: from High Seas, on Trammel's rules, a player only if fair game to them. */
export function detectable(by: Being, hidden: Being): boolean {
  if (!by.engine.era.atLeast('hs') || !hidden.isPlayer || by.isStaff) return true;
  const trammel = by.engine.maps().find((map) => map.id === hidden.map)?.trammelRules ?? false;
  if (!trammel) return true;
  return (
    hidden.criminal ||
    hidden.murderer ||
    by.quarrels.aggressors.has(hidden.serial) ||
    by.quarrels.aggressed.has(hidden.serial)
  );
}

/** One found is shown again, and told so, over their own head as well. */
export function revealed(hidden: Being): void {
  hidden.reveal();
  hidden.tellCliloc(500814); // You have been revealed!
  hidden.tellCliloc(500814, hidden);
}
