import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { oneHue } from '../../_hues.ts';

/**
 * A lava lizard. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 80.7 or better. Its body yields 12 hides.
 * Of one of six reds; it carries 4 to 13 sulfurous ash.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lava lizard', {
  name: 'a lava lizard',
  bodies: [206],
  hits: [76, 90],
  damage: [6, 24],
  str: 138,
  dex: 66,
  int: 16,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 70,
  skills: { 'Resisting Spells': 62.6 },
  armor: 40,
  resists: { physical: [35, 45], fire: [30, 45], poison: [25, 35], energy: [25, 35] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 80.7,
  eats: ['meat'],
  carves: { hides: 12 },
  sound: 90,
  abilities: [fireBreath()],
  loot: [...lootPack('meager'), { item: 0x0f8c, amount: [4, 13] }],
  onSpawn: (self) => self.setHue(oneHue([0x647, 0x650, 0x659, 0x662, 0x66b, 0x674])),
});
