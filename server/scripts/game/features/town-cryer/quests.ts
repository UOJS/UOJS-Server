import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, classicConfirm, previews, reader, windowKind } from '../../_ui/index.ts';
import { chain, mlQuest, mlQuester, slay, type MlQuests } from '../../quests/_ml-quests.ts';
import type { TownCryer } from './_data.ts';
import type { TreasureMaps } from '../treasure-maps/index.ts';
import type { Locks } from '../../items/locks.ts';

/**
 * The Town Cryer's quests, from Endless Journey (Publish 99, 5 April 2018:
 * "Quests are accepted via the 'Quest' button in each article", for
 * "Animal Training updates, The Wreck of the Ararat, The Huntmaster's
 * Challenge, Dungeon Shame, Dungeon Wrong, Castle Blackthorn Dungeon,
 * Treasure Hunting, Dungeon Covetous, and Dungeon Despise", none of them
 * to be done again). Each article's button offers the first quest of its
 * own (game/features/town-cryer/index.ts); the first quest sends one somewhere,
 * and what is found there gives the rest. Each quest done shows the paper's
 * window of it, with the article's picture.
 *
 * - **Animal Training**: Discovering Animal Training's first step
 *   (quests/discovering-animal-training.ts), offered by the paper too;
 *   an animal trainer ends each step, whoever gave it.
 * - **Exploring the Deep**: finish the Wreck of the Ararat's chain
 *   (game/features/exploring-the-deep/) and come out of the Gravewater whirlpool: the
 *   quest's deed of Salvager of the Deep, in place of the title given
 *   straight.
 * - **The Huntmaster's Challenge**: hand a documented permit to the
 *   Huntmaster (game/features/huntmaster/index.ts): the deed of the title Hunter.
 * - **The Paladins of Trinsic**: find Morz the Lord Commander in north-east
 *   Trinsic and speak to him; he sends one into Shame to slay a quartz
 *   elemental, a flame elemental, a wind elemental and an unbound energy
 *   vortex there ("You have proven yourself Honorable...", told once as one
 *   comes back to him), for the deed of Paladin of Trinsic. In Shame lie the
 *   remains of a would-be paladin, whose journal tells of the altars.
 * - **Righting Wrong**: come to Arnold of the Royal Britannian Guard at the
 *   Court of Truth by Yew; he asks five each of the lizardman defenders and
 *   squatters, Wrong's cave trolls and hungry ogres, then Fezzik the Ogre
 *   Cook, then that one be captured by the demonic jailors and find the
 *   corpse of Lieutenant Bennet Yardley in the prison (seen only by those
 *   sent for it), his orders given to help: the deed of Warden of Wrong.
 * - **Treasure hunting**: the Legendary Cartographer at the Majestic Boat in
 *   Vesper, who gives a Stash's map of the quest's own and sends one
 *   to the Master Provisioner at the Adventurer's Supplies; he gives a chest
 *   of supplies (the book "Treasure Hunting: A Practical Approach", ten
 *   greater heal potions, twenty Telekinesis scrolls, a pickaxe and a
 *   treasure seeker's lockpick, sure on the quest's chests). The quest's
 *   maps are decoded with the book by one on The Treasure Chase, and dug for
 *   only by them; the first chest holds a Supply's map, the second ends the
 *   quest with the deed of Treasure Hunter. The maps are Publish 105's
 *   (game/features/treasure-maps/index.ts), of the levels of `QUEST_MAP_LEVELS` and a
 *   profession drawn, their chests filled, guarded and trapped as any of
 *   that publish's are (game/features/treasure-maps/forgotten-treasures.ts); they go through the hooks
 *   game/features/treasure-maps/index.ts asks (`QuestTreasureMaps`), so the quest decodes them
 *   and says who may dig, and the treasure seeker's lockpick is sure on
 *   their chests.
 * - **A Plea from Minoc**: come to the Sheriff of Minoc, who asks forty
 *   headless miners, thirty vampire mongbats, twenty dazzled harpies and ten
 *   strange gazers slain in Covetous; then a part in the battle for the Void
 *   Pool until it is lost; then Cora slain, a mysterious potion given that
 *   turns her mana-draining cracks aside for three days: the deed of Hero of
 *   Minoc and 2,000 Covetous points.
 * - **Wishes of the Wisps**: come to the mysterious wisp by Despise; it then
 *   offers Whispering with Wisps: an ankh of one's karma used, a creature
 *   possessed with its orb, and Andros or Adrian slain: its deed and 1,000
 *   Despise points.
 * - **A Visit to Castle Blackthorn**: cross the bridge into Castle
 *   Blackthorn.
 *
 * The quests' people stand on Trammel and Felucca from Endless Journey on,
 * placed as the world comes to the era (or by "[towncryerquests place").
 * Told: town-cryer-quests.placed, .removed, .potion.
 */

const FELUCCA = 0;
const TRAMMEL = 1;
const SYSTEM = 'town-cryer-quests';
const REFUSE = 1158130; // You decide against accepting the quest.
const DONE = 1156585; // You've completed a quest!
const REWARD_DEED = 1158139; // A Reward Title Deed
const POTION_DAYS = 3;
const SUPPLIES_DAYS = 7;
const DAY = 24 * 3600 * 1000;
const WOODEN_CHEST = 0x0e43;

/** The quests by their keys. The first of each is what its article offers. */
export const QUESTS = {
  deep: 'tc exploring the deep',
  hunt: 'tc huntmasters challenge',
  paladins: 'paladins of trinsic',
  paladins2: 'paladins of trinsic 2',
  wrong: 'righting wrong',
  wrong2: 'righting wrong 2',
  wrong3: 'righting wrong 3',
  wrong4: 'righting wrong 4',
  riches: 'buried riches',
  tools: 'tools of the trade',
  chase: 'the treasure chase',
  minoc: 'a plea from minoc',
  clearing: 'clearing covetous',
  sacrifice: 'a forced sacrifice',
  sacrifice2: 'a forced sacrifice 2',
  blackthorn: 'a visit to castle blackthorn',
  wishes: 'wishes of the wisps',
  whispering: 'whispering with wisps',
} as const;

/**
 * The levels of the treasure maps the quest gives, of Publish 105's five: a
 * Stash, and a Supply from the first chest ("Expand your experience as a
 * Treasure Hunter to an Expertly Drawn Map": the expertly drawn map of
 * before is the Supply of Endless Journey).
 */
