import { creature, lootPack } from '@uojs/server/scripting';
import { exodusSlain } from './_exodus.ts';

/**
 * Exodus Juggernaut. Goes for people on sight.
 * No poison up to lethal harms it.
 * It carries a power crystal, an arcane gem and a clockwork assembly.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('exodus juggernaut', {
  name: 'Exodus Juggernaut',
  bodies: [752],
  hue: 0xa8e,
  hits: [1012, 1069],
  damage: [19, 25],
  str: 1536,
  dex: 96,
  int: 114,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 99.6 },
  armor: 65,
  resists: {
    physical: [60, 80],
    fire: [60, 80],
    cold: [20, 30],
    poison: [30, 40],
    energy: [40, 50],
  },
  damageTypes: { physical: 60, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0x218, anger: 0x26c, attack: 0x232, hurt: 0x140, death: 0x211 },
  loot: [
    ...lootPack('rich'),
    { item: 'power crystal' },
    { item: 'arcane gem' },
    { item: 'clockwork assembly' },
  ],
  since: 'hs',
  // From High Seas, what it leaves to the Exodus Encounter (game/features/exodus/): a Key, a mechanical component.
  onDeath: exodusSlain,
});
