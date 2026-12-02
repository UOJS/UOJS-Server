import { creature, type Being } from '@uojs/server/scripting';
import type { RisingTide } from './index.ts';
import { LAYER, MEN } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Rising Tide's Black Market Merchant (Endless Journey, Publish 104;
 * game/features/rising-tide/index.ts places him while the event runs): "the
 * Pirate", the "Maritime Black Market Merchant" (1158914), outside
 * Buccaneer's Den's bank on Felucca and Trammel. A man of a random name, in
 * elven pants of 1307, a shirt of 1209, a jin baori of 2017, sandals and a
 * bandana of 2051, a barbed whip of 2721 at his hip and a parrot on his
 * shoulder. His menu buys maritime trade cargo for doubloons (1158912) and
 * sells his pirate loot for them (1158913); double-clicked he shows his
 * loot. He cannot be hurt, sells nothing else, never fights and never takes
 * a step. What he sells is made as it is bought: he carries none of it.
 */

const tide = (by: Being): RisingTide | undefined => by.engine.service<RisingTide>('rising-tide');

export default creature(
  'black market merchant',
  townsperson('the Pirate', 1209, {
    givenNames: MEN,
    bodies: [400],
    since: 'ej',
    wears: [
      [0x2fc3, LAYER.pants, 1307], // elven pants
      [0x1517, LAYER.shirt, 1209], // shirt
      [0x27a1, LAYER.middleTorso, 2017], // jin baori
      [0x170d, LAYER.shoes, 0], // sandals
      [0x1540, LAYER.helm, 2051], // bandana
      [0xa289, LAYER.oneHanded, 2721], // barbed whip
      [0xa2ca, LAYER.outerTorso, 18], // shoulder parrot
    ],
    onSpawn(self) {
      self.data['cantWalk'] = true;
    },
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) tide(by)?.showRewards(self, by);
    },
  }),
);
