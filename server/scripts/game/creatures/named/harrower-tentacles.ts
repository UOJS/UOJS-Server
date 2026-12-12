import { creature, lootPack } from '@uojs/server/scripting';
import { reflectsSpells } from '../../magic/_spell-wards.ts';

/**
 * Tentacles of the harrower. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it. Every harmful spell aimed at it is turned
 * back on whoever cast it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('harrower tentacles', {
  // A champion, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'tentacles of the harrower',
  bodies: [129],
  hits: [541, 600],
  damage: [13, 20],
  str: 951,
  dex: 133,
  int: 1101,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { Meditation: 100, 'Resisting Spells': 130.1, Swordsmanship: 95.1 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [35, 45],
    cold: [35, 45],
    poison: [35, 45],
    energy: [35, 45],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  dispels: true,
  abilities: [reflectsSpells()],
  loot: [
    ...lootPack('filthy rich', 2),
    ...lootPack('medium scrolls', 3),
    ...lootPack('high scrolls', 2),
  ],
  sounds: { idle: 0x101, anger: 0x5e, attack: 0, hurt: 0x289, death: 0x1c2 },
});
