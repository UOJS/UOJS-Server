import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A patchwork skeleton. Goes for people on sight.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('patchwork skeleton', {
  name: 'a patchwork skeleton',
  bodies: [309],
  hits: [58, 72],
  damage: [18, 22],
  str: 108,
  dex: 83,
  int: 28,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 68,
  skills: { 'Resisting Spells': 82.6 },
  armor: 54,
  resists: {
    physical: [55, 65],
    fire: [50, 60],
    cold: [70, 80],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 85, cold: 15 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1165,
  loot: [...lootPack('meager')],
});
