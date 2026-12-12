import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { shameDrops } from '../../../features/shame/_data.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * A mud pie. Goes for people on sight.
 * Its sticky skin slows its foe's swings (game/creatures/_monster-abilities.ts).
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * It carries one or two of a reagent, a gem or two, and an executioner's cap, a third of the time two.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mud pie', {
  name: 'a mud pie',
  bodies: [779],
  hue: 0x7dc,
  hits: [280, 340],
  damage: [9, 12],
  str: 175,
  dex: 85,
  int: 100,
  stepSeconds: 0.2,
  wrestling: 75,
  tactics: 75,
  skills: { 'Resisting Spells': 75 },
  resists: {
    physical: [30, 45],
    fire: [35, 40],
    cold: [30, 40],
    poison: [35, 45],
    energy: [40, 40],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 422,
  abilities: [library('StickySkin')],
  loot: [
    ...lootPack('rich'),
    { item: REAGENTS, amount: [1, 2] },
    ...lootPack('gems'),
    {
      item: ['amber', 'amethyst', 'citrine', 'diamond', 'emerald', 'ruby', 'sapphire'],
      chance: 0.5,
    },
    { item: 0x0f83 }, // executioner's cap
    { item: 0x0f83, chance: 0.33 },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
