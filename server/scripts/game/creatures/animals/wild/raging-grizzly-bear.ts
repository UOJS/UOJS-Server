import { creature } from '@uojs/server/scripting';

/**
 * A raging grizzly bear. Fights only when it is attacked, hunts with its pack (bear), runs when badly hurt.
 * Its body yields 4 meat, 32 hides.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('raging grizzly bear', {
  name: 'a raging grizzly bear',
  since: 'ml',
  bodies: [212],
  hits: [751, 930],
  damage: [18, 23],
  str: 1401,
  dex: 926,
  int: 276,
  stepSeconds: 0.4,
  wrestling: 81,
  tactics: 92,
  anatomy: 0,
  skills: { 'Resisting Spells': 43.7 },
  armor: 24,
  resists: { physical: [50, 70], cold: [30, 50], poison: [10, 20], energy: [10, 20] },
  aggroRange: 0,
  flees: 0.2,
  carves: { meat: 4, hides: 32 },
  sound: 163,
  pack: 'bear',
});
