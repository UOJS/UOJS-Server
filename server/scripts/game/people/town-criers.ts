import { system, type Being, type Creature } from '@uojs/server/scripting';
import {
  button,
  dataTable,
  entry,
  grid,
  live,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  type Laid,
} from '../_ui/index.ts';
import { sayCliloc } from './_people.ts';
import type { TownCryer } from '../features/town-cryer/_data.ts';

/**
 * Town criers and their news: the
 * news is what staff set, each piece some lines long and lasting so long (a
 * year at most), and the criers (people/townsfolk/town-crier.ts) cry it.
 *
 * - Every five minutes, once there is news (the first a minute after), a
 *   crier calls "Hear ye! Hear ye!" and cries one piece, a line every three
 *   seconds.
 * - Asked for the "news" within twelve tiles, a crier not already crying
 *   says "Some of the latest news!" and cries a piece, or says "I have no
 *   news at this time."
 * - There is news for every crier (the global list, [towncriers), and
 *   news for the criers of one town: half the time a crier with news of its
 *   own town cries that. A crier's own news is kept for the town it cries
 *   in, not on the crier, so every crier there cries it and it outlasts any
 *   one crier.
 * - From Endless Journey a crier also hands out the Town Cryer, the paper
 *   (game/features/town-cryer/index.ts), to whoever asks it for the news or double-clicks it.
 * - Staff double-click a crier for its town's news, or type [towncriers for
 *   the news of every crier: each piece with how long it has left, a button
 *   to change or take it away, and one for a new piece. The panel and the API
 *   set it too (POST /api/world/news).
 *
 * Offered as "town-criers".
 */

const HEAR_RANGE = 12;
const SHOUT_MINUTES = 5;
const LINE_SECONDS = 3;
const MOST_DAYS = 365;
const LINES = 8;

/** A piece of news as it is kept: its lines, and when it is no longer news (milliseconds since 1970). */
export interface News {
  id: number;
  lines: string[];
  expires: number;
  /** The town whose criers cry it; every crier's, if none. */
  town?: string;
}

export interface TownCriers {
  /** The news there is: every crier's, or a town's. */
  news(town?: string): News[];
  /** Adds a piece of news, of some lines, lasting so many seconds, for a town's criers or every crier. */
  add(lines: readonly string[], seconds: number, town?: string): News;
  /** Takes a piece of news away. False if there was none of that number. */
  remove(id: number): boolean;
  /** Has a crier cry a piece of news now, if there is any for it. True if there was. */
  cry(crier: Creature, opening: 'hear ye' | 'latest'): boolean;
  /** A crier's thought: crying its news when the time comes. */
  think(crier: Creature): void;
  /** Shows staff the news, every crier's or a town's, to set. */
  manage(by: Being, town?: string): void;
}

// ---- the windows -------------------------------------------------------------------------

/** The news windows: one of their own, each taking the other's place. */
const NEWS_WINDOW = windowKind(0x5302, import.meta.url, 'town crier news');

/** A piece of news as the windows show it: its number, how long it has left (as hours:minutes:seconds), its lines. */
export interface NewsPiece {
  id: number;
  left: string;
  lines: readonly string[];
}

/** What the news window's buttons stand for: a new piece, one to change, a page, or closing it. */
export type NewsPress = 'new' | 'close' | { edit: number } | { page: number };

/**
 * The news a town's criers cry (or every crier's, with no town): each piece
 * with how long it has left and a button to change or take it away, over
 * pages, and a button for a new piece.
 */
export function newsSheet(
  view: { town?: string; pieces: readonly NewsPiece[] },
  page: number,
): Laid<NewsPress> {
  const count = view.pieces.length;
  const said =
    count === 0 ? 'The crier has no news.' : `${count} piece${count === 1 ? '' : 's'} of news.`;
  return window<NewsPress>(
    {
      title: view.town ? `TOWN CRIER MESSAGES: ${view.town}` : 'GLOBAL TOWN CRIER MESSAGES',
      width: 480,
      height: 400,
      kind: NEWS_WINDOW,
      gap: 'm',
    },
    row(
      { justify: 'between', align: 'center', width: 'grow' },
      text(said),
      button<NewsPress>('new', { label: 'New message' }),
    ),
    dataTable<NewsPiece, NewsPress>({
      columns: [{ title: 'Expires', width: 'fit' }, { title: 'Message' }, { width: 'fit' }],
      rows: view.pieces,
      page,
      stripes: true,
      pager: { turn: (to) => ({ page: to }) },
      cells: (piece) => [
        text(piece.left),
        text(piece.lines.join(' / '), { crop: true, width: 'grow' }),
        button<NewsPress>({ edit: piece.id }, { look: 'small', label: `Change #${piece.id}` }),
      ],
    }),
    row(
      { justify: 'end', width: 'grow' },
      button<NewsPress>('close', { look: 'cancel', label: 'Close' }),
    ),
  );
}

