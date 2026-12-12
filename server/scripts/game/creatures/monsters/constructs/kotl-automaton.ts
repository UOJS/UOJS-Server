import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Kotl automaton. Goes for people on sight.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('kotl automaton', {
  name: 'kotl automaton',
  bodies: [1406],
  hits: [774, 876],
  damage: [15, 20],
  str: 834,
  dex: 71,
  int: 259,
  stepSeconds: 0.4,
  wrestling: 101,
  tactics: 88,
  anatomy: 95,
  skills: { 'Resisting Spells': 123.9, 'Detecting Hidden': 40, Parrying: 75 },
  resists: {
    physical: [45, 50],
    fire: [45, 50],
    cold: [45, 50],
    poison: [45, 50],
    energy: [45, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 14000,
  karma: -14000,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 541,
  loot: [...lootPack('rich', 4)],
  // As a pet, of a Kotl automaton head of iron (game/features/kotl-city/), it takes four of its master's hands.
  petSlots: 4,
  since: 'tol',
  // A made thing: it takes no food from the hand.
  eats: [],
});
