import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS } from '../../_tokuno-creatures.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * A shadow dweller. Goes for people on sight, casts spells, leeches life with its blows.
 * No poison up to lethal harms it. It rummages through corpses.
 * From Stygian Abyss on. It carries 17 to 24 of a necromancer's reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow dweller', {
  name: 'a shadow dweller',
  bodies: [740],
  hue: 0x1,
  hits: [103, 120],
  damage: [24, 26],
  str: 186,
  dex: 136,
  int: 291,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 80,
  skills: {
    'Evaluating Intelligence': 100,
    Magery: 75.1,
    Meditation: 90.1,
    'Resisting Spells': 90.1,
  },
  armor: 50,
  resists: {
    physical: [40, 60],
    fire: [20, 30],
    cold: [50, 60],
    poison: [55, 65],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, cold: 40, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  since: 'sa',
  rummages: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1521,
  abilities: [castsSpells(), library('LifeLeech')],
  loot: [
    ...lootPack('rich', 3),
    ...lootPack('medium scrolls', 2),
    { item: NECRO_REAGENTS, amount: [17, 24] },
  ],
});
