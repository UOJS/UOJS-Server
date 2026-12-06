import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { heldQuiet } from '../law/_squelch.ts';

/**
 * Bulletin boards, in every era: a
 * board on a wall that anyone within two paces may read and post on, in the
 * client's own board window (packet 0x71 both ways).
 *
 * A post is a thread or a reply to one, with a subject and lines, and keeps
 * how its poster looked when they posted it (body, colour and what they wore),
 * which the client draws beside it. A player may start a thread every two
 * minutes and reply every thirty seconds; a thread goes six hours after its
 * last reply. A poster may take down their own posts, and staff anyone's;
 * a post taken down takes its replies with it, so that none is left to point
 * at nothing.
 *
 * Boards are put up by staff: one made with "[add bulletin board" and put
 * down stays where it is put, and "[board name <name>" names it
 * ("bulletin board" until then). Where boards stand in the world
 * is for whoever decorates it.
 *
 * Offered as "bulletin-boards".
 */

const BOARDS = [0x1e5e, 0x1e5f];
const POST = 0x0eb0;
const RANGE = 2;
const NEW_THREAD_MS = 2 * 60_000;
const REPLY_MS = 30_000;
const THREAD_LIFE_MS = 6 * 3600_000;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** What a post keeps. */
interface Post {
  poster: number;
  name: string;
  subject: string;
  /** When it was posted, and (for a thread) when it was last replied to, in milliseconds since 1970. */
  time: number;
  lastPost: number;
  /** The post it answers, by serial; 0 for a thread. */
  thread: number;
  body: number;
  hue: number;
  worn: { graphic: number; hue: number }[];
  lines: string[];
}

type Request =
  | { kind: 'read' | 'summary' | 'remove'; message: number }
  | { kind: 'post'; thread: number; subject: string; lines: string[] };

const isBoard = (thing: Thing): boolean =>
  thing.kind === 'bulletin board' || BOARDS.includes(thing.graphic);
const postOf = (thing: Thing): Post | undefined =>
  thing.kind === 'bulletin message' && thing.data['post']
    ? (thing.data['post'] as Post)
    : undefined;
const nameOf = (board: Thing): string =>
  typeof board.data['boardName'] === 'string'
    ? (board.data['boardName'] as string)
    : 'bulletin board';
/** A post's date, as "MMM dd, yyyy". */
const dateOf = (ms: number): string => {
  const date = new Date(ms);
  return `${MONTHS[date.getUTCMonth()]} ${String(date.getUTCDate()).padStart(2, '0')}, ${date.getUTCFullYear()}`;
};
/** Within two paces of where a board hangs, or staff. */
const inRange = (by: Being, board: Thing): boolean =>
  by.isStaff ||
  (board.spot !== undefined && board.map === by.map && by.distanceTo(board.spot) <= RANGE);
const minutes = (ms: number): string => {
  const total = Math.round(ms / 1000);
  const [m, s] = [Math.floor(total / 60), total % 60];
  const part = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
  return m && s
    ? `${part(m, 'minute')} and ${part(s, 'second')}`
    : m
      ? part(m, 'minute')
      : part(s, 'second');
};

