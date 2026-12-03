import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { earnedBy } from '../../items/_artifacts.ts';
import {
  ANKH_AT,
  ARMIES,
  ARMY_COMES_SECONDS,
  ARTIFACTS_PER_MASTER,
  BLESSED_MEDALLION_HUE,
  BOX_REACH,
  CASTLE_AT,
  CASTLE_DOOR,
  CASTLE_DOORS,
  CASTLE_HALL,
  CHAOS_SHRINES,
  CHEST_FRAGMENT_CHANCE,
  CLOAK_ARMIES,
  CREDIT_RANGE,
  FELLOWSHIP,
  FELUCCA,
  FRAGMENTS_PER_BATTLE,
  GHOSTS_AT,
  GHOST_HOURS,
  GHOST_RANGE,
  GHOST_WORDS,
  HAWKWIND_AT,
  HAWKWIND_HEARS,
  HAWKWIND_HUE,
  HAWKWIND_SAYS,
  HAWKWIND_SAYS_SECONDS,
  HENCHMAN_RANGE,
  HENCHMEN,
  ILSHENAR,
  IVERS_AT,
  JACK_CORPSE,
  LUTES,
  MASTERS,
  MASTER_LEASH,
  NIGHT_HOURS,
  NOON,
  NOTES,
  SANDALWOOD_BOX,
  SECRET_DOOR,
  SHAMINO_AT,
  SHERRY_AT,
  SHRINES,
  SINK_SECONDS,
  SPECIALS,
  STRONGBOX_AT,
  STRONGBOX_TABLE,
  TABARD_ARMIES,
  TIME_GATE_AT,
  TIME_LORD_AT,
  TRAMMEL,
  WELL_ARRIVAL,
  WELL_EXIT,
  WELL_EXIT_TO,
  WELL_OF_SOULS,
  WHIRLPOOL,
  WRECK_AT,
  WRECK_BOOK,
  WRECK_SHIP,
  inRect,
  shrineByFloor,
  shrineByHue,
  shrineOf,
  specialtyOf,
  type Point,
  type ShrineDef,
} from './_data.ts';
import {
  CASTLE,
  CASTLE_CARPET,
  CASTLE_DAY,
  CASTLE_NIGHT,
  IVERS_ROUNDING,
  WRECK,
  type Piece,
} from './_decoration.ts';
import type { SeasonalEvent } from '../seasonal-events/_data.ts';
import {
  Sheet,
  confirmSheet,
  confirmThen,
  previews,
  windowKind,
  type ConfirmOptions,
} from '../../_ui/index.ts';
import { gameTime } from '../../items/clocks.ts';
import type { Mounts } from '../../creatures/mounts.ts';

/**
 * Jolly Roger, from Endless Journey: Publish 107 (3 December 2019), with
 * Publish 108's renouncing (24 March 2020). On by default, as it stayed in
 * the game, or off; listed among the seasonal events. While it runs, on
 * Trammel and Felucca (Felucca alone for a world without Trammel) and in
 * Ilshenar:
 *
 * - **The adventure** the Town Cryer's "Admiral Jack Shipwrecked! Shrines &
 *   Virtue Crumble!" (1159346) begins. Admiral Jack's wreck lies frozen north
 *   of Moonglow, his book beside it and his corpse, which Forensic
 *   Evaluation reads (1159356), "the corpse clutches an amulet". The book's
 *   words are jumbled (1159310) but to one wearing a Fellowship medallion
 *   (Forsaken Foes', Publish 106): "We set sail for Iver's Rounding West of
 *   Skara Brae" (1159311). There, at the Well of Souls' edge, Shamino's
 *   spirit tells of the Forgotten King, the wedding set for noon at Castle
 *   Sallé Dacil and his gift, a sandalwood box (1159379); and from midnight
 *   to four by the game's clock five ghosts walk near him, each with a
 *   memory (1159348 to 1159352), one of them of Iolo's scale, "C4 D E F G A
 *   B C5". Each speaks only to one wearing a medallion (else 1159380). In
 *   Castle British Sherry the Mouse (1159381) sits by eight lutes, each tuned
 *   to a note of the scale ("*You strum the lute, it is tuned to ~1_NOTE~*",
 *   1159341): played in the scale's order they unlock her strongbox (1159342),
 *   which gives each character the Sheet Music for Stones once (1159343),
 *   and the lutes are tuned afresh. A wrong note starts the scale again.
 *   The sheet music tunes a lute (anyone's: a bard's, or a tinker's with its
 *   maker's mark) to Stones (1159413). Sherry speaks of "a secret door in
 *   Ilshenar": it leads one wearing a medallion into Castle Sallé Dacil
 *   (else 1159385), dressed for the wedding by day and by night from nine to
 *   midnight. Played by the sandalwood box at noon, the lute tuned to Stones
 *   blesses the medallion worn (hued 1151, the Forgotten King's blessing)
 *   and opens the way to the Well of Souls; at another hour, 1159382. A
 *   blessed medallion passes thereafter by the Well's edge at Iver's Rounding.
 * - **The Well of Souls**, where no rune is marked nor gate opened: Hawkwind
 *   the Time Lord, bound there, tells of the Fellowship and the fragments
 *   (1159386); another Hawkwind speaks of the Time Gate to those who come near.
 *   The Ankh of Sacrifice behind him gives the Tabard of Virtue, and the
 *   eight representations of the virtues about him the Cloak of the Virtuous.
 * - **Mysterious fragments** (1159025), each of one shrine's colour, lie in a
 *   tenth of the treasure maps' chests (game/features/treasure-maps/forgotten-treasures.ts asks). Laid on
 *   the floor of the shrine of its colour while no battle is fought there,
 *   one sinks (1159028; five seconds on, 1159029) and counts to its layer.
 *   The eighth at a shrine, of anyone's, lures an army out five seconds on.
 * - **Shrine battles**: three masters in three of the shrine's zones, each a
 *   master of one of ten armies ("Master of Dragons", 1154196 on) with ten
 *   henchmen of it about, leashed to where they came; a master is "covered
 *   with treasure guardian's magical power" (1071372) until its henchmen
 *   fall. Masters are of eleven specialties (swordsman, fencer, macer,
 *   archer, wizard, sampire, necromancer, assassin, bard, rogue, mystic),
 *   20,000 to 25,000 hit points, back home if drawn twenty tiles away; a
 *   macer pulls a player to it, a wizard nukes or dismounts, a rogue or
 *   assassin hides, a sampire's blows drink. Each player with a right to a
 *   master's loot within twenty tiles has bested an army at that shrine,
 *   and has one to three Fellowship minor artifacts ("~1_ITEM~ bearing the
 *   Fellowship Insignia", 1159317, of 2751; 1159318). The battle ends with
 *   its last master; what is left of its henchmen goes.
 * - **The virtue title**: the shrine one has laid most fragments at gives a
 *   title on one's tooltip ("The Valiant", 1159320 on). "I renounce virtue"
 *   said at the Chaos Shrine takes it away, asked first (1159452, 1159453);
 *   a fragment laid at any shrine gives it back.
 * - **The rewards**: at the ankh, one whose title's shrine has seen eight of
 *   their armies bested claims the Tabard of Virtue once (1159363 to
 *   1159367), named and coloured for it ("Tabard of ~1_VIRTUE~", 1159369),
 *   for every race; fewer, "Thou art virtuous, but have not truly fought for
 *   ~1_VIRTUE~" (1159370; under three, 1159362; no title, 1159361). The
 *   tabard takes on a Hawkwind's Robe's properties, the robe destroyed
 *   (1159368; neither in the pack's top, 1159371 or 1159372). Three armies
 *   bested at every shrine, and each representation approached in turn
 *   ("*Thou are truly Valiant...*", 1159328), gives the Cloak of the
 *   Virtuous once (1159339), for humans and elves.
 *
 * Staff: "[jollyroger", the panel's World page and `POST
 * /api/world/jolly-roger` (place or take away what it raises, lure an army
 * out at a shrine, end a battle, set a player's fragments or armies, give a
 * fragment). Told: jolly-roger.placed, .removed, .laid, .battle, .bested,
 * .won, .ended, .title, .renounced, .tabard, .converted, .cloak, .music and
 * .blessed. Kept: the fragments laid at each shrine and its battle (the
 * store), and each character's fragments, armies, title and rewards.
 *
 * Not followed from the reference server: a master's fall crediting its top
 * damager twice (and a lone player two armies) and never "1 to 3 minor
 * artifacts"; the tenth army (Nature's) never chosen; a battle's left-over
 * henchmen killed, leaving their loot; the title kept by a rule that keeps
 * the first shrine's however many fragments go elsewhere; the cloak given on
 * the first representation approached; a medallion's blessing that nothing
 * gives; the strongbox opened to all once unlocked; a full pack's tabard
 * promised and never given (it waits here until there is room).
 *
 * Left out, for want of a source: what the game asked at the castle beyond
 * "enter when the time is right, go to the correct place, and use the
 * purchased item" (the box, noon and the lute are the client's own words
 * and the stories'); "A Voice from the Past" (1159383, nowhere placed);
 * Hawkwind's Robe's personal blessing (no personal blessing exists here).
 */

