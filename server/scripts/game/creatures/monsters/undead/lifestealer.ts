import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * A lifestealer, from Stygian Abyss on. Goes for people on sight, casts spells.
 * No poison up to lethal harms it. Its body yields 3 meat.
 * Its body holds 24 to 45 of the necromancer's reagents.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lifestealer', {
  name: 'a lifestealer',
  since: 'sa',
  bodies: [303],
  hue: 0xa2e,
  hits: [4600, 4650],
  damage: [22, 26],
  str: 220,
  dex: 140,
  int: 225,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 80,
  skills: {
    Necromancy: 95.1,
    'Spirit Speak': 97.6,
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 95.1,
    'Resisting Spells': 97.6,
    'Detecting Hidden': 84.3,
  },
  armor: 44,
  resists: {
    physical: [45, 55],
    fire: [25, 35],
    cold: [15, 25],
    poison: [60, 70],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, fire: 10, cold: 20, energy: 20 },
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
});
