import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * Greater Poison Elemental, from Stygian Abyss on. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * It carries four nightshade and a lesser poison potion.
 * Three in a hundred leave a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater poison elemental', {
  name: 'Greater Poison Elemental',
  since: 'sa',
  bodies: [162],
  hue: 0x29b,
  hits: [650, 702],
  damage: [12, 18],
  str: 736,
  dex: 199,
  int: 671,
  stepSeconds: 0.4,
  wrestling: 82,
  tactics: 90,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 88.6,
    Meditation: 93,
    Poisoning: 107.5,
    'Resisting Spells': 89.2,
    'Detecting Hidden': 71.5,
  },
  armor: 70,
  resists: {
    physical: [60, 70],
    fire: [20, 30],
    cold: [20, 30],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, poison: 90 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 263,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.75 })],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('medium scrolls'),
    { item: 0x0f88, amount: 4 },
    { item: 'lesser poison potion' },
    { item: 'lucky coin', chance: 0.03 },
  ],
});
