import {
  item,
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  Sheet,
  classicOffer,
  previews,
  reader,
  sample,
  windowKind,
  type Answer,
} from '../../_ui/index.ts';
import {
  FACET_NAMES,
  HOUSING_PLOTS,
  MAGINCIA_FACETS,
  NORTH_TICKET,
  PUBLIC_GARDENS,
  SOUTH_TICKET,
  type HousingPlot,
} from './_data.ts';
import { payFromBank, payIntoAccount } from '../../economy/_bank.ts';

/**
 * New Magincia, from High Seas: Publish 70 (1 April 2011) began the town
 * again on the ruins of Magincia, with a lottery for its housing plots and
 * gardens for the public. (The bazaar's stalls are bazaar.ts's, the
 * public gardening game/features/plants/index.ts's.)
 *
 * The housing lottery: twenty-two plots on each of Felucca and Trammel, each
 * with a stone where tickets are bought from the bank box. A plot of the
 * north end, towards the beach, is 10,000 a ticket, one ticket to an account
 * for that plot; one of the south end, towards the bank, 2,000, as many as
 * one likes (Publish 70's words: an account may be in the draw of every
 * north plot, a ticket in each, as the notes do not limit it to one). Tickets are not refunded. After
 * thirty days (a setting) the plot's draw is held, each ticket a chance; the
 * winner is told so (1150499) as they come into the game on any character of
 * the account, and claims a writ of lease (1150489) into the pack or, if it
 * is full, the bank (1150500, 1150501). With the writ in the pack or bank,
 * a house may be placed on the plot, as nowhere else in the town; placing it
 * spends the writ, and thirty days after the draw the writ runs out unused.
 * Either way the plot is then let go to the usual rules: anyone may build on
 * it. A spent writ says so ([Expired], 1150487), and is kept as a memento.
 * A draw nobody bought into begins again at once (a setting may instead
 * leave it over with nothing won, until staff begin it again).
 *
 * The town's messages (New Magincia's own, here and for the bazaar): kept for whoever they are for, shown in a window as they arrive
 * or as that one next comes into the game, until read or out of date.
 * Gold owed to someone not in the game (a bazaar bid given back) is kept and
 * put in their bank as they come in.
 *
 * Its two gardeners stand in the public gardens of each facet (Publish 70:
 * "You will be able to find 2 Gardeners"), selling hoes; the system places
 * them, and takes them away with the lottery's stones in an era before.
 *
 * Told as new-magincia.ticket, .drawn, .claimed, .built and .freed; offered
 * as "new-magincia", with `status()` for the panel and the API.
 */

const DAY_MS = 86_400_000;
const STONE = 0x0edd;
const WRIT = 0x14ee;
const WRIT_HUE = 0x9a;
const GOLD = 0x0eed;

/** How a plot stands: its lottery running, drawn and waiting to be claimed or built on, or let go. */
export type PlotState = 'lottery' | 'ended' | 'won' | 'leased' | 'free';

interface PlotRecord {
  /** When its draw is held, while it runs. */
  endsAt?: number;
  /** Tickets by character, and the account each was bought on. */
  tickets: Record<string, number>;
  accounts: Record<string, string>;
  /** Drawn: who won, on which account, and when the right to build ends. */
  winner?: number;
  winnerName?: string;
  winnerAccount?: string;
  expiresAt?: number;
  /** The writ, once claimed. */
  writ?: number;
  /** Let go: anyone may build on it. */
  free?: boolean;
  stone?: number;
}

/** A message of the town's: its heading and words, as the client's own by number or the script's, and when it is no longer worth keeping. */
export interface TownMessage {
  /** Its number among the town's messages, to be read and deleted by. */
  id?: number;
  title?: number | string;
  body: number | string;
  args?: string;
  at: number;
  /** When it expires: a week after it came, unless it says. */
  expires?: number;
}

/** What the system offers under "new-magincia". */
export interface NewMagincia {
  status(): {
    era: boolean;
    map: 'old magincia' | 'new magincia' | null;
    lotteryDays: number;
    plots: {
      plot: string;
      map: number;
      facet: string;
      north: boolean;
      price: number;
      state: PlotState;
      endsAt?: number;
      tickets: number;
      entrants: number;
      winner?: string;
      expiresAt?: number;
    }[];
    gardeners: number;
    messages: number;
  };
  /** Buys tickets for a plot from the bank: why not (a cliloc or words), or nothing once bought. */
  buyTickets(by: Being, map: number, plot: string, count: number): number | string | undefined;
  /** Holds a plot's draw now (staff), or every running one's: how many were drawn. */
  draw(map?: number, plot?: string): number;
  /** Begins a plot's lottery again (staff), or every one not let go: how many. */
  restart(map?: number, plot?: string): number;
  /** Lets a plot go to the usual rules (staff): true if it was not already. */
  free(map: number, plot: string): boolean;
  /**
   * Where a writ of lease takes the recall and gate spells: "This deed functions as a recall rune marked for the
   * location of the plot it represents" (1150483, 1150488), spent or not. Nothing for anything else.
   */
  travelMark(thing: Thing): { map: number; x: number; y: number; z: number } | undefined;
  /** Whether someone may build a house over these tiles: all on a plot whose writ they hold, or all on plots let go. */
  letsBuild(by: Being, map: number, tiles: readonly { x: number; y: number }[]): boolean;
  /** A house has been placed: a writ it used is spent. */
  built(by: Being, map: number, tiles: readonly { x: number; y: number }[]): void;
  /** A message for a character, shown now if they are in the game, or as they come in; kept a week unless it says. */
  message(serial: number, message: Omit<TownMessage, 'at' | 'id'>): void;
  /** A character's messages, soonest to expire first (each with its number). */
  messages(serial: number): TownMessage[];
  /** Deletes one of a character's messages by its number: false if there is no such message. */
  deleteMessage(serial: number, id: number): boolean;
  /** Gold for a character: into their bank now if they are in the game, or as they come in. */
  credit(serial: number, gold: number): void;
  /** The plot a spot is on, if any. */
  plotAt(map: number, x: number, y: number): HousingPlot | undefined;
}

