import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The Valley of Eodon's things, from Time of Legends (Publish 90, 8 October
 * 2015; what the Valley does with them is game/features/valley-of-eodon/index.ts):
 *
 * - Tiger pelts (1123908, orange, 243), carved from wild tigers, and the
 *   white (1156201) and black (1156200) of the white and black tigers: "The
 *   weight of the tiger pelt has been changed from 10 to 2 stones" (two
 *   here; the reference server has one). A tailor's tiger pelt armour takes
 *   the orange (the trade's own recipes, 570 to 577): "Tiger pelt armor
 *   crafted from orange tiger pelts will no longer be hued orange".
 * - Dragon turtle scutes (1123910), carved from the Dragon Turtle and its
 *   hatchling: what the dragon turtle hide armour is made of (Publish 91's
 *   recipes, 580 to 584).
 * - The gold foil sheet (1124032, 1281), which a vicious macaw carries one
 *   time in four: "Chocolate nutcrackers require a foil sheet to craft, an
 *   ingredient found in the Valley of Eodon" (Publish 91).
 * - The Dragon Turtle egg, the Dragon Turtle's own artifact (1156238): grown
 *   in an incubator as a chicken lizard egg is, and a dragon turtle
 *   hatchling hatched from it (game/features/battle-chickens/index.ts, 1156239).
 * - A macaw nest's foil sheet, which lies on each of the nests in the trees
 *   above the Valley and cannot be taken: whoever reaches for it may have the
 *   nest's macaws fly at them.
 * - The infernus's fire, which scorches whoever is in it.
 */

const pile = (cliloc: number, weight: number) => (thing: Thing) => {
  thing.set('cliloc', cliloc);
  thing.set('weight', weight);
};

const tigerPelt = item('tiger pelt', {
  graphic: 0x9bcc,
  alsoGraphics: [0x9bcd],
  hue: 243,
  since: 'tol',
  onCreate: pile(1123908, 2), // tiger pelt
});
const whiteTigerPelt = item('white tiger pelt', {
  graphic: 0x9bcc,
  alsoGraphics: [0x9bcd],
  since: 'tol',
  onCreate: pile(1156201, 2), // white tiger pelt
});
const blackTigerPelt = item('black tiger pelt', {
  graphic: 0x9bcc,
  alsoGraphics: [0x9bcd],
  hue: 1175,
  since: 'tol',
  onCreate: pile(1156200, 2), // black tiger pelt
});
const scute = item('dragon turtle scute', {
  graphic: 0x9bce,
  since: 'tol',
  onCreate: pile(1123910, 1), // dragon turtle scute
});
const goldFoil = item('gold foil', {
  graphic: 0x9c48,
  hue: 1281,
  since: 'tol',
  onCreate: pile(1124032, 2), // foil sheet
});

interface BattleChickens {
  useEgg(egg: Thing, by: Being): void;
}
const egg = item('dragon turtle egg', {
  graphic: 0x41bd,
  alsoGraphics: [0x41be, 0x41bf],
  since: 'tol',
  onCreate(thing) {
    thing.set('cliloc', 1112462); // a moist chicken lizard egg
    thing.set('weight', 1);
  },
  onUse: (thing, by) => thing.engine.service<BattleChickens>('battle-chickens')?.useEgg(thing, by),
  tooltip: () => [{ cliloc: 1156238 }], // Dragon Turtle
});

interface Eodon {
  scorch(fire: Thing, who: Being): void;
}
const eodon = (thing: Thing): Eodon | undefined => thing.engine.service<Eodon>('eodon');

/** A macaw nest's foil sheet, which the eodon system lays on each nest. */
const nestFoil = item('macaw nest foil', {
  graphic: 0x9c48,
  hue: 1281,
  since: 'tol',
  onCreate(thing) {
    thing.set('cliloc', 1124032); // foil sheet
  },
  // It is never taken, and lies in its nest for good.
  onDecay: () => false,
});
// It burns out in under a minute, by a clock that is not kept: it is never saved, so none is left burning by a restart.
const fire = item('infernus fire', {
  graphic: 0x19ab,
  since: 'tol',
  passing: true,
  onStep: (thing, who) => eodon(thing)?.scorch(thing, who),
});

export default [tigerPelt, whiteTigerPelt, blackTigerPelt, scute, goldFoil, egg, nestFoil, fire];
