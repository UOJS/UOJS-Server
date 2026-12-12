import { creature, lootPack, type CreatureScript } from '@uojs/server/scripting';
import { waterBall } from './_sea-creatures.ts';

/**
 * A kraken. Goes for people on sight, and once a minute throws a ball of water at its foe (_sea-creatures.ts).
 * One in twenty carries a rope.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export const KRAKEN: CreatureScript = {
  name: 'a kraken',
  bodies: [77],
  hits: [454, 468],
  damage: [19, 33],
  str: 768,
  dex: 236,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 53,
  skills: { 'Resisting Spells': 17.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [30, 40],
    poison: [20, 30],
    energy: [10, 20],
  },
  damageTypes: { physical: 70, cold: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  sound: 353,
  loot: [...lootPack('rich'), { item: 'rope', chance: 0.05 }],
  onThink: waterBall,
};

export default creature('kraken', KRAKEN);