export const QUEST_MAP_LEVELS = [1, 2] as const;

/** The quests' people and where each stands (on Trammel and Felucca), facing as said. */
export const PEOPLE: readonly {
  kind: string;
  at: readonly [number, number, number];
  facing: number;
}[] = [
  { kind: 'morz', at: [2018, 2745, 30], facing: 4 },
  { kind: 'arnold', at: [363, 913, 0], facing: 2 },
  { kind: 'sheriffofminoc', at: [2462, 439, 15], facing: 4 },
  { kind: 'legendarycartographer', at: [3005, 811, 0], facing: 6 },
  { kind: 'masterprovisioner', at: [2989, 636, 0], facing: 6 },
];
/** The would-be paladin's remains, in Shame; Lieutenant Bennet Yardley's corpse, in Wrong's prison. */
export const PALADIN_REMAINS = [5396, 118, 0] as const;
export const BENNET_CORPSE = [5688, 653, 0] as const;
/** The bridge into Castle Blackthorn: crossing northwards over this line, between these columns. */
const BLACKTHORN_BRIDGE = { west: 1520, east: 1525, line: 1485 };
const DESPISE_BOSSES = ['adrianthegloriouslord', 'androsthedreadlord'];

// ---- the quests ---------------------------------------------------------------------------------

/** The sound a Town Cryer quest plays as it is accepted, each of them alike. */
const ACCEPT_SOUND = 0x2e8;

/** A quest with one objective the quest's own script sees done. */
const simpleObjective = (description: number) => ({ kind: 'simple' as const, description });

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.deep,
  title: 1154327, // Exploring the Deep
  description: 1158127,
  refuse: REFUSE,
  uncomplete: 1158131, // Speak to Hepler Paulson at the Sons of the Sea in Trinsic and complete the Exploring the Deep Quest.
  objectives: [simpleObjective(1158131)],
  rewards: [{ item: 'salvager of the deep title deed', name: 1158142 }], // Uncovering the secrets of the deep...
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
});

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.hunt,
  title: 1155726, // Huntmaster's Challenge
  description: 1158132,
  refuse: REFUSE,
  uncomplete: 1158133, // Visit the Skara Brae Ranger's Guild and participate in the Huntmaster's Challenge
  objectives: [simpleObjective(1158133)],
  rewards: [{ item: 'hunter title deed', name: REWARD_DEED }],
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
});

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.paladins,
  title: 1158093, // The Paladins of Trinsic
  description: 1158114,
  refuse: REFUSE,
  uncomplete: 1158117, // Find the Lord Commander of the Paladins of Trinsic.
  objectives: [simpleObjective(1158117)],
  rewards: [{ name: 1158120 }], // A unique opportunity to join the Paladins of Trinsic.
  completeMessage: DONE,
  chain: 'paladins of trinsic',
  next: QUESTS.paladins2,
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.paladins2,
  title: 1158093,
  description: 1158096,
  refuse: 1158102, // The way of the Paladin is not for everyone...
  uncomplete: 1158105,
  objectives: [
    slay('quartz elemental', 1, 'quartz elemental', { region: 'Shame' }),
    slay('flame elemental', 1, 'flame elemental', { region: 'Shame' }),
    slay('wind elemental', 1, 'wind elemental', { region: 'Shame' }),
    slay('unbound energy vortex', 1, 'unbound energy vortex', { region: 'Shame' }),
  ],
  rewards: [{ item: 'paladin of trinsic title deed', name: 1158099 }], // Becoming a Paladin of Trinsic
  completeMessage: 1158108,
  chain: 'paladins of trinsic',
  doneOnce: true,
  since: 'ej',
});
chain('paladins of trinsic', [QUESTS.paladins, QUESTS.paladins2]);

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.wrong,
  title: 1158150, // Righting Wrong
  description: 1158151,
  refuse: REFUSE,
  uncomplete: 1158152, // Inquire about the events at Wrong with the Royal Britannian Guard at the Court of Truth in Yew.
  objectives: [simpleObjective(1158152)],
  rewards: [{ name: 1158153 }], // A unique opportunity with the Royal Britannian Guard
  completeMessage: 1158291, // You've found the Royal Guard Captain! Speak to him to learn more!
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.wrong2,
  title: 1158150,
  description: 1158155,
  refuse: REFUSE,
  uncomplete: 1158156,
  complete: 1158157,
  objectives: [
    slay('lizardman defenders', 5, 'lizardman defender'),
    slay('lizardman squatters', 5, 'lizardman squatter'),
    slay('cave trolls', 5, 'cave troll wrong'),
    slay('hungry ogres', 5, 'hungry ogre'),
  ],
  rewards: [{ name: 1158167 }], // A step closer to righting Wrong
  chain: 'righting wrong',
  next: QUESTS.wrong3,
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.wrong3,
  title: 1158150,
  description: 1158157,
  refuse: REFUSE,
  uncomplete: 1158158,
  complete: 1158163,
  objectives: [slay('fezzik the ogre cook', 1, 'fezzik')],
  rewards: [{ name: 1158167 }],
  chain: 'righting wrong',
  next: QUESTS.wrong4,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.wrong4,
  title: 1158150,
  description: 1158163,
  refuse: REFUSE,
  uncomplete: 1158166,
  objectives: [simpleObjective(1158164)], // Find the fallen Guard's corpse and escape the prison.
  rewards: [{ item: 'warden of wrong title deed', name: 1158165 }], // A Unique Honor from the Royal Britannian Guard
  completeMessage: 1158169,
  chain: 'righting wrong',
  since: 'ej',
  onAccept(who) {
    if (
      who.pack?.add('royal britannian guard orders', 1) ??
      who.drop('royal britannian guard orders', 1)
    )
      who.tellCliloc(1154489); // You received a Quest Item!
  },
  onRewarded: takeOrders,
  onResigned: takeOrders,
});
chain('righting wrong', [QUESTS.wrong2, QUESTS.wrong3, QUESTS.wrong4]);

