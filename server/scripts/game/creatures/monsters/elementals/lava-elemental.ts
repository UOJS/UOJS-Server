import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A lava elemental, from Stygian Abyss on. Goes for people on sight, casts spells.
 * It carries four nightshade, five sulfurous ash and a lesser poison potion.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lava elemental', {
  name: 'a lava elemental',
  since: 'sa',
  bodies: [720],
  hits: [270, 290],
  damage: [12, 18],
  str: 478,
  dex: 175,
  int: 395,
  stepSeconds: 0.4,
  wrestling: 79,
  tactics: 87,
  skills: {
    'Evaluating Intelligence': 88.7,
    Magery: 86.4,
    Meditation: 108.9,
    'Resisting Spells': 104.1,
    Poisoning: 95,
    'Detecting Hidden': 75.1,
  },
  resists: {
    physical: [60, 70],
    fire: [20, 30],
    cold: [20, 30],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, fire: 90 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x60d, attack: 0x60a, hurt: 0x60c, death: 0x60b },
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich', 3),
    ...lootPack('gems', 2),
    ...lootPack('medium scrolls'),
    { item: 0x0f88, amount: 4 },
    { item: 0x0f8c, amount: 5 },
    { item: 'lesser poison potion' },
  ],
});
