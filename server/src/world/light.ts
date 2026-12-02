import { globalLight, personalLight } from '../network/outgoing/world.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * How light it is for a player, as their client is told (0x4F, the world's
 * light, and 0x4E, their own): 0 is full day and higher is darker, to about
 * 30. What the levels are (the hour, a dungeon's dark) is the "light-cycle"
 * system's to say, through world.lightLevels; this sends them, and only when
 * they have changed, as ServUO's PlayerMobile.CheckLightLevels does.
 */

/** Their own sight in the dark, before any system's say: a spell's, or, worn, a thing's (ServUO's 21, unless a spell gives more). */
export const basePersonalLight = (mobile: Mobile): number =>
  mobile.nightSightWorn && mobile.lightLevel < 21 ? 21 : mobile.lightLevel;

/** Tells a player's client how light it is for them, if that has changed since it was last told (or, with `force`, whether or not). */
export function checkLight(world: World, mobile: Mobile, force = false): void {
  if (!mobile.client) return;
  const { global, personal } = world.lightLevels?.(mobile) ?? {
    global: 0,
    personal: basePersonalLight(mobile),
  };
  if (!force && global === mobile.lastGlobalLight && personal === mobile.lastPersonalLight) return;
  mobile.lastGlobalLight = global;
  mobile.lastPersonalLight = personal;
  mobile.client.send(globalLight(global));
  mobile.client.send(personalLight(mobile, personal));
}
