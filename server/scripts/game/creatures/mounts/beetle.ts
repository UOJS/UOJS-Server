import { creature } from '@uojs/server/scripting';
import { quickenOnSpell, slowWhenCalm } from './_quickened.ts';

/**
 * A giant beetle. Goes for people on sight.
 * It can be tamed, by a tamer of 29.1 or better.
 * Its master may ride it and has a pack on it to fill. It must be beaten
 * down to a tenth of its health before it is first tamed, and loses half its
 * stats and hit points when it is, in every era. A harmful spell quickens a
 * wild one to a tenth of a second a step until its fight is over
 * (_quickened.ts).
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('beetle', {
  name: 'a giant beetle',
  since: 'aos',
  bodies: [791],
  hits: [200, 200],
  damage: [7, 20],
  str: 300,
  dex: 100,
  int: 500,
  stepSeconds: 0.5,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 80 },
  resists: {
    physical: [30, 40],
    fire: [20, 30],
    cold: [20, 30],
    poison: [20, 30],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 29.1,
  eats: ['meat'],
  petSlots: 3,
  subdueBeforeTame: true,
  ridable: true,
  packAnimal: true,
  onOrder: (self, what) => quickenOnSpell(self, what),
  onThink: slowWhenCalm,
  sounds: { idle: 0x21d, anger: 0x21d, attack: 0x162, hurt: 0x163, death: 0x21d },
});
