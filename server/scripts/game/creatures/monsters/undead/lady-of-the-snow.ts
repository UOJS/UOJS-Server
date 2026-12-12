import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { coldWind } from '../../_monster-abilities.ts';

/**
 * A lady of the snow, of Tokuno, from Samurai Empire on. Goes for people on
 * sight, casts spells. She carries three of one reagent and a necklace.
 * It rummages through corpses. She knows Necromancy as well as Magery, and
 * casts as a necromage does (castsSpells): her Necro spells are the fewer of
 * Publish 36 ("Lady of the Snow now casts fewer types of Necro spells"), in
 * every era, nothing saying which others she had before. Left out: the bonsai
 * seed one in four carries, which this server's plants do not have. Her Cold Wind
 * freezes her foe (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lady of the snow', {
  name: 'a lady of the snow',
  bodies: [252],
  hits: [596, 625],
  damage: [13, 20],
  str: 291,
  dex: 116,
  int: 483,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: { Magery: 102.6, 'Resisting Spells': 97.6, Necromancy: 100, 'Spirit Speak': 100 },
  resists: {
    physical: [45, 55],
    fire: [40, 55],
    cold: [70, 90],
    poison: [60, 70],
    energy: [65, 85],
  },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  bleedImmune: true,
  sound: 1154,
  sounds: { death: 0x370 },
  abilities: [castsSpells(), coldWind()],
  since: 'se',
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    { item: REAGENTS, amount: 3 },
    { item: 0x1085 }, // necklace
  ],
});
