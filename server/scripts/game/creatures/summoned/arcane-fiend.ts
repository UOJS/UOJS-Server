import { castsSpells, creature } from '@uojs/server/scripting';

/**
 * An imp called up by Summon Fiend, from Mondain's Legacy on: it serves the
 * arcanist who summoned it and casts spells. Its blows are half fire, half
 * poison; it does not bleed. Dispelled from seventy points of skill, over
 * twenty.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('arcane fiend', {
  name: 'an imp',
  since: 'ml',
  bodies: [74],
  hits: [55, 55],
  damage: [10, 14],
  flees: 0.2,
  fleesByChance: true,
  str: 55,
  dex: 40,
  int: 60,
  stepSeconds: 0.4,
  wrestling: 42,
  tactics: 46,
  skills: { 'Evaluating Intelligence': 25, Magery: 65, 'Resisting Spells': 40 },
  resists: {
    physical: [25, 35],
    fire: [40, 50],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  damageTypes: { physical: 0, fire: 50, poison: 50 },
  bleedImmune: true,
  sound: 422,
  pack: 'daemon',
  abilities: [castsSpells()],
});
