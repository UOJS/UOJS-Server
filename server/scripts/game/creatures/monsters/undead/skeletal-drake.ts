import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A skeletal drake. Goes for people on sight, casts spells, sends back what is summoned against it.
 * No poison up to lethal harms it. Its body yields 19 meat, 20 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeletal drake', {
  name: 'a skeletal drake',
  bodies: [104],
  hue: 0x835,
  hits: [300, 400],
  damage: [29, 35],
  str: 650,
  dex: 85,
  int: 350,
  stepSeconds: 0.4,
  wrestling: 68,
  tactics: 78,
  skills: { 'Evaluating Intelligence': 52.5, Magery: 57.5, 'Resisting Spells': 82.5 },
  armor: 80,
  resists: {
    physical: [75, 80],
    fire: [40, 60],
    cold: [40, 60],
    poison: [70, 80],
    energy: [40, 60],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  carves: { meat: 19, hides: 20 },
  sound: 1160,
  dispels: true,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2), ...lootPack('gems', 4)],
});
