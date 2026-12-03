import { system, type Being, type SpawnerSpec } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../../_ui/index.ts';
import type { Books } from '../../items/books.ts';
import type { Flying } from '../../people/flying.ts';
import {
  BROWN_TENT,
  CASINO_AREA,
  CASINO_MAP,
  HOUSE_RULES,
  SPOTS,
  WHITE_TENT,
  type TentPiece,
} from './_data.ts';
import { bankBalance, payFromBank, payIntoAccount } from '../../economy/_bank.ts';

/**
 * Fortune's Fire Resort and Casino, from High Seas: on the northern beach of
 * Trammel's Fire Island, at the foot of its volcano. It opened with Publish 78
 * (31 August 2012) with two dice games, Chuckles' Luck and Hi-Middle-Lo; the
 * third, Dice Rider, came with Publish 79 (27 November 2012). Both are of High
 * Seas' years, so a High Seas world has all three.
 *
 * - Chips: a casino cashier, double-clicked from within three paces, sells
 *   chips at 100 gold each, taken from the bank box (1153183, 1153178 where
 *   there is not so much), and buys them back at the same price, the gold
 *   put in the bank box (1060397). A player's chips are kept with them.
 * - The games: a dealer, double-clicked from within three paces, opens their
 *   table. A bet is taken off the chips as it is placed (more than one has,
 *   or none, is "Invalid bet amount entered", 1153380); the player is seen
 *   to bet (1153375), the dealer rolls three seconds later (1153391) and
 *   rakes the bet in (1153376) or pays out (1153377), and a moment after the
 *   table shows how it went. A win gives back the bet as well as what it won.
 *   - Chuckles' Luck: a bet on a number, one to six; three dice. The bet is
 *     won once for each die that shows the number.
 *   - Hi-Middle-Lo: a bet on High (a total of 11 or more), Middle (9 to 12),
 *     Low (10 or less) or Outside (4 to 6, or 15 to 17); three dice. High,
 *     Middle and Low pay even money, Outside 5 to 1, and three of a kind
 *     loses every bet (1153398).
 *   - Dice Rider (from Publish 79): one amount, bet three times over; three
 *     dice are rolled, and the player may pull one bet back or let it ride; a
 *     fourth die (1153633), and a second bet may be pulled back; then the
 *     fifth (1153634). Half a minute without an answer lets it ride. Five of
 *     a kind pays 80 to 1, four of a kind 3 to 1, a straight 2 to 1, a full
 *     house 3 to 2 (a fraction rounded down) and three of a kind 1 to 1, on
 *     what is still riding.
 * - The drinks girls, eight of them, go about the casino, now and then
 *   calling out to whoever is near (1153419). Double-clicked from within
 *   three paces, one gives a mug of Fortune's Fire Grog (game/items/fortunes-
 *   fire-grog.ts) into the pack (1153416 to 1153418), twice to each player
 *   an hour. Gold dropped on one is a tip: she thanks them (1153420) and it
 *   is hers.
 * - The house rules lie in a book at the cashiers' tent, "Welcome!" by Louie
 *   the Dealer; pets and mounts are stabled by saying "stable" at the
 *   hitching post, where a stablehand (an animal trainer) stands; and the
 *   casino is a no-fly zone: a gargoyle may not take off there, and one who
 *   flies in is brought down.
 *
 * Staff place the casino (its two tents, the cashiers, the dealers and the
 * drinks girls, the house rules and the hitching post) with "[casino place"
 * and take it away with "[casino remove"; "[casino" says how it stands. Also
 * from the panel's World page, and as the "fire-casino" service.
 *
 * What is done differently: every game gives back a winning bet with what it
 * won, as the game's own tables say (Outside pays 5 to 1, three of a kind 1
 * to 1, "your bet amount for each time your lucky number comes up"): paying
 * only the odds, or only the bet for three of a kind, would make an even-money
 * bet lose. The dice are rolled as a bet or a choice is made, and what is won
 * is the player's at once, so nothing is lost to a closed window or a restart;
 * a Dice Rider game left unfinished is kept with the player and finished
 * (letting every bet ride) when they come back. A table shows how a game went
 * even to one who has no chips left. Where the house rules book and the
 * hitching post stood is not known: they are by the cashiers' tent. The
 * casino's other tents (the bar and its bartender, the dancers' poles, the
 * unmanned Lucky Darts booth, the massage tables and the beach) and its
 * doorman are not here, for want of where they stood; nor is the "Getting
 * Even" quest, which is of Time of Legends.
 */

export type CasinoGame = 'chuckles' | 'hi-middle-low' | 'dice-rider';

export interface FireCasinoStatus {
  placed: boolean;
  /** Trammel, where it stands. */
  map: number;
  /** Whether the world is in High Seas or later and Trammel is open. */
  open: boolean;
  things: number;
  cashiers: number;
  dealers: { game: CasinoGame; serial: number; name: string }[];
  waitresses: number;
  /** The players in the game who hold chips. */
  players: { serial: number; name: string; chips: number }[];
  /** Since the casino was first placed: chips sold and bought back, and each game's plays, chips bet and chips paid out. */
  ledger: {
    sold: number;
    cashed: number;
    games: Record<CasinoGame, { played: number; bet: number; paid: number }>;
  };
}

export type CasinoAction =
  { act: 'place' } | { act: 'remove' } | { act: 'chips'; serial: number; chips: number };

export interface FireCasino {
  status(): FireCasinoStatus;
  /** Places the casino: how many things and people it put up (0 if it stands, or there is no Trammel). */
  place(): number;
  /** Takes it away: how many things and spawners went. */
  remove(): number;
  chipsOf(who: Being): number;
  setChips(who: Being, chips: number): void;
  /** What staff ask of it: what was done, in words, or why not. */
  staff(action: CasinoAction): string | { error: string };
}

const CHIP_COST = 100;
const NEAR = 3;
/** How far a player may go from a table and still bet at it. */
const TABLE = 8;
const ROLL_SECONDS = 3;
const SHOW_SECONDS = 1;
const RIDE_SECONDS = 30;
const DRINKS_EACH = 2;
const DRINKS_FORGOTTEN = 3600;
/** The windows, each a kind of its own. */
const CASHIER = 0x0c50,
  CHUCKLES = 0x0c51,
  HI_MIDDLE_LOW = 0x0c52,
  DICE_RIDER = 0x0c53;
/** The colour of the casino's words: yellow, as a 15-bit colour. */
const YELLOW = 0x7fe0,
  RED = 0x7c00;
