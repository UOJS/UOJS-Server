import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gargoyle pet. Goes for people on sight.
 * It can be tamed, by a tamer of 65.1 or better. Its body yields 7 meat, 11 hides.
 * It came with Stygian Abyss, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gargoyle pet', {
  name: 'a gargoyle pet',
  since: 'sa',
  bodies: [730],
  hits: [300, 313],
  damage: [11, 17],
  str: 506,
  dex: 92,
  int: 104,
  stepSeconds: 0.4,
  wrestling: 74,
  tactics: 87,
  skills: { 'Resisting Spells': 82.3 },
  resists: {
    physical: [60, 60],
    fire: [40, 40],
    cold: [40, 40],
    poison: [40, 40],
    energy: [40, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 65.1,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 7, hides: 11 },
  sounds: { idle: 0x625, anger: 0x622, hurt: 0x624, death: 0x623 },
  loot: [...lootPack('rich', 2)],
});
