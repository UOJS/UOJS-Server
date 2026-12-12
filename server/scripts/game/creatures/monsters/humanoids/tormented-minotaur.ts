import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Tormented Minotaur, from Mondain's Legacy on. Goes for people on sight.
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tormented minotaur', {
  name: 'Tormented Minotaur',
  bodies: [262],
  hits: [4000, 4200],
  damage: [16, 30],
  str: 876,
  dex: 408,
  int: 133,
  stepSeconds: 0.4,
  wrestling: 111,
  tactics: 102,
  skills: { 'Resisting Spells': 110.3 },
  resists: {
    physical: [62, 62],
    fire: [74, 74],
    cold: [54, 54],
    poison: [56, 56],
    energy: [54, 54],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  since: 'ml',
  poisonImmune: 3,
  sounds: { idle: 0x598, anger: 0x599, attack: 0x597, hurt: 0x59a, death: 0x596 },
  loot: [...lootPack('filthy rich', 10)],
});
