import { creature, lootPack } from '@uojs/server/scripting';
import { ninjaFighting, ninjaHides } from '../../_eastern-fighters.ts';
import { growHair, hue, LAYER } from '../../../people/_people.ts';
import { changeWeapon, gearToCorpse } from '../../_tokuno-creatures.ts';

/**
 * An elite ninja of Tokuno, from Samurai Empire on: a man or a woman who goes
 * for people on sight and is always reckoned a murderer, whom no bard can
 * touch (game/skills/_barding.ts). It fights as a ninja
 * (game/creatures/_eastern-fighters.ts): with its Ninjitsu (95 to 120) it
 * readies Ninjitsu's moves, calls up mirror images, throws what it carries,
 * and out of a fight now and then hides in a puff of smoke and moves unseen,
 * with Hiding of 100 and Stealth of 120. Below a fifth of its health it runs
 * from a fight, as any fighter does, and may hide as it runs.
 *
 * It wears ninja tabi and a leather ninja jacket, hood, pants and mitts, and
 * at its waist a leather ninja belt of twenty shuriken poisoned with twenty
 * charges of greater poison; in its pack a fukiya of ten darts with ten
 * charges of regular poison, or, with a hundred Ninjitsu or more, two with
 * greater (game/combat/). Neither belt nor fukiya can be taken from it,
 * nor falls with its body. One in three carries a smoke bomb. Its pack holds
 * a tessen or a wakizashi, nunchaku or a daisho, a sai or tekagi, and a
 * kama or a katana: it takes one of them up when it is made, and in a fight
 * another every thirty seconds to a minute. What it wears
 * and carries but the belt and fukiyas falls with its body, with a Book of
 * Ninjitsu.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const either = (a: number, b: number): number => (Math.random() < 0.5 ? a : b);
const GREATER = 2,
  REGULAR = 1;

export default creature('elite ninja', {
  name: 'an elite ninja',
  bodies: [400, 401],
  hits: [251, 350],
  damage: [12, 20],
  str: 175,
  dex: 88,
  int: 158,
  stepSeconds: 0.4,
  wrestling: 107.5,
  tactics: 122.5,
  anatomy: 112.5,
  skills: {
    'Resisting Spells': 90,
    Fencing: 107.5,
    'Mace Fighting': 107.5,
    Swordsmanship: 107.5,
    Ninjitsu: 107.5,
    Hiding: 100,
    Stealth: 120,
  },
  resists: {
    physical: [35, 65],
    fire: [40, 60],
    cold: [25, 45],
    poison: [40, 60],
    energy: [35, 55],
  },
  damageTypes: { physical: 65, fire: 15, poison: 15, energy: 5 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 8500,
  karma: -8500,
  since: 'se',
  abilities: [ninjaFighting()],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('gems', 2),
    { item: 'book of ninjitsu' },
  ],
  onSpawn(self) {
    self.setHue(hue.skin());
    growHair(self);
    self.setSkill('Ninjitsu', 95 + Math.random() * 25);
    const belt = self.dress(0x2790, LAYER.waist); // leather ninja belt
    belt.set('uses', 20);
    belt.set('poison', GREATER);
    belt.set('poisonCharges', 20);
    belt.set('keptOnDeath', true);
    self.dress(0x0e75, LAYER.backpack);
    const two = self.skill('Ninjitsu') >= 100;
    for (let i = 0; i < (two ? 2 : 1); i++) {
      const fukiya = self.give('fukiya');
      fukiya?.set('uses', 10);
      fukiya?.set('poison', two ? GREATER : REGULAR);
      fukiya?.set('poisonCharges', 10);
      fukiya?.set('keptOnDeath', true);
    }
    self.dress(0x2797, LAYER.shoes); // ninja tabi
    self.dress(0x2793, LAYER.innerTorso); // leather ninja jacket
    self.dress(0x278e, LAYER.helm); // leather ninja hood
    self.dress(0x2791, LAYER.pants); // leather ninja pants
    self.dress(0x2792, LAYER.gloves); // leather ninja mitts
    if (Math.random() < 0.33) self.give('smoke bomb');
    self.give(either(0x27a3, 0x27a4)); // a tessen or a wakizashi
    self.give(either(0x27ae, 0x27a9)); // nunchaku or a daisho
    self.give(either(0x27af, 0x27ab)); // a sai or tekagi
    self.give(either(0x27ad, 0x13ff)); // a kama or a katana
    changeWeapon(self, true);
  },
  onThink(self) {
    ninjaHides(self);
    changeWeapon(self);
  },
  onOrder(self, what) {
    if (what === 'fleeing') ninjaHides(self, true);
  },
  onDeath: (self, _killer, corpse) => gearToCorpse(self, corpse),
});
