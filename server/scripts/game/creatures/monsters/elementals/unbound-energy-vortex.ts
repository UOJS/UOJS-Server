import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * An unbound energy vortex. Goes for people on sight.
 * No poison up to lethal harms it.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * One in five leaves a void core.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('unbound energy vortex', {
  name: 'an unbound energy vortex',
  bodies: [13],
  hits: [20000, 20000],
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
    energy: [100, 100],
  },
  damageTypes: { physical: 0, energy: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sounds: { anger: 0x15, attack: 0x28 },
  loot: [...lootPack('ultra rich', 2), { item: 'void core', chance: 0.2 }],
  onDeath: shameDrops,
  since: 'hs',
});
