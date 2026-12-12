import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A wind elemental. Fights only when it is attacked, casts spells, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * It carries three to five scrolls of the high circles.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wind elemental', {
  name: 'a wind elemental',
  bodies: [13],
  hue: 0x83e5,
  hits: [2500, 2600],
  damage: [15, 17],
  str: 415,
  dex: 205,
  int: 185,
  stepSeconds: 0.2,
  wrestling: 70,
  tactics: 70,
  skills: { 'Resisting Spells': 70, Magery: 70, 'Evaluating Intelligence': 70 },
  resists: {
    physical: [65, 75],
    fire: [55, 65],
    cold: [55, 65],
    poison: [100, 100],
    energy: [60, 75],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 4,
  sound: 655,
  dispels: true,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich'), ...lootPack('high scrolls', [3, 5])],
  onDeath: shameDrops,
  since: 'hs',
});
