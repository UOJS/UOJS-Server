import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { dryadThink } from './_fey.ts';

/**
 * A dryad, from Mondain's Legacy on. Goes on sight only for those whose karma is below nothing, casts spells.
 * Its body yields 1 meat.
 * Those who fight near it forget the battle at the sight of it, and now and
 * then a man finds his clothing too confining (_fey.ts).
 * It is named as the innocent are, and may be fought with no crime in it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mldryad', {
  name: 'a dryad',
  since: 'ml',
  bodies: [266],
  hits: [304, 321],
  damage: [11, 20],
  str: 141,
  dex: 160,
  int: 266,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 75,
  anatomy: 0,
  skills: { Meditation: 85, 'Evaluating Intelligence': 75, Magery: 75, 'Resisting Spells': 110 },
  armor: 28,
  resists: {
    physical: [40, 50],
    fire: [15, 25],
    cold: [40, 45],
    poison: [30, 40],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  notoriety: 'innocent',
  initialInnocent: true,
  carves: { meat: 1 },
  sound: 1403,
  abilities: [castsSpells()],
  loot: [...lootPack('rich')],
  onThink: dryadThink,
});
