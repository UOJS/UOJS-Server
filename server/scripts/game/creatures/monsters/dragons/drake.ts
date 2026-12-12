import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A drake. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 84.3 or better. Its body yields 10 meat, 20 hides.
 * It carries three of one reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('drake', {
  name: 'a drake',
  bodies: [60, 61],
  hits: [241, 258],
  damage: [11, 17],
  str: 416,
  dex: 143,
  int: 121,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 78,
  skills: { 'Resisting Spells': 72.6 },
  armor: 46,
  resists: {
    physical: [45, 50],
    fire: [50, 60],
    cold: [40, 50],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { physical: 80, fire: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 84.3,
  petSlots: 2,
  carves: {
    meat: 10,
    hides: 20,
    scales: { amount: 2, colour: 'red', byBody: { 60: 'yellow' } },
    dragonBlood: 8,
  },
  sound: 362,
  abilities: [fireBreath()],
  loot: [...lootPack('rich'), ...lootPack('medium scrolls', 2), { item: REAGENTS, amount: 3 }],
});
