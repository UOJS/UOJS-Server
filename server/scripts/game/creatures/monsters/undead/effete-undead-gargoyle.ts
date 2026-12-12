import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An Effete Undead Gargoyle, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('effete undead gargoyle', {
  name: 'an Effete Undead Gargoyle',
  since: 'sa',
  bodies: [722],
  hits: [65, 70],
  damage: [3, 7],
  str: 63,
  dex: 63,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 52.5 },
  armor: 32,
  resists: {
    physical: [20, 20],
    fire: [5, 10],
    cold: [25, 30],
    poison: [25, 25],
    energy: [14, 15],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  loot: [...lootPack('meager')],
});
