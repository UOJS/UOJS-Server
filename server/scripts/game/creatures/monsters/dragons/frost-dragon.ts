import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * A frost dragon. Goes for people on sight, casts spells, breathes fire.
 * It can be tamed, by a tamer of 105 or better. Its body yields 19 meat, 33 hides.
 * Its cold hurts those near it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('frost dragon', {
  name: 'a frost dragon',
  bodies: [12, 59],
  hits: [2050, 2250],
  damage: [24, 33],
  str: 1350,
  dex: 113,
  int: 650,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 128,
  skills: { 'Evaluating Intelligence': 55, Magery: 125, 'Resisting Spells': 125, Meditation: 25.5 },
  armor: 60,
  resists: {
    physical: [85, 92],
    fire: [55, 70],
    cold: [85, 95],
    poison: [65, 70],
    energy: [65, 75],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 105,
  petSlots: 5,
  carves: { meat: 19, hides: 33, dragonBlood: 8 },
  sound: 362,
  abilities: [castsSpells(), fireBreath(), COLD.ability],
  onThink: (self) => COLD.think(self),
  loot: [...lootPack('ultra rich', 2), ...lootPack('gems', 8)],
});
