import { creature } from '@uojs/server/scripting';
import { ferretTalk } from './_ferret.ts';

/**
 * A ferret. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -21.3 or better. Its body yields 1 meat.
 * With another ferret within three tiles it says "dook" now and then, and may be answered (_ferret.ts).
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shimmering ferret', {
  name: 'a ferret',
  since: 'ml',
  bodies: [279],
  hits: [45, 50],
  damage: [7, 9],
  str: 45,
  dex: 55,
  int: 75,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 100 },
  resists: {
    physical: [45, 50],
    fire: [10, 14],
    cold: [30, 40],
    poison: [21, 25],
    energy: [20, 25],
  },
  aggroRange: 0,
  taming: -21.3,
  eats: ['fish'],
  flees: 0.2,
  carves: { meat: 1 },
  // Ferrets talk among themselves.
  ...ferretTalk,
});
