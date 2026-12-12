import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A vile water elemental, of Shadowguard's Fountain, from Time of Legends
 * (game/features/shadowguard/index.ts): slain there, it leaves no body but a piece of canal where it
 * fell. Goes for people on sight, casts spells.
 * No bleeding harms it. It carries three black pearl.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vile water elemental', {
  name: 'a vile water elemental',
  bodies: [13],
  hue: 0x77c,
  hits: [76, 93],
  damage: [7, 9],
  str: 141,
  dex: 76,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Evaluating Intelligence': 67.6, Magery: 67.6, 'Resisting Spells': 107.6 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [10, 25],
    cold: [10, 25],
    poison: [60, 70],
    energy: [5, 10],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  bleedImmune: true,
  sound: 278,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('potions'),
    { item: 'black pearl', amount: 3 },
  ],
  since: 'tol',
  onDeath(self, _killer, corpse) {
    self.engine
      .service<{ died(self: unknown, corpse: unknown): void }>('shadowguard')
      ?.died(self, corpse);
  },
});
