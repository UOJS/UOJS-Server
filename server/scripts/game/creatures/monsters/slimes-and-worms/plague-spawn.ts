import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A plague spawn: what the plague leaves crawling, in one of the plague's
 * colours. Goes for people on sight, and is always reckoned a murderer.
 * Seven in twelve are a slime to look at, the rest an earth elemental, a
 * headless one, a gorilla or a serpent (the one in twelve that has a
 * person's shape is a slime here); whatever its shape, its voice is the
 * slime's.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const SHAPES = [14, 31, 0x1d, 0x15] as const;

export default creature('plague spawn', {
  name: 'a plague spawn',
  bodies: [51],
  hits: [121, 180],
  damage: [11, 17],
  str: 251,
  dex: 80,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 25,
  skills: { 'Resisting Spells': 25 },
  armor: 20,
  resists: {
    physical: [35, 45],
    fire: [30, 40],
    cold: [25, 35],
    poison: [65, 75],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 1000,
  karma: -1000,
  sound: 456,
  loot: [...lootPack('poor'), ...lootPack('gems')],
  onSpawn(self) {
    self.setHue(0x11 + Math.floor(Math.random() * 15));
    const shape = Math.floor(Math.random() * 12);
    if (shape < SHAPES.length) self.setBody(SHAPES[shape]!);
  },
});
