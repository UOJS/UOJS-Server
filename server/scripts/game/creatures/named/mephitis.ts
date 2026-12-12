import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { fromEra, library } from '../_monster-abilities.ts';

/**
 * Mephitis. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. From Stygian Abyss, with the webs
 * of that expansion, it throws webs about it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mephitis', {
  // A champion, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'Mephitis',
  bodies: [173],
  hits: [12000, 12000],
  damage: [21, 33],
  str: 753,
  dex: 201,
  int: 501,
  stepSeconds: 0.2,
  wrestling: 99,
  tactics: 99,
  skills: { 'Resisting Spells': 105.4 },
  armor: 80,
  resists: {
    physical: [75, 80],
    fire: [60, 70],
    cold: [60, 70],
    poison: [100, 100],
    energy: [60, 70],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 387,
  abilities: [poisonBite({ level: 4, chance: 0.5 }), fromEra('sa', library('Webbing'))],
  loot: [...lootPack('ultra rich', 4)],
});
