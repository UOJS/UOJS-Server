import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { checksIn, worthOf } from '../../economy/bank-check.ts';
import { commodityOf, type Commodity } from '../../economy/commodity-deed.ts';
import type { MlQuests } from '../../quests/_ml-quests.ts';
import {
  Sheet,
  classicConfirm,
  confirmSheet,
  confirmThen,
  previews,
  rewardsList,
  windowKind,
  type ConfirmOptions,
  type RewardEntry,
} from '../../_ui/index.ts';
import {
  COLLECTION,
  COLLECTIONS,
  COLLECTION_TITLES,
  collectionOfBox,
  collectionOfRep,
  tierFloor,
  tierThreshold,
  type CollectionDef,
  type Display,
  type Donation,
  type Reward,
} from './_data.ts';

/**
 * The Community Collections, from Mondain's Legacy on: the Vesper Museum's
 * donation box in the museum's cellar, the Moonglow Zoo's at the zoo's gate,
 * and the twelve sections of the Britain Library, each kept by its
 * representative (_data.ts says what each takes and gives).
 *
 * - Double-clicked from within two tiles (1019045 from further), a box or a
 *   representative opens its window: its tier, its points, and the points
 *   still wanted for its next tier; what it takes and for how many points
 *   each ("1 per 15" for gold), with how many of each the donor carries.
 *   The library's sections are only for its friends (1074273 to anyone
 *   else: Verity's "Access to the Stacks" makes one). Staff may shut public
 *   donations (1042753) and still donate.
 * - A donation is asked for by its amount, typed (1073178; 1073181 for no
 *   number, 1073184 on Escape): gold, once, from the pack (from Time of
 *   Legends what it lacks from the account, Publish 90); bank checks from
 *   the pack, a separate donation (what is left of a check stays a check of
 *   the rest); anything else from the top of the pack, filled commodity
 *   deeds there counted as what they hold, so many of it at most (1073182),
 *   worth a point at least (1073167). The points, rounded,
 *   go to the donor's own points for that collection and to the
 *   collection's ("Thank you for your donation!", 1072817, 1072818).
 * - The zoo takes pets: one told to "transfer" to its box, and confirmed
 *   (1073105), is taken and counted as its kind (a nightmare or a unicorn as
 *   a kirin, a beetle or a rune beetle as a fire beetle, a dragon as a
 *   drake); one of a kind it does not take is refused (1073113). A bonded
 *   pet, a ghost of one, or anything summoned is not taken.
 * - Rewards cost the donor's own points (1073122 without enough): a thing,
 *   in their pack (1073621, and a sound; 1074361 with no room), some in a
 *   colour they choose; or a title (1073625), granted once (1073626 for one
 *   held already) and its points taken once. The replicas of the Cloak of
 *   Humility's quest show only to someone on that step of the quest, and
 *   count toward it once given.
 * - A collection comes to its next tier when its points pass the tier's
 *   mark (its start, twice that, then so much more each tier as its next
 *   times one more than the tier), and falls back below the last; at each
 *   tier something stands in the world (the museum's cellar, the zoo's pens,
 *   each section's shelf), and goes when it falls back. Each loses its daily
 *   points once a day, counted from when it was last lost, across restarts.
 * - The facets keep their own collections; a player's points for one are
 *   theirs on either.
 * - A player with a title chooses which to show, or none, from their own
 *   menu (6229, the title window: 1073994 to 1074010); the one chosen is a
 *   line of their tooltip. From Stygian Abyss (Publish 65) it is chosen in
 *   the titles menu instead, as a subtitle (game/social/titles.ts).
 *
 * Kept: each collection's points, tier, what stands of it and when it last
 * lost its daily points (the store); each player's points by collection,
 * titles and the title shown (`collectionPoints`, `rewardTitles`,
 * `rewardTitle`). Told: `collections.donated`, `collections.tier`,
 * `collections.rewarded`, `collections.title`. Offered as "collections".
 */

const RANGE = 2;
const DAY = 86_400_000;
const REWARD_SOUND = 0x5a7;

/** The windows, by kind. */
const COLLECTION_WINDOW = windowKind(0x6e10, import.meta.url, 'a community collection');
const CONFIRM_WINDOW = windowKind(
  0x6e11,
  import.meta.url,
  "a community collection's reward chosen",
);
const PET_WINDOW = windowKind(0x6e12, import.meta.url, 'a pet given to the zoo');
const TITLE_WINDOW = windowKind(0x6e13, import.meta.url, 'the reward title shown');

/** Rows of the window, each so tall, and how many fit a page. */
const ROW = 30;
const DONATIONS_PER_PAGE = 6;
const HUES_PER_PAGE = 6;

// ---- the windows (the game's own) ------------------------------------------------------------

/** What a community collection's window stands for: a donation's place among its own, a reward's, a hue's, or a turn to its other page. */
type CollectionPress = { donate: number } | { hue: number } | 'rewards' | 'status';

/** The scroll every page of the window is on, with the collection's title. */
function scroll(sheet: Sheet<CollectionPress>): Sheet<CollectionPress> {
  return sheet
    .picture(0, 0, 0x1f40)
    .tiled(20, 37, 300, 308, 0x1f42)
    .picture(20, 325, 0x1f43)
    .picture(35, 8, 0x39)
    .tiled(65, 8, 257, 10, 0x3a)
    .picture(290, 8, 0x3b)
    .picture(32, 33, 0x2635)
    .tiled(70, 55, 230, 2, 0x23c5)
    .cliloc(70, 35, 270, 20, 1072835, 0x1); // Community Collection
}
const collectionSheet = (): Sheet<CollectionPress> =>
  scroll(
    new Sheet<CollectionPress>({
      kind: COLLECTION_WINDOW,
      width: 340,
      height: 370,
      frame: 0,
      at: [250, 50],
    }),
  );
/** A button to turn to the page before or after, and the words beside it. */
function turns(sheet: Sheet<CollectionPress>, page: number, last: boolean): void {
  if (page > 1)
    sheet.turn(150, 335, page - 1, [0x15e3, 0x15e7]).cliloc(170, 335, 60, 20, 1074880, 0x1); // Previous
  if (!last)
    sheet.turn(300, 335, page + 1, [0x15e1, 0x15e5]).cliloc(240, 335, 60, 20, 1072854, 0x1); // Next
}
function pages<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out.length > 0 ? out : [[]];
}
const perPoint = (points: number): string =>
  points > 0 && points < 1 ? `1 per ${Math.trunc(1 / points)}` : String(points);

