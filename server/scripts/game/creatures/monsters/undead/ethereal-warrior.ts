import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An ethereal warrior. Goes on sight only for those whose karma is below nothing, casts spells.
 * Its body yields 100 feathers.
 * It is named as the innocent are, and may be fought with no crime in it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ethereal warrior', {
  name: 'an ethereal warrior',
  bodies: [123],
  hits: [352, 471],
  damage: [13, 19],
  str: 686,
  dex: 216,
  int: 401,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 95,
  anatomy: 63,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 99.6,
    Meditation: 95.1,
    'Resisting Spells': 95.1,
  },
  armor: 120,
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  goesFor: 'evil',
  notoriety: 'innocent',
  initialInnocent: true,
  carves: { feathers: 100 },
  sounds: { idle: 0x2f8, anger: 0x2f8, attack: 0x2f5, hurt: 0x2f9, death: 0x2f7 },
  abilities: [castsSpells()],
  loot: [...lootPack('rich', 3), ...lootPack('gems')],
});
