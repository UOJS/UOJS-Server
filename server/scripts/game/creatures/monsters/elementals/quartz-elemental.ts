import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A quartz elemental. Fights only when it is attacked, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('quartz elemental', {
  name: 'a quartz elemental',
  bodies: [14],
  hue: 0xa0f,
  hits: [1000, 1100],
  damage: [14, 21],
  str: 250,
  dex: 75,
  int: 105,
  stepSeconds: 0.2,
  wrestling: 115,
  tactics: 105,
  skills: { 'Resisting Spells': 115 },
  resists: {
    physical: [30, 35],
    fire: [20, 30],
    cold: [20, 30],
    poison: [20, 30],
    energy: [15, 25],
  },
  damageTypes: { physical: 60, energy: 40 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 4,
  sound: 268,
  dispels: true,
  loot: [...lootPack('ultra rich')],
  onDeath: shameDrops,
  since: 'hs',
});
