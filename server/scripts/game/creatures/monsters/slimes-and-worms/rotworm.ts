import { creature, lootPack } from '@uojs/server/scripting';
import { bloodDisease } from '../../_stygian-creatures.ts';

/**
 * A rotworm, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 2 meat.
 * Its bite may give blood disease.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rotworm', {
  name: 'a rotworm',
  since: 'sa',
  bodies: [732],
  hits: [200, 250],
  damage: [1, 5],
  str: 250,
  dex: 80,
  int: 18,
  stepSeconds: 0.5,
  wrestling: 50,
  tactics: 25,
  skills: { 'Resisting Spells': 25 },
  resists: {
    physical: [35, 45],
    fire: [30, 40],
    cold: [25, 35],
    poison: [65, 75],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 2 },
  sounds: { idle: 0x62d, anger: 0x62d, attack: 0x62a, hurt: 0x62c, death: 0x62b },
  abilities: [bloodDisease()],
  loot: [...lootPack('meager')],
});
