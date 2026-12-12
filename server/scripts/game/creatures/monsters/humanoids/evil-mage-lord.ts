import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { EVIL_MAGE_LORD_NAMES, between, oneOf } from '../../../people/_people.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * An evil mage lord, of a name of its own. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries a robe and a wizard's hat of a metal's colour, shoes or sandals
 * and twenty-three of one reagent, and from Age of Shadows, one time in
 * four, a scroll of Blood Oath, Curse Weapon, Strangle or Lich Form.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** A colour of the metals' hues. */
const metalHue = (): number => between(2401, 2430);

export default creature('evil mage lord', {
  name: 'an evil mage lord',
  bodies: [125, 126],
  hits: [49, 63],
  damage: [5, 10],
  str: 93,
  dex: 203,
  int: 138,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 76,
  skills: {
    'Evaluating Intelligence': 90.1,
    Magery: 97.6,
    Meditation: 38.8,
    'Resisting Spells': 88.8,
  },
  armor: 16,
  resists: {
    physical: [35, 40],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sounds: { hurt: 0x436, death: 0x423 },
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('medium scrolls', 2),
    { item: REAGENTS, amount: 23 },
    // Blood Oath, Curse Weapon, Strangle and Lich Form, the necromancer's scrolls.
    { item: [0x2261, 0x2263, 0x226a, 0x2266], chance: 4 / 16, since: 'aos' },
  ],
  onSpawn(self) {
    self.rename(oneOf(EVIL_MAGE_LORD_NAMES));
  },
  // What it carried in its pack: a robe, a wizard's hat, and shoes or sandals.
  onDeath(_self, _killer, corpse) {
    corpse?.add(0x1f03, 1, { apart: true })?.setHue(metalHue());
    corpse?.add(0x1718, 1, { apart: true })?.setHue(metalHue());
    corpse?.add(Math.random() < 0.5 ? 0x170f : 0x170d);
  },
});
