import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, accessWindow, previews, sample, windowKind, type Choice } from '../_ui/index.ts';
import { checksIn, worthOf } from './bank-check.ts';
import type { Houses } from '../housing/houses.ts';
import type { Addons } from '../housing/addons.ts';

/**
 * Time of Legends' currency account (Publish 90, 8 October 2015): account
 * gold and platinum.
 *
 * - Each account has a currency account on the shard, which all its
 *   characters there share. Gold and checks put in the bank box go into it
 *   ("~1_AMOUNT~ gold was deposited in your account.", 1042763): dropped
 *   in, or found there when the box is opened (the gold and checks a bank
 *   box held before the change are added the first time it is). Gold
 *   elsewhere stays coins: the pack's, a house's, a trade's.
 * - A platinum is a billion gold: an account of a billion gold or more shows
 *   so much platinum and the rest in gold, and its offers in a trade and its
 *   bids at an auction are made in both.
 * - Whatever is paid from the bank is paid from the account first, then
 *   from coins and checks still in the box (trade.ts): a vendor's goods, a
 *   house, a banker's withdrawal. Whatever is paid into the bank goes into
 *   the account. Bankers no longer write checks ("We no longer offer a
 *   checking service."), and a check is worth its gold put in the bank.
 * - The banker's balance is said in platinum and gold, and the secure
 *   account's beside it.
 * - Opening the bank box shows the Bank Actions window: the account's gold,
 *   platinum and the character's secure account, and buttons to move gold
 *   between the bank and the secure account; its help (1156048) explains
 *   the change. The secure account (each character's own, up to
 *   100,000,000) is only for the wall safe: a house add-on tinkers make
 *   (economy/wall-safe.ts), holding up to 100,000,000 for those of the house
 *   with access, put in and taken out only through the secure account, with
 *   the last fifteen of what was put in and taken out.
 * - "Trade" on another player opens a secure trade with nothing in it, and
 *   a client from 7.0.45.65 may offer gold and platinum from the account in
 *   a trade (world/secure-trade.ts asks `tradeBalance` and `tradeSettle` here).
 *
 * What is ours, or left out:
 *
 * - The account is kept as a whole number of gold, never a fraction of a
 *   platinum that would lose gold to rounding, and it is the shard's own:
 *   on shards sharing accounts through a login service, each shard has its
 *   own currency account for an account, as each has its own characters.
 * - A payment from the bank takes what it can from the account and the rest
 *   from the box, the whole sum or nothing: never only the box's coins for a
 *   balance counted with the account.
 * - The Bank Actions window follows the account while it is open: gold put
 *   in the bank, handed over by the banker or paid from the bank shows in
 *   its totals a moment later, where the game's window keeps the totals of
 *   the moment the bank was opened until it is opened again.
 * - The Character Transfer Account and its four buttons, for moving gold to
 *   another shard with a character, are left out: there is no moving
 *   characters between shards here.
 * - Without an account behind a character (a world with no accounts), or
 *   with the setting off, the bank is as before, coins and checks.
 * - From Time of Legends on, as a setting; before it a world keeps plain gold.
 *
 * Offered as "account-gold".
 */

/** A platinum, in gold. */
export const PLATINUM = 1_000_000_000;
/** The most a character's secure account holds, and a wall safe. */
export const SECURE_MOST = 100_000_000;
/** The most one bank check is written for. */
const CHECK_MOST = 1_000_000;
const GOLD = 0x0eed;

