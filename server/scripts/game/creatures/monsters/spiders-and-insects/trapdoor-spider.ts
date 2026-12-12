import { creature, lootPack } from '@uojs/server/scripting';
import { ambush, ambushThink } from '../../_stygian-creatures.ts';

/**
 * A trapdoor spider, from Stygian Abyss on. Goes for people on sight.
 * Out of a fight it hides now and then, to take its prey by surprise.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('trapdoor spider', {
  name: 'a trapdoor spider',
  since: 'sa',
  bodies: [737],
  hits: [125, 144],
  damage: [15, 18],
  str: 102,
  dex: 164,
  int: 40,
  stepSeconds: 0.4,
  wrestling: 94,
  tactics: 76,
  anatomy: 3,
  skills: { 'Resisting Spells': 52.7, Poisoning: 72, Hiding: 115.1, Stealth: 115.1 },
  resists: {
    physical: [0, 0],
    fire: [30, 35],
    cold: [30, 35],
    poison: [40, 45],
    energy: [95, 100],
  },
  damageTypes: { physical: 20, poison: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x645, anger: 0x642, hurt: 0x644, death: 0x643 },
  abilities: [ambush()],
  onThink: ambushThink,
  loot: [...lootPack('rich')],
});
