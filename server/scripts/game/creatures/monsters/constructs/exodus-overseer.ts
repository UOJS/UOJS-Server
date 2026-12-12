import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Exodus overseer. Goes for people on sight.
 * No poison up to lethal harms it. It carries a power crystal or an arcane gem.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('exodus overseer', {
  name: 'exodus overseer',
  bodies: [756],
  hits: [331, 390],
  damage: [13, 19],
  str: 606,
  dex: 86,
  int: 76,
  stepSeconds: 0.4,
  wrestling: 89,
  tactics: 89,
  skills: { 'Resisting Spells': 89.1 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [40, 60],
    cold: [25, 35],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0xfd, anger: 0x26c, attack: 0x23b, hurt: 0x140, death: 0x211 },
  // In its pack: a power crystal or an arcane gem, even odds.
  loot: [...lootPack('rich'), { item: [0x1f1c, 'arcane gem'] }],
  since: 'td',
});