/** What a collection's status shows: its tier and points, and each donation it takes with how many the donor has. */
interface StatusView {
  tier: number;
  points: number;
  toNext: number;
  donations: readonly {
    graphic: number;
    hue: number;
    label: number;
    points: number;
    held: number;
  }[];
}

/** The collection's status, its pages the client turns: what it takes, six to a page, and Rewards. */
function statusSheet(view: StatusView): Sheet<CollectionPress> {
  const sheet = collectionSheet();
  const book = pages(
    view.donations.map((one, i) => ({ one, i })),
    DONATIONS_PER_PAGE,
  );
  book.forEach((rows, p) => {
    sheet
      .page(p + 1)
      .cliloc(50, 65, 150, 20, 1072836, 0x1) // Current Tier:
      .text(230, 65, String(view.tier), 0x64)
      .cliloc(50, 85, 150, 20, 1072837, 0x1) // Current Points:
      .text(230, 85, String(view.points), 0x64)
      .cliloc(50, 105, 150, 20, 1072838, 0x1) // Points Until Next Tier:
      .text(230, 105, String(view.toNext), 0x64)
      .tiled(35, 125, 270, 2, 0x23c5)
      .cliloc(35, 130, 270, 20, 1072840, 0x1); // Donations Accepted:
    rows.forEach(({ one, i }, row) => {
      const y = 150 + row * ROW;
      if (one.held > 0)
        sheet.button(35, y + 5, { donate: i }, [0x837, 0x838], { id: 300 + i, tooltip: one.label });
      sheet.item(55, y, one.graphic, { hue: one.hue }).text(115, y + 5, perPoint(one.points), 0x64);
      if (one.held > 0) sheet.text(235, y + 5, one.held.toLocaleString('en-US'), 0xb1);
    });
    sheet
      .button(50, 335, 'rewards', [0x15e3, 0x15e7], { id: 1 })
      .cliloc(75, 335, 100, 20, 1072842, 0x1); // Rewards
    turns(sheet, p + 1, p === book.length - 1);
  });
  return sheet;
}

/** The rewards, for the points they have: those shown to them, each by its place among the collection's. */
const rewardsSheet = (points: number, rewards: readonly { one: Reward; i: number }[]) =>
  rewardsList<number, 'status'>({
    kind: COLLECTION_WINDOW,
    at: [250, 50],
    title: 1072835, // Community Collection
    points,
    rewards: rewards.map(({ one, i }): RewardEntry<number> => ({
      value: i,
      graphic: one.graphic,
      hue: one.hue ?? 0,
      points: one.points,
      tooltip: one.label,
      id: 200 + i,
    })),
    status: { value: 'status', id: 2 },
  });

/** A reward's hues to choose from, six to a page the client turns, More Hues turning on (and round). */
function huesSheet(
  points: number,
  reward: { graphic: number; label: number; hues: readonly number[] },
): Sheet<CollectionPress> {
  const sheet = collectionSheet();
  const book = pages(
    reward.hues.map((hue, i) => ({ hue, i })),
    HUES_PER_PAGE,
  );
  book.forEach((rows, p) => {
    sheet
      .page(p + 1)
      .cliloc(50, 65, 150, 20, 1072843, 0x1) // Your Reward Points:
      .text(230, 65, String(points), 0x64)
      .tiled(35, 85, 270, 2, 0x23c5)
      .cliloc(35, 90, 270, 20, 1074255, 0x1); // Please select a hue for your Reward:
    rows.forEach(({ hue, i }, row) => {
      const y = 110 + row * ROW;
      sheet
        .button(35, y + 5, { hue: i }, [0x837, 0x838], { id: 100 + i, tooltip: reward.label })
        .item(55, y, reward.graphic, { hue });
    });
    sheet
      .button(50, 335, 'rewards', [0x15e3, 0x15e7], { id: 1 })
      .cliloc(75, 335, 100, 20, 1072842, 0x1); // Rewards
    if (book.length > 1)
      sheet
        .turn(270, 335, p === book.length - 1 ? 1 : p + 2, [0x15e1, 0x15e5])
        .cliloc(210, 335, 60, 20, 1074256, 0x1); // More Hues
  });
  return sheet;
}

/** Are you sure you wish to select this? (Confirm Selection), with the reward in its colour. */
const confirmOf = (item: { graphic: number; hue: number }): ConfirmOptions => ({
  look: 'reward',
  bordered: true,
  kind: CONFIRM_WINDOW,
  text: { cliloc: 1074975 }, // Are you sure you wish to select this?
  item,
});

/** The zoo's question before a pet is given: CONTINUE gives it. */
const petSheet = () =>
  classicConfirm({
    kind: PET_WINDOW,
    width: 270,
    height: 120,
    frame: 0,
    at: [50, 50],
    parts: [
      { x: 0, y: 0, panel: [270, 120], art: 0x13be },
      { x: 10, y: 10, cliloc: 1073105, width: 250, height: 75, color: 0, back: true }, // Are you sure you wish to transfer this pet away, with no possibility of recovery?
      { x: 55, y: 90, cliloc: 1011011, width: 75, height: 20, color: 0 }, // CONTINUE
      { x: 170, y: 90, cliloc: 1011012, width: 75, height: 20, color: 0 }, // CANCEL
      { x: 20, y: 90, agree: true, art: [0xfa5, 0xfa7], id: 1 },
      { x: 135, y: 90, agree: false, art: [0xfa5, 0xfa7], id: 2 },
    ],
  });

/** The title to be shown: a title of the client's, of a player's own words, or none; ACCEPT and NEXT. */
function titleSheet(title: number | string | undefined): Sheet<'accept' | 'next'> {
  const sheet = new Sheet<'accept' | 'next'>({
    kind: TITLE_WINDOW,
    width: 270,
    height: 120,
    frame: 0,
    at: [50, 50],
  })
    .panel(0, 0, 270, 120, 0x13be)
    .panel(10, 10, 250, 100, 0xbb8)
    .cliloc(20, 15, 230, 20, 1073994, 0x1); // Your title will be:
  if (typeof title === 'string') sheet.html(20, 35, 230, 40, title, { back: true });
  else sheet.cliloc(20, 35, 230, 40, title ?? 1073995, { color: 0x32, back: true }); // (none)
  return sheet
    .cliloc(55, 80, 75, 20, 1073996, 0) // ACCEPT
    .cliloc(170, 80, 75, 20, 1073997, 0) // NEXT
    .button(20, 80, 'accept', [0xfa5, 0xfa7], { id: 2 })
    .button(135, 80, 'next', [0xfa5, 0xfa7], { id: 1 });
}

