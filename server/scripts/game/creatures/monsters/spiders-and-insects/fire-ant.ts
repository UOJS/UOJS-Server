import { creature, lootPack } from '@uojs/server/scripting';
import { explosiveGoo } from '../../_stygian-creatures.ts';

/**
 * A fire ant, from Stygian Abyss on. Goes for people on sight.
 * Its explosive goo sets those about it alight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire ant', {
  name: 'a fire ant',
  since: 'sa',
  bodies: [738],
  hits: [299, 299],
  damage: [15, 18],
  str: 225,
  dex: 108,
  int: 25,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 77,
  anatomy: 9,
  skills: { 'Resisting Spells': 53.1 },
  resists: {
    physical: [52, 52],
    fire: [96, 96],
    cold: [36, 36],
    poison: [40, 40],
    energy: [36, 36],
  },
  damageTypes: { physical: 40, fire: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x34e, anger: 0x351, hurt: 0x354, death: 0x352 },
  abilities: [explosiveGoo()],
  loot: [...lootPack('average', 2), { item: 'seared fire ant goo', chance: 0.25 }],
});
