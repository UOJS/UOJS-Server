import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An orcish lord. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses. One an orc brute
 * calls to its side (game/creatures/monsters/humanoids/orc-brute.ts), for the
 * fight: never saved, so a restart ends it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('spawned orcish lord', {
  name: 'an orcish lord',
  bodies: [138],
  hits: [95, 123],
  damage: [4, 14],
  str: 181,
  dex: 103,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 83,
  skills: { 'Resisting Spells': 77.6, Swordsmanship: 72.6 },
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1114,
  loot: [...lootPack('meager'), ...lootPack('average')],
});