/** What this system offers under the name "jolly-roger". */
export interface JollyRoger {
  running(): boolean;
  /** A treasure map's chest as it is filled: a fragment, one time in ten. */
  chestFragment(chest: Thing): void;
  /** A new fragment's colour: one shrine's at random. */
  fragmentHue(): number;
  readFragment(fragment: Thing, by: Being): void;
  /** A fragment put down on the ground. */
  fragmentLaid(fragment: Thing, by: Being): void;
  readMusic(music: Thing, by: Being): void;
  readWreckBook(book: Thing, by: Being): void;
  forensics(by: Being, thing: Thing): boolean;
  strum(lute: Thing, by: Being): void;
  openStrongbox(box: Thing, by: Being): void;
  trapDoor(door: Thing, by: Being): void;
  whirlpool(by: Being): void;
  leaveWell(by: Being): void;
  ankh(by: Being): void;
  /** One of the quest's people double-clicked: Shamino, a ghost, Sherry, Hawkwind. */
  talk(self: Creature, by: Being): void;
  hawkwindNotices(self: Creature, who: Being): void;
  masterThinks(self: Creature): void;
  beingTooltip(who: Being): readonly TooltipLine[];
  /** Whether someone wears a Fellowship medallion, and whether it bears the Forgotten King's blessing. */
  medallion(who: Being): { worn: boolean; blessed: boolean };
  /** Lures an army out at a shrine now. */
  battle(map: number, shrine: string): boolean;
  endBattle(map: number, shrine: string): boolean;
  /** A character's part in it. */
  record(who: Being): Record_;
  setRecord(who: Being, change: Partial<Record_>): void;
  place(): number;
  remove(): number;
  status(): JollyRogerStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  seasonalEvent(): SeasonalEvent;
}

/** A character's part: fragments laid and armies bested at each shrine, the title, the rewards and the representations approached. */
export interface Record_ {
  fragments: Record<string, number>;
  armies: Record<string, number>;
  title?: string;
  renounced?: boolean;
  tabard?: boolean;
  cloak?: boolean;
  approached?: string[];
  music?: boolean;
}

export interface JollyRogerStatus {
  setting: string;
  running: boolean;
  placed: boolean;
  maps: number[];
  shrines: {
    map: number;
    shrine: string;
    virtue: string;
    fragments: number;
    battle: {
      masters: {
        serial: number;
        army: string;
        specialty: string;
        blessed: boolean;
        henchmen: number;
        hits: number;
      }[];
    } | null;
  }[];
  ghosts: number;
  castleDressed: 'day' | 'night' | null;
  players: {
    serial: number;
    name: string;
    title: string | null;
    fragments: number;
    armies: number;
    tabard: boolean;
    cloak: boolean;
  }[];
}

interface Battle {
  masters: { serial: number; army: number; henchmen: number[] }[];
}
interface Placed {
  things: number[];
  /** The people it keeps standing, by kind and spot. */
  people: { kind: string; map: number; x: number; y: number; z: number; serial?: number }[];
  /** The castle hall's decoration of the hour, and the carpet. */
  hall?: { night: boolean; things: number[]; carpet: number[] };
  /** The lutes of each map's Castle British, in their places' order. */
  lutes: Record<string, number[]>;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string | undefined): string =>
  (kind ?? '').toLowerCase().replace(/[\s']+/g, '');
const RECORD = 'jollyRoger';
const MEDALLIONS = new Set([0xa429, 0xa42a]);
const NECK = 10;
const MASTER = 'shrinemaster';
const GHOST = 'jollyrogerghost';

interface LootRevamp {
  generate(
    thing: Thing,
    options: { budget: number; luck?: number; prefix?: number; suffix?: number },
  ): void;
  clear(thing: Thing): void;
  luckOf(who: Being): number;
}
interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
  ): Thing | undefined;
}
interface Combat {
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
}

// ---- the windows, each drawn from what it shows --------------------------------------------------

const FRAGMENT_WINDOW = windowKind(0x4a01, import.meta.url, 'a mysterious fragment read');
const RENOUNCE_WINDOW = windowKind(0x4a02, import.meta.url, 'renouncing a virtue title');
const ANKH_WINDOW = windowKind(0x4a03, import.meta.url, "the Well of Souls' ankh: the reward");
const CLAIM_WINDOW = windowKind(0x4a04, import.meta.url, 'claiming the Tabard of Virtue');
const CONVERT_WINDOW = windowKind(0x4a05, import.meta.url, "converting Hawkwind's robe");
const MUSIC_WINDOW = windowKind(0x4a06, import.meta.url, 'the sheet music for Stones read');
const WRECK_BOOK_WINDOW = windowKind(0x4a07, import.meta.url, 'the shipwreck book read');
const CORPSE_WINDOW = windowKind(0x4a08, import.meta.url, "Admiral Jack's corpse examined");
const SPIRIT_WINDOW = windowKind(0x4a09, import.meta.url, 'a spirit of the Well of Souls');
const HAWKWIND_WINDOW = windowKind(0x4a0a, import.meta.url, 'Hawkwind the Time Lord');

/** The Shrine Battle Virtue Title given up, at a Chaos shrine. */
const RENOUNCE: ConfirmOptions = {
  title: { cliloc: 1159452 }, // Shrine Battle Virtue Title
  text: { cliloc: 1159453 }, // You are about to renounce...
  kind: RENOUNCE_WINDOW,
};
/** The Tabard of Virtue claimed. */
const CLAIM: ConfirmOptions = {
  title: { cliloc: 1159367 },
  text: { cliloc: 1159366 },
  kind: CLAIM_WINDOW,
};
/** Hawkwind's robe's properties put on a Tabard of Virtue. */
const CONVERT: ConfirmOptions = {
  title: { cliloc: 1159367 },
  text: { cliloc: 1159368 },
  kind: CONVERT_WINDOW,
};

/** What a mysterious fragment read shows: the fragment as it is (its shrine's colour). */
export interface FragmentView {
  graphic: number;
  hue: number;
}

/** A mysterious fragment read: the fragment, its name, where it was found, and its tale. */
const fragmentSheet = (view: FragmentView): Sheet<never> =>
  new Sheet<never>({ width: 454, height: 400, frame: 0x24a4, kind: FRAGMENT_WINDOW })
    .item(75, 120, view.graphic, { hue: view.hue })
    .cliloc(177, 50, 250, 18, 1114513, { args: '#1159025', color: 0x3442 }) // mysterious fragment
    .cliloc(177, 77, 250, 36, 1114513, { args: '#1159026', color: 0x3442 }) // Recovered from a Treasure Chest
    .cliloc(177, 122, 250, 228, 1159027, { color: 0xc63, back: true, scroll: true });

/** The ankh in the Well of Souls to one who has fought for their virtue: Claim Reward, or Convert Existing Reward; the tabard in the virtue's colour. */
const ankhSheet = (hue: number): Sheet<'claim' | 'convert'> =>
  new Sheet<'claim' | 'convert'>({ width: 370, height: 470, frame: 0x6db, kind: ANKH_WINDOW })
    .item(145, 70, 0x2)
    .item(145, 50, 0x376f)
    .item(167, 70, 0x3)
    // The eight virtues' symbols, four down each side of the ankh.
    .item(75, 160, 0xa517)
    .item(50, 110, 0xa519)
    .item(50, 60, 0xa51b)
    .item(75, 20, 0xa51d)
    .item(250, 20, 0xa520)
    .item(275, 60, 0xa522)
    .item(275, 110, 0xa524)
    .item(250, 160, 0xa526)
    .cliloc(10, 250, 350, 72, 1114513, { args: '#1159363', color: 0x43ff }) // Your devotion to virtue has been rewarded...
    .button(10, 337, 'claim', [0x15e1, 0x15e5], { id: 1 })
    .cliloc(35, 337, 150, 34, 1159364, 0x7fff) // Claim Reward
    .button(185, 337, 'convert', [0x15e1, 0x15e5], { id: 2 })
    .cliloc(210, 337, 200, 34, 1159365, 0x7fff) // Convert Existing Reward
    .item(50, 375, 0xa412, { hue })
    .item(200, 375, 0x7816)
    .picture(250, 370, 0x1196)
    .item(300, 385, 0xa412, { hue });

/** The sheet music for Stones read. */
const musicSheet = (): Sheet<never> =>
  new Sheet<never>({ width: 454, height: 400, frame: 0x24a4, kind: MUSIC_WINDOW })
    .item(75, 120, 0xebf)
    .cliloc(177, 50, 250, 18, 1114513, { args: '#1159343', color: 0x3442 }) // Sheet Music for Stones
    .cliloc(177, 77, 250, 36, 1114513, { args: '#1159344', color: 0x3442 }) // Recovered from a Strongbox in Castle British with a Musical Lock
    .cliloc(177, 122, 250, 228, 1159345, { color: 0xc63, back: true, scroll: true });

/** The shipwreck book read, by one wearing a Fellowship medallion. */
const wreckBookSheet = (): Sheet<never> =>
  new Sheet<never>({ width: 500, height: 660, frame: 0, kind: WRECK_BOOK_WINDOW })
    .picture(0, 0, 0x761c)
    .cliloc(115, 30, 350, 600, 1159311, { color: 0x1, scroll: true });

/** Admiral Jack's frozen corpse, by Forensic Evaluation. */
const corpseSheet = (): Sheet<never> =>
  new Sheet<never>({ width: 454, height: 400, frame: 0x24a4, kind: CORPSE_WINDOW })
    .item(30, 120, 0xa52b)
    .cliloc(177, 50, 250, 18, 1114513, { args: '#1126303', color: 0x3442 })
    .cliloc(177, 77, 250, 273, 1159356, { color: 0xc63, back: true, scroll: true }); // The corpse is frozen solid...

/** A spirit's words to one wearing a medallion: its picture, and what it says. */
const spiritSheet = (picture: number, words: number): Sheet<never> =>
  new Sheet<never>({ width: 570, height: 295, frame: 0x2454, kind: SPIRIT_WINDOW })
    .picture(0, 0, picture)
    .cliloc(335, 24, 223, 261, words, { color: 0xc63, scroll: true });

