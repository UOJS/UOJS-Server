import { creature, castsSpells, fireBreath } from '@uojs/server/scripting';

/**
 * A vollem, from Stygian Abyss on. Goes for people on sight, casts spells, breathes fire, sends back what is summoned against it.
 * No poison up to lethal harms it. Its body yields 5 meat, 10 hides.
 * Built by a tinker of a vollem assembly (game/features/mad-scientist/index.ts), it takes two of its master's hands.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vollem', {
  name: 'a vollem',
  since: 'sa',
  petSlots: 2,
  bodies: [293],
  hits: [300, 315],
  damage: [16, 22],
  str: 510,
  dex: 97,
  int: 106,
  stepSeconds: 0.4,
  wrestling: 86,
  tactics: 99,
  skills: { 'Resisting Spells': 94.1, 'Evaluating Intelligence': 32.6, Magery: 32.1 },
  resists: {
    physical: [55, 65],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [20, 30],
  },
  damageTypes: { physical: 40, fire: 40, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  dispels: true,
  bleedImmune: true,
  poisonImmune: 4,
  carves: { meat: 5, hides: 10 },
  sounds: { anger: 0x21d, attack: 0x232 },
  abilities: [castsSpells(), fireBreath()],
  // A made thing: it takes no food from the hand.
  eats: [],
});
