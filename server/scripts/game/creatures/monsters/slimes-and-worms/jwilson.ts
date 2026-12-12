import { creature } from '@uojs/server/scripting';
import { oneOf } from '../../../people/_people.ts';

/**
 * A jwilson: a small, weak slime of one of four dull colours, found here
 * and there in the wilds. Goes for people on sight, and carries nothing.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('jwilson', {
  name: 'a jwilson',
  bodies: [51],
  hits: [22, 34],
  damage: [1, 4],
  str: 28,
  dex: 18,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 32,
  tactics: 24.5,
  skills: { Poisoning: 40.5, 'Resisting Spells': 17.5 },
  armor: 8,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 600,
  karma: -300,
  sound: 456,
  sounds: { idle: 0x1c9, anger: 0x1c8, attack: 0x1ca, hurt: 0x1cb, death: 0x1cc },
  onSpawn(self) {
    self.setHue(oneOf([0x89c, 0x8a2, 0x8a8, 0x8ae]));
  },
});
