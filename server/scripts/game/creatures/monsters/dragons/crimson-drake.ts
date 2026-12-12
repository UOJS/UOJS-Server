import { creature, lootPack } from '@uojs/server/scripting';
import { dragonBreath } from '../../_creature-abilities.ts';
import { makeElement } from './_elemental-drakes.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A crimson drake, from Time of Legends (Publish 97, 27 April 2017): one of
 * the new tameables, in Destard, Montor, the Ice Dungeon, Umbra and Kotl
 * City. Goes for people on sight, and breathes as a drake does. Each is of
 * one element, its colour its harm's (_elemental-drakes.ts). It can be tamed
 * by a tamer of 85 or better. Its body yields 10 meat and 22 horned hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crimson drake', {
  name: 'Crimson Drake',
  since: 'tol',
  bodies: [0x58b],
  hits: [241, 258],
  damage: [11, 17],
  str: 415,
  dex: 142,
  int: 120,
  stepSeconds: 0.4,
  wrestling: 72,
  tactics: 77,
  skills: { 'Resisting Spells': 72.5, 'Detecting Hidden': 55, Focus: 7.5 },
  armor: 46,
  resists: {
    physical: [30, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [40, 50],
    energy: [30, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 5500,
  karma: -5500,
  treasureLevel: 2,
  taming: 85,
  petSlots: 2,
  carves: { meat: 10, hides: 22, scales: { amount: 2, colour: 'black' }, dragonBlood: 8 },
  hideKind: 'horned',
  sound: 362,
  abilities: [dragonBreath()],
  loot: [...lootPack('rich'), ...lootPack('medium scrolls', 2), { item: REAGENTS, amount: 3 }],
  onSpawn: (self) => makeElement(self),
});
