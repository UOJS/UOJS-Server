import { creature, lootPack } from '@uojs/server/scripting';
import { anemia, mendFromCorpse } from '../../_stygian-creatures.ts';

/**
 * A bloodworm, from Stygian Abyss on. Goes for people on sight.
 * It drains blood to mend itself, may leave its foe anemic, and mends wholly from a corpse beside it.
 * One in fifty leaves a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('blood worm', {
  name: 'a bloodworm',
  since: 'sa',
  bodies: [287],
  hits: [374, 422],
  damage: [11, 17],
  str: 437,
  dex: 80,
  int: 19,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 35 },
  resists: {
    physical: [52, 55],
    fire: [42, 50],
    cold: [29, 31],
    poison: [69, 75],
    energy: [26, 27],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x5df, anger: 0x5dc, hurt: 0x5de, death: 0x5dd },
  abilities: [anemia()],
  onThink: mendFromCorpse,
  loot: [...lootPack('rich'), ...lootPack('average'), { item: 'lucky coin', chance: 0.02 }],
});