/** What the system offers. */
export interface AccountGold {
  /** Whether account gold is in use: Time of Legends on, by the setting. */
  on(): boolean;
  /** The gold in someone's currency account: nothing for one with no account. */
  balance(who: Being): number;
  /** Puts gold in someone's currency account. False, and nothing done, where account gold is not in use or they have no account. */
  deposit(who: Being, amount: number, why: string): boolean;
  /** Takes gold from it. False, and nothing taken, if it has not so much. */
  withdraw(who: Being, amount: number, why: string): boolean;
  /** Moves the gold and checks in someone's bank box into their account. How much went in. */
  convertBank(who: Being): number;
  /** A character's secure account: what it holds. */
  secure(who: Being): number;
  /** Sets it, from none to the most it holds. */
  setSecure(who: Being, amount: number): void;
  /** Shows the Bank Actions window, where account gold is in use. */
  bankActions(who: Being): void;
  /** What a trade may offer from someone's account: nothing where they have none to offer. */
  tradeBalance(who: Being): number | undefined;
  /** Apply both offers together. On success, notify after the items have moved. */
  tradeSettle(one: Being, other: Being, oneGold: number, otherGold: number): false | (() => void);
  /** Moves gold between two accounts in a trade. */
  tradePay(from: Being, to: Being, amount: number): boolean;
  /** A sum as platinum and gold: "3 platinum and 1,500 gold", "1,500 gold". */
  words(amount: number): string;
}

/** A number with its thousands marked: "1,500". */
export const counted = (n: number): string => n.toLocaleString('en-US');
/** A sum split into platinum and gold. */
export const platinumAndGold = (amount: number): { platinum: number; gold: number } => ({
  platinum: Math.floor(amount / PLATINUM),
  gold: amount % PLATINUM,
});

/** A 24-bit colour as the 15-bit one a gump's words are given in. */
const color15 = (rgb: number): number =>
  ((rgb >> 9) & 0x7c00) | ((rgb >> 6) & 0x03e0) | ((rgb >> 3) & 0x001f);

// ---- the windows ---------------------------------------------------------------

/** The windows' kinds, by the numbers they have always had; the wall safe's Set Access its own. */
const BANK_WINDOW = 0x7a01;
const HELP_WINDOW = 0x7a02;
const SAFE_WINDOW = 0x7a03;
windowKind(BANK_WINDOW, import.meta.url, 'Bank Actions');
windowKind(HELP_WINDOW, import.meta.url, "Bank Actions' help");
windowKind(SAFE_WINDOW, import.meta.url, 'a currency wall safe');
const ACCESS_WINDOW = windowKind(0x7d4f, import.meta.url, "a wall safe's Set Access");

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
const LEVELS: readonly Level[] = ['owner', 'co-owner', 'friend', 'guild', 'anyone'];
/** The levels a safe offers, each in the client's words: Guild Members where it is offered. */
const safeLevels = (guild: boolean): Choice<Level>[] => [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ...(guild ? [['guild', 1063455] as const] : []), // Guild Members
  ['anyone', 1061626], // Anyone
];

const TEXT = 0x000f;

/** What Bank Actions shows: the account's platinum and gold, and the character's secure account. */
interface BankView {
  platinum: number;
  gold: number;
  secure: number;
}

/** The Bank Actions window, as the game sends it: Help, and the secure account's Deposit and Withdraw. */
function bankSheet(view: BankView): Sheet<'help' | 'deposit' | 'withdraw'> {
  return (
    new Sheet<'help' | 'deposit' | 'withdraw'>({
      width: 420,
      height: 180,
      frame: 9300,
      kind: BANK_WINDOW,
      at: [150, 150],
    })
      .cliloc(0, 10, 420, 16, 1113302, { args: '#1156076', color: 1 }) // Bank Actions
      .cliloc(15, 35, 150, 16, 1156044) // Total Gold:
      .text(130, 35, counted(view.gold))
      .cliloc(15, 55, 150, 16, 1156045) // Total Platinum:
      .text(130, 55, counted(view.platinum))
      .cliloc(15, 75, 150, 16, 1157003) // Secure Account:
      .text(130, 75, counted(view.secure))
      .cliloc(270, 35, 90, 16, 1114514, { args: 'Help' })
      .button(370, 35, 'help', [4014, 4015])
      .cliloc(60, 110, 300, 16, 1156068, TEXT) // Deposit Gold into Secure Account
      // Transfers gold from the bank to the player's secure account; capped at 100,000,000 gold. Only funds added to the secure account can be added to the wall safe account.
      .button(20, 110, 'deposit', [4005, 4006], { tooltip: 1156074 })
      .cliloc(60, 140, 300, 16, 1156069, TEXT) // Withdraw Gold from Secure Account
      // Transfers gold from the secure account to the bank.
      .button(20, 140, 'withdraw', [4005, 4006], { tooltip: 1156075 })
  );
}

