import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import {
  Sheet,
  escapeMarkup,
  accessWindow,
  button,
  entry,
  live,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
} from '../_ui/index.ts';
import type { Houses } from '../housing/houses.ts';
import { heldQuiet } from '../law/_squelch.ts';

/**
 * Player bulletin boards, from Age of Shadows on: a board a
 * carpenter makes, facing south (0x2311, "bulletin board (south)") or east
 * (0x2312, "bulletin board (east)"), for a house's owner to hang up and lock
 * down, unlike the staff's boards of bulletin-boards.ts.
 *
 * It does nothing until it is locked down in a house: "This bulletin board
 * must be locked down in a house to be usable." (1062396). Then, from within
 * two paces and in sight ("I can't reach that.", 1019045), it opens to whoever
 * may come into the house (in a public house anyone not banned, in a private
 * one those on its lists) in a window of its own. Its first page is the board's greeting, and
 * each page after it one message, with when it was posted and by whom
 * ("Someone" for a poster who is no more); the arrows scroll round the pages.
 * Anyone it opens to may post a message of up to 255 letters, typed into the
 * speech bar ("Please enter your message:", 1062397); the board keeps the last
 * fifty. Its owner (the house's owner, or staff) may also set its title
 * (1062402) and post its greeting (1062404), delete the message shown, and
 * banish its poster from the house, by the house's own rules for a ban: not
 * staff of the same rank or higher (501354), not a friend, co-owner or owner
 * (1060750), not a vendor (501351), not past the list's limit (501355), not one
 * already banned (501356); "That person has been banned from this house."
 * (1062417), and they are put out if they stand inside and may no longer come
 * in. Staff see a button by each message to change it.
 *
 * Like a secure container, its access may be set: the house's owner, or whoever
 * locked it down (or another character of their account), sets who may open it
 * from its menu ("Set Access", 3006203), in the Set Access window: Owner
 * Only, Co-Owners, Friends or Anyone (as it starts), and from Samurai Empire on
 * Guild Members (the members of the owner's guild, guilds-se.ts), offered to the
 * owner when ranked above ronin in a guild. One who may not is told
 * "You are not allowed to access this." (1061637). The owner, whoever locked it
 * down and staff may always open it, and nobody else while they have lately
 * attacked a player in the last thirty seconds (unless the
 * two are of one guild or their guilds are at war). The level is asked only
 * when it is opened; a window already open answers as long as its user may
 * come into the house.
 *
 * What a board holds (title, greeting, messages and level) is kept on the
 * board itself, and so across restarts and wherever it is moved.
 *
 * Deliberately so:
 * - The poster's name is looked up afresh by serial, so a poster who is not in
 *   the game is still named; one whose character is gone is "Someone". One not
 *   in the game may be banished too, judged by the house's lists.
 * - A message's details, for staff, are a plain window of its poster, its time
 *   and its words.
 * - The Set Access window checks again, when answered, that its user still
 *   may set the level.
 *
 * Offered as "player-bulletin-boards".
 */

const SOUTH = 0x2311;
const EAST = 0x2312;
const RANGE = 6; // for Set Access
const WINDOW = windowKind(0x7c10, import.meta.url, 'a player bulletin board');
const LEVEL_WINDOW = windowKind(0x7c11, import.meta.url, "a player bulletin board's Set Access");
const PROPS_WINDOW = windowKind(
  0x6f41,
  import.meta.url,
  "a player bulletin board's post, for staff",
);
const MAX_MESSAGES = 50;
const MAX_LENGTH = 255;
const LABEL_COLOR = 0x7fff;
const LABEL_HUE = 1153;

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
const LEVELS: readonly { level: Level; cliloc: number; y: number }[] = [
  { level: 'owner', cliloc: 1061277, y: 70 }, // Owner Only
  { level: 'co-owner', cliloc: 1061278, y: 90 }, // Co-Owners
  { level: 'friend', cliloc: 1061279, y: 110 }, // Friends
  { level: 'guild', cliloc: 1063455, y: 130 }, // Guild Members
  { level: 'anyone', cliloc: 1061626, y: 130 }, // Anyone (20 lower when Guild Members is offered)
];

/** One message: when, in milliseconds since 1970, who by serial, and what. */
interface Message {
  time: number;
  poster: number;
  text: string;
}

