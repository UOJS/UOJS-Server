import { creature } from '@uojs/server/scripting';

/**
 * A tiger cub. Fights only when it is attacked, hunts with its pack (feline), runs when badly hurt.
 * Its body yields 1 meat. The trappers' enclosures in the Valley of Eodon keep them for the
 * Kurak's quest, and a pet tiger cub statuette gives one (features/valley-of-one/index.ts); Publish 92
 * lowered their intelligence (to the reference server's 20) and let them be healed by magic and
 * Veterinary, as any creature is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tiger cub', {
  name: 'a tiger cub',
  bodies: [1309],
  hits: [50, 60],
  damage: [10, 12],
  str: 100,
  dex: 100,
  int: 20,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 40,
  skills: { 'Resisting Spells': 5 },
  resists: { physical: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  carves: { meat: 1 },
  sound: 105,
  pack: 'feline',
  since: 'tol',
});
