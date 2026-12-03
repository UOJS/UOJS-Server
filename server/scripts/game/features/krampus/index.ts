import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import { earnedBy } from '../../items/_artifacts.ts';
import { GEMS } from '../bulk-orders/_data.ts';
import { foesAbout } from '../../creatures/_creature-abilities.ts';
import {
  CALLED,
  CANDY_CHANCE,
  CARD_OF_KRAMPUS,
  COME_WITHIN,
  DRAKES,
  DRAKE_RANGE,
  DRAKE_WITHIN,
  GUARDIANS,
  HOME_RANGE,
  IDLE_SECONDS,
  KRAMPUS_SEASON,
  LEASH,
  MINION_ART,
  MINION_WAVE,
  MOST_CALLED,
  ORDERS_PER_WAVE,
  PULL,
  PURSE_GEMS,
  PURSE_GOLD,
  REWARDS,
  SAYS,
  SPECIAL,
  TRINKETS,
  WARNING_SECONDS,
  WAVES,
  drawReward,
  rewardChance,
  waveOf,
  type Reward,
} from './_data.ts';
import {
  eventSeason,
  seasonOf,
  seasonSettings,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';
import { inLostLands } from '../treasures-of-khaldun/_data.ts';
import { sayCliloc } from '../../people/_people.ts';
import type { TownCriers } from '../../people/town-criers.ts';

/**
 * The Krampus encounter, from Endless Journey: Publish 103 (4 December
 * 2018), with Publish 107's rewards (3 December 2019) and Publish 111's
 * (22 September 2021). Off by default; on, or in season, from the first of
 * December for sixty days (staff may change both).
 *
 * While it runs:
 *
 * - **The trade routes** (game/features/city-loyalty/city-trades.ts): "Trade crates were replaced with
 *   gift boxes" (1123594, of any of their six looks and a hundred colours),
 *   and "Icy creatures begin ambushing trade routes. As more trade orders
 *   are completed, larger creatures spawn": each five orders delivered (a
 *   setting) brings the next wave of ambushers, frost spiders and frost
 *   ooze, snow and ice elementals, frost trolls and ice serpents, white
 *   wyrms and ice fiends, and Krampus's minions. At sea the sea's own.
 * - **Krampus**: once the minions' wave is passed, the next ambush on
 *   Trammel (Felucca for a world without it), not at sea nor in the Lost
 *   Lands, calls him. "He needs a required number of completed non-Moongate
 *   shortcut trade orders. After that, he can spawn regardless of Moongate
 *   use": an order carried through a public moongate counts only once the
 *   minions are ambushing. Every trader carrying an order is told where
 *   (1158832), minions and icy creatures keep ambushing, and five minutes
 *   later he comes, three tiles from the spot, with three to five minions,
 *   his guardians ("must be defeated before he can be attacked"), and two
 *   frost drakes within ten tiles. While he comes and stands, "Trade orders
 *   can't be acquired": a Minister of Trade says where he is (1158790), and
 *   so do the town criers. Only one comes at a time; he keeps near where he
 *   came, and goes after two hours with nobody to fight.
 * - **His ways**, whoever spawned him: fighting, he pulls a player within
 *   sixteen tiles to his side ("Get over here!", 1158801; 1072195 to them)
 *   one time in four every five seconds; and every half minute to a minute
 *   one time in four he calls three to five minions about someone ("Minions
 *   attack!", 1158804, while fewer than twenty-four of them stand and no
 *   guardian does) or strikes everyone about him with cold ("Time for your
 *   punishment!", 1158802), a hundred points close by and less further off.
 *   "These presents are mine now!" (1158803) as he comes.
 * - **The rewards**: when the encounter's Krampus falls, each player with a
 *   right to his loot has a reward by the orders they delivered since he
 *   last fell, not through a moongate ("Three or more guarantee a reward";
 *   one in nine for none, two for one, three for two), 1156269, in the pack
 *   or else the bank: one of the three whips; the recipes of the minions'
 *   hat, boots, talons and earrings; the titles Nice, Naughty and Punisher;
 *   Krampus' Coin Purse; and from Publish 107 the whips' recipes ("weighted
 *   as a higher chance than old Krampus rewards": twice) and from Publish 111
 *   the shield orb's. The orders are counted afresh.
 * - **The coin purse**: twenty-five gems, 2,000 to 5,000 gold and one
 *   trinket (Publish 107: "always"), dirty snowballs, the Punishin' List
 *   with its finder's name circled, a card of Semidar (the Krampus card
 *   among them), or a branch, of gold for good karma and of silver else.
 * - **Candy canes**: "Krampus Minions have a chance to drop candy canes".
 *
 * Staff: "[krampus", the panel's World page and `POST
 * /api/world/krampus-encounter` (call Krampus now, take him away, set the
 * orders counted, give a reward). Told: krampus-encounter.sighted, .came,
 * .fell, .gone and .reward. Kept: the orders counted and each trader's, and
 * where he is coming (the store).
 *
 * Not followed from the reference servers: the trader's place and its
 * coordinates told the wrong way round (1158832 and 1158790 ask for the
 * coordinates first); a wave of minions where the notes have Krampus's
 * minions ambush before he may come; orders counted towards the waves a
 * fifth less often (a wave each 4.1 orders, a note asking "Is this right?");
 * a drake's place sought without end; a coin purse that holds a recipe
 * scroll's number as karma (one gives a purse for the talons' and
 * earrings' recipes); the Punishin' List and the cards outside the purse
 * (the notes have them its trinkets); the Candied Staff (removed with
 * Publish 111); and the SoT, SoA and power scroll books (added and removed
 * in Publish 107). The orders counted are kept when Krampus goes unbeaten
 * (one reference server forgets them): only a fall counts them afresh.
 *
 * Left out, for want of a source: Publish 107's other trinkets, the Naughty
 * Elf's Gloves, the Rude Ranger's Tunic, the broken wristwatch and the
 * Krampus Star (the client has their words, 1159284 to 1159293, but no look
 * is known for any); the moonstone jewellery players report from the purse
 * (undocumented); the Town Cryer's special edition of Publish 103 and the
 * three who tell of Krampus's origins (1158805 to 1158809: where they stand
 * and the edition's picture are known nowhere); and a fighting mastery of
 * his (one reference server gives him one of three at random).
 */

/** What this system offers under the name "krampus-encounter". */
export interface KrampusEncounter {
  running(): boolean;
  /** The kinds to ambush a trader with now: nothing for the trade routes' own, none at all while Krampus comes or stands. */
  ambushers(carrier: Being, wet: boolean): readonly string[] | undefined;
  /** An order delivered to a Minister of Trade. */
  delivered(by: Being, order: { forfeit: boolean }): void;
  /** While Krampus comes or stands: why no order is given, in the client's words. */
  halted(): { cliloc: number; args: string } | undefined;
  /** A crate's look while the encounter runs: a gift box. */
  crateLook(): { graphic: number; hue: number; cliloc: number } | undefined;
  /** Krampus's and his minions' hooks. */
  krampusThinks(self: Creature): void;
  krampusHit(self: Creature, target: Being): void;
  minionDied(self: Creature, corpse: Thing | undefined): void;
  useTitleDeed(deed: Thing, by: Being): void;
  /** Krampus' Coin Purse, filled for whom it is given to. */
  givePurse(to: Being, into?: Thing): Thing | undefined;
  /** Gives one of the rewards: drawn, or by its key. */
  giveReward(to: Being, key?: string): Thing | undefined;
  /** Calls Krampus at a spot now, as the encounter does when he is sighted: his guardians and drakes with him. */
  summon(at: Required<Spot> & { map: number }): Creature | undefined;
  /** Where he will come, five minutes on. */
  sight(at: Required<Spot> & { map: number }): void;
  /** Whether Krampus is shielded by his guardians. */
  guarded(who: Being): boolean;
  status(): KrampusStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  seasonalEvent(): SeasonalEvent;
}

export interface KrampusStatus {
  setting: string;
  running: boolean;
  season: { starts: string; days: number };
  ordersPerWave: number;
  orders: number;
  wave: number;
  traders: { serial: number; name: string; orders: number }[];
  coming: { map: number; x: number; y: number; at: string } | null;
  krampus: {
    serial: number;
    map: number;
    x: number;
    y: number;
    hits: number;
    hitsMax: number;
    guardians: number;
    called: number;
  } | null;
}

interface Kept {
  orders: number;
  traders: Record<string, number>;
  coming?: { map: number; x: number; y: number; z: number; at: number };
  krampus?: number;
  /** The start of the shard Krampus came in (`engine.run`): he is kept through a restart, but a serial kept from a start before creatures were kept is no longer his. */
  run?: number;
  news?: number;
}
/** His ways, kept on him (`data.krampusWays`) so that they go on through a restart: times by the game's clock, which runs on. */
interface Ways {
  /** Encounter's own, with his guardians and the minions he called. */
  guardians: number[];
  called: number[];
  home: { map: number; x: number; y: number; z: number } | undefined;
  nextSpecial: number;
  lastActive: number;
  pulled?: number;
}

const GIFT_BOXES = [0x46a2, 0x46a3, 0x46a4, 0x46a5, 0x46a6, 0x46a7];
const ICY = [...new Set(WAVES.flat())];
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
const bare = (kind: string | undefined): string => (kind ?? '').toLowerCase().replace(/\s+/g, '');

export default system(
  'krampus-encounter',
  ({ engine, shard, store, settings, provide, use, every, after, onDeath, adjust, command }) => {
    const mine = settings({
      ...seasonSettings(
        'Krampus Encounter',
        "Whether the Krampus encounter runs (Endless Journey's Publish 103): icy creatures and Krampus's minions ambush the trade routes, and Krampus comes.",
        KRAMPUS_SEASON,
      ),
      ordersPerWave: {
        label: 'Krampus Encounter: trade orders to each wave',
        help: 'How many trade orders delivered bring the next wave of ambushers; Krampus comes after the fifth (the minions). The notes give no number.',
        type: 'number',
        default: ORDERS_PER_WAVE,
        min: 1,
        max: 100,
      },
    });
    // The time of its own timers, in milliseconds: the world's, as the game's clock runs on from the moment the
    // scripts were read. Its season is the scheduler's (eventSeason), by the world's clock in the shard's time zone.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const ej = (): boolean => engine.era.atLeast('ej');
    const season = () => seasonOf(mine, KRAMPUS_SEASON);
    const { running } = eventSeason(engine, {
      name: 'krampus encounter',
      title: 'The Krampus encounter: ambushes on the trade routes, and then Krampus',
      mode: () => mine.running,
      season,
      allowed: ej,
      file: import.meta.url,
    });
    const perWave = (): number => Math.max(1, Math.trunc(mine.ordersPerWave));

    const kept = (): Kept => ({ orders: 0, traders: {}, ...(store.get<Kept>('state') ?? {}) });
    const keep = (state: Kept): void => store.set('state', state);
    const krampusOf = (): Creature | undefined => {
      // Krampus himself: a number kept from a start before creatures were kept may be another's.
      const one = shard.creature(kept().krampus, 'krampus', kept().run ?? -1);
      return one && !one.dead && !one.gone ? one : undefined;
    };
    const WAYS = 'krampusWays';
    /** His ways if he has any yet. */
    const waysIf = (self: Being | undefined): Ways | undefined =>
      self ? (self.data[WAYS] as Ways | undefined) : undefined;
    const waysOf = (self: Being): Ways => {
      let found = waysIf(self);
      if (!found) {
        found = {
          guardians: [],
          called: [],
          home: undefined,
          nextSpecial: engine.now() + between(SPECIAL.first[0], SPECIAL.first[1]),
          lastActive: engine.now(),
        };
        self.data[WAYS] = found;
      }
      return found;
    };
    const removeBeing = (serial: number): void => {
      const one = shard.being(serial);
      if (one) engine.remove(one);
    };
    const standing = (serials: readonly number[]): number[] =>
      serials.filter((serial) => {
        const one = shard.being(serial);
        return one !== undefined && !one.dead && !one.gone;
      });

    // ---- where things are told ------------------------------------------------------------------

    /** A place as a sextant reads it, and the town it is near. */
    function placeWords(at: { map: number; x: number; y: number }): {
      where: string;
      coords: string;
    } {
      const coords =
        use<{ coordinates(at: { map: number; x: number; y: number }): string | undefined }>(
          'fishing',
        )?.coordinates(at) ?? `${at.x}, ${at.y}`;
      const town = engine.placeAt({ ...at, z: 0 });
      if (town?.kind === 'town') return { where: town.name, coords };
      const cities = engine.cities().filter((one) => one.map === at.map);
      const near = cities.sort(
        (a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y),
      )[0];
      return { where: near?.name ?? engine.mapName(at.map), coords };
    }
    /** The coordinates first, then the place: "near ~2_where~ at ~1_coords~". */
    const tellArgs = (at: { map: number; x: number; y: number }): string => {
      const { where, coords } = placeWords(at);
      return `${coords}\t${where}`;
    };
    function cry(at: { map: number; x: number; y: number }): void {
      const criers = use<TownCriers>('town-criers');
      if (!criers) return;
      const { where, coords } = placeWords(at);
      const was = kept().news;
      if (was !== undefined) criers.remove(was);
      const news = criers.add(
        [
          `Take notice! The vile Krampus has been spotted near ${where} at ${coords}!`,
          'New Trade Orders are suspended until Krampus has been defeated!',
        ],
        IDLE_SECONDS + WARNING_SECONDS * 2,
      );
      keep({ ...kept(), news: news.id });
    }
    function quiet(): void {
      const was = kept().news;
      if (was !== undefined) use<TownCriers>('town-criers')?.remove(was);
      keep({ ...kept(), news: undefined });
    }

    // ---- the trade routes --------------------------------------------------------------------------

    const carrying = (who: Being): boolean =>
      use<{ carrying(who: Being): boolean }>('city-trades')?.carrying(who) === true;
    /** Trammel, or Felucca for a world without it. */
    const krampusMap = (): number =>
      engine.maps().some((one) => one.id === 1 && one.open) ? 1 : 0;

    function sight(at: Required<Spot> & { map: number }): void {
      let spot = { map: at.map, x: at.x, y: at.y, z: at.z };
      for (let i = 0; i < 25; i++) {
        const x = at.x + between(-COME_WITHIN, COME_WITHIN);
        const y = at.y + between(-COME_WITHIN, COME_WITHIN);
        const z = engine.standableZ({ map: at.map, x, y, z: at.z });
        if (z !== undefined) {
          spot = { map: at.map, x, y, z };
          break;
        }
      }
      keep({ ...kept(), coming: { ...spot, at: clock() + WARNING_SECONDS * 1000 } });
      const args = tellArgs(spot);
      for (const who of shard.players())
        if (carrying(who)) who.tellCliloc(1158832, who, { hue: 1150, args }); // *You sense Krampus has been spotted near ~2_where~ at ~1_coords~!*
      cry(spot);
      shard.emit('sighted', { map: spot.map, x: spot.x, y: spot.y });
    }

    function ambushers(carrier: Being, wet: boolean): readonly string[] | undefined {
      if (!running()) return undefined;
      // While he stands nobody is ambushed, on land or at sea.
      if (krampusOf()) return [];
      if (wet) return undefined;
      const state = kept();
      // While he comes, the minions and the icy creatures keep ambushing, "so traders can join the fight".
      if (state.coming) return ICY;
      const wave = waveOf(state.orders, perWave());
      if (wave <= MINION_WAVE) return WAVES[wave - 1]!;
      if (carrier.map === krampusMap() && !inLostLands(carrier.map, carrier.x, carrier.y)) {
        sight({ map: carrier.map, x: carrier.x, y: carrier.y, z: carrier.z });
        return WAVES[MINION_WAVE - 1]!;
      }
      return WAVES[MINION_WAVE - 1]!;
    }

    function delivered(by: Being, order: { forfeit: boolean }): void {
      if (!running() || !by.isPlayer) return;
      const state = kept();
      const minionsCome = waveOf(state.orders, perWave()) >= MINION_WAVE;
      if (order.forfeit && !minionsCome) return;
      const traders = { ...state.traders };
      if (!order.forfeit) traders[String(by.serial)] = (traders[String(by.serial)] ?? 0) + 1;
      keep({ ...state, orders: state.orders + 1, traders });
    }

    function halted(): { cliloc: number; args: string } | undefined {
      if (!running()) return undefined;
      const state = kept();
      const at = krampusOf() ?? state.coming;
      if (!at) return undefined;
      return { cliloc: 1158790, args: tellArgs({ map: at.map, x: at.x, y: at.y }) }; // Take notice! The vile Krampus has been spotted near ~2_where~ at ~1_coords~!...
    }
    const crateLook = (): { graphic: number; hue: number; cliloc: number } | undefined =>
      running() ? { graphic: pick(GIFT_BOXES), hue: random(100), cliloc: 1123594 } : undefined; // Gift Box

    // ---- Krampus ------------------------------------------------------------------------------------

    /** Makes so many of a kind about a spot, on ground that will hold them. */
    function about(
      kind: string,
      at: { map: number; x: number; y: number; z: number },
      within: number,
    ): Creature | undefined {
      for (let i = 0; i < 10; i++) {
        const x = at.x + between(-within, within);
        const y = at.y + between(-within, within);
        const z = engine.standableZ({ map: at.map, x, y, z: at.z });
        if (z === undefined) continue;
        const made = engine.makeCreature(kind, { map: at.map, x, y, z }, 0);
        if (made) return made;
      }
      return engine.makeCreature(kind, at, 0);
    }

    function summon(at: Required<Spot> & { map: number }): Creature | undefined {
      const spot = { map: at.map, x: at.x, y: at.y, z: at.z };
      const krampus = engine.makeCreature('krampus', spot, 0);
      if (!krampus) return undefined;
      krampus.setHome(spot, HOME_RANGE);
      const w = waysOf(krampus);
      w.home = spot;
      for (let i = between(GUARDIANS[0], GUARDIANS[1]); i > 0; i--) {
        const guardian = about('krampusminion', spot, 3);
        if (!guardian) continue;
        guardian.setHome(undefined, HOME_RANGE);
        w.guardians.push(guardian.serial);
      }
      for (let i = 0; i < DRAKES; i++)
        about('frostdrake', spot, DRAKE_WITHIN)?.setHome(undefined, DRAKE_RANGE);
      sayCliloc(krampus, SAYS.come); // These presents are mine now!
      keep({ ...kept(), krampus: krampus.serial, run: engine.run, coming: undefined });
      cry(spot);
      shard.emit('came', { serial: krampus.serial, map: spot.map, x: spot.x, y: spot.y });
      return krampus;
    }

    const guarded = (who: Being): boolean =>
      !who.isPlayer &&
      bare(who.kind) === 'krampus' &&
      standing(waysIf(who)?.guardians ?? []).length > 0;
    adjust('harm', (target, _from, damage) => (guarded(target) ? 0 : damage));

    function pull(self: Creature): void {
      const prey = self.prey(PULL.range);
      if (prey.length === 0) return;
      const who = pick(prey);
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      let to = { map: self.map, x: self.x, y: self.y, z: self.z };
      const start = random(8);
      for (let i = 0; i < 8; i++) {
        const [dx, dy] = (
          [
            [-1, -1],
            [-1, 0],
            [-1, 1],
            [0, -1],
            [0, 1],
            [1, -1],
            [1, 0],
            [1, 1],
          ] as const
        )[(start + i) % 8]!;
        const z = engine.standableZ({ map: self.map, x: self.x + dx, y: self.y + dy, z: self.z });
        if (z !== undefined) {
          to = { map: self.map, x: self.x + dx, y: self.y + dy, z };
          break;
        }
      }
      if (!engine.teleport(who, to)) return;
      engine.sparkle(from, 0x3728, 0x1fe);
      engine.sparkle(to, 0x3728, 0);
      sayCliloc(self, SAYS.pull); // Get over here!
      who.tellCliloc(1072195); // Without warning, you are magically transported closer to your enemy!
      self.attack(who);
      waysOf(self).pulled = who.serial;
    }

    function call(self: Creature, near: Being): void {
      const w = waysOf(self);
      if (standing(w.guardians).length > 0 || standing(w.called).length > MOST_CALLED) return;
      engine.fly(self, near, MINION_ART, 10, 0);
      sayCliloc(self, SAYS.call); // Minions attack!
      self.after(1, () => {
        if (near.dead || near.gone) return;
        const at = { map: near.map, x: near.x, y: near.y, z: near.z };
        for (let i = between(CALLED[0], CALLED[1]); i > 0; i--) {
          const minion = about('krampusminion', at, 3);
          if (!minion) continue;
          minion.setHome(undefined, HOME_RANGE);
          minion.attack(near);
          w.called = [...standing(w.called), minion.serial];
        }
      });
    }

    function strike(self: Creature): void {
      sayCliloc(self, SAYS.strike); // Time for your punishment!
      self.sound(0x20d);
      let switched = false;
      for (const who of foesAbout(self, SPECIAL.range)) {
        const range = Math.max(1, Math.min(4, Math.floor(self.distanceTo(who))));
        who.sound(0x20d);
        use<{
          harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
        }>('combat')?.harm(who, Math.floor(SPECIAL.harm / range), { cold: 100 }, self);
        if (!switched && Math.random() < 0.2) {
          self.attack(who);
          switched = true;
        }
      }
    }

    /**
     * "He despawns after a long period of inactivity": two hours with nobody to fight. Asked both while he thinks
     * and by the system's clock, since he thinks only while a player is near, and a Krampus left alone would
     * otherwise stand for good with trade orders halted.
     */
    function leaveIfIdle(self: Creature): void {
      if (self.dead || self.gone || self.fighting) return;
      const w = waysIf(self);
      if (!w?.home || engine.now() - w.lastActive <= IDLE_SECONDS) return;
      if (kept().krampus === self.serial) {
        keep({ ...kept(), krampus: undefined });
        quiet();
      }
      for (const serial of standing([...w.guardians, ...w.called])) removeBeing(serial);
      shard.emit('gone', { serial: self.serial });
      engine.remove(self);
    }

    function krampusThinks(self: Creature): void {
      if (self.dead) return;
      const w = waysOf(self);
      const now = engine.now();
      if (!self.fighting) {
        leaveIfIdle(self);
        return;
      }
      w.lastActive = now;
      // Back to where he came if drawn too far.
      if (w.home && (self.map !== w.home.map || self.distanceTo(w.home) > LEASH)) {
        engine.teleport(self, w.home);
        return;
      }
      if (self.ready('krampus pull', PULL.every) && Math.random() < PULL.chance) pull(self);
      if (w.nextSpecial <= now && Math.random() < SPECIAL.chance) {
        const target = self.fighting;
        if (Math.random() < 0.5 && target) call(self, target);
        else strike(self);
        w.nextSpecial = now + between(SPECIAL.then[0], SPECIAL.then[1]);
      }
    }

    /** The one he pulled to him, struck first: Bone Breaker (game/items/tol-weapon-properties.ts). */
    function krampusHit(self: Creature, target: Being): void {
      const w = waysOf(self);
      if (w.pulled !== undefined && w.pulled === target.serial)
        use<{ breakBones?(attacker: Being, target: Being): void }>(
          'tol-weapon-properties',
        )?.breakBones?.(self, target);
      w.pulled = undefined;
    }

    function minionDied(_self: Creature, corpse: Thing | undefined): void {
      if (corpse && Math.random() < CANDY_CHANCE) corpse.add('candy cane', 1, { apart: true });
    }

    // ---- the rewards ----------------------------------------------------------------------------

    const karmaOf = (who: Being): number =>
      use<{ karmaOf(who: Being): number }>('fame')?.karmaOf(who) ?? 0;

    function givePurse(to: Being, into?: Thing): Thing | undefined {
      const holder = into ?? to.pack;
      const purse = holder?.add('krampus coin purse', 1, { apart: true });
      if (!purse) return undefined;
      for (let i = 0; i < PURSE_GEMS; i++) purse.add(pick(GEMS), 1);
      purse.add('gold', between(PURSE_GOLD[0], PURSE_GOLD[1]));
      const trinket = pick(TRINKETS);
      if (trinket === 'dirty snowballs') purse.add('dirty snowballs', 1);
      else if (trinket === 'punishin list') {
        const list = purse.add('punishin list', 1);
        list?.set('nameLine', { cliloc: 1158834, args: to.name }); // Krampus' Punishin' List with the name ~1_NAME~ circled
      } else if (trinket === 'card of semidar') {
        const card = purse.add('card of semidar', 1);
        card?.set('card', random(CARD_OF_KRAMPUS + 1));
      } else purse.add('krampus branch', 1)?.setHue(karmaOf(to) > 0 ? 2721 : 2500);
      return purse;
    }

    function make(to: Being, reward: Reward, into: Thing): Thing | undefined {
      if (reward.kind === 'krampus coin purse') return givePurse(to, into);
      if (reward.recipe !== undefined) {
        const scroll = into.add('recipe scroll', 1, { apart: true });
        scroll?.set('recipe', reward.recipe);
        return scroll;
      }
      if (reward.title !== undefined) {
        const deed = into.add('krampus reward title deed', 1, { apart: true });
        deed?.set('title', reward.title);
        return deed;
      }
      return reward.kind ? into.add(reward.kind, 1, { apart: true }) : undefined;
    }
    function giveReward(to: Being, key?: string): Thing | undefined {
      const reward = key ? REWARDS.find((one) => one.key === key) : drawReward(Math.random());
      if (!reward) return undefined;
      const made =
        (to.pack ? make(to, reward, to.pack) : undefined) ?? make(to, reward, to.bankBox);
      if (!made) return undefined;
      to.tellCliloc(1156269); // For your valor in defeating your foe a specialty item has been awarded to you!
      shard.emit('reward', { ...engine.describe(to), reward: reward.key });
      return made;
    }

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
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

    onDeath((victim, killer) => {
      if (victim.isPlayer || bare(victim.kind) !== 'krampus') return;
      const w = waysIf(victim);
      for (const serial of standing([...(w?.guardians ?? []), ...(w?.called ?? [])]))
        removeBeing(serial);
      const state = kept();
      if (state.krampus !== victim.serial) return;
      const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
        victim,
      );
      for (const who of earnedBy(victim, killer, shard, rights)) {
        const orders = state.traders[String(who.serial)] ?? 0;
        if (Math.random() < rewardChance(orders)) giveReward(who);
      }
      // The criers' news of him is taken away before what is kept is counted afresh.
      quiet();
      keep({ orders: 0, traders: {} });
      shard.emit('fell', { serial: victim.serial });
    });

    // ---- the clock ---------------------------------------------------------------------------------

    function tick(): void {
      const state = kept();
      const standingKrampus = krampusOf();
      if (standingKrampus) leaveIfIdle(standingKrampus);
      if (state.krampus !== undefined && !krampusOf()) {
        // Gone some other way (taken away by staff, or from a start before creatures were kept).
        keep({ ...state, krampus: undefined });
        quiet();
        return;
      }
      if (state.coming && state.coming.at <= clock()) {
        // If the encounter has ended meanwhile, or he cannot be made there, he does not come, and orders are given again.
        if (!running() || !summon(state.coming)) {
          keep({ ...kept(), coming: undefined });
          quiet();
        }
      }
    }
    every(5, tick);
    after(1, tick);

    // ---- how it stands, and staff ------------------------------------------------------------------

    function status(): KrampusStatus {
      const state = kept();
      const k = krampusOf();
      const w = waysIf(k);
      const s = season();
      return {
        setting: mine.running,
        running: running(),
        season: {
          starts: `${String(s.from[0]).padStart(2, '0')}-${String(s.from[1]).padStart(2, '0')}`,
          days: s.days,
        },
        ordersPerWave: perWave(),
        orders: state.orders,
        wave: waveOf(state.orders, perWave()),
        traders: Object.entries(state.traders).map(([serial, orders]) => ({
          serial: Number(serial),
          name: shard.nameOf(Number(serial)) ?? `#${serial}`,
          orders,
        })),
        coming: state.coming
          ? {
              map: state.coming.map,
              x: state.coming.x,
              y: state.coming.y,
              at: new Date(state.coming.at).toISOString(),
            }
          : null,
        krampus: k
          ? {
              serial: k.serial,
              map: k.map,
              x: k.x,
              y: k.y,
              hits: k.hits,
              hitsMax: k.hitsMax,
              guardians: standing(w?.guardians ?? []).length,
              called: standing(w?.called ?? []).length,
            }
          : null,
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!ej()) return { error: 'The Krampus encounter is from Endless Journey on.' };
      const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
      if (action === 'summon') {
        if (krampusOf()) return { error: 'Krampus stands already.' };
        const spot =
          typeof body['x'] === 'number' && typeof body['y'] === 'number'
            ? {
                map: typeof body['map'] === 'number' ? body['map'] : krampusMap(),
                x: body['x'],
                y: body['y'],
                z: 0,
              }
            : who
              ? { map: who.map, x: who.x, y: who.y, z: who.z }
              : undefined;
        if (!spot) return { error: 'Say where: a player, or x and y.' };
        const z = engine.standableZ(spot) ?? spot.z;
        const made = summon({ ...spot, z });
        return made
          ? `Krampus comes at ${spot.x}, ${spot.y}.`
          : { error: 'Krampus could not be made there.' };
      }
      if (action === 'remove') {
        const k = krampusOf();
        const state = kept();
        if (!k && !state.coming) return { error: 'There is no Krampus standing or coming.' };
        if (k) {
          const w = waysIf(k);
          for (const serial of standing([...(w?.guardians ?? []), ...(w?.called ?? [])]))
            removeBeing(serial);
          engine.remove(k);
        }
        keep({ ...kept(), krampus: undefined, coming: undefined });
        quiet();
        shard.emit('gone', { serial: k?.serial ?? null });
        return 'Krampus is taken away.';
      }
      if (action === 'orders') {
        const orders = Math.max(0, Math.trunc(Number(body['orders'] ?? 0)));
        keep({ ...kept(), orders });
        return `The orders counted are ${orders}: wave ${waveOf(orders, perWave())}.`;
      }
      if (action === 'reward') {
        if (!who?.isPlayer) return { error: 'There is no such player in the game.' };
        const key = typeof body['key'] === 'string' && body['key'] ? body['key'] : undefined;
        if (key && !REWARDS.some((one) => one.key === key))
          return { error: `There is no reward ${key}.` };
        const made = giveReward(who, key);
        return made
          ? `Gave ${who.name} ${made.name}.`
          : { error: `${who.name} has no room for it.` };
      }
      return { error: 'Say the action: summon, remove, orders or reward.' };
    }

    const seasonalEvent = (): SeasonalEvent => ({
      key: 'krampus-encounter',
      name: 'Krampus Encounter',
      since: 'ej',
      publish: 'Publish 103',
      mode: mine.running as SeasonalEvent['mode'],
      running: running(),
      season: season(),
      setting: { script: 'system:krampus-encounter', name: 'running' },
      about:
        "Icy creatures and Krampus's minions ambush the trade routes, wave by wave as trade orders are delivered, and then Krampus comes; his fall rewards the traders.",
    });

    command('krampus', {
      access: 'gm',
      usage: 'krampus',
      help: 'says how the Krampus encounter stands: its setting, the orders counted and the wave, and where Krampus is',
      run(by) {
        const s = status();
        by.tell(
          `The Krampus encounter is ${s.setting} (${s.running ? 'running' : 'not running'}): ${s.orders} orders counted, wave ${s.wave}.`,
        );
        if (s.coming)
          by.tell(`Krampus comes at ${s.coming.x}, ${s.coming.y} (map ${s.coming.map}).`);
        if (s.krampus)
          by.tell(
            `Krampus stands at ${s.krampus.x}, ${s.krampus.y}: ${s.krampus.hits} of ${s.krampus.hitsMax} hits, ${s.krampus.guardians} guardians.`,
          );
      },
    });

    provide('krampus-encounter', {
      running,
      ambushers,
      delivered,
      halted,
      crateLook,
      krampusThinks,
      krampusHit,
      minionDied,
      useTitleDeed,
      givePurse,
      giveReward,
      summon,
      sight,
      guarded,
      status,
      staff,
      seasonalEvent,
    } satisfies KrampusEncounter);
  },
  {
    about:
      "Endless Journey's Krampus encounter (Publishes 103, 107 and 111): a seasonal event in which icy creatures and Krampus's minions ambush the trade routes, and then Krampus comes with his guardians; his fall rewards the traders with whips, recipes, titles and his coin purse.",
    since: 'ej',
  },
);
