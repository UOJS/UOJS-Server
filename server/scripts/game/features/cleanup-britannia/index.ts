import {
  client,
  system,
  type Being,
  type Creature,
  type EraKey,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { ITEM_SET } from '../../items/_item-sets.ts';
import { materialNamed } from '../../crafting/_materials.ts';
import {
  Sheet,
  confirmSheet,
  confirmThen,
  pickFromSheet,
  pickFromThen,
  previews,
  rewardsList,
  windowKind,
  type ConfirmOptions,
  type PickFromOptions,
} from '../../_ui/index.ts';
import { REWARDS, REWARD_OF, pointsOf, type CleanupReward } from './_data.ts';
import { sherryHears } from './items.ts';
import { COMMONS_MAP, inCommons } from '../britain-commons/_data.ts';

/**
 * Clean Up Britannia, from High Seas: Publish 72 (21 September 2011) brought
 * it back, "a way to clean up all the clutter" for points and rewards, and
 * it stayed (Publish 78's steward, Publish 83's values and rewards, Publish
 * 86's). _data.ts has what things are worth and the rewards.
 *
 * - Turning in: "Use a trash can, public or in your house, to discard
 *   items. You will receive points once they are destroyed." Whatever is
 *   dropped in a house's trash barrel, or in one of the trash barrels staff
 *   set out ("Trash - Keep Britannia Clean"), is valued as it goes in (a
 *   container for itself and all it holds), and counted for whoever dropped
 *   it once the barrel empties, three minutes after (1010442; a barrel
 *   staff set out waits three minutes from the last thing dropped), or at
 *   once when it holds fifty things ("The trash is full! Emptying!",
 *   501478). Whatever was taken out again meanwhile counts for nothing. Each
 *   is told what it came to (1151280) and their total (1151281). One thing
 *   in a hundred thrown away is not destroyed but turns up in the Cavern of
 *   the Discarded on Ter Mur.
 * - The 16th anniversary's enormous Venus flytrap (Publish 83, September
 *   2013: "functions just like a trash can which allows you to have more than
 *   one trash can in your house and is tied to the Clean up points"), locked
 *   down or secure in a house, is one too, open to anyone: what goes in "will
 *   be digested in three minutes" (1154485), or at once when full ("I am
 *   stuffed!", 1154484), and it says something of its meal as it empties.
 * - "Appraise For Cleanup", a trash barrel's menu (1151298, from two
 *   tiles): the cursor values things in one's pack again and again until it
 *   is put away, each and all they hold (1151271 to 1151274).
 * - The points are each character's own, kept to a hundredth, with no most.
 * - The Cleanup Officers, "in New Magincia, Britain, New Haven, Ter Mur,
 *   or Buccaneer's Den" (Britain, New Magincia and Buccaneer's Den on both
 *   facets, New Haven on Trammel, the Royal City on Ter Mur), stand by each
 *   town's bank (placed by this system, a setting turns it off): one
 *   double-clicked within five tiles shows one's points and the rewards
 *   (the Community Collections' window: those one has the points for may
 *   be chosen, and are made in the pack once confirmed, 1073621; 1073122
 *   for too few, 1074361 for a full pack).
 * - The rewards' own ways: the Bestial set's Berserk ("The wearer gains a
 *   Berserk combat effect at low health"): hurt below half one's hit
 *   points while wearing any of it, one flies into a rage (1151532) that
 *   shrugs off two more than the pieces worn times its level of each blow
 *   after (1151539) and blocks as much of any healing (1151540), its level
 *   (one to five) growing with every fifty hit points taken (1151533) and
 *   falling again after three seconds unhurt (1151534), ending after ten,
 *   the rage's colour on the wearer and the pieces. The Fisherman's adds to
 *   bait (game/skills/fishing.ts). The pigments, the beehive, the mailbox and Sherry the
 *   Mouse's statue (features/cleanup-britannia/items.ts) and the steward.
 * - The steward (Publish 78): "requires 125 house item storage and one
 *   vendor slot to place and may only be placed in public houses": placed
 *   from its deed by the house's owner or a co-owner within the house, not
 *   by a door (1151655). It counts as a vendor and takes 125 of the
 *   storage. Its owner's menu renames it (1155203, twenty letters at most),
 *   sets its keyword (1153254), opens its pack (3006145), changes its body
 *   (1151585: a man or a woman, human, elf or gargoyle), swaps clothes with
 *   it (1151606), turns it (1151586) and makes it a deed again once its pack
 *   is empty (1151601, 1153315). Whatever its owner gives it goes in its
 *   pack; anyone saying its keyword within twelve tiles is given one thing
 *   from it at random (1072223), once a day.
 *
 * Told: `cleanup.points` (anyone's points changed: why `turned in`,
 * `reward`, `exchange` or `staff`), `cleanup.rewarded`, `cleanup.steward`,
 * `cleanup.exchanged`. Read in a
 * character's `cleanupPoints` and the world's `cleanup`; set by staff with
 * POST /api/characters/cleanup and POST /api/world/cleanup.
 *
 * From Endless Journey:
 *
 * - Publish 100 (June 2018): "Cleanup Britannia points can now be exchanged
 *   between characters on an account" at the "Cleanup Exchange Stone located
 *   at the Britain Commons", and "The Britain Cleanup Officer will now spawn
 *   in the Britain Commons": on Trammel the Britain officer stands in the
 *   Commons (one left by the bank goes), the stone beside it, placed and taken
 *   away with the officers. The stone, used from three tiles (1019045), shows
 *   one's points and the account's in the exchange (1158449 to 1158466):
 *   Deposit puts all of a character's points in (1158452; none, 1158451), and
 *   only while the exchange is empty, as the client's words have it ("Withdraw
 *   those points before trying to deposit more.", 1158450); Withdraw gives
 *   all it holds to the character using it (1158453; none, 1158457).
 * - Publish 105 (18 June 2019) gave many things new values (_data.ts).
 *
 * Left out: the cap 1158456 speaks of ("you have too many"): this server's
 * points have no most. Publish 104's "Match & match chord can be turned in"
 * and "Existing swabs can be turned in" say no value. And as acting on what
 * this server does not have: Spring Cleaning 2008's leftover points (no such
 * points were kept here). The Virtuoso set's Bard Mastery Bonus is the
 * masteries' (game/skills/masteries.ts): a piece used while worn with its set whole
 * doubles a bard's mastery bonus for a minute.
 * In a world of Stygian Abyss before High Seas the barrels send nothing to
 * the Cavern of the Discarded: that is Stygian Abyss's, and left for it.
 */

/** What this system offers under the name "cleanup-britannia". */
export interface CleanupBritannia {
  /** Someone's points, and what is kept of a character's saved values. */
  pointsOf(who: Being): number;
  of(saved: Readonly<Record<string, unknown>>): number;
  setPoints(who: Being, points: number, why?: string): number;
  award(who: Being, points: number, why: string): number;
  /** What a thing is worth, with all it holds. */
  appraise(thing: Thing): number;
  /** Whether a thing is a trash barrel that counts. */
  isBarrel(thing: Thing): boolean;
  /** Empties a barrel: counts what is in it for whoever threw it, and destroys it. */
  empty(barrel: Thing, message?: number): void;
  showRewards(who: Being, officer: Being): void;
  placeOfficers(): number;
  removeOfficers(): number;
  mailed(box: Thing, given: Thing, by: Being): void;
  honeypots(hive: Thing): number;
  useBeehive(hive: Thing, by: Being): void;
  /** Told by the houses system as a thing is locked down or let go: a beehive's bees come and go. */
  lockChanged(thing: Thing, locked: boolean): void;
  usePigment(pot: Thing, by: Being): void;
  useStewardDeed(deed: Thing, by: Being): void;
  /** A house's stewards, as vendors; and the storage they take. */
  stewardsIn(house: number): number;
  storageIn(house: number): number;
  /** How far gone someone's Berserk is: 0 for none. */
  berserkOf(who: Being): number;
  /** From Endless Journey, the Britain Commons' exchange stone used: its window. */
  useExchange(stone: Thing, who: Being): void;
  /** All of a character's points into its account's exchange (which must hold none), or what it holds back to them: false, and they are told why, if not. */
  deposit(who: Being): boolean;
  withdraw(who: Being): boolean;
  /** The points an account holds in the exchange; staff set it. */
  exchangeOf(account: string): number;
  setExchange(account: string, points: number): number;
  status(): Record<string, unknown>;
}

const POINTS_KEY = 'cleanupPoints';
const REWARD_WINDOW = windowKind(0x6c21, import.meta.url, "Clean Up Britannia's rewards");
const CONFIRM_WINDOW = windowKind(0x6c22, import.meta.url, 'a Clean Up Britannia reward chosen');
const OFFICER = 'cleanupofficer',
  STEWARD = 'cleanupsteward';
const OFFICER_RANGE = 5;
/** Where the officers stand: by each of these towns' banks, on these maps. */
const OFFICER_TOWNS: readonly { town: string; maps: readonly number[] }[] = [
  { town: 'Britain', maps: [0, 1] },
  { town: 'Magincia', maps: [0, 1] },
  { town: 'New Haven', maps: [1] },
  { town: 'Royal City', maps: [5] },
  { town: "Buccaneer's Den", maps: [0, 1] },
];
const EMPTY_SECONDS = 180;
const FULL_AT = 50;
/** The Cavern of the Discarded, on Ter Mur, where one thing thrown away in a hundred ends up. */
const CAVERN = { map: 5, x: 901, y: 482, w: 40, h: 27 } as const;
const CAVERN_CHANCE = 0.01;
const REWARD_SOUND = 0x5a7;
/** The rage's colours: its first, and one more for each level. */
const BERSERK_HUE = 1255;
const BESTIAL_HUE = 2010;
const HONEY_MS = 4 * 3_600_000;
const MOST_HONEY = 10;
/** The 16th anniversary's flytrap, a trash can of Clean Up Britannia's. */
const FLYTRAP = 'enormous venus flytrap';
/** The bees about a beehive locked down. */
const BEES = 2331;
const STEWARD_STORAGE = 125;
const EXCHANGE_WINDOW = windowKind(0x6c23, import.meta.url, 'the Cleanup Point Exchange');
const BODY_WINDOW = windowKind(0x7f7d, import.meta.url, "a steward's body");
/**
 * Where in the Britain Commons the officer and the exchange stone stand from Endless Journey, or the nearest
 * free spots: by the steps of the Commons' hall, the stone beside the officer. No source places them; these are the
 * server's own.
 */
const OFFICER_AT = { x: 1466, y: 1709 };
const EXCHANGE_AT = { x: 1466, y: 1711 };
const STEWARD_DAY_MS = 86_400_000;
/** A steward's bodies to choose from: a man or a woman, human, elf or gargoyle. */
const BODIES: readonly (readonly [string, number])[] = [
  ['A human man', 400],
  ['A human woman', 401],
  ['An elven man', 605],
  ['An elven woman', 606],
  ['A gargoyle man', 666],
  ['A gargoyle woman', 667],
];

// ---- the windows ----------------------------------------------------------------------------------

/**
 * The rewards (the community collections' scroll): "Your Reward Points:" and
 * ten rewards to a page the client turns, 22 apart, each its button where it
 * can be afforded (standing for its place among the rewards), its item (grey
 * where it cannot) and what it costs.
 */
const rewardsSheet = (points: number, rewards: readonly CleanupReward[]): Sheet<number> =>
  rewardsList<number>({
    look: 'cleanup',
    kind: REWARD_WINDOW,
    title: 1151316, // Clean Up Britannia Rewards
    points,
    pointsText: (n) => String(Math.floor(n)),
    costText: (n) => n.toLocaleString('en-US'),
    rewards: rewards.map((reward, i) => ({
      value: i,
      graphic: reward.graphic,
      ...(reward.hue !== undefined ? { hue: reward.hue } : {}),
      points: reward.points,
      tooltip: reward.label,
      id: 200 + i,
    })),
  });

/** Are you sure you wish to select this? (the collections' Confirm Selection), with the reward. */
const confirmOf = (reward: CleanupReward): ConfirmOptions => ({
  look: 'reward',
  kind: CONFIRM_WINDOW,
  text: { cliloc: 1074975 }, // Are you sure you wish to select this?
  item: { graphic: reward.graphic, hue: reward.hue ?? 0 },
});

/** The Cleanup Point Exchange: the points they have and the exchange holds, Deposit and Withdraw. */
function exchangeSheet(points: string, held: string): Sheet<'deposit' | 'withdraw'> {
  return new Sheet<'deposit' | 'withdraw'>({
    kind: EXCHANGE_WINDOW,
    width: 370,
    height: 245,
    frame: 0,
    at: [100, 100],
  })
    .panel(0, 0, 370, 245, 0x53)
    .cliloc(120, 15, 250, 20, 1158449, 0x7fff) // Cleanup Point Exchange
    .cliloc(15, 40, 340, 20, 1158454, { args: points, color: 0x7fff }) // Your Cleanup Point Balance: ~1_VALUE~
    .cliloc(15, 70, 340, 20, 1158455, { args: held, color: 0x7fff }) // Points Currently in Exchange: ~1_VALUE~
    .button(20, 105, 'deposit', [4005, 4006])
    .cliloc(60, 105, 100, 20, 1158466, 0x7fff) // Deposit Points
    .button(20, 127, 'withdraw', [4005, 4006])
    .cliloc(60, 127, 100, 20, 1158465, 0x7fff) // Withdraw Points
    .cliloc(15, 170, 340, 20, 1158459, { args: points, color: 0x59fd }) // You can currently deposit ~1_VALUE~ points.
    .cliloc(15, 200, 340, 20, 1158458, { args: held, color: 0x59fd }); // You can currently withdraw ~1_VALUE~ points.
}

/** The bodies a steward may have, to choose one from: Customize Body. */
const BODY_OPTIONS: PickFromOptions<readonly [string, number]> = {
  title: { cliloc: 1151585 }, // Customize Body
  intro: 'What should the steward be?',
  items: BODIES,
  label: ([name]) => name,
  height: 300,
  kind: BODY_WINDOW,
};

previews(
  'clean up britannia rewards',
  {
    'the rewards': { draw: () => rewardsSheet(2500.75, REWARDS), leads: () => 'a reward chosen' },
    'the rewards, no points': () => rewardsSheet(0, REWARDS),
    'a reward chosen': () => confirmSheet(confirmOf(REWARDS[0]!)),
  },
  {
    description: "Clean Up Britannia: an officer's rewards for the points, and a reward confirmed.",
    file: import.meta.url,
  },
);
previews(
  'clean up britannia',
  {
    'the point exchange': () => exchangeSheet('1,234', '0'),
    "a steward's body": () => pickFromSheet(BODY_OPTIONS, 0),
  },
  {
    description: "Clean Up Britannia: the Cleanup Point Exchange, and a steward's body chosen.",
    file: import.meta.url,
  },
);

interface Pending {
  by: number;
  serial: number;
  points: number;
}
interface StewardRecord {
  owner: number;
  house: number;
  name: string;
  keyword: string;
  map: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  body: number;
  pack?: number;
  worn: { serial: number; layer: number }[];
  given: Record<string, number>;
}
interface Rage {
  taken: number;
  last: number;
  level: number;
  /** The rage's colour now, and the pieces it is on. */
  hue: number;
  pieces: number[];
}
type Menu = { cliloc: number; range: number; run: () => void }[];

const round = (n: number): number => Math.round(n * 100) / 100;
const told = (n: number): string => String(round(n));

export default system(
  'cleanup-britannia',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    settings,
    forbid,
    after,
    every,
    adjust,
    onSpeech,
    onGive,
    onGearChange,
    onDeath,
    onLogin,
    onSplit,
    onStore,
  }) => {
    const mine = settings({
      officers: {
        label: 'Cleanup Officers stand in the towns',
        help: 'Publish 72: "Speak to a Cleanup Officer in New Magincia, Britain, New Haven, Ter Mur, or Buccaneer\'s Den". Off takes them away.',
        type: 'boolean',
        default: true,
      },
    });
    const of = (saved: Readonly<Record<string, unknown>>): number => {
      const kept = saved[POINTS_KEY];
      return typeof kept === 'number' && Number.isFinite(kept) ? kept : 0;
    };
    const pointsOfWho = (who: Being): number => of(who.saved);

    function setPoints(who: Being, to: number, why = 'staff'): number {
      const was = pointsOfWho(who);
      const now = Math.max(0, round(to));
      who.save(POINTS_KEY, now);
      if (now !== was)
        engine.announce('cleanup.points', { ...engine.describe(who), points: now, was, why });
      return now;
    }
    function award(who: Being, amount: number, why: string): number {
      const now = setPoints(who, pointsOfWho(who) + amount, why);
      who.tellCliloc(1151281, undefined, { args: told(now) }); // Your Clean Up Britannia point total is now ~1_VALUE~!
      return now;
    }

    // ---- what things are worth ------------------------------------------------------

    let firstResources: Map<number, number> | undefined;
    const firstResource = (graphic: number): number | undefined => {
      if (!firstResources) {
        firstResources = new Map();
        for (const trade of Object.values(engine.crafts()))
          for (const recipe of trade.recipes) {
            const amount = recipe.needs[0]?.amount;
            const look = (recipe as { graphic?: number }).graphic;
            if (look !== undefined && amount !== undefined && !firstResources.has(look))
              firstResources.set(look, amount);
          }
      }
      // A silver ring or bracelet is valued as the gold one a tinker makes.
      const asGold = graphic === 0x1f09 ? 0x108a : graphic === 0x1f06 ? 0x1086 : graphic;
      return firstResources.get(asGold);
    };
    const appraiser = {
      firstResource,
      weightOf: (thing: Thing): number =>
        use<{ weightOf(thing: Thing): number }>('imbuing')?.weightOf(thing) ?? 0,
      isVvVItem: (thing: Thing): boolean =>
        use<{ isVvVItem(thing: Thing): boolean }>('vvv')?.isVvVItem(thing) ?? false,
      atLeast: (era: EraKey): boolean => engine.era.atLeast(era),
    };
    const worth = (thing: Thing): number => pointsOf(thing, appraiser);
    /** A thing and everything it holds, however deep. */
    const allOf = (thing: Thing): Thing[] => [thing, ...thing.contents().flatMap(allOf)];
    const appraise = (thing: Thing): number =>
      round(allOf(thing).reduce((sum, one) => sum + worth(one), 0));

    // ---- the trash barrels -----------------------------------------------------------

    /** The 16th anniversary's enormous Venus flytrap (Publish 83): "functions just like a trash can ... tied to the Clean up points". */
    const isFlytrap = (thing: Thing): boolean => thing.kind === FLYTRAP;
    const isBarrel = (thing: Thing): boolean =>
      thing.data['trash'] === true ||
      thing.kind === 'cleanup trash barrel' ||
      thing.madeAs === 'cleanup trash barrel' ||
      isFlytrap(thing);
    const pendingOf = (barrel: Thing): Pending[] =>
      store.get<Pending[]>(`pending:${barrel.serial}`) ?? [];
    const keepPending = (barrel: Thing, list: Pending[]): void =>
      list.length > 0
        ? store.set(`pending:${barrel.serial}`, list)
        : store.delete(`pending:${barrel.serial}`);
    const count = (barrel: Thing): number =>
      barrel.contents().reduce((sum, one) => sum + allOf(one).length, 0);

    /** The barrel a thing is, or lies in however deep. */
    const barrelHolding = (thing: Thing): Thing | undefined => {
      let at: Thing | undefined = thing;
      while (at && !isBarrel(at)) at = at.container;
      return at;
    };
    /** The pile in a barrel that what is being put down would join, and what it was worth before: the drop told of next, if it is let, is this one. */
    let joining: { pile: number; was: number } | undefined;
    forbid('put', (by, { into, joins }) => {
      joining = undefined;
      if (!('graphic' in into) || !by.isPlayer) return undefined;
      // Into a barrel, into a bag (however deep) in one, or onto a pile that lies in one.
      const barrel = barrelHolding(into);
      if (!barrel) return undefined;
      // The flytrap eats only as a house's: locked down or secure in one, as the plant placed there was.
      if (
        isFlytrap(barrel) &&
        barrel.data['lockedDown'] === undefined &&
        barrel.data['secure'] === undefined
      )
        return { cliloc: 1061637 }; // You are not allowed to access this.
      const pile = joins ?? (!isBarrel(into) && !into.isContainer ? into : undefined);
      if (pile) joining = { pile: pile.serial, was: worth(pile) };
      return undefined;
    });
    // Valued as it goes in; counted once the barrel empties, if it is still there.
    onStore((by, thing, container) => {
      const joined = joining?.pile === thing.serial ? joining : undefined;
      joining = undefined;
      const barrel = by.isPlayer ? barrelHolding(container) : undefined;
      if (!barrel) return;
      let list = pendingOf(barrel);
      if (joined) {
        // The pile took it in and is worth more: the more is whoever added it's.
        const points = round(worth(thing) - joined.was);
        if (points > 0) list.push({ by: by.serial, serial: thing.serial, points });
      } else {
        for (const one of allOf(thing)) {
          const points = worth(one);
          // Counted already and worth the same (moved about in the barrel, or taken out and put back), it stays whoever's it was; else it is counted anew, not twice.
          const before = list.filter((other) => other.serial === one.serial);
          if (before.length > 0) {
            if (round(before.reduce((sum, other) => sum + other.points, 0)) === round(points))
              continue;
            list = list.filter((other) => other.serial !== one.serial);
          }
          if (points > 0) list.push({ by: by.serial, serial: one.serial, points });
        }
      }
      keepPending(barrel, list);
      after(0, () => {
        if (!barrel.exists) return;
        // The trash is full!  Emptying! / I am stuffed!  Let me make some room...
        if (count(barrel) >= FULL_AT) return empty(barrel, isFlytrap(barrel) ? 1154484 : 501478);
        // Taken out again already, it puts nothing off; but what it left behind, or left counted, still has its time to wait.
        const stays = thing.exists && thing.isWithin(barrel);
        if (stays) by.tellCliloc(isFlytrap(barrel) ? 1154485 : 1010442); // The item will be digested / deleted in three minutes.
        // A barrel set out in town waits three minutes from the last thing; a house's empties as the house has it.
        if (barrel.data['trash'] !== true && (stays || barrel.data['emptyAt'] === undefined)) {
          barrel.set('emptyAt', Date.now() + EMPTY_SECONDS * 1000);
          store.set(`barrel:${barrel.serial}`, true);
        }
      });
    });
    // Part of a pile lifted out of a barrel: what is left in it is still counted, for what it is now worth.
    onSplit((_by, taken, rest) => {
      const barrel = rest.container && barrelHolding(rest.container);
      if (!barrel) return;
      const list = pendingOf(barrel);
      const theirs = list.filter((one) => one.serial === taken.serial);
      if (theirs.length === 0) return;
      const before = theirs.reduce((sum, one) => sum + one.points, 0);
      const share = before > 0 ? Math.min(1, worth(rest) / before) : 0;
      keepPending(barrel, [
        ...list.filter((one) => one.serial !== taken.serial),
        ...theirs
          .map((one) => ({ ...one, serial: rest.serial, points: round(one.points * share) }))
          .filter((one) => one.points > 0),
      ]);
    });
    every(5, () => {
      for (const key of store.keys()) {
        if (!key.startsWith('pending:')) continue;
        const barrel = shard.thing(Number(key.slice(8)));
        if (!barrel?.exists) store.delete(key);
      }
    });
    // The barrels staff set out, three minutes after the last thing dropped in.
    const barrels = (): Thing[] =>
      store
        .keys()
        .filter((key) => key.startsWith('barrel:'))
        .map((key) => {
          const one = shard.thing(Number(key.slice(7)));
          // A barrel that is gone is forgotten.
          if (!one?.exists) store.delete(key);
          return one;
        })
        .filter((one): one is Thing => one?.exists === true);
    every(5, () => {
      for (const barrel of barrels()) {
        const at = barrel.data['emptyAt'];
        if (typeof at === 'number' && at <= Date.now()) empty(barrel);
        // Emptied, it is watched again from the next thing dropped in.
        if (barrel.data['emptyAt'] === undefined) store.delete(`barrel:${barrel.serial}`);
      }
    });

    /** Somewhere in the Cavern of the Discarded to leave a thing: a spot one could stand on, in fifty tries. */
    function cavernSpot(): Required<Spot> | undefined {
      for (let i = 0; i < 50; i++) {
        const x = CAVERN.x + Math.floor(Math.random() * (CAVERN.w + 1));
        const y = CAVERN.y + Math.floor(Math.random() * (CAVERN.h + 1));
        const z = engine.standableZ({ map: CAVERN.map, x, y });
        if (z !== undefined) return { map: CAVERN.map, x, y, z };
      }
      return undefined;
    }

    function empty(barrel: Thing, message = 501479): void {
      const contents = barrel.contents();
      barrel.set('emptyAt', undefined);
      if (contents.length === 0) return keepPending(barrel, []);
      // The flytrap says something of its meal as it empties ("mmm. . .", "burp." and six more).
      const said =
        isFlytrap(barrel) && message === 501479 ? 1042891 + Math.floor(Math.random() * 8) : message;
      barrel.sayCliloc(said, undefined, 0x3b2); // Emptying the trashcan!
      const inside = new Set(contents.flatMap(allOf).map((one) => one.serial));
      const confirmed = pendingOf(barrel).filter((one) => inside.has(one.serial));
      keepPending(barrel, []);
      for (const thing of contents) {
        const spot = Math.random() < CAVERN_CHANCE ? cavernSpot() : undefined;
        if (spot) {
          thing.place(spot);
          engine.announce('cleanup.discarded', {
            serial: thing.serial,
            graphic: thing.graphic,
            ...spot,
          });
        } else thing.remove();
      }
      const byWho = new Map<number, { points: number; items: number }>();
      // A pile several additions made is one item to each who added to it.
      const counted = new Set<string>();
      for (const one of confirmed) {
        const sum = byWho.get(one.by) ?? { points: 0, items: 0 };
        const fresh = !counted.has(`${one.by}:${one.serial}`);
        counted.add(`${one.by}:${one.serial}`);
        byWho.set(one.by, { points: sum.points + one.points, items: sum.items + (fresh ? 1 : 0) });
      }
      for (const [serial, sum] of byWho) {
        const who = shard.being(serial);
        if (!who?.isPlayer) {
          // Someone gone from the game is counted all the same, and told as they come back.
          const books = engine.character(serial);
          if (books) {
            const was = of(books.saved ?? {});
            books.save(POINTS_KEY, round(was + sum.points));
            engine.announce('cleanup.points', {
              serial,
              name: shard.nameOf(serial),
              points: round(was + sum.points),
              was,
              why: 'turned in',
            });
          }
          continue;
        }
        // You have received approximately ~1_VALUE~points for turning in ~2_COUNT~items for Clean Up Britannia.
        who.tellCliloc(1151280, undefined, { args: `${told(sum.points)}\t${sum.items}` });
        award(who, sum.points, 'turned in');
      }
    }

    function appraising(who: Being): void {
      who.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing) return;
          if (!who.pack || !thing.isWithin(who.pack)) return appraising(who);
          const value = appraise(thing);
          if (value === 0)
            who.tellCliloc(1151271); // This item has no turn-in value for Clean Up Britannia.
          else if (value < 1)
            who.tellCliloc(1151272); // This item is worth less than one point for Clean Up Britannia.
          else if (value === 1)
            who.tellCliloc(1151273); // This item is worth approximately one point for Clean Up Britannia.
          else who.tellCliloc(1151274, undefined, { args: told(value) }); // This item is worth approximately ~1_VALUE~ points for Clean Up Britannia.
          appraising(who);
        },
        undefined,
        { ground: false },
      );
    }

    // ---- the officers -------------------------------------------------------------------

    const isOfficer = (who: Being): boolean => !who.isPlayer && who.kind === OFFICER;
    // Only officers are looked at, not every creature in the world.
    const officers = (): Being[] =>
      engine.creaturesOfKind((kind) => kind === OFFICER).filter(isOfficer);

    /** Where an officer of a town stands: a few tiles from its bank's banker, where one could stand. */
    function officerSpot(town: string, map: number): Required<Spot> | undefined {
      const banks = engine
        .spawnPoints()
        .filter(
          (point) =>
            point.map === map &&
            point.entries.some((one) => one.kind === 'banker') &&
            engine.inPlace(town, point),
        )
        .sort((a, b) => a.id.localeCompare(b.id));
      // Two steps out from where a banker stands, walked as one would walk them, on the bank's own floor: never through a
      // wall or onto its roof. Towards the east first, then the other ways round.
      for (const bank of banks) {
        const from: Required<Spot> = { map, x: bank.x, y: bank.y, z: bank.z };
        for (const direction of [2, 6, 4, 0, 3, 7, 1, 5]) {
          const one = engine.stepFrom(from, direction);
          const two = one && engine.stepFrom(one, direction);
          if (!two || two.z === undefined || Math.abs(two.z - bank.z) > 4) continue;
          const at = { map, x: two.x, y: two.y, z: two.z };
          if (engine.inPlace(town, at) && shard.at(at).length === 0) return at;
        }
      }
      return undefined;
    }

    // ---- Endless Journey: the Britain Commons' officer and the exchange stone ------------------

    /** Whether the Britain officer stands in the Britain Commons, and the exchange stone with it: from Endless Journey, Trammel open. */
    const atCommons = (): boolean =>
      engine.era.atLeast('ej') && engine.maps().some((one) => one.id === COMMONS_MAP && one.open);
    /** A free spot in the Commons near one of its own, one could stand on, other than one already taken. */
    function commonsSpot(
      from: { x: number; y: number },
      not?: { x: number; y: number },
    ): Required<Spot> | undefined {
      for (let ring = 0; ring <= 6; ring++)
        for (let dx = -ring; dx <= ring; dx++)
          for (let dy = -ring; dy <= ring; dy++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
            const at = { map: COMMONS_MAP, x: from.x + dx, y: from.y + dy };
            if (!inCommons(at) || (not && not.x === at.x && not.y === at.y)) continue;
            const z = engine.standableZ(at);
            if (z !== undefined && shard.at({ ...at, z }).length === 0) return { ...at, z };
          }
      return undefined;
    }
    const exchangeStone = (): Thing | undefined => {
      const serial = store.get<number>('exchangeStone');
      const stone = serial === undefined ? undefined : shard.thing(serial);
      return stone?.exists ? stone : undefined;
    };
    function placeStone(officer: Required<Spot> | undefined): boolean {
      if (exchangeStone() || !atCommons()) return false;
      const spot = commonsSpot(EXCHANGE_AT, officer);
      const stone = spot ? shard.create('cleanup point exchange', spot) : undefined;
      if (!stone || !spot) return false;
      stone.place(spot);
      stone.setFixed(true);
      store.set('exchangeStone', stone.serial);
      return true;
    }

    /** The points an account holds in the exchange. */
    const exchangeOf = (account: string): number => exchanges()[account] ?? 0;
    const exchanges = (): Record<string, number> =>
      store.get<Record<string, number>>('exchange') ?? {};
    function setExchange(account: string, points: number): number {
      const all = { ...exchanges() };
      const now = Math.max(0, round(points));
      if (now > 0) all[account] = now;
      else delete all[account];
      store.set('exchange', all);
      return now;
    }
    /** All of a character's points into its account's exchange, which must be empty first (1158450). */
    function deposit(who: Being): boolean {
      const account = who.account;
      if (!account) return false;
      const points = pointsOfWho(who);
      if (points <= 0) {
        who.tellCliloc(1158451); // This account has no points to deposit.
        return false;
      }
      if (exchangeOf(account) > 0) {
        who.tellCliloc(1158450); // This account already has points waiting to be withdrawn.  Withdraw those points before trying to deposit more.
        return false;
      }
      setPoints(who, 0, 'exchange');
      setExchange(account, points);
      who.tellCliloc(1158452, undefined, { args: told(points) }); // You have deposited ~1_VALUE~ Cleanup Britannia Points.
      engine.announce('cleanup.exchanged', {
        ...engine.describe(who),
        account,
        deposited: points,
      });
      return true;
    }
    /** What an account's exchange holds, all to a character. */
    function withdraw(who: Being): boolean {
      const account = who.account;
      if (!account) return false;
      const points = exchangeOf(account);
      if (points <= 0) {
        who.tellCliloc(1158457); // This account has no points to withdraw.
        return false;
      }
      setExchange(account, 0);
      const now = setPoints(who, pointsOfWho(who) + points, 'exchange');
      who.tellCliloc(1158453, undefined, { args: `${told(points)}\t${told(now)}` }); // You have withdrawn ~1_VALUE~ Cleanup Britannia Points.  You now have ~2_VALUE~ points.
      engine.announce('cleanup.exchanged', {
        ...engine.describe(who),
        account,
        withdrawn: points,
      });
      return true;
    }
    function useExchange(stone: Thing, who: Being): void {
      if (!who.isPlayer || !engine.era.atLeast('ej')) return;
      const at = stone.spot ? { map: stone.map ?? who.map, ...stone.spot } : undefined;
      if (!at || who.map !== at.map || who.distanceTo(at) > 3) return who.tellCliloc(1019045); // I can't reach that.
      const account = who.account ?? '';
      const points = Math.floor(pointsOfWho(who)).toLocaleString('en-US');
      const held = Math.floor(exchangeOf(account)).toLocaleString('en-US');
      exchangeSheet(points, held).showThen(who, (answer) => {
        if (!stone.exists || who.distanceTo(at) > 3) return;
        if (answer?.pressed === 'deposit') deposit(who);
        else if (answer?.pressed === 'withdraw') withdraw(who);
        else return;
        useExchange(stone, who);
      });
    }

    function placeOfficers(): number {
      let placed = 0;
      // From Endless Journey the Britain officer of Trammel is the Commons' (Publish 100): one left by the bank goes.
      const commons = atCommons();
      if (commons)
        for (const one of officers())
          if (one.map === COMMONS_MAP && one.data['cleanupTown'] === 'Britain' && !inCommons(one))
            engine.remove(one);
      for (const { town, maps } of OFFICER_TOWNS)
        for (const map of maps) {
          const there = commons && town === 'Britain' && map === COMMONS_MAP;
          const spot = there ? commonsSpot(OFFICER_AT) : officerSpot(town, map);
          if (there) placeStone(spot);
          if (!spot) continue;
          if (officers().some((one) => one.map === map && one.distanceTo(spot) <= 12)) continue;
          const made = engine.makeCreature(OFFICER, spot, 0);
          if (!made) continue;
          made.setHome(spot, 0);
          made.data['cleanupTown'] = town;
          placed++;
        }
      if (placed > 0) shard.log(`Placed ${placed} Cleanup Officers.`);
      return placed;
    }
    function removeOfficers(): number {
      const all = officers();
      for (const one of all) engine.remove(one);
      // The exchange stone goes with them; what the accounts hold in it stays.
      exchangeStone()?.remove();
      store.delete('exchangeStone');
      return all.length;
    }
    // The facets open when the officers were last placed: one opened since has none yet.
    const facets = (): string =>
      engine
        .maps()
        .filter((one) => one.open)
        .map((one) => one.id)
        .join(',');
    let placedFor: string | undefined;
    after(1, () => {
      if (!mine.officers) return;
      placeOfficers();
      placedFor = facets();
    });
    // The setting turned off takes them away within a minute; turned on, or a facet opened, they come within one.
    every(60, () => {
      if (!mine.officers) {
        if (officers().length > 0) removeOfficers();
        placedFor = undefined;
      } else if (placedFor !== facets()) {
        placeOfficers();
        placedFor = facets();
      }
    });

    // ---- the reward window ----------------------------------------------------------------

    const near = (who: Being, officer: Being): boolean =>
      !who.dead && who.map === officer.map && who.distanceTo(officer) <= OFFICER_RANGE;

    function showRewards(who: Being, officer: Being): void {
      if (!who.isPlayer || !near(who, officer)) return;
      rewardsSheet(pointsOfWho(who), REWARDS).showThen(who, (answer) => {
        if (answer === undefined || !near(who, officer)) return;
        const reward = REWARDS[answer.pressed];
        if (!reward) return;
        if (pointsOfWho(who) < reward.points) return who.tellCliloc(1073122); // You don't have enough points for that!
        confirm(who, officer, reward);
      });
    }

    function confirm(who: Being, officer: Being, reward: CleanupReward): void {
      confirmThen(who, confirmOf(reward), (yes) => {
        if (!yes || !near(who, officer)) return;
        give(who, officer, reward);
      });
    }

    function make(who: Being, reward: CleanupReward): Thing | undefined {
      const pack = who.pack;
      if (!pack) return undefined;
      if (reward.item === 'scroll of alacrity') {
        const skills = engine.skillNames();
        return use<{ make(into: Thing, skill?: string): Thing | undefined }>('alacrity')?.make(
          pack,
          skills[Math.floor(Math.random() * skills.length)],
        );
      }
      const graphic = engine.named(reward.item)?.graphic;
      return graphic !== undefined && pack.fits(graphic, 1)
        ? pack.add(reward.item, 1, { apart: true })
        : undefined;
    }

    function give(who: Being, officer: Being, reward: CleanupReward): void {
      if (pointsOfWho(who) < reward.points) return who.tellCliloc(1073122); // You don't have enough points for that!
      const made = make(who, reward);
      if (!made) return who.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      setPoints(who, pointsOfWho(who) - reward.points, 'reward');
      who.tellCliloc(1073621); // Your reward has been placed in your backpack.
      who.sound(REWARD_SOUND);
      engine.announce('cleanup.rewarded', {
        ...engine.describe(who),
        item: reward.item,
        serial: made.serial,
        points: reward.points,
      });
      showRewards(who, officer);
    }

    // ---- the Bestial set's Berserk ----------------------------------------------------------

    const rages = new Map<number, Rage>();
    const bestialOn = (who: Being): Thing[] =>
      who
        .worn()
        .map(({ thing }) => thing)
        .filter((thing) => thing.data['itemSet'] === 'bestial');
    const levelOf = (rage: Rage): number => Math.min(5, Math.max(1, Math.floor(rage.taken / 50)));
    /** A piece back in the set's own colour. */
    const uncolour = (serial: number): void => {
      const piece = shard.thing(serial);
      if (piece?.exists && piece.hue !== BESTIAL_HUE) piece.setHue(BESTIAL_HUE);
    };
    /** The rage's colour on the wearer and the pieces worn; a piece taken off meanwhile is the set's colour again. */
    function colour(who: Being, rage: Rage, hue: number): void {
      const worn = bestialOn(who);
      const on = new Set(worn.map((piece) => piece.serial));
      const off = rage.pieces.filter((serial) => !on.has(serial));
      rage.hue = hue;
      rage.pieces = [...on];
      for (const serial of off) uncolour(serial);
      for (const piece of worn) if (piece.hue !== hue) piece.setHue(hue);
      who.setHue(hue);
    }
    function rageAt(who: Being, rage: Rage): void {
      const level = levelOf(rage);
      if (level === rage.level) return;
      const hue = BERSERK_HUE + level;
      if (level > rage.level)
        who.tellCliloc(1151533, undefined, { hue }); // Your rage grows!
      else who.tellCliloc(1151534, undefined, { hue }); // Your rage recedes.
      rage.level = level;
      colour(who, rage, hue);
    }
    function endRage(who: Being | undefined, serial: number): void {
      const rage = rages.get(serial);
      rages.delete(serial);
      // Every piece the rage coloured, worn still or not (a corpse has what its wearer died in).
      for (const piece of rage?.pieces ?? []) uncolour(piece);
      who?.setHue(undefined);
      if (rage) who?.tellCliloc(1151535); // Your berserk rage has subsided.
    }
    adjust('harm', (target, _from, damage) => {
      if (!target.isPlayer) return;
      const pieces = bestialOn(target).length;
      if (pieces === 0 || target.hits - damage >= target.hitsMax / 2) return;
      const rage = rages.get(target.serial);
      if (!rage) {
        const begun: Rage = { taken: 0, last: Date.now(), level: 1, hue: BERSERK_HUE, pieces: [] };
        rages.set(target.serial, begun);
        target.tellCliloc(1151532); // You enter a berserk rage!
        colour(target, begun, BERSERK_HUE);
        return;
      }
      const absorbed = pieces * Math.max(1, rage.level) + 2;
      const left = Math.max(1, damage - absorbed);
      rage.taken += left;
      rage.last = Date.now();
      target.tellCliloc(1151539, undefined, { args: String(absorbed) }); // In your rage, you shrug off ~1_VALUE~ points of damage.
      rageAt(target, rage);
      return left;
    });
    adjust('heal', (target, _by, amount) => {
      const rage = rages.get(target.serial);
      if (!rage) return;
      const block = bestialOn(target).length * Math.max(1, rage.level) + 2;
      target.tellCliloc(1151540, undefined, { args: String(block) }); // Your rage blocks ~1_VALUE~ points of healing.
      return Math.max(1, amount - block);
    });
    every(1, () => {
      for (const [serial, rage] of rages) {
        const who = shard.being(serial);
        if (!who || who.dead || Date.now() - rage.last > 10_000) {
          endRage(who, serial);
          continue;
        }
        if (Date.now() - rage.last > 3_000 && rage.level > 1) {
          rage.taken = Math.max(0, rage.taken - 50);
          rageAt(who, rage);
        }
      }
    });
    onGearChange((who) => {
      const rage = rages.get(who.serial);
      if (!rage) return;
      if (bestialOn(who).length === 0) return endRage(who, who.serial);
      // A piece put on takes the rage's colour; one taken off loses it.
      colour(who, rage, rage.hue);
    });
    // A piece left in a rage's colour by a shard that stopped mid-rage is the set's colour again.
    onLogin((who) => {
      if (rages.has(who.serial)) return;
      for (const piece of bestialOn(who))
        if (piece.hue >= BERSERK_HUE && piece.hue <= BERSERK_HUE + 5) piece.setHue(BESTIAL_HUE);
    });
    onDeath((victim) => {
      if (rages.has(victim.serial)) endRage(victim, victim.serial);
    });

    // ---- the pigments, the beehive, the mailbox ----------------------------------------------

    function usePigment(pot: Thing, by: Being): void {
      by.tellCliloc(1070929); // Select the artifact or enhanced magic item to dye.
      by.pickThen(
        (picked) => {
          const target = picked?.thing;
          if (!target || !pot.exists) return;
          if (!by.pack || !target.isWithin(by.pack)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
          if (target.data['cleanupPigment'] === true || target.kind === 'pigments of tokuno')
            return by.tellCliloc(1042083); // You cannot dye that.
          if (target.data['lockedDown'] !== undefined) return by.tellCliloc(1070932); // You may not dye artifacts and enhanced magic items which are locked down.
          const material = target.data['material'];
          // And Endless Journey's Mystical Polymorph Totem (Publish 103: "Can be dyed with regular, pigment, and natural dyes").
          const dyeable =
            target.data['artifact'] === true ||
            target.kind === 'mystical polymorph totem' ||
            (typeof material === 'string' && materialNamed(material) !== undefined);
          if (!dyeable) return by.tellCliloc(1070931); // You can only dye artifacts and enhanced magic items with this tub.
          target.setHue(pot.hue);
          const uses = Number(pot.data['uses'] ?? 1) - 1;
          if (uses <= 0) pot.remove();
          else pot.set('uses', uses);
        },
        undefined,
        { ground: false },
      );
    }

    /** A beehive's honeypots now: one every four hours (the first a minute after it was made), ten at most. */
    function honeypots(hive: Thing): number {
      let pots = Number(hive.data['honey'] ?? 0);
      let next = Number(hive.data['honeyAt'] ?? Date.now());
      if (pots >= MOST_HONEY) return MOST_HONEY;
      const now = Date.now();
      while (pots < MOST_HONEY && now >= next) {
        pots++;
        next += HONEY_MS;
      }
      if (pots !== Number(hive.data['honey'] ?? 0)) {
        hive.set('honey', pots);
        hive.set('honeyAt', next);
      }
      return pots;
    }
    function useBeehive(hive: Thing, by: Being): void {
      const at = hive.spot ?? (hive.holder ? { x: hive.holder.x, y: hive.holder.y } : undefined);
      if (!at || by.distanceTo(at) > 2) return by.tellCliloc(1019045, by); // I can't reach that.
      const pots = honeypots(hive);
      if (pots <= 0) return;
      if (!by.give(0x09ec, 1)) return;
      // One taken from a full hive starts the bees again.
      if (pots >= MOST_HONEY) hive.set('honeyAt', Date.now() + HONEY_MS);
      hive.set('honey', pots - 1);
    }

    /** A beehive locked down in a house has its bees about it (2331), at its spot; let go, they are gone. */
    function lockChanged(thing: Thing, locked: boolean): void {
      if (thing.kind !== 'beehive') return;
      const had =
        typeof thing.data['bees'] === 'number' ? shard.thing(thing.data['bees']) : undefined;
      if (!locked) {
        if (had?.exists) had.remove();
        thing.set('bees', undefined);
        return;
      }
      if (had?.exists || !thing.spot || thing.map === undefined) return;
      const bees = shard.create(BEES, { map: thing.map, ...thing.spot });
      if (!bees) return;
      bees.setFixed(true);
      thing.set('bees', bees.serial);
    }

    const MAILBOX_FULL: Readonly<Record<number, number>> = { 0x4142: 0x4141, 0x4144: 0x4143 };
    const MAILBOX_EMPTY: Readonly<Record<number, number>> = { 0x4141: 0x4142, 0x4143: 0x4144 };
    function mailed(box: Thing, given: Thing, by: Being): void {
      given.set('sentBy', by.name);
      store.set(`mailbox:${box.serial}`, true);
      const full = MAILBOX_FULL[box.graphic];
      if (full !== undefined) engine.setGraphic(box, full);
    }
    every(5, () => {
      // A mailbox emptied shows empty again.
      for (const key of store.keys().filter((one) => one.startsWith('mailbox:'))) {
        const box = shard.thing(Number(key.slice(8)));
        if (!box?.exists) store.delete(key);
        else if (MAILBOX_EMPTY[box.graphic] && box.contents().length === 0) {
          engine.setGraphic(box, MAILBOX_EMPTY[box.graphic]!);
          store.delete(key);
        }
      }
    });

    // ---- the steward ------------------------------------------------------------------------

    const records = (): Record<string, StewardRecord> =>
      store.get<Record<string, StewardRecord>>('stewards') ?? {};
    const keep = (id: number, record: StewardRecord | undefined): void => {
      const all = { ...records() };
      if (record) all[id] = record;
      else delete all[id];
      store.set('stewards', all);
    };
    const idOf = (who: Being): number | undefined =>
      typeof who.data['cleanupSteward'] === 'number' ? who.data['cleanupSteward'] : undefined;
    const recordOf = (who: Being): StewardRecord | undefined => {
      const id = idOf(who);
      return id === undefined ? undefined : records()[id];
    };
    const update = (who: Being, change: (record: StewardRecord) => void): void => {
      const id = idOf(who);
      const record = id === undefined ? undefined : records()[id];
      if (id === undefined || !record) return;
      const copy = structuredClone(record);
      change(copy);
      keep(id, copy);
    };
    // A steward is only ever raised as a steward creature, so only those are looked at.
    const stewards = (): Creature[] =>
      engine.creaturesOfKind((kind) => kind === STEWARD).filter((one) => idOf(one) !== undefined);
    interface Houses {
      coOwns(by: Being, house: number): boolean;
      isPublic(house: number): boolean;
      storageLeft(house: number): number;
    }
    const houses = (): Houses | undefined => use<Houses>('houses');
    const isOwner = (steward: Being, who: Being): boolean => {
      const record = recordOf(steward);
      if (!record || !who.isPlayer) return false;
      return who.isStaff || (houses()?.coOwns(who, record.house) ?? who.serial === record.owner);
    };

    function dressAsKept(made: Creature, record: StewardRecord): void {
      made.rename(record.name);
      made.setBody(record.body);
      made.face(record.facing);
      made.setFrozen(true);
      made.setHome({ map: record.map, x: record.x, y: record.y, z: record.z }, 0);
    }
    /** Raises a steward from what is kept of it: as the world starts, and as it is placed. */
    function raise(id: number, record: StewardRecord): Creature | undefined {
      const made = engine.makeCreature(STEWARD, record, 0);
      if (!made) return undefined;
      made.data['cleanupSteward'] = id;
      dressAsKept(made, record);
      const pack = record.pack ? shard.thing(record.pack) : undefined;
      if (pack?.exists) made.putOn(pack, client.layers.backpack);
      else {
        const fresh = made.dress(0x0e75, client.layers.backpack);
        fresh.keep();
        record.pack = fresh.serial;
        keep(id, record);
      }
      for (const worn of record.worn) {
        const thing = shard.thing(worn.serial);
        if (thing?.exists) made.putOn(thing, worn.layer);
      }
      return made;
    }
    after(0, () => {
      const standing = new Set(stewards().map((one) => idOf(one)));
      for (const [key, record] of Object.entries(records()))
        if (!standing.has(Number(key))) raise(Number(key), record);
    });

    function useStewardDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const house = engine.houseAt(by);
      if (!house) return by.tellCliloc(502092); // You must be in your house to do this.
      if (!(houses()?.coOwns(by, house.serial) ?? false)) return by.tellCliloc(502096); // You must own the house to do this.
      const room =
        use<{ roomFor(house: number): boolean }>('player-vendors')?.roomFor(house.serial) ?? true;
      if (
        !houses()?.isPublic(house.serial) ||
        !room ||
        (houses()?.storageLeft(house.serial) ?? 0) < STEWARD_STORAGE
      )
        return by.tellCliloc(1153304); // You cannot place this vendor, steward or barkeep. Make sure the house is public and has sufficient storage available.
      by.tellCliloc(1151657); // Where do you wish to place this?
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!spot || !deed.exists || !deed.isWithin(by.pack!)) return;
        const at = {
          map: by.map,
          x: spot.x,
          y: spot.y,
          z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
        };
        // On any floor of the house: the steward is made at the height aimed at.
        const fit = use<{
          fitProblem(
            by: Being,
            at: Required<Spot>,
            wall?: { dx: number; dy: number },
            raised?: number,
            anyFloor?: boolean,
          ): { problem: number } | { house: number };
        }>('addons')?.fitProblem(by, at, undefined, 0, true);
        if (!fit || 'problem' in fit || fit.house !== house.serial) return by.tellCliloc(1151655); // The mannequin cannot fit there.
        const id = (store.get<number>('next') ?? 1) + 0;
        store.set('next', id + 1);
        const record: StewardRecord = {
          owner: by.serial,
          house: house.serial,
          name: 'a Steward',
          keyword: '',
          ...at,
          facing: 4,
          body: 400,
          worn: [],
          given: {},
        };
        keep(id, record);
        const made = raise(id, records()[id]!);
        if (!made) return keep(id, undefined);
        deed.remove();
        engine.announce('cleanup.steward', {
          ...engine.describe(by),
          what: 'placed',
          id,
          house: house.serial,
          ...at,
        });
      }, 'Where do you wish to place this?');
    }

    const stewardsIn = (house: number): number =>
      Object.values(records()).filter((one) => one.house === house).length;
    const storageIn = (house: number): number => stewardsIn(house) * STEWARD_STORAGE;

    /** What a steward wears that may be swapped: everything but its pack, hair and mount. */
    const swappable = (who: Being): { thing: Thing; layer: number }[] =>
      who
        .worn()
        .filter(
          ({ layer }) =>
            layer !== client.layers.backpack &&
            layer !== client.layers.mount &&
            layer !== 11 &&
            layer !== 16,
        );
    function rememberWorn(steward: Creature): void {
      const worn = swappable(steward);
      for (const { thing } of worn) thing.keep();
      update(steward, (record) => {
        record.worn = worn.map(({ thing, layer }) => ({ serial: thing.serial, layer }));
      });
    }
    function swapClothes(by: Being, steward: Creature): void {
      const theirs = swappable(steward);
      const mineNow = swappable(by);
      const pack = by.pack;
      let failed = 0;
      for (const { thing } of [...theirs, ...mineNow]) if (pack) thing.putIn(pack);
      for (const { thing, layer } of theirs) {
        thing.keep(false);
        if (!by.putOn(thing, layer)) failed++;
      }
      for (const { thing, layer } of mineNow) if (!steward.putOn(thing, layer)) failed++;
      rememberWorn(steward);
      // ~1_COUNT~ items could not be swapped between you and the mannequin...
      if (failed > 0) by.tellCliloc(1151641, undefined, { args: String(failed), hue: 0x22 });
      by.tellCliloc(1151607); // You quickly swap clothes with the mannequin.
    }

    /** Whether someone and a steward wear the same clothes: a gargoyle's body only a gargoyle's, any other any other's (the steward's people are its body's, as Customize Body makes it). */
    const sameClothes = (who: Being, steward: Being): boolean =>
      (who.race === 'gargoyle') === (steward.body === 666 || steward.body === 667);
    /** The owner's menu: Customize Body from four tiles, the rest from two. */
    function stewardMenu(viewer: Being, steward: Creature): Menu {
      if (!isOwner(steward, viewer)) return [];
      return [
        {
          cliloc: 1151585, // Customize Body
          range: 4,
          run: () =>
            void pickFromThen(viewer, BODY_OPTIONS, (chosen) => {
              const body = chosen?.[1];
              if (body === undefined || steward.gone) return;
              steward.setBody(body);
              update(steward, (record) => (record.body = body));
            }),
        },
        {
          cliloc: 1155203, // Rename
          range: 2,
          run: () => {
            viewer.tellCliloc(1062494); // Enter a new name for your vendor (20 characters max):
            viewer.promptThen((text) => {
              const name = text?.trim();
              if (!name) return;
              if (name.length > 20) return viewer.tellCliloc(501143); // That name is too long.
              steward.rename(name);
              update(steward, (record) => (record.name = name));
              viewer.tellCliloc(1062496); // Your vendor has been renamed.
            });
          },
        },
        {
          cliloc: 1153254, // Set Keyword
          range: 2,
          run: () => {
            viewer.tellCliloc(1153259); // Enter a new keyword for your npc (20 characters max):
            viewer.promptThen((text) => {
              const word = text?.trim() ?? '';
              if (word.length > 20) return viewer.tellCliloc(1153255); // That keyword is too long.
              update(steward, (record) => (record.keyword = word));
              viewer.tellCliloc(1153257); // The keyword has been set.
            });
          },
        },
        { cliloc: 3006145, range: 2, run: () => steward.pack && viewer.lookIn(steward.pack) }, // Open Backpack
        // Clothes are switched only with a steward of a people who wear the same: a human's or an elf's
        // with either, a gargoyle's with a gargoyle.
        ...(sameClothes(viewer, steward)
          ? [{ cliloc: 1151606, range: 2, run: () => swapClothes(viewer, steward) }] // Switch Clothes
          : []),
        {
          cliloc: 1151586, // Rotate
          range: 2,
          run: () => {
            const facing = ((recordOf(steward)?.facing ?? 0) + 1) & 7;
            steward.face(facing);
            update(steward, (record) => (record.facing = facing));
            viewer.tellCliloc(1151587); // You rotate the mannequin a little bit.
          },
        },
        {
          cliloc: 1151601, // Redeed
          range: 2,
          run: () => {
            if ((steward.pack?.contents().length ?? 0) > 0) return viewer.tellCliloc(1153315); // You must empty the mannequin's backpack before re-deeding.
            const pack = viewer.pack;
            if (!pack) return;
            for (const { thing } of swappable(steward)) {
              thing.keep(false);
              thing.putIn(pack);
            }
            const id = idOf(steward);
            steward.pack?.keep(false);
            steward.pack?.remove();
            engine.remove(steward);
            if (id !== undefined) keep(id, undefined);
            pack.add('steward deed', 1);
            engine.announce('cleanup.steward', {
              ...engine.describe(viewer),
              what: 'redeeded',
              id,
            });
          },
        },
      ];
    }

    // The owner's gifts go in its pack.
    onGive((giver, receiver, thing) => {
      if (idOf(receiver) === undefined || !receiver.pack) return;
      if (!isOwner(receiver, giver)) return false;
      thing.putIn(receiver.pack);
      return true;
    });
    // Its keyword said near it gives one thing from its pack, once a day to each.
    onSpeech((speaker, text) => {
      if (!speaker.isPlayer) return;
      for (const steward of speaker.nearby(12)) {
        const record = recordOf(steward);
        if (!record?.keyword || !text.toLowerCase().includes(record.keyword.toLowerCase()))
          continue;
        const goods = steward.pack?.contents() ?? [];
        const until = record.given[String(speaker.serial)] ?? 0;
        if (goods.length === 0 || until > Date.now() || !speaker.pack) continue;
        const thing = goods[Math.floor(Math.random() * goods.length)]!;
        if (!thing.putIn(speaker.pack)) continue;
        speaker.tellCliloc(1072223); // An item has been placed in your backpack.
        update(steward, (one) => {
          // Those whose day has passed are forgotten.
          for (const [serial, day] of Object.entries(one.given))
            if (day <= Date.now()) delete one.given[serial];
          one.given[String(speaker.serial)] = Date.now() + STEWARD_DAY_MS;
        });
        engine.announce('cleanup.steward', {
          ...engine.describe(speaker),
          what: 'gave',
          id: idOf(steward),
          serial: thing.serial,
        });
      }
      // Sherry the Mouse's statue, asked for the news.
      if (/\bnews\b/i.test(text))
        for (const statue of engine.thingsNear(speaker, 12))
          if (statue.kind === 'sherry the mouse statue') sherryHears(statue, speaker);
    });

    // ---- what is shown and offered ------------------------------------------------------------

    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (!viewer.isPlayer || !isBarrel(thing)) return [];
      return [
        {
          cliloc: 1151298, // Appraise for Cleanup
          range: 2,
          run: () => {
            // Target items to see how many Clean Up Britannia points you will receive for throwing them away...
            viewer.tellCliloc(1151299);
            appraising(viewer);
          },
        },
      ];
    }
    function menu(viewer: Being, target: Being): Menu {
      return idOf(target) !== undefined ? stewardMenu(viewer, target as Creature) : [];
    }
    const beingTooltip = (who: Being): TooltipLine[] =>
      isOfficer(who) ? [{ cliloc: 1151317 }] : []; // Clean Up Britannia Reward Trader
    function tooltip(thing: Thing): TooltipLine[] {
      const lines: TooltipLine[] = [];
      const sender = thing.data['sentBy'];
      if (typeof sender === 'string' && thing.container?.kind === 'mailbox')
        lines.push({ cliloc: 1113938, args: sender }); // Sent by: ~1_NAME~
      const set =
        typeof thing.data['itemSet'] === 'string' ? ITEM_SET.get(thing.data['itemSet']) : undefined;
      if (set?.berserk) {
        const holder = thing.holder;
        const rage = holder ? rages.get(holder.serial) : undefined;
        lines.push({ cliloc: 1151541, args: String(rage ? Math.max(1, rage.level) : 1) }); // Berserk ~1_VAL~
      }
      if (set?.baitBonus !== undefined) {
        if (thing.data['setWhole'] === true)
          lines.push({ cliloc: 1151573, args: String(set.baitBonus) }); // Fish Bait Strength +~1_VAL~% (total)
        else if (typeof thing.data['baitBonus'] === 'number')
          lines.push({ cliloc: 1151572, args: String(thing.data['baitBonus']) }); // Fish Bait Strength +~1_VAL~%
      }
      return lines;
    }

    function status(): Record<string, unknown> {
      // The officers and standing stewards are gathered once, not once per town or record.
      const officersNow = officers();
      const standing = new Set(stewards().map((one) => idOf(one)));
      return {
        officersOn: mine.officers,
        officers: officersNow.map((one) => ({
          serial: one.serial,
          name: one.name,
          town: one.data['cleanupTown'] ?? null,
          map: one.map,
          x: one.x,
          y: one.y,
          z: one.z,
        })),
        towns: OFFICER_TOWNS.flatMap(({ town, maps }) =>
          maps.map((map) => ({
            town,
            map,
            placed: officersNow.some((one) => one.map === map && one.data['cleanupTown'] === town),
          })),
        ),
        barrels: store
          .keys()
          .filter((key) => key.startsWith('pending:'))
          .map((key) => {
            const list = store.get<Pending[]>(key) ?? [];
            return {
              serial: Number(key.slice(8)),
              items: list.length,
              points: round(list.reduce((sum, one) => sum + one.points, 0)),
            };
          }),
        rewards: REWARDS.length,
        // From Endless Journey (Publish 100): the Commons' exchange stone, and what each account holds in it.
        exchange: {
          era: engine.era.atLeast('ej'),
          stone: (() => {
            const stone = exchangeStone();
            return stone?.spot
              ? { serial: stone.serial, map: stone.map ?? COMMONS_MAP, ...stone.spot }
              : null;
          })(),
          accounts: Object.entries(exchanges()).map(([account, points]) => ({ account, points })),
        },
        stewards: Object.entries(records()).map(([id, record]) => ({
          id: Number(id),
          owner: record.owner,
          ownerName: shard.nameOf(record.owner) ?? null,
          house: record.house,
          name: record.name,
          keyword: record.keyword,
          map: record.map,
          x: record.x,
          y: record.y,
          z: record.z,
          standing: standing.has(Number(id)),
        })),
        players: shard
          .players()
          .map((one) => ({ serial: one.serial, name: one.name, points: pointsOfWho(one) }))
          .filter((one) => one.points > 0)
          .sort((a, b) => b.points - a.points),
      };
    }

    provide('cleanup-britannia', {
      pointsOf: pointsOfWho,
      of,
      setPoints,
      award,
      appraise,
      isBarrel,
      empty,
      showRewards,
      placeOfficers,
      removeOfficers,
      mailed,
      honeypots,
      useBeehive,
      lockChanged,
      usePigment,
      useStewardDeed,
      stewardsIn,
      storageIn,
      berserkOf: (who: Being) => rages.get(who.serial)?.level ?? 0,
      useExchange,
      deposit,
      withdraw,
      exchangeOf,
      setExchange,
      status,
      thingMenu,
      menu,
      beingTooltip,
      tooltip,
      reward: (kind: string) => REWARD_OF.get(kind),
    } satisfies CleanupBritannia & Record<string, unknown>);
  },
  {
    since: 'hs',
    about:
      "Clean Up Britannia, from High Seas (Publish 72): points for what is thrown in trash barrels, the Cleanup Officers' rewards (sets, decorations, deeds, dyes, talismans, the refinement amalgamator, the steward), and the rewards' own ways; from Endless Journey the Britain Commons' points exchange between an account's characters (Publish 100) and Publish 105's values.",
  },
);
