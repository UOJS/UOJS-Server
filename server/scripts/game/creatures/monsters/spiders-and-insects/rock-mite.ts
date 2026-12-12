import { creature, lootPack } from '@uojs/server/scripting';
import { library } from '../../_monster-abilities.ts';

/**
 * A rock mite. Goes for people on sight.
 * Its tail swipe stuns or confuses (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rock mite', {
  name: 'a rock mite',
  bodies: [787],
  hue: 0x9c4,
  hits: [803, 817],
  damage: [12, 19],
  str: 744,
  dex: 135,
  int: 85,
  stepSeconds: 0.4,
  wrestling: 101,
  tactics: 99,
  skills: { 'Resisting Spells': 104.1, Parrying: 95, 'Detecting Hidden': 42.9 },
  armor: 40,
  resists: {
    physical: [50, 59],
    fire: [80, 90],
    cold: [52, 59],
    poison: [80, 85],
    energy: [80, 90],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1006,
  sounds: { idle: 0x5a, anger: 0x5a, attack: 0x164, hurt: 0x187, death: 0x1ba },
  abilities: [library('TailSwipe')],
  loot: [...lootPack('filthy rich', 2), ...lootPack('average'), ...lootPack('gems', [1, 5])],
  since: 'hs',
});