{
  const museum = COLLECTIONS[0]!;
  const hued = COLLECTIONS.flatMap((one) => one.rewards).find((one) => one.hues);
  const view = (points: number): StatusView => ({
    tier: 3,
    points,
    toNext: 1_250_000,
    donations: museum.donations.map((one, i) => ({
      graphic: one.graphic,
      hue: one.hue ?? 0,
      label: one.label,
      points: one.points,
      held: i % 3 === 0 ? 0 : 1500 * (i + 1),
    })),
  });
  previews(
    'community collection',
    {
      'its status': { draw: () => statusSheet(view(4_250_000)), leads: { rewards: 'its rewards' } },
      'its rewards': {
        draw: () =>
          rewardsSheet(
            4500,
            museum.rewards.map((one, i) => ({ one, i })),
          ),
        leads: (pressed) =>
          pressed === 'status'
            ? 'its status'
            : typeof pressed === 'number'
              ? museum.rewards[pressed]?.hues
                ? 'a hue chosen'
                : 'a reward confirmed'
              : undefined,
      },
      ...(hued?.hues
        ? {
            'a hue chosen': {
              draw: () => huesSheet(4500, { ...hued, hues: hued.hues ?? [] }),
              leads: (pressed) =>
                pressed === 'rewards'
                  ? 'its rewards'
                  : typeof pressed === 'object'
                    ? 'a reward confirmed'
                    : undefined,
            },
          }
        : {}),
      'a reward confirmed': () =>
        confirmSheet(confirmOf({ graphic: museum.rewards[0]!.graphic, hue: 0 })),
      'a pet given': petSheet,
      'the title shown': () =>
        titleSheet(
          COLLECTIONS.flatMap((one) => one.rewards).find((one) => one.title !== undefined)?.title,
        ),
      'no title shown': () => titleSheet(undefined),
    },
    {
      description:
        "The community collections: a collection's status and what it takes, its rewards, a reward's hue, the reward confirmed, a pet given to the zoo, and the title shown.",
      file: import.meta.url,
    },
  );
}

/** What is kept of one collection on one facet. */
interface State {
  points: number;
  tier: number;
  /** When it last lost its daily points, in milliseconds since 1970. */
  lastDecay: number;
  /** What stands of each tier reached: the serials of things and creatures, the first tier's first. */
  displays: number[][];
}

interface Pets {
  release(pet: Creature, why: 'released' | 'wild'): void;
  isBonded(creature: Being): boolean;
}

export interface Collections {
  /** Opens a collection's window to someone, for a box or a representative they used. */
  open(who: Being, keeper: Being | Thing): void;
  /** A pet told to transfer to a thing: true if the thing is a box that may take it (asked in a window). */
  donatePet(from: Being, pet: Creature, box: Thing): boolean;
  /** A collection's points on a facet, and its tier. */
  pointsOf(key: string, map: number): { points: number; tier: number };
  /** Sets a collection's points on a facet (the tiers follow): what is said of it, or what is wrong. */
  setPoints(key: string, map: number, points: number): string | { error: string };
  /** A player's own points for a collection. */
  playerPoints(who: Being, key: string): number;
  /** Takes off a day's points from every collection whose day is up; `now` for a test's clock. */
  decayDue(now?: number): void;
  /** Tooltip lines: a box's (by its thing), and a being's (a representative's tier, a player's title). */
  tooltip(thing: Thing): TooltipLine[];
  beingTooltip(who: Being): TooltipLine[];
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  /** Grants a title (by the client's number, or in words: the Valley of One's "Dinosaur Hunter"): false if they had it. */
  grantTitle(who: Being, title: RewardTitle): boolean;
  status(): unknown;
  describe(saved: Readonly<Record<string, unknown>>): unknown;
}

const pointsSaved = (saved: Readonly<Record<string, unknown>>): Record<string, number> =>
  (saved['collectionPoints'] as Record<string, number> | undefined) ?? {};
/** A reward title: by the client's number for it, or in words where it has none (a title deed's of Time of Legends). */
export type RewardTitle = number | string;
const isTitle = (title: unknown): title is RewardTitle =>
  typeof title === 'number' || (typeof title === 'string' && title.length > 0);
const titlesSaved = (saved: Readonly<Record<string, unknown>>): RewardTitle[] =>
  Array.isArray(saved['rewardTitles']) ? (saved['rewardTitles'] as unknown[]).filter(isTitle) : [];
const titleShown = (saved: Readonly<Record<string, unknown>>): RewardTitle | undefined =>
  isTitle(saved['rewardTitle']) ? saved['rewardTitle'] : undefined;
/** A title as the client's words fill a blank with it. */
export const titleArg = (title: RewardTitle): string =>
  typeof title === 'number' ? `#${title}` : title;
const stateKey = (key: string, map: number): string => `${key}@${map}`;
const isBeing = (keeper: Being | Thing): keeper is Being => 'isPlayer' in keeper;

