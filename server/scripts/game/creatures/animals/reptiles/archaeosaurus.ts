import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An archaeosaurus, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * lightning quick winged biped". Goes for people on sight. Its moves are
 * Bleed Attack and Talon Strike (game/creatures/_creature-moves.ts). Its body yields 1 meat
 * and 7 hides.
 *
 * Left out: the publish's "dangerous venomous spit", which no source gives
 * numbers for.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('archaeosaurus', {
  name: 'an archaeosaurus',
  bodies: [1287],
  hits: [1818, 2500],
  damage: [14, 16],
  str: 413,
  dex: 311,
  int: 213,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: {
    'Resisting Spells': 107.5,
    'Detecting Hidden': 65,
    'Evaluating Intelligence': 100,
    Ninjitsu: 120,
  },
  resists: {
    physical: [2, 3],
    fire: [4, 5],
    cold: [2, 3],
    poison: [3, 4],
    energy: [3, 3],
  },
  damageTypes: { poison: 50, fire: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 8100,
  karma: -8100,
  treasureLevel: 1,
  carves: { meat: 1, hides: 7, dragonBlood: 6 },
  sound: 422,
  loot: [...lootPack('filthy rich', 2)],
  since: 'tol',
});
