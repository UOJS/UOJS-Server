import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A toxic slith, from Stygian Abyss on. Goes for people on sight, breathes fire.
 * Its body yields 6 meat, 11 hides.
 * One in forty leaves a toxic venom sac.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('toxic slith', {
  name: 'a toxic slith',
  since: 'sa',
  bodies: [734],
  hue: 0x1dc,
  hits: [197, 215],
  damage: [6, 24],
  str: 265,
  dex: 245,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 88,
  skills: { 'Resisting Spells': 96.9, Poisoning: 100 },
  resists: { physical: [35, 45], fire: [0, 9], cold: [5, 10], poison: [100, 100], energy: [5, 7] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 6, hides: 11, dragonBlood: 6 },
  abilities: [fireBreath()],
  loot: [
    ...lootPack('average', 2),
    { item: 'ancient pottery fragments', chance: 0.125 },
    { item: 'tattered ancient scroll', chance: 0.125 },
    { item: 'toxic venom sac', chance: 0.025 },
  ],
});
