import { creature, lootPack } from '@uojs/server/scripting';
import { exodusSlain } from './_exodus.ts';

/**
 * Exodus Minion Lord. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * It carries a power crystal, an arcane gem and a clockwork assembly.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('exodus minion lord', {
  name: 'Exodus Minion Lord',
  bodies: [763],
  hue: 0xa92,
  hits: [903, 957],
  damage: [19, 25],
  str: 1536,
  dex: 76,
  int: 78,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 100,
  skills: { 'Resisting Spells': 99.6 },
  armor: 65,
  resists: {
    physical: [65, 80],
    fire: [65, 80],
    cold: [20, 30],
    poison: [30, 40],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0x218, anger: 0x26c, attack: 0x232, hurt: 0x140, death: 0x211 },
  dispels: true,
  loot: [
    ...lootPack('average'),
    ...lootPack('rich'),
    { item: 'power crystal' },
    { item: 'arcane gem' },
    { item: 'clockwork assembly' },
  ],
  since: 'hs',
  // From High Seas, what it leaves to the Exodus Encounter (game/features/exodus/): a Key, a mechanical component.
  onDeath: exodusSlain,
});
