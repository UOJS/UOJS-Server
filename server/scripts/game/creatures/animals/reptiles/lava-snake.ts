import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { oneHue } from '../../_hues.ts';

/**
 * A lava snake. Goes for people on sight, breathes fire.
 * Its body yields 1 meat.
 * Of one of six reds; it carries a pinch of sulfurous ash.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lava snake', {
  name: 'a lava snake',
  bodies: [52],
  hits: [28, 32],
  damage: [1, 8],
  str: 49,
  dex: 21,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 27,
  tactics: 27,
  skills: { 'Resisting Spells': 17.6 },
  armor: 24,
  resists: { physical: [20, 25], fire: [30, 40], poison: [20, 30], energy: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 219,
  abilities: [fireBreath()],
  loot: [...lootPack('poor'), { item: 0x0f8c }],
  onSpawn: (self) => self.setHue(oneHue([0x647, 0x650, 0x659, 0x662, 0x66b, 0x674])),
});
