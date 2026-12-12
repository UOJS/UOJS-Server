import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A Wight. Goes for people on sight, casts spells (from Age of Shadows a necromancer's too).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wight', {
  name: 'a Wight',
  bodies: [252],
  hue: 0x481,
  hits: [150, 250],
  damage: [13, 20],
  str: 175,
  dex: 55,
  int: 175,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 50,
  skills: {
    'Resisting Spells': 45,
    Magery: 70,
    Meditation: 55,
    Necromancy: 55,
    'Spirit Speak': 55,
  },
  armor: 19,
  resists: {
    physical: [35, 45],
    fire: [30, 40],
    cold: [50, 60],
    poison: [40, 50],
    energy: [50, 60],
  },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 1154,
  abilities: [castsSpells()],
  loot: [...lootPack('meager')],
});
