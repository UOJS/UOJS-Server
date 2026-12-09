import {
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { DEED_GRAPHIC } from '../../economy/commodity-deed.ts';
import {
  ADEPT_SPOT,
  BOSS_DROPS,
  BOSS_DROP_CHANCE,
  CLEANSER_SPOT,
  COOPERATIVE_SPOT,
  FELLOWSHIP_REWARDS,
  FORSAKEN_FOES_SEASON,
  SAND_DEED,
  SAND_PER_ACCOUNT,
  SAND_PILE,
  SAND_PILES,
  SAND_PRICE,
  SOULBOUND_KINDS,
  SOULBOUND_LINE,
  SOUL_MOST,
  TINCTURE_BONUS,
  TINCTURE_MS,
  silverFor,
  soulOf,
  tierOf,
  type FellowshipReward,
} from './_data.ts';
import { payFromBank } from '../../economy/_bank.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import {
  eventSeason,
  seasonOf,
  seasonSettings,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';
import { SLAYER_GROUPS } from '../../items/_slayers.ts';
import {
  Sheet,
  button,
  confirmDialog,
  dataTable,
  item,
  live,
  previews,
  row,
  text,
  window,
  windowKind,
  type Node,
} from '../../_ui/index.ts';

/**
 * Forsaken Foes, from Endless Journey: Publish 106 (worldwide 17 September
 * 2019), "Halloween – Treasures of the Sea". A seasonal event, off by
 * default; on, or in season from 17 September for 189 days (to Publish 108,
 * whose notes close "the fellowship shop", 24 March 2020). Staff may change
 * both.
 *
 * Whether the Soulbound outlived Publish 108: they did not, as a standing
 * thing. Soulbound souls were only ever worth the Fellowship's silver, and
 * Publish 108 shut the shop that spends it ("The fellowship shop will be
 * closing and the mini-quest in Blackthorn's dungeon will be removed"); the
 * reference server that keeps the most of it ties the Soulbound to the
 * event's running, off by default. So here they are the event's: Soulbound
 * while it runs, and plain creatures when it does not.
 *
 * While it runs:
 *
 * - **The Soulbound**: "All Rising Tide creatures, including Corgul, Scalis,
 *   and Charybdis": the pirate and merchant ships' captains and crews,
 *   Osiredon, Charybdis and Corgul whenever they stand, and a plunder
 *   beacon's spawn and gunners and the untameable guardians of a treasure
 *   chest as they come ("tameable creatures that appear with them are not
 *   soulbound"). Each says "Soulbound" in orange on its tooltip (1159188).
 * - **The ethereal soulbinder**: a Soulbound creature killed by a player (or
 *   their pet) gives its soul to a soulbinder at the top of the killer's
 *   pack ("must be in the top level of your backpack to function"): the one
 *   with room for all of it that is fullest, or else the emptiest, the rest
 *   lost (1159187). A soul is a twentieth of the creature's most hits, in
 *   points of a hundred: a pirate crewman fills one, a merchant's sailor a
 *   sixth or so. Its tier (Grand from 1%, Exalted 25%, Legendary 50%,
 *   Mythical 90%) is its tooltip and its colour.
 * - **The Fellowship** at the Fellowship Hall in East Britain, on Trammel and
 *   Felucca: the Ethereal Soulcleanser takes a filled soulbinder dropped on
 *   it (1159170 for any other) and pays a hundred Fellowship Silver to the
 *   point (1159189); the Fellowship Adept's shop (1159183) sells the
 *   Tincture of Silver, the Pumpkin Cannon, the Pumpkin Rowboat, Admiral
 *   Jack's Pumpkin Spice Ale, the Jack o' Lantern Helm, the Exploding Jack o'
 *   Lantern, the Ensign, Commander and Captain titles and the six named
 *   tailoring recipes, at the uo.com page's prices. A player's silver is
 *   kept through the year (`fellowshipSilver`), for the next time it runs.
 * - **The Tincture of Silver**: put on a weapon, spellbook or instrument for
 *   an hour, it strikes Soulbound creatures 200% harder as a slayer would
 *   (a bard's instrument plays them as a slayer's does), and as a silver
 *   slayer's bearer its bearer is answered twice as hard by the reponds
 *   ("Repond Vulnerability").
 *
 * From Endless Journey, whether or not it runs (Publish 106's, never
 * reverted):
 *
 * - **Ethereal sand**: Corgul showers fifty piles of 100 to 500 about where
 *   he falls ("Large quantities upon his death"), and the Mining Cooperative
 *   at the Golden Pickaxe in Minoc sells it, a commodity deed of 500 at 112
 *   gold each, to 5,000 to an account until "a new shipment arrives"
 *   (1159195), which comes whenever Corgul falls. Not to an Endless Journey
 *   account (game/social/endless-accounts.ts: "Endless Journey accounts may not purchase
 *   commodities from this vendor.  You may purchase this commodity from
 *   other adventurers.", 1159249).
 * - **The sea bosses' new drops**, a time in ten: Scalis the mace belt's or
 *   assassin's cowl's recipe (1100, 1108), Corgul the sword belt's or mage's
 *   hood's (1101, 1109), Charybdis the dagger belt's or elegant collar's
 *   (1102, 1103), the Hungry Coconut Crab Statuette, Leurocian's Mempo of
 *   Fortune or the Captain's Hearty Rum.
 *
 * Staff: "[forsakenfoes", the panel's World page and `POST
 * /api/world/forsaken-foes` (place or take away the Fellowship, give
 * silver, fill a soulbinder, give a reward). Told: forsaken-foes.soul,
 * .cleansed, .reward, .sand and .placed / .removed. Kept: who bought how much
 * ethereal sand since Corgul last fell, and where the Fellowship stands (the
 * store); each player's silver (their character).
 *
 * Not followed from the reference servers: a soulbinder's fill that adds to
 * itself (each gain doubled) and caps the gain rather than the whole; souls
 * of a thousandth of the hits (none at all under a thousand, in one); the
 * tiers counted from just above their marks, with an extra "Meager" one
 * pushing the notes' down; soulbinders sought at any depth of the pack; the
 * Treasures of Doom's undead tincture sold in place of the Fellowship's;
 * the Mining Cooperative never restocking; and the crimson belts asking five
 * cloth where the notes say four (game/crafting/crafting.ts).
 *
 * Left out, for want of a source or by Publish 108: Blackthorn's dungeon
 * closed with its mini-quest, the Fellowship Hall's dressing and its staff,
 * coin and donation box (gone with Publish 108); the shop's "timed release"
 * of its rewards (the notes give no schedule: all are on sale from the
 * first); the most Fellowship Silver one may hold (1159171 says there is one;
 * no number is known); the "orange hue" the notes give the Soulbound (the
 * reference servers colour only the tooltip's line, and no hue number is
 * known).
 */

/** What this system offers under the name "forsaken-foes". */
export interface ForsakenFoes {
  running(): boolean;
  /** Whether a creature is Soulbound now. */
  isSoulbound(who: Being): boolean;
  /** Makes a creature Soulbound as it comes, while the event runs: a beacon's spawn, a chest's guardian. */
  soulbind(creature: Creature): void;
  /** A filled soulbinder dropped on the soulcleanser: true if it took it. */
  cleanse(cleanser: Thing, given: Thing, by: Being): boolean;
  silverOf(who: Being): number;
  showShop(adept: Being, by: Being): void;
  buy(by: Being, key: string): Thing | undefined;
  showCooperative(merchant: Being, by: Being): void;
  buySand(by: Being): Thing | undefined;
  useTincture(tincture: Thing, by: Being): void;
  /** What a tincture adds to a blow or a spell at a target, in percent. */
  slayerBonus(attacker: Being, target: Being, thing: Thing | undefined): number;
  /** Whether a tinctured thing slays the target (a bard's instrument), or its bearer is answered by the attacker (a repond). */
  slays(thing: Thing | undefined, target: Being): boolean;
  answered(thing: Thing | undefined, attacker: Being): boolean;
  useTitleDeed(deed: Thing, by: Being): void;
  throwLantern(lantern: Thing, by: Being): void;
  redeemCrab(statue: Thing, by: Being): void;
  /** A ship's name for the Captain's Hearty Rum: one of the shard's, if any has one. */
  shipName(): string | undefined;
  /** Asked by game/creatures/sea-bosses.ts as a sea boss's body is filled: the new drops, and Corgul's sand. */
  bossBody(kind: string, corpse: Thing, at: { map: number; x: number; y: number; z: number }): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  place(): number;
  remove(): number;
  status(): ForsakenFoesStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  seasonalEvent(): SeasonalEvent;
}

export interface ForsakenFoesStatus {
  setting: string;
  running: boolean;
  season: { starts: string; days: number };
  fellowship: { map: number; adept: number | null; cleanser: number | null }[];
  cooperative: { map: number; merchant: number | null }[];
  sandBought: { account: string; amount: number }[];
  rewards: { key: string; cost: number }[];
}

interface Placed {
  /** The Adept's spawner and the soulcleanser, by map. */
  fellowship: { map: number; spawner: number; cleanser: number }[];
}
interface Cooperative {
  spawners: { map: number; spawner: number }[];
}

const SILVER = 'fellowshipSilver';
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
const bare = (kind: string | undefined): string => (kind ?? '').toLowerCase().replace(/\s+/g, '');
/** The reponds, whom the humanoid slayer slays: those who answer a silver slayer's bearer. */
const REPONDS: ReadonlySet<string> = new Set(
  SLAYER_GROUPS.find((group) => group.group === 'humanoid')?.super.kinds ?? [],
);
/** The spellbooks of every school, by graphic. */
const SPELLBOOKS = new Set([0x0efa, 0x2252, 0x2253, 0x238c, 0x23a0, 0x2d50, 0x2d9d]);

// ---- the windows -------------------------------------------------------------------------------

const SHOP_WINDOW = windowKind(0x7f84, import.meta.url, 'the Fellowship Shop');
const BUY_WINDOW = windowKind(0x7f85, import.meta.url, 'a Fellowship reward bought');
const COOPERATIVE_WINDOW = windowKind(0x7f86, import.meta.url, 'the Mining Cooperative');
const CRAB_WINDOW = windowKind(0x7f87, import.meta.url, 'the hungry coconut crab claimed');
/** The hungry coconut crab statuette's look, for its question's preview. */
const CRAB_STATUETTE = 0xa336;

/** What the Fellowship Shop's buttons stand for: a reward to buy, or a page to turn to. */
type ShopPress = { buy: string } | { page: number };

/** What the Fellowship Shop shows: the silver they have, and the rewards with their looks and prices. */
export interface ShopView {
  silver: number;
  rewards: readonly Pick<FellowshipReward, 'key' | 'graphic' | 'hue' | 'cliloc' | 'cost'>[];
}

/** How tall a reward's row is: its picture's box. */
const ROW = 40;
/** A cell's box, centred up and down on its row. */
const middle = <T>(child: Node<T>, width?: 'grow') =>
  row<T>({ align: 'center', height: ROW, ...(width ? { width } : {}) }, child);

/** The Fellowship Adept's shop: the silver they have, and each reward with its look, its name and its price, over pages. */
function shopSheet(view: ShopView, page: number) {
  return window<ShopPress>(
    { title: { cliloc: 1159183 }, width: 460, height: 480, kind: SHOP_WINDOW, gap: 'm' }, // The Fellowship Shop
    row(
      { gap: 'm', align: 'center' },
      text({ cliloc: 1159184 }, { width: 160 }), // Your Fellowship Silver:
      text(String(view.silver), { tone: 'gold', name: 'silver' }),
    ),
    text({ cliloc: 1159185 }), // Would you like to buy something?
    dataTable<ShopView['rewards'][number], ShopPress>({
      columns: [{ width: 'fit' }, {}, { width: 'fit', align: 'end' }, { width: 'fit' }],
      rows: view.rewards,
      page,
      rowHeight: ROW,
      height: 'grow',
      pager: { turn: (to) => ({ page: to }) },
      cells: (reward) => [
        item(reward.graphic, { box: [56, ROW], ...(reward.hue ? { hue: reward.hue } : {}) }),
        middle(text({ cliloc: reward.cliloc }, { width: 'grow', lines: 2 }), 'grow'),
        middle(text(String(reward.cost), { tone: view.silver >= reward.cost ? 'body' : 'muted' })),
        middle(button<ShopPress>({ buy: reward.key }, { label: 'Buy' })),
      ],
    }),
  );
}

/** Whether to buy a reward, at its price. */
const buySheet = (cost: number) =>
  confirmDialog({
    title: 'Buy this?',
    text: `It costs ${cost} Fellowship Silver.`,
    yes: 'Buy it',
    no: 'Not now',
    kind: BUY_WINDOW,
  });

/** What the Mining Cooperative shows: the ethereal sand left to the account, of the most it may buy. */
export interface CooperativeView {
  left: number;
}

/**
 * The Mining Cooperative's ethereal sand, as the game draws it on 9270: the
 * sand and its price a piece, a commodity deed of it and its price, what is
 * left to the account, and the button that buys a deed.
 */
function cooperativeSheet(view: CooperativeView): Sheet<'buy'> {
  const cost = SAND_DEED * SAND_PRICE;
  return new Sheet<'buy'>({ width: 310, height: 330, frame: 0, kind: COOPERATIVE_WINDOW })
    .panel(0, 0, 310, 330, 9270)
    .item(20, 80, 0xa3e8)
    .cliloc(120, 73, 180, 18, 1159190, 0x43ff) // Ethereal Sand
    .cliloc(120, 100, 180, 18, 1159191, { color: 0x43ff, args: String(SAND_PRICE) }) // GP: ~1_VALUE~
    .item(20, 140, DEED_GRAPHIC)
    .cliloc(120, 143, 180, 18, 1159193, { color: 0x5ff0, args: `${SAND_DEED}\t${cost}` }) // x~1_QUANT~ GP: ~2_COST~
    .cliloc(25, 203, 275, 18, 1159192, {
      color: 0x7ff0,
      args: `${view.left}\t${SAND_PER_ACCOUNT}`,
    }) // Available For Purchase: ~1_PART~ / ~2_WHOLE~
    .cliloc(20, 243, 190, 72, 1159194, {
      color: 0x7fff,
      args: `${SAND_DEED}\t#1159190\t${cost}`,
    }) // Purchase a Commodity Deed filled with ~1_QUANT~ ~2_NAME~ for ~3_COST~ GP?
    .button(220, 260, 'buy', [0x81c, 0x81b]);
}

/** Whether to make the statuette a pet. */
const crabSheet = (statue: { graphic: number; hue?: number }) =>
  confirmDialog({
    title: 'Claim your pet?',
    text: 'The statuette will become a hungry coconut crab who serves you.',
    item: statue,
    yes: 'Claim it',
    no: 'Not now',
    kind: CRAB_WINDOW,
  });

const shopPreview = (silver: number) => ({ silver, rewards: FELLOWSHIP_REWARDS });
previews(
  'fellowship shop',
  {
    'plenty of silver': {
      draw: () => shopSheet(shopPreview(250_000), 0),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'page' in pressed
          ? 'the last page'
          : { window: 'fellowship reward', preview: 'asked' },
    },
    'the last page': {
      draw: () => shopSheet(shopPreview(1_200), 9),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'page' in pressed
          ? 'plenty of silver'
          : { window: 'fellowship reward', preview: 'asked' },
    },
    'no silver': () => shopSheet(shopPreview(0), 0),
  },
  {
    description:
      "The Fellowship Adept's shop in East Britain, while Forsaken Foes runs: its rewards for Fellowship Silver, over pages.",
    file: import.meta.url,
  },
);
previews(
  'fellowship reward',
  { asked: () => buySheet(FELLOWSHIP_REWARDS[0]?.cost ?? 0) },
  {
    description: 'A reward of the Fellowship Shop chosen: whether to buy it.',
    file: import.meta.url,
  },
);
previews(
  'mining cooperative',
  {
    'all of it left': () => cooperativeSheet({ left: SAND_PER_ACCOUNT }),
    'the last deed': () => cooperativeSheet({ left: SAND_DEED }),
  },
  {
    description:
      "The Mining Cooperative's merchant in Minoc: a commodity deed of ethereal sand, so much to an account until a new shipment.",
    file: import.meta.url,
  },
);
previews(
  'hungry coconut crab',
  { asked: () => crabSheet({ graphic: CRAB_STATUETTE }) },
  {
    description: 'The hungry coconut crab statuette double-clicked: whether to make it a pet.',
    file: import.meta.url,
  },
);

export default system(
  'forsaken-foes',
  ({ engine, shard, store, settings, provide, use, every, after, onDeath, onSpawn, command }) => {
    const mine = settings({
      ...seasonSettings(
        'Forsaken Foes',
        "Whether Forsaken Foes runs (Endless Journey's Publish 106): Rising Tide's creatures and treasure guardians are Soulbound, their souls caught in ethereal soulbinders and cleansed by the Fellowship in East Britain for silver to spend at its shop.",
        FORSAKEN_FOES_SEASON,
      ),
    });
    // The time of its own timers, in milliseconds: the world's, as the game's clock runs on from the moment the
    // scripts were read. Its season is the scheduler's (eventSeason), by the world's clock in the shard's time zone.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const ej = (): boolean => engine.era.atLeast('ej');
    const season = () => seasonOf(mine, FORSAKEN_FOES_SEASON);
    const { running } = eventSeason(engine, {
      name: 'forsaken foes',
      title: "Forsaken Foes: soulbound creatures, and the Fellowship's silver for their souls",
      mode: () => mine.running,
      season,
      allowed: ej,
      file: import.meta.url,
    });
    const emit = (type: string, data: Record<string, unknown>): void => shard.emit(type, data);
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    /** Trammel and Felucca, those the world has open. */
    const fellowshipMaps = (): number[] =>
      [1, 0].filter((id) => engine.maps().some((one) => one.id === id && one.open));

    // ---- the Soulbound -------------------------------------------------------------------------

    const isSoulbound = (who: Being): boolean =>
      running() &&
      !who.isPlayer &&
      who.masterSerial === undefined &&
      (who.data['soulbound'] === true || SOULBOUND_KINDS.has(bare(who.kind)));

    function soulbind(creature: Creature): void {
      if (!running() || creature.isPlayer) return;
      creature.data['soulbound'] = true;
    }

    // A plunder beacon's spawn and gunners come Soulbound while the event runs.
    onSpawn((creature) => {
      if (running() && creature.data['plunderbeacon'] !== undefined) soulbind(creature);
    });

    // ---- the soulbinder -------------------------------------------------------------------------

    const soulIn = (binder: Thing): number => Number(binder.data['soul'] ?? 0);
    function setSoul(binder: Thing, points: number): void {
      const soul = Math.max(0, Math.min(SOUL_MOST, points));
      binder.set('soul', soul > 0 ? soul : undefined);
      binder.setHue(tierOf(soul)?.hue ?? 0);
    }

    /** The soulbinders at the top of someone's pack. */
    const bindersOf = (who: Being): Thing[] =>
      (who.pack?.contents() ?? []).filter((one) => one.kind === 'ethereal soulbinder');

    /** A soul given to the killer's soulbinders: the fullest with room for all of it, or else the emptiest. */
    function capture(who: Being, soul: number, from: Being): void {
      const binders = bindersOf(who).filter((one) => soulIn(one) < SOUL_MOST);
      if (binders.length === 0 || soul <= 0) return;
      const room = (one: Thing): number => SOUL_MOST - soulIn(one);
      const whole = binders
        .filter((one) => room(one) >= soul)
        .sort((a, b) => soulIn(b) - soulIn(a))[0];
      const binder = whole ?? binders.sort((a, b) => soulIn(a) - soulIn(b))[0]!;
      const taken = Math.min(soul, room(binder));
      setSoul(binder, soulIn(binder) + taken);
      if (taken < soul) who.tellCliloc(1159187); // You had no soulbinder with enough capacity to hold the soul, so some of it was lost.
      emit('soul', {
        ...engine.describe(who),
        binder: binder.serial,
        from: bare(from.kind),
        soul: Math.round(taken * 100) / 100,
        held: Math.round(soulIn(binder) * 100) / 100,
      });
    }

    onDeath((victim, killer) => {
      if (victim.isPlayer || !isSoulbound(victim) || !killer) return;
      // A pet's kill is its master's.
      const who =
        !killer.isPlayer && killer.masterSerial !== undefined
          ? shard.being(killer.masterSerial)
          : killer;
      if (!who?.isPlayer) return;
      capture(who, soulOf(victim.hitsMax), victim);
    });

    // ---- the Fellowship --------------------------------------------------------------------------

    const silverOf = (who: Being): number => Math.max(0, Number(who.saved[SILVER] ?? 0));
    const setSilver = (who: Being, silver: number): void =>
      who.save(SILVER, Math.max(0, Math.floor(silver)) || undefined);

    function cleanse(_cleanser: Thing, given: Thing, by: Being): boolean {
      if (!by.isPlayer) return false;
      if (given.kind !== 'ethereal soulbinder' || soulIn(given) <= 0) {
        by.tellCliloc(1159170); // The machine only accepts filled ethereal soulbinders.
        return false;
      }
      const silver = silverFor(soulIn(given));
      setSilver(by, silverOf(by) + silver);
      given.remove();
      by.effect(0x373a, { speed: 10, duration: 15 });
      by.sound(0x1f2);
      by.tellCliloc(1159189, undefined, { args: String(silver) }); // The soul has been cleansed and you have been awarded ~1_SILVER~ Fellowship Silver for your efforts!
      emit('cleansed', { ...engine.describe(by), silver, total: silverOf(by) });
      return true;
    }

    function make(into: Thing, reward: FellowshipReward): Thing | undefined {
      if (!into.fits(reward.graphic, 1)) return undefined;
      const made = into.add(reward.kind, 1, { apart: true });
      if (!made) return undefined;
      if (reward.recipe !== undefined) made.set('recipe', reward.recipe);
      if (reward.title !== undefined) made.set('title', reward.title);
      if (reward.kind === 'jack o lantern helm') {
        // "An equippable helm that also works as a light source", lasting as an artifact.
        made.set('hits', 255);
        made.set('maxHits', 255);
        made.set('artifact', true);
      }
      return made;
    }

    function buy(by: Being, key: string): Thing | undefined {
      const reward = FELLOWSHIP_REWARDS.find((one) => one.key === key);
      if (!reward || !by.isPlayer) return undefined;
      const silver = silverOf(by);
      if (silver < reward.cost) return void by.tellCliloc(1159186); // You don't have enough Fellowship Silver for that!
      const made = by.pack ? make(by.pack, reward) : undefined;
      if (!made) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      setSilver(by, silver - reward.cost);
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      by.sound(0x5a7);
      emit('reward', { ...engine.describe(by), reward: key, cost: reward.cost });
      return made;
    }

    /** The shop, while the event runs, to one by the adept: drawn again at each page, and a reward chosen asked before it is bought. */
    function showShop(adept: Being, by: Being): void {
      const near = (most: number): boolean =>
        running() && by.isPlayer && !by.dead && !adept.gone && by.distanceTo(adept) <= most;
      if (!near(5)) return;
      live<number, ShopPress>(by, {
        state: 0,
        draw: (page) =>
          near(7)
            ? shopSheet({ silver: silverOf(by), rewards: FELLOWSHIP_REWARDS }, page)
            : undefined,
        answer: ({ pressed }) => {
          if ('page' in pressed) return pressed.page;
          const reward = FELLOWSHIP_REWARDS.find((one) => one.key === pressed.buy);
          if (!reward) return undefined;
          buySheet(reward.cost).showThen(by, (answer) => {
            if (answer?.pressed === true && !adept.gone && by.distanceTo(adept) <= 7 && running())
              buy(by, reward.key);
          });
          return undefined;
        },
      });
    }

    // ---- the Mining Cooperative ------------------------------------------------------------------

    const boughtOf = (account: string): number =>
      store.get<Record<string, number>>('sandBought')?.[account] ?? 0;
    function addBought(account: string, amount: number): void {
      const all = { ...(store.get<Record<string, number>>('sandBought') ?? {}) };
      all[account] = (all[account] ?? 0) + amount;
      store.set('sandBought', all);
    }
    const accountOf = (who: Being): string => who.account ?? `#${who.serial}`;
    const sandLeft = (who: Being): number =>
      Math.max(0, SAND_PER_ACCOUNT - boughtOf(accountOf(who)));

    function buySand(by: Being): Thing | undefined {
      if (!ej() || !by.isPlayer) return undefined;
      if (use<EndlessAccounts>('endless-accounts')?.isEndless(by) === true) {
        by.tellCliloc(1159249); // Endless Journey accounts may not purchase commodities from this vendor.  You may purchase this commodity from other adventurers.
        return undefined;
      }
      if (sandLeft(by) < SAND_DEED) {
        by.tellCliloc(1159195); // Begging thy pardon, but your family has purchased the maximum amount of that commodity.  I cannot sell you more until a new shipment arrives!
        return undefined;
      }
      const cost = SAND_DEED * SAND_PRICE;
      if (!by.pack?.fits(DEED_GRAPHIC, 1)) return void by.tellCliloc(500720); // You don't have enough room in your backpack!
      const paid = by.gold >= cost ? by.pay(cost) : payFromBank(by, cost);
      if (!paid) return void by.tellCliloc(500192); // Begging thy pardon, but thou canst not afford that.
      const deed = by.pack.add('commodity deed', 1, { apart: true });
      if (!deed) return undefined;
      deed.set('commodity', { graphic: 0xa3e8, hue: 0, amount: SAND_DEED, label: 1159168 });
      deed.setHue(0x592);
      addBought(accountOf(by), SAND_DEED);
      emit('sand', { ...engine.describe(by), amount: SAND_DEED, cost });
      return deed;
    }
    function showCooperative(merchant: Being, by: Being): void {
      if (!ej() || !by.isPlayer || by.dead || by.distanceTo(merchant) > 5) return;
      cooperativeSheet({ left: sandLeft(by) }).showThen(by, (answer) => {
        if (answer?.pressed !== 'buy' || merchant.gone || by.distanceTo(merchant) > 7) return;
        if (buySand(by)) showCooperative(merchant, by);
      });
    }

    // ---- the Tincture of Silver ------------------------------------------------------------------

    /** Whether a tincture is on a thing still: the moment it fades is written on the thing by the world's time, since the thing outlasts the server's stopping and the game's clock does not. */
    const tinctured = (thing: Thing | undefined): boolean =>
      thing !== undefined && Number(thing.data['soulTincture'] ?? 0) > clock();
    const tincturable = (thing: Thing): boolean =>
      thing.arms?.weapon !== undefined ||
      SPELLBOOKS.has(thing.graphic) ||
      use<{ isInstrument(thing: Thing): boolean }>('barding')?.isInstrument(thing) === true;

    function useTincture(tincture: Thing, by: Being): void {
      if (!inPack(tincture, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(1155613); // Target the weapon, spellbook, or instrument you wish to apply this to...
      by.pickThen(
        (picked) => {
          const target = picked?.thing;
          if (!tincture.exists || !inPack(tincture, by)) return;
          if (!target || !tincturable(target)) return void by.tellCliloc(1155615); // You cannot apply Tincture of Silver to this item.
          if (tinctured(target)) return void by.tellCliloc(1155614); // This item is already treated with Tincture of Silver!
          target.set('soulTincture', clock() + TINCTURE_MS);
          tincture.consume(1);
          by.tellCliloc(1155616); // You carefully apply Tincture of Silver to the item.  The effects will fade in one hour.
        },
        undefined,
        { ground: false },
      );
    }

    /** The hands' weapon, else a spellbook in hand: what a tincture is on. */
    const heldBy = (who: Being): Thing[] => [
      ...(who.weapon.thing ? [who.weapon.thing] : []),
      ...who.inHands.filter((one) => SPELLBOOKS.has(one.graphic)),
    ];

    function slays(thing: Thing | undefined, target: Being): boolean {
      return tinctured(thing) && !target.isPlayer && isSoulbound(target);
    }
    function answered(thing: Thing | undefined, attacker: Being): boolean {
      return tinctured(thing) && !attacker.isPlayer && ej() && REPONDS.has(bare(attacker.kind));
    }
    function slayerBonus(attacker: Being, target: Being, thing: Thing | undefined): number {
      let bonus = 0;
      if (slays(thing, target)) bonus += TINCTURE_BONUS;
      // "Repond Vulnerability": a silver slayer's bearer is struck twice as hard by the reponds.
      if (heldBy(target).some((one) => answered(one, attacker))) bonus += 100;
      return bonus;
    }

    // ---- the rewards' uses -------------------------------------------------------------------------

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const title = Number(deed.data['title'] ?? 0);
      if (!title) return;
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

    function throwLantern(lantern: Thing, by: Being): void {
      if (!inPack(lantern, by)) return void by.tellCliloc(1042010); // You must have the object in your backpack to use it.
      if (by.worn().some(({ layer }) => layer === 25)) return void by.tellCliloc(1061130); // You can't do that while riding a mount.
      by.tellCliloc(1113280); // Which target do you wish to throw this at?
      by.pickThen((picked) => {
        const target = picked?.being;
        if (!target?.isPlayer || !lantern.exists) return;
        if (target.is(by)) return void by.tellCliloc(501588); // Verbal taunts might be more effective!
        if (by.distanceTo(target) > 10) return void by.tellCliloc(500446); // That is too far away.
        engine.fly(by, target, 0xa407, 7, 0);
        by.tellCliloc(1159219); // You hit your target!
        target.tellCliloc(1159218); // You have just been hit by a Jack o' Lantern!!!
        target.sound(519);
      });
    }

    interface Pets {
      adopt(creature: Creature, master: Being): void;
      handsFull(master: Being): number;
      slotsOf(creature: Being): number;
      hands: number;
    }
    function redeemCrab(statue: Thing, by: Being): void {
      if (!inPack(statue, by)) return void by.tellCliloc(1010095); // This must be on your person to use.
      crabSheet({ graphic: statue.graphic, hue: statue.hue }).showThen(by, (answer) => {
        if (answer?.pressed !== true || !statue.exists || !inPack(statue, by) || by.dead) return;
        const pets = use<Pets>('pets');
        const made = engine.makeCreature(
          'hungrycoconutcrab',
          { map: by.map, x: by.x, y: by.y, z: by.z },
          0,
        );
        if (!pets || !made) return;
        if (pets.handsFull(by) + pets.slotsOf(made) > pets.hands) {
          engine.remove(made);
          return by.tellCliloc(1049607); // You have too many followers to control that creature.
        }
        made.setHue(2713);
        pets.adopt(made, by);
        if (made.masterSerial !== by.serial) return engine.remove(made);
        statue.remove();
        emit('crab', { ...engine.describe(by), pet: made.serial });
      });
    }

    function shipName(): string | undefined {
      const ships =
        (
          use<{ status(): unknown }>('boats')?.status() as
            { ships?: { name?: string | null }[] } | undefined
        )?.ships ?? [];
      const names = ships.flatMap((one) => (one.name ? [one.name] : []));
      return names.length > 0 ? pick(names) : undefined;
    }

    // ---- the sea bosses -----------------------------------------------------------------------------

    function bossBody(
      kind: string,
      corpse: Thing,
      at: { map: number; x: number; y: number; z: number },
    ): void {
      if (!ej()) return;
      const drops = BOSS_DROPS[kind];
      if (drops && Math.random() < BOSS_DROP_CHANCE) {
        const drop = pick(drops);
        if (typeof drop === 'number')
          corpse.add('recipe scroll', 1, { apart: true })?.set('recipe', drop);
        else corpse.add(drop, 1, { apart: true });
      }
      if (kind !== 'corgulthesoulbinder') return;
      // His sand, about where he fell; and the Mining Cooperative's new shipment.
      for (let i = 0; i < SAND_PILES; i++) {
        const range = Math.floor(SAND_PILES / 8);
        const x = at.x + between(-range, range);
        const y = at.y + between(-range, range);
        const z = engine.standableZ({ map: at.map, x, y, z: at.z }) ?? at.z;
        shard.create(
          'ethereal sand',
          { map: at.map, x, y, z },
          between(SAND_PILE[0], SAND_PILE[1]),
        );
      }
      store.delete('sandBought');
      emit('shipment', { map: at.map, x: at.x, y: at.y });
    }

    // ---- placing the Fellowship and the Cooperative -----------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    // Only the creatures of that kind are looked at, not everyone in the world.
    const peopleOf = (kind: string): Being[] =>
      engine
        .creaturesOfKind((one) => bare(one) === bare(kind))
        .filter((who) => !who.isPlayer && !who.dead);

    const standAt = (map: number, spot: { x: number; y: number; z: number }) => ({
      map,
      x: spot.x,
      y: spot.y,
      z: engine.standableZ({ map, ...spot }) ?? spot.z,
    });

    function place(): number {
      if (placed() || !running()) return 0;
      const fellowship = fellowshipMaps().flatMap((map) => {
        const adeptAt = standAt(map, ADEPT_SPOT);
        const spawner = engine.addSpawner({
          kind: 'fellowship adept',
          count: 1,
          ...adeptAt,
          range: 0,
          respawnSeconds: 60,
        }).id;
        const cleanser = shard.create('ethereal soulcleanser', standAt(map, CLEANSER_SPOT));
        if (!cleanser) {
          engine.removeSpawner(spawner);
          return [];
        }
        cleanser.setFixed(true);
        return [{ map, spawner, cleanser: cleanser.serial }];
      });
      store.set('placed', { fellowship } satisfies Placed);
      emit('placed', { maps: fellowship.map((one) => one.map) });
      return fellowship.length * 2;
    }

    function remove(): number {
      let taken = 0;
      for (const one of placed()?.fellowship ?? []) {
        if (engine.removeSpawner(one.spawner)) taken++;
        const cleanser = shard.thing(one.cleanser);
        if (cleanser?.exists) {
          cleanser.remove();
          taken++;
        }
      }
      for (const adept of peopleOf('fellowship adept')) {
        engine.remove(adept);
        taken++;
      }
      const was = placed();
      store.delete('placed');
      if (was) emit('removed', { taken });
      return taken;
    }

    function placeCooperative(): void {
      if (!ej() || store.get<Cooperative>('cooperative')) return;
      const spawners = fellowshipMaps().map((map) => ({
        map,
        spawner: engine.addSpawner({
          kind: 'mining cooperative merchant',
          count: 1,
          ...standAt(map, COOPERATIVE_SPOT),
          range: 0,
          respawnSeconds: 60,
        }).id,
      }));
      store.set('cooperative', { spawners } satisfies Cooperative);
    }

    /** The Fellowship comes and goes with the event's running. */
    function tick(): void {
      if (running() && !placed()) place();
      else if (!running() && placed()) remove();
      placeCooperative();
    }
    every(60, tick);
    after(1, tick);

    // ---- menus and tooltips ---------------------------------------------------------------------------

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!viewer.isPlayer || viewer.dead) return [];
      const kind = bare(target.kind);
      if (kind === 'fellowshipadept' && running())
        return [{ cliloc: 1159181, range: 2, run: () => showShop(target, viewer) }]; // Browse the Fellowship Shop
      return [];
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      if (isSoulbound(who)) return [{ cliloc: SOULBOUND_LINE }];
      if (ej() && bare(who.kind) === 'fellowshipadept') return [{ cliloc: 1159182 }]; // Fellowship Shop
      return [];
    }

    // ---- how it stands, and staff -----------------------------------------------------------------

    function status(): ForsakenFoesStatus {
      const s = season();
      const bought = store.get<Record<string, number>>('sandBought') ?? {};
      const adepts = peopleOf('fellowship adept');
      const merchants = peopleOf('mining cooperative merchant');
      return {
        setting: mine.running,
        running: running(),
        season: {
          starts: `${String(s.from[0]).padStart(2, '0')}-${String(s.from[1]).padStart(2, '0')}`,
          days: s.days,
        },
        fellowship: (placed()?.fellowship ?? []).map((one) => ({
          map: one.map,
          adept: adepts.find((who) => who.map === one.map)?.serial ?? null,
          cleanser: shard.thing(one.cleanser)?.exists ? one.cleanser : null,
        })),
        cooperative: (store.get<Cooperative>('cooperative')?.spawners ?? []).map((one) => ({
          map: one.map,
          merchant: merchants.find((who) => who.map === one.map)?.serial ?? null,
        })),
        sandBought: Object.entries(bought).map(([account, amount]) => ({ account, amount })),
        rewards: FELLOWSHIP_REWARDS.map((one) => ({ key: one.key, cost: one.cost })),
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!ej()) return { error: 'Forsaken Foes is from Endless Journey on.' };
      const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
      if (action === 'place') {
        if (!running()) return { error: 'Forsaken Foes is not running: turn it on first.' };
        if (placed()) return 'The Fellowship stands already.';
        return `Placed the Fellowship: ${place()} things.`;
      }
      if (action === 'remove') return `Took away the Fellowship: ${remove()} things.`;
      if (action === 'restock') {
        store.delete('sandBought');
        return 'The Mining Cooperative has a new shipment.';
      }
      if (!who?.isPlayer) return { error: 'There is no such player in the game.' };
      if (action === 'silver') {
        const amount = Math.trunc(Number(body['amount'] ?? 0));
        setSilver(who, silverOf(who) + amount);
        return `${who.name} has ${silverOf(who)} Fellowship Silver.`;
      }
      if (action === 'soul') {
        const binder = bindersOf(who).find((one) => soulIn(one) < SOUL_MOST);
        if (!binder)
          return { error: `${who.name} has no soulbinder with room at the top of the pack.` };
        const points = Math.max(0, Math.min(SOUL_MOST, Number(body['points'] ?? SOUL_MOST)));
        setSoul(binder, soulIn(binder) + points);
        return `${who.name}'s soulbinder holds ${Math.round(soulIn(binder))} of ${SOUL_MOST}.`;
      }
      if (action === 'reward') {
        const key = typeof body['key'] === 'string' ? body['key'] : '';
        const reward = FELLOWSHIP_REWARDS.find((one) => one.key === key);
        if (!reward) return { error: `There is no reward ${key}.` };
        const made = who.pack ? make(who.pack, reward) : undefined;
        if (!made) return { error: `${who.name} has no room for it.` };
        emit('reward', { ...engine.describe(who), reward: key, cost: 0 });
        return `Gave ${who.name} ${made.name}.`;
      }
      return { error: 'Say the action: place, remove, restock, silver, soul or reward.' };
    }

    const seasonalEvent = (): SeasonalEvent => ({
      key: 'forsaken-foes',
      name: 'Forsaken Foes',
      since: 'ej',
      publish: 'Publish 106',
      mode: mine.running as SeasonalEvent['mode'],
      running: running(),
      season: season(),
      setting: { script: 'system:forsaken-foes', name: 'running' },
      about:
        "Rising Tide's creatures and treasure guardians are Soulbound; ethereal soulbinders catch their souls, which the Fellowship in East Britain cleanses for silver to spend at its shop.",
    });

    command('forsakenfoes', {
      access: 'gm',
      usage: 'forsakenfoes',
      help: 'says how Forsaken Foes stands: its setting, whether it runs, and where the Fellowship stands',
      run(by) {
        const s = status();
        by.tell(
          `Forsaken Foes is ${s.setting} (${s.running ? 'running' : 'not running'}); its season ${s.season.starts} for ${s.season.days} days; the Fellowship ${s.fellowship.length > 0 ? `stands on ${s.fellowship.length} map(s)` : 'is not placed'}.`,
        );
      },
    });

    provide('forsaken-foes', {
      running,
      isSoulbound,
      soulbind,
      cleanse,
      silverOf,
      showShop,
      buy,
      showCooperative,
      buySand,
      useTincture,
      slayerBonus,
      slays,
      answered,
      useTitleDeed,
      throwLantern,
      redeemCrab,
      shipName,
      bossBody,
      menu,
      beingTooltip,
      place,
      remove,
      status,
      staff,
      seasonalEvent,
    } satisfies ForsakenFoes);
  },
  {
    about:
      "Endless Journey's Forsaken Foes (Publish 106): a seasonal event in which Rising Tide's creatures and treasure guardians are Soulbound, their souls caught in ethereal soulbinders and cleansed by the Fellowship for silver, spent at its shop on the Halloween 2019 rewards and the named tailoring recipes; and, from the era, Corgul's ethereal sand, the Mining Cooperative and the sea bosses' new drops.",
    since: 'ej',
  },
);
