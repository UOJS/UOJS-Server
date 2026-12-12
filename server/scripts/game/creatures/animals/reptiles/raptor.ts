import { creature, lootPack, type Ability } from '@uojs/server/scripting';
import { callsRaptors } from '../../_stygian-creatures.ts';

/**
 * A raptor, from Stygian Abyss on. Goes for people on sight, hunts with its pack (ostard).
 * Its body yields 7 meat, 11 hides.
 * It calls two other raptors to its side as it fights, while it is wild.
 * From Time of Legends on a tamer may take one: 107.1 taming, two of their hands; it eats meat.
 * One in two hundred carries the Raptor Claw.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const calls = callsRaptors();
/** A tamed one calls none. */
const wildCalls: Ability = {
  ...calls,
  think(self, target) {
    if (self.masterSerial === undefined) calls.think?.(self, target);
  },
};

export default creature('raptor', {
  name: 'a raptor',
  since: 'sa',
  bodies: [730],
  hits: [343, 400],
  damage: [11, 17],
  str: 438,
  dex: 144,
  int: 125,
  stepSeconds: 0.35,
  wrestling: 83,
  tactics: 88,
  skills: { 'Resisting Spells': 82.6 },
  resists: {
    physical: [45, 50],
    fire: [50, 60],
    cold: [40, 50],
    poison: [20, 30],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 7, hides: 11 },
  sounds: { idle: 0x625, anger: 0x622, hurt: 0x624, death: 0x623 },
  pack: 'ostard',
  taming: 107.1,
  petSlots: 2,
  eats: ['meat'],
  abilities: [wildCalls],
  loot: [
    ...lootPack('rich', 2),
    { item: 'ancient pottery fragments', chance: 0.25 },
    { item: 'raptor claw', chance: 0.005 },
  ],
});
