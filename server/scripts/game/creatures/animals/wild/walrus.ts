import { creature } from '@uojs/server/scripting';

/**
 * A walrus. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 35.1 or better. Its body yields 1 meat, 12 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('walrus', {
  name: 'a walrus',
  bodies: [221],
  hits: [14, 17],
  damage: [4, 10],
  str: 25,
  dex: 51,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 24,
  tactics: 24,
  skills: { 'Resisting Spells': 17.6 },
  armor: 18,
  resists: { physical: [20, 25], fire: [5, 10], cold: [20, 25], poison: [5, 10], energy: [5, 10] },
  aggroRange: 0,
  taming: 35.1,
  eats: ['fish'],
  flees: 0.1,
  carves: { meat: 1, hides: 12 },
  sound: 224,
});
