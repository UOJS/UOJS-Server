import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * Crystal Lattice Seeker, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Its body yields 100 feathers.
 * Three in four leave crystalline fragments.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crystal lattice seeker', {
  name: 'Crystal Lattice Seeker',
  since: 'ml',
  bodies: [123],
  hue: 0x47e,
  hits: [350, 550],
  damage: [13, 19],
  str: 700,
  dex: 220,
  int: 400,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 63,
  skills: { 'Evaluating Intelligence': 95, Magery: 100, Meditation: 95, 'Resisting Spells': 95 },
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { feathers: 100 },
  sounds: { idle: 0x2fa, anger: 0x2f8, attack: 0x2f6, hurt: 0x2f9, death: 0x2f7 },
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 2),
    ...lootPack('filthy rich', 4),
    ...lootPack('gems'),
    ...lootPack('high scrolls', 2),
    { item: 'pet parrot', chance: 0.1 },
  ],
  // Its body holds crystalline fragments three times in four, and pieces of crystal, for the Prism of Light's altar, 7 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.75) corpse?.add('crystalline fragments');
    if (Math.random() < 0.07) corpse?.add('pieces of crystal');
  },
});
