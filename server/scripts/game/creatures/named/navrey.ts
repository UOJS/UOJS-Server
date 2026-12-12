import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { fallen } from './_sa-bosses.ts';
import { webbing } from '../_stygian-creatures.ts';

/**
 * Navrey Night-Eyes, from Stygian Abyss on. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * Its body yields 1 meat. She webs those about her (game/creatures/_stygian-creatures.ts), and her lair keeps her
 * (game/features/underworld/index.ts): its three stone ruins, made hot together, bring the roof down on her.
 * Her body may hold an untranslated ancient tome (one time in two) and a tattered ancient scroll
 * (one in ten), for Axem's quests; one on "Green with Envy" is given one of her eyes. One time in ten
 * she leaves a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('navrey', {
  name: 'Navrey Night-Eyes',
  since: 'sa',
  bodies: [735],
  hits: [30000, 35000],
  damage: [25, 40],
  str: 1250,
  dex: 225,
  int: 175,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 65,
  skills: {
    'Evaluating Intelligence': 95,
    Magery: 95,
    'Resisting Spells': 115,
    Meditation: 90,
    Poisoning: 100,
  },
  armor: 90,
  resists: {
    physical: [55, 65],
    fire: [45, 55],
    cold: [60, 70],
    poison: [100, 100],
    energy: [65, 80],
  },
  damageTypes: { physical: 50, fire: 25, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 389,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.5 }), webbing()],
  loot: [
    ...lootPack('super boss', 3),
    { item: 'untranslated ancient tome', chance: 0.5 },
    { item: 'tattered ancient scroll', chance: 0.1 },
    { item: 'lucky coin', chance: 0.1 },
  ],
  // Her artifacts (one time in forty) and a scroll of transcendence (one in ten): game/creatures/sa-bosses.ts.
  onDeath(self, _killer, corpse) {
    fallen(self, corpse);
  },
});
