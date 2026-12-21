import {
  creature,
  item,
  system,
  type Being,
  type CanvasPart,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { chain, mlQuest, mlQuester, obtain, slay, type MlQuests } from './_ml-quests.ts';
import { look } from '../people/_giver.ts';
import { Sheet, classicConfirm, previews, reader, windowKind } from '../_ui/index.ts';

const BOOK_WINDOW = windowKind(0x7e1, import.meta.url, "Queen Zhah's books");
const COLOR_GUARD_WINDOW = windowKind(0x7e2, import.meta.url, 'the Color Guard offer');
const LOTUS_WINDOW = windowKind(0x7e3, import.meta.url, 'the Crystal Lotus won');

/**
 * The Ritual, from High Seas on: Queen Zhah's ritual to break the Defiler's
 * shield, whose five components the player gathers on Ter Mur and beyond.
 * Its words are the client's of the summer of 2011 (1151122 to 1151423,
 * among the Spring Cleaning 2011 donation boxes and Clean Up Britannia's
 * Fisherman's set of Publish 72), and Publish 74 (January 2012) mended "the
 * Dream Serpent not spawning in Ter Mur": High Seas', not Stygian Abyss's.
 *
 * Prugyilonus, the Advisor to the Queen, in the Royal City's palace, gives
 * the first three, one after another:
 * 1. Scales of a Dream Serpent: Bexil, the Dream Serpent, at the ley lines
 *    on the way to the Athenaeum, gives them for a game ("Catch Me If You
 *    Can!"): with his charm, used on the circle beside him, the player is
 *    taken to his playground for thirty seconds and must strike him six
 *    times; he hurts nobody, is never harmed, and darts about his ground
 *    every second or three. Struck six times, he sends them back with the
 *    game won; the time run out, back they come with nothing, and the charm
 *    rests a minute. He gives one scale at a time (1151355).
 * 2. Tears of a Soulbinder: Grubbix the Soulbinder, at the Void's edge in
 *    the north-east, gives a bottle of them for ten Lifestealers slain
 *    ("Filthy Lifestealers!"), the ones on the lava shores to the north-west.
 * 3. Pristine Crystal Lotus: on the barren isle beyond the northern desert
 *    (by the teleporter there), "I seek the lotus" before the tiles about the
 *    pedestal offers the challenge ("Color Guard"); accepted, four to seven of
 *    the tiles flash white in turn, and the player steps on them (or touches
 *    them) in that order. A wrong tile ends the round; five rounds matched,
 *    "Give me the lotus" gives it, and gives another to one who has lost
 *    theirs (it crumbles in a day, and when dropped). Its reward: the Chronicle of the Gargoyle
 *    Queen, Volume II, and the Ter Mur snowglobe.
 * Linzrom, the Guard Captain, in the palace's throne room, gives the last two
 * to one who has done those:
 * 4. Hair of the Dryad Queen: Queen Oakwhisper of the Fire Island dryads
 *    gives a strand for "Knowledge of Nature", questions of nature answered
 *    rightly; a wrong answer fails it, and it may be tried again at once.
 * 5. Heart of the Night Terror: one of the Night Terrors haunting the ghost
 *    town of eastern Ter Mur, slain and cut open with a blade, gives its
 *    heart. Its reward: the Chronicle of the Gargoyle Queen, Volume III.
 * Each component lasts a day, is destroyed when dropped, and is marked for
 * its quest as it is had.
 *
 * Before the ritual, Queen Zhah herself gives "Journey to the Athenaeum
 * Isle", as often as wished: ten Minions of Scelestus slain, and the ten
 * gargish documents they carry (one minion in two has one of them, any of
 * the ten: three books and seven notes, each read in its own words), for the
 * Chronicle of the Gargoyle Queen, Volume I. She calls to those coming near.
 *
 * Where the game's places are not known to this server they are said plainly:
 * Linzrom stands beside Prugyilonus (the throne room's "left hand side" has
 * no spot of its own here); and the Night Terrors are raised at Atoll Bend,
 * the ghost town of eastern Ter Mur. Queen Oakwhisper stands in her bower,
 * reached by a mysterious standard on Fire Island in Trammel, double-clicked
 * by one looking for her hair; where one arrives is also the way out. Staff
 * may have her elsewhere besides ("[ritual oakwhisper", at their feet). The quiz asks
 * five of its twelve questions. Pets are not taken to Bexil's playground.
 *
 * Bexil's playground cannot be travelled out of by magic. Staff: "[ritual"
 * says who stands; with place raises the puzzle's tiles, the lotus, the
 * teleporters, the bower's standard and Bexil's blockers, and remove takes them away; givers and
 * the Night Terrors come with the world's spawns. Offered as "the-ritual".
 */

const TER_MUR = 5;
const WHITE = 1150;
const FLASH = 1.2;
/** Where things stand. */
const PRUGYILONUS = { x: 750, y: 3344, z: 61 };
const LINZROM = { x: 747, y: 3344, z: 61 };
const BEXIL = { x: 662, y: 3819, z: -43 };
const PLAYGROUND = { x: 403, y: 3391, z: 38 };
const GRUBBIX = { x: 1106, y: 3138, z: -43 };
const ATOLL_BEND = { x: 1125, y: 3412 };
/** Bexil's circle (whence the charm takes one), his playground and the lotus's isle, as rectangles. */
const CIRCLE = [659, 3815, 6, 8] as const;
const PLAYGROUND_AREA = [386, 3356, 35, 51] as const;
const LOTUS_AREA = [945, 2858, 66, 62] as const;
const LOTUS = { x: 978, y: 2876, z: 47 };
/** The lotus puzzle's tiles: by hue and place, in six groups. */
const TILES: readonly (readonly [hue: number, x: number, y: number])[] = [
  [33, 971, 2876],
  [14, 971, 2878],
  [1195, 972, 2877],
  [63, 973, 2876],
  [63, 978, 2868],
  [1195, 979, 2868],
  [14, 979, 2869],
  [33, 980, 2870],
  [33, 985, 2870],
  [1195, 986, 2870],
  [63, 985, 2871],
  [14, 986, 2871],
  [14, 985, 2876],
  [33, 986, 2877],
  [63, 987, 2878],
  [1195, 988, 2879],
  [1195, 982, 2881],
  [33, 982, 2882],
  [63, 982, 2883],
  [14, 981, 2883],
  [33, 975, 2882],
  [14, 976, 2883],
  [63, 975, 2884],
  [1195, 976, 2885],
];
const TILE_Z = 37;
/** Queen Oakwhisper's bower: where she stands, where the standard on Fire Island (Trammel) brings one, and where its way out leads. */
const TRAMMEL = 1;
const OAKWHISPER = { x: 846, y: 2773, z: 0 };
const BOWER = { x: 856, y: 2783, z: 5 };
const STANDARD = { map: TRAMMEL, x: 4444, y: 3694, z: 5 };
const BOWER_LEAVES = { map: TRAMMEL, x: 4446, y: 3692, z: 0 };
/** The teleporters to and from the lotus's isle. */
const GATES: readonly (readonly [Required<Omit<Spot, 'map'>>, Required<Omit<Spot, 'map'>>])[] = [
  [
    { x: 1018, y: 2915, z: 38 },
    { x: 1050, y: 2940, z: 38 },
  ],
  [
    { x: 1050, y: 2940, z: 38 },
    { x: 1018, y: 2915, z: 38 },
  ],
];
const PATTERNS = 5;
const WARP_SECONDS = 30,
  CHARM_REST = 60;
const HITS_TO_WIN = 6;
const DAY = 86_400;

const KEYS = {
  scales: 'ritual scales of a dream serpent',
  tears: 'ritual tears of a soulbinder',
  lotus: 'ritual pristine crystal lotus',
  hair: 'ritual hair of the dryad queen',
  heart: 'ritual heart of the night terror',
  game: 'catch me if you can',
  lifestealers: 'filthy lifestealers',
  nature: 'knowledge of nature',
} as const;

/** Whether they carry a city's trade order, which nothing takes anywhere at once: told so. */
function ladenForTrade(who: Being): boolean {
  if (!who.engine.service<{ carrying(who: Being): boolean }>('city-trades')?.carrying(who))
    return false;
  who.tellCliloc(1151733); // You cannot do that while carrying a Trade Order.
  return true;
}

const ml = (who: Being): MlQuests | undefined => who.engine.service<MlQuests>('ml-quests');
const holds = (who: Being, key: string): boolean => ml(who)?.holds(who, key) === true;
const inside = (
  at: { map: number; x: number; y: number },
  [x, y, w, h]: readonly [number, number, number, number],
): boolean => at.map === TER_MUR && at.x >= x && at.x < x + w && at.y >= y && at.y < y + h;
const carries = (who: Being, kind: string): boolean => {
  const look = (inside: Thing): boolean =>
    inside.contents().some((thing) => thing.kind === kind || look(thing));
  return who.pack !== undefined && look(who.pack);
};
/** A component just given marked for the quest that asks for it, as it is had. */
const claim = (who: Being, kind: string): void => {
  const look = (inside: Thing): Thing | undefined => {
    for (const thing of inside.contents()) {
      if (thing.kind === kind) return thing;
      const deeper = look(thing);
      if (deeper) return deeper;
    }
    return undefined;
  };
  const thing = who.pack ? look(who.pack) : undefined;
  if (thing && !thing.questItem) ml(who)?.claim(who, thing);
};
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

// ---- the quests -------------------------------------------------------------------

mlQuest({
  key: KEYS.scales,
  title: 1151122, // Ritual: Scales of a Dream Serpent
  description: 1151123,
  refuse: 1151124,
  uncomplete: 1151125,
  complete: 1151126,
  chain: 'the ritual',
  next: KEYS.tears,
  objectives: [
    obtain('dream serpent scales', 'Dream Serpent Scales', 1, { image: 0x1f13, hue: 2069 }),
  ],
  rewards: [{ name: 1151384 }], // The gratitude of the Gargoyle Queen and the next quest in the chain.
  since: 'hs',
});

mlQuest({
  key: KEYS.tears,
  title: 1151131, // Ritual: Tears of a Soulbinder
  description: 1151132,
  refuse: 1151124,
  uncomplete: 1151133,
  complete: 1151134,
  chain: 'the ritual',
  next: KEYS.lotus,
  objectives: [obtain('soulbinders tears', "Soulbinder's Tears", 1, { image: 0x0e2a, hue: 2076 })],
  rewards: [{ name: 1151384 }],
  since: 'hs',
});

mlQuest({
  key: KEYS.lotus,
  title: 1151136, // Ritual: Pristine Crystal Lotus
  description: 1151135,
  refuse: 1151124,
  uncomplete: 1151137,
  complete: 1151138,
  chain: 'the ritual',
  doneOnce: true,
  objectives: [
    obtain('pristine crystal lotus', 'Pristine Crystal Lotus', 1, { image: 0x283b, hue: 1152 }),
  ],
  rewards: [
    { item: 'chronicle of the gargoyle queen ii', name: 1151164 }, // Chronicle of the Gargoyle Queen Vol. II
    { item: 'ter mur snowglobe', name: 1151172 }, // Ter Mur Snowglobe
  ],
  // The puzzle begins afresh with the quest.
  onAccept: (who) => {
    who.save('ritualPatterns', undefined);
    who.save('ritualLotus', undefined);
  },
  onResigned: (who) => {
    who.save('ritualPatterns', undefined);
    who.save('ritualLotus', undefined);
  },
  since: 'hs',
});

chain('the ritual', [KEYS.scales, KEYS.tears, KEYS.lotus]);

/** Linzrom's are for one who has gathered Prugyilonus's three (the chain remembered under its first). */
const gatheredThree = (who: Being): boolean => ml(who)?.done(who, KEYS.scales) === true;

mlQuest({
  key: KEYS.hair,
  title: 1151127, // Ritual: Hair of the Dryad Queen
  description: 1151128,
  refuse: 1151141,
  uncomplete: 1151129,
  complete: 1151130,
  chain: 'the ritual ii',
  next: KEYS.heart,
  objectives: [obtain('hair of a dryad queen', 'Hair of a Dryad Queen', 1, { image: 0x0df8 })],
  rewards: [{ name: 1151384 }],
  canOffer: gatheredThree,
  since: 'hs',
});

mlQuest({
  key: KEYS.heart,
  title: 1151139, // Ritual: Heart of the Night Terror
  description: 1151140,
  refuse: 1151141,
  uncomplete: 1151142,
  complete: 1151143,
  chain: 'the ritual ii',
  doneOnce: true,
  objectives: [obtain('night terror heart', 'Night Terror Heart', 1, { image: 0x1cee })],
  rewards: [{ item: 'chronicle of the gargoyle queen iii', name: 1151165 }], // Chronicle of the Gargoyle Queen Vol. III
  since: 'hs',
});

chain('the ritual ii', [KEYS.hair, KEYS.heart]);

// ---- Journey to the Athenaeum Isle ----

const pages = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
const LETTER_FROM_THE_KING =
  'To Her Honor the High Broodmother, Lady Zhah from his majesty, King Trajalem:<br><br>High Broodmother, I have received your latest petition regarding your desires and I once again must remind you that I have absolutely no interest in altering tradition or granting you the freedom from the slavery you have deluded yourself into believing makes up your life.<br><br>Please remember that your office may be stripped by me if you are deemed unfit to lead the other Broodmothers. Be happy with your place and do not forget it; this is the last time I will lower myself to respond to these ridiculous accusations and requests.';

/**
 * The ten gargish documents of the Athenaeum Isle, in the order the quest
 * lists them: its kind, its title, and for a book its colour and author; its
 * pages (the client's words by number, or the letter's own). A note has no
 * author.
 */
const DOCUMENTS: readonly {
  key: string;
  title: number;
  name: string;
  hue?: number;
  author?: string;
  contents: readonly (number | string)[];
}[] = [
  {
    key: 'gargish doc challenge rite',
    title: 1150904,
    name: 'Challenge Rite',
    hue: 1007,
    author: 'unknown',
    contents: pages(1150915, 1150922),
  },
  {
    key: 'gargish doc athenaeum decree',
    title: 1150905,
    name: 'Athenaeum Decree',
    contents: [1150891],
  },
  {
    key: 'gargish doc letter from the king',
    title: 1150906,
    name: 'Letter from the King',
    contents: [LETTER_FROM_THE_KING],
  },
  {
    key: 'gargish doc on the void',
    title: 1150907,
    name: 'On the Void',
    hue: 404,
    author: 'Prugyilonus',
    contents: pages(1150894, 1150896),
  },
  {
    key: 'gargish doc shilaxrinars memorial',
    title: 1150908,
    name: "Shilaxrinar's Memorial",
    contents: [1150899],
  },
  {
    key: 'gargish doc to the high scholar',
    title: 1150909,
    name: 'To the High Scholar',
    contents: [1151062],
  },
  {
    key: 'gargish doc to the high broodmother',
    title: 1150910,
    name: 'To the High Broodmother',
    contents: [1151064],
  },
  {
    key: 'gargish doc reply to the high scholar',
    title: 1150911,
    name: 'Reply to the High Scholar',
    contents: [1151066],
  },
  {
    key: 'gargish doc access to the isle',
    title: 1150912,
    name: 'Access to the Isle',
    contents: [1151069],
  },
  {
    key: 'gargish doc in memory',
    title: 1150913,
    name: 'In Memory',
    hue: 375,
    author: 'Queen Zhah',
    contents: pages(1151071, 1151073),
  },
];
const ATHENAEUM = 'journey to the athenaeum isle';
const MINION = 'minionofscelestus';
const CHRONICLE_CHARGES = 500;

mlQuest({
  key: ATHENAEUM,
  title: 1150929, // Journey to the Athenaeum Isle
  description: 1150902,
  refuse: 1150930,
  uncomplete: 1150931,
  complete: 1150903,
  objectives: [
    slay('Minion of Scelestus', 10, ['minion of scelestus']),
    ...DOCUMENTS.map((doc) => obtain(doc.key, `Gargish Document - ${doc.name}`, 1)), // 1150933 to 1150942
  ],
  rewards: [{ item: 'chronicle of the gargoyle queen i', name: 1150914 }], // Chronicle of the Gargoyle Queen Vol. I
  since: 'hs',
});
mlQuester('queen zhah', { quests: [ATHENAEUM], since: 'hs', callouts: [1150932] });

// The components' own quests, from those who have them.

mlQuest({
  key: KEYS.game,
  title: 1151144, // Catch Me If You Can!
  description: 1151145,
  refuse: 1151146,
  uncomplete: 1151147,
  complete: 1151148,
  objectives: [{ kind: 'simple', description: 1151213, amount: HITS_TO_WIN }], // Hit the Dream Serpent 6 times before the time is up.
  rewards: [{ item: 'dream serpent scales', name: 1151167 }], // Dream Serpent Scales
  canOffer: (who) => holds(who, KEYS.scales) && !carries(who, 'dream serpent scales'),
  onAccept: (who) =>
    void (who.give('dream serpent charm', 1) ?? who.drop('dream serpent charm', 1)),
  onRewarded: (who) => {
    dropCharm(who);
    claim(who, 'dream serpent scales');
    who.tellCliloc(1151326); // You have obtained a spell component! Don't forget to return to the Queen's Advisor for the next quest.
  },
  onResigned: (who) => dropCharm(who),
  since: 'hs',
});

mlQuest({
  key: KEYS.lifestealers,
  title: 1151155, // Filthy Lifestealers!
  description: 1151154,
  refuse: 1151156,
  uncomplete: 1151157,
  complete: 1151158,
  objectives: [slay('Life Stealers', 10, ['lifestealer'])],
  rewards: [{ item: 'soulbinders tears', name: 1151170 }], // Soulbinder's Tears
  canOffer: (who) => holds(who, KEYS.tears) && !carries(who, 'soulbinders tears'),
  onRewarded: (who) => {
    claim(who, 'soulbinders tears');
    who.tellCliloc(1151326);
  },
  since: 'hs',
});

/** Queen Oakwhisper's questions, each with its right answer and the wrong ones shown beside it. */
mlQuest({
  key: KEYS.nature,
  title: 1151149, // Knowledge of Nature
  description: 1151150,
  refuse: 1151151,
  complete: 1151153,
  failed: 1151152, // It would appear that you need to improve your knowledge of nature, mortal.
  objectives: [
    {
      kind: 'questions',
      amount: 5,
      description: 1151417, // Focusing yourself, you prepare to show your knowledge about the natural world.
      questions: [
        { question: 1151329, answers: [1151330], wrong: [1151331, 1151332] },
        { question: 1151333, answers: [1151337], wrong: [1151334, 1151335, 1151336] },
        { question: 1151338, answers: [1151341], wrong: [1151339, 1151340, 1151342] },
        { question: 1151343, answers: [1151347], wrong: [1151344, 1151345, 1151346] },
        { question: 1151348, answers: [1151349], wrong: [1151350, 1151351, 1151352] },
        { question: 1151353, answers: [1151356], wrong: [1151354, 1151357, 1151358] },
        { question: 1151359, answers: [1151362], wrong: [1151360, 1151361, 1151363] },
        { question: 1151364, answers: [1151360], wrong: [1151365, 1151361, 1151363] },
        { question: 1151366, answers: [1151369], wrong: [1151367, 1151368, 1151370] },
        { question: 1151371, answers: [1151372], wrong: [1151373] },
        { question: 1151374, answers: [1151375], wrong: [1151376, 1151377, 1151378] },
        { question: 1151379, answers: [1151382], wrong: [1151380, 1151381, 1151383] },
      ],
    },
  ],
  rewards: [{ item: 'hair of a dryad queen', name: 1151168 }], // Hair of a Dryad Queen
  canOffer: (who) => holds(who, KEYS.hair) && !carries(who, 'hair of a dryad queen'),
  onAccept: (who) => ml(who)?.ask(who, KEYS.nature),
  // One who left the game with a question unanswered is asked it again by the Dryad Queen.
  onInProgress: (who) => ml(who)?.ask(who, KEYS.nature),
  onRewarded: (who) => {
    claim(who, 'hair of a dryad queen');
    who.tellCliloc(1151414); // Hair of a Dryad Queen has been placed in your backpack.
    who.tellCliloc(1151421); // You've obtained a spell component! Don't forget to return to the Guard Captain.
  },
  since: 'hs',
});

mlQuester('prugyilonus', { quests: [KEYS.scales], autoSpeakRange: -1 });
mlQuester('linzrom', { quests: [KEYS.hair], autoSpeakRange: -1 });
mlQuester('bexil', {
  quests: [KEYS.game],
  autoSpeakRange: -1,
  nothing: (who) => (carries(who, 'dream serpent scales') ? 1151355 : 1080107), // You may not obtain more than one of this item. / I'm sorry, I have nothing for you at this time.
});
mlQuester('grubbix', { quests: [KEYS.lifestealers], autoSpeakRange: -1 });
mlQuester('oakwhisper', { quests: [KEYS.nature], autoSpeakRange: -1 });

function dropCharm(who: Being): void {
  const look = (inside: Thing): void => {
    for (const thing of inside.contents()) {
      if (thing.kind === 'dream serpent charm') thing.remove();
      else look(thing);
    }
  };
  if (who.pack) look(who.pack);
}

// ---- who gives them ----------------------------------------------------------------

const givers = [
  creature(
    'prugyilonus',
    look({
      name: 'Prugyilonus',
      title: 'the Advisor to the Queen',
      race: 'gargoyle',
      hue: 34547,
      hair: ['random', 'hair'],
      stands: true,
      since: 'hs',
      wears: [[0x4002, 22, 1345]], // gargish fancy robe
    }),
  ),
  creature(
    'linzrom',
    look({
      name: 'Linzrom',
      title: 'the Guard Captain',
      race: 'gargoyle',
      hue: 'skin',
      hair: ['random', 'hair'],
      stands: true,
      since: 'hs',
      wears: [
        [0x030a, 13, 0], // gargish plate chest
        [0x030c, 24, 0], // gargish plate kilt
        [0x0308, 19, 0], // gargish plate arms
      ],
    }),
  ),
  creature(
    'bexil',
    look({
      name: 'Bexil',
      title: 'the Dream Serpent',
      body: 0xce,
      hue: 2069,
      stands: true,
      since: 'hs',
    }),
  ),
  creature(
    'grubbix',
    look({
      name: 'Grubbix',
      title: 'the Soulbinder',
      body: 0x100,
      hue: 2076,
      stands: true,
      since: 'hs',
    }),
  ),
  creature(
    'oakwhisper',
    look({
      name: 'Oakwhisper',
      title: 'the Dryad Queen',
      body: 266,
      female: true,
      stands: true,
      since: 'hs',
    }),
  ),
];

/** Bexil at play: struck, never harmed; the blows of one at his game counted, and off he darts. */
const playmate = creature('bexil at play', {
  name: 'the Dream Serpent',
  givenNames: ['Bexil'],
  bodies: [0xce],
  hue: 1976,
  hits: [1_000_000, 1_000_000],
  damage: [0, 0],
  str: 100,
  dex: 100,
  int: 25,
  wrestling: 0,
  aggroRange: 0,
  notoriety: 'innocent',
  // Blue, but there to be struck: under Ter Mur's rules too, and no crime.
  initialInnocent: true,
  since: 'hs',
  onHurt(self: Creature, by: Being | undefined, amount: number) {
    self.heal(amount);
    if (by) self.engine.service<TheRitual>('the-ritual')?.struck(self, by);
  },
});

// ---- the things ------------------------------------------------------------------------

/** A component: a day's life, destroyed when dropped, and its name. */
const component = (kind: string, graphic: number, hue: number, cliloc: number) =>
  item(kind, {
    graphic,
    hue,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', cliloc);
      thing.set('ritualUntil', Date.now() + DAY * 1000);
    },
    onLook: () => ({ cliloc }),
    onDrop: (thing, by) => {
      thing.remove();
      by.tellCliloc(500461); // You destroy the item.
    },
    tooltip: (thing) => [
      { cliloc: 1075269 }, // Destroyed when dropped
      ...lifespan(thing),
    ],
  });