const OVERHEAD = 0x35;
/** The dealers' kinds, and the game each deals. */
const DEALERS: Record<string, CasinoGame> = {
  chucklesluckdealer: 'chuckles',
  himiddlelowdealer: 'hi-middle-low',
  diceriderdealer: 'dice-rider',
};
const BETS = ['High', 'Middle', 'Low', 'Outside'] as const;
/** The words for High, Middle, Low and Outside. */
const BET_CLILOCS = [1153394, 1153395, 1153396, 1153397];
/** The hands of Dice Rider, best first: what each pays to one, its name, and how it is told. */
const HANDS = [
  { hand: 'five of a kind', odds: 80, name: 1153616 },
  { hand: 'four of a kind', odds: 3, name: 1153618 },
  { hand: 'straight', odds: 2, name: 1153620 },
  { hand: 'full house', odds: 1.5, name: 1153622 },
  { hand: 'three of a kind', odds: 1, name: 1153624 },
] as const;

const bare = (kind: string | undefined): string => (kind ?? '').toLowerCase().replace(/\W/g, '');
const die = (): number => 1 + Math.floor(Math.random() * 6);
const counted = (n: number): string => n.toLocaleString('en-US');
const yellow = (words: string): string => `<BASEFONT COLOR=#FFFF00>${words}</BASEFONT>`;
/** A die's picture, of its face. */
const dieArt = (face: number): number => 19380 + face - 1;

/** What Dice Rider's five dice make: the best hand, or nothing. */
export function riderHand(dice: readonly number[]): (typeof HANDS)[number] | undefined {
  if (dice.length < 5) return undefined;
  const counts = new Map<number, number>();
  for (const face of dice) counts.set(face, (counts.get(face) ?? 0) + 1);
  const most = Math.max(...counts.values());
  const sorted = [...dice].sort((a, b) => a - b).join('');
  const of = (hand: string) => HANDS.find((one) => one.hand === hand);
  if (most === 5) return of('five of a kind');
  if (most === 4) return of('four of a kind');
  if (sorted === '12345' || sorted === '23456') return of('straight');
  if (most === 3) return counts.size === 2 ? of('full house') : of('three of a kind');
  return undefined;
}

/** What a Hi-Middle-Lo bet wins on a total: High, Middle, Low, Outside. */
export const hiMiddleLowWins = (bet: number, total: number): boolean =>
  bet === 0
    ? total >= 11
    : bet === 1
      ? total >= 9 && total <= 12
      : bet === 2
        ? total <= 10
        : (total >= 4 && total <= 6) || (total >= 15 && total <= 17);

// ---- the windows, drawn from plain values ---------------------------------------------

const CASHIER_WINDOW = windowKind(CASHIER, import.meta.url, 'the casino cashier'),
  CHUCKLES_WINDOW = windowKind(CHUCKLES, import.meta.url, "Chuckles' Luck"),
  HI_MIDDLE_LOW_WINDOW = windowKind(HI_MIDDLE_LOW, import.meta.url, 'Hi-Middle-Lo'),
  DICE_RIDER_WINDOW = windowKind(DICE_RIDER, import.meta.url, 'Dice Rider');

/** The cashier's window, as plain values: what part of it is shown, the bank and chips, and what was done. */
export interface CashierView {
  section: 'none' | 'buying' | 'selling' | 'error';
  bank: number;
  chips: number;
  said?: { message?: number; bought?: number; cashed?: number };
}
type CashierPress = 'buy' | 'sell' | 'close' | 'back' | 'confirm buy' | 'confirm sell';

/** The casino's words in yellow, the client's. */
const yellowCliloc = <T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  cliloc: number,
  width: number,
  height = 16,
  args?: string,
): Sheet<T> =>
  sheet.cliloc(x, y, width, height, cliloc, {
    color: YELLOW,
    ...(args !== undefined ? { args } : {}),
  });
/** The script's words in yellow markup. */
const yellowWords = <T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  text: string,
  width = 150,
): Sheet<T> => sheet.html(x, y, width, 16, yellow(text));

/** FORTUNE'S FIRE CASINO CASHIER: the balances, chips bought or cashed out, or what went wrong. */
function cashierSheet(view: CashierView): Sheet<CashierPress> {
  const sheet = new Sheet<CashierPress>({
    kind: CASHIER_WINDOW,
    at: [50, 50],
    width: 430,
    height: 230,
    frame: 0,
  }).panel(0, 0, 430, 230, 1460);
  yellowCliloc(sheet, 20, 20, 1153172, 200); // FORTUNE'S FIRE CASINO CASHIER
  const said = view.said;
  if (view.section === 'none') {
    let y = 50;
    if (said?.bought || said?.cashed) {
      yellowCliloc(sheet, 20, y, 1153188, 200); // Transaction successful:
      // You purchased / cashed out ~1_AMT~ chips
      yellowCliloc(
        sheet,
        20,
        y + 20,
        said.bought ? 1153189 : 1153190,
        390,
        16,
        counted(said.bought ?? said.cashed ?? 0),
      );
      y += 50;
    }
    yellowCliloc(sheet, 20, y, 1153173, 200); // Your Bank Balance:
    sheet.html(220, y, 180, 16, yellow(counted(view.bank)));
    yellowCliloc(sheet, 20, y + 20, 1153174, 200); // Your Chip Balance:
    sheet.html(220, y + 20, 180, 16, yellow(counted(view.chips)));
    sheet.button(20, y + 50, 'buy', [4005, 4007], { id: 1 });
    yellowCliloc(sheet, 55, y + 50, 1153176, 150); // Buy Chips
    sheet.button(220, y + 50, 'sell', [4005, 4007], { id: 2 });
    yellowCliloc(sheet, 255, y + 50, 1153175, 150); // Cash Out
    sheet.button(15, 195, 'close', [4005, 4007], { id: 0 });
    return sheet.html(55, 193, 150, 16, yellow('CLOSE'));
  }
  if (view.section === 'buying' || view.section === 'selling') {
    const buying = view.section === 'buying';
    yellowCliloc(sheet, 20, 50, buying ? 1153183 : 1153184, 390); // Each casino chip costs 100gp / You will receive 100gp for each chip
    yellowCliloc(sheet, 20, 80, buying ? 1153186 : 1153185, 180); // Number of chips to buy / to cash out:
    sheet
      .panel(200, 80, 150, 20, 9350)
      .entry(202, 80, 145, 'amount')
      .button(20, 110, buying ? 'confirm buy' : 'confirm sell', undefined, { id: buying ? 3 : 4 });
    yellowCliloc(sheet, 55, 110, buying ? 1153176 : 1153175, 150);
  } else {
    yellowCliloc(sheet, 20, 50, 1153177, 390, 40); // There was a problem completing your transaction:
    yellowCliloc(sheet, 20, 90, said?.message ?? 1153187, 390, 100);
  }
  sheet.button(15, 195, 'back', [4005, 4007], { id: 5 });
  return sheet.html(55, 193, 150, 16, yellow('BACK'));
}

