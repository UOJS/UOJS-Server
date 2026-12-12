import { creature } from '@uojs/server/scripting';
import { hairHue } from '../_hues.ts';

/**
 * A frenzied ostard. Goes for people on sight, hunts with its pack (ostard).
 * It can be tamed, by a tamer of 77.1 or better. Its body yields 3 meat.
 * Its master may ride it.
 * Of hair's colour (hue 1102 to 1149), half seen through.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('frenzied ostard', {
  name: 'a frenzied ostard',
  bodies: [218],
  hits: [71, 110],
  damage: [11, 17],
  str: 132,
  dex: 106,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 87,
  tactics: 87,
  skills: { 'Resisting Spells': 77.6 },
  resists: { physical: [25, 30], fire: [10, 15], poison: [20, 25], energy: [20, 25] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 77.1,
  eats: ['meat', 'fruits and vegetables', 'fish', 'eggs'],
  carves: { meat: 3 },
  sound: 629,
  pack: 'ostard',
  ridable: true,
  onSpawn: (self) => self.setHue(hairHue() | 0x8000),
});