const lifespan = (thing: Thing): { cliloc: number; args: string }[] => {
  const until = thing.data['ritualUntil'];
  return typeof until === 'number'
    ? [{ cliloc: 1072517, args: String(Math.max(0, Math.round((until - Date.now()) / 1000))) }] // Lifespan: ~1_val~ seconds
    : [];
};

/** What a book shows: its title (the client's words), its author, and its pages of the client's words. */
interface BookView {
  title: number;
  /** Nobody's, for a note. */
  author: string;
  /** Each page: the client's words by number, or words of its own. */
  contents: readonly (number | string)[];
}

/**
 * A book of the client's own words, a page each, two to a spread, as Ter
 * Mur's gargish documents are: the title page first, each spread with its
 * corners turning to the spread before and after.
 */
function bookWindow(view: BookView): Sheet<never> {
  const slots: (CanvasPart[] | number | string)[] = [
    [
      { x: 40, y: 60, cliloc: view.title, width: 140, height: 48 },
      ...(view.author
        ? [
            { x: 40, y: 130, words: 'by', width: 200, height: 16 },
            { x: 40, y: 155, words: view.author, width: 140, height: 16 },
          ]
        : []),
    ],
    ...view.contents,
  ];
  const spreads = Math.ceil(slots.length / 2);
  const sheet = new Sheet<never>({
    kind: BOOK_WINDOW,
    width: 400,
    height: 250,
    frame: 0,
    at: [50, 50],
  }).picture(0, 0, 500);
  for (let spread = 0; spread < spreads; spread++) {
    sheet.page(spread + 1);
    if (spread > 0) sheet.turn(0, 0, spread, [501, 501]);
    if (spread < spreads - 1) sheet.turn(356, 0, spread + 2, [502, 502]);
    for (const [side, x] of [
      [0, 40],
      [1, 230],
    ] as const) {
      const slot = slots[spread * 2 + side];
      if (slot === undefined) continue;
      if (typeof slot === 'number') sheet.cliloc(x, 30, 140, 175, slot);
      else if (typeof slot === 'string')
        sheet.html(x, 30, 140, 175, `<BASEFONT COLOR=#000008>${slot}</BASEFONT>`, { scroll: true });
      else sheet.add(...slot);
    }
  }
  return sheet;
}

