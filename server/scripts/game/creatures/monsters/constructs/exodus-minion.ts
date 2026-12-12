import { creature, lootPack } from '@uojs/server/scripting';
import { exodusSlain } from './_exodus.ts';

/**
 * Exodus minion. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it. It carries a power crystal, an arcane gem and a
 * clockwork assembly, and one more of the three.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('exodus minion', {
  name: 'exodus minion',
  bodies: [757],
  hits: [511, 570],
  damage: [16, 22],
  str: 901,
  dex: 76,
  int: 76,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 95.1 },
  armor: 65,
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [15, 25],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0x218, anger: 0x26c, attack: 0x232, hurt: 0x140, death: 0x211 },
  dispels: true,
  // In its pack: a power crystal, an arcane gem and a clockwork assembly, and one more of them by chance.
  loot: [
    ...lootPack('average'),
    ...lootPack('rich'),
    { item: 0x1f1c },
    { item: 'arcane gem' },
    { item: 0x1ea8 },
    { item: [0x1f1c, 'arcane gem', 0x1ea8] },
  ],
  // From High Seas, what it leaves to the Exodus Encounter (game/features/exodus/): a Key, a mechanical component.
  onDeath: exodusSlain,
  since: 'td',
});
