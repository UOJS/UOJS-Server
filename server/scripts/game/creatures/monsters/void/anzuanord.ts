import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An Anzuanord. Goes on sight for those whose karma is above nothing, casts spells, hunts with its pack (daemon).
 * Its body yields 1 meat, 7 hides.
 * It carries five daemon bones.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('anzuanord', {
  name: 'an Anzuanord',
  since: 'sa',
  bodies: [74],
  hue: 0x817,
  hits: [180, 180],
  damage: [8, 10],
  str: 705,
  dex: 905,
  int: 950,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 45,
  anatomy: 8,
  skills: { 'Resisting Spells': 45, Magery: 75, 'Evaluating Intelligence': 85, Meditation: 55 },
  armor: 50,
  resists: { physical: [100, 100], poison: [0, 20] },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  carves: { meat: 1, hides: 7 },
  sound: 422,
  pack: 'daemon',
  abilities: [castsSpells()],
  loot: [
    ...lootPack('meager'),
    ...lootPack('medium scrolls', 2),
    { item: 'daemon bone', amount: 5 },
  ],
});