/** A book read, where it can be reached. */
function readBook(
  by: Being,
  book: Thing,
  title: number,
  author: string,
  contents: readonly (number | string)[],
): void {
  const at = book.holder ?? (book.spot ? { ...book.spot, map: book.map ?? by.map } : undefined);
  if (!at || (!book.holder?.is(by) && by.distanceTo(at) > 2)) return by.tellCliloc(1019045); // I can't reach that.
  by.sound(0x55);
  bookWindow({ title, author, contents }).showThen(by, () => undefined);
}

/** The Crystal Lotus's pedestal: the Color Guard explained, OK to begin a round and CANCEL. */
const colorGuardOffer = () =>
  classicConfirm({
    kind: COLOR_GUARD_WINDOW,
    width: 420,
    height: 300,
    parts: [
      { x: 0, y: 0, panel: [420, 300], art: 9270 },
      { x: 20, y: 15, cliloc: 1151159, width: 380, height: 20, color: 0x7fff }, // Color Guard
      { x: 20, y: 40, cliloc: 1151160, width: 380, height: 200, scroll: true, color: 0x7fff },
      { x: 20, y: 255, agree: true, art: [0xfa5, 0xfa7] },
      { x: 55, y: 257, cliloc: 1006044, width: 100, height: 20, color: 0x7fff }, // OK
      { x: 300, y: 255, agree: false, art: [0xfb1, 0xfb2] },
      { x: 335, y: 257, cliloc: 1060051, width: 100, height: 20, color: 0x7fff }, // CANCEL
    ],
  });

