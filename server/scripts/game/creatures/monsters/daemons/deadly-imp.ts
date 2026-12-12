import { creature } from '@uojs/server/scripting';

/**
 * A deadly imp. Fights only when it is attacked, and never moves from where
 * it was raised: the imp of Haochi's second trial (game/features/dojo-quests/haochi.ts),
 * all but unhurtable.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('deadly imp', {
  name: 'a deadly imp',
  bodies: [74],
  hue: 0x66a,
  hits: [1000, 1000],
  damage: [50, 80],
  str: 103,
  dex: 71,
  int: 96,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 120,
  skills: { Magery: 120 },
  resists: {
    physical: [95, 98],
    fire: [95, 98],
    cold: [95, 98],
    poison: [95, 98],
    energy: [95, 98],
  },
  damageTypes: { fire: 100 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 422,
  fame: 2500,
  karma: -2500,
  onSpawn: (self) => self.setHome(undefined, 0),
  since: 'se',
});
