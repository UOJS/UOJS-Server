import { creature, lootPack } from '@uojs/server/scripting';
import { clothesToCorpse } from '../../../people/_people.ts';
import { dressFighter, leaderDrops } from './_black-order.ts';

/**
 * The Black Order's master of the Tiger's Claw Sect, of the Citadel on
 * Malas, from Mondain's Legacy on: a Tiger's Claw thief made stronger and
 * hardier (game/creatures/monsters/humanoids/_black-order.ts), dressed as
 * they are. Its body has what a thief's may, the Tiger Claw key that is a
 * third of the Citadel's offering, always, and one time in two a sect badge
 * of its own.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tigers claw master', {
  name: "Black Order Master of the Tiger's Claw Sect",
  since: 'ml',
  bodies: [400, 401],
  hits: [850, 875],
  damage: [15, 20],
  str: 450,
  dex: 408,
  int: 208,
  stepSeconds: 0.4,
  wrestling: 107.5,
  tactics: 122.5,
  anatomy: 112.5,
  skills: {
    'Resisting Spells': 90,
    Fencing: 89,
    Swordsmanship: 97.6,
    Ninjitsu: 105,
    Hiding: 110,
    Stealth: 110,
  },
  armor: 60,
  resists: {
    physical: [45, 65],
    fire: [60, 70],
    cold: [55, 60],
    poison: [30, 50],
    energy: [30, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 25000,
  karma: -25000,
  loot: [...lootPack('filthy rich', 6)],
  onSpawn: (self) => dressFighter(self, 0x69, 'wakizashi'),
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    leaderDrops(corpse, 'tiger claw sect badge', 'tiger claw key');
  },
});