/** The orders go with the quest that gave them. */
function takeOrders(who: Being): void {
  const walk = (inside: Thing | undefined): void => {
    for (const thing of inside?.contents() ?? []) {
      if (thing.kind === 'royal britannian guard orders') thing.remove();
      else if (thing.isContainer) walk(thing);
    }
  };
  walk(who.pack);
}

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.riches,
  title: 1158230, // Buried Riches
  description: 1158223,
  refuse: REFUSE,
  uncomplete: 1158231, // Visit the Legendary Cartographer at the The Majestic Boat in Vesper.
  objectives: [simpleObjective(1158231)],
  rewards: [{ name: 1158224 }], // A step closer to becoming a treasure hunter.
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.tools,
  title: 1158232, // Tools of the Trade
  description: 1158227,
  refuse: REFUSE,
  uncomplete: 1158228,
  objectives: [simpleObjective(1158228)],
  rewards: [{ name: 1158224 }],
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
  canOffer: (who) => quests(who)?.done(who, QUESTS.riches) === true,
  onAccept(who) {
    if (!receives(who, 'tcQuestMap', SUPPLIES_DAYS)) return;
    questMap(who, who.pack, 0);
  },
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.chase,
  title: 1158239, // The Treasure Chase
  description: 1158365,
  refuse: REFUSE,
  uncomplete: 1158238,
  objectives: [simpleObjective(1158234), simpleObjective(1158235), simpleObjective(1158236)],
  rewards: [{ item: 'treasure hunter title deed', name: 1158237 }], // Treasure!
  completeMessage: 1158247,
  doneOnce: true,
  since: 'ej',
  canOffer: (who) => quests(who)?.done(who, QUESTS.tools) === true,
  onAccept(who) {
    if (!receives(who, 'tcQuestSupplies', SUPPLIES_DAYS)) return;
    const chest = who.pack?.add(WOODEN_CHEST, 1) ?? who.drop(WOODEN_CHEST, 1);
    if (!chest) return;
    chest.add('treasure hunting book', 1);
    chest.add('greater heal potion', 10);
    chest.add('telekinesis scroll', 20);
    chest.add('pickaxe', 1);
    chest.add('treasure seekers lockpick', 1);
  },
});

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.minoc,
  title: 1158259, // A Plea from Minoc
  description: 1158260,
  refuse: REFUSE,
  uncomplete: 1158261,
  objectives: [simpleObjective(1158261)],
  rewards: [{ name: 1158262 }],
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.clearing,
  title: 1158263, // Clearing Covetous
  description: 1158264,
  refuse: REFUSE,
  uncomplete: 1158266,
  objectives: [
    slay('headless miners', 40, 'headless miner', { region: 'Covetous' }),
    slay('vampire mongbats', 30, 'vampire mongbat', { region: 'Covetous' }),
    slay('dazzled harpies', 20, 'dazzled harpy', { region: 'Covetous' }),
    slay('strange gazers', 10, 'strange gazer', { region: 'Covetous' }),
  ],
  rewards: [{ name: 1158265 }], // A step closer to glory for thy deeds...
  completeMessage: 1158267, // ...Return to the Sheriff and report the news.
  chain: 'clearing covetous',
  next: QUESTS.sacrifice,
  doneOnce: true,
  since: 'ej',
  canOffer: (who) => quests(who)?.done(who, QUESTS.minoc) === true,
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.sacrifice,
  title: 1158271, // A Forced Sacrifice
  description: 1158268,
  refuse: REFUSE,
  uncomplete: 1158269,
  objectives: [simpleObjective(1158269)],
  rewards: [{ name: 1158265 }],
  completeMessage: 1158270, // ...Return to the Sheriff of Minoc and report the news!
  chain: 'clearing covetous',
  next: QUESTS.sacrifice2,
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.sacrifice2,
  title: 1158271,
  description: 1158272,
  refuse: REFUSE,
  uncomplete: 1158273,
  objectives: [slay('Cora the Sorcerer', 1, 'cora the sorceress', { region: 'Covetous' })],
  rewards: [{ item: 'hero of minoc title deed', name: REWARD_DEED }],
  completeMessage: 1158274, // You have slayed the sorceress Cora!  Return to the Sheriff of Minoc and report the news!
  chain: 'clearing covetous',
  doneOnce: true,
  since: 'ej',
  onAccept(who) {
    if (receives(who, 'tcMysteriousPotion', POTION_DAYS))
      who.pack?.add('mysterious potion', 1) ?? who.drop('mysterious potion', 1);
  },
});
chain('clearing covetous', [QUESTS.clearing, QUESTS.sacrifice, QUESTS.sacrifice2]);

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.blackthorn,
  title: 1158197, // A Visit to Castle Blackthorn
  description: 1158198,
  refuse: REFUSE,
  uncomplete: 1158199, // Visit Castle Blackthorn in Northern Britain.
  objectives: [simpleObjective(1158199)],
  rewards: [{ name: 1158200 }], // A step closer to understanding the history of Blackthorn's Rise to the Throne.
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
});

mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.wishes,
  title: 1158296, // Wishes of Wisps
  description: 1158318,
  refuse: REFUSE,
  uncomplete: 1158297, // Visit the Dungeon Despise and investigate.
  objectives: [simpleObjective(1158297)],
  rewards: [{ name: 1158298 }], // A step closer to understanding what happened at Despise
  completeMessage: DONE,
  doneOnce: true,
  since: 'ej',
});
mlQuest({
  acceptSound: ACCEPT_SOUND,
  key: QUESTS.whispering,
  title: 1158300, // Whispering with Wisps
  description: 1158301,
  refuse: REFUSE,
  uncomplete: 1158302,
  complete: 1158323,
  objectives: [simpleObjective(1158302), simpleObjective(1158305), simpleObjective(1158306)],
  rewards: [{ item: 'whispering with wisps title deed', name: REWARD_DEED }],
  completeMessage: 1158322, // ...Return to the Wisp outside the dungeon to claim your reward!
  doneOnce: true,
  since: 'ej',
  canOffer: (who) => quests(who)?.done(who, QUESTS.wishes) === true,
});

// The givers who offer a quest by speaking to them (the rest end what the paper began).
mlQuester('morz', {
  onTalk: (npc, who) => talk(npc, who),
  quests: [],
  takesIn: [QUESTS.paladins2],
  since: 'ej',
  autoSpeakRange: -1,
});
mlQuester('arnold', {
  onTalk: (npc, who) => talk(npc, who),
  quests: [QUESTS.wrong2],
  since: 'ej',
  autoSpeakRange: -1,
});
mlQuester('sheriff of minoc', {
  onTalk: (npc, who) => talk(npc, who),
  quests: [QUESTS.clearing],
  since: 'ej',
  autoSpeakRange: -1,
});
mlQuester('legendary cartographer', {
  quests: [QUESTS.tools],
  since: 'ej',
  autoSpeakRange: -1,
});
mlQuester('master provisioner', {
  quests: [QUESTS.chase],
  since: 'ej',
  autoSpeakRange: -1,
});

