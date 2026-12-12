import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { EVIL_MAGE_LORD_NAMES, oneOf } from '../../../people/_people.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A soulbound battle mage, of Corgul's island: an evil mage lord by name, with that title. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries 23 of a reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('soulbound battle mage', {
  name: 'an evil mage lord',
  bodies: [125, 126],
  hits: [419, 419],
  damage: [12, 17],
  str: 156,
  dex: 101,
  int: 181,
  stepSeconds: 0.4,
  wrestling: 123,
  tactics: 115,
  anatomy: 1,
  skills: {
    'Evaluating Intelligence': 97.5,
    Magery: 107.5,
    Meditation: 25,
    'Resisting Spells': 105,
  },
  armor: 16,
  resists: {
    physical: [50, 60],
    fire: [50, 60],
    cold: [50, 60],
    poison: [50, 60],
    energy: [50, 60],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  treasureLevel: 2,
  rummages: true,
  carves: { meat: 1 },
  sounds: { hurt: 0x436, death: 0x423 },
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 3), { item: REAGENTS, amount: 23 }],
  since: 'hs',
  onSpawn(self) {
    self.rename(oneOf(EVIL_MAGE_LORD_NAMES));
    self.setTitle('the soulbound battle mage');
  },
});
