import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A dread spider. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it. It can be tamed, by a tamer of 96 or better.
 * It carries eight spiders' silk.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dread spider', {
  name: 'a dread spider',
  bodies: [11],
  hits: [118, 132],
  damage: [5, 17],
  str: 208,
  dex: 136,
  int: 298,
  stepSeconds: 0.4,
  wrestling: 68,
  tactics: 63,
  skills: {
    'Evaluating Intelligence': 72.6,
    Magery: 72.6,
    'Resisting Spells': 52.6,
    Poisoning: 80,
    'Detecting Hidden': 55,
  },
  armor: 36,
  resists: {
    physical: [40, 50],
    fire: [20, 30],
    cold: [20, 30],
    poison: [100, 100],
    energy: [20, 30],
  },
  damageTypes: { physical: 20, poison: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 96,
  petSlots: 3,
  poisonImmune: 4,
  sound: 1170,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('filthy rich'), { item: 0x0f8d, amount: 8 }],
});
