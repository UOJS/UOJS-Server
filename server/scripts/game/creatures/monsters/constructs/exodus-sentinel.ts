import { creature, lootPack } from '@uojs/server/scripting';
import { exodusSlain } from './_exodus.ts';

/**
 * Exodus Sentinel. Goes for people on sight.
 * No poison up to lethal harms it.
 * It carries a power crystal, an arcane gem and a clockwork assembly.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('exodus sentinel', {
  name: 'Exodus Sentinel',
  bodies: [763],
  hue: 0xa92,
  hits: [516, 564],
  damage: [16, 22],
  str: 894,
  dex: 86,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 96,
  skills: { 'Resisting Spells': 95.6 },
  armor: 65,
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [25, 35],
    poison: [25, 35],
    energy: [25, 35],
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
