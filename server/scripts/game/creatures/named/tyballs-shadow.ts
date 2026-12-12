import { castsSpells, creature, lootPack } from '@uojs/server/scripting';

/**
 * Tyball's Shadow, from Stygian Abyss on: the shade of Garamon's traitorous
 * brother, in the Shrine beyond the void in the Underworld (where the
 * world's spawns put it). Goes for people on sight, casts spells. Its body
 * gives one of those with a right to it the yellow key fragment of the
 * Tripartite Key (game/features/underworld/index.ts), and now and then the Shroud
 * of the Condemned (game/features/underworld/items.ts).
 *
 * Its blows: the game's own mixes come to more than the whole (physical 100, and
 * energy and poison 20 each besides), read here as physical 60, energy 20,
 * poison 20.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tyballs shadow', {
  name: "Tyball's Shadow",
  since: 'sa',
  bodies: [400],
  hue: 0x4001,
  hits: [2800, 3000],
  damage: [20, 25],
  str: 425,
  dex: 230,
  int: 320,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { Magery: 100, 'Evaluating Intelligence': 100, 'Resisting Spells': 120 },
  armor: 65,
  resists: {
    physical: [70, 70],
    fire: [70, 70],
    cold: [70, 70],
    poison: [70, 70],
    energy: [70, 70],
  },
  damageTypes: { physical: 60, energy: 20, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 3), { item: 'shroud of the condemned', chance: 0.1 }],
});
