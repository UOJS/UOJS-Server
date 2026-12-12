import { creature, lootPack } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';

/**
 * A bronze elemental. Goes for people on sight, sends back what is summoned against it.
 * From Time of Legends its poison breath (game/creatures/_monster-abilities.ts).
 * It carries two bronze ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bronze elemental', {
  name: 'a bronze elemental',
  bodies: [108],
  hits: [136, 153],
  damage: [9, 16],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 29,
  resists: {
    physical: [30, 40],
    fire: [30, 40],
    cold: [10, 20],
    poison: [70, 80],
    energy: [20, 30],
  },
  damageTypes: { physical: 30, fire: 70 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  abilities: [fromEra('tol', library('PoisonBreath'))],
  loot: [...lootPack('average'), ...lootPack('gems', 2), { item: 'bronze ore', amount: 2 }],
  since: 'uor',
});
