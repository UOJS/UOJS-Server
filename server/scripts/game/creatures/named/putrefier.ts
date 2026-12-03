import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Putrefier, from Mondain's Legacy on. Goes for people on sight, casts spells, poisons with its blows (deadly).
 * No poison up to deadly harms it. Its body yields 1 meat. It rummages through corpses.
 * Six times in ten its body holds a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('putrefier', {
  name: 'Putrefier',
  since: 'ml',
  bodies: [40],
  hue: 0x3f,
  hits: [3010, 4092],
  damage: [27, 34],
  str: 1229,
  dex: 396,
  int: 321,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 120,
  anatomy: 56,
  skills: {
    'Evaluating Intelligence': 120.9,
    Magery: 118.2,
    Meditation: 63.2,
    'Resisting Spells': 156.7,
    Poisoning: 47.5,
  },
  armor: 90,
  resists: {
    physical: [65, 80],
    fire: [65, 80],
    cold: [50, 60],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, fire: 0, energy: 0, poison: 50 },
  aggroRange: 10,
  rummages: true,
  poisonImmune: 3,
  carves: { meat: 1 },
  sound: 357,
  abilities: [castsSpells(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [
    arcanistScrolls(0, 2),
    ...lootPack('ultra rich', 3),
    ...lootPack('medium scrolls', 2),
    { item: 'pet parrot', chance: 0.6 },
  ],
  // Its body holds its spleen, for the Palace of Paroxysmus's altar: always.
  onDeath(_self, _killer, corpse) {
    corpse?.add('spleen of the putrefier');
  },
});
