import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';
import { fireAura, shameDrops } from '../../../features/shame/_data.ts';

/**
 * A flame elemental. Fights only when it is attacked, casts spells, breathes fire, sends back what is summoned against it.
 * No poison up to lethal harms it. Its heat burns those near it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * It carries five sulfurous ash.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('flame elemental', {
  name: 'a flame elemental',
  bodies: [15],
  hue: 0x489,
  hits: [700, 800],
  damage: [13, 15],
  str: 440,
  dex: 185,
  int: 155,
  stepSeconds: 0.2,
  wrestling: 105,
  tactics: 110,
  skills: {
    'Resisting Spells': 115,
    Magery: 122.5,
    'Evaluating Intelligence': 115,
    Meditation: 100,
    Parrying: 110,
  },
  resists: {
    physical: [40, 60],
    fire: [100, 100],
    cold: [30, 40],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 25, fire: 75 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 4,
  sound: 838,
  dispels: true,
  abilities: [castsSpells(), fireBreath(), fireAura()],
  loot: [...lootPack('ultra rich'), { item: 0x0f8c, amount: 5 }],
  onDeath: shameDrops,
  since: 'hs',
});
