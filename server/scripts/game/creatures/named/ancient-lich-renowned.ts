import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Ancient Lich, from Stygian Abyss on. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ancient lich renowned', {
  name: 'Ancient Lich',
  since: 'sa',
  bodies: [78],
  hits: [2000, 2500],
  damage: [15, 27],
  str: 278,
  dex: 106,
  int: 1006,
  stepSeconds: 0.2,
  wrestling: 88,
  tactics: 95,
  skills: {
    'Evaluating Intelligence': 125.1,
    Magery: 125.1,
    Meditation: 100.6,
    'Resisting Spells': 187.6,
  },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [25, 30],
    cold: [50, 60],
    poison: [50, 60],
    energy: [25, 30],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(['spined bloodworm bracers', 'defender of the magus'], ['summoners kilt']),
  bleedImmune: true,
  poisonImmune: 4,
  sound: 412,
  sounds: { idle: 0x19d, anger: 0x175, attack: 0xe2, hurt: 0x28b, death: 0x108 },
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2)],
});
