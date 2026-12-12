import {
  creature,
  type Being,
  type Creature,
  type CreatureScript,
  type Thing,
} from '@uojs/server/scripting';
import { bePerson, growHair, hue, LAYER, MEN, oneOf, wear } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of Uzeraan's Turmoil, the new player's quest in Haven
 * (game/features/uzeraans-turmoil/index.ts):
 *
 * - Uzeraan, the Conjurer, lord of the mansion and of Haven: a robe of deep
 *   blue, a wizard's hat and shoes, a black staff;
 * - Schmendrick, the High Mage, in the mines: the same robe, a hat and shoes
 *   of ice blue, a glacial staff;
 * - Anwin Brenna, the Dryad, in her grove: a kilt and a fancy shirt, a
 *   ponytail, a bow; she sells a dryad's wares;
 * - the mansion guards: plate (no helm), a bardiche, a man's name and hair
 *   and a beard at random;
 * - the militia fighters, who fight the evil creatures of Haven and never a
 *   player: leather from cap to gloves, thigh boots, one of six swords and a
 *   bronze shield. Their bodies cannot be looted.
 *
 * Questers cannot be hurt and stand where they are; what they say and do is
 * the quest line's. Uzeraan and Schmendrick offer to raise a ghost who comes
 * near (the quest line's, too).
 *
 * A militia fighter fights with the sword it holds, so its harm is the span
 * of those six swords, 11 to 17. The Dryad would also teach skills, which
 * this server has no system for.
 */

const ROBE = 0x1f03,
  HAT = 0x1718,
  SHOES = 0x170f,
  BLACK_STAFF = 0x0df0;

const uzeraan = creature(
  'uzeraan',
  townsperson('the Conjurer', 0x4dd, {
    givenNames: ['Uzeraan'],
    bodies: [400],
    hue: 0x83f3,
    str: 100,
    dex: 100,
    int: 25,
    since: 'aos',
    wears: [
      [ROBE, LAYER.outerTorso, 0x4dd],
      [HAT, LAYER.helm, 0x8a5],
      [SHOES, LAYER.shoes, 0x8a5],
      [0x203c, LAYER.hair, 0x455], // long hair
      [0x203e, LAYER.facialHair, 0x455], // long beard
      [BLACK_STAFF, LAYER.twoHanded, 0],
    ],
  }),
);

const schmendrick = creature(
  'schmendrick',
  townsperson('the High Mage', 0x4dd, {
    givenNames: ['Schmendrick'],
    bodies: [400],
    hue: 0x83f3,
    str: 100,
    dex: 100,
    int: 25,
    since: 'aos',
    wears: [
      [ROBE, LAYER.outerTorso, 0x4dd],
      [HAT, LAYER.helm, 0x482],
      [SHOES, LAYER.shoes, 0x482],
      [0x203c, LAYER.hair, 0x455],
      [0x203e, LAYER.facialHair, 0x455],
      [BLACK_STAFF, LAYER.twoHanded, 0x480], // a glacial staff
    ],
  }),
);

const dryad = creature(
  'dryad',
  townsperson('the Dryad', 0x301, {
    givenNames: ['Anwin Brenna'],
    bodies: [401],
    hue: 0x85a7,
    str: 100,
    dex: 100,
    int: 25,
    since: 'aos',
    skills: {
      Peacemaking: 90,
      Cooking: 90,
      Provocation: 90,
      Musicianship: 90,
      Poisoning: 90,
      Archery: 90,
      Tailoring: 90,
    },
    wears: [
      [0x1537, LAYER.outerLegs, 0x301], // kilt
      [0x1efd, LAYER.shirt, 0x300], // fancy shirt
      [0x203d, LAYER.hair, 0x22], // ponytail
      [0x13b2, LAYER.twoHanded, 0], // bow
    ],
    // SBDryad.
    sells: [
      { item: 0x0e21, price: 5, stock: 20, buys: 2 }, // bandage
      { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
      { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
      { item: 0x0f7b, price: 5, stock: 20, buys: 3 }, // bloodmoss
      { item: 0x0f88, price: 3, stock: 20, buys: 2 }, // nightshade
      { item: 0x0f8d, price: 3, stock: 20, buys: 2 }, // spiders' silk
      { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
    ],
  }),
);

const mansionGuard = creature(
  'mansion guard',
  townsperson('the Mansion Guard', 0, {
    bodies: [400],
    str: 100,
    dex: 100,
    int: 25,
    since: 'aos',
    givenNames: MEN,
    wears: [
      [0x1415, LAYER.innerTorso, 0], // plate chest
      [0x1410, LAYER.arms, 0], // plate arms
      [0x1414, LAYER.gloves, 0], // plate gloves
      [0x1411, LAYER.pants, 0], // plate legs
      [0x0f4d, LAYER.twoHanded, 0], // bardiche
    ],
    onSpawn(self) {
      self.setHue(hue.skin());
      growHair(self, { beard: 0.5 });
    },
  }),
);

const SWORDS = ['broadsword', 'cutlass', 'katana', 'longsword', 'scimitar', 'vikingSword'] as const;

/** Whom a militia fighter fights (MilitiaFighter.IsEnemy): never a player nor a shopkeeper; a pet as its master would be; else whatever is evil. */
function isEnemy(self: Creature, other: Being): boolean {
  if (other.isPlayer || other.invulnerable || other.dead || other.is(self)) return false;
  const master = other.master;
  if (master) return master.isPlayer ? false : (master.natural?.karma ?? 0) < 0;
  return (other.natural?.karma ?? 0) < 0;
}

const militia: CreatureScript = {
  name: 'the Militia Fighter',
  bodies: [400],
  hits: [40, 40],
  damage: [11, 17],
  str: 40,
  dex: 30,
  int: 5,
  stepSeconds: 0.4,
  swingSeconds: 2.5,
  wrestling: 20,
  tactics: 20,
  skills: { Swordsmanship: 20 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  onSpawn(self) {
    bePerson(self, undefined, { beard: 0.5 });
    wear(self, 'thighBoots', 0x1bb);
    for (const piece of [
      'leatherChest',
      'leatherArms',
      'leatherLegs',
      'leatherCap',
      'leatherGloves',
      'leatherGorget',
    ] as const)
      wear(self, piece);
    wear(self, oneOf(SWORDS));
    self.dress(0x1b72, LAYER.twoHanded); // bronze shield
  },
  // FightMode.Closest: the nearest enemy within ten tiles.
  onThink(self) {
    if (self.fighting && !self.fighting.dead) return;
    const foe = self
      .nearby(10)
      .filter((other) => isEnemy(self, other))
      .sort((a, b) => self.distanceTo(a) - self.distanceTo(b))[0];
    if (foe) self.attack(foe);
  },
  // MilitiaFighterCorpse: the remains of so-and-so the militia fighter, which nobody may loot (the quest line forbids it).
  onDeath(self, _killer, corpse: Thing | undefined) {
    if (!corpse) return;
    corpse.set('militia', true);
    corpse.rename(`the remains of ${self.name} the militia fighter`);
  },
};

export default [uzeraan, schmendrick, dryad, mansionGuard, creature('militia fighter', militia)];
