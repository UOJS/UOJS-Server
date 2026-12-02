import {
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  HUNTMASTER_AT,
  QUEEN_LAIR,
  REWARDS,
  SPECIES,
  TABLES,
  WEST_TABLES,
  inside,
  monthOf,
  speciesOf,
  speciesOfKind,
  trophyLook,
  wildsAt,
  type HuntReward,
  type HuntSpecies,
} from './_data.ts';
import { inPits } from '../myrmidex-threat/_data.ts';
import { declareJob, scheduleOf } from '../../schedule/_api.ts';
import {
  classicConfirm,
  facingDialog,
  pickFacingThen,
  previews,
  reader,
  rewardsList,
  windowKind,
  type FacingOptions,
} from '../../_ui/index.ts';
import {
  DEEP_FISH,
  DUNGEON_FISH,
  RARE_FISH,
  SHORE_FISH,
  isCrustacean,
} from '../../skills/_sea-fish.ts';

/**
 * The Huntmaster's Challenge, from High Seas' Publish 88 (19 November 2014):
 * a hunting contest of the Skara Brae Ranger's Guild, run month by month.
 *
 * - The Huntmaster stands in the guild on Felucca and Trammel. Double-clicked
 *   from four tiles he says how the challenge goes (1155750). His menu sells
 *   a hunting permit (1155701) for 5,000 gold from the bank box (500382
 *   without), one at a time until it is handed in (1155702), and with no
 *   room in the pack it is lost (1155703); and claims the rewards (1155593).
 * - A permit, double-clicked from the pack (1155705), documents one kill: the
 *   corpse of a grizzly bear, grey wolf, cougar, turkey, bull, boar, walrus,
 *   alligator or eagle (and from Time of Legends the beasts its publishes
 *   added: Publish 91's myrmidex larvae, najasaurus, anchisaur, allosaurus,
 *   dimetrosaur and saurosaurus, Publish 95's tiger, white and black ones
 *   among them, and myrmidex drone, Publish 98's triceratops and lion; and
 *   from Publish 95 none killed "inside Champion Spawns, the Myrmidex Pits, or
 *   the Myrmidex Queen Pit"), within three tiles (500446), not visited by a
 *   taxidermist (1042596), and killed by its holder alone, who did the most
 *   harm and as much harm as it had hit points (1155707). A living beast,
 *   or anything else, is no kill (1155706). The kill is measured between its
 *   species' bounds, most often near the least (a hundred less the root of a
 *   roll up to 10,000, in hundredths of the way): alligators by length,
 *   eagles by wingspan, the rest by weight. The permit then says the hunter,
 *   the date, where (in or near a town or dungeon, or a stretch of the
 *   wilds), the species and the measurement (1155713); one already used says
 *   so (1155712).
 * - Dropped on the Huntmaster, a permit is handed in (and comes back): it must
 *   document a kill of this month (1155720) and not have been handed in before
 *   (1155719). One that beats the month's best for its species takes the
 *   Guild's display trophy (1155722); one that ties it shares the lead, the
 *   display not changing; one short of it is told so (1155721).
 * - When the month turns (by the shard's clock: UTC's, unless staff have set
 *   another time zone for the schedule), each kill that
 *   leads its species, ties and all, is a point to its hunter, and the leads
 *   are cleared. A point buys one of the rewards in the Huntmaster's window
 *   (1155726, and a confirmation, 1074974): the Harvester's Blade (an elven
 *   spellblade of hue 1191 with Spell Channeling), the Horn of Plenty, the
 *   Huntmaster's Champion title deed (1155727), or the sash of a Member of the
 *   Skara Brae Ranger's Guild, blessed, for humans and elves or for
 *   gargoyles (1073621; 1074361 with no room, the point kept).
 * - From Endless Journey (_data.ts dates each): the raptor, sea serpent
 *   and scorpion (Publish 102), the giant toad and platinum drake (Publish
 *   109) and the gorilla and kraken (Publish 111) are prey too; and a point
 *   buys besides the barbecue recipes (Publish 102's hamburger, hot dog and
 *   sausage, and Publish 106's grilled serpent steak, BBQ dino ribs and waku
 *   chicken: a recipe scroll of its number, which teaches it from 45
 *   Cooking), the miner's and lumberjack's satchels and the Harvester's Axe
 *   (Publish 102), the bake-kitsune hat (Publish 106) and the fisherman's
 *   and trapper's bushels (Publish 111) (features/huntmaster/items-ej.ts), the window
 *   five to a page.
 * - A carpenter of 90 with a taxidermy kit and ten boards makes a trophy of a
 *   documented permit (game/items/taxidermy.ts), once, the permit kept: the beast as the
 *   guild shows it, with the permit's lines; a tiger's of its own colour
 *   (Publish 98). The myrmidex larvae's and najasaurus's, of two pieces, come
 *   as a deed, placed in one's house facing south or east as an add-on and
 *   chopped back to its deed.
 * - The Horn of Plenty has ten charges; in November it gets one back a day.
 *   Each gives at random one of the Thanksgiving dishes (a sweet potato pie
 *   of six slices, mashed sweet potatoes, a basket of thirteen rolls, a
 *   turkey platter of eight helpings), a live turkey (1153512; one in ten
 *   named Mister Gobbles), a ten-second nap (frozen, "ZzzzZzzzZzzzZ"), a
 *   potted coffee plant, or the deed for a roasting pig on a spit, and from
 *   Time of Legends (Publish 95: "New rewards are available from the Horn of
 *   Plenty") the buffet table's and the formal dining table's deeds (house
 *   add-ons facing south or east; the formal table "Can be dyed with furniture
 *   and natural dyes", game/items/dyes.ts and game/crafting/staining.ts). The coffee
 *   plant grows, locked down in a house, a stage every 23 hours to its
 *   fourth, when it is picked for a coffee pod (1155694, 1155695 before) and
 *   grows again; the roasting pig, placed in a house facing south or east,
 *   gives its owner (or whoever placed it) a pulled pork platter or, two
 *   times in five, a sandwich (1154556), first a day after it is placed and
 *   then once a week (1154555 before).
 *
 * Staff place the Huntmaster, the trophy tables and the display trophies on
 * Felucca and Trammel ("[huntmaster place"; remove takes them away), end the
 * month at once ("[huntmaster endmonth") or clear it without points
 * ("[huntmaster reset"); also from the panel's World page. Offered as
 * "huntmaster". Told: huntmaster.permit, .documented, .submitted,
 * .month-ended, .reward, .trophy.
 *
 * What is done differently: the hunting hints and "prime hunt" places of the
 * Ranger's Guild, and a top ten kill board, are not in the game's notes of
 * the challenge, and are left out. Endless Journey's seven beasts have no
 * display in the guild (no source says where), and the bounds of Publish
 * 109's and 111's four are this server's own. The publishes' "All current Huntmaster's
 * Challenges will be concluded" were of a shard's one moving publish; staff
 * end a month as they will. A month ends when it
 * ends, not at the next maintenance. Months are counted as months: the
 * contest never skips a short one.
 */

