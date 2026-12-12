import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A crystal vortex, from Mondain's Legacy on. Goes for people on sight.
 * Three in four leave crystalline fragments.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crystal vortex', {
  name: 'a crystal vortex',
  since: 'ml',
  bodies: [13],
  hue: 0x2b2,
  hits: [350, 400],
  damage: [15, 20],
  str: 850,
  dex: 550,
  int: 200,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 120,
  skills: { 'Resisting Spells': 120 },
  resists: {
    physical: [60, 80],
    fire: [0, 10],
    cold: [70, 80],
    poison: [40, 50],
    energy: [60, 90],
  },
  damageTypes: { physical: 0, cold: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 263,
  sounds: { anger: 0x15, attack: 0x28 },
  loot: [
    arcanistScrolls(0, 2),
    ...lootPack('filthy rich', 2),
    ...lootPack('medium scrolls'),
    ...lootPack('high scrolls'),
    { item: 'pet parrot', chance: 0.1 },
  ],
  // Its body holds crystalline fragments three times in four, and jagged crystals, for the Prism of Light's altar, 6 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.75) corpse?.add('crystalline fragments');
    if (Math.random() < 0.06) corpse?.add('jagged crystals');
  },
});