/** A piece of news to write, or one to change (every line left empty takes it away): how long it lasts, its lines, Set and Cancel. */
export function writeSheet(piece: NewsPiece | undefined): Laid<'set' | 'cancel'> {
  return window<'set' | 'cancel'>(
    { title: 'Town crier news', width: 440, kind: NEWS_WINDOW, gap: 'm' },
    text(
      piece
        ? `Changing #${piece.id}: leave every line empty to take it away.`
        : 'A new piece of news.',
      { wrap: true },
    ),
    grid(
      { columns: ['fit', { share: 1 }], gaps: ['m', 's'], width: 'grow' },
      text('Lasts (hours:minutes:seconds)'),
      entry('duration', { value: piece ? piece.left : '1:00:00' }),
      Array.from({ length: LINES }, (_, i) => [
        text(`Line ${i + 1}`, { tone: 'muted' }),
        entry(`line ${i}`, { value: piece?.lines[i] ?? '' }),
      ]),
    ),
    row(
      { justify: 'between', width: 'grow' },
      button<'set' | 'cancel'>('set', { look: 'okay', label: 'Set' }),
      button<'set' | 'cancel'>('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );
}

const samplePieces = (count: number): NewsPiece[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    left: `${(i * 7) % 24}:${String((i * 13) % 60).padStart(2, '0')}:00`,
    lines: [sample.words(1), ...(i % 2 === 0 ? [sample.words(2)] : [])],
  }));

previews(
  'town crier news',
  {
    'no news': { draw: () => newsSheet({ pieces: [] }, 0), leads: { new: 'a new piece' } },
    "a town's news": {
      draw: () => newsSheet({ town: 'Britain', pieces: samplePieces(3) }, 0),
      leads: (pressed) =>
        pressed === 'new'
          ? 'a new piece'
          : typeof pressed === 'object' && pressed !== null && 'edit' in pressed
            ? 'a piece changed'
            : undefined,
    },
    'news over pages, the last': () => newsSheet({ pieces: samplePieces(30) }, 2),
    'a new piece': () => writeSheet(undefined),
    'a piece changed': () => writeSheet(samplePieces(1)[0]),
  },
  {
    description:
      "The news the town criers cry, as staff set it ([towncriers, or double-clicking a crier): every crier's, or a town's.",
    file: import.meta.url,
  },
);

export default system(
  'town-criers',
  ({ engine, store, provide, use, command, onSpeech }) => {
    const all = (): News[] =>
      (store.get<News[]>('news') ?? []).filter((one) => one.expires > Date.now());
    const save = (list: News[]): void => store.set('news', list);
    const news = (town?: string): News[] =>
      all().filter((one) => (town === undefined ? one.town === undefined : one.town === town));
    const townOf = (crier: Being): string | undefined => engine.placeAt(crier)?.name;

    function add(lines: readonly string[], seconds: number, town?: string): News {
      const id = (store.get<number>('next') ?? 1) + 0;
      store.set('next', id + 1);
      const lasting = Math.max(0, Math.min(MOST_DAYS * 86400, seconds));
      const piece: News = {
        id,
        lines: lines
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 20),
        expires: Date.now() + lasting * 1000,
        ...(town ? { town } : {}),
      };
      save([...all(), piece]);
      engine.announce('news.added', {
        id,
        lines: piece.lines,
        expires: new Date(piece.expires).toISOString(),
        town: town ?? null,
      });
      return piece;
    }

    function remove(id: number): boolean {
      const list = all();
      if (!list.some((one) => one.id === id)) return false;
      save(list.filter((one) => one.id !== id));
      engine.announce('news.removed', { id });
      return true;
    }

    /** A piece for a crier: its town's half the time where there is both. */
    function pieceFor(crier: Being): News | undefined {
      const own = news(townOf(crier) ?? '\u0000');
      const every = news();
      const any = (list: News[]): News | undefined => list[Math.floor(Math.random() * list.length)];
      if (own.length === 0) return any(every);
      const global = any(every);
      return !global || Math.random() < 0.5 ? any(own) : global;
    }

    /**
     * The criers crying now, by serial: kept only while the server runs, as the timers that end a
     * cry are, so a crier cut off by a restart cries again afterwards.
     */
    const crying = new Set<number>();

    function cry(crier: Creature, opening: 'hear ye' | 'latest'): boolean {
      // A mark an earlier server left on the crier itself, which no timer would ever clear.
      if (crier.data['crying'] !== undefined) delete crier.data['crying'];
      if (crying.has(crier.serial)) return false;
      const piece = pieceFor(crier);
      if (!piece) return false;
      crying.add(crier.serial);
      sayCliloc(crier, opening === 'hear ye' ? 502976 : 502978); // Hear ye! Hear ye! / Some of the latest news!
      piece.lines.forEach((line, index) =>
        crier.after(1 + index * LINE_SECONDS, () => crier.say(line)),
      );
      crier.after(1 + piece.lines.length * LINE_SECONDS, () => crying.delete(crier.serial));
      return true;
    }

    function think(crier: Creature): void {
      const now = engine.now();
      const next = crier.data['nextShout'] as number | undefined;
      if (next === undefined) {
        // The first a minute after it comes into the world, or after there is first news.
        if (all().length > 0) crier.data['nextShout'] = now + 60;
        return;
      }
      if (now < next) return;
      crier.data['nextShout'] = now + SHOUT_MINUTES * 60;
      if (!cry(crier, 'hear ye') && all().length === 0) delete crier.data['nextShout'];
    }

    /** How long a piece has left, as the window shows it. */
    function left(piece: News): string {
      const seconds = Math.max(0, Math.ceil((piece.expires - Date.now()) / 1000));
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const rest = String(seconds % 60).padStart(2, '0');
      return hours >= 1
        ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
        : `${minutes}:${rest}`;
    }

    /** Reads a time as hours:minutes:seconds (or fewer of them), as the prompt asks for it. Seconds, or nothing if it is not one. */
    function seconds(text: string): number | undefined {
      const parts = text
        .trim()
        .split(':')
        .map((part) => Number(part));
      if (
        parts.length === 0 ||
        parts.length > 3 ||
        parts.some((part) => !Number.isFinite(part) || part < 0)
      )
        return undefined;
      while (parts.length < 3) parts.unshift(0);
      return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
    }

    /** What a piece shows in the windows: its number, how long it has left, its lines. */
    const viewOf = (piece: News): NewsPiece => ({
      id: piece.id,
      left: left(piece),
      lines: piece.lines,
    });

    function manage(by: Being, town?: string): void {
      live<number, NewsPress>(by, {
        state: 0,
        draw: (page) =>
          newsSheet({ ...(town ? { town } : {}), pieces: news(town).map(viewOf) }, page),
        answer: ({ pressed }) => {
          if (pressed === 'close') return undefined;
          if (pressed === 'new') return void write(by, town);
          if ('page' in pressed) return pressed.page;
          const piece = news(town).find((one) => one.id === pressed.edit);
          if (piece) write(by, town, piece);
          return undefined;
        },
      });
    }

    /** A window to write a piece of news in: how long it lasts, and its lines. Changing one leaves its lines all empty to take it away. */
    function write(by: Being, town: string | undefined, piece?: News): void {
      writeSheet(piece ? viewOf(piece) : undefined).showThen(by, (answer) => {
        if (answer?.pressed !== 'set') {
          by.tellCliloc(502980); // Message entry cancelled.
          return manage(by, town);
        }
        const lasting = seconds(answer.typed('duration'));
        if (lasting === undefined) {
          by.tell('Value was not properly formatted. Use: <hours:minutes:seconds>');
          return manage(by, town);
        }
        const lines = Array.from({ length: LINES }, (_, i) => answer.typed(`line ${i}`)).filter(
          (line) => line.trim() !== '',
        );
        if (piece) remove(piece.id);
        if (lines.length > 0) {
          add(lines, lasting, town);
          by.tell('Message has been set.');
        } else by.tell(piece ? 'Message deleted.' : 'Message entry cancelled.');
        manage(by, town);
      });
    }

    // Asked for the news.
    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer || speaker.dead) return;
      if (!keywords.includes(0x30) && !/\bnews\b/i.test(text)) return;
      const criers = engine
        .beingsNear(speaker, HEAR_RANGE)
        .filter((one) => one.kind === 'towncrier') as Creature[];
      // From Endless Journey the paper is handed out too, by a crier crying or not (game/features/town-cryer/index.ts).
      if (criers.length > 0) use<TownCryer>('town-cryer')?.open(speaker, criers[0]);
      for (const crier of criers) {
        if (crying.has(crier.serial)) continue;
        crier.face(
          Math.round((Math.atan2(speaker.x - crier.x, crier.y - speaker.y) * 4) / Math.PI + 8) % 8,
        );
        if (!cry(crier, 'latest')) sayCliloc(crier, 1005643); // I have no news at this time.
        return;
      }
    });

    command('towncriers', {
      access: 'gm',
      help: 'shows the news every town crier cries, to set',
      run(by: Being) {
        manage(by);
      },
    });

    provide('town-criers', { news, add, remove, cry, think, manage } satisfies TownCriers);
    // A piece of every crier's news, by its lines, for others who pass it on (a player's barkeeper, game/economy/player-vendors.ts).
    provide('town-crier', {
      news: (): readonly string[] | undefined => {
        const list = news();
        return list[Math.floor(Math.random() * list.length)]?.lines;
      },
    });
  },
  'Town criers: news that staff set, cried to passers-by every five minutes and to whoever asks.',
);
