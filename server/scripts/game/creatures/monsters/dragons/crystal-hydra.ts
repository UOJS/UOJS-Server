import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A crystal hydra, from Mondain's Legacy on. Goes for people on sight, breathes fire.
 * Its body yields 19 meat, 40 hides.
 * It leaves crystalline fragments, and one in ten a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crystal hydra', {
  name: 'a crystal hydra',
  since: 'ml',
  bodies: [265],
  hue: 0x47e,
  hits: [1450, 1500],
  damage: [21, 26],
  str: 815,
  dex: 110,
  int: 110,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 105,
  anatomy: 75,
  skills: { 'Resisting Spells': 90 },
  resists: {
    physical: [65, 75],
    fire: [20, 30],
    cold: [80, 100],
    poison: [35, 45],
    energy: [80, 100],
  },
  damageTypes: { physical: 5, fire: 5, cold: 80, poison: 5, energy: 5 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 19, hides: 40 },
  sound: 362,
  abilities: [fireBreath()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 2),
    ...lootPack('high scrolls'),
    { item: 'pet parrot', chance: 0.1 },
  ],
  // Its body holds crystalline fragments, and shattered crystals, for the Prism of Light's altar, 25 times in a hundred.
  onDeath(_self, _killer, corpse) {
    corpse?.add('crystalline fragments');
    if (Math.random() < 0.25) corpse?.add('shattered crystals');
  },
});
