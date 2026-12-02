import { creature } from '@uojs/server/scripting';

/**
 * A juvenile umbrascale, in Endless Journey: a young dragon-kind hatched
 * from its egg and not found in the wild. Fights only when it is attacked.
 * It can be tamed, by a tamer of 94 or better, takes three of its master's
 * hands, and its master may ride it. Half of its bite is fire and half
 * energy. It eats meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('juvenile umbrascale', {
  name: 'a juvenile umbrascale',
  bodies: [1409],
  hits: [450, 450],
  damage: [18, 24],
  str: 760,
  dex: 165,
  int: 300,
  stepSeconds: 0.2,
  wrestling: 120,
  tactics: 81.6,
  skills: {
    'Resisting Spells': 57.3,
    Healing: 92.2,
    'Detecting Hidden': 51.3,
    Parrying: 63.5,
    Focus: 26,
  },
  resists: { physical: 60, fire: 60, cold: 50, poison: 50, energy: 50 },
  damageTypes: { fire: 50, energy: 50 },
  aggroRange: 0,
  taming: 94,
  eats: ['meat'],
  petSlots: 3,
  ridable: true,
  sounds: { idle: 0x2c4, anger: 0x2c4, attack: 0x2c0, hurt: 0x2c3, death: 0x2c1 },
  since: 'ej',
});
