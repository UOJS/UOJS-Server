import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * A dark guardian. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * From Age of Shadows its body holds 15 to 25 of the necromancer's reagents.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dark guardian', {
  name: 'a dark guardian',
  bodies: [78],
  hits: [150, 180],
  damage: [24, 26],
  str: 138,
  dex: 110,
  int: 218,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 60,
  skills: {
    Necromancy: 105,
    'Spirit Speak': 100,
    'Evaluating Intelligence': 45.1,
    Magery: 55.1,
    Meditation: 90,
    'Resisting Spells': 60.1,
    'Detecting Hidden': 57.5,
  },
  armor: 50,
  resists: {
    physical: [40, 50],
    fire: [20, 45],
    cold: [50, 60],
    poison: [20, 45],
    energy: [30, 40],
  },
  damageTypes: { physical: 10, cold: 40, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1001,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('medium scrolls', 2)],
  // In its body, from Age of Shadows on: 15 to 25 of the necromancer's reagents, each one at random.
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('aos') && !self.summoned && self.masterSerial === undefined)
      packEach(corpse, NECRO_REAGENTS, roll(15, 25));
  },
  since: 'aos',
});
