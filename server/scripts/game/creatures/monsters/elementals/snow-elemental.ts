import { creature, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * A snow elemental. Goes for people on sight.
 * Its cold hurts those near it (game/creatures/_monster-abilities.ts).
 * It carries three black pearl and three iron ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('snow elemental', {
  name: 'a snow elemental',
  bodies: [163],
  hits: [196, 213],
  damage: [11, 17],
  str: 341,
  dex: 176,
  int: 83,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 57.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [10, 15],
    cold: [60, 70],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 263,
  abilities: [COLD.ability],
  onThink: (self) => COLD.think(self),
  loot: [...lootPack('rich'), { item: 'black pearl', amount: 3 }, { item: 'iron ore', amount: 3 }],
});