/** Hawkwind the Time Lord's words. */
const hawkwindSheet = (): Sheet<never> =>
  new Sheet<never>({ width: 454, height: 640, frame: 0x24a4, kind: HAWKWIND_WINDOW })
    .picture(60, 40, 0x6d2)
    .cliloc(27, 389, 398, 18, 1114513, { args: '#1159387', color: 0xc63 }) // Hawkwind
    .cliloc(27, 416, 398, 174, 1159386, { color: 0xc63, scroll: true });

// ---- previews -----------------------------------------------------------------------------------

const JOLLY_ROGER = "Endless Journey's Jolly Roger (Publish 107)";

previews(
  'mysterious fragment',
  Object.fromEntries(
    SHRINES.slice(0, 3).map((shrine) => [
      `of ${shrine.virtue}`,
      () => fragmentSheet({ graphic: 0x1f13, hue: shrine.hue }),
    ]),
  ),
  {
    description: `${JOLLY_ROGER}: a mysterious fragment from a treasure chest read, in its shrine's colour.`,
    file: import.meta.url,
  },
);

previews(
  'well of souls ankh',
  Object.fromEntries(
    SHRINES.slice(0, 2).map((shrine) => [
      `fought for ${shrine.virtue}`,
      {
        draw: () => ankhSheet(shrine.hue),
        leads: {
          claim: { window: 'tabard of virtue claimed', preview: 'the question' },
          convert: { window: "hawkwind's robe converted", preview: 'the question' },
        },
      },
    ]),
  ),
  {
    description: `${JOLLY_ROGER}: the ankh in the Well of Souls, to one who has fought enough armies for their virtue: the Tabard of Virtue, or a Hawkwind's robe's properties put on one.`,
    file: import.meta.url,
  },
);

previews(
  'tabard of virtue claimed',
  { 'the question': () => confirmSheet(CLAIM) },
  {
    description: `${JOLLY_ROGER}: the Tabard of Virtue claimed at the ankh.`,
    file: import.meta.url,
  },
);

previews(
  "hawkwind's robe converted",
  { 'the question': () => confirmSheet(CONVERT) },
  {
    description: `${JOLLY_ROGER}: a Hawkwind's robe's properties put on the Tabard of Virtue in the pack.`,
    file: import.meta.url,
  },
);

previews(
  'virtue title renounced',
  { 'the question': () => confirmSheet(RENOUNCE) },
  {
    description: `${JOLLY_ROGER}: "I renounce virtue" said at a Chaos shrine, by one with a virtue title.`,
    file: import.meta.url,
  },
);

previews(
  'sheet music for stones',
  { read: () => musicSheet() },
  {
    description: `${JOLLY_ROGER}: the sheet music for Stones read, before a lute is chosen to tune to it.`,
    file: import.meta.url,
  },
);

previews(
  'shipwreck book',
  { read: () => wreckBookSheet() },
  {
    description: `${JOLLY_ROGER}: Admiral Jack's shipwreck book, read by one wearing a Fellowship medallion.`,
    file: import.meta.url,
  },
);

previews(
  "admiral jack's corpse",
  { examined: () => corpseSheet() },
  {
    description: `${JOLLY_ROGER}: Admiral Jack's frozen corpse at the wreck, by Forensic Evaluation.`,
    file: import.meta.url,
  },
);

previews(
  'well of souls spirit',
  {
    Shamino: () => spiritSheet(0x9d3d, 1159379),
    'Sherry the Mouse': () => spiritSheet(0x9cd6, 1159381),
    'a ghost': () => spiritSheet(0x6d2, GHOST_WORDS[0]),
  },
  {
    description: `${JOLLY_ROGER}: the spirits' words to one wearing a Fellowship medallion.`,
    file: import.meta.url,
  },
);

previews(
  'hawkwind the time lord',
  { 'his words': () => hawkwindSheet() },
  { description: `${JOLLY_ROGER}: Hawkwind the Time Lord spoken to.`, file: import.meta.url },
);

