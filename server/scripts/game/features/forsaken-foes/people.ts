import { creature, type Being } from '@uojs/server/scripting';
import type { ForsakenFoes } from './index.ts';
import { LAYER, MEN } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of Endless Journey's Forsaken Foes (Publish 106;
 * game/features/forsaken-foes/index.ts places them). Neither can be hurt, fights,
 * nor takes a step.
 *
 * - The Fellowship Adept, "the Fellowship Adept" at the Fellowship Hall in
 *   East Britain, while the event runs: a man of a random name in a kamishimo,
 *   sandals and a gold ring, his hair 0x2044 and beard 0x203F of 1644 (as the
 *   reference servers dress him). "Fellowship Shop" (1159182) on his tooltip;
 *   his menu's "Browse the Fellowship Shop" (1159181), or a double-click,
 *   shows what Fellowship Silver buys.
 * - The Mining Cooperative Merchant at the Golden Pickaxe in Minoc, from
 *   Endless Journey: a fancy shirt of 0x3E4, long pants of 0x192, thigh boots
 *   of 0x283 and a pickaxe in hand. Double-clicked, he sells ethereal sand by
 *   the commodity deed.
 */

const foes = (by: Being): ForsakenFoes | undefined =>
  by.engine.service<ForsakenFoes>('forsaken-foes');
const standStill = {
  onSpawn(self: { data: Record<string, unknown> }) {
    self.data['cantWalk'] = true;
  },
};

const adept = creature(
  'fellowship adept',
  townsperson('the Fellowship Adept', 0, {
    givenNames: MEN,
    bodies: [400],
    since: 'ej',
    wears: [
      [0x2799, LAYER.outerTorso, 0], // kamishimo
      [0x170d, LAYER.shoes, 0], // sandals
      [0x108a, 8, 0], // gold ring
      [0x2044, LAYER.hair, 1644], // hair
      [0x203f, LAYER.facialHair, 1644], // beard
    ],
    ...standStill,
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) foes(by)?.showShop(self, by);
    },
  }),
);

const cooperative = creature(
  'mining cooperative merchant',
  townsperson('the Mining Cooperative Merchant', 0, {
    givenNames: MEN,
    bodies: [400],
    since: 'ej',
    wears: [
      [0x1efd, LAYER.shirt, 0x3e4], // fancy shirt
      [0x1539, LAYER.pants, 0x192], // long pants
      [0x1711, LAYER.shoes, 0x283], // thigh boots
      [0x0e86, LAYER.oneHanded, 0], // pickaxe
    ],
    ...standStill,
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) foes(by)?.showCooperative(self, by);
    },
  }),
);

export default [adept, cooperative];
