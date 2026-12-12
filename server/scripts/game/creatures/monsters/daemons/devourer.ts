import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * A devourer of souls. Goes for people on sight, casts spells.
 * No poison up to lethal harms it. Its body yields 3 meat.
 * From Age of Shadows its body holds 24 to 45 of the necromancer's reagents.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('devourer', {
  name: 'a devourer of souls',
  bodies: [303],
  hits: [650, 650],
  damage: [22, 26],
  str: 876,
  dex: 151,
  int: 226,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 80,
  skills: {
    Necromancy: 95.1,
    'Spirit Speak': 95.1,
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 95.1,
    'Resisting Spells': 97.6,
  },
  armor: 44,
  resists: {
    physical: [45, 55],
    fire: [25, 35],
    cold: [15, 25],
    poison: [60, 70],
    energy: [40, 50],
  },
  damageTypes: { physical: 60, cold: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { meat: 3 },
  sound: 357,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2)],
  // In its body, from Age of Shadows on: 24 to 45 of the necromancer's reagents, each one at random.
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('aos') && !self.summoned && self.masterSerial === undefined)
      packEach(corpse, NECRO_REAGENTS, roll(24, 45));
  },
  since: 'aos',
});
