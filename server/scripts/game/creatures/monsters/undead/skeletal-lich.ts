import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A skeletal lich, from Stygian Abyss on. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeletal lich', {
  name: 'a skeletal lich',
  since: 'sa',
  bodies: [309],
  hue: 0x541,
  hits: [1200, 1200],
  damage: [8, 10],
  str: 326,
  dex: 75,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 92,
  skills: {
    'Evaluating Intelligence': 127.2,
    Magery: 127.2,
    'Resisting Spells': 187.1,
    Necromancy: 110,
  },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [20, 30],
    cold: [50, 70],
    poison: [40, 50],
    energy: [20, 30],
  },
  damageTypes: { physical: 0, cold: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1165,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2)],
});
