import { system } from '@uojs/server/scripting';

/**
 * Guaranteed gains. A player's skill that has gone long enough without
 * rising rises on its next use that could teach, whatever the roll: the
 * first use of a skill never yet risen, and after each rise once its wait is
 * over. The wait is set at each rise, by the skill's level and the
 * character's skill total: a minute for a beginner with few points in all,
 * up to some fifty hours for one past 115.0 with seven hundred points spent.
 *
 * The game brought this in late in Lord Blackthorn's Revenge, and had it from
 * Age of Shadows on in every shard but Siege. Here it is on by default from
 * Age of Shadows; a pre-AOS shard keeps the classic pace unless staff turn it
 * on. The server keeps each skill's time with the character, by the world's
 * own clock, so a restart does not reset it (skills.ts asks this system).
 */

/**
 * The wait in minutes after a rise, by the skill's level in steps of 5.0
 * (0.0 to 4.9, 5.0 to 9.9, and so on, the last row 115.0 and over) and the
 * skill total: under 350.0, under 700.0, and 700.0 or more.
 */
const WAITS: readonly (readonly [number, number, number])[] = [
  [1, 3, 5],
  [4, 10, 18],
  [7, 17, 30],
  [9, 24, 44],
  [12, 31, 57],
  [14, 38, 70],
  [17, 45, 84],
  [20, 52, 96],
  [23, 60, 106],
  [25, 66, 120],
  [27, 72, 138],
  [33, 90, 162],
  [55, 150, 264],
  [78, 216, 390],
  [114, 294, 540],
  [144, 384, 708],
  [180, 492, 900],
  [228, 606, 1116],
  [276, 744, 1356],
  [336, 894, 1620],
  [396, 1056, 1920],
  [468, 1242, 2280],
  [540, 1440, 2580],
  [618, 1662, 3060],
];

/** The wait in seconds after a skill has risen to `points`, with `total` points in all. */
export function guaranteedWait(points: number, total: number): number {
  const row = WAITS[Math.max(0, Math.min(WAITS.length - 1, Math.floor(points / 5)))]!;
  return row[total >= 700 ? 2 : total >= 350 ? 1 : 0] * 60;
}

export default system(
  'guaranteed-gains',
  ({ settings, provide }) => {
    const mine = settings({
      on: {
        label: 'Guaranteed skill gains',
        help: "A skill that has gone long enough without rising rises on its next use: from a minute for a beginner to about two days near the top. The game had it from Age of Shadows (and late in Lord Blackthorn's Revenge) except on Siege.",
        type: 'boolean',
        default: false,
        byEra: { aos: true },
      },
    });
    provide('guaranteed-gains', {
      on: (): boolean => mine.on,
      seconds: (points: number, total: number): number => guaranteedWait(points, total),
    });
  },
  "A player's skill that has not risen for a while rises on its next use: the wait grows with the skill and the skill total, and is kept with the character.",
);
