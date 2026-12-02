import { creature } from '@uojs/server/scripting';
import { NAMES } from '../../creatures/monsters/humanoids/savages.ts';
import { LAYER, oneOf, wear } from '../../people/_people.ts';
import { goodHealer } from '../../people/townsfolk/wandering-healer.ts';

/**
 * A wandering shaman of the Valley of Eodon (Time of Legends, Publish 90):
 * a wandering healer of the tribes, raising the virtuous ghosts who come
 * near as the wandering healer does (game/people/townsfolk/wandering-healer.ts), and fighting back
 * with magic. Of a savage's name, "the wandering shaman", unpainted and
 * bald, in a tribal mask (2500), bone arms and bone leggings, with its
 * staff and no clothes.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const TRIBAL_MASK = 0x1549;

export default creature('wandering shaman', {
  ...goodHealer,
  name: 'a wandering shaman',
  onSpawn(self) {
    self.rename(`${oneOf(NAMES)} the wandering shaman`);
    self.dress(TRIBAL_MASK, LAYER.helm, { hue: 2500 });
    wear(self, 'boneArms');
    wear(self, 'boneLegs');
    wear(self, 'gnarledStaff');
  },
  since: 'tol',
});
