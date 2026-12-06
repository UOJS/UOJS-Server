import { system, type Being, type CanvasPart } from '@uojs/server/scripting';
import { Sheet, escapeMarkup, previews, sample, windowKind, type Art } from '../../_ui/index.ts';
import { ML_QUESTS, type MlQuests } from '../../quests/_ml-quests.ts';
import { CITIES, type CityKey } from '../city-loyalty/_data.ts';
import type { CityLoyalty } from '../city-loyalty/index.ts';
import type { Guilds } from '../../social/guilds.ts';
import {
  CITY_PAGE,
  GREETINGS,
  LIMITS,
  NEWS,
  type Message,
  type NewsArticle,
  type Section,
  type TownCryer,
} from './_data.ts';
import { momentOf, partsOf, scheduleOf } from '../../schedule/_api.ts';

/**
 * The Town Cryer, from Endless Journey (Publish 99, 5 April 2018): the
 * newspaper the town criers hand out, and the criers where the publish put
 * them.
 *
 * The criers. "Existing NPC Towncriers have been removed and respawned at all
 * banks, starting inn locations, and the Eodon moongate": the wandering
 * criers of the towns' spawns end with the era (game/creatures/world-spawns.ts asks
 * `revise`), and a crier stands, unable to walk, beside the banker's place
 * of each bank of Felucca, Trammel, Ilshenar, Malas and Tokuno (and Britain
 * Commons', game/features/britain-commons/index.ts), inside each starting inn of Trammel and the
 * Royal City's, and by the Valley of Eodon's moongate (`spawnPoints`). Each
 * spot is the nearest tile to the banker's, the start's or the gate's spot
 * that the era's map lets one stand on in sight of it; the publish gives no
 * tiles. Felucca's Ocllo bank and Malas's third banker have no such tile, and
 * no crier. A crier still cries the news staff set (game/people/town-criers.ts).
 *
 * The paper. Double-clicking a crier, or asking for the "news" within twelve
 * tiles (even of one crying it, which the paper's first code missed), opens
 * it: four sections, each a button along its foot.
 * - News: the game's articles (_data.ts), each opened from its line,
 *   with its picture, a Learn More button that opens its page on uo.com in
 *   the player's browser, and a Quest button that offers its quest
 *   (features/town-cryer/quests.ts; "non-repeatable"). An article whose quest one
 *   has done is greyed in the list. A quest one holds already is answered
 *   "I'm sorry, I have nothing for you at this time." (1080107).
 * - EM Events: what the event moderators post, staff of the shard here: a
 *   headline, up to three paragraphs, lasting 1 to 30 days, fifteen at once.
 *   Staff change or take one away from its line. Its Learn More opens the
 *   shard's events page (a setting).
 * - City: the nine loyalty cities, a button each (opening on one's own
 *   city), and each city's news by its governor: "Only the Governor can
 *   post", a headline and a paragraph, "an expiry of 1 to 14 days", "Up to 5
 *   active articles", "removed at expiry". The governor (and staff) change
 *   or take away the city's. The entry is checked before anything of an
 *   article being changed is kept.
 * - Guild: guild events. "Guilds with 20 or more members may have 1 active
 *   notice"; "Guild Leaders and Warlords can add, update, and delete
 *   notices"; "150 notices total"; a headline, the event's month, day and
 *   hour in the shard's time zone (game/schedule's: UTC, unless staff have
 *   set another), a meeting place and a description; "for
 *   the current month and the following month"; "sorted by date and removed
 *   after the event date passes" (at the end of its day). "Inappropriate
 *   posts cause the guild to lose posting permission": staff bar a guild,
 *   which takes its notice away, and may lift it. Staff post whatever their
 *   guild's size.
 *
 * Posting is from a crier's context menu, each entry shown only to one who
 * may use it ("Only the updates options the user has permissions for are
 * displayed"): Change Greeting (administrators), Update EM Town Crier (staff;
 * greyed at fifteen), Update City Town Crier (a governor) and Update Guild
 * Town Crier (a guild's leader or warlord, of twenty members, greyed while it
 * has a notice or the paper has 150).
 *
 * The greeting. Coming into the game within 25 tiles of a crier, a player is
 * shown the paper's greeting: the game's own (Publish 99's welcome to the
 * Endless Journey, and those of later publishes, _data.ts) behind any
 * greeting the shard's administrators have written (a headline, three
 * paragraphs, a link and its words, lasting 1 to 30 days), which is shown
 * to everyone coming in wherever they are. "Close and do not show this
 * version again" spares them until a new greeting is written, the shard's
 * or the game's (a later publish's, the Artisan Festival's while it runs);
 * one running out or taken away shows nothing again.
 *
 * Everything posted is kept with the world; the panel and the API read and
 * post it (GET /api/world's townCryer, POST /api/world/town-cryer).
 *
 * Offered as "town-cryer".
 */

const PAPER_WINDOW = windowKind(0x7c01, import.meta.url, 'the Town Cryer');
const DONE_WINDOW = windowKind(0x7c02, import.meta.url, "a Town Cryer quest's end");
const GREETING_WINDOW = windowKind(0x7c03, import.meta.url, "the Town Cryer's greeting");
const DAY = 24 * 3600 * 1000;
const CENTER = 1154645; // <center>~1_val~</center>
const NOTHING_FOR_YOU = 1080107; // I'm sorry, I have nothing for you at this time.
const MOST_HEADLINE = 120;
const MOST_PARAGRAPH = 600;
const PER_PAGE = 20;
const EM_PER_PAGE = 15;
/** The client's words for the menu's entries. */
const MENU = { greeting: 1011405, em: 1158022, city: 1158023, guild: 1158024 } as const;

/** A 24-bit colour as the 15-bit one the client's words are drawn in. */
const c15 = (rgb: number): number =>
  (((rgb >> 19) & 0x1f) << 10) | (((rgb >> 11) & 0x1f) << 5) | ((rgb >> 3) & 0x1f);
const DARK = c15(0x080808);
const GREY = c15(0x696969);

interface EmEntry {
  id: number;
  title: string;
  body: string[];
  author: string;
  authorSerial: number;
  created: number;
  expires: number;
}
interface CityEntry {
  id: number;
  city: CityKey;
  title: string;
  body: string;
  author: string;
  authorSerial: number;
  created: number;
  expires: number;
}
interface GuildEntry {
  id: number;
  guild: string;
  guildName: string;
  abbreviation: string;
  title: string;
  body: string;
  place: string;
  author: string;
  authorSerial: number;
  created: number;
  /** When the event is (milliseconds since 1970), and when its notice goes: the end of its day, in the shard's time. */
  event: number;
  expires: number;
}
interface Greeting {
  id: number;
  title: string;
  body: string[];
  link?: string;
  linkText?: string;
  author: string;
  created: number;
  expires: number;
}
interface Barred {
  guild: string;
  name: string;
  by: string;
  at: number;
}

const clip = (text: string | undefined, most: number): string => (text ?? '').trim().slice(0, most);
/** A moment's date in a time zone: "11/30/2026". */
const dateOf = (ms: number, zone = 'UTC'): string => {
  const p = partsOf(ms / 1000, zone);
  return `${p.month}/${p.day}/${p.year}`;
};
const hourOf = (hour: number): string =>
  `${hour === 0 ? 12 : hour > 12 ? hour - 12 : hour}${hour >= 12 ? 'pm' : 'am'}`;
/** Words of a player's made safe for a window's markup (the client reads no entities, so an "&" is left as written). */
const plain = (text: string): string => escapeMarkup(text);

// ---- the windows, each drawn from plain data ----------------------------------------------------

/** A button of the paper, placed, standing for a value. */
interface Press<T> {
  x: number;
  y: number;
  press: T;
  art: Art;
  tooltip?: number;
}
/** What the paper is drawn of, in order: the canvas's parts, and its buttons. */
type Part<T> = CanvasPart | Press<T>;
const isPress = <T>(part: Part<T>): part is Press<T> => 'press' in part;
const bt = <T>(x: number, y: number, press: T, up: number, down: number): Press<T> => ({
  x,
  y,
  press,
  art: [up, down],
});
/** The paper (854 by 700 at 50, 50), of a kind, drawn of its parts in order. */
function paperSheet<T>(kind: number, parts: readonly Part<T>[]): Sheet<T> {
  const sheet = new Sheet<T>({ width: 854, height: 700, frame: 0, kind, at: [50, 50] });
  for (const part of parts)
    if (isPress(part))
      sheet.button(part.x, part.y, part.press, part.art, {
        ...(part.tooltip !== undefined ? { tooltip: part.tooltip } : {}),
      });
    else sheet.add(part);
  return sheet;
}
/** The paper's frame: its back, its masthead and its page. */
const frame = (): CanvasPart[] => [
  { x: 0, y: 0, panel: [854, 700], art: 0x24ae },
  { x: 156, y: 35, picture: 0x266c },
  { x: 40, y: 130, panel: [770, 470], art: 0x2486 },
];
const centered = (x: number, y: number, width: number, words: string | number): CanvasPart => ({
  x,
  y,
  cliloc: CENTER,
  width,
  height: 20,
  args: typeof words === 'number' ? `#${words}` : words,
});
const message = (
  x: number,
  y: number,
  width: number,
  height: number,
  said: Message,
  scroll = false,
): CanvasPart =>
  typeof said === 'number'
    ? { x, y, cliloc: said, width, height, color: DARK, scroll }
    : { x, y, words: said, width, height, scroll };

