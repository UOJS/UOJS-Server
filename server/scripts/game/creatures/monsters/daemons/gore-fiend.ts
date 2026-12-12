import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gore fiend. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gore fiend', {
  name: 'a gore fiend',
  bodies: [305],
  hits: [97, 111],
  damage: [15, 21],
  str: 173,
  dex: 53,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 58,
  skills: { 'Resisting Spells': 47.6 },
  armor: 24,
  resists: {
    physical: [35, 45],
    fire: [25, 35],
    cold: [15, 25],
    poison: [5, 15],
    energy: [30, 40],
  },
  damageTypes: { physical: 85, poison: 15 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 224,
  sounds: { death: 0x4c2 },
  loot: [...lootPack('average')],
  since: 'aos',
});
