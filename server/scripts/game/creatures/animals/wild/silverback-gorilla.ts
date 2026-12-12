import { creature } from '@uojs/server/scripting';
import { bananas } from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * A silverback gorilla, of the Valley of Eodon (Time of Legends, Publish 90).
 * Goes for people on sight, and throws bananas at its foes from as far as
 * twelve tiles (game/features/valley-of-eodon/_creatures.ts). Its body yields 1 meat, 7 hides. In the
 * Great Ape's lair, and from Publish 93 in the Dragon Turtle's spawn, it
 * carries one to five perfect bananas a quarter of the time, for the Barako
 * Draft of Might (features/myrmidex-threat/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('silverback gorilla', {
  name: 'a silverback gorilla',
  bodies: [29],
  hits: [446, 588],
  damage: [5, 10],
  str: 93,
  dex: 84,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 40,
  skills: { 'Resisting Spells': 36.8 },
  resists: {
    physical: [20, 20],
    fire: [10, 20],
    cold: [10, 20],
    poison: [30, 40],
    energy: [10, 20],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  gold: [60, 70],
  fame: 5000,
  karma: -5000,
  abilities: [bananas()],
  carves: { meat: 1, hides: 7 },
  sound: 158,
  onDeath(self, _killer, corpse) {
    self.engine
      .service<{ gorillaFallen(self: unknown, corpse: unknown): void }>('myrmidex-threat')
      ?.gorillaFallen(self, corpse);
  },
  since: 'tol',
});
