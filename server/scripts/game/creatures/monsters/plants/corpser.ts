import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A corpser. Goes for people on sight.
 * No poison up to lesser harms it.
 * It carries three mandrake roots, and ten logs, or one time in four ten boards.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('corpser', {
  name: 'a corpser',
  bodies: [8],
  hits: [94, 108],
  damage: [10, 23],
  str: 168,
  dex: 36,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 53,
  skills: { 'Resisting Spells': 17.6 },
  armor: 18,
  resists: { physical: [15, 20], fire: [15, 25], cold: [10, 20], poison: [20, 30] },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 0,
  sound: 684,
  loot: [
    ...lootPack('meager'),
    { item: ['board', 'log', 'log', 'log'], amount: 10 },
    { item: 0x0f86, amount: 3 },
  ],
});
