import { creature, lootPack } from '@uojs/server/scripting';
import { satyrThink } from './_fey.ts';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A satyr, from Mondain's Legacy on. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat.
 * In a fight it plays songs of discord, of peace and of provocation (_fey.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('satyr', {
  name: 'a satyr',
  since: 'ml',
  bodies: [271],
  hits: [350, 400],
  damage: [13, 24],
  str: 186,
  dex: 260,
  int: 162,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: {
    'Resisting Spells': 60,
    Musicianship: 100,
    Discordance: 100,
    Provocation: 100,
    Peacemaking: 100,
  },
  armor: 28,
  resists: {
    physical: [55, 60],
    fire: [25, 35],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  flees: 0.2,
  carves: { meat: 1 },
  sound: 1414,
  loot: [arcanistScrolls(0, 1), ...lootPack('rich'), ...lootPack('medium scrolls')],
  onThink: satyrThink,
});
