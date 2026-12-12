import { creature } from '@uojs/server/scripting';
import { animalHue } from '../../_hues.ts';

/**
 * A rabbit. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -18.9 or better. Its body yields 1 meat, 1 hides.
 * Half are of an animal's colour (hue 2301 to 2318).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rabbit', {
  name: 'a rabbit',
  bodies: [205],
  hits: [4, 6],
  damage: [1, 1],
  str: 8,
  dex: 32,
  int: 10,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 5 },
  armor: 6,
  resists: { physical: [5, 10] },
  aggroRange: 0,
  taming: -18.9,
  eats: ['fruits and vegetables'],
  flees: 0.1,
  carves: { meat: 1, hides: 1 },
  sounds: { attack: 0xc9, hurt: 0xca, death: 0xcb },
  onSpawn(self) {
    if (Math.random() < 0.5) self.setHue(animalHue());
  },
});