const key = (map: number, id: string): string => `plot:${map}:${id}`;
const inRect = (rect: readonly number[], x: number, y: number): boolean =>
  x >= rect[0]! && y >= rect[1]! && x < rect[0]! + rect[2]! && y < rect[1]! + rect[3]!;
const priceOf = (plot: HousingPlot): number => (plot.north ? NORTH_TICKET : SOUTH_TICKET);
const thousands = (n: number): string => n.toLocaleString('en-US');

// ---- the windows --------------------------------------------------------------------------------------

/** The one kind of window for the lottery's: a stone's, a winner's, a writ's. */
const LOTTERY_WINDOW = windowKind(0x4d47, import.meta.url, "New Magincia's housing lottery");
const MESSAGES_WINDOW = windowKind(0x4d48, import.meta.url, "New Magincia's messages");

/** A message as its windows show it: its heading and words, the client's by number (with what fills their blanks) or the script's; and how long it has left. */
export interface MessageView {
  title?: number | string;
  body: number | string;
  args?: string;
  /** How long until it expires, in milliseconds. */
  expiresIn: number;
}

// The messages' colours: green and light blue (fifteen bits), and the detail's words, blue.
const MESSAGE_GREEN = 0x4bb7;
const MESSAGE_LIGHT_BLUE = 0x4afd;
const MESSAGE_BLUE = 0x110;
const DELETE_HUE = 0x76f2;
/** The green as markup gives it (each of five bits times eight). */
const MESSAGE_GREEN_RGB = '#90E8B8';
const MESSAGE_SPOT = [490, 30] as const;
/** The messages' corner button, which closes or goes back to the little button. */
const MESSAGES_BUTTON = [0x1523, 0x1523] as const;

/** The little window that says how many messages wait: its button opens them. Closed, it comes back while any wait. */
export function messageButton(count: number): Sheet<'list'> {
  return new Sheet<'list'>({
    width: 164,
    height: 32,
    frame: 0,
    kind: MESSAGES_WINDOW,
    at: MESSAGE_SPOT,
  })
    .panel(0, 0, 164, 32, 0x24b8)
    .button(7, 7, 'list', MESSAGES_BUTTON, { id: 1 })
    .cliloc(37, 7, 120, 18, 1150425, { color: MESSAGE_GREEN, args: String(count) }); // ~1_COUNT~ Messages
}

export type MessageListPress = 'wide' | { read: number };
/**
 * The messages listed, soonest to expire first: each its heading (or its
 * words, where it has none) and a button to read it; six to a page, or twelve
 * in the wide list, turned at the top. The corner button goes back to the
 * little one, as closing does.
 */
export function messageList(
  messages: readonly MessageView[],
  wide: boolean,
): Sheet<MessageListPress> {
  const more = wide ? 200 : 0;
  const perPage = wide ? 12 : 6;
  const pages = Math.max(1, Math.ceil(messages.length / perPage));
  const sheet = new Sheet<MessageListPress>({
    width: 314 + more,
    height: 241 + more,
    frame: 0,
    kind: MESSAGES_WINDOW,
    at: MESSAGE_SPOT,
  })
    .panel(0, 0, 314 + more, 241 + more, 0x24b8)
    .button(7, 7, undefined as unknown as MessageListPress, MESSAGES_BUTTON, { id: 0 })
    .button(290 + more, 7, 'wide', wide ? [0x1519, 0x1519] : [0x151a, 0x151a], { id: 1 })
    .cliloc(47, 7, wide ? 460 : 194, 18, 1150425, {
      color: MESSAGE_GREEN,
      args: String(messages.length),
    }); // ~1_COUNT~ Messages
  for (let page = 1; page <= pages; page++) {
    sheet.page(page);
    if (page > 1) sheet.turn(wide ? 446 : 246, 7, page - 1, [0x1458, 0x1458]);
    if (page < pages) sheet.turn(wide ? 468 : 268, 7, page + 1, [0x1459, 0x1459]);
    messages.slice((page - 1) * perPage, page * perPage).forEach((one, n) => {
      const i = (page - 1) * perPage + n;
      const y = 34 + n * 32;
      const head = one.title ?? one.body;
      if (typeof head === 'number')
        sheet.cliloc(47, y, 260 + more, 16, head, {
          color: MESSAGE_LIGHT_BLUE,
          ...(one.title === undefined && one.args !== undefined ? { args: one.args } : {}),
        });
      else sheet.html(40, y, 260 + more, 16, `<BASEFONT COLOR=#94BDEF>${head}</BASEFONT>`);
      sheet.button(7, y, { read: i }, [4029, 4031], { id: 1000 + i });
    });
  }
  return sheet;
}

export type MessageDetailPress = 'list' | 'delete';
/**
 * One message read: its heading in green (or how many there are), its words
 * on a scrolling back, how long it has left, and DELETE NOW. The corner
 * buttons go back to the little window and to the list.
 */
export function messageDetail(one: MessageView, count: number): Sheet<MessageDetailPress> {
  const sheet = new Sheet<MessageDetailPress>({
    width: 414,
    height: 341,
    frame: 0,
    kind: MESSAGES_WINDOW,
    at: MESSAGE_SPOT,
  })
    .panel(0, 0, 414, 341, 0x24b8)
    .button(7, 7, undefined as unknown as MessageDetailPress, MESSAGES_BUTTON, { id: 0 })
    .button(390, 7, 'list', [0x1519, 0x151a], { id: 1 });
  if (typeof one.title === 'number') sheet.cliloc(47, 7, 360, 20, one.title, MESSAGE_GREEN);
  else if (one.title !== undefined)
    sheet.html(47, 7, 360, 150, `<BASEFONT COLOR=${MESSAGE_GREEN_RGB}>${one.title}</BASEFONT>`);
  else sheet.cliloc(47, 7, 360, 18, 1150425, { color: MESSAGE_GREEN, args: String(count) }); // ~1_COUNT~ Messages
  if (typeof one.body === 'number')
    sheet.cliloc(7, 34, 404, 150, one.body, {
      color: MESSAGE_BLUE,
      ...(one.args !== undefined ? { args: one.args } : {}),
      back: true,
      scroll: true,
    });
  else
    sheet.html(7, 34, 404, 150, `<BASEFONT COLOR=#004284>${one.body}</BASEFONT>`, {
      back: true,
      scroll: true,
    });
  const minutes = Math.max(0, Math.floor(one.expiresIn / 60_000));
  return sheet
    .cliloc(7, 194, 400, 18, 1150432, {
      color: MESSAGE_GREEN,
      args: `${Math.floor(minutes / 1440)}\t${Math.floor(minutes / 60) % 24}\t${minutes % 60}`,
    }) // This message will expire in ~1_DAYS~ days, ~2_HOURS~ hours, and ~3_MIN~ minutes.
    .cliloc(47, 212, 360, 22, 1150433, DELETE_HUE) // DELETE NOW
    .button(7, 212, 'delete', [4005, 4007], { id: 2 });
}

