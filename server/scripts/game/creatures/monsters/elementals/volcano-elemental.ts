import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A volcano elemental. Goes for people on sight, breathes fire.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('volcano elemental', {
  name: 'a volcano elemental',
  bodies: [15],
  hue: 0xaa6,
  hits: [800, 1200],
  damage: [18, 24],
  str: 478,
  dex: 182,
  int: 383,
  stepSeconds: 0.4,
  wrestling: 79,
  tactics: 87,
  anatomy: 6,
  skills: {
    'Evaluating Intelligence': 88.7,
    Magery: 91.4,
    Meditation: 100.3,
    'Resisting Spells': 104.1,
  },
  resists: {
    physical: [60, 70],
    fire: [20, 30],
    cold: [20, 30],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, fire: 90 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x60d, anger: 0x60a, hurt: 0x60c, death: 0x60b },
  abilities: [fireBreath()],
  loot: [...lootPack('filthy rich', 3), ...lootPack('gems', 2), ...lootPack('medium scrolls')],
  since: 'tol',
});
