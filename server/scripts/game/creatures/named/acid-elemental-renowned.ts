import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Acid Elemental, from Stygian Abyss on. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('acid elemental renowned', {
  name: 'Acid Elemental',
  since: 'sa',
  bodies: [158],
  hits: [2000, 2400],
  damage: [9, 15],
  str: 525,
  dex: 153,
  int: 398,
  stepSeconds: 0.2,
  wrestling: 90,
  tactics: 95,
  skills: { 'Evaluating Intelligence': 90.1, Magery: 90.1, 'Resisting Spells': 82.6 },
  armor: 70,
  resists: {
    physical: [40, 70],
    fire: [30, 50],
    cold: [20, 40],
    poison: [10, 30],
    energy: [20, 50],
  },
  damageTypes: { physical: 25, poison: 50, energy: 25 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(['breastplate of the berserker', 'terathan warrior costume'], ['mystics garb']),
  bleedImmune: true,
  poisonImmune: 4,
  sound: 278,
  abilities: [castsSpells()],
  loot: [...lootPack('rich', 2)],
});
