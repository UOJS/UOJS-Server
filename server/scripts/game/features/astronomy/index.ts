import {
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { gameTime } from '../../items/clocks.ts';
import { acceptable } from '../../social/guilds-se.ts';
import type { Houses } from '../../housing/houses.ts';
import {
  accessWindow,
  escapeMarkup,
  live,
  previews,
  sample,
  Sheet,
  windowKind,
  type Choice,
} from '../../_ui/index.ts';
import {
  CALIBRATE_SECONDS,
  CHART_RANGE,
  CONSTELLATIONS,
  DEC_MAX,
  EYEPIECE,
  NAME_MOST,
  ORRERY_OFF,
  ORRERY_ON,
  OWN_STUDY_CHANCE,
  PERIOD_CLILOC,
  RA_MAX,
  READ_RANGE,
  SIGHTINGS,
  SIGHTING_CHANCE,
  SKY,
  STUDY_NAMES,
  TELESCOPE_RANGE,
  TENT,
  TENT_AT,
  TENT_MAP,
  TENT_THINGS,
  WILLEBRORD_AT,
  decText,
  makeConstellations,
  periodAt,
  type Constellation,
  type Period,
  type Star,
} from './_data.ts';

/**
 * Astronomy, from Endless Journey: Publish 101 (20 September 2018).
 * "Telescopes can be used to view constellations and other celestial
 * objects. Constellations can be charted using the Cartography Mapmaker's
 * Pen to create a star chart. ... A star chart can be turned into Willebrord
 * the Astronomer at the Moonglow Telescope Astronomer's Tent. Players that
 * are the first to discover a constellation will have their discovery
 * logged in the constellation ledger ... and be given a special title and
 * recipe. ... All constellations are shard unique. There are 1,000
 * constellations to discover."
 *
 * - **The constellations**: a thousand, made once for the shard (and made
 *   up to a thousand again if fewer are kept), each seen in one period of
 *   the night (evening, 5 to 8 pm; late at night, 9 to 11 pm; midnight, the
 *   hour from twelve; the middle of the night, 1 to 4 am: the game's time
 *   where the telescope stands, as a clock tells it) at one right ascension
 *   (0 to 24 hours) and declination (0 to 90 degrees, by fifths of a
 *   degree), of four to seven stars.
 * - **The telescope** (features/astronomy/items.ts): "This must be locked down
 *   in order to use it" (1114298), from within two tiles (1019045), by whom
 *   its access level lets (its owner alone unless a co-owner sets it, Set
 *   Access). One not used for ten minutes is calibrating the first time
 *   (1158643). Its window is the eyepiece: the sky of the period, two digits
 *   of right ascension and three of declination, each turned up or down, and
 *   View Coordinate (1158499): above 24 or 90, "You have entered invalid
 *   coordinates" (1158488); by day, "You won't have much luck seeing the
 *   night sky during the day..." (1158513); below ground, "You doubt there
 *   is very good sky watching down here..." (1158642); a constellation at
 *   them in this period, its stars (1158492); else one time in five a comet,
 *   a moon, a galaxy or a planet (1158514, 1158734 to 1158737); else empty
 *   space (1158491). The tent's own telescope is anyone's to look through.
 * - **The star chart**: made with a mapmaker's pen, it asks for the
 *   telescope to chart from (1158494, within ten tiles): what that telescope
 *   is set to, if a constellation is there now, is charted (1158496), with
 *   who charted it and when; else nothing is (1158495) and it stays
 *   indecipherable. Double-clicked in the pack, a charted one shows its
 *   constellation, its period and coordinates, and takes its name: one to
 *   thirty-six letters of the guilds' allowed signs and no foul word, and
 *   not the name of a constellation already discovered (1158512, 1158511).
 * - **Willebrord the Astronomer** (features/astronomy/people.ts), in his
 *   tent beside the Moonglow Telescope on Trammel, with the tent's
 *   telescope, a brass orrery, the constellation ledger and his primer on
 *   the table. Double-clicked, he speaks of his studies (1158518). Handed a
 *   star chart: none, "Star Charts only please!" (1158529); an
 *   indecipherable one, "That is not a valid Star Chart." (1158742); one
 *   unnamed, 1158751; one whose name another discovery has, 1158764; one
 *   already discovered, 1158530; else the discovery is recorded in the
 *   ledger, the chart's charter its astronomer, and he gives the telescope
 *   recipe (465) and the Astronomer title deed (1158519). The chart stays
 *   with whoever handed it.
 * - **The constellation ledger**: every discovery, twenty to a page, with
 *   its astronomer, date, period and coordinates, and how many of the
 *   thousand are discovered (1158521).
 * - **The primer** (1158515, 1158516) and **the brass orrery** (on and off
 *   when double-clicked, from within two tiles, locked down or not).
 *
 * Staff: "[astronomy", the panel's World page, `GET /api/world` (astronomy)
 * and `POST /api/world/astronomy`: place or take away the tent, make the
 * constellations afresh and empty the ledger ("constellations, their
 * associated coordinates, and the constellation ledger have been reset"),
 * forget a discovery, or give a player a chart of a constellation. Told:
 * astronomy.charted, .named, .discovered, .forgotten, .reset, .placed and
 * .removed. Kept: the constellations (the store), each telescope's setting
 * and access level and each chart's constellation (on the thing).
 *
 * Not followed from the reference servers: a midnight that never comes (one
 * tests the hour as 24 and over and below 1), declinations no telescope can
 * be set to, a ledger page of twenty-one, a name checked only against other
 * charts when it is written (a name is a discovery's: Willebrord asks
 * again), and the tent's own telescope that nobody may use (it is not in a
 * house, and so never locked down).
 *
 * Left out, for want of a source: "something very odd in a far away realm"
 * (1158813, of Publish 103's peculiar celestial observations: no picture or
 * time is known for it).
 */

/** What this system offers under the name "astronomy". */
export interface Astronomy {
  // The things' own.
  useTelescope(telescope: Thing, by: Being): void;
  readChart(chart: Thing, by: Being): void;
  chartTooltip(chart: Thing): TooltipLine[];
  toggleOrrery(orrery: Thing, by: Being): void;
  showLedger(ledger: Thing, by: Being): void;
  readPrimer(primer: Thing, by: Being): void;
  useTitleDeed(deed: Thing, by: Being): void;
  talk(willebrord: Creature, by: Being): void;
  /** A star chart just made: asks which telescope it is charted from. */
  charted(chart: Thing, by: Being): void;
  /** Charts what a telescope shows now onto a chart: the constellation, if one is there. */
  chart(chart: Thing, telescope: Thing, by: Being): Constellation | undefined;
  /** Names a charted chart's constellation: whether the name will do. */
  name(chart: Thing, by: Being, text: string): boolean;
  /** A chart handed to Willebrord: what came of it. */
  submit(chart: Thing, by: Being): Submitted;
  /** A gift telescope or orrery: from whose personal study. */
  fromStudy(thing: Thing, owner: Being): void;
  // The sky.
  /** The night's period at a spot now, or nothing by day. */
  periodAt(spot: { map: number; x: number }): Period | undefined;
  /** The constellation at a time and place in the sky, if there is one. */
  constellationAt(period: Period, ra: number, dec: number): Constellation | undefined;
  constellations(): readonly Constellation[];
  /** A telescope's setting: its right ascension and declination (in tenths). */
  settingOf(telescope: Thing): { ra: number; dec: number };
  setTo(telescope: Thing, ra: number, dec: number): void;
  /** Turns one of a telescope's digits, as its eyepiece's buttons do. */
  turn(telescope: Thing, digit: Digit, up: boolean): void;
  /** Looks through a telescope now, as View Coordinate does: what is seen, or why nothing is. */
  look(telescope: Thing, by: Being): Seen;
  // Staff.
  place(): number;
  remove(): number;
  reset(): number;
  status(): AstronomyStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
}

export type Digit = 'ra tens' | 'ra ones' | 'dec tens' | 'dec ones' | 'dec fifths';
export type Seen =
  | { what: 'constellation'; constellation: Constellation }
  | { what: 'sighting'; art: number; cliloc: number }
  | { what: 'nothing' | 'invalid' | 'day' | 'underground' | 'calibrating' | 'far' | 'denied' };
export type Submitted =
  'not a chart' | 'indecipherable' | 'unnamed' | 'name taken' | 'already discovered' | 'discovered';

export interface AstronomyStatus {
  constellations: number;
  discovered: number;
  /** Each period's constellations, and how many of each are discovered. */
  periods: { period: Period; constellations: number; discovered: number }[];
  placed: boolean;
  /** Whether staff took the tent away: it is not set up again of itself until staff place it. */
  removed: boolean;
  willebrord: boolean;
  tentMap: number | null;
  discoveries: {
    id: number;
    name: string;
    by: number | null;
    byName: string;
    on: string | null;
    period: Period;
    ra: number;
    dec: number;
  }[];
}

const TELESCOPE_WINDOW = windowKind(0x7e60, import.meta.url, "a telescope's eyepiece");
const CHART_WINDOW = windowKind(0x7e61, import.meta.url, 'a star chart');
const LEDGER_WINDOW = windowKind(0x7e62, import.meta.url, 'the constellation ledger');
const PRIMER_WINDOW = windowKind(0x7e63, import.meta.url, 'the primer on Britannian astronomy');
const WILLEBRORD_WINDOW = windowKind(0x7e64, import.meta.url, 'Willebrord the Astronomer');
const ACCESS_WINDOW = windowKind(0x7e65, import.meta.url, "a telescope's Set Access");
const PAGE = 20;
const WILLEBRORD = 'willebrord';
const LEVELS = ['owner', 'co-owner', 'friend', 'guild', 'anyone'] as const;
type Level = (typeof LEVELS)[number];

const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
const dateText = (ms: number): string =>
  new Date(ms).toLocaleDateString('en-US', { timeZone: 'UTC' });

/** Every picture of the other things in the heavens, each as likely as another: so a planet, of seventeen pictures, is seen oftener than a comet, of seven. */
const SIGHTING_PICTURES: readonly { art: number; cliloc: number }[] = SIGHTINGS.flatMap((one) =>
  Array.from({ length: one.art[1] - one.art[0] + 1 }, (_, i) => ({
    art: one.art[0] + i,
    cliloc: one.cliloc,
  })),
);

type Press = Digit | `${Digit} down` | 'view';

// ---- the windows, each drawn from what it shows ------------------------------------------------

/** The eyepiece's digits: where each is, and its up button's number (its down's the next). */
const DIGITS: readonly { digit: Digit; x: number; id: number }[] = [
  { digit: 'ra tens', x: 222, id: 60000 },
  { digit: 'ra ones', x: 256, id: 60002 },
  { digit: 'dec tens', x: 332, id: 60004 },
  { digit: 'dec ones', x: 366, id: 60006 },
  { digit: 'dec fifths', x: 400, id: 60008 },
];
/** One digit of a telescope's setting (its declination in tenths). */
function digitOf(setting: { ra: number; dec: number }, digit: Digit): number {
  const { ra, dec } = setting;
  if (digit === 'ra tens') return Math.floor(ra / 10) % 10;
  if (digit === 'ra ones') return ra % 10;
  if (digit === 'dec tens') return Math.floor(dec / 100) % 10;
  if (digit === 'dec ones') return Math.floor(dec / 10) % 10;
  return dec % 10;
}

/** What the eyepiece shows: the sky's picture, the telescope's setting, and what was seen there last, if anything. */
export interface EyepieceView {
  sky: number;
  ra: number;
  dec: number;
  stars?: readonly Star[];
  sighting?: number;
}

/** The eyepiece: the sky, each digit with its up and down, View Coordinate, and the stars or the sighting seen. */
function eyepieceSheet(view: EyepieceView): Sheet<Press> {
  const sheet = new Sheet<Press>({
    width: 660,
    height: 700,
    frame: 0,
    kind: TELESCOPE_WINDOW,
    at: [200, 200],
  });
  sheet.picture(0, 0, view.sky);
  for (const { digit, x, id } of DIGITS) {
    sheet
      .picture(x, 597, EYEPIECE.frame)
      .picture(x + 7, 600, EYEPIECE.digit + digitOf(view, digit))
      .button(x, 584, digit, EYEPIECE.up, { id })
      .button(x, 631, `${digit} down`, EYEPIECE.down, { id: id + 1 });
    // The game numbers View Coordinate 70000, past the other buttons' 600xx.
    if (digit === 'ra ones')
      sheet.button(291, 597, 'view', EYEPIECE.view, { id: 70000, tooltip: 1158499 }); // View Coordinate
  }
  sheet
    .picture(397, 623, EYEPIECE.point)
    .cliloc(251, 651, 100, 50, 1158489, 0x6b55) // RA
    .cliloc(371, 651, 100, 50, 1158490, 0x6b55); // DEC
  for (const star of view.stars ?? []) sheet.picture(star.x, star.y, star.art);
  if (view.sighting !== undefined) sheet.picture(180, 150, view.sighting);
  return sheet;
}

/** What a charted star chart shows: its name if it has one, who charted it and when, and the constellation's time and place. */
export interface ChartView {
  name?: string;
  chartedBy: string;
  /** When it was charted, by the wall clock (ms). */
  chartedOn: number;
  period: Period;
  ra: number;
  dec: number;
}

/** A charted star chart: the constellation's name (or that it has none), who charted it and when, its time-coordinate, and a name to give it. */
function chartSheet(view: ChartView): Sheet<'name'> {
  return new Sheet<'name'>({
    width: 454,
    height: 350,
    frame: 0,
    kind: CHART_WINDOW,
    at: [50, 50],
  })
    .panel(0, 0, 454, 350, 0x24ae)
    .cliloc(32, 68, 112, 36, 1158505) // Constellation Name:
    .html(
      154,
      68,
      300,
      36,
      `<BASEFONT COLOR=#0040FF>${view.name !== undefined ? escapeMarkup(view.name) : 'This constellation has not yet been named'}</BASEFONT>`,
    )
    .cliloc(32, 104, 75, 36, 1158502) // Charted By:
    .html(112, 104, 150, 36, `<BASEFONT COLOR=#0040FF>${escapeMarkup(view.chartedBy)}</BASEFONT>`)
    .cliloc(32, 140, 75, 36, 1158503) // Charted On:
    .html(112, 140, 120, 36, `<BASEFONT COLOR=#0040FF>${dateText(view.chartedOn)}</BASEFONT>`)
    .cliloc(32, 176, 125, 18, 1158504) // Time-Coordinate:
    .cliloc(47, 199, 100, 36, PERIOD_CLILOC[view.period], 0x1f)
    .cliloc(157, 199, 20, 36, 1158489) // RA
    .html(182, 199, 40, 36, `<BASEFONT COLOR=#0040FF>${view.ra}</BASEFONT>`)
    .cliloc(242, 199, 25, 36, 1158490) // DEC
    .html(272, 199, 50, 36, `<BASEFONT COLOR=#0040FF>${decText(view.dec)}</BASEFONT>`)
    .panel(32, 253, 343, 22, 0x2486)
    .entry(34, 255, 339, 'name', '')
    .button(375, 245, 'name', [0x232c, 0x232d]);
}

/** Willebrord speaking: his picture and his words (a cliloc). */
const willebrordSheet = (cliloc: number): Sheet<never> =>
  new Sheet<never>({
    width: 720,
    height: 270,
    frame: 0,
    kind: WILLEBRORD_WINDOW,
    at: [100, 100],
  })
    .panel(0, 0, 720, 270, 0x2454)
    .picture(0, 0, 0x69d)
    .cliloc(290, 14, 418, 18, 1114513, { color: 0xc63, args: '#1158517' }) // Willebrord the Astronomer
    .cliloc(290, 51, 418, 209, cliloc, { color: 0xc63, scroll: true });

/** A discovery in the ledger: its name, its astronomer, when, and its time and place. */
export type Discovery = Pick<Constellation, 'name' | 'byName' | 'on' | 'period' | 'ra' | 'dec'>;
/** What the ledger shows: a page of discoveries, how many there are of the thousand, and the page of so many. */
export interface LedgerView {
  discoveries: readonly Discovery[];
  count: number;
  page: number;
  pages: number;
}
type Turn = 'first' | 'back' | 'on' | 'last';

/** The constellation ledger: how many are discovered, a page of them, and the turning. */
function ledgerSheet(view: LedgerView): Sheet<Turn> {
  const sheet = new Sheet<Turn>({
    width: 820,
    height: 620,
    frame: 0,
    kind: LEDGER_WINDOW,
    at: [100, 100],
  });
  sheet
    .panel(0, 0, 820, 620, 0x2454)
    .cliloc(10, 28, 800, 18, 1114513, { color: 0, args: '#1158520' }) // Constellation Ledger
    .cliloc(295, 55, 515, 36, 1158521, { color: 0, args: `${view.count}\t${CONSTELLATIONS}` }) // Constellations Discovered: ~1_VAL~ / ~2_VAL~
    .cliloc(55, 100, 100, 36, 1114513, { color: 0, args: '#1158522' }) // Constellation Name
    .cliloc(245, 100, 80, 36, 1114513, { color: 0, args: '#1158523' }) // Astronomer
    .cliloc(375, 100, 80, 36, 1114513, { color: 0, args: '#1158524' }) // Discovery Date
    .cliloc(505, 100, 80, 36, 1114513, { color: 0, args: '#1158525' }) // Night Period
    .cliloc(635, 100, 80, 36, 1114513, { color: 0, args: '#1158526' }); // Coordinates
  view.discoveries.forEach((one, i) => {
    const y = 145 + i * 18;
    sheet
      .html(15, y, 200, 18, `<BASEFONT COLOR=#0040FF>${escapeMarkup(one.name ?? '')}</BASEFONT>`)
      .html(
        240,
        y,
        112,
        18,
        `<BASEFONT COLOR=#0040FF>${escapeMarkup(one.byName ?? 'Unknown')}</BASEFONT>`,
      )
      .html(380, y, 112, 18, `<BASEFONT COLOR=#0040FF>${dateText(one.on ?? 0)}</BASEFONT>`)
      .cliloc(492, y, 130, 18, PERIOD_CLILOC[one.period], 0x1f)
      .cliloc(632, y, 150, 18, 1158527, {
        color: 0x1f,
        args: `${one.ra}\t${decText(one.dec)}`,
      }); // RA ~1_VAL~  DEC ~2_VAL~
  });
  return sheet
    .button(340, 540, 'first', [0x605, 0x606])
    .button(370, 540, 'back', [0x609, 0x60a])
    .button(460, 540, 'on', [0x607, 0x608])
    .button(484, 540, 'last', [0x603, 0x604])
    .text(415, 570, `${view.page + 1}/${view.pages}`, 0);
}

/** The primer on Britannian astronomy: its picture and its words. */
const primerSheet = (): Sheet<never> =>
  new Sheet<never>({ width: 560, height: 680, frame: 0, kind: PRIMER_WINDOW, at: [100, 100] })
    .picture(0, 0, 0x761c)
    .picture(95, 40, 0x69e)
    .cliloc(115, 200, 350, 400, 1158516, { color: 0x1, scroll: true });

/** A telescope's Set Access, the level in force lit. */
const accessSheet = (now: Level) =>
  accessWindow({
    look: 'simple',
    kind: ACCESS_WINDOW,
    choices: [
      ['owner', 1061277], // Owner Only
      ['co-owner', 1061278], // Co-Owners
      ['friend', 1061279], // Friends
      ['guild', 1063455], // Guild Members
      ['anyone', 1061626], // Anyone
    ] satisfies readonly Choice<Level>[],
    now,
  });

// ---- previews ------------------------------------------------------------------------------------

/** A sample constellation's stars: six, spread over the eyepiece. */
const SAMPLE_STARS: readonly Star[] = [
  { art: 0x668, x: 200, y: 170 },
  { art: 0x66c, x: 260, y: 240 },
  { art: 0x670, x: 330, y: 210 },
  { art: 0x674, x: 390, y: 300 },
  { art: 0x678, x: 300, y: 360 },
  { art: 0x67d, x: 430, y: 180 },
];
const eyepieceLeads = (pressed: unknown) =>
  pressed === 'view' ? 'a constellation' : typeof pressed === 'string' ? 'set' : undefined;

previews(
  'telescope eyepiece',
  {
    set: {
      draw: () => eyepieceSheet({ sky: SKY.late[0]!, ra: 7, dec: 452 }),
      leads: eyepieceLeads,
    },
    'a constellation': {
      draw: () => eyepieceSheet({ sky: SKY.late[1]!, ra: 7, dec: 452, stars: SAMPLE_STARS }),
      leads: eyepieceLeads,
    },
    'a comet': {
      draw: () =>
        eyepieceSheet({ sky: SKY.middle[0]!, ra: 12, dec: 900, sighting: SIGHTINGS[0]!.art[0] }),
      leads: eyepieceLeads,
    },
    'a planet, in the evening': {
      draw: () =>
        eyepieceSheet({ sky: SKY.evening[0]!, ra: 23, dec: 8, sighting: SIGHTINGS[4]!.art[1] }),
      leads: eyepieceLeads,
    },
  },
  {
    description:
      "A telescope's eyepiece, from Endless Journey: the night sky, right ascension and declination turned digit by digit, and View Coordinate showing a constellation's stars or something else in the heavens.",
    file: import.meta.url,
  },
);

/** A moment in the Endless Journey years, for the previews' dates. */
const SAMPLE_DAY = Date.UTC(2018, 9, 14);

previews(
  'star chart',
  {
    'not yet named': () =>
      chartSheet({
        chartedBy: sample.name(0),
        chartedOn: SAMPLE_DAY,
        period: 'middle',
        ra: 14,
        dec: 236,
      }),
    named: () =>
      chartSheet({
        name: "Dupre's Shield of the Long Night Watch",
        chartedBy: sample.name(1),
        chartedOn: SAMPLE_DAY,
        period: 'midnight',
        ra: 3,
        dec: 900,
      }),
  },
  {
    description:
      'A charted star chart double-clicked: the constellation, who charted it and when, its time-coordinate, and its name to give.',
    file: import.meta.url,
  },
);

previews(
  'willebrord',
  {
    'his studies': () => willebrordSheet(1158518),
    'a discovery': () => willebrordSheet(1158519),
    'already discovered': () => willebrordSheet(1158530),
  },
  {
    description:
      'Willebrord the Astronomer: double-clicked he speaks of his studies; handed a star chart, of the discovery or of one already made.',
    file: import.meta.url,
  },
);

/** A sample ledger: so many discoveries, the page shown. */
const sampleLedger = (count: number, page: number): LedgerView => {
  const all: Discovery[] = sample.names(count).map((name, i) => ({
    name: `${name}'s ${['Crown', 'Lantern', 'Serpent', 'Anchor'][i % 4]}`,
    byName: sample.name(i + 3),
    on: SAMPLE_DAY + i * 86_400_000,
    period: (['evening', 'late', 'midnight', 'middle'] as const)[i % 4]!,
    ra: (i * 7) % 25,
    dec: (i * 74) % 902,
  }));
  const pages = Math.max(1, Math.ceil(count / PAGE));
  return { discoveries: all.slice(page * PAGE, page * PAGE + PAGE), count, page, pages };
};
const ledgerLeads = (pressed: unknown) =>
  pressed === 'first' || pressed === 'back'
    ? 'a full page'
    : pressed === 'on' || pressed === 'last'
      ? 'the last page'
      : undefined;

previews(
  'constellation ledger',
  {
    empty: () => ledgerSheet(sampleLedger(0, 0)),
    'a full page': { draw: () => ledgerSheet(sampleLedger(47, 0)), leads: ledgerLeads },
    'the last page': { draw: () => ledgerSheet(sampleLedger(47, 2)), leads: ledgerLeads },
  },
  {
    description:
      "The constellation ledger in Willebrord's tent: every discovery, twenty to a page, and how many of the thousand are found.",
    file: import.meta.url,
  },
);

previews(
  'astronomy primer',
  { 'the primer': () => primerSheet() },
  { description: 'The primer on Britannian astronomy, read.', file: import.meta.url },
);

previews(
  'telescope access',
  {
    'owner only': () => accessSheet('owner'),
    anyone: () => accessSheet('anyone'),
  },
  {
    description: "A telescope locked down in a house: its Set Access, for the house's co-owners.",
    file: import.meta.url,
  },
);

export default system(
  'astronomy',
  ({ engine, shard, store, provide, use, every, after, onGive, command }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    const houses = (): Houses | undefined => use<Houses>('houses');

    // ---- the constellations ----------------------------------------------------------------------

    let cache: Constellation[] | undefined;
    function constellations(): Constellation[] {
      if (!cache) cache = store.get<Constellation[]>('constellations') ?? [];
      return cache;
    }
    const keep = (list: Constellation[]): void => {
      cache = list;
      store.set('constellations', list);
    };
    /** Made up to the thousand, from Endless Journey: as many as were made. */
    function fill(): number {
      const have = constellations();
      if (!ej() || have.length >= CONSTELLATIONS) return 0;
      const made = makeConstellations(have, CONSTELLATIONS);
      keep(made);
      return made.length - have.length;
    }
    const constellationAt = (period: Period, ra: number, dec: number): Constellation | undefined =>
      constellations().find((one) => one.period === period && one.ra === ra && one.dec === dec);
    const byId = (id: unknown): Constellation | undefined =>
      typeof id === 'number' ? constellations().find((one) => one.id === id) : undefined;
    const discovered = (): Constellation[] =>
      constellations()
        .filter((one) => one.on !== undefined)
        .sort((a, b) => (a.on ?? 0) - (b.on ?? 0));
    const nameTaken = (name: string): boolean =>
      constellations().some(
        (one) => one.on !== undefined && one.name?.toLowerCase() === name.trim().toLowerCase(),
      );

    // ---- where things are ----------------------------------------------------------------------

    /** Where a thing is in the world: where it lies, or where whoever holds it stands. */
    function whereIs(thing: Thing): { map: number; x: number; y: number; z: number } | undefined {
      const holder = thing.holder;
      if (holder) return { map: holder.map, x: holder.x, y: holder.y, z: holder.z };
      const spot = thing.spot;
      return spot && thing.map !== undefined
        ? { map: thing.map, x: spot.x, y: spot.y, z: spot.z ?? 0 }
        : undefined;
    }
    const reach = (thing: Thing, by: Being): number => {
      if (thing.holder) return thing.holder.is(by) ? 0 : by.distanceTo(thing.holder);
      const at = whereIs(thing);
      return at && at.map === by.map ? by.distanceTo(at) : Infinity;
    };
    const periodHere = (spot: { map: number; x: number }): Period | undefined =>
      periodAt(gameTime(spot.map, spot.x).hours);

    // ---- the telescope ---------------------------------------------------------------------------

    const settingOf = (telescope: Thing): { ra: number; dec: number } => ({
      ra: Math.max(0, Math.trunc(Number(telescope.data['ra'] ?? 0))),
      dec: Math.max(0, Math.trunc(Number(telescope.data['dec'] ?? 0))),
    });
    function setTo(telescope: Thing, ra: number, dec: number): void {
      telescope.set('ra', Math.max(0, Math.min(29, Math.trunc(ra))));
      telescope.set('dec', Math.max(0, Math.min(998, Math.trunc(dec / 2) * 2)));
    }
    /** Each digit turns round by itself: the hours' tens 0 to 2, the degrees' tens and ones 0 to 9, the fifths 0 to 8. */
    function turn(telescope: Thing, digit: Digit, up: boolean): void {
      const { ra, dec } = settingOf(telescope);
      const roll = (value: number, size: number, step = 1): number =>
        (((value + (up ? step : -step)) % size) + size) % size;
      const [raTens, raOnes] = [Math.floor(ra / 10), ra % 10];
      const [decTens, decOnes, decTenths] = [
        Math.floor(dec / 100),
        Math.floor(dec / 10) % 10,
        dec % 10,
      ];
      if (digit === 'ra tens') setTo(telescope, roll(raTens, 3) * 10 + raOnes, dec);
      else if (digit === 'ra ones') setTo(telescope, raTens * 10 + roll(raOnes, 10), dec);
      else if (digit === 'dec tens')
        setTo(telescope, ra, roll(decTens, 10) * 100 + decOnes * 10 + decTenths);
      else if (digit === 'dec ones')
        setTo(telescope, ra, decTens * 100 + roll(decOnes, 10) * 10 + decTenths);
      else setTo(telescope, ra, decTens * 100 + decOnes * 10 + roll(decTenths, 10, 2));
    }

    const isPublic = (telescope: Thing): boolean => telescope.data['public'] === true;
    const levelOf = (thing: Thing): Level =>
      LEVELS.find((one) => one === thing.data['level']) ?? 'owner';
    const houseOfThing = (thing: Thing): number | undefined => {
      const at = thing.holder ? undefined : whereIs(thing);
      return at ? engine.houseAt(at)?.serial : undefined;
    };
    const lockedDown = (thing: Thing): boolean =>
      typeof thing.data['lockedDown'] === 'number' && !thing.holder;
    /** Who may look through a telescope: anyone through the tent's, else whom its house's access level lets. */
    function mayUse(telescope: Thing, by: Being): boolean {
      if (isPublic(telescope) || by.isStaff) return true;
      const house = houseOfThing(telescope);
      return (
        house !== undefined && (houses()?.secureAccess(by, house, levelOf(telescope)) ?? false)
      );
    }
    const now = (): number => Date.now();

    function useTelescope(telescope: Thing, by: Being): void {
      if (!ej() || !by.isPlayer) return;
      if (!isPublic(telescope) && !lockedDown(telescope)) return by.tellCliloc(1114298); // This must be locked down in order to use it.
      if (reach(telescope, by) > TELESCOPE_RANGE) return by.tellCliloc(1019045, by); // I can't reach that.
      if (!mayUse(telescope, by)) return by.tellCliloc(1061637); // You are not allowed to access this.
      if (now() - Number(telescope.data['lastUse'] ?? 0) > CALIBRATE_SECONDS * 1000) {
        telescope.set('lastUse', now());
        return by.tellCliloc(1158643); // The telescope is calibrating, try again in a moment.
      }
      openEyepiece(telescope, by);
    }

    /** What is seen through a telescope as View Coordinate is pressed. */
    function look(telescope: Thing, by: Being): Seen {
      if (reach(telescope, by) > TELESCOPE_RANGE || !telescope.exists) return { what: 'far' };
      if (!mayUse(telescope, by)) return { what: 'denied' };
      telescope.set('lastUse', now());
      const { ra, dec } = settingOf(telescope);
      if (ra > RA_MAX || dec > DEC_MAX) {
        by.tellCliloc(1158488); // You have entered invalid coordinates.
        by.sound(81);
        return { what: 'invalid' };
      }
      const at = whereIs(telescope);
      if (!at) return { what: 'far' };
      if (engine.placeAt(at)?.kind === 'dungeon') {
        by.tellCliloc(1158642); // You doubt there is very good sky watching down here...
        return { what: 'underground' };
      }
      const period = periodHere(at);
      if (!period) {
        by.tellCliloc(1158513); // You won't have much luck seeing the night sky during the day...
        return { what: 'day' };
      }
      const found = constellationAt(period, ra, dec);
      const gasp = (): void => by.sound(by.female ? 0x32b : 0x43d);
      if (found) {
        by.tellCliloc(1158492, undefined, { hue: 0xbf }); // You peer into the heavens and see...a constellation!
        gasp();
        return { what: 'constellation', constellation: found };
      }
      if (Math.random() < SIGHTING_CHANCE) {
        const sighting = pick(SIGHTING_PICTURES);
        by.tellCliloc(sighting.cliloc, undefined, { hue: 0xbf });
        gasp();
        return {
          what: 'sighting',
          art: sighting.art,
          cliloc: sighting.cliloc,
        };
      }
      by.tellCliloc(1158491, undefined, { hue: 0xbf }); // You peer into the heavens and see...only empty space...
      return { what: 'nothing' };
    }

    const skyFor = (telescope: Thing): number => {
      const at = whereIs(telescope);
      return pick(SKY[(at && periodHere(at)) ?? 'day']);
    };
    interface Eyepiece {
      sky: number;
      stars?: readonly Star[];
      sighting?: number;
    }
    function openEyepiece(telescope: Thing, by: Being): void {
      live<Eyepiece, Press>(by, {
        state: { sky: skyFor(telescope) },
        draw(state) {
          if (!telescope.exists || reach(telescope, by) > TELESCOPE_RANGE) return undefined;
          return eyepieceSheet({ ...state, ...settingOf(telescope) });
        },
        answer(answer, state) {
          if (!telescope.exists || reach(telescope, by) > TELESCOPE_RANGE) return undefined;
          telescope.set('lastUse', now());
          const pressed = answer.pressed;
          if (pressed === 'view') {
            const seen = look(telescope, by);
            if (seen.what === 'far' || seen.what === 'denied') return undefined;
            return {
              sky: skyFor(telescope),
              ...(seen.what === 'constellation' ? { stars: seen.constellation.stars } : {}),
              ...(seen.what === 'sighting' ? { sighting: seen.art } : {}),
            };
          }
          const down = pressed.endsWith(' down');
          turn(telescope, (down ? pressed.slice(0, -5) : pressed) as Digit, !down);
          by.sound(0x4a);
          return state;
        },
      });
    }

    // ---- the star chart --------------------------------------------------------------------------

    const chartOf = (chart: Thing): Constellation | undefined => byId(chart.data['constellation']);

    function charted(chart: Thing, by: Being): void {
      if (!ej() || chart.kind !== 'star chart') return;
      by.tellCliloc(1158494); // Which telescope do you wish to create the star chart from?
      by.pickThen((picked) => {
        const telescope = picked?.thing;
        if (!chart.exists || !by.pack || !chart.isWithin(by.pack)) return;
        if (!telescope || telescope.kind !== 'personal telescope') return;
        if (reach(telescope, by) > CHART_RANGE) return by.tellCliloc(500446); // That is too far away.
        chartFrom(chart, telescope, by);
      });
    }
    function chartFrom(chart: Thing, telescope: Thing, by: Being): Constellation | undefined {
      const at = whereIs(telescope);
      const period = at && engine.placeAt(at)?.kind !== 'dungeon' ? periodHere(at) : undefined;
      const { ra, dec } = settingOf(telescope);
      const found = period ? constellationAt(period, ra, dec) : undefined;
      if (!found) {
        by.tellCliloc(1158495); // There is nothing to chart at these coordinates at this time.
        return undefined;
      }
      chart.set('constellation', found.id);
      chart.set('chartedBy', by.serial);
      chart.set('chartedByName', by.name);
      chart.set('chartedOn', now());
      chart.set('cliloc', 1158493); // star chart
      chart.setHue(0);
      by.tellCliloc(1158496); // You successfully map the time-coordinate of the constellation.
      by.sound(0x249);
      shard.emit('charted', { ...engine.describe(by), constellation: found.id });
      return found;
    }

    function chartTooltip(chart: Thing): TooltipLine[] {
      if (!chartOf(chart)) return [];
      const lines: TooltipLine[] = [];
      if (typeof chart.data['chartedByName'] === 'string')
        lines.push({ cliloc: 1158500, args: chart.data['chartedByName'] }); // Charted By: ~1_NAME~
      lines.push({
        cliloc: 1158501,
        args: String(chart.data['name'] ?? 'A Constellation With No Name'),
      }); // Constellation Name: ~1_NAME~
      return lines;
    }

    function name(chart: Thing, by: Being, text: string): boolean {
      const words = text.trim();
      if (
        !chartOf(chart) ||
        words.length < 1 ||
        words.length > NAME_MOST ||
        !acceptable(words, NAME_MOST) ||
        nameTaken(words)
      ) {
        by.tellCliloc(1158511); // You have entered an invalid name. Please try again.
        return false;
      }
      chart.set('name', words);
      by.tellCliloc(1158512); // You record the name of the constellation.
      shard.emit('named', {
        ...engine.describe(by),
        constellation: chartOf(chart)!.id,
        name: words,
      });
      return true;
    }

    function readChart(chart: Thing, by: Being): void {
      const found = chartOf(chart);
      if (!by.isPlayer || !by.pack || !chart.isWithin(by.pack) || !found) return;
      const named = typeof chart.data['name'] === 'string' ? chart.data['name'] : undefined;
      const sheet = chartSheet({
        ...(named !== undefined ? { name: named } : {}),
        chartedBy: String(chart.data['chartedByName'] ?? ''),
        chartedOn: Number(chart.data['chartedOn'] ?? 0),
        period: found.period,
        ra: found.ra,
        dec: found.dec,
      });
      sheet.showThen(by, (answer) => {
        if (answer?.pressed !== 'name' || !chart.exists || !chart.isWithin(by.pack ?? chart))
          return;
        name(chart, by, answer.typed('name'));
      });
    }

    // ---- Willebrord ------------------------------------------------------------------------------

    function willebrordSays(by: Being, cliloc: number): void {
      willebrordSheet(cliloc).showThen(by, () => undefined);
    }
    function talk(willebrord: Creature, by: Being): void {
      if (!by.isPlayer || by.distanceTo(willebrord) > READ_RANGE || !by.lineTo(willebrord)) return;
      willebrordSays(by, 1158518);
    }

    function submit(chart: Thing, by: Being): Submitted {
      if (chart.kind !== 'star chart') return 'not a chart';
      const found = chartOf(chart);
      if (!found) {
        by.tellCliloc(1158742); // That is not a valid Star Chart.
        return 'indecipherable';
      }
      const named = typeof chart.data['name'] === 'string' ? chart.data['name'] : '';
      if (!named) {
        by.tellCliloc(1158751); // You must name your constellation before submitting it.
        return 'unnamed';
      }
      if (found.on !== undefined) {
        willebrordSays(by, 1158530); // Sorry to say that constellation has already been discovered!...
        return 'already discovered';
      }
      if (nameTaken(named)) {
        by.tellCliloc(1158764); // That constellation name has already been chosen, please choose another and resubmit your star chart.
        return 'name taken';
      }
      const byName = String(chart.data['chartedByName'] ?? by.name);
      const record: Constellation = {
        ...found,
        name: named,
        by: Number(chart.data['chartedBy'] ?? by.serial),
        byName,
        on: Number(chart.data['chartedOn'] ?? now()),
      };
      keep(constellations().map((one) => (one.id === found.id ? record : one)));
      const scroll = by.give('recipe scroll', 1) ?? by.drop('recipe scroll', 1);
      scroll?.set('recipe', 465);
      by.give('astronomer title deed', 1) ?? by.drop('astronomer title deed', 1);
      willebrordSays(by, 1158519); // Wow! Would you look at that!...
      shard.emit('discovered', {
        ...engine.describe(by),
        constellation: found.id,
        name: named,
        astronomer: byName,
      });
      return 'discovered';
    }
    onGive((giver, receiver, thing) => {
      if (receiver.isPlayer || receiver.kind !== WILLEBRORD || !ej()) return undefined;
      if (thing.kind !== 'star chart') {
        giver.tellCliloc(1158529, receiver, { hue: 1163 }); // What's this? I haven't time for this! Star Charts only please!
        return false;
      }
      submit(thing, giver);
      return false;
    });

    // ---- the ledger, the primer, the orrery, the deed --------------------------------------------

    function showLedger(ledger: Thing, by: Being, page = 0): void {
      if (!by.isPlayer || reach(ledger, by) > READ_RANGE) return;
      const list = discovered();
      const pages = Math.max(1, Math.ceil(list.length / PAGE));
      const at = Math.max(0, Math.min(page, pages - 1));
      const sheet = ledgerSheet({
        discoveries: list.slice(at * PAGE, at * PAGE + PAGE),
        count: list.length,
        page: at,
        pages,
      });
      sheet.showThen(by, (answer) => {
        if (!answer || !ledger.exists) return;
        const next = { first: 0, back: at - 1, on: at + 1, last: pages - 1 }[answer.pressed];
        showLedger(ledger, by, next);
      });
    }

    function readPrimer(primer: Thing, by: Being): void {
      if (!by.isPlayer || reach(primer, by) > READ_RANGE) return;
      primerSheet().showThen(by, () => undefined);
    }

    function toggleOrrery(orrery: Thing, by: Being): void {
      if (reach(orrery, by) > TELESCOPE_RANGE) return by.tellCliloc(1019045, by); // I can't reach that.
      const on = orrery.graphic === ORRERY_ON;
      engine.setGraphic(orrery, on ? ORRERY_OFF : ORRERY_ON);
      by.sound(on ? 0x1e2 : 480);
    }

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const title = 1158523; // Astronomer
      const titles = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      const held = Array.isArray(by.saved['rewardTitles'])
        ? (by.saved['rewardTitles'] as number[])
        : [];
      const granted = titles
        ? titles.grantTitle(by, title)
        : !held.includes(title) && (by.save('rewardTitles', [...held, title]), true);
      if (!granted) return void by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: `#${title}` }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    }

    function fromStudy(thing: Thing, owner: Being): void {
      thing.set('study', Math.random() < OWN_STUDY_CHANCE ? owner.name : pick(STUDY_NAMES));
    }

    /** A telescope's Set Access, for its house's co-owners: who may look through it. */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'personal telescope' || !lockedDown(thing) || isPublic(thing)) return [];
      const house = houseOfThing(thing);
      if (house === undefined || !(houses()?.coOwns(viewer, house) ?? false)) return [];
      return [
        {
          cliloc: 6203, // Set Access
          range: 6,
          run: () =>
            accessSheet(levelOf(thing)).showThen(viewer, (answer) => {
              const level = answer?.pressed;
              if (!level || !thing.exists || level === levelOf(thing))
                return viewer.tellCliloc(1061281); // Access level unchanged.
              thing.set('level', level);
              viewer.tellCliloc(1061280); // New access level set.
            }),
        },
      ];
    }

    // ---- the tent ----------------------------------------------------------------------------------

    interface Tent {
      map: number;
      pieces: number[];
      things: number[];
      spawner: number;
    }
    const tent = (): Tent | undefined => store.get<Tent>('tent');
    /** Trammel's, or Felucca's for a world without Trammel. */
    const tentMap = (): number | undefined => {
      const open = (id: number): boolean => engine.maps().some((one) => one.id === id && one.open);
      return open(TENT_MAP) ? TENT_MAP : open(0) ? 0 : undefined;
    };

    /** Whether staff took the tent away: kept, so that nothing sets it up again until staff do. */
    const removedByStaff = (): boolean => store.get<boolean>('tentRemoved') === true;

    function place(): number {
      const map = tentMap();
      if (!ej() || map === undefined || tent()) return 0;
      store.delete('tentRemoved');
      const size = engine.mapSize(map);
      if (TENT_AT.x >= size.width || TENT_AT.y >= size.height) return 0;
      const pieces: number[] = [];
      for (const part of TENT) {
        const spot = {
          map,
          x: TENT_AT.x + part.dx,
          y: TENT_AT.y + part.dy,
          z: TENT_AT.z + part.dz,
        };
        const made = shard.create(part.graphic, spot);
        if (!made) continue;
        made.place(spot);
        made.setFixed(true);
        if (part.hue) made.setHue(part.hue);
        pieces.push(made.serial);
      }
      const things: number[] = [];
      for (const one of TENT_THINGS) {
        const spot = { map, x: one.x, y: one.y, z: one.z };
        const made = shard.create(one.kind, spot);
        if (!made) continue;
        made.place(spot);
        made.setFixed(true);
        if (one.kind === 'personal telescope') made.set('public', true);
        things.push(made.serial);
      }
      const spawner = engine.addSpawner({
        kind: WILLEBRORD,
        count: 1,
        map,
        ...WILLEBRORD_AT,
        range: 0,
        respawnSeconds: 300,
      }).id;
      store.set('tent', { map, pieces, things, spawner } satisfies Tent);
      const made = pieces.length + things.length + 1;
      shard.emit('placed', { made });
      return made;
    }
    /** Takes the tent away; by staff (as said unless not), it stays away until staff place it. */
    function remove(byStaff = true): number {
      if (byStaff) store.set('tentRemoved', true);
      const was = tent();
      if (!was) return 0;
      let taken = 0;
      for (const serial of [...was.pieces, ...was.things]) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      if (engine.removeSpawner(was.spawner)) taken++;
      store.delete('tent');
      shard.emit('removed', { taken });
      return taken;
    }
    function reset(): number {
      keep([]);
      const made = fill();
      shard.emit('reset', { made });
      return made;
    }

    function sync(): void {
      if (!ej()) {
        if (tent()) remove(false);
        return;
      }
      fill();
      if (!tent() && !removedByStaff()) place();
    }
    after(1, sync);
    every(60, sync);

    // ---- how it stands, and staff ----------------------------------------------------------------

    function status(): AstronomyStatus {
      const all = constellations();
      const was = tent();
      return {
        constellations: all.length,
        discovered: all.filter((one) => one.on !== undefined).length,
        periods: (['evening', 'late', 'midnight', 'middle'] as const).map((period) => {
          const of = all.filter((one) => one.period === period);
          return {
            period,
            constellations: of.length,
            discovered: of.filter((one) => one.on !== undefined).length,
          };
        }),
        placed: was !== undefined,
        removed: removedByStaff(),
        willebrord: engine.creatures().some((one) => one.kind === WILLEBRORD && !one.dead),
        tentMap: was?.map ?? null,
        discoveries: discovered().map((one) => ({
          id: one.id,
          name: one.name ?? '',
          by: one.by ?? null,
          byName: one.byName ?? '',
          on: one.on !== undefined ? new Date(one.on).toISOString() : null,
          period: one.period,
          ra: one.ra,
          dec: one.dec / 10,
        })),
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!ej()) return { error: 'Astronomy is from Endless Journey on.' };
      if (action === 'place') {
        const made = place();
        return made > 0
          ? `Placed Willebrord's tent: ${made} things.`
          : { error: 'The tent is placed already.' };
      }
      if (action === 'remove') {
        const taken = remove();
        return taken > 0
          ? `Took the tent away: ${taken} things.`
          : { error: 'There is no tent placed.' };
      }
      if (action === 'reset') {
        const made = reset();
        return `Made ${made} constellations afresh; the ledger is empty.`;
      }
      if (action === 'forget') {
        const found = byId(body['id']);
        if (!found || found.on === undefined)
          return { error: 'There is no discovery of that number.' };
        const bare: Constellation = {
          id: found.id,
          period: found.period,
          ra: found.ra,
          dec: found.dec,
          stars: found.stars,
        };
        keep(constellations().map((one) => (one.id === found.id ? bare : one)));
        shard.emit('forgotten', { constellation: found.id });
        return `Forgot the discovery of ${found.name ?? found.id}.`;
      }
      if (action === 'chart') {
        const found = byId(body['id']);
        if (!found) return { error: 'There is no constellation of that number.' };
        const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
        if (!who?.isPlayer) return { error: 'There is no such player in the game.' };
        const chart = who.give('star chart', 1);
        if (!chart) return { error: `${who.name} has no room for it.` };
        chart.set('constellation', found.id);
        chart.set('chartedBy', who.serial);
        chart.set('chartedByName', who.name);
        chart.set('chartedOn', now());
        chart.set('cliloc', 1158493);
        chart.setHue(0);
        return `Gave ${who.name} a star chart of constellation ${found.id}.`;
      }
      return { error: 'Say the action: place, remove, reset, forget or chart.' };
    }

    command('astronomy', {
      access: 'gm',
      usage: 'astronomy',
      help: "says how the constellations stand: how many are discovered, and whether Willebrord's tent is placed (the rest is on the panel's World page)",
      run(by) {
        const s = status();
        by.tell(
          `${s.discovered} of ${s.constellations} constellations discovered. Willebrord's tent is ${s.placed ? 'placed' : 'not placed'}${s.willebrord ? ', and he stands' : ''}.`,
        );
        const at = { map: by.map, x: by.x };
        const period = periodHere(at);
        by.tell(period ? `It is ${period} here, by the sky.` : 'It is day here, by the sky.');
      },
    });

    provide('astronomy', {
      useTelescope,
      readChart,
      chartTooltip,
      toggleOrrery,
      showLedger: (ledger, by) => showLedger(ledger, by),
      readPrimer,
      useTitleDeed,
      talk,
      charted,
      chart: chartFrom,
      name,
      submit,
      fromStudy,
      periodAt: periodHere,
      constellationAt,
      constellations: () => constellations(),
      settingOf,
      setTo,
      turn,
      look,
      place,
      remove,
      reset,
      status,
      staff,
      thingMenu,
    } satisfies Astronomy);
  },
  {
    about:
      "Endless Journey's astronomy (Publish 101): a thousand constellations to find with a telescope by night, charted with a mapmaker's pen, named, and handed to Willebrord the Astronomer in his tent by the Moonglow Telescope for the ledger, the telescope recipe and the Astronomer title.",
    since: 'ej',
  },
);