/** The Pristine Crystal Lotus given: the Color Guard's last words. */
const lotusWon = () =>
  reader({
    kind: LOTUS_WINDOW,
    width: 420,
    height: 300,
    panel: { art: 9270 },
    title: { x: 20, y: 15, cliloc: 1151159, width: 380, height: 20, color: 0x7fff }, // Color Guard
    body: { x: 20, y: 40, cliloc: 1151163, width: 380, height: 240, scroll: true, color: 0x7fff },
  });

previews(
  'ritual book',
  {
    'the first': () =>
      bookWindow({ title: 1151164, author: 'Queen Zhah', contents: lines(1150976, 1151017) }),
    'a short one': () =>
      bookWindow({ title: 1151165, author: 'Queen Zhah', contents: [1151018, 1151019] }),
  },
  {
    description: "The Ritual: one of Queen Zhah's books, read a spread at a time.",
    file: import.meta.url,
  },
);
previews(
  'color guard',
  {
    offer: {
      draw: colorGuardOffer,
      leads: { true: { window: 'color guard', preview: 'won' } },
    },
    won: lotusWon,
  },
  {
    description:
      "The Ritual: the Crystal Lotus's pedestal offering a round of the Color Guard, and the lotus won.",
    file: import.meta.url,
  },
);

const lines = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const things = [
  component('dream serpent scales', 0x1f13, 2069, 1151167),
  component('soulbinders tears', 0x0e2a, 2076, 1151170),
  component('pristine crystal lotus', 0x283b, 1152, 1151169),
  component('hair of a dryad queen', 0x0df8, 0, 1151168),
  component('night terror heart', 0x1cee, 0, 1151171),
  item('dream serpent charm', {
    graphic: 6463,
    hue: 91,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1151187);
      thing.set('ritualUntil', Date.now() + DAY * 1000);
    },
    onLook: () => ({ cliloc: 1151187 }), // Dream Serpent Charm
    onUse: (thing, by) => by.engine.service<TheRitual>('the-ritual')?.useCharm(thing, by),
    tooltip: (thing) => lifespan(thing),
  }),
  ...DOCUMENTS.map((doc) =>
    item(doc.key, {
      graphic: doc.author !== undefined ? 0x0ff2 : 0x14ed, // a book, or a note
      ...(doc.hue !== undefined ? { hue: doc.hue } : {}),
      since: 'hs',
      onCreate: (thing) => thing.set('cliloc', doc.title),
      onLook: () => ({ cliloc: 1150928, args: `#${doc.title}` }), // Gargish Document - ~1_NAME~
      onUse: (thing, by) => readBook(by, thing, doc.title, doc.author ?? '', doc.contents),
    }),
  ),
  item('chronicle of the gargoyle queen i', {
    graphic: 0x0ff2,
    hue: 567,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1150914);
      if (thing.data['charges'] === undefined) thing.set('charges', CHRONICLE_CHARGES);
    },
    onLook: () => ({ cliloc: 1150928, args: '#1150914' }), // Gargish Document - Chronicle of the Gargoyle Queen Vol. I
    onUse: (thing, by) =>
      readBook(by, thing, 1150914, 'Queen Zhah', [1150901, ...pages(1150943, 1150975)]),
    tooltip: (thing) => [
      { cliloc: 1153098, args: String(Number(thing.data['charges'] ?? CHRONICLE_CHARGES)) }, // Charges: ~1_VAL~
    ],
  }),
  item('chronicle of the gargoyle queen ii', {
    graphic: 0x0ff2,
    hue: 573,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151164),
    onLook: () => ({ cliloc: 1150928, args: '#1151164' }), // Gargish Document - Chronicle of the Gargoyle Queen Vol. II
    onUse: (thing, by) => readBook(by, thing, 1151164, 'Queen Zhah', lines(1150976, 1151017)),
  }),
  item('chronicle of the gargoyle queen iii', {
    graphic: 0x0ff2,
    hue: 573,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151165),
    onLook: () => ({ cliloc: 1150928, args: '#1151165' }),
    onUse: (thing, by) => readBook(by, thing, 1151165, 'Queen Zhah', lines(1151018, 1151061)),
  }),
  item('ter mur snowglobe', {
    graphic: 0x0e2f,
    hue: 2599,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151172),
    onLook: () => ({ cliloc: 1151172 }), // Ter Mur Snowglobe
  }),
  item('lotus puzzle tile', {
    graphic: 0x0519,
    since: 'hs',
    onStep: (tile, who) => who.engine.service<TheRitual>('the-ritual')?.tile(tile, who),
    onUse: (tile, by) => by.engine.service<TheRitual>('the-ritual')?.tile(tile, by, true),
  }),
  item('ritual teleporter', {
    graphic: 0x1bc3,
    since: 'hs',
    onStep: (pad, who) => {
      const to = pad.data['to'] as Required<Spot> | undefined;
      if (to && who.isPlayer && !ladenForTrade(who)) who.engine.teleport(who, to);
    },
  }),
  item('mysterious standard', {
    name: 'a mysterious standard',
    graphic: 0x159e,
    hue: 22,
    since: 'hs',
    onUse: (standard, by) =>
      by.engine.service<TheRitual>('the-ritual')?.followStandard(standard, by),
  }),
];