export default system(
  'collections',
  ({ engine, shard, store, settings, provide, use, every, after, forbid, onUseBeing, command }) => {
    /** From Time of Legends: the gold in someone's account, which gold donations draw on (game/economy/account-gold.ts). */
    const accountGoldOf = (who: Being): number =>
      use<{ on(): boolean; balance(who: Being): number }>('account-gold')?.on()
        ? (use<{ balance(who: Being): number }>('account-gold')?.balance(who) ?? 0)
        : 0;
    const mine = settings({
      publicDonations: {
        label: 'Players may donate to the collections',
        help: 'Shut, only staff may: the Vesper Museum, the Moonglow Zoo and the Britain Library.',
        type: 'boolean',
        default: true,
      },
      decays: {
        label: 'The collections lose their daily points',
        help: 'Each collection loses so many points a day (a hundred thousand), and its tier with them.',
        type: 'boolean',
        default: true,
      },
    });

    const mlQuests = (): MlQuests | undefined => use<MlQuests>('ml-quests');

    // ---- what is kept of the collections ----

    const states = (): Record<string, State> => store.get<Record<string, State>>('states') ?? {};
    const stateOf = (key: string, map: number): State =>
      states()[stateKey(key, map)] ?? { points: 0, tier: 0, lastDecay: Date.now(), displays: [] };
    const writeState = (key: string, map: number, state: State): void =>
      store.set('states', { ...states(), [stateKey(key, map)]: state });

    /** The facets the collections stand on, where the world has them open. */
    const facets = (): number[] =>
      engine
        .maps()
        .filter((one) => one.open && (one.id === 0 || one.id === 1))
        .map((one) => one.id);

    // ---- what stands in the world at each tier ----

    /** Displays that are creatures, by serial: blessed, untamable, harming nobody. */
    const displayBeasts = new Set<number>();

    function raise(def: CollectionDef, map: number, display: Display): number | undefined {
      const at = { map, x: display.x, y: display.y, z: display.z };
      if (display.creature) {
        const made = shard.spawn(display.creature, at);
        if (!made) return undefined;
        made.data['collectionDisplay'] = def.key;
        made.data['untamable'] = true;
        made.setHome(at, 4);
        displayBeasts.add(made.serial);
        return made.serial;
      }
      const made = display.graphic !== undefined ? shard.create(display.graphic, at) : undefined;
      if (!made) return undefined;
      made.place(at);
      made.setFixed(true);
      made.set('collectionDisplay', def.key);
      if (display.hue) made.setHue(display.hue);
      if (display.name) made.rename(display.name);
      if (display.cliloc) made.set('cliloc', display.cliloc);
      if (display.weight) made.set('weight', display.weight);
      return made.serial;
    }
    const standing = (serial: number): boolean => {
      const thing = shard.thing(serial);
      if (thing?.exists) return true;
      // A creature on show is saved, under its own serial, and is known by its mark.
      const being = shard.creature(serial);
      return being !== undefined && !being.gone && being.data['collectionDisplay'] !== undefined;
    };
    function takeDown(serials: readonly number[]): void {
      for (const serial of serials) {
        const thing = shard.thing(serial);
        if (thing?.exists) thing.remove();
        const being = shard.creature(serial);
        if (being && !being.gone && being.data['collectionDisplay'] !== undefined)
          engine.remove(being);
        displayBeasts.delete(serial);
      }
    }
    /** Puts up what is missing of each tier a collection has reached: what still stands (a creature on show too, saved through a restart) is kept. */
    function upkeep(def: CollectionDef, map: number): void {
      const state = stateOf(def.key, map);
      if (state.tier === 0 && state.displays.length === 0) return;
      let changed = false;
      const displays = state.displays.slice(0, state.tier);
      for (let tier = 1; tier <= state.tier; tier++) {
        const wanted = def.tiers[tier - 1] ?? [];
        const now = displays[tier - 1] ?? [];
        if (now.length === wanted.length && now.every(standing)) continue;
        takeDown(now);
        displays[tier - 1] = wanted.flatMap((one) => {
          const serial = raise(def, map, one);
          return serial === undefined ? [] : [serial];
        });
        changed = true;
      }
      // What stands of tiers no longer reached comes down.
      for (const extra of state.displays.slice(state.tier)) {
        takeDown(extra);
        changed = true;
      }
      if (changed) writeState(def.key, map, { ...stateOf(def.key, map), displays });
    }
    const upkeepAll = (): void => {
      for (const map of facets()) for (const def of COLLECTIONS) upkeep(def, map);
    };
    after(0, upkeepAll);
    every(60, upkeepAll);

    // A display creature is blessed, harms nobody, and is no one's to tame.
    // (Known by their mark too, which lasts as long as they do, through the scripts being read again.)
    const onShow = (one: Being): boolean =>
      !one.isPlayer &&
      (displayBeasts.has(one.serial) || one.data['collectionDisplay'] !== undefined);
    forbid('harm', (by, target) => (onShow(target) || onShow(by) ? true : undefined));

    // ---- points and tiers ----

    /** Sets a collection's points: tier by tier up or down, what stands following, told as each tier comes or goes. */
    function changePoints(def: CollectionDef, map: number, points: number): State {
      const state = { ...stateOf(def.key, map) };
      state.points = Math.max(0, Math.round(points));
      const displays = state.displays.map((one) => [...one]);
      while (state.tier > 0 && state.points < tierFloor(def, state.tier)) {
        takeDown(displays[state.tier - 1] ?? []);
        displays.length = state.tier - 1;
        state.tier--;
        shard.emit('tier', { collection: def.key, map, tier: state.tier, rose: false });
      }
      while (state.tier < def.maxTier && state.points > tierThreshold(def, state.tier)) {
        state.tier++;
        displays[state.tier - 1] = (def.tiers[state.tier - 1] ?? []).flatMap((one) => {
          const serial = raise(def, map, one);
          return serial === undefined ? [] : [serial];
        });
        shard.emit('tier', { collection: def.key, map, tier: state.tier, rose: true });
      }
      state.displays = displays;
      writeState(def.key, map, state);
      return state;
    }
    /** The points still wanted for the next tier: none at the highest. */
    const pointsToNext = (def: CollectionDef, state: State): number =>
      state.tier >= def.maxTier
        ? 0
        : Math.max(0, tierThreshold(def, state.tier) - state.points + 1);

    function decayDue(now = Date.now()): void {
      if (!mine.decays) return;
      for (const [id, state] of Object.entries(states())) {
        const [key, map] = id.split('@');
        const def = key ? COLLECTION.get(key) : undefined;
        if (!def || def.decay <= 0) continue;
        const days = Math.floor((now - state.lastDecay) / DAY);
        if (days <= 0) continue;
        const lost = changePoints(def, Number(map), state.points - def.decay * days);
        writeState(def.key, Number(map), { ...lost, lastDecay: state.lastDecay + days * DAY });
      }
    }
    every(600, () => decayDue());

    // ---- a player's points and titles ----

    const playerPoints = (who: Being, key: string): number => pointsSaved(who.saved)[key] ?? 0;
    function addPlayerPoints(who: Being, key: string, points: number): void {
      const all = { ...pointsSaved(who.saved) };
      all[key] = Math.max(0, (all[key] ?? 0) + points);
      who.save('collectionPoints', all);
    }

    function grantTitle(who: Being, title: RewardTitle): boolean {
      const held = titlesSaved(who.saved);
      if (held.includes(title)) return false;
      who.save('rewardTitles', [...held, title]);
      who.showAfresh();
      return true;
    }

    // ---- the boxes, remembered as they are made or used, for whether a collection stands ----

    const boxes = (): Thing[] =>
      (store.get<number[]>('boxes') ?? []).flatMap((serial) => {
        const box = shard.thing(serial);
        return box?.exists ? [box] : [];
      });
    function boxMade(box: Thing): void {
      const kept = boxes().map((one) => one.serial);
      if (!kept.includes(box.serial)) store.set('boxes', [...kept, box.serial]);
    }

    // ---- the window (CommunityCollectionGump) ----

    /** Who has which window open: the collection, its facet, and where its keeper stood. */
    interface Open {
      def: CollectionDef;
      map: number;
      at: Required<Spot>;
    }
    const where = (keeper: Being | Thing): Required<Spot> | undefined => {
      if (isBeing(keeper)) return { map: keeper.map, x: keeper.x, y: keeper.y, z: keeper.z };
      if (!keeper.spot || keeper.map === undefined) return undefined;
      return { map: keeper.map, x: keeper.spot.x, y: keeper.spot.y, z: keeper.spot.z ?? 0 };
    };
    const inReach = (who: Being, at: Required<Spot>): boolean =>
      who.map === at.map && who.distanceTo(at) <= RANGE;
    const collectionOf = (keeper: Being | Thing): CollectionDef | undefined =>
      isBeing(keeper)
        ? keeper.isPlayer
          ? undefined
          : collectionOfRep(keeper.kind)
        : collectionOfBox(keeper.kind ?? keeper.madeAs);

    function open(who: Being, keeper: Being | Thing): void {
      const def = collectionOf(keeper);
      const at = where(keeper);
      if (!def || !at || !who.isPlayer || who.dead) return;
      if (!isBeing(keeper)) boxMade(keeper);
      if (!mine.publicDonations && !who.isStaff)
        return who.tellCliloc(1042753, undefined, { args: 'Public donations' }); // ~1_SOMETHING~ has been temporarily disabled.
      if (!inReach(who, at)) return who.tellCliloc(1019045, who); // I can't reach that.
      if (def.libraryFriends && who.saved['libraryFriend'] !== true && !who.isStaff)
        return who.tellCliloc(1074273); // You must speak with Librarian Verity before you can donate to this collection.
      showStatus(who, { def, map: at.map, at });
    }

    function showWindow<T>(
      who: Being,
      view: Open,
      sheet: Sheet<T>,
      answered: (pressed: T) => void,
    ): void {
      sheet.showThen(who, (answer) => {
        if (!answer) return;
        if (!inReach(who, view.at) || who.dead) return;
        answered(answer.pressed);
      });
    }

    /** How much of a donation someone has to give. */
    function heldOf(who: Being, donation: Donation): number {
      const pack = who.pack;
      if (!pack) return 0;
      const takes = donation.takes;
      // From Time of Legends the account's gold too (Publish 90: "Community Collection now takes donations from your account balance").
      if ('gold' in takes) return who.gold + accountGoldOf(who);
      if ('checks' in takes) return checksIn(pack).reduce((sum, one) => sum + worthOf(one), 0);
      if ('pets' in takes) return 0;
      return pilesOf(pack, takes.things).reduce((sum, one) => sum + one.amount, 0);
    }

    /** A pile as a donation sees it: what it is, how many, and a way to take some. */
    interface Pile {
      amount: number;
      take(amount: number): void;
    }
    /** What a filled commodity deed holds, looked at as the pile it was: its look, colour, kind and what it knew. */
    const asPile = (deed: Thing, held: Commodity): Thing =>
      ({
        graphic: held.graphic,
        hue: held.hue,
        amount: held.amount,
        kind: held.kind,
        madeAs: held.kind,
        data: held.data ?? {},
        questItem: false,
        engine: deed.engine,
      }) as unknown as Thing;
    /** The piles at the top of a pack that a donation takes, those in commodity deeds among them. */
    function pilesOf(pack: Thing, test: (thing: Thing) => boolean): Pile[] {
      return pack.contents().flatMap((one): Pile[] => {
        const held = one.kind === 'commodity deed' ? commodityOf(one) : undefined;
        if (held) {
          if (!test(asPile(one, held))) return [];
          return [
            {
              amount: held.amount,
              take: (amount) =>
                amount >= held.amount
                  ? one.remove()
                  : one.set('commodity', { ...held, amount: held.amount - amount }),
            },
          ];
        }
        if (!test(one)) return [];
        return [
          {
            amount: one.amount,
            take: (amount) => (amount >= one.amount ? one.remove() : void one.consume(amount)),
          },
        ];
      });
    }

    /** Whether a donation is taken in the world's era: one of a later expansion not before it. */
    const offered = (donation: Donation): boolean =>
      donation.since === undefined || engine.era.atLeast(donation.since);

    function showStatus(who: Being, view: Open): void {
      const state = stateOf(view.def.key, view.map);
      const donations = view.def.donations.filter(offered);
      const sheet = statusSheet({
        tier: state.tier,
        points: state.points,
        toNext: pointsToNext(view.def, state),
        donations: donations.map((one) => ({
          graphic: one.graphic,
          hue: one.hue ?? 0,
          label: one.label,
          points: one.points,
          held: heldOf(who, one),
        })),
      });
      showWindow(who, view, sheet, (pressed) => {
        if (pressed === 'rewards') return showRewards(who, view);
        if (typeof pressed !== 'object' || !('donate' in pressed)) return;
        const donation = donations[pressed.donate];
        if (donation) askAmount(who, view, donation);
      });
    }

    /** Whether a reward is shown to someone: one of a later era not before it (the Britannian galleon, High Seas'), and a quest's replica only while they are on that step of the quest without it. */
    function shown(who: Being, reward: Reward): boolean {
      if (reward.since && !engine.era.atLeast(reward.since)) return false;
      if (!reward.quest) return true;
      const held = mlQuests()
        ?.held(who)
        .find((one) => one.key === reward.quest);
      return held !== undefined && !held.completed;
    }

    function showRewards(who: Being, view: Open): void {
      const points = playerPoints(who, view.def.key);
      const rewards = view.def.rewards
        .map((one, i) => ({ one, i }))
        .filter(({ one }) => shown(who, one));
      showWindow(who, view, rewardsSheet(points, rewards), (pressed) => {
        if (pressed === 'status') return showStatus(who, view);
        const reward = view.def.rewards[pressed];
        if (!reward || !shown(who, reward)) return;
        if (playerPoints(who, view.def.key) < reward.points) return who.tellCliloc(1073122); // You don't have enough points for that!
        if (reward.hues) return showHues(who, view, reward);
        confirm(who, view, reward, 0);
      });
    }

    function showHues(who: Being, view: Open, reward: Reward): void {
      const hues = reward.hues ?? [];
      const sheet = huesSheet(playerPoints(who, view.def.key), { ...reward, hues });
      showWindow(who, view, sheet, (pressed) => {
        if (pressed === 'rewards') return showRewards(who, view);
        if (typeof pressed !== 'object' || !('hue' in pressed)) return;
        const hue = hues[pressed.hue];
        if (hue !== undefined) confirm(who, view, reward, hue);
      });
    }

    /** Are you sure you wish to select this? (ConfirmRewardGump) */
    function confirm(who: Being, view: Open, reward: Reward, hue: number): void {
      confirmThen(
        who,
        confirmOf({ graphic: reward.graphic, hue: reward.hues ? hue : (reward.hue ?? 0) }),
        (yes) => {
          if (!yes) return;
          if (!inReach(who, view.at) || who.dead) return;
          if (playerPoints(who, view.def.key) < reward.points) return who.tellCliloc(1073122); // You don't have enough points for that!
          if (!shown(who, reward)) return;
          give(who, view, reward, hue);
        },
      );
    }

    function give(who: Being, view: Open, reward: Reward, hue: number): void {
      const def = view.def;
      if (reward.title !== undefined) {
        if (!grantTitle(who, reward.title)) {
          who.tellCliloc(1073626); // You already have that title!
          return showRewards(who, view);
        }
        addPlayerPoints(who, def.key, -reward.points);
        who.tellCliloc(1073625, undefined, { args: `#${reward.title}` }); // The title "~1_TITLE~" has been bestowed upon you.
        who.sound(REWARD_SOUND);
        shard.emit('rewarded', {
          ...engine.describe(who),
          collection: def.key,
          map: view.map,
          title: reward.title,
          points: reward.points,
        });
        return showRewards(who, view);
      }
      const kind = reward.item!;
      const graphic = engine.named(kind)?.graphic;
      const pack = who.pack;
      const made = graphic !== undefined && pack?.fits(graphic, 1) ? pack.add(kind, 1) : undefined;
      if (!made) {
        who.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
        return showRewards(who, view);
      }
      if (hue > 0) made.setHue(hue);
      made.set('collectionReward', def.key);
      addPlayerPoints(who, def.key, -reward.points);
      who.tellCliloc(1073621); // Your reward has been placed in your backpack.
      who.sound(REWARD_SOUND);
      // A quest's replica counts toward the quest, now that the collection has given it.
      if (reward.quest) mlQuests()?.claim(who, made);
      shard.emit('rewarded', {
        ...engine.describe(who),
        collection: def.key,
        map: view.map,
        item: kind,
        serial: made.serial,
        hue,
        points: reward.points,
      });
      showRewards(who, view);
    }

    // ---- donating ----

    function askAmount(who: Being, view: Open, donation: Donation): void {
      who.tellCliloc(1073178); // Please enter how much of that item you wish to donate:
      who.promptThen((text) => {
        if (who.dead || !inReach(who, view.at)) return;
        if (text === undefined) {
          who.tellCliloc(1073184); // You cancel your donation.
          return showStatus(who, view);
        }
        donate(who, view, donation, Math.trunc(Number(text.trim())));
        showStatus(who, view);
      });
    }

    function donate(who: Being, view: Open, donation: Donation, amount: number): boolean {
      const pack = who.pack;
      if (!Number.isFinite(amount) || amount <= 0) {
        who.tellCliloc(1073181); // That is not a valid donation quantity.
        return false;
      }
      if (!pack || !offered(donation)) return false;
      if (amount * donation.points < 1) {
        who.tellCliloc(1073167); // You do not have enough of that item to make a donation!
        return false;
      }
      const takes = donation.takes;
      const short = (): false => (who.tellCliloc(1073182), false); // You do not have enough to make a donation of that magnitude!
      if ('pets' in takes) return false;
      if ('gold' in takes) {
        // Gold from the pack, taken once; from Time of Legends what the pack lacks from the account.
        const fromPack = Math.min(who.gold, amount);
        const accounts = use<{
          balance(who: Being): number;
          withdraw(who: Being, amount: number, why: string): boolean;
        }>('account-gold');
        if (fromPack + accountGoldOf(who) < amount) return short();
        if (fromPack > 0 && !who.pay(fromPack)) return short();
        if (amount > fromPack && !accounts?.withdraw(who, amount - fromPack, 'collection')) {
          who.give('gold', fromPack);
          return short();
        }
        who.refreshStatus();
      } else if ('checks' in takes) {
        const checks = checksIn(pack);
        if (checks.reduce((sum, one) => sum + worthOf(one), 0) < amount) return short();
        let left = amount;
        for (const check of checks) {
          if (left <= 0) break;
          const worth = worthOf(check);
          if (worth <= left) {
            left -= worth;
            check.remove();
          } else {
            check.set('worth', worth - left);
            left = 0;
          }
        }
      } else {
        const piles = pilesOf(pack, takes.things);
        if (piles.reduce((sum, one) => sum + one.amount, 0) < amount) return short();
        let left = amount;
        for (const pile of piles) {
          if (left <= 0) break;
          const taken = Math.min(left, pile.amount);
          pile.take(taken);
          left -= taken;
        }
      }
      credit(who, view.def, view.map, donation, amount);
      return true;
    }

    /** The points of a donation, to the donor and to the collection. */
    function credit(
      who: Being,
      def: CollectionDef,
      map: number,
      donation: Donation,
      amount: number,
    ): void {
      const points = Math.round(amount * donation.points);
      addPlayerPoints(who, def.key, points);
      who.tellCliloc(1072816); // Thank you for your donation!
      who.tellCliloc(1072817, undefined, { args: String(points) }); // You have earned ~1_POINTS~ reward points for this donation.
      who.tellCliloc(1072818, undefined, { args: String(points) }); // The Collection has been awarded ~1_POINTS~ points
      const state = changePoints(def, map, stateOf(def.key, map).points + points);
      shard.emit('donated', {
        ...engine.describe(who),
        collection: def.key,
        map,
        donation: donation.label,
        amount,
        points,
        total: state.points,
        tier: state.tier,
      });
    }

    // ---- pets (the zoo's) ----

    function donatePet(from: Being, pet: Creature, box: Thing): boolean {
      const def = collectionOfBox(box.kind ?? box.madeAs);
      const at = where(box);
      if (!def || !at || !def.donations.some((one) => 'pets' in one.takes)) return false;
      const pets = use<Pets>('pets');
      if (pet.summoned || pet.dead || pets?.isBonded(pet)) {
        from.tell('A bonded pet, or anything summoned, cannot be given to the collection.');
        return true;
      }
      if (!mine.publicDonations && !from.isStaff) {
        from.tellCliloc(1042753, undefined, { args: 'Public donations' });
        return true;
      }
      if (!inReach(from, at)) {
        from.tellCliloc(1019045); // I can't reach that.
        return true;
      }
      petSheet().showThen(from, (answer) => {
        if (answer?.pressed !== true) return;
        if (pet.gone || pet.dead || pet.masterSerial !== from.serial || from.dead) return;
        if (!inReach(from, at) || pets?.isBonded(pet)) return;
        const donation = def.donations.find(
          (one) => 'pets' in one.takes && one.takes.pets.includes(pet.kind),
        );
        if (!donation) return from.tellCliloc(1073113); // This Collection is not accepting that type of creature.
        pets?.release(pet, 'released');
        engine.remove(pet);
        credit(from, def, at.map, donation, 1);
      });
      return true;
    }

    // ---- titles (SelectTitleGump) ----

    function showTitles(who: Being, page: number): void {
      const titles = titlesSaved(who.saved);
      const title = page >= 0 ? titles[page] : undefined;
      titleSheet(title).showThen(who, (answer) => {
        if (!answer) return;
        const now = titlesSaved(who.saved);
        if (answer.pressed === 'accept') return selectTitle(who, page < now.length ? page : -1);
        if (answer.pressed !== 'next' || now.length === 0) return;
        showTitles(
          who,
          page === now.length - 1 ? -1 : page >= 0 && page < now.length - 1 ? page + 1 : 0,
        );
      });
    }
    /** Shows one of someone's titles, by its place among theirs, or none (-1); `quiet`, as the titles menu does it, without a word. */
    function selectTitle(who: Being, page: number, quiet = false): void {
      const titles = titlesSaved(who.saved);
      const before = titleShown(who.saved);
      const title = page >= 0 ? titles[page] : undefined;
      if (quiet) who.save('rewardTitle', title);
      else if (title === undefined) {
        who.save('rewardTitle', undefined);
        who.tellCliloc(1074010); // You elect to hide your Reward Title.
      } else if (title === before)
        who.tellCliloc(1074009); // You decide to leave your title as it is.
      else {
        who.save('rewardTitle', title);
        who.tellCliloc(1074008, undefined, { args: titleArg(title) }); // You change your Reward Title to "~1_TITLE~".
      }
      if (title !== before) {
        who.showAfresh();
        shard.emit('title', { ...engine.describe(who), title: title ?? null });
      }
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!viewer.is(target) || viewer.dead || !viewer.isPlayer) return [];
      // From Stygian Abyss the titles menu takes its place (game/social/titles.ts).
      if (engine.era.atLeast('sa') || titlesSaved(viewer.saved).length === 0) return [];
      const shownNow = titleShown(viewer.saved);
      const page = shownNow === undefined ? -1 : titlesSaved(viewer.saved).indexOf(shownNow);
      return [{ cliloc: 6229, range: 0, run: () => showTitles(viewer, page) }]; // Change Title
    }

    // ---- what they say of themselves ----

    const tierLines = (def: CollectionDef, map: number): TooltipLine[] => {
      const state = stateOf(def.key, map);
      return [
        { cliloc: 1072819, args: String(state.tier) }, // Current Tier: ~1_TIER~
        { cliloc: 1072820, args: String(state.points) }, // Current Points: ~1_POINTS~
        { cliloc: 1072821, args: String(pointsToNext(def, state)) }, // Points until next tier: ~1_POINTS~
      ];
    };
    function tooltip(thing: Thing): TooltipLine[] {
      const def = collectionOfBox(thing.kind ?? thing.madeAs);
      return def && thing.map !== undefined ? tierLines(def, thing.map) : [];
    }
    function beingTooltip(who: Being): TooltipLine[] {
      if (who.isPlayer) {
        const title = titleShown(who.saved);
        if (title === undefined || !titlesSaved(who.saved).includes(title)) return [];
        return typeof title === 'number' ? [{ cliloc: title }] : [{ cliloc: 1042971, args: title }]; // ~1_NOTHING~
      }
      const def = collectionOfRep(who.kind);
      if (!def) return [];
      return [...tierLines(def, who.map), ...(def.repLabel ? [{ cliloc: def.repLabel }] : [])];
    }

    // A representative opens the window when double-clicked.
    onUseBeing((by, target) => {
      if (target.isPlayer || !collectionOfRep(target.kind)) return;
      if (by.isPlayer && !by.dead) open(by, target);
      return true;
    });

    // ---- for staff ----

    function setPoints(key: string, map: number, points: number): string | { error: string } {
      const def = COLLECTION.get(key);
      if (!def)
        return {
          error: `There is no collection "${key}". They are: ${COLLECTIONS.map((one) => one.key).join(', ')}.`,
        };
      if (!facets().includes(map))
        return {
          error: 'The collections are on Felucca (0) and Trammel (1), where the world has them.',
        };
      if (!Number.isFinite(points) || points < 0)
        return { error: 'Say the points: a number from 0.' };
      const state = changePoints(def, map, points);
      return `${def.title} on ${engine.mapName(map)} has ${state.points.toLocaleString('en-US')} points, at tier ${state.tier} of ${def.maxTier}.`;
    }

    function status(): unknown {
      // What keeps each collection, looked up once for the whole report: the boxes remembered,
      // and only the creatures of the representatives' kinds, not every creature in the world.
      const boxesNow = boxes();
      const repKinds = new Set(COLLECTIONS.flatMap((def) => (def.rep ? [def.rep] : [])));
      const repsStanding = new Set(
        engine
          .creaturesOfKind((kind) => repKinds.has(kind))
          .filter((one) => !one.gone)
          .map((one) => `${one.map}:${one.kind}`),
      );
      return {
        publicDonations: mine.publicDonations,
        decays: mine.decays,
        samPlaced: placed() !== undefined,
        collections: facets().flatMap((map) =>
          COLLECTIONS.map((def) => {
            const state = stateOf(def.key, map);
            const keepers = def.box
              ? boxesNow.some(
                  (box) => box.map === map && collectionOfBox(box.kind ?? box.madeAs) === def,
                )
              : def.rep !== undefined && repsStanding.has(`${map}:${def.rep}`);
            return {
              key: def.key,
              title: def.title,
              map,
              points: state.points,
              tier: state.tier,
              maxTier: def.maxTier,
              toNextTier: pointsToNext(def, state),
              decay: def.decay,
              lastDecay: new Date(state.lastDecay).toISOString(),
              libraryFriends: def.libraryFriends === true,
              keeper: def.box ? 'box' : 'representative',
              standing: keepers,
            };
          }),
        ),
      };
    }

    function describe(saved: Readonly<Record<string, unknown>>): unknown {
      const points = pointsSaved(saved);
      return {
        points: COLLECTIONS.map((def) => ({
          key: def.key,
          title: def.title,
          points: points[def.key] ?? 0,
        })),
        titles: titlesSaved(saved).map((title) => ({
          title,
          collection: typeof title === 'number' ? (COLLECTION_TITLES.get(title) ?? null) : null,
        })),
        shown: titleShown(saved) ?? null,
        all: [...COLLECTION_TITLES].map(([title, collection]) => ({ title, collection })),
        libraryFriend: saved['libraryFriend'] === true,
      };
    }

    /** A character as staff change them: in the game, or what is saved of them while away. */
    interface Character {
      name: string;
      online: Being | undefined;
      saved: Readonly<Record<string, unknown>>;
      save(key: string, value: unknown): void;
    }
    const characterOf = (
      serial: number,
      name: string,
      saved: Readonly<Record<string, unknown>>,
      save: (props: Record<string, unknown>) => void,
    ): Character => {
      const online = shard.being(serial);
      if (online?.isPlayer)
        return { name, online, saved: online.saved, save: (k, v) => online.save(k, v) };
      let now: Record<string, unknown> = { ...saved };
      return {
        name,
        online: undefined,
        get saved() {
          return now;
        },
        save(k, v) {
          now = { ...now };
          if (v === undefined) delete now[k];
          else now[k] = v;
          save(now);
        },
      };
    };

    /** Staff set a character's own points for a collection. */
    function staffPoints(c: Character, key: string, points: number): string | { error: string } {
      const def = COLLECTION.get(key);
      if (!def) return { error: `There is no collection "${key}".` };
      if (!Number.isFinite(points) || points < 0)
        return { error: 'Say the points: a number from 0.' };
      c.save('collectionPoints', { ...pointsSaved(c.saved), [key]: Math.round(points) });
      return `${c.name} has ${Math.round(points).toLocaleString('en-US')} points with ${def.title}.`;
    }
    /** Staff grant a character a title, take it away, or choose the one they show (null for none). */
    function staffTitle(
      c: Character,
      change: { title?: number | null; remove?: boolean; show?: boolean },
    ): string | { error: string } {
      const title = change.title;
      const held = titlesSaved(c.saved);
      if (change.show) {
        if (title === null || title === undefined) {
          c.save('rewardTitle', undefined);
          c.online?.showAfresh();
          return `${c.name} shows no reward title.`;
        }
        if (!held.includes(title)) return { error: `${c.name} has not been given that title.` };
        c.save('rewardTitle', title);
        c.online?.showAfresh();
        return `${c.name} shows the title ${title}.`;
      }
      if (typeof title !== 'number' || !COLLECTION_TITLES.has(title))
        return {
          error: `Say the title, by the client's number: ${[...COLLECTION_TITLES.keys()].join(', ')}.`,
        };
      if (change.remove) {
        if (!held.includes(title)) return `${c.name} did not have that title.`;
        const rest = held.filter((one) => one !== title);
        c.save('rewardTitles', rest.length > 0 ? rest : undefined);
        if (titleShown(c.saved) === title) c.save('rewardTitle', undefined);
        c.online?.showAfresh();
        return `${c.name} no longer has the title ${title}.`;
      }
      if (held.includes(title)) return `${c.name} has that title already.`;
      c.save('rewardTitles', [...held, title]);
      c.online?.showAfresh();
      return `${c.name} has been given the title ${title}.`;
    }

    // ---- Sam, whom the world's spawns leave out ----

    /** Where Sam of Britannia's Waters stands in the library: the first of these anyone may stand on, on each facet. */
    const SAM_SPOTS = [
      { x: 1412, y: 1600, z: 50 },
      { x: 1411, y: 1598, z: 50 },
      { x: 1413, y: 1590, z: 30 },
    ];
    const SAM = 'britanniawaters';
    interface Placed {
      spawners: number[];
    }
    const placed = (): Placed | undefined => store.get<Placed>('placed');
    function place(): number {
      const b: Placed = placed() ?? { spawners: [] };
      let made = 0;
      for (const map of facets()) {
        if (engine.spawners(map).some((one) => one.kind === SAM)) continue;
        if (engine.creatures().some((one) => !one.gone && one.map === map && one.kind === SAM))
          continue;
        const spot =
          SAM_SPOTS.find((one) => engine.standableZ({ map, ...one }) === one.z) ?? SAM_SPOTS[0]!;
        b.spawners.push(
          engine.addSpawner({ kind: SAM, count: 1, map, ...spot, range: 0, respawnSeconds: 300 })
            .id,
        );
        made++;
      }
      if (made > 0) store.set('placed', b);
      return made;
    }
    function unplace(): number {
      const b = placed();
      if (!b) return 0;
      let taken = 0;
      for (const id of b.spawners) if (engine.removeSpawner(id)) taken++;
      store.delete('placed');
      return taken;
    }

    command('collections', {
      access: 'gm',
      usage: 'collections [place | remove | points <collection> <facet> <points>]',
      help: "says how the Community Collections stand; place puts Sam of the Britain Library's Britannia's Waters section where the world's spawns leave him out (remove takes him away); points sets a collection's points on a facet (0 Felucca, 1 Trammel)",
      run(by, args) {
        if (args[0] === 'place') return by.tell(`Placed ${place()} spawners for Sam.`);
        if (args[0] === 'remove') return by.tell(`Took away ${unplace()} of Sam's spawners.`);
        if (args[0] === 'points') {
          const points = Number(args.at(-1));
          const map = Number(args.at(-2));
          const key = args.slice(1, -2).join(' ').toLowerCase();
          const said = setPoints(key, map, points);
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        for (const map of facets())
          by.tell(
            `${engine.mapName(map)}: ${COLLECTIONS.map((def) => {
              const state = stateOf(def.key, map);
              return `${def.key} ${state.points.toLocaleString('en-US')} (tier ${state.tier})`;
            }).join('; ')}.`,
          );
      },
    });

    provide('collections', {
      open,
      donatePet,
      pointsOf: (key: string, map: number) => {
        const state = stateOf(key, map);
        return { points: state.points, tier: state.tier };
      },
      setPoints,
      playerPoints,
      decayDue,
      tooltip,
      beingTooltip,
      menu,
      grantTitle,
      status,
      describe,
      // The rest of the game's, and the panel's.
      boxMade,
      donate: (who: Being, keeper: Being | Thing, index: number, amount: number) => {
        const def = collectionOf(keeper);
        const at = where(keeper);
        const donation = def?.donations[index];
        return def && at && donation
          ? donate(who, { def, map: at.map, at }, donation, amount)
          : false;
      },
      addPlayerPoints,
      selectTitle,
      place,
      unplace,
      staffPoints: (
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { collection: string; points: number },
      ) => staffPoints(characterOf(serial, name, saved, save), change.collection, change.points),
      staffTitle: (
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { title?: number | null; remove?: boolean; show?: boolean },
      ) => staffTitle(characterOf(serial, name, saved, save), change),
    } satisfies Collections & Record<string, unknown>);
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's Community Collections: the Vesper Museum, the Moonglow Zoo and the Britain Library's twelve sections; donations, tiers and what stands at each, rewards and titles, and their daily loss of points.",
  },
);
