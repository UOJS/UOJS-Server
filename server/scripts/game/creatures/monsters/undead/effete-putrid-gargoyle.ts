import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An Effete putrid gargoyle, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('effete putrid gargoyle', {
  name: 'an Effete putrid gargoyle',
  since: 'sa',
  bodies: [4],
  hits: [110, 111],
  damage: [8, 18],
  str: 218,
  dex: 93,
  int: 43,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 66,
  anatomy: 7,
  skills: { 'Resisting Spells': 62.8 },
  armor: 32,
  resists: { physical: [30, 35], fire: [25, 35], cold: [5, 10], poison: [15, 25] },
  damageTypes: { physical: 60, cold: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  loot: [...lootPack('average', 2), ...lootPack('medium scrolls'), ...lootPack('gems', [1, 4])],
});
