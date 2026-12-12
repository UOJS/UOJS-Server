import { creature } from '@uojs/server/scripting';

/**
 * A corrupted soul, from Stygian Abyss on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('corrupted soul', {
  name: 'a corrupted soul',
  since: 'sa',
  bodies: [970],
  hue: 0x453,
  hits: [61, 69],
  damage: [4, 40],
  str: 109,
  dex: 108,
  int: 209,
  stepSeconds: 1,
  wrestling: 84,
  tactics: 86,
  skills: { 'Resisting Spells': 84.8 },
  resists: {
    physical: [61, 74],
    fire: [22, 48],
    cold: [73, 100],
    poison: [0, 0],
    energy: [51, 60],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { anger: 0, attack: 0x233, death: 0 },
  bleedImmune: true,
});
