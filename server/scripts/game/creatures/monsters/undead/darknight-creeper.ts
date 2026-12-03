import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A darknight creeper. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('darknight creeper', {
  name: 'a darknight creeper',
  bodies: [313],
  hits: [4000, 4000],
  damage: [22, 26],
  str: 316,
  dex: 106,
  int: 316,
  stepSeconds: 0.4,
  wrestling: 91,
  tactics: 100,
  skills: {
    'Resisting Spells': 90.5,
    Poisoning: 120,
    'Detecting Hidden': 100,
    Magery: 116.3,
    'Evaluating Intelligence': 119.1,
    Meditation: 150,
  },
  armor: 34,
  resists: {
    physical: [60, 60],
    fire: [60, 60],
    cold: [100, 100],
    poison: [90, 90],
    energy: [75, 75],
  },
  damageTypes: { physical: 85, poison: 15 },
  aggroRange: 10,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 224,
  ignoresYoungProtection: true,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('ultra rich', 2)],
  since: 'aos',
});
