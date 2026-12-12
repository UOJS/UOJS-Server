import { creature, lootPack } from '@uojs/server/scripting';
import { clothesToCorpse } from '../../../people/_people.ts';
import { dressFighter, followerDrops } from './_black-order.ts';

/**
 * A Black Order assassin of the Serpent's Fang Sect, of the Citadel on
 * Malas, from Mondain's Legacy on (game/creatures/monsters/humanoids/_black-order.ts):
 * a man or a woman who goes for people on sight and is always reckoned a
 * murderer, dressed as the Tiger's Claw are but in the Serpent's Fang's jin
 * baori and studded gloves, with a black sai. What it wears falls with its
 * body, and three times in ten a Serpent's Fang sect badge.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('serpents fang assassin', {
  name: "Black Order Assassin of the Serpent's Fang Sect",
  since: 'ml',
  bodies: [400, 401],
  hits: [440, 500],
  damage: [13, 15],
  str: 450,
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
  armor: 58,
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
  fame: 13000,
  karma: -13000,
  loot: [...lootPack('filthy rich', 4)],
  onSpawn: (self) => dressFighter(self, 0x2a, 'sai'),
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    followerDrops(corpse, 'serpent fang sect badge');
  },
});
