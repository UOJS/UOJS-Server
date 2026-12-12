import { creature } from '@uojs/server/scripting';

/**
 * A tropical bird: the bright birds of the jungles, the Valley of Eodon's
 * among them. Fights only when it is attacked. It can be tamed, by a tamer
 * of -6.9 or better. Its body yields 1 meat, 25 feathers. Each is one of the
 * bird hues (2101 to 2130).
 *
 * Where its numbers run over a range (dexterity 25 to 35, wrestling 4.2 to
 * 6.4, tactics 4 to 6, resisting 4 to 5, armour 0 to 6) here they are the
 * middle of it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tropical bird', {
  name: 'a tropical bird',
  bodies: [6],
  hits: [10, 10],
  damage: [0, 0],
  str: 10,
  dex: 30,
  int: 10,
  stepSeconds: 0.2,
  wrestling: 5.3,
  tactics: 5,
  skills: { 'Resisting Spells': 4.5 },
  armor: 3,
  aggroRange: 0,
  flees: 0.1,
  taming: -6.9,
  eats: ['fruits and vegetables', 'grains and hay'],
  fame: 150,
  carves: { meat: 1, feathers: 25, meatKind: 'bird' },
  sound: 0xbf,
  onSpawn(self) {
    self.setHue(2101 + Math.floor(Math.random() * 30));
  },
});
