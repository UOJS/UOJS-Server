import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { clothesToCorpse, growHair, hue, LAYER, MEN, oneOf } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people and creatures of Haochi's Trials, the new samurai's quest at
 * the samurai's dojo on Malas (game/features/dojo-quests/haochi.ts), from Samurai
 * Empire on:
 *
 * - Daimyo Haochi, the Honorable Samurai Legend: samurai tabi, a jin-baori,
 *   plate haidate, kabuto, mempo, do and hiro sode;
 * - Haochi's guardsmen, who stand at the gates of the trials: a man's name
 *   and hair, a leather do and hiro sode, samurai tabi of a colour, studded
 *   haidate, plate suneate or leather suneate, one of four helms, a no-dachi,
 *   a lajatang or a wakizashi;
 * - Disheveled Relnia the gypsy of the fourth trial: thigh boots, a fancy
 *   shirt, a skullcap and a skirt;
 *
 * questers all, who cannot be hurt and stand where they are; and the trials'
 * creatures, each of which fights only whoever sets upon it:
 *
 * - the young ronin of the first trial, murderers all: a
 *   leather do and hiro sode, tabi, legs and a bandana of a colour, and one
 *   of three swords (the cursed souls beside them are the cursed soul of
 *   every era, creatures/monsters/undead/cursed-soul.ts);
 * - the fierce dragon of the second trial, which never moves and is all but
 *   unhurtable (95 to 98 of every resist, six thousand hits); the deadly imp
 *   beside it, the injured wolves of the third and the diseased cats of the
 *   fourth are the creatures of those names of every era
 *   (creatures/monsters/daemons/deadly-imp.ts, animals/wild/injured-wolf.ts,
 *   animals/farm/diseased-cat.ts);
 * - the young ninja of the seventh, murderers: ninja tabi, leather ninja
 *   pants, jacket and belt, a bandana and a tessen, kama or lajatang.
 *
 * The harm of the young ronin and ninja, who fight with the weapons they
 * hold, is the span of those weapons from Age of Shadows on. A fierce dragon
 * has sounds of its own (0x2C0 to 0x2C4), which do not run in the order this
 * server's five sounds do: here it makes a serpentine dragon's (362), its
 * body's.
 */

/** A quester of the quest: stands where it was raised, and cannot be hurt. */
const quester = (
  title: string,
  more: Partial<CreatureScript> & { dress: (self: Creature) => void },
): CreatureScript => {
  const { dress, ...rest } = more;
  return townsperson(title, 0, {
    bodies: [400],
    str: 100,
    dex: 100,
    int: 25,
    since: 'se',
    wears: [],
    ...rest,
    onSpawn(self) {
      self.setHome(undefined, 0);
      dress(self);
    },
  });
};

/** The trials' fighters: they fight only those who set upon them. */
const trialFighter = (script: CreatureScript): CreatureScript => ({
  stepSeconds: 0.4,
  aggroRange: 0,
  since: 'se',
  ...script,
});

const haochi = creature(
  'haochi',
  quester('the Honorable Samurai Legend', {
    givenNames: ['Daimyo Haochi'],
    hue: 0x8403,
    dress(self) {
      self.dress(0x204a, LAYER.hair, { hue: 0x901 });
      self.dress(0x2796, LAYER.shoes); // samurai tabi
      self.dress(0x27a1, LAYER.middleTorso); // jin-baori
      self.dress(0x278d, LAYER.pants); // plate haidate
      self.dress(0x2789, LAYER.helm); // standard plate kabuto
      self.dress(0x2779, LAYER.neck); // plate mempo
      self.dress(0x277d, LAYER.innerTorso); // plate do
      self.dress(0x2780, LAYER.arms); // plate hiro sode
    },
  }),
);

const guardsman = creature(
  'haochis guardsman',
  quester('the Guardsman of Daimyo Haochi', {
    givenNames: MEN,
    dress(self) {
      self.setHue(hue.skin());
      growHair(self);
      self.dress(0x27c6, LAYER.innerTorso); // leather do
      self.dress(0x277e, LAYER.arms); // leather hiro sode
      self.dress(0x2796, LAYER.shoes, { hue: hue.nondyed() }); // samurai tabi
      self.dress(oneOf([0x278b, 0x2788, 0x2786]), LAYER.pants); // studded haidate, plate suneate, leather suneate
      self.dress(oneOf([0x2778, 0x2774, 0x2781, 0x2776]), LAYER.helm); // decorative plate kabuto, chain hatsuburi, light plate jingasa, leather jingasa
      const weapon = oneOf([0x27a2, 0x27a7, 0x27a4]); // no-dachi, lajatang, wakizashi
      self.dress(weapon, weapon === 0x27a4 ? LAYER.oneHanded : LAYER.twoHanded);
    },
  }),
);

