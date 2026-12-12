import { creature, lootPack } from '@uojs/server/scripting';
import { maniacalLaugh } from '../../_tokuno-creatures.ts';

/**
 * A yomotsu warrior, of the Yomotsu Mines, from Samurai Empire on. Goes for
 * people on sight. Its body yields 1 meat.
 * One blow in ten it lands, it laughs maniacally and its foe is frozen for
 * four seconds or until struck (game/creatures/_tokuno-creatures.ts).
 * It carries a green gourd and an executioner's axe, long or short pants, and
 * shoes, sandals, boots or thigh boots.
 * It rummages through corpses, and makes Double Strikes of its own (game/creatures/_creature-moves.ts).
 * Left out: the bonsai seed one in four carries, which this server's plants do not have.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('yomotsu warrior', {
  name: 'a yomotsu warrior',
  bodies: [245],
  hits: [486, 530],
  damage: [8, 10],
  str: 508,
  dex: 158,
  int: 24,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 100,
  anatomy: 90,
  skills: { 'Resisting Spells': 86.6 },
  resists: {
    physical: [65, 85],
    fire: [30, 50],
    cold: [45, 65],
    poison: [35, 55],
    energy: [25, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1106,
  sounds: { idle: 0x42a, attack: 0x435, hurt: 0x436, death: 0x43a },
  since: 'se',
  loot: [
    ...lootPack('rich', 2),
    ...lootPack('gems', 2),
    { item: 0x0c66 }, // green gourd
    { item: 0x0f45 }, // executioner's axe
    { item: [0x1539, 0x152e] }, // long or short pants
    { item: [0x170f, 0x170d, 0x170b, 0x1711] }, // shoes, sandals, boots or thigh boots
  ],
  onHit: (self, target) => maniacalLaugh(self, target),
});
