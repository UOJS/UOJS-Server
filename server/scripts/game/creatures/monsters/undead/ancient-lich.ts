import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, packEach, roll } from '../../_tokuno-creatures.ts';

/**
 * An ancient lich. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * From Age of Shadows its body holds 100 to 200 of the necromancer's reagents.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ancient lich', {
  name: 'an ancient lich',
  bodies: [78],
  hits: [560, 595],
  damage: [15, 27],
  str: 261,
  dex: 106,
  int: 1006,
  stepSeconds: 0.4,
  wrestling: 88,
  tactics: 95,
  skills: {
    Necromancy: 125.1,
    'Spirit Speak': 125.1,
    'Evaluating Intelligence': 125.1,
    Magery: 125.1,
    Meditation: 100.6,
    Poisoning: 100.6,
    'Resisting Spells': 187.6,
  },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [25, 30],
    cold: [50, 60],
    poison: [50, 60],
    energy: [25, 30],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 412,
  sounds: { idle: 0x19d, anger: 0x175, attack: 0xe2, hurt: 0x28b, death: 0x108 },
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 3), ...lootPack('medium scrolls', 2)],
  // In its body, from Age of Shadows on: 100 to 200 of the necromancer's reagents, each one at random.
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('aos') && !self.summoned && self.masterSerial === undefined)
      packEach(corpse, NECRO_REAGENTS, roll(100, 200));
  },
});
