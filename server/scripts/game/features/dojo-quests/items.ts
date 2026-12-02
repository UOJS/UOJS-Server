import { item, type Being } from '@uojs/server/scripting';
import type { Emino } from './emino.ts';
import type { Haochi } from './haochi.ts';

/**
 * The things of the new samurai's and the new ninja's quests on Malas, from
 * Samurai Empire on (game/features/dojo-quests/haochi.ts and emino.ts). What
 * each does for its quest is the quest line's, which these hand on to.
 *
 * Haochi's Trials:
 *
 * - Daimyo Haochi's katana, which goes only into the top of the pack and
 *   stays there for as long as the quest lasts;
 * - the unseen tile in the treasure room that hands it over, stepped on;
 * - the treasure room's foot lockers of gold jewellery and gems, from which
 *   one on the fifth trial may take one thing, and nobody else anything;
 * - the candles by the altar, which burn for twenty seconds when lit,
 *   silently.
 *
 * Emino's Undertaking:
 *
 * - Daimyo Emino's katana and the note for Zoel, quest items as Haochi's
 *   katana is;
 * - the chest that holds the katana in the cave, with gold jewellery and
 *   gems of which one may be taken;
 * - the unseen barrier the magical guardians keep in the cave, which nobody
 *   passes northward but a hidden ninja;
 * - the green, blue and white teleporter tiles of the dojo, which lead into
 *   the cave when the quest says.
 */

const haochi = (who: Being): Haochi | undefined => who.engine.service<Haochi>('haochi');
const emino = (who: Being): Emino | undefined => who.engine.service<Emino>('emino');

export default [
  item('haochis katana', {
    name: "Daimyo Haochi's Katana",
    graphic: 0x13ff,
    since: 'se',
    onLook: () => ({ cliloc: 1063165 }), // Daimyo Haochi's Katana
  }),
  item('haochis katana generator', {
    name: "Haochi's katana generator",
    graphic: 0x1b7b,
    since: 'se',
    onStep: (generator, who) => haochi(who)?.stepGenerator(generator, who),
  }),
  item('haochis treasure chest', {
    name: 'a wooden footlocker',
    graphic: 0x2811,
    since: 'se',
  }),
  item('honor candle', {
    name: 'a candle',
    graphic: 0x1433,
    alsoGraphics: [0x1430],
    since: 'se',
    onUse: (candle, by) => haochi(by)?.useCandle(candle, by),
  }),
  item('eminos katana', {
    name: "Daimyo Emino's Katana",
    graphic: 0x13ff,
    since: 'se',
    onLook: () => ({ cliloc: 1063214 }), // Daimyo Emino's Katana
  }),
  item('note for zoel', {
    name: 'A Note for Zoel',
    graphic: 0x14ef,
    hue: 0x6b9,
    since: 'se',
    onLook: () => ({ cliloc: 1063186 }), // A Note for Zoel
  }),
  item('eminos katana chest', {
    name: 'a wooden chest',
    graphic: 0x0e42,
    since: 'se',
    onUse: (chest, by) => emino(by)?.useChest(chest, by),
  }),
  item('guardian barrier', {
    name: 'a guardian barrier',
    graphic: 0x3967,
    since: 'se',
  }),
  ...(['green', 'blue', 'white'] as const).map((colour) =>
    item(`${colour} ninja quest teleporter`, {
      name: 'a teleporter',
      graphic: 0x051c,
      hue: { green: 0x17e, blue: 0x2, white: 0x47e }[colour],
      since: 'se',
      onStep: (tile, who) => emino(who)?.stepTeleporter(tile, who, colour),
      onLook: () => ({ cliloc: 1026157 }), // teleporter
    }),
  ),
];
