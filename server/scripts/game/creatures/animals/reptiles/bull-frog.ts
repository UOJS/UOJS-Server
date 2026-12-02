import { creature, lootPack } from '@uojs/server/scripting';
import { oneHue } from '../../_hues.ts';

/**
 * A bull frog. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 23.1 or better. Its body yields 1 meat, 4 hides.
 * Of one of six greens and browns.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bull frog', {
  name: 'a bull frog',
  bodies: [81],
  hits: [28, 42],
  damage: [1, 2],
  str: 58,
  dex: 16,
  int: 16,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 32.6 },
  armor: 6,
  resists: { physical: [5, 10] },
  aggroRange: 0,
  taming: 23.1,
  eats: ['meat', 'fish'],
  flees: 0.2,
  carves: { meat: 1, hides: 4 },
  sound: 614,
  loot: [...lootPack('poor')],
  onSpawn: (self) => self.setHue(oneHue([0x5ac, 0x5a3, 0x59a, 0x591, 0x588, 0x57f])),
});
