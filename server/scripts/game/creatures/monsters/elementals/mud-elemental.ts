import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';
import { colossalRage, restoreColossalRage } from '../../_monster-abilities.ts';

/**
 * A mud elemental. Goes for people on sight.
 * Struck, it may fly into a colossal rage (game/creatures/_monster-abilities.ts).
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * No bleeding harms it. It carries fertile dirt, a mandrake root, iron ore and an executioner's cap.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mud elemental', {
  name: 'a mud elemental',
  bodies: [14],
  hue: 0x21e,
  hits: [650, 850],
  damage: [17, 19],
  str: 475,
  dex: 76,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 100,
  skills: { 'Resisting Spells': 100, Parrying: 120 },
  armor: 34,
  resists: {
    physical: [50, 65],
    fire: [55, 65],
    cold: [45, 50],
    poison: [55, 65],
    energy: [50, 60],
  },
  damageTypes: { physical: 50, fire: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  abilities: [colossalRage()],
  onRestore: restoreColossalRage,
  loot: [
    ...lootPack('rich', 2),
    { item: 0x0f81, amount: [1, 4] }, // fertile dirt
    { item: 'mandrake root' },
    { item: 'iron ore', amount: 5 },
    { item: 0x0f81 },
    { item: 0x0f83 }, // executioner's cap
  ],
  onDeath: shameDrops,
  since: 'hs',
});
