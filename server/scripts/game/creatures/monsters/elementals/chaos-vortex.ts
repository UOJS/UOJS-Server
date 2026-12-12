import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A chaos vortex. Goes for people on sight.
 * No poison up to lethal harms it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('chaos vortex', {
  name: 'a chaos vortex',
  bodies: [164],
  hue: 0x85a4,
  hits: [27000, 27000],
  damage: [21, 23],
  str: 450,
  dex: 200,
  int: 100,
  stepSeconds: 0.2,
  wrestling: 132,
  tactics: 120,
  skills: { 'Resisting Spells': 105 },
  resists: {
    physical: [65, 75],
    fire: [65, 75],
    cold: [65, 75],
    poison: [65, 75],
    energy: [65, 75],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sounds: { anger: 0x15, attack: 0x28 },
  loot: [...lootPack('filthy rich', 2)],
  onDeath: shameDrops,
  since: 'hs',
});
