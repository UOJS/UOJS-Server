import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A vicious macaw, of the Valley of Eodon (Time of Legends, Publish 90): the
 * birds of its macaw nests, three to five of which fly at whoever reaches
 * for a nest's foil sheet, half the time (game/features/valley-of-eodon/). Goes for people on
 * sight, each of one of the bird hues (2101 to 2130). One time in four it
 * leaves a gold foil sheet on its body: what the chocolate nutcracker is
 * wrapped in ("Chocolate nutcrackers require a foil sheet to craft, an
 * ingredient found in the Valley of Eodon", Publish 91). Its body yields 1
 * meat, 32 feathers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('macaw', {
  name: 'vicious macaw',
  bodies: [5],
  hits: [700, 800],
  damage: [15, 25],
  str: 125,
  dex: 450,
  int: 85,
  stepSeconds: 0.2,
  wrestling: 130,
  tactics: 130,
  skills: { 'Resisting Spells': 100 },
  resists: {
    physical: [80, 90],
    fire: [60, 77],
    cold: [70, 85],
    poison: [55, 85],
    energy: [50, 60],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 7000,
  karma: -7000,
  carves: { meat: 1, feathers: 32, meatKind: 'bird' },
  sounds: { idle: 0x2ef, anger: 0x2ef, attack: 0x2ee, hurt: 0x2f1, death: 0x2f2 },
  loot: [...lootPack('filthy rich', 2), { item: 'gold foil', chance: 0.25 }],
  onSpawn(self) {
    self.setHue(2101 + Math.floor(Math.random() * 30));
  },
  since: 'tol',
});