interface Guilds {
  guildOf(who: Being): { id: string } | undefined;
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  /** From Samurai Empire on (guilds-se.ts). */
  sameGuild?(a: number, b: number): boolean;
  rankOf?(serial: number): number | undefined;
}

export const isPlayerBoard = (thing: Thing): boolean =>
  thing.kind === 'player bulletin board south' || thing.kind === 'player bulletin board east';

const messagesOf = (board: Thing): Message[] =>
  Array.isArray(board.data['posts']) ? (board.data['posts'] as Message[]) : [];
const greetingOf = (board: Thing): Message | undefined =>
  board.data['greeting'] && typeof board.data['greeting'] === 'object'
    ? (board.data['greeting'] as Message)
    : undefined;
const titleOf = (board: Thing): string | undefined =>
  typeof board.data['title'] === 'string' ? (board.data['title'] as string) : undefined;
const levelOf = (board: Thing): Level =>
  LEVELS.find(({ level }) => level === board.data['secureLevel'])?.level ?? 'anyone';

/** "yyyy-MM-dd HH:mm:ss", of the time in UTC. */
const stamp = (ms: number): string => {
  const date = new Date(ms);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())} ${two(date.getUTCHours())}:${two(date.getUTCMinutes())}:${two(date.getUTCSeconds())}`;
};
const unstamp = (text: string): number | undefined => {
  const found = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(text.trim());
  if (!found) return undefined;
  const [, y, mo, d, h, mi, s] = found.map(Number) as number[];
  const ms = Date.UTC(y!, mo! - 1, d!, h!, mi!, s!);
  return Number.isFinite(ms) ? ms : undefined;
};

// ---- the windows, drawn from what they show ------------------------------------------

/** What the board's window shows: to whom (its owner, staff), its title, the page and the message on it. */
interface BoardView {
  /** The house's owner (or staff): Set title, Post greeting, Delete Message. */
  owner: boolean;
  staff: boolean;
  title?: string;
  page: number;
  count: number;
  /** The message on the page: when ("yyyy-MM-dd HH:mm:ss"), by whom, its words; Banish Poster offered for another's. */
  message?: { time: string; poster: string; text: string; banish: boolean };
}
type BoardPress = 'up' | 'down' | 'post' | 'title' | 'greeting' | 'banish' | 'delete' | 'props';

/** The board's window, as the game draws it: its picture, the arrows that scroll round the pages, and the message on one. */
function boardSheet(view: BoardView): Sheet<BoardPress> {
  const sheet = new Sheet<BoardPress>({
    width: 520,
    height: 440,
    frame: 0,
    kind: WINDOW,
    at: [50, 10],
  })
    .picture(30, 30, 5400)
    .button(393, 145, 'up', [2084, 2084]) // Scroll up
    .button(390, 371, 'down', [2085, 2085]) // Scroll down
    .button(32, 183, 'post', [5412, 5413]); // Post message
  if (view.owner)
    sheet
      .button(63, 90, 'title', [5601, 5605])
      .cliloc(81, 89, 230, 20, 1062400, LABEL_COLOR) // Set title
      .button(63, 109, 'greeting', [5601, 5605])
      .cliloc(81, 108, 230, 20, 1062401, LABEL_COLOR); // Post greeting
  if (view.title !== undefined) sheet.html(183, 68, 180, 23, escapeMarkup(view.title));
  sheet
    .cliloc(385, 89, 60, 20, 1062409, LABEL_COLOR) // Post
    .text(440, 89, String(view.page), LABEL_HUE)
    .text(455, 89, '/', LABEL_HUE)
    .text(470, 89, String(view.count), LABEL_HUE)
    .tiled(150, 220, 240, 1, 2700) // Separator
    .cliloc(150, 180, 100, 20, 1062405, 16715) // Posted On:
    .cliloc(150, 200, 100, 20, 1062406, 16715); // Posted By:
  const message = view.message;
  if (!message) return sheet;
  sheet
    .html(255, 180, 150, 20, message.time)
    .html(255, 200, 150, 20, escapeMarkup(message.poster))
    .html(150, 240, 250, 100, escapeMarkup(message.text));
  if (view.owner) {
    if (message.banish)
      sheet
        .button(130, 395, 'banish', [1209, 1210])
        .cliloc(150, 393, 150, 20, 1062410, LABEL_COLOR); // Banish Poster
    sheet.button(310, 395, 'delete', [1209, 1210]).cliloc(330, 393, 150, 20, 1062411, LABEL_COLOR); // Delete Message
  }
  if (view.staff) sheet.button(135, 242, 'props', [1209, 1210]); // Post props
  return sheet;
}

/** A message, for staff to change: its poster's serial, its time and its words. */
interface PostView {
  poster: number;
  time: string;
  text: string;
}

/** The post's properties, for staff: who posted it, when, and what it says. */
const propsSheet = (view: PostView) =>
  window<'apply' | 'cancel'>(
    { title: 'Post properties', width: 420, kind: PROPS_WINDOW, gap: 's' },
    text('Poster (serial)', { tone: 'muted' }),
    entry('poster', { value: String(view.poster), limit: 10 }),
    text('Time (UTC, yyyy-MM-dd HH:mm:ss)', { tone: 'muted' }),
    entry('time', { value: view.time, limit: 19 }),
    text('Message', { tone: 'muted' }),
    entry('text', { value: view.text, limit: MAX_LENGTH }),
    row(
      { justify: 'between', width: 'grow' },
      button('apply', { look: 'okay', label: 'Apply' }),
      button('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );

/** Set Access, as the game's houses set what is secured: Guild Members where offered, and the window 20 taller from Samurai Empire on. */
const levelSheet = (now: Level, owner: string, guild: boolean, se: boolean) =>
  accessWindow<Level>({
    look: 'house',
    kind: LEVEL_WINDOW,
    // Anyone 20 lower from Samurai Empire on, where Guild Members may be.
    choices: LEVELS.filter(({ level }) => level !== 'guild' || guild).map(
      ({ level, cliloc, y }) => [level, cliloc, level === 'anyone' && se ? y + 20 : y] as const,
    ),
    now,
    owner,
    extra: se ? 20 : 0,
  });

const SAMPLE_TIME = '2026-11-20 12:00:00';
const toProps = { props: { window: 'bulletin board post', preview: 'a message' } };

previews(
  'player bulletin board',
  {
    'a visitor, the greeting': () =>
      boardSheet({
        owner: false,
        staff: false,
        title: 'Town News',
        page: 0,
        count: 3,
        message: {
          time: SAMPLE_TIME,
          poster: sample.name(0),
          text: 'Welcome, friends',
          banish: false,
        },
      }),
    'its owner, nothing posted': () => boardSheet({ owner: true, staff: false, page: 0, count: 0 }),
    "its owner, another's message": () =>
      boardSheet({
        owner: true,
        staff: false,
        title: 'Notices',
        page: 2,
        count: 50,
        message: {
          time: SAMPLE_TIME,
          poster: sample.name(3),
          text: sample.words(2).slice(0, MAX_LENGTH),
          banish: true,
        },
      }),
    'staff, a message': {
      draw: () =>
        boardSheet({
          owner: true,
          staff: true,
          title: 'A very long title for a board indeed',
          page: 1,
          count: 1,
          message: { time: SAMPLE_TIME, poster: 'Someone', text: 'Kept', banish: true },
        }),
      leads: toProps,
    },
  },
  {
    description:
      "A player bulletin board locked down in a house: its greeting, then a message a page, the arrows scrolling round; its owner's and staff's buttons.",
    file: import.meta.url,
  },
);

previews(
  'bulletin board post',
  {
    'a message': () => propsSheet({ poster: 0x1234, time: SAMPLE_TIME, text: 'Kept' }),
    'the longest message': () =>
      propsSheet({
        poster: 0x7fffffff,
        time: SAMPLE_TIME,
        text: sample.words(4).slice(0, MAX_LENGTH),
      }),
  },
  {
    description: "A bulletin board's message for staff to change: its poster, time and words.",
    file: import.meta.url,
  },
);

previews(
  'bulletin board set access',
  {
    'before Samurai Empire': () => levelSheet('anyone', sample.name(0), false, false),
    'Samurai Empire, no guild': () => levelSheet('owner', sample.name(0), false, true),
    'Guild Members offered': () => levelSheet('guild', sample.name(0), true, true),
  },
  {
    description: "Who may open a player bulletin board, set by its house's owner or its locker.",
    file: import.meta.url,
  },
);

const boards = system(
  'player-bulletin-boards',
  ({ engine, shard, use, provide }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');

    /** The house the board stands in, if it lies on the ground in one. */
    const houseOf = (board: Thing): { serial: number; owner: number } | undefined =>
      board.spot && board.map !== undefined && board.exists
        ? engine.houseAt({ map: board.map, ...board.spot })
        : undefined;
    const lockedDown = (board: Thing, house: number): boolean =>
      houses()
        ?.keptIn(house)
        .some((thing) => thing.serial === board.serial) === true;
    /** Whether it may be used: locked down in a house. */
    const checkUse = (board: Thing): number | undefined => {
      const house = houseOf(board);
      return house && lockedDown(board, house.serial) ? house.serial : undefined;
    };
    /** Whoever may come into the house (in a public one, anyone not banned). */
    const checkAccess = (house: number, by: Being): boolean =>
      houses()?.hasAccess(by, house) === true;
    const owns = (house: number, by: Being): boolean => houses()?.owns(by, house) === true;
    /** Who may post the greeting: the house's owner (or staff), who may come in. */
    const canPostGreeting = (house: number, by: Being): boolean =>
      checkAccess(house, by) && owns(house, by);
    /** Whoever locked it down, or another character of their account, or the owner. */
    const lockedDownBy = (board: Thing, house: number, by: Being): boolean => {
      if (owns(house, by)) return true;
      const locker = board.data['lockedDown'];
      if (typeof locker !== 'number') return false;
      return (
        locker === by.serial ||
        (by.account !== undefined && engine.charactersOf(by.account).includes(locker))
      );
    };

    /** Whether someone may open it: the house's rules for what is secured, then its access level. */
    function accessible(
      board: Thing,
      house: { serial: number; owner: number },
      by: Being,
    ): boolean {
      if (by.isStaff || owns(house.serial, by)) return true;
      if (lockedDownBy(board, house.serial, by)) return true;
      // The house's rules for what is secured: kept out by a fight, then by the level (game/housing/houses.ts).
      return houses()?.secureAccess(by, house.serial, levelOf(board)) === true;
    }

    /** Checks a window's or a prompt's answer: usable, in reach, and its user may come in. The house, if all is well. */
    function stillUsable(board: Thing, by: Being): number | undefined {
      const house = checkUse(board);
      if (house === undefined) {
        by.tellCliloc(1062396); // This bulletin board must be locked down in a house to be usable.
        return undefined;
      }
      if (!by.canReach(board)) {
        by.tellCliloc(1019045, by); // I can't reach that.
        return undefined;
      }
      if (!checkAccess(house, by)) {
        by.tellCliloc(1062398); // You are not allowed to post to this bulletin board.
        return undefined;
      }
      return house;
    }

    /** Double-clicked (after the house has said whether it is accessible). */
    function open(board: Thing, by: Being): void {
      const at = houseOf(board);
      if (at && lockedDown(board, at.serial) && !accessible(board, at, by))
        return by.tellCliloc(1061637, board); // You are not allowed to access this.
      const house = checkUse(board);
      if (house === undefined) return by.tellCliloc(1062396); // This bulletin board must be locked down in a house to be usable.
      if (!by.canReach(board)) return by.tellCliloc(1019045, by); // I can't reach that.
      if (checkAccess(house, by)) show(board, by, house, 0);
    }

    /** The message on a page: the greeting on the first, then one message a page. */
    const messageOn = (board: Thing, page: number): Message | undefined => {
      const messages = messagesOf(board);
      return page >= 1 && page <= messages.length ? messages[page - 1] : greetingOf(board);
    };
    const posterName = (message: Message): string =>
      shard.nameOf(message.poster)?.trim() || 'Someone';

    /** What the board's window shows someone at a page. */
    function boardView(board: Thing, by: Being, house: number, page: number): BoardView {
      const message = messageOn(board, page);
      const title = titleOf(board);
      return {
        owner: canPostGreeting(house, by),
        staff: by.isStaff,
        ...(title !== undefined ? { title } : {}),
        page,
        count: messagesOf(board).length,
        ...(message
          ? {
              message: {
                time: stamp(message.time),
                poster: posterName(message),
                text: message.text,
                banish: message.poster !== by.serial,
              },
            }
          : {}),
      };
    }

    /** The board's window, open at a page: drawn again as its arrows scroll round and as its owner deletes and banishes. */
    function show(board: Thing, by: Being, house: number, page: number): void {
      live<number, BoardPress>(by, {
        state: page,
        draw: (page) => boardSheet(boardView(board, by, house, page)),
        answer: ({ pressed: button }, page, window) => {
          const at = pressed(board, by, page, button);
          if (at !== 'props') return at;
          // The board again, and the post to change beside it.
          window.show(page);
          props(board, by, page);
          return undefined;
        },
      });
    }

    /** A press of the board's window: the page to show it again at, the post's properties for staff, or nothing. */
    function pressed(
      board: Thing,
      by: Being,
      page: number,
      button: BoardPress,
    ): number | 'props' | undefined {
      const house = stillUsable(board, by);
      if (house === undefined) return undefined;
      const messages = messagesOf(board);
      switch (button) {
        case 'post':
          by.tellCliloc(1062397); // Please enter your message:
          by.promptThen((text) => posted(board, by, page, text ?? '', false));
          return undefined;
        case 'title':
          if (!canPostGreeting(house, by)) return undefined;
          by.tellCliloc(1062402); // Enter new title:
          by.promptThen((text) => titled(board, by, page, text ?? ''));
          return undefined;
        case 'greeting':
          if (!canPostGreeting(house, by)) return undefined;
          by.tellCliloc(1062404); // Enter new greeting (this will always be the first post):
          by.promptThen((text) => posted(board, by, page, text ?? '', true));
          return undefined;
        case 'up':
          return page === 0 ? messages.length : page - 1;
        case 'down':
          return (page + 1) % (messages.length + 1);
        case 'banish':
          if (!owns(house, by)) return undefined;
          if (page >= 1 && page <= messages.length) banish(by, house, messages[page - 1]!);
          return page;
        case 'delete':
          if (!canPostGreeting(house, by)) return undefined;
          if (page >= 1 && page <= messages.length)
            board.set(
              'posts',
              messages.filter((_, i) => i !== page - 1),
            );
          return 0;
        case 'props':
          return by.isStaff ? 'props' : undefined;
      }
    }

    /** Banish Poster. Nothing is said of a poster who is no more. */
    function banish(by: Being, house: number, message: Message): void {
      if (shard.nameOf(message.poster) === undefined) return;
      const poster = shard.being(message.poster);
      if (poster?.isStaff && by.staffRank <= poster.staffRank) return by.tellCliloc(501354); // Uh oh...a bigger boot may be required.
      if (poster && houses()?.befriends(poster, house)) return by.tellCliloc(1060750); // That person is a friend, co-owner, or owner of this house, and therefore cannot be banished!
      if (poster?.shop) return by.tellCliloc(501351); // You cannot eject a vendor.
      if (poster && !poster.isPlayer) return by.tellCliloc(1062040); // You cannot ban that.
      const problem = houses()?.banish(house, message.poster);
      if (problem !== undefined) return by.tellCliloc(problem);
      by.tellCliloc(1062417); // That person has been banned from this house.
      if (poster && engine.houseAt(poster)?.serial === house && !checkAccess(house, poster))
        houses()?.putOutside(poster);
    }

    /** Posting: a message, or the greeting. Nothing typed posts nothing, and the window comes back. */
    function posted(board: Thing, by: Being, page: number, typed: string, greeting: boolean): void {
      const house = stillUsable(board, by);
      if (house === undefined) return;
      if (greeting && !canPostGreeting(house, by)) return;
      // A squelched player posts nothing: their words reach nobody (law/_squelch.ts).
      if (typed.trim() !== '' && heldQuiet(by)) return;
      const text = typed.trim().slice(0, MAX_LENGTH);
      if (text.length > 0) {
        const message: Message = { time: Date.now(), poster: by.serial, text };
        if (greeting) board.set('greeting', message);
        else {
          const messages = [...messagesOf(board), message];
          if (messages.length > MAX_MESSAGES) {
            messages.shift();
            if (page > 0) page--;
          }
          board.set('posts', messages);
        }
        engine.announce('house.board.posted', {
          ...engine.describe(by),
          house,
          board: board.serial,
          greeting,
          text,
        });
      }
      show(board, by, house, page);
    }

    /** Setting the board's title. */
    function titled(board: Thing, by: Being, page: number, typed: string): void {
      const house = stillUsable(board, by);
      if (house === undefined) return;
      const text = typed.trim().slice(0, MAX_LENGTH);
      if (text.length > 0) board.set('title', text);
      show(board, by, house, page);
    }

    /** For staff: the message shown, to change. */
    function props(board: Thing, by: Being, page: number): void {
      const message = messageOn(board, page);
      if (!message) return;
      propsSheet({
        poster: message.poster,
        time: stamp(message.time),
        text: message.text,
      }).showThen(by, (answer) => {
        if (answer?.pressed !== 'apply' || !by.isStaff || !board.exists) return;
        const poster = Number(answer.typed('poster'));
        const time = unstamp(answer.typed('time'));
        const changed: Message = {
          poster: Number.isInteger(poster) && poster >= 0 ? poster : message.poster,
          time: time ?? message.time,
          text: answer.typed('text').slice(0, MAX_LENGTH),
        };
        const same = (one: Message | undefined): boolean =>
          one !== undefined && one.time === message.time && one.poster === message.poster;
        if (same(greetingOf(board)) && !(page >= 1 && page <= messagesOf(board).length))
          board.set('greeting', changed);
        else if (same(messagesOf(board)[page - 1]))
          board.set(
            'posts',
            messagesOf(board).map((one, i) => (i === page - 1 ? changed : one)),
          );
        by.tell('The post has been changed.');
      });
    }

    /** Who may set its access: the house's owner, or whoever locked it down, of a board locked down in a house. */
    const maySetLevel = (board: Thing, by: Being): number | undefined => {
      const house = checkUse(board);
      return house !== undefined && lockedDownBy(board, house, by) ? house : undefined;
    };

    /** The Set Access window: Guild Members from Samurai Empire on, for an owner ranked above ronin in a guild. */
    function setLevel(board: Thing, by: Being, house: number): void {
      const owner = engine.allHouses().find((one) => one.serial === house)?.owner;
      const se = engine.era.atLeast('se');
      const guildOffered =
        se && owner === by.serial && (use<Guilds>('guilds')?.rankOf?.(by.serial) ?? 0) >= 1;
      levelSheet(
        levelOf(board),
        owner === undefined ? '' : (shard.nameOf(owner) ?? ''),
        guildOffered,
        se,
      ).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || maySetLevel(board, by) === undefined) return;
        if (level === levelOf(board)) return by.tellCliloc(1061281); // Access level unchanged.
        board.set('secureLevel', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    provide('player-bulletin-boards', {
      open,
      isPlayerBoard,
      /** Its menu: Set Access, for the house's owner or whoever locked it down. */
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[] {
        if (!isPlayerBoard(thing) || maySetLevel(thing, viewer) === undefined) return [];
        return [
          {
            cliloc: 3006203, // Set Access
            range: RANGE,
            run: () => {
              const house = maySetLevel(thing, viewer);
              if (house !== undefined) setLevel(thing, viewer, house);
            },
          },
        ];
      },
    });
  },
  {
    about:
      "Player bulletin boards: a carpenter's board, locked down in a house, for messages, a title and a greeting, with who may use it set like a secure container's.",
    since: 'aos',
  },
);

const board = (key: string, graphic: number, name: string, cliloc: number) =>
  item(key, {
    name,
    graphic,
    since: 'aos',
    onCreate: (thing) => thing.set('weight', 15),
    onUse: (thing, by) =>
      by.engine
        .service<{ open(board: Thing, by: Being): void }>('player-bulletin-boards')
        ?.open(thing, by),
    onLook: () => ({ cliloc }),
  });

export default [
  boards,
  board('player bulletin board south', SOUTH, 'bulletin board (south)', 1062421), // bulletin board (south)
  board('player bulletin board east', EAST, 'bulletin board (east)', 1062420), // bulletin board (east)
];
