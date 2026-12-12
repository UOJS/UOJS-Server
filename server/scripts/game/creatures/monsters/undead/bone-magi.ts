import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS, NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * A bone mage. Goes for people on sight, casts spells.
 * No poison up to regular harms it.
 * It carries three of one reagent and a bone, and from Age of Shadows three to ten of the necromancer's reagents.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bone magi', {
  name: 'a bone mage',
  bodies: [148],
  hits: [46, 60],
  damage: [3, 7],
  str: 88,
  dex: 66,
  int: 198,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 53,
  skills: {
    Necromancy: 94.1,
    'Spirit Speak': 94.5,
    'Evaluating Intelligence': 65.1,
    Magery: 65.1,
    'Resisting Spells': 62.6,
  },
  armor: 38,
  resists: {
    physical: [35, 40],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 1,
  sound: 451,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('low scrolls'),
    ...lootPack('potions'),
    { item: REAGENTS, amount: 3 },
    { item: 'bone' },
  ],
  // In its body, from Age of Shadows on: 3 to 10 of the necromancer's reagents, each one at random.
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('aos') && !self.summoned && self.masterSerial === undefined)
      packEach(corpse, NECRO_REAGENTS, roll(3, 10));
  },
});
