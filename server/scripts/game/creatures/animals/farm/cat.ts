import { creature } from '@uojs/server/scripting';
import { animalHue } from '../../_hues.ts';

/**
 * A cat. Fights only when it is attacked, hunts with its pack (feline), runs when badly hurt.
 * It can be tamed, by a tamer of -0.9 or better. Its body yields 1 meat.
 * Of an animal's colour (hue 2301 to 2318).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cat', {
  name: 'a cat',
  bodies: [201],
  hits: [6, 6],
  damage: [1, 1],
  str: 9,
  dex: 35,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 4,
  skills: { 'Resisting Spells': 5, Hiding: 20 },
  armor: 8,
  resists: { physical: [5, 10] },
  aggroRange: 0,
  taming: -0.9,
  eats: ['meat', 'fish'],
  flees: 0.1,
  carves: { meat: 1 },
  sound: 105,
  pack: 'feline',
  onSpawn: (self) => self.setHue(animalHue()),
});
