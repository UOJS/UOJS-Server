import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * A molten earth elemental. Goes for people on sight, breathes fire.
 * Its searing blows cauterize its foe's wounds (game/creatures/_monster-abilities.ts).
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * No bleeding harms it. It carries fertile dirt, a mandrake root and iron ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('molten earth elemental', {
  name: 'a molten earth elemental',
  bodies: [14],
  hue: 0x1ba,
  hits: [1200, 1400],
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
    physical: [50, 70],
    fire: [50, 60],
    cold: [40, 50],
    poison: [55, 65],
    energy: [50, 60],
  },
  damageTypes: { physical: 50, fire: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  abilities: [fireBreath(), library('SearingWounds')],
  loot: [
    ...lootPack('rich', 2),
    { item: 0x0f81, amount: [1, 4] }, // fertile dirt
    { item: 'mandrake root' },
    { item: 'iron ore', amount: 5 },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
