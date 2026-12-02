import { creature, type Being } from '@uojs/server/scripting';
import type { TreasuresOfDoom } from './index.ts';
import { LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of the Treasures of Doom, from High Seas on (Publish 87;
 * game/features/treasures-of-doom/index.ts places them while the event runs):
 *
 * - Carey the Researcher, at the research camp outside Doom: "Artifacts of
 *   Doom Trader", in a robe of 1364 and thigh boots of 1908. She takes the
 *   Artifacts of Doom and gives rewards for them, and raises any ghost who
 *   comes near, as a shrine's healer does.
 * - Elizabeth the Professor, beside her: a fancy shirt of 1255, a jin baori
 *   of 2722, a kilt of 2012 and thigh boots; double-clicked from within
 *   five tiles, she tells of the excavation.
 * - Owain the Blind, in the Doom monastery: a robe of 1255 and thigh boots;
 *   double-clicked from within five tiles, his prophecy.
 *
 * None of them can be hurt, sells anything or fights.
 */

const doom = (by: Being): TreasuresOfDoom | undefined =>
  by.engine.service<TreasuresOfDoom>('treasures-of-doom');
const THIGH_BOOTS = 0x1711;

const carey = creature(
  'carey',
  townsperson('the Researcher', 1364, {
    givenNames: ['Carey'],
    bodies: [401],
    since: 'hs',
    healer: true,
    wears: [
      [0x1f03, LAYER.outerTorso, 1364], // robe
      [THIGH_BOOTS, LAYER.shoes, 1908],
    ],
    onThink(self) {
      self.engine.offerLife(self);
    },
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) doom(by)?.showRewards(self, by);
    },
  }),
);

const elizabeth = creature(
  'elizabeth',
  townsperson('the Professor', 1255, {
    givenNames: ['Elizabeth'],
    bodies: [401],
    since: 'hs',
    wears: [
      [0x1efd, LAYER.shirt, 1255], // fancy shirt
      [0x27a1, LAYER.middleTorso, 2722], // jin baori
      [0x1537, LAYER.outerLegs, 2012], // kilt
      [THIGH_BOOTS, LAYER.shoes, 1908],
    ],
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) doom(by)?.story(by, 'elizabeth');
    },
  }),
);

const owain = creature(
  'owain',
  townsperson('the blind', 1255, {
    givenNames: ['Owain'],
    bodies: [400],
    since: 'hs',
    wears: [
      [0x1f03, LAYER.outerTorso, 1255], // robe
      [THIGH_BOOTS, LAYER.shoes, 1908],
    ],
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) doom(by)?.story(by, 'owain');
    },
  }),
);

export default [carey, elizabeth, owain];
