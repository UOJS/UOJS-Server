import { castsSpells, creature, lootPack } from '@uojs/server/scripting';
import { oneOf, wear } from '../../../people/_people.ts';
import { ARCANE_HUE, makeArcane } from '../../../items/arcane.ts';

/**
 * A golem controller, of Ilshenar's halls where
 * golems are kept: a man of a grey colour (hue 0x455), always reckoned a
 * murderer, who goes for anyone near and casts as a mage. He wears a robe,
 * thigh boots, leather gloves and a cloak, all arcane, of twenty charges each
 * (items/arcane.ts), which are bound to him and not to be
 * had from his body. Seven times in ten he carries an arcane gem.
 */
const NAMES = [
  'Zelik',
  'Kronos',
  'Zakron',
  'Velis',
  'Chujil',
  'Hygraph',
  'Dyntrall',
  'Zarus',
  'Phoseph',
  'Malkavik',
  'Zevras',
  'Vakel',
  'Daklon',
  'Zamog',
  'Tavurk',
  'Drakov',
  'Zazik',
  'Yyntrix',
  'Fropoz',
  'Noxtrag',
  'Makzok',
  'Galzan',
  'Drakan',
  'Drakzik',
  'Vazmog',
];
const ARCANE_CHARGES = 20;

export default creature('golem controller', {
  name: 'a golem controller',
  bodies: [400],
  hue: 0x455,
  hits: [76, 90],
  damage: [6, 12],
  str: 138,
  dex: 108,
  int: 163,
  stepSeconds: 0.4,
  wrestling: 76,
  tactics: 76,
  skills: { 'Evaluating Intelligence': 98, Magery: 98, Meditation: 98, 'Resisting Spells': 114 },
  armor: 16,
  resists: {
    physical: [30, 40],
    fire: [25, 35],
    cold: [35, 45],
    poison: [5, 15],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 4000,
  karma: -4000,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), { item: 'arcane gem', chance: 0.7 }],
  onSpawn(self) {
    self.rename(`${oneOf(NAMES)} the controller`);
    for (const piece of ['robe', 'thighBoots', 'leatherGloves', 'cloak'] as const)
      makeArcane(wear(self, piece, ARCANE_HUE), ARCANE_CHARGES);
  },
});
