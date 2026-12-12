import { creature } from '@uojs/server/scripting';
import { animalHue } from '../../_hues.ts';

/**
 * A diseased cat: the cats of Haochi's fourth trial
 * (game/features/dojo-quests/haochi.ts). Always a murderer, so killing one is no
 * crime. Fights only when it is attacked, runs when badly hurt. Of an
 * animal's colour (hue 2301 to 2318).
 * It came with Samurai Empire, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('diseased cat', {
  name: 'a diseased cat',
  since: 'se',
  bodies: [201],
  hits: [6, 6],
  damage: [1, 1],
  str: 9,
  dex: 35,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 4,
  skills: { 'Resisting Spells': 5 },
  armor: 8,
  resists: { physical: [5, 10] },
  aggroRange: 0,
  flees: 0.1,
  sound: 105,
  notoriety: 'murderer',
  onSpawn: (self) => self.setHue(animalHue()),
});
