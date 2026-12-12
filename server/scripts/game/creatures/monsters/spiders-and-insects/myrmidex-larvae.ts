import { creature, poisonBite } from '@uojs/server/scripting';

/**
 * A myrmidex larvae. Goes for people on sight, poisons with its blows (lesser).
 * No poison up to lesser harms it.
 * Of the Myrmidex's side (features/myrmidex-threat/index.ts): it leaves those pledged to them alone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('myrmidex larvae', {
  name: 'a myrmidex larvae',
  bodies: [1293],
  hits: [446, 588],
  damage: [5, 13],
  str: 90,
  dex: 89,
  int: 57,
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
  gold: [20, 40],
  poisonImmune: 0,
  fame: 2500,
  karma: -2500,
  treasureLevel: 1,
  sound: 959,
  abilities: [poisonBite({ level: 0, chance: 0.5 })],
  onDeath(self, killer, corpse) {
    // In the Myrmidex Pits its body is the battle's (features/myrmidex-threat/index.ts).
    self.engine
      .service<{ fallen(self: unknown, killer: unknown, corpse: unknown): void }>('myrmidex-threat')
      ?.fallen(self, killer, corpse);
  },
  since: 'tol',
});
