import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A relanord, from Stygian Abyss on. Goes on sight for those whose karma is above nothing, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * It carries fifteen daemon bones.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('relanord', {
  name: 'a relanord',
  bodies: [756],
  hue: 0x817,
  hits: [400, 500],
  damage: [10, 15],
  str: 750,
  dex: 80,
  int: 80,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 50,
  skills: { 'Resisting Spells': 40.1 },
  armor: 50,
  resists: {
    physical: [45, 60],
    fire: [40, 60],
    cold: [25, 35],
    poison: [100, 100],
    energy: [30, 60],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  since: 'sa',
  poisonImmune: 4,
  sounds: { idle: 0xfd, anger: 0x26c, attack: 0x23b, hurt: 0x140, death: 0x211 },
  dispels: true,
  loot: [...lootPack('filthy rich'), { item: 'daemon bone', amount: 15 }],
});
