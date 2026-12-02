import { creature } from '@uojs/server/scripting';
import type { Astronomy } from './index.ts';
import { LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Willebrord the Astronomer, from Endless Journey (Publish 101), who keeps
 * his tent beside the Moonglow Telescope on Trammel (game/features/astronomy/index.ts
 * places him): in a kamishimo, a fancy shirt of 1255 and thigh boots of 1908.
 * He cannot be hurt, never fights and never takes a step. Double-clicked from
 * within three tiles he speaks of his studies (1158518); a star chart handed
 * him is a discovery to record (index.ts).
 */
export default creature(
  'willebrord',
  townsperson('the Astronomer', 0, {
    name: 'Willebrord the Astronomer',
    givenNames: [],
    bodies: [400],
    since: 'ej',
    wears: [
      [0x2799, LAYER.outerTorso, 0], // kamishimo
      [0x1efd, LAYER.shirt, 1255], // fancy shirt
      [0x1711, LAYER.shoes, 1908], // thigh boots
      [0x203b, LAYER.hair, 0x44e], // short hair
    ],
    onSpawn(self) {
      self.data['cantWalk'] = true;
    },
    onUse(self, by) {
      by.engine.service<Astronomy>('astronomy')?.talk(self, by);
    },
  }),
);
