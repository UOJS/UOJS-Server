import { creature } from '@uojs/server/scripting';

/**
 * A cow. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 11.1 or better. Its body yields 8 meat, 12 hides.
 * Double-clicked, it may moo, and five times in a hundred it tips over.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cow', {
  name: 'a cow',
  bodies: [216, 231],
  hits: [18, 18],
  damage: [1, 4],
  str: 30,
  dex: 15,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 6,
  tactics: 6,
  skills: { 'Resisting Spells': 5.5 },
  armor: 10,
  resists: { physical: [5, 15] },
  aggroRange: 0,
  taming: 11.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 8, hides: 12 },
  sound: 120,
  // Double-clicked: five times in a hundred it tips over, and it may moo.
  onUse(self) {
    const roll = Math.floor(Math.random() * 100);
    if (roll < 5) {
      self.sound(121);
      self.animate(8, 3);
    } else if (roll < 20) self.sound(120);
    else if (roll < 40) self.sound(121);
  },
});
