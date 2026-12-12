import { creature, castsSpells, manaDrain } from '@uojs/server/scripting';

/**
 * A maddening horror, from Stygian Abyss on. Goes for people on sight, casts spells, drains mana with its blows.
 * One in five leaves vile tentacles.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('maddening horror', {
  name: 'a maddening horror',
  since: 'sa',
  bodies: [721],
  hits: [660, 660],
  damage: [15, 27],
  str: 280,
  dex: 90,
  int: 850,
  stepSeconds: 0.4,
  wrestling: 83,
  tactics: 98,
  skills: {
    'Evaluating Intelligence': 125,
    Magery: 125,
    Meditation: 105,
    'Resisting Spells': 187.5,
    Poisoning: 110,
    'Detecting Hidden': 100,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  resists: {
    physical: [55, 65],
    fire: [20, 30],
    cold: [50, 60],
    poison: [40, 50],
    energy: [50, 60],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x611, anger: 0x60e, hurt: 0x610, death: 0x60f },
  abilities: [castsSpells(), manaDrain()],
  loot: [{ item: 'vile tentacles', chance: 0.2 }],
});
