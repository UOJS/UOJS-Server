import { creature } from '@uojs/server/scripting';

/**
 * A death adder. Goes for people on sight; half its blows poison, greater four times
 * in five and deadly the fifth.
 * No poison up to lethal harms it.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('death adder', {
  name: 'a death adder',
  since: 'aos',
  bodies: [21],
  hue: 0x455,
  hits: [50, 50],
  damage: [1, 4],
  str: 70,
  dex: 150,
  int: 100,
  stepSeconds: 0.2,
  wrestling: 90,
  tactics: 50,
  skills: { 'Resisting Spells': 100, Poisoning: 150 },
  resists: { physical: [10, 10], poison: [100, 100] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 219,
  abilities: [
    {
      name: 'poison bite',
      poisonLevel: 3,
      hit(self, target) {
        if (Math.random() < 0.5) target.poison(Math.random() < 0.8 ? 2 : 3, self);
      },
    },
  ],
});
