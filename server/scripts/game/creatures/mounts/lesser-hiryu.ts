import { creature, lootPack } from '@uojs/server/scripting';
import { hiryuDismount, hiryuHue } from '../_tokuno-creatures.ts';
import { library } from '../_monster-abilities.ts';

/**
 * A lesser hiryu, of Tokuno, from Samurai Empire on. Goes for people on sight.
 * It can be tamed, by a tamer of 98.7 or better. Its body yields 16 meat, 60 hides.
 * Its master may ride it. A few are of rare colours (75 in 1075).
 *
 * Its blows may knock a rider from their mount, its Dismount
 * (game/creatures/_tokuno-creatures.ts).
 *
 * Its Grasping Claw weakens its foe's physical resistance
 * (game/creatures/_monster-abilities.ts).
 *
 * Left out: the bonsai seed a third carry, which this server's plants do
 * not have. Taming it costs it half its stats and
 * hit points (skills/animal-taming.ts;
 * the halving of its strength and dexterity alone is Time of Legends').
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lesser hiryu', {
  name: 'a lesser hiryu',
  bodies: [243],
  hits: [401, 600],
  damage: [18, 23],
  str: 356,
  dex: 221,
  int: 313,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 105,
  anatomy: 78,
  skills: { 'Resisting Spells': 92.6 },
  resists: {
    physical: [45, 70],
    fire: [60, 80],
    cold: [5, 15],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 98.7,
  eats: ['meat'],
  petSlots: 3,
  carves: { meat: 16, hides: 60 },
  sounds: { idle: 0x4fd, anger: 0x4fe, attack: 0x4fc, hurt: 0x4ff, death: 0x4fb },
  abilities: [library('GraspingClaw')],
  loot: [...lootPack('filthy rich', 2), ...lootPack('gems', 4)],
  ridable: true,
  statLossAfterTame: true,
  since: 'se',
  onSpawn(self) {
    const colour = hiryuHue();
    if (colour) self.setHue(colour);
  },
  onHit: (self, target) => hiryuDismount(self, target),
});
