import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A bone knight. Goes for people on sight.
 * It carries a piece of plate armour, a scimitar and a wooden shield.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bone knight', {
  name: 'a bone knight',
  bodies: [57],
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
    {
      item: [
        'plate arms',
        'plate chest',
        'plate gloves',
        'plate gorget',
        'plate legs',
        'plate helm',
      ],
    },
    { item: 'scimitar' },
    { item: 'wooden shield' },
  ],
});
