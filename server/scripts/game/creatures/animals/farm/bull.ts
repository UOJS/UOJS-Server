import { creature } from '@uojs/server/scripting';

/**
 * A bull. Fights only when it is attacked, hunts with its pack (bull), runs when badly hurt.
 * It can be tamed, by a tamer of 71.1 or better. Its body yields 10 meat, 15 hides.
 * Half are black (hue 0x901).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bull', {
  name: 'a bull',
  bodies: [232, 233],
  hits: [50, 64],
  damage: [4, 9],
  str: 94,
  dex: 66,
  int: 61,
  stepSeconds: 0.4,
  wrestling: 49,
  tactics: 76,
  skills: { 'Resisting Spells': 21.3 },
  armor: 28,
  resists: { physical: [25, 30], cold: [10, 15] },
  aggroRange: 0,
  taming: 71.1,
  eats: ['grains and hay'],
  flees: 0.1,
  carves: { meat: 10, hides: 15 },
  sound: 100,
  pack: 'bull',
  onSpawn(self) {
    if (Math.random() < 0.5) self.setHue(0x901);
  },
});
