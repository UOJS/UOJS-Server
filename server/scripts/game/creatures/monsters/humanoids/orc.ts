import { creature, lootPack } from '@uojs/server/scripting';
import { ORC_NAMES, namedFrom } from './_tribal-names.ts';

/**
 * An orc. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, ribs, a shaft or a candle, and three times in ten a weapon.
 * From Age of Shadows one in five carries a bola ball, and from High Seas one in two yeast.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orc', {
  name: 'an orc',
  bodies: [17],
  hits: [58, 72],
  damage: [5, 7],
  str: 108,
  dex: 93,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 68,
  skills: { 'Resisting Spells': 62.6 },
  armor: 28,
  resists: {
    physical: [25, 30],
    fire: [20, 30],
    cold: [10, 20],
    poison: [10, 20],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1114,
  loot: [
    ...lootPack('meager'),
    { item: ['scimitar', 'katana', 'war mace', 'war hammer', 'kryss', 'pitchfork'], chance: 0.3 },
    { item: 'thigh boots' },
    { item: [0x09f2, 'shaft', 'candle'] }, // ribs, a shaft or a candle
    { item: 'bola ball', chance: 0.2, since: 'aos' },
    { item: 'yeast', chance: 0.5, since: 'hs' },
  ],
  onSpawn: namedFrom(ORC_NAMES),
});
