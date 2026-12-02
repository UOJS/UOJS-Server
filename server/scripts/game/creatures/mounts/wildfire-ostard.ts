import { castsSpells, creature } from '@uojs/server/scripting';

/**
 * A wildfire ostard, in Endless Journey: a frenzied ostard of a burning
 * colour, had from its statuette and not found in the wild. Goes for people
 * on sight and casts spells. It can be tamed, by a tamer of 96 or better,
 * takes three of its master's hands, and its master may ride it. Half of
 * its bite is physical, a quarter cold and a quarter poison. Its body
 * yields 3 meat. It hunts with the ostards.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wildfire ostard', {
  name: 'a wildfire ostard',
  bodies: [0xda],
  hue: 2758,
  hits: [400, 400],
  damage: [16, 22],
  str: 540,
  dex: 100,
  int: 150,
  stepSeconds: 0.4,
  wrestling: 98.2,
  tactics: 99.3,
  skills: {
    'Detecting Hidden': 80.9,
    'Evaluating Intelligence': 69.6,
    Magery: 65.5,
    Poisoning: 82.5,
    'Resisting Spells': 96.5,
  },
  resists: { physical: 65, fire: 45, cold: 40, poison: 55, energy: 35 },
  damageTypes: { physical: 50, cold: 25, poison: 25 },
  aggroRange: 10,
  fame: 300,
  karma: 300,
  taming: 96,
  eats: ['meat'],
  petSlots: 3,
  ridable: true,
  carves: { meat: 3 },
  pack: 'ostard',
  sound: 0x275,
  abilities: [castsSpells()],
  since: 'ej',
});
