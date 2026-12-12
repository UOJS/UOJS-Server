import { creature } from '@uojs/server/scripting';

/**
 * A revenant: the spirit a necromancer sends after one enemy (Vengeful
 * Spirit), from Age of Shadows on. It goes for that one
 * alone, follows them anywhere, and is gone when they die or its time is up
 * (game/magic/necromancy.ts). How skilled and how hardy it is goes by the
 * caster's Spirit Speak, which the spell sets as it calls it up; these are
 * its numbers for a master of it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('revenant', {
  name: 'a revenant',
  bodies: [400],
  hue: 1,
  hits: [200, 200],
  damage: [16, 17],
  str: 200,
  dex: 150,
  int: 150,
  stepSeconds: 0.36,
  swingSeconds: 2,
  wrestling: 100,
  tactics: 100,
  skills: { Swordsmanship: 100, 'Resisting Spells': 100, 'Detecting Hidden': 75 },
  resists: {
    physical: [56, 66],
    fire: [16, 16],
    cold: [56, 66],
    poison: [100, 100],
    energy: [56, 66],
  },
  armor: 32,
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  wears: [
    [0x2683, 22, 0x455],
    [0x143e, 2, 1],
  ],
  since: 'aos',
});
