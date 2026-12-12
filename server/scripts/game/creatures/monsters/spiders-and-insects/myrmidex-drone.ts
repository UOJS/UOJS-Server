import { creature, poisonBite } from '@uojs/server/scripting';

/**
 * A myrmidex drone. Goes for people on sight, poisons with its blows (regular).
 * No poison up to regular harms it. Its body yields 4 meat.
 * Of the Myrmidex's side (features/myrmidex-threat/index.ts): it leaves those pledged to them alone.
 * In the Myrmidex Pits, a quarter of the time, one to five Myrmidex eggsacs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('myrmidex drone', {
  name: 'a myrmidex drone',
  bodies: [1402],
  hits: [460, 597],
  damage: [6, 12],
  str: 91,
  dex: 116,
  int: 35,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 40,
  skills: { 'Resisting Spells': 36.8 },
  resists: { physical: [1, 5], fire: [1, 5], cold: [1, 5], poison: [1, 5], energy: [1, 5] },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  gold: [50, 70],
  poisonImmune: 1,
  fame: 2500,
  karma: -2500,
  treasureLevel: 1,
  carves: { meat: 4 },
  sound: 959,
  abilities: [poisonBite({ level: 1, chance: 0.5 })],
  onDeath(self, killer, corpse) {
    // In the Myrmidex Pits its body is the battle's (features/myrmidex-threat/index.ts).
    self.engine
      .service<{ fallen(self: unknown, killer: unknown, corpse: unknown): void }>('myrmidex-threat')
      ?.fallen(self, killer, corpse);
  },
  since: 'tol',
});