// ---- the system --------------------------------------------------------------------------

export interface TheRitual {
  status(): {
    placed: boolean;
    tiles: number;
    givers: Record<'prugyilonus' | 'linzrom' | 'bexil' | 'grubbix' | 'oakwhisper', boolean>;
    nightTerrors: number;
    players: { serial: number; name: string; patterns: number; playing: boolean }[];
  };
  /** Raises the lotus puzzle's tiles and pedestal, its teleporters and Bexil's blockers; how many things. */
  place(): number;
  remove(): number;
  /** Puts Queen Oakwhisper at a spot. */
  placeOakwhisper(at: Required<Spot>): boolean;
  useCharm(charm: Thing, by: Being): void;
  struck(bexil: Creature, by: Being): void;
  tile(tile: Thing, who: Being, touched?: boolean): void;
  /** A body cut open with a blade: true if it was a Night Terror's and gave one at the quest its heart. */
  carve(by: Being, body: Thing): boolean;
  /** The standard on Fire Island used: one looking for the Dryad Queen's hair is taken to her bower. */
  followStandard(standard: Thing, by: Being): void;
  spawnPoints(): readonly unknown[];
}

const ritual = system(
  'the-ritual',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    command,
    forbid,
    onSpeech,
    onDeath,
    onLogin,
    onLogout,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const terMurOpen = (): boolean => engine.maps().some((map) => map.id === TER_MUR && map.open);
    const at = (spot: { x: number; y: number; z: number }): Required<Spot> => ({
      map: TER_MUR,
      ...spot,
    });

    // ---- Bexil's game -----------------------------------------------------------

    /** Who is at Bexil's playground, until when (game seconds), and their blows. */
    const playing = new Map<number, { until: number; hits: number }>();
    const charmRest = new Map<number, number>();

    function useCharm(charm: Thing, by: Being): void {
      if (!hs() || !by.isPlayer) return;
      const rest = (charmRest.get(charm.serial) ?? 0) - engine.now();
      if (rest > 0)
        return by.tellCliloc(1072529, undefined, { args: `${Math.ceil(rest)}\tseconds` }); // You must wait ~1_COUNT~ ~2_TIMEUNITS~ to use this again.
      if (!holds(by, KEYS.game) || playing.has(by.serial)) return;
      // The game won is won: the scales are Bexil's to give now.
      if (
        quests()
          ?.held(by)
          .some((q) => q.key === KEYS.game && q.completed)
      )
        return;
      if (!inside({ map: by.map, x: by.x, y: by.y }, CIRCLE)) return;
      if (!engine.teleport(by, at(PLAYGROUND))) return;
      by.effect(0x373a, { speed: 10, duration: 15 });
      const until = engine.now() + WARP_SECONDS;
      playing.set(by.serial, { until, hits: 0 });
      quests()?.progress(by, KEYS.game, 0, 0);
      after(WARP_SECONDS, () => {
        const game = playing.get(by.serial);
        if (game?.until === until) sendBack(by.serial, charm.serial, false);
      });
    }

    /** Back to Bexil's circle: the game won, or the time run out (the blows forgotten); the charm rests a minute. */
    function sendBack(serial: number, charm: number | undefined, won: boolean): void {
      playing.delete(serial);
      const who = shard.being(serial);
      if (charm !== undefined) charmRest.set(charm, engine.now() + CHARM_REST);
      if (!who) return;
      engine.teleport(who, at(BEXIL));
      who.effect(0x373a, { speed: 10, duration: 15 });
      if (!won) quests()?.progress(who, KEYS.game, 0, 0);
    }

    function struck(bexil: Creature, by: Being): void {
      const who = by.isPlayer ? by : by.master?.isPlayer ? by.master : undefined;
      const game = who ? playing.get(who.serial) : undefined;
      if (who && game && holds(who, KEYS.game)) {
        game.hits++;
        quests()?.progress(who, KEYS.game, 0, game.hits);
        if (game.hits >= HITS_TO_WIN) {
          const charm = (who.pack?.contents() ?? []).find(
            (one) => one.kind === 'dream serpent charm',
          );
          sendBack(who.serial, charm?.serial, true);
        }
      }
      // He darts off, every second or three, somewhere within ten tiles of his ground.
      if (!bexil.ready('dart', between(1, 3))) return;
      for (let tries = 0; tries < 10; tries++) {
        const x = bexil.x + between(-10, 10),
          y = bexil.y + between(-10, 10);
        if (!inside({ map: TER_MUR, x, y }, PLAYGROUND_AREA)) continue;
        const z = engine.standableZ({ map: TER_MUR, x, y });
        if (z === undefined) continue;
        bexil.effect(0x3728, { speed: 10, duration: 10 });
        engine.teleport(bexil, { map: TER_MUR, x, y, z });
        bexil.effect(0x3728, { speed: 10, duration: 10 });
        return;
      }
    }

    // No magic takes anyone out of the playground.
    forbid('cast', (caster, spell) =>
      inside({ map: caster.map, x: caster.x, y: caster.y }, PLAYGROUND_AREA) &&
      /^(recall|gate travel|sacred journey|mark)$/i.test(spell)
        ? 'You cannot travel from here.'
        : undefined,
    );

    // ---- the Crystal Lotus ----------------------------------------------------------

    /** Each player's round at the tiles: the order shown, how many entered, and whether it is still being shown. */
    const rounds = new Map<number, { order: number[]; entered: number; showing: boolean }>();
    const patternsOf = (who: Being): number => Number(who.saved['ritualPatterns'] ?? 0);
    const tiles = (): Thing[] =>
      (store.get<number[]>('tiles') ?? [])
        .map((serial) => shard.thing(serial))
        .filter((thing): thing is Thing => thing?.exists === true);

    // A round is over for one who leaves the game.
    onLogout((who) => void rounds.delete(who.serial));

    function offerRound(who: Being): void {
      colorGuardOffer().showThen(who, (answer) => {
        if (answer?.pressed !== true) return who.tellCliloc(1151161); // You step away from the pedestal, and the barrier shines brightly, as if mocking and daring you to accept its challenge.
        if (!holds(who, KEYS.lotus) || rounds.get(who.serial)?.showing) return;
        beginRound(who);
      });
    }

    function beginRound(who: Being): void {
      const all = tiles();
      if (all.length === 0) return;
      // Never one tile twice running: its two flashes would be seen as one, and nobody could tell.
      let last = -1;
      const order = Array.from({ length: between(4, 7) }, () => {
        const others = last < 0 || all.length === 1 ? all.length : all.length - 1;
        const drawn = random(others);
        last = others < all.length && drawn >= last ? drawn + 1 : drawn;
        return all[last]!.serial;
      });
      const round = { order, entered: 0, showing: true };
      rounds.set(who.serial, round);
      order.forEach((serial, i) => {
        after(i * FLASH, () => {
          const tile = shard.thing(serial);
          if (!tile) return;
          const hue = Number(tile.data['tileHue'] ?? tile.hue);
          tile.setHue(WHITE);
          after(FLASH, () => tile.exists && tile.setHue(hue));
        });
      });
      after(order.length * FLASH, () => {
        if (rounds.get(who.serial) !== round) return;
        round.showing = false;
        shard.being(who.serial)?.tellCliloc(1151328); // You may now enter your pattern.
      });
    }

    function tile(tileThing: Thing, who: Being, touched = false): void {
      if (!hs() || !who.isPlayer) return;
      if (touched) {
        const spot = tileThing.spot;
        if (!spot || who.distanceTo(spot) > 3) return who.tellCliloc(1019045); // I can't reach that.
      }
      const round = rounds.get(who.serial);
      if (!round || !holds(who, KEYS.lotus)) return;
      if (round.showing) return who.tellCliloc(1151327); // You may not enter an answer until the pattern is complete.
      if (round.order[round.entered] !== tileThing.serial) {
        rounds.delete(who.serial);
        return who.tellCliloc(1151162); // As you step on the tile, the barrier around the pedestal pulses brightly for a moment and all of the tiles around you go dark...
      }
      round.entered++;
      if (round.entered < round.order.length) return;
      rounds.delete(who.serial);
      const done = Math.min(PATTERNS, patternsOf(who) + 1);
      who.save('ritualPatterns', done);
      who.tellCliloc(1151304); // You matched that pattern correctly.
      who.tellCliloc([1151409, 1151410, 1151411, 1151412, 1151306][done - 1]!);
    }

    onSpeech((speaker, text) => {
      if (!hs() || !speaker.isPlayer || speaker.dead) return;
      if (!inside({ map: speaker.map, x: speaker.x, y: speaker.y }, LOTUS_AREA)) return;
      const said = text.trim().toLowerCase().replace(/[.!]$/, '');
      if (said === 'i seek the lotus') {
        if (!holds(speaker, KEYS.lotus)) return speaker.tellCliloc(1151301); // You marvel at the flashing tiles.
        // Solved, and no lotus in the pack (none yet, or the one given lost or crumbled): one is to be had.
        if (patternsOf(speaker) >= PATTERNS) {
          if (carries(speaker, 'pristine crystal lotus')) return speaker.tellCliloc(1151300); // Complete the puzzle to obtain a Pristine Crystal Lotus.
          return speaker.tellCliloc(1151306); // You may now retrieve a Pristine Crystal Lotus.
        }
        speaker.tellCliloc(1151300); // Complete the puzzle to obtain a Pristine Crystal Lotus.
        return offerRound(speaker);
      }
      if (said === 'give me the lotus' && holds(speaker, KEYS.lotus)) {
        if (patternsOf(speaker) < PATTERNS) return speaker.tellCliloc(1151303); // You have not completed the puzzle.
        // One at a time: another only for one who has lost theirs (it crumbles in a day, and when dropped).
        if (carries(speaker, 'pristine crystal lotus')) return;
        const lotus =
          speaker.give('pristine crystal lotus', 1) ?? speaker.drop('pristine crystal lotus', 1);
        if (!lotus) return;
        speaker.save('ritualLotus', true);
        quests()?.claim(speaker, lotus);
        speaker.tellCliloc(1151302); // A Pristine Crystal Lotus has been placed in your backpack.
        lotusWon().showThen(speaker, () => undefined);
        speaker.tellCliloc(1151326); // You have obtained a spell component! Don't forget to return to the Queen's Advisor for the next quest.
      }
    });

    // ---- the Night Terror's heart ----------------------------------------------------

    function carve(by: Being, body: Thing): boolean {
      if (!hs() || body.data['nightTerror'] !== true) return false;
      if (!holds(by, KEYS.heart) || carries(by, 'night terror heart')) return false;
      const heart = by.give('night terror heart', 1);
      if (!heart) return false;
      body.set('nightTerror', undefined);
      quests()?.claim(by, heart);
      by.sound(0x57);
      by.tellCliloc(1151422); // You have found a spell component! Be sure to return to the Guard Captain!
      return true;
    }

    // ---- components last a day ---------------------------------------------------------

    const LASTING = new Set([
      'dream serpent scales',
      'soulbinders tears',
      'pristine crystal lotus',
      'hair of a dryad queen',
      'night terror heart',
      'dream serpent charm',
    ]);
    every(60, () => {
      const now = Date.now();
      for (const who of shard.players()) {
        const look = (inside: Thing): void => {
          for (const thing of inside.contents()) {
            if (thing.kind && LASTING.has(thing.kind)) {
              const until = thing.data['ritualUntil'];
              if (typeof until === 'number' && until <= now) thing.remove();
            } else look(thing);
          }
        };
        if (who.pack) look(who.pack);
      }
    });
    // Nobody is left in the playground, which has no way out of its own: one who dies at the game is
    // sent back as the time run out would send them, and one found there coming into the game
    // (having left it at play, or the server having stopped) is too.
    onDeath((victim) => {
      if (victim.isPlayer && playing.has(victim.serial)) sendBack(victim.serial, undefined, false);
    });

    // ---- the Athenaeum Isle's documents ----

    // One Minion of Scelestus in two carries one of the ten documents.
    onDeath((victim) => {
      if (!hs() || victim.isPlayer || victim.kind !== MINION) return;
      if (victim.summoned || victim.noKillAwards || Math.random() >= 0.5) return;
      const doc = DOCUMENTS[Math.floor(Math.random() * DOCUMENTS.length)]!.key;
      const spot = { map: victim.map, x: victim.x, y: victim.y, z: victim.z };
      // Into its body, once that lies there; on the ground where it left none.
      after(0, () => {
        const corpse = shard
          .thingsAt(spot)
          .filter((thing) => thing.graphic === 0x2006)
          .at(-1);
        if (!corpse?.add(doc)) shard.create(doc, spot);
      });
    });
    onLogin((who) => {
      if (!hs() || who.isStaff || playing.has(who.serial)) return;
      if (inside({ map: who.map, x: who.x, y: who.y }, PLAYGROUND_AREA))
        sendBack(who.serial, undefined, false);
    });

    // ---- what stands, for staff ----------------------------------------------------------

    /** The way to the Dryad Queen's bower and back: the standard on Fire Island, and the pad out of the bower. */
    function placeBower(): number {
      const trammel = engine.maps().some((map) => map.id === TRAMMEL && map.open);
      if (!hs() || !terMurOpen() || !trammel || store.get('bower')) return 0;
      const made: number[] = [];
      const stand = (what: string | number, spot: Required<Spot>): Thing | undefined => {
        const one = shard.create(what, spot);
        if (!one) return undefined;
        one.place(spot);
        one.setFixed(true);
        made.push(one.serial);
        return one;
      };
      stand('mysterious standard', STANDARD);
      const pad = stand('ritual teleporter', at(BOWER));
      pad?.setHidden(true);
      pad?.set('to', BOWER_LEAVES);
      stand(0x375a, at(BOWER));
      store.set('bower', made);
      return made.length;
    }

    function followStandard(standard: Thing, by: Being): void {
      if (!hs() || !by.isPlayer || by.dead) return;
      const spot = standard.spot;
      if (!spot || standard.map !== by.map || by.distanceTo(spot) > 2)
        return by.tellCliloc(1019045); // I can't reach that.
      if (holds(by, KEYS.hair) && !ladenForTrade(by)) engine.teleport(by, at(BOWER));
    }

    function place(): number {
      const bower = placeBower();
      if (!hs() || !terMurOpen() || store.get('placed')) return bower;
      const made: number[] = [];
      const tileSerials: number[] = [];
      for (const [hue, x, y] of TILES) {
        const spot = at({ x, y, z: TILE_Z });
        const one = shard.create('lotus puzzle tile', spot);
        if (!one) continue;
        one.place(spot);
        one.setFixed(true);
        one.setHue(hue);
        one.set('tileHue', hue);
        made.push(one.serial);
        tileSerials.push(one.serial);
      }
      const lotus = shard.create(0x283b, at(LOTUS));
      if (lotus) {
        lotus.place(at(LOTUS));
        lotus.setFixed(true);
        lotus.setHue(1152);
        lotus.rename('Pristine Crystal Lotus');
        made.push(lotus.serial);
      }
      for (const [from, to] of GATES) {
        const pad = shard.create('ritual teleporter', at(from));
        if (pad) {
          pad.place(at(from));
          pad.setFixed(true);
          pad.setHidden(true);
          pad.set('to', at(to));
          made.push(pad.serial);
        }
        const sparkle = shard.create(0x373a, at(from));
        if (sparkle) {
          sparkle.place(at(from));
          sparkle.setFixed(true);
          made.push(sparkle.serial);
        }
      }
      // Bexil's playground is shut off along its north.
      for (let x = 390; x < 408; x++) {
        const z = engine.standableZ({ map: TER_MUR, x, y: 3360 }) ?? 38;
        const blocker = shard.create(0x21a4, { map: TER_MUR, x, y: 3360, z });
        if (!blocker) continue;
        blocker.place({ map: TER_MUR, x, y: 3360, z });
        blocker.setFixed(true);
        blocker.setHidden(true);
        made.push(blocker.serial);
      }
      store.set('placed', made);
      store.set('tiles', tileSerials);
      return made.length + bower;
    }

    function remove(): number {
      let taken = 0;
      for (const serial of [
        ...(store.get<number[]>('placed') ?? []),
        ...(store.get<number[]>('bower') ?? []),
      ]) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      store.delete('placed');
      store.delete('bower');
      store.delete('tiles');
      rounds.clear();
      return taken;
    }
    // A world whose Ritual was placed before the bower had its way in has it raised as the server starts.
    after(0, () => {
      if (store.get('placed')) placeBower();
    });

    function placeOakwhisper(spot: Required<Spot>): boolean {
      if (!hs()) return false;
      // One staff placed before: not her whom the world's spawns keep in her bower.
      for (const one of shard.everyone())
        if (one.kind === 'oakwhisper' && (one as Creature).spawner === undefined)
          engine.remove(one);
      return engine.makeCreature('oakwhisper', spot, 0) !== undefined;
    }

    /** The givers where they stand, Bexil at play, and the Night Terrors of Atoll Bend: for the world's spawns. */
    function spawnPoints(): readonly unknown[] {
      if (!hs()) return [];
      const point = (
        id: string,
        name: string,
        kind: string,
        spot: { x: number; y: number; z: number },
        max = 1,
        range = 0,
      ) => ({
        id: `the-ritual-${id}`,
        name,
        map: TER_MUR,
        ...spot,
        range,
        max,
        minDelay: max > 1 ? 300 : 5,
        maxDelay: max > 1 ? 600 : 10,
        entries: [{ kind, max }],
        since: 'hs' as const,
      });
      const atoll = {
        ...ATOLL_BEND,
        z: (terMurOpen() ? engine.standableZ({ map: TER_MUR, ...ATOLL_BEND }) : undefined) ?? 0,
      };
      return [
        point(
          'prugyilonus',
          'Prugyilonus, the Advisor to the Queen (the Ritual)',
          'prugyilonus',
          PRUGYILONUS,
        ),
        point('linzrom', 'Linzrom, the Guard Captain (the Ritual)', 'linzrom', LINZROM),
        point('bexil', 'Bexil the Dream Serpent (the Ritual)', 'bexil', BEXIL),
        point(
          'bexil-at-play',
          "Bexil at his playground (the Ritual's game)",
          'bexil at play',
          PLAYGROUND,
        ),
        point('grubbix', 'Grubbix the Soulbinder (the Ritual)', 'grubbix', GRUBBIX),
        point('oakwhisper', 'Queen Oakwhisper in her bower (the Ritual)', 'oakwhisper', OAKWHISPER),
        point(
          'night-terrors',
          'The Night Terrors of Atoll Bend (the Ritual)',
          'night terror',
          atoll,
          3,
          12,
        ),
      ];
    }

    function status(): ReturnType<TheRitual['status']> {
      const kinds = ['prugyilonus', 'linzrom', 'bexil', 'grubbix', 'oakwhisper'] as const;
      // Only the creatures of the kinds asked after are looked at, not everyone in the world.
      const wanted: ReadonlySet<string> = new Set(kinds);
      const standing = new Set(
        engine
          .creaturesOfKind((kind) => wanted.has(kind))
          .filter((one) => !one.dead)
          .map((one) => one.kind),
      );
      return {
        placed: store.get('placed') !== undefined,
        tiles: tiles().length,
        givers: Object.fromEntries(kinds.map((kind) => [kind, standing.has(kind)])) as Record<
          (typeof kinds)[number],
          boolean
        >,
        nightTerrors: engine
          .creaturesOfKind((kind) => kind.replace(/ /g, '') === 'nightterror')
          .filter((one) => !one.dead && inside(one, [1027, 3311, 197, 203])).length,
        players: shard
          .players()
          .filter((who) => patternsOf(who) > 0 || playing.has(who.serial))
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            patterns: patternsOf(who),
            playing: playing.has(who.serial),
          })),
      };
    }

    command('ritual', {
      access: 'gm',
      usage: 'ritual [place | remove | oakwhisper]',
      help: "says how the Ritual's places stand; with place raises the lotus puzzle, its teleporters, the way to the Dryad Queen's bower and Bexil's blockers, remove takes them away, oakwhisper puts Queen Oakwhisper at your feet",
      run(by, args) {
        if (!hs()) return by.tell('The Ritual is from High Seas on.');
        if (args[0] === 'place') return by.tell(`Placed ${place()} of the Ritual's things.`);
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} of the Ritual's things.`);
        if (args[0] === 'oakwhisper')
          return by.tell(
            placeOakwhisper({ map: by.map, x: by.x, y: by.y, z: by.z })
              ? 'Queen Oakwhisper stands at your feet.'
              : 'She could not be placed here.',
          );
        const s = status();
        by.tell(
          `The Ritual: ${s.placed ? `the lotus puzzle stands (${s.tiles} tiles)` : 'the lotus puzzle is not placed'}; ${Object.entries(
            s.givers,
          )
            .map(([kind, stands]) => `${kind} ${stands ? 'stands' : 'is not in the world'}`)
            .join(', ')}; ${s.nightTerrors} Night Terrors at Atoll Bend.`,
        );
      },
    });

    provide('the-ritual', {
      status,
      place,
      remove,
      placeOakwhisper,
      useCharm,
      struck,
      tile,
      carve,
      followStandard,
      spawnPoints,
    } satisfies TheRitual);
  },
  {
    since: 'hs',
    about:
      "The Ritual, from High Seas on: Prugyilonus's and Linzrom's quests for Queen Zhah's ritual, Bexil's game, Grubbix's Lifestealers, the Crystal Lotus's tiles, Queen Oakwhisper's questions and the Night Terror's heart.",
    // No travel from Bexil's playground, in its words, before a trade order's or flight's.
    before: ['city-trades', 'flying'],
  },
);

export default [...givers, playmate, ...things, ritual];
