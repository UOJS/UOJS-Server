import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * A lich lord. Goes for people on sight, casts spells.
 * No poison up to lethal harms it. It rummages through corpses.
 * It carries a gnarled staff; from Age of Shadows, 12 to 40 of the necromancer's reagents, and one in three a necromancer's scroll (Lich Form, Poison Strike, Strangle, Vengeful Spirit or Wither).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lich lord', {
  name: 'a lich lord',
  bodies: [79],
  hits: [250, 303],
  damage: [11, 13],
  str: 461,
  dex: 156,
  int: 611,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 60,
  skills: {
    Necromancy: 100,
    'Spirit Speak': 100,
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    'Resisting Spells': 175.3,
  },
  armor: 50,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [50, 60],
    poison: [50, 60],
    energy: [40, 50],
  },
  damageTypes: { physical: 0, cold: 60, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 412,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('medium scrolls', 2),
    { item: 'gnarled staff' },
    { item: [0x2266, 0x2269, 0x226a, 0x226d, 0x226e], chance: 5 / 15, since: 'aos' },
  ],
  // In its body, from Age of Shadows on: 12 to 40 of the necromancer's reagents, each one at random.
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('aos') && !self.summoned && self.masterSerial === undefined)
      packEach(corpse, NECRO_REAGENTS, roll(12, 40));
  },
});
