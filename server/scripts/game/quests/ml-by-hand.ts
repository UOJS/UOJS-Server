import {
  creature,
  item,
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { gameTime } from '../items/clocks.ts';
import { chain, deliver, mlQuest, mlQuester, mlStarter, obtain, slay } from './_ml-quests.ts';
import { look } from '../people/_giver.ts';
import { LAYER, hue, oneOf } from '../people/_people.ts';
import { SATCHEL_HUES } from './reward-bags.ts';

/**
 * The quests of Mondain's Legacy that have ways of their own, beside those
 * its places' files describe as data (game/quests/<place>.ts, generated
 * from the game's quest data):
 *
 * - Acob's three of the Black Order's sects, in the Citadel: ten of a sect's
 *   men, human or elf; its women do not count ("Ex-Assassins",
 *   "Extinguishing the Flame", "Crime and Punishment").
 * - Enigma the sphynx's riddle ("Wisdom of the Sphynx", an elf's heritage):
 *   its answer is a pitcher of water, not empty.
 * - Fabrizio's "Gentle Blade": accepting it, a dagger in the pack (a quest
 *   item, with Use Best Skill) to give his wife Aminia a clean death within
 *   three hours. She stands at the north of Ice Island as a woman no one can
 *   harm, but in the ninth hour of the night she is a wolf. Done, the dagger is
 *   his to keep as the Misericord, without its Use Best Skill and a slayer of
 *   wolves (one of the talismans' slayers, game/items/talismans.ts).
 * - Jamal's "Eureka", of the Blighted Grove's chain: sealed notes to take to
 *   him. Done, one with 45 or more in Blacksmithing learns to smith a
 *   bone handled machete (remembered as a recipe known, `recipes`), and anyone
 *   else is told they cannot grasp it.
 * - Verity's "Access to the Stacks", the last of the Friends of the Library:
 *   a notarized application to bring her, and with it the friendship of the
 *   library (`libraryFriend`) and its membership token, a talisman of no
 *   powers (game/items/talismans-items.ts).
 * - Master Gnosos's "Not Quite That Easy", of the tuition reimbursement chain:
 *   accepting it lets one into Bedlam (`bedlam`).
 * - The ends of the two chains that teach Spellweaving, Aeluva's of Heartwood
 *   ("Unnatural Creations") and Koole's of Sanctuary ("The Human Blight"):
 *   their rewards given, the art is learnt (game/magic/spellweaving.ts).
 * - Kane the Master of Arms's "Doughty Warriors", a chain of three done once:
 *   ten mongbats, ten imps, ten daemons, for the Sash of Might.
 * - Derek the Merchant's "Honor of the De Boors", a chain of three done once:
 *   ten diamonds, ten rubies and ten emeralds; then a bag of jewels to Jack
 *   the Loan Shark; then his family's shield back to Derek, for the Goblet of
 *   Celebration, which makes whoever drinks from it in their pack as drunk as
 *   can be, and fills again a day later. Neither the bag nor the shield shows
 *   a quest item's colour.
 * - Sadrah the courier's "Flee and Fatigue": ten refresh potions for an
 *   alchemist's satchel (a backpack of a bright colour with ten bloodmoss and
 *   a mortar and pestle), three minutes before the next.
 * - "Lost and Found": a battered bucket, which lasts ten minutes, to Dallid
 *   of Sanctuary within ten more, for a bag of trinkets.
 * - Pepta the Royal Tastetester's "I Think I Overate", from High Seas on
 *   (when there is fresh ginger to be had): fresh ginger and two tribal
 *   berries for Pepta's Satiety Cure, ten mouthfuls that each leave their
 *   taker hungry enough to eat again.
 *
 * What the spawn files leave out is offered here to the world's spawns
 * (`QUEST_POINTS`; game/creatures/world-spawns.ts): Kane, by Trinsic; the
 * battered buckets lying about Sanctuary; and the wailing banshees of Doom,
 * whom "Something to Wail About" asks for. Derek, Jack, Sadrah and Pepta are
 * kinds for a shard to place (where they stood is not known: `derekmerchant`,
 * `jackloanshark`, `sadrah`, `pepta`).
 */

interface Spellweaving {
  grant(who: Being, by?: string): boolean;
}

/** The men of the Black Order's sects, human or elf: the women do not count. */
const men = (victim: Being): boolean => !victim.female;

mlQuest({
  key: 'ex assassins',
  title: 1072917, // Ex-Assassins
  description: 1072969,
  refuse: 1072979,
  uncomplete: 1072980,
  objectives: [
    slay("male serpent's fang assassins", 10, ['serpents fang assassin'], {
      region: 'TheCitadel',
      which: men,
    }),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});
mlQuest({
  key: 'extinguishing the flame',
  title: 1072911, // Extinguishing the Flame
  description: 1072966,
  refuse: 1072979,
  uncomplete: 1072980,
  objectives: [
    slay("male dragon's flame mages", 10, ['dragons flame mage'], {
      region: 'TheCitadel',
      which: men,
    }),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});
mlQuest({
  key: 'crime and punishment',
  title: 1072914, // Crime and Punishment
  description: 1072968,
  refuse: 1072979,
  uncomplete: 1072980,
  objectives: [
    slay("male tiger's claw thieves", 10, ['tigers claw thief'], {
      region: 'TheCitadel',
      which: men,
    }),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'wisdom of the sphynx',
  title: 1072784, // Wisdom of the Sphynx
  description: 1072822,
  refuse: 1072823,
  uncomplete: 1072824,
  complete: 1074176,
  forceRemember: true,
  // A pitcher of water shows as one while there is water in it; emptied, it is an empty pitcher.
  objectives: [obtain('pitcher of water', 'answer to the riddle', 1)],
  rewards: [{ name: 1072805 }], // The boon of Enigma.
  // You have gained the boon of Enigma!  You are wise enough to know how little you know.  You are one step closer to claiming your elven heritage.
  onRewarded: (who) => who.tellCliloc(1074945, undefined, { hue: 0x23 }),
});

// ---- Gentle Blade ----

const DAGGER = 0x0f52;
const isBlade = (thing: Thing): boolean => thing.data['gentleBlade'] === true;
const bladeOf = (who: Being): Thing | undefined =>
  who.pack?.contents().find(isBlade) ??
  who.worn().find(({ thing }) => isBlade(thing))?.thing ??
  undefined;

mlQuest({
  key: 'gentle blade',
  title: 1075361, // Gentle Blade
  description: 1075362,
  refuse: 1075364,
  uncomplete: 1075365,
  complete: 1075366,
  restartDelay: 180,
  objectives: [slay('warewolf', 1, ['aminia'], { seconds: 10800 })],
  rewards: [{ name: 1075363 }], // Misericord
  onAccept(who) {
    const pack = who.pack;
    const blade = pack?.fits(DAGGER, 1) ? pack.add(DAGGER, 1) : who.drop(DAGGER, 1);
    if (!blade) return;
    // A quest item while the quest lasts, as the quest's own (resigned, it goes); with Use Best Skill.
    blade.setQuestItem(true);
    blade.setShownHue(0x04ea);
    blade.set('mlQuest', 'gentle blade');
    blade.set('mlDelivery', true);
    blade.set('gentleBlade', true);
    blade.set('properties', { useBestSkill: 1 });
  },
  onRewarded(who) {
    const blade = bladeOf(who);
    if (!blade) return;
    blade.rename('Misericord');
    blade.set('properties', undefined);
    blade.set('gentleBlade', undefined);
    blade.set('talismanSlayer', 'wolf');
  },
  // Resigned, the dagger goes, though it was put on (and so a quest item no more).
  onResigned(who) {
    bladeOf(who)?.remove();
  },
});

/** Whether Aminia, where she stands, is a wolf: in the ninth hour of the night (21:00 to 22:00, game time). */
export const aminiaIsWolf = (who: Being): boolean => gameTime(who.map, who.x).hours === 21;
const WOMAN = 0x191;
const WOLF = 0x17;

const aminia = creature('aminia', {
  ...look({
    name: 'Aminia',
    title: "the master weaponsmith's wife",
    female: true,
    hue: 0x83ed,
    hair: [0x203b, 0x454],
    stats: [100, 100, 25],
    wears: [
      [0x170d, 3, 0x75b], // sandals
      [0x1fa1, 17, 0x4bf], // tunic
      [0x1516, 24, 0x8fd], // skirt
    ],
  }),
  invulnerable: false,
  notoriety: 'attackable',
  onThink(self) {
    const body = aminiaIsWolf(self) ? WOLF : WOMAN;
    if (self.body !== body) self.setBody(body === WOMAN ? undefined : body);
  },
});

// ---- the rest ----

mlQuest({
  key: 'eureka',
  title: 1074954, // Eureka!
  description: 1074960,
  refuse: 1074966,
  uncomplete: 1074972,
  complete: 1074995,
  chain: 'blighted grove',
  next: 'sub contracting',
  objectives: [
    deliver(
      'sealed notes for jamal',
      'sealed notes for jamal',
      1,
      'jamal',
      'Jamal (near Blighted Grove)',
    ),
  ],
  rewards: [{ name: 1074962 }], // A step closer to entering Blighted Grove.
  onCompleted(who) {
    if (who.skill('Blacksmithy') >= 45) {
      // The recipe of the smith's scroll 336 (crafting/recipes.ts), kept among their recipes by its label.
      const recipes = who.engine.service<{
        set(who: Being, recipe: number, learned: boolean): number;
      }>('recipes');
      const known = (who.saved['recipes'] as string[] | undefined) ?? [];
      if (recipes) recipes.set(who, 336, true);
      else if (!known.includes('bone machete')) who.save('recipes', [...known, 'bone machete']);
      who.tellCliloc(1075006); // You have learned how to smith a bone handled machete!
    } else who.tellCliloc(1075005); // You observe carefully but you can't grasp the complexities of smithing a bone handled machete.
  },
});

mlQuest({
  key: 'access to the stacks',
  title: 1072723, // Access to the Stacks
  description: 1072748,
  refuse: 1072750,
  uncomplete: 1072751,
  complete: 1074811,
  chain: 'library friends',
  objectives: [
    deliver('notarized application', 'notarized application', 1, 'verity', 'Verity (Britain)'),
  ],
  rewards: [{ item: 'friend of the library token', name: 1072749 }], // Friends of the Library Membership Token.
  onRewarded: (who) => who.save('libraryFriend', true),
});

mlQuest({
  key: 'not quite that easy',
  title: 1074623, // Not Quite That Easy
  description: 1074624,
  refuse: 1074626,
  uncomplete: 1074627,
  complete: 1074628,
  chain: 'tuition reimbursement',
  next: 'convince me',
  objectives: [
    deliver(
      'signed tuition reimbursement form',
      'signed tuition reimbursement form',
      1,
      'gnosos',
      'Master Gnosos (Bedlam)',
    ),
  ],
  rewards: [{ name: 1074634 }], // Tuition Reimbursement
  onAccept: (who) => who.save('bedlam', true),
});

/** The art taught, at the end of either chain. */
const learnSpellweaving = (who: Being): void =>
  void who.engine.service<Spellweaving>('spellweaving')?.grant(who, 'the arcanists’ quests');
const SPELLWEAVING_REWARDS = [
  { item: 0x2d51, name: 1071026 }, // Arcane Circle
  { item: 0x2d52, name: 1071027 }, // Gift of Renewal
  { item: 'spellweaving book', name: 1031600 }, // Spellweaving Spellbook
];

mlQuest({
  key: 'unnatural creations',
  title: 1072758, // Unnatural Creations
  description: 1072780,
  refuse: 1072771,
  uncomplete: 1072779,
  complete: 1074167,
  chain: 'spellweaving of heartwood',
  objectives: [
    slay('exodus overseers', 5, ['exodus overseer']),
    slay('exodus minions', 2, ['exodus minion']),
  ],
  rewards: SPELLWEAVING_REWARDS,
  onRewarded: learnSpellweaving,
});

mlQuest({
  key: 'the human blight',
  title: 1072757, // The Human Blight
  description: 1072766,
  refuse: 1072771,
  uncomplete: 1072778,
  complete: 1074160,
  chain: 'spellweaving of sanctuary',
  objectives: [obtain('severed human ears', 'severed human ears', 30, { image: 0x312f })],
  rewards: SPELLWEAVING_REWARDS,
  onRewarded: learnSpellweaving,
});

// ---- Doughty Warriors ----

chain('doughty warriors', ['doughty warriors', 'doughty warriors 2', 'doughty warriors 3']);
mlQuest({
  key: 'doughty warriors',
  title: 1075379, // Doughty Warriors
  description: 1075380,
  refuse: 1075382,
  uncomplete: 1075383,
  complete: 1075384,
  chain: 'doughty warriors',
  next: 'doughty warriors 2',
  doneOnce: true,
  objectives: [slay('Mongbats', 10, ['mongbat'])],
  rewards: [{ name: 1075381 }], // Show them what a real warrior is made of!
});
mlQuest({
  key: 'doughty warriors 2',
  title: 1075404, // Doughty Warriors
  description: 1075405,
  refuse: 1075407,
  uncomplete: 1075408,
  complete: 1075409,
  chain: 'doughty warriors',
  next: 'doughty warriors 3',
  doneOnce: true,
  objectives: [slay('Imps', 10, ['imp'])],
  rewards: [{ name: 1075406 }], // Show them what a real warrior is REALLY made of!
});
mlQuest({
  key: 'doughty warriors 3',
  title: 1075410, // Doughty Warriors
  description: 1075411,
  refuse: 1075413,
  uncomplete: 1075414,
  complete: 1075415,
  chain: 'doughty warriors',
  doneOnce: true,
  objectives: [slay('Daemons', 10, ['daemon'])],
  rewards: [{ item: 'sash of might', name: 1075412 }], // Sash of Might
});
mlQuester('kane', { quests: ['doughty warriors'] });

const kaneLook = look({
  name: 'Kane',
  title: 'the Master of Arms',
  female: false,
  hair: [0x203c, 0x3b3],
  wears: [
    [0x1410, LAYER.arms, 0], // plate arms
    [0x1415, LAYER.innerTorso, 0], // plate chest
    [0x1414, LAYER.gloves, 0], // plate gloves
    [0x13d6, LAYER.neck, 0], // studded gorget
    [0x1411, LAYER.pants, 0], // plate legs
    [0x0f5e, LAYER.oneHanded, 0], // a broadsword
  ],
});
/** Kane: in plate, with a helm of one of four makes, a white sash, doublet or tunic, a kite shield and boots or thigh boots. */
const kane = creature('kane', {
  ...kaneLook,
  onSpawn(self: Creature) {
    kaneLook.onSpawn?.(self);
    self.dress(oneOf([0x1412, 0x140e, 0x1408, 0x140a]), LAYER.helm); // plate, norse, close helm, helmet
    self.dress(oneOf([0x1541, 0x1f7b, 0x1fa1]), LAYER.middleTorso, { hue: 0x482 }); // body sash, doublet, tunic
    self.dress(0x1b74, LAYER.twoHanded, { hue: hue.nondyed() }); // a metal kite shield
    self.dress(oneOf([0x170b, 0x1711]), LAYER.shoes); // boots, thigh boots
  },
});

// ---- Honor of the De Boors ----

chain('honor of de boors', ['honor of de boors', 'jack the villain', 'saved honor']);
mlQuest({
  key: 'honor of de boors',
  title: 1075416, // The Honor of the De Boors
  description: 1075417,
  refuse: 1075419,
  uncomplete: 1075420,
  complete: 1075421,
  chain: 'honor of de boors',
  next: 'jack the villain',
  doneOnce: true,
  objectives: [
    obtain('diamond', 'Diamonds', 10),
    obtain('ruby', 'Rubies', 10),
    obtain('emerald', 'Emeralds', 10),
  ],
  rewards: [{ name: 1075418 }], // Gather them quickly. Who knows how long Derek has to live?
});
mlQuest({
  key: 'jack the villain',
  title: 1075422, // Jack the Villain
  description: 1075423,
  refuse: 1075425,
  uncomplete: 1075426,
  complete: 1075427,
  chain: 'honor of de boors',
  next: 'saved honor',
  doneOnce: true,
  objectives: [
    deliver('bag of jewels', 'Bag of Jewels', 1, 'jack loan shark', 'Jack the Loan Shark'),
  ],
  rewards: [{ name: 1075424 }], // Deliver the bag of jewels to the loan shark.
});
mlQuest({
  key: 'saved honor',
  title: 1075428, // Saved Honor
  description: 1075429,
  refuse: 1075431,
  uncomplete: 1075432,
  complete: 1075433,
  chain: 'honor of de boors',
  doneOnce: true,
  objectives: [
    deliver('de boor shield', 'Ancestral Shield', 1, 'derek merchant', 'Derek the Merchant'),
  ],
  rewards: [{ item: 'goblet of celebration', name: 1075309 }], // Goblet of Celebration
});
mlQuester('derek merchant', { quests: ['honor of de boors'] });
// The bag of jewels is delivered to him, and the shield had from him; he has no quest of his own.
mlQuester('jack loan shark', { quests: [] });

const derek = creature(
  'derek merchant',
  look({
    name: 'Derek',
    title: 'the Merchant',
    female: false,
    hue: 0x8406,
    hair: [0x2048, 0x473],
    beard: [0x204b, 0x473],
    wears: [
      [0x170f, LAYER.shoes, 0], // shoes
      [0x1539, LAYER.pants, 0x901], // long pants
      [0x1efd, LAYER.shirt, 0x5f4], // a fancy shirt
    ],
  }),
);
const jack = creature(
  'jack loan shark',
  look({
    name: 'Jack',
    title: 'the Loan Shark',
    female: false,
    hue: 0x83ec,
    hair: [0x2045, 0x464],
    beard: [0x204b, 0x464],
    wears: [
      [0x0f52, LAYER.oneHanded, 0], // a dagger
      [0x1711, LAYER.shoes, 0x901], // thigh boots
      [0x1539, LAYER.pants, 0x521], // long pants
      [0x1efd, LAYER.shirt, 0x5a7], // a fancy shirt
    ],
  }),
);

const DAY_MS = 86_400_000;
/** The Goblet of Celebration is full unless it was drunk from less than a day ago (by the real clock, which a restart does not move). */
const gobletFull = (goblet: Thing): boolean => {
  const again = goblet.data['fullAt'];
  return typeof again !== 'number' || again <= Date.now();
};
function drinkGoblet(goblet: Thing, by: Being): void {
  if (!by.pack || !goblet.isWithin(by.pack)) return by.tellCliloc(1075438); // You can only drink from the goblet of celebration when its in your inventory.
  if (!gobletFull(goblet)) return by.tellCliloc(1075439); // You need to wait a day for the goblet of celebration to be replenished.
  by.tellCliloc(1075272); // You drink from the goblet of celebration
  goblet.set('fullAt', Date.now() + DAY_MS);
  // As drunk as anyone gets (game/items/beverages.ts keeps how drunk someone is, and sobers them).
  by.save('bac', 60);
}

// ---- Flee and Fatigue ----

mlQuest({
  key: 'flee and fatigue',
  title: 1075487, // Flee and Fatigue
  description: 1075488,
  refuse: 1075489,
  uncomplete: 1075490,
  complete: 1075491,
  restartDelay: 180,
  objectives: [obtain('refresh potion', 'refresh potion', 10, { image: 0x0f0b })],
  rewards: [{ item: 'alchemists satchel', name: 1074282 }], // Craftsman's Satchel
});
mlQuester('sadrah', { quests: ['flee and fatigue'] });

const sadrah = creature(
  'sadrah',
  look({
    name: 'Sadrah',
    title: 'the courier',
    female: true,
    hue: 0x8406,
    hair: [0x203d, 0x901],
    stands: true,
    wears: [
      [0x0f61, LAYER.oneHanded, 0], // a longsword
      [0x170b, LAYER.shoes, 0x901], // boots
      [0x1517, LAYER.shirt, 0x127], // a shirt
      [0x1515, LAYER.cloak, 0x65], // a cloak
      [0x1516, LAYER.outerLegs, 0x52], // a skirt
    ],
  }),
);

// ---- Lost and Found ----

mlQuest({
  key: 'lost and found',
  title: 1072370, // Lost and Found
  description: 1072589,
  refuse: 1072590,
  uncomplete: 1072591,
  complete: 1074580,
  objectives: [
    deliver('battered bucket', 'battered bucket', 1, 'dallid', 'Dallid (Sanctuary)', {
      seconds: 600,
    }),
  ],
  rewards: [{ item: 'trinket bag', name: 1072341 }], // A bag of trinkets.
});
mlStarter('battered bucket', { quests: ['lost and found'], lifespan: 600 });

// ---- I Think I Overate ----

mlQuest({
  key: 'i think i overate',
  title: 1080543, // I Think I Overate
  description: 1080544,
  refuse: 1072270,
  uncomplete: 1071183,
  complete: 1072272,
  objectives: [
    obtain('fresh ginger', 'Fresh Ginger', 1, { image: 0x2be3 }),
    obtain('tribal berry', 'Tribal Berries', 2, { image: 0x09d0 }),
  ],
  rewards: [{ item: 'satiety cure', name: 1080542 }], // Pepta's Satiety Cure
  since: 'hs',
});
mlQuester('pepta', { quests: ['i think i overate'], since: 'hs' });

const pepta = creature(
  'pepta',
  look({
    name: 'Pepta',
    title: 'The Royal Tastetester',
    female: true,
    hue: 0x83f4,
    hair: [0x2049, 0x46a],
    wears: [
      [0x170f, LAYER.shoes, 0x346], // shoes
      [0x1f01, LAYER.outerTorso, 0x27b], // a plain dress
      [0x153b, LAYER.waist, 0], // a half apron
    ],
  }),
);

const CURE_USES = 10;
function tasteCure(cure: Thing, by: Being): void {
  if (!by.pack || !cure.isWithin(by.pack)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
  const left = Number(cure.data['uses'] ?? CURE_USES);
  if (left <= 0) {
    cure.remove();
    return by.tellCliloc(501201); // There wasn't enough left to have any effect.
  }
  by.sound(0x2d6);
  by.tellCliloc(501206); // An awful taste fills your mouth.
  // Whoever is not starving is made so (game/items/food.ts keeps a character's hunger), and can eat again.
  if (Number(by.saved['hunger'] ?? 20) > 0) {
    by.save('hunger', 0);
    by.tell('You feel as if you could eat more.');
  }
  cure.set('uses', left - 1);
}

/** The givers of these quests that the world's spawns do not place. */
export const givers = [kane, derek, jack, sadrah, pepta];

/** A thing of these quests named by the client's words, blessed, of so many stones. */
const blessed = (cliloc: number, weight?: number) => (thing: Thing) => {
  thing.set('cliloc', cliloc);
  thing.set('blessed', true);
  if (weight !== undefined) thing.set('weight', weight);
};
/** What is delivered without a quest item's colour (ml-quests.ts leaves its own showing). */
const plainlyShown = (thing: Thing): void => void thing.set('hidesQuestHue', true);

/** Whether there is a thing of a kind in a pack or in anything in it. */
const holds = (inside: Thing | undefined, kind: string): boolean =>
  inside?.contents().some((thing) => thing.kind === kind || holds(thing, kind)) ?? false;

/** A thing of one stone that joins no pile (a deed), as the prismatic amber is: what there must be room for. */
const LONE_STONE = 0x14f0;
/** The prismatic crystal used: its amber to one who has none, and the crystal is gone till another grows. */
function breakCrystal(crystal: Thing, by: Being): void {
  if (!by.pack) return;
  if (holds(by.pack, 'prismatic amber')) return by.tellCliloc(1075464); // You already have as many of those as you need.
  if (!by.pack.fits(LONE_STONE, 1) || !by.give('prismatic amber')) return by.tellCliloc(1077971); // Make room in your backpack first!
  crystal.remove();
}

/** The things only these quests have. */
export const items = [
  // "Unfading Memories": it stands in the Prism of Light, where the world's spawns have it (game/creatures/world-spawns.ts).
  item('prismatic crystal', {
    graphic: 0x02da,
    hue: 0x32,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1074269); // prismatic crystal
      thing.setFixed(true);
    },
    onUse: breakCrystal,
  }),
  item('sealed notes for jamal', { name: 'sealed notes for Jamal', graphic: 0x0ef9, since: 'ml' }), // 1074998
  item('notarized application', { name: 'Notarized application', graphic: 0x14ef, since: 'ml' }), // 1073135
  item('sash of might', {
    graphic: 0x1541, // a body sash
    alsoGraphics: [0x1542],
    hue: 0x481,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1075412); // Sash of Might
      thing.set('artifact', true);
    },
  }),
  item('bag of jewels', {
    graphic: 0x0e76,
    hue: 155,
    since: 'ml',
    onCreate(thing) {
      blessed(1075307, 2)(thing); // Bag of Jewels
      plainlyShown(thing);
    },
    tooltip: (): TooltipLine[] => [{ cliloc: 1075453 }], // Contents: 30 jewels
  }),
  item('de boor shield', {
    graphic: 0x1b74, // a metal kite shield
    since: 'ml',
    onCreate(thing) {
      blessed(1075308)(thing); // Ancestral Shield
      plainlyShown(thing);
    },
  }),
  item('goblet of celebration', {
    graphic: 0x099a,
    hue: 19,
    since: 'ml',
    onCreate: blessed(1075430, 1), // Goblet of Celebration
    onUse: drinkGoblet,
    tooltip: (thing): TooltipLine[] => [{ cliloc: gobletFull(thing) ? 1042972 : 1042975 }], // It's full. / It's empty.
  }),
  item('alchemists satchel', {
    graphic: 0x0e75, // a backpack
    since: 'ml',
    onCreate(made) {
      made.setHue(oneOf(SATCHEL_HUES));
      made.add('bloodmoss', 10);
      made.add('mortar pestle');
    },
  }),
  item('battered bucket', {
    graphic: 0x2004,
    since: 'ml',
    onCreate: (thing) => thing.set('cliloc', 1073129), // A battered bucket
  }),
  item('satiety cure', {
    graphic: 0x0efc,
    hue: 235,
    since: 'hs',
    onCreate(thing) {
      blessed(1080542, 1)(thing); // Pepta's Satiety Cure
      if (thing.data['uses'] === undefined) thing.set('uses', CURE_USES);
    },
    onUse: tasteCure,
  }),
];

/** Aminia, at the north of Ice Island where the world's spawns put her. */
export { aminia };

/** A spawn point as the world's spawns have them. */
const questPoint = (
  kind: string,
  name: string,
  map: number,
  [x, y, z]: readonly [number, number, number],
  range: number,
  max: number,
  [minDelay, maxDelay]: readonly [number, number],
) => ({
  id: `ml-quests-${kind}-${map}-${x}-${y}`,
  name,
  map,
  x,
  y,
  z,
  range,
  max,
  minDelay,
  maxDelay,
  entries: [{ kind, max }],
  since: 'ml' as const,
});
const DOOM = 3;
/** Those the spawn files leave out, whom the quests ask for. */
export const QUEST_POINTS = [
  ...[0, 1].flatMap((map) => [
    questPoint('kane', 'Kane the Master of Arms', map, [2027, 2740, 50], 5, 1, [5, 10]),
    ...(
      [
        [6189, 71, 0],
        [6265, 48, -10],
        [6349, 89, -20],
        [6168, 117, 0],
      ] as const
    ).map((spot) =>
      questPoint('batteredbucket', 'A battered bucket, Sanctuary', map, spot, 3, 1, [300, 600]),
    ),
  ]),
  ...(
    [
      [[302, 29, 0], 2],
      [[321, 116, 0], 3],
      [[284, 161, -1], 2],
    ] as const
  ).map(([spot, max]) =>
    questPoint('wailingbanshee', 'Wailing banshees, Doom', DOOM, spot, 12, max, [60, 180]),
  ),
];

/** Aminia cannot be harmed but as a wolf; and those the spawn files leave out are offered to the world's spawns. */
export default system(
  'ml-quests-by-hand',
  ({ forbid, provide }) => {
    provide('ml-quests-by-hand', { spawnPoints: () => QUEST_POINTS });
    forbid('harm', (_by, target) =>
      target.kind === 'aminia' && !aminiaIsWolf(target) ? true : undefined,
    );
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's quests with ways of their own: the Black Order's men, the sphynx's riddle, Gentle Blade and Aminia, Eureka, the library's friends, Bedlam's tuition, the Spellweaving chains' ends, Kane's Doughty Warriors, Derek's Honor of the De Boors, Sadrah's refresh potions, the battered bucket and Pepta's cure.",
    // Aminia is not to be harmed: that is what is said, before Trammel's rules or a calmed creature's.
    before: ['barding', 'law'],
  },
);
