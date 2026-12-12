import {
  creature,
  item,
  lootPack,
  system,
  type Being,
  type Creature,
  type CreatureScript,
  type ResistKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { Sheet, circuitPad, drawCircuit, previews, windowKind } from '../../_ui/index.ts';
import { chain, mlQuest, mlQuester, obtain, slay, type MlQuests } from '../../quests/_ml-quests.ts';
import { look } from '../../people/_giver.ts';
import { NAMES } from '../../creatures/monsters/humanoids/savages.ts';
import { bePerson, hue, oneOf, wear } from '../../people/_people.ts';
import { HIGH_CHIEFS, OUTFITS, TRIBE_HUES, type Tribe } from '../valley-of-eodon/_tribes.ts';
import { inEodon } from '../valley-of-eodon/_data.ts';
import {
  CUB_HOME,
  CUB_HOME_RANGE,
  CUB_LOST,
  DART,
  DIG_CHANCE,
  EGG,
  EGG_BACK,
  ELEMENTAL_CHANCE,
  HATCH_SECONDS,
  LAVA_HARM,
  LAVA_REST,
  LAVA_STAGES,
  LAVA_STEP,
  LOCK_PATHS,
  NEST_AGAIN,
  NEST_DEADLINE,
  NEST_PIECES,
  NEST_RANGE,
  NEST_REST,
  ORDERS_SECONDS,
  PEN_CUB,
  PEN_DOOR,
  PEN_FENCE,
  PICK_SKILL,
  POACHERS,
  QUESTS,
  RESCUES,
  ROCK_CHANCE,
  TER_MUR,
  TRAPPERS,
  TRAPPER_LIFE,
  VOLCANO,
  VOLCANO_MINE,
  inLava,
  lavaAt,
  stepFrom,
  within,
  type Way,
} from './_data.ts';

/**
 * The Valley of One, from Time of Legends' Publish 92 (2 March 2016): "Visit
 * Hawkwind in Castle Blackthorn to accept the 'Valley of One' quest chain",
 * to unite the tribes of Eodon against the Barrab before the Myrmidex
 * overrun the Valley. Its words are the client's (1156458 to 1156584).
 *
 * 1. Time Is of the Essence: Hawkwind, the Time Lord, in the east wing of
 *    Castle Blackthorn (Trammel, 1571,1432), gives King Blackthorn's orders
 *    to carry to Sir Geoffrey at his camp above the Barrab village; nine
 *    minutes to do it ("Nine minutes to leave the castle, mount your steed,
 *    and deliver the orders").
 * 2. Uniting the Tribes: Sir Geoffrey asks for proof that the five tribes
 *    will join the cause, each tribe's token of its trust, marked as quest
 *    items. His reward is a bag with a unique treasure (features/valley-of-one/items.ts).
 *    He has nothing to say to anyone else but his orders to his men.
 *
 * Each tribe's High Chief or Chieftess gives a quest for its token, to
 * anyone, again and again; "each sub-quest can be taken by a different
 * character, and rewards can be transferred":
 *
 * - The Great Hunt (the Sakkhra High Chieftess): slay the Tyrannosaurus Rex
 *   on the dinosaur plains (game/creatures/named/trex.ts). The Mosaic of Heluzz.
 * - Empty Nest (the Urali High Chieftess): save five dragon turtle
 *   hatchlings. Coming within three tiles of one of the nests on the
 *   nesting beach, three poachers fall upon the one on the quest; once they
 *   are dead the egg hatches, fifteen to thirty seconds later, and three
 *   more go for the hatchling. If it lives through them, "*The Hatchling
 *   safely burrows into the sand*" and it counts; the nest rests two to six
 *   minutes, and its egg is back a minute after. A nest whose hatchling
 *   dies, or still fought over five minutes after the first poachers came,
 *   is lost, and another is laid on the beach some minutes later. One who
 *   saved a nest's hatchling rouses that nest again only rarely. The Totem
 *   of Fabozz.
 * - The Great Volcano (the Jukari High Chief): five lava rocks from the
 *   caldera's floor, mined by one set to mine stone: each dig there, one
 *   time in twenty, by Mining from 90 to 100, turns up a volcano elemental
 *   (eight times in a hundred, "Uh oh...that doesn't look like a lava
 *   rock!") or a lava rock (below 55); else "You loosen some dirt but fail
 *   to find anything." While anyone is in the volcano its lava flows: "*The
 *   Volcano is becoming unstable!*", and a wave of lava runs out from the
 *   centre two tiles every half second, scorching whoever it passes over
 *   (or who steps into it) for 200 to 300 fire, but at the far ends of the
 *   sandy passages; twenty to thirty seconds after it has run its course, it
 *   flows again. No magic carries anyone into or out of the volcano. The
 *   Fires of Kukuzz.
 * - Pride of the Ambush (the Kurak High Chief): free five tiger cubs from
 *   the trappers' enclosures in the lowlands. Each enclosure's door has a
 *   lock to be worked from a window, a four by four grid stepped through from
 *   one corner to the other by the four arrows along a path of its own; one
 *   of 100 Lockpicking may "attempt to pick the enclosure lock", which shows
 *   the next step. A wrong step starts the lock afresh, and either fires a
 *   poisoned dart (20 to 40 harm and deadly poison) or brings three trappers
 *   down on the one at the lock ("*You are ambushed by attacking trappers!*",
 *   who last ten minutes). Opened, the enclosure is gone and its cub "slowly
 *   walks to the village unless distracted by attackers"; it cannot be hurt
 *   by its rescuer, and once it is home (354,1894) it counts. The Skull of
 *   Motazz.
 * - The Great Ape (the Barako High Chief): defeat the Great Ape in the
 *   banana cave (game/creatures/animals/wild/great-ape.ts). The Skull of Aphazz.
 *
 * "Pets and summons will now be able to attack the Great Ape and
 * Tyrannosaurus Rex mobs so long as the owner is on the correct Valley of One
 * quest step" (Publish 92): another's pet or summons may not.
 *
 * Its places are the content folder's (the spawns' Vof1 points): the givers,
 * the Rex, the Ape and the volcano elementals come with the world's spawns;
 * the nests and enclosures are laid by this system where those points keep
 * them, as many as each keeps, as the scripts are read where Ter Mur is open
 * and the era has come (staff "[valleyofone place" or "remove"; "[valleyofone"
 * says what stands). King Blackthorn beside Hawkwind, who has no words in
 * this quest, stands there with the world's spawns.
 *
 * Offered as "valley-of-one". Told: `valley-of-one.hatchling`,
 * `valley-of-one.cub`, `valley-of-one.lava-rock`, `valley-of-one.lava`,
 * `valley-of-one.placed`.
 */

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

// ---- the quests -------------------------------------------------------------------------

mlQuest({
  key: QUESTS.essence,
  title: 1156512, // The Valley of One
  description: 1156458,
  refuse: 1156460,
  uncomplete: 1156461,
  complete: 1156462,
  chain: 'valley of one',
  next: QUESTS.uniting,
  objectives: [
    {
      kind: 'deliver',
      item: 'king blackthorns orders',
      name: 'Orders from King Blackthorn to Sir Geoffrey',
      amount: 1,
      to: 'sirgeoffery',
      toName: 'Sir Geoffrey',
      seconds: ORDERS_SECONDS,
    },
  ],
  rewards: [{ name: 1156459 }], // A step closer to quelling the Myrmidex threat...
  since: 'tol',
});

/** The five tokens, as Sir Geoffrey's window names them, with their pictures. */
const TOKENS: readonly (readonly [kind: string, name: string, graphic: number, hue?: number])[] = [
  ['mosaic of heluzz', 'Trust of the Sakkhra Tribe', 0x9ad6, 2952],
  ['totem of fabozz', 'Trust of the Urali Tribe', 0x9c9c, 2576],
  ['fires of kukuzz', 'Trust of the Jukari Tribe', 0x9c4e],
  ['skull of motazz', 'Trust of the Kurak Tribe', 0x9c73, 2500],
  ['skull of aphazz', 'Trust of the Barako Tribe', 0x2203],
];

mlQuest({
  key: QUESTS.uniting,
  title: 1156463, // Uniting the Tribes
  description: 1156464,
  refuse: 1156472,
  uncomplete: 1156518,
  complete: 1156519,
  chain: 'valley of one',
  objectives: TOKENS.map(([kind, name, image, tint]) =>
    obtain(kind, name, 1, { image, ...(tint !== undefined ? { hue: tint } : {}) }),
  ),
  rewards: [{ item: 'unique treasure bag', name: 1156581 }], // A bag with a unique treasure
  since: 'tol',
});

chain('valley of one', [QUESTS.essence, QUESTS.uniting]);

mlQuest({
  key: QUESTS.hunt,
  title: 1156521, // The Great Hunt
  description: 1156522,
  refuse: 1156550,
  uncomplete: 1156531,
  complete: 1156557,
  objectives: [slay('Tyrannosaurus Rex', 1, 'trex')], // Slay the Tyrannosaurus Rex
  rewards: [{ item: 'mosaic of heluzz', name: 1156551 }], // Trust of the Sakkhra Tribe
  since: 'tol',
});

mlQuest({
  key: QUESTS.nest,
  title: 1156523, // Empty Nest
  description: 1156524,
  refuse: 1156550,
  uncomplete: 1156536,
  complete: 1156537,
  objectives: [{ kind: 'simple', description: 1156534, amount: RESCUES }], // Rescue 5 Dragon Turtle Hatchlings from poachers
  rewards: [{ item: 'totem of fabozz', name: 1156552 }], // Trust of the Urali Tribe
  since: 'tol',
});

mlQuest({
  key: QUESTS.volcano,
  title: 1156525, // The Great Volcano
  description: 1156526,
  refuse: 1156532,
  uncomplete: 1156540,
  complete: 1156541,
  objectives: [{ kind: 'simple', description: 1156538, amount: RESCUES }], // Recover 5 lava rocks from the Caldera of the Great Volcano
  rewards: [{ item: 'fires of kukuzz', name: 1156553 }], // Trust of the Jukari Tribe
  since: 'tol',
});

mlQuest({
  key: QUESTS.ambush,
  title: 1156527, // The Pride of the Ambush
  description: 1156528,
  refuse: 1156532,
  uncomplete: 1156545,
  complete: 1156546,
  objectives: [{ kind: 'simple', description: 1156544, amount: RESCUES }], // Rescue 5 tiger cubs from the trapper enclosures.
  rewards: [{ item: 'skull of motazz', name: 1156554 }], // Trust of the Kurak Tribe
  since: 'tol',
});

mlQuest({
  key: QUESTS.ape,
  title: 1156529, // The Great Ape
  description: 1156530,
  refuse: 1156532,
  uncomplete: 1156548,
  complete: 1156549,
  objectives: [slay('Great Ape', 1, 'greatape')], // Defeat the Great Ape
  rewards: [{ item: 'skull of aphazz', name: 1156555 }], // Trust of the Barako Tribe
  since: 'tol',
});

mlQuester('hawkwind2', {
  quests: [QUESTS.essence],
  callouts: [1156465], // The situation is dire, King Blackthorn. I fear only a courageous adventurer can aid us...
});
// Sir Geoffrey takes up the chain begun with his orders; to anyone else he is giving orders of his own.
mlQuester('sirgeoffery', { quests: [], nothing: 1156466 });
mlQuester('sakkhrahighchieftess', { quests: [QUESTS.hunt] });
mlQuester('uralihighchieftess', { quests: [QUESTS.nest] });
mlQuester('jukarihighchief', { quests: [QUESTS.volcano] });
mlQuester('kurakhighchief', { quests: [QUESTS.ambush] });
mlQuester('barakohighchief', { quests: [QUESTS.ape] });

// ---- who gives them ---------------------------------------------------------------------

const ROBE = 0x7816;
/** A High Chief or Chieftess: a name of the savages', their tribe's look, standing in their village. */
function highChief(tribe: Exclude<Tribe, 'Barrab'>, kind: string): ReturnType<typeof creature> {
  const { female, hair } = HIGH_CHIEFS[tribe];
  const outfit = OUTFITS.chieftain[tribe];
  const weapon = outfit.arm(female)?.piece;
  const script: CreatureScript = {
    ...look({
      name: tribe,
      title: `the ${tribe.toLowerCase()} high ${female ? 'chieftess' : 'chief'}`,
      female,
      ...(outfit.elf ? { race: 'elf' as const } : {}),
      hue: TRIBE_HUES[tribe],
      ...(hair ? { hair: [hair, 0] as const } : {}),
      stands: true,
      since: 'tol',
      wears: [...outfit.wears(female), ...(weapon ? [weapon] : [])],
    }),
    givenNames: NAMES,
  };
  return creature(kind, script);
}

const givers = [
  creature(
    'hawkwind2',
    look({
      name: 'Hawkwind',
      title: 'the Time Lord',
      hue: 0x83eb,
      stands: true,
      since: 'tol',
      wears: [[ROBE, 22, 0]],
    }),
  ),
  creature(
    'sir geoffery',
    look({
      name: 'Sir Geoffrey',
      title: 'the Guardsman',
      stats: [125, 150, 25],
      hair: ['random', 'hair'],
      beard: [8267, 'hair'],
      stands: true,
      since: 'tol',
      wears: [
        [0x1410, 19, 0], // plate arms
        [0x1415, 13, 0], // plate chest
        [0x1f7b, 17, 1702], // doublet
        [0x13be, 4, 0], // chain legs
        [0x1413, 10, 0], // plate gorget
        [0x140a, 6, 0], // helmet
        [0x143e, 2, 0], // halberd
        [0x170f, 3, 2305], // shoes
      ],
    }),
  ),
  highChief('Sakkhra', 'sakkhra high chieftess'),
  highChief('Urali', 'urali high chieftess'),
  highChief('Jukari', 'jukari high chief'),
  highChief('Kurak', 'kurak high chief'),
  highChief('Barako', 'barako high chief'),
];

// ---- the trappers and poachers ----------------------------------------------------------------

/** A trapper: a brigand of the Valley, far tougher, with a lifespan of ten minutes. A poacher is one sent for a nest. */
const trapperScript = (title: string): CreatureScript => ({
  name: 'a brigand',
  bodies: [400, 401],
  hits: [2500, 2500],
  damage: [20, 32],
  str: 138,
  dex: 200,
  int: 68,
  stepSeconds: 0.2,
  wrestling: 100,
  tactics: 100,
  skills: { Fencing: 100, 'Mace Fighting': 100, Swordsmanship: 100, 'Resisting Spells': 120 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 12000,
  karma: -12000,
  loot: lootPack('rich', 3),
  since: 'tol',
  onSpawn(self) {
    bePerson(self, title);
    self.setBaseStat('str', random(125, 150));
    self.setBaseStat('int', random(61, 75));
    wear(self, self.female ? 'skirt' : 'shortPants', hue.neutral());
    wear(self, 'boots', hue.neutral());
    wear(self, 'fancyShirt');
    wear(self, 'bandana');
    wear(
      self,
      oneOf(['longsword', 'cutlass', 'broadsword', 'axe', 'club', 'dagger', 'spear'] as const),
    );
    // "Trappers ... now have a ten minute lifespan."
    self.data['goneAt'] = self.engine.now() + TRAPPER_LIFE;
    self.after(TRAPPER_LIFE, () => self.remove());
  },
  // One kept over a restart (those of the valley's own are not) goes when its ten minutes are up, as it would have.
  onRestore(self) {
    const at = Number(self.data['goneAt'] ?? 0);
    self.after(Math.max(0, at - self.engine.now()), () => self.remove());
  },
});
const trappers = [
  creature('trapper', trapperScript('the trapper')),
  creature('poacher', trapperScript('the poacher')),
];

// ---- its things ---------------------------------------------------------------------------

/** The Rex's ice, by graphic: each with its top a graphic on. */
const ICE = [6913, 6915, 6917, 6919];
const valleyOf = (thing: Thing) => thing.engine.service<ValleyOfOne>('valley-of-one');
const things = [
  item('enclosure door', {
    graphic: PEN_DOOR.graphic,
    since: 'tol',
    onUse: (door, by) => valleyOf(door)?.useDoor(door, by),
  }),
  // The Tyrannosaurus Rex's ice (game/creatures/named/trex.ts): whoever steps on it is frozen. It melts in
  // seconds, by a clock that is not kept: it and its top are never saved, so none is left lying by a restart.
  item('tyrannosaurus ice', {
    graphic: ICE[0]!,
    alsoGraphics: ICE.slice(1),
    since: 'tol',
    passing: true,
    onStep: (ice, who) => valleyOf(ice)?.iceStep(ice, who),
  }),
  item('tyrannosaurus ice top', {
    graphic: ICE[0]! + 1,
    alsoGraphics: ICE.slice(1).map((graphic) => graphic + 1),
    since: 'tol',
    passing: true,
  }),
  item('dragon turtle nest egg', {
    graphic: EGG.graphic,
    since: 'tol',
    onLook: () => ({ cliloc: 1112469 }),
  }),
];

// ---- the system -----------------------------------------------------------------------------

export interface ValleyOfOne {
  status(): ValleyStatus;
  /** Lays the nests and enclosures where the spawns keep them and none lies: how many were laid. */
  place(): number;
  /** Takes every nest and enclosure away, and what goes with them: how many. */
  remove(): number;
  useDoor(door: Thing, by: Being): void;
  /** A dig with a pick or shovel, asked before any mining (game/crafting/gathering.ts): true if it was the volcano's. */
  dig(by: Being, tool: Thing, wear: () => void): boolean;
  /** Where magic may not carry anyone: into or out of the volcano (magic.ts asks). */
  travelForbidden(how: string, spot: Spot): string | undefined;
  useTitleDeed(deed: Thing, by: Being): void;
  useCubStatuette(statuette: Thing, by: Being): void;
  /** The Tyrannosaurus Rex's ice cracking out from it (game/creatures/named/trex.ts). */
  crack(rex: Creature): void;
  iceStep(ice: Thing, who: Being): void;
  /** The kinds the spawns keep that this system lays itself. */
  kinds(): string[];
  /** For the tests and staff: the lava's stage now (0 while it rests). */
  lavaStage(): number;
  /** Lets the lava flow at once, as if its rest were over and someone were in the volcano. */
  flowLava(): boolean;
  /** Turns an enclosure's lock one way, as its window's arrows do (for the tests). */
  turnLock(by: Being, door: Thing, way: Way | 'pick'): void;
}

export interface ValleyStatus {
  era: boolean;
  nests: { placed: number; wanted: number; busy: number; resting: number };
  enclosures: { placed: number; wanted: number };
  cubs: { penned: number; freed: number };
  lava: { stage: number; nextFlow: number | null };
  rescued: { hatchlings: number; cubs: number; lavaRocks: number };
}

interface NestRec {
  point: string;
  at: Required<Spot>;
  pieces: number[];
  egg?: number;
}
interface PenRec {
  point: string;
  at: Required<Spot>;
  pieces: number[];
  door: number;
  path: number[];
}
interface NestState {
  focus?: number;
  poachers: Set<number>;
  hatchling?: number;
  hatching: boolean;
  restUntil: number;
  /** Who have saved this nest's hatchling. */
  done: Set<number>;
  cancelDeadline?: () => void;
}

const NEST_KIND = 'nestwithegg';
const PEN_KIND = 'cubenclosure';
const FOCUS_HUE = 0x35;
const LOCK_WINDOW = windowKind(0x7a51, import.meta.url, 'the enclosure lock');

/** An enclosure's lock, as plain values: the cells stepped, the next shown, and whether it may be picked. */
export interface LockView {
  stepped: readonly number[];
  /** The next cell of the path, shown once the lock is picked at. */
  hint?: number;
  /** Whether its user may try to pick it (Lockpicking). */
  pick: boolean;
}

/**
 * The Enclosure Locking Mechanism: its frame of the client's pictures, the
 * four by four lock, the button that picks at it for a Lockpicker, and the
 * directional controls (the game's 1 to 4, and 5 to pick).
 */
function lockSheet(view: LockView): Sheet<Way | 'pick'> {
  const sheet = new Sheet<Way | 'pick'>({
    width: 650,
    height: 500,
    frame: 0,
    kind: LOCK_WINDOW,
    at: [25, 25],
  });
  sheet
    .panel(50, 50, 550, 440, 2600)
    .panel(100, 75, 450, 90, 2600)
    .panel(90, 175, 270, 270, 2600)
    .panel(100, 185, 250, 250, 5120)
    .panel(370, 175, 178, 200, 5120)
    .picture(145, 95, 10451)
    .picture(435, 95, 10451)
    .picture(0, 50, 10400)
    .picture(0, 200, 10401)
    .picture(0, 360, 10402)
    .picture(565, 50, 10410)
    .picture(565, 200, 10411)
    .picture(565, 360, 10412)
    .picture(370, 175, 10452)
    .picture(370, 360, 10452)
    .picture(420, 250, 1417)
    .picture(440, 270, 2642)
    .cliloc(220, 90, 210, 16, 1156490) // <center>Enclosure Locking Mechanism</center>
    .cliloc(220, 112, 210, 16, 1153748) // <center>Use the Directional Controls to</center>
    .cliloc(220, 131, 210, 16, 1156491); // <center>Unlock the Enclosure</center>
  drawCircuit(sheet, {
    look: 'lock',
    side: 4,
    x: 110,
    y: 195,
    stepped: view.stepped,
    ...(view.hint !== undefined ? { hint: view.hint } : {}),
  });
  if (view.pick)
    sheet
      .cliloc(410, 415, 150, 32, 1156492) // Attempt to pick the enclosure lock
      .button(370, 415, 'pick', [4005, 4005], { id: 5 });
  return circuitPad(sheet, {
    look: 'lock',
    x: 413,
    y: 245,
    stands: (way) => way,
    ids: { up: 1, right: 2, down: 3, left: 4 },
  });
}

previews(
  'enclosure lock',
  {
    begun: { draw: () => lockSheet({ stepped: [0], pick: true }), leads: { pick: 'picked at' } },
    'picked at': () => lockSheet({ stepped: [0, 4, 5], hint: 9, pick: true }),
    'without Lockpicking': () => lockSheet({ stepped: [0, 1], pick: false }),
  },
  {
    description:
      "A trapper's enclosure in the Valley of One, on Pride of the Ambush: its lock stepped through from its first cell to its last; a wrong step springs its trap.",
    file: import.meta.url,
  },
);

const valley = system(
  'valley-of-one',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    after,
    every,
    onArrive,
    onDeath,
    onLogout,
    forbid,
    command,
  }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const terMurOpen = (): boolean => engine.maps().some((map) => map.id === TER_MUR && map.open);
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const holds = (who: Being, key: string): boolean => quests()?.holds(who, key) === true;
    /** How far along the first objective of someone's quest is, if they hold it. */
    const progressOf = (who: Being, key: string): number | undefined =>
      quests()
        ?.held(who)
        .find((q) => q.key === key)?.objectives[0]?.progress;
    const onStep = (who: Being, key: string): boolean => {
      const done = progressOf(who, key);
      return done !== undefined && done < RESCUES;
    };
    const counts = (): ValleyStatus['rescued'] =>
      store.get<ValleyStatus['rescued']>('rescued') ?? { hatchlings: 0, cubs: 0, lavaRocks: 0 };
    const tally = (what: keyof ValleyStatus['rescued']): void => {
      const now = counts();
      store.set('rescued', { ...now, [what]: now[what] + 1 });
    };
    /** One step further on a quest of five, as its tribe tells of it. */
    function advance(who: Being, key: string, cliloc: number): void {
      const done = progressOf(who, key);
      if (done === undefined || done >= RESCUES) return;
      quests()?.progress(who, key, 0, done + 1);
      if (done + 1 < RESCUES) {
        who.hear(0x5b6);
        who.tellCliloc(cliloc, undefined, { args: `${done + 1}\t${RESCUES}` });
      }
    }
    /** A message over someone, seen by them alone. */
    const over = (who: Being, cliloc: number, tint = FOCUS_HUE): void =>
      who.tellCliloc(cliloc, who, { hue: tint });
    /** A spot about another where someone may stand. */
    function spotNear(at: Spot & { map: number }, range: number, avoid?: (spot: Spot) => boolean) {
      for (let tries = 0; tries < 25; tries++) {
        const x = at.x + random(-range, range),
          y = at.y + random(-range, range);
        const z = engine.standableZ({ map: at.map, x, y });
        if (z !== undefined && !avoid?.({ x, y })) return { map: at.map, x, y, z };
      }
      return { map: at.map, x: at.x, y: at.y, z: at.z ?? 0 };
    }
    /** Takes a creature away by its serial, if it is still about: no body, no loot. */
    const takeAway = (serial: number): void => {
      const one = shard.being(serial);
      if (one && !one.isPlayer) engine.remove(one as Creature);
    };
    const harm = (target: Being, amount: number, kinds: Partial<Record<ResistKind, number>>) => {
      const combat = use<{
        harm(target: Being, amount: number, kinds: Partial<Record<ResistKind, number>>): void;
      }>('combat');
      if (combat) combat.harm(target, amount, kinds);
      else target.damage(amount);
    };

    // ---- the points the nests and enclosures stand at ------------------------------------

    type Point = ReturnType<typeof engine.spawnPoints>[number];
    const pointsOf = (kind: string): { point: Point; max: number }[] =>
      engine
        .spawnPoints()
        .filter((point) => point.map === TER_MUR)
        .flatMap((point) => {
          const entry = point.entries.find((one) => one.kind.toLowerCase() === kind);
          return entry ? [{ point, max: Math.max(1, Math.min(point.max, entry.max)) }] : [];
        });
    const nests = (): NestRec[] => store.get<NestRec[]>('nests') ?? [];
    const pens = (): PenRec[] => store.get<PenRec[]>('pens') ?? [];

    const fixedAt = (what: number | string, at: Required<Spot>, tint = 0): Thing | undefined => {
      const thing = shard.create(what, at);
      if (!thing) return undefined;
      thing.place(at);
      thing.setFixed(true);
      if (tint) thing.setHue(tint);
      return thing;
    };

    function layNest(point: Point): NestRec | undefined {
      const taken = nests().filter((one) => one.point === point.id);
      const at = spotNear(
        { map: TER_MUR, x: point.x, y: point.y, z: point.z },
        Math.max(0, point.range),
        (spot) =>
          taken.some(
            (one) => Math.max(Math.abs(one.at.x - spot.x), Math.abs(one.at.y - spot.y)) < 3,
          ),
      );
      const pieces: number[] = [];
      for (const [graphic, dx, dy, dz, tint] of NEST_PIECES) {
        const piece = fixedAt(graphic, { ...at, x: at.x + dx, y: at.y + dy, z: at.z + dz }, tint);
        if (piece) pieces.push(piece.serial);
      }
      if (pieces.length === 0) return undefined;
      const egg = layEgg(at);
      return { point: point.id, at, pieces, ...(egg !== undefined ? { egg } : {}) };
    }
    function layEgg(at: Required<Spot>): number | undefined {
      return fixedAt('dragon turtle nest egg', {
        ...at,
        x: at.x + EGG.dx,
        y: at.y + EGG.dy,
        z: at.z + EGG.dz,
      })?.serial;
    }

    function layPen(point: Point): PenRec | undefined {
      const taken = pens().filter((one) => one.point === point.id);
      const at = spotNear(
        { map: TER_MUR, x: point.x, y: point.y, z: point.z },
        Math.max(0, point.range),
        (spot) =>
          taken.some(
            (one) => Math.max(Math.abs(one.at.x - spot.x), Math.abs(one.at.y - spot.y)) < 5,
          ),
      );
      const pieces: number[] = [];
      for (const [graphic, dx, dy] of PEN_FENCE) {
        const piece = fixedAt(graphic, { ...at, x: at.x + dx, y: at.y + dy });
        if (piece) pieces.push(piece.serial);
      }
      const door = fixedAt('enclosure door', {
        ...at,
        x: at.x + PEN_DOOR.dx,
        y: at.y + PEN_DOOR.dy,
      });
      if (!door) {
        for (const serial of pieces) shard.thing(serial)?.remove();
        return undefined;
      }
      return {
        point: point.id,
        at,
        pieces,
        door: door.serial,
        path: [...LOCK_PATHS[random(0, LOCK_PATHS.length - 1)]!],
      };
    }

    function place(): number {
      if (!tol() || !terMurOpen()) return 0;
      let laid = 0;
      const nestList = [...nests()];
      for (const { point, max } of pointsOf(NEST_KIND))
        while (nestList.filter((one) => one.point === point.id).length < max) {
          store.set('nests', nestList);
          const made = layNest(point);
          if (!made) break;
          nestList.push(made);
          laid++;
        }
      store.set('nests', nestList);
      const penList = [...pens()];
      for (const { point, max } of pointsOf(PEN_KIND))
        while (penList.filter((one) => one.point === point.id).length < max) {
          store.set('pens', penList);
          const made = layPen(point);
          if (!made) break;
          penList.push(made);
          laid++;
        }
      store.set('pens', penList);
      for (const pen of penList) penCub(pen);
      store.set('laid', true);
      if (laid > 0) engine.announce('valley-of-one.placed', { placed: laid });
      return laid;
    }

    function remove(): number {
      let taken = 0;
      for (const nest of nests()) {
        dropNest(nest, false);
        taken++;
      }
      for (const pen of pens()) {
        dropPen(pen, false);
        taken++;
      }
      store.set('nests', []);
      store.set('pens', []);
      store.set('laid', false);
      for (const [cub] of freed) takeAway(cub);
      freed.clear();
      if (taken > 0) engine.announce('valley-of-one.placed', { removed: taken });
      return taken;
    }

    /** When a point short of nests or enclosures may have another, by its delay. */
    const due = new Map<string, number>();
    every(30, () => {
      if (!tol() || !terMurOpen() || store.get<boolean>('laid') !== true) return;
      const now = engine.now();
      let laid = false;
      for (const [kind, list] of [
        [NEST_KIND, nests()],
        [PEN_KIND, pens()],
      ] as const)
        for (const { point, max } of pointsOf(kind)) {
          const key = `${kind}:${point.id}`;
          if (list.filter((one) => one.point === point.id).length >= max) {
            due.delete(key);
            continue;
          }
          const when = due.get(key);
          if (when === undefined) {
            due.set(key, now + random(point.minDelay, point.maxDelay));
            continue;
          }
          if (when > now) continue;
          due.delete(key);
          if (kind === NEST_KIND) {
            const made = layNest(point);
            if (made) store.set('nests', [...nests(), made]);
          } else {
            const made = layPen(point);
            if (made) {
              store.set('pens', [...pens(), made]);
              penCub(made);
            }
          }
          laid = true;
        }
      if (laid) engine.announce('valley-of-one.placed', { placed: 1 });
    });

    // ---- the nests ------------------------------------------------------------------------

    const nestStates = new Map<string, NestState>();
    const nestKey = (nest: NestRec): string => String(nest.pieces[0]);
    const stateOf = (nest: NestRec): NestState => {
      let state = nestStates.get(nestKey(nest));
      if (!state) {
        state = { poachers: new Set(), hatching: false, restUntil: 0, done: new Set() };
        nestStates.set(nestKey(nest), state);
      }
      return state;
    };
    const nestOf = (key: string): NestRec | undefined =>
      nests().find((one) => nestKey(one) === key);

    function dropNest(nest: NestRec, again = true): void {
      const state = nestStates.get(nestKey(nest));
      state?.cancelDeadline?.();
      for (const serial of state?.poachers ?? []) takeAway(serial);
      if (state?.hatchling !== undefined) takeAway(state.hatchling);
      nestStates.delete(nestKey(nest));
      for (const serial of nest.pieces) shard.thing(serial)?.remove();
      if (nest.egg !== undefined) shard.thing(nest.egg)?.remove();
      if (again)
        store.set(
          'nests',
          nests().filter((one) => nestKey(one) !== nestKey(nest)),
        );
    }

    function sendPoachers(nest: NestRec, after: Being): void {
      const state = stateOf(nest);
      for (let i = 0; i < POACHERS; i++) {
        // Of the fight at the nest only, which a restart does not keep: not saved.
        const made = shard.spawn('poacher', spotNear(after, 2), { passing: true });
        if (!made) continue;
        made.data['nest'] = nestKey(nest);
        state.poachers.add(made.serial);
        made.attack(after);
      }
    }

    function rouse(nest: NestRec, who: Being): void {
      const state = stateOf(nest);
      state.focus = who.serial;
      who.reveal();
      sendPoachers(nest, who);
      const key = nestKey(nest);
      state.cancelDeadline = after(NEST_DEADLINE, () => {
        const now = nestOf(key);
        const kept = nestStates.get(key);
        if (!now || !kept) return;
        kept.cancelDeadline = undefined;
        // Still fought over: the nest is lost.
        if (kept.poachers.size > 0) return dropNest(now);
        kept.focus = undefined;
        kept.hatchling = undefined;
        kept.restUntil = 0;
      });
    }

    onArrive((who) => {
      if (!who.isPlayer || who.dead || who.map !== TER_MUR || !tol()) return;
      if (!inEodon(who) || !onStep(who, QUESTS.nest)) return;
      const now = engine.now();
      for (const nest of nests()) {
        if (Math.max(Math.abs(nest.at.x - who.x), Math.abs(nest.at.y - who.y)) > NEST_RANGE)
          continue;
        const state = stateOf(nest);
        if (state.restUntil > now || state.focus !== undefined) continue;
        if (state.done.has(who.serial) && Math.random() >= NEST_AGAIN) continue;
        rouse(nest, who);
      }
    });

    function poacherDown(victim: Being): void {
      const key = String(victim.data['nest'] ?? '');
      const nest = nestOf(key);
      const state = nestStates.get(key);
      if (!nest || !state || !state.poachers.delete(victim.serial) || state.poachers.size > 0)
        return;
      if (!state.hatching) {
        // The poachers beaten off, the egg hatches, and more come for the hatchling.
        state.hatching = true;
        after(random(HATCH_SECONDS[0], HATCH_SECONDS[1]), () => {
          const still = nestOf(key);
          if (!still || nestStates.get(key) !== state) return;
          // Not saved: a restart keeps nothing of the fight, and the nest has its egg again.
          const hatchling = shard.spawn(
            'dragon turtle hatchling',
            { ...still.at },
            { passing: true },
          );
          if (!hatchling) {
            // Nothing hatched: the nest is as it was before anyone came, its egg still in it.
            state.hatching = false;
            state.focus = undefined;
            return;
          }
          hatchling.data['untamable'] = true;
          hatchling.data['nest'] = key;
          hatchling.setHome(still.at, 2);
          state.hatchling = hatchling.serial;
          if (still.egg !== undefined) shard.thing(still.egg)?.remove();
          store.set(
            'nests',
            nests().map((one) => (nestKey(one) === key ? { ...one, egg: undefined } : one)),
          );
          sendPoachers(still, hatchling);
        });
        return;
      }
      // The second wave beaten off: the hatchling, if it lives, is safe.
      state.cancelDeadline?.();
      state.cancelDeadline = undefined;
      const hatchling = state.hatchling !== undefined ? shard.being(state.hatchling) : undefined;
      const focus = state.focus !== undefined ? shard.being(state.focus) : undefined;
      state.hatchling = undefined;
      state.focus = undefined;
      if (!hatchling || hatchling.dead) return dropNest(nest);
      state.restUntil = engine.now() + random(NEST_REST[0], NEST_REST[1]);
      if (focus) state.done.add(focus.serial);
      after(1, () => {
        if (focus && !focus.gone) {
          for (const listener of focus.watchers())
            listener.tellCliloc(1156496, focus, { hue: FOCUS_HUE }); // *The Hatchling safely burrows into the sand*
          if (focus.isPlayer && onStep(focus, QUESTS.nest)) {
            advance(focus, QUESTS.nest, 1156535); // You have rescued ~1_count~ of ~2_max~ Dragon Turtle Hatchlings.
            tally('hatchlings');
            engine.announce('valley-of-one.hatchling', { ...engine.describe(focus), nest: key });
          }
        }
        after(1, () => (hatchling as Creature).remove());
        after(EGG_BACK, () => {
          const now = nestOf(key);
          if (!now || now.egg !== undefined) return;
          const egg = layEgg(now.at);
          store.set(
            'nests',
            nests().map((one) => (nestKey(one) === key ? { ...one, egg } : one)),
          );
        });
        state.hatching = false;
      });
    }

    // ---- the enclosures -------------------------------------------------------------------

    /** Each enclosure's cub, by its door; and the freed cubs, by serial, with who freed them and when. */
    const penned = new Map<number, number>();
    const freed = new Map<number, { protector: number; since: number }>();
    const penOf = (door: Thing | number): PenRec | undefined => {
      const serial = typeof door === 'number' ? door : door.serial;
      return pens().find((one) => one.door === serial);
    };
    function penCub(pen: PenRec): void {
      const serial = penned.get(pen.door);
      if (serial !== undefined && shard.being(serial) && !shard.being(serial)!.dead) return;
      const at = { ...pen.at, x: pen.at.x + PEN_CUB.dx, y: pen.at.y + PEN_CUB.dy };
      const cub = shard.spawn('tiger cub', at);
      if (!cub) return;
      cub.data['penned'] = pen.door;
      cub.data['untamable'] = true;
      cub.setHome(at, 1);
      penned.set(pen.door, cub.serial);
    }
    function dropPen(pen: PenRec, again = true): void {
      for (const serial of pen.pieces) shard.thing(serial)?.remove();
      shard.thing(pen.door)?.remove();
      const cub = penned.get(pen.door);
      if (cub !== undefined && !freed.has(cub)) takeAway(cub);
      penned.delete(pen.door);
      if (again)
        store.set(
          'pens',
          pens().filter((one) => one.door !== pen.door),
        );
    }

    /** Where each at a lock has got to: the cells stepped, and whether the next is to be shown. */
    const locks = new Map<string, { cells: number[]; showNext: boolean }>();
    const lockKey = (by: Being, door: Thing): string => `${by.serial}:${door.serial}`;
    // One who leaves the game leaves their locks half picked: forgotten, to be begun afresh.
    onLogout(({ serial }) => {
      for (const key of [...locks.keys()]) if (key.startsWith(`${serial}:`)) locks.delete(key);
    });

    function useDoor(door: Thing, by: Being): void {
      if (!by.isPlayer || by.dead || !tol()) return;
      const pen = penOf(door);
      const at = door.spot;
      if (!pen || !at || by.map !== door.map || by.distanceTo(at) > 2 || !by.lineTo(door)) return;
      if (!holds(by, QUESTS.ambush)) return;
      locks.set(lockKey(by, door), { cells: [0], showNext: false });
      showLock(by, door);
    }

    function showLock(by: Being, door: Thing): void {
      const pen = penOf(door);
      const state = locks.get(lockKey(by, door));
      if (!pen || !state) return;
      const next = pen.path[state.cells.length];
      const hint = state.showNext ? next : undefined;
      // Shown once: the next is hidden again at the next step.
      state.showNext = false;
      lockSheet({
        stepped: state.cells,
        ...(hint !== undefined ? { hint } : {}),
        pick: by.baseSkill('Lockpicking') >= PICK_SKILL,
      }).showThen(by, (answer) => {
        if (answer) turnLock(by, door, answer.pressed);
      });
    }

    function turnLock(by: Being, door: Thing, way: Way | 'pick'): void {
      const pen = penOf(door);
      const key = lockKey(by, door);
      const state = locks.get(key);
      if (!pen || !state || !door.exists || by.dead) return;
      if (way === 'pick') {
        if (by.baseSkill('Lockpicking') >= PICK_SKILL) state.showNext = true;
        return showLock(by, door);
      }
      const current = state.cells[state.cells.length - 1]!;
      const pick = stepFrom(current, way);
      const next = pen.path[state.cells.length];
      if (pick === undefined || state.cells.includes(pick)) {
        // Off the grid, or a cell stepped already.
        by.hear(0x5b6);
        return showLock(by, door);
      }
      if (pick === next && pick === 15) return openPen(by, pen);
      if (pick === next) {
        state.cells.push(pick);
        by.hear(0x1f5);
        return showLock(by, door);
      }
      // A wrong step: the lock starts afresh, and its trap goes off.
      locks.delete(key);
      if (Math.random() < 0.5) {
        over(by, 1156493); // *A poisonous dart embeds itself into your neck!*
        engine.soundAt({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x22e);
        by.damage(random(DART[0], DART[1]));
        by.poison(3);
      } else {
        over(by, 1156494); // *You are ambushed by attacking trappers!*
        const inPen = (spot: Spot): boolean =>
          spot.x >= pen.at.x &&
          spot.x <= pen.at.x + 3 &&
          spot.y >= pen.at.y - 1 &&
          spot.y <= pen.at.y + 2;
        for (let i = 0; i < TRAPPERS; i++) {
          const trapper = shard.spawn('trapper', spotNear(by, 2, inPen), { passing: true });
          if (trapper) after(0.25, () => !by.dead && !by.gone && trapper.attack(by));
        }
      }
    }

    function openPen(by: Being, pen: PenRec): void {
      by.hear(0x3d);
      over(by, 1156501); // *You watch as the Tiger Cub safely returns to the Kurak Tribe*
      locks.delete(`${by.serial}:${pen.door}`);
      const serial = penned.get(pen.door);
      const cub = serial !== undefined ? (shard.being(serial) as Creature | undefined) : undefined;
      if (cub && !cub.dead) {
        delete cub.data['penned'];
        cub.data['protector'] = by.serial;
        cub.setHome({ map: TER_MUR, ...CUB_HOME }, 1);
        // On its way home it is of the moment: not saved, like the rescue it is part of.
        cub.setPassing(true);
        freed.set(cub.serial, { protector: by.serial, since: engine.now() });
      }
      penned.delete(pen.door);
      after(0.25, () => dropPen(pen));
    }

    // The freed cubs go home: each, once there, counts for whoever freed it.
    every(1, () => {
      const now = engine.now();
      for (const [serial, { protector, since }] of freed) {
        const cub = shard.being(serial) as Creature | undefined;
        if (!cub || cub.dead) {
          freed.delete(serial);
          continue;
        }
        if (now - since > CUB_LOST) {
          freed.delete(serial);
          cub.remove();
          continue;
        }
        if (cub.distanceTo({ x: CUB_HOME.x, y: CUB_HOME.y }) > CUB_HOME_RANGE) continue;
        freed.delete(serial);
        const who = shard.being(protector);
        if (who?.isPlayer && onStep(who, QUESTS.ambush)) {
          advance(who, QUESTS.ambush, 1156543); // You have rescued ~1_count~ of ~2_max~ tiger cubs.
          over(who, 1156501); // *You watch as the Tiger Cub safely returns to the Kurak Tribe*
          tally('cubs');
          engine.announce('valley-of-one.cub', { ...engine.describe(who) });
        }
        after(0.25, () => cub.remove());
      }
    });

    // ---- who may harm whom ---------------------------------------------------------------

    forbid('harm', (by, target) => {
      if (!tol() || target.isPlayer) return undefined;
      // A cub in its enclosure is out of reach; a freed one will not be hurt by its rescuer.
      if (target.kind === 'tigercub') {
        if (target.data['penned'] !== undefined) return true;
        if (
          target.data['protector'] === by.serial ||
          target.data['protector'] === by.master?.serial
        ) {
          by.tellCliloc(1156500, target, { hue: FOCUS_HUE }); // *The cub looks at you playfully. Your attack fails as you are overwhelmed by its cuteness*
          return true;
        }
      }
      // Another's pet or summons may not fight the Rex or the Ape.
      const quest =
        target.kind === 'trex' ? QUESTS.hunt : target.kind === 'greatape' ? QUESTS.ape : undefined;
      if (quest && !by.isPlayer && by.master?.isPlayer && !holds(by.master, quest)) return true;
      return undefined;
    });

    // ---- the volcano -------------------------------------------------------------------------

    let stage = 0;
    let nextFlow = 0;
    const burnt = new Map<number, number>();
    const inVolcano = (who: Being): boolean => who.map === TER_MUR && within(VOLCANO, who);
    const playersIn = (): Being[] =>
      shard.players().filter((who) => !who.dead && who.staffRank === 0 && inVolcano(who));
    /** Those the lava scorches: players and what serves them. */
    const scorched = (who: Being): boolean =>
      !who.dead && who.staffRank === 0 && (who.isPlayer || who.master?.isPlayer === true);

    function scorch(who: Being): void {
      const now = engine.now();
      if ((burnt.get(who.serial) ?? -1) + 1 > now) return;
      burnt.set(who.serial, now);
      after(0.25, () => {
        if (who.dead || who.gone) return;
        over(who, 1156497, 0x22); // *The flowing lava scorches you!*
        harm(who, random(LAVA_HARM[0], LAVA_HARM[1]), { fire: 100 });
      });
    }

    function flowLava(): boolean {
      if (stage > 0) return false;
      const people = playersIn();
      for (const who of people) over(who, 1156506, 0x21); // *The Volcano is becoming unstable!*
      stage = 1;
      engine.announce('valley-of-one.lava', { players: people.length });
      const advanceLava = (): void => {
        if (stage === 0) return;
        const { outer } = lavaAt(stage);
        const [vx, vy, vw, vh] = VOLCANO;
        const near = engine
          .beingsNear(
            { map: TER_MUR, x: vx + Math.floor(vw / 2), y: vy + Math.floor(vh / 2) },
            Math.ceil(Math.max(vw, vh) / 2),
          )
          .filter((who) => within(VOLCANO, who));
        for (const who of near) {
          if (who.isPlayer) who.hear(520);
          if (scorched(who) && inLava(stage, who)) scorch(who);
        }
        // The lava is shown about those in the volcano.
        for (const who of near.filter((one) => one.isPlayer))
          for (let dx = -12; dx <= 12; dx += 2)
            for (let dy = -12; dy <= 12; dy += 2) {
              const at = { x: who.x + dx, y: who.y + dy };
              if (!inLava(stage, at) || !within(outer, at)) continue;
              const z = engine.standableZ({ map: TER_MUR, ...at });
              if (z !== undefined) engine.sparkle({ map: TER_MUR, ...at, z }, 4847, 0);
            }
        if (stage >= LAVA_STAGES) {
          stage = 0;
          nextFlow = engine.now() + random(LAVA_REST[0], LAVA_REST[1]);
          burnt.clear();
          return;
        }
        stage++;
        after(LAVA_STEP, advanceLava);
      };
      after(LAVA_STEP, advanceLava);
      return true;
    }

    every(10, () => {
      if (!tol() || stage > 0 || engine.now() < nextFlow) return;
      if (playersIn().length === 0) {
        nextFlow = engine.now() + random(LAVA_REST[0], LAVA_REST[1]);
        return;
      }
      flowLava();
    });

    // Stepping into the lava burns as its passing does.
    onArrive((who) => {
      if (stage > 0 && scorched(who) && inVolcano(who) && inLava(stage, who)) scorch(who);
    });

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!tol() || (spot.map ?? 0) !== TER_MUR || !within(VOLCANO, spot)) return undefined;
      if (how === 'teleportFrom' || how === 'teleportTo') return undefined;
      if (how === 'recallFrom' || how === 'gateFrom') return 'You cannot travel from here.';
      if (how === 'mark') return 'Thy spell doth not appear to work...';
      return 'You are not allowed to travel there.';
    }

    function dig(by: Being, tool: Thing, wear: () => void): boolean {
      if (!tol() || !by.isPlayer || by.map !== TER_MUR || by.saved['mineStone'] !== true)
        return false;
      if (!within(VOLCANO_MINE, by)) return false;
      if (by.data['volcanoDig'] === true) {
        by.tell('You are already doing that.');
        return true;
      }
      by.data['volcanoDig'] = true;
      by.animate(11, 3);
      const sound = oneOf([0x125, 0x126]);
      after(0.9, () => !by.gone && by.sound(sound));
      after(1.6, () => {
        delete by.data['volcanoDig'];
        if (by.gone || by.dead) return;
        const quest = onStep(by, QUESTS.volcano);
        let found = false;
        if (quest && Math.random() < DIG_CHANCE) {
          const mining = by.skill('Mining');
          // Too hard below 90 (and so teaching nothing), certain at 100.
          if (by.checkSkill('Mining', (mining - 90) / 10)) {
            const roll = Math.random();
            if (roll < ELEMENTAL_CHANCE) {
              const elemental = shard.spawn('volcano elemental', spotNear(by, 1));
              elemental?.attack(by);
              by.tellCliloc(1156508); // Uh oh...that doesn't look like a lava rock!
              found = true;
            } else if (roll < ROCK_CHANCE) {
              by.tellCliloc(1156507, by, { hue: 1154 }); // *You uncover a lava rock and carefully store it for later!*
              advance(by, QUESTS.volcano, 1156539); // You have recovered ~1_count~ of ~2_max~ Lava Rocks.
              tally('lavaRocks');
              engine.announce('valley-of-one.lava-rock', { ...engine.describe(by) });
              found = true;
            }
          }
        }
        if (!found) by.tellCliloc(1156509, by, { hue: 0x3b2 }); // You loosen some dirt but fail to find anything.
        if (tool.exists) wear();
      });
      return true;
    }

    // ---- the Rex's ice --------------------------------------------------------------------

    const ofPlayers = (who: Being): boolean =>
      !who.dead && who.staffRank === 0 && (who.isPlayer || who.master?.isPlayer === true);
    /** Someone on the ice, frozen five to ten seconds, and the Rex's foe. */
    function freeze(rex: Being, who: Being): void {
      if (!ofPlayers(who) || rex.dead || rex.gone) return;
      if (engine.forbidden('harm', rex, who) !== undefined) return;
      who.paralyze(random(5, 10));
      engine.harmed(rex, who);
      (rex as Creature).attack(who);
    }
    function layIce(rex: Creature, at: Required<Spot>): void {
      if (rex.gone || rex.dead) return;
      const graphic = ICE[random(0, ICE.length - 1)]!;
      const ice = fixedAt('tyrannosaurus ice', at, 1152);
      if (!ice) return;
      engine.setGraphic(ice, graphic);
      ice.set('rex', rex.serial);
      const top = fixedAt('tyrannosaurus ice top', at, 1152);
      if (top && top.graphic !== graphic + 1) engine.setGraphic(top, graphic + 1);
      for (const who of shard.at(at)) freeze(rex, who);
      after(5, () => {
        if (ice.exists) ice.setHue(1153);
        if (top?.exists) top.setHue(1153);
        after(0.5, () => {
          if (ice.exists) ice.remove();
          if (top?.exists) top.remove();
        });
      });
    }
    /** The ice cracks out from the Rex ten tiles each of the four ways (to a spot up to eight aside), a tile every fifth of a second. */
    function crack(rex: Creature): void {
      if (rex.dead || rex.gone) return;
      for (const [ox, oy] of [
        [0, -10],
        [-10, 0],
        [0, 10],
        [10, 0],
      ] as const) {
        const aside = random(-8, 8);
        const to = { x: rex.x + (ox === 0 ? aside : ox), y: rex.y + (oy === 0 ? aside : oy) };
        const steps = Math.max(Math.abs(to.x - rex.x), Math.abs(to.y - rex.y));
        for (let i = 1; i <= steps; i++) {
          const x = Math.round(rex.x + ((to.x - rex.x) * i) / steps);
          const y = Math.round(rex.y + ((to.y - rex.y) * i) / steps);
          const z = engine.standableZ({ map: rex.map, x, y }) ?? rex.z;
          const at = { map: rex.map, x, y, z };
          after(0.01 + (i - 1) * 0.2, () => layIce(rex, at));
        }
      }
    }
    function iceStep(ice: Thing, who: Being): void {
      const rex = shard.being(Number(ice.data['rex']));
      if (rex) freeze(rex, who);
    }

    // ---- the rewards ---------------------------------------------------------------------

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const TITLE = 'Dinosaur Hunter';
      const titles = use<{ grantTitle(who: Being, title: number | string): boolean }>(
        'collections',
      );
      const held = Array.isArray(by.saved['rewardTitles'])
        ? (by.saved['rewardTitles'] as unknown[])
        : [];
      const granted = titles
        ? titles.grantTitle(by, TITLE)
        : !held.includes(TITLE) && (by.save('rewardTitles', [...held, TITLE]), true);
      if (!granted) return by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: TITLE }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    }

    function useCubStatuette(statuette: Thing, by: Being): void {
      const statuettes = use<{ use(statuette: Thing, by: Being): void }>('statuettes');
      if (statuette.data['cubGiven'] === true || !tol()) return statuettes?.use(statuette, by);
      const pets = use<{
        adopt(pet: Creature, master: Being): void;
        bond(pet: Being): boolean;
        handsFull(master: Being): number;
        readonly hands: number;
      }>('pets');
      const locked = statuette.data['lockedDown'] !== undefined && statuette.spot !== undefined;
      // The cub is the house owner's to have, as turning the statuette on and off is: a guest is told so.
      const house =
        locked && statuette.map !== undefined
          ? engine.houseAt({ map: statuette.map, ...statuette.spot! })
          : undefined;
      if (
        locked &&
        (!house ||
          !(
            use<{ owns(by: Being, house: number): boolean }>('houses')?.owns(by, house.serial) ??
            false
          ))
      )
        return by.tellCliloc(502691); // You must be the owner to use this.
      // A follower's room free, however many the shard allows.
      if (!locked || !pets || pets.handsFull(by) >= pets.hands)
        return statuettes?.use(statuette, by);
      const ahead = [
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [-1, -1],
      ][by.facing & 7]!;
      const x = by.x + ahead[0]!,
        y = by.y + ahead[1]!;
      const z = engine.standableZ({ map: by.map, x, y });
      const at =
        z !== undefined ? { map: by.map, x, y, z } : { map: by.map, x: by.x, y: by.y, z: by.z };
      const cub = shard.spawn('tiger cub', at);
      if (!cub) return;
      pets.adopt(cub, by);
      pets.bond(cub);
      statuette.set('cubGiven', true);
      engine.announce('valley-of-one.statuette', { ...engine.describe(by), cub: cub.serial });
    }

    // ---- deaths --------------------------------------------------------------------------

    onDeath((victim) => {
      if (victim.isPlayer) return;
      if (victim.kind === 'poacher' && victim.data['nest'] !== undefined) poacherDown(victim);
    });

    // ---- staff ---------------------------------------------------------------------------

    function status(): ValleyStatus {
      const now = engine.now();
      const states = nests().map((nest) => nestStates.get(nestKey(nest)));
      return {
        era: tol(),
        nests: {
          placed: nests().length,
          wanted: pointsOf(NEST_KIND).reduce((sum, one) => sum + one.max, 0),
          busy: states.filter((one) => one?.focus !== undefined).length,
          resting: states.filter((one) => (one?.restUntil ?? 0) > now).length,
        },
        enclosures: {
          placed: pens().length,
          wanted: pointsOf(PEN_KIND).reduce((sum, one) => sum + one.max, 0),
        },
        cubs: { penned: penned.size, freed: freed.size },
        lava: { stage, nextFlow: stage > 0 ? null : Math.max(0, Math.ceil(nextFlow - now)) },
        rescued: counts(),
      };
    }

    command('valleyofone', {
      access: 'gm',
      usage: 'valleyofone [place | remove | lava]',
      help: "[valleyofone (place | remove | lava): the Valley of One's nests, enclosures and the volcano's lava.",
      run(by: Being, args: string[]) {
        if (args[0] === 'place') return by.tell(`Laid ${place()} nests and enclosures.`);
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} nests and enclosures.`);
        if (args[0] === 'lava')
          return by.tell(flowLava() ? 'The lava flows.' : 'The lava is flowing already.');
        const s = status();
        by.tell(
          `The Valley of One: ${s.nests.placed} of ${s.nests.wanted} nests (${s.nests.busy} fought over), ${s.enclosures.placed} of ${s.enclosures.wanted} enclosures, ${s.cubs.freed} cubs on their way home; the lava ${s.lava.stage > 0 ? `at stage ${s.lava.stage}` : 'resting'}.`,
        );
      },
    });

    provide('valley-of-one', {
      status,
      place,
      remove,
      useDoor,
      dig,
      travelForbidden,
      useTitleDeed,
      useCubStatuette,
      crack,
      iceStep,
      kinds: () => [NEST_KIND, PEN_KIND],
      lavaStage: () => stage,
      flowLava,
      turnLock,
    } satisfies ValleyOfOne);

    // The enclosures' cubs are saved: each is known again by the door of its enclosure written on it. One of an
    // enclosure no longer there, or a second for one, is taken away. A cub freed, poachers, trappers and a
    // hatchling are not saved, being of a rescue or a fight a restart does not keep.
    for (const cub of engine.creaturesOfKind((kind) => kind === 'tigercub')) {
      const door = cub.data['penned'];
      if (typeof door !== 'number' || cub.dead) continue;
      if (penned.has(door) || !penOf(door)) engine.remove(cub);
      else penned.set(door, cub.serial);
    }

    // Laid as the scripts are read, where Ter Mur is open and none lies yet; an enclosure without its cub has one.
    after(0, () => {
      if (store.get<boolean>('laid') !== false && nests().length === 0 && pens().length === 0)
        place();
      else {
        for (const pen of pens()) penCub(pen);
        // A nest whose egg had hatched as the server stopped has its egg again: its hatchling is not kept.
        const hasEgg = (nest: NestRec): boolean =>
          nest.egg !== undefined && shard.thing(nest.egg)?.exists === true;
        if (nests().some((nest) => !hasEgg(nest)))
          store.set(
            'nests',
            nests().map((nest) => (hasEgg(nest) ? nest : { ...nest, egg: layEgg(nest.at) })),
          );
      }
    });
  },
  {
    about:
      "The Valley of One, from Time of Legends: Hawkwind's and Sir Geoffrey's quests to unite the tribes of Eodon, and the tribes' own: the Rex, the dragon turtle nests and their poachers, the volcano's lava rocks, the tiger cubs' enclosures and the Great Ape.",
    since: 'tol',
    // A cub, the Rex and the Ape are refused in the valley's words (the cub's playful look told), before a calmed creature's.
    before: ['barding'],
  },
);

export default [...givers, ...trappers, ...things, valley];
