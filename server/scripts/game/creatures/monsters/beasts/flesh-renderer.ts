import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A fleshrenderer. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('flesh renderer', {
  name: 'a fleshrenderer',
  bodies: [315],
  hits: [4500, 4500],
  damage: [16, 20],
  str: 431,
  dex: 206,
  int: 241,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 100,
  skills: { 'Resisting Spells': 157.6, 'Detecting Hidden': 100 },
  armor: 24,
  resists: {
    physical: [80, 90],
    fire: [50, 60],
    cold: [50, 60],
    poison: [100, 100],
    energy: [70, 80],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  poisonImmune: 4,
  sounds: { idle: 0x34c, anger: 0x34c, attack: 0x34c, hurt: 0x354, death: 0x354 },
  dispels: true,
  ignoresYoungProtection: true,
  loot: [...lootPack('ultra rich', 2)],
  since: 'aos',
});
