import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { baneBreath, baneOfPets } from '../monsters/dragons/_pet-bane.ts';
import { renowned } from './_renowned.ts';

/**
 * Skeletal Dragon, from Stygian Abyss on. Goes for people on sight, casts spells, breathes fire, sends back what is summoned against it.
 * No poison up to lethal harms it. Its body yields 19 meat, 20 hides.
 * From Samurai Empire on it is three times as hard on a tamed pet (game/creatures/monsters/dragons/_pet-bane.ts).
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeletal dragon renowned', {
  name: 'Skeletal Dragon',
  since: 'sa',
  bodies: [104],
  hue: 0x38a,
  hits: [558, 599],
  damage: [29, 35],
  str: 964,
  dex: 150,
  int: 554,
  stepSeconds: 0.2,
  wrestling: 99,
  tactics: 99,
  skills: { 'Evaluating Intelligence': 90.1, Magery: 90.1, 'Resisting Spells': 115.2 },
  armor: 80,
  resists: {
    physical: [75, 80],
    fire: [40, 60],
    cold: [40, 60],
    poison: [70, 80],
    energy: [40, 60],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned([], ['axe of abandon', 'demon bridle ring', 'void infused kilt', 'blade of battle']),
  bleedImmune: true,
  poisonImmune: 4,
  carves: { meat: 19, hides: 20 },
  sound: 1160,
  dispels: true,
  abilities: [castsSpells(), baneBreath(), baneOfPets()],
  loot: [...lootPack('rich', 3)],
});
