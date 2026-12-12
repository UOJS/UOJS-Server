import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A myrmidex warrior. Goes for people on sight, casts spells, poisons with its blows (deadly).
 * No poison up to deadly harms it.
 * Of the Myrmidex's side (features/myrmidex-threat/index.ts): it leaves those pledged to them alone.
 * In the Myrmidex Pits, a quarter of the time, one to five moonstone crystal shards.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('myrmidex warrior', {
  name: 'a myrmidex warrior',
  bodies: [1403],
  hits: [2800, 3000],
  damage: [18, 22],
  str: 550,
  dex: 89,
  int: 135,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 75, Poisoning: 75, Magery: 85, 'Evaluating Intelligence': 75 },
  resists: { physical: [1, 10], fire: [1, 10], cold: [1, 10], poison: [1, 10], energy: [1, 10] },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  fame: 8000,
  karma: -8000,
  treasureLevel: 2,
  sound: 959,
  abilities: [castsSpells(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [...lootPack('rich', 2)],
  onDeath(self, killer, corpse) {
    // In the Myrmidex Pits its body is the battle's (features/myrmidex-threat/index.ts).
    self.engine
      .service<{ fallen(self: unknown, killer: unknown, corpse: unknown): void }>('myrmidex-threat')
      ?.fallen(self, killer, corpse);
  },
  since: 'tol',
});
