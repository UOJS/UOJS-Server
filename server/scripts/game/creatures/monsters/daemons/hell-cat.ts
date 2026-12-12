import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A hell cat. Goes for people on sight, breathes fire, hunts with its pack (feline).
 * It can be tamed, by a tamer of 71.1 or better. Its body yields 10 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hell cat', {
  name: 'a hell cat',
  bodies: [201],
  hits: [48, 67],
  damage: [6, 12],
  str: 76,
  dex: 101,
  int: 49,
  stepSeconds: 0.4,
  wrestling: 35,
  tactics: 48,
  skills: { 'Resisting Spells': 52.6 },
  armor: 30,
  resists: { physical: [25, 35], fire: [80, 90], energy: [15, 20] },
  damageTypes: { physical: 40, fire: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 71.1,
  carves: { hides: 10 },
  sound: 105,
  pack: 'feline',
  abilities: [fireBreath()],
  loot: [...lootPack('meager')],
});
