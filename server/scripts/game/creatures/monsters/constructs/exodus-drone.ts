import { creature, lootPack } from '@uojs/server/scripting';
import { exodusSlain } from './_exodus.ts';

/**
 * Exodus Drone. Goes for people on sight.
 * No poison up to lethal harms it.
 * It carries a power crystal, an arcane gem and a clockwork assembly.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('exodus drone', {
  name: 'Exodus Drone',
  bodies: [756],
  hue: 0xa92,
  hits: [332, 389],
  damage: [13, 19],
  str: 602,
  dex: 81,
  int: 75,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 89,
  skills: { 'Resisting Spells': 89.6 },
  armor: 65,
  resists: {
    physical: [45, 55],
    fire: [40, 60],
    cold: [25, 35],
    poison: [25, 34],
    energy: [25, 35],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0x218, anger: 0x26c, attack: 0x232, hurt: 0x140, death: 0x211 },
  loot: [
    ...lootPack('average'),
    { item: 'power crystal' },
    { item: 'arcane gem' },
    { item: 'clockwork assembly' },
  ],
  since: 'hs',
  // From High Seas, what it leaves to the Exodus Encounter (game/features/exodus/): a Key, a mechanical component.
  onDeath: exodusSlain,
});
