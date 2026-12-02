import { creature, type Being } from '@uojs/server/scripting';
import { TOOLS, TOOL_PRICE } from './_data.ts';
import type { TreasuresOfKhaldun } from './index.ts';
import { LAYER, MEN, WOMEN } from '../../people/_people.ts';
import { townsperson, ware } from '../../people/_townsperson.ts';

/**
 * The people of the camp before Khaldun, of the Treasures of Khaldun
 * (Endless Journey, Publish 101; game/features/treasures-of-khaldun/index.ts places
 * them). None can be hurt, none fights, and none takes a step.
 *
 * - The Researcher, "Artifacts of the Cult Trader" (1158678), "the
 *   Researcher": a man of a random name in a fancy shirt of 1255, a jin baori
 *   of 2722, a kilt of 2012, long pants of 1775, thigh boots of 1908 and a
 *   necklace, his hair 0x2047 of 0x46d. His menu takes the artifacts, gives
 *   rewards for them, tithes and locks karma, and he raises any ghost who
 *   comes near; double-clicked, he shows his rewards. While the event runs.
 * - The Lead Investigator: a man or a woman in a shirt of 1354, a doublet of
 *   1504, a kilt of 1351, long pants of 1743, shoes and gold rings,
 *   bracelets, necklaces and earrings. Double-clicked by a detective within
 *   three tiles, tells what is known (1158700). While the event runs.
 * - Krett the Tinker, who alone makes the tools that harvest Caddellite
 *   ("save for those made by Krett the Tinker over there"): a smith's hammer,
 *   long pants of a blue, a shirt, a full apron and thigh boots; he sells
 *   the Caddellite pickaxe, hatchet and fishing pole, 500 gold each. While the
 *   event runs.
 * - The camp's guards, men and women in plate with halberds, at their posts
 *   from Endless Journey: one stops whoever comes to the fence without the
 *   RBG Detective Branch's credential.
 */

const khaldun = (by: Being): TreasuresOfKhaldun | undefined =>
  by.engine.service<TreasuresOfKhaldun>('treasures-of-khaldun');
const standStill = {
  onSpawn(self: { data: Record<string, unknown> }) {
    self.data['cantWalk'] = true;
  },
};

const researcher = creature(
  'khaldun researcher',
  townsperson('the Researcher', 1255, {
    givenNames: MEN,
    bodies: [400],
    since: 'ej',
    healer: true,
    wears: [
      [0x1efd, LAYER.shirt, 1255], // fancy shirt
      [0x27a1, LAYER.middleTorso, 2722], // jin baori
      [0x1537, LAYER.outerLegs, 2012], // kilt
      [0x1539, LAYER.pants, 1775], // long pants
      [0x1711, LAYER.shoes, 1908], // thigh boots
      [0x1085, LAYER.neck, 0], // necklace
      [0x2047, LAYER.hair, 0x46d], // hair
    ],
    ...standStill,
    onThink(self) {
      self.engine.offerLife(self);
    },
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) khaldun(by)?.showRewards(self, by);
    },
  }),
);

const investigator = creature(
  'khaldun lead investigator',
  townsperson('the Lead Investigator', 1354, {
    givenNames: [...MEN, ...WOMEN],
    since: 'ej',
    wears: [
      [0x1517, LAYER.shirt, 1354], // shirt
      [0x1f7b, LAYER.middleTorso, 1504], // doublet
      [0x1537, LAYER.outerLegs, 1351], // kilt
      [0x1539, LAYER.pants, 1743], // long pants
      [0x108a, 8, 0], // gold ring
      [0x1086, 14, 0], // gold bracelet
      [0x170f, LAYER.shoes, 0], // shoes
      [0x1088, LAYER.neck, 0], // gold necklace
      [0x1087, 18, 0], // gold earrings
    ],
    ...standStill,
    onUse(self, by) {
      khaldun(by)?.investigate(self, by);
    },
  }),
);

const tinker = creature(
  'krett the tinker',
  townsperson('the Tinker', 0, {
    name: 'Krett the Tinker',
    givenNames: [],
    bodies: [400],
    since: 'ej',
    wears: [
      [0x13e3, LAYER.oneHanded, 0], // smith's hammer
      [0x1539, LAYER.pants, 1302], // long pants
      [0x1517, LAYER.shirt, 0], // shirt
      [0x153d, LAYER.middleTorso, 0], // full apron
      [0x1711, LAYER.shoes, 0], // thigh boots
    ],
    sells: TOOLS.map((tool) => ware(tool, TOOL_PRICE)),
    ...standStill,
  }),
);

const guard = creature(
  'khaldun camp guard',
  townsperson('the Guard', 0, {
    givenNames: [...MEN, ...WOMEN],
    since: 'ej',
    wears: [
      [0x1415, LAYER.innerTorso, 0], // plate tunic
      [0x1411, LAYER.pants, 0], // plate legs
      [0x1413, LAYER.neck, 0], // plate gorget
      [0x1414, LAYER.gloves, 0], // plate gloves
      [0x143e, LAYER.twoHanded, 0], // halberd
      [0x1410, LAYER.arms, 0], // plate arms
    ],
    ...standStill,
  }),
);

export default [researcher, investigator, tinker, guard];
