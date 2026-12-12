import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { LAYER, hue, oneOf } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of City Loyalty, from High Seas on (game/features/city-loyalty/index.ts
 * and game/features/city-loyalty/ place them and do what they do): each loyalty city's
 * herald, guard captain and Minister of Trade, who cannot be hurt and stand
 * where they are put; Slim the Fence, in three of Felucca's taverns; and the
 * raiders the guard captains want brought in.
 */

interface Own {
  heraldThink(self: Creature): void;
  captainThink(self: Creature): void;
  raiderThink(self: Creature): boolean;
}
interface Trades {
  useMinister(self: Creature, by: Being): void;
}
const own = (self: Creature): Own | undefined => self.engine.service<Own>('city-loyalty');
/** Kept where it was put: no wandering, not a step (the creatures system's `cantWalk`). */
const standStill = (self: Creature): void => {
  self.data['cantWalk'] = true;
};

/** A herald by a city's stone: in a doublet and feathered hat of 1157, a fancy shirt and long pants of 1908, boots of 2012 and a gold ring. */
const herald = creature(
  'city herald',
  townsperson('the city herald', 0, {
    since: 'hs',
    str: 150,
    dex: 150,
    int: 50,
    // They stand where they are put, and never take a step.
    onSpawn: standStill,
    wears: [
      [0x1f7b, LAYER.middleTorso, 1157], // a doublet
      [0x1efd, LAYER.shirt, 1908], // a fancy shirt
      [0x171a, LAYER.helm, 1157], // a feathered hat
      [0x1539, LAYER.pants, 1908], // long pants
      [0x170b, LAYER.shoes, 2012], // boots
      [0x108a, 8, 0], // a gold ring
    ],
    onThink(self) {
      own(self)?.heraldThink(self);
    },
  }),
);

/** A guard captain: a plate (or, for a woman, studded) chest, short pants of 1508, a body sash of 1326 and a halberd. */
const captain = creature(
  'guard captain',
  townsperson('the guard captain', 0, {
    since: 'hs',
    str: 150,
    dex: 150,
    int: 50,
    // They stand where they are put, and never take a step.
    onSpawn: standStill,
    wears: [
      [0x152e, LAYER.pants, 1508], // short pants
      [0x1415, LAYER.innerTorso, 0], // a plate chest
      [0x1541, LAYER.middleTorso, 1326], // a body sash
      [0x143e, LAYER.twoHanded, 0], // a halberd
    ],
    onThink(self) {
      own(self)?.captainThink(self);
    },
  }),
);

/** A Minister of Trade at a city's docks: a cloak of 1157, a body sash of 1326, a chain chest and thigh boots of 1908, a gold ring. */
const minister = creature(
  'trade minister',
  townsperson('the minister of trade', 0, {
    since: 'hs',
    str: 150,
    dex: 150,
    int: 50,
    // They stand where they are put, and never take a step.
    onSpawn: standStill,
    wears: [
      [0x1515, LAYER.cloak, 1157], // a cloak
      [0x1541, LAYER.middleTorso, 1326], // a body sash
      [0x13bf, LAYER.innerTorso, 1908], // a chain chest
      [0x1711, LAYER.shoes, 1908], // thigh boots
      [0x108a, 8, 0], // a gold ring
    ],
    onUse(self, by) {
      self.engine.service<Trades>('city-trades')?.useMinister(self, by);
    },
  }),
);

/** Slim the Fence: a jin-baori and fancy shirt of 1932, black long pants and boots, his hair and beard of 1932. */
const slim = creature(
  'slim the fence',
  townsperson('the Fence', 0, {
    since: 'hs',
    givenNames: ['Slim'],
    bodies: [400],
    str: 150,
    dex: 150,
    int: 50,
    // They stand where they are put, and never take a step.
    onSpawn: standStill,
    wears: [
      [0x27a1, LAYER.outerTorso, 1932], // a jin-baori
      [0x1efd, LAYER.shirt, 1932], // a fancy shirt
      [0x1539, LAYER.pants, 1], // long pants
      [0x170b, LAYER.shoes, 1], // boots
      [0x2048, LAYER.hair, 1932], // hair
      [0x204d, LAYER.facialHair, 1932], // a beard
    ],
  }),
);

/**
 * A raider, always a murderer: 400 to 650 hit points, 21 to 28 a blow, 45 to
 * 55 in every resistance, an archer of 90 to 105 with tactics and anatomy
 * as good, in a tricorne hat, leather arms, a fancy shirt, boots and gold
 * earrings, a skirt or short pants, with a cutlass and one of a composite
 * bow, a crossbow, a bow or a heavy crossbow, and twenty-five arrows or
 * bolts for it; fame and karma 7,500. Beaten down to a
 * tenth of its hit points it may be arrested with a guardsman's rope, and
 * then follows its captor (game/features/city-loyalty/).
 */
/** What a raider carries to shoot with, and what it shoots: a composite bow, a crossbow, a bow or a heavy crossbow. */
const RAIDER_BOWS = [
  [0x26c2, 'arrow'],
  [0x0f50, 'bolt'],
  [0x13b2, 'arrow'],
  [0x13fd, 'bolt'],
] as const;

const raider = creature('raider', {
  name: 'the raider',
  since: 'hs',
  bodies: [400, 401],
  hits: [400, 650],
  damage: [21, 28],
  flees: 0.2,
  fleesByChance: true,
  str: 175,
  dex: 137,
  int: 102,
  skills: { 'Resisting Spells': 62, Archery: 97, Tactics: 97, Anatomy: 97 },
  resists: {
    physical: [45, 55],
    fire: [45, 55],
    cold: [45, 55],
    poison: [45, 55],
    energy: [45, 55],
  },
  damageTypes: { physical: 100 },
  notoriety: 'murderer',
  fame: 7500,
  karma: -7500,
  givenNames: ['Bran', 'Cora', 'Dace', 'Edda', 'Fenn', 'Garth', 'Hild', 'Ivo'],
  wears: [
    [0x171b, LAYER.helm, 0], // a tricorne hat
    [0x13cd, LAYER.arms, 0], // leather arms
    [0x1efd, LAYER.shirt, 0], // a fancy shirt
    [0x170b, LAYER.shoes, 0], // boots
    [0x1441, LAYER.oneHanded, 0], // a cutlass
  ],
  loot: [...lootPack('filthy rich', 2)],
  onSpawn(self) {
    // A skirt, or short pants.
    if (self.female) self.dress(0x1516, LAYER.outerLegs, { hue: hue.neutral() });
    else self.dress(0x152e, LAYER.pants, { hue: hue.neutral() });
    self.dress(0x1087, 18); // gold earrings
    const [bow, shot] = oneOf(RAIDER_BOWS);
    self.dress(bow, LAYER.twoHanded);
    self.data['shot'] = shot;
  },
  onDeath(self, _killer, corpse) {
    // What it had to shoot with is left on it.
    const shot = self.data['shot'];
    if (typeof shot === 'string') corpse?.add(shot, 25);
  },
  onThink(self) {
    // Arrested, it follows its captor and does nothing else.
    if (self.data['arrestedBy'] !== undefined) {
      own(self)?.raiderThink(self);
      return;
    }
  },
  onSwing(self) {
    if (self.data['arrestedBy'] !== undefined) return false;
    return undefined;
  },
});

export default [herald, captain, minister, slim, raider];
