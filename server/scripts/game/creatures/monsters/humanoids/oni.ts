import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { library } from '../../_monster-abilities.ts';

/**
 * An oni, of Tokuno, from Samurai Empire on. Goes for people on sight, casts spells.
 * It rummages through corpses. Its blows may burn with Angry Fire
 * (game/creatures/_monster-abilities.ts). Left out: the bonsai seed a third
 * carry, which this server's plants do not have.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('oni', {
  name: 'an oni',
  bodies: [241],
  hits: [401, 530],
  damage: [14, 20],
  str: 856,
  dex: 226,
  int: 183,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 94,
  anatomy: 90,
  skills: { 'Evaluating Intelligence': 112.6, Magery: 101.1, 'Resisting Spells': 92.6 },
  resists: {
    physical: [65, 80],
    fire: [50, 70],
    cold: [35, 50],
    poison: [45, 70],
    energy: [45, 65],
  },
  damageTypes: { physical: 70, fire: 10, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  sounds: { idle: 0x4e2, anger: 0x4e3, attack: 0x4e1, hurt: 0x4e4, death: 0x4e0 },
  since: 'se',
  abilities: [castsSpells(), library('AngryFire')],
  loot: [...lootPack('filthy rich', 3)],
});
