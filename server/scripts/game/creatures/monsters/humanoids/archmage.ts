import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { EVIL_MAGE_NAMES, between, oneOf } from '../../../people/_people.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * The archmage of the prison of Wrong, from High Seas on: an evil mage of an
 * evil mage's name, "The Insane The Archmage". Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries a robe of a metal's colour, sandals and twenty-three of one
 * reagent, and one time in four a scroll of Blood Oath, Curse Weapon,
 * Strangle or Lich Form; three times in four, a pair of severed human ears.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

export default creature('archmage', {
  name: 'an evil mage',
  bodies: [125, 126],
  hits: [3106, 3122],
  damage: [15, 20],
  str: 88,
  dex: 199,
  int: 239,
  stepSeconds: 0.4,
  wrestling: 89,
  tactics: 79,
  skills: {
    'Evaluating Intelligence': 91.5,
    Magery: 97.7,
    Meditation: 90.3,
    'Resisting Spells': 88,
  },
  armor: 16,
  resists: {
    physical: [65, 68],
    fire: [65, 66],
    cold: [62, 69],
    poison: [62, 67],
    energy: [64, 68],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('medium scrolls', 2),
    { item: REAGENTS, amount: 23 },
    // Blood Oath, Curse Weapon, Strangle and Lich Form, the necromancer's scrolls.
    { item: [0x2261, 0x2263, 0x226a, 0x2266], chance: 4 / 16 },
    { item: 0x170d }, // sandals
    { item: 'severed human ears', chance: 0.75 },
  ],
  onSpawn(self) {
    self.rename(oneOf(EVIL_MAGE_NAMES));
    self.setTitle('The Insane The Archmage');
  },
  // The robe it carried in its pack.
  onDeath(_self, _killer, corpse) {
    corpse?.add(0x1f03, 1, { apart: true })?.setHue(between(2401, 2430));
  },
  since: 'hs',
});
