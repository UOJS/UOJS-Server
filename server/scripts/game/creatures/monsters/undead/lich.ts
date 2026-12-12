import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * A lich. Goes for people on sight, casts spells.
 * No poison up to lethal harms it. It rummages through corpses.
 * It carries a gnarled staff; from Age of Shadows, 17 to 24 of the necromancer's reagents, and one in five a necromancer's scroll (Lich Form, Poison Strike, Strangle, Vengeful Spirit or Wither).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lich', {
  name: 'a lich',
  bodies: [24],
  hits: [103, 120],
  damage: [24, 26],
  str: 186,
  dex: 136,
  int: 291,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 80,
  skills: {
    Necromancy: 94.1,
    'Spirit Speak': 94.5,
    'Evaluating Intelligence': 100,
    Magery: 75.1,
    Meditation: 90.1,
    'Resisting Spells': 90.1,
  },
  armor: 50,
  resists: {
    physical: [40, 60],
    fire: [20, 30],
    cold: [50, 60],
    poison: [55, 65],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, cold: 40, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1001,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('medium scrolls', 2),
    { item: 'gnarled staff' },
    { item: [0x2266, 0x2269, 0x226a, 0x226d, 0x226e], chance: 5 / 25, since: 'aos' },
  ],
  // In its body, from Age of Shadows on: 17 to 24 of the necromancer's reagents, each one at random.
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('aos') && !self.summoned && self.masterSerial === undefined)
      packEach(corpse, NECRO_REAGENTS, roll(17, 24));
  },
});
