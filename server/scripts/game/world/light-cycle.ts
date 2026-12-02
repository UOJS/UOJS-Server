import { system, type Being, type Spot } from '@uojs/server/scripting';
import { gameTime } from '../items/clocks.ts';

/**
 * Day and night, and the dark of dungeons, in every era.
 *
 * The world's light follows the game's clock (game/items/clocks.ts: a game
 * minute is five seconds, a little later on each map and towards the east):
 * night (level 12) from midnight to four, growing light until six, full day
 * (0) until ten at night, and darkening again to midnight. The original
 * game is said to have had full night until four and full day from then;
 * the gradual dawn and dusk are kept here.
 *
 * Over that, the place: a dungeon is dark (26) at every hour; the jail is
 * dim (9; game/law/jail.ts); a room of Doom's Gauntlet, while Doom is raised, is 12;
 * and a running champion spawn darkens as it rises, to at least one more
 * than its level (one in a dungeon stays as dark as the dungeon).
 *
 * Someone's own sight in the dark is the Night Sight spell's (game/magic/magic.ts), or
 * that of something worn that gives night sight (from Age of Shadows, level
 * 21); lights themselves (lanterns, lamp posts, braziers, torches held) are
 * lit by the client by their look.
 *
 * Each player is told the light when they come into the world, whenever they
 * arrive somewhere it is different, and every game minute as the hour turns,
 * only when it has changed. Staff may hold the world at one level with
 * "[globallight <level>", and let it go with "[globallight"; that is not
 * kept over a restart.
 *
 * Offered as "light-cycle": the levels for someone (which the server asks).
 */

export const DAY = 0;
export const NIGHT = 12;
export const DUNGEON = 26;
export const JAIL = 9;
export const GAUNTLET = 12;

/** The world's light at an hour of the game's day. */
export function cycleLevel(hours: number, minutes: number): number {
  if (hours < 4) return NIGHT;
  if (hours < 6) return NIGHT + Math.trunc((((hours - 4) * 60 + minutes) * (DAY - NIGHT)) / 120);
  if (hours < 22) return DAY;
  return DAY + Math.trunc((((hours - 22) * 60 + minutes) * (NIGHT - DAY)) / 120);
}

export interface LightCycle {
  /** How light it is for someone (the world's light where they are) and their own sight, given what the server would have them be. */
  levels(
    who: Being,
    base: { global: number; personal: number },
  ): { global: number; personal: number };
  /** The world's light at a spot, at this hour. */
  levelAt(at: Spot): number;
  /** The world's light at an hour and minute of the game's day, before the place has its say. */
  cycleLevel(hours: number, minutes: number): number;
}

export default system(
  'light-cycle',
  ({ engine, shard, use, provide, every, onArrive, command }) => {
    /** A level staff hold the world at. */
    let held: number | undefined;

    function levelAt(at: Spot): number {
      const map = at.map ?? 0;
      if (use<{ inJail(at: Spot): boolean }>('jail')?.inJail(at)) return JAIL;
      if (use<{ inGauntletRoom(at: Spot): boolean }>('doom')?.inGauntletRoom(at)) return GAUNTLET;
      const { hours, minutes } = gameTime(map, at.x);
      // A dungeon is dark whatever the hour; a champion spawn in one never makes it lighter.
      const base =
        engine.placeAt(at)?.kind === 'dungeon' ? DUNGEON : (held ?? cycleLevel(hours, minutes));
      const champion = use<{ levelAt(at: Spot): number | undefined }>('champion-spawns')?.levelAt(
        at,
      );
      return champion !== undefined ? Math.max(base, 1 + champion) : base;
    }

    const levels = (
      who: Being,
      base: { global: number; personal: number },
    ): { global: number; personal: number } => ({ global: levelAt(who), personal: base.personal });

    // As the hour turns, everyone's light; on arriving somewhere, theirs.
    every(5, () => {
      for (const who of shard.players()) who.checkLight();
    });
    onArrive((who) => {
      if (who.isPlayer) who.checkLight();
    });

    command('globallight', {
      access: 'gm',
      usage: 'globallight [level]',
      help: 'holds the light of the world at a level (0 day, 12 night, 26 dungeon dark); with nothing after it, lets the hours have it again',
      run(by: Being, args) {
        const level = args[0] === undefined ? undefined : Number(args[0]);
        if (level !== undefined && !(Number.isInteger(level) && level >= 0 && level <= 30))
          return by.tell('Usage: [globallight [level from 0 to 30]');
        held = level;
        for (const who of shard.players()) who.checkLight();
        by.tell(
          level === undefined
            ? 'Global light level override has been cleared.'
            : `Global light level override has been changed to ${level}.`,
        );
      },
    });

    provide('light-cycle', { levels, levelAt, cycleLevel } satisfies LightCycle);
  },
  'Day and night by the game clock, dark dungeons, the dim jail and the Night Sight of spells and things worn.',
);