export interface Huntmaster {
  usePermit(permit: Thing, by: Being): void;
  /** A taxidermy kit used on a permit (game/items/taxidermy.ts). */
  trophyFromPermit(kit: Thing, permit: Thing, by: Being): void;
  lines(thing: Thing, which: 'permit' | 'trophy' | 'display'): TooltipLine[];
  useTitleDeed(deed: Thing, by: Being): void;
  useHorn(horn: Thing, by: Being): void;
  usePlant(plant: Thing, by: Being): void;
  usePigDeed(deed: Thing, by: Being): void;
  usePig(pig: Thing, by: Being): void;
  /** A two-piece trophy's deed used from the pack. */
  useTrophyDeed(deed: Thing, by: Being): void;
  /** A formal dining table's piece dyed (game/items/dyes.ts, game/crafting/staining.ts): undefined if it is none. */
  dyeTable(piece: Thing, by: Being, hue: number): boolean | undefined;
  cutDish(dish: Thing, by: Being): void;
  eat(food: Thing, by: Being): void;
  chopped(by: Being, piece: Thing): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  status(): HuntStatus;
  staff(action: HuntAction): string | { error: string };
}

export type HuntAction = 'place' | 'remove' | 'end-month' | 'reset';

export interface HuntEntry {
  serial: number;
  name: string;
  measurement: number;
  /** When it was killed, in milliseconds since 1970. */
  killed: number;
  location: string;
}

export interface HuntStatus {
  era: boolean;
  /** The month the contest is of, "2014-11". */
  month: string;
  placed: { huntmasters: number; things: number };
  /** Huntmasters standing in the world. */
  standing: number;
  leaders: {
    species: string;
    cliloc: number;
    since: string;
    publish: string;
    measuredBy: 'weight' | 'length' | 'wingspan';
    entries: (Omit<HuntEntry, 'killed'> & { killed: string })[];
  }[];
  /** Points for rewards not yet taken. */
  unclaimed: { serial: number; name: string; points: number }[];
  /** Permits bought and not yet handed in. */
  permits: number;
  /** The rewards a point buys in the world's era, in the window's order (a recipe's scroll number with it). */
  rewards: { key: string; since: string; publish: string; recipe?: number }[];
}

interface Kill {
  species: string;
  measurement: number;
  killed: number;
  location: string;
  /** The beast's kind, where its colour makes its trophy (Publish 98's tigers). */
  kind?: string;
}

const PRICE = 5000;
const TER_MUR = 5;
const CORPSE = 0x2006;
const BOARDS = [0x1bd7, 0x1bd8];
const SPEAK = 4;
/** The rewards on each page of the window. */
const PLANT_GROWS_MS = 23 * 3_600_000;
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const INFO = windowKind(0x7c40, import.meta.url, "the Huntmaster's words");
const REWARD = windowKind(0x7c41, import.meta.url, "the Huntmaster's rewards");
const CONFIRM = windowKind(0x7c42, import.meta.url, "a Huntmaster's reward confirmed");
const PIG_WINDOW = windowKind(0x7f7e, import.meta.url, "a roasting pig's facing");
const TROPHY_WINDOW = windowKind(0x7f7f, import.meta.url, "a hunting trophy's facing");
// ---- the windows (the game's own, but for the facings) ---------------------------------------------

/** A window of the client's words: a title and what is said, on parchment. */
const infoSheet = (body: number, title: number) =>
  reader({
    kind: INFO,
    width: 320,
    height: 300,
    frame: 0,
    panel: { art: 0x2454 },
    title: { x: 20, y: 15, cliloc: title, width: 280, height: 20, color: 0x7fff },
    body: { x: 20, y: 45, cliloc: body, width: 280, height: 235, color: 0x7fff, scroll: true },
  });

/** The rewards (the collections' reward window): five to a page, each for a point, standing for its key. */
const rewardsSheet = (
  points: number,
  rewards: readonly { key: string; graphic: number; cliloc: number }[],
) =>
  rewardsList<string>({
    look: 'huntmaster',
    kind: REWARD,
    title: 1155726, // Huntmaster's Challenge
    points,
    rewards: rewards.map((one) => ({
      value: one.key,
      graphic: one.graphic,
      points: 1,
      tooltip: one.cliloc,
    })),
    affords: () => points >= 1,
  });

/** Confirm Selection, on parchment: OKAY takes the reward. */
const confirmOf = () =>
  classicConfirm({
    kind: CONFIRM,
    width: 300,
    height: 200,
    frame: 0,
    parts: [
      { x: 0, y: 0, panel: [300, 200], art: 0x2454 },
      { x: 20, y: 15, cliloc: 1074974, width: 260, height: 20, color: 0x7fff }, // Confirm Selection
      { x: 20, y: 45, cliloc: 1074975, width: 260, height: 100, color: 0x7fff }, // Are you sure you wish to select this?
      { x: 40, y: 160, agree: true, art: [0xfb7, 0xfb9] },
      { x: 75, y: 162, cliloc: 1011036, width: 60, height: 20, color: 0x7fff }, // OKAY
      { x: 180, y: 160, agree: false, art: [0xfb1, 0xfb2] },
      { x: 215, y: 162, cliloc: 1011012, width: 60, height: 20, color: 0x7fff }, // CANCEL
    ],
  });

/** Which way a roasting pig, or a two-piece trophy, is to face: South or East. */
const facingOf = (title: string, kind: number): FacingOptions<'south' | 'east'> => ({
  title,
  text: 'Which way shall it face?',
  kind,
});
const PIG_FACING = facingOf('Roasting Pig on a Spit', PIG_WINDOW);
const TROPHY_FACING = facingOf('Hunting Trophy', TROPHY_WINDOW);

{
  const offered = REWARDS.map((one) => ({
    key: one.key,
    graphic: one.graphic,
    cliloc: one.cliloc,
  }));
  previews(
    'huntmaster',
    {
      'his words': () => infoSheet(1155750, 1155726),
      'his rewards, a point to spend': {
        draw: () => rewardsSheet(1, offered),
        leads: () => 'a reward confirmed',
      },
      'his rewards, no points': () => rewardsSheet(0, offered),
      'a reward confirmed': confirmOf,
      "a roasting pig's facing": () => facingDialog(PIG_FACING),
      "a hunting trophy's facing": () => facingDialog(TROPHY_FACING),
    },
    {
      description:
        "The Huntmaster's Challenge: the Huntmaster's words, his rewards for the month's points and one confirmed, and which way a roasting pig or a trophy faces.",
      file: import.meta.url,
    },
  );
}

