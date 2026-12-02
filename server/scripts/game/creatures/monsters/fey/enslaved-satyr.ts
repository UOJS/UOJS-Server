import { creature, lootPack } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';
import { satyrThink } from './_fey.ts';

/**
 * An enslaved satyr. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat. Its blows may burn with Angry
 * Fire (game/creatures/_monster-abilities.ts).
 * In a fight it plays songs of discord, of peace and of provocation (_fey.ts).
 * From Mondain's Legacy one in ten leaves a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved satyr', {
  name: 'an enslaved satyr',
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
  abilities: [fromEra('se', library('AngryFire'))],
  loot: [
    ...lootPack('rich'),
    ...lootPack('medium scrolls'),
    { item: 'pet parrot', chance: 0.1, since: 'ml' },
  ],
  onThink: satyrThink,
});
