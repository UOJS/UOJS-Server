import { creature, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Green Goblin Alchemist, from Stygian Abyss on. Goes for people on sight.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('green goblin alchemist renowned', {
  name: 'Green Goblin Alchemist',
  since: 'sa',
  bodies: [723],
  hits: [1000, 1500],
  damage: [5, 7],
  str: 625,
  dex: 60,
  int: 175,
  stepSeconds: 0.2,
  wrestling: 105,
  tactics: 98,
  skills: { 'Resisting Spells': 122.5 },
  armor: 28,
  resists: {
    physical: [50, 55],
    fire: [55, 60],
    cold: [40, 50],
    poison: [40, 50],
    energy: [20, 25],
  },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(['obsidian earrings', 'the impalers pick'], []),
  sound: 1536,
  sounds: { anger: 0x600, attack: 0x5fd, hurt: 0x5ff, death: 0x5fe },
  loot: [...lootPack('filthy rich', 2)],
});
