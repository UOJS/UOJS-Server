import { creature, lootPack } from '@uojs/server/scripting';
import { fromEra, howl, library } from '../../_monster-abilities.ts';

/**
 * A giant turkey. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat, 25 feathers. From Mondain's Legacy its
 * Essence of Disease and Howl of Cacophony (game/creatures/_monster-abilities.ts).
 * It came with High Seas, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant turkey', {
  name: 'a giant turkey',
  since: 'hs',
  bodies: [1026],
  hits: [25000, 25000],
  damage: [20, 30],
  str: 1300,
  dex: 215,
  int: 495,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 105,
  anatomy: 78,
  skills: { 'Resisting Spells': 92.5 },
  resists: {
    physical: [55, 70],
    fire: [70, 90],
    cold: [35, 45],
    poison: [45, 55],
    energy: [45, 55],
  },
  aggroRange: 0,
  flees: 0.2,
  carves: { meat: 1, feathers: 25, meatKind: 'bird' },
  sound: 1642,
  sounds: { anger: 0x66a, hurt: 0x66b, death: 0x66b },
  abilities: [fromEra('ml', library('EssenceOfDisease')), fromEra('ml', howl())],
  loot: [...lootPack('ultra rich')],
});