/** What a line of a section's list stands for: something posted to open, change or take away. */
type Posted = 'em' | 'city' | 'guild';
type PaperPress =
  | { section: Section }
  | { turn: 'first' | 'back' | 'more' | 'last' }
  | 'events'
  | { city: CityKey }
  | { article: number }
  | { open: Posted; id: number }
  | { edit: Posted; id: number }
  | { remove: Posted; id: number };

/** A line of a section: what it says, whether it is greyed (a quest done), and whether the reader may change it. */
interface PaperLine {
  /** The client's words (a news article's), or a line of words. */
  title: number | string;
  done?: boolean;
  editable?: boolean;
  press: PaperPress;
  /** For one that may be changed: what it is, to change or take away. */
  posted?: { section: Posted; id: number };
}
/** What the paper shows: its section, its page of how many, and the section's lines. */
interface PaperView {
  section: Section;
  page: number;
  pages: number;
  lines: readonly PaperLine[];
  /** The City section: the city shown. */
  city: CityKey;
  /** The City section: each city's button, its tooltip its name; and its words heading its news. */
  cities?: readonly { city: CityKey; art: number; tooltip: number }[];
  cityNews?: number;
  /** EM Events: the shard's events page has been set. */
  eventsPage?: boolean;
}
/** The Town Cryer: the section's lines, its sections along the foot, and the pages of a section of many. */
function paperWindow(view: PaperView): Sheet<PaperPress> {
  const parts: Part<PaperPress>[] = frame();
  if (view.section === 'city')
    view.cities?.forEach((one, i) => {
      const xs = [233, 280, 327, 374, 418, 463, 509, 555, 601];
      parts.push({
        ...bt(xs[i]!, 150, { city: one.city }, one.art, one.art),
        tooltip: one.tooltip,
      });
    });
  if (view.section === 'city' && view.cityNews !== undefined)
    parts.push(centered(0, 260, 854, view.cityNews)); // The Latest News from the City of ~1_CITY~
  let y = view.section === 'city' ? 300 : 170;
  for (const line of view.lines) {
    parts.push(bt(50, y, line.press, 0x5fb, 0x5fc));
    parts.push(
      typeof line.title === 'number'
        ? {
            x: 87,
            y,
            cliloc: line.title,
            width: 700,
            height: 20,
            ...(line.done ? { color: GREY } : {}),
          }
        : { x: 87, y, text: line.title.slice(0, 90), hue: 0 },
    );
    if (line.editable && line.posted)
      parts.push(
        bt(735, y, { edit: line.posted.section, id: line.posted.id }, 0x5fd, 0x5fe),
        bt(760, y, { remove: line.posted.section, id: line.posted.id }, 0x5ff, 0x600),
      );
    y += 23;
  }
  if (view.section === 'em' && view.eventsPage)
    parts.push(bt(320, 525, 'events' as const, 0x627, 0x628));
  if (view.section === 'city') parts.push({ x: 230, y: 460, picture: 0x5f0 });
  const tab = (x: number, section: Section, art: readonly [number, number]): Press<PaperPress> =>
    bt(x, 598, { section }, view.section === section ? art[1] : art[0], art[1]);
  parts.push(
    tab(275, 'news', [0x5f5, 0x5f6]),
    tab(355, 'em', [0x5f3, 0x5f4]),
    tab(435, 'city', [0x5f7, 0x5f8]),
    tab(515, 'guild', [0x5f1, 0x5f2]),
  );
  if (view.pages > 1)
    parts.push(
      bt(350, 570, { turn: 'first' }, 0x605, 0x606),
      bt(380, 570, { turn: 'back' }, 0x609, 0x60a),
      bt(430, 570, { turn: 'more' }, 0x607, 0x608),
      bt(455, 570, { turn: 'last' }, 0x603, 0x604),
      centered(395, 570, 35, `${view.page + 1}/${view.pages}`),
    );
  return paperSheet(PAPER_WINDOW, parts);
}

/** A news article: its words, headline, picture, and its Learn More and Quest where it has them. */
interface ArticleView {
  title: number;
  body: number;
  image?: number;
  learn: boolean;
  quest: boolean;
}
const articleWindow = (view: ArticleView) =>
  paperSheet<'learn' | 'quest'>(PAPER_WINDOW, [
    ...frame(),
    { x: 58, y: 213, cliloc: view.body, width: 397, height: 271, color: DARK, scroll: true },
    centered(0, 150, 854, view.title),
    centered(0, 180, 854, 1158084), // The Town Cryer News Network
    ...(view.image !== undefined ? [{ x: 468, y: 213, picture: view.image }] : []),
    { x: 50, y: 532, picture: 0x60c },
    ...(view.learn ? [bt(147, 600, 'learn' as const, 0x627, 0x628)] : []),
    ...(view.quest ? [bt(545, 600, 'quest' as const, 0x629, 0x62a)] : []),
  ]);

/** Something posted, to read: its headline, who wrote it, and its words (an event's, when and where too). */
type PieceView =
  | { section: 'em'; title: string; author: string; body: readonly string[] }
  | { section: 'city'; title: string; author: string; body: string }
  | {
      section: 'guild';
      title: string;
      by: string;
      when: string;
      place: string;
      body: string;
    };
function pieceWindow(view: PieceView): Sheet<never> {
  const parts: CanvasPart[] = frame();
  if (view.section === 'em')
    parts.push(
      { x: 58, y: 150, words: plain(view.title), width: 724, height: 20 },
      { x: 58, y: 180, cliloc: 1154760, width: 724, height: 20, args: view.author }, // By: ~1_NAME~
      ...view.body.map((body, i): CanvasPart => ({
        x: 58,
        y: 215 + i * 65,
        words: plain(body),
        width: 724,
        height: 60,
      })),
    );
  else if (view.section === 'city')
    parts.push(
      { x: 57, y: 155, words: plain(view.title), width: 724, height: 20 },
      { x: 57, y: 180, cliloc: 1154760, width: 724, height: 20, args: view.author }, // By: ~1_NAME~
      { x: 57, y: 215, words: plain(view.body), width: 724, height: 205 },
    );
  else
    parts.push(
      { x: 57, y: 155, words: plain(view.title), width: 724, height: 20 },
      { x: 57, y: 180, cliloc: 1158066, width: 724, height: 20, args: view.by }, // Posted By: ~1_NAME~
      { x: 57, y: 215, cliloc: 1158067, width: 50, height: 20 }, // When:
      { x: 57, y: 235, cliloc: 1158068, width: 50, height: 20 }, // Where:
      { x: 102, y: 215, text: view.when, hue: 0 },
      { x: 102, y: 235, text: view.place.slice(0, 90), hue: 0 },
      { x: 57, y: 270, words: plain(view.body), width: 724, height: 205 },
    );
  parts.push({ x: 85, y: 425, picture: 0x5ef });
  return paperSheet<never>(PAPER_WINDOW, parts);
}

const field = (
  x: number,
  y: number,
  label: number | string,
  entry: string,
  value: string,
  width = 740,
): CanvasPart[] => [
  typeof label === 'number'
    ? { x, y, cliloc: label, width: 160, height: 20 }
    : { x, y, text: label, hue: 0 },
  { x, y: y + 20, panel: [width, 20], art: 0x2486 },
  { x: x + 1, y: y + 20, entry, width: width - 1, value },
];
const smallField = (
  x: number,
  y: number,
  label: number,
  entry: string,
  value: string,
  at: number,
): CanvasPart[] => [
  { x, y, cliloc: label, width: 150, height: 20 },
  { x: at, y, panel: [24, 20], art: 0x2486 },
  { x: at + 1, y, entry, width: 23, value },
];
const submit = (): Part<'submit'>[] => [
  bt(40, 615, 'submit' as const, 0x601, 0x602),
  { x: 73, y: 615, cliloc: 1077787, width: 150, height: 20 }, // Submit
];

/** What a form shows in its boxes: what was typed, or what is posted, by the boxes' names. */
type Typed = Readonly<Record<string, string>>;
/** The form of an event moderator's article. */
const emForm = (view: { author: string; typed: Typed }) =>
  paperSheet<'submit'>(PAPER_WINDOW, [
    ...frame(),
    { x: 58, y: 150, cliloc: 1158027, width: 100, height: 20 }, // Author:
    { x: 105, y: 150, text: view.author, hue: 0 },
    ...field(58, 175, 1158026, 'headline', view.typed['headline'] ?? ''), // Headline:
    ...field(58, 220, 1158028, 'body1', view.typed['body1'] ?? ''), // Body Paragraph 1:
    ...field(58, 265, 1158029, 'body2', view.typed['body2'] ?? ''), // Body Paragraph 2:
    ...field(58, 310, 1158030, 'body3', view.typed['body3'] ?? ''), // Body Paragraph 3:
    ...smallField(58, 360, 1158031, 'days', view.typed['days'] ?? '', 155), // Expiry (in days):
    { x: 85, y: 425, picture: 0x5ef },
    ...submit(),
  ]);
