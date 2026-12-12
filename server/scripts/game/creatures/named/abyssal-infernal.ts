import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { abyssalInfernal } from '../_sa-champions.ts';

/**
 * Abyssal Infernal, from Stygian Abyss on: the champion of Terror, in the
 * Abyssal Lair (Publish 60, the expansion's own, lists it among its champion
 * spawns). Goes for people on sight, casts spells. No poison up to lethal
 * harms it. Its fiendish calling, meteors, condemnation and mark of one are
 * in creatures/_sa-champions.ts. One time in two it leaves its horn or a
 * Nether Cyclone scroll.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('abyssal infernal', {
  name: 'Abyssal Infernal',
  since: 'sa',
  bodies: [713],
  hits: [30000, 30000],
  damage: [11, 18],
  str: 1250,
  dex: 113,
  int: 650,
  stepSeconds: 0.2,
  wrestling: 115,
  tactics: 120,
  anatomy: 115,
  skills: { Magery: 135, 'Evaluating Intelligence': 130, 'Resisting Spells': 120, Meditation: 100 },
  armor: 40,
  resists: {
    physical: [50, 60],
    fire: [60, 70],
    cold: [50, 60],
    poison: [30, 40],
    energy: [70, 80],
  },
  damageTypes: { physical: 60, fire: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  abilities: [castsSpells(), abyssalInfernal()],
  // One time in two, its horn (the graphic's own name, 1031703) or a Nether Cyclone scroll.
  loot: [...lootPack('super boss', 4), { item: [0x2db7, 0x2dac], chance: 0.5 }],
  sounds: { idle: 0x5d7, attack: 0x5d4, hurt: 0x5d6, death: 0x5d5 },
  carves: { scales: { amount: 20, colour: 'all' } },
});
