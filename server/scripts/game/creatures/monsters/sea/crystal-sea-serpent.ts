import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A crystal sea serpent, from Mondain's Legacy on. Goes for people on sight, breathes fire, as
 * the sea serpent it is a kind of. Its body yields 10 meat, 11 hides. It carries a raw fish steak,
 * and four sulfurous ash or four black pearl.
 * One in ten leaves an icy heart, and one in ten a lucky dagger.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crystal sea serpent', {
  name: 'a crystal sea serpent',
  since: 'ml',
  bodies: [150],
  hue: 0x47e,
  hits: [230, 330],
  damage: [10, 18],
  str: 350,
  dex: 125,
  int: 140,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 65,
  skills: { 'Resisting Spells': 67.6 },
  armor: 30,
  resists: { physical: [50, 70], fire: [0, 0], cold: [70, 90], poison: [20, 30], energy: [60, 80] },
  damageTypes: { physical: 10, cold: 45, energy: 45 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  carves: { meat: 10, hides: 11, scales: { amount: 8, colour: 'blue' } },
  sound: 447,
  abilities: [fireBreath()],
  loot: [
    ...lootPack('meager'),
    { item: ['sulfurous ash', 'black pearl'], amount: 4 },
    { item: 0x097a }, // raw fish steak
  ],
  // Its body holds crushed crystals, for the Prism of Light's altar, 5 times in a hundred; an icy heart one time in ten, and a lucky dagger one time in ten.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.1) corpse?.add('icy heart');
    if (Math.random() < 0.1) corpse?.add('lucky dagger');
    if (Math.random() < 0.05) corpse?.add('crushed crystals');
  },
});
