import { item } from '@uojs/server/scripting';
import { BEDROLL, CAMPFIRE, type Camping } from './camping.ts';

/**
 * Kindling, the campfire it is lit into, and a bedroll. What each does is
 * the camping system's (game/skills/camping.ts). A campfire is never saved:
 * it does not outlast a restart.
 */
const camping = (engine: {
  service<T extends object>(name: string): T | undefined;
}): Camping | undefined => engine.service<Camping>('camping');

export default [
  item('kindling', {
    graphic: 0x0de1,
    everyOne: true,
    onUse(kindling, by) {
      camping(by.engine)?.light(by, kindling);
    },
  }),
  item('campfire', {
    name: 'a campfire',
    graphic: CAMPFIRE.burning,
    alsoGraphics: [CAMPFIRE.dying, CAMPFIRE.out],
    passing: true,
  }),
  item('bedroll', {
    graphic: BEDROLL.rolled,
    alsoGraphics: [0x0a58, 0x0a59, BEDROLL.northSouth, BEDROLL.eastWest],
    everyOne: true,
    onUse(bedroll, by) {
      camping(by.engine)?.useBedroll(by, bedroll);
    },
  }),
];
