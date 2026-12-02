import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { coldWind } from '../../_monster-abilities.ts';

/**
 * A lady of the snow, of Tokuno, from Samurai Empire on. Goes for people on
 * sight, casts spells. She carries three of one reagent and a necklace.
 * It rummages through corpses. Left out, as of later eras: the Necromancy
 * she was later given and the necromancer-mage's casting that came with it
 * (she casts Magery, as she does in Samurai Empire), and the bonsai seed one
 * in four carries, which this server's plants do not have. Her Cold Wind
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
  skills: { Magery: 102.6, 'Resisting Spells': 97.6 },
  resists: {
    physical: [45, 55],
    fire: [40, 55],
    cold: [70, 90],
    poison: [60, 70],
    energy: [65, 85],
  },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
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
