import { creature, poisonBite } from '@uojs/server/scripting';
import { snakeHue } from '../../_hues.ts';

/**
 * A snake. Goes for people on sight, poisons with its blows (lesser).
 * No poison up to lesser harms it. It can be tamed, by a tamer of 59.1 or better. Its body yields 1 meat.
 * Of a snake's colour (hue 2001 to 2018).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('snake', {
  name: 'a snake',
  bodies: [52],
  hits: [15, 19],
  damage: [1, 4],
  str: 28,
  dex: 21,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 27,
  tactics: 27,
  skills: { Poisoning: 60.1, 'Resisting Spells': 17.6 },
  armor: 16,
  resists: { physical: [15, 20], poison: [20, 30] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 59.1,
  eats: ['eggs'],
  poisonImmune: 0,
  carves: { meat: 1 },
  sound: 219,
  abilities: [poisonBite({ level: 0, chance: 0.5 })],
  onSpawn: (self) => self.setHue(snakeHue()),
});