/** The quests' own ends, asked as a giver is spoken to. */
const talk = (npc: Being, who: Being): boolean =>
  npc.engine.service<{ talked(npc: Being, who: Being): boolean }>(SYSTEM)?.talked(npc, who) ===
  true;
const quests = (who: Being): MlQuests | undefined => who.engine.service<MlQuests>('ml-quests');

/** Whether someone may be given a quest's thing again: once in so many days (kept on them); if not, how long to wait. */
function receives(who: Being, key: string, days: number): boolean {
  const last = Number(who.saved[key] ?? 0);
  const left = last + days * DAY - Date.now();
  if (last > 0 && left > 0) {
    const [count, label] =
      left >= DAY
        ? [Math.floor(left / DAY), 'day[s]']
        : left >= 3_600_000
          ? [Math.floor(left / 3_600_000), 'hour[s]']
          : [Math.floor(left / 60_000), 'minute[s]'];
    // You must wait ~1_val~ ~2_label~ before you can receive another set of starter items from this quest.
    who.tellCliloc(1158377, undefined, { args: `${count}\t${label}` });
    return false;
  }
  who.save(key, Date.now());
  return true;
}

/** One of the quest's treasure maps, of its first or second step, for Trammel. */
function questMap(who: Being, into: Thing | undefined, step: 0 | 1): Thing | undefined {
  const maps = who.engine.service<TreasureMaps>('treasure-maps');
  if (!maps || !into) return undefined;
  const map = maps.make(into, QUEST_MAP_LEVELS[step], TRAMMEL, { ej: true });
  if (!map) return undefined;
  map.set('questBy', SYSTEM);
  map.set('questStep', step);
  map.set('blessed', true);
  // A mysterious treasure map personally given to you by the Legendary Cartographer in Vesper / recovered from a treasure hoard.
  map.set('loreLine', { cliloc: step === 0 ? 1158229 : 1158256 });
  return map;
}

// ---- the quests' things ---------------------------------------------------------------------------

/** A deed for a reward title: used from the pack, the title is theirs (once). */
function titleDeed(kind: string, title: number) {
  return item(kind, {
    graphic: 0x14f0,
    since: 'ej',
    onCreate: (deed) => deed.set('cliloc', 1155604), // A Deed for a Reward Title
    onLook: () => ({ cliloc: 1155604 }),
    tooltip: () => [{ cliloc: 1114057, args: `#${title}` }], // ~1_val~
    onUse(deed, by) {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const collections = by.engine.service<{ grantTitle(who: Being, title: number): boolean }>(
        'collections',
      );
      const held = Array.isArray(by.saved['rewardTitles'])
        ? (by.saved['rewardTitles'] as unknown[])
        : [];
      const granted = collections
        ? collections.grantTitle(by, title)
        : !held.includes(title) && (by.save('rewardTitles', [...held, title]), true);
      if (!granted) return by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: `#${title}` }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    },
  });
}

const WRITING_WINDOW = windowKind(0x7c04, import.meta.url, "a Town Cryer quest's writing");
const BOOK_WINDOW = windowKind(0x7c05, import.meta.url, 'Treasure Hunting: A Practical Approach');
const POTION_WINDOW = windowKind(0x7c06, import.meta.url, 'A Mysterious Potion');
const MAP_STORY_WINDOW = windowKind(0x7c07, import.meta.url, 'A Mysterious Treasure Map');

/** A writing's window: its title (the client's words, where it has one) and words, on the scroll. */
const writingWindow = (title: number | undefined, words: number) =>
  reader({
    kind: WRITING_WINDOW,
    width: 400,
    height: 340,
    frame: 0,
    panel: { art: 9380, x: 6, y: 11, width: 390, height: 324 },
    ...(title !== undefined
      ? { title: { x: 104, y: 61, cliloc: title, width: 250, height: 24 } }
      : {}),
    body: { x: 42, y: 96, cliloc: words, width: 323, height: 199, scroll: true },
  });
function readWords(by: Being, title: number | undefined, words: number): void {
  writingWindow(title, words).showThen(by, () => {});
}

/** Treasure Hunting: A Practical Approach, read: its page, a map's picture and its words. */
const treasureBookWindow = () =>
  new Sheet<never>({ kind: BOOK_WINDOW, width: 560, height: 700, frame: 0 })
    .picture(0, 0, 0x761c)
    .picture(112, 40, 0x655)
    .cliloc(113, 350, 342, 280, 1158255, { color: 0x421, scroll: true });

/** The mysterious potion, asked before it is drunk: its name, its words, OK (true) and Cancel. */
const potionWindow = () =>
  classicConfirm({
    kind: POTION_WINDOW,
    width: 330,
    height: 240,
    frame: 0,
    parts: [
      { x: 0, y: 0, panel: [330, 240], art: 0x13be },
      { x: 10, y: 10, cliloc: 1158286, width: 310, height: 20, color: 0x7fff }, // A Mysterious Potion
      { x: 10, y: 40, cliloc: 1158287, width: 310, height: 150, color: 0x7fff, scroll: true },
      { x: 10, y: 205, agree: true, art: [0xfb7, 0xfb9] },
      { x: 45, y: 207, cliloc: 1006044, width: 100, height: 20, color: 0x7fff }, // OK
      { x: 170, y: 205, agree: false, art: [0xfb1, 0xfb3] },
      { x: 205, y: 207, cliloc: 1006045, width: 100, height: 20, color: 0x7fff }, // Cancel
    ],
  });

/** The treasure chase's map, first decoded: whence it came, and the map. */
const mapStoryWindow = () =>
  new Sheet<never>({ kind: MAP_STORY_WINDOW, width: 454, height: 400, frame: 0 })
    .panel(0, 0, 454, 400, 9380)
    .cliloc(177, 53, 235, 20, 1158240, 0x50a5) // A Mysterious Treasure Map
    .cliloc(177, 80, 235, 40, 1158241, 0x50a5) // Given to you by the Master Cartographer
    .cliloc(177, 122, 235, 228, 1158242, { back: true, scroll: true })
    .item(85, 120, 0x14eb);

