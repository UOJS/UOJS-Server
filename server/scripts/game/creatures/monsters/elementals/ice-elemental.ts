import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * An ice elemental. Goes for people on sight, casts spells.
 * Its cold hurts those near it (game/creatures/_monster-abilities.ts).
 * It carries a black pearl and three of one reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ice elemental', {
  name: 'an ice elemental',
  bodies: [161],
  hits: [94, 111],
  damage: [10, 21],
  str: 171,
  dex: 106,
  int: 182,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 85,
  skills: { 'Evaluating Intelligence': 35.3, Magery: 35.3, 'Resisting Spells': 55.1 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [5, 10],
    cold: [50, 60],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 25, cold: 75 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  abilities: [castsSpells(), COLD.ability],
  onThink: (self) => COLD.think(self),
  loot: [
    ...lootPack('average', 2),
    ...lootPack('gems', 2),
    { item: 0x0f7a },
    { item: REAGENTS, amount: 3 },
  ],
});
