import { creature, type Being } from '@uojs/server/scripting';
import type { KotlCity } from './index.ts';
import { LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Hal the Researcher, from Time of Legends (Publish 94): "Artifacts of the
 * Kotl City Trader", at the way into Kotl City, on the road between the
 * Barako's and the Urali's villages (game/features/kotl-city/index.ts places him).
 * In a fancy shirt of 1255, a jin baori of 2722, a kilt of 2012 and thigh
 * boots of 1908. He takes the Artifacts of the Kotl and gives rewards for
 * them, and raises any ghost who comes near, as a shrine's healer does. He
 * cannot be hurt, sells nothing, never fights and never takes a step.
 */

const kotl = (by: Being): KotlCity | undefined => by.engine.service<KotlCity>('kotl-city');

export default creature(
  'hal',
  townsperson('the Researcher', 1255, {
    givenNames: ['Hal'],
    bodies: [400],
    since: 'tol',
    healer: true,
    wears: [
      [0x1efd, LAYER.shirt, 1255], // fancy shirt
      [0x27a1, LAYER.middleTorso, 2722], // jin baori
      [0x1537, LAYER.outerLegs, 2012], // kilt
      [0x1711, LAYER.shoes, 1908], // thigh boots
    ],
    onSpawn(self) {
      self.data['cantWalk'] = true;
    },
    onThink(self) {
      self.engine.offerLife(self);
    },
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) kotl(by)?.showRewards(self, by);
    },
  }),
);