/** A plot's lottery, as its stone shows it to someone. */
export interface LotView {
  facet: string;
  plot: string;
  sold: number;
  /** A plot of the north end: one ticket to an account. */
  north: boolean;
  /** Their own tickets. */
  mine: number;
  price: number;
  /** Whether they may buy (another) ticket. */
  mayBuy: boolean;
  /** Whole days left before the draw. */
  days: number;
}
export type LotPress = 'one' | 'many';

/** The lottery's colours: its headings' blue, the client's white, and the salmon of what is filled in. */
const LOT_BLUE = 0x02ff; // #00BFFF
const LOT_WHITE = 0x7fff;
const lotValue = (words: string): string => `<BASEFONT COLOR=#E9967A>${words}</BASEFONT>`;

/**
 * A lottery stone, as the game draws it: the plot, the tickets sold, one's own and the odds, the
 * price, and the buying (a north plot's one ticket, or so many typed), on the game's own backing.
 */
export function lotWindow(view: LotView): Sheet<LotPress> {
  const sheet = new Sheet<LotPress>({
    width: 350,
    height: 380,
    frame: 0,
    kind: LOTTERY_WINDOW,
    at: [75, 75],
  })
    .panel(0, 0, 350, 380, 9500)
    .cliloc(10, 10, 200, 20, 1150460, LOT_BLUE) // New Magincia Housing Lottery
    .cliloc(10, 50, 75, 20, 1150461, LOT_BLUE) // This Facet:
    .html(170, 50, 100, 16, `<BASEFONT COLOR=#FFFFFF>${view.facet}</BASEFONT>`)
    .cliloc(10, 70, 75, 20, 1150462, LOT_BLUE) // This Plot:
    .html(170, 70, 100, 16, lotValue(view.plot))
    .cliloc(10, 95, 130, 20, 1150463, LOT_BLUE) // Total Tickets Sold:
    .html(170, 95, 100, 16, lotValue(String(view.sold)))
    // Each account holder may purchase 1 ticket only. / ... an unlimited number of tickets.
    .cliloc(10, 110, 320, 40, view.north ? 1150464 : 1150465, LOT_WHITE)
    .cliloc(10, 160, 90, 20, 1150466, LOT_BLUE) // Your Tickets:
    .html(170, 160, 100, 20, lotValue(String(view.mine)));
  if (view.mine === 0)
    sheet.cliloc(10, 175, 320, 40, 1150467, LOT_WHITE); // You have not bought a ticket, so you have no chance of winning this plot.
  else
    sheet.cliloc(10, 175, 320, 40, 1150468, {
      color: LOT_WHITE,
      args: String(Math.floor(view.sold / view.mine)),
    }); // Your chances of winning this plot are currently about 1 in ~1_ODDS~
  sheet
    .cliloc(10, 225, 115, 20, 1150472, LOT_BLUE) // Price Per Ticket:
    .html(170, 225, 100, 20, lotValue(thousands(view.price)));
  if (!view.north)
    sheet
      .button(310, 245, 'many', [4005, 4007], { id: 1 })
      .tiled(170, 245, 130, 20, 3004)
      .entry(172, 245, 126, 'count', '', { hue: 0, limit: 6 })
      .cliloc(10, 245, 100, 20, 1150477, LOT_BLUE); // Buy Tickets
  else if (view.mayBuy)
    sheet
      .button(125, 245, 'one', [4014, 4007], { id: 2 })
      .cliloc(165, 242, 100, 20, 1150469, LOT_BLUE); // Buy Ticket
  else sheet.cliloc(10, 240, 320, 40, 1150475, LOT_WHITE); // You may not purchase another ticket for this plot's lottery.
  sheet.cliloc(10, 300, 320, 40, 1150476, LOT_WHITE); // Ticket purchases are NONREFUNDABLE. Odds of winning may vary.
  if (view.days > 0)
    sheet.cliloc(10, 340, 320, 20, 1150504, { color: LOT_WHITE, args: String(view.days) }); // There are ~1_DAYS~ days left before the drawing.
  else sheet.cliloc(10, 340, 320, 20, 1150503, LOT_WHITE); // The lottery drawing will happen in less than 1 day.
  return sheet;
}

/** The winner's window, as the game sends it: the writ of lease to claim (1150499, CLAIM DEED). */
export const writOffer = (view: { plot: string; facet: string; x: number; y: number }) =>
  classicOffer({
    width: 424,
    height: 351,
    kind: LOTTERY_WINDOW,
    at: [75, 75],
    parts: [
      { x: 0, y: 0, panel: [424, 351], art: 9500 },
      { x: 5, y: 10, picture: 5411 },
      { x: 170, y: 13, cliloc: 1150484, width: 150, height: 16, color: 0x7fff }, // WRIT OF LEASE
      {
        x: 10,
        y: 40,
        cliloc: 1150499,
        width: 404,
        height: 180,
        back: true,
        scroll: true,
        args: `${view.plot}\t${view.facet}\t${view.x} ${view.y}`,
      },
      { x: 5, y: 235, take: true, art: [4005, 4007] },
      { x: 50, y: 235, cliloc: 1150498, width: 150, height: 16, color: 0x7fff }, // CLAIM DEED
    ],
  });

