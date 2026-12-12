import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A lava serpent. Goes for people on sight, breathes fire.
 * Its body yields 4 meat, 15 hides.
 * It carries three sulfurous ash and a bone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lava serpent', {
  name: 'a lava serpent',
  bodies: [90],
  hits: [232, 249],
  damage: [10, 22],
  str: 401,
  dex: 68,
  int: 76,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 68,
  skills: { 'Resisting Spells': 47.7 },
  armor: 40,
  resists: { physical: [35, 45], fire: [70, 80], poison: [30, 40], energy: [10, 20] },
  damageTypes: { physical: 20, fire: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 4, hides: 15 },
  sound: 219,
  abilities: [fireBreath()],
  loot: [
    ...lootPack('average'),
    { item: 0x0f8c, amount: 3 },
    { item: 0x0f7e },
    // A body part: an arm, a leg or a torso.
    { item: [0x1da1, 0x1da2, 0x1d9f, 0x1da4, 0x1da3] },
  ],
});
