import { creature } from '@uojs/server/scripting';
import { animalHue } from '../../_hues.ts';

/**
 * A dog. Fights only when it is attacked, hunts with its pack (canine), runs when badly hurt.
 * It can be tamed, by a tamer of -21.3 or better. Its body yields 1 meat.
 * Of an animal's colour (hue 2301 to 2318).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dog', {
  name: 'a dog',
  bodies: [217],
  hits: [17, 22],
  damage: [4, 7],
  str: 32,
  dex: 36,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 25,
  tactics: 25,
  skills: { 'Resisting Spells': 34.6 },
  armor: 12,
  resists: { physical: [10, 15] },
  aggroRange: 0,
  taming: -21.3,
  eats: ['meat'],
  flees: 0.2,
  carves: { meat: 1 },
  sound: 133,
  pack: 'canine',
  onSpawn: (self) => self.setHue(animalHue()),
});
