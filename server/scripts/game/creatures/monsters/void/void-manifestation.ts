import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A void manifestation, from Stygian Abyss on. Goes for people on sight, casts spells: as a mage
 * and as a mystic by turns, and in a fight, with more than forty mana, a Rising Colossus at its
 * side every thirty seconds at most.
 * No poison harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('void manifestation', {
  name: 'a void manifestation',
  bodies: [740],
  hue: 0x817,
  hits: [2400, 2400],
  damage: [25, 31],
  str: 500,
  dex: 150,
  int: 105,
  stepSeconds: 0.4,
  wrestling: 130,
  tactics: 130,
  skills: {
    'Resisting Spells': 140,
    Magery: 130,
    'Evaluating Intelligence': 130,
    Meditation: 120,
    Mysticism: 120,
    Focus: 120,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  resists: {
    physical: [15, 30],
    fire: [50, 65],
    cold: [50, 65],
    poison: [50, 65],
    energy: [50, 65],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  since: 'sa',
  sound: 684,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('ultra rich', 3),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 3),
  ],
  onThink(self) {
    if (!self.target || self.casting || self.mana <= 40) return;
    if (!self.ready('rising colossus', 30)) return;
    // At its side: the first open tile about it.
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ] as const) {
      const spot = { map: self.map, x: self.x + dx, y: self.y + dy };
      const z = self.engine.standableZ(spot);
      if (z === undefined) continue;
      self.cast('Rising Colossus', { at: { ...spot, z }, free: true });
      return;
    }
  },
});
