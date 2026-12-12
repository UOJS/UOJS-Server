import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Gray Goblin Mage, from Stygian Abyss on. Goes for people on sight, casts spells.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gray goblin mage renowned', {
  name: 'Gray Goblin Mage',
  since: 'sa',
  bodies: [723],
  hue: 0x76c,
  hits: [1100, 1300],
  damage: [5, 7],
  str: 575,
  dex: 73,
  int: 550,
  stepSeconds: 0.2,
  wrestling: 105,
  tactics: 98,
  skills: {
    'Resisting Spells': 122.5,
    'Evaluating Intelligence': 110,
    Meditation: 102.5,
    Magery: 105,
  },
  armor: 28,
  resists: {
    physical: [30, 35],
    fire: [45, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [20, 25],
  },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned([], ['storm caller', 'torc of the guardians', 'giant steps', 'cavalrys folly']),
  sound: 1536,
  sounds: { anger: 0x600, attack: 0x5fd, hurt: 0x5ff, death: 0x5fe },
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
});
