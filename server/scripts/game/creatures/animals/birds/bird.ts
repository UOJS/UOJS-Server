import { creature } from '@uojs/server/scripting';

/**
 * A bird: the small birds of towns and woods. Fights only when it is
 * attacked. It can be tamed, by a tamer of -6.9 or better. Its body yields 1
 * meat, 25 feathers.
 *
 * Half are black (hue 0x901) and a crow, a raven or a magpie; the rest one of
 * the bird hues (2101 to 2130) and named from the bird name list.
 *
 * Where a bird's numbers run over a range (dexterity 25 to 35, wrestling 4.2
 * to 6.4, tactics 4 to 6, resisting 4 to 5, armour 0 to 6) here they are the
 * middle of it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const BLACK_BIRDS = ['a crow', 'a raven', 'a magpie'];
const BIRDS = [
  'a wren',
  'a swallow',
  'a warbler',
  'a nuthatch',
  'a chickadee',
  'a thrush',
  'a nightingale',
  'a starling',
  'a skylark',
  'a finch',
  'a crossbill',
  'a sparrow',
  'a towhee',
  'a woodpecker',
  'a kingfisher',
  'a tern',
  'a plover',
  'a lapwing',
  'a hawk',
  'a cuckoo',
  'a swift',
];
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)] as T;

export default creature('bird', {
  name: 'a bird',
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
  sound: 0x1b,
  onSpawn(self) {
    if (Math.random() < 0.5) {
      self.setHue(0x901);
      self.rename(pick(BLACK_BIRDS));
    } else {
      self.setHue(2101 + Math.floor(Math.random() * 30));
      self.rename(pick(BIRDS));
    }
  },
});