/** A table's game, as plain values: its stage, the bet and what it is on, the dice, what was won, and the chips its player has. */
export interface TableView {
  game: CasinoGame;
  stage: 'betting' | 'rolling' | 'results' | 'error';
  on: number;
  bet: number;
  dice: readonly number[];
  won: number;
  paid: number;
  bets: readonly [number, number, number];
  hand?: number;
  chips: number;
}
type TablePress = 'close' | 'again' | 'continue' | 'play' | 'pull' | 'ride' | { on: number };

const TABLE_KINDS: Record<CasinoGame, number> = {
  chuckles: CHUCKLES_WINDOW,
  'hi-middle-low': HI_MIDDLE_LOW_WINDOW,
  'dice-rider': DICE_RIDER_WINDOW,
};
const SIZES: Record<CasinoGame, [number, number]> = {
  chuckles: [280, 330],
  'hi-middle-low': [380, 380],
  'dice-rider': [530, 430],
};
const betOnWords = (view: Pick<TableView, 'game' | 'on'>): string =>
  view.game === 'chuckles' ? String(view.on) : BETS[view.on]!;

/**
 * A dealer's table: Chuckles' Luck, Hi-Middle-Lo or Dice Rider, from the
 * bet placed to the dealer's roll and what it won, as the game's dice games
 * draw them.
 */
function tableSheet(view: TableView): Sheet<TablePress> {
  const [width, height] = SIZES[view.game];
  const sheet = new Sheet<TablePress>({
    kind: TABLE_KINDS[view.game],
    at: [50, 50],
    width,
    height,
    frame: 0,
  }).panel(0, 0, width, height, 1460);
  const title = { chuckles: 1153368, 'hi-middle-low': 1153392, 'dice-rider': 1153613 }[view.game];
  const cl = (x: number, y: number, cliloc: number, w: number, h = 16, args?: string): void =>
    void yellowCliloc(sheet, x, y, cliloc, w, h, args);
  const words = (x: number, y: number, text: string, w = 150): void =>
    void yellowWords(sheet, x, y, text, w);
  const button = (x: number, y: number, value: TablePress, id: number): void =>
    void sheet.button(x, y, value, [4005, 4007], { id });
  const dice = (x: number, y: number, step: number, hue: number): void =>
    view.dice.forEach((face, i) => sheet.item(x + i * step, y, dieArt(face), { hue }));
  cl(15, 20, title, width - 30);
  const noChips = view.stage === 'betting' && view.chips <= 0;

  if (view.game === 'chuckles') {
    cl(15, 50, 1153369, width - 30, 80); // Place a bet on any number...
    if (noChips) cl(15, 150, 1153378, width - 30, 40);
    else if (view.stage === 'betting') {
      cl(20, 140, 1153370, 240, 16, counted(view.chips)); // You have ~1_VAL~ chips
      cl(20, 170, 1153372, 240, 40); // Enter your bet below and click the die showing your lucky number!
      cl(20, 230, 1153371, 120); // Amount to bet:
      sheet.panel(140, 230, 120, 20, 9350).entry(142, 230, 115, 'bet');
      for (const face of [1, 2, 3, 4, 5, 6])
        sheet.button(25 + (face - 1) * 40, 260, { on: face }, [1449 + face, 1449 + face], {
          id: face,
        });
      button(15, 295, 'close', 0);
      words(55, 293, 'CLOSE');
    } else if (view.stage !== 'error') {
      cl(0, 140, 1153383, 138); // Amount of Bet:
      words(142, 140, counted(view.bet));
      cl(0, 160, 1153382, 138); // Betting On:
      words(142, 160, betOnWords(view));
      if (view.stage === 'rolling') cl(15, 190, 1153381, width - 30, 40);
      else {
        const matches = view.dice.filter((face) => face === view.on).length;
        cl(15, 190, 1153388, 138); // The dealer rolls:
        dice(90, 210, 40, 1931);
        if (matches === 0) cl(20, 250, 1153385, 240, 32, counted(view.bet));
        // ...You lose your bet of ~1_AMT~.
        else cl(20, 250, 1153384, 240, 32, `${matches}\t${counted(view.won)}`); // ...matched your number ~1_COUNT~ times. You win ~2_AMT~ chips!
        button(15, 295, 'again', 7);
        words(55, 293, view.paid > 0 ? 'COLLECT' : 'CONTINUE');
      }
    }
  } else if (view.game === 'hi-middle-low') {
    sheet.cliloc(15, 50, width - 30, 90, 1153393, { color: YELLOW, scroll: true });
    if (noChips) cl(15, 150, 1153378, width - 30, 40);
    else if (view.stage === 'betting') {
      cl(15, 145, 1153370, 340, 16, counted(view.chips));
      cl(15, 175, 1153412, 340, 40); // Enter your wager here and select which way you wish to bet:
      cl(15, 220, 1153371, 180);
      sheet.panel(200, 220, 160, 20, 9350).entry(202, 220, 150, 'bet');
      // High, Middle on the first line, Low, Outside on the second.
      BETS.forEach((_, which) => {
        const x = which % 2 === 0 ? 20 : 180;
        const y = which < 2 ? 250 : 272;
        button(x, y, { on: which }, which + 1);
        cl(x + 35, y, BET_CLILOCS[which]!, 150);
      });
      button(15, 345, 'close', 0);
      words(55, 347, 'CLOSE');
    } else if (view.stage === 'rolling') {
      cl(0, 145, 1153383, 188);
      words(192, 145, counted(view.bet));
      cl(0, 165, 1153382, 188);
      words(192, 165, betOnWords(view));
      cl(15, 195, 1153381, width - 30, 40);
    } else if (view.stage !== 'error') {
      const total = view.dice.reduce((sum, face) => sum + face, 0);
      const triple = view.dice.every((face) => face === view.dice[0]);
      const says = (bet: number, wins: number, loses: number): number =>
        !triple && hiMiddleLowWins(bet, total) ? wins : loses;
      cl(15, 145, 1153388, width - 30);
      dice(140, 165, 40, 1928);
      cl(0, 205, says(0, 1153400, 1153399), width / 2); // High wins / loses
      cl(190, 205, says(2, 1153404, 1153403), width / 2); // Low
      cl(0, 225, says(1, 1153402, 1153401), width / 2); // Middle
      cl(190, 225, says(3, 1153406, 1153405), width / 2); // Outside
      cl(0, 245, 1153383, 188);
      words(192, 245, counted(view.bet));
      cl(0, 265, 1153382, 188);
      words(192, 265, betOnWords(view));
      if (view.paid > 0)
        cl(20, 295, 1153414, 340, 16, counted(view.won)); // You won ~1_AMT~ chips!
      else {
        let y = 290;
        if (triple) {
          cl(20, 295, 1153398, 340); // The house wins on three of a kind
          y += 30;
        }
        cl(20, y, 1153413, 345, 16, counted(view.bet)); // You lost ~1_AMT~ chips. Better luck next time!
      }
      button(15, 345, 'again', 5);
      words(55, 347, view.paid > 0 ? 'COLLECT' : 'CONTINUE');
    }
  } else {
    sheet.cliloc(15, 50, width - 30, 90, 1153614, { color: YELLOW, scroll: true }); // HOW TO PLAY...
    cl(15, 140, 1153628, width - 30); // PAY TABLE
    HANDS.forEach((one, i) => {
      cl(0, 160 + i * 27, one.name - 1, 160);
      cl(405, 160 + i * 27, 1153627, 100, 16, one.odds === 1.5 ? '3\t2' : `${one.odds}\t1`); // ~1_A~ to ~2_B~
    });
    if (noChips) cl(15, 325, 1153378, width - 30, 40);
    else if (view.stage === 'betting') {
      cl(15, 325, 1153370, 160, 16, counted(view.chips));
      cl(15, 350, 1153629, width - 30, 32); // ...You will place 3 bets of that amount but you can pull two of them back!
      cl(170, height - 35, 1153371, 100);
      sheet.panel(270, height - 35, 200, 20, 9350).entry(272, height - 35, 195, 'bet');
      button(485, height - 35, 'play', 1);
      button(15, height - 35, 'close', 100);
      words(55, height - 35, 'CLOSE');
    } else if (view.stage !== 'error') {
      cl(120, 325, 1153383, 150);
      view.bets.forEach((bet, i) => words(275 + i * 50, 325, counted(bet), 50));
      cl(100, 345, 1153635, 80); // Your Dice:
      dice(180, 345, 45, 1930);
      if (view.stage === 'rolling') cl(15, 385, 1153381, width - 30, 40);
      else if (view.dice.length < 5) {
        button(125, 385, 'pull', 2);
        cl(165, 385, 1153636, 100); // PULL BET
        button(275, 385, 'ride', 3);
        cl(315, 385, 1153637, 150); // LET IT RIDE
      } else {
        const riding = view.bets.reduce((sum, bet) => sum + bet, 0);
        if (view.paid > 0)
          cl(15, 375, 1153640, width - 30, 16, `${counted(view.won)}\t#${view.hand}`);
        // You won ~1_AMT~ for making a ~2_HAND_NAME~!
        else cl(15, 375, 1153639, width - 30, 16, counted(riding)); // You did not make a winning hand. You lost ~1_AMT~.
        button(15, height - 35, 'again', 4);
        words(55, height - 35, view.paid > 0 ? 'COLLECT' : 'CONTINUE');
      }
    }
  }
  // A bet that would not do: that alone, as the game's tables say it (Dice Rider's lower down).
  if (view.stage === 'error') {
    const y = view.game === 'dice-rider' ? height - 62 : 170;
    sheet.cliloc(20, y, 240, 32, 1153380, RED); // Invalid bet amount entered
    button(15, height - 35, 'continue', 250);
    words(55, height - 32, 'CONTINUE');
  }
  return sheet;
}

