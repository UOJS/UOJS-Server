import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';
import { colossalRage, restoreColossalRage } from '../../_monster-abilities.ts';

/**
 * A greater earth elemental. Goes for people on sight.
 * Struck, it may fly into a colossal rage (game/creatures/_monster-abilities.ts).
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater earth elemental', {
  name: 'a greater earth elemental',
  bodies: [14],
  hue: 0x477,
  hits: [500, 600],
  damage: [9, 16],
  str: 141,
  dex: 76,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 88,
  tactics: 80,
  skills: { 'Resisting Spells': 55 },
  armor: 34,
  resists: {
    physical: [50, 65],
    fire: [35, 45],
    cold: [35, 45],
    poison: [45, 55],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 268,
  abilities: [colossalRage()],
  onRestore: restoreColossalRage,
  loot: [...lootPack('rich')],
  onDeath: shameDrops,
  since: 'hs',
});
