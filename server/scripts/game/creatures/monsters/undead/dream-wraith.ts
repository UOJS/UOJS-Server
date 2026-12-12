import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A Dream Wraith. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * It carries ten of one reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dream wraith', {
  name: 'a Dream Wraith',
  bodies: [740],
  hits: [550, 650],
  damage: [18, 25],
  str: 250,
  dex: 150,
  int: 650,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 75,
  anatomy: 5,
  skills: {
    Necromancy: 110,
    'Spirit Speak': 110,
    'Evaluating Intelligence': 110,
    Magery: 110,
    Meditation: 105,
    'Resisting Spells': 135,
  },
  armor: 28,
  resists: {
    physical: [55, 65],
    fire: [40, 50],
    cold: [30, 50],
    poison: [40, 50],
    energy: [20, 30],
  },
  damageTypes: { physical: 10, cold: 45, energy: 45 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1154,
  sounds: { idle: 0x5f4, anger: 0x5f1, hurt: 0x5f3, death: 0x5f2 },
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), { item: REAGENTS, amount: 10 }],
});
