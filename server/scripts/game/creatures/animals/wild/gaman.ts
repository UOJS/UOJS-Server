import { creature } from '@uojs/server/scripting';

/**
 * A gaman, of Tokuno, from Samurai Empire on. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 68.7 or better. Its body yields 10 meat, 15 hides.
 *
 * From Mondain's Legacy on the body of one that was no one's holds its horns.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gaman', {
  name: 'a gaman',
  bodies: [248],
  hits: [131, 160],
  damage: [6, 11],
  str: 161,
  dex: 131,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 54,
  tactics: 77,
  skills: { 'Resisting Spells': 40.1 },
  resists: {
    physical: [50, 70],
    fire: [30, 50],
    cold: [30, 50],
    poison: [40, 60],
    energy: [30, 50],
  },
  aggroRange: 0,
  taming: 68.7,
  eats: ['grains and hay'],
  flees: 0.1,
  since: 'se',
  onDeath(self, _killer, corpse) {
    if (self.masterSerial === undefined && self.engine.era.atLeast('ml'))
      corpse?.add('gaman horns');
  },
  carves: { meat: 10, hides: 15 },
  sounds: { idle: 0x4f7, anger: 0x4f8, attack: 0x4f6, hurt: 0x4f9, death: 0x4f5 },
});
