import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Fire Daemon, from Stygian Abyss on. Goes for people on sight, casts spells.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire daemon renowned', {
  name: 'Fire Daemon',
  since: 'sa',
  bodies: [40],
  hue: 0xf3,
  hits: [1111, 1478],
  damage: [22, 29],
  str: 1000,
  dex: 225,
  int: 269,
  stepSeconds: 0.2,
  wrestling: 71,
  tactics: 91,
  anatomy: 60,
  skills: {
    'Resisting Spells': 121.4,
    Magery: 98.9,
    'Evaluating Intelligence': 91.4,
    Meditation: 69.8,
  },
  armor: 55,
  resists: {
    physical: [60, 93],
    fire: [60, 100],
    cold: [40, 70],
    poison: [100, 100],
    energy: [37, 50],
  },
  damageTypes: { physical: 50, fire: 25, energy: 25 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(['resonant staff of enlightenment', 'mantle of the fallen'], []),
  sound: 357,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2)],
});