const SAMPLE_TABLE: TableView = {
  game: 'chuckles',
  stage: 'betting',
  on: -1,
  bet: 0,
  dice: [],
  won: 0,
  paid: 0,
  bets: [0, 0, 0],
  chips: 1250,
};
previews(
  'casino cashier',
  {
    balances: {
      draw: () => cashierSheet({ section: 'none', bank: 125_000, chips: 40 }),
      leads: { buy: 'buying', sell: 'selling' },
    },
    buying: () => cashierSheet({ section: 'buying', bank: 125_000, chips: 40 }),
    selling: () => cashierSheet({ section: 'selling', bank: 125_000, chips: 40 }),
    bought: () =>
      cashierSheet({ section: 'none', bank: 115_000, chips: 140, said: { bought: 100 } }),
    'not enough gold': () =>
      cashierSheet({ section: 'error', bank: 100, chips: 0, said: { message: 1153178 } }),
  },
  {
    description:
      "Fortune's Fire Casino's cashier: casino chips bought from the bank at 100 gold each, and cashed out.",
    file: import.meta.url,
  },
);
previews(
  'casino table',
  {
    "Chuckles' Luck": () => tableSheet(SAMPLE_TABLE),
    "Chuckles' Luck, rolled": () =>
      tableSheet({
        ...SAMPLE_TABLE,
        stage: 'results',
        on: 4,
        bet: 50,
        dice: [4, 2, 4],
        won: 100,
        paid: 150,
      }),
    'no chips': () => tableSheet({ ...SAMPLE_TABLE, chips: 0 }),
    'Hi-Middle-Lo': () => tableSheet({ ...SAMPLE_TABLE, game: 'hi-middle-low' }),
    'Hi-Middle-Lo, three of a kind': () =>
      tableSheet({
        ...SAMPLE_TABLE,
        game: 'hi-middle-low',
        stage: 'results',
        on: 0,
        bet: 20,
        dice: [5, 5, 5],
      }),
    'Dice Rider': () => tableSheet({ ...SAMPLE_TABLE, game: 'dice-rider' }),
    'Dice Rider, to ride': () =>
      tableSheet({
        ...SAMPLE_TABLE,
        game: 'dice-rider',
        stage: 'results',
        bet: 30,
        bets: [10, 10, 10],
        dice: [2, 3, 4],
      }),
    'Dice Rider, a straight': () =>
      tableSheet({
        ...SAMPLE_TABLE,
        game: 'dice-rider',
        stage: 'results',
        bet: 30,
        bets: [10, 10, 10],
        dice: [2, 3, 4, 5, 6],
        won: 60,
        paid: 90,
        hand: 1153620,
      }),
    'a bet too big': () => tableSheet({ ...SAMPLE_TABLE, stage: 'error' }),
  },
  {
    description:
      "Fortune's Fire Casino's dice tables, each a dealer's: Chuckles' Luck, Hi-Middle-Lo and Dice Rider.",
    file: import.meta.url,
  },
);

