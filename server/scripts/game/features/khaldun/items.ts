import { item, type Being } from '@uojs/server/scripting';
import { HIDDEN_SWITCH, LEVER } from './_data.ts';
import { KHALDUN_KINDS, type Khaldun } from './index.ts';

/**
 * Khaldun's things that are used; what each does is the "khaldun" system's
 * (features/khaldun/index.ts), which places them:
 *
 * - The switch at the end of the hidden passage, seen only by whoever is near.
 * - The lever by the way in, under its stone.
 * - The pit in Khaldun's floor, placed with the decoration on each map whose
 *   Khaldun file has it: "the floor of the cavern seems to have collapsed here - a
 *   faint light is visible at the bottom of the pit".
 */

const khaldun = (by: Being): Khaldun | undefined => by.engine.service<Khaldun>('khaldun');

/**
 * Used from anywhere in view, with no clear line needed: the khaldun system says who is near enough
 * (the lever and switches within two tiles, the pit within three), and tells who is not "I can't
 * reach that.", as the game did; the lever stands behind the stone that hides it.
 */
const SEEN = 18;

const hiddenSwitch = item(KHALDUN_KINDS.hiddenSwitch, {
  name: 'a switch',
  graphic: HIDDEN_SWITCH.graphic,
  reach: SEEN,
  needsSight: false,
  onUse: (thing, by) => khaldun(by)?.useSwitch(thing, by),
});

const lever = item(KHALDUN_KINDS.lever, {
  name: 'a lever',
  graphic: LEVER.graphic,
  reach: SEEN,
  needsSight: false,
  onUse: (thing, by) => khaldun(by)?.useSwitch(thing, by),
});

// Called as the decoration names it (1016511, its `cliloc`): used from three tiles off, by the dead too.
const pit = item(KHALDUN_KINDS.pit, {
  graphic: 0x53b,
  reach: SEEN,
  needsSight: false,
  ghosts: true,
  onLook: (thing) => ({ cliloc: thing.label }),
  onUse: (thing, by) => khaldun(by)?.usePit(thing, by),
});

export default [hiddenSwitch, lever, pit];
