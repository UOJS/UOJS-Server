import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A skeletal knight. Goes for people on sight.
 * It carries a piece of plate armour, a scimitar and a wooden shield.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeletal knight', {
  name: 'a skeletal knight',
  bodies: [147],
  hits: [118, 150],
  damage: [8, 18],
  str: 223,
  dex: 86,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 93,
  skills: { 'Resisting Spells': 72.6 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 451,
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    { item: [0x1410, 0x1415, 0x1414, 0x1413, 0x1411, 0x1412] }, // plate arms, chest, gloves, gorget, legs or helm
    { item: 'scimitar' },
    { item: 'wooden shield' },
  ],
});