/** The coffee plant's four looks, by stage. */
const PLANT = [0x9a20, 0x9a21, 0x9a22, 0x9a23];
/** The roasting pig and its logs, facing south and facing east, and where the logs lie from the pig. */
const PIG = {
  south: { pig: 0x9995, logs: 0x9994, dx: -1, dy: 1 },
  east: { pig: 0x9989, logs: 0x9988, dx: 1, dy: -1 },
};
const TURKEY_PIECES = [
  'turkey dinner',
  'roast duck',
  'roast turkey',
  'roast chicken',
  'turkey leg',
  'giblet gravy',
];

const between = (graphic: number, from: number, to: number): boolean =>
  graphic >= from && graphic <= to;
/** The sea's fish a fisherman's bushel takes: the common fish of the shore, the deep and the dungeons, and the rare fish that are no crabs. */
const SEA_FISH = new Set([
  ...[...SHORE_FISH, ...DEEP_FISH, ...DUNGEON_FISH].map((one) => one.key),
  ...RARE_FISH.filter((one) => !one.crustacean).map((one) => one.key),
]);
/**
 * What each satchel and bushel takes (Publish 102 and 111): the miner's ore,
 * ingots, granite and saltpeter, the lumberjack's logs and boards, the
 * fisherman's the sea's fish, the trapper's crabs and lobsters.
 */
const SATCHEL_HOLDS: Readonly<Record<string, (thing: Thing) => boolean>> = {
  "miner's satchel": (thing) =>
    between(thing.graphic, 0x19b7, 0x19ba) ||
    between(thing.graphic, 0x1bef, 0x1bf4) ||
    thing.graphic === 0x1779 ||
    thing.kind === 'saltpeter',
  "lumberjack's satchel": (thing) =>
    between(thing.graphic, 0x1bdd, 0x1be2) || between(thing.graphic, 0x1bd7, 0x1bda),
  "fisherman's bushel": (thing) => SEA_FISH.has(thing.kind ?? ''),
  "trapper's bushel": (thing) => isCrustacean(thing.kind),
};

const random = (n: number): number => Math.floor(Math.random() * n);
const shortDate = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
};

interface Store {
  month: string;
  leaders: Record<string, HuntEntry[]>;
  unclaimed: Record<string, number>;
}
interface Placed {
  spawners: number[];
  things: number[];
}