interface Table {
  game: CasinoGame;
  stage: 'betting' | 'rolling' | 'results' | 'error';
  dealer: number;
  /** For Chuckles' Luck the number, for Hi-Middle-Lo the bet's place (0 High to 3 Outside). */
  on: number;
  bet: number;
  dice: number[];
  /** What was won, over the bet; and what was paid back in all. */
  won: number;
  paid: number;
  /** Dice Rider's three bets, and which roll comes next. */
  bets: [number, number, number];
  hand?: number;
  /** Calls off what is waiting: the roll, the showing, the half-minute to let it ride. */
  waiting?: () => void;
}

/** A Dice Rider game, kept with the player until it is done. */
interface Riding {
  bets: [number, number, number];
  dice: number[];
}

type Placed = { things: number[]; spawners: number[] };
type Ledger = FireCasinoStatus['ledger'];

export default system(
  'fire-casino',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    command,
    every,
    after,
    region,
    forbid,
    onUseBeing,
    onGive,
    onLogin,
    onLogout,
  }) => {
    const open = (): boolean =>
      engine.era.atLeast('hs') && engine.maps().some((map) => map.id === CASINO_MAP && map.open);
    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const inCasino = (spot: { map: number; x: number; y: number }): boolean => {
      const [x, y, w, h] = CASINO_AREA;
      return (
        spot.map === CASINO_MAP && spot.x >= x && spot.x < x + w && spot.y >= y && spot.y < y + h
      );
    };

    // ---- chips (CasinoData) ----------------------------------------------------------

    const chipsOf = (who: Being): number => Number(who.saved['casinoChips'] ?? 0);
    const setChips = (who: Being, chips: number): void =>
      who.save('casinoChips', chips > 0 ? Math.trunc(chips) : undefined);

    const ledger = (): Ledger =>
      store.get<Ledger>('ledger') ?? {
        sold: 0,
        cashed: 0,
        games: {
          chuckles: { played: 0, bet: 0, paid: 0 },
          'hi-middle-low': { played: 0, bet: 0, paid: 0 },
          'dice-rider': { played: 0, bet: 0, paid: 0 },
        },
      };
    function note(change: (ledger: Ledger) => void): void {
      const kept = ledger();
      change(kept);
      store.set('ledger', kept);
    }

    /** A whole number typed in a box: nothing for anything else. */
    const amount = (typed: string | undefined): number | undefined => {
      const text = (typed ?? '').trim().replaceAll(',', '');
      if (!/^\d{1,9}$/.test(text)) return undefined;
      return Number(text);
    };

    /** Puts gold in the bank box, in piles of at most 60,000: false, and nothing put, if it will not go. */
    function bank(who: Being, gold: number): boolean {
      // From Time of Legends, into the account.
      if (payIntoAccount(who, gold)) return true;
      const box = who.bankBox;
      if (!box.fits(0x0eed, gold)) return false;
      for (let left = gold; left > 0; left -= 60000) box.add('gold', Math.min(60000, left));
      return true;
    }

    // ---- the cashier (PurchaseCasinoChipGump) ---------------------------------------

    type Section = 'none' | 'buying' | 'selling' | 'error';
    function showCashier(
      who: Being,
      cashier: Being,
      section: Section,
      said?: { message?: number; bought?: number; cashed?: number },
    ): void {
      cashierSheet({
        section,
        bank: bankBalance(who),
        chips: chipsOf(who),
        ...(said ? { said } : {}),
      }).showThen(who, (answer) => {
        if (!answer || answer.pressed === 'close') return;
        if (cashier.gone || who.distanceTo(cashier) > TABLE) return;
        if (answer.pressed === 'buy') return showCashier(who, cashier, 'buying');
        if (answer.pressed === 'sell') return showCashier(who, cashier, 'selling');
        if (answer.pressed === 'back') return showCashier(who, cashier, 'none');
        const n = amount(answer.text['amount']);
        if (answer.pressed === 'confirm buy') {
          if (!n) return showCashier(who, cashier, 'error', { message: 1153187 }); // You entered an invalid value
          engine.showBankBox(who);
          if (!payFromBank(who, n * CHIP_COST))
            return showCashier(who, cashier, 'error', { message: 1153178 }); // Your bank does not have sufficient gold
          setChips(who, chipsOf(who) + n);
          note((kept) => void (kept.sold += n));
          shard.emit('chips', {
            ...engine.describe(who),
            bought: n,
            gold: n * CHIP_COST,
            chips: chipsOf(who),
          });
          return showCashier(who, cashier, 'none', { bought: n });
        }
        if (answer.pressed === 'confirm sell') {
          // Nothing typed, or nought: back to the start, as the cashier has it.
          if (!n) return showCashier(who, cashier, 'none');
          if (n > chipsOf(who)) return showCashier(who, cashier, 'error', { message: 1153180 }); // You do not have enough casino chips
          if (!bank(who, n * CHIP_COST))
            return showCashier(who, cashier, 'error', { message: 1153187 });
          setChips(who, chipsOf(who) - n);
          note((kept) => void (kept.cashed += n));
          who.tellCliloc(1060397, undefined, { args: counted(n * CHIP_COST) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
          shard.emit('chips', {
            ...engine.describe(who),
            cashed: n,
            gold: n * CHIP_COST,
            chips: chipsOf(who),
          });
          return showCashier(who, cashier, 'none', { cashed: n });
        }
      });
    }

    // ---- the tables (BaseDiceGame and its gumps) --------------------------------------

    const tables = new Map<string, Table>();
    const keyOf = (who: Being, game: CasinoGame): string => `${who.serial}:${game}`;
    function fresh(game: CasinoGame, dealer: Being): Table {
      return {
        game,
        stage: 'betting',
        dealer: dealer.serial,
        on: -1,
        bet: 0,
        dice: [],
        won: 0,
        paid: 0,
        bets: [0, 0, 0],
      };
    }

    function show(who: Being, table: Table): void {
      const { waiting: _waiting, ...rest } = table;
      void _waiting;
      tableSheet({ ...rest, chips: chipsOf(who) }).showThen(who, (answer) =>
        answered(who, table, answer?.pressed, answer?.text['bet']),
      );
    }

    function dealerOf(table: Table): Being | undefined {
      const dealer = shard.being(table.dealer);
      return dealer && !dealer.gone ? dealer : undefined;
    }

    function answered(
      who: Being,
      table: Table,
      pressed: TablePress | undefined,
      typed?: string,
    ): void {
      if (!pressed || pressed === 'close') return;
      if (tables.get(keyOf(who, table.game)) !== table) return;
      const dealer = dealerOf(table);
      if (!dealer || who.distanceTo(dealer) > TABLE || who.dead) return;
      if (pressed === 'again' || pressed === 'continue') {
        tables.set(keyOf(who, table.game), fresh(table.game, dealer));
        return show(who, tables.get(keyOf(who, table.game))!);
      }
      if (table.game === 'dice-rider' && (pressed === 'pull' || pressed === 'ride'))
        return ride(who, table, pressed === 'pull');
      if (table.stage !== 'betting') return;
      const bet = amount(typed);
      const on = typeof pressed === 'object' ? pressed.on : undefined;
      if (table.game === 'dice-rider' ? pressed !== 'play' : on === undefined) return;
      const total = table.game === 'dice-rider' ? (bet ?? 0) * 3 : (bet ?? 0);
      if (!bet || total > chipsOf(who)) {
        table.stage = 'error';
        return show(who, table);
      }
      setChips(who, chipsOf(who) - total);
      table.bet = total;
      table.stage = 'rolling';
      if (table.game === 'dice-rider') {
        table.bets = [bet, bet, bet];
        who.tellCliloc(1153631, who, { hue: OVERHEAD, args: counted(bet) }); // *bets ~1_AMT~ chips on each of three bets*
      } else {
        table.on = on!;
        who.tellCliloc(1153375, who, {
          hue: OVERHEAD,
          args: `${counted(total)}\t${table.game === 'chuckles' ? table.on : `#${BET_CLILOCS[table.on]}`}`,
        }); // *bets ~1_AMT~ chips on ~2_PROP~*
      }
      note((kept) => {
        kept.games[table.game].played++;
        kept.games[table.game].bet += total;
      });
      // The dice fall now: what they show is told as the dealer rolls.
      table.dice = [die(), die(), die()];
      if (table.game === 'dice-rider') keepRiding(who, table);
      else settle(who, table);
      show(who, table);
      table.waiting = after(ROLL_SECONDS, () => rolled(who, table));
    }

    /** Chuckles' Luck and Hi-Middle-Lo: what the three dice win, paid at once. */
    function settle(who: Being, table: Table): void {
      if (table.game === 'chuckles') {
        const matches = table.dice.filter((face) => face === table.on).length;
        table.won = table.bet * matches;
      } else {
        const triple = table.dice.every((face) => face === table.dice[0]);
        const total = table.dice.reduce((sum, face) => sum + face, 0);
        table.won =
          !triple && hiMiddleLowWins(table.on, total) ? table.bet * (table.on === 3 ? 5 : 1) : 0;
      }
      table.paid = table.won > 0 ? table.bet + table.won : 0;
      pay(who, table);
    }

    function pay(who: Being, table: Table): void {
      if (table.paid > 0) {
        setChips(who, chipsOf(who) + table.paid);
        note((kept) => void (kept.games[table.game].paid += table.paid));
      }
      shard.emit('played', {
        ...engine.describe(who),
        game: table.game,
        bet:
          table.game === 'dice-rider' ? table.bets.reduce((sum, bet) => sum + bet, 0) : table.bet,
        ...(table.game === 'chuckles'
          ? { on: table.on }
          : table.game === 'hi-middle-low'
            ? { on: BETS[table.on] }
            : {}),
        dice: [...table.dice],
        won: table.won,
        paid: table.paid,
        chips: chipsOf(who),
      });
    }

    /** The dealer's roll is seen, and a moment later the table shows how it went. */
    function rolled(who: Being, table: Table): void {
      table.waiting = undefined;
      if (tables.get(keyOf(who, table.game)) !== table || !who.connected) return;
      const dealer = dealerOf(table);
      if (dealer) {
        if (table.dice.length === 3)
          who.tellCliloc(1153391, dealer, {
            hue: OVERHEAD,
            args: table.dice.slice(0, 3).join('\t'),
          }); // *rolls the dice; they land on ~1_FIRST~ ~2_SECOND~ ~3_THIRD~*
        else
          who.tellCliloc(table.dice.length === 4 ? 1153633 : 1153634, dealer, {
            hue: OVERHEAD,
            args: String(table.dice[table.dice.length - 1]),
          }); // *rolls the fourth die: ~1_DIE4~* / the fifth
        const over = table.game !== 'dice-rider' || table.dice.length === 5;
        if (over) {
          const riding =
            table.game === 'dice-rider' ? table.bets.reduce((sum, bet) => sum + bet, 0) : table.bet;
          if (table.paid > 0)
            who.tellCliloc(1153377, dealer, {
              hue: OVERHEAD,
              args: `${who.name}\t${counted(table.paid)}`,
            }); // *pays out ~2_VAL~ chips to ~1_NAME~*
          else
            who.tellCliloc(1153376, dealer, {
              hue: OVERHEAD,
              args: `${who.name}\t${counted(riding)}`,
            }); // *rakes in ~1_NAME~'s ~2_VAL~-chip bet*
        }
      }
      table.waiting = after(SHOW_SECONDS, () => {
        table.waiting = undefined;
        if (tables.get(keyOf(who, table.game)) !== table || !who.connected) return;
        table.stage = 'results';
        show(who, table);
        // Half a minute to choose, and then it rides.
        if (table.game === 'dice-rider' && table.dice.length < 5)
          table.waiting = after(RIDE_SECONDS, () => {
            table.waiting = undefined;
            if (dealerOf(table) && who.connected) ride(who, table, false);
          });
      });
    }

    // ---- Dice Rider's later rolls --------------------------------------------------------

    function keepRiding(who: Being, table: Table): void {
      if (table.dice.length >= 5) {
        finishRiding(who, table);
        return;
      }
      who.save('casinoRider', { bets: table.bets, dice: table.dice } satisfies Riding);
    }

    function finishRiding(who: Being, table: Table): void {
      const riding = table.bets.reduce((sum, bet) => sum + bet, 0);
      const hand = riderHand(table.dice);
      table.won = hand ? Math.floor(riding * hand.odds) : 0;
      table.paid = hand ? riding + table.won : 0;
      table.hand = hand?.name;
      who.save('casinoRider', undefined);
      pay(who, table);
    }

    function ride(who: Being, table: Table, pull: boolean): void {
      if (table.stage !== 'results' || table.dice.length >= 5) return;
      table.waiting?.();
      table.waiting = undefined;
      if (pull) {
        // The second bet after the third die, the third after the fourth.
        const which = table.dice.length === 3 ? 1 : 2;
        const back = table.bets[which];
        table.bets[which] = 0;
        if (back > 0) setChips(who, chipsOf(who) + back);
      }
      table.dice.push(die());
      table.stage = 'rolling';
      keepRiding(who, table);
      show(who, table);
      table.waiting = after(ROLL_SECONDS, () => rolled(who, table));
    }

    /** A Dice Rider game left when the server stopped, or the player went: every bet rides, and the dice fall. */
    function finishLeft(who: Being): void {
      const left = who.saved['casinoRider'] as Riding | undefined;
      if (!left) return;
      const table: Table = {
        game: 'dice-rider',
        stage: 'results',
        dealer: 0,
        on: -1,
        bet: left.bets.reduce((sum, bet) => sum + bet, 0),
        dice: [...left.dice],
        won: 0,
        paid: 0,
        bets: [...left.bets],
      };
      while (table.dice.length < 5) table.dice.push(die());
      finishRiding(who, table);
      const hand = HANDS.find((one) => one.name === table.hand);
      who.tell(
        table.paid > 0
          ? `Your Dice Rider game was finished while you were away: the dice showed ${table.dice.join(' ')}, a ${hand?.hand}, and ${counted(table.paid)} chips were paid out to you.`
          : `Your Dice Rider game was finished while you were away: the dice showed ${table.dice.join(' ')}, and your bet of ${counted(table.bet)} chips was lost.`,
      );
    }

    onLogin((who) => {
      if (!tables.has(keyOf(who, 'dice-rider'))) finishLeft(who);
    });
    onLogout(({ serial }) => {
      for (const game of Object.keys(TABLE_KINDS) as CasinoGame[]) {
        const table = tables.get(`${serial}:${game}`);
        table?.waiting?.();
        tables.delete(`${serial}:${game}`);
      }
      // What a drinks girl has given someone is kept while they are away: leaving the game does not
      // give them their two drinks again before the hour is out.
    });

    // ---- the drinks girls (CasinoWaitress) -------------------------------------------------

    const isKind = (being: Being, kind: string): boolean =>
      !being.isPlayer && bare(being.kind) === kind;
    const drinksGiven = new Map<number, Map<number, { count: number; since: number }>>();
    const nextCall = new Map<number, number>();

    every(5, () => {
      if (!placed()) return;
      const now = engine.now();
      const girls = engine.creaturesOfKind((kind) => bare(kind) === 'casinowaitress');
      // What is kept of a drinks girl who is gone goes with her.
      const standing = new Set(girls.map((girl) => girl.serial));
      for (const [serial, given] of drinksGiven) {
        if (!standing.has(serial)) drinksGiven.delete(serial);
        // Forgotten once the hour is out.
        else
          for (const [who, had] of given)
            if (now - had.since >= DRINKS_FORGOTTEN) given.delete(who);
      }
      for (const serial of nextCall.keys()) if (!standing.has(serial)) nextCall.delete(serial);
      for (const girl of girls) {
        if (girl.dead) continue;
        if ((nextCall.get(girl.serial) ?? 0) > now) continue;
        const near = engine.beingsNear(girl, 8).filter((one) => one.isPlayer && one.connected);
        if (near.length === 0) continue;
        for (const one of near) one.tellCliloc(1153419, girl, { hue: 1276 }); // Drinks? Anyone need a beverage?
        nextCall.set(girl.serial, now + 60 + Math.floor(Math.random() * 61));
      }
    });

    function serveDrink(who: Being, girl: Being): void {
      const mine =
        drinksGiven.get(girl.serial) ?? new Map<number, { count: number; since: number }>();
      drinksGiven.set(girl.serial, mine);
      const now = engine.now();
      const had = mine.get(who.serial);
      const count = had && now - had.since < DRINKS_FORGOTTEN ? had.count : 0;
      if (count >= DRINKS_EACH) return;
      const grog = who.give('fortunes fire grog', 1);
      if (!grog) return;
      mine.set(who.serial, { count: count + 1, since: count === 0 ? now : had!.since });
      const line = 1153416 + Math.floor(Math.random() * 3);
      who.tellCliloc(line, girl, { hue: 1276 }); // Here you are, hun. / Drink up! / Enjoy the drink. Tips are appreciated!
      shard.emit('drink', { ...engine.describe(who), waitress: girl.serial });
    }

    onGive((by, to, thing) => {
      if (!isKind(to, 'casinowaitress') || !by.isPlayer) return undefined;
      if (thing.graphic !== 0x0eed) return undefined;
      const gold = thing.amount;
      by.tellCliloc(1153420, to, { hue: 1276 }); // Oh, thank you dearie!
      thing.remove();
      shard.emit('tip', { ...engine.describe(by), waitress: to.serial, gold });
      return true;
    });

    // ---- double-clicking the casino's people -----------------------------------------------

    onUseBeing((by, target) => {
      if (!by.isPlayer || target.isPlayer || !engine.era.atLeast('hs')) return undefined;
      const kind = bare(target.kind);
      const game = DEALERS[kind];
      if (kind !== 'casinocashier' && kind !== 'casinowaitress' && !game) return undefined;
      if (by.dead || by.distanceTo(target) > NEAR) return true;
      if (kind === 'casinocashier') {
        showCashier(by, target, 'none');
        return true;
      }
      if (kind === 'casinowaitress') {
        serveDrink(by, target);
        return true;
      }
      const key = keyOf(by, game!);
      let table = tables.get(key);
      if (!table || table.dealer !== target.serial) {
        if (table && table.stage !== 'betting') {
          if (dealerOf(table)) return true; // a game of theirs is under way at another table of the kind
          // Its dealer is gone: the game is over as one left is (a Dice Rider's bets ride, and the dice fall).
          table.waiting?.();
          tables.delete(key);
          if (game === 'dice-rider') finishLeft(by);
        }
        table = fresh(game!, target);
        tables.set(key, table);
      }
      // A roll its player was not there to see (their connection lost a while) is seen now.
      if (table.stage === 'rolling' && !table.waiting) rolled(by, table);
      else show(by, table);
      return true;
    });

    // ---- the no-fly zone -------------------------------------------------------------------

    const NO_FLY = 'This is a no-fly zone: please land for your stay at the casino.';
    forbid('fly', (who, at) =>
      placed() && engine.era.atLeast('hs') && inCasino({ map: at.map ?? who.map, x: at.x, y: at.y })
        ? NO_FLY
        : undefined,
    );
    const [ax, ay, aw, ah] = CASINO_AREA;
    region("Fortune's Fire Casino", [[ax, ay, aw, ah]], {
      map: CASINO_MAP,
      onEnter(who) {
        if (!placed() || !engine.era.atLeast('hs') || !who.flying) return;
        if (use<Flying>('flying')?.land(who, 'staff')) who.tell(NO_FLY);
      },
    });

    // ---- placing it --------------------------------------------------------------------------

    function raise(
      pieces: readonly TentPiece[],
      at: { x: number; y: number; z: number },
    ): number[] {
      const made: number[] = [];
      for (const [graphic, dx, dy, dz, hue] of pieces) {
        const spot = { map: CASINO_MAP, x: at.x + dx, y: at.y + dy, z: at.z + dz };
        const thing = shard.create(graphic, spot);
        if (!thing) continue;
        thing.place(spot);
        thing.setFixed(true);
        if (hue) thing.setHue(hue);
        made.push(thing.serial);
      }
      return made;
    }

    function place(): number {
      if (placed() || !open()) return 0;
      const things = [...raise(WHITE_TENT, SPOTS.whiteTent), ...raise(BROWN_TENT, SPOTS.brownTent)];
      // The house rules, at the door.
      const rules = shard.create(0x0ff2, { map: CASINO_MAP, ...SPOTS.rules });
      if (rules) {
        rules.place({ map: CASINO_MAP, ...SPOTS.rules });
        rules.setFixed(true);
        use<Books>('books')?.write(rules, {
          title: HOUSE_RULES.title,
          author: HOUSE_RULES.author,
          writable: false,
          pages: HOUSE_RULES.pages.map((page) => [...page]),
        });
        things.push(rules.serial);
      }
      const post = shard.create(0x14e7, { map: CASINO_MAP, ...SPOTS.hitchingPost });
      if (post) {
        post.place({ map: CASINO_MAP, ...SPOTS.hitchingPost });
        post.setFixed(true);
        things.push(post.serial);
      }
      const spawners: number[] = [];
      const stand = (
        kind: string,
        at: { x: number; y: number; z: number },
        count = 1,
        range = 0,
        spec?: SpawnerSpec,
      ) =>
        spawners.push(
          engine.addSpawner({
            kind,
            count,
            map: CASINO_MAP,
            ...at,
            range,
            respawnSeconds: 300,
            ...(spec ? { spec } : {}),
          }).id,
        );
      for (const at of SPOTS.cashiers) stand('casinocashier', at);
      stand('chucklesluckdealer', SPOTS.chuckles);
      stand('himiddlelowdealer', SPOTS.hiMiddleLow);
      stand('diceriderdealer', SPOTS.diceRider);
      // The drinks girls come out anywhere within the tents, never in the street beside them, and
      // wander no further from where drinks are served than its nearest wall.
      const [ax, ay, aw, ah] = CASINO_AREA;
      const { x: dx, y: dy } = SPOTS.drinks;
      stand('casinowaitress', SPOTS.drinks, 8, 25, {
        rects: [{ x1: ax, y1: ay, x2: ax + aw - 1, y2: ay + ah - 1 }],
        wander: Math.min(dx - ax, ax + aw - 1 - dx, dy - ay, ay + ah - 1 - dy),
      });
      stand('animaltrainer', SPOTS.stablehand);
      store.set('placed', { things, spawners } satisfies Placed);
      if (!store.get('ledger')) store.set('ledger', ledger());
      shard.emit('placed', { things: things.length, spawners: spawners.length });
      return things.length + spawners.length;
    }

    function remove(): number {
      const was = placed();
      if (!was) return 0;
      let taken = 0;
      for (const serial of was.things) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      for (const id of was.spawners) if (engine.removeSpawner(id)) taken++;
      store.delete('placed');
      for (const [key, table] of tables) {
        table.waiting?.();
        // A Dice Rider game under way is finished, its bets riding, before its table goes.
        const who =
          table.game === 'dice-rider' ? shard.being(Number(key.split(':')[0])) : undefined;
        if (who?.isPlayer) finishLeft(who);
      }
      tables.clear();
      shard.emit('removed', { taken });
      return taken;
    }

    function status(): FireCasinoStatus {
      const was = placed();
      const people = engine.creatures().filter((one) => !one.dead && inCasino(one));
      return {
        placed: was !== undefined,
        map: CASINO_MAP,
        open: open(),
        things: was?.things.filter((serial) => shard.thing(serial)?.exists).length ?? 0,
        cashiers: people.filter((one) => isKind(one, 'casinocashier')).length,
        dealers: people
          .filter((one) => DEALERS[bare(one.kind)] !== undefined && !one.isPlayer)
          .map((one) => ({ game: DEALERS[bare(one.kind)]!, serial: one.serial, name: one.name })),
        waitresses: people.filter((one) => isKind(one, 'casinowaitress')).length,
        players: shard
          .players()
          .filter((who) => chipsOf(who) > 0)
          .map((who) => ({ serial: who.serial, name: who.name, chips: chipsOf(who) })),
        ledger: ledger(),
      };
    }

    function staff(action: CasinoAction): string | { error: string } {
      if (!engine.era.atLeast('hs'))
        return { error: "Fortune's Fire Casino is from High Seas on." };
      if (action.act === 'place') {
        if (placed()) return { error: "Fortune's Fire Casino stands already." };
        if (!open())
          return {
            error: "Fortune's Fire Casino is on Trammel, which this world does not have open.",
          };
        return `Placed Fortune's Fire Casino: ${place()} things and spawners.`;
      }
      if (action.act === 'remove') {
        if (!placed()) return { error: "Fortune's Fire Casino is not placed." };
        return `Took away Fortune's Fire Casino: ${remove()} things and spawners.`;
      }
      if (action.act === 'chips') {
        const who = shard.being(action.serial);
        if (!who?.isPlayer) return { error: 'There is no such player in the game.' };
        if (!Number.isInteger(action.chips) || action.chips < 0)
          return { error: 'Chips are a whole number, nought or more.' };
        setChips(who, action.chips);
        shard.emit('chips', { ...engine.describe(who), set: action.chips, chips: action.chips });
        return `${who.name} has ${counted(action.chips)} casino chips now.`;
      }
      return { error: 'Say the action: place, remove or chips.' };
    }

    command('casino', {
      access: 'admin',
      usage: 'casino [place | remove]',
      help: "says how Fortune's Fire Casino stands; place puts it up on Trammel's Fire Island (remove takes it away)",
      run(by, args) {
        if (args[0] === 'place' || args[0] === 'remove') {
          const said = staff({ act: args[0] });
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        const s = status();
        by.tell(
          s.placed
            ? `Fortune's Fire Casino stands: ${s.cashiers} cashiers, ${s.dealers.length} dealers, ${s.waitresses} drinks girls; ${counted(s.ledger.sold)} chips sold and ${counted(s.ledger.cashed)} cashed since it was placed.`
            : "Fortune's Fire Casino is not placed.",
        );
      },
    });

    provide('fire-casino', {
      status,
      place,
      remove,
      chipsOf,
      setChips,
      staff,
    } satisfies FireCasino);
  },
  {
    about:
      "Fortune's Fire Casino on Trammel's Fire Island, from High Seas (Publish 78, and Dice Rider from Publish 79): chips at 100 gold, Chuckles' Luck, Hi-Middle-Lo and Dice Rider, the drinks girls and their grog, and its no-fly zone.",
    since: 'hs',
  },
);
