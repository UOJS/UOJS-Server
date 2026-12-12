import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, REAGENTS } from '../../_tokuno-creatures.ts';
import { keepElement, makeElement, type Element } from './_skelementals.ts';

/**
 * A skelemental mage, of the Treasures of Khaldun (Endless Journey,
 * Publish 101): the second rank of Khal Ankur's champion spawn, with
 * viscera. Goes for people on sight, casts spells. Of fire or of cold,
 * harming wholly by its element, resisting every other wholly and its
 * weakness (cold, or fire) hardly at all (_skelementals.ts). No poison up to
 * regular harms it, nor any bleeding.
 * It carries three of a reagent, three to ten of a necromancer's and a bone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const ELEMENTS: readonly [Element, Element] = ['cold', 'fire'];

export default creature('skelemental mage', {
  name: 'Skelemental Mage',
  bodies: [50],
  hits: [100, 150],
  damage: [8, 18],
  str: 225,
  dex: 85,
  int: 115,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 88,
  skills: { 'Resisting Spells': 70, 'Detecting Hidden': 50, Magery: 115, Meditation: 152.5 },
  armor: 38,
  resists: {
    physical: [95, 95],
    fire: [100, 100],
    cold: [100, 100],
    poison: [100, 100],
    energy: [100, 100],
  },
  damageTypes: { cold: 100 },
  fame: 3000,
  karma: -3000,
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
    { item: NECRO_REAGENTS, amount: [3, 10], since: 'aos' },
    { item: 'bone' },
  ],
  onSpawn: (self) => makeElement(self, ELEMENTS),
  // Its weakness is not saved with it: given again from the element it keeps.
  onRestore: (self) => makeElement(self, ELEMENTS),
  onThink: (self) => keepElement(self, ELEMENTS),
  since: 'ej',
});