/** Bank Actions' help, beside it: what the change to account gold is. */
const helpSheet = (): Sheet<never> =>
  new Sheet<never>({
    width: 875,
    height: 480,
    frame: 5170,
    kind: HELP_WINDOW,
    at: [50, 75],
  }).cliloc(50, 40, 775, 440, 1156048, color15(0x6495ed));

/** What a wall safe shows: the gold in it, the reader's secure account, and the last of what was put in and taken out. */
interface SafeView {
  held: number;
  name: string;
  secure: number;
  /** Oldest first: "Name +1,000" or "Name -500". */
  history: readonly string[];
}

/** The Currency Wall Safe, as the game sends it: Deposit and Withdraw, and its Sale Transactions, the newest first. */
function safeSheet(view: SafeView): Sheet<'deposit' | 'withdraw'> {
  const white = 0xffff;
  const sheet = new Sheet<'deposit' | 'withdraw'>({
    width: 400,
    height: 500,
    frame: 83,
    kind: SAFE_WINDOW,
    at: [50, 50],
  })
    .cliloc(0, 10, 400, 16, 1113302, { args: '#1155860', color: white }) // Currency Wall Safe
    .cliloc(20, 35, 380, 16, 1155859, { args: counted(view.held), color: white }) // Gold Deposited: ~1_AMOUNT~
    // ~1_NAME~'s Secure Account: ~2_AMOUNT~
    .cliloc(20, 65, 380, 16, 1155864, {
      args: `${view.name}\t${counted(view.secure)}`,
      color: white,
    })
    .cliloc(20, 125, 100, 16, 1155861, white) // Deposit
    .button(75, 125, 'deposit', [4005, 4006])
    .cliloc(220, 125, 100, 16, 1155862, white) // Withdraw
    .button(300, 125, 'withdraw', [4005, 4006])
    .cliloc(20, 165, 200, 16, 1155863, white); // Sale Transactions:
  [...view.history]
    .reverse()
    .forEach((line, i) => sheet.text(20, 195 + i * 20, line, line.includes(' +') ? 0x44 : 0x26));
  return sheet;
}

previews(
  'bank actions',
  {
    'a little gold': {
      draw: () => bankSheet({ platinum: 0, gold: 12_500, secure: 0 }),
      leads: { help: { window: 'bank actions help', preview: 'the help' } },
    },
    'platinum and a secure account': {
      draw: () => bankSheet({ platinum: 3, gold: 1_234_567, secure: 100_000_000 }),
      leads: { help: { window: 'bank actions help', preview: 'the help' } },
    },
  },
  {
    description: "Time of Legends' Bank Actions, shown as the bank box is opened.",
    file: import.meta.url,
  },
);
previews(
  'bank actions help',
  { 'the help': helpSheet },
  { description: 'What account gold and the secure account are.', file: import.meta.url },
);
previews(
  'currency wall safe',
  {
    empty: () => safeSheet({ held: 0, name: sample.name(0), secure: 0, history: [] }),
    'fifteen transactions': () =>
      safeSheet({
        held: 2_500_000,
        name: sample.name(1),
        secure: 60_000,
        history: sample
          .names(15)
          .map((name, i) => `${name} ${i % 3 === 0 ? '-' : '+'}${counted((i + 1) * 12_500)}`),
      }),
  },
  { description: 'A wall safe of a house, used by those it lets in.', file: import.meta.url },
);
previews(
  'wall safe set access',
  {
    'before Samurai Empire': () =>
      accessWindow<Level>({
        look: 'house',
        choices: safeLevels(false),
        now: 'co-owner',
        owner: sample.name(0),
      }),
    'Guild Members offered': () =>
      accessWindow<Level>({
        look: 'house',
        choices: safeLevels(true),
        now: 'anyone',
        owner: sample.name(0),
        extra: 20,
      }),
  },
  {
    description: "A wall safe's access level, set by its house's owner or a co-owner.",
    file: import.meta.url,
  },
);

