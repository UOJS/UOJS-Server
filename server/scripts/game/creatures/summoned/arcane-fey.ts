import { castsSpells, creature } from '@uojs/server/scripting';

/**
 * A pixie called up by Summon Fey, from Mondain's Legacy on: it serves the
 * arcanist who summoned it, casts spells, and goes only for the evil of its
 * own accord. Named as a pixie is. Innocent to look upon. Dispelled from
 * seventy points of skill, over twenty.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const NAMES = [
  'Klian',
  'Klistra',
  'Laeri',
  'Ciline',
  'Shiale',
  'Ourie',
  'Piepe',
  'Liera',
  'Sili',
  'Sefi',
  'Cynthe',
  'Nedra',
  'Hali',
  'Jiki',
  'Piku',
  'Rael',
  'Zanne',
  'Zut',
  'Sini',
  'Os',
  'Wienne',
  'Xian',
  'Ybri',
  'Calee',
  'Shendri',
  'Shri',
];

export default creature('arcane fey', {
  name: 'a pixie',
  since: 'ml',
  bodies: [128],
  hits: [20, 20],
  damage: [9, 15],
  flees: 0.2,
  fleesByChance: true,
  str: 20,
  dex: 150,
  int: 125,
  stepSeconds: 0.4,
  wrestling: 11.3,
  tactics: 15,
  skills: {
    'Evaluating Intelligence': 75,
    Magery: 75,
    Meditation: 75,
    'Resisting Spells': 75.3,
  },
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  notoriety: 'innocent',
  // Blue, and yet fought freely with no crime in it.
  initialInnocent: true,
  // It goes only for those whose karma is below nothing, and fights back whoever strikes it.
  goesFor: 'evil',
  sound: 0x467,
  abilities: [castsSpells()],
  onSpawn: (self) => self.rename(NAMES[Math.floor(Math.random() * NAMES.length)] ?? 'a pixie'),
});