const boards = system(
  'bulletin-boards',
  ({ engine, shard, provide, command }) => {
    const posts = (board: Thing): { thing: Thing; post: Post }[] =>
      board.contents().flatMap((thing) => {
        const post = postOf(thing);
        return post ? [{ thing, post }] : [];
      });

    /** Takes a post down, and the replies to it, however deep. */
    function takeDown(board: Thing, post: Thing): void {
      const replies = posts(board).filter(({ post: one }) => one.thread === post.serial);
      post.remove();
      for (const { thing } of replies) takeDown(board, thing);
    }

    /** Threads not replied to for six hours go, with their replies. */
    function cleanup(board: Thing): void {
      const now = Date.now();
      for (const { thing, post } of posts(board))
        if (thing.exists && post.thread === 0 && post.lastPost + THREAD_LIFE_MS < now)
          takeDown(board, thing);
    }

    function open(board: Thing, by: Being): void {
      if (!inRange(by, board)) return by.tellCliloc(1019045); // I can't reach that.
      cleanup(board);
      by.showBoard(board, nameOf(board));
    }

    function request(by: Being, board: Thing, asked: Request): void {
      if (!isBoard(board) || !inRange(by, board)) return;
      if (asked.kind !== 'post') {
        const message = shard.thing(asked.message);
        const post = message && postOf(message);
        if (!message || !post || message.container?.serial !== board.serial) return;
        if (asked.kind === 'remove') {
          if (by.isStaff || post.poster === by.serial) takeDown(board, message);
          return;
        }
        const view = {
          thread: post.thread,
          poster: post.name,
          subject: post.subject,
          time: dateOf(post.time),
          look: { body: post.body, hue: post.hue, worn: post.worn },
          lines: post.lines,
        };
        return by.showBoardPost(board, message, view, asked.kind === 'read');
      }
      // A squelched player posts nothing: their words reach nobody (law/_squelch.ts).
      if (heldQuiet(by)) return;
      // What it answers, if it answers anything on this board: the thread it is in.
      let thread = asked.thread ? shard.thing(asked.thread) : undefined;
      if (thread && (thread.container?.serial !== board.serial || !postOf(thread)))
        thread = undefined;
      for (let depth = 0; thread && (postOf(thread)?.thread ?? 0) !== 0 && depth < 10; depth++) {
        const up = shard.thing(postOf(thread)?.thread ?? 0);
        if (!up || !postOf(up)) break;
        thread = up;
      }
      // One thread every two minutes; one reply every thirty seconds.
      const mine = posts(board).filter(
        ({ post }) => post.poster === by.serial && (thread !== undefined || post.thread === 0),
      );
      const last = Math.max(0, ...mine.map(({ post }) => post.time));
      const wait = thread ? REPLY_MS : NEW_THREAD_MS;
      if (mine.length > 0 && last + wait >= Date.now())
        return by.tell(
          thread
            ? `You must wait ${minutes(REPLY_MS)} before replying to another thread.`
            : `You must wait ${minutes(NEW_THREAD_MS)} before creating a new thread.`,
        );
      const now = Date.now();
      if (thread) thread.set('post', { ...(postOf(thread) as Post), lastPost: now });
      const made = board.add('bulletin message');
      if (!made) return;
      const worn = by
        .worn()
        .filter(({ layer }) => layer >= 1 && layer <= 25 && layer !== 21)
        .map(({ thing }) => ({ graphic: thing.graphic, hue: thing.hue }));
      const post: Post = {
        poster: by.serial,
        name: by.name,
        subject: asked.subject.slice(0, 120),
        time: now,
        lastPost: now,
        thread: thread?.serial ?? 0,
        body: by.body,
        hue: by.hue,
        worn,
        lines: asked.lines.slice(0, 64).map((line) => line.slice(0, 200)),
      };
      made.set('post', post);
      made.setFixed(true);
      engine.announce('board.posted', {
        board: board.serial,
        post: made.serial,
        thread: post.thread,
        poster: by.serial,
        name: by.name,
        subject: post.subject,
      });
    }

    provide('bulletin-boards', { open, request, isBoard });

    command('board', {
      help: 'names a bulletin board',
      usage: 'board name <name>',
      access: 'gm',
      async run(by, [what, ...words]) {
        const name = words.join(' ').trim().slice(0, 29);
        if (what !== 'name' || !name) return by.tell('Say "[board name" and the name.');
        const picked = await by.pick('Which board?', { ground: false });
        if (!picked?.thing || !isBoard(picked.thing))
          return by.tell('That is not a bulletin board.');
        picked.thing.set('boardName', name);
        by.tell(`The board is now called "${name}".`);
      },
    });
  },
  "Bulletin boards: threads and replies posted and read in the client's own board window, kept for six hours after the last reply.",
);

const board = item('bulletin board', {
  graphic: BOARDS[0]!,
  alsoGraphics: BOARDS.slice(1),
  everyOne: true,
  onUse: (thing, by) =>
    by.engine.service<{ open(board: Thing, by: Being): void }>('bulletin-boards')?.open(thing, by),
  // Put up by staff, it stays where it is put.
  onDrop(thing, by) {
    if (by.isStaff) thing.setFixed(true);
  },
  onLook: (thing) =>
    typeof thing.data['boardName'] === 'string' ? (thing.data['boardName'] as string) : undefined,
});

const message = item('bulletin message', { name: 'a bulletin board message', graphic: POST });

export default [boards, board, message];
