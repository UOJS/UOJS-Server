import { creature } from '@uojs/server/scripting';
import { slimeHue } from '../_hues.ts';

/**
 * A forest ostard. Fights only when it is attacked, hunts with its pack (ostard), runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 3 meat.
 * Its master may ride it.
 * Of a slime's green (hue 2201 to 2224), half seen through.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('forest ostard', {
  name: 'a forest ostard',
  bodies: [219],
  hits: [71, 88],
  damage: [8, 14],
  str: 132,
  dex: 66,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 29.6 },
  resists: { physical: [15, 20] },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 3 },
  sound: 624,
  pack: 'ostard',
  ridable: true,
  onSpawn: (self) => self.setHue(slimeHue() | 0x8000),
});
