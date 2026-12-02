import { item, type Thing } from '@uojs/server/scripting';
import type { MonsterStealing } from './monster-stealing.ts';

/**
 * The rare things a grandmaster thief may steal from monsters, from
 * Mondain's Legacy on (Publish 57, 18 December 2008), what each does the
 * monster-stealing system's (game/skills/monster-stealing.ts):
 *
 * - the seed of life (1094937), "instantly heals between 25 to 40 HP",
 *   ten minutes between; the mana draught (1094938), 25 to 40 mana the same;
 * - the gem of salvation (1094939), blessed: on its carrier's death the
 *   choice to rise, the gem spent, six hours between;
 * - the balms of strength, wisdom and swiftness (1094940 to 1094942), ten of
 *   the stat for thirty minutes; the balm of protection (1094943), half to
 *   all of the harm of the places' acid, cold and fire; the stone skin
 *   lotion (1094944), physical resistance 30, fire and cold 5 less; the life
 *   shield lotion (1094945), half to all of a life drain. One balm or lotion
 *   at a time: another "will replace the effects of the first".
 */
const stealing = (thing: Thing): MonsterStealing | undefined =>
  thing.engine.service<MonsterStealing>('monster-stealing');

const stealable = (
  key: string,
  graphic: number,
  cliloc: number,
  hue = 0,
  more: { blessed?: boolean } = {},
): ReturnType<typeof item> =>
  item(key, {
    graphic,
    ...(hue ? { hue } : {}),
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.blessed) thing.set('blessed', true);
    },
    onUse(thing, by) {
      stealing(thing)?.use(thing, by);
    },
  });

export default [
  stealable('seed of life', 0x1727, 1094937, 0x491),
  stealable('mana draught', 0x0ffb, 1094938, 0x48a),
  stealable('gem of salvation', 0x1f13, 1094939, 286, { blessed: true }),
  stealable('balm of strength', 0x0efb, 1094940),
  stealable('balm of wisdom', 0x1847, 1094941),
  stealable('balm of swiftness', 0x1848, 1094942),
  stealable('balm of protection', 0x1c18, 1094943, 0x499),
  stealable('stone skin lotion', 0x0efd, 1094944),
  stealable('life shield lotion', 0x0efc, 1094945),
];
