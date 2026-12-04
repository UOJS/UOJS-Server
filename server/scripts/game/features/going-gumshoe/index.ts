import { creature, item, system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { look } from '../../people/_giver.ts';
import { itemLore, previews, reader, windowKind } from '../../_ui/index.ts';
import { MEN } from '../../people/_people.ts';
import { CACHE_PIECES, partsOf } from '../treasures-of-khaldun/_pieces.ts';
import { GUMSHOE_TITLE } from '../treasures-of-khaldun/_data.ts';
import { chain, mlQuest, mlQuester, type MlQuests } from '../../quests/_ml-quests.ts';
import type { TreasuresOfKhaldun } from '../treasures-of-khaldun/index.ts';
import {
  ALL_CLUES,
  CACHES_AT,
  CRYPTOLOGIST,
  DOOR_FOUND,
  DOOR_FOUND_MINUTES,
  DOOR_HIDDEN,
  DOOR_NOTICE,
  EVIDENCE,
  EVIDENCE_AT,
  FIND_JASPER,
  FOOTPRINTS,
  FOOTPRINT_HUE,
  GRAVE_DIGGER,
  HUMBOLT,
  JASPER,
  LIBRARY,
  LIBRARY_HINT,
  LIBRARY_HINT_SECONDS,
  PAPUA_BODIES,
  PAPUA_BODY_HUE,
  SPEAK_HUMBOLT,
  TRAILS,
  type Clue,
  type Trail,
} from './_data.ts';

/**
 * Going Gumshoe, from Endless Journey: Publish 101 (20 September 2018),
 * the Treasures of Khaldun's way in: "The latest article from the Town
 * Cryer begins the story of this year's Treasures of Halloween!", and "you
 * must complete this quest to progress to Caddellite Crafting". Its reward,
 * the RBG Detective Branch's credential, lets its wearer past the guards of
 * the camp before Khaldun. Four steps, on the Mondain's Legacy quest engine
 * (game/quests/ml-quests.ts), each handed in to Inspector Jasper, once only:
 *
 * 1. **Going Gumshoe** (1158588; the Town Cryer's article offers it, or
 *    Jasper himself in a world without the Town Cryer): find Inspector
 *    Jasper, at the Detective Branch east of Britain's bank. Coming within
 *    three tiles of him does it ("You've found Chief Inspector Jasper!",
 *    1158616).
 * 2. He gives "Introductory Detective Work: A Gumshoe's Guide" (1158598, by
 *    K. Jasper, Chief Inspector) and sends one to the cemetery (1158592).
 *    The Grave Digger there has his say (1158606, 1158570). Forensic
 *    Evaluation on a damaged headstone (1158561) shows its epitaph, a Caesar
 *    cipher of the passcode (1158562; Britain's, Vesper's, Moonglow's and
 *    Yew's: 1158607 to 1158610). By each town's cemetery is a trap door hid in
 *    false pavers: Detecting Hidden finds it (1158556), and from it one passing
 *    within four tiles senses it one time in ten (passive Detecting Hidden's
 *    "Your keen senses detect something hidden in the area...", which does not
 *    find it); Forensic Evaluation, once its headstone is read,
 *    shows its combination lock (1158559, 1158611), for twenty minutes before
 *    it is hidden again. Used within two tiles, it asks the passcode
 *    (1158557): BOREAS (Britain), MORIENS (Vesper), CARTHAX (Moonglow),
 *    TENEBRAE (Yew), and takes one down to a cultists' hidden supply cache;
 *    the wrong word does nothing (1155663). In each cache: a mysterious book
 *    (1158583), identified by Forensic Evaluation (1158612; 1158577) and
 *    copied by Inscription from the skill alone onto a rolled parchment
 *    (1158582, 1158578, its page 1158629 to 1158632; 1158580), and a pile of
 *    dust (1158617). Twelve clues in all; each again "You have already
 *    documented this clue." (1158613). The caches' bottles, deed, rope, maps
 *    and tools tell more to Forensic Evaluation (1158572 to 1158576).
 * 3. Jasper sends one to the Cryptologist at the Lycaeum (1158595), who
 *    needs the cipher text the students hid among its bookcases (1158620,
 *    1158619). Walking the room it is in, one may sense it ("the books in this
 *    library have been recently disturbed", 1158714); Detecting Hidden finds
 *    it (1158713). Told, the Cryptologist begins decrypting (1158621,
 *    1158624).
 * 4. Jasper sends one to the ghost of Sage Humbolt, below the shipwright's
 *    near Papua's dock (1158634); Spirit Speak within three tiles of him lets
 *    one understand him (1158636; "The Prophecy", 1158622). Back to Jasper:
 *    "It all comes together..." (1158626), the official RBG Detective Branch
 *    credential (1158641, blessed, coloured 1176, worn about the neck) and a
 *    deed for the reward title Gumshoe (1158638).
 *
 * Its people and clues stand on Trammel (or on Felucca, for a world without
 * it) from Endless Journey: the reference servers had its people from Time
 * of Legends, against the publish's own date. None of them can be hurt or
 * takes a step. Offered as "going-gumshoe": `status()`, and what the skills
 * ask (`forensics`, `reveal`, `spiritSpeak`, `inscribe`).
 *
 * Left out, for want of a source: the students moving the cipher text about
 * ("Check repeatedly, because the students move it": where to, and how
 * often, nobody says); it stays where it was hidden for each who seeks it.
 */

/** The quests' sound of a step taken. */
const UPDATE = 0x5b6;
const KEYS = ['going gumshoe', 'going gumshoe 2', 'going gumshoe 3', 'going gumshoe 4'] as const;
const KEPT = 'goingGumshoe';
interface Kept {
  headstones?: string[];
  clues?: Clue[];
  /** The bookcase the cipher text is hidden in, for them. */
  bookcase?: readonly [number, number];
  found?: boolean;
}
const kept = (who: Being): Kept => (who.saved[KEPT] as Kept | undefined) ?? {};
const keep = (who: Being, change: Kept): void => who.save(KEPT, { ...kept(who), ...change });

const QUEST = {
  title: 1158588, // Going Gumshoe
  refuse: 1158130, // You decide against accepting the quest.
  doneOnce: true,
  chain: 'going gumshoe',
  since: 'ej' as const,
  acceptSound: 0x2e8, // as the Town Cryer's quests
  rewards: [{ name: 1158615 }], // A unique opportunity with the Detective Branch
  // Given up, the trail is forgotten: taken again, it is begun afresh.
  onResigned: (who: Being): void => who.save(KEPT, undefined),
};
mlQuest({
  ...QUEST,
  key: 'going gumshoe',
  description: 1158589,
  uncomplete: 1158590,
  next: 'going gumshoe 2',
  completeMessage: 1158616, // You've found Chief Inspector Jasper! Speak to him to learn more!
  objectives: [{ kind: 'simple', description: 1158590, amount: 1 }],
});
mlQuest({
  ...QUEST,
  key: 'going gumshoe 2',
  description: 1158592,
  uncomplete: 1158594,
  next: 'going gumshoe 3',
  objectives: [{ kind: 'simple', description: 1158593, amount: ALL_CLUES.length }],
  onAccept(who) {
    keep(who, { headstones: [], clues: [] });
    const book = who.give('gumshoes guide', 1) ?? who.bankBox.add('gumshoes guide', 1);
    void book;
  },
});
mlQuest({
  ...QUEST,
  key: 'going gumshoe 3',
  description: 1158595,
  uncomplete: 1158597,
  next: 'going gumshoe 4',
  objectives: [{ kind: 'simple', description: 1158596, amount: 1 }],
  onAccept(who) {
    keep(who, { bookcase: pickBookcase(who), found: false });
  },
});
mlQuest({
  ...QUEST,
  key: 'going gumshoe 4',
  description: 1158634,
  uncomplete: 1158635,
  complete: 1158626,
  objectives: [{ kind: 'simple', description: 1158635, amount: 1 }],
  rewards: [
    { item: 'rbg detective credential', name: 1158641 },
    { item: 'gumshoe title deed', name: 1155604 },
  ],
  onRewarded(who) {
    who.save(KEPT, undefined);
  },
});
chain('going gumshoe', [...KEYS]);

mlQuester('inspector jasper', {
  quests: ['going gumshoe'],
  // The Town Cryer's article offers the first step; Jasper ends it, and gives the rest.
  takesIn: ['going gumshoe'],
  // Where the world has no Town Cryer, Jasper offers it himself.
  offers: (giver) => (giver.engine.service('town-cryer') ? [] : ['going gumshoe']),
  since: 'ej',
});

/** The bookcases of the Lycaeum's four rooms, from the decoration: one, for one who seeks the cipher text. */
function pickBookcase(who: Being): readonly [number, number] | undefined {
  const spots = who.engine
    .decoration()
    .lists.filter((list) => list.type === 'LibraryBookcase')
    .flatMap((list) => list.spots)
    .filter(([x, y]) =>
      LIBRARY.some(([lx, ly, w, h]) => x >= lx && y >= ly && x < lx + w && y < ly + h),
    );
  const spot = spots[Math.floor(Math.random() * spots.length)];
  return spot ? [spot[0], spot[1]] : undefined;
}

const gumshoe = (by: Being): GoingGumshoe | undefined =>
  by.engine.service<GoingGumshoe>('going-gumshoe');

// ---- its people ------------------------------------------------------------------------------------

const stands = {
  onThink(self: { data: Record<string, unknown> }) {
    self.data['cantWalk'] = true;
  },
};
const jasper = creature('inspector jasper', {
  ...look({
    name: 'Jasper',
    title: 'the Inspector',
    race: 'elf',
    hue: 33770,
    hair: [0x2fcf, 'hair'],
    stands: true,
    since: 'ej',
    wears: [
      [0x1539, 4, 1156], // long pants
      [0x1efd, 5, 0], // fancy shirt
      [0x9985, 20, 1156], // epaulette
      [0x1541, 17, 1175], // body sash
      [0x27a0, 12, 1156], // obi
      [0x170f, 3, 1910], // shoes
    ],
  }),
  ...stands,
});
const graveDigger = creature('khaldun grave digger', {
  ...look({
    name: 'Grave Digger',
    title: 'the Grave Digger',
    hair: [0x203c, 'hair'],
    beard: [0x203e, 'hair'],
    stands: true,
    since: 'ej',
    wears: [
      [0x1ffd, 17, 1634], // surcoat
      [0x1537, 24, 946], // kilt
      [0x1efd, 5, 1411], // fancy shirt
      [0x1711, 3, 2013], // thigh boots
      [0x1086, 14, 0], // gold bracelet
      [0x108a, 8, 0], // gold ring
    ],
  }),
  givenNames: MEN,
  ...stands,
  onUse: (self, by) => gumshoe(by)?.graveDigger(self, by),
});
const cryptologist = creature('lycaeum cryptologist', {
  ...look({
    name: 'Cryptologist',
    title: 'the Cryptologist',
    hair: ['random', 'hair'],
    beard: ['random', 'hair'],
    stands: true,
    since: 'ej',
    wears: [
      [0x279c, 13, 0], // hakama shita
      [0x152e, 4, 1157], // short pants
      [0x27a0, 12, 1157], // obi
      [0x170d, 3, 0], // sandals
    ],
  }),
  givenNames: MEN,
  ...stands,
  onUse: (self, by) => gumshoe(by)?.cryptologist(self, by),
});
const humbolt = creature('sage humbolt', {
  ...look({
    name: 'Sage Humbolt',
    title: 'the Ghost',
    body: 402,
    stands: true,
    since: 'ej',
    wears: [[0x2687, 22, 0]], // death robe
  }),
  ...stands,
});

// ---- its things ------------------------------------------------------------------------------------

const things = [
  item('gumshoes guide', {
    graphic: 4082,
    since: 'ej',
    onLook: () => ({ cliloc: 1158598 }), // Introductory Detective Work: A Gumshoe's Guide
    tooltip: () => [{ cliloc: 1154760, args: 'K. Jasper, Chief Inspector' }], // By: ~1_NAME~
    onUse(book, by) {
      if (!by.pack || !book.isWithin(by.pack)) return;
      gumshoesGuide().showThen(by, () => undefined);
    },
  }),
  item('rolled parchment', {
    graphic: 0x2831,
    since: 'ej',
    onLook: () => ({ cliloc: 1158578 }), // rolled parchment
    tooltip: (paper) =>
      paper.data['page'] !== undefined ? [{ cliloc: Number(paper.data['page']) }] : [],
    onUse(paper, by) {
      showEvidence(
        by,
        paper.graphic,
        paper.hue,
        'rolled parchment',
        1158580,
        'Copied From a Book Found in a Hidden Supply Cache',
      );
      by.tellCliloc(1157722, by, { hue: 0x47e, args: 'its origin' }); // *Your proficiency in ~1_SKILL~ reveals more about the item*
      by.hear(by.female ? 0x30b : 0x41a);
    },
  }),
  item('damaged headstone', {
    graphic: 0x1180,
    alsoGraphics: [4477],
    since: 'ej',
    onLook: () => ({ cliloc: 1158561 }), // damaged headstone
    onUse(stone, by) {
      by.tellCliloc(reach(stone, by) <= 2 ? 1158563 : 1019045, by, { hue: 0x47e }); // *It appears to be a normal, yet oddly damaged, headstone...* / I can't reach that.
    },
  }),
  item('gumshoe trap door', {
    graphic: DOOR_HIDDEN,
    alsoGraphics: [DOOR_FOUND],
    since: 'ej',
    onUse: (door, by) => gumshoe(by)?.useDoor(door, by),
  }),
  item('mysterious book', {
    graphic: 0x42b8,
    hue: 1950,
    since: 'ej',
    onLook: () => ({ cliloc: 1158583 }), // mysterious book
    onUse: () => undefined,
  }),
  item('gumshoe dust pile', { graphic: 0x573d, hue: 2044, since: 'ej', onLook: () => '' }),
  ...Object.entries(EVIDENCE).map(([key, one]) =>
    item(`gumshoe ${key}`, { graphic: one.graphic, since: 'ej', onLook: () => one.name }),
  ),
  item('gumshoe way back', {
    graphic: 0x1bc3,
    since: 'ej',
    onStep: (way, who) => gumshoe(who)?.wayBack(way, who),
  }),
  item('bloody footprints', {
    graphic: 0x1e06,
    alsoGraphics: [0x1e03, 0x1e04, 0x1e05],
    since: 'ej',
  }),
  item('rbg detective credential', {
    graphic: 0x1088,
    hue: 1176,
    since: 'ej',
    onLook: () => ({ cliloc: 1158641 }), // RBG Detective Branch Official Credential
    onCreate(credential) {
      credential.setHue(1176);
      credential.set('blessed', true);
    },
  }),
  item('gumshoe title deed', {
    graphic: 0x14f0,
    since: 'ej',
    onCreate: (deed) => deed.set('title', GUMSHOE_TITLE),
    onLook: () => ({ cliloc: 1155604 }), // A Deed for a Reward Title
    tooltip: () => [{ cliloc: 1114057, args: `#${GUMSHOE_TITLE}` }], // ~1_NOTHING~
    onUse: (deed, by) =>
      by.engine.service<TreasuresOfKhaldun>('treasures-of-khaldun')?.useTitleDeed(deed, by),
  }),
];

const reach = (thing: Thing, by: Being): number => {
  if (thing.holder?.is(by)) return 0;
  const at = thing.spot;
  return at && thing.map === by.map ? by.distanceTo({ map: by.map, ...at }) : Infinity;
};

// ---- its windows -----------------------------------------------------------------------------------

const GUIDE_WINDOW = windowKind(0x7f36, import.meta.url, "the Gumshoe's Guide");
const EPITAPH_WINDOW = windowKind(0x7f37, import.meta.url, "a damaged headstone's epitaph");
const EVIDENCE_WINDOW = windowKind(0x7f38, import.meta.url, 'a clue or piece of evidence');
const STORY_WINDOW = windowKind(0x7f39, import.meta.url, "Going Gumshoe's people's stories");

/** "Introductory Detective Work: A Gumshoe's Guide", read: the book, and its words on its left-hand page. */
const gumshoesGuide = () =>
  reader({
    width: 700,
    height: 700,
    frame: 0,
    kind: GUIDE_WINDOW,
    at: [150, 150],
    picture: { picture: 30236, x: 0, y: 0 },
    body: { x: 110, y: 30, cliloc: 1158600, width: 350, height: 630 },
  });

/** A damaged headstone's epitaph, read by Forensic Evaluation: the stone, and its words. */
const epitaph = (cliloc: number) =>
  reader({
    width: 240,
    height: 260,
    frame: 0,
    kind: EPITAPH_WINDOW,
    at: [50, 50],
    picture: { picture: 0x66, x: 0, y: 0 },
    body: { x: 47, y: 60, cliloc, width: 146, height: 160 },
  });

/** What a clue or a piece of evidence shows: the thing, its name, a second line where it has one, and what it tells. */
interface EvidenceView {
  graphic: number;
  hue: number;
  name: string;
  second?: string;
  cliloc: number;
}

/** The window a clue or a piece of evidence shows: its picture, its name and what it tells, on the scroll. */
const evidenceWindow = (view: EvidenceView) =>
  itemLore({
    look: 'panel',
    kind: EVIDENCE_WINDOW,
    at: [50, 50],
    item: { graphic: view.graphic, hue: view.hue },
    title: { text: view.name, hue: 0x26 },
    // The second line wraps in its box as the game's does: one line of its own ran past the scroll.
    ...(view.second ? { subtitle: { text: view.second, color: '#6B1010' as const } } : {}),
    body: { cliloc: view.cliloc, scroll: true },
  });

function showEvidence(
  by: Being,
  graphic: number,
  hue: number,
  name: string,
  cliloc: number,
  second?: string,
): void {
  evidenceWindow({ graphic, hue, name, cliloc, ...(second ? { second } : {}) }).showThen(
    by,
    () => undefined,
  );
}

/**
 * A window of a picture and words: a person's, wide (the Grave Digger's, the
 * Cryptologist's), or a revelation's, tall with its title (Humbolt's).
 */
const storyWindow = (view: { picture: number; cliloc: number; title?: number }) =>
  view.title !== undefined
    ? reader({
        width: 400,
        height: 600,
        frame: 0,
        kind: STORY_WINDOW,
        at: [50, 50],
        panel: { art: 9300 },
        picture: { picture: view.picture, x: 58, y: 30 },
        title: { x: 0, y: 340, cliloc: view.title, width: 400, height: 20 },
        body: { x: 5, y: 365, cliloc: view.cliloc, width: 390, height: 200, scroll: true },
      })
    : reader({
        width: 720,
        height: 285,
        frame: 0,
        kind: STORY_WINDOW,
        at: [50, 50],
        panel: { art: 9300 },
        picture: { picture: view.picture, x: 0, y: 0 },
        body: { x: 300, y: 25, cliloc: view.cliloc, width: 408, height: 250 },
      });

function showStory(by: Being, picture: number, cliloc: number, title?: number): void {
  storyWindow({ picture, cliloc, ...(title !== undefined ? { title } : {}) }).showThen(
    by,
    () => undefined,
  );
}

previews(
  "gumshoe's guide",
  { 'the guide': () => gumshoesGuide() },
  {
    description: "Going Gumshoe: Inspector Jasper's guide to detective work, read from the pack.",
    file: import.meta.url,
  },
);
previews(
  'gumshoe epitaph',
  Object.fromEntries(TRAILS.map((one) => [one.town, () => epitaph(one.epitaph)])),
  {
    description:
      "Going Gumshoe: a town's damaged headstone, its epitaph read by Forensic Evaluation.",
    file: import.meta.url,
  },
);
previews(
  'gumshoe evidence',
  {
    'a mysterious book': () =>
      evidenceWindow({ graphic: 0x42b8, hue: 1950, name: 'book', cliloc: 1158577 }),
    'a rolled parchment': () =>
      evidenceWindow({
        graphic: 0x2831,
        hue: 0,
        name: 'rolled parchment',
        second: 'Copied From a Book Found in a Hidden Supply Cache',
        cliloc: 1158580,
      }),
  },
  {
    description:
      'Going Gumshoe: a clue identified by Forensic Evaluation, or a copied book read: the thing, and what it tells.',
    file: import.meta.url,
  },
);
previews(
  'gumshoe story',
  {
    'the Grave Digger': () => storyWindow({ picture: 1743, cliloc: 1158570 }),
    'the Cryptologist, the cipher text found': () =>
      storyWindow({ picture: 1744, cliloc: 1158624 }),
    'Sage Humbolt': () => storyWindow({ picture: 1746, cliloc: 1158622, title: 1158623 }),
  },
  {
    description: 'Going Gumshoe: what its people tell, and the prophecy Sage Humbolt reveals.',
    file: import.meta.url,
  },
);

// ---- the quest's own doings ---------------------------------------------------------------------

/** What the system offers under the name "going-gumshoe". */
export interface GoingGumshoe {
  status(): GumshoeStatus;
  place(): number;
  remove(): number;
  /** Forensic Evaluation on a thing: true if it was one of the quest's. */
  forensics(by: Being, thing: Thing): boolean;
  /** Detecting Hidden at a spot: the trap doors found there, and for one who seeks it the cipher text. */
  reveal(by: Being, at: Spot, range: number): number;
  /** Passive Detecting Hidden (skills/passive-detection.ts): whether a hidden trap door near a walker is sensed. */
  sense(by: Being, range: number): boolean;
  /** Spirit Speak beside Sage Humbolt: true if it let them understand him. */
  spiritSpeak(by: Being): boolean;
  /** Inscription aimed at a thing: true if it was a mysterious book. */
  inscribe(by: Being, thing: Thing): boolean;
  useDoor(door: Thing, by: Being): void;
  wayBack(way: Thing, who: Being): void;
  graveDigger(self: Being, by: Being): void;
  cryptologist(self: Being, by: Being): void;
}
export interface GumshoeStatus {
  era: boolean;
  map: number | null;
  placed: boolean;
  people: { jasper: boolean; graveDigger: boolean; cryptologist: boolean; humbolt: boolean };
  doors: { town: string; keyword: string; found: boolean; hiddenAt: string | null }[];
  players: {
    serial: number;
    name: string;
    step: number;
    clues: number;
    headstones: number;
    found: boolean;
  }[];
}

const gumshoeSystem = system(
  'going-gumshoe',
  ({ engine, shard, store, provide, use, every, after, onArrive }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    const mapOpen = (id: number): boolean => engine.maps().some((one) => one.id === id && one.open);
    /** Its facet: Trammel, or Felucca where Trammel is shut. */
    const facet = (): number | undefined => (mapOpen(1) ? 1 : mapOpen(0) ? 0 : undefined);
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const step = (who: Being): number => {
      const engineQuests = quests();
      if (!engineQuests) return 0;
      const held = KEYS.findIndex((key) => engineQuests.holds(who, key));
      return held + 1;
    };
    const holds = (who: Being, key: (typeof KEYS)[number]): boolean =>
      quests()?.holds(who, key) === true;
    // The game's clock, in milliseconds.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;

    interface Placed {
      map: number;
      spawners: number[];
      things: number[];
      /** The trap doors by town. */
      doors: Record<string, number>;
    }
    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const doorFound = (): Record<string, number> =>
      store.get<Record<string, number>>('doorsFound') ?? {};

    function make(
      what: string | number,
      at: { x: number; y: number; z: number },
      map: number,
      hue = 0,
    ): Thing | undefined {
      const spot = { map, ...at };
      const thing = shard.create(what, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      if (hue) thing.setHue(hue);
      return thing;
    }

    function place(): number {
      const map = facet();
      if (!ej() || map === undefined || placed()) return 0;
      const spawner = (kind: string, at: { x: number; y: number; z: number }): number =>
        engine.addSpawner({ kind, count: 1, map, ...at, range: 0, respawnSeconds: 60 }).id;
      const spawners = [
        spawner('inspectorjasper', JASPER),
        spawner('khaldungravedigger', GRAVE_DIGGER),
        spawner('lycaeumcryptologist', CRYPTOLOGIST),
        spawner('sagehumbolt', HUMBOLT),
      ];
      const things: number[] = [];
      const doors: Record<string, number> = {};
      // The caches, built below the towns.
      for (const part of partsOf(CACHE_PIECES)) {
        const made = make(
          part.graphic,
          { x: CACHES_AT.x + part.dx, y: CACHES_AT.y + part.dy, z: CACHES_AT.z + part.dz },
          map,
          part.hue,
        );
        if (made) things.push(made.serial);
      }
      for (const trail of TRAILS) {
        const stone = make('damaged headstone', trail.headstone, map);
        if (stone) {
          if (stone.graphic !== trail.headstoneGraphic)
            engine.setGraphic(stone, trail.headstoneGraphic);
          stone.set('trail', trail.town);
          things.push(stone.serial);
        }
        const door = make('gumshoe trap door', trail.door, map);
        if (door) {
          door.set('trail', trail.town);
          door.setHidden(true);
          doors[trail.town] = door.serial;
          things.push(door.serial);
        }
        const book = make('mysterious book', trail.book, map, 1950);
        if (book) {
          book.set('trail', trail.town);
          things.push(book.serial);
        }
        const dust = make('gumshoe dust pile', trail.dust, map, 2044);
        if (dust) {
          dust.set('trail', trail.town);
          things.push(dust.serial);
        }
        const way = make('gumshoe way back', trail.cache, map);
        if (way) {
          way.set('trail', trail.town);
          way.setHidden(true);
          things.push(way.serial);
        }
      }
      for (const [key, x, y, z] of EVIDENCE_AT) {
        const made = make(`gumshoe ${key}`, { x, y, z }, map);
        if (made) {
          made.set('evidence', key);
          things.push(made.serial);
        }
      }
      for (const [graphic, x, y, z] of FOOTPRINTS) {
        const made = make('bloody footprints', { x, y, z }, map, FOOTPRINT_HUE);
        if (made) {
          if (made.graphic !== graphic) engine.setGraphic(made, graphic);
          things.push(made.serial);
        }
      }
      for (const [body, x, y, z, name] of PAPUA_BODIES) {
        const made = make(0x2006, { x, y, z }, map, PAPUA_BODY_HUE);
        if (made) {
          made.setAmount(body);
          made.rename(name);
          things.push(made.serial);
        }
      }
      store.set('placed', { map, spawners, things, doors } satisfies Placed);
      shard.emit('placed', { made: spawners.length + things.length });
      return spawners.length + things.length;
    }

    function remove(): number {
      const was = placed();
      if (!was) return 0;
      let taken = 0;
      for (const id of was.spawners) if (engine.removeSpawner(id)) taken++;
      for (const serial of was.things) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      store.delete('placed');
      store.delete('doorsFound');
      shard.emit('removed', { taken });
      return taken;
    }
    after(1, () => {
      if (ej() && !placed()) place();
      else if (!ej() && placed()) remove();
    });
    every(60, () => {
      if (ej() && !placed()) place();
    });

    const trailOf = (thing: Thing): Trail | undefined =>
      TRAILS.find((one) => one.town === thing.data['trail']);
    const clue = (who: Being, which: Clue): boolean => {
      const had = kept(who).clues ?? [];
      if (had.includes(which)) return false;
      const clues = [...had, which];
      keep(who, { clues });
      quests()?.progress(who, 'going gumshoe 2', 0, clues.length);
      return true;
    };
    /** A clue had already: true, for it was the quest's. */
    const documented = (by: Being): true => {
      by.tellCliloc(1158613); // You have already documented this clue.
      return true;
    };
    const found = (by: Being): void => {
      by.tellCliloc(1158612, undefined, { hue: 0x23 }); // You have identified a clue! This item seems pertinent to the investigation!
      by.hear(UPDATE);
    };
    /** One who sees what a thing tells says "aha" to themselves. */
    const aha = (by: Being): void => by.hear(by.female ? 0x30b : 0x41a);
    /** The bookcase the cipher text is hidden in for one who seeks it: chosen now, if none could be when the step was taken. */
    const bookcaseOf = (who: Being): readonly [number, number] | undefined => {
      const had = kept(who).bookcase;
      if (had) return had;
      const picked = pickBookcase(who);
      if (picked) keep(who, { bookcase: picked });
      return picked;
    };

    // ---- Forensic Evaluation --------------------------------------------------------------------

    function forensics(by: Being, thing: Thing): boolean {
      if (!ej() || !by.isPlayer) return false;
      const kind = thing.kind ?? '';
      const trail = trailOf(thing);
      const onTwo = holds(by, 'going gumshoe 2');
      if (kind === 'damaged headstone' && trail) {
        if (!onTwo) {
          by.tellCliloc(1158563, by, { hue: 0x47e }); // *It appears to be a normal, yet oddly damaged, headstone. The epitaph is illegible..*
          return true;
        }
        by.tellCliloc(1158571, by, { hue: 0x47e }); // *You examine the headstone...*
        by.tellCliloc(1158562, undefined, { hue: 0x23 }); // The damage to the epitaph seems deliberate...
        by.hear(UPDATE);
        epitaph(trail.epitaph).showThen(by, () => undefined);
        const stones = kept(by).headstones ?? [];
        if (!stones.includes(trail.town)) keep(by, { headstones: [...stones, trail.town] });
        return true;
      }
      if (kind === 'gumshoe trap door' && trail) {
        if (!onTwo || !(kept(by).headstones ?? []).includes(trail.town) || thing.hidden)
          return true;
        by.tellCliloc(1158559, by, { hue: 0x47e }); // *You discover a hidden trap door!*
        by.tellCliloc(1158611, undefined, { hue: 0x23 }); // It seems a trap door has been hidden in some false pavers...
        by.hear(UPDATE);
        engine.setGraphic(thing, DOOR_FOUND);
        store.set('doorsFound', {
          ...doorFound(),
          [trail.town]: clock() + DOOR_FOUND_MINUTES * 60_000,
        });
        return true;
      }
      if (kind === 'mysterious book' && trail) {
        if (!onTwo) return true;
        if (!clue(by, `${trail.town} book`)) return documented(by);
        by.tellCliloc(1157722, by, { hue: 0x47e, args: 'Forensics' }); // *Your proficiency in ~1_SKILL~ reveals more about the item*
        found(by);
        aha(by);
        showEvidence(by, thing.graphic, thing.hue, 'book', 1158577);
        return true;
      }
      if (kind === 'gumshoe dust pile' && trail) {
        if (!onTwo) return true;
        if (!clue(by, `${trail.town} dust`)) return documented(by);
        by.tellCliloc(1157722, by, { hue: 0x47e, args: 'Forensics' });
        found(by);
        aha(by);
        showEvidence(by, thing.graphic, thing.hue, 'a dust pile', 1158617);
        return true;
      }
      const evidence = EVIDENCE[String(thing.data['evidence'] ?? '')];
      if (evidence) {
        if (!onTwo) return true;
        by.tellCliloc(1157722, by, { hue: 0x47e, args: 'Forensics' });
        found(by);
        aha(by);
        showEvidence(by, thing.graphic, thing.hue, evidence.name, evidence.cliloc);
        return true;
      }
      return false;
    }

    // ---- Inscription: copying the book --------------------------------------------------------

    function inscribe(by: Being, thing: Thing): boolean {
      if (!ej() || thing.kind !== 'mysterious book') return false;
      const trail = trailOf(thing);
      if (!trail || !holds(by, 'going gumshoe 2')) return true;
      if (!clue(by, `${trail.town} copy`)) return documented(by);
      by.tellCliloc(1158582, by, { hue: 0x47e }); // *You copy several pages onto some parchment and roll it up...*
      found(by);
      const paper = by.give('rolled parchment', 1) ?? by.drop('rolled parchment', 1);
      paper?.set('page', trail.page);
      by.sound(0x249);
      return true;
    }

    // ---- the trap doors -------------------------------------------------------------------------

    const doors = (): Thing[] =>
      Object.values(placed()?.doors ?? {}).flatMap((serial) => {
        const door = shard.thing(serial);
        return door?.exists ? [door] : [];
      });
    function hideDoor(door: Thing): void {
      door.setHidden(true);
      engine.setGraphic(door, DOOR_HIDDEN);
      const trail = trailOf(door);
      if (trail) {
        const all = { ...doorFound() };
        delete all[trail.town];
        store.set('doorsFound', all);
      }
    }
    function revealDoor(door: Thing, by: Being): void {
      if (!door.hidden) return;
      door.setHidden(false);
      by.tellCliloc(1158556, by, { hue: 0x47e }); // *You notice something hidden in the floor...*
      const trail = trailOf(door);
      if (trail && doorFound()[trail.town] === undefined)
        store.set('doorsFound', {
          ...doorFound(),
          [trail.town]: clock() + DOOR_FOUND_MINUTES * 60_000,
        });
    }
    every(5, () => {
      const due = doorFound();
      for (const door of doors()) {
        const trail = trailOf(door);
        const at = trail ? due[trail.town] : undefined;
        if (at !== undefined && at <= clock()) hideDoor(door);
      }
    });

    function useDoor(door: Thing, by: Being): void {
      const trail = trailOf(door);
      if (!trail || door.hidden || door.graphic !== DOOR_FOUND || reach(door, by) > 2) return;
      by.tellCliloc(1158557); // What is the passcode?
      by.promptThen((text) => {
        if (!door.exists || reach(door, by) > 2 || by.dead) return;
        if (text?.trim().toLowerCase() !== trail.keyword) return void by.tellCliloc(1155663); // Nothing Happens
        engine.sparkle({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x3728, 0);
        by.data['gumshoeArrived'] = clock() + 2000;
        const to = { map: door.map ?? by.map, ...trail.cache };
        engine.teleport(by, to);
        engine.sparkle(to, 0x3728, 0x1fe);
      });
    }
    /** The cache's way back up, to its town's trap door: not for one just come down. */
    function wayBack(way: Thing, who: Being): void {
      const trail = trailOf(way);
      if (!trail || !who.isPlayer || Number(who.data['gumshoeArrived'] ?? 0) > clock()) return;
      const to = { map: way.map ?? who.map, ...trail.door };
      engine.sparkle({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x3728, 0);
      engine.teleport(who, to);
      engine.sparkle(to, 0x3728, 0x1fe);
    }

    // ---- Detecting Hidden ----------------------------------------------------------------------

    function reveal(by: Being, at: Spot, range: number): number {
      if (!ej()) return 0;
      let count = 0;
      for (const door of doors()) {
        const spot = door.spot;
        if (!spot || door.map !== by.map || !door.hidden) continue;
        if (Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y)) > range) continue;
        revealDoor(door, by);
        count++;
      }
      // The cipher text, for one who seeks it.
      const bookcase = holds(by, 'going gumshoe 3') && !kept(by).found ? bookcaseOf(by) : undefined;
      if (bookcase) {
        const [x, y] = bookcase;
        if (by.map === placed()?.map && Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) <= range) {
          keep(by, { found: true });
          by.tellCliloc(1158713, by, { hue: 0x47e }); // *You find the cipher text hidden among the books! Return to the Cryptologist to tell him where it is!*
          count++;
        }
      }
      return count;
    }

    // ---- the people -----------------------------------------------------------------------------

    function graveDigger(self: Being, by: Being): void {
      if (!by.isPlayer || by.distanceTo(self) > 5) return;
      if (!holds(by, 'going gumshoe 2')) return void by.tellCliloc(1080107, self); // I'm sorry, I have nothing for you at this time.
      by.tellCliloc(1158606, undefined, { hue: 0x23 }); // You've spoken to the Grave Digger and have paid your respects...
      by.hear(UPDATE);
      showStory(by, 1743, 1158570);
    }
    function cryptologist(self: Being, by: Being): void {
      if (!by.isPlayer || by.distanceTo(self) > 5) return;
      if (!holds(by, 'going gumshoe 3')) {
        by.tellCliloc(1073989, self, { hue: 1154 }); // Shhh! Can't you see the students are...
        return void engine.soundAt({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x441);
      }
      if (!kept(by).found) {
        by.tellCliloc(1158620, undefined, { hue: 0x23 }); // You've spoken to the Cryptologist who has agreed to help you if you acquire the Cipher Text.
        return showStory(by, 1744, 1158619);
      }
      by.tellCliloc(1158621, undefined, { hue: 0x23 }); // The Cytologist has successfully begun decrypting the copies of the books you found...
      by.hear(UPDATE);
      showStory(by, 1744, 1158624);
      quests()?.progress(by, 'going gumshoe 3', 0, 1);
    }
    function spiritSpeak(by: Being): boolean {
      if (!ej() || !holds(by, 'going gumshoe 4')) return false;
      const ghost = by
        .nearby(SPEAK_HUMBOLT)
        .find((one) => !one.isPlayer && one.kind === 'sagehumbolt');
      if (!ghost) return false;
      const done =
        quests()
          ?.held(by)
          .find((q) => q.key === 'going gumshoe 4')?.completed === true;
      if (done) return false;
      by.tellCliloc(1158636, undefined, { hue: 0x23 }); // You have successfully found Sage Humbolt who has opened you eyes to the entire conspiracy...
      by.hear(UPDATE);
      showStory(by, 1746, 1158622, 1158623);
      quests()?.progress(by, 'going gumshoe 4', 0, 1);
      return true;
    }

    /** A hidden trap door within four tiles of a walker is sensed one time in ten; it stays hidden. */
    function sense(by: Being, range: number): boolean {
      if (!ej() || by.map !== placed()?.map) return false;
      return doors().some((door) => {
        const spot = door.spot;
        if (!spot || !door.hidden) return false;
        const apart = Math.max(Math.abs(spot.x - by.x), Math.abs(spot.y - by.y));
        return apart <= Math.min(4, range) && Math.random() < DOOR_NOTICE;
      });
    }

    // Finding Jasper; sensing the cipher text.
    onArrive((who) => {
      if (!who.isPlayer || who.dead || !ej()) return;
      const map = placed()?.map;
      if (map === undefined || who.map !== map) return;
      if (
        holds(who, 'going gumshoe') &&
        Math.max(Math.abs(who.x - JASPER.x), Math.abs(who.y - JASPER.y)) <= FIND_JASPER
      )
        quests()?.progress(who, 'going gumshoe', 0, 1);
      const bookcase =
        holds(who, 'going gumshoe 3') && !kept(who).found ? bookcaseOf(who) : undefined;
      if (bookcase) {
        const [bx, by] = bookcase;
        const room = LIBRARY.find(
          ([x, y, w, h]) => who.x >= x && who.y >= y && who.x < x + w && who.y < y + h,
        );
        const there =
          room &&
          bx >= room[0] &&
          by >= room[1] &&
          bx < room[0] + room[2] &&
          by < room[1] + room[3];
        if (
          there &&
          Number(who.data['libraryHintAt'] ?? 0) <= clock() &&
          Math.random() < LIBRARY_HINT
        ) {
          who.data['libraryHintAt'] = clock() + LIBRARY_HINT_SECONDS * 1000;
          who.tellCliloc(1158714); // *Your keen senses detect the books in this library have been recently disturbed...*
        }
      }
    });

    function status(): GumshoeStatus {
      const has = (kind: string) =>
        shard.everyone().some((one) => !one.isPlayer && !one.dead && one.kind === kind);
      const due = doorFound();
      return {
        era: ej(),
        map: placed()?.map ?? null,
        placed: placed() !== undefined,
        people: {
          jasper: has('inspectorjasper'),
          graveDigger: has('khaldungravedigger'),
          cryptologist: has('lycaeumcryptologist'),
          humbolt: has('sagehumbolt'),
        },
        doors: TRAILS.map((trail) => {
          const door = doors().find((one) => one.data['trail'] === trail.town);
          return {
            town: trail.town,
            keyword: trail.keyword,
            found: door !== undefined && !door.hidden,
            hiddenAt:
              due[trail.town] !== undefined ? new Date(due[trail.town]!).toISOString() : null,
          };
        }),
        players: shard
          .players()
          .filter((who) => step(who) > 0)
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            step: step(who),
            clues: (kept(who).clues ?? []).length,
            headstones: (kept(who).headstones ?? []).length,
            found: kept(who).found === true,
          })),
      };
    }

    provide('going-gumshoe', {
      status,
      place,
      remove,
      forensics,
      reveal,
      sense,
      spiritSpeak,
      inscribe,
      useDoor,
      wayBack,
      graveDigger,
      cryptologist,
    } satisfies GoingGumshoe);
  },
  {
    about:
      "Going Gumshoe, from Endless Journey (Publish 101): Inspector Jasper's four steps to the RBG Detective Branch's credential, which lets its wearer into the camp before Khaldun: the cemeteries' headstones, the trap doors and the cultists' caches, the Lycaeum's cipher text and Sage Humbolt's ghost.",
    since: 'ej',
  },
);

export default [jasper, graveDigger, cryptologist, humbolt, ...things, gumshoeSystem];
