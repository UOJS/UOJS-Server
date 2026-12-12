import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Drelgor the Impaler. Goes for people on sight.
 * It came with Mondain's Legacy, and is in no era before it.
 * It carries a scimitar, a wooden shield and one piece of bone armour.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('drelgor', {
  name: 'Drelgor the Impaler',
  since: 'ml',
  bodies: [147],
  hits: [131, 136],
  damage: [6, 8],
  str: 132,
  dex: 88,
  int: 52,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Resisting Spells': 60 },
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
    { item: 'scimitar' },
    { item: 'wooden shield' },
    { item: ['bone arms', 'bone chest', 'bone gloves', 'bone legs', 'bone helm'] },
  ],
});
