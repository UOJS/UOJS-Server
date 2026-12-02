import { creature, deathBurst, poisonBite, regenerate } from '@uojs/server/scripting';

/**
 * Abilities are meant to be put together. This one has no behaviour of its
 * own at all: it is three abilities and some numbers.
 */
export default creature('bog lurker', {
  name: 'a bog lurker',
  bodies: [8],
  hue: 0x7d6,
  hits: [90, 120],
  damage: [8, 14],
  swingSeconds: 2.2,
  wrestling: 60,
  armor: 24,
  aggroRange: 6,
  gold: [40, 90],
  loot: [{ item: 0x0f7b, amount: [2, 5], chance: 0.6 }], // bloodmoss
  abilities: [
    poisonBite({ chance: 0.35, level: 1 }),
    regenerate({ every: 6, amount: [4, 8] }),
    deathBurst({ damage: [8, 14], range: 1 }),
  ],
});
