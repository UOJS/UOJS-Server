import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { harm } from '../../_tokuno-creatures.ts';

/** Struck by a spell, or shot by an archer, four times in ten it throws a hatchet back: 50, all physical. */
function throwHatchet(self: Creature, at: Being): void {
  if (at.dead || at.gone || Math.random() >= 0.4) return;
  self.shoot(at, 0x0f43, { speed: 10 });
  harm(self, at, 50, { physical: 100 });
}

/**
 * Gargoyle Destroyer. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * One in five carries a gargoyle's pickaxe.
 * Struck by a spell, or shot by an archer, it may throw a hatchet back.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gargoyle destroyer', {
  name: 'Gargoyle Destroyer',
  bodies: [755],
  hits: [482, 485],
  damage: [7, 14],
  str: 805,
  dex: 126,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 75,
  skills: {
    'Resisting Spells': 140.2,
    Swordsmanship: 95.1,
    'Mace Fighting': 95.1,
    Fencing: 95.1,
    Magery: 95.1,
    'Evaluating Intelligence': 95.1,
    Meditation: 95.1,
  },
  armor: 50,
  resists: {
    physical: [40, 60],
    fire: [60, 70],
    cold: [15, 25],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('medium scrolls'),
    ...lootPack('gems', 2),
    { item: "gargoyle's pickaxe", chance: 0.2 },
  ],
  onOrder(self, what, about) {
    if (!about) return;
    if (what === 'damaged by spell' || (what === 'got melee attack' && about.weapon.ranged))
      throwHatchet(self, about);
  },
  since: 'td',
});