/** A writ of lease, read: the plot, where it is, and whether the writ is spent or how long it has. */
export interface WritView {
  plot: string;
  facet: string;
  /** The shard's name, as the server list shows it. */
  shard: string;
  x: number;
  y: number;
  expired: boolean;
  /** Days before it runs out unused. */
  days: number;
}

/**
 * A writ read, as the client draws it: the parchment, WRIT OF LEASE, and the
 * client's own words of what it entitles one to, or did (1150483, 1150488),
 * filled with the plot, facet, shard, days left and where the plot lies.
 */
export const writReader = (view: WritView): Sheet<never> =>
  reader({
    width: 285,
    height: 280,
    kind: LOTTERY_WINDOW,
    at: [100, 100],
    panel: { art: 9380 },
    title: { x: 90, y: 5, cliloc: 1150484, width: 200, height: 16, color: 1 }, // WRIT OF LEASE
    body: {
      x: 38,
      y: 55,
      cliloc: view.expired ? 1150488 : 1150483,
      args: [
        view.plot,
        view.facet,
        view.shard,
        view.expired ? '' : String(view.days),
        `${view.x} ${view.y}`,
      ].join('	'),
      color: 1,
      width: 215,
      height: 178,
      scroll: true,
    },
  });

const LOT: LotView = {
  facet: 'Felucca',
  plot: 'C-1',
  sold: 37,
  north: false,
  mine: 4,
  price: SOUTH_TICKET,
  mayBuy: true,
  days: 12,
};
previews(
  'magincia lottery stone',
  {
    'a south plot': () => lotWindow(LOT),
    'a north plot, not yet bought': () =>
      lotWindow({ ...LOT, plot: 'C-2', north: true, mine: 0, price: NORTH_TICKET }),
    'a north plot, bought': () =>
      lotWindow({ ...LOT, plot: 'C-2', north: true, mine: 1, mayBuy: false, days: 0 }),
  },
  {
    description: "A New Magincia housing lottery stone: the plot's draw, and its tickets bought.",
    file: import.meta.url,
  },
);
const SAMPLE_WRIT = { plot: 'C-1', facet: 'Felucca', shard: 'UOJS', x: 3686, y: 2125 };
previews(
  'writ of lease',
  { won: () => writOffer(SAMPLE_WRIT) },
  {
    description: "A New Magincia plot's draw won: the winner's window to claim its writ of lease.",
    file: import.meta.url,
  },
);
previews(
  'writ of lease read',
  {
    'with days to run': () => writReader({ ...SAMPLE_WRIT, expired: false, days: 21 }),
    spent: () => writReader({ ...SAMPLE_WRIT, expired: true, days: 0 }),
  },
  {
    description: 'A writ of lease read: the plot it entitles one to build on, or did.',
    file: import.meta.url,
  },
);
const MESSAGES: MessageView[] = [
  { title: 'Stall A-1', body: 1150430, args: 'A-1\tFelucca', expiresIn: 6 * DAY_MS + 5_000_000 },
  { body: 'The broker of your stall has been paid.', expiresIn: 5 * DAY_MS },
  { title: 1150676, body: 1150674, expiresIn: 7 * DAY_MS - 60_000 },
  { title: 'Stall B-3', body: sample.words(1), expiresIn: 2 * DAY_MS },
  ...['C-1', 'C-2', 'D-4', 'E-1', 'E-2'].map((stall) => ({
    title: `Stall ${stall}`,
    body: 1150430,
    args: `${stall}\tTrammel`,
    expiresIn: DAY_MS,
  })),
];
previews(
  'magincia messages',
  {
    'the button': {
      draw: () => messageButton(MESSAGES.length),
      leads: { list: 'the list' },
    },
    'the list': {
      draw: () => messageList(MESSAGES, false),
      leads: (pressed) =>
        pressed === 'wide'
          ? 'the list, wide'
          : typeof pressed === 'object'
            ? 'a message read'
            : undefined,
    },
    'the list, wide': () => messageList(MESSAGES, true),
    'a message read': {
      draw: () => messageDetail(MESSAGES[0]!, MESSAGES.length),
      leads: { list: 'the list' },
    },
    'one with no heading': () => messageDetail(MESSAGES[1]!, MESSAGES.length),
  },
  {
    description:
      "New Magincia's messages for a player (the lottery's, the bazaar's, the vaults'), as the game draws them: the little button that says how many wait, their list, and one read, with when it expires and DELETE NOW.",
    file: import.meta.url,
  },
);

