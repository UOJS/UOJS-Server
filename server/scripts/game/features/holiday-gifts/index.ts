import {
  system,
  type Being,
  type EraKey,
  type SettingSpecs,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { Sheet, pictureWindow, previews, reader, windowKind } from '../../_ui/index.ts';
import {
  BOX_HUES,
  DOVES,
  GARLAND,
  GARLAND_STRINGERS,
  GIFT_BOXES,
  HOLIDAY_YEARS,
  JEWELRY_BOX,
  PIRATES,
  POINTSETTIA,
  POINTSETTIA_HUES,
  RARE_BOXES,
  RARE_BOX_CHANCE,
  RARE_BOX_HUES,
  SIGN,
  SIGN_GREETINGS,
  TILES,
  TILES_IN_A_BOX,
  WALL_ART,
  WALL_ART_PLACES,
  WREATH_PLACES,
  type HolidayYear,
} from './_data.ts';
import {
  dayText,
  eventSeason,
  seasonOf,
  type EventMode,
  type Season,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import {
  JEWELS_PER_PAGE,
  jewelPages,
  jewelryBoxSheet,
  type JewelFilter,
  type JewelSort,
} from './_jewelry-box.ts';

/**
 * The holiday gifts, each its era's, given to characters "at least 30 days
 * old" as they come into the game while it is given, once each.
 *
 * - **2014** (High Seas, Publish 88, 19 November 2014: "2014 Holiday Items"):
 *   a randomly hued gift box in the bank, holding a marble fireplace (green,
 *   blue or gold, at random), a grinder, a steam powered beverage maker and a
 *   power scroll book (features/holiday-gifts/items.ts). On or off, as it was set
 *   before the others came (its setting `enabled`).
 * - Each later year's is a token, in the pack (or the bank), used from the
 *   pack to choose a gift ("Happy Holidays! Please choose a gift:", 1156381),
 *   which comes in a holiday gift box ("one of 8 holiday gift boxes" in "a
 *   variety of colors, plus eight rarely obtained colors") with a gingerbread
 *   cookie, the token used up ("Your gift has been created and placed in your
 *   backpack.", 1062306):
 *   - **2015** (Time of Legends, Publish 91, 1 December to 1 January): the
 *     recipe for a chocolate nutcracker (dark, milk or white: a cook's, of a
 *     sweet cocoa butter, a gold foil sheet from the Valley of Eodon and cocoa
 *     liquor, wrapped in gold foil; unwrapped from the pack, 1156393, one time
 *     in ten it holds a Card of Semidar, 1156439), a Mannequin Deed
 *     (game/features/mannequins/index.ts) or the recipe for a runic atlas.
 *   - **2016** (Publish 95, 1 December to 1 January): a box of grass, snow or
 *     sand tiles, three to a box, for a home.
 *   - **2017** (Publish 98.2, 1 to 31 December): the Holiday Bells, the
 *     Holiday Ribbon, the Candy Cane, the Firefly Garland ("hand strung" by
 *     one of its creatures, 1157970; "an animated light source that you
 *     toggle by double-clicking it") or the Jewelry Box (holds 500 pieces of
 *     jewellery, "must be locked down to use", 1157727; rings, bracelets,
 *     necklaces, earrings and talismans only, 1157724; full, 1157723; dyed
 *     with furniture dyes, natural dyes and pigments; what it holds weighs a
 *     third). Used, its window (_jewelry-box.ts) shows what it holds, fifty
 *     to a page, by a filter kept with the box (ring, bracelet, earrings,
 *     necklace, talisman or all); a piece clicked there goes back to the
 *     pack, and ADD JEWELRY there asks for pieces to put in. Who may use it
 *     is its Set Access in the house, its co-owners at first (1061637 to
 *     others; 1010563 to one who drops something on it). Told:
 *     `holiday-gift.jewel-taken` (the character, `box`, `thing`).
 *   - **2018** (Endless Journey, Publish 103, 4 December 2018 to 4 January
 *     2019): a wreath ("Made From Handpicked Trees Near" one of its places,
 *     1158828; dyed with regular dyes, pigments and natural dyes), a
 *     Candlelit Holiday Sign (double-clicked within three tiles it shows its
 *     greeting, one of four; locked down in a house, its owner's menu changes
 *     the greeting, 1158829, 1158830, and lights or douses its candles,
 *     1155742) or a Recipe Book (game/crafting/recipe-books.ts); the box holds a poinsettia
 *     besides ("in a variety of common and rare hues") and "a special edition
 *     of The Town Cryer" (1158805, 1158806).
 *   - **2019** (Publish 107, 3 December 2019 to 3 January 2020): Holiday
 *     Wall Art (one of three designs, "crafted by a glassblower from" a city,
 *     1159260; a light, lit or put out by double-clicking), a Dove Cage (it
 *     coos, sound 1663; "A Cage With A Single ~ Dove", 1159261; dyed with dye
 *     tubs, natural and promotional dyes) or a Jolly Holiday Tree (a house
 *     add-on from its deed, "from" one of its pirates, 1159271; dyed whole,
 *     where it stands, by a co-owner of its house), with a poinsettia.
 *
 * Each later year has its setting: off (the default), on, or in season (its
 * days as it was given; staff may change both). The characters' age asked
 * (30 days) is a setting. Events `holiday-gift.given` (the character,
 * `year`) and `holiday-gift.redeemed` (and `gift`).
 *
 * Left out, for want of a source: of 2015's, the Potted Snowfluff Tree
 * (1156379: no look of it is known); of 2016's, the Floor Mosaic, the Decorative Sleigh
 * & Reindeer and the Snowy Holiday Tree (1157124 to 1157126: the client has
 * their pieces' looks but no source says how they are laid out); the names on
 * 2017's bells, ribbon and candy cane ("36 different characters", the event
 * moderators, the development team: no source lists them); the names the
 * notes count beyond those any source lists (the wreath's sixty places, the
 * dove cage's forty-three doves and the wall art's twenty-six cities); and
 * the rare hues the notes speak of but do not give (each is in its common
 * hues here, the boxes in their own rare ones). The client has no token for
 * a holiday of 2020 or 2021 (its words run from 2015's to 2019's and then
 * 2022's), so there is none here.
 *
 * From Endless Journey an Endless Journey account is given none: "Holiday
 * gifts" are not theirs (Publish 99; game/social/endless-accounts.ts). Staff may still
 * give one.
 */

export interface HolidayGifts {
  /** Gives someone the gifts given now that they are old enough for and do not have yet: the years given. */
  offerAll(who: Being): number[];
  /** Gives the 2014 gift, if it is on and they may have it: true if it was given. */
  offer(who: Being): boolean;
  /** Gives someone a year's gift now, whatever its setting: true if it was given. */
  give(who: Being, year: number): boolean;
  useToken(token: Thing, by: Being): void;
  /** Chooses a token's gift by its key: the box made, or nothing. */
  redeem(token: Thing, by: Being, key: string): Thing | undefined;
  useNutcracker(nut: Thing, by: Being): void;
  useSign(sign: Thing, by: Being): void;
  toggleLight(thing: Thing, by: Being): void;
  useDoveCage(cage: Thing, by: Being): void;
  useJewelryBox(box: Thing, by: Being): void;
  /** Something dropped onto a jewelry box: whether it went in. */
  receiveJewel(box: Thing, given: Thing, by: Being): boolean;
  useTreeDeed(deed: Thing, by: Being): void;
  useSpecialEdition(paper: Thing, by: Being): void;
  /** A dye on one of these gifts: undefined if it is none, else whether it was dyed. */
  dyePlaced(
    thing: Thing,
    by: Being,
    hue: number,
    how: 'tub' | 'furniture' | 'natural' | 'pigment',
  ): boolean | undefined;
  chopped(by: Being, piece: Thing): void;
  tooltip(thing: Thing): TooltipLine[];
  status(): HolidayStatus;
  seasonalEvents(): SeasonalEvent[];
}

export interface HolidayStatus {
  minimumDays: number;
  gifts: {
    year: number;
    name: string;
    publish: string;
    since: EraKey;
    ofEra: boolean;
    setting: string;
    running: boolean;
    season: { starts: string; days: number } | null;
    given: number;
    redeemed: number;
    choices: string[];
  }[];
}

const OLD_YEAR = 2014;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The 2014 box's looks: one of these, in a random colour. */
const OLD_BOXES = [0x232a, 0x232b];
const FIREPLACES = ['green', 'blue', 'gold'];
const TOKEN_WINDOW = windowKind(0x7c53, import.meta.url, 'a holiday gift token');
const SIGN_WINDOW = windowKind(0x7c54, import.meta.url, 'the candlelit holiday sign');
const PAPER_WINDOW = windowKind(0x7c55, import.meta.url, "the Town Cryer's special edition");
/** The nutcrackers: wrapped and unwrapped looks, and each chocolate's colour unwrapped. */
const NUT_BARE = 0x9c12;
const NUTS: Readonly<Record<string, { hue: number; wrapped: number; bare: number }>> = {
  'dark chocolate nutcracker': { hue: 0x465, wrapped: 1156387, bare: 1156390 },
  'milk chocolate nutcracker': { hue: 0x461, wrapped: 1156388, bare: 1156391 },
  'white chocolate nutcracker': { hue: 0x47e, wrapped: 1156389, bare: 1156392 },
};
/** Where jewellery is worn: a ring (8), a talisman (9), a necklace (10), a bracelet (14), earrings (18). */
const JEWELLERY_LAYERS = new Set([8, 9, 10, 14, 18]);
/** The jewelry box's filter: each sort by where it is worn. */
const JEWEL_SORTS: Readonly<Record<number, JewelSort>> = {
  8: 'ring',
  9: 'talisman',
  10: 'necklace',
  14: 'bracelet',
  18: 'earrings',
};
const FILTER_KEYS: Readonly<Record<JewelFilter, true>> = {
  ring: true,
  bracelet: true,
  earrings: true,
  necklace: true,
  talisman: true,
  all: true,
};

const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

// ---- the windows ---------------------------------------------------------------------------

/**
 * A holiday token's window, as the game sends it: 400 wide on 9270, "Happy
 * Holidays! Please choose a gift:" (1156381), and a button beside each
 * gift's name, 25 apart. Each button stands for its gift's key.
 */
function tokenSheet(choices: readonly { key: string; cliloc: number }[]): Sheet<string> {
  const height = 70 + choices.length * 25;
  const sheet = new Sheet<string>({ width: 400, height, frame: 0, kind: TOKEN_WINDOW })
    .panel(0, 0, 400, height, 9270)
    .cliloc(20, 15, 360, 20, 1156381, 0x7fff); // Happy Holidays! Please choose a gift:
  choices.forEach((choice, i) =>
    sheet
      .button(20, 45 + i * 25, choice.key, [0xfa5, 0xfa7])
      .cliloc(60, 45 + i * 25, 320, 20, choice.cliloc, 0x7fff),
  );
  return sheet;
}

/** The candlelit sign's greeting, its picture alone. */
const signSheet = (picture: number) =>
  pictureWindow({ picture, width: 300, height: 300, at: [100, 100], kind: SIGN_WINDOW });

/** The Town Cryer's special edition: its headline and its story, scrolling, on the scroll. */
const paperSheet = () =>
  reader({
    width: 460,
    height: 500,
    frame: 0,
    at: [60, 40],
    kind: PAPER_WINDOW,
    panel: { art: 9380 },
    // Bewildering Encounters on Trade Routes, Guards Move to Quell Fear
    title: { x: 40, y: 50, cliloc: 1158805, width: 380, height: 40, color: 0x7fff },
    body: { x: 40, y: 100, cliloc: 1158806, width: 380, height: 360, scroll: true, color: 0x7fff },
  });

previews(
  'holiday gift token',
  Object.fromEntries(HOLIDAY_YEARS.map((gift) => [`${gift.year}`, () => tokenSheet(gift.choices)])),
  {
    description: "A holiday gift token used from the pack: the year's gifts to choose from.",
    file: import.meta.url,
  },
);
previews(
  'candlelit holiday sign',
  Object.fromEntries(SIGN_GREETINGS.map(([picture, words]) => [words, () => signSheet(picture)])),
  {
    description: "The candlelit holiday sign, used from three paces: its greeting's picture.",
    file: import.meta.url,
  },
);
previews(
  'town cryer special edition',
  { 'the story': () => paperSheet() },
  {
    description: "2018's Town Cryer special edition, from a holiday gift box, used from two paces.",
    file: import.meta.url,
  },
);

function settingsSpec(): SettingSpecs {
  const specs: Record<string, SettingSpecs[string]> = {
    enabled: {
      label: 'The 2014 holiday gift',
      help: "Whether characters entering the game are given 2014's holiday gift box (High Seas' Publish 88): a marble fireplace, a grinder, a steam powered beverage maker and a power scroll book, once each.",
      type: 'boolean',
      default: false,
    },
    minimumDays: {
      label: 'Days old to have it',
      help: 'How old a character must be to be given a holiday gift. The game asked thirty days.',
      type: 'number',
      default: 30,
      min: 0,
      max: 3650,
      unit: 'days',
    },
  };
  for (const gift of HOLIDAY_YEARS) {
    const key = `gift${gift.year}`;
    specs[key] = {
      label: `The ${gift.year} holiday gift`,
      help: `Whether characters entering the game are given the ${gift.year} holiday gift token (${gift.publish}, from its era on): off, on, or in season (${gift.seasonSays}).`,
      type: 'choice',
      default: 'off',
      options: ['off', 'on', 'in season'],
    };
    specs[`${key}Starts`] = {
      label: `The ${gift.year} holiday gift: its season begins`,
      help: 'The month and day its season begins each year, as 12-01 for the first of December.',
      type: 'text',
      default: dayText(gift.season.from),
      maxLength: 5,
    };
    specs[`${key}Days`] = {
      label: `The ${gift.year} holiday gift: days its season lasts`,
      help: 'How many days its season lasts from the day it begins.',
      type: 'number',
      default: gift.season.days,
      min: 1,
      max: 366,
      unit: 'days',
    };
  }
  return specs;
}

export default system(
  'holiday-gifts',
  ({ engine, shard, store, settings, provide, use, onLogin, forbid, after }) => {
    const mine = settings(settingsSpec()) as unknown as Record<string, string | number | boolean>;
    // The time, in milliseconds, by the world's clock.
    const clock = (): number => engine.wallClock() * 1000;
    const minimumDays = (): number => Number(mine['minimumDays'] ?? 30);
    const flag = (year: number): string => `holidayGift${year}`;
    const yearOf = (year: number): HolidayYear | undefined =>
      HOLIDAY_YEARS.find((one) => one.year === year);
    const seasonFor = (gift: HolidayYear): Season =>
      seasonOf(
        {
          seasonStarts: String(mine[`gift${gift.year}Starts`] ?? ''),
          seasonDays: Number(mine[`gift${gift.year}Days`] ?? gift.season.days),
        },
        gift.season,
      );
    const modeOf = (gift: HolidayYear): string => String(mine[`gift${gift.year}`] ?? 'off');
    // Each year's gift has its season named to the scheduler, from its era on; given as characters enter.
    const seasons = new Map(
      HOLIDAY_YEARS.map((gift) => [
        gift.year,
        eventSeason(engine, {
          name: `holiday gift ${gift.year}`,
          title: `The ${gift.year} holiday gift: a token to characters entering the game`,
          mode: () => modeOf(gift),
          season: () => seasonFor(gift),
          allowed: () => engine.era.atLeast(gift.since),
          file: import.meta.url,
        }),
      ]),
    );
    const runs = (gift: HolidayYear): boolean => seasons.get(gift.year)!.running();
    const count = (what: 'given' | 'redeemed', year: number): number =>
      store.get<number>(`${what}:${year}`) ?? 0;
    const bump = (what: 'given' | 'redeemed', year: number): void =>
      store.set(`${what}:${year}`, count(what, year) + 1);
    const oldEnough = (who: Being): boolean => {
      const born = who.createdAt;
      return born === undefined || clock() - born >= minimumDays() * DAY_MS;
    };

    // ---- 2014's box, in the bank ------------------------------------------------------------

    function giveOld(who: Being): boolean {
      const box = who.bankBox.add(pick(OLD_BOXES), 1, { apart: true });
      if (!box) return false;
      box.setHue(2 + random(1000));
      box.rename(`a holiday gift box (${OLD_YEAR})`);
      box.add(`${pick(FIREPLACES)} marble fireplace deed`, 1);
      box.add('grinder', 1);
      box.add('steam powered beverage maker', 1);
      box.add('power scroll book', 1);
      who.save(flag(OLD_YEAR), true);
      bump('given', OLD_YEAR);
      who.tell('A holiday gift box has been placed in your bank box. Happy holidays!');
      engine.announce('holiday-gift.given', { ...engine.describe(who), year: OLD_YEAR });
      return true;
    }
    function offer(who: Being): boolean {
      if (mine['enabled'] !== true || !engine.era.atLeast('hs') || !who.isPlayer || who.dead)
        return false;
      if (who.saved[flag(OLD_YEAR)] === true || !oldEnough(who)) return false;
      return giveOld(who);
    }

    // ---- the later years' tokens -----------------------------------------------------------

    function give(who: Being, year: number): boolean {
      if (!who.isPlayer || who.dead) return false;
      if (year === OLD_YEAR) return engine.era.atLeast('hs') && giveOld(who);
      const gift = yearOf(year);
      if (!gift || !engine.era.atLeast(gift.since)) return false;
      const inPack = who.pack?.fits(0xa094, 1) ? who.pack : undefined;
      const into = inPack ?? (who.bankBox.fits(0xa094, 1) ? who.bankBox : undefined);
      const token = into?.add(gift.token, 1, { apart: true });
      if (!token) return false;
      who.save(flag(year), true);
      bump('given', year);
      who.tellCliloc(inPack ? gift.told[0] : gift.told[1]); // Happy Holidays from the Origin team!  Gift items have been placed in your backpack / bank box.
      engine.announce('holiday-gift.given', { ...engine.describe(who), year });
      return true;
    }

    function offerAll(who: Being): number[] {
      if (!who.isPlayer || who.dead || !oldEnough(who)) return [];
      if (use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true) return [];
      const years: number[] = [];
      if (offer(who)) years.push(OLD_YEAR);
      for (const gift of HOLIDAY_YEARS)
        if (runs(gift) && who.saved[flag(gift.year)] !== true && give(who, gift.year))
          years.push(gift.year);
      return years;
    }
    onLogin((who) => void offerAll(who));

    const tokenYear = (token: Thing): HolidayYear | undefined =>
      HOLIDAY_YEARS.find((one) => one.token === token.kind);

    function useToken(token: Thing, by: Being): void {
      if (!by.pack || !token.isWithin(by.pack)) return void by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const gift = tokenYear(token);
      if (!gift) return;
      tokenSheet(gift.choices).showThen(by, (answer) => {
        if (answer) redeem(token, by, answer.pressed);
      });
    }

    /** A gift box of the season, in the pack: one of the common boxes in a common colour, or now and then the rare one in a rare colour. */
    function giftBox(pack: Thing): Thing | undefined {
      const rare = Math.random() < RARE_BOX_CHANCE;
      const look = pick(rare ? RARE_BOXES : GIFT_BOXES);
      if (!pack.fits(look, 1)) return undefined;
      const box = pack.add(look, 1, { apart: true });
      if (!box) return undefined;
      box.set('cliloc', 1156382); // Holiday Giftbox
      box.setHue(pick(rare ? RARE_BOX_HUES : BOX_HUES));
      return box;
    }

    function redeem(token: Thing, by: Being, key: string): Thing | undefined {
      if (!token.exists || !by.pack || !token.isWithin(by.pack)) return undefined;
      const gift = tokenYear(token);
      const choice = gift?.choices.find((one) => one.key === key);
      if (!gift || !choice) return undefined;
      const box = giftBox(by.pack);
      if (!box) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      const made = box.add(choice.kind, 1);
      if (!made) {
        box.remove();
        return void by.tellCliloc(1074361);
      }
      if (choice.recipes) made.set('recipe', pick(choice.recipes));
      const cookie = box.add('ginger bread cookie', 1);
      cookie?.set('blessed', undefined);
      if (gift.poinsettia) {
        const plant = box.add(POINTSETTIA, 1);
        plant?.setHue(
          Math.random() < POINTSETTIA_HUES.commonChance
            ? POINTSETTIA_HUES.common
            : POINTSETTIA_HUES.rare,
        );
      }
      if (gift.townCryer) box.add('town cryer special edition', 1);
      token.remove();
      bump('redeemed', gift.year);
      by.tellCliloc(1062306); // Your gift has been created and placed in your backpack.
      engine.announce('holiday-gift.redeemed', {
        ...engine.describe(by),
        year: gift.year,
        gift: choice.key,
        box: box.serial,
      });
      return box;
    }

    // ---- the gifts as they are made -------------------------------------------------------------

    /** Names a thing by one of a list, kept with it. */
    const engraved = (thing: Thing, names: readonly (string | number)[]): void => {
      if (thing.data['engraved'] === undefined) thing.set('engraved', pick(names));
    };
    /** What each gift's tooltip says beyond its name. */
    function tooltip(thing: Thing): TooltipLine[] {
      const name = thing.data['engraved'];
      const as = (cliloc: number): TooltipLine[] =>
        name === undefined
          ? []
          : [{ cliloc, args: typeof name === 'number' ? `#${name}` : String(name) }];
      switch (thing.kind) {
        case 'holiday wreath':
          return as(1158828); // Made From Handpicked Trees Near ~1_WHERE~
        case 'holiday wall art':
          return as(1159260); // Crafted By A Glassblower From ~1_WHERE~
        case 'dove cage':
          return as(1159261); // A Cage With A Single ~1_WHERE~ Dove
        case 'firefly garland':
          return as(1157970); // Hand Strung by ~1_NAME~
        case 'jolly holiday tree deed':
        case 'jolly holiday tree':
          return as(1159271); // Jolly Holiday Tree from ~1_NAME~
        default:
          return [];
      }
    }

    /** Gives a gift its name as it is made (the items' onCreate asks). */
    function made(thing: Thing): void {
      switch (thing.kind) {
        case 'holiday wreath':
          return engraved(thing, WREATH_PLACES);
        case 'holiday wall art': {
          if (thing.data['design'] === undefined) {
            const design = random(WALL_ART.length);
            thing.set('design', design);
            engine.setGraphic(thing, WALL_ART[design]![0]);
          }
          return engraved(thing, WALL_ART_PLACES);
        }
        case 'dove cage':
          return engraved(thing, DOVES);
        case 'firefly garland':
          return engraved(thing, GARLAND_STRINGERS);
        case 'jolly holiday tree deed':
          return engraved(thing, PIRATES);
        case 'candlelit holiday sign':
          if (thing.data['greeting'] === undefined) thing.set('greeting', 0);
          return;
      }
      const tiles = TILES[thing.kind ?? ''];
      if (tiles && thing.data['filled'] !== true) {
        thing.set('filled', true);
        for (let i = 0; i < TILES_IN_A_BOX; i++) {
          const tile = thing.add(tiles.kind, 1, { apart: true });
          if (tile) engine.setGraphic(tile, pick(tiles.graphics));
        }
      }
    }

    // ---- the nutcrackers ----------------------------------------------------------------------

    /** The nutcrackers being unwrapped this moment: kept here and not with them, so that none is left half unwrapped by the world stopping. */
    const unwrapping = new Set<number>();
    function useNutcracker(nut: Thing, by: Being): void {
      const sort = NUTS[nut.kind ?? ''];
      if (!sort) return;
      const inPack = by.pack !== undefined && nut.isWithin(by.pack);
      if (nut.data['wrapped'] !== false) {
        if (!inPack) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
        if (unwrapping.has(nut.serial)) return;
        unwrapping.add(nut.serial);
        by.tellCliloc(1156393, by, { hue: 1154 }); // *You carefully peel back the wrapper...*
        by.sound(0x21f + random(4));
        after(1, () => {
          unwrapping.delete(nut.serial);
          if (!nut.exists) return;
          if (Math.random() < 0.1) {
            by.tellCliloc(1156439, by, { hue: 1154 }); // *You peel back to the wrapper to reveal a Card of Semidar!*
            if (!by.give('card of semidar', 1) && by.pack)
              shard.create('card of semidar', { map: by.map, x: by.x, y: by.y, z: by.z });
          }
          nut.set('wrapped', false);
          nut.set('cliloc', sort.bare);
          engine.setGraphic(nut, NUT_BARE);
          nut.setHue(sort.hue);
        });
        return;
      }
      use<{ eat(who: Being, thing: Thing): boolean }>('food')?.eat(by, nut);
    }

    // ---- the candlelit sign, the lights --------------------------------------------------------

    const reach = (thing: Thing, by: Being): number => {
      const holder = thing.holder;
      if (holder) return holder.is(by) ? 0 : by.distanceTo(holder);
      const spot = thing.spot;
      return spot && thing.map === by.map ? by.distanceTo({ ...spot, map: by.map }) : Infinity;
    };
    const houseOf = (thing: Thing): { serial: number; owner: number } | undefined =>
      thing.spot && thing.map !== undefined && !thing.holder
        ? engine.houseAt({ map: thing.map, ...thing.spot })
        : undefined;
    const coOwns = (by: Being, house: number): boolean =>
      use<{ coOwns(who: Being, house: number): boolean }>('houses')?.coOwns(by, house) === true;

    function useSign(sign: Thing, by: Being): void {
      if (reach(sign, by) > 3) return void by.tellCliloc(1019045, by); // I can't reach that.
      const [picture] = SIGN_GREETINGS[Number(sign.data['greeting'] ?? 0)] ?? SIGN_GREETINGS[0]!;
      signSheet(picture).showThen(by, () => undefined);
    }
    /** The sign's menu, locked down in a house, for a co-owner: change its greeting, light or douse it. */
    function signMenu(viewer: Being, sign: Thing): Menu {
      const house = houseOf(sign);
      if (sign.data['lockedDown'] === undefined || !house || !coOwns(viewer, house.serial))
        return [];
      return [
        { cliloc: 1158829, range: 3, run: () => changeGreeting(sign, viewer) }, // Change Sign Text
        { cliloc: 1155742, range: 3, run: () => toggleSign(sign) }, // Toggle: On/Off
      ];
    }
    function changeGreeting(sign: Thing, by: Being): void {
      const next = (Number(sign.data['greeting'] ?? 0) + 1) % SIGN_GREETINGS.length;
      sign.set('greeting', next);
      by.tellCliloc(1158830, undefined, { args: SIGN_GREETINGS[next]![1] }); // The sign text has been set to: ~1_TEXT~
    }
    function toggleSign(sign: Thing): void {
      for (const pair of [SIGN.south, SIGN.east]) {
        const at = (pair as readonly number[]).indexOf(sign.graphic);
        if (at >= 0) return engine.setGraphic(sign, pair[1 - at]!);
      }
    }

    /** A light's four looks (north and west, unlit and lit), by what it is. */
    function lightLooks(thing: Thing): readonly number[] | undefined {
      if (thing.kind === 'firefly garland') return GARLAND;
      if (thing.kind === 'holiday wall art')
        return WALL_ART.find((one) => one.includes(thing.graphic));
      return undefined;
    }
    function toggleLight(thing: Thing, by: Being): void {
      if (reach(thing, by) > 2) return void by.tellCliloc(500446); // That is too far away.
      const looks = lightLooks(thing);
      const at = looks?.indexOf(thing.graphic) ?? -1;
      if (!looks || at < 0) return;
      // Unlit and lit are pairs: north (0, 1), west (2, 3).
      engine.setGraphic(thing, looks[at % 2 === 0 ? at + 1 : at - 1]!);
      by.sound(0x47);
    }

    function useDoveCage(cage: Thing, by: Being): void {
      if (reach(cage, by) > 3) return void by.tellCliloc(1019045, by); // I can't reach that.
      by.sound(1663);
    }

    function useSpecialEdition(paper: Thing, by: Being): void {
      if (reach(paper, by) > 2) return void by.tellCliloc(1019045, by); // I can't reach that.
      paperSheet().showThen(by, () => undefined);
    }

    // ---- the jewelry box -----------------------------------------------------------------

    const isJewelryBox = (thing: Thing | undefined): thing is Thing =>
      thing?.kind === 'jewelry box';
    const isJewel = (thing: Thing): boolean =>
      thing.kind === 'talisman' ||
      thing.data['talisman'] !== undefined ||
      (thing.wornOn !== undefined &&
        JEWELLERY_LAYERS.has(thing.wornOn) &&
        thing.arms === undefined);

    /** Which sort of jewellery a piece is, for the box's filter: by where it is worn. */
    const sortOfJewel = (thing: Thing): JewelSort | undefined =>
      thing.kind === 'talisman' || thing.data['talisman'] !== undefined
        ? 'talisman'
        : thing.wornOn !== undefined
          ? JEWEL_SORTS[thing.wornOn]
          : undefined;
    const filterOf = (box: Thing): JewelFilter => {
      const kept = box.data['filter'];
      return typeof kept === 'string' && kept in FILTER_KEYS ? (kept as JewelFilter) : 'all';
    };
    /** Whether someone may use the box: by the Set Access its house gives it, its co-owners' at first. */
    const mayUseBox = (box: Thing, by: Being): boolean =>
      use<{ lockedAccess(by: Being, thing: Thing): boolean }>('houses')?.lockedAccess(by, box) ??
      true;
    const secured = (box: Thing): boolean =>
      box.data['lockedDown'] !== undefined && houseOf(box) !== undefined;

    function useJewelryBox(box: Thing, by: Being): void {
      // Staff look into it as into any container, and have its window besides.
      if (by.isStaff) by.lookIn(box);
      if (reach(box, by) > 2) return void by.tellCliloc(1019045, by); // I can't reach that.
      if (!secured(box)) return void by.tellCliloc(1157727); // The jewelry box must be secured before you can use it.
      showJewelryBox(box, by, 0);
    }

    /** The box's window, at a page of what its filter lets through. */
    function showJewelryBox(box: Thing, by: Being, page: number): void {
      if (!box.exists || by.gone) return;
      const filter = filterOf(box);
      const list = box.contents().filter((one) => filter === 'all' || sortOfJewel(one) === filter);
      const pages = jewelPages(list.length);
      const at = Math.max(0, Math.min(page, pages - 1));
      const shown = list
        .slice(at * JEWELS_PER_PAGE, (at + 1) * JEWELS_PER_PAGE)
        .map((one) => ({ serial: one.serial, graphic: one.graphic, hue: one.hue }));
      jewelryBoxSheet({
        filter,
        count: list.length,
        most: JEWELRY_BOX.most,
        page: at,
        pages,
        shown,
      }).showThen(by, (answer) => {
        if (!answer || !box.exists || by.gone) return;
        if (!mayUseBox(box, by)) return void by.tellCliloc(1061637); // You are not allowed to access this.
        if (reach(box, by) > 2) return void by.tellCliloc(500446); // That is too far away.
        if (!secured(box)) return void by.tellCliloc(1157727); // The jewelry box must be secured before you can use it.
        const pressed = answer.pressed;
        if (pressed === 'previous') return showJewelryBox(box, by, at - 1);
        if (pressed === 'next') return showJewelryBox(box, by, at + 1);
        if (pressed === 'first') return showJewelryBox(box, by, 0);
        if (pressed === 'last') return showJewelryBox(box, by, pages - 1);
        if (pressed === 'add') {
          addJewelry(box, by, at);
          return showJewelryBox(box, by, 0);
        }
        if ('filter' in pressed) {
          box.set('filter', pressed.filter === 'all' ? undefined : pressed.filter);
          return showJewelryBox(box, by, 0);
        }
        takeJewel(box, by, pressed.take);
        showJewelryBox(box, by, 0);
      });
    }

    /** A piece clicked in the window: let go from the house's lockdowns with the box and put in the pack. */
    function takeJewel(box: Thing, by: Being, serial: number): void {
      const thing = box.contents().find((one) => one.serial === serial);
      if (!thing || !by.pack) return;
      if (!by.pack.canHold(thing)) return void by.tellCliloc(500720); // You don't have enough room in your backpack!
      use<{ release(thing: Thing): boolean }>('houses')?.release(thing);
      thing.putIn(by.pack);
      engine.announce('holiday-gift.jewel-taken', {
        ...engine.describe(by),
        box: box.serial,
        thing: thing.serial,
      });
    }

    forbid('put', (by, { thing, into }) => {
      const target = 'graphic' in into ? into : undefined;
      const box = target?.kind === 'jewelry box' ? target : target?.container;
      if (!isJewelryBox(box)) return undefined;
      if (box.data['lockedDown'] !== undefined && !mayUseBox(box, by)) {
        by.tellCliloc(1010563, box, { hue: 946 }); // This container is secure.
        return ' ';
      }
      const why =
        box.data['lockedDown'] === undefined
          ? 1157727 // The jewelry box must be secured before you can use it.
          : !isJewel(thing)
            ? 1157724 // This is not a ring, bracelet, necklace, earring, or talisman.
            : box.contents().length >= JEWELRY_BOX.most
              ? 1157723 // The jewelry box is full.
              : undefined;
      if (why === undefined) return undefined;
      by.tellCliloc(why);
      return ' ';
    });

    /** Something dropped onto the box: put in by the rules above, and the window shown a second later. */
    function receiveJewel(box: Thing, given: Thing, by: Being): boolean {
      const why = engine.forbidden('put', by, { thing: given, into: box });
      if (why !== undefined) {
        if (why.trim() !== '') by.tell(why);
        return false;
      }
      if (!given.putIn(box)) return false;
      engine.later(1, () => {
        if (box.exists && !by.gone && secured(box) && reach(box, by) <= 2)
          showJewelryBox(box, by, 0);
      });
      return true;
    }

    /**
     * ADD JEWELRY, from the box's window: each ring, bracelet, necklace, earring or talisman targeted in
     * the pack goes into the box, and the cursor comes back for the next until it is put away; a container
     * targeted gives up every such thing in it. The window comes back when the cursor is put away, after a
     * container, and after what is not jewellery.
     */
    function addJewelry(box: Thing, by: Being, page = 0): void {
      if (reach(box, by) > 2) return void by.tellCliloc(1019045, by); // I can't reach that.
      if (!secured(box)) return void by.tellCliloc(1157727); // The jewelry box must be secured before you can use it.
      by.tellCliloc(1157725); // Target rings, bracelets, necklaces, earrings, or talisman in your backpack. You may also target a sub-container to add contents to the the jewelry box. When done, press ESC.
      /** Puts one thing in, by the rules of whatever is put into the box: false once it will take no more. */
      const put = (thing: Thing): boolean => {
        const why = engine.forbidden('put', by, { thing, into: box });
        if (why !== undefined) {
          if (why.trim() !== '') by.tell(why);
          return false;
        }
        return thing.putIn(box);
      };
      const again = (): void => showJewelryBox(box, by, page);
      const ask = (): void =>
        by.pickThen((picked) => {
          if (!box.exists || by.gone) return;
          if (!picked) {
            again();
            return void by.tellCliloc(1157726); // You must be carrying the item to add it to the jewelry box.
          }
          if (!mayUseBox(box, by)) return void by.tellCliloc(1061637); // You are not allowed to access this.
          if (reach(box, by) > 2) return void by.tellCliloc(1019045, by); // I can't reach that.
          const thing = picked.thing;
          if (!thing || !by.pack || !thing.isWithin(by.pack)) return void by.tellCliloc(1157726); // You must be carrying the item to add it to the jewelry box.
          if (isJewel(thing)) {
            if (put(thing)) ask();
            return;
          }
          const jewels = thing.isContainer ? thing.contents().filter(isJewel) : [];
          if (jewels.length === 0) by.tellCliloc(1157724); // This is not a ring, bracelet, necklace, earring, or talisman.
          for (const one of jewels) if (!put(one)) break;
          again();
        });
      ask();
    }

    // ---- the Jolly Holiday Tree ------------------------------------------------------------

    const addons = () =>
      use<{
        fitProblem(
          by: Being,
          at: Required<Spot>,
          wall?: { dx: number; dy: number },
          raised?: number,
          anyFloor?: boolean,
        ): { problem: number } | { house: number };
        adopt(
          pieces: readonly Thing[],
          deed: string,
          house: number,
          by: Being | number,
          options: { answers: string; deedData?: Record<string, unknown> },
        ): void;
        takeOff(piece: Thing):
          | {
              deed: string;
              by: number;
              house: number;
              hue: number;
              deedData?: Record<string, unknown>;
            }
          | undefined;
        placedBy(piece: Thing): number | undefined;
        piecesOf(piece: Thing): Thing[];
      }>('addons');

    function useTreeDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(1062838); // Where would you like to place this decoration?
      by.pickThen((picked) => {
        const spot = picked?.spot ?? (picked?.thing?.spot ? { ...picked.thing.spot } : undefined);
        if (!spot || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
        const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? by.z };
        // On whatever floor of the house was picked.
        const fit = addons()?.fitProblem(by, at, undefined, 0, true);
        if (!fit) return;
        if ('problem' in fit) return by.tellCliloc(fit.problem);
        const tree = shard.create('jolly holiday tree', at);
        if (!tree) return;
        tree.place(at);
        tree.set('engraved', deed.data['engraved']);
        if (deed.hue) tree.setHue(deed.hue);
        addons()?.adopt([tree], 'jolly holiday tree deed', fit.house, by, {
          answers: 'holiday-gifts',
          deedData: { engraved: deed.data['engraved'] },
        });
        deed.remove();
      });
    }
    function chopped(by: Being, piece: Thing): void {
      const house = houseOf(piece);
      if (!((house && coOwns(by, house.serial)) || addons()?.placedBy(piece) === by.serial))
        return void by.tellCliloc(502092); // You must be in your house to do this.
      // Its colour goes back with its deed, dyed or not.
      const hue = piece.hue;
      const kept = addons()?.takeOff(piece);
      if (!kept) return;
      const deed = by.give(kept.deed, 1);
      for (const [key, value] of Object.entries(kept.deedData ?? {})) deed?.set(key, value);
      if (deed && hue) deed.setHue(hue);
    }

    // ---- dyes ----------------------------------------------------------------------------

    /** Which dyes each gift takes. */
    const DYES: Readonly<Record<string, readonly string[]>> = {
      'holiday wreath': ['tub', 'natural', 'pigment'],
      'dove cage': ['tub', 'natural'],
      'jolly holiday tree': ['tub', 'natural'],
      'jolly holiday tree deed': ['tub', 'natural'],
      'jewelry box': ['furniture', 'natural', 'pigment'],
    };
    function dyePlaced(
      thing: Thing,
      by: Being,
      hue: number,
      how: 'tub' | 'furniture' | 'natural' | 'pigment',
    ): boolean | undefined {
      if (!DYES[thing.kind ?? '']?.includes(how)) return undefined;
      if (by.pack && thing.isWithin(by.pack)) {
        thing.setHue(hue);
        return true;
      }
      const house = houseOf(thing);
      if (!house || !coOwns(by, house.serial)) {
        by.tellCliloc(501023); // You must be the owner to use this item.
        return false;
      }
      if (reach(thing, by) > 2) {
        by.tellCliloc(500295); // You are too far away to do that.
        return false;
      }
      for (const one of addons()?.piecesOf(thing) ?? [thing]) one.setHue(hue);
      return true;
    }

    // ---- menus ----------------------------------------------------------------------------

    type Menu = { cliloc: number; range: number; run: () => void }[];
    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (thing.kind === 'candlelit holiday sign') return signMenu(viewer, thing);
      return [];
    }

    // ---- how they stand ----------------------------------------------------------------------

    function status(): HolidayStatus {
      return {
        minimumDays: minimumDays(),
        gifts: [
          {
            year: OLD_YEAR,
            name: 'The 2014 holiday gift',
            publish: 'Publish 88',
            since: 'hs' as EraKey,
            ofEra: engine.era.atLeast('hs'),
            setting: mine['enabled'] === true ? 'on' : 'off',
            running: mine['enabled'] === true && engine.era.atLeast('hs'),
            season: null,
            given: count('given', OLD_YEAR),
            redeemed: 0,
            choices: [],
          },
          ...HOLIDAY_YEARS.map((gift) => {
            const season = seasonFor(gift);
            return {
              year: gift.year,
              name: `The ${gift.year} holiday gift`,
              publish: gift.publish,
              since: gift.since,
              ofEra: engine.era.atLeast(gift.since),
              setting: modeOf(gift),
              running: runs(gift),
              season: { starts: dayText(season.from), days: season.days },
              given: count('given', gift.year),
              redeemed: count('redeemed', gift.year),
              choices: gift.choices.map((one) => one.key),
            };
          }),
        ],
      };
    }

    /** How each stands among the seasonal events (game/features/seasonal-events/index.ts): 2014's on or off with no season, the others of the world's era. */
    const seasonalEvents = (): SeasonalEvent[] => [
      {
        key: 'holiday-gifts',
        name: 'The 2014 holiday gift',
        since: 'hs',
        publish: 'Publish 88',
        mode: mine['enabled'] === true ? 'on' : 'off',
        running: mine['enabled'] === true && engine.era.atLeast('hs'),
        season: null,
        setting: { script: 'system:holiday-gifts', name: 'enabled' },
        about: 'Characters entering the game are given the 2014 holiday gift box, once each.',
      },
      ...HOLIDAY_YEARS.filter((gift) => engine.era.atLeast(gift.since)).map((gift) => ({
        key: `holiday-gifts:${gift.year}`,
        name: `The ${gift.year} holiday gift`,
        since: gift.since,
        publish: gift.publish,
        mode: modeOf(gift) as EventMode,
        running: runs(gift),
        season: seasonFor(gift),
        setting: { script: 'system:holiday-gifts', name: `gift${gift.year}` },
        about: `Characters entering the game at least thirty days old are given the ${gift.year} holiday gift token, once each.`,
      })),
    ];

    provide('holiday-gifts', {
      offerAll,
      offer,
      give,
      useToken,
      redeem,
      useNutcracker,
      useSign,
      toggleLight,
      useDoveCage,
      useJewelryBox,
      receiveJewel,
      useTreeDeed,
      useSpecialEdition,
      dyePlaced,
      chopped,
      tooltip,
      status,
      seasonalEvents,
      thingMenu,
      made,
    } satisfies HolidayGifts & Record<string, unknown>);
  },
  "The holiday gifts, each in its era: High Seas' of 2014 (Publish 88: a marble fireplace, a grinder, a steam powered beverage maker and a power scroll book), Time of Legends' tokens of 2015, 2016 and 2017 (Publishes 91, 95 and 98.2) and Endless Journey's of 2018 and 2019 (Publishes 103 and 107: a wreath, a candlelit sign or a recipe book; holiday wall art, a dove cage or a jolly holiday tree), each a seasonal event.",
);
