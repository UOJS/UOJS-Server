import { creature, lootPack } from '@uojs/server/scripting';
import { clothesToCorpse } from '../../../people/_people.ts';
import { dressFighter, leaderDrops } from './_black-order.ts';

/**
 * The Black Order's high executioner of the Serpent's Fang Sect, of the
 * Citadel on Malas, from Mondain's Legacy on: a Serpent's Fang assassin made
 * stronger and hardier (game/creatures/monsters/humanoids/_black-order.ts),
 * dressed as they are. Its body has what an assassin's may, the Serpent Fang
 * key that is a third of the Citadel's offering, always, and one time in two
 * a sect badge of its own.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('serpents fang high executioner', {
  name: "Black Order High Executioner of the Serpent's Fang Sect",
  since: 'ml',
  bodies: [400, 401],
  hits: [800, 800],
  damage: [15, 20],
  str: 553,
  dex: 168,
  int: 168,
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
    physical: [65, 75],
    fire: [50, 60],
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
  onSpawn: (self) => dressFighter(self, 0x2a, 'sai'),
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    leaderDrops(corpse, 'serpent fang sect badge', 'serpent fang key');
  },
});
