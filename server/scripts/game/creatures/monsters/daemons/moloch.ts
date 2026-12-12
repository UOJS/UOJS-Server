import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A moloch. Goes for people on sight.
 * No poison up to regular harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('moloch', {
  name: 'a moloch',
  bodies: [785],
  hits: [171, 200],
  damage: [15, 23],
  str: 346,
  dex: 76,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 83,
  skills: { 'Resisting Spells': 70.1 },
  armor: 32,
  resists: {
    physical: [60, 70],
    fire: [60, 70],
    cold: [40, 50],
    poison: [20, 30],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  sound: 768,
  loot: [...lootPack('rich')],
  since: 'aos',
});
