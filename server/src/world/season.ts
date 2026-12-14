import { seasonChange } from '../network/outgoing/world.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * The season a player sees (0xBC): how the client draws the land's trees and
 * grass. Which it is is the "seasons" system's to say, through
 * world.seasonFor, or a script's for one player (`mobile.season`); this sends
 * it, and only when it has changed. Spring with neither.
 */

/** The seasons, by the client's numbers. */
export const SEASONS = ['spring', 'summer', 'autumn', 'winter', 'desolation'] as const;
export type Season = (typeof SEASONS)[number];

/** The client's number for the season someone is to see. */
export function seasonOf(world: World, mobile: Mobile): number {
  const at = mobile.season ?? world.seasonFor?.(mobile) ?? 0;
  return at >= 0 && at < SEASONS.length ? at : 0;
}

/** Tells a player's client the season, if that has changed since it was last told (or, with `force`, whether or not). One still coming in is told once they are in, by enterWorld(). */
export function checkSeason(world: World, mobile: Mobile, force = false): void {
  if (!mobile.client || (mobile.entering && !force)) return;
  const season = seasonOf(world, mobile);
  if (!force && season === mobile.lastSeason) return;
  mobile.lastSeason = season;
  mobile.client.send(seasonChange(season, true));
}
