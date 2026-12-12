import { creature, lootPack } from '@uojs/server/scripting';
import { clothesToCorpse } from '../../../people/_people.ts';
import { dressFighter, followerDrops } from './_black-order.ts';

/**
 * A Black Order thief of the Tiger's Claw Sect, of the Citadel on Malas,
 * from Mondain's Legacy on (game/creatures/monsters/humanoids/_black-order.ts):
 * a man or a woman who goes for people on sight and is always reckoned a
 * murderer, in thigh boots, a fancy shirt and leather ninja pants of the
 * sect's black, a studded mempo and a light plate jingasa, a jin baori and
 * studded gloves of the Tiger's Claw, with a wakizashi. What it wears falls
 * with its body, and three times in ten a Tiger's Claw sect badge.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tigers claw thief', {
  name: "Black Order Thief of the Tiger's Claw Sect",
  since: 'ml',
  bodies: [400, 401],
  hits: [800, 815],
  damage: [13, 15],
  str: 350,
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
  armor: 58,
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
  fame: 13000,
  karma: -13000,
  loot: [...lootPack('filthy rich', 4)],
  onSpawn: (self) => dressFighter(self, 0x69, 'wakizashi'),
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    followerDrops(corpse, 'tiger claw sect badge');
  },
});