export default system(
  'huntmaster',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    command,
    every,
    after,
    onHurt,
    onDeath,
    onGive,
    onUseBeing,
    forbid,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const isHuntmaster = (being: Being): boolean => !being.isPlayer && being.kind === 'huntmaster';
    const ofEra = (species: HuntSpecies): boolean => engine.era.atLeast(species.since);
    /** The rewards of the world's era, in the window's order. */
    const rewardsOfEra = (): HuntReward[] => REWARDS.filter((one) => engine.era.atLeast(one.since));
    /** The species of this era a creature's kind is of. */
    const hunted = (kind: unknown): HuntSpecies | undefined => {
      const species = speciesOfKind(kind);
      return species && ofEra(species) ? species : undefined;
    };
    /** From Publish 95, no kill counts inside a champion spawn, the Myrmidex Pits or the Myrmidex Queen's lair. */
    const barred = (at: Spot & { map: number }): boolean =>
      engine.era.atLeast('tol') &&
      ((use<{ within(spot: Spot): boolean }>('champion-spawns')?.within(at) ?? false) ||
        inPits(at) ||
        (at.map === TER_MUR && inside(at.x, at.y, QUEEN_LAIR)));

    // ---- the contest's record ----------------------------------------------------------

    /** The shard's time zone, which months turn in: UTC's without the calendar. */
    const zone = (): string => scheduleOf(engine)?.timeZone() ?? 'UTC';
    /** The month a moment (now if not said) is in, by the shard's clock: "2014-11". */
    const monthAt = (ms = Date.now()): string => monthOf(ms, zone());

    const contest = (): Store => {
      const kept = store.get<Store>('contest');
      if (kept) return kept;
      const fresh: Store = { month: monthAt(), leaders: {}, unclaimed: {} };
      store.set('contest', fresh);
      return fresh;
    };
    const keep = (state: Store): void => store.set('contest', state);
    const pointsOf = (who: Being): number => contest().unclaimed[String(who.serial)] ?? 0;

    /** The month is over: each lead is a point to its hunter, and the leads are cleared. */
    function endMonth(): { month: string; winners: number } {
      const state = contest();
      const winners: { serial: number; name: string; species: string; measurement: number }[] = [];
      for (const [species, entries] of Object.entries(state.leaders))
        for (const entry of entries) {
          state.unclaimed[String(entry.serial)] = (state.unclaimed[String(entry.serial)] ?? 0) + 1;
          winners.push({
            serial: entry.serial,
            name: entry.name,
            species,
            measurement: entry.measurement,
          });
        }
      const ended = state.month;
      state.leaders = {};
      state.month = monthAt();
      keep(state);
      refreshDisplays();
      shard.emit('month-ended', { month: ended, winners });
      return { month: ended, winners: winners.length };
    }
    // The month ends as the shard's month turns: once, however many months the server was down over.
    // Staff doing it now on the panel end it as "[huntmaster endmonth" does.
    declareJob({
      name: "huntmaster's month",
      title: "The Huntmaster's Challenge: the month's leading kills made points",
      rule: { every: 'month', day: 1 },
      catchUp: 'once',
      when: hs,
      // A month that turns before High Seas has come waits for it; and the month the contest was last in, as kept,
      // is where a job first named begins, so that a month's turn missed is not lost.
      waits: true,
      since: () => {
        const found = /^(\d{4})-(\d{2})$/.exec(contest().month ?? '');
        return found
          ? (scheduleOf(engine)?.moment(Number(found[1]), Number(found[2]), 1) ??
              Date.UTC(Number(found[1]), Number(found[2]) - 1, 1) / 1000)
          : undefined;
      },
      run: ({ byStaff }) => {
        if (byStaff || contest().month !== monthAt()) endMonth();
      },
      file: import.meta.url,
    });
    // And looked at each minute, for a turn the job could not see: without the calendar, before the job
    // was first named, or while the era was before High Seas.
    every(60, () => {
      if (!hs()) return;
      if (contest().month !== monthAt()) endMonth();
    });

    // ---- who killed a beast alone (its looting rights) -----------------------------------

    const harmDone = new Map<number, { by: Map<number, number>; lastHits: number }>();
    const responsible = (by: Being | undefined): Being | undefined =>
      by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
    function noteHarm(who: Being, by: Being | undefined, amount: number): void {
      if (who.isPlayer || !hunted(who.kind)) return;
      const entry = harmDone.get(who.serial) ?? {
        by: new Map<number, number>(),
        lastHits: who.hitsMax,
      };
      harmDone.set(who.serial, entry);
      const player = responsible(by);
      if (player && amount > 0)
        entry.by.set(player.serial, (entry.by.get(player.serial) ?? 0) + amount);
    }
    onHurt((who, by, amount) => {
      noteHarm(who, by, amount);
      const entry = harmDone.get(who.serial);
      if (entry) entry.lastHits = who.hits;
    });
    every(60, () => {
      for (const serial of harmDone.keys()) if (!shard.being(serial)) harmDone.delete(serial);
    });
    onDeath((victim, killer) => {
      if (victim.isPlayer || !hunted(victim.kind)) return;
      noteHarm(victim, killer, harmDone.get(victim.serial)?.lastHits ?? victim.hitsMax);
      const entry = harmDone.get(victim.serial);
      harmDone.delete(victim.serial);
      // The first to strike counts a quarter more; the most harmful must have done its hit points' worth.
      const rights = [...(entry?.by ?? [])].map(([serial, harm], i) => ({
        serial,
        harm: i === 0 ? Math.trunc(harm * 1.25) : harm,
      }));
      rights.sort((a, b) => b.harm - a.harm);
      const top = rights[0];
      // A kill where none counts is no valid kill at all (-1).
      const hunter = barred({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        ? -1
        : top && top.harm >= victim.hitsMax
          ? top.serial
          : 0;
      const corpse = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter(
          (thing) =>
            thing.graphic === CORPSE &&
            thing.data['creature'] === victim.kind &&
            thing.data['hunter'] === undefined,
        )
        .at(-1);
      corpse?.set('hunter', hunter);
    });

    // ---- the permit ------------------------------------------------------------------------

    const killOf = (permit: Thing): Kill | undefined => {
      const kill = permit.data['kill'] as Kill | undefined;
      return kill && speciesOf(kill.species) ? kill : undefined;
    };
    const permits = (): number[] =>
      (store.get<number[]>('permits') ?? []).filter((serial) => {
        const permit = shard.thing(serial);
        return permit?.exists === true && permit.data['submitted'] !== true;
      });
    const hasPermit = (who: Being): boolean =>
      permits().some((serial) => shard.thing(serial)?.data['owner'] === who.serial);

    function buyPermit(who: Being, master: Being): void {
      if (!hs() || who.dead) return;
      if (hasPermit(who)) return who.tellCliloc(1155702); // You already have a hunting permit.
      const bank = use<{ takeFromBank(owner: Being, amount: number): boolean }>('trade');
      if (!(bank?.takeFromBank(who, PRICE) ?? who.bankBox.takeGold(PRICE)))
        return who.tellCliloc(500382); // Thou dost not have sufficient funds in thy account to withdraw that much.
      const permit = who.pack?.fits(0x14f0, 1) ? who.give('hunting permit', 1) : undefined;
      if (!permit) return who.tellCliloc(1155703); // Your backpack was too full so the permit was deleted. Empty your backpack and try again.
      permit.set('owner', who.serial);
      permit.set('ownerName', who.name);
      store.set('permits', [...permits(), permit.serial]);
      shard.emit('permit', {
        ...engine.describe(who),
        permit: permit.serial,
        huntmaster: master.serial,
      });
    }

    /** Where a kill was made, as the permit says it. */
    function locationOf(spot: Required<Spot>): string {
      const place = engine.placeAt(spot);
      if (place?.kind === 'town') return `somewhere near ${place.name}.`;
      if (place?.kind === 'dungeon') return `somewhere in dungeon ${place.name}.`;
      return wildsAt(spot.map, spot.x, spot.y);
    }

    /** How a kill measures: a hundred less the root of a roll up to 10,000, so most fall near the least. */
    function measure(species: HuntSpecies): number {
      const v = 100 - Math.trunc(Math.sqrt(random(10001)));
      return species.min + Math.trunc((species.max - species.min) * (v / 100));
    }

    function usePermit(permit: Thing, by: Being): void {
      if (!hs() || !by.pack || !permit.isWithin(by.pack)) return;
      if (killOf(permit)) return by.tellCliloc(1155712); // This hunting permit has already documented a kill.
      by.tellCliloc(1155705, permit, { hue: 0x45 }); // Target the kill you wish to document
      by.pickThen((picked) => {
        if (!permit.exists || killOf(permit)) return;
        const corpse = picked?.thing;
        if (!corpse || corpse.graphic !== CORPSE) {
          if (picked?.being) by.tellCliloc(1155706); // That is not a valid kill.
          return;
        }
        const at = corpse.spot ? { map: corpse.map ?? by.map, ...corpse.spot } : undefined;
        if (!at || at.map !== by.map || by.distanceTo(at) > 3) return by.tellCliloc(500446); // That is too far away.
        if (corpse.data['taxidermied']) return by.tellCliloc(1042596); // That corpse seems to have been visited by a taxidermist already.
        if (!by.pack || !permit.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
        const species = hunted(corpse.data['creature']);
        if (
          !species ||
          corpse.data['hunter'] === undefined ||
          corpse.data['hunter'] === -1 ||
          engine.corpseOf(corpse)
        )
          return by.tellCliloc(1155706); // That is not a valid kill.
        if (corpse.data['hunter'] !== by.serial) return by.tellCliloc(1155707); // You cannot document someone else's kill.
        const kill: Kill = {
          species: species.key,
          measurement: measure(species),
          killed: Date.now(),
          location: locationOf({ map: at.map, x: at.x, y: at.y, z: at.z ?? 0 }),
          ...(species.colours?.[String(corpse.data['creature'])]
            ? { kind: String(corpse.data['creature']) }
            : {}),
        };
        permit.set('kill', kill);
        corpse.set('taxidermied', true);
        by.sound(0x249);
        by.tellCliloc(1155713, by, { hue: 0x45 }); // *You document your kill on the permit*
        shard.emit('documented', { ...engine.describe(by), ...kill });
      });
    }

    /** The lines of a kill: its hunter, date, place, species and measurement. */
    function killLines(
      hunter: string,
      kill: { species: string; measurement: number; killed: number | string; location: string },
      weightLine: number,
    ): TooltipLine[] {
      const species = speciesOf(kill.species);
      if (!species) return [];
      return [
        { cliloc: 1155708, args: hunter }, // Hunter: ~1_NAME~
        {
          cliloc: 1155709,
          args: typeof kill.killed === 'number' ? shortDate(kill.killed) : kill.killed,
        }, // Date of Kill: ~1_DATE~
        { cliloc: 1061114, args: kill.location }, // Location: ~1_val~
        { cliloc: 1155718, args: `#${species.cliloc}` }, // Species: ~1_TYPE~
        species.measuredBy === 'length'
          ? { cliloc: 1155711, args: String(kill.measurement) } // Length: ~1_VAL~
          : species.measuredBy === 'wingspan'
            ? { cliloc: 1155710, args: String(kill.measurement) } // Wingspan: ~1_VAL~
            : { cliloc: weightLine, args: String(kill.measurement) }, // Weight: ~1_WEIGHT~
      ];
    }

    function lines(thing: Thing, which: 'permit' | 'trophy' | 'display'): TooltipLine[] {
      if (which === 'permit') {
        const kill = killOf(thing);
        return kill ? killLines(String(thing.data['ownerName'] ?? 'Unknown'), kill, 1072789) : [];
      }
      if (which === 'trophy') {
        const kill = thing.data['kill'] as Kill | undefined;
        return kill ? killLines(String(thing.data['hunter'] ?? 'Unknown'), kill, 1072225) : [];
      }
      const species = speciesOf(thing.data['species']);
      const lead = species ? contest().leaders[species.key]?.[0] : undefined;
      return lead && species
        ? killLines(lead.name, { ...lead, species: species.key }, 1072789)
        : [];
    }

    // ---- handing a permit in -----------------------------------------------------------

    onGive((giver, receiver, thing) => {
      if (!isHuntmaster(receiver) || thing.kind !== 'hunting permit' || !hs()) return;
      submit(receiver, giver, thing);
      // The permit goes back to its holder, handed in or not.
      return false;
    });

    // ---- the satchels and bushels (Endless Journey) -------------------------------------
    // Each takes only what it is for: "The container can not hold that type of object." (1074836).
    forbid('put', (_by, { thing, into }) => {
      if ('isPlayer' in into) return undefined;
      // Into it, or onto a pile in it.
      const holds = SATCHEL_HOLDS[into.kind ?? ''] ?? SATCHEL_HOLDS[into.container?.kind ?? ''];
      if (!holds || holds(thing)) return undefined;
      return 'The container can not hold that type of object.';
    });

    function submit(master: Being, from: Being, permit: Thing): void {
      const kill = killOf(permit);
      if (!kill) return from.tell("You can't submit a kill you haven't documented yet!");
      const state = contest();
      if (monthAt(kill.killed) !== state.month) return from.tellCliloc(1155720, master); // This permit was documented in a different month or year than the current month and year...
      if (permit.data['submitted'] === true) return from.tellCliloc(1155719, master); // This permit has already been submitted.
      const leaders = state.leaders[kill.species] ?? [];
      const best = leaders[0]?.measurement ?? -1;
      let record: 'new' | 'tie' | 'short' = 'short';
      if (kill.measurement >= best) {
        record = kill.measurement > best ? 'new' : 'tie';
        const entry: HuntEntry = {
          serial: Number(permit.data['owner'] ?? from.serial),
          name: String(permit.data['ownerName'] ?? from.name),
          measurement: kill.measurement,
          killed: kill.killed,
          location: kill.location,
        };
        state.leaders[kill.species] = record === 'new' ? [entry] : [...leaders, entry];
        keep(state);
        showInfo(from, 1155722, 1155726); // the kill holds the record this month
        master.sound(0x3d);
        if (record === 'new') refreshDisplays();
      } else from.tellCliloc(1155721, master); // Begging thy pardon, but your permit has not broken the current record for this species!
      permit.set('submitted', true);
      store.set('permits', permits());
      shard.emit('submitted', { ...engine.describe(from), ...kill, record });
    }

    /** A window of the client's words: a title and what is said. */
    function showInfo(who: Being, body: number, title: number): void {
      infoSheet(body, title).showThen(who, () => undefined);
    }

    // ---- the Huntmaster himself ---------------------------------------------------------

    onUseBeing((by, target) => {
      if (!isHuntmaster(target) || !hs()) return;
      if (by.distanceTo(target) <= SPEAK) showInfo(by, 1155750, 1155726);
      return true;
    });

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!isHuntmaster(target) || !viewer.isPlayer || !hs()) return [];
      return [
        { cliloc: 1155701, range: 3, run: () => buyPermit(viewer, target) }, // Get Hunting Permit
        { cliloc: 1155593, range: 2, run: () => showRewards(viewer, target) }, // Claim Rewards
      ];
    }

    // ---- the rewards (the collections' reward window) -------------------------------------

    function showRewards(who: Being, master: Being): void {
      // Five to a page, as many pages as the era's rewards need (Endless Journey's eighteen are four).
      rewardsSheet(pointsOf(who), rewardsOfEra()).showThen(who, (answer) => {
        const reward = rewardsOfEra().find((one) => one.key === answer?.pressed);
        if (!reward) return;
        if (pointsOf(who) < 1) return who.tellCliloc(1073122); // You don't have enough points for that!
        confirm(who, master, reward.key);
      });
    }

    function confirm(who: Being, master: Being, key: string): void {
      confirmOf().showThen(who, (answer) => {
        if (answer?.pressed !== true || master.gone || who.distanceTo(master) > 5) return;
        grant(who, key);
      });
    }

    function grant(who: Being, key: string): void {
      const state = contest();
      const points = state.unclaimed[String(who.serial)] ?? 0;
      if (points < 1) return who.tellCliloc(1073122); // You don't have enough points for that!
      const reward = rewardsOfEra().find((one) => one.key === key);
      const made =
        reward && who.pack?.fits(reward.graphic, 1) ? who.give(reward.kind, 1) : undefined;
      if (!made) return who.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      // A recipe scroll teaches its barbecue dish (game/crafting/recipes.ts).
      if (reward?.recipe !== undefined) made.set('recipe', reward.recipe);
      if (points - 1 <= 0) delete state.unclaimed[String(who.serial)];
      else state.unclaimed[String(who.serial)] = points - 1;
      keep(state);
      who.tellCliloc(1073621); // Your reward has been placed in your backpack.
      who.sound(0x5a7);
      shard.emit('reward', { ...engine.describe(who), reward: key });
    }

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const TITLE = 1155727; // Huntmaster's Champion
      const titles = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      const held = (by.saved['rewardTitles'] as number[] | undefined) ?? [];
      const granted = titles
        ? titles.grantTitle(by, TITLE)
        : !held.includes(TITLE) && (by.save('rewardTitles', [...held, TITLE]), true);
      if (!granted) return by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: `#${TITLE}` }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    }

    // ---- the taxidermist's trophy ---------------------------------------------------------

    function trophyFromPermit(kit: Thing, permit: Thing, by: Being): void {
      if (!by.pack || !kit.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (by.baseSkill('Carpentry') < 90) return by.tellCliloc(1042603); // You would not understand how to use the kit.
      if (!permit.isWithin(by.pack)) return by.tellCliloc(1042001);
      const kill = killOf(permit);
      if (!kill || permit.data['trophyMade'] === true) return by.tellCliloc(1042599); // That does not look like something you want hanging on a wall.
      const boards = by.pack.contents().filter((thing) => BOARDS.includes(thing.graphic));
      if (boards.reduce((sum, one) => sum + one.amount, 0) < 10) return by.tellCliloc(1042598); // You do not have enough boards.
      let left = 10;
      for (const pile of boards) {
        if (left <= 0) break;
        const take = Math.min(left, pile.amount);
        pile.consume(take);
        left -= take;
      }
      const species = speciesOf(kill.species)!;
      const look = trophyLook(species, kill.kind);
      const hunter = String(permit.data['ownerName'] ?? by.name);
      // A trophy of two pieces is a deed, to place in a house.
      const trophy = by.give(species.second ? 'hunt trophy deed' : 'hunt trophy', 1);
      if (trophy) {
        if (!species.second && trophy.graphic !== look.south) engine.setGraphic(trophy, look.south);
        if (!species.second) trophy.set('cliloc', look.trophyCliloc);
        trophy.set('hunter', hunter);
        trophy.set('kill', { ...kill });
      }
      permit.set('trophyMade', true);
      kit.consume(1);
      by.tellCliloc(1042602); // You use your kit up making the trophy.
      shard.emit('trophy', { ...engine.describe(by), species: kill.species });
    }

    // ---- the Horn of Plenty and its gifts ------------------------------------------------

    function useHorn(horn: Thing, by: Being): void {
      // In November (by the shard's clock) it gets back a charge a day.
      const now = Date.now();
      const uses = Number(horn.data['uses'] ?? 0);
      const month = scheduleOf(engine)?.parts(now / 1000).month ?? new Date(now).getUTCMonth() + 1;
      if (month === 11 && uses < 10 && Number(horn.data['nextRecharge'] ?? 0) < now) {
        horn.set('uses', uses + 1);
        horn.set('nextRecharge', now + DAY);
      }
      const left = Number(horn.data['uses'] ?? 0);
      if (left <= 0) return;
      const spot = { map: by.map, x: by.x, y: by.y, z: by.z };
      const gift = (key: string): void => {
        const made = by.pack?.fits(0x0eff, 1) ? by.give(key, 1) : undefined;
        if (!made) shard.create(key, spot);
      };
      switch (random(10)) {
        case 0:
          gift('sweet potato pie');
          break;
        case 1:
          gift('mashed sweet potatoes');
          break;
        case 2:
          gift('basket of rolls');
          break;
        case 3:
          gift('turkey platter');
          break;
        case 4: {
          const turkey = shard.spawn('turkey', spot);
          if (turkey && Math.random() < 0.1) turkey.setName('Mister Gobbles');
          by.tellCliloc(1153512); // That one's not cooked!
          return;
        }
        case 5: {
          // A nap, of ten seconds. One held already (by staff, say) is not let go by waking.
          const held = by.frozen;
          by.setFrozen(true);
          for (const second of [3, 6, 9]) after(second, () => by.say('* ZzzzZzzzZzzzZ *'));
          if (!held) after(10, () => by.setFrozen(false));
          return;
        }
        case 6:
          gift('potted coffee plant');
          break;
        case 7:
          gift('roasting pig on a spit deed');
          break;
        // Publish 95's tables, from Time of Legends; before it nothing comes.
        case 8:
          if (!engine.era.atLeast('tol')) return;
          gift('formal dining table deed');
          break;
        case 9:
          if (!engine.era.atLeast('tol')) return;
          gift('buffet table deed');
          break;
        default:
          return;
      }
      horn.set('uses', left - 1);
    }

    /** A dish double-clicked from the pack: a piece of it, and one less. */
    function cutDish(dish: Thing, by: Being): void {
      if (!by.pack || !dish.isWithin(by.pack)) return;
      const key =
        dish.kind === 'sweet potato pie'
          ? 'slice of pie'
          : dish.kind === 'basket of rolls'
            ? 'dinner roll'
            : TURKEY_PIECES[random(TURKEY_PIECES.length)]!;
      const piece = by.pack.fits(0x0eff, 1) ? by.give(key, 1) : undefined;
      if (!piece) shard.create(key, { map: by.map, x: by.x, y: by.y, z: by.z });
      const left = Number(dish.data['pieces'] ?? 1) - 1;
      if (left <= 0) return dish.remove();
      dish.set('pieces', left);
      const cut = dish.data['cut'];
      if (typeof cut === 'number' && dish.graphic !== cut) engine.setGraphic(dish, cut);
    }

    function eat(food: Thing, by: Being): void {
      const carried = food.holder?.is(by) === true;
      const spot = food.spot;
      if (!carried && (!spot || by.distanceTo({ map: by.map, ...spot }) > 1))
        return by.tellCliloc(500446); // That is too far away.
      use<{ eat(who: Being, thing: Thing): boolean }>('food')?.eat(by, food);
    }

    /** The coffee plant: grown a stage every 23 hours while locked down, to be picked at its fourth. */
    function stageOf(plant: Thing): number {
      const stage = Math.max(0, PLANT.indexOf(plant.graphic));
      if (plant.data['lockedDown'] === undefined) {
        // Not growing: its clock waits.
        plant.set('grownAt', Date.now());
        return stage;
      }
      const since = Date.now() - Number(plant.data['grownAt'] ?? Date.now());
      const grown = Math.min(PLANT.length - 1, stage + Math.floor(since / PLANT_GROWS_MS));
      if (grown !== stage) {
        engine.setGraphic(plant, PLANT[grown]!);
        plant.set('grownAt', Date.now());
      }
      return grown;
    }
    function usePlant(plant: Thing, by: Being): void {
      const at =
        plant.holder ?? (plant.spot ? { map: plant.map ?? by.map, ...plant.spot } : undefined);
      if (!at || by.distanceTo(at) > 4) return by.tellCliloc(1019045); // I can't reach that.
      const house = engine.houseOf(plant);
      const houses = use<{ coOwns(who: Being, house: number): boolean }>('houses');
      if (
        !by.isStaff &&
        !(house && plant.data['lockedDown'] !== undefined && houses?.coOwns(by, house.serial))
      )
        return by.tellCliloc(1155695); // The plant is not ready to be picked from.
      if (stageOf(plant) < PLANT.length - 1) return by.tellCliloc(1155695);
      by.tellCliloc(1155694, plant); // *You carefully pick some pods from the plant*
      engine.setGraphic(plant, PLANT[PLANT.length - 2]!);
      plant.set('grownAt', Date.now());
      by.give('coffee pod', 1);
    }

    // ---- the roasting pig on a spit --------------------------------------------------------

    const addons = () =>
      use<{
        fitProblem(
          by: Being,
          at: Required<Spot>,
          wall?: { dx: number; dy: number },
          raised?: number,
          anyFloor?: boolean,
        ): { problem: number } | { house: number };
        adopt(
          pieces: readonly Thing[],
          deed: string,
          house: number,
          by: Being | number,
          options: { answers: string; deedData?: Record<string, unknown> },
        ): void;
        takeOff(
          piece: Thing,
        ):
          | { deed: string; by: number; house: number; deedData?: Record<string, unknown> }
          | undefined;
        placedBy(piece: Thing): number | undefined;
        piecesOf(piece: Thing): Thing[];
      }>('addons');

    function usePigDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      pickFacingThen(by, PIG_FACING, (chosen) => {
        if (chosen === undefined || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
        const facing = chosen === 'south' ? PIG.south : PIG.east;
        by.tellCliloc(1062838); // Where would you like to place this decoration?
        by.pickThen((picked) => {
          const spot = picked?.spot ?? (picked?.thing?.spot ? { ...picked.thing.spot } : undefined);
          if (!spot || !deed.exists) return;
          const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? by.z };
          const logs = { ...at, x: at.x + facing.dx, y: at.y + facing.dy };
          let house: number | undefined;
          for (const piece of [at, logs]) {
            const fit = addons()?.fitProblem(by, piece, undefined, 0, true);
            if (!fit) return;
            if ('problem' in fit) return by.tellCliloc(fit.problem);
            house = fit.house;
          }
          if (house === undefined) return;
          const pig = shard.create('roasting pig on a spit', at);
          const pile = shard.create('roasting pig logs', logs);
          if (!pig || !pile) return void (pig?.remove(), pile?.remove());
          // A thing is made on the ground: on an upper floor each is put at the height chosen.
          pig.place(at);
          pile.place(logs);
          engine.setGraphic(pig, facing.pig);
          engine.setGraphic(pile, facing.logs);
          pig.set('nextEat', Date.now() + DAY);
          addons()?.adopt([pig, pile], 'roasting pig on a spit deed', house, by, {
            answers: 'huntmaster',
          });
          deed.remove();
        });
      });
    }

    function usePig(pig: Thing, by: Being): void {
      const at = pig.spot ? { map: pig.map ?? by.map, ...pig.spot } : undefined;
      if (!at || by.distanceTo(at) > 3) return by.tellCliloc(1019045); // I can't reach that.
      const house = engine.houseOf(pig);
      const houses = use<{
        isOwner?(who: Being, house: number): boolean;
        coOwns(who: Being, house: number): boolean;
      }>('houses');
      const owner =
        house && (houses?.isOwner?.(by, house.serial) ?? houses?.coOwns(by, house.serial));
      if (!owner && addons()?.placedBy(pig) !== by.serial) return by.tellCliloc(502092); // You must be in your house to do this.
      if (Number(pig.data['nextEat'] ?? 0) > Date.now()) return by.tellCliloc(1154555); // The pig is not quite ready for eating yet.
      by.give(Math.random() <= 0.6 ? 'pulled pork platter' : 'pulled pork sandwich', 1);
      by.tellCliloc(1154556, by, { hue: 0x35 }); // *You cut some meat from the roasting pig. It smells delicious!*
      pig.set('nextEat', Date.now() + WEEK);
    }

    /** An axe on the roasting pig: its deed back, for its house's owner or whoever placed it. */
    function chopped(by: Being, piece: Thing): void {
      const house = engine.houseOf(piece);
      const houses = use<{ coOwns(who: Being, house: number): boolean }>('houses');
      if (!((house && houses?.coOwns(by, house.serial)) || addons()?.placedBy(piece) === by.serial))
        return by.tellCliloc(502092); // You must be in your house to do this.
      const kept = addons()?.takeOff(piece);
      if (!kept) return;
      const deed = by.give(kept.deed, 1);
      for (const [key, value] of Object.entries(kept.deedData ?? {})) deed?.set(key, value);
    }

    /** A formal dining table placed in a house, dyed whole by a co-owner of it (Publish 95): undefined if the thing is no piece of one, else whether it was dyed. */
    function dyeTable(piece: Thing, by: Being, hue: number): boolean | undefined {
      if (!engine.era.atLeast('tol') || piece.graphic < 40295 || piece.graphic > 40318)
        return undefined;
      const pieces = addons()?.piecesOf(piece) ?? [];
      if (pieces.length < 2) return undefined;
      if (!piece.spot || by.distanceTo(piece.spot) > 2) {
        by.tellCliloc(500446); // That is too far away.
        return false;
      }
      const house = engine.houseAt({ map: piece.map ?? by.map, ...piece.spot });
      const houses = use<{ coOwns(who: Being, house: number): boolean }>('houses');
      if (!house || !houses?.coOwns(by, house.serial)) {
        by.tellCliloc(501023); // You must be the owner to use this item.
        return false;
      }
      for (const one of pieces) one.setHue(hue);
      return true;
    }

    /** A two-piece trophy's deed: which way it faces, then where, in one's own house. */
    function useTrophyDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const kill = deed.data['kill'] as Kill | undefined;
      const species = speciesOf(kill?.species);
      if (!kill || !species?.second) return;
      pickFacingThen(by, TROPHY_FACING, (chosen) => {
        if (chosen === undefined || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
        const south = chosen === 'south';
        const look = trophyLook(species, kill.kind);
        by.tellCliloc(1062838); // Where would you like to place this decoration?
        by.pickThen((picked) => {
          const spot = picked?.spot ?? (picked?.thing?.spot ? { ...picked.thing.spot } : undefined);
          if (!spot || !deed.exists) return;
          const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? by.z };
          const next = south ? { ...at, y: at.y - 1 } : { ...at, x: at.x + 1 };
          let house: number | undefined;
          for (const piece of [at, next]) {
            const fit = addons()?.fitProblem(by, piece, undefined, 0, true);
            if (!fit) return;
            if ('problem' in fit) return by.tellCliloc(fit.problem);
            house = fit.house;
          }
          if (house === undefined) return;
          const first = shard.create('hunt trophy piece', at);
          const other = shard.create('hunt trophy piece', next);
          if (!first || !other) return void (first?.remove(), other?.remove());
          first.place(at);
          other.place(next);
          engine.setGraphic(first, south ? look.south : look.east);
          engine.setGraphic(other, south ? species.second!.south : species.second!.east);
          for (const piece of [first, other]) {
            piece.set('cliloc', look.trophyCliloc);
            piece.set('hunter', deed.data['hunter']);
            piece.set('kill', { ...kill });
          }
          addons()?.adopt([first, other], 'hunt trophy deed', house, by, {
            answers: 'huntmaster',
            deedData: { kill: { ...kill }, hunter: deed.data['hunter'] },
          });
          deed.remove();
        });
      });
    }

    // ---- the Ranger's Guild's hall, for staff ---------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const displays = (): Thing[] =>
      (placed()?.things ?? []).flatMap((serial) => {
        const thing = shard.thing(serial);
        return thing?.exists && thing.kind === 'hunting display trophy' ? [thing] : [];
      });
    /** Each display's lines are of the month's best: told it has changed. */
    function refreshDisplays(): void {
      const rev = Number(store.get<number>('rev') ?? 0) + 1;
      store.set('rev', rev);
      for (const display of displays()) display.set('rev', rev);
    }

    function place(): number {
      const kept: Placed = placed() ?? { spawners: [], things: [] };
      let made = 0;
      for (const map of [0, 1]) {
        if (!engine.maps().some((one) => one.id === map && one.open)) continue;
        const at = { map, ...HUNTMASTER_AT };
        if (
          !engine.spawners(map).some((s) => s.kind === 'huntmaster' && s.x === at.x && s.y === at.y)
        ) {
          kept.spawners.push(
            engine.addSpawner({
              kind: 'huntmaster',
              count: 1,
              map,
              x: at.x,
              y: at.y,
              z: engine.standableZ(at) ?? at.z,
              range: 0,
              respawnSeconds: 300,
            }).id,
          );
          made++;
        }
        const fixed = (what: string | number, spot: Required<Spot>): Thing | undefined => {
          const thing = shard.create(what, spot);
          if (!thing) return undefined;
          thing.place(spot);
          thing.setFixed(true);
          kept.things.push(thing.serial);
          made++;
          return thing;
        };
        if (kept.things.some((serial) => shard.thing(serial)?.map === map)) continue;
        for (let i = 0; i < TABLES.count; i++) {
          fixed(TABLES.back, { map, x: TABLES.x + i, y: TABLES.y, z: 0 });
          fixed(TABLES.front, { map, x: TABLES.x + i, y: TABLES.y + 1, z: 0 });
        }
        if (engine.era.atLeast('tol'))
          for (const table of WEST_TABLES)
            fixed(table.graphic, { map, x: table.x, y: table.y, z: 0 });
        for (const species of SPECIES.filter(ofEra)) {
          if (!species.display) continue;
          const display = fixed('hunting display trophy', { map, ...species.display });
          if (!display) continue;
          if (display.graphic !== species.south) engine.setGraphic(display, species.south);
          display.set('species', species.key);
          display.set('cliloc', species.cliloc);
          if (species.second && species.display)
            fixed(species.second.south, {
              map,
              x: species.display.x,
              y: species.display.y - 1,
              z: species.display.z,
            });
        }
      }
      if (made > 0) store.set('placed', kept);
      return made;
    }

    function unplace(): number {
      const kept = placed();
      let taken = 0;
      for (const id of kept?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      for (const serial of kept?.things ?? []) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      for (const master of shard.everyone().filter(isHuntmaster)) engine.remove(master);
      store.delete('placed');
      return taken;
    }

    function status(): HuntStatus {
      const state = contest();
      const kept = placed();
      return {
        era: hs(),
        month: state.month,
        placed: {
          huntmasters: kept?.spawners.length ?? 0,
          things: (kept?.things ?? []).filter((serial) => shard.thing(serial)?.exists).length,
        },
        standing: shard.everyone().filter((one) => isHuntmaster(one) && !one.dead).length,
        leaders: SPECIES.filter(ofEra).map((species) => ({
          species: species.key,
          cliloc: species.cliloc,
          since: species.since,
          publish: species.publish,
          measuredBy: species.measuredBy,
          entries: (state.leaders[species.key] ?? []).map((entry) => ({
            ...entry,
            killed: new Date(entry.killed).toISOString(),
          })),
        })),
        unclaimed: Object.entries(state.unclaimed).map(([serial, points]) => ({
          serial: Number(serial),
          name: shard.nameOf(Number(serial)) ?? `#${serial}`,
          points,
        })),
        permits: permits().length,
        rewards: rewardsOfEra().map((one) => ({
          key: one.key,
          since: one.since,
          publish: one.publish,
          ...(one.recipe === undefined ? {} : { recipe: one.recipe }),
        })),
      };
    }

    function staff(action: HuntAction): string | { error: string } {
      if (!hs()) return { error: "The Huntmaster's Challenge is from High Seas on." };
      switch (action) {
        case 'place': {
          const made = place();
          return made > 0
            ? `Placed ${made} of the Huntmaster's Challenge's people and things.`
            : 'The Huntmaster and his trophies stand already, or Felucca and Trammel are not open.';
        }
        case 'remove':
          return `Took away ${unplace()} of the Huntmaster's Challenge's people and things.`;
        case 'end-month': {
          const ended = endMonth();
          return `The month ${ended.month} is ended: ${ended.winners} leading kills earned a point.`;
        }
        case 'reset': {
          const state = contest();
          state.leaders = {};
          keep(state);
          refreshDisplays();
          return "This month's leading kills are cleared, with no points given.";
        }
        default:
          return { error: 'Say the action: place, remove, end-month or reset.' };
      }
    }

    command('huntmaster', {
      access: 'admin',
      usage: 'huntmaster [place | remove | endmonth | reset]',
      help: "says how the Huntmaster's Challenge stands; place puts the Huntmaster and the trophy display in Skara Brae's Ranger's Guild on Felucca and Trammel (remove takes them away); endmonth ends the month's contest now; reset clears its leads",
      run(by, args) {
        const word = args[0];
        if (word) {
          const action = word === 'endmonth' ? 'end-month' : (word as HuntAction);
          const said = staff(action);
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        const s = status();
        const leads = s.leaders.filter((one) => one.entries.length > 0);
        by.tell(
          `Huntmaster's Challenge, ${s.month}: ${s.standing} Huntmaster(s) standing; ${s.permits} permit(s) out; ${
            leads.length === 0
              ? 'no kills handed in'
              : leads
                  .map(
                    (one) =>
                      `${one.species} ${one.entries[0]!.measurement} (${one.entries.map((e) => e.name).join(', ')})`,
                  )
                  .join('; ')
          }; ${s.unclaimed.length} with points to claim.`,
        );
      },
    });

    provide('huntmaster', {
      usePermit,
      trophyFromPermit,
      lines,
      useTitleDeed,
      useHorn,
      useTrophyDeed,
      dyeTable,
      usePlant,
      usePigDeed,
      usePig,
      cutDish,
      eat,
      chopped,
      menu,
      status,
      staff,
    } satisfies Huntmaster);
  },
  {
    about:
      "The Huntmaster's Challenge, from High Seas' Publish 88: hunting permits from the Huntmaster of Skara Brae's Ranger's Guild, kills measured and handed in for the month's records, and the rewards of the month's best; Time of Legends' and Endless Journey's beasts and rewards in their eras.",
    since: 'hs',
  },
);
