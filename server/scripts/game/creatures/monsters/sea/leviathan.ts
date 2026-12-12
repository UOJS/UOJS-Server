import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';
import { leviathanArtifacts, waterBall } from './_sea-creatures.ts';

/**
 * A leviathan. Goes for people on sight, casts spells, breathes fire.
 * It carries two ropes and a message in a bottle.
 * Once a minute it throws a ball of water at its foe; from Age of Shadows on those who slay it may
 * be given one of its artifacts, and the fisher who raised it one time in four (_sea-creatures.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('leviathan', {
  name: 'a leviathan',
  bodies: [77],
  hue: 0x481,
  hits: [1500, 1500],
  damage: [25, 33],
  str: 1000,
  dex: 511,
  int: 508,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 103,
  skills: {
    'Evaluating Intelligence': 102.6,
    Magery: 102.6,
    'Resisting Spells': 102.6,
    Meditation: 102.6,
  },
  armor: 50,
  resists: {
    physical: [55, 65],
    fire: [45, 55],
    cold: [45, 55],
    poison: [35, 45],
    energy: [25, 35],
  },
  damageTypes: { physical: 70, cold: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  sound: 353,
  abilities: [castsSpells(), fireBreath()],
  loot: [
    ...lootPack('filthy rich', 5),
    { item: 'rope' },
    { item: 'rope' },
    { item: 'message in a bottle' },
  ],
  onThink: waterBall,
  onDeath(self, killer) {
    leviathanArtifacts(self, killer);
  },
});
