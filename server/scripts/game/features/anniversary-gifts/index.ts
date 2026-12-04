import {
  system,
  type Being,
  type EraKey,
  type SettingSpecs,
  type Thing,
} from '@uojs/server/scripting';
import { showTime } from './items.ts';
import { Sheet, previews, sample, titledConfirm, windowKind } from '../../_ui/index.ts';
import { SINK, SINK_EMPTY } from './items-earlier.ts';
import { gameTime } from '../../items/clocks.ts';
import {
  CHIME_RANGE,
  CRYSTAL_FURNITURE,
  CRYSTAL_HUE,
  EARLIER_GIFTS,
  SHADOW_FURNITURE,
  TICKETS,
  chimeOf,
  type TicketChoice,
} from './_data.ts';
import type { Beverages } from '../../items/beverages.ts';
import { ANTIQUE, EJ_ANNIVERSARIES } from './_data-ej.ts';
import {
  dayText,
  eventSeason,
  seasonOf,
  type EventMode,
  type Season,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';

/**
 * The anniversary gifts, each a seasonal event of its own era
 * (game/features/seasonal-events/index.ts lists them), given to every character "at least 30
 * days old" that comes into the game while it is given, once each, in a gift
 * bag in the pack (or the bank, 1156143; with neither room, they are told,
 * 1156144, and it waits for their next coming):
 *
 * The earlier ones, each in its era, by its publish's notes (their things are
 * game/features/anniversary-gifts/items-earlier.ts):
 *
 * - **The 9th** (Mondain's Legacy, Publish 43's second update, 9 November
 *   2006: "Anniversary gift for all characters 30 days or older"): the 9th
 *   Anniversary Gift Box (1076788) with "a random piece of crystal or shadow
 *   furniture". The notes give no end; its season is thirty days.
 * - **The 10th** (Mondain's Legacy, Publish 47, 24 September 2007, given by
 *   25 October): a gift box, "Happy 10th Anniversary!", with two Heritage
 *   Tokens, each choosing one of the heritage items (game/features/heritage-items/index.ts), and a
 *   fireworks wand of a hundred charges. (The press of the day spoke of ten
 *   "decor tokens"; the game's own record of the box says two.)
 * - **The 12th** (Stygian Abyss, Publish 61, 9 October 2009, "till November
 *   8th"): a gift ticket (1113931), used from the pack to choose one of a
 *   Codex of Virtue, a silver sapling replica, an Ultima Banner and a mailbox
 *   (1113928), which comes in the 12th Anniversary Gift Bag (1113929) with
 *   the 12th anniversary cake.
 * - **The 13th** (High Seas, Publish 68.3, 4 November 2010; no end given,
 *   thirty days): its ticket (1149922) chooses the white leather dye tub, one
 *   of the three grandfather clocks ("chime on the hour"), a display case
 *   facing south or east, or one of the four planters (the notes' "4 New
 *   Ceramic Pots", 1149905 to 1149908), in the green 13th anniversary gift bag
 *   (1149867) with the 13th Anniversary Fruit Basket and a card of the team's.
 * - **The 14th** (Publish 72, 21 September to 31 October 2011): "we ... included
 *   last years items": its ticket (1151617) chooses among the 13th's, in the
 *   14th anniversary gift bag (1151618).
 * - **The 15th** (Publish 78, 1 to 30 September 2012): the 15th Anniversary
 *   Gift Bag (1153146) with a harpsichord deed and a harpsichord roll, three
 *   anniversary muffins, the 15th anniversary cake of ten slices, and a
 *   Heritage Token ("due to request for ladders", game/features/heritage-items/index.ts).
 * - **The 16th** (Publish 83, 15 September to 14 October 2013): the 16th
 *   Anniversary Gift Bag (1154356) with the silver serving tray and the plant
 *   deed.
 * - **The 17th** (Publish 86, 1 September to 15 October 2014): the 17th
 *   Anniversary Gift Bag (1155416) with the marble bar (two countertops, one
 *   that holds things, and the sink), the bar sign, and an anniversary
 *   broadsword "Personally Engraved ... from" whom the cards are from.
 *
 * And Time of Legends' own:
 *
 * - **The 18th** (Publish 90, given 1 September to 18 November 2015): the
 *   18th Anniversary Gift Bag (1156141), holding a masonry recipe for one of
 *   the two 18th anniversary vases (701 or 702), the anniversary plate, the
 *   enchanted timepiece and a personally written anniversary card
 *   (game/features/anniversary-gifts/items.ts).
 * - **The 19th** (Publish 94, 1 September to 18 November 2016): the 19th
 *   Anniversary Gift Bag (1156877) with its gift token, "redeemable for a
 *   random Weathered Bronze sculpture tinkering recipe, a Potted Amaryllis,
 *   or an anniversary card": the recipe is one of 459 to 462 (the globe, the
 *   man on a bench, the fairy and the archer, each a tinker's of 200 bronze
 *   ingots), and the card one with the year's line.
 * - **The 20th** (Publish 98.1, 1 September to 18 November 2017): the 20th
 *   Anniversary Gift Bag (1157666) with its token, "used to redeem one of
 *   the following": the Confetti Cannon, the Platinum Dragon Statue, a Codex
 *   of Virtue deed, the Ultima Banner, the Scrolls of Alacrity and of
 *   Transcendence Books, the Power Scroll Book, the Small Display Cases
 *   (South and East), the White Leather Dye Tub and a harpsichord deed (of
 *   one of its ten colours), and the 9th anniversary's crystal and shadow
 *   tokens (1076592, 1076594), each a box of all the crystal or shadow
 *   furniture once confirmed (1076597).
 *
 * And Endless Journey's:
 *
 * - **The 21st** (Publish 101, 1 September to 18 November 2018): the 21st
 *   Anniversary Gift Bag (1158481, a backpack of 1151) with its token
 *   (1158485), for "a brass orrery or telescope" (1158479, 1158480), each in
 *   a bag of 2720 and "From the personal study of" one of Britannia's
 *   notables or, rarely, its owner (game/features/astronomy/index.ts), the telescope with
 *   Willebrord's primer; and a card of the year's line (1158486).
 * - **The 22nd** (Publish 106, 1 September to 18 November 2019), **the 23rd**
 *   (Publish 109, 1 September to 1 October 2020) and **the 24th** (Publish
 *   111, 22 September to 15 October 2021): each its year's gift bag (1159141,
 *   1159511, 1159738) with its token and a card of its line; the tokens give
 *   the copper wings, portraits, sunflower or ship relief (one time in ten
 *   antique), the silver plated lamppost, bubbling cauldron or tome, and the
 *   opal encrusted mobius, standing harp or ornamental opal, each in a bag of
 *   the year's colour (_data-ej.ts, ej.ts).
 *   Each is listed among the seasonal events from its era on.
 *
 * Each has its setting: off (the default), on, or in season (1 September,
 * for the 79 days to 18 November, as it was given; staff may change both).
 * The characters' age asked (30 days) and whom the cards are from are
 * settings too. Event `anniversary-gifts.given` (the character, `year`).
 *
 * Left out, for want of anything to make them from: the 19th's Potted
 * Amaryllis and, of the 20th's, the Sands of Sosaria, the Ask and Answer
 * Ball and the Sweet 16 Anniversary Pony (no source gives their looks);
 * the 9th's anniversary coin (1076790), the 12th's and 13th's anniversary
 * cards and the 16th's gift card (no look is known for them), the 16th's
 * pony statuette (nothing names it), the 15th's Sands of Sosaria (its
 * words, 1153152 to 1153170, but no look), the
 * 14th's new items (the notes do not name them) and the 17th's embroidered
 * bar towel (1155421: no look); the Platinum
 * Dragon Statue's engraving of "1 of 30 different events" (no source gives
 * the thirty). The harpsichord is given with no songs: harpsichord rolls give
 * them (game/items/harpsichords.ts).
 */

export interface AnniversaryGifts {
  /** Gives someone the gifts that are given now, they are old enough for and do not have yet: the years given. */
  offer(who: Being): number[];
  /** Gives someone a year's gift now, whatever its setting: true if it was given. */
  give(who: Being, year: number): boolean;
  /** A gift token used: its window of gifts. */
  useToken(token: Thing, by: Being): void;
  /** Chooses a token's gift by its key: what was made, or nothing. */
  redeem(token: Thing, by: Being, key: string): Thing | undefined;
  /** Keeps an enchanted timepiece's look by the hour. */
  track(piece: Thing): void;
  /** A 12th, 13th or 14th anniversary ticket used: its window of gifts, as a token's. */
  useTicket(ticket: Thing, by: Being): void;
  /** A crystal or shadow token used: confirmed, its box of furniture. */
  useFurnitureToken(token: Thing, by: Being): void;
  /** The box a crystal or shadow token gives, made now. */
  furnitureBox(token: Thing, by: Being): Thing | undefined;
  /** Keeps a grandfather clock, to chime on the hour. */
  trackClock(clock: Thing): void;
  status(): AnniversaryStatus;
  seasonalEvents(): SeasonalEvent[];
}

export interface AnniversaryStatus {
  minimumDays: number;
  cardFrom: string;
  gifts: {
    year: number;
    name: string;
    publish: string;
    since: EraKey;
    setting: string;
    running: boolean;
    season: { starts: string; days: number };
    given: number;
  }[];
}

interface Gift {
  readonly year: number;
  readonly name: string;
  readonly publish: string;
  /** The setting's name. */
  readonly key: string;
  readonly bag: number | string;
  readonly hue: number;
  /** Its words as it is given: in the pack, in the bank, and with no room in either (none where the game had none). */
  readonly told: readonly [pack: number, bank: number, none?: number];
  /** The era it came with, its season, and the look its bag or box is made in. */
  readonly since: EraKey;
  readonly season: Season;
  readonly graphic: number;
}

/** As each was given: from the first of September for 79 days, to the eighteenth of November. */
const SEASON: Season = { from: [9, 1], days: 79 };
const BAG = 0x0e76;
const ORDINALS: Readonly<Record<number, string>> = {
  9: 'ninth',
  10: 'tenth',
  12: 'twelfth',
  13: 'thirteenth',
  14: 'fourteenth',
  15: 'fifteenth',
  16: 'sixteenth',
  17: 'seventeenth',
};
const GIFTS: readonly Gift[] = [
  ...EARLIER_GIFTS.map((gift): Gift => ({
    year: gift.year,
    name: `The ${gift.year}th anniversary gift`,
    publish: gift.publish,
    key: ORDINALS[gift.year]!,
    bag: gift.bag,
    hue: gift.hue,
    told: gift.told,
    since: gift.since,
    season: gift.season,
    graphic: gift.graphic,
  })),
  {
    year: 18,
    name: 'The 18th anniversary gift',
    publish: 'Publish 90',
    key: 'eighteenth',
    bag: 1156141,
    hue: 1164,
    told: [1156142, 1156143, 1156144],
    since: 'tol',
    season: SEASON,
    graphic: BAG,
  },
  {
    year: 19,
    name: 'The 19th anniversary gift',
    publish: 'Publish 94',
    key: 'nineteenth',
    bag: 1156877,
    hue: 0,
    told: [1156878, 1156879, 1156880],
    since: 'tol',
    season: SEASON,
    graphic: BAG,
  },
  {
    year: 20,
    name: 'The 20th anniversary gift',
    publish: 'Publish 98.1',
    key: 'twentieth',
    bag: 1157666,
    hue: 0,
    told: [1157667, 1157668, 1157669],
    since: 'tol',
    season: SEASON,
    graphic: BAG,
  },
  // Endless Journey's 21st (Publish 101): given from 1 September to 18 November 2018 (one reference
  // server gives it in April and May 2019), in a backpack of 1151.
  {
    year: 21,
    name: 'The 21st anniversary gift',
    publish: 'Publish 101',
    key: 'twentyFirst',
    bag: 1158481,
    hue: 1151,
    told: [1158482, 1158483, 1158484],
    since: 'ej',
    season: SEASON,
    graphic: 0x0e75,
  },
  // Endless Journey's 22nd, 23rd and 24th (_data-ej.ts): each its year's gift bag with its token and card.
  {
    year: 22,
    name: 'The 22nd anniversary gift',
    publish: 'Publish 106',
    key: 'twentySecond',
    bag: 1159141,
    hue: 0,
    told: [1159142, 1159143, 1159144],
    since: 'ej',
    // "logged in between September 1 and November 18, 2019".
    season: SEASON,
    graphic: BAG,
  },
  {
    year: 23,
    name: 'The 23rd anniversary gift',
    publish: 'Publish 109',
    key: 'twentyThird',
    bag: 1159511,
    hue: 0,
    told: [1159512, 1159513, 1159514],
    since: 'ej',
    // "log in between September 1, 2020 and October 1, 2020".
    season: { from: [9, 1], days: 31 },
    graphic: BAG,
  },
  {
    year: 24,
    name: 'The 24th anniversary gift',
    publish: 'Publish 111',
    key: 'twentyFourth',
    bag: 1159738,
    hue: 0,
    told: [1159512, 1159513, 1159514],
    since: 'ej',
    // "logging in between Publish 111 World Wide Date and October 15, 2021": 22 September to 14 October, 23 days.
    season: { from: [9, 22], days: 23 },
    graphic: BAG,
  },
];

/** A token's gifts: its key, its words, and what it makes (kind, and a colour or recipe). */
interface Choice {
  readonly key: string;
  readonly cliloc: number;
  readonly kind: string;
}
const NINETEENTH: readonly Choice[] = [
  { key: 'sculpture recipe', cliloc: 1156886, kind: 'recipe scroll' }, // Recipe for a Bronze Sculpture
  { key: 'card', cliloc: 1156145, kind: 'anniversary card' },
];
const TWENTIETH: readonly Choice[] = [
  { key: 'confetti cannon', cliloc: 1157672, kind: 'confetti cannon' },
  { key: 'platinum dragon statue', cliloc: 1157673, kind: 'platinum dragon statue' },
  { key: 'codex of virtue', cliloc: 1113919, kind: 'codex of virtue deed' },
  { key: 'ultima banner', cliloc: 1113926, kind: 'ultima banner' },
  { key: 'alacrity book', cliloc: 1154321, kind: 'scrolls of alacrity book' },
  { key: 'transcendence book', cliloc: 1151679, kind: 'scrolls of transcendence book' },
  { key: 'power scroll book', cliloc: 1155684, kind: 'power scroll book' },
  { key: 'display case south', cliloc: 1155842, kind: 'small display case south deed' },
  { key: 'display case east', cliloc: 1155843, kind: 'small display case east deed' },
  { key: 'white leather dye tub', cliloc: 1149900, kind: 'white leather dye tub' },
  { key: 'harpsichord', cliloc: 1152937, kind: 'harpsichord deed' },
  // The 9th anniversary's crystal and shadow tokens: each a box of all its furniture.
  { key: 'crystal token', cliloc: 1076592, kind: 'crystal token' },
  { key: 'shadow token', cliloc: 1076594, kind: 'shadow token' },
];
/** The 21st's: "a token allowing the selection of a brass orrery or telescope", each in a bag of 2720; the telescope with Willebrord's primer. */
const TWENTY_FIRST: readonly Choice[] = [
  { key: 'brass orrery', cliloc: 1158479, kind: 'brass orrery' },
  { key: 'brass telescope', cliloc: 1158480, kind: 'personal telescope' },
];
const TWENTY_FIRST_BAG_HUE = 2720;
/** The tokens chosen from, by kind: each one's year and its gifts. */
const TOKENS: Readonly<Record<string, { year: number; choices: readonly Choice[] }>> = {
  'nineteenth anniversary gift token': { year: 19, choices: NINETEENTH },
  'twentieth anniversary gift token': { year: 20, choices: TWENTIETH },
  'twenty-first anniversary gift token': { year: 21, choices: TWENTY_FIRST },
  ...Object.fromEntries(
    EJ_ANNIVERSARIES.map((one) => [
      one.token,
      {
        year: one.year,
        choices: one.choices.map((choice) => ({
          key: choice.key,
          cliloc: choice.cliloc,
          kind: choice.kinds[0]!,
        })),
      },
    ]),
  ),
};
/** The 19th's sculpture recipes: the archer, the fairy, the globe, the man on a bench. */
const SCULPTURE_RECIPES = [459, 460, 461, 462] as const;
/** The harpsichord's colours. */
const HARPSICHORD_HUES = [1168, 1177, 1195, 1910, 1922, 1933, 2498, 2584, 2541, 2609] as const;
/** The anniversary card's look and colour, and the 18th's events of history on its plate. */
const CARD_HUE = 124;
const PLATE_EVENTS = [1156150, 1156157] as const;
const TOKEN_WINDOW = windowKind(0x7e, import.meta.url, 'an anniversary gift token');
const FURNITURE_WINDOW = windowKind(0x7f01, import.meta.url, 'the crystal and shadow tokens');
const DAY = 86_400_000;

const random = (n: number): number => Math.floor(Math.random() * n);

// ---- the windows ---------------------------------------------------------------------------

/** A gift of a token's window: its key, its words, and what fills their blanks (the card's from and to). */
interface ShownChoice {
  readonly key: string;
  readonly cliloc: number;
  readonly args?: string;
}

/**
 * An anniversary token's or ticket's window, as the game sends it: 400 wide
 * on 9270, "Happy Anniversary! Please choose a gift:" (1156888), and a button
 * beside each gift's name, 25 apart. Each button stands for its gift's key.
 */
function tokenSheet(choices: readonly ShownChoice[]): Sheet<string> {
  const height = 70 + choices.length * 25;
  const sheet = new Sheet<string>({ width: 400, height, frame: 0, kind: TOKEN_WINDOW })
    .panel(0, 0, 400, height, 9270)
    .cliloc(20, 15, 360, 20, 1156888, 0x7fff); // Happy Anniversary! Please choose a gift:
  choices.forEach((choice, i) =>
    sheet
      .button(20, 45 + i * 25, choice.key, [0xfa5, 0xfa7])
      .cliloc(60, 45 + i * 25, 320, 20, choice.cliloc, {
        color: 0x7fff,
        ...(choice.args !== undefined ? { args: choice.args } : {}),
      }),
  );
  return sheet;
}

/** A gift's words as the token's window shows them: the card's, from whom the cards are from to its holder. */
const shownChoice = (choice: Choice, from: string, to: string): ShownChoice => ({
  key: choice.key,
  cliloc: choice.cliloc,
  ...(choice.key === 'card' ? { args: `${from}\t${to}` } : {}),
});

/** The crystal and shadow tokens' question, on the classic titled confirmation (1049004). */
const furnitureSheet = () =>
  titledConfirm({
    kind: FURNITURE_WINDOW,
    at: [200, 200],
    // Clicking "OK" will create the items in your backpack if there is room.  Otherwise it will be created in your bankbox.
    text: { cliloc: 1076597 },
  });

previews(
  'anniversary gift token',
  Object.fromEntries(
    [...Object.entries(TICKETS), ...Object.entries(TOKENS)].map(([kind, { choices }]) => [
      kind,
      () => tokenSheet(choices.map((one) => shownChoice(one, 'the staff', sample.name(2)))),
    ]),
  ),
  {
    description: "An anniversary gift token or ticket used from the pack: its year's gifts.",
    file: import.meta.url,
  },
);
previews(
  'crystal and shadow tokens',
  { 'asked first': () => furnitureSheet() },
  {
    description:
      "The 9th anniversary's crystal and shadow tokens, used from the pack: a box of all the furniture, asked first.",
    file: import.meta.url,
  },
);

function giftSettings(): SettingSpecs {
  const specs: Record<string, SettingSpecs[string]> = {};
  for (const gift of GIFTS) {
    specs[gift.key] = {
      label: gift.name,
      help: `Whether characters entering the game are given ${gift.name.replace(/^The /, 'the ')} (${gift.publish}, from its era on): off, on, or in season (each year from its season's first day, for its days, as it was given).`,
      type: 'choice',
      default: 'off',
      options: ['off', 'on', 'in season'],
    };
    specs[`${gift.key}Starts`] = {
      label: `${gift.name}: its season begins`,
      help: 'The month and day its season begins each year, as 09-01 for the first of September.',
      type: 'text',
      default: dayText(gift.season.from),
      maxLength: 5,
    };
    specs[`${gift.key}Days`] = {
      label: `${gift.name}: days its season lasts`,
      help: 'How many days its season lasts from the day it begins.',
      type: 'number',
      default: gift.season.days,
      min: 1,
      max: 366,
      unit: 'days',
    };
  }
  specs['minimumDays'] = {
    label: 'Days old to have an anniversary gift',
    help: 'How old a character must be to be given an anniversary gift. The game asked thirty days.',
    type: 'number',
    default: 30,
    min: 0,
    max: 3650,
    unit: 'days',
  };
  specs['cardFrom'] = {
    label: 'Whom the anniversary cards are from',
    help: 'The name the personally written anniversary cards are signed with: "A Personally Written Anniversary Card from <this> to <the character>". The game\'s were from its team.',
    type: 'text',
    default: 'the staff',
    maxLength: 40,
  };
  return specs;
}

export default system(
  'anniversary-gifts',
  ({ engine, shard, store, settings, provide, use, onLogin, every, after }) => {
    const mine = settings(giftSettings()) as unknown as Record<string, string | number>;
    // The time, in milliseconds, by the world's clock.
    const clock = (): number => engine.wallClock() * 1000;
    const seasonFor = (gift: Gift): Season =>
      seasonOf(
        {
          seasonStarts: String(mine[`${gift.key}Starts`] ?? ''),
          seasonDays: Number(mine[`${gift.key}Days`] ?? gift.season.days),
        },
        gift.season,
      );
    const modeOf = (gift: Gift): string => String(mine[gift.key] ?? 'off');
    // Each year's gift has its season named to the scheduler, from its era on; given as characters enter.
    const seasons = new Map(
      GIFTS.map((gift) => [
        gift.year,
        eventSeason(engine, {
          name: gift.name.replace(/^The /, ''),
          title: `${gift.name}: given to characters entering the game`,
          mode: () => modeOf(gift),
          season: () => seasonFor(gift),
          allowed: () => engine.era.atLeast(gift.since),
          file: import.meta.url,
        }),
      ]),
    );
    const runs = (gift: Gift): boolean => seasons.get(gift.year)!.running();
    const flag = (gift: Gift): string => `anniversaryGift${gift.year}`;
    const givenCount = (gift: Gift): number => store.get<number>(`given:${gift.year}`) ?? 0;

    /** The card: from whom the setting says, to its holder, with its year's line. */
    function card(into: Thing, to: Being, line: number, hue = CARD_HUE): Thing | undefined {
      const made = into.add('anniversary card', 1);
      if (!made) return undefined;
      made.setHue(hue);
      made.set('line', line);
      made.set('nameLine', {
        cliloc: 1156145,
        args: `${String(mine['cardFrom'] || 'the staff')}\t${to.name}`,
      }); // A Personally Written Anniversary Card from ~1_name~ to ~2_name~
      return made;
    }

    /** Fills a year's bag. */
    function fill(bag: Thing, gift: Gift, who: Being): void {
      // Endless Journey's 22nd to 24th: the year's token and a card of its line.
      const later = EJ_ANNIVERSARIES.find((one) => one.year === gift.year);
      if (later) {
        bag.add(later.token, 1);
        card(bag, who, later.cardLine);
        return;
      }
      if (gift.year === 18) {
        const scroll = bag.add('recipe scroll', 1);
        scroll?.set('recipe', random(2) === 0 ? 701 : 702);
        const plate = bag.add('anniversary plate', 1);
        plate?.set(
          'engraving',
          random(100) === 0
            ? `${who.name}'s First Adventure in Britannia`
            : PLATE_EVENTS[0] + random(PLATE_EVENTS[1] - PLATE_EVENTS[0] + 1),
        );
        bag.add('enchanted timepiece', 1);
        card(bag, who, 1156146);
      } else if (gift.year === 19) bag.add('nineteenth anniversary gift token', 1);
      else if (gift.year === 20) bag.add('twentieth anniversary gift token', 1);
      else if (gift.year === 21) {
        // Its token and a card of the year's line, of 85.
        bag.add('twenty-first anniversary gift token', 1);
        card(bag, who, 1158486, 85);
      } else if (gift.year === 10) {
        // Two Heritage Tokens (game/features/heritage-items/index.ts) and a fireworks wand.
        for (let i = 0; i < 2; i++) bag.add('heritage token', 1, { apart: true });
        bag.add('fireworks wand', 1);
      } else if (gift.year === 9) {
        const furniture = [...CRYSTAL_FURNITURE, ...SHADOW_FURNITURE];
        bag.add(furniture[random(furniture.length)]![0], 1);
      } else if (gift.year === 15) {
        bag.add('harpsichord deed', 1)?.setHue(HARPSICHORD_HUES[random(HARPSICHORD_HUES.length)]!);
        bag.add('harpsichord roll', 1);
        for (let i = 0; i < 3; i++) bag.add('anniversary muffin', 1, { apart: true });
        const cake = bag.add('fifteenth anniversary cake', 1);
        cake?.set('nameLine', { cliloc: 1153150, args: who.name }); // A 15th Anniversary Cake Decorated by ~1_name~
        // "Heritage Token (due to request for ladders)" (game/features/heritage-items/index.ts).
        bag.add('heritage token', 1);
      } else if (gift.year === 16) {
        bag.add('sixteenth anniversary serving tray', 1);
        bag.add('sixteenth anniversary plant deed', 1);
      } else if (gift.year === 17) {
        for (let i = 0; i < 2; i++) bag.add('marble bar countertop', 1, { apart: true });
        bag.add('marble bar countertop cabinet', 1);
        bag.add('marble bar sink', 1);
        bag.add('bar sign', 1);
        const sword = bag.add('broadsword', 1);
        sword?.set('nameLine', {
          cliloc: 1155422,
          args: `${String(mine['cardFrom'] || 'the staff')}\t${who.name}`,
        }); // A Personally Engraved Broadsword from ~1_name~ to ~2_name~
        sword?.set('blessed', true);
      }
    }

    /** A ticket's bag: the chosen gift and what its year's bag holds besides. */
    function ticketBag(into: Thing, kind: string, choice: TicketChoice): Thing | undefined {
      const ticket = TICKETS[kind];
      if (!ticket || !into.fits(ticket.graphic, 1)) return undefined;
      const bag = into.add(ticket.graphic, 1, { apart: true });
      if (!bag) return undefined;
      bag.set('cliloc', ticket.bag);
      if (ticket.hue) bag.setHue(ticket.hue);
      const made = bag.add(choice.kind, 1);
      if (!made) {
        bag.remove();
        return undefined;
      }
      if (ticket.year === 12) bag.add('twelfth anniversary cake', 1);
      if (ticket.year === 13) bag.add('thirteenth anniversary fruit basket', 1);
      return made;
    }

    function give(who: Being, year: number): boolean {
      const gift = GIFTS.find((one) => one.year === year);
      if (!gift || !who.isPlayer || who.dead || !engine.era.atLeast(gift.since)) return false;
      const inPack = who.pack?.fits(gift.graphic, 1) ? who.pack : undefined;
      const into = inPack ?? (who.bankBox.fits(gift.graphic, 1) ? who.bankBox : undefined);
      if (!into) {
        if (gift.told[2] !== undefined) who.tellCliloc(gift.told[2]); // Happy Nth Anniversary! To get your gift, please remove some items from your backpack or bank and log back in.
        return false;
      }
      // The 12th, 13th and 14th give a ticket, chosen from later.
      const ticket = Object.entries(TICKETS).find(([, one]) => one.year === gift.year)?.[0];
      if (ticket) {
        if (!into.add(ticket, 1)) return false;
      } else {
        const bag = into.add(gift.graphic, 1, { apart: true });
        if (!bag) return false;
        if (typeof gift.bag === 'number') bag.set('cliloc', gift.bag);
        else bag.rename(gift.bag);
        if (gift.hue) bag.setHue(gift.hue);
        fill(bag, gift, who);
      }
      who.save(flag(gift), true);
      store.set(`given:${gift.year}`, givenCount(gift) + 1);
      who.tellCliloc(inPack ? gift.told[0] : gift.told[1]); // ...placed a gift for you in your backpack / bank box.
      engine.announce('anniversary-gifts.given', { ...engine.describe(who), year: gift.year });
      return true;
    }

    function offer(who: Being): number[] {
      if (!who.isPlayer || who.dead) return [];
      const born = who.createdAt;
      if (born !== undefined && clock() - born < Number(mine['minimumDays'] ?? 30) * DAY) return [];
      return GIFTS.filter(
        (gift) => runs(gift) && who.saved[flag(gift)] !== true && give(who, gift.year),
      ).map((gift) => gift.year);
    }
    onLogin((who) => {
      // The hook is laid once the other systems are up: by a minute's tick or the first to come in.
      hookPour();
      void offer(who);
    });

    // ---- the tokens ---------------------------------------------------------------------------

    const choicesOf = (token: Thing): readonly Choice[] =>
      TICKETS[token.kind ?? '']?.choices ?? TOKENS[token.kind ?? '']?.choices ?? TWENTIETH;

    function useToken(token: Thing, by: Being): void {
      if (!by.pack || !token.isWithin(by.pack)) return void by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const from = String(mine['cardFrom'] || 'the staff');
      tokenSheet(choicesOf(token).map((one) => shownChoice(one, from, by.name))).showThen(
        by,
        (answer) => {
          if (answer) redeem(token, by, answer.pressed);
        },
      );
    }

    function redeem(token: Thing, by: Being, key: string): Thing | undefined {
      if (!token.exists || !by.pack || !token.isWithin(by.pack)) return undefined;
      const choice = choicesOf(token).find((one) => one.key === key);
      if (!choice) return undefined;
      let made: Thing | undefined;
      const ticket = TICKETS[token.kind ?? ''];
      if (ticket) made = ticketBag(by.pack, token.kind!, choice);
      else if (choice.key === 'card') made = card(by.pack, by, 1156889);
      else if (token.kind === 'twenty-first anniversary gift token') {
        // In a bag of its own, "From the personal study of" someone (game/features/astronomy/index.ts); the telescope with the primer.
        const bag = by.pack.fits(BAG, 1) ? by.pack.add(BAG, 1, { apart: true }) : undefined;
        made = bag?.add(choice.kind, 1);
        if (bag && made) {
          bag.setHue(TWENTY_FIRST_BAG_HUE);
          use<{ fromStudy(thing: Thing, owner: Being): void }>('astronomy')?.fromStudy(made, by);
          if (choice.kind === 'personal telescope') bag.add('primer on britannian astronomy', 1);
        } else bag?.remove();
      } else if (EJ_ANNIVERSARIES.some((one) => one.token === token.kind)) {
        // Endless Journey's 22nd to 24th: the gift in a bag of the year's colour; the 22nd's one time in ten antique.
        const year = EJ_ANNIVERSARIES.find((one) => one.token === token.kind)!;
        const chosen = year.choices.find((one) => one.key === choice.key);
        const kinds = chosen?.kinds ?? [];
        const bag = by.pack.fits(BAG, 1) ? by.pack.add(BAG, 1, { apart: true }) : undefined;
        const antique = year.year === 22 && Math.random() < ANTIQUE.chance;
        const pieces = bag
          ? kinds.map((kind, at) => {
              const piece = bag.add(kind, 1, { apart: true });
              const look = chosen?.looks?.[at];
              if (piece && look !== undefined) engine.setGraphic(piece, look);
              return piece;
            })
          : [];
        if (bag && pieces.length > 0 && pieces.every((one) => one !== undefined)) {
          bag.setHue(year.bagHue);
          for (const piece of pieces) {
            if (!antique) continue;
            piece!.setHue(ANTIQUE.hue);
            piece!.set('antique', true);
          }
          made = pieces[0];
        } else bag?.remove();
      } else {
        made = by.pack.add(choice.kind, 1);
        if (made && choice.key === 'sculpture recipe')
          made.set('recipe', SCULPTURE_RECIPES[random(SCULPTURE_RECIPES.length)]);
        if (made && choice.key === 'harpsichord')
          made.setHue(HARPSICHORD_HUES[random(HARPSICHORD_HUES.length)]!);
      }
      if (!made) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      token.remove();
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      engine.announce('anniversary-gifts.redeemed', {
        ...engine.describe(by),
        year: ticket?.year ?? TOKENS[token.kind ?? '']?.year ?? 20,
        gift: choice.key,
      });
      return made;
    }

    /** A crystal or shadow token, used from the pack: confirmed, a box of all its furniture, in the pack or else the bank. */
    function useFurnitureToken(token: Thing, by: Being): void {
      if (!by.pack || !token.isWithin(by.pack)) return void by.tellCliloc(1062334); // This item must be in your backpack to be used.
      furnitureSheet().showThen(by, (answer) => {
        if (answer?.pressed !== true) return;
        furnitureBox(token, by);
      });
    }
    function furnitureBox(token: Thing, by: Being): Thing | undefined {
      if (!token.exists || !by.pack || !token.isWithin(by.pack)) return undefined;
      const crystal = token.kind === 'crystal token';
      const into = by.pack.fits(0x09aa, 1) ? by.pack : by.bankBox;
      const box = into.add(0x09aa, 1, { apart: true });
      if (!box) return undefined;
      box.set('cliloc', crystal ? 1076712 : 1076713); // A Box of Crystal Items / A Box of Shadow Items
      box.setHue(crystal ? CRYSTAL_HUE : 1902);
      for (const [deed] of crystal ? CRYSTAL_FURNITURE : SHADOW_FURNITURE) box.add(deed, 1);
      token.remove();
      engine.announce('anniversary-gifts.redeemed', {
        ...engine.describe(by),
        year: 9,
        gift: token.kind,
      });
      return box;
    }

    // ---- the grandfather clocks and the marble bar's sink ------------------------------------------

    const clocks = (): number[] => store.get<number[]>('clocks') ?? [];
    function trackClock(clock: Thing): void {
      if (!clocks().includes(clock.serial)) store.set('clocks', [...clocks(), clock.serial]);
    }
    /** "Chime on the hour": a clock locked down chimes to the players within ten paces as the hour comes round. */
    const chimed = new Map<number, number>();
    function chime(): void {
      const left: number[] = [];
      for (const serial of clocks()) {
        const clock = shard.thing(serial);
        if (!clock?.exists) continue;
        left.push(serial);
        if (typeof clock.data['lockedDown'] !== 'number' || clock.holder || !clock.spot) continue;
        const { hours, minutes, total } = gameTime(clock.map ?? 0, clock.spot.x);
        if (minutes !== 0 || chimed.get(serial) === total) continue;
        chimed.set(serial, total);
        for (const who of shard.players())
          if (
            who.map === clock.map &&
            Math.max(Math.abs(who.x - clock.spot.x), Math.abs(who.y - clock.spot.y)) <= CHIME_RANGE
          )
            who.hear(chimeOf(hours));
      }
      if (left.length !== clocks().length) store.set('clocks', left);
    }
    every(5, chime);

    // Water poured from a pitcher into the marble bar's sink fills it.
    let hooked = false;
    const hookPour = (): void => {
      const beverages = use<Beverages>('beverages');
      if (hooked || !beverages) return;
      hooked = true;
      beverages.onPour((by, vessel, into, state) => {
        const look = SINK.find(([empty]) => empty === into.graphic);
        if (!look || !SINK_EMPTY.includes(into.graphic)) return false;
        if (state.drink !== 'water') return false;
        engine.setGraphic(into, look[1]);
        beverages.fill(vessel, undefined, 0);
        by.sound(0x4e);
        return true;
      });
    };
    after(0, hookPour);

    // ---- the enchanted timepieces ----------------------------------------------------------------

    const timepieces = (): number[] => store.get<number[]>('timepieces') ?? [];
    function track(piece: Thing): void {
      if (!timepieces().includes(piece.serial))
        store.set('timepieces', [...timepieces(), piece.serial]);
    }
    every(60, () => {
      const left: number[] = [];
      for (const serial of timepieces()) {
        const piece = shard.thing(serial);
        if (!piece?.exists || piece.kind !== 'enchanted timepiece') continue;
        showTime(piece);
        left.push(serial);
      }
      if (left.length !== timepieces().length) store.set('timepieces', left);
    });

    // ---- how they stand --------------------------------------------------------------------------

    function status(): AnniversaryStatus {
      return {
        minimumDays: Number(mine['minimumDays'] ?? 30),
        cardFrom: String(mine['cardFrom'] ?? ''),
        gifts: GIFTS.map((gift) => {
          const season = seasonFor(gift);
          return {
            year: gift.year,
            name: gift.name,
            publish: gift.publish,
            since: gift.since,
            setting: modeOf(gift),
            running: runs(gift),
            season: { starts: dayText(season.from), days: season.days },
            given: givenCount(gift),
          };
        }),
      };
    }

    // Listed from its era on: a later year's is not yet an event.
    const seasonalEvents = (): SeasonalEvent[] =>
      GIFTS.filter((gift) => engine.era.atLeast(gift.since)).map((gift) => ({
        key: `anniversary-gifts:${gift.year}`,
        name: gift.name,
        since: gift.since,
        publish: gift.publish,
        mode: modeOf(gift) as EventMode,
        running: runs(gift),
        season: seasonFor(gift),
        setting: { script: 'system:anniversary-gifts', name: gift.key },
        about: `Characters entering the game at least thirty days old are given ${gift.name.replace(/^The /, 'the ')}, once each.`,
      }));

    provide('anniversary-gifts', {
      offer,
      give,
      useToken,
      redeem,
      track,
      useTicket: useToken,
      useFurnitureToken,
      furnitureBox,
      trackClock,
      status,
      seasonalEvents,
    } satisfies AnniversaryGifts);
  },
  {
    about:
      "The anniversary gifts, each in its era: Mondain's Legacy's 9th (Publish 43: crystal or shadow furniture) and 10th (Publish 47: two Heritage Tokens and a fireworks wand), Stygian Abyss's 12th (Publish 61: a ticket for a gift), High Seas' 13th to 17th (Publishes 68.3, 72, 78, 83 and 86), and Time of Legends' 18th (Publish 90: the plate, the enchanted timepiece, the card and a vase recipe), the 19th (Publish 94: a token for a bronze sculpture recipe or a card) and the 20th (Publish 98.1: a token for one of eleven gifts), and Endless Journey's 21st (Publish 101: a token for a brass orrery or telescope), 22nd (Publish 106: copper gifts), 23rd (Publish 109: silver plated gifts) and 24th (Publish 111: opal gifts), each a seasonal event.",
    since: 'ml',
  },
);
