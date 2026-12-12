import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A skeleton. Goes for people on sight.
 * No poison up to lesser harms it.
 * It carries a piece of bone armour.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeleton', {
  name: 'a skeleton',
  bodies: [50, 56],
  hits: [34, 48],
  damage: [3, 7],
  str: 68,
  dex: 66,
  int: 28,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 53,
  skills: { 'Resisting Spells': 52.6 },
  armor: 16,
  resists: { physical: [15, 20], fire: [5, 10], cold: [25, 40], poison: [25, 35], energy: [5, 15] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 0,
  sound: 1165,
  loot: [
    ...lootPack('poor'),
    { item: [0x144e, 0x144f, 0x1450, 0x1452, 0x1451] }, // bone arms, armour, gloves, leggings or helmet
  ],
});