const ABOUT = "The Town Cryer's quests (Endless Journey)";
previews(
  'town cryer writing',
  {
    "the guard's orders": () => writingWindow(1158159, 1158160),
    'a journal': () => writingWindow(1094837, 1158138),
    untitled: () => writingWindow(undefined, 1158138),
  },
  {
    description: `${ABOUT}: a writing found on a quest, double-clicked.`,
    file: import.meta.url,
  },
);
previews(
  'treasure hunting book',
  { read: () => treasureBookWindow() },
  { description: `${ABOUT}: the Treasure Chase's book, double-clicked.`, file: import.meta.url },
);
previews(
  'mysterious potion',
  { asked: () => potionWindow() },
  {
    description: `${ABOUT}: A Forced Sacrifice's potion, asked before it is drunk.`,
    file: import.meta.url,
  },
);
previews(
  'mysterious treasure map',
  { decoded: () => mapStoryWindow() },
  { description: `${ABOUT}: the Treasure Chase's map, first decoded.`, file: import.meta.url },
);

const holds = (who: Being, key: string): boolean => quests(who)?.holds(who, key) === true;

const THINGS = [
  titleDeed('salvager of the deep title deed', 1154505),
  titleDeed('hunter title deed', 1158140),
  titleDeed('paladin of trinsic title deed', 1158090),
  titleDeed('warden of wrong title deed', 1158161),
  titleDeed('treasure hunter title deed', 1158389),
  titleDeed('hero of minoc title deed', 1158278),
  titleDeed('whispering with wisps title deed', 1158303),
  item('royal britannian guard orders', {
    graphic: 0x1f22,
    since: 'ej',
    onCreate(orders) {
      orders.set('cliloc', 1158171); // orders
      orders.set('blessed', true);
    },
    onLook: () => ({ cliloc: 1158171 }),
    onUse: (_orders, by) => readWords(by, 1158159, 1158160), // Royal Britannian Guard Orders
  }),
  item('remains of a would be paladin', {
    graphic: 0x9f1e,
    since: 'ej',
    onLook: () => ({ cliloc: 1158135 }), // the remains of a would-be paladin
    // The journal it clutches, read where it lies.
    onUse(remains, by) {
      const spot = remains.spot;
      if (spot && by.distanceTo({ map: remains.map ?? by.map, ...spot }) > 2)
        return by.tellCliloc(1019045); // I can't reach that.
      readWords(by, 1094837, 1158138); // a journal
    },
  }),
  item('corpse of bennet yardley', {
    graphic: 0x0eca,
    since: 'ej',
    onLook: () => ({ cliloc: 1158168 }),
    onUse(corpse, by) {
      const spot = corpse.spot;
      if (!by.isPlayer || !spot || by.distanceTo({ map: corpse.map ?? by.map, ...spot }) > 2)
        return;
      const ml = quests(by);
      const held = ml?.held(by).find((q) => q.key === QUESTS.wrong4);
      if (!ml || !held || held.completed) return;
      ml.progress(by, QUESTS.wrong4, 0, 1);
      by.engine.service<{ refreshCorpse(): void }>(SYSTEM)?.refreshCorpse();
    },
  }),
  item('treasure hunting book', {
    graphic: 0x0fbe,
    since: 'ej',
    onCreate: (book) => book.set('blessed', true),
    tooltip: () => [
      { cliloc: 1158253 }, // Treasure Hunting: A Practical Approach
      { cliloc: 1154760, args: '#1158254' }, // By: Vespyr Jones
    ],
    onUse(book, by) {
      if (!by.pack || !book.isWithin(by.pack)) return;
      treasureBookWindow().showThen(by, () => {});
    },
  }),
  item('treasure seekers lockpick', {
    graphic: 0x14fd,
    since: 'ej',
    onCreate: (pick) => pick.set('cliloc', 1158258),
    onLook: () => ({ cliloc: 1158258 }),
    onUse: (pick, by) => useSeekersPick(pick, by),
  }),
  item('mysterious potion', {
    graphic: 0x0f06,
    since: 'ej',
    onCreate: (potion) => potion.set('cliloc', 1158286),
    onLook: () => ({ cliloc: 1158286 }), // A Mysterious Potion
    onUse: (potion, by) =>
      by.engine.service<{ drink(potion: Thing, by: Being): void }>(SYSTEM)?.drink(potion, by),
  }),
];

/** The treasure seeker's lockpick: sure on the chests of the quest's maps for one on it, a plain pick otherwise. */
function useSeekersPick(pick: Thing, by: Being): void {
  const locks = by.engine.service<Locks>('locks');
  if (!locks) return;
  by.tellCliloc(502068); // What do you want to pick?
  by.pickThen(
    (picked) => {
      const chest = picked?.thing;
      if (!chest || !pick.exists) return;
      if (!locks.isChest(chest) || !locks.isLocked(chest)) return by.tellCliloc(502069); // This does not appear to be locked
      const near =
        chest.spot !== undefined && chest.map === by.map && by.distanceTo(chest.spot) <= 1;
      if (!near) return by.tellCliloc(500446); // That is too far away.
      by.sound(0x241);
      const ours =
        chest.kind === 'treasure chest' &&
        chest.data['questBy'] === SYSTEM &&
        holds(by, QUESTS.chase);
      by.engine.later(0.2, () => {
        if (!chest.exists || !locks.isLocked(chest)) return;
        if (!ours) return void locks.pick(chest, by, pick);
        // Not while its guardians live, as with any of Publish 105's chests.
        if (locks.refused(chest, by, 'pick')) return;
        by.checkSkill('Lockpicking', Math.min(1, by.skill('Lockpicking') / 100), chest);
        by.tellCliloc(1158252, by, { hue: 1154 }); // *Your recent study of Treasure Hunting helps you pick the lock...*
        by.tellCliloc(502076, chest); // The lock quickly yields to your skill.
        by.sound(0x4a);
        locks.unlock(chest);
      });
    },
    undefined,
    { ground: false },
  );
}

// ---- the system ---------------------------------------------------------------------------------

