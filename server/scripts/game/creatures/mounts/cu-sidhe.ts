import { creature, lootPack } from '@uojs/server/scripting';
import { oneHue } from '../_hues.ts';

/**
 * A cu sidhe, from Mondain's Legacy on. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 101.1 or better. Its body yields 3 meat, 10 hides.
 * Its master may ride it.
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 * A few are of rare colours: one in 23,301 of fire (0x489), about one in 475 of six
 * bright hues, about one in 52 of six dark ones.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cu sidhe', {
  name: 'a cu sidhe',
  since: 'ml',
  bodies: [277],
  hits: [1010, 1275],
  damage: [21, 28],
  str: 1213,
  dex: 160,
  int: 268,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 95,
  anatomy: 67,
  skills: { 'Resisting Spells': 82.7, Healing: 85.6 },
  resists: {
    physical: [50, 65],
    fire: [25, 45],
    cold: [70, 85],
    poison: [30, 50],
    energy: [70, 85],
  },
  damageTypes: { physical: 0, cold: 50, energy: 50 },
  aggroRange: 0,
  gold: [500, 800],
  taming: 101.1,
  eats: ['fruits and vegetables'],
  petSlots: 4,
  flees: 0.2,
  carves: { meat: 3, hides: 10 },
  sounds: { idle: 0x577, anger: 0x578, attack: 0x576, hurt: 0x576, death: 0x579 },
  loot: [...lootPack('filthy rich', 5)],
  ridable: true,
  statLossAfterTame: true,
  onSpawn(self) {
    const chance = Math.random() * 23301;
    if (chance <= 1) self.setHue(0x489);
    else if (chance < 50) self.setHue(oneHue([0x657, 0x515, 0x4b1, 0x481, 0x482, 0x455]));
    else if (chance < 500) self.setHue(oneHue([0x97a, 0x978, 0x901, 0x8ac, 0x5a7, 0x527]));
  },
});
