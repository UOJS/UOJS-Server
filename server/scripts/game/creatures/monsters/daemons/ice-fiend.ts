import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * An ice fiend. Goes for people on sight, casts spells.
 * Its body yields 1 meat. Its cold hurts those near it
 * (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ice fiend', {
  name: 'an ice fiend',
  bodies: [43],
  hits: [226, 243],
  damage: [8, 19],
  str: 391,
  dex: 186,
  int: 213,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 85,
  skills: { 'Evaluating Intelligence': 85.1, Magery: 85.1, 'Resisting Spells': 80.1 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [10, 20],
    cold: [60, 70],
    poison: [20, 30],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 357,
  abilities: [castsSpells(), COLD.ability],
  onThink: (self) => COLD.think(self),
  loot: [...lootPack('filthy rich'), ...lootPack('average'), ...lootPack('medium scrolls', 2)],
});
