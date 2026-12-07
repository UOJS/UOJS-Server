import { system } from '@uojs/server/scripting';

/**
 * What one thing of a graphic weighs, where the game says otherwise than the
 * client's tiledata. Tiledata leaves most small things at nothing, which the
 * server counts as a stone each; the game had reagents, ingots, arrows, bolts,
 * gems, cloth and bandages at a tenth of a stone, so that a pile of a hundred
 * weighs ten. These are the numbers of the game's own item classes (ServUO's,
 * as RunUO had them before Age of Shadows) for things that pile up:
 *
 * - Bandages weigh what the cloth they are cut from weighs (Publish 11:
 *   "one bandage will weigh exactly the same as one cloth").
 * - An empty bottle is a tenth of a stone in a pile (Publish 14) until High
 *   Seas, from which it is a stone (Publish 69: "empty bottles weight 1
 *   stone"); the full potion's two stones are the server's own rule.
 * - Granite is ten stones a block before Mondain's Legacy and one from it
 *   (Publish 57).
 *
 * The rest are the same in every era. A kind of item described by hand that
 * weighs otherwise sets its own weight (`set('weight', stones)`), which comes
 * first: a rope, a pelt, a cannonball. Gold's weight is the server's.
 *
 * Offered to the server as "item-weights", which the server asks of every
 * graphic it weighs.
 */
export interface ItemWeights {
  /** What one thing of the graphic weighs in the world's era, in stones; nothing where tiledata says. */
  of(graphic: number): number | undefined;
}

const TENTH = 0.1;

/** What weighs a tenth of a stone in every era. */
const TENTHS: readonly number[] = [
  // Reagents: bat wing, black pearl, bloodmoss, daemon blood, daemon bone, fertile dirt, garlic, ginseng,
  // mandrake root, nightshade, pig iron, sulfurous ash, spiders' silk, nox crystal, grave dust, dead wood, dragon's blood.
  0x0f78,
  0x0f7a, 0x0f7b, 0x0f7d, 0x0f80, 0x0f81, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8a, 0x0f8c, 0x0f8d,
  0x0f8e, 0x0f8f, 0x0f90, 0x4077,
  // Ingots, both ways round.
  0x1bf2, 0x1bef,
  // Arrows, crossbow bolts, shafts and feathers.
  0x0f3f, 0x1bfb, 0x1bd4, 0x1bd1,
  // Cut cloth and cloth, both ways round, and bandages.
  0x1766, 0x1768, 0x1767, 0x1765, 0x0e21,
  // Gems: star sapphire, emerald, sapphire, ruby, citrine, amethyst, tourmaline, amber, diamond.
  0x0f0f, 0x0f10, 0x0f11, 0x0f13, 0x0f15, 0x0f16, 0x0f18, 0x0f25, 0x0f26,
  // Dragon scales, zoogi fungus, powder of translocation.
  0x26b4, 0x26b7, 0x26b8,
  // Raw fish steaks and raw rotworm meat.
  0x097a, 0x2db9,
  // Sand, fey wings, vile tentacles, void cores, ethereal sand.
  0x423a, 0x5726, 0x5727, 0x5728, 0xa3e8,
];

/** What weighs otherwise in every era. */
const EVERY_ERA = new Map<number, number>([
  ...TENTHS.map((graphic) => [graphic, TENTH] as const),
  [0x0ef0, 0.02], // faction silver, fifty to the stone as gold was
  [0x09eb, 1], // muffins
  [0x09ec, 1], // a jar of honey
  [0x0de1, 1], // kindling
  [0x0e73, 4], // a bola ball
]);

const EMPTY_BOTTLE = 0x0f0e;
const GRANITE = 0x1779;

export default system(
  'item-weights',
  ({ engine, provide }) => {
    function of(graphic: number): number | undefined {
      if (graphic === EMPTY_BOTTLE) return engine.era.atLeast('hs') ? undefined : TENTH;
      if (graphic === GRANITE) return engine.era.atLeast('ml') ? 1 : 10;
      return EVERY_ERA.get(graphic);
    }
    provide('item-weights', { of } satisfies ItemWeights);
  },
  'What things weigh where the game says otherwise than the client: reagents, ingots, arrows and the like at a tenth of a stone.',
);
