import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An orc, the Orcish Engineer, of Exploring the Deep (Publish 83): it comes to one who
 * seeks its schematics in the Orc Cave by Yew, and is gone ten minutes after
 * (game/features/exploring-the-deep/index.ts). Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, ribs, a shaft or a candle, and three times in ten a weapon.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orc engineer', {
  name: 'an orc the Orcish Engineer',
  bodies: [17],
  hits: [3500, 3700],
  damage: [8, 14],
  str: 505,
  dex: 205,
  int: 205,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 115,
  skills: { 'Resisting Spells': 75, Parrying: 105, 'Detecting Hidden': 105 },
  armor: 28,
  resists: {
    physical: [65, 70],
    fire: [65, 70],
    cold: [65, 70],
    poison: [60, 60],
    energy: [65, 70],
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
  ],
  since: 'hs',
});
