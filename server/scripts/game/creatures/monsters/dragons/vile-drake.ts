import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A vile drake, called by the feeding bells of Shadowguard's Belfry, from Time of Legends
 * (game/features/shadowguard/index.ts): slain there, its body holds a magic drake wing. Goes for people
 * on sight, and makes Double Strikes and Talon Strikes (game/creatures/_creature-moves.ts).
 * It can be tamed, by a tamer of 84.3 or better. Its body yields 10 meat, 20 hides.
 * It carries three of a reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vile drake', {
  name: 'a vile drake',
  bodies: [60, 61],
  hits: [241, 258],
  damage: [11, 17],
  str: 416,
  dex: 143,
  int: 121,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 78,
  skills: { 'Resisting Spells': 72.5, 'Detecting Hidden': 50.6, Parrying: 70 },
  armor: 46,
  resists: {
    physical: [50, 60],
    fire: [80, 90],
    cold: [80, 90],
    poison: [90, 100],
    energy: [70, 80],
  },
  damageTypes: { physical: 80, fire: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 84.3,
  petSlots: 2,
  carves: {
    meat: 10,
    hides: 20,
    scales: { amount: 2, colour: 'red', byBody: { 60: 'yellow' } },
    dragonBlood: 8,
  },
  sound: 362,
  loot: [...lootPack('rich', 3), { item: REAGENTS, amount: 3 }],
  since: 'tol',
  onDeath(self, _killer, corpse) {
    self.engine
      .service<{ died(self: unknown, corpse: unknown): void }>('shadowguard')
      ?.died(self, corpse);
  },
});
