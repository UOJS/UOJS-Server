import { creature, lootPack } from '@uojs/server/scripting';
import { solenSpoils } from './_solen.ts';

/**
 * A black solen worker. Goes for people on sight.
 *
 * It carries zoogi fungus (_solen.ts), and leaves a friend of its colony
 * alone (game/features/solen-hives/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('black solen worker', {
  name: 'a black solen worker',
  bodies: [805],
  hue: 0x453,
  hits: [58, 72],
  damage: [5, 7],
  str: 108,
  dex: 93,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 65,
  skills: { 'Resisting Spells': 60 },
  armor: 28,
  resists: {
    physical: [25, 30],
    fire: [20, 30],
    cold: [10, 20],
    poison: [10, 20],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 959,
  sounds: { idle: 0x269, anger: 0x269, attack: 0x186, hurt: 0x1be, death: 0x8e },
  gold: [100, 279],
  loot: [...lootPack('gems', [1, 2])],
  onDeath: solenSpoils(1),
  since: 'lbr',
});