/** The form of a city's article. */
const cityForm = (view: { city: number; author: string; typed: Typed }) =>
  paperSheet<'submit'>(PAPER_WINDOW, [
    ...frame(),
    { x: 57, y: 155, cliloc: 1158040, width: 100, height: 20 }, // City:
    { x: 110, y: 155, cliloc: view.city, width: 200, height: 20 },
    { x: 57, y: 185, cliloc: 1158027, width: 50, height: 20 }, // Author:
    { x: 110, y: 185, text: view.author, hue: 0 },
    ...field(58, 215, 1158026, 'headline', view.typed['headline'] ?? ''), // Headline:
    ...field(58, 265, 1158028, 'body', view.typed['body'] ?? ''), // Body Paragraph 1:
    ...smallField(58, 330, 1158031, 'days', view.typed['days'] ?? '', 155), // Expiry (in days):
    { x: 85, y: 425, picture: 0x5ef },
    ...submit(),
  ]);
/** The form of a guild's notice. */
const guildForm = (view: { author: string; guild: string; timeZone: string; typed: Typed }) =>
  paperSheet<'submit'>(PAPER_WINDOW, [
    ...frame(),
    { x: 58, y: 150, cliloc: 1158027, width: 100, height: 20 }, // Author:
    { x: 105, y: 150, text: view.author, hue: 0 },
    { x: 58, y: 170, cliloc: 1158055, width: 100, height: 20 }, // Guild:
    { x: 105, y: 170, text: view.guild, hue: 0 },
    ...field(58, 190, 1158026, 'headline', view.typed['headline'] ?? ''), // Headline:
    ...smallField(58, 240, 1158056, 'month', view.typed['month'] ?? '', 138), // Event Month:
    ...smallField(258, 240, 1158057, 'day', view.typed['day'] ?? '', 323), // Event Day:
    ...smallField(458, 240, 1158058, 'hour', view.typed['hour'] ?? '', 529), // Event Time:
    { x: 58, y: 265, cliloc: 1158059, width: 150, height: 20 }, // Event Timezone:
    { x: 175, y: 265, text: view.timeZone, hue: 0 },
    ...field(58, 290, 1158060, 'body', view.typed['body'] ?? ''), // Event Description:
    ...field(58, 340, 1158061, 'place', view.typed['place'] ?? ''), // Event Meeting Place:
    { x: 85, y: 425, picture: 0x5ef },
    ...submit(),
  ]);
/** The form of a greeting of the shard's own. */
const greetingForm = (view: { author: string; typed: Typed }) =>
  paperSheet<'submit'>(GREETING_WINDOW, [
    ...frame(),
    { x: 58, y: 140, cliloc: 1158027, width: 100, height: 20 }, // Author:
    { x: 105, y: 140, text: view.author, hue: 0 },
    ...field(58, 160, 1158026, 'headline', view.typed['headline'] ?? ''), // Headline:
    ...field(58, 205, 1158028, 'body1', view.typed['body1'] ?? ''),
    ...field(58, 250, 1158029, 'body2', view.typed['body2'] ?? ''),
    ...field(58, 295, 1158030, 'body3', view.typed['body3'] ?? ''),
    ...field(58, 340, 'Link:', 'link', view.typed['link'] ?? ''),
    ...field(58, 385, 'Link Text:', 'linkText', view.typed['linkText'] ?? ''),
    ...smallField(58, 440, 1158031, 'days', view.typed['days'] ?? '', 155), // Expiry (in days):
    ...submit(),
  ]);

type GreetingPress = 'first' | 'back' | 'more' | 'last' | 'spare' | 'edit' | 'new';
/** A greeting of the shard's own, as the paper shows it. */
interface CustomGreeting {
  title: string;
  body: readonly string[];
  link?: string;
  linkText?: string;
  created: number;
  expires: number;
}
/** The greeting: the shard's own or the game's, which of how many, and an administrator's buttons. */
interface GreetingView {
  greeting: CustomGreeting | { body: number };
  index: number;
  count: number;
  admin: boolean;
  /** The shard's time zone, its dates shown in: UTC if not said. */
  zone?: string;
}
function greetingWindow(view: GreetingView): Sheet<GreetingPress> {
  const parts: Part<GreetingPress>[] = frame();
  const one = view.greeting;
  const custom = 'title' in one;
  if (custom) {
    parts.push({ x: 78, y: 150, words: plain(one.title), width: 700, height: 40 });
    parts.push({
      x: 78,
      y: 190,
      words: one.body.map(plain).join('<br><br>'),
      width: 700,
      height: 290,
      scroll: true,
    });
    if (one.link)
      parts.push({
        x: 50,
        y: 490,
        words: `<a href="${plain(one.link)}">${plain(one.linkText || one.link)}</a>`,
        width: 745,
        height: 40,
      });
    parts.push(
      {
        x: 50,
        y: 550,
        cliloc: 1060658,
        width: 200,
        height: 20,
        args: `Created\t${dateOf(one.created, view.zone)}`,
      },
      {
        x: 50,
        y: 570,
        cliloc: 1060659,
        width: 200,
        height: 20,
        args: `Expires\t${dateOf(one.expires, view.zone)}`,
      },
    );
  } else parts.push({ x: 78, y: 150, cliloc: one.body, width: 700, height: 330, scroll: true });
  parts.push(
    bt(350, 570, 'first' as const, 0x605, 0x606),
    bt(380, 570, 'back' as const, 0x609, 0x60a),
    bt(430, 570, 'more' as const, 0x607, 0x608),
    bt(455, 570, 'last' as const, 0x603, 0x604),
    centered(395, 570, 35, `${view.index + 1}/${view.count}`),
    bt(525, 625, 'spare' as const, 0x5ff, 0x600),
    { x: 550, y: 625, cliloc: 1158386, width: 300, height: 20 }, // Close and do not show this version again
  );
  if (view.admin) {
    if (custom)
      parts.push(bt(40, 601, 'edit' as const, 0x603, 0x604), {
        x: 68,
        y: 601,
        text: 'Edit Greeting',
        hue: 0,
      });
    parts.push(bt(40, 623, 'new' as const, 0x603, 0x604), {
      x: 68,
      y: 623,
      text: 'New Greeting',
      hue: 0,
    });
  }
  return paperSheet(GREETING_WINDOW, parts);
}

/** A Town Cryer quest done: its picture, its title and its words, on the scroll. */
function doneWindow(view: { picture?: number; title: Message; body: Message }): Sheet<never> {
  const sheet = new Sheet<never>({
    width: 454,
    height: 540,
    frame: 0,
    kind: DONE_WINDOW,
    at: [10, 100],
  }).panel(0, 0, 454, 540, 9380);
  if (view.picture !== undefined) sheet.picture(62, 42, view.picture);
  return sheet.add(
    typeof view.title === 'number'
      ? centered(0, 392, 454, view.title)
      : { x: 0, y: 392, words: `<center>${view.title}</center>`, width: 454, height: 20 },
    message(27, 417, 390, 73, view.body, true),
  );
}

const ABOUT = 'The Town Cryer (Endless Journey)';
const sampleLines = (count: number, editable: boolean, section: Posted): PaperLine[] =>
  Array.from({ length: count }, (_, i) => ({
    title: `${sample.name(4 + (i % 5))}: ${sample.words(1).slice(0, 60)}`,
    editable,
    press: { open: section, id: i + 1 },
    posted: { section, id: i + 1 },
  }));
