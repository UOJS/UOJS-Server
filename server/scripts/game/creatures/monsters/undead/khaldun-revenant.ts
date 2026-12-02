import { creature } from '@uojs/server/scripting';

/**
 * A revenant. Goes for people on sight.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('khaldun revenant', {
  name: 'a revenant',
  bodies: [970],
  hue: 0x41ce,
  hits: [241, 300],
  damage: [20, 30],
  str: 451,
  dex: 306,
  int: 151,
  stepSeconds: 0.36,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 125.1, Swordsmanship: 145.1 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [30, 40],
    cold: [60, 70],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  poisonImmune: 4,
  sounds: { idle: 0x1bf, anger: 0x107, death: 0xfd },
});