export default system(
  'account-gold',
  ({ engine, shard, settings, provide, onStore, onLogout, use, after }) => {
    const mine = settings({
      on: {
        label: 'Account gold',
        help: "Time of Legends' currency account (Publish 90): gold and checks put in the bank go into the account, shared by an account's characters, paid from first; platinum; the secure account and wall safes; gold and platinum offered in a secure trade.",
        type: 'boolean',
        default: false,
        byEra: { tol: true },
      },
    });
    const bank = () =>
      use<{ balance(who: Being): number; takeFromBank(who: Being, amount: number): boolean }>(
        'trade',
      );

    const accountOf = (who: Being): string | undefined => (who.isPlayer ? who.account : undefined);
    const balance = (who: Being): number => {
      const account = accountOf(who);
      return account ? (engine.accountGold(account) ?? 0) : 0;
    };

    function change(who: Being, by: number, why: string): boolean {
      const account = accountOf(who);
      if (!account || !Number.isSafeInteger(by)) return false;
      const was = engine.accountGold(account);
      if (was === undefined || was + by < 0) return false;
      if (!engine.setAccountGold(account, was + by)) return false;
      notifyChange(who, account, by, was + by, why);
      return true;
    }

    function notifyChange(
      who: Being,
      account: string,
      by: number,
      gold: number,
      why: string,
    ): void {
      engine.announce('account.gold', {
        ...engine.describe(who),
        account,
        change: by,
        gold,
        why,
      });
      who.refreshStatus();
      showAgain(who);
    }

    const deposit = (who: Being, amount: number, why: string): boolean =>
      mine.on && amount > 0 && change(who, Math.floor(amount), why);
    // Taken out even with the setting turned off: the gold is not lost to its owner.
    const withdraw = (who: Being, amount: number, why: string): boolean =>
      amount >= 0 && (amount === 0 || change(who, -Math.floor(amount), why));

    /** The gold and checks in something put in the bank (and in what it holds), into the account. How much. */
    function convert(who: Being, thing: Thing): number {
      let total = 0;
      const take = (one: Thing): void => {
        const worth =
          one.kind === 'bank check'
            ? worthOf(one)
            : one.graphic === GOLD && one.madeAs === undefined
              ? one.amount
              : 0;
        if (worth > 0 && deposit(who, worth, 'bank')) {
          one.remove();
          total += worth;
        }
      };
      if (thing.isContainer) {
        const coins: Thing[] = [];
        const look = (inside: Thing, depth: number): void => {
          for (const one of inside.contents()) {
            if (one.graphic === GOLD && one.madeAs === undefined) coins.push(one);
            else if (one.kind !== 'bank check' && depth < 16 && one.isContainer)
              look(one, depth + 1);
          }
        };
        look(thing, 0);
        for (const one of [...coins, ...checksIn(thing)]) take(one);
      } else take(thing);
      if (total > 0) {
        who.tellCliloc(1042763, undefined, { args: counted(total) }); // ~1_AMOUNT~ gold was deposited in your account.
        who.refreshStatus();
      }
      return total;
    }

    function convertBank(who: Being): number {
      const box = who.bankIfAny;
      return mine.on && box && accountOf(who) ? convert(who, box) : 0;
    }

    // Gold or a check put in the bank box, however deep, goes into the account.
    onStore((by, thing, container) => {
      if (!mine.on || !by.isPlayer || !accountOf(by)) return;
      const box = by.bankIfAny;
      if (!box || (container.serial !== box.serial && !container.isWithin(box))) return;
      convert(by, thing);
    });

    // ---- the secure account ------------------------------------------------------

    const secure = (who: Being): number => Math.max(0, Number(who.saved['secureGold'] ?? 0));
    function setSecure(who: Being, amount: number): void {
      const kept = Math.max(0, Math.min(SECURE_MOST, Math.floor(amount)));
      who.save('secureGold', kept > 0 ? kept : undefined);
      showAgain(who);
    }

    /** The amount someone typed, or nothing if it is no whole number of gold. */
    const amountOf = (text: string | undefined): number | undefined => {
      const n = Number((text ?? '').trim().replaceAll(',', ''));
      return Number.isSafeInteger(n) && n > 0 ? n : undefined;
    };

    // ---- the Bank Actions window -------------------------------------------------

    /** Who has the window open, and the way to take each one's away. */
    const open = new Map<number, { away: () => void }>();
    /** Those whose open window shows totals that have since changed. */
    const stale = new Set<number>();

    /**
     * The gold of someone's account, or their secure account, has changed: if the window is open it
     * is shown again with what is there now, a moment later, so that many coins going in at once
     * (a bag of them put in the bank) show it once.
     */
    function showAgain(who: Being): void {
      const serial = who.serial;
      if (!open.has(serial) || stale.has(serial)) return;
      stale.add(serial);
      after(0, () => {
        stale.delete(serial);
        const shown = open.get(serial);
        if (!shown) return;
        // The client keeps a window until it is told to close it, so the old one is taken away first.
        shown.away();
        bankActions(who);
      });
    }

    // One who leaves the game leaves the window with it: it is not shown to them when they are back and their gold changes.
    onLogout(({ serial }) => {
      open.delete(serial);
      stale.delete(serial);
    });

    function bankActions(who: Being): void {
      if (!mine.on || !accountOf(who)) return;
      const shown = { away: (): void => undefined };
      open.set(who.serial, shown);
      shown.away = bankSheet({ ...platinumAndGold(balance(who)), secure: secure(who) }).showThen(
        who,
        (answer) => {
          // Answered or closed, it is open no longer; a later window of theirs is not this one's to forget.
          if (open.get(who.serial) === shown) open.delete(who.serial);
          if (answer?.pressed === 'help') {
            helpSheet().showThen(who, () => undefined);
            return bankActions(who);
          }
          if (answer?.pressed === 'deposit') {
            who.tellCliloc(1155865); // Enter amount to deposit:
            return who.promptThen((text) => {
              const v = amountOf(text);
              const room = SECURE_MOST - secure(who);
              if (v === undefined || v > room || v > (bank()?.balance(who) ?? 0))
                who.tellCliloc(1155867); // The amount entered is invalid. Verify that there are sufficient funds to complete this transaction.
              else if (bank()?.takeFromBank(who, v)) {
                setSecure(who, secure(who) + v);
                who.tellCliloc(1155856, undefined, { args: counted(v) }); // ~1_AMOUNT~ gold has been removed from your bank box.
                who.tellCliloc(1153188); // Transaction successful:
                engine.announce('account.secure', {
                  ...engine.describe(who),
                  change: v,
                  secure: secure(who),
                });
              } else who.tellCliloc(1155867);
              bankActions(who);
            });
          }
          if (answer?.pressed === 'withdraw') {
            who.tellCliloc(1155866); // Enter amount to withdraw:
            return who.promptThen((text) => {
              const v = amountOf(text);
              if (v === undefined || v > secure(who)) who.tellCliloc(1155867);
              else if (deposit(who, v, 'secure')) {
                setSecure(who, secure(who) - v);
                who.tellCliloc(1042763, undefined, { args: counted(v) }); // ~1_AMOUNT~ gold was deposited in your account.
                who.tellCliloc(1153188); // Transaction successful:
                engine.announce('account.secure', {
                  ...engine.describe(who),
                  change: -v,
                  secure: secure(who),
                });
              } else who.tellCliloc(1155867);
              bankActions(who);
            });
          }
        },
      );
    }

    // ---- trades ------------------------------------------------------------------

    const tradeBalance = (who: Being): number | undefined =>
      mine.on && accountOf(who) && engine.accountGold(accountOf(who)!) !== undefined
        ? balance(who)
        : undefined;
    function tradeSettle(
      one: Being,
      other: Being,
      oneGold: number,
      otherGold: number,
    ): false | (() => void) {
      const first = accountOf(one);
      const second = accountOf(other);
      if (!mine.on || !first || !second) return false;
      const a = engine.accountGold(first);
      const b = engine.accountGold(second);
      if (
        a === undefined ||
        b === undefined ||
        !Number.isSafeInteger(oneGold) ||
        !Number.isSafeInteger(otherGold) ||
        oneGold < 0 ||
        otherGold < 0 ||
        a < oneGold ||
        b < otherGold
      )
        return false;
      const delta = otherGold - oneGold;
      if (!delta || first.toLowerCase() === second.toLowerCase()) return () => undefined;
      const nextA = a + delta;
      const nextB = b - delta;
      if (!Number.isSafeInteger(nextA) || !Number.isSafeInteger(nextB)) return false;
      // These synchronous setters only update the record and its dirty flag.
      // No script or client is notified until both balances and all items are committed.
      if (!engine.setAccountGold(first, nextA)) return false;
      if (!engine.setAccountGold(second, nextB)) {
        engine.setAccountGold(first, a);
        return false;
      }
      return () => {
        notifyChange(one, first, delta, nextA, 'trade');
        notifyChange(other, second, -delta, nextB, 'trade');
      };
    }

    function tradePay(from: Being, to: Being, amount: number): boolean {
      const notify = amount > 0 && tradeSettle(from, to, amount, 0);
      if (!notify) return false;
      notify();
      return true;
    }

    /** "Trade" on another player, from Time of Legends on: a secure trade with nothing in it yet. */
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!engine.era.atLeast('tol') || !viewer.isPlayer || !target.isPlayer || viewer.is(target))
        return [];
      if (viewer.dead || target.dead) return [];
      return [{ cliloc: 1077728, range: 2, run: () => void engine.openTrade(viewer, target) }]; // Trade
    }

    const words = (amount: number): string => {
      const { platinum, gold } = platinumAndGold(amount);
      if (platinum > 0 && gold > 0)
        return `${counted(platinum)} platinum and ${counted(gold)} gold`;
      return platinum > 0 ? `${counted(platinum)} platinum` : `${counted(gold)} gold`;
    };

    // ---- the wall safe -------------------------------------------------------------

    const houses = () => use<Houses>('houses');
    const addons = () => use<Addons>('addons');
    const held = (safe: Thing): number => Math.max(0, Number(safe.data['held'] ?? 0));
    const historyOf = (safe: Thing): string[] =>
      Array.isArray(safe.data['history']) ? (safe.data['history'] as string[]) : [];
    const houseOfSafe = (safe: Thing): number | undefined =>
      safe.spot && safe.map !== undefined
        ? engine.houseAt({ map: safe.map, ...safe.spot })?.serial
        : undefined;
    const levelOf = (safe: Thing): Level =>
      LEVELS.find((one) => one === safe.data['level']) ?? 'co-owner';
    const houseOwnerOf = (safe: Thing): number | undefined =>
      safe.spot && safe.map !== undefined
        ? engine.houseAt({ map: safe.map, ...safe.spot })?.owner
        : undefined;

    /** The deed: aimed at a spot of one's own house with a wall to its north or its west, the safe is hung there. */
    function placeSafe(deed: Thing, by: Being): void {
      if (!deed.isWithin(by.pack ?? deed)) return by.tellCliloc(1080058); // This must be in your backpack to use it.
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !deed.exists) return;
          if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1080058);
          const at = { map: by.map, x: spot.x, y: spot.y, z: by.z };
          const standing = engine.houseAt(by)?.serial;
          // On whichever floor they stand: the safe is made on the ground and then hung at their height.
          const tryWall = (dx: number, dy: number) =>
            addons()?.fitProblem(by, at, { dx, dy }, 0, true);
          const north = tryWall(0, -1);
          const west = tryWall(-1, 0);
          const fits = (fit: ReturnType<typeof tryWall>): fit is { house: number } =>
            fit !== undefined && 'house' in fit;
          let graphic: number | undefined;
          let house: number | undefined;
          if (fits(north) && fits(west)) {
            // Against both, the way they face says which.
            const facing = by.facing & 7;
            graphic = facing === 0 || facing === 4 ? 0x8b8f : 0x8b90;
            house = north.house;
          } else if (fits(north)) [graphic, house] = [0x8b8f, north.house];
          else if (fits(west)) [graphic, house] = [0x8b90, west.house];
          if (house === undefined || graphic === undefined) {
            const problem = [north, west].find(
              (fit): fit is { problem: number } => fit !== undefined && 'problem' in fit,
            );
            return by.tellCliloc(
              problem?.problem === 500269 || !problem ? 500268 : problem.problem, // This object needs to be mounted on something.
            );
          }
          if (standing !== house || !(houses()?.coOwns(by, house) ?? false))
            return by.tellCliloc(500274); // You can only place this in a house that you own!
          const safe = shard.create('wall safe', at);
          if (!safe) return;
          safe.place(at);
          if (safe.graphic !== graphic) engine.setGraphic(safe, graphic);
          safe.set('owner', by.serial);
          safe.set('level', 'co-owner');
          addons()?.adopt([safe], 'wall safe deed', house, by, { answers: 'account-gold' });
          deed.remove();
        },
        'Where would you like to place it?',
        { ground: true },
      );
    }

    function useSafe(safe: Thing, by: Being): void {
      if (!by.isPlayer || !safe.spot) return;
      if (by.distanceTo({ map: safe.map ?? by.map, ...safe.spot }) > 3) return;
      const house = houseOfSafe(safe);
      if (house === undefined || engine.houseAt(by)?.serial !== house)
        return by.tellCliloc(1061637); // You are not allowed to access this.
      if (!(houses()?.secureAccess(by, house, levelOf(safe)) ?? false))
        return by.tellCliloc(1061637);
      showSafe(safe, by);
    }

    function showSafe(safe: Thing, by: Being): void {
      safeSheet({
        held: held(safe),
        name: by.name,
        secure: secure(by),
        history: historyOf(safe),
      }).showThen(by, (answer) => {
        if (!answer) return;
        const putting = answer.pressed === 'deposit';
        by.tellCliloc(putting ? 1155865 : 1155866); // Enter amount to deposit: / Enter amount to withdraw:
        by.promptThen((text) => {
          if (!safe.exists) return;
          const v = amountOf(text);
          const house = houseOfSafe(safe);
          if (
            house === undefined ||
            !(houses()?.secureAccess(by, house, levelOf(safe)) ?? false) ||
            !safe.spot ||
            by.distanceTo({ map: safe.map ?? by.map, ...safe.spot }) > 3
          )
            return by.tellCliloc(1061637);
          if (v === undefined || v > (putting ? secure(by) : held(safe))) {
            by.tellCliloc(1155867); // The amount entered is invalid. Verify that there are sufficient funds to complete this transaction.
            return showSafe(safe, by);
          }
          // As much as the safe, or the secure account, has room for.
          const moved = Math.min(v, putting ? SECURE_MOST - held(safe) : SECURE_MOST - secure(by));
          if (moved <= 0) {
            by.tellCliloc(1155867);
            return showSafe(safe, by);
          }
          setSecure(by, secure(by) + (putting ? -moved : moved));
          safe.set('held', held(safe) + (putting ? moved : -moved));
          safe.set(
            'history',
            [...historyOf(safe), `${by.name} ${putting ? '+' : '-'}${counted(moved)}`].slice(-15),
          );
          engine.announce('account.wall-safe', {
            ...engine.describe(by),
            safe: safe.serial,
            change: putting ? moved : -moved,
            held: held(safe),
          });
          showSafe(safe, by);
        });
      });
    }

    /** "Set Access" on a safe, for its house's owner and co-owners. */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'wall safe') return [];
      const house = houseOfSafe(thing);
      if (house === undefined || !(houses()?.coOwns(viewer, house) ?? false)) return [];
      return [
        {
          cliloc: 6203, // Set Access
          range: 3,
          run: () => setAccess(viewer, thing),
        },
      ];
    }

    /** The safe's access level, in the house's Set Access window: Guild Members from Samurai Empire on. */
    function setAccess(viewer: Being, safe: Thing): void {
      const guild = engine.era.atLeast('se');
      const owner = houseOwnerOf(safe);
      accessWindow<Level>({
        look: 'house',
        kind: ACCESS_WINDOW,
        choices: safeLevels(guild),
        now: levelOf(safe),
        owner: owner === undefined ? '' : (shard.nameOf(owner) ?? ''),
        extra: guild ? 20 : 0,
      }).showThen(viewer, (answer) => {
        const level = answer?.pressed;
        if (!level || !safe.exists) return;
        if (level === levelOf(safe)) return viewer.tellCliloc(1061281); // Access level unchanged.
        safe.set('level', level);
        viewer.tellCliloc(1061280); // New access level set.
      });
    }

    /** Chopped: a safe with gold in it will not be; an empty one goes back as its deed to its house's owner, or whoever placed it. */
    function chopped(by: Being, piece: Thing): void {
      if (piece.kind !== 'wall safe') return;
      if (held(piece) > 0) return by.tellCliloc(1155841); // You can't use a bladed item on a wall safe with a balance.
      const house = houseOfSafe(piece);
      const placer = addons()?.placedBy(piece) === by.serial;
      if (house === undefined || !((houses()?.owns(by, house) ?? false) || placer))
        return by.tellCliloc(1113134); // You can only redeed items in your own house!
      const kept = addons()?.takeOff(piece);
      if (!kept) return;
      engine.soundAt({ map: by.map, ...(piece.spot ?? { x: by.x, y: by.y, z: by.z }) }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      by.give('wall safe deed', 1);
      engine.announce('house.addon.redeeded', {
        ...engine.describe(by),
        addon: 'wall safe',
        house: kept.house,
      });
    }

    /**
     * The house a safe hangs in is coming down: what it holds goes to the
     * account of whoever placed it. Where there is no such account to take
     * it, it is left where the safe hung as bank checks, beside the safe's
     * deed, so that it is not lost with the safe.
     */
    function falling(pieces: readonly Thing[], by: number): void {
      for (const safe of pieces) {
        if (safe.kind !== 'wall safe' || held(safe) === 0) continue;
        const account = engine.accountOfCharacter(by);
        const gold = held(safe);
        const was = account ? engine.accountGold(account) : undefined;
        if (account && was !== undefined && engine.setAccountGold(account, was + gold)) {
          safe.set('held', 0);
          engine.announce('account.gold', {
            serial: by,
            account,
            change: gold,
            gold: was + gold,
            why: 'wall safe',
          });
          continue;
        }
        if (!safe.spot || safe.map === undefined) continue;
        const spot = { map: safe.map, ...safe.spot };
        for (let left = gold; left > 0; left -= CHECK_MOST) {
          const check = shard.create('bank check', spot);
          if (!check) break;
          check.set('worth', Math.min(left, CHECK_MOST));
          safe.set('held', Math.max(0, left - CHECK_MOST));
        }
      }
    }

    provide('account-gold', {
      on: () => mine.on,
      balance,
      deposit,
      withdraw,
      convertBank,
      secure,
      setSecure,
      bankActions,
      tradeBalance,
      tradePay,
      tradeSettle,
      words,
      menu,
      thingMenu,
      chopped,
      falling,
      placeSafe,
      useSafe,
    } satisfies AccountGold & Record<string, unknown>);
  },
  "Time of Legends' account gold: the currency account each account shares on the shard, platinum, the Bank Actions window, the secure account and wall safes, and account gold in secure trades.",
);
