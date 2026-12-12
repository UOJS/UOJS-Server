import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A predator hellcat. Goes for people on sight, breathes fire, hunts with its pack (feline).
 * It can be tamed, by a tamer of 90 or better. Its body yields 10 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('predator hell cat', {
  name: 'a predator hellcat',
  bodies: [127],
  hits: [97, 131],
  damage: [5, 17],
  str: 173,
  dex: 106,
  int: 88,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 58,
  skills: { 'Resisting Spells': 82.6, 'Detecting Hidden': 41.2 },
  armor: 30,
  resists: { physical: [25, 35], fire: [30, 40], energy: [5, 15] },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 90,
  petSlots: 2,
  carves: { hides: 10 },
  sound: 186,
  pack: 'feline',
  abilities: [fireBreath()],
  loot: [...lootPack('average')],
});
