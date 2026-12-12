import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A clockwork scorpion, from Stygian Abyss on. Goes for people on sight.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clockwork scorpion', {
  name: 'a clockwork scorpion',
  since: 'sa',
  bodies: [717],
  hits: [151, 210],
  damage: [5, 10],
  str: 235,
  dex: 90,
  int: 35,
  stepSeconds: 0.8,
  wrestling: 65,
  tactics: 80,
  skills: { 'Resisting Spells': 40.1, Poisoning: 97.6 },
  resists: {
    physical: [80, 100],
    fire: [20, 30],
    cold: [60, 80],
    poison: [100, 100],
    energy: [10, 25],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sounds: { anger: 0x21d, attack: 0x232 },
  loot: [...lootPack('meager', 2)],
  // A made thing: it takes no food from the hand.
  eats: [],
});
