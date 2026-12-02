import { client, system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { GATES } from '../world/public-moongates.ts';
import { noticeSheet, previews, windowKind } from '../_ui/index.ts';

/**
 * Endless Journey's free accounts (Publish 99, 5 April 2018): "Endless
 * Journey accounts", as the client calls them, which in the live game were
 * "New accounts or 120 days after a veteran account becomes inactive", and
 * played beside the paying veterans' on the same shards.
 *
 * Here there is no subscription, so whether an account is one is the
 * shard's to say, account by account:
 *
 * - Every account is full unless the shard's owner says otherwise: the
 *   setting `newAccounts` makes every account new to this shard an Endless
 *   Journey one (for a shard that wants a free tier, or a trial), and staff
 *   set any account's kind in the panel, the staff tool or the API
 *   (`POST /api/accounts/kind`).
 * - The lapse, as the live game's, is a setting and off by default:
 *   `lapseDays` makes a full account idle so many days (no character of it
 *   in the game on this shard) an Endless Journey one.
 * - The kind is kept with the shard's accounts, as their account gold is:
 *   each shard sharing its accounts through a login service has its own
 *   kind for each, as each shard's owner chooses whether to have a free
 *   tier at all.
 * - The limits are Publish 99's and the later publishes', and a world heeds
 *   them only from Endless Journey on: before it an account's kind is kept
 *   but does nothing. Staff are never held to them, whatever their
 *   account's kind.
 *
 * This system keeps the kind and says who is held (`isEndless`); each limit
 * is the system's whose thing it limits, each asking here:
 *
 * - Publish 99: game/housing/houses.ts (no placing, co-owning or being traded a house,
 *   "Public Houses Only", a friend only for a wall safe, no locking down or
 *   securing, and no containers or piles of a house), game/economy/player-vendors.ts (no
 *   vendor placed or rented), game/housing/auction-safe.ts (no auction safe of a house's),
 *   game/world/logout.ts ("Inns & Taverns Only"), game/features/veteran-rewards/index.ts and
 *   game/features/holiday-gifts/index.ts (none), guilds-se.ts (no guild founded), game/crafting/gathering.ts
 *   (plain ore and wood, no sand or stone), game/features/vice-vs-virtue/index.ts (no occupation points),
 *   virtues.ts (no Justice), game/features/champion-spawns/index.ts (nothing of a spawn),
 *   game/features/city-loyalty/index.ts (no elections), game/features/bulk-orders/index.ts (no bribe, a deed a day)
 *   and game/creatures/mounts.ts (no pack animal ridden with things in its pack).
 * - Publish 107: game/features/city-loyalty/city-trades.ts (no trade orders). Publish 108:
 *   game/housing/house-collapse.ts (no barrels broken). Publish 110: game/economy/vendor-search.ts (no
 *   name, a minute between searches) and chat.ts (Help only).
 * - Endless Journey's own: game/features/account-vaults/index.ts (the bank box's click to move,
 *   theirs alone) and game/features/forsaken-foes/index.ts (no ethereal sand bought).
 *
 * Here are those that are the account's own:
 *
 * - Character creation: "All shards, limited to 2 characters on new Endless
 *   Journey accounts" ("Endless Journey accounts may only create up to two
 *   characters per server.", 1158412): the character list offers two slots,
 *   or as many as the account's characters already take up (an account
 *   that lapses keeps every character it had), and no more are made.
 * - The bank box holds 20 things (the notes' 28 is with the store's storage
 *   expansions, which this server does not sell). One over the limit (as a
 *   lapsed account's may be) is looked into, but nothing is taken out of it
 *   ("Endless Journey accounts can't move that because it is within a bank
 *   box.", 1158335); the account vault's Vault Manager moves things out of
 *   it with a click (game/features/account-vaults/index.ts, offered to Endless Journey accounts
 *   only, 1158007).
 * - No Bag of Sending or Chest of Sending, no commodity deeds ("This item
 *   cannot be used by an Endless Journey account.", 1158331), and no EM event
 *   items, nor attacking EM event creatures. What is an event moderator's is
 *   staff's to say here: "[emevent" marks a creature or a thing as an
 *   event's, or no longer.
 * - Publish 100: one who comes into the game riding a pack animal with
 *   things in its pack is warned in a window ("Your mount currently contains
 *   items and you will no longer be able to remount it if dismounted as an
 *   Endless Journey player.", 1158432; game/creatures/mounts.ts refuses the remounting).
 * - Publish 109: "Endless Journey players that have been dead for over 30
 *   minutes in-game will be teleported to safe locations based on the facet"
 *   ("You have been transported to a safe location in which you can
 *   resurrect as an Endless Journey player.", 1159484). The notes name no
 *   place: here it is beside the facet's nearest public moongate of a town
 *   (Ilshenar's shrines' on Ilshenar), where healers are at hand. Its other
 *   line, no more Mininova wands in the bank, takes nothing here: no one is
 *   given them.
 *
 * Left out: the store's purchases that lifted the limits (the High Seas and
 * Time of Legends booster packs, storage expansions, the Token of
 * Continuing Adventure), as this server sells nothing; the copy and
 * transfer of characters and the promo codes, which this server has none
 * of; mailboxes, which this server has none of; and the 50 things "Endless
 * Journey accounts may only remove up to" from their bank boxes (1158147),
 * the client's words with no note to say what they counted.
 *
 * Offered as "endless-accounts". Its event: `account.ghost.moved`; the kind
 * changing is the server's `account.changed` (what: kind).
 */

/** The most characters an Endless Journey account may have made on the shard. */
export const ENDLESS_CHARACTERS = 2;
/** The most things an Endless Journey account's bank box holds. */
export const ENDLESS_BANK_ITEMS = 20;
/** Publish 109: how long an Endless Journey account's player lies dead, in the game's seconds, before being taken somewhere safe. */
export const ENDLESS_GHOST_SECONDS = 30 * 60;
/** What an Endless Journey account may not use (Publish 99). */
const NOT_THEIRS: ReadonlySet<string> = new Set([
  'bag of sending',
  'chest of sending',
  'commodity deed',
]);
const DAY = 24 * 60 * 60 * 1000;

/** What the system offers. */
export interface EndlessAccounts {
  /**
   * Whether someone is held to the free account's limits: a player of an
   * Endless Journey account (or the account itself, by name), in a world of
   * Endless Journey or later, who is not staff. A creature answers for its
   * master.
   */
  isEndless(who: Being | string | undefined): boolean;
  /** If someone is held, tells them so (the client's words by number, or "Endless Journey accounts cannot use this feature.") and is true. */
  refuse(who: Being | undefined, cliloc?: number): boolean;
  /** The most characters an account may have made here, where it is held; nothing where it is not. */
  characterSlots(account: string): number | undefined;
  /** The most things a player's bank box holds, where they are held; nothing where they are not. */
  bankItems(owner: Being): number | undefined;
  /** How many things a bank box holds, however deep. */
  bankCount(bank: Thing): number;
  /** Makes each full account idle longer than the setting's days an Endless Journey one. The accounts it made so. */
  lapse(now?: number): string[];
  /** Whether a creature or a thing is an EM event's (marked by staff). */
  isEventOnly(what: Being | Thing): boolean;
  /** Marks a creature or a thing as an EM event's, or no longer. */
  markEvent(what: Being | Thing, event: boolean): void;
  /** Takes each Endless Journey account's player dead long enough somewhere safe. Those taken, by serial. */
  rescueGhosts(): number[];
  /** For the API and the panel. */
  status(): EndlessStatus;
}

/** What the API and the panel are told. */
export interface EndlessStatus {
  /** Whether the world heeds the limits: Endless Journey or later. */
  heeded: boolean;
  /** What new accounts are: full or endless. */
  newAccounts: string;
  /** The days idle before a full account lapses; 0 never. */
  lapseDays: number;
  characters: number;
  bankItems: number;
  ghostMinutes: number;
  /** The Endless Journey accounts, by name. */
  endless: string[];
}

const PACKED_WINDOW = windowKind(0x6f85, import.meta.url, 'a laden mount');

/** The warning, as they come in, to one riding a pack animal with things in its pack (Publish 100). */
export const packedMountWarning = () =>
  noticeSheet({
    text: { cliloc: 1158432 }, // Your mount currently contains items and you will no longer be able to remount it if dismounted as an Endless Journey player.
    lines: 4,
    kind: PACKED_WINDOW,
    at: [200, 200],
  });

previews(
  'a laden mount',
  { warned: () => packedMountWarning() },
  {
    description:
      'An Endless Journey player comes in riding a pack animal with things in its pack: once off it, they may not get on again.',
    file: import.meta.url,
  },
);

export default system(
  'endless-accounts',
  ({ engine, shard, settings, provide, on, onLogin, onDeath, every, after, forbid, command }) => {
    const mine = settings({
      newAccounts: {
        label: 'What new accounts are',
        help: "Every account new to this shard is a full account, or an Endless Journey account (Publish 99's free account: two characters, a bank box of twenty things, no house, vendor or guild of its own, and the rest of its limits). The limits are heeded only from Endless Journey on; staff change any account's kind on the Accounts page.",
        type: 'choice',
        default: 'full',
        options: ['full', 'endless'],
      },
      lapseDays: {
        label: 'Days idle before a full account becomes an Endless Journey account',
        help: "The live game's lapse: a veteran's account became an Endless Journey one 120 days after its subscription ended. Here a full account none of whose characters has been in the game on this shard for so many days becomes one; 0 never.",
        type: 'number',
        default: 0,
        min: 0,
        max: 3650,
        unit: 'days',
      },
    });

    const heeded = (): boolean => engine.era.atLeast('ej');

    function isEndless(who: Being | string | undefined): boolean {
      if (who === undefined || !heeded()) return false;
      if (typeof who === 'string') return engine.accountKind(who) === 'endless';
      if (!who.isPlayer) {
        const master = who.masterSerial !== undefined ? shard.being(who.masterSerial) : undefined;
        return master !== undefined && master.isPlayer && isEndless(master);
      }
      if (who.isStaff || who.account === undefined) return false;
      return engine.accountKind(who.account) === 'endless';
    }

    function refuse(who: Being | undefined, cliloc = 1158189): boolean {
      if (!who || !isEndless(who)) return false;
      who.tellCliloc(cliloc); // Endless Journey accounts cannot use this feature.
      return true;
    }

    const characterSlots = (account: string): number | undefined =>
      isEndless(account) ? ENDLESS_CHARACTERS : undefined;
    const bankItems = (owner: Being): number | undefined =>
      isEndless(owner) ? ENDLESS_BANK_ITEMS : undefined;

    function bankCount(bank: Thing): number {
      let count = 0;
      const walk = (container: Thing, depth: number): void => {
        for (const one of container.contents()) {
          count++;
          if (depth < 64 && one.isContainer) walk(one, depth + 1);
        }
      };
      walk(bank, 0);
      return count;
    }

    // ---- the kind of a new account, and the lapse ---------------------------------------

    on('account.created', (data) => {
      const account = String(data['account'] ?? '');
      if (!account || mine.newAccounts !== 'endless') return;
      if (engine.accountKind(account) !== 'full') return;
      if (!engine.setAccountKind(account, 'endless')) return;
      engine.announce('account.changed', {
        account,
        what: 'kind',
        kind: 'endless',
        by: 'new account',
      });
    });

    function lapse(now = Date.now()): string[] {
      const days = mine.lapseDays;
      if (days <= 0) return [];
      const playing = new Set(
        shard
          .players()
          .map((one) => one.account?.toLowerCase())
          .filter((one): one is string => one !== undefined),
      );
      const lapsed: string[] = [];
      for (const account of engine.accountNames()) {
        if (engine.accountKind(account) !== 'full' || playing.has(account.toLowerCase())) continue;
        const seen = engine.accountLastSeen(account);
        if (seen === undefined || now - seen < days * DAY) continue;
        if (!engine.setAccountKind(account, 'endless')) continue;
        lapsed.push(account);
        engine.announce('account.changed', { account, what: 'kind', kind: 'endless', by: 'lapse' });
      }
      return lapsed;
    }
    // Once an hour, and soon after the server starts.
    every(60 * 60, () => void lapse());
    after(5, () => void lapse());

    // ---- the bank box ----------------------------------------------------------------------

    // Over the limit, a bank box is looked into, but nothing taken out of it.
    forbid('lift', (by, thing) => {
      if (!isEndless(by)) return undefined;
      const bank = by.bankIfAny;
      if (!bank || thing.serial === bank.serial || !thing.isWithin(bank)) return undefined;
      if (bankCount(bank) <= ENDLESS_BANK_ITEMS) return undefined;
      by.tellCliloc(1158335); // Endless Journey accounts can't move that because it is within a bank box.
      return true;
    });

    // ---- what is not theirs: the sending, commodity deeds, and an event's ---------------------

    const isEventOnly = (what: Being | Thing): boolean => what.data['emEvent'] === true;
    function markEvent(what: Being | Thing, event: boolean): void {
      if ('set' in what) what.set('emEvent', event ? true : undefined);
      else if (event) what.data['emEvent'] = true;
      else delete what.data['emEvent'];
    }
    forbid('use', (by, thing) => {
      if (!isEndless(by)) return undefined;
      if (!NOT_THEIRS.has(thing.kind ?? '') && !isEventOnly(thing)) return undefined;
      by.tellCliloc(1158331); // This item cannot be used by an Endless Journey account.
      return ' ';
    });
    forbid('lift', (by, thing) => {
      if (!isEventOnly(thing) || !isEndless(by)) return undefined;
      by.tellCliloc(1158331); // This item cannot be used by an Endless Journey account.
      return true;
    });
    forbid('harm', (by, target) => {
      if (!isEventOnly(target) || !isEndless(by)) return undefined;
      by.tellCliloc(1158189); // Endless Journey accounts cannot use this feature.
      return ' ';
    });
    command('emevent', {
      help: "Marks a creature or a thing as an EM event's, which an Endless Journey account may neither attack nor use, or no longer.",
      access: 'gm',
      run(by) {
        by.tell("Target the creature or thing to mark as an EM event's, or to unmark.");
        by.pickThen((picked) => {
          const what = picked?.being ?? picked?.thing;
          if (!what) return;
          const now = !isEventOnly(what);
          markEvent(what, now);
          by.tell(now ? "That is now an EM event's." : "That is no longer an EM event's.");
        });
      },
    });

    // ---- Publish 109: the dead taken somewhere safe ---------------------------------------------

    /** When each Endless Journey account's player died, or came into the game dead, by the game's clock. */
    const diedAt = new Map<number, number>();
    onDeath((victim) => {
      if (victim.isPlayer && isEndless(victim)) diedAt.set(victim.serial, engine.now());
    });
    on('player.resurrected', (data) => void diedAt.delete(Number(data['serial'])));

    /** Beside the facet's nearest town moongate (or Ilshenar's shrines'), where a ghost may stand. */
    function safeSpot(who: Being): Required<Spot> | undefined {
      const gates = GATES.find((one) => one.map === who.map);
      const towns = (gates?.towns ?? []).filter(
        (town) =>
          (town.since === undefined || engine.era.atLeast(town.since)) &&
          (town.until === undefined || !engine.era.atLeast(town.until)) &&
          (town.place === undefined || town.place === engine.haven) &&
          town.name !== "Buccaneer's Den" &&
          town.name !== 'Chaos',
      );
      const nearest = towns
        .map((town) => ({ town, d: Math.hypot(town.x - who.x, town.y - who.y) }))
        .sort((a, b) => a.d - b.d)[0]?.town;
      if (!nearest) return undefined;
      // Beside the gate, not in it.
      const beside: readonly (readonly [number, number])[] = [
        [0, 2],
        [2, 0],
        [0, -2],
        [-2, 0],
        [2, 2],
        [-2, -2],
      ];
      for (const [dx, dy] of beside) {
        const at = { map: who.map, x: nearest.x + dx, y: nearest.y + dy };
        const z = engine.standableZ(at);
        if (z !== undefined) return { ...at, z };
      }
      return { map: who.map, x: nearest.x, y: nearest.y + 2, z: nearest.z };
    }

    function rescueGhosts(): number[] {
      const now = engine.now();
      const taken: number[] = [];
      for (const [serial, at] of [...diedAt]) {
        const who = shard.being(serial);
        // Gone from the game, they count again from when they come back in; raised, not at all.
        if (!who || !who.dead) {
          diedAt.delete(serial);
          continue;
        }
        if (now - at < ENDLESS_GHOST_SECONDS || !isEndless(who)) continue;
        diedAt.delete(serial);
        const to = safeSpot(who);
        if (!to || !engine.teleport(who, to)) continue;
        who.tellCliloc(1159484); // You have been transported to a safe location in which you can resurrect as an Endless Journey player.
        taken.push(serial);
        engine.announce('account.ghost.moved', { ...engine.describe(who), to });
      }
      return taken;
    }
    every(30, () => void rescueGhosts());

    // ---- coming into the game ---------------------------------------------------------------

    function warnPacked(who: Being): void {
      packedMountWarning().showThen(who, () => undefined);
    }

    onLogin((who) => {
      if (!isEndless(who)) return;
      // One who comes in dead counts their time from now: "in-game".
      if (who.dead) diedAt.set(who.serial, engine.now());
      // Publish 100: a pack animal ridden with things in its pack, which may not be got on again once got off (game/creatures/mounts.ts).
      const mount = who.worn().find(({ layer }) => layer === client.layers.mount)?.thing;
      if (mount?.data['packed'] === true) warnPacked(who);
    });

    provide('endless-accounts', {
      isEndless,
      refuse,
      characterSlots,
      bankItems,
      bankCount,
      lapse,
      isEventOnly,
      markEvent,
      rescueGhosts,
      status: () => ({
        heeded: heeded(),
        newAccounts: mine.newAccounts,
        lapseDays: mine.lapseDays,
        characters: ENDLESS_CHARACTERS,
        bankItems: ENDLESS_BANK_ITEMS,
        ghostMinutes: ENDLESS_GHOST_SECONDS / 60,
        endless: engine.accountNames().filter((one) => engine.accountKind(one) === 'endless'),
      }),
    } satisfies EndlessAccounts);
  },
  "Endless Journey's free accounts (Publish 99): an account's kind on the shard, full unless the shard's settings or its staff say, and the limits a world of Endless Journey or later holds them to.",
);
