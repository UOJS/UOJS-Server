import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { baneBreath, baneOfPets } from './_pet-bane.ts';

/**
 * A serpentine dragon. Goes on sight only for those whose karma is below nothing, casts spells, breathes fire, sends back what is summoned against it.
 * It can be tamed, by a tamer of 108 or better. Its body yields 19 meat, 20 hides.
 * From Samurai Empire on it is three times as hard on a tamed pet (_pet-bane.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('serpentine dragon', {
  name: 'a serpentine dragon',
  bodies: [103],
  hits: [480, 480],
  damage: [5, 12],
  str: 126,
  dex: 211,
  int: 1021,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 55,
  skills: {
    'Evaluating Intelligence': 105.1,
    Magery: 115.1,
    Meditation: 100,
    'Resisting Spells': 100,
    'Detecting Hidden': 100,
  },
  armor: 36,
  resists: {
    physical: [35, 40],
    fire: [25, 35],
    cold: [25, 35],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 75, poison: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  dispels: true,
  taming: 108,
  petSlots: 3,
  carves: { meat: 19, hides: 20, scales: { amount: 6, colour: ['black', 'white'] } },
  sound: 362,
  sounds: { idle: 0x2c4, anger: 0x2c4, attack: 0x2c0, hurt: 0x2c3, death: 0x2c1 },
  abilities: [castsSpells(), baneBreath(), baneOfPets()],
  loot: [...lootPack('filthy rich', 2), ...lootPack('gems', 2)],
});
