import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A hell hound. Goes for people on sight, breathes fire, hunts with its pack (canine).
 * It can be tamed, by a tamer of 85.5 or better. Its body yields 1 meat.
 * It carries five sulfurous ash.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hell hound', {
  name: 'a hell hound',
  bodies: [98],
  hits: [130, 300],
  damage: [11, 17],
  str: 225,
  dex: 190,
  int: 105,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 40,
  anatomy: 3,
  skills: { 'Resisting Spells': 37.5 },
  armor: 30,
  resists: { physical: [0, 56], fire: [30, 40], poison: [10, 20], energy: [10, 20] },
  damageTypes: { physical: 20, fire: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 85.5,
  carves: { meat: 1 },
  sound: 229,
  pack: 'canine',
  abilities: [fireBreath()],
  loot: [...lootPack('average'), ...lootPack('meager'), { item: 0x0f8c, amount: 5 }],
});
