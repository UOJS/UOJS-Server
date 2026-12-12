import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';

/**
 * A pestilent bandage. Goes for people on sight, poisons with its blows (lethal).
 * From Time of Legends its poison breath (game/creatures/_monster-abilities.ts).
 * It carries five bandages.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pestilent bandage', {
  name: 'a pestilent bandage',
  bodies: [154],
  hue: 0x515,
  hits: [415, 445],
  damage: [13, 23],
  str: 716,
  dex: 161,
  int: 66,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 83,
  anatomy: 0,
  skills: { Poisoning: 5, 'Resisting Spells': 77.5 },
  resists: {
    physical: [45, 55],
    fire: [10, 20],
    cold: [50, 60],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 40, cold: 20, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 471,
  abilities: [poisonBite({ level: 4, chance: 0.5 }), fromEra('tol', library('PoisonBreath'))],
  loot: [...lootPack('rich'), { item: 'bandage', amount: 5 }],
});
