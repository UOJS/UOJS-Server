import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A poison elemental. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * No bleeding harms it. It carries four nightshade and a lesser poison potion.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shame greater poison elemental', {
  name: 'a poison elemental',
  bodies: [162],
  hue: 0x8056,
  hits: [950, 1050],
  damage: [16, 19],
  str: 450,
  dex: 173,
  int: 425,
  stepSeconds: 0.4,
  wrestling: 108,
  tactics: 105,
  skills: {
    'Evaluating Intelligence': 95,
    Magery: 100,
    Meditation: 110,
    Poisoning: 95.1,
    'Resisting Spells': 115,
    'Detecting Hidden': 85.1,
    Parrying: 90,
  },
  armor: 70,
  resists: {
    physical: [60, 70],
    fire: [50, 60],
    cold: [50, 60],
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
    ...lootPack('ultra rich'),
    ...lootPack('filthy rich'),
    { item: 'nightshade', amount: 4 },
    { item: 'lesser poison potion' },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
