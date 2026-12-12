import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { EVIL_MAGE_LORD_NAMES, oneOf } from '../../../people/_people.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A soulbound spellslinger, of Corgul's island: an evil mage lord by name, with that title. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries 23 of a reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('soulbound spell slinger', {
  name: 'an evil mage lord',
  bodies: [125, 126],
  hits: [190, 200],
  damage: [8, 12],
  str: 125,
  dex: 95,
  int: 135,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 85,
  anatomy: 1,
  skills: { 'Evaluating Intelligence': 85, Magery: 105, Meditation: 25, 'Resisting Spells': 95 },
  armor: 16,
  resists: {
    physical: [30, 40],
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
  loot: [...lootPack('filthy rich'), { item: REAGENTS, amount: 23 }],
  since: 'hs',
  onSpawn(self) {
    self.rename(oneOf(EVIL_MAGE_LORD_NAMES));
    self.setTitle('the soulbound spellslinger');
  },
});
