import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import {
  CITY_GOLD,
  CLAIM_HOURS,
  FESTIVAL_CITIES,
  FESTIVAL_DAYS,
  LOOSE_SNOW,
  PRESENTS,
  REWARD_TYPES,
  SNOW,
  STAR,
  TREE_LOOKS,
  TREE_OFFSET,
  TREE_POINTS,
  begunIn,
  designOf,
  drawWinners,
  pickWeighted,
  progressLine,
  rewardPool,
  type RewardType,
} from './_data.ts';
import { CITIES, type CityKey } from '../city-loyalty/_data.ts';
import {
  dayText,
  eventSeason,
  seasonOf,
  seasonSettings,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';
import type { BulkOrders } from '../bulk-orders/index.ts';
import type { CityLoyalty } from '../city-loyalty/index.ts';
import type { TownCriers } from '../../people/town-criers.ts';

/**
 * The Artisan Festival, from Time of Legends' Publish 95 (17 November 2016:
 * "active between server up after December 1, 2016 ... and January 1"),
 * with Publish 98.2's changes (17 October 2017), and Endless Journey's of
 * Publishes 103, 107, 109 and 111. A seasonal event (game/features/seasonal-events/index.ts
 * lists it): off, on, or in season, from 1 December for 31 days (to 1
 * January, as 2016's ran) in Time of Legends and 36 from Endless Journey (to
 * 5 January, as 2020's and 2021's ran).
 *
 * - It goes round the loyalty cities, three days in each ("hosts the
 *   festival for 3 days"), from Yew backwards ("This year the festival will
 *   begin in Yew and loop backwards through all loyalty cities", Publish
 *   98.2; staff may set the city it begins in, as 2019's began in Britain).
 * - "City treasuries must have at least 1,000,000gp to kickoff the event"
 *   (Publish 98.2; Publish 103: "on the City Stone"): the festival is funded
 *   from them ("Toys aren't cheap, and neither are elves ... so we need to dip
 *   into the City Treasury to fund the festival", the Town Cryer's greeting,
 *   1157284), and as it comes to a city the million is taken from that
 *   city's treasury (game/features/city-loyalty/index.ts). A city without it is passed over; a
 *   round where none has it does not start.
 * - In the city a holiday tree stands on a field of snow, with the festival's
 *   elf by it. Everyone in the game is told it has begun there (1157167 to
 *   1157175), and the town criers cry it ("Town Criers announce the active
 *   city"); from Endless Journey the Town Cryer greets with the festival's
 *   own words while it runs.
 * - Players drop finished bulk orders of any trade on the elf ("Ho! Ho! Thank
 *   ye ~1_PLAYER~ for giving me a Bulk Order Deed!", 1157204; an unfinished
 *   one is refused, 1045131): each is worth its banked value ("Based on each
 *   deed's banked value, not its full value") to its giver, and is taken. The
 *   city's points grow the tree through its five stages at 1,000, 2,500,
 *   7,500 and 15,000 points ("~1_PLAYER~ has advanced the Artisan Festival in
 *   the City of ~2_CITY~!", 1157164, with fireworks), the fifth with its
 *   star; from Endless Journey ("Since 2019, the elf indicates roughly how
 *   close the tree is to its next level", Publish 107) the elf says how near
 *   it is after each order (1159273 to 1159277).
 * - After the three days, for the seventeen hours before the next city
 *   (Publish 98.2: "The cooldown between cities was cut from 24 hours to 17
 *   hours"), Santa's Gift Bag stands by the tree, presents lie about it, and
 *   the elf calls to those who come near (1157279). The raffle is drawn as it
 *   comes: at the tree's fifth stage everyone who gave an order is a winner
 *   ("At maximum size, all raffle entrants receive a reward"), and otherwise
 *   a tenth of them (a quarter at the third stage, half at the fourth; one at
 *   least), drawn by the points each gave. A winner double-clicks the bag
 *   within three tiles for a Special Gift with their name, holding a reward,
 *   once each in each city (1073621; 1157282 once taken; 1157281 for one who
 *   did not win; 1074361 with no room).
 * - The reward is of Virtue for one whose karma is nought or more and of Vice
 *   below it, a paper lantern, throw pillow, wood sculpture or painting of
 *   the years the world's era has (2016's and 2017's in Time of Legends;
 *   2018's of Publish 103 and 2019's of Publish 107 from Endless Journey),
 *   and from Endless Journey the stained glass windows and blankets of
 *   Publish 109 (2020) and 111 (2021), the newer the likelier ("Rewards are
 *   weighted so newer rewards are more likely than legacy ones", Publish
 *   109). The things themselves are game/features/artisan-festival/items.ts's.
 *
 * Staff: "[artisanfestival" and "[artisanfestival start | claim | next |
 * grow | stop"; the panel's World page; GET /api/world (`artisanFestival`)
 * and POST /api/world/artisan-festival. Told: artisan-festival.began,
 * .unfunded, .turned-in, .grew, .drawn, .claimed, .ended.
 *
 * What is done differently: the gift is the Special Gift itself, holding the
 * reward, not first a small gift box to open. A round set "on" with no
 * season begins again a day after the last ends. Where in each city the tree
 * stands, the snow's layouts, the points to each stage and the share of
 * winners at each are not in the notes and are the game's as a later shard
 * has them; which of 2018's lanterns are of Virtue and which of Vice, and
 * which of a blanket's two looks is folded, are not known and are guessed.
 */

export interface ArtisanFestival {
  /** Santa's Gift Bag double-clicked. */
  claim(bag: Thing, by: Being): void;
  /** A bulk order deed dropped on the elf: true if it was taken. */
  turnIn(elf: Being, by: Being, deed: Thing): boolean;
  /** A reward double-clicked: a lantern lit or put out, a sculpture set moving or still, a blanket folded or unfolded. */
  useReward(thing: Thing, by: Being): void;
  /** Makes a reward in a container, of Virtue or Vice by karma, of a type or any: the thing made. */
  makeReward(into: Thing, karma: number, type?: RewardType): Thing | undefined;
  /** The Town Cryer's greeting while the festival runs, from Endless Journey: its words by number. */
  greeting(): number | undefined;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  status(): ArtisanFestivalStatus;
  staff(action: ArtisanFestivalAction): string | { error: string };
  seasonalEvent(): SeasonalEvent;
}

export type ArtisanFestivalAction = 'start' | 'claim' | 'next' | 'grow' | 'stop';

export interface ArtisanFestivalStatus {
  era: boolean;
  setting: string;
  running: boolean;
  season: { starts: string; days: number };
  startCity: string;
  cityGold: number;
  /** The round now going, or the last. */
  round: {
    city: string | null;
    cityName: string | null;
    claiming: boolean;
    done: boolean;
    festivalEnds: string | null;
    claimEnds: string | null;
    treeStage: number;
    points: number;
    /** The points the tree's next stage needs, or null at its fifth. */
    toNext: number | null;
    left: string[];
    entrants: { serial: number; name: string; points: number }[];
    winners: { serial: number; name: string; claimed: boolean }[];
    elf: number | null;
    bag: number | null;
    map: number | null;
    x: number | null;
    y: number | null;
  } | null;
  /** The cities the festival has been to, the latest last: what each gave. */
  history: {
    city: string;
    began: string;
    gold: number;
    points: number;
    treeStage: number;
    entrants: number;
    winners: number;
    claimed: number;
  }[];
  treasuries: { city: string; name: string; treasury: number }[];
}

interface Round {
  /** The season's stretch it is of (its start, by the clock), or null for one set on. */
  season: number | null;
  left: CityKey[];
  city: CityKey | null;
  gold: number;
  began: number;
  festivalEnds: number;
  claimEnds: number;
  claiming: boolean;
  treeStage: number;
  points: Record<string, number>;
  winners: Record<string, boolean>;
  things: number[];
  tree?: number;
  star?: number;
  bag?: number;
  elf?: number;
  /**
   * The start of the shard the elf was made in (`engine.run`). The elf is kept through a restart;
   * this only tells an elf of a start before creatures were kept, whose serial is no longer his.
   */
  elfRun?: number;
  news?: number;
  map?: number;
  x?: number;
  y?: number;
  z?: number;
  done: boolean;
  endedAt?: number;
}
type History = ArtisanFestivalStatus['history'][number];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SEASON = { from: [12, 1] as const, days: 31 };
const ELF_HUE = 1150;
const ELF = 'festivalelf';
const CALL_RANGE = 8;
const CALL_EVERY = 3 * 60_000;
const BAG_RANGE = 3;
const HISTORY_MOST = 20;
const ROTATE = 1151586;

const random = (n: number): number => Math.floor(Math.random() * n);
const nameOfCity = (key: CityKey | null): string | null =>
  key ? (CITIES.find((one) => one.key === key)?.name ?? key) : null;

export default system(
  'artisan-festival',
  ({ engine, shard, store, settings, provide, use, command, every, after, onGive }) => {
    const base = seasonSettings(
      'The Artisan Festival',
      "The Artisan Festival of Time of Legends (Publish 95, with Endless Journey's additions): a holiday tree in each loyalty city in turn, three days each, funded with a million gold from the city's treasury; bulk orders given to its elf grow the tree, and a raffle gives Virtue's or Vice's rewards.",
      SEASON,
    );
    const mine = settings({
      ...base,
      seasonDays: { ...base.seasonDays, byEra: { ej: 36 } },
      startCity: {
        label: 'The Artisan Festival: the city it begins in',
        help: 'The festival goes round the loyalty cities backwards from this one: from Yew, as Publish 98.2 had it, through Vesper, Trinsic, Skara Brae, New Magincia, Moonglow, Minoc, Jhelom and Britain.',
        type: 'choice',
        default: 'yew',
        options: FESTIVAL_CITIES.map((one) => one.city),
      },
      cityGold: {
        label: "The Artisan Festival: gold taken from a city's treasury",
        help: '"City treasuries must have at least 1,000,000gp to kickoff the event": taken from the treasury as the festival comes to the city. 0 has it need nothing.',
        type: 'number',
        default: CITY_GOLD,
        min: 0,
        max: 100_000_000,
        unit: 'gold',
      },
    });

    // The time of its own timers, in milliseconds: the world's, as the game's clock runs on from the moment the
    // scripts were read. Its season is the scheduler's (eventSeason), by the world's clock in the shard's time zone.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const tol = (): boolean => engine.era.atLeast('tol');
    const ej = (): boolean => engine.era.atLeast('ej');
    const season = () => seasonOf(mine, SEASON);
    // A round is begun by the tick, not as the season begins: a round over (every city visited, or none
    // funded) waits for the next season, and one set on waits a day after its last.
    const festival = eventSeason(engine, {
      name: 'artisan festival',
      title: 'The Artisan Festival: three days in each loyalty city, the tree grown by bulk orders',
      mode: () => mine.running,
      season,
      allowed: tol,
      file: import.meta.url,
    });
    const running = festival.running;
    const loyalty = (): CityLoyalty | undefined => use<CityLoyalty>('city-loyalty');
    const bods = (): BulkOrders | undefined => use<BulkOrders>('bulk-orders');
    /** The cities' facet: Trammel, or Felucca in a world without it. */
    const facet = (): number => {
      const open = engine.maps().filter((one) => one.open);
      return open.some((one) => one.id === 1) ? 1 : open.some((one) => one.id === 0) ? 0 : 1;
    };

    const round = (): Round | undefined => store.get<Round>('round');
    const keep = (r: Round): void => store.set('round', r);
    const history = (): History[] => store.get<History[]>('history') ?? [];

    // ---- what stands in the city -------------------------------------------------------------

    const thing = (serial: number | undefined): Thing | undefined => {
      const one = serial === undefined ? undefined : shard.thing(serial);
      return one?.exists ? one : undefined;
    };
    const elfOf = (r: Round | undefined): Being | undefined => {
      // The elf himself, kept through a restart; one of a start before creatures were kept is gone.
      const one = shard.creature(r?.elf, ELF, r?.elfRun ?? -1);
      return one && !one.gone ? one : undefined;
    };
    function fixed(
      r: Round,
      what: string | number,
      at: Required<Spot>,
      hue?: number,
    ): Thing | undefined {
      const made = shard.create(what, at);
      if (!made) return undefined;
      made.place(at);
      made.setFixed(true);
      if (hue !== undefined) made.setHue(hue);
      r.things.push(made.serial);
      return made;
    }
    function clearCity(r: Round): void {
      for (const serial of r.things) thing(serial)?.remove();
      r.things = [];
      delete r.tree;
      delete r.star;
      delete r.bag;
      const elf = elfOf(r);
      if (elf) engine.remove(elf);
      delete r.elf;
      // Any other festival elf is a stray, the round's alone standing.
      for (const one of engine.creatures()) if (one.kind === ELF) engine.remove(one);
      if (r.news !== undefined) use<TownCriers>('town-criers')?.remove(r.news);
      delete r.news;
    }

    function layCity(r: Round, city: (typeof FESTIVAL_CITIES)[number]): void {
      const map = facet();
      const z = engine.standableZ({ map, x: city.x, y: city.y }) ?? city.z;
      Object.assign(r, { map, x: city.x, y: city.y, z });
      for (const [graphic, dx, dy, dz] of SNOW[city.layout] ?? [])
        fixed(r, graphic === LOOSE_SNOW[0] ? LOOSE_SNOW[random(LOOSE_SNOW.length)]! : graphic, {
          map,
          x: city.x + dx,
          y: city.y + dy,
          z: z + dz,
        });
      const [tx, ty] = TREE_OFFSET[city.layout]!;
      const tree = fixed(r, 'artisan festival tree', { map, x: city.x + tx, y: city.y + ty, z });
      r.tree = tree?.serial;
      lookTree(r);
      const at = { map, x: city.x + tx + random(3) - 1, y: city.y + ty + random(3) - 1, z };
      const elf = engine.makeCreature(ELF, { ...at, z: engine.standableZ(at) ?? z }, 0);
      if (elf) {
        elf.setHome(at, 5);
        r.elf = elf.serial;
        r.elfRun = engine.run;
      }
    }

    /** The tree as its stage has it, and its star at the fifth. */
    function lookTree(r: Round): void {
      const tree = thing(r.tree);
      if (!tree) return;
      const looks = TREE_LOOKS[r.treeStage] ?? TREE_LOOKS[1]!;
      if (!looks.includes(tree.graphic)) engine.setGraphic(tree, looks[random(looks.length)]!);
      const star = thing(r.star);
      if (r.treeStage >= 5 && !star && tree.spot && r.map !== undefined) {
        const made = fixed(
          r,
          'artisan festival star',
          {
            map: r.map,
            x: tree.spot.x + STAR.dx,
            y: tree.spot.y + STAR.dy,
            z: (tree.spot.z ?? 0) + STAR.dz,
          },
          STAR.hue,
        );
        r.star = made?.serial;
      } else if (r.treeStage < 5 && star) {
        star.remove();
        delete r.star;
      }
    }

    // ---- the round ---------------------------------------------------------------------------

    /** The cities in turn, backwards from the one it begins in. */
    function order(): CityKey[] {
      const keys = FESTIVAL_CITIES.map((one) => one.city);
      const from = Math.max(0, keys.indexOf(mine.startCity as CityKey));
      return [...keys.slice(from), ...keys.slice(0, from)];
    }
    /** The season the festival is in, by when it began (in milliseconds): none when it is set on. */
    const seasonNow = (): number | null => festival.began();
    /** When the season it is in ends (in milliseconds): none when it is set on. */
    const seasonEnds = (): number | null => {
      const from = seasonNow();
      return from === null ? null : from + season().days * DAY;
    };

    function begin(): Round {
      const r: Round = {
        season: seasonNow(),
        left: order(),
        city: null,
        gold: 0,
        began: clock(),
        festivalEnds: 0,
        claimEnds: 0,
        claiming: false,
        treeStage: 1,
        points: {},
        winners: {},
        things: [],
        done: false,
      };
      advance(r);
      return r;
    }

    /** On to the next city the treasury of which can fund it; the round is over when none is left. */
    function advance(r: Round): void {
      if (r.city) remember(r);
      clearCity(r);
      Object.assign(r, { city: null, claiming: false, treeStage: 1, points: {}, winners: {} });
      const gold = Math.max(0, Math.trunc(mine.cityGold));
      // No city is begun that could not have its three days and its gift bag before the season ends:
      // its treasury is not spent on a festival cut short.
      const ends = seasonEnds();
      if (
        ends !== null &&
        r.left.length > 0 &&
        clock() + FESTIVAL_DAYS * DAY + CLAIM_HOURS * HOUR > ends
      ) {
        r.left = [];
        r.done = true;
        r.endedAt = clock();
        keep(r);
        shard.emit('ended', { why: 'the season ends before another city could finish' });
        return;
      }
      while (r.left.length > 0) {
        const key = r.left.shift()!;
        const city = FESTIVAL_CITIES.find((one) => one.city === key)!;
        const funded =
          gold === 0 || (loyalty()?.spendFromTreasury(key, gold, 'artisan festival') ?? false);
        if (!funded) {
          shard.emit('unfunded', {
            city: key,
            gold,
            treasury: loyalty()?.treasuryOf(key) ?? 0,
          });
          continue;
        }
        const now = clock();
        Object.assign(r, {
          city: key,
          gold,
          began: now,
          festivalEnds: now + FESTIVAL_DAYS * DAY,
          claimEnds: now + FESTIVAL_DAYS * DAY + CLAIM_HOURS * HOUR,
        });
        layCity(r, city);
        const name = nameOfCity(key)!;
        for (const who of shard.players()) who.tellCliloc(city.cliloc); // The Artisan Festival has begun in the City of ~~!
        const news = use<TownCriers>('town-criers')?.add(
          [begunIn(name)],
          Math.ceil((r.claimEnds - now) / 1000),
        );
        if (news) r.news = news.id;
        keep(r);
        shard.emit('began', { city: key, name, gold, map: r.map, x: r.x, y: r.y });
        return;
      }
      r.done = true;
      r.endedAt = clock();
      keep(r);
      shard.emit('ended', { why: 'every city visited' });
    }

    function remember(r: Round): void {
      if (!r.city) return;
      const winners = Object.values(r.winners);
      const list = [
        ...history(),
        {
          city: r.city,
          began: new Date(r.began).toISOString(),
          gold: r.gold,
          points: Object.values(r.points).reduce((sum, p) => sum + p, 0),
          treeStage: r.treeStage,
          entrants: Object.keys(r.points).length,
          winners: winners.length,
          claimed: winners.filter(Boolean).length,
        },
      ].slice(-HISTORY_MOST);
      store.set('history', list);
    }

    function startClaim(r: Round): void {
      if (!r.city || r.claiming || r.map === undefined) return;
      r.claiming = true;
      const tree = thing(r.tree);
      const at = tree?.spot ?? { x: r.x!, y: r.y!, z: r.z! };
      const bagAt = { map: r.map, x: at.x, y: at.y + 2 };
      const bag = fixed(r, "santa's gift bag", {
        ...bagAt,
        z: engine.standableZ(bagAt) ?? at.z ?? 0,
      });
      r.bag = bag?.serial;
      for (let i = 0; i < PRESENTS.count; i++) {
        const spot = {
          map: r.map,
          x: at.x + random(PRESENTS.range * 2 + 1) - PRESENTS.range,
          y: at.y + random(PRESENTS.range * 2 + 1) - PRESENTS.range,
        };
        const z = engine.standableZ(spot);
        if (z === undefined) continue;
        const present = fixed(r, 'artisan festival present', { ...spot, z }, 1 + random(500));
        if (present) engine.setGraphic(present, PRESENTS.looks[random(PRESENTS.looks.length)]!);
      }
      const won = drawWinners(r.points, r.treeStage, Math.random);
      r.winners = Object.fromEntries(won.map((serial) => [String(serial), false]));
      keep(r);
      shard.emit('drawn', {
        city: r.city,
        treeStage: r.treeStage,
        entrants: Object.keys(r.points).length,
        winners: won.map((serial) => ({ serial, name: shard.nameOf(serial) ?? null })),
      });
    }

    function stop(why: string): void {
      const r = round();
      if (!r) return;
      if (r.city) remember(r);
      clearCity(r);
      r.city = null;
      r.claiming = false;
      r.done = true;
      r.endedAt = clock();
      keep(r);
      shard.emit('ended', { why });
    }

    function tick(): void {
      const r = round();
      if (!running()) {
        if (!r || r.done) return;
        // The season over, a city under way still has its days and its gift bag; set off, it stops now.
        const finishing = mine.running === 'in season' && r.city !== null && clock() < r.claimEnds;
        if (!finishing) return stop('the festival is over');
        if (!r.claiming && clock() >= r.festivalEnds) startClaim(r);
        return;
      }
      if (!r || r.done) {
        const fresh =
          !r ||
          (mine.running === 'on'
            ? clock() >= (r.endedAt ?? 0) + DAY
            : seasonNow() !== null && r.season !== seasonNow());
        if (fresh) begin();
        return;
      }
      // An elf not standing (killed, or removed by staff) stands again by the tree.
      if (r.city && !elfOf(r) && r.map !== undefined) {
        const tree = thing(r.tree);
        const at = { map: r.map, x: tree?.spot?.x ?? r.x!, y: (tree?.spot?.y ?? r.y!) + 1 };
        const elf = engine.makeCreature(ELF, { ...at, z: engine.standableZ(at) ?? r.z ?? 0 }, 0);
        if (elf) {
          elf.setHome(at, 5);
          r.elf = elf.serial;
          r.elfRun = engine.run;
          keep(r);
        }
      }
      if (!r.claiming && clock() >= r.festivalEnds) startClaim(r);
      else if (r.claiming && clock() >= r.claimEnds) advance(r);
    }
    after(1, tick);
    every(30, tick);

    // The elf calls to those who come near while Santa's gifts wait.
    const near = new Set<number>();
    let nextCall = 0;
    every(5, () => {
      const r = round();
      const elf = elfOf(r);
      if (!r?.claiming || !elf) return near.clear();
      const close = shard
        .players()
        .filter((who) => who.map === elf.map && who.distanceTo(elf) <= CALL_RANGE);
      const come = close.some((who) => !near.has(who.serial));
      near.clear();
      for (const who of close) near.add(who.serial);
      if (come && clock() >= nextCall) {
        say(elf, 1157279); // Ho ho ho! Santa has delivered gifts to those lucky participants in this City!  Use the gift bag to claim your prize!
        nextCall = clock() + CALL_EVERY;
      }
    });

    /** The elf says something in the client's words, heard by everyone about, in the festival's colour. */
    function say(elf: Being, cliloc: number, args?: string): void {
      for (const who of elf.watchers())
        who.tellCliloc(cliloc, elf, { hue: ELF_HUE, ...(args !== undefined ? { args } : {}) });
    }
    function fireworks(elf: Being): void {
      for (let ring = 2; ring <= 8; ring += 2)
        engine.later(((ring - 2) * 0.6) / 2, () => {
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI * 2 * i) / 6;
            engine.sparkle(
              {
                map: elf.map,
                x: elf.x + Math.round(Math.cos(angle) * ring),
                y: elf.y + Math.round(Math.sin(angle) * ring),
                z: elf.z + 20,
              },
              0x373a + 0x10 * random(4),
              0x11b + random(4),
            );
          }
        });
    }

    // ---- the bulk orders ----------------------------------------------------------------------

    function turnIn(elf: Being, by: Being, deed: Thing): boolean {
      const orders = bods();
      const order = orders?.orderOf(deed);
      if (!orders || !order || !by.isPlayer) return false;
      if (!orders.isFull(order)) {
        by.tellCliloc(1045131, elf); // You have not completed the order yet.
        return false;
      }
      const r = round();
      if (!r?.city || r.done || r.claiming || elfOf(r)?.serial !== elf.serial) return false;
      const points = orders.worthOf(order).banked;
      r.points[String(by.serial)] = (r.points[String(by.serial)] ?? 0) + points;
      say(elf, 1157204, by.name); // Ho! Ho! Thank ye ~1_PLAYER~ for giving me a Bulk Order Deed!
      const total = Object.values(r.points).reduce((sum, p) => sum + p, 0);
      shard.emit('turned-in', {
        ...engine.describe(by),
        city: r.city,
        points,
        total,
        trade: order.trade,
      });
      const needs = r.treeStage < 5 ? TREE_POINTS[r.treeStage - 1]! : undefined;
      if (needs !== undefined && total >= needs) {
        const city = CITIES.find((one) => one.key === r.city);
        say(elf, 1157164, `${by.name}\t#${city?.nameCliloc ?? 0}`); // ~1_PLAYER~ has advanced the Artisan Festival in the City of ~2_CITY~!
        r.treeStage++;
        lookTree(r);
        fireworks(elf);
        shard.emit('grew', { ...engine.describe(by), city: r.city, treeStage: r.treeStage, total });
      } else if (needs !== undefined && ej()) {
        const line = progressLine(total / needs);
        engine.later(0, () => say(elf, line));
      }
      keep(r);
      return true;
    }
    onGive((giver, receiver, given) => {
      if (receiver.isPlayer || receiver.kind !== ELF) return;
      if (!bods()?.orderOf(given)) return false;
      return turnIn(receiver, giver, given);
    });

    // ---- Santa's Gift Bag and the rewards ---------------------------------------------------

    function makeReward(into: Thing, karma: number, type?: RewardType): Thing | undefined {
      const pool = rewardPool((era) => engine.era.atLeast(era), karma).filter(
        (one) => type === undefined || one.design.type === type,
      );
      const design = pickWeighted(pool, Math.random());
      if (!design) return undefined;
      const made = into.add(REWARD_TYPES[design.type].kind, 1);
      if (!made) return undefined;
      engine.setGraphic(made, design.looks[0]![0]);
      made.set('artisanFestivalReward', true);
      made.set('artisanFestivalYear', design.year);
      return made;
    }

    function claim(bag: Thing, by: Being): void {
      const r = round();
      const at = bag.spot;
      if (!at || bag.map !== by.map || by.distanceTo(at) > BAG_RANGE) return by.tellCliloc(1019045); // I can't reach that.
      if (!r?.claiming || r.bag !== bag.serial || !by.isPlayer) return;
      const key = String(by.serial);
      if (!(key in r.winners)) return by.tellCliloc(1157281); // Santa thanks you for your efforts in the Artisan festival, but you did not qualify for a reward.  Try again in the next city!
      if (r.winners[key]) return by.tellCliloc(1157282); // You have already claimed your Artisan Festival reward.
      const pack = by.pack;
      const gift = pack?.fits(0x9e1a, 1) ? pack.add('artisan festival special gift', 1) : undefined;
      if (!gift) return by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      gift.setHue(1 + random(500));
      gift.set('ownerName', by.name);
      const made = makeReward(gift, Number(by.saved['karma'] ?? 0));
      if (!made) {
        gift.remove();
        return by.tellCliloc(1074361);
      }
      r.winners[key] = true;
      keep(r);
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      shard.emit('claimed', {
        ...engine.describe(by),
        city: r.city,
        reward: made.kind,
        graphic: made.graphic,
        year: made.data['artisanFestivalYear'],
      });
    }

    /** Within reach to use: in the pack, or two paces off where it lies. */
    const reaches = (thing: Thing, by: Being): boolean =>
      thing.holder?.is(by) === true ||
      (thing.holder === undefined &&
        thing.spot !== undefined &&
        thing.map === by.map &&
        by.distanceTo(thing.spot) <= 2) ||
      (by.pack !== undefined && thing.isWithin(by.pack));

    function useReward(thing: Thing, by: Being): void {
      const found = designOf(thing.graphic);
      if (!found) return;
      const { design, way, state } = found;
      if (design.type !== 'lantern' && design.type !== 'sculpture' && design.type !== 'blanket')
        return;
      if (!reaches(thing, by)) return by.tellCliloc(1019045); // I can't reach that.
      const next = design.looks[way]![state === 0 ? 1 : 0]!;
      engine.setGraphic(thing, next);
      if (design.type === 'lantern') by.sound(state === 0 ? 0x47 : 0x3be);
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.data['artisanFestivalReward'] !== true || !viewer.isPlayer) return [];
      const found = designOf(thing.graphic);
      if (!found) return [];
      const { design } = found;
      // A lantern turns between its two ways, as lit or not; a pillow, painting or window between its two looks.
      const turnable = design.type === 'lantern' || design.looks[0]!.length === 2;
      if (!turnable || design.type === 'sculpture' || design.type === 'blanket') return [];
      const mayTurn =
        (viewer.pack !== undefined && thing.isWithin(viewer.pack)) ||
        (() => {
          const house = engine.houseOf(thing);
          return (
            house !== undefined &&
            (viewer.isStaff ||
              (use<{ coOwns(who: Being, house: number): boolean }>('houses')?.coOwns(
                viewer,
                house.serial,
              ) ??
                false))
          );
        })();
      if (!mayTurn) return [];
      return [
        {
          cliloc: ROTATE,
          range: 2,
          run: () => {
            if (!thing.exists) return;
            const now = designOf(thing.graphic);
            if (!now) return;
            const to =
              now.design.type === 'lantern'
                ? now.design.looks[(now.way + 1) % now.design.looks.length]![now.state]!
                : now.design.looks[0]![now.state === 0 ? 1 : 0]!;
            engine.setGraphic(thing, to);
          },
        },
      ];
    }

    // ---- staff -----------------------------------------------------------------------------

    function status(): ArtisanFestivalStatus {
      const r = round();
      const total = r ? Object.values(r.points).reduce((sum, p) => sum + p, 0) : 0;
      return {
        era: tol(),
        setting: mine.running,
        running: running(),
        season: { starts: dayText(season().from), days: season().days },
        startCity: mine.startCity,
        cityGold: mine.cityGold,
        round: r
          ? {
              city: r.city,
              cityName: nameOfCity(r.city),
              claiming: r.claiming,
              done: r.done,
              festivalEnds: r.city ? new Date(r.festivalEnds).toISOString() : null,
              claimEnds: r.city ? new Date(r.claimEnds).toISOString() : null,
              treeStage: r.treeStage,
              points: total,
              toNext: r.treeStage < 5 ? TREE_POINTS[r.treeStage - 1]! : null,
              left: [...r.left],
              entrants: Object.entries(r.points).map(([serial, points]) => ({
                serial: Number(serial),
                name: shard.nameOf(Number(serial)) ?? `#${serial}`,
                points,
              })),
              winners: Object.entries(r.winners).map(([serial, claimed]) => ({
                serial: Number(serial),
                name: shard.nameOf(Number(serial)) ?? `#${serial}`,
                claimed,
              })),
              elf: elfOf(r)?.serial ?? null,
              bag: thing(r.bag)?.serial ?? null,
              map: r.city ? (r.map ?? null) : null,
              x: r.city ? (r.x ?? null) : null,
              y: r.city ? (r.y ?? null) : null,
            }
          : null,
        history: history(),
        treasuries: FESTIVAL_CITIES.map(({ city }) => ({
          city,
          name: nameOfCity(city)!,
          treasury: loyalty()?.treasuryOf(city) ?? 0,
        })),
      };
    }

    function staff(action: ArtisanFestivalAction): string | { error: string } {
      if (!tol()) return { error: 'The Artisan Festival is from Time of Legends on.' };
      const r = round();
      switch (action) {
        case 'start': {
          if (r && !r.done) return { error: `The festival is already in ${nameOfCity(r.city)}.` };
          const fresh = begin();
          return fresh.city
            ? `The Artisan Festival has begun in ${nameOfCity(fresh.city)}.`
            : { error: "No city's treasury can fund the festival." };
        }
        case 'claim':
          if (!r?.city || r.done) return { error: 'The festival is in no city now.' };
          if (r.claiming) return { error: "Santa's gifts are given out already." };
          startClaim(r);
          return `Santa's Gift Bag stands in ${nameOfCity(r.city)}: ${Object.keys(r.winners).length} winners.`;
        case 'next': {
          if (!r?.city || r.done) return { error: 'The festival is in no city now.' };
          const was = nameOfCity(r.city);
          advance(r);
          return r.city
            ? `The festival has gone on from ${was} to ${nameOfCity(r.city)}.`
            : `The festival has left ${was}, and its round is over.`;
        }
        case 'grow':
          if (!r?.city || r.done) return { error: 'The festival is in no city now.' };
          if (r.treeStage >= 5) return { error: 'The tree is at its fifth stage already.' };
          r.treeStage++;
          lookTree(r);
          keep(r);
          return `The tree in ${nameOfCity(r.city)} is at its stage ${r.treeStage}.`;
        case 'stop':
          if (!r || r.done) return { error: 'The festival is not going now.' };
          stop('staff');
          return 'The Artisan Festival is ended, its tree and elf taken away.';
        default:
          return { error: 'Say the action: start, claim, next, grow or stop.' };
      }
    }

    command('artisanfestival', {
      access: 'admin',
      usage: 'artisanfestival [start | claim | next | grow | stop]',
      help: "says how the Artisan Festival stands; start begins a round now, claim draws the raffle and sets out Santa's Gift Bag, next goes on to the next city, grow grows the tree a stage, stop ends it",
      run(by, args) {
        const word = args[0];
        if (word) {
          const said = staff(word as ArtisanFestivalAction);
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        const s = status();
        const r = s.round;
        by.tell(
          `Artisan Festival (${s.setting}, ${s.running ? 'running' : 'not running'}): ${
            !r || r.done || !r.city
              ? 'in no city'
              : `in ${r.cityName}, tree stage ${r.treeStage}, ${r.points} points from ${r.entrants.length}${r.claiming ? `; ${r.winners.filter((w) => w.claimed).length} of ${r.winners.length} gifts claimed` : ''}`
          }.`,
        );
      },
    });

    provide('artisan-festival', {
      claim,
      turnIn,
      useReward,
      makeReward,
      greeting: () => {
        const r = round();
        return ej() && r?.city && !r.done ? 1157284 : undefined;
      },
      thingMenu,
      status,
      staff,
      seasonalEvent: (): SeasonalEvent => ({
        key: 'artisan-festival',
        name: 'The Artisan Festival',
        since: 'tol',
        publish: 'Publish 95',
        mode: mine.running as SeasonalEvent['mode'],
        running: running(),
        season: season(),
        setting: { script: 'system:artisan-festival', name: 'running' },
        about:
          "A holiday tree in each loyalty city in turn, funded from its treasury; bulk orders given to the elf grow it, and a raffle gives Virtue's or Vice's rewards.",
      }),
    } satisfies ArtisanFestival);
  },
  {
    about:
      "The Artisan Festival, from Time of Legends' Publish 95: a holiday tree in each loyalty city in turn, three days each, funded with a million gold from the city's treasury; bulk orders given to its elf grow the tree, and a raffle gives Virtue's or Vice's lanterns, pillows, paintings and sculptures, and from Endless Journey stained glass windows and blankets.",
    since: 'tol',
  },
);
