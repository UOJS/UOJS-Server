import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Malefic, from Mondain's Legacy on. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * Its body may hold a pet parrot (one in ten).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('malefic', {
  name: 'Malefic',
  since: 'ml',
  bodies: [11],
  hue: 0x455,
  hits: [600, 747],
  damage: [15, 22],
  str: 247,
  dex: 175,
  int: 370,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 98,
  skills: {
    'Evaluating Intelligence': 112.7,
    Magery: 110.8,
    'Resisting Spells': 87.4,
    Poisoning: 80,
    'Detecting Hidden': 55,
    Meditation: 0,
  },
  armor: 36,
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [40, 49],
    poison: [100, 100],
    energy: [41, 48],
  },
  damageTypes: { physical: 20, poison: 80 },
  aggroRange: 10,
  poisonImmune: 4,
  sound: 1170,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.5 })],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 3), { item: 'pet parrot', chance: 0.1 }],
});
