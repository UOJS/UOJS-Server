import { item } from '@uojs/server/scripting';
import type { Quests } from '../quests/_quests.ts';

/**
 * Clocks and the spyglass.
 *
 * The game's time runs twelve times as fast as the world's: a game minute is
 * five seconds, counted from the first of September 1997, a little later on
 * each map (320 game minutes a map) and a little later towards the east (a
 * minute each sixteen tiles). A clock, used, tells the
 * time of day in words ("It's late in the morning", 1042950 to 1042957) and
 * the hour exactly (1042958). A spyglass, used, looks for the two moons: the
 * phase of Trammel and of Felucca (1008146 to 1008153), each moon going
 * through its eight phases at its own pace (ten game minutes a phase for
 * Felucca, thirty for Trammel).
 */

const GAME_MINUTE_MS = 5000;
const WORLD_START = Date.UTC(1997, 8, 1);
const CLOCKS = [0x104b, 0x104c];
const SPYGLASSES = [0x14f5, 0x14f6];

/** The game's time at a spot: hours from 0 to 23, minutes, and every game minute since the world began. */
export function gameTime(
  map: number,
  x: number,
): { hours: number; minutes: number; total: number } {
  const total =
    Math.floor((Date.now() - WORLD_START) / GAME_MINUTE_MS) + map * 320 + Math.floor(x / 16);
  return { hours: Math.floor(total / 60) % 24, minutes: total % 60, total };
}

/** A moon's phase, from 0 (waxing crescent) to 7 (new), as seen from a spot: the moon of a map, Felucca's (0) or Trammel's (1). */
export function moonPhase(moon: number, x: number): number {
  return Math.floor(gameTime(moon, x).total / (10 + moon * 20)) % 8;
}

/** The time of day in words, by the hour. */
export function timeOfDay(hours: number): number {
  if (hours >= 20) return 1042957; // It's late at night
  if (hours >= 16) return 1042956; // It's early in the evening
  if (hours >= 13) return 1042955; // It's the afternoon
  if (hours >= 12) return 1042954; // It's around noon
  if (hours >= 8) return 1042953; // It's late in the morning
  if (hours >= 4) return 1042952; // It's early in the morning
  if (hours >= 1) return 1042951; // It's the middle of the night
  return 1042950; // 'Tis the witching hour. 12 Midnight.
}

const clock = item('clock', {
  graphic: CLOCKS[0]!,
  alsoGraphics: CLOCKS.slice(1),
  everyOne: true,
  onUse(thing, by) {
    const { hours, minutes } = gameTime(by.map, by.x);
    by.tellCliloc(timeOfDay(hours), thing);
    by.tellCliloc(1042958, thing, {
      args: `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')}`,
    }); // ~1_TIME~ to be exact
  },
});

const spyglass = item('spyglass', {
  graphic: SPYGLASSES[0]!,
  alsoGraphics: SPYGLASSES.slice(1),
  everyOne: true,
  onUse(glass, by) {
    by.tellCliloc(1008155, by); // You peer into the heavens, seeking the moons...
    by.tellCliloc(1008146 + moonPhase(1, by.x), by, {
      affix: { text: 'Trammel : ', before: true },
    });
    by.tellCliloc(1008146 + moonPhase(0, by.x), by, {
      affix: { text: 'Felucca : ', before: true },
    });
    // The stars charted for a quest: the Witch's Apprentice's star chart (Spyglass.OnDoubleClick).
    by.engine
      .service<Quests>('quests')
      ?.gather(by, { what: 'stars', at: { map: by.map, x: by.x, y: by.y }, tool: glass });
  },
});

export default [clock, spyglass];
