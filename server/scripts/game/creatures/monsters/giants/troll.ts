import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A troll. Goes for people on sight.
 * Its body yields 2 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('troll', {
  name: 'a troll',
  bodies: [53, 54],
  hits: [106, 123],
  damage: [8, 14],
  str: 191,
  dex: 56,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Resisting Spells': 52.6 },
  armor: 40,
  resists: { physical: [35, 45], fire: [25, 35], cold: [15, 25], poison: [5, 15], energy: [5, 15] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 2 },
  sound: 461,
  loot: [...lootPack('average')],
});