export default system(
  'jolly-roger',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    every,
    after,
    onDeath,
    onHandle,
    onLogout,
    onSpeech,
    forbid,
    region,
    command,
  }) => {
    const mine = settings({
      running: {
        label: 'Jolly Roger',
        help: "Endless Journey's Jolly Roger (Publish 107): Admiral Jack's wreck and the adventure to the Well of Souls, mysterious fragments in treasure chests, and the shrine battles they lure out, with the Tabard of Virtue and the Cloak of the Virtuous. On, as it stayed in the game, or off.",
        type: 'choice',
        default: 'on',
        options: ['off', 'on'],
      },
    });
    const ej = (): boolean => engine.era.atLeast('ej');
    // On or off, with no season: not the scheduler's, which keeps the seasons of a part of each year.
    const running = (): boolean => ej() && mine.running === 'on';
    const open = (id: number): boolean => engine.maps().some((one) => one.id === id && one.open);
    /** Trammel and Felucca, or Felucca alone for a world without Trammel. */
    const britannias = (): number[] => [TRAMMEL, FELUCCA].filter(open);
    const spotOf = ([x, y, z]: Point, map: number): Required<Spot> & { map: number } => ({
      map,
      x,
      y,
      z,
    });
    /** Where a thing lies on the ground, with its map. */
    const lying = (thing: Thing): (Required<Spot> & { map: number }) | undefined => {
      const at = thing.spot;
      return at && thing.map !== undefined
        ? { map: thing.map, x: at.x, y: at.y, z: at.z ?? 0 }
        : undefined;
    };
    /**
     * One of a battle's creatures by a serial kept. A battle's creatures are of the moment and not
     * saved: what was kept under an earlier start of the shard is nobody's (the start is kept beside
     * them, and a battle that was being fought is fought again as the server comes up).
     */
    const keptRun = store.get<number>('run');
    let sameRun = keptRun === engine.run;
    const living = (serial: number | undefined): Creature | undefined => {
      if (serial === undefined || !sameRun) return undefined;
      const one = shard.creature(serial);
      return one && !one.dead && !one.gone ? one : undefined;
    };
    /** One of the people it keeps standing, while they live: saved, they are there after a restart. */
    const standing = (one: Placed['people'][number], run?: number): Creature | undefined => {
      const found = shard.creature(one.serial, one.kind, run);
      return found && !found.dead && !found.gone ? found : undefined;
    };

    // ---- a character's part --------------------------------------------------------------------

    /** What is kept of a character, in the game or away. */
    type Kept = Being | NonNullable<ReturnType<typeof engine.character>>;
    const record = (who: Kept): Record_ => {
      const saved = (who.saved[RECORD] ?? {}) as Partial<Record_>;
      return { fragments: {}, armies: {}, ...saved };
    };
    const setRecord = (who: Kept, change: Partial<Record_>): void => {
      who.save(RECORD, { ...record(who), ...change });
    };
    const titleOf = (who: Being): ShrineDef | undefined => {
      const r = record(who);
      return r.renounced ? undefined : shrineOf(r.title);
    };

    function medallion(who: Being): { worn: boolean; blessed: boolean } {
      const neck = who.worn().find((one) => one.layer === NECK)?.thing;
      const worn =
        neck !== undefined &&
        (MEDALLIONS.has(neck.graphic) || /fellowshipmedallion/.test(bare(neck.kind)));
      return { worn, blessed: worn && neck.hue === BLESSED_MEDALLION_HUE };
    }

    // ---- the shrines -------------------------------------------------------------------------------

    interface ShrineState {
      fragments: number;
      battle?: Battle;
      /** The eighth fragment has sunk and the army is on its way: kept, so that a restart in those seconds does not lose it. */
      coming?: boolean;
    }
    const stateKey = (map: number, shrine: string): string => `shrine:${map}:${shrine}`;
    const shrineState = (map: number, shrine: string): ShrineState => ({
      fragments: 0,
      ...(store.get<ShrineState>(stateKey(map, shrine)) ?? {}),
    });
    const keepShrine = (map: number, shrine: string, state: ShrineState): void =>
      store.set(stateKey(map, shrine), state);

    /** Fragments laid and sinking: by serial, where and by whom, and when it sinks; kept, so that a restart sinks them still. */
    type Laid = { map: number; shrine: string; by: number; at: number };
    const sinking = new Map<number, Laid>();
    const keepSinking = (): void => store.set('sinking', [...sinking]);

    const fragmentHue = (): number => SHRINES[random(SHRINES.length)]!.hue;

    function chestFragment(chest: Thing): void {
      if (!running() || Math.random() >= CHEST_FRAGMENT_CHANCE) return;
      chest.add('mysterious fragment', 1, { apart: true });
    }

    function readFragment(fragment: Thing, by: Being): void {
      fragmentSheet({ graphic: fragment.graphic, hue: fragment.hue }).showThen(by, () => undefined);
      by.tellCliloc(1157722, by, { hue: 0x47e, args: 'its origin' }); // *Your proficiency in ~1_SKILL~ reveals more about the item*
      by.hear(by.female ? 0x30b : 0x41a);
    }

    function fragmentLaid(fragment: Thing, by: Being): void {
      if (!running() || !by.isPlayer) return;
      const at = lying(fragment);
      if (!at || (at.map !== FELUCCA && at.map !== TRAMMEL)) return;
      const shrine = shrineByFloor(at.x, at.y);
      if (!shrine || shrineByHue(fragment.hue) !== shrine) return;
      const state = shrineState(at.map, shrine.key);
      // Not while its army is on its way either: the battle would begin from none.
      if (state.battle || state.coming || state.fragments >= FRAGMENTS_PER_BATTLE) return;
      keepShrine(at.map, shrine.key, { ...state, fragments: state.fragments + 1 });
      sinking.set(fragment.serial, {
        map: at.map,
        shrine: shrine.key,
        by: by.serial,
        at: engine.now() + SINK_SECONDS,
      });
      keepSinking();
      by.tellCliloc(1159028, by, { hue: 0x47e }); // *The fragment settles into the ground and surges with power as it begins to sink!*
      engine.sparkle(at, 0x3735, 0x5c);
    }

    onHandle((_by, thing, how) => {
      if (how !== 'lift') return;
      const laid = sinking.get(thing.serial);
      if (!laid) return;
      sinking.delete(thing.serial);
      keepSinking();
      const state = shrineState(laid.map, laid.shrine);
      keepShrine(laid.map, laid.shrine, { ...state, fragments: Math.max(0, state.fragments - 1) });
    });

    function sink(serial: number, laid: { map: number; shrine: string; by: number }): void {
      sinking.delete(serial);
      keepSinking();
      const fragment = shard.thing(serial);
      const state = shrineState(laid.map, laid.shrine);
      const at = fragment?.exists ? lying(fragment) : undefined;
      if (!fragment || !at) {
        keepShrine(laid.map, laid.shrine, {
          ...state,
          fragments: Math.max(0, state.fragments - 1),
        });
        return;
      }
      engine.sparkle(at, 0x377a, 0);
      fragment.remove();
      const by = shard.being(laid.by);
      if (by) {
        by.tellCliloc(1159029, by, { hue: 0x47e }); // *You feel a slight energy pulse through you...*
        by.sound(0x202);
        laidBy(by, laid.shrine);
      } else {
        // Whoever laid it has left the game since: it counts for them all the same.
        const away = engine.character(laid.by);
        if (away) laidBy(away, laid.shrine);
      }
      shard.emit('laid', {
        map: laid.map,
        shrine: laid.shrine,
        fragments: state.fragments,
        ...(by ? engine.describe(by) : {}),
      });
      if (state.fragments >= FRAGMENTS_PER_BATTLE && !state.battle) {
        keepShrine(laid.map, laid.shrine, { ...state, fragments: 0, coming: true });
        after(ARMY_COMES_SECONDS, () => {
          // Called off since (the event taken away): it comes no more.
          const now = shrineState(laid.map, laid.shrine);
          if (!now.coming || now.battle) return;
          if (running() && battle(laid.map, laid.shrine)) return;
          // No army came (the event switched off, or none could be made): it is not on its way.
          keepShrine(laid.map, laid.shrine, { fragments: now.fragments });
        });
      }
    }

    /** A fragment sunk: one more to their count there, and their title the shrine they have laid most at. */
    function laidBy(who: Kept, shrine: string): void {
      const r = record(who);
      const fragments = { ...r.fragments, [shrine]: (r.fragments[shrine] ?? 0) + 1 };
      const most = Math.max(...Object.values(fragments));
      const kept = r.title && (fragments[r.title] ?? 0) === most ? r.title : undefined;
      const title = kept ?? ((fragments[shrine] ?? 0) === most ? shrine : r.title);
      setRecord(who, { fragments, title, renounced: false });
      if (title !== r.title || r.renounced)
        shard.emit('title', { ...('serial' in who ? engine.describe(who) : {}), title });
    }

    // ---- the battles -------------------------------------------------------------------------------

    function spotIn(
      map: number,
      rect: readonly [number, number, number, number],
    ): Required<Spot> & { map: number } {
      for (let i = 0; i < 25; i++) {
        const x = rect[0] + random(rect[2]);
        const y = rect[1] + random(rect[3]);
        const z = engine.standableZ({ map, x, y });
        if (z !== undefined) return { map, x, y, z };
      }
      return {
        map,
        x: rect[0] + Math.floor(rect[2] / 2),
        y: rect[1] + Math.floor(rect[3] / 2),
        z: 0,
      };
    }
    function about(
      map: number,
      centre: Required<Spot>,
      within: number,
    ): Required<Spot> & { map: number } {
      for (let i = 0; i < 10; i++) {
        const x = centre.x + between(-within, within);
        const y = centre.y + between(-within, within);
        const z = engine.standableZ({ map, x, y, z: centre.z });
        if (z !== undefined) return { map, x, y, z };
      }
      return { map, x: centre.x, y: centre.y, z: centre.z };
    }

    function battle(map: number, key: string, count = MASTERS): boolean {
      const shrine = shrineOf(key);
      if (!shrine || !running() || !open(map) || (map !== FELUCCA && map !== TRAMMEL)) return false;
      const state = shrineState(map, key);
      if (state.battle) return false;
      const zones = [...shrine.zones];
      const masters: Battle['masters'] = [];
      for (let i = 0; i < count && zones.length > 0; i++) {
        const rect = zones.splice(random(zones.length), 1)[0]!;
        const at = spotIn(map, rect);
        const army = random(ARMIES.length);
        const kinds = ARMIES[army]!.henchmen;
        const henchmen: number[] = [];
        for (let j = 0; j < HENCHMEN; j++) {
          // A battle's creatures are of the moment: not saved (it is fought again after a restart).
          const made = engine.makeCreature(
            kinds[random(kinds.length)]!,
            about(map, at, 4),
            0,
            undefined,
            { passing: true },
          );
          if (!made) continue;
          made.setHome(at, between(HENCHMAN_RANGE[0], HENCHMAN_RANGE[1]));
          made.data['untamable'] = true;
          made.data['shrineBattle'] = key;
          henchmen.push(made.serial);
        }
        const master = engine.makeCreature(MASTER, at, 0, undefined, { passing: true });
        if (!master) continue;
        master.setHome(at, between(HENCHMAN_RANGE[0], HENCHMAN_RANGE[1]));
        master.data['army'] = army;
        master.data['shrineBattle'] = key;
        master.data['home'] = { map, x: at.x, y: at.y, z: at.z };
        master.data['blessed'] = henchmen.length > 0;
        masters.push({ serial: master.serial, army, henchmen });
      }
      if (masters.length === 0) return false;
      keepShrine(map, key, { fragments: 0, battle: { masters } });
      shard.emit('battle', {
        map,
        shrine: key,
        masters: masters.map((one) => ARMIES[one.army]!.key),
      });
      return true;
    }

    function endBattle(map: number, key: string): boolean {
      const state = shrineState(map, key);
      if (!state.battle) return false;
      for (const group of state.battle.masters)
        for (const serial of [group.serial, ...group.henchmen]) {
          const one = sameRun ? shard.creature(serial) : undefined;
          if (one && !one.gone) engine.remove(one);
        }
      keepShrine(map, key, { fragments: state.fragments });
      shard.emit('ended', { map, shrine: key });
      return true;
    }

    /** Which battle someone is of: as a master or a henchman. */
    function battleOf(
      serial: number,
    ):
      | { map: number; key: string; state: ShrineState; group: Battle['masters'][number] }
      | undefined {
      for (const map of [FELUCCA, TRAMMEL])
        for (const shrine of SHRINES) {
          const state = store.get<ShrineState>(stateKey(map, shrine.key));
          for (const group of state?.battle?.masters ?? [])
            if (group.serial === serial || group.henchmen.includes(serial))
              return { map, key: shrine.key, state: state!, group };
        }
      return undefined;
    }

    const blessed = (who: Being): boolean => who.data['blessed'] === true;
    /** A master's cover falls from it. */
    const unbless = (master: Being): void => {
      master.data['blessed'] = false;
      engine.sparkle({ map: master.map, x: master.x, y: master.y, z: master.z }, 0x36b0, 0);
    };
    forbid('harm', (_by, target) =>
      !target.isPlayer && bare(target.kind) === MASTER && blessed(target) ? true : undefined,
    );

    const lootRevamp = (): LootRevamp | undefined => use<LootRevamp>('loot-revamp');

    /** A Fellowship minor artifact for someone: in the pack, the bank, or at their feet. */
    function giveArtifact(to: Being): Thing | undefined {
      const magic = use<MagicItems>('magic-items');
      const revamp = lootRevamp();
      if (!magic || !revamp) return undefined;
      const kinds = { properties: 5, intensity: [50, 100] as const };
      let made = to.pack ? magic.make(to.pack, kinds, to) : undefined;
      let where: 'pack' | 'bank' | 'ground' = 'pack';
      if (!made) {
        made = magic.make(to.bankBox, kinds, to);
        where = 'bank';
      }
      if (!made) return undefined;
      if (where === 'bank' && to.bankBox.contents().length > 150) {
        made.place({ map: to.map, x: to.x, y: to.y, z: to.z });
        where = 'ground';
      }
      revamp.clear(made);
      revamp.generate(made, {
        budget: between(FELLOWSHIP.budget[0], FELLOWSHIP.budget[1]),
        luck: revamp.luckOf(to),
        prefix: 0,
        suffix: 0,
      });
      made.setHue(FELLOWSHIP.hue);
      made.set('insignia', 'fellowship');
      made.set('nameLine', { cliloc: FELLOWSHIP.cliloc, args: `#${made.label}` });
      if (where === 'bank') to.tellCliloc(1079730); // The item has been placed into your bank box.
      if (where === 'ground') to.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      return made;
    }

    onDeath((victim, killer) => {
      if (victim.isPlayer) return;
      const found = battleOf(victim.serial);
      if (!found) return;
      const { map, key, state, group } = found;
      if (group.serial !== victim.serial) {
        group.henchmen = group.henchmen.filter(
          (serial) => serial !== victim.serial && living(serial),
        );
        keepShrine(map, key, state);
        const master = living(group.serial);
        if (master && group.henchmen.length === 0 && blessed(master)) unbless(master);
        return;
      }
      // A master: its army bested by each with a right to its loot nearby, and their artifacts.
      const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
        victim,
      );
      // A death that gives no awards credits nobody.
      const near = (victim.noKillAwards ? [] : earnedBy(victim, killer, shard, rights)).filter(
        (who) => who.map === victim.map && who.distanceTo(victim) <= CREDIT_RANGE,
      );
      for (const who of near) {
        const r = record(who);
        setRecord(who, { armies: { ...r.armies, [key]: (r.armies[key] ?? 0) + 1 } });
        who.tellCliloc(1159318); // You notice the Fellowship Insignia on your fallen foe's equipment and decide it may be of some value...
        for (let i = between(ARTIFACTS_PER_MASTER[0], ARTIFACTS_PER_MASTER[1]); i > 0; i--)
          giveArtifact(who);
        who.sound(0x5b4);
      }
      shard.emit('bested', {
        map,
        shrine: key,
        army: ARMIES[group.army]?.key,
        players: near.map((who) => who.serial),
      });
      const battle = state.battle!;
      battle.masters = battle.masters.filter((one) => one !== group);
      for (const serial of group.henchmen) {
        const one = living(serial);
        if (one) engine.remove(one);
      }
      if (battle.masters.some((one) => living(one.serial))) {
        keepShrine(map, key, state);
        return;
      }
      for (const one of battle.masters)
        for (const serial of one.henchmen) {
          const left = living(serial);
          if (left) engine.remove(left);
        }
      keepShrine(map, key, { fragments: state.fragments });
      shard.emit('won', { map, shrine: key });
    });

    // ---- a master's ways -------------------------------------------------------------------------

    const combat = (): Combat | undefined => use<Combat>('combat');
    function masterThinks(self: Creature): void {
      if (self.dead) return;
      const specialty = specialtyOf(self.data['specialty']);
      const home = self.data['home'] as (Required<Spot> & { map: number }) | undefined;
      if (
        !self.hidden &&
        (specialty?.key === 'rogue' || specialty?.key === 'assassin') &&
        Math.random() < SPECIALS.hide &&
        self.ready('master hides', 10)
      )
        self.hide();
      const target = self.fighting;
      if (!target) return;
      if (home && (self.map !== home.map || self.distanceTo(home) > MASTER_LEASH)) {
        if (self.ready('master leash', 5))
          self.after(5, () => void (!self.dead && engine.teleport(self, home)));
        return;
      }
      const next = Number(self.data['nextSpecial'] ?? 0);
      if (engine.now() < next || Math.random() >= SPECIALS.chance) return;
      if (specialty?.key === 'macer') pull(self);
      else if (specialty?.key === 'wizard') {
        if (Math.random() < 0.5) nuke(self);
        else dismount(self, target);
      } else return;
      self.data['nextSpecial'] = engine.now() + between(SPECIALS.every[0], SPECIALS.every[1]);
    }
    function pull(self: Creature): void {
      const prey = self.prey(SPECIALS.pullRange).filter((who) => who.isPlayer);
      if (prey.length === 0) return;
      const who = prey[random(prey.length)]!;
      const to = about(self.map, { map: self.map, x: self.x, y: self.y, z: self.z }, 1);
      if (!engine.teleport(who, to)) return;
      engine.sparkle(to, 0x376a, 0x1fe);
      self.attack(who);
    }
    function nuke(self: Creature): void {
      const at = { map: self.map, x: self.x, y: self.y, z: self.z };
      engine.sparkle(at, 0x3709, 0x15e);
      const caught = self
        .nearby(SPECIALS.nuke.range)
        .filter(
          (who) =>
            (who.isPlayer || who.master?.isPlayer) &&
            !who.dead &&
            who.staffRank === 0 &&
            engine.forbidden('harm', self, who) === undefined,
        );
      self.after(SPECIALS.nuke.delay, () => {
        if (self.dead) return;
        for (const who of caught) {
          if (who.dead || who.gone) continue;
          engine.harmed(self, who);
          const amount = between(SPECIALS.nuke.harm[0], SPECIALS.nuke.harm[1]);
          const fight = combat();
          if (fight) fight.harm(who, amount, { fire: 50, cold: 50 }, self);
          else who.damage(amount, self);
          if (!who.dead) thrown(self, who);
          who.paralyze(SPECIALS.nuke.hold);
        }
      });
    }
    /** Thrown back from the master along the line between them: up to twelve tiles, as far as there is somewhere to stand. */
    function thrown(self: Creature, who: Being): void {
      if (who.map !== self.map || (who.x === self.x && who.y === self.y)) return;
      const angle = Math.atan2(who.y - self.y, who.x - self.x);
      const dx = Math.round(Math.cos(angle));
      const dy = Math.round(Math.sin(angle));
      let at = { x: who.x, y: who.y, z: who.z };
      for (let i = 0; i < SPECIALS.nuke.thrown; i++) {
        const next = { map: who.map, x: at.x + dx, y: at.y + dy, z: at.z };
        const z = engine.standableZ(next);
        if (z === undefined) break;
        at = { x: next.x, y: next.y, z };
      }
      if (at.x !== who.x || at.y !== who.y) engine.teleport(who, { map: who.map, ...at });
    }
    function dismount(self: Creature, who: Being): void {
      engine.fly(self, who, 0x36d4, 7, 0x15e);
      self.after(Math.max(0.25, self.distanceTo(who) * 0.25), () => {
        if (self.dead || who.dead || who.gone) return;
        const mounts = use<Mounts>('mounts');
        if (mounts?.isMounted(who)) mounts.dismount(who, { dazedSeconds: SPECIALS.dismount.dazed });
        const amount = between(SPECIALS.dismount.harm[0], SPECIALS.dismount.harm[1]);
        const fight = combat();
        if (fight) fight.harm(who, amount, { physical: 100 }, self);
        else who.damage(amount, self);
      });
    }

    // ---- the virtue title ---------------------------------------------------------------------------

    function beingTooltip(who: Being): readonly TooltipLine[] {
      if (!ej()) return [];
      if (who.isPlayer) {
        const shrine = titleOf(who);
        return shrine ? [{ cliloc: shrine.title }] : [];
      }
      if (bare(who.kind) === MASTER) {
        const army = ARMIES[Number(who.data['army'] ?? -1)];
        return army ? [{ cliloc: army.cliloc }] : [];
      }
      return [];
    }

    const atChaosShrine = (who: Being): boolean =>
      CHAOS_SHRINES.some((one) => one.map === who.map && inRect(one.rect, who.x, who.y));
    onSpeech((speaker, text) => {
      if (!running() || !speaker.isPlayer || !atChaosShrine(speaker)) return;
      if (!/i renounce virtue/i.test(text) || !titleOf(speaker)) return;
      confirmThen(speaker, RENOUNCE, (yes) => {
        if (!yes || !titleOf(speaker)) return;
        setRecord(speaker, { renounced: true });
        shard.emit('renounced', engine.describe(speaker));
      });
    });

    // ---- the rewards ---------------------------------------------------------------------------------

    function ankh(by: Being): void {
      const shrine = titleOf(by);
      if (!shrine) return void by.tellCliloc(1159361); // Thou art not virtuous...
      const armies = record(by).armies[shrine.key] ?? 0;
      if (armies < CLOAK_ARMIES) return void by.tellCliloc(1159362); // Thou art virtuous, but have not truly fought for virtue.
      if (armies < TABARD_ARMIES)
        return void by.tellCliloc(1159370, undefined, { args: shrine.virtue }); // Thou art virtuous, but have not truly fought for ~1_VIRTUE~
      ankhSheet(shrine.hue).showThen(by, (answer) => {
        if (answer?.pressed === 'claim') claimTabard(by, shrine);
        if (answer?.pressed === 'convert') convertTabard(by);
      });
    }

    function claimTabard(by: Being, shrine: ShrineDef): void {
      if (record(by).tabard) return void by.tellCliloc(1152687); // You've already claimed your reward!
      confirmThen(by, CLAIM, (yes) => {
        if (!yes || record(by).tabard) return;
        const tabard = by.pack?.add('tabard of virtue', 1, { apart: true });
        if (!tabard) return void by.tellCliloc(1152338); // A reward item will be delivered to you once you free up room in your backpack.
        dressTabard(tabard, shrine);
        setRecord(by, { tabard: true });
        by.tellCliloc(1152340); // A reward item has been placed in your backpack.
        by.sound(0x419);
        shard.emit('tabard', { ...engine.describe(by), shrine: shrine.key });
      });
    }
    function dressTabard(tabard: Thing, shrine: ShrineDef): void {
      tabard.setHue(shrine.hue);
      tabard.set('virtue', shrine.key);
      tabard.set('nameLine', { cliloc: 1159369, args: shrine.virtue }); // Tabard of ~1_VIRTUE~
    }

    const topOfPack = (by: Being, kind: string): Thing | undefined =>
      by.pack
        ?.contents()
        .find((one) => bare(one.kind) === bare(kind) && one.container?.serial === by.pack?.serial);
    function convertTabard(by: Being): void {
      confirmThen(by, CONVERT, (yes) => {
        if (!yes) return;
        const robe = topOfPack(by, 'hawkwinds robe');
        if (!robe) return void by.tellCliloc(1159371); // ...apply special properties FROM could not be found in your main backpack...
        const tabard = by.pack
          ?.contents()
          .find(
            (one) =>
              bare(one.kind) === 'tabardofvirtue' &&
              one.container?.serial === by.pack?.serial &&
              one.data['converted'] !== true,
          );
        if (!tabard) return void by.tellCliloc(1159372); // ...apply special properties TO could not be found in your main backpack...
        for (const key of ['properties', 'skillBonuses', 'resists', 'hits', 'maxHits'])
          if (robe.data[key] !== undefined) tabard.set(key, structuredClone(robe.data[key]));
        if (robe.data['blessed'] === true) tabard.set('blessed', true);
        tabard.set('converted', true);
        robe.remove();
        by.sound(0x419);
        shard.emit('converted', engine.describe(by));
      });
    }

    function approach(who: Being, shrine: ShrineDef): void {
      if (!running() || !who.isPlayer) return;
      const r = record(who);
      const adjective = `#1159329\t#${shrine.adjective}`; // are
      if ((r.armies[shrine.key] ?? 0) < CLOAK_ARMIES) {
        who.tellCliloc(1159328, who, { hue: 0x47e, args: `#1159330\t#${shrine.adjective}` }); // *Thou are not truly ~2_VIRTUE~...*
        return;
      }
      const approached = [...new Set([...(r.approached ?? []), shrine.key])];
      setRecord(who, { approached });
      const worthy = SHRINES.every((one) => (r.armies[one.key] ?? 0) >= CLOAK_ARMIES);
      if (!r.cloak && worthy && SHRINES.every((one) => approached.includes(one.key))) {
        const cloak = who.pack?.add('cloak of the virtuous', 1, { apart: true });
        if (!cloak) return void who.tellCliloc(1152337, undefined, { args: '#1159340' }); // A reward of ~1_ITEM~ will be delivered to you once you free up room in your backpack.
        setRecord(who, { cloak: true });
        who.tellCliloc(1159339, who, { hue: 0x47e }); // Thous hast proven thou walks the path of Virtue!
        who.tellCliloc(1152339, undefined, { args: '#1159340' }); // A reward of ~1_ITEM~ has been placed in your backpack.
        who.sound(0x419);
        shard.emit('cloak', engine.describe(who));
        return;
      }
      who.tellCliloc(1159328, who, { hue: 0x47e, args: adjective }); // *Thou are truly ~2_VIRTUE~...*
      who.effect(0x376a);
      who.sound(0x1f2);
    }
    for (const shrine of SHRINES)
      region(`well of souls ${shrine.key}`, [shrine.well], {
        map: ILSHENAR,
        onEnter: (who) => approach(who, shrine),
      });

    // ---- the Well of Souls --------------------------------------------------------------------------

    const inWell = (who: Being): boolean =>
      who.map === ILSHENAR && inRect(WELL_OF_SOULS, who.x, who.y);
    forbid('cast', (caster, spell) => {
      if (!caster.isPlayer || !inWell(caster)) return undefined;
      const name = spell.toLowerCase();
      if (name === 'mark') return 'Thy spell doth not appear to work...'; // 501802
      if (name === 'gate travel') return 'You cannot teleport from here to the destination.'; // 501035
      return undefined;
    });

    function carry(who: Being, to: Required<Spot> & { map: number }): void {
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (!engine.teleport(who, to)) return;
      use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
    }

    function whirlpool(by: Being): void {
      if (!running() || !by.isPlayer) return;
      if (!medallion(by).blessed) return void by.tellCliloc(1159385, by, { hue: 0x47e }); // * Your connection to the ethereal void is not honed, you cannot pass... *
      carry(by, spotOf(WELL_ARRIVAL, ILSHENAR));
    }
    function leaveWell(by: Being): void {
      if (by.isPlayer) carry(by, spotOf(WELL_EXIT_TO, ILSHENAR));
    }

    function trapDoor(door: Thing, by: Being): void {
      if (!running()) return;
      const out = door.data['exit'] === true;
      if (!out && !medallion(by).worn) return void by.tellCliloc(1159385, by, { hue: 0x47e });
      carry(by, spotOf(out ? SECRET_DOOR : CASTLE_DOOR, ILSHENAR));
    }

    /** A lute tuned to Stones played: by the sandalwood box at noon, the Forgotten King's blessing and the way to the Well. */
    onHandle((by, thing, how) => {
      if (
        how !== 'use' ||
        thing.data['tunedToStones'] !== true ||
        !running() ||
        by.map !== ILSHENAR
      )
        return;
      const box = {
        map: ILSHENAR,
        x: SANDALWOOD_BOX[0],
        y: SANDALWOOD_BOX[1],
        z: SANDALWOOD_BOX[2],
      };
      if (by.distanceTo(box) > BOX_REACH) return;
      const neck = by.worn().find((one) => one.layer === NECK)?.thing;
      if (!medallion(by).worn || !neck || gameTime(ILSHENAR, by.x).hours !== NOON)
        return void by.tellCliloc(1159382, by, { hue: 0x47e }); // * You cannot quite focus your connection to the ethereal world... *
      if (neck.hue !== BLESSED_MEDALLION_HUE) {
        neck.setHue(BLESSED_MEDALLION_HUE);
        shard.emit('blessed', engine.describe(by));
      }
      engine.sparkle(box, 0x376a, 0x1f2);
      after(1, () => {
        if (!by.dead && !by.gone) carry(by, spotOf(WELL_ARRIVAL, ILSHENAR));
      });
    });

    function readMusic(music: Thing, by: Being): void {
      musicSheet().showThen(by, () => undefined);
      by.tellCliloc(1157722, by, { hue: 0x47e, args: 'its origin' });
      by.hear(by.female ? 0x30b : 0x41a);
      // And a lute to tune to it.
      by.pickThen(
        (picked) => {
          const lute = picked?.thing;
          if (!lute || !music.exists || !by.pack || !lute.isWithin(by.pack)) return;
          if (lute.graphic !== 0xeb3 && lute.graphic !== 0xeb4) return;
          if (lute.data['tunedToStones'] === true) return;
          lute.set('tunedToStones', true);
          lute.set('nameLine', { cliloc: 1159413 }); // A Lute Tuned to Stones
          by.sound(NOTES[0]!.sound);
          shard.emit('music', { ...engine.describe(by), tuned: lute.serial });
        },
        undefined,
        { ground: false },
      );
    }

    function readWreckBook(book: Thing, by: Being): void {
      const at = lying(book);
      if (at && (by.map !== at.map || by.distanceTo(at) > 1))
        return void by.tellCliloc(1019045, by); // I can't reach that.
      if (!medallion(by).worn) return void by.tellCliloc(1159310, by, { hue: 0x47e }); // * You attempt to read the journal but the characters are jumbled...
      wreckBookSheet().showThen(by, () => undefined);
      by.hear(1664);
    }

    function forensics(by: Being, thing: Thing): boolean {
      if (thing.data['jollyRoger'] !== 'corpse' || !by.isPlayer) return false;
      by.tellCliloc(1157722, by, { hue: 0x47e, args: 'Forensics' });
      by.hear(by.female ? 0x30b : 0x41a);
      corpseSheet().showThen(by, () => undefined);
      return true;
    }

    // ---- Sherry's lutes --------------------------------------------------------------------------

    /** The notes each map's lutes are tuned to now, and how far each player has played. */
    const tunings = new Map<number, string[]>();
    const playing = new Map<number, string[]>();
    onLogout((who) => void playing.delete(who.serial));
    function tuneAfresh(map: number): string[] {
      const notes = NOTES.map((one) => one.note);
      for (let i = notes.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [notes[i], notes[j]] = [notes[j]!, notes[i]!];
      }
      tunings.set(map, notes);
      return notes;
    }
    const tuningOf = (map: number): string[] => tunings.get(map) ?? tuneAfresh(map);

    function strum(lute: Thing, by: Being): void {
      const at = lying(lute);
      if (!at || !by.isPlayer) return;
      if (by.distanceTo(at) > 1) return void by.tellCliloc(1019045, by); // I can't reach that.
      const map = at.map;
      const index = Number(lute.data['lute'] ?? -1);
      const note = tuningOf(map)[index];
      if (note === undefined) return;
      by.tellCliloc(1159341, lute, { hue: 0x47e, args: note }); // *You strum the lute, it is tuned to ~1_NOTE~*
      const sound = NOTES.find((one) => one.note === note)!.sound;
      const soFar = playing.get(by.serial) ?? [];
      const wanted = NOTES[soFar.length]?.note;
      if (note !== wanted) {
        playing.delete(by.serial);
        by.sound(soFar.length > 0 ? 0x4c : 0x4d);
        return;
      }
      const played = [...soFar, note];
      by.sound(sound);
      if (played.length < NOTES.length) return void playing.set(by.serial, played);
      playing.delete(by.serial);
      by.tellCliloc(1159342, by, { hue: 0x47e }); // *You hear a click as the chest in the corner unlocks!*
      by.sound(1048);
      by.save(`${RECORD}Unlocked`, true);
      tuneAfresh(map);
    }

    function openStrongbox(box: Thing, by: Being): void {
      const at = lying(box);
      if (!at || by.map !== at.map || by.distanceTo(at) > 2) return void by.tellCliloc(1019045, by); // I can't reach that.
      if (by.saved[`${RECORD}Unlocked`] !== true)
        return void by.tellCliloc(500648, box, { hue: 0x47e }); // This chest seems to be locked.
      if (record(by).music) return void by.tellCliloc(500648, box, { hue: 0x47e });
      const music = by.pack?.add('sheet music for stones', 1, { apart: true });
      if (!music) return void by.tellCliloc(1152337, undefined, { args: '#1159343' }); // A reward of ~1_ITEM~ will be delivered to you once you free up room in your backpack.
      setRecord(by, { music: true });
      by.tellCliloc(1152339, undefined, { args: '#1159343' }); // A reward of ~1_ITEM~ has been placed in your backpack.
      shard.emit('music', engine.describe(by));
    }

    // ---- the quest's people -------------------------------------------------------------------------

    function spiritWindow(by: Being, picture: number, words: number): void {
      spiritSheet(picture, words).showThen(by, () => undefined);
      by.hear(1664);
    }
    function talk(self: Creature, by: Being): void {
      if (!by.isPlayer || by.distanceTo(self) > 3) return;
      const kind = bare(self.kind);
      if (kind === 'hawkwindtimelord') {
        hawkwindSheet().showThen(by, () => undefined);
        return;
      }
      if (!medallion(by).worn) return void by.tellCliloc(1159380, self, { hue: 0x47e }); // * You attempt to understand the spirit but your connection to them is weak... *
      if (kind === 'shamino') return spiritWindow(by, 0x9d3d, 1159379);
      if (kind === 'sherrythemouse') return spiritWindow(by, 0x9cd6, 1159381);
      if (kind === GHOST)
        return spiritWindow(by, 0x6d2, Number(self.data['words'] ?? GHOST_WORDS[0]));
    }

    function hawkwindNotices(self: Creature, who: Being): void {
      if (!who.isPlayer || who.distanceTo(self) > HAWKWIND_HEARS || self.data['speaking'] === true)
        return;
      if (who.isStaff && who.hidden) return;
      self.data['speaking'] = true;
      const say = (line: number): void => {
        if (self.dead || self.gone) return;
        if (line >= HAWKWIND_SAYS.length) {
          self.data['speaking'] = false;
          return;
        }
        self.say(HAWKWIND_SAYS[line]!, HAWKWIND_HUE);
        self.after(HAWKWIND_SAYS_SECONDS, () => say(line + 1));
      };
      self.after(5, () => say(0));
    }

    // ---- what it raises ----------------------------------------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const keepPlaced = (p: Placed | undefined): void =>
      p ? store.set('placed', p) : store.delete('placed');

    function pieces(list: readonly Piece[], at: Point, map: number): number[] {
      const made: number[] = [];
      for (const [graphic, dx, dy, dz, hue] of list) {
        const spot = { map, x: at[0] + dx, y: at[1] + dy, z: at[2] + dz };
        const thing = shard.create(graphic, spot);
        if (!thing) continue;
        thing.place(spot);
        thing.setFixed(true);
        if (hue) thing.setHue(hue);
        made.push(thing.serial);
      }
      return made;
    }
    function thingAt(
      what: string | number,
      at: Point,
      map: number,
      more?: (thing: Thing) => void,
    ): number | undefined {
      const spot = spotOf(at, map);
      const thing = shard.create(what, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      more?.(thing);
      return thing.serial;
    }

    function place(): number {
      if (!running() || placed()) return 0;
      const things: number[] = [];
      const people: Placed['people'] = [];
      const lutes: Placed['lutes'] = {};
      const add = (serial: number | undefined): void =>
        void (serial !== undefined && things.push(serial));
      const person = (
        kind: string,
        at: Point,
        map: number,
        more: Record<string, unknown> = {},
      ): void => void people.push({ kind, map, x: at[0], y: at[1], z: at[2], ...more });
      for (const map of britannias()) {
        // Admiral Jack's wreck.
        things.push(...pieces(WRECK, WRECK_AT, map));
        const ship = engine.multiPieces(WRECK_SHIP.multi);
        if (ship)
          things.push(
            ...pieces(
              ship.pieces.map((one) => [one.graphic, one.x, one.y, one.z] as const),
              WRECK_SHIP.at,
              map,
            ),
          );
        add(thingAt('shipwreck book', WRECK_BOOK, map));
        add(
          thingAt('admiral jacks corpse', JACK_CORPSE, map, (corpse) =>
            corpse.set('jollyRoger', 'corpse'),
          ),
        );
        // Iver's Rounding.
        things.push(...pieces(IVERS_ROUNDING, IVERS_AT, map));
        add(thingAt('ivers rounding whirlpool', WHIRLPOOL, map, (pool) => pool.setHidden(true)));
        person('shamino', SHAMINO_AT, map);
        // Castle British: the lutes on their stands, the strongbox on its table, and Sherry.
        lutes[String(map)] = [];
        LUTES.forEach((at, i) => {
          add(thingAt(0xebb, [at[0], at[1], 72], map));
          const lute = thingAt('sherry lute', at, map, (one) => one.set('lute', i));
          if (lute !== undefined) {
            things.push(lute);
            lutes[String(map)]!.push(lute);
          }
        });
        add(thingAt(0x118f, STRONGBOX_TABLE, map));
        add(thingAt('sherry strongbox', STRONGBOX_AT, map));
        person('sherrythemouse', SHERRY_AT, map);
      }
      if (open(ILSHENAR)) {
        // Castle Sallé Dacil, its doors, the secret door in and the way out, and the sandalwood box.
        things.push(...pieces(CASTLE, CASTLE_AT, ILSHENAR));
        for (const [graphic, x, y, z] of CASTLE_DOORS)
          add(thingAt(graphic, [x, y, z], ILSHENAR, (door) => door.setFixed(true)));
        add(thingAt('castle trap door', SECRET_DOOR, ILSHENAR));
        add(thingAt('castle trap door', CASTLE_DOOR, ILSHENAR, (door) => door.set('exit', true)));
        add(thingAt('sandalwood box', SANDALWOOD_BOX, ILSHENAR));
        // The Well of Souls.
        add(thingAt('well of souls ankh', ANKH_AT, ILSHENAR));
        add(
          thingAt('well of souls ankh', [ANKH_AT[0] + 1, ANKH_AT[1], ANKH_AT[2]], ILSHENAR, (one) =>
            engine.setGraphic(one, 0x1e5c),
          ),
        );
        add(
          thingAt(0x18dc, TIME_GATE_AT, ILSHENAR, (gate) => {
            gate.setHue(2401);
            gate.rename('Essence Of A Nascent Time Gate');
          }),
        );
        add(thingAt('well of souls exit', WELL_EXIT, ILSHENAR, (one) => one.setHidden(true)));
        person('hawkwindtimelord', TIME_LORD_AT, ILSHENAR);
        person('hawkwindspeaker', HAWKWIND_AT, ILSHENAR);
      }
      keepPlaced({ things, people, lutes });
      stand();
      dressHall();
      const made = things.length + people.length;
      shard.emit('placed', { made });
      return made;
    }

    function remove(): number {
      const was = placed();
      let taken = 0;
      for (const map of [FELUCCA, TRAMMEL])
        for (const shrine of SHRINES) {
          if (endBattle(map, shrine.key)) taken++;
          // An army on its way comes no more.
          const state = shrineState(map, shrine.key);
          if (state.coming) keepShrine(map, shrine.key, { fragments: state.fragments });
        }
      if (!was) return taken;
      for (const serial of [
        ...was.things,
        ...(was.hall?.things ?? []),
        ...(was.hall?.carpet ?? []),
      ]) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      for (const one of was.people) {
        const being = standing(one);
        if (being) {
          engine.remove(being);
          taken++;
        }
      }
      for (const ghost of ghosts()) {
        engine.remove(ghost);
        taken++;
      }
      keepPlaced(undefined);
      // What was sinking sinks no more, and no longer counts to its shrine.
      for (const laid of sinking.values()) {
        const state = shrineState(laid.map, laid.shrine);
        keepShrine(laid.map, laid.shrine, {
          ...state,
          fragments: Math.max(0, state.fragments - 1),
        });
      }
      sinking.clear();
      keepSinking();
      shard.emit('removed', { taken });
      return taken;
    }

    /** The people it keeps standing, made again where gone. */
    function stand(): void {
      const p = placed();
      if (!p) return;
      let changed = false;
      for (const one of p.people) {
        if (standing(one)) continue;
        const made = engine.makeCreature(
          one.kind,
          { map: one.map, x: one.x, y: one.y, z: one.z },
          0,
        );
        if (!made) continue;
        made.data['jollyRoger'] = true;
        one.serial = made.serial;
        changed = true;
      }
      if (changed) keepPlaced(p);
    }

    /** The castle hall dressed for the hour: by night from nine to midnight, by day else, and its carpet. */
    function dressHall(): void {
      const p = placed();
      if (!p || !open(ILSHENAR)) return;
      const night = (() => {
        const hours = gameTime(ILSHENAR, CASTLE_HALL[0]).hours;
        return hours >= NIGHT_HOURS[0] && hours < NIGHT_HOURS[1];
      })();
      if (p.hall && p.hall.night === night) return;
      for (const serial of p.hall?.things ?? []) shard.thing(serial)?.remove();
      const carpet = p.hall?.carpet.length
        ? p.hall.carpet
        : pieces(CASTLE_CARPET, CASTLE_HALL, ILSHENAR);
      for (const serial of carpet) shard.thing(serial)?.setHue(night ? 0 : 923);
      const things = pieces(night ? CASTLE_NIGHT : CASTLE_DAY, CASTLE_HALL, ILSHENAR);
      keepPlaced({ ...p, hall: { night, things, carpet } });
    }

    /** The ghosts walk from midnight to four, by Iver's Rounding's clock, and are gone else. */
    const ghosts = (): Creature[] =>
      engine.creaturesOfKind((kind) => bare(kind) === GHOST).filter((one) => !one.dead);
    function walkGhosts(): void {
      if (!placed()) return;
      for (const map of britannias()) {
        const hours = gameTime(map, GHOSTS_AT[0]).hours;
        const walking = hours >= GHOST_HOURS[0] && hours < GHOST_HOURS[1];
        const here = ghosts().filter((one) => one.map === map);
        if (!walking) {
          for (const one of here) engine.remove(one);
          continue;
        }
        for (const words of GHOST_WORDS) {
          if (here.some((one) => one.data['words'] === words)) continue;
          const made = engine.makeCreature(
            GHOST,
            about(map, spotOf(GHOSTS_AT, map), GHOST_RANGE),
            GHOST_RANGE,
          );
          if (!made) continue;
          made.data['words'] = words;
          made.setHome(spotOf(GHOSTS_AT, map), GHOST_RANGE);
        }
      }
    }

    function sync(): void {
      if (!running()) {
        if (placed()) remove();
        return;
      }
      if (!placed()) place();
      stand();
    }

    function tick(): void {
      const now = engine.now();
      for (const [serial, laid] of [...sinking]) if (laid.at <= now) sink(serial, laid);
    }
    /** A battle whose masters are all gone some other way (taken away) is over. */
    function tidyBattles(): void {
      for (const map of [FELUCCA, TRAMMEL])
        for (const shrine of SHRINES) {
          const state = store.get<ShrineState>(stateKey(map, shrine.key));
          if (!state?.battle) continue;
          if (!state.battle.masters.some((group) => living(group.serial))) {
            endBattle(map, shrine.key);
            continue;
          }
          // A master whose henchmen are all gone, however they went, can be harmed.
          for (const group of state.battle.masters) {
            const master = living(group.serial);
            if (master && blessed(master) && !group.henchmen.some((serial) => living(serial)))
              unbless(master);
          }
        }
    }
    /**
     * After a restart its people are there as they were saved (those kept from before creatures were
     * saved are not, and stand again). A battle's creatures are not saved: a battle that was being
     * fought is fought again by as many masters as were left, and an army that was on its way comes.
     */
    function raiseAgain(): void {
      const fresh = !sameRun;
      sameRun = true;
      store.set('run', engine.run);
      if (fresh) {
        const p = placed();
        if (p) {
          for (const one of p.people) if (!standing(one, keptRun)) delete one.serial;
          keepPlaced(p);
        }
      }
      for (const map of [FELUCCA, TRAMMEL])
        for (const shrine of SHRINES) {
          const state = store.get<ShrineState>(stateKey(map, shrine.key));
          if (!state) continue;
          const left = fresh ? (state.battle?.masters.length ?? 0) : 0;
          if (left === 0 && !(state.coming && !state.battle)) continue;
          keepShrine(map, shrine.key, { fragments: state.fragments });
          if (!battle(map, shrine.key, left > 0 ? left : MASTERS) && left > 0)
            shard.emit('ended', { map, shrine: shrine.key });
        }
    }
    every(1, tick);
    every(10, () => {
      tidyBattles();
      if (!running()) return;
      dressHall();
      walkGhosts();
    });
    every(60, sync);
    after(1, () => {
      raiseAgain();
      // What was sinking as the server stopped sinks once it is up.
      for (const [serial, laid] of store.get<[number, Laid][]>('sinking') ?? [])
        sinking.set(serial, { ...laid, at: engine.now() + SINK_SECONDS });
      sync();
      walkGhosts();
    });

    // ---- how it stands, and staff ---------------------------------------------------------------------

    function status(): JollyRogerStatus {
      const p = placed();
      const shrines: JollyRogerStatus['shrines'] = [];
      for (const map of britannias())
        for (const shrine of SHRINES) {
          const state = shrineState(map, shrine.key);
          shrines.push({
            map,
            shrine: shrine.key,
            virtue: shrine.virtue,
            fragments: state.fragments,
            battle: state.battle
              ? {
                  masters: state.battle.masters.map((group) => {
                    const master = living(group.serial);
                    return {
                      serial: group.serial,
                      army: ARMIES[group.army]?.key ?? '',
                      specialty: String(master?.data['specialty'] ?? ''),
                      blessed: master ? blessed(master) : false,
                      henchmen: group.henchmen.filter((serial) => living(serial)).length,
                      hits: master?.hits ?? 0,
                    };
                  }),
                }
              : null,
          });
        }
      return {
        setting: mine.running,
        running: running(),
        placed: p !== undefined,
        maps: [...britannias(), ...(open(ILSHENAR) ? [ILSHENAR] : [])],
        shrines,
        ghosts: ghosts().length,
        castleDressed: p?.hall ? (p.hall.night ? 'night' : 'day') : null,
        players: shard
          .players()
          .filter((who) => who.saved[RECORD] !== undefined)
          .map((who) => {
            const r = record(who);
            const sum = (of: Record<string, number>): number =>
              Object.values(of).reduce((a, b) => a + b, 0);
            return {
              serial: who.serial,
              name: who.name,
              title: titleOf(who)?.key ?? null,
              fragments: sum(r.fragments),
              armies: sum(r.armies),
              tabard: r.tabard === true,
              cloak: r.cloak === true,
            };
          }),
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!ej()) return { error: 'Jolly Roger is from Endless Journey on.' };
      const map = typeof body['map'] === 'number' ? body['map'] : (britannias()[0] ?? FELUCCA);
      const shrineKey = typeof body['shrine'] === 'string' ? body['shrine'].toLowerCase() : '';
      const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
      if (action === 'place') {
        if (!running()) return { error: 'Jolly Roger is not running: set its setting to on.' };
        const made = place();
        return made
          ? `Placed Jolly Roger: ${made} things and people.`
          : { error: 'It is placed already.' };
      }
      if (action === 'remove') return `Took Jolly Roger away: ${remove()} things and people.`;
      if (action === 'battle' || action === 'end') {
        if (!shrineOf(shrineKey))
          return { error: `There is no shrine ${shrineKey || '(none said)'}.` };
        if (action === 'end')
          return endBattle(map, shrineKey)
            ? `The battle at ${shrineKey} is ended.`
            : { error: `There is no battle at ${shrineKey}.` };
        if (!running()) return { error: 'Jolly Roger is not running: set its setting to on.' };
        if (shrineState(map, shrineKey).battle)
          return { error: `A battle is fought at ${shrineKey} already.` };
        return battle(map, shrineKey)
          ? `An army comes to the shrine of ${shrineKey}.`
          : { error: 'No army could be made there.' };
      }
      if (!who?.isPlayer) return { error: 'There is no such player in the game.' };
      if (action === 'fragment') {
        const shrine = shrineOf(shrineKey) ?? SHRINES[random(SHRINES.length)]!;
        const made = who.pack?.add('mysterious fragment', 1, { apart: true });
        if (!made) return { error: `${who.name} has no room for it.` };
        made.setHue(shrine.hue);
        return `Gave ${who.name} a fragment of ${shrine.key}.`;
      }
      if (action === 'record') {
        const shrine = shrineOf(shrineKey);
        if (!shrine) return { error: `There is no shrine ${shrineKey || '(none said)'}.` };
        const r = record(who);
        const fragments =
          typeof body['fragments'] === 'number'
            ? { ...r.fragments, [shrine.key]: Math.max(0, Math.trunc(body['fragments'])) }
            : r.fragments;
        const armies =
          typeof body['armies'] === 'number'
            ? { ...r.armies, [shrine.key]: Math.max(0, Math.trunc(body['armies'])) }
            : r.armies;
        const most = Math.max(0, ...Object.values(fragments));
        const title =
          most > 0
            ? r.title && fragments[r.title] === most
              ? r.title
              : Object.keys(fragments).find((key) => fragments[key] === most)
            : undefined;
        setRecord(who, { fragments, armies, ...(title ? { title } : {}) });
        return `${who.name} has laid ${fragments[shrine.key] ?? 0} fragments and bested ${armies[shrine.key] ?? 0} armies at ${shrine.key}.`;
      }
      return { error: 'Say the action: place, remove, battle, end, fragment or record.' };
    }

    const seasonalEvent = (): SeasonalEvent => ({
      key: 'jolly-roger',
      name: 'Jolly Roger',
      since: 'ej',
      publish: 'Publish 107',
      mode: mine.running as SeasonalEvent['mode'],
      running: running(),
      season: null,
      setting: { script: 'system:jolly-roger', name: 'running' },
      about:
        "Admiral Jack's wreck and the adventure to the Well of Souls; mysterious fragments in treasure chests lure the Fellowship's armies to the shrines, for virtue titles, the Tabard of Virtue and the Cloak of the Virtuous.",
    });

    command('jollyroger', {
      access: 'gm',
      usage: 'jollyroger',
      help: 'says how Jolly Roger stands: its setting, whether it is placed, and the fragments and battles at each shrine',
      run(by) {
        const s = status();
        by.tell(
          `Jolly Roger is ${s.setting} (${s.running ? 'running' : 'not running'}), ${s.placed ? 'placed' : 'not placed'}; ${s.ghosts} ghosts walk.`,
        );
        for (const one of s.shrines)
          if (one.fragments > 0 || one.battle)
            by.tell(
              `${one.virtue} (map ${one.map}): ${one.fragments} fragments${one.battle ? `, ${one.battle.masters.length} masters standing` : ''}.`,
            );
      },
    });

    provide('jolly-roger', {
      running,
      chestFragment,
      fragmentHue,
      readFragment,
      fragmentLaid,
      readMusic,
      readWreckBook,
      forensics,
      strum,
      openStrongbox,
      trapDoor,
      whirlpool,
      leaveWell,
      ankh,
      talk,
      hawkwindNotices,
      masterThinks,
      beingTooltip,
      medallion,
      battle,
      endBattle,
      record,
      setRecord,
      place,
      remove,
      status,
      staff,
      seasonalEvent,
    } satisfies JollyRoger);
  },
  {
    about:
      "Endless Journey's Jolly Roger (Publishes 107 and 108): Admiral Jack's wreck and the adventure through Iver's Rounding, Castle British and Castle Sallé Dacil to the Well of Souls; mysterious fragments in treasure chests, laid at the shrines, lure the Fellowship's armies into shrine battles, for virtue titles, Fellowship minor artifacts, the Tabard of Virtue and the Cloak of the Virtuous.",
    since: 'ej',
  },
);
