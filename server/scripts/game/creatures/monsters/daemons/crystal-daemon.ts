import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A crystal daemon, from Mondain's Legacy on. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crystal daemon', {
  name: 'a crystal daemon',
  since: 'ml',
  bodies: [784],
  hue: 0x3e8,
  hits: [200, 220],
  damage: [16, 20],
  str: 170,
  dex: 135,
  int: 825,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 75,
  skills: { 'Resisting Spells': 105, Magery: 125, 'Evaluating Intelligence': 105, Meditation: 105 },
  resists: {
    physical: [20, 40],
    fire: [0, 20],
    cold: [60, 80],
    poison: [20, 40],
    energy: [65, 75],
  },
  damageTypes: { physical: 0, cold: 40, energy: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1149,
  abilities: [castsSpells()],
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich', 3), ...lootPack('high scrolls')],
  // Its body holds scattered crystals, for the Prism of Light's altar: 40 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.4) corpse?.add('scattered crystals');
  },
});