const newMagincia = system(
  'new-magincia',
  ({ engine, shard, store, provide, settings, every, onLogin, command }) => {
    const mine = settings({
      lotteryDays: {
        label: 'Days a plot lottery runs',
        help: "Publish 70's lotteries ran thirty days before the draw.",
        type: 'number',
        default: 30,
        min: 1,
        max: 90,
        unit: 'days',
      },
      writDays: {
        label: 'Days a writ of lease lasts',
        help: 'How long a winner has to build on the plot before it is let go to the usual rules.',
        type: 'number',
        default: 30,
        min: 1,
        max: 90,
        unit: 'days',
      },
      restartUnsold: {
        label: 'Begin again a lottery nobody bought into',
        help: 'On (as the game did): a draw without tickets begins again at once. Off: it ends with nothing won until staff begin it again.',
        type: 'boolean',
        default: true,
      },
    });

    const facets = (): number[] =>
      MAGINCIA_FACETS.filter((map) => engine.maps().some((one) => one.id === map));
    const fits = (map: number, x: number, y: number): boolean => {
      const size = engine.maps().find((one) => one.id === map);
      return size !== undefined && x < size.width && y < size.height;
    };
    const read = (map: number, plot: HousingPlot): PlotRecord =>
      store.get<PlotRecord>(key(map, plot.id)) ?? { tickets: {}, accounts: {} };
    const write = (map: number, plot: HousingPlot, record: PlotRecord): void =>
      store.set(key(map, plot.id), record);
    const plotNamed = (id: string | undefined): HousingPlot | undefined =>
      HOUSING_PLOTS.find((one) => one.id.toLowerCase() === id?.toLowerCase());

    function stateOf(record: PlotRecord): PlotState {
      if (record.free) return 'free';
      if (record.winner !== undefined) return record.writ !== undefined ? 'leased' : 'won';
      return record.endsAt !== undefined ? 'lottery' : 'ended';
    }
    const sold = (record: PlotRecord): number =>
      Object.values(record.tickets).reduce((sum, n) => sum + n, 0);

    // ---- messages and gold owed --------------------------------------------------------

    /** How long a message is kept, unless it says: a week. */
    const MESSAGE_KEPT_MS = 7 * 86_400_000;
    const expiryOf = (one: TownMessage): number => one.expires ?? one.at + MESSAGE_KEPT_MS;
    function keepMessages(serial: number, list: readonly TownMessage[]): void {
      if (list.length > 0) store.set(`messages:${serial}`, list);
      else store.delete(`messages:${serial}`);
    }
    function nextMessageId(): number {
      const id = (store.get<number>('messageId') ?? 0) + 1;
      store.set('messageId', id);
      return id;
    }
    /** Someone's messages, soonest to expire first: those expired let go, and those kept with no number (from before messages had them) given one. */
    function messagesOf(serial: number): (TownMessage & { id: number })[] {
      const kept = store.get<TownMessage[]>(`messages:${serial}`) ?? [];
      let changed = false;
      const list = kept.flatMap((one): (TownMessage & { id: number })[] => {
        if (expiryOf(one) <= Date.now()) {
          changed = true;
          return [];
        }
        if (one.id !== undefined) return [one as TownMessage & { id: number }];
        changed = true;
        return [{ ...one, id: nextMessageId() }];
      });
      if (changed) keepMessages(serial, list);
      return list.sort((a, b) => expiryOf(a) - expiryOf(b));
    }
    const viewOf = (one: TownMessage): MessageView => ({
      ...(one.title !== undefined ? { title: one.title } : {}),
      body: one.body,
      ...(one.args !== undefined ? { args: one.args } : {}),
      expiresIn: expiryOf(one) - Date.now(),
    });

    /**
     * The messages' windows are one kind, one open at a time: a window taken
     * away for the next is no close of the player's (only the last shown is
     * answered).
     */
    const shownTo = new Map<number, number>();
    function present<T>(
      who: Being,
      sheet: Sheet<T>,
      then: (answer: Answer<T> | undefined) => void,
    ): void {
      const token = (shownTo.get(who.serial) ?? 0) + 1;
      shownTo.set(who.serial, token);
      sheet.showThen(who, (answer) => {
        if (shownTo.get(who.serial) === token) then(answer);
      });
    }
    /** The little button, while any messages wait; closed, it comes back (as the game's does), but not to one gone from the game. */
    function showMessages(who: Being): void {
      const list = messagesOf(who.serial);
      if (list.length === 0 || !who.connected) return;
      present(who, messageButton(list.length), (answer) =>
        answer ? showMessageList(who, false) : showMessages(who),
      );
    }
    function showMessageList(who: Being, wide: boolean): void {
      const list = messagesOf(who.serial);
      if (list.length === 0 || !who.connected) return;
      present(who, messageList(list.map(viewOf), wide), (answer) => {
        if (!answer) return showMessages(who);
        if (answer.pressed === 'wide') return showMessageList(who, !wide);
        const one = list[answer.pressed.read];
        if (one) showMessage(who, one.id, wide);
        else showMessageList(who, wide);
      });
    }
    function showMessage(who: Being, id: number, wide: boolean): void {
      const list = messagesOf(who.serial);
      const one = list.find((each) => each.id === id);
      if (!one) return showMessageList(who, wide);
      present(who, messageDetail(viewOf(one), list.length), (answer) => {
        if (!answer) return showMessages(who);
        if (answer.pressed === 'delete') deleteMessage(who.serial, id);
        showMessageList(who, wide);
      });
    }

    function message(serial: number, one: Omit<TownMessage, 'at' | 'id'>): void {
      const at = Date.now();
      keepMessages(serial, [
        ...messagesOf(serial),
        { ...one, at, id: nextMessageId(), expires: one.expires ?? at + MESSAGE_KEPT_MS },
      ]);
      const who = shard.being(serial);
      if (who?.connected) showMessages(who);
    }
    /** Deletes one of someone's messages: false if they have no such message. */
    function deleteMessage(serial: number, id: number): boolean {
      const list = messagesOf(serial);
      const rest = list.filter((one) => one.id !== id);
      if (rest.length === list.length) return false;
      keepMessages(serial, rest);
      return true;
    }
    // Messages past their time are let go, whether or not anyone looks.
    every(60, () => {
      for (const key of store.keys())
        if (key.startsWith('messages:')) messagesOf(Number(key.slice('messages:'.length)));
    });

    function credit(serial: number, gold: number): void {
      if (gold <= 0) return;
      const who = shard.being(serial);
      if (who?.isPlayer) return deposit(who, gold);
      store.set(`credit:${serial}`, (store.get<number>(`credit:${serial}`) ?? 0) + gold);
    }
    function deposit(who: Being, gold: number): void {
      // From Time of Legends, into the account.
      if (payIntoAccount(who, gold)) return;
      const bank = who.bankBox;
      for (let left = gold; left > 0; left -= 60_000) bank.add(GOLD, Math.min(60_000, left));
    }

    // ---- the plots ---------------------------------------------------------------------

    function placeStone(map: number, plot: HousingPlot, record: PlotRecord): void {
      const [x, y, z] = plot.stone;
      const standing = record.stone !== undefined ? shard.thing(record.stone) : undefined;
      if (standing) {
        // One laid where the map was misread (at the ground, under the plot's height) is put back up on its spot.
        if (standing.map === map && (standing.spot?.z ?? z) < z - 4)
          standing.place({ map, x, y, z });
        return;
      }
      if (!fits(map, x, y)) return;
      const stone = shard.create('magincia plot stone', { map, x, y, z });
      if (!stone) return;
      stone.setFixed(true);
      stone.set('plot', plot.id);
      stone.rename(`lot ${plot.id}`);
      record.stone = stone.serial;
    }
    function takeStone(record: PlotRecord): void {
      if (record.stone !== undefined) shard.thing(record.stone)?.remove();
      delete record.stone;
    }

    function begin(map: number, plot: HousingPlot): void {
      const record = read(map, plot);
      if (record.free) return;
      takeWrit(record);
      const fresh: PlotRecord = {
        tickets: {},
        accounts: {},
        endsAt: Date.now() + mine.lotteryDays * DAY_MS,
        ...(record.stone !== undefined ? { stone: record.stone } : {}),
      };
      placeStone(map, plot, fresh);
      write(map, plot, fresh);
    }
    const takeWrit = (record: PlotRecord): void => {
      const writ = record.writ !== undefined ? shard.thing(record.writ) : undefined;
      if (writ) expireWrit(writ);
    };

    function letGo(map: number, plot: HousingPlot, why: 'expired' | 'built' | 'staff'): boolean {
      const record = read(map, plot);
      if (record.free) return false;
      takeWrit(record);
      takeStone(record);
      write(map, plot, { tickets: {}, accounts: {}, free: true });
      shard.emit('freed', { plot: plot.id, map, why });
      return true;
    }

    function drawOne(map: number, plot: HousingPlot): boolean {
      const record = read(map, plot);
      if (record.endsAt === undefined || record.free) return false;
      const entries = Object.entries(record.tickets).filter(([, n]) => n > 0);
      const total = entries.reduce((sum, [, n]) => sum + n, 0);
      delete record.endsAt;
      if (total === 0) {
        write(map, plot, record);
        if (mine.restartUnsold) begin(map, plot);
        return true;
      }
      let roll = Math.floor(Math.random() * total);
      const [serialText] = entries.find(([, n]) => (roll -= n) < 0) ?? entries[0]!;
      const winner = Number(serialText);
      const won: PlotRecord = {
        tickets: {},
        accounts: {},
        winner,
        winnerName: shard.nameOf(winner) ?? 'someone',
        ...(record.accounts[serialText] ? { winnerAccount: record.accounts[serialText] } : {}),
        expiresAt: Date.now() + mine.writDays * DAY_MS,
        ...(record.stone !== undefined ? { stone: record.stone } : {}),
      };
      write(map, plot, won);
      shard.emit('drawn', {
        plot: plot.id,
        map,
        winner,
        name: won.winnerName,
        tickets: total,
      });
      // Whoever won is told as they are in the game on any character of the account.
      for (const who of shard.players()) if (winsOn(who, won)) offerWrit(who, map, plot);
      return true;
    }
    const winsOn = (who: Being, record: PlotRecord): boolean =>
      record.winner !== undefined &&
      record.writ === undefined &&
      (who.serial === record.winner ||
        (record.winnerAccount !== undefined && who.account === record.winnerAccount));

    /** The winner's window: the writ to claim (1150499, CLAIM DEED). */
    function offerWrit(who: Being, map: number, plot: HousingPlot): void {
      const [x, y] = plot.bounds;
      writOffer({ plot: plot.id, facet: FACET_NAMES[map] ?? String(map), x, y }).showThen(
        who,
        (answer) => {
          if (answer?.pressed !== true) return;
          claim(who, map, plot);
          // One who has won another plot besides is offered its writ next.
          const next = wonBy(who);
          if (next && !(next[0] === map && next[1] === plot)) offerWrit(who, next[0], next[1]);
        },
      );
    }
    /** A plot someone has won whose writ they have not yet claimed, if any. */
    function wonBy(who: Being): [number, HousingPlot] | undefined {
      for (const map of facets())
        for (const plot of HOUSING_PLOTS) if (winsOn(who, read(map, plot))) return [map, plot];
      return undefined;
    }

    function claim(who: Being, map: number, plot: HousingPlot): void {
      const record = read(map, plot);
      if (!winsOn(who, record)) return;
      const inPack = who.pack?.fits(WRIT, 1) === true;
      const made = (inPack ? who.pack : who.bankBox)?.add('writ of lease', 1);
      if (!made) return;
      made.set('plot', plot.id);
      made.set('facet', map);
      made.set('expiresAt', record.expiresAt);
      // The deed has been placed in your backpack. / Your backpack is full, so the deed has been placed in your bank box.
      who.tellCliloc(inPack ? 1150500 : 1150501);
      write(map, plot, { ...record, writ: made.serial });
      shard.emit('claimed', { ...engine.describe(who), plot: plot.id, map });
    }

    function expireWrit(writ: Thing): void {
      writ.set('expired', true);
      writ.set('expiresAt', undefined);
    }

    // ---- tickets -----------------------------------------------------------------------

    function buyTickets(
      by: Being,
      map: number,
      id: string,
      count: number,
    ): number | string | undefined {
      const plot = plotNamed(id);
      if (!plot) return 'There is no such plot.';
      const record = read(map, plot);
      if (stateOf(record) !== 'lottery') return 'The lottery for this lot has ended.';
      if (plot.north) {
        count = 1;
        const account = by.account;
        if (
          record.tickets[by.serial] ||
          (account !== undefined && Object.values(record.accounts).includes(account))
        )
          return 1150475; // You may not purchase another ticket for this plot's lottery.
      }
      if (!Number.isInteger(count) || count <= 0) return 'That is not a number of tickets.';
      const price = priceOf(plot);
      const total = price * count;
      const args = `${count}\t${price}\t${total}`;
      engine.showBankBox(by);
      if (!payFromBank(by, total)) {
        by.tellCliloc(1150479, undefined, { args }); // ... You do not have the required funds in your bank box to make the purchase.
        return 1150479;
      }
      record.tickets[by.serial] = (record.tickets[by.serial] ?? 0) + count;
      if (by.account !== undefined) record.accounts[by.serial] = by.account;
      write(map, plot, record);
      by.tellCliloc(1150480, undefined, { args }); // ... The funds have been withdrawn from your bank box and your ticket purchase has been recorded.
      shard.emit('ticket', {
        ...engine.describe(by),
        plot: plot.id,
        map,
        tickets: count,
        gold: total,
      });
      return undefined;
    }

    /** A stone's window: the plot, the tickets sold, one's own and the odds, and the buying. */
    function stoneWindow(by: Being, stone: Thing): void {
      const plot = plotNamed(stone.data['plot'] as string | undefined);
      const map = stone.map ?? by.map;
      if (!plot || !engine.era.atLeast('hs')) return;
      if (!stone.spot || by.map !== map || by.distanceTo({ map, ...stone.spot }) > 4)
        return by.tellCliloc(500446); // That is too far away.
      const record = read(map, plot);
      const state = stateOf(record);
      if (state !== 'lottery')
        return by.tell(
          state === 'ended'
            ? 'The lottery for this lot has expired.  Check back soon!'
            : 'The lottery for this lot has ended.',
        );
      const total = sold(record);
      const mineNow = record.tickets[by.serial] ?? 0;
      const days = Math.floor(((record.endsAt ?? 0) - Date.now()) / DAY_MS);
      const mayBuy =
        !plot.north ||
        (mineNow === 0 &&
          (by.account === undefined || !Object.values(record.accounts).includes(by.account)));
      lotWindow({
        facet: FACET_NAMES[map] ?? String(map),
        plot: plot.id,
        sold: total,
        north: plot.north,
        mine: mineNow,
        price: priceOf(plot),
        mayBuy,
        days,
      }).showThen(by, (answer) => {
        if (!answer || !stone.exists) return;
        if (!stone.spot || by.map !== map || by.distanceTo({ map, ...stone.spot }) > 4)
          return by.tellCliloc(500446); // That is too far away.
        const count = answer.pressed === 'one' ? 1 : Number(answer.typed('count'));
        const no = buyTickets(by, map, plot.id, count);
        if (typeof no === 'string') by.tell(no);
        else if (typeof no === 'number' && no !== 1150479) by.tellCliloc(no);
      });
    }

    // ---- building ------------------------------------------------------------------------

    function plotAt(map: number, x: number, y: number): HousingPlot | undefined {
      if (!facets().includes(map)) return undefined;
      return HOUSING_PLOTS.find((plot) => inRect(plot.bounds, x, y));
    }
    /** A writ someone holds for a plot, in their pack or bank, not spent. */
    function writHeld(by: Being, map: number, plot: HousingPlot): Thing | undefined {
      const record = read(map, plot);
      if (record.writ === undefined || record.free) return undefined;
      const writ = shard.thing(record.writ);
      if (!writ || writ.data['expired'] === true) return undefined;
      const held =
        (by.pack && writ.isWithin(by.pack)) || (by.bankIfAny && writ.isWithin(by.bankIfAny));
      return held ? writ : undefined;
    }
    function letsBuild(
      by: Being,
      map: number,
      tiles: readonly { x: number; y: number }[],
    ): boolean {
      if (!engine.era.atLeast('hs') || tiles.length === 0) return false;
      const plots = tiles.map((tile) => plotAt(map, tile.x, tile.y));
      if (plots.some((one) => one === undefined)) return false;
      const first = plots[0]!;
      if (plots.every((one) => one === first) && writHeld(by, map, first)) return true;
      return plots.every((one) => read(map, one!).free === true);
    }
    function built(by: Being, map: number, tiles: readonly { x: number; y: number }[]): void {
      const plot = tiles.length > 0 ? plotAt(map, tiles[0]!.x, tiles[0]!.y) : undefined;
      if (!plot || !writHeld(by, map, plot)) return;
      shard.emit('built', { ...engine.describe(by), plot: plot.id, map });
      letGo(map, plot, 'built');
    }

    // ---- the gardeners -----------------------------------------------------------------

    /** A gardener by a serial kept, while it lives: saved, it is there after a restart too. */
    const gardener = (serial: number): Creature | undefined => shard.creature(serial, 'gardener');
    function placeGardeners(): number {
      const kept = (store.get<number[]>('gardeners') ?? []).filter((serial) => gardener(serial));
      const want = facets().flatMap((map) =>
        PUBLIC_GARDENS.map(([x, y, w, h]) => ({
          map,
          x: x + Math.floor(w / 2),
          y: y + Math.floor(h / 2),
        })),
      );
      for (const spot of want) {
        if (!fits(spot.map, spot.x, spot.y)) continue;
        const near = kept.some((serial) => {
          const one = gardener(serial);
          return one !== undefined && one.map === spot.map && one.distanceTo(spot) <= 12;
        });
        if (near) continue;
        const z = engine.standableZ(spot) ?? 20;
        const made = shard.spawn('gardener', { ...spot, z });
        if (made) kept.push(made.serial);
      }
      store.set('gardeners', kept);
      return kept.length;
    }
    function takeAll(): void {
      for (const serial of store.get<number[]>('gardeners') ?? []) {
        const one = gardener(serial);
        if (one) engine.remove(one);
      }
      store.delete('gardeners');
      for (const map of MAGINCIA_FACETS)
        for (const plot of HOUSING_PLOTS) {
          const record = store.get<PlotRecord>(key(map, plot.id));
          if (record) {
            takeStone(record);
            write(map, plot, record);
          }
        }
    }

    // ---- the era -------------------------------------------------------------------------

    if (engine.era.atLeast('hs')) {
      for (const map of facets())
        for (const plot of HOUSING_PLOTS) {
          const record = store.get<PlotRecord>(key(map, plot.id));
          if (!record) begin(map, plot);
          else if (stateOf(record) !== 'free') {
            placeStone(map, plot, record);
            write(map, plot, record);
          }
        }
      placeGardeners();
    } else takeAll();

    every(60, () => {
      if (!engine.era.atLeast('hs')) return;
      for (const map of facets())
        for (const plot of HOUSING_PLOTS) {
          const record = read(map, plot);
          if (record.endsAt !== undefined && record.endsAt <= Date.now()) drawOne(map, plot);
          else if (record.expiresAt !== undefined && record.expiresAt <= Date.now() && !record.free)
            letGo(map, plot, 'expired');
        }
    });

    onLogin((who) => {
      const owed = store.get<number>(`credit:${who.serial}`);
      if (owed) {
        store.delete(`credit:${who.serial}`);
        deposit(who, owed);
        who.tell(
          `${thousands(owed)} gold owed you by the New Magincia Bazaar has been put in your bank box.`,
        );
      }
      showMessages(who);
      if (!engine.era.atLeast('hs')) return;
      const won = wonBy(who);
      if (won) offerWrit(who, won[0], won[1]);
    });

    command('lottos', {
      access: 'gm',
      help: "lists New Magincia's housing plots and how each lottery stands",
      run(by) {
        for (const one of status().plots)
          by.tell(
            `${one.facet} ${one.plot}: ${one.state}${one.state === 'lottery' ? `, ${one.tickets} tickets by ${one.entrants}` : ''}${one.winner ? `, won by ${one.winner}` : ''}`,
          );
      },
    });

    function status(): ReturnType<NewMagincia['status']> {
      return {
        era: engine.era.atLeast('hs'),
        map: engine.maginciaOnMap ?? null,
        lotteryDays: mine.lotteryDays,
        plots: facets().flatMap((map) =>
          HOUSING_PLOTS.map((plot) => {
            const record = read(map, plot);
            return {
              plot: plot.id,
              map,
              facet: FACET_NAMES[map] ?? String(map),
              north: plot.north,
              price: priceOf(plot),
              state: stateOf(record),
              ...(record.endsAt !== undefined ? { endsAt: record.endsAt } : {}),
              tickets: sold(record),
              entrants: Object.keys(record.tickets).length,
              ...(record.winnerName ? { winner: record.winnerName } : {}),
              ...(record.expiresAt !== undefined ? { expiresAt: record.expiresAt } : {}),
            };
          }),
        ),
        gardeners: (store.get<number[]>('gardeners') ?? []).filter((one) => gardener(one)).length,
        messages: store.keys().filter((one) => one.startsWith('messages:')).length,
      };
    }

    const pick = (map?: number, id?: string): [number, HousingPlot][] =>
      facets()
        .filter((one) => map === undefined || one === map)
        .flatMap((one) =>
          HOUSING_PLOTS.filter((plot) => id === undefined || plot.id === plotNamed(id)?.id).map(
            (plot): [number, HousingPlot] => [one, plot],
          ),
        );

    provide('new-magincia', {
      status,
      buyTickets,
      draw: (map, id) =>
        pick(map, id).filter(
          ([one, plot]) => stateOf(read(one, plot)) === 'lottery' && drawOne(one, plot),
        ).length,
      restart: (map, id) =>
        pick(map, id).filter(([one, plot]) => {
          if (read(one, plot).free) return false;
          begin(one, plot);
          return true;
        }).length,
      free: (map, id) => {
        const plot = plotNamed(id);
        return plot !== undefined && letGo(map, plot, 'staff');
      },
      travelMark,
      letsBuild,
      built,
      message,
      messages: messagesOf,
      deleteMessage,
      credit,
      plotAt,
      // For the items below.
      stoneWindow,
      writTooltip,
      writWindow,
    } satisfies NewMagincia & Record<string, unknown>);

    function travelMark(
      thing: Thing,
    ): { map: number; x: number; y: number; z: number } | undefined {
      if (thing.kind !== 'writ of lease') return undefined;
      const plot = plotNamed(thing.data['plot'] as string | undefined);
      const map = Number(thing.data['facet']);
      if (!plot || !Number.isInteger(map)) return undefined;
      // The plot's north-west corner, at the height one stands there.
      const [x, y] = plot.bounds;
      return { map, x, y, z: engine.standableZ({ map, x, y }) ?? 0 };
    }

    function writTooltip(writ: Thing): TooltipLine[] {
      const map = Number(writ.data['facet']);
      return [
        { cliloc: 1150547, args: String(writ.data['plot'] ?? 'Unknown') }, // Lot: ~1_LOTNAME~
        { cliloc: map === 1 ? 1150549 : 1150548 }, // Facet: Trammel / Felucca
        { cliloc: 1150546, args: engine.shardName }, // Shard: ~1_SHARDNAME~
        ...(writ.data['expired'] === true ? [{ cliloc: 1150487 }] : []), // [Expired]
      ];
    }
    /** A writ read: what it entitles one to, or did. */
    function writWindow(writ: Thing, by: Being): void {
      const plot = plotNamed(writ.data['plot'] as string | undefined);
      if (!plot) return;
      const map = Number(writ.data['facet']);
      const [x, y] = plot.bounds;
      writReader({
        plot: plot.id,
        facet: String(FACET_NAMES[map]),
        shard: engine.shardName,
        x,
        y,
        expired: writ.data['expired'] === true,
        days: Math.max(0, Math.ceil((Number(writ.data['expiresAt'] ?? 0) - Date.now()) / DAY_MS)),
      }).showThen(by, () => undefined);
    }
  },
  {
    about:
      "New Magincia's housing lottery, from High Seas: twenty-two plots on each facet, tickets bought at their stones, a draw after thirty days, and the winner's writ of lease to build there; the town's messages; its gardeners.",
    since: 'hs',
  },
);

type Own = NewMagincia & {
  stoneWindow(by: Being, stone: Thing): void;
  writTooltip(writ: Thing): TooltipLine[];
  writWindow(writ: Thing, by: Being): void;
};
const own = (thing: Thing): Own | undefined => thing.engine.service<Own>('new-magincia');

export default [
  newMagincia,
  item('magincia plot stone', {
    name: 'a lottery stone',
    graphic: STONE,
    since: 'hs',
    reach: 4,
    onUse: (stone, by) => own(stone)?.stoneWindow(by, stone),
    tooltip: (stone) => [{ cliloc: 1150494, args: String(stone.data['plot'] ?? 'Unknown') }], // lot ~1_PLOTID~
  }),
  item('writ of lease', {
    name: 'a writ of lease',
    graphic: WRIT,
    hue: WRIT_HUE,
    since: 'hs',
    onCreate: (writ) => writ.set('weight', 1),
    onUse(writ, by) {
      const at = writ.holder ? undefined : writ.spot;
      if (at && by.distanceTo({ map: writ.map ?? by.map, ...at }) > 2) return by.tellCliloc(500446);
      own(writ)?.writWindow(writ, by);
    },
    tooltip: (writ) => own(writ)?.writTooltip(writ) ?? [],
  }),
];
