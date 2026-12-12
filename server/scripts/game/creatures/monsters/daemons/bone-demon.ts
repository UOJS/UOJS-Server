import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A bone demon. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bone demon', {
  name: 'a bone demon',
  bodies: [308],
  hits: [3600, 3600],
  damage: [34, 36],
  str: 1000,
  dex: 163,
  int: 196,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: {
    'Resisting Spells': 62.6,
    'Detecting Hidden': 100,
    Magery: 82.6,
    'Evaluating Intelligence': 82.6,
    Meditation: 100,
  },
  armor: 44,
  resists: {
    physical: [75, 75],
    fire: [60, 60],
    cold: [90, 90],
    poison: [100, 100],
    energy: [60, 60],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 1165,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 8)],
  since: 'aos',
});
