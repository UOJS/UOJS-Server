import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A clay golem. Goes for people on sight.
 * No poison up to lethal harms it. It carries an executioner's cap.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clay golem', {
  name: 'a clay golem',
  bodies: [752],
  hue: 0x28e,
  hits: [700, 900],
  damage: [13, 24],
  str: 525,
  dex: 125,
  int: 125,
  stepSeconds: 0.8,
  wrestling: 95,
  tactics: 100,
  skills: { 'Resisting Spells': 175, Parrying: 75, 'Detecting Hidden': 75 },
  resists: {
    physical: [45, 55],
    cold: [45, 55],
    energy: [35, 45],
    fire: [50, 60],
    poison: [99, 99],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { anger: 0x21d, attack: 0x232 },
  loot: [...lootPack('rich', 2), { item: 'executioners cap' }],
  onDeath: shameDrops,
  since: 'hs',
});
