import { castsSpells, creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { bePerson, hue, oneOf, wear } from '../_people.ts';

/**
 * The people who may be hired: what hiring is, is game/people/hirelings.ts.
 * Each is of good standing, fights only whoever attacks it or its master,
 * takes two of a master's hands, and keeps what it carries when it dies.
 * Their numbers and clothes:
 *
 * - the fighter: a sword, viking sword, battle axe or two-handed axe, with a
 *   sword a shield of eight sorts, a helm four times in five, a suit of
 *   leather, studded leather, ringmail or chain, a shirt, shoes or boots;
 * - the mage, who casts as a mage: a robe, a shirt, short pants, shoes or
 *   thigh boots;
 * - the bard, with a longsword, and the bard who shoots a bow; a doublet or a shirt, shoes, a skirt or kilt for her;
 * - the beggar, and the peasant with a katana: a doublet or a shirt,
 *   sandals;
 * - the paladin, of Age of Shadows: a helm, plate, a viking sword and kite
 *   shield;
 * - the ranger, with a sword, and the ranger who shoots a bow, in ranger's
 *   armour (studded leather of hue 0x59C);
 * - the sailor, with a cutlass; the thief, with a dagger.
 *
 * The archers' composite bows are of Samurai Empire, so they shoot a plain
 * bow here.
 *
 * What each carries is left on its body: the fighter 25 to 100 gold, the mage
 * and the paladin 20 to 100, the bards 10 to 50 with a harp, lute, drums or
 * tambourine, a hundred arrows and the weapon they do not hold (a bow for
 * the swordsman, a longsword for the archer), the rangers 10 to 75 and
 * twenty arrows, and the beggar, peasant, sailor and thief up to 25.
 */

type Outfit = (self: Creature) => void;

const hireling = (
  name: string,
  title: string,
  outfit: Outfit,
  more: Partial<CreatureScript>,
): CreatureScript => ({
  name,
  bodies: [400, 401],
  hits: [91, 91],
  damage: [7, 14],
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  petSlots: 2,
  fame: 100,
  karma: 100,
  ...more,
  onSpawn(self) {
    self.data['hireling'] = true;
    bePerson(self, title);
    outfit(self);
  },
});

/** A skirt or a kilt for a woman, short pants for a man. */
const legs = (self: Creature, skirtHue: () => number = hue.neutral): void => {
  if (self.female) wear(self, oneOf(['skirt', 'kilt'] as const), skirtHue());
  else wear(self, 'shortPants', hue.neutral());
};
const RANGER = 0x59c;
/** The suits of armour a fighter may come in. */
const FIGHTER_ARMOUR = [
  ['leatherChest', 'leatherArms', 'leatherGloves', 'leatherGorget', 'leatherLegs'],
  ['studdedChest', 'studdedArms', 'studdedGloves', 'studdedGorget', 'studdedLegs'],
  ['ringmailChest', 'ringmailArms', 'ringmailGloves', 'ringmailLegs'],
  ['chainChest', 'chainLegs'],
] as const;

export default [
  creature(
    'hire fighter',
    hireling(
      'a fighter',
      'the fighter',
      (self) => {
        wear(self, oneOf(['shoes', 'boots'] as const), hue.neutral());
        wear(self, 'shirt');
        const weapon = oneOf([
          'longsword',
          'broadsword',
          'vikingSword',
          'battleAxe',
          'twoHandedAxe',
        ] as const);
        wear(self, weapon);
        // A shield, for one whose weapon leaves a hand free.
        if (weapon !== 'battleAxe' && weapon !== 'twoHandedAxe')
          wear(
            self,
            oneOf([
              'bronzeShield',
              'heaterShield',
              'metalKiteShield',
              'metalShield',
              'woodenKiteShield',
              'woodenShield',
              'orderShield',
              'chaosShield',
            ] as const),
          );
        // A helm, four times in five.
        const helm = oneOf([undefined, 'bascinet', 'closeHelm', 'norseHelm', 'helmet'] as const);
        if (helm) wear(self, helm);
        // Armour of one sort: leather, studded leather, ringmail or chain.
        for (const piece of oneOf(FIGHTER_ARMOUR)) wear(self, piece);
      },
      {
        gold: [25, 100],
        str: 91,
        dex: 91,
        int: 50,
        wrestling: 82,
        tactics: 51,
        skills: { Magery: 22, Swordsmanship: 82, Parrying: 71, 'Mace Fighting': 51 },
      },
    ),
  ),
  creature(
    'hire mage',
    hireling(
      'a mage',
      'the mage',
      (self) => {
        wear(self, 'shortPants', hue.neutral());
        wear(self, 'shirt');
        wear(self, 'robe', hue.neutral());
        wear(self, oneOf(['shoes', 'thighBoots'] as const), hue.neutral());
      },
      {
        gold: [20, 100],
        hits: [68, 68],
        damage: [10, 23],
        str: 68,
        dex: 88,
        int: 93,
        wrestling: 60,
        tactics: 112,
        skills: {
          'Evaluating Intelligence': 112,
          Magery: 112,
          Meditation: 112,
          'Resisting Spells': 112,
          'Mace Fighting': 112,
        },
        abilities: [castsSpells()],
      },
    ),
  ),
  creature(
    'hire bard',
    hireling(
      'a bard',
      'the bard',
      (self) => {
        legs(self, hue.dyed);
        wear(self, 'shoes', hue.neutral());
        wear(self, oneOf(['doublet', 'shirt'] as const), hue.dyed());
        wear(self, 'longsword');
      },
      {
        gold: [10, 50],
        loot: [
          { item: ['harp', 'lute', 'drums', 'tambourine'] },
          { item: 'bow' },
          { item: 'arrow', amount: 100 },
        ],
        hits: [16, 16],
        damage: [5, 10],
        str: 16,
        dex: 26,
        int: 26,
        wrestling: 56,
        tactics: 46,
        skills: {
          Magery: 22,
          Swordsmanship: 56,
          Archery: 51,
          Parrying: 52,
          Musicianship: 82,
          Peacemaking: 76,
        },
      },
    ),
  ),
  creature(
    'hire bard archer',
    hireling(
      'a bard',
      'the bard',
      (self) => {
        legs(self, hue.dyed);
        wear(self, 'shoes', hue.neutral());
        wear(self, oneOf(['doublet', 'shirt'] as const), hue.dyed());
        wear(self, 'bow');
      },
      {
        gold: [10, 50],
        loot: [
          { item: ['harp', 'lute', 'drums', 'tambourine'] },
          { item: 'longsword' },
          { item: 'arrow', amount: 100 },
        ],
        hits: [16, 16],
        damage: [5, 10],
        str: 16,
        dex: 26,
        int: 26,
        wrestling: 51,
        tactics: 46,
        ranged: { range: 10, effect: 0x0f42 },
        skills: {
          Magery: 22,
          Swordsmanship: 56,
          Archery: 51,
          Parrying: 52,
          Musicianship: 82,
          Peacemaking: 76,
        },
      },
    ),
  ),
  creature(
    'hire beggar',
    hireling(
      'a beggar',
      'the beggar',
      (self) => {
        legs(self);
        wear(self, 'sandals', hue.neutral());
        wear(self, oneOf(['doublet', 'shirt'] as const), hue.neutral());
      },
      {
        gold: [0, 25],
        hits: [26, 26],
        damage: [1, 1],
        str: 26,
        dex: 21,
        int: 36,
        wrestling: 16,
        tactics: 16,
        fame: 0,
        karma: 0,
        skills: { Begging: 82, Magery: 2 },
      },
    ),
  ),
  creature(
    'hire peasant',
    hireling(
      'a peasant',
      'the peasant',
      (self) => {
        legs(self);
        wear(self, 'katana');
        wear(self, 'sandals', hue.neutral());
        wear(self, oneOf(['doublet', 'shirt'] as const), hue.neutral());
      },
      {
        gold: [0, 25],
        hits: [26, 26],
        damage: [10, 23],
        str: 26,
        dex: 21,
        int: 16,
        wrestling: 16,
        tactics: 16,
        fame: 0,
        karma: 0,
        skills: { Swordsmanship: 16 },
      },
    ),
  ),
  creature(
    'hire paladin',
    hireling(
      'a paladin',
      'the paladin',
      (self) => {
        const helm = oneOf([undefined, 'bascinet', 'closeHelm', 'norseHelm', 'helmet'] as const);
        if (helm) wear(self, helm);
        wear(self, 'shoes', hue.neutral());
        wear(self, 'shirt');
        for (const piece of [
          'vikingSword',
          'metalKiteShield',
          'plateChest',
          'plateLegs',
          'plateArms',
          'leatherGorget',
        ] as const)
          wear(self, piece);
      },
      {
        gold: [20, 100],
        since: 'aos',
        hits: [93, 93],
        damage: [10, 23],
        str: 93,
        dex: 88,
        int: 68,
        wrestling: 82,
        tactics: 76,
        anatomy: 76,
        karma: 250,
        skills: {
          Swordsmanship: 82,
          'Resisting Spells': 36,
          Healing: 76,
          Parrying: 53,
          Chivalry: 93,
        },
      },
    ),
  ),
  creature(
    'hire ranger',
    hireling(
      'a ranger',
      'the ranger',
      (self) => {
        wear(self, 'shortPants', hue.neutral());
        wear(self, 'shoes', hue.neutral());
        wear(self, 'shirt');
        wear(self, oneOf(['longsword', 'vikingSword', 'broadsword'] as const));
        for (const piece of [
          'studdedChest',
          'studdedArms',
          'studdedGloves',
          'studdedGorget',
          'studdedLegs',
        ] as const)
          wear(self, piece, RANGER);
      },
      {
        gold: [10, 75],
        loot: [{ item: 'arrow', amount: 20 }],
        damage: [13, 24],
        str: 91,
        dex: 76,
        int: 61,
        wrestling: 46,
        tactics: 76,
        karma: 125,
        skills: { Parrying: 52, Archery: 81, Magery: 62, Swordsmanship: 46, Fencing: 26 },
      },
    ),
  ),
  creature(
    'hire ranger archer',
    hireling(
      'a ranger',
      'the ranger',
      (self) => {
        wear(self, 'shortPants', hue.neutral());
        wear(self, 'shoes', hue.neutral());
        wear(self, 'shirt');
        wear(self, 'bow');
        for (const piece of [
          'studdedChest',
          'studdedArms',
          'studdedGloves',
          'studdedGorget',
          'studdedLegs',
        ] as const)
          wear(self, piece, RANGER);
      },
      {
        gold: [10, 75],
        loot: [{ item: 'arrow', amount: 20 }],
        damage: [13, 24],
        str: 91,
        dex: 76,
        int: 61,
        wrestling: 81,
        tactics: 76,
        karma: 125,
        ranged: { range: 10, effect: 0x0f42 },
        skills: { Parrying: 52, Archery: 81, Magery: 62, Swordsmanship: 46, Fencing: 26 },
      },
    ),
  ),
  creature(
    'hire sailor',
    hireling(
      'a sailor',
      'the sailor',
      (self) => {
        wear(self, 'shortPants', hue.neutral());
        wear(self, 'shoes', hue.neutral());
        wear(self, 'cutlass');
        wear(self, oneOf(['doublet', 'shirt'] as const), hue.dyed());
      },
      {
        gold: [0, 25],
        hits: [86, 86],
        damage: [10, 23],
        str: 86,
        dex: 66,
        int: 41,
        wrestling: 76,
        tactics: 76,
        karma: 0,
        skills: {
          Stealing: 82,
          Peacemaking: 76,
          'Resisting Spells': 36,
          Healing: 76,
          Fencing: 76,
          Parrying: 53,
          Lockpicking: 76,
          Hiding: 76,
          Snooping: 76,
        },
      },
    ),
  ),
  creature(
    'hire thief',
    hireling(
      'a thief',
      'the thief',
      (self) => {
        legs(self);
        wear(self, 'sandals', hue.neutral());
        wear(self, 'dagger');
        wear(self, oneOf(['doublet', 'shirt'] as const), hue.neutral());
      },
      {
        gold: [0, 25],
        hits: [88, 88],
        damage: [10, 23],
        str: 88,
        dex: 93,
        int: 68,
        wrestling: 76,
        tactics: 76,
        karma: 0,
        skills: {
          Stealing: 82,
          Peacemaking: 76,
          'Resisting Spells': 36,
          Healing: 76,
          Fencing: 76,
          Parrying: 53,
          Lockpicking: 76,
          Hiding: 76,
          Snooping: 76,
        },
      },
    ),
  ),
];
