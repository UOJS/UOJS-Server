import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { baneBreath, baneOfPets } from '../dragons/_pet-bane.ts';

/**
 * A skeletal dragon. Goes for people on sight, casts spells (from Age of Shadows a necromancer's too), breathes fire, sends back what is summoned against it.
 * No poison up to lethal harms it. Its body yields 19 meat, 20 hides.
 * From Samurai Empire on it is three times as hard on a tamed pet (game/creatures/monsters/dragons/_pet-bane.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeletal dragon', {
  name: 'a skeletal dragon',
  bodies: [104],
  hits: [558, 599],
  damage: [29, 35],
  str: 964,
  dex: 134,
  int: 554,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 99,
  skills: {
    'Evaluating Intelligence': 90.1,
    Magery: 90.1,
    'Resisting Spells': 115.2,
    Necromancy: 90,
    'Spirit Speak': 90,
  },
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
  dispels: true,
  bleedImmune: true,
  poisonImmune: 4,
  carves: { meat: 19, hides: 20 },
  sound: 1160,
  abilities: [castsSpells(), baneBreath(), baneOfPets()],
  loot: [...lootPack('filthy rich', 4), ...lootPack('gems', 5)],
});