previews(
  'town cryer',
  {
    news: {
      draw: () =>
        paperWindow({
          section: 'news',
          page: 0,
          pages: 1,
          city: 'britain',
          lines: NEWS.slice(0, 12).map((one, i) => ({
            title: one.title,
            done: i === 1,
            press: { article: i },
          })),
        }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'article' in pressed
          ? 'an article'
          : typeof pressed === 'object' && pressed !== null && 'section' in pressed
            ? ({ news: 'news', em: 'em events', city: 'city', guild: 'guild' } as const)[
                (pressed as { section: Section }).section
              ]
            : undefined,
    },
    'em events, by staff': {
      draw: () =>
        paperWindow({
          section: 'em',
          page: 0,
          pages: 2,
          city: 'britain',
          lines: sampleLines(15, true, 'em'),
          eventsPage: true,
        }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'edit' in pressed
          ? 'em form'
          : typeof pressed === 'object' && pressed !== null && 'open' in pressed
            ? 'an event'
            : undefined,
    },
    'em events': () =>
      paperWindow({
        section: 'em',
        page: 0,
        pages: 1,
        city: 'britain',
        lines: sampleLines(3, false, 'em'),
      }),
    city: {
      draw: () =>
        paperWindow({
          section: 'city',
          page: 0,
          pages: 1,
          city: 'britain',
          cities: CITY_PAGE.map((one, i) => ({
            city: one.city as CityKey,
            art: i === 0 ? one.art[1] : one.art[0],
            tooltip: CITIES.find((c) => c.key === one.city)?.nameCliloc ?? 0,
          })),
          cityNews: CITY_PAGE[0]!.news,
          lines: sampleLines(5, true, 'city'),
        }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'open' in pressed
          ? 'a city article'
          : undefined,
    },
    guild: {
      draw: () =>
        paperWindow({
          section: 'guild',
          page: 1,
          pages: 3,
          city: 'britain',
          lines: sampleLines(20, false, 'guild'),
        }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'open' in pressed
          ? 'a guild notice'
          : undefined,
    },
    'an article': () =>
      articleWindow({
        title: NEWS[0]!.title,
        body: NEWS[0]!.body,
        ...(NEWS[0]!.image !== undefined ? { image: NEWS[0]!.image } : {}),
        learn: true,
        quest: true,
      }),
    'an event': () =>
      pieceWindow({
        section: 'em',
        title: 'The Moonglow Masquerade',
        author: 'EM Ariel',
        body: [sample.words(2), sample.words(3), sample.words(1)],
      }),
    'a city article': () =>
      pieceWindow({
        section: 'city',
        title: 'New taxes for the bridge',
        author: sample.name(6),
        body: sample.words(4),
      }),
    'a guild notice': () =>
      pieceWindow({
        section: 'guild',
        title: 'A hunt in Despise',
        by: `${sample.name(5)}, The Silver Serpent`,
        when: '11-14-2026 8pm UTC',
        place: 'The Britain bank',
        body: sample.words(3),
      }),
    'em form': () => emForm({ author: 'EM Ariel', typed: { headline: 'The Moonglow Masquerade' } }),
    'city form': () => cityForm({ city: 1011028, author: sample.name(6), typed: {} }),
    'guild form': () =>
      guildForm({
        author: sample.name(5),
        guild: 'The Silver Serpent',
        timeZone: 'UTC',
        typed: { month: '11', day: '14', hour: '20' },
      }),
  },
  {
    description: `${ABOUT}: the paper a town crier hands out, its sections, what is posted, and the forms to post.`,
    file: import.meta.url,
  },
);
previews(
  'town cryer greeting',
  {
    "the game's": () =>
      greetingWindow({ greeting: { body: GREETINGS[0]!.body }, index: 1, count: 4, admin: false }),
    "the shard's, to an administrator": () =>
      greetingWindow({
        greeting: {
          title: 'Welcome to the Endless Journey',
          body: [sample.words(3), sample.words(2)],
          link: 'https://example.com/news',
          linkText: 'Read more',
          created: Date.UTC(2026, 10, 1),
          expires: Date.UTC(2026, 10, 30),
        },
        index: 0,
        count: 4,
        admin: true,
      }),
    'the form': () => greetingForm({ author: sample.name(5), typed: {} }),
  },
  {
    description: `${ABOUT}: the greeting shown to one coming into the game near a crier.`,
    file: import.meta.url,
  },
);
previews(
  'town cryer quest done',
  {
    done: () => doneWindow({ picture: 0x655, title: 1158239, body: 1158251 }),
    "the script's words": () => doneWindow({ title: 'A Quest Done', body: sample.words(3) }),
  },
  { description: `${ABOUT}: a quest of the paper's done.`, file: import.meta.url },
);

/**
 * When a guild event is, by the month, day and hour typed: this month's or
 * next month's (in next year for December's next), at that hour of the
 * shard's time zone, and gone at the midnight that ends its day there. In
 * milliseconds. Nothing for a date that is not one, another month, or one
 * already past.
 */
export function eventTime(
  month: string,
  day: string,
  hour: string,
  now: number,
  zone = 'UTC',
): { event: number; expires: number } | undefined {
  const [m, d, h] = [month, day, hour].map((one) => Number(one.trim()));
  if (![m, d, h].every((n) => Number.isInteger(n))) return undefined;
  if (m! < 1 || m! > 12 || h! < 0 || h! > 23 || d! < 1) return undefined;
  const today = partsOf(now / 1000, zone);
  const next = (today.month % 12) + 1;
  if (m !== today.month && m !== next) return undefined;
  const year = today.year + (m === next && next === 1 ? 1 : 0);
  // No such day of the month (the 31st of November): not a date.
  if (d! > new Date(Date.UTC(year, m!, 0)).getUTCDate()) return undefined;
  const when = momentOf(zone, year, m!, d!, h!) * 1000;
  if (when <= now) return undefined;
  return { event: when, expires: momentOf(zone, year, m!, d! + 1) * 1000 };
}

export interface TownCryerStaff extends TownCryer {
  status(): Record<string, unknown>;
  staff(action: string, body: Record<string, unknown>): string | { error: string };
}

export default system(
  'town-cryer',
  ({ engine, shard, store, provide, use, settings, every, after, onLogin, onLogout, command }) => {
    const mine = settings({
      eventsPage: {
        label: "The EM Events section's Learn More page",
        help: "The page the EM Events section's Learn More button opens in a player's browser: the game's live events page, or a shard's own. Empty for none.",
        type: 'text',
        default: 'https://uo.com/live-events/',
        maxLength: 255,
      },
    });
    const now = (): number => Date.now();
    /** The shard's time zone, as the guild events are written and shown in: UTC's without the calendar. */
    const zone = (): string => scheduleOf(engine)?.timeZone() ?? 'UTC';
    /** A moment's parts (in milliseconds) by the shard's clock. */
    const partsAt = (ms: number) => partsOf(ms / 1000, zone());
    const ml = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const loyalty = (): CityLoyalty | undefined => use<CityLoyalty>('city-loyalty');
    const guilds = (): Guilds | undefined => use<Guilds>('guilds');
    const announce = (type: string, data: Record<string, unknown>): void =>
      engine.announce(`town-cryer.${type}`, data);
    const nextId = (): number => {
      const id = store.get<number>('next') ?? 1;
      store.set('next', id + 1);
      return id;
    };
    const cityName = (city: CityKey): string =>
      CITIES.find((one) => one.key === city)?.name ?? city;
    const cityCliloc = (city: CityKey): number =>
      CITIES.find((one) => one.key === city)?.nameCliloc ?? 0;

    // ---- what is kept, without what has run out -----------------------------------------------

    const live = <T extends { expires: number }>(key: string): T[] =>
      (store.get<T[]>(key) ?? []).filter((one) => one.expires > now());
    const emEntries = (): EmEntry[] => live<EmEntry>('em');
    const cityEntries = (city?: CityKey): CityEntry[] =>
      live<CityEntry>('city').filter((one) => city === undefined || one.city === city);
    const guildEntries = (): GuildEntry[] =>
      live<GuildEntry>('guild').sort((a, b) => a.event - b.event || a.id - b.id);
    const greetings = (): Greeting[] =>
      live<Greeting>('greetings').sort((a, b) => b.created - a.created);
    const barred = (): Record<string, Barred> => store.get<Record<string, Barred>>('barred') ?? {};

    /** Takes away what has run out, telling of each. */
    function sweep(): void {
      for (const [key, section] of [
        ['em', 'em'],
        ['city', 'city'],
        ['guild', 'guild'],
        ['greetings', 'greeting'],
      ] as const) {
        const all = store.get<{ id: number; expires: number; title: string }[]>(key) ?? [];
        const gone = all.filter((one) => one.expires <= now());
        if (gone.length === 0) continue;
        store.set(
          key,
          all.filter((one) => one.expires > now()),
        );
        for (const one of gone)
          announce('removed', { section, id: one.id, title: one.title, why: 'expired' });
      }
    }
    every(300, sweep);

    // ---- who may do what ----------------------------------------------------------------------

    const isStaff = (who: Being): boolean => who.staffRank >= 1;
    // The greeting every player sees on logging in is the shard's: staff whose level may change its settings.
    const isAdmin = (who: Being): boolean => who.may('change:settings');
    const governs = (who: Being, city: CityKey): boolean =>
      loyalty()?.governorOf(city) === who.serial;
    /** The city someone governs, if any. */
    const governed = (who: Being): CityKey | undefined =>
      CITIES.map((one) => one.key).find((city) => governs(who, city));
    /** Someone's guild with their rank in it (4 its leader, 3 a warlord) and its size. */
    function guildOf(
      who: Being,
    ):
      | { id: string; name: string; abbreviation: string; rank: number; members: number }
      | undefined {
      const g = guilds()?.guildOf(who);
      if (!g) return undefined;
      const details = guilds()?.details(g.id);
      const member = use<{
        memberOf?(serial: number): { id: string; rank: number } | undefined;
      }>('guilds')?.memberOf?.(who.serial);
      const rank =
        member && member.id === g.id ? member.rank : details?.leader === who.serial ? 4 : 0;
      return { ...g, rank, members: details?.members.length ?? 0 };
    }
    /** Why someone may not write their guild's notice, as the client's words; nothing if they may. */
    function guildProblem(who: Being): number | undefined {
      const g = guildOf(who);
      if (!g || g.rank < 3 || (!isStaff(who) && g.members < LIMITS.guildMembers)) return 1158025; // Only Guild Leaders and Warlords of guilds with at least 20 members may post in the Town Cryer.
      if (barred()[g.id]) return 1158025;
      return undefined;
    }
    const mayEditGuild = (who: Being, entry: GuildEntry): boolean => {
      if (isStaff(who)) return true;
      const g = guildOf(who);
      return g !== undefined && g.id === entry.guild && g.rank >= 3 && !barred()[g.id];
    };
    const mayEditCity = (who: Being, entry: CityEntry): boolean =>
      isStaff(who) || governs(who, entry.city);

    // ---- the paper -----------------------------------------------------------------------------

    interface View {
      section: Section;
      page: number;
      city: CityKey;
      crier?: Being;
    }
    const lastCity = new Map<number, CityKey>();
    onLogout((who) => void lastCity.delete(who.serial));
    const articles = (): readonly NewsArticle[] => NEWS;

    function open(who: Being, crier?: Being, section: Section = 'news'): void {
      if (!who.isPlayer) return;
      const city = lastCity.get(who.serial) ?? loyalty()?.citizenOf(who) ?? 'britain';
      show(who, { section, page: 0, city, ...(crier ? { crier } : {}) });
    }

    function show(who: Being, view: View): void {
      const editable = (posted: Posted, can: boolean, id: number, title: string): PaperLine => ({
        title,
        editable: can,
        press: { open: posted, id },
        posted: { section: posted, id },
      });
      let lines: PaperLine[] = [];
      let pages = 1;
      const more: Partial<PaperView> = {};
      if (view.section === 'news') {
        const list = articles();
        pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
        lines = list.slice(view.page * PER_PAGE, (view.page + 1) * PER_PAGE).map((article, i) => ({
          title: article.title,
          done: article.quest !== undefined && ml()?.done(who, article.quest) === true,
          press: { article: view.page * PER_PAGE + i },
        }));
      } else if (view.section === 'em') {
        const list = emEntries();
        pages = Math.max(1, Math.ceil(list.length / EM_PER_PAGE));
        lines = list
          .slice(view.page * EM_PER_PAGE, (view.page + 1) * EM_PER_PAGE)
          .map((entry) => editable('em', isStaff(who), entry.id, entry.title));
        more.eventsPage = mine.eventsPage.trim() !== '';
      } else if (view.section === 'city') {
        more.cities = CITY_PAGE.map((one) => ({
          city: one.city as CityKey,
          art: view.city === one.city ? one.art[1] : one.art[0],
          tooltip: cityCliloc(one.city as CityKey),
        }));
        const page = CITY_PAGE.find((one) => one.city === view.city);
        if (page) more.cityNews = page.news;
        lines = cityEntries(view.city)
          .slice(0, LIMITS.cityEntries)
          .map((entry) => editable('city', mayEditCity(who, entry), entry.id, entry.title));
      } else {
        const list = guildEntries();
        pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
        lines = list
          .slice(view.page * PER_PAGE, (view.page + 1) * PER_PAGE)
          .map((entry) => editable('guild', mayEditGuild(who, entry), entry.id, fullTitle(entry)));
      }
      // The City section is one page: no pages are turned there.
      const shown = view.section === 'city' ? 0 : pages;
      paperWindow({
        section: view.section,
        page: view.page,
        pages: shown,
        city: view.city,
        lines,
        ...more,
      }).showThen(who, (answer) => answered(who, view, pages, answer?.pressed));
    }

    const fullTitle = (entry: GuildEntry): string => {
      const d = partsAt(entry.event);
      return `${d.month}-${d.day} [${entry.abbreviation}] ${entry.title}`;
    };

    function answered(
      who: Being,
      view: View,
      pages: number,
      pressed: PaperPress | undefined,
    ): void {
      if (pressed === undefined) return;
      const again = (change: Partial<View>): void => show(who, { ...view, ...change });
      if (pressed === 'events') {
        if (mine.eventsPage.trim()) who.openBrowser(mine.eventsPage.trim());
        return again({});
      }
      if ('section' in pressed) return again({ section: pressed.section, page: 0 });
      if ('turn' in pressed) {
        const to = {
          first: 0,
          back: Math.max(0, view.page - 1),
          more: Math.min(pages - 1, view.page + 1),
          last: pages - 1,
        }[pressed.turn];
        return again({ page: to });
      }
      if ('city' in pressed) {
        lastCity.set(who.serial, pressed.city);
        return again({ city: pressed.city });
      }
      if ('article' in pressed) {
        const article = articles()[pressed.article];
        return article ? showArticle(who, view, article) : again({});
      }
      if ('open' in pressed) {
        if (pressed.open === 'em') {
          const entry = emEntries().find((one) => one.id === pressed.id);
          return entry ? showEm(who, view, entry) : again({});
        }
        if (pressed.open === 'city') {
          const entry = cityEntries().find((one) => one.id === pressed.id);
          return entry ? showCity(who, view, entry) : again({});
        }
        const entry = guildEntries().find((one) => one.id === pressed.id);
        return entry ? showGuild(who, view, entry) : again({});
      }
      if ('edit' in pressed) {
        const id = pressed.id;
        if (pressed.edit === 'em') {
          const entry = emEntries().find((one) => one.id === id);
          if (entry && isStaff(who)) return writeEm(who, view, entry);
        } else if (pressed.edit === 'city') {
          const entry = cityEntries().find((one) => one.id === id);
          if (entry && mayEditCity(who, entry)) return writeCity(who, view, entry.city, entry);
        } else {
          const entry = guildEntries().find((one) => one.id === id);
          if (entry && mayEditGuild(who, entry)) return writeGuild(who, view, entry);
        }
        return again({});
      }
      const id = pressed.id;
      if (pressed.remove === 'em' && isStaff(who)) remove('em', id, who.name);
      else if (pressed.remove === 'city') {
        const entry = cityEntries().find((one) => one.id === id);
        if (entry && mayEditCity(who, entry)) remove('city', id, who.name);
      } else if (pressed.remove === 'guild') {
        const entry = guildEntries().find((one) => one.id === id);
        if (entry && mayEditGuild(who, entry)) remove('guild', id, who.name);
      }
      return again({});
    }

    // ---- reading one -----------------------------------------------------------------------------

    /** A window of one piece, which goes back to its section when closed (or its own buttons, if it says). */
    function piece<T>(
      who: Being,
      view: View,
      sheet: Sheet<T>,
      buttons?: (pressed: T) => boolean,
    ): void {
      sheet.showThen(who, (answer) => {
        if (answer && buttons?.(answer.pressed)) return;
        show(who, view);
      });
    }

    function showArticle(who: Being, view: View, article: NewsArticle): void {
      const quest =
        article.quest !== undefined && ML_QUESTS.has(article.quest) ? article.quest : undefined;
      const sheet = articleWindow({
        title: article.title,
        body: article.body,
        ...(article.image !== undefined ? { image: article.image } : {}),
        learn: article.url !== undefined && article.url !== '',
        quest: quest !== undefined,
      });
      piece(who, view, sheet, (pressed) => {
        if (pressed === 'learn' && article.url) {
          who.openBrowser(article.url);
          showArticle(who, view, article);
          return true;
        }
        if (pressed === 'quest' && quest) {
          offerQuest(who, view.crier, quest);
          return true;
        }
        return false;
      });
    }

    /** An article's Quest button: its quest offered as from the crier, unless one holds it already. */
    function offerQuest(who: Being, crier: Being | undefined, quest: string): void {
      const quests = ml();
      if (!quests) return;
      if (quests.holds(who, quest) || !quests.offer(who, quest, crier))
        who.tellCliloc(NOTHING_FOR_YOU, crier);
    }

    function showEm(who: Being, view: View, entry: EmEntry): void {
      piece(
        who,
        view,
        pieceWindow({ section: 'em', title: entry.title, author: entry.author, body: entry.body }),
      );
    }

    function showCity(who: Being, view: View, entry: CityEntry): void {
      piece(
        who,
        view,
        pieceWindow({
          section: 'city',
          title: entry.title,
          author: entry.author,
          body: entry.body,
        }),
      );
    }

    function showGuild(who: Being, view: View, entry: GuildEntry): void {
      const when = partsAt(entry.event);
      piece(
        who,
        view,
        pieceWindow({
          section: 'guild',
          title: entry.title,
          by: `${entry.author}, ${entry.guildName}`,
          when: `${when.month}-${when.day}-${when.year} ${hourOf(when.hour)} ${zone()}`,
          place: entry.place,
          body: entry.body,
        }),
      );
    }

    // ---- writing one -----------------------------------------------------------------------------

    /** A form: what was typed comes back with Submit; closed, back to the section. */
    function form(
      who: Being,
      view: View,
      sheet: Sheet<'submit'>,
      submitted: (text: Readonly<Record<string, string>>) => void,
    ): void {
      sheet.showThen(who, (answer) => {
        if (answer?.pressed === 'submit') return submitted(answer.text);
        show(who, view);
      });
    }
    const days = (
      text: string | undefined,
      [least, most]: readonly [number, number],
    ): number | undefined => {
      const n = Number((text ?? '').trim());
      return Number.isInteger(n) && n >= least && n <= most ? n : undefined;
    };

    function writeEm(
      who: Being,
      view: View,
      entry?: EmEntry,
      typed?: Readonly<Record<string, string>>,
    ): void {
      const value = (key: string, was: string): string => typed?.[key] ?? was;
      form(
        who,
        { ...view, section: 'em' },
        emForm({
          author: entry?.author ?? `EM ${who.name}`,
          typed: {
            headline: value('headline', entry?.title ?? ''),
            body1: value('body1', entry?.body[0] ?? ''),
            body2: value('body2', entry?.body[1] ?? ''),
            body3: value('body3', entry?.body[2] ?? ''),
            days: value('days', ''),
          },
        }),
        (text) => {
          const said = postEm(who, {
            title: text['headline'] ?? '',
            body: [text['body1'] ?? '', text['body2'] ?? '', text['body3'] ?? ''],
            days: text['days'] ?? '',
            ...(entry ? { id: entry.id } : {}),
          });
          if (typeof said === 'number') {
            who.tellCliloc(said);
            return writeEm(who, view, entry, text);
          }
          who.tellCliloc(1158039); // Your entry has been submitted.
          show(who, { ...view, section: 'em', page: 0 });
        },
      );
    }

    /** Posts or changes an event moderator's article: the client's words of why not, or the article. */
    function postEm(
      who: Being | { name: string; serial: number },
      input: { title: string; body: readonly string[]; days: string; id?: number },
    ): number | EmEntry {
      const title = clip(input.title, MOST_HEADLINE);
      const body = input.body.map((one) => clip(one, MOST_PARAGRAPH)).filter(Boolean);
      const lasting = days(input.days, LIMITS.emDays);
      const list = emEntries();
      const was = input.id === undefined ? undefined : list.find((one) => one.id === input.id);
      if (input.id !== undefined && !was) return 1158032;
      if (lasting === undefined) return 1158033; // The expiry can be between 1 and 30 days. Please check your entry and try again.
      if (!title || body.length === 0) return 1158032; // You have made an illegal entry.  Check your entries and try again.
      if (!was && list.length >= LIMITS.emEntries) return 1158038; // You have reached the maximum entry count.  Please remove some and try again.
      const entry: EmEntry = {
        id: was?.id ?? nextId(),
        title,
        body,
        author: was?.author ?? `EM ${who.name}`,
        authorSerial: was?.authorSerial ?? who.serial,
        created: was?.created ?? now(),
        expires: now() + lasting * DAY,
      };
      store.set('em', [...list.filter((one) => one.id !== entry.id), entry]);
      announce(was ? 'changed' : 'posted', { section: 'em', id: entry.id, title, by: who.name });
      return entry;
    }

    function writeCity(
      who: Being,
      view: View,
      city: CityKey,
      entry?: CityEntry,
      typed?: Readonly<Record<string, string>>,
    ): void {
      const value = (key: string, was: string): string => typed?.[key] ?? was;
      form(
        who,
        { ...view, section: 'city', city },
        cityForm({
          city: cityCliloc(city),
          author: entry?.author ?? who.name,
          typed: {
            headline: value('headline', entry?.title ?? ''),
            body: value('body', entry?.body ?? ''),
            days: value('days', ''),
          },
        }),
        (text) => {
          const said = postCity(who, city, {
            title: text['headline'] ?? '',
            body: text['body'] ?? '',
            days: text['days'] ?? '',
            ...(entry ? { id: entry.id } : {}),
          });
          if (typeof said === 'number') {
            who.tellCliloc(said);
            return writeCity(who, view, city, entry, text);
          }
          who.tellCliloc(1158039); // Your entry has been submitted.
          show(who, { ...view, section: 'city', city, page: 0 });
        },
      );
    }

    /** Posts or changes a city's article, by its governor (or staff): why not, or the article. Nothing is changed until all of it is right. */
    function postCity(
      who: Being,
      city: CityKey,
      input: { title: string; body: string; days: string; id?: number },
    ): number | CityEntry {
      const list = cityEntries(city);
      const was = input.id === undefined ? undefined : list.find((one) => one.id === input.id);
      if (input.id !== undefined && (!was || !mayEditCity(who, was))) return 1158032;
      if (!was && !governs(who, city) && !isStaff(who)) return 1158032;
      const title = clip(input.title, MOST_HEADLINE);
      const body = clip(input.body, MOST_PARAGRAPH);
      const lasting = days(input.days, LIMITS.cityDays);
      if (lasting === undefined) return 1158042; // The expiry can be between 1 and 14 days. Please check your entry and try again.
      if (!title || !body) return 1158032; // You have made an illegal entry.  Check your entries and try again.
      if (!was && list.length >= LIMITS.cityEntries) return 1158038; // You have reached the maximum entry count.  Please remove some and try again.
      const entry: CityEntry = {
        id: was?.id ?? nextId(),
        city,
        title,
        body,
        author: was?.author ?? who.name,
        authorSerial: was?.authorSerial ?? who.serial,
        created: was?.created ?? now(),
        expires: now() + lasting * DAY,
      };
      store.set('city', [...live<CityEntry>('city').filter((one) => one.id !== entry.id), entry]);
      announce(was ? 'changed' : 'posted', {
        section: 'city',
        id: entry.id,
        city,
        title,
        by: who.name,
      });
      return entry;
    }

    function writeGuild(
      who: Being,
      view: View,
      entry?: GuildEntry,
      typed?: Readonly<Record<string, string>>,
    ): void {
      const value = (key: string, was: string): string => typed?.[key] ?? was;
      const when = entry ? partsAt(entry.event) : undefined;
      const g = guildOf(who);
      form(
        who,
        { ...view, section: 'guild' },
        guildForm({
          author: entry?.author ?? who.name,
          guild: entry?.guildName ?? g?.name ?? 'Unknown',
          timeZone: zone(),
          typed: {
            headline: value('headline', entry?.title ?? ''),
            month: value('month', when ? String(when.month) : ''),
            day: value('day', when ? String(when.day) : ''),
            hour: value('hour', when ? String(when.hour) : ''),
            body: value('body', entry?.body ?? ''),
            place: value('place', entry?.place ?? ''),
          },
        }),
        (text) => {
          const said = postGuild(who, {
            title: text['headline'] ?? '',
            month: text['month'] ?? '',
            day: text['day'] ?? '',
            hour: text['hour'] ?? '',
            body: text['body'] ?? '',
            place: text['place'] ?? '',
            ...(entry ? { id: entry.id } : {}),
          });
          if (typeof said === 'number') {
            who.tellCliloc(said);
            return writeGuild(who, view, entry, text);
          }
          who.tellCliloc(1158039); // Your entry has been submitted.
          show(who, { ...view, section: 'guild', page: 0 });
        },
      );
    }

    /** Posts or changes a guild's notice, by its leader or a warlord (or staff): why not, or the notice. */
    function postGuild(
      who: Being,
      input: {
        title: string;
        month: string;
        day: string;
        hour: string;
        body: string;
        place: string;
        id?: number;
      },
    ): number | GuildEntry {
      const list = guildEntries();
      const was = input.id === undefined ? undefined : list.find((one) => one.id === input.id);
      if (input.id !== undefined && (!was || !mayEditGuild(who, was))) return 1158032;
      const g = guildOf(who);
      if (!was) {
        const problem = guildProblem(who);
        if (problem !== undefined) return problem;
        if (list.some((one) => one.guild === g!.id) || list.length >= LIMITS.guildEntries)
          return 1158038; // You have reached the maximum entry count.  Please remove some and try again.
      }
      const title = clip(input.title, MOST_HEADLINE);
      const body = clip(input.body, MOST_PARAGRAPH);
      const place = clip(input.place, MOST_HEADLINE);
      if (
        !title ||
        !body ||
        !place ||
        ![input.month, input.day, input.hour].every((one) => one.trim())
      )
        return 1158062; // All fields must be populated.  Please check your entries and try again.
      const when = eventTime(input.month, input.day, input.hour, now(), zone());
      if (!when) return 1158032; // You have made an illegal entry.  Check your entries and try again.
      const entry: GuildEntry = {
        id: was?.id ?? nextId(),
        guild: was?.guild ?? g!.id,
        guildName: was?.guildName ?? g!.name,
        abbreviation: was?.abbreviation ?? g!.abbreviation,
        title,
        body,
        place,
        author: was?.author ?? who.name,
        authorSerial: was?.authorSerial ?? who.serial,
        created: was?.created ?? now(),
        ...when,
      };
      store.set('guild', [
        ...live<GuildEntry>('guild').filter((one) => one.id !== entry.id),
        entry,
      ]);
      announce(was ? 'changed' : 'posted', {
        section: 'guild',
        id: entry.id,
        guild: entry.guildName,
        title,
        event: new Date(entry.event).toISOString(),
        by: who.name,
      });
      return entry;
    }

    const STORE_OF = { em: 'em', city: 'city', guild: 'guild', greeting: 'greetings' } as const;
    /** Takes something posted away: true if there was such a thing. */
    function remove(section: keyof typeof STORE_OF, id: number, by: string): boolean {
      const key = STORE_OF[section];
      const all = live<{ id: number; expires: number; title: string }>(key);
      const one = all.find((entry) => entry.id === id);
      if (!one) return false;
      store.set(
        key,
        all.filter((entry) => entry.id !== id),
      );
      announce('removed', { section, id, title: one.title, why: 'removed', by });
      return true;
    }

    // ---- the greeting -----------------------------------------------------------------------------

    /** The greetings in the order shown: the shard's own, newest first, then the game's. */
    const allGreetings = (): ({ custom: Greeting } | { game: (typeof GREETINGS)[number] })[] => {
      // While the Artisan Festival runs, its own words greet first after the shard's (game/features/artisan-festival/index.ts).
      const festival = use<{ greeting(): number | undefined }>('artisan-festival')?.greeting();
      return [
        ...greetings().map((custom) => ({ custom })),
        ...(festival !== undefined
          ? [{ game: { key: 'artisan festival', body: festival, publish: 103 } }]
          : []),
        ...GREETINGS.map((game) => ({ game })),
      ];
    };
    /**
     * The greeting's version, which a player may be spared until it moves on: on with each greeting the shard
     * writes, and with each of the game's never shown before (a publish's, the Artisan Festival's while it runs).
     * One running out or taken away moves nothing.
     */
    /** Where the version stands; until it was kept, the newest of the shard's own greetings, as it once was. */
    const versionAt = (): number =>
      store.get<number>('greetingVersion') ??
      Math.max(0, ...(store.get<Greeting[]>('greetings') ?? []).map((one) => one.id));
    function version(): number {
      if (store.get<number>('greetingVersion') === undefined)
        store.set('greetingVersion', versionAt());
      const known = store.get<string[]>('greetingKeys') ?? [];
      const now = allGreetings().flatMap((one) =>
        'game' in one ? [`${one.game.key}:${one.game.body}`] : [],
      );
      const fresh = now.filter((key) => !known.includes(key));
      const at = versionAt();
      if (fresh.length === 0) return at;
      store.set('greetingKeys', [...known, ...fresh]);
      // The first look of all only learns the game's greetings: nobody has been spared anything yet.
      if (known.length === 0) return at;
      store.set('greetingVersion', at + 1);
      return at + 1;
    }
    const versionOn = (): void => {
      version();
      store.set('greetingVersion', versionAt() + 1);
    };
    const spared = (): Record<string, number> => store.get<Record<string, number>>('spared') ?? {};

    function greet(who: Being, crier?: Being, page = 0): void {
      const list = allGreetings();
      const index = Math.min(Math.max(0, page), list.length - 1);
      const one = list[index]!;
      greetingWindow({
        greeting: 'custom' in one ? one.custom : { body: one.game.body },
        index,
        count: list.length,
        admin: isAdmin(who),
        zone: zone(),
      }).showThen(who, (answer) => {
        if (!answer) return;
        switch (answer.pressed) {
          case 'first':
            return greet(who, crier, 0);
          case 'back':
            return greet(who, crier, index - 1);
          case 'more':
            return greet(who, crier, index + 1);
          case 'last':
            return greet(who, crier, list.length - 1);
          case 'spare':
            return store.set('spared', { ...spared(), [String(who.serial)]: version() });
          case 'edit':
            if (isAdmin(who) && 'custom' in one) return writeGreeting(who, one.custom);
            return;
          case 'new':
            if (isAdmin(who)) return writeGreeting(who);
        }
      });
    }

    function writeGreeting(
      who: Being,
      entry?: Greeting,
      typed?: Readonly<Record<string, string>>,
    ): void {
      const value = (key: string, was: string): string => typed?.[key] ?? was;
      const sheet = greetingForm({
        author: entry?.author ?? who.name,
        typed: {
          headline: value('headline', entry?.title ?? ''),
          body1: value('body1', entry?.body[0] ?? ''),
          body2: value('body2', entry?.body[1] ?? ''),
          body3: value('body3', entry?.body[2] ?? ''),
          link: value('link', entry?.link ?? ''),
          linkText: value('linkText', entry?.linkText ?? ''),
          days: value('days', ''),
        },
      });
      sheet.showThen(who, (answer) => {
        if (answer?.pressed !== 'submit' || !isAdmin(who)) return;
        const said = postGreeting(who, {
          title: answer.text['headline'] ?? '',
          body: [
            answer.text['body1'] ?? '',
            answer.text['body2'] ?? '',
            answer.text['body3'] ?? '',
          ],
          link: answer.text['link'] ?? '',
          linkText: answer.text['linkText'] ?? '',
          days: answer.text['days'] ?? '',
          ...(entry ? { id: entry.id } : {}),
        });
        if (typeof said === 'number') {
          who.tellCliloc(said);
          return writeGreeting(who, entry, answer.text);
        }
        who.tellCliloc(1158039); // Your entry has been submitted.
      });
    }

    /** Writes or changes a greeting of the shard's own. A change may leave its days empty to keep them. */
    function postGreeting(
      who: Being | { name: string; serial: number },
      input: {
        title: string;
        body: readonly string[];
        link?: string;
        linkText?: string;
        days: string;
        id?: number;
      },
    ): number | Greeting {
      const list = live<Greeting>('greetings');
      const was = input.id === undefined ? undefined : list.find((one) => one.id === input.id);
      if (input.id !== undefined && !was) return 1158032;
      const title = clip(input.title, MOST_HEADLINE);
      const body = input.body.map((one) => clip(one, MOST_PARAGRAPH)).filter(Boolean);
      const lasting = days(input.days, LIMITS.greetingDays);
      if (lasting === undefined && !(was && !input.days.trim())) return 1158033; // The expiry can be between 1 and 30 days. Please check your entry and try again.
      if (!title || body.length === 0) return 1158032; // You have made an illegal entry.  Check your entries and try again.
      const link = clip(input.link, 255);
      if (link && !/^https?:\/\/\S+$/.test(link)) return 1158032;
      const entry: Greeting = {
        id: was?.id ?? nextId(),
        title,
        body,
        ...(link ? { link } : {}),
        ...(link && clip(input.linkText, MOST_HEADLINE)
          ? { linkText: clip(input.linkText, MOST_HEADLINE) }
          : {}),
        author: was?.author ?? who.name,
        created: was?.created ?? now(),
        expires: lasting === undefined ? was!.expires : now() + lasting * DAY,
      };
      store.set('greetings', [...list.filter((one) => one.id !== entry.id), entry]);
      // A new greeting is shown again to those who had been spared the old.
      if (!was) versionOn();
      announce(was ? 'changed' : 'posted', {
        section: 'greeting',
        id: entry.id,
        title,
        by: who.name,
      });
      return entry;
    }

    onLogin((player) => {
      after(1, () => {
        const who = shard.being(player.serial);
        if (!who || !who.isPlayer || who.dead) return;
        if (spared()[String(who.serial)] === version()) return;
        const crier = engine
          .beingsNear(who, LIMITS.greetRange)
          .find((one) => !one.isPlayer && (one as { kind?: string }).kind === 'towncrier');
        if (greetings().length > 0 || crier) greet(who, crier);
      });
    });

    // ---- a quest done ----------------------------------------------------------------------------

    function articleOf(quest: string): NewsArticle | undefined {
      const direct = NEWS.find((one) => one.quest === quest);
      if (direct) return direct;
      // A quest of a chain one of the articles begins.
      for (const article of NEWS) {
        if (!article.quest) continue;
        const def = ML_QUESTS.get(article.quest);
        if (def?.chain && ML_QUESTS.get(quest)?.chain === def.chain) return article;
      }
      return undefined;
    }

    function showComplete(who: Being, title: Message, body: Message, image: number | string): void {
      const picture = typeof image === 'number' ? image : articleOf(image)?.image;
      void doneWindow({ ...(picture !== undefined ? { picture } : {}), title, body }).show(who);
    }

    // ---- the criers' menu -------------------------------------------------------------------------

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (!viewer.isPlayer || viewer.dead || (target as { kind?: string }).kind !== 'towncrier')
        return [];
      const view = (section: Section, city?: CityKey): View => ({
        section,
        page: 0,
        city: city ?? lastCity.get(viewer.serial) ?? loyalty()?.citizenOf(viewer) ?? 'britain',
        crier: target,
      });
      const entries: { cliloc: number; range: number; enabled?: boolean; run: () => void }[] = [];
      if (isAdmin(viewer))
        entries.push({ cliloc: MENU.greeting, range: 3, run: () => greet(viewer, target) });
      if (isStaff(viewer))
        entries.push({
          cliloc: MENU.em,
          range: 3,
          enabled: emEntries().length < LIMITS.emEntries,
          run: () =>
            emEntries().length < LIMITS.emEntries
              ? writeEm(viewer, view('em'))
              : viewer.tellCliloc(1158038),
        });
      const city = governed(viewer);
      if (city)
        entries.push({
          cliloc: MENU.city,
          range: 3,
          run: () =>
            cityEntries(city).length < LIMITS.cityEntries
              ? writeCity(viewer, view('city', city), city)
              : viewer.tellCliloc(1158038),
        });
      const g = guildOf(viewer);
      if (g && guildProblem(viewer) === undefined) {
        const full = (): boolean =>
          guildEntries().some((one) => one.guild === g.id) ||
          guildEntries().length >= LIMITS.guildEntries;
        entries.push({
          cliloc: MENU.guild,
          range: 3,
          enabled: !full(),
          run: () => (full() ? viewer.tellCliloc(1158038) : writeGuild(viewer, view('guild'))),
        });
      }
      return entries;
    }

    // ---- where the criers stand -------------------------------------------------------------------

    type Point = ReturnType<typeof engine.spawnPoints>[number];
    const point = (n: number, name: string, map: number, x: number, y: number, z: number): Point =>
      ({
        id: `town-cryer:${n}`,
        name: `Town Crier: ${name}`,
        file: 'town-cryer',
        map,
        x,
        y,
        z,
        range: 0,
        max: 1,
        minDelay: 300,
        maxDelay: 600,
        entries: [{ kind: 'towncrier', max: 1 }],
        since: 'ej',
      }) as Point;
    /** The criers' spots, beside each bank's banker, in each starting inn and by the Eodon moongate (see above). */
    const SPOTS: readonly (readonly [
      name: string,
      map: number,
      x: number,
      y: number,
      z: number,
    ])[] = [
      ...(
        [
          ['Moonglow bank', 4469, 1156, 0],
          ["Buccaneer's Den bank", 2729, 2192, 0],
          ['Vesper bank', 2879, 682, 0],
          ['First Bank of Britain', 1431, 1685, 0],
          ['Britain east bank', 1648, 1606, 20],
          ['Papua bank', 5667, 3130, 14],
          ['Delucia bank', 5273, 3975, 37],
          ["Serpent's Hold bank", 2878, 3470, 15],
          ["Nujel'm bank", 3762, 1315, 0],
          ['Cove bank', 2226, 1197, 0],
          ['Jhelom bank', 1315, 3771, 0],
          ['Skara Brae bank', 584, 2144, 0],
          ['Minoc bank', 2501, 552, 0],
          ['Trinsic bank', 1811, 2825, 0],
          ['Yew bank', 650, 818, 0],
          ['Trinsic north bank', 1896, 2682, 10],
          ['Wind bank', 5345, 75, 25],
          ['Magincia bank', 3784, 2240, 20],
        ] as const
      ).map(([name, x, y, z]) => [`${name} (Felucca)`, 0, x, y, z] as const),
      ...(
        [
          ['Moonglow bank', 4469, 1156, 0],
          ["Buccaneer's Den bank", 2729, 2192, 0],
          ['Vesper bank', 2879, 682, 0],
          ['First Bank of Britain', 1430, 1686, 0],
          ['Britain east bank', 1648, 1606, 20],
          ['Papua bank', 5667, 3130, 14],
          ['Delucia bank', 5273, 3975, 37],
          ["Serpent's Hold bank", 2878, 3470, 15],
          ["Nujel'm bank", 3762, 1315, 0],
          ['Cove bank', 2226, 1197, 0],
          ['Jhelom bank', 1315, 3771, 0],
          ['Skara Brae bank', 585, 2144, 0],
          ['Minoc bank', 2501, 552, 0],
          ['Trinsic bank', 1811, 2825, 0],
          ['Yew bank', 650, 818, 0],
          ['Trinsic north bank', 1896, 2682, 10],
          ['Wind bank', 5345, 75, 25],
          ['Magincia bank', 3784, 2245, 20],
          ['New Haven bank', 3484, 2570, 20],
          ['Britain Commons', 1458, 1704, 5],
          ['Empath Abbey', 631, 857, 0],
          ['The Barnacle', 2474, 411, 15],
          ['Sweet Dreams Inn', 1494, 1627, 12],
          ['The Scholars Inn', 4406, 1168, 0],
          ["The Traveler's Inn", 1843, 2743, 0],
          ['The Great Horns Tavern', 3732, 2220, 20],
          ['The Mercenary Inn', 1372, 3824, 0],
          ["The Falconer's Inn", 616, 2232, 0],
          ['The Ironwood Inn', 2769, 976, 0],
        ] as const
      ).map(([name, x, y, z]) => [`${name} (Trammel)`, 1, x, y, z] as const),
      ['Ilshenar bank', 2, 1608, 554, -19],
      ['Luna bank', 3, 987, 517, -50],
      ['Umbra bank', 3, 2046, 1341, -85],
      ['Zento bank', 4, 727, 1249, 25],
      ['Royal City Inn', 5, 736, 3484, -19],
      ['Eodon moongate', 5, 717, 1861, 40],
    ];
    const spawnPoints = (): readonly Point[] =>
      SPOTS.map(([name, map, x, y, z], i) => point(i + 1, name, map, x, y, z));
    /** A wandering crier of the towns' spawns ends with the era. */
    function revise(p: Point): readonly Point[] | undefined {
      if (!p.entries.some((entry) => entry.kind.toLowerCase().replaceAll(' ', '') === 'towncrier'))
        return undefined;
      const rest = p.entries.filter(
        (entry) => entry.kind.toLowerCase().replaceAll(' ', '') !== 'towncrier',
      );
      return [
        { ...p, entries: p.entries.filter((entry) => !rest.includes(entry)), until: 'ej' } as Point,
        ...(rest.length > 0 ? [{ ...p, id: `${p.id}:rest`, entries: rest } as Point] : []),
      ];
    }

    // ---- staff ------------------------------------------------------------------------------------

    function status(): Record<string, unknown> {
      const iso = (ms: number): string => new Date(ms).toISOString();
      return {
        active: true,
        articles: NEWS.map((one) => ({
          key: one.key,
          title: one.title,
          publish: one.publish,
          quest: one.quest ?? null,
          questReady: one.quest !== undefined && ML_QUESTS.has(one.quest),
          url: one.url ?? null,
        })),
        greetings: [
          ...greetings().map((one) => ({
            id: one.id,
            custom: true,
            title: one.title,
            body: one.body,
            link: one.link ?? null,
            linkText: one.linkText ?? null,
            author: one.author,
            created: iso(one.created),
            expires: iso(one.expires),
          })),
          ...GREETINGS.map((one) => ({
            key: one.key,
            custom: false,
            cliloc: one.body,
            publish: one.publish,
          })),
        ],
        greetingVersion: version(),
        em: emEntries().map((one) => ({
          ...one,
          created: iso(one.created),
          expires: iso(one.expires),
        })),
        city: cityEntries().map((one) => ({
          ...one,
          cityName: cityName(one.city),
          created: iso(one.created),
          expires: iso(one.expires),
        })),
        guild: guildEntries().map((one) => ({
          ...one,
          event: iso(one.event),
          created: iso(one.created),
          expires: iso(one.expires),
        })),
        barred: Object.values(barred()).map((one) => ({ ...one, at: iso(one.at) })),
        criers: SPOTS.length,
        timeZone: zone(),
        limits: LIMITS,
        eventsPage: mine.eventsPage,
      };
    }

    function staff(action: string, body: Record<string, unknown>): string | { error: string } {
      const by = { name: typeof body['by'] === 'string' ? body['by'] : 'staff', serial: 0 };
      const str = (key: string): string =>
        typeof body[key] === 'string' ? (body[key] as string) : '';
      const id = typeof body['id'] === 'number' ? body['id'] : Number(body['id']);
      switch (action) {
        case 'em': {
          const result = postEm(by, {
            title: str('title'),
            body: [str('body1'), str('body2'), str('body3')],
            days: String(body['days'] ?? ''),
            ...(Number.isInteger(id) && id > 0 ? { id } : {}),
          });
          return typeof result === 'number'
            ? {
                error:
                  result === 1158038
                    ? 'The EM section is full (fifteen at once).'
                    : result === 1158033
                      ? 'An EM article lasts 1 to 30 days.'
                      : 'An EM article needs a headline and a paragraph.',
              }
            : `EM article #${result.id} posted.`;
        }
        case 'greeting': {
          const result = postGreeting(by, {
            title: str('title'),
            body: [str('body1'), str('body2'), str('body3')],
            link: str('link'),
            linkText: str('linkText'),
            days: String(body['days'] ?? ''),
            ...(Number.isInteger(id) && id > 0 ? { id } : {}),
          });
          return typeof result === 'number'
            ? {
                error:
                  result === 1158033
                    ? 'A greeting lasts 1 to 30 days.'
                    : 'A greeting needs a headline and a paragraph, and a link must be an http or https address.',
              }
            : `Greeting #${result.id} posted.`;
        }
        case 'remove': {
          const section = str('section') as keyof typeof STORE_OF;
          if (!(section in STORE_OF))
            return { error: 'Say the section: em, city, guild or greeting.' };
          return remove(section, id, by.name)
            ? `Took ${section} #${id} away.`
            : { error: `There is no ${section} #${id}.` };
        }
        case 'bar':
        case 'unbar': {
          const guild = str('guild');
          const name =
            Object.values(barred()).find((one) => one.guild === guild)?.name ??
            guildEntries().find((one) => one.guild === guild)?.guildName ??
            guild;
          if (!guild) return { error: 'Say the guild, by its id.' };
          if (action === 'unbar') {
            if (!barred()[guild]) return { error: `${name} is not barred.` };
            const { [guild]: _, ...rest } = barred();
            store.set('barred', rest);
            announce('barred', { guild, name, barred: false, by: by.name });
            return `${name} may post in the Town Cryer again.`;
          }
          store.set('barred', { ...barred(), [guild]: { guild, name, by: by.name, at: now() } });
          for (const one of guildEntries().filter((entry) => entry.guild === guild))
            remove('guild', one.id, by.name);
          announce('barred', { guild, name, barred: true, by: by.name });
          return `${name} may no longer post in the Town Cryer; its notice is taken away.`;
        }
      }
      return { error: 'Say the action: em, greeting, remove, bar or unbar.' };
    }

    command('towncryer', {
      access: 'gm',
      help: 'opens the Town Cryer; "greeting" its greeting',
      run(by: Being, args: readonly string[]) {
        if (args[0] === 'greeting') return greet(by);
        open(by);
      },
    });

    provide('town-cryer', {
      active: true,
      open,
      showComplete,
      articleOf,
      articles,
      menu,
      spawnPoints,
      revise,
      status,
      staff,
    } satisfies TownCryerStaff & Record<string, unknown>);
  },
  {
    about:
      "The Town Cryer, from Endless Journey (Publish 99): the newspaper the town criers hand out, its News articles with their quests, the event moderators', governors' and guilds' posts with their limits and expiry, the greeting at login, and the criers standing at the banks, the starting inns and the Eodon moongate.",
    since: 'ej',
  },
);
