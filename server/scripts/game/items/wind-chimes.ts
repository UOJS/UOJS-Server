import { system, type Being } from '@uojs/server/scripting';
import { WIND_CHIMES } from './se-decoration.ts';

/**
 * Wind chimes chiming, from
 * Samurai Empire on: chimes that are turned on and locked down in a house
 * (items/se-decoration.ts) play one of their three sounds (0x505 to 0x507)
 * whenever someone comes within two paces of them from further off: a player,
 * a creature, anyone but staff hidden from sight.
 *
 * Where each one last stood is kept only while chimes are near (within four
 * paces), which is enough to tell coming near from staying near.
 */
const RANGE = 2;
const CHIMES: ReadonlySet<number> = new Set(WIND_CHIMES);
/** How far off someone is watched, to know where they were when they come near. */
const WATCH = 4;

export default system(
  'wind-chimes',
  ({ engine, onArrive, onLogout, onDeath }) => {
    /** Where each being near chimes last stood, by serial. */
    const last = new Map<number, { map: number; x: number; y: number }>();
    const near = (
      a: { map: number; x: number; y: number },
      b: { map: number; x: number; y: number },
    ): boolean => a.map === b.map && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= RANGE;

    onLogout((who) => void last.delete(who.serial));
    onDeath((victim) => void last.delete(victim.serial));
    onArrive((who: Being) => {
      if (!engine.era.atLeast('se')) return;
      const chimes = engine
        .thingsNear(who, WATCH, { graphics: CHIMES })
        .filter((thing) => thing.spot !== undefined);
      const before = last.get(who.serial);
      if (chimes.length === 0) {
        if (before) last.delete(who.serial);
        return;
      }
      const now = { map: who.map, x: who.x, y: who.y };
      last.set(who.serial, now);
      // Where a step came from; one who left by magic and came back on foot comes near anew.
      const stepped =
        before !== undefined &&
        before.map === now.map &&
        Math.max(Math.abs(before.x - now.x), Math.abs(before.y - now.y)) <= 1;
      if (who.hidden && who.isStaff) return;
      for (const chime of chimes) {
        if (chime.data['turnedOn'] !== true || chime.data['lockedDown'] === undefined) continue;
        const spot = chime.spot!;
        const at = { map: chime.map ?? who.map, x: spot.x, y: spot.y };
        if (!near(now, at) || (stepped && near(before, at))) continue;
        engine.soundAt({ ...at, z: spot.z }, 0x505 + Math.floor(Math.random() * 3));
      }
    });
  },
  'Wind chimes, turned on and locked down, chime as someone comes near (Samurai Empire on).',
);
