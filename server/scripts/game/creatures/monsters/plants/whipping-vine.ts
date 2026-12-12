import { creature } from '@uojs/server/scripting';

/**
 * A whipping vine. Goes for people on sight.
 * No poison up to lethal harms it, and before Age of Shadows no bard's music
 * touches it (game/skills/_barding.ts).
 *
 * It carries three of a reagent, fertile dirt twice over (one to ten each),
 * and now and then an executioner's cap. The vines and decorative vines on
 * its body are of later expansions, and are left out. A green thorn pushed into a
 * swamp brings one up (game/features/plants/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('whipping vine', {
  name: 'a whipping vine',
  bodies: [8],
  hue: 0x851,
  hits: [251, 300],
  damage: [7, 25],
  str: 275,
  dex: 88,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 70,
  skills: { 'Resisting Spells': 70 },
  armor: 45,
  resists: {
    physical: [75, 85],
    fire: [15, 25],
    cold: [15, 25],
    poison: [75, 85],
    energy: [35, 45],
  },
  damageTypes: { physical: 70, poison: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 352,
  loot: [
    { item: [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d], amount: 3 },
    { item: 0x0f81, amount: [1, 10] }, // fertile dirt
    { item: 0x0f81, amount: [1, 10] },
    { item: 0x0f83, chance: 0.2 }, // executioner's cap
  ],
});
