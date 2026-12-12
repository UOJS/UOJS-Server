import { creature } from '@uojs/server/scripting';

/**
 * Capybara: the vanity mount of Endless Journey's Ultima Store (Publish 109),
 * made from its statuette (game/features/store-items/). Fights only when it is attacked,
 * runs when badly hurt. A tamer of 30 or better may tame one. Its master may
 * ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('capybara', {
  name: 'a capybara',
  bodies: [1527],
  hits: [240, 240],
  damage: [1, 4],
  str: 400,
  dex: 125,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 30,
  tactics: 37.5,
  skills: { 'Resisting Spells': 25, 'Detecting Hidden': 35 },
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  taming: 30,
  eats: ['fruits and vegetables'],
  flees: 0.1,
  carves: { meat: 3 },
  sound: 0xcc,
  ridable: true,
  since: 'ej',
});