/** What the quests offer the rest of the game, as "town-cryer-quests". */
export interface TownCryerQuests {
  /** Out of the Gravewater whirlpool with the Wreck of the Ararat done: true if Exploring the Deep took it (its deed in place of the title). */
  salvaged(who: Being): boolean;
  /** A giver of the quests spoken to: true if it ended a quest there. */
  talked(npc: Being, who: Being): boolean;
  /** Whether someone turns Cora's mana-draining cracks aside: the mysterious potion drunk, on the quest to slay her. */
  resistsCora(who: Being): boolean;
  drink(potion: Thing, by: Being): void;
  refreshCorpse(): void;
  decodeQuestMap(map: Thing, by: Being): 'decoded' | 'refused' | undefined;
  mayDigQuestMap(map: Thing, by: Being): number | undefined;
  questChestOpened(chest: Thing, map: Thing | undefined, by: Being): void;
  place(): number;
  remove(): number;
  status(): Record<string, unknown>;
}

interface Placed {
  spawners: number[];
  things: number[];
  corpses: number[];
  /** The facets they stand on. A record kept before this was is read from where its spawners and things are. */
  maps?: number[];
}

const quested = system(
  SYSTEM,
  ({
    engine,
    shard,
    store,
    provide,
    use,
    on,
    onArrive,
    onLogout,
    onUseBeing,
    onDeath,
    every,
    after,
    command,
  }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    const ml = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const cryer = (): TownCryer | undefined => use<TownCryer>('town-cryer');
    const holding = (who: Being, key: string): boolean => ml()?.holds(who, key) === true;
    const isDone = (who: Being, key: string): boolean => ml()?.done(who, key) === true;
    const heldOf = (who: Being, key: string) =>
      ml()
        ?.held(who)
        .find((q) => q.key === key);
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const announce = (type: string, data: Record<string, unknown>): void =>
      engine.announce(`${SYSTEM}.${type}`, data);

    /** A quest's objectives all met, and its rewards given where they stand, with the paper's window of it. */
    function finish(
      who: Being,
      key: string,
      window: [title: number, body: number, image: number | string] | undefined,
      giver?: Being,
    ): boolean {
      const quests = ml();
      const q = quests?.held(who).find((one) => one.key === key);
      if (!quests || !q) return false;
      q.objectives.forEach((o, i) => {
        if (!o.completed) quests.progress(who, key, i, o.max);
      });
      if (window) cryer()?.showComplete(who, ...window);
      return quests.reward(who, key, giver);
    }

    // ---- coming near someone, or somewhere ----

    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onLogout((who) => void lastSpot.delete(who.serial));
    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (!ej() || who.dead) return;
      // Crossing the bridge into Castle Blackthorn, northwards.
      if (
        before &&
        before.map === who.map &&
        (who.map === FELUCCA || who.map === TRAMMEL) &&
        who.x >= BLACKTHORN_BRIDGE.west &&
        who.x <= BLACKTHORN_BRIDGE.east &&
        who.y <= BLACKTHORN_BRIDGE.line &&
        before.y > BLACKTHORN_BRIDGE.line &&
        holding(who, QUESTS.blackthorn)
      )
        finish(who, QUESTS.blackthorn, [1158202, 1158203, 0x61b]);
      const was = (npc: Being): boolean =>
        before !== undefined &&
        before.map === npc.map &&
        Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= 5;
      for (const npc of who.nearby(5)) {
        if (npc.isPlayer || was(npc)) continue;
        switch (npc.kind) {
          case 'arnold':
            if (holding(who, QUESTS.wrong)) finish(who, QUESTS.wrong, undefined, npc);
            break;
          case 'sheriffofminoc':
            if (holding(who, QUESTS.minoc))
              finish(who, QUESTS.minoc, [1158275, 1158276, 0x65b], npc);
            break;
          case 'legendarycartographer':
            if (holding(who, QUESTS.riches))
              finish(who, QUESTS.riches, [1158225, 1158226, 0x614], npc);
            break;
          case 'masterprovisioner':
            if (holding(who, QUESTS.tools))
              finish(who, QUESTS.tools, [1016275, 1158233, 0x619], npc);
            break;
          case 'mysteriouswisp':
            if (holding(who, QUESTS.wishes))
              finish(who, QUESTS.wishes, [1153468, 1158309, 0x65c], npc);
            break;
          case 'morz': {
            const q = heldOf(who, QUESTS.paladins2);
            if (q?.completed && who.saved['tcPaladinTold'] !== true) {
              who.save('tcPaladinTold', true);
              who.tellCliloc(1158111); // You have proven yourself Honorable, the Lord Commander looks overjoyed...
            }
            break;
          }
        }
      }
      // The would-be paladin's remains, coming within two paces.
      for (const serial of placed()?.things ?? []) {
        const remains = shard.thing(serial);
        const spot = remains?.spot;
        if (!remains || !spot || remains.map !== who.map) continue;
        if (Math.max(Math.abs(who.x - spot.x), Math.abs(who.y - spot.y)) > 2) continue;
        const off = before
          ? Math.max(Math.abs(before.x - spot.x), Math.abs(before.y - spot.y))
          : 99;
        if (off > 2 || before?.map !== who.map) who.tellCliloc(1158137, remains, { hue: 1154 }); // *You notice the skeleton clutching a small journal...*
      }
    });

    // ---- the givers' own ends ----

    /** A giver spoken to: the ends of what the paper began, and of the quests' last steps (true if done here). */
    function talked(npc: Being, by: Being): boolean {
      if (!ej() || !by.isPlayer || by.dead || by.distanceTo(npc) > 5) return false;
      switch (npc.kind) {
        case 'morz':
          // The paper's first quest ends as he is spoken to; his own as its task is done.
          if (holding(by, QUESTS.paladins)) return finish(by, QUESTS.paladins, undefined, npc);
          if (heldOf(by, QUESTS.paladins2)?.completed)
            return finish(by, QUESTS.paladins2, [1158093, 1158317, QUESTS.paladins], npc);
          return false;
        case 'arnold':
          if (heldOf(by, QUESTS.wrong4)?.completed)
            return finish(by, QUESTS.wrong4, [1158150, 1158170, QUESTS.wrong], npc);
          return false;
        case 'sheriffofminoc':
          if (!heldOf(by, QUESTS.sacrifice2)?.completed) return false;
          finish(by, QUESTS.sacrifice2, [1158280, 1158281, 0x623], npc);
          use<{ addPoints(who: Being, amount: number): number }>('void-pool')?.addPoints(by, 2000);
          by.tellCliloc(1158282); // ...a bonus 2000 Covetous points! Visit Vela in the Town of Cove to redeem them!
          return true;
      }
      return false;
    }

    // The mysterious wisp (not a giver of the quest engine's: it speaks as ever, and its shop is the dungeon's).
    onUseBeing((by, target) => {
      if (!ej() || !by.isPlayer || by.dead || target.kind !== 'mysteriouswisp') return;
      if (by.distanceTo(target) > 5 || !isDone(by, QUESTS.wishes)) return;
      const q = heldOf(by, QUESTS.whispering);
      if (q?.completed) {
        finish(by, QUESTS.whispering, [1158303, 1158323, 0x650], target);
        by.tellCliloc(1158326); // ...a bonus 1000 Despise points! Trade with the wisp to redeem them!
        use<{ addPoints(who: Being, amount: number): number }>('despise')?.addPoints(by, 1000);
      } else if (!q) ml()?.offer(by, QUESTS.whispering, target);
    });

    // ---- what is done elsewhere ----

    function salvaged(who: Being): boolean {
      if (!ej() || !holding(who, QUESTS.deep)) return false;
      return finish(who, QUESTS.deep, [1154327, 1158136, QUESTS.deep]);
    }

    on('huntmaster.submitted', (data) => {
      const who = shard.being(Number(data['serial']));
      if (ej() && who?.isPlayer && holding(who, QUESTS.hunt))
        finish(who, QUESTS.hunt, [1155726, 1158378, QUESTS.hunt]);
    });

    // The battle for the Void Pool lost: those who fought in it have made their sacrifice.
    on('void-pool.lost', (data) => {
      if (!ej()) return;
      for (const serial of (data['scored'] as number[] | undefined) ?? []) {
        const who = shard.being(serial);
        const q = who && heldOf(who, QUESTS.sacrifice);
        if (who && q && !q.completed) ml()?.progress(who, QUESTS.sacrifice, 0, 1);
      }
    });

    // Despise: an ankh's orb, a creature possessed, an overlord slain.
    on('despise.orb', (data) => {
      const who = shard.being(Number(data['serial']));
      if (!ej() || !who?.isPlayer) return;
      // The objective is met by the first orb taken; another orb says nothing more.
      const q = heldOf(who, QUESTS.whispering);
      if (!q || q.completed || q.objectives[0]?.completed) return;
      who.tellCliloc(1158304); // The Ankh pulses with energy in front of you!...
      who.tellCliloc(1158320, undefined, { hue: 0x23 }); // You've completed a quest objective!
      who.sound(0x5b5);
      cryer()?.showComplete(who, 1158303, 1158308, 0x65c);
      ml()?.progress(who, QUESTS.whispering, 0, 1);
    });
    on('despise.bound', (data) => {
      const who = shard.being(Number(data['serial']));
      if (ej() && who?.isPlayer && holding(who, QUESTS.whispering))
        ml()?.progress(who, QUESTS.whispering, 1, 1);
    });
    onDeath((victim) => {
      if (!ej() || victim.isPlayer || !DESPISE_BOSSES.includes(victim.kind)) return;
      // Who had a right to its loot is known once the corpses system has had its say.
      after(0, () => {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        for (const serial of new Set(rights)) {
          const who = shard.being(serial);
          const q = who?.isPlayer ? heldOf(who, QUESTS.whispering) : undefined;
          if (!who || !q || q.completed) continue;
          q.objectives.forEach((o, i) => {
            if (!o.completed) ml()?.progress(who, QUESTS.whispering, i, o.max);
          });
        }
      });
    });

    // ---- the mysterious potion ----

    const potionUntil = (who: Being): number =>
      Number(store.get<number>(`potion:${who.serial}`) ?? 0);
    const underPotion = (who: Being): boolean => potionUntil(who) > Date.now();
    function drink(potion: Thing, by: Being): void {
      if (!ej() || !by.isPlayer) return;
      if (!holding(by, QUESTS.sacrifice2)) return by.tellCliloc(1158285); // You must be on the "A Forced Sacrifice" quest to use this item.
      if (underPotion(by)) return by.tellCliloc(1158289); // You have already used this.
      potionWindow().showThen(by, (answer) => {
        if (answer?.pressed !== true || !potion.exists || underPotion(by)) return;
        if (!holding(by, QUESTS.sacrifice2)) return;
        store.set(`potion:${by.serial}`, Date.now() + POTION_DAYS * DAY);
        by.effect(0x376a, { speed: 9, duration: 32 });
        by.sound(0x1e3);
        by.sound(0x2d6); // drinking
        potion.remove();
        announce('potion', { ...engine.describe(by) });
      });
    }
    const resistsCora = (who: Being): boolean =>
      ej() && who.isPlayer && underPotion(who) && holding(who, QUESTS.sacrifice2);
    // Spent potions are forgotten.
    every(3600, () => {
      for (const key of store.keys())
        if (key.startsWith('potion:') && Number(store.get<number>(key)) <= Date.now())
          store.delete(key);
    });

    // ---- the treasure chase's maps ----

    function decodeQuestMap(map: Thing, by: Being): 'decoded' | 'refused' | undefined {
      if (!holding(by, QUESTS.chase)) {
        by.tellCliloc(1157850, by, { hue: 0x21 }); // *You don't make anything of it.*
        return 'refused';
      }
      by.checkSkill('Cartography', Math.min(1, by.skill('Cartography') / 100));
      by.tellCliloc(1158243); // Your time studying Treasure Hunting: A Practical Approach helps you decode the map...
      by.sound(0x41a);
      by.tellCliloc(1157722, by, { hue: 1154, args: 'Cartography' }); // *Your proficiency in ~1_SKILL~ reveals more about the item*
      if (Number(map.data['questStep'] ?? 0) === 0) showMapStory(by);
      return 'decoded';
    }
    function showMapStory(by: Being): void {
      mapStoryWindow().showThen(by, () => {});
    }
    function mayDigQuestMap(map: Thing, by: Being): number | undefined {
      if (!holding(by, QUESTS.chase)) return 1158257; // You must be on the "The Treasure Chase" quest offered via the Town Cryer to dig up this treasure.
      if (map.data['decoder'] !== by.serial) return 503031; // You did not decode this map and have no clue where to look for the treasure.
      return undefined;
    }
    function questChestOpened(chest: Thing, map: Thing | undefined, by: Being): void {
      if (!by.isPlayer || !holding(by, QUESTS.chase)) return;
      const step = Number(map?.data['questStep'] ?? chest.data['questStep'] ?? 0);
      if (step === 0) {
        cryer()?.showComplete(by, 1158239, 1158251, 0x655);
        by.tellCliloc(1158245, undefined, { hue: 0x23 }); // You have found the first zealot treasure!...
        questMap(by, chest, 1);
        ml()?.progress(by, QUESTS.chase, 0, 1);
        return;
      }
      by.tellCliloc(1158246, undefined, { hue: 0x23 }); // You have found the second zealot treasure!...
      finish(by, QUESTS.chase, [1158239, 1158249, 0x655]);
    }

    // ---- Lieutenant Bennet Yardley's corpse: seen by those sent for it ----

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    function refreshCorpse(): void {
      const seers = shard
        .players()
        .filter((who) => {
          const q = heldOf(who, QUESTS.wrong4);
          return q !== undefined && !q.completed;
        })
        .map((who) => who.serial)
        .sort((a, b) => a - b);
      for (const serial of placed()?.corpses ?? []) {
        const corpse = shard.thing(serial);
        if (!corpse) continue;
        const now = corpse.seenBy ?? [];
        if (now.length !== seers.length || now.some((one, i) => one !== seers[i]))
          corpse.setSeenBy(seers);
      }
    }
    every(5, () => {
      if (placed()) refreshCorpse();
    });

    // ---- placing and taking away ----

    /** Places the people and things on each open facet that has none yet: as the era comes, and as a facet opens later. */
    function place(): number {
      if (!ej()) return 0;
      const was = placed();
      const made: Placed = {
        spawners: [...(was?.spawners ?? [])],
        things: [...(was?.things ?? [])],
        corpses: [...(was?.corpses ?? [])],
      };
      const done = new Set<number>(
        was?.maps ??
          [
            ...made.spawners.map((id) => engine.spawner(id)?.map),
            ...[...made.things, ...made.corpses].map((serial) => shard.thing(serial)?.map),
          ].filter((map): map is number => map !== undefined),
      );
      const before = made.spawners.length + made.things.length + made.corpses.length;
      const put = (what: string, map: number, [x, y, z]: readonly number[]): Thing | undefined => {
        const thing = shard.create(what, { map, x: x!, y: y!, z: z! });
        thing?.setFixed(true);
        return thing;
      };
      for (const map of [FELUCCA, TRAMMEL]) {
        if (!open(map) || done.has(map)) continue;
        done.add(map);
        for (const one of PEOPLE)
          made.spawners.push(
            engine.addSpawner({
              kind: one.kind,
              count: 1,
              map,
              x: one.at[0],
              y: one.at[1],
              z: one.at[2],
              range: 0,
              respawnSeconds: 60,
            }).id,
          );
        const remains = put('remains of a would be paladin', map, PALADIN_REMAINS);
        if (remains) made.things.push(remains.serial);
        const corpse = put('corpse of bennet yardley', map, BENNET_CORPSE);
        if (corpse) {
          // Bones of one look or another, as he was found.
          engine.setGraphic(corpse, 0x0eca + Math.floor(Math.random() * 9));
          corpse.setSeenBy([]);
          made.corpses.push(corpse.serial);
        }
      }
      const count = made.spawners.length + made.things.length + made.corpses.length - before;
      if (was && count === 0 && was.maps !== undefined) return 0;
      store.set('placed', { ...made, maps: [...done].sort((a, b) => a - b) } satisfies Placed);
      if (count === 0) return 0;
      refreshCorpse();
      announce('placed', { made: count });
      return count;
    }
    function remove(): number {
      const was = placed();
      if (!was) return 0;
      let taken = 0;
      for (const id of was.spawners) if (engine.removeSpawner(id)) taken++;
      for (const serial of [...was.things, ...was.corpses]) {
        const thing = shard.thing(serial);
        if (thing) [taken] = [taken + 1, thing.remove()];
      }
      const kinds = new Set(PEOPLE.map((one) => one.kind));
      for (const who of shard.everyone())
        if (!who.isPlayer && kinds.has(who.kind)) [taken] = [taken + 1, engine.remove(who)];
      store.delete('placed');
      announce('removed', { taken });
      return taken;
    }
    // What stands is what the era says: placed from Endless Journey, taken away before it.
    const sync = (): void => {
      if (ej()) place();
      else if (placed()) remove();
    };
    after(1, sync);
    every(60, sync);

    // Facing as they stand.
    every(5, () => {
      for (const who of engine.creaturesOfKind((kind) => PEOPLE.some((p) => p.kind === kind))) {
        const one = PEOPLE.find((p) => p.kind === who.kind);
        if (one && !who.fighting) who.face?.(one.facing);
      }
    });

    function status(): Record<string, unknown> {
      const p = placed();
      const kinds = new Set(PEOPLE.map((one) => one.kind));
      return {
        era: ej(),
        placed: p !== undefined,
        people: shard.everyone().filter((who) => !who.isPlayer && kinds.has(who.kind)).length,
        remains: p?.things.length ?? 0,
        corpses: (p?.corpses ?? []).map((serial) => ({
          serial,
          seenBy: shard.thing(serial)?.seenBy?.length ?? 0,
        })),
        potions: store.keys().filter((key) => key.startsWith('potion:')).length,
      };
    }

    command('towncryerquests', {
      access: 'gm',
      help: "places the Town Cryer quests' people and things, or takes them away",
      usage: '[place|remove]',
      run(by: Being, args: readonly string[]) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()}.`);
        if (args[0] === 'place') return by.tell(`Placed ${place()}.`);
        by.tell(JSON.stringify(status()));
      },
    });

    provide(SYSTEM, {
      salvaged,
      talked,
      resistsCora,
      drink,
      refreshCorpse,
      decodeQuestMap,
      mayDigQuestMap,
      questChestOpened,
      place,
      remove,
      status,
    } satisfies TownCryerQuests);
  },
  {
    since: 'ej',
    about:
      "The Town Cryer's quests, from Endless Journey: their people, the would-be paladin's remains and Bennet Yardley's corpse, the Treasure Chase's maps, and the ends of each.",
  },
);

export default [...THINGS, quested];
