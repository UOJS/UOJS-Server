import { creature, type Being } from '@uojs/server/scripting';
import type { SorcerersDungeon } from './index.ts';
import { LAYER, MEN } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The Researcher of the Treasures of the Sorcerer's Dungeon, from Time of
 * Legends (Publish 98; game/features/sorcerers-dungeon/index.ts places him while
 * the event runs): "Artifacts of Enchanted Origin Trader", outside the way
 * into the Sorcerer's Dungeon in Ilshenar. A man of a random name, in a
 * fancy shirt of 1255, a jin baori of 2722, a kilt of 2012, long pants of
 * 1775, thigh boots of 1908 and a necklace, his hair 0x2047 of 0x46d. "This
 * kindly scientist will tithe gold for adventuring chivalrous knights, lock
 * karma and restore life to distressed ghosts": his menu takes the
 * artifacts, gives rewards for them, tithes and locks karma, and he raises
 * any ghost who comes near, as a shrine's healer does. He cannot be hurt,
 * sells nothing, never fights and never takes a step.
 */

const sorcerers = (by: Being): SorcerersDungeon | undefined =>
  by.engine.service<SorcerersDungeon>('sorcerers-dungeon');

export default creature(
  'sorcerers dungeon researcher',
  townsperson('the Researcher', 1255, {
    givenNames: MEN,
    bodies: [400],
    since: 'tol',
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
    onSpawn(self) {
      self.data['cantWalk'] = true;
    },
    onThink(self) {
      self.engine.offerLife(self);
    },
    onUse(self, by) {
      if (by.distanceTo(self) <= 5) sorcerers(by)?.showRewards(self, by);
    },
  }),
);
