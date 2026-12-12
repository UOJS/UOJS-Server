import { castsSpells, creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * Fairy Dragon, from Stygian Abyss on. Goes for people on sight, poisons with its blows (greater), casts a mystic's spells.
 * Its body yields 9 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fairy dragon', {
  name: 'Fairy Dragon',
  since: 'sa',
  bodies: [718],
  hits: [398, 403],
  damage: [15, 18],
  str: 535,
  dex: 100,
  int: 478,
  stepSeconds: 0.4,
  wrestling: 91,
  tactics: 64,
  skills: { 'Resisting Spells': 99.6, Mysticism: 105 },
  armor: 39,
  resists: {
    physical: [16, 30],
    fire: [41, 44],
    cold: [40, 49],
    poison: [40, 49],
    energy: [45, 47],
  },
  damageTypes: {},
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 9 },
  sound: 362,
  sounds: { idle: 0x5ec, anger: 0x616, attack: 0x5e9, hurt: 0x5eb, death: 0x5ea },
  abilities: [poisonBite({ level: 2, chance: 0.75 }), castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('medium scrolls', 2),
    { item: 'fairy dragon wing', chance: 0.25 },
    // The key to the Stygian Dragon's lair (game/features/peerless/sa.ts).
    { item: 'draconic orb', chance: 0.1 },
  ],
});