const relnia = creature(
  'relnia',
  quester('the Gypsy', {
    givenNames: ['Disheveled Relnia'],
    bodies: [401],
    hue: 0x83ff,
    dress(self) {
      self.dress(0x203c, LAYER.hair, { hue: 0x654 });
      self.dress(0x1711, LAYER.shoes, { hue: 0x901 }); // thigh boots
      self.dress(0x1efd, LAYER.shirt, { hue: 0x5f3 }); // fancy shirt
      self.dress(0x1544, LAYER.helm, { hue: 0x6a7 }); // skullcap
      self.dress(0x1516, LAYER.outerLegs, { hue: 0x544 }); // skirt
    },
  }),
);

/** A man of the trials: skin and hair of the usual colours, and a beard half the time. */
function man(self: Creature): void {
  self.setHue(hue.skin());
  growHair(self, { beard: 0.5 });
}

const youngRonin = creature(
  'young ronin',
  trialFighter({
    name: 'a young ronin',
    bodies: [400],
    str: 45,
    dex: 30,
    int: 5,
    hits: [10, 20],
    damage: [11, 18],
    flees: 0.2,
    fleesByChance: true,
    tactics: 50,
    skills: { Swordsmanship: 50 },
    notoriety: 'murderer',
    onSpawn(self) {
      man(self);
      self.dress(0x27c6, LAYER.innerTorso); // leather do
      self.dress(0x277e, LAYER.arms); // leather hiro sode
      self.dress(0x2796, LAYER.shoes); // samurai tabi
      self.dress(oneOf([0x278b, 0x2788, 0x2786]), LAYER.pants); // studded haidate, plate suneate, leather suneate
      self.dress(0x1540, LAYER.helm, { hue: hue.nondyed() }); // bandana
      const weapon = oneOf([0x27a2, 0x27a7, 0x27a4]); // no-dachi, lajatang, wakizashi
      self.dress(weapon, weapon === 0x27a4 ? LAYER.oneHanded : LAYER.twoHanded);
    },
    onDeath: (self, _killer, corpse) => clothesToCorpse(self, corpse),
  }),
);

const fierceDragon = creature(
  'fierce dragon',
  trialFighter({
    name: 'a fierce dragon',
    bodies: [103],
    sound: 362,
    str: 6010,
    dex: 1,
    int: 860,
    hits: [6000, 6020],
    damage: [50, 80],
    flees: 0.2,
    fleesByChance: true,
    wrestling: 120,
    tactics: 120,
    skills: { Magery: 120 },
    resists: {
      physical: [95, 98],
      fire: [95, 98],
      cold: [95, 98],
      poison: [95, 98],
      energy: [95, 98],
    },
    damageTypes: { fire: 100 },
    fame: 15000,
    karma: 15000,
    onSpawn: (self) => self.setHome(undefined, 0),
  }),
);

const youngNinja = creature(
  'young ninja',
  trialFighter({
    name: 'a young ninja',
    bodies: [400],
    str: 45,
    dex: 30,
    int: 5,
    hits: [20, 30],
    damage: [10, 18],
    flees: 0.2,
    fleesByChance: true,
    tactics: 50,
    skills: { Swordsmanship: 50 },
    notoriety: 'murderer',
    onSpawn(self) {
      man(self);
      self.dress(0x2797, LAYER.shoes); // ninja tabi
      self.dress(0x2791, LAYER.pants); // leather ninja pants
      self.dress(0x2793, LAYER.innerTorso); // leather ninja jacket
      self.dress(0x2790, LAYER.waist); // leather ninja belt
      self.dress(0x1540, LAYER.helm, { hue: hue.nondyed() }); // bandana
      self.dress(oneOf([0x27a3, 0x27ad, 0x27a7]), LAYER.twoHanded); // tessen, kama, lajatang
    },
    onDeath: (self, _killer, corpse) => clothesToCorpse(self, corpse),
  }),
);

export default [haochi, guardsman, relnia, youngRonin, fierceDragon, youngNinja];
