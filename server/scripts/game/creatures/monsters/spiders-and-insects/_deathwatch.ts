import { lootPack, type CreatureScript } from '@uojs/server/scripting';
import { LEATHER_PIECE, REAGENTS } from '../../_tokuno-creatures.ts';
import { poisonSpit } from '../../_monster-abilities.ts';

/**
 * The deathwatch beetles' numbers, the same in every era they are in: a
 * beetle and its hatchling, of Tokuno, from Samurai Empire on. What changes
 * with Mondain's Legacy is whether they go for people on sight; before it
 * they do (deathwatch-beetle.ts, deathwatch-beetle-hatchling.ts), from it
 * they wait to be attacked (deathwatch-beetle-ml.ts,
 * deathwatch-beetle-hatchling-ml.ts).
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the beetles beside it are made with this.
 */
export const DEATHWATCH_BEETLE: CreatureScript = {
  name: 'a deathwatch beetle',
  bodies: [242],
  hits: [121, 145],
  damage: [5, 10],
  flees: 0.2,
  fleesByChance: true,
  str: 148,
  dex: 47,
  int: 36,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 72,
  anatomy: 32,
  skills: { 'Resisting Spells': 54.1 },
  resists: {
    physical: [35, 40],
    fire: [15, 30],
    cold: [15, 30],
    poison: [50, 80],
    energy: [20, 35],
  },
  taming: 41.1,
  carves: { hides: 8 },
  // It spits poison at whoever strikes it (game/creatures/_monster-abilities.ts).
  abilities: [poisonSpit()],
  loot: [...lootPack('low scrolls'), ...lootPack('potions'), LEATHER_PIECE],
};

export const DEATHWATCH_BEETLE_HATCHLING: CreatureScript = {
  name: 'a deathwatch beetle hatchling',
  bodies: [242],
  hits: [51, 60],
  damage: [2, 8],
  flees: 0.2,
  fleesByChance: true,
  str: 38,
  dex: 47,
  int: 26,
  stepSeconds: 0.4,
  wrestling: 35,
  tactics: 52,
  anatomy: 22,
  skills: { 'Resisting Spells': 34.1 },
  resists: {
    physical: [35, 40],
    fire: [15, 30],
    cold: [15, 30],
    poison: [20, 40],
    energy: [20, 35],
  },
  carves: { hides: 8 },
  loot: [
    ...lootPack('low scrolls'),
    ...lootPack('potions'),
    { item: REAGENTS, amount: 3, chance: 0.5 },
    LEATHER_PIECE,
  ],
};
