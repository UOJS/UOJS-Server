import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Fire Elemental, from Stygian Abyss on. Goes for people on sight, casts spells.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire elemental renowned', {
  name: 'Fire Elemental',
  since: 'sa',
  bodies: [15],
  hue: 0x489,
  hits: [1200, 1600],
  damage: [7, 9],
  str: 475,
  dex: 225,
  int: 325,
  stepSeconds: 0.2,
  wrestling: 95,
  tactics: 103,
  skills: { 'Evaluating Intelligence': 105.1, Magery: 107.6, 'Resisting Spells': 115.1 },
  armor: 40,
  resists: {
    physical: [45, 60],
    fire: [70, 80],
    cold: [5, 10],
    poison: [30, 50],
    energy: [40, 60],
  },
  damageTypes: { physical: 25, fire: 75 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(
    ['jade war axe'],
    ['token of holy favor', 'sword of shattered hopes', 'legacy of despair'],
  ),
  bleedImmune: true,
  sound: 838,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich')],
});
