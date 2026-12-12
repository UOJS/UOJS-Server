import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { library } from '../../_monster-abilities.ts';
import { shameDrops } from '../../../features/shame/_data.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A diseased blood elemental. Goes for people on sight, casts spells, leeches life with its blows, poisons with its blows (lethal), sends back what is summoned against it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * It carries seven to eleven of one reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('diseased blood elemental', {
  name: 'a diseased blood elemental',
  bodies: [159],
  hue: 0x6f3,
  hits: [2500, 2700],
  damage: [19, 27],
  str: 700,
  dex: 75,
  int: 350,
  stepSeconds: 0.4,
  wrestling: 130,
  tactics: 135,
  skills: {
    'Evaluating Intelligence': 122.5,
    Magery: 115,
    Meditation: 142.5,
    'Resisting Spells': 117.5,
    Poisoning: 100,
    'Detecting Hidden': 80,
    Parrying: 95,
  },
  armor: 60,
  resists: {
    physical: [65, 75],
    fire: [55, 65],
    cold: [50, 60],
    poison: [60, 70],
    energy: [50, 60],
  },
  damageTypes: { physical: 0, poison: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 278,
  dispels: true,
  abilities: [castsSpells(), library('LifeLeech'), poisonBite({ level: 4, chance: 0.5 })],
  loot: [
    ...lootPack('filthy rich', 2),
    ...lootPack('high scrolls', [1, 8]),
    { item: REAGENTS, amount: [7, 11] },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
