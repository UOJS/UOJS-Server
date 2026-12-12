import { creature, lootPack } from '@uojs/server/scripting';
import { keepElement, makeElement, type Element } from './_skelementals.ts';

/**
 * A skelemental knight, of the Treasures of Khaldun (Endless Journey,
 * Publish 101): the first rank of Khal Ankur's champion spawn, with Blood.
 * Goes for people on sight. Of energy or of poison, harming wholly by its
 * element, resisting every other wholly and its weakness (poison, or energy)
 * hardly at all (_skelementals.ts). No bleeding harms it.
 * It carries a piece of plate armour, a scimitar and a wooden shield.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const ELEMENTS: readonly [Element, Element] = ['energy', 'poison'];

export default creature('skelemental knight', {
  name: 'Skelemental Knight',
  bodies: [147],
  hits: [110, 150],
  damage: [8, 18],
  str: 225,
  dex: 83,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 93,
  skills: { 'Resisting Spells': 70, 'Detecting Hidden': 40 },
  armor: 40,
  resists: {
    physical: [95, 95],
    fire: [100, 100],
    cold: [100, 100],
    poison: [100, 100],
    energy: [100, 100],
  },
  damageTypes: { energy: 100 },
  fame: 3000,
  karma: -3000,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 451,
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    { item: [0x1410, 0x1415, 0x1414, 0x1413, 0x1411, 0x1412] }, // plate arms, chest, gloves, gorget, legs or helm
    { item: 'scimitar' },
    { item: 'wooden shield' },
  ],
  onSpawn: (self) => makeElement(self, ELEMENTS),
  // Its weakness is not saved with it: given again from the element it keeps.
  onRestore: (self) => makeElement(self, ELEMENTS),
  onThink: (self) => keepElement(self, ELEMENTS),
  since: 'ej',
});
