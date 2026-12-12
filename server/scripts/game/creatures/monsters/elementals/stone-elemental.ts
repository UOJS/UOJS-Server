import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { shameDrops } from '../../../features/shame/_data.ts';
import { colossalRage, restoreColossalRage } from '../../_monster-abilities.ts';

/**
 * A stone elemental. Goes for people on sight.
 * Struck, it may fly into a colossal rage (game/creatures/_monster-abilities.ts).
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * No bleeding harms it. It carries fertile dirt, a mandrake root, iron ore, one or two of a reagent, a gem or two, granite and sand.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stone elemental', {
  name: 'a stone elemental',
  bodies: [14],
  hue: 0x961,
  hits: [900, 1000],
  damage: [15, 17],
  str: 175,
  dex: 95,
  int: 105,
  stepSeconds: 0.4,
  wrestling: 89,
  tactics: 88,
  skills: { 'Resisting Spells': 100 },
  armor: 34,
  resists: {
    physical: [60, 65],
    fire: [50, 60],
    cold: [45, 55],
    poison: [55, 60],
    energy: [45, 55],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  abilities: [colossalRage()],
  onRestore: restoreColossalRage,
  loot: [
    ...lootPack('filthy rich', 2),
    { item: 0x0f81, amount: [1, 4] }, // fertile dirt
    { item: 'mandrake root' },
    { item: 'iron ore', amount: 5 },
    { item: REAGENTS, amount: [1, 2] },
    ...lootPack('gems'),
    {
      item: ['amber', 'amethyst', 'citrine', 'diamond', 'emerald', 'ruby', 'sapphire'],
      chance: 0.5,
    },
    { item: 'granite' },
    { item: 'sand' },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
