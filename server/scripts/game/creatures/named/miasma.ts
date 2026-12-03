import { creature, lootPack } from '@uojs/server/scripting';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Miasma, from Mondain's Legacy on. Goes for people on sight, hunts with its pack (arachnid).
 * No poison up to greater harms it. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('miasma', {
  name: 'Miasma',
  since: 'ml',
  bodies: [48],
  hue: 0x8fd,
  hits: [272, 2000],
  damage: [20, 30],
  str: 551,
  dex: 287,
  int: 203,
  stepSeconds: 0.4,
  wrestling: 69,
  tactics: 105,
  skills: { Poisoning: 136.1, 'Resisting Spells': 76.1 },
  armor: 28,
  resists: {
    physical: [50, 54],
    fire: [40, 45],
    cold: [50, 55],
    poison: [70, 80],
    energy: [40, 45],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  poisonImmune: 2,
  carves: { meat: 1 },
  sound: 397,
  pack: 'arachnid',
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2)],
  // One time in 40, one of 18 pieces of the item sets in its body.
  onDeath: setPieceDrop(0.025, [
    'myrmidon gloves',
    'myrmidon gorget',
    'myrmidon legs',
    'myrmidon arms',
    'paladin arms',
    'paladin gorget',
    'leafweave legs',
    'death chest',
    'death gloves',
    'death legs',
    'greymist gloves',
    'greymist arms',
    'assassin chest',
    'assassin arms',
    'hunter gloves',
    'hunter legs',
    'greymist legs',
    'myrmidon chest',
  ]),
});
