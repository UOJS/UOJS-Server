import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Blackrock automaton. Goes for people on sight.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('blackrock automaton', {
  name: 'blackrock automaton',
  bodies: [1406],
  hue: 0x8497,
  hits: [774, 876],
  damage: [15, 20],
  str: 850,
  dex: 71,
  int: 259,
  stepSeconds: 0.4,
  wrestling: 101,
  tactics: 88,
  anatomy: 95,
  skills: { 'Resisting Spells': 123.9, 'Detecting Hidden': 40, Parrying: 75 },
  resists: {
    physical: [55, 60],
    fire: [55, 60],
    cold: [50, 55],
    poison: [50, 55],
    energy: [45, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 541,
  loot: [...lootPack('rich', 4)],
  // As a pet, of a blackrock automaton head (game/features/bulk-orders/rewards.ts), it takes four of its master's hands.
  petSlots: 4,
  since: 'tol',
  // A made thing: it takes no food from the hand.
  eats: [],
});
