import {
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { earnedBy } from '../../items/_artifacts.ts';
import { confirmThen, previews, reader, windowKind } from '../../_ui/index.ts';
import {
  chooseRingSkill,
  claimQuestion,
  ringPreviews,
  showRewardsList,
  showTurnIn,
  tradePreviews,
  type RewardRow,
} from '../_turn-in.ts';
import { GEMS } from '../bulk-orders/_data.ts';
import { HEAD_DROP, isAutomaton } from './_automatons.ts';
import {
  BANNERS,
  BARRIER,
  BARRIER_PIECES,
  BARRIER_SINK,
  CHESTS,
  CHEST_FILL,
  CIRCUIT,
  DOCKS,
  DOOR,
  DOOR_OPEN_MINUTES,
  HAL,
  JOURNALS,
  KOTL_ARTIFACT,
  KOTL_HUE,
  KOTL_SEASON,
  PADS,
  POWERED,
  PUZZLE,
  REWARDS,
  RING_BONUS,
  RING_SKILLS,
  SHOCK,
  SIGHT_BLOCKER,
  SIGHT_BLOCKERS,
  SIMULATION,
  STATIONS,
  STATION_FLOOR,
  STATION_PIECES,
  STATION_PLAIN,
  STATUE_DELAY,
  STATUE_POINTS,
  STATUE_RANGE,
  STATUE_WAKE,
  SWITCHES,
  SWITCH_LIT,
  SWITCH_THROWN,
  TER_MUR,
  TILES_PER_ROW,
  TILES_SHUFFLE_HOURS,
  TILE_ROWS,
  WHEELS,
  WHEELS_HOURS,
  artifactChance,
  chestBudget,
  countGain,
  inKotlCity,
  type At,
} from './_data.ts';
import { creatureBudget } from '../../items/_loot-revamp.ts';
import { propertyOf } from '../../items/_properties.ts';
import {
  eventSeason,
  seasonOf,
  seasonSettings,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';

/**
 * The Treasures of Kotl City, from Time of Legends: Publish 94 (10 August
 * 2016). "The ruins of the Kotl City have been discovered in the Valley of
 * Eodon", below the pyramid off the road between the Barako's and the
 * Urali's villages. "Creatures killed within the Kotl City have a chance of
 * dropping 'Artifacts of the Kotl'", which Hal the Researcher, at the way
 * in, takes for rewards. Publish 95 (17 November 2016) deactivated "the 'Kotl
 * Artifact' portion of this event": "Existing reward points can still be
 * redeemed for rewards. This is a seasonal event and will return next
 * Halloween."
 *
 * The city stands from Time of Legends on wherever Ter Mur is open (placed
 * within a minute; staff may take it away and lay it again):
 *
 * - **Its ways in** (_data.ts): from the road down to the city's gate
 *   and back; from its far end back to the gate; from beyond the rock
 *   barrier down to the power cores' room; from its centre to its southern
 *   halls. With the pets standing by.
 * - **The circuit**: ten switches in a row. A circuit asks five to ten of
 *   them, in an order of its own; the right one next is thrown ("*You
 *   activate the switch!*", 1157028), a wrong one shocks its thrower with 100
 *   to 150 of energy (1157029) and, after more than five wrongs in a row, by
 *   chance a new circuit is laid (1157031). The last one thrown unseals the
 *   door to the Time Room for five minutes (1157019); then it is sealed, its
 *   switches lit again and a new circuit laid. A sealed door says so
 *   (1157017).
 * - **The Wheels of Time** in the Time Room, set in motion (1157020; once,
 *   1157021, until they stop), sink the rock barrier into the ground for two
 *   hours. Beyond it, five rows of energy tiles thirteen long: each shocks a
 *   player, or a player's pet, stepping on it with 100 to 150 of energy, but
 *   for one tile of each row, chosen again every two hours. Blockers of
 *   sight keep the corridor unseen from without.
 * - **The power core docking stations**, eight, in the room below: a stasis
 *   chamber power core set in one powers it (1157025 if it is already; one
 *   takes only cores, 1157024), and once all eight are powered **the Great
 *   Battle simulation** begins (1157026 to all in the city): spectral Kotl
 *   and myrmidex warriors appear about the city's centre, ten at once and
 *   two more at each of seven levels, each level ended by twenty kills and
 *   two more a level; each warrior on the city's built floor of the
 *   thickset build. It ends after its last level or an hour, or when the
 *   Wheels stop: the warriors left go, the cores are spent, the barrier
 *   rises and the Wheels may be set again.
 * - **The regal chests**, ten, hidden about the city: Detecting Hidden of 80
 *   to 100 finds one where it is searched for, and one of 80 or more passing
 *   within four tiles may notice it. Locked (80 to 89, to 90) and trapped
 *   (100); ten to fifteen minutes after one is opened it is hidden and laid
 *   again: gems, gold, and by chance a stasis chamber power core, a card of
 *   Semidar, an inoperative automaton head, an Artifact of the Kotl (while
 *   the event runs) and one of Dr. Spector's journals or the histories of
 *   the Great Work (each read from the pack).
 * - **The automaton statues**, seventeen at three spots: a player coming
 *   within five tiles may wake one (half the time), a Kotl automaton that
 *   goes for them; slain, its statue is gone, and one stands again a minute
 *   or two later. One slain in the city, wild, leaves an inoperative
 *   automaton head a tenth of the time (the publish says heads are "Recovered
 *   from Automatons in the Kotl City", and gives no number).
 * - **Hal the Researcher** at the way in: "Artifacts of the Kotl City
 *   Trader".
 *
 * **The event**, while the "Treasures of Kotl City" setting says (off, the
 * default; on; or in season, from 1 October for sixty days, as the reference
 * server has it, both of which staff may change): a creature slain in the
 * city (not a pet nor summoned) adds, for each living player with a right to
 * its loot, half its fame (four times that in the simulation), more by the
 * square root of their luck in a hundred, to their count; the chance is
 * then 0.000863 x 10^(count / 235,000). One found ("For your valor in
 * combating the fallen beast, a special artifact has been bestowed on you",
 * 1062317) begins the count again: a random weapon, armour, shield or jewel
 * of the random item generator, of the creature's budget (100 at least) and
 * its finder's luck, named "of the Kotl" (1156900) and coloured 2591; in the
 * pack, or the bank (1079730), or at their feet (1072523). Hal's "Turn In
 * Artifacts of the Kotl" (1155592) takes them from the pack, a point each
 * (1156902), only while it runs; with none he says 1156903.
 *
 * **Hal's rewards** (1156988), "Claim Rewards" (1155593) or a double-click,
 * whenever he stands: each confirmed and paid for only once it is in the
 * pack (1073621; else 1074361, nothing taken; too few points 1073122): the
 * skeletal hangman, which names its placer (1156983), and the Kotl
 * sacrificial altar, add-ons of a house (10 each); a blackrock moonstone
 * (10); the recipes of the Kotl black rod (170), Dr. Spector's lenses (457)
 * and the Kotl automaton (458), 10 each; an automaton actuator (5); three
 * reward titles (10 each); the six tribes' banners (20 each), each turned
 * from the pack between facing west and north; Katalkotl's Ring (Resisting
 * Spells +10, Meditation +10, Hit Point Regeneration 5, Mana Regeneration 3,
 * Spell Damage Increase 20, and +20 to one of Magery, Necromancy, Bushido,
 * Chivalry, Ninjitsu and Mysticism, chosen with a double-click); the Talons
 * and the Boots of Escaping (Dexterity +4, Stamina Regeneration 1), 50 each.
 *
 * Staff: "[kotlcity", the panel's World page and the "kotl-city" service.
 * Told: kotl-city.artifact, .turned-in, .reward, .placed, .removed,
 * .unsealed, .simulation (begun or ended). Kept: each player's points and
 * count (on the character), what is placed and how each part stands (the
 * store).
 *
 * Mended from the reference server: the points are paid for a reward only
 * once it is in the pack (there they were taken either way); an opened
 * chest is laid again when its time is up (there only at a world save); an
 * automaton slain outside the city still frees its statue; the simulation's
 * warriors go when it ends (there they stayed). Not followed: the switch's
 * words of a "shocked state" that leaves one "vulnerable to more energy
 * damage", which nothing gives a number for and the reference server does
 * not do. A simulation under way when the server stops carries on as it
 * starts again: its level, kills, end and docked cores are kept, and its
 * warriors (not saved) are raised again for its level.
 */

/** What this system offers under the name "kotl-city". */
export interface KotlCity {
  /** Whether the event runs now: its setting, its season, and the city being of the world. */
  running(): boolean;
  /** Lays the city's fixtures, chests and Hal: how many things. Nothing where Ter Mur is not open, or before Time of Legends. */
  place(): number;
  /** Takes them all away: how many. */
  remove(): number;
  status(): KotlStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  giveArtifact(to: Being, budget: number): Thing | undefined;
  isArtifact(thing: Thing): boolean;
  turnIn(hal: Being, by: Being): void;
  showRewards(hal: Being, by: Being): void;
  claim(by: Being, key: string): Thing | undefined;
  make(into: Thing, key: string): Thing | undefined;
  describe(saved: Readonly<Record<string, unknown>>): { points: number; count: number };
  menu(
    viewer: Being,
    target: Being,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  useSwitch(thing: Thing, by: Being): void;
  useDoor(door: Thing, by: Being): void;
  useWheels(wheels: Thing, by: Being): void;
  stepTile(tile: Thing, who: Being): void;
  dock(dock: Thing, given: Thing, by: Being): boolean;
  reveal(by: Being, at: Spot, range: number): number;
  readJournal(journal: Thing, by: Being): void;
  useRing(ring: Thing, by: Being): void;
  useTitleDeed(deed: Thing, by: Being): void;
  turnBanner(banner: Thing, by: Being): void;
  /** Whom a skeletal hangman is of: whoever placed it, by name. */
  hangmanName(piece: Thing): string | undefined;
  ownsKinds(): readonly string[];
  seasonalEvent(): SeasonalEvent;
}

export interface KotlStatus {
  setting: string;
  running: boolean;
  season: { starts: string; days: number };
  placed: boolean;
  /** Taken away by staff: it stays away, over restarts too, until staff place it again. */
  removed: boolean;
  hal: boolean;
  /** The circuit: the switches it asks in order (0 the westmost), how many are thrown, and until when the door is unsealed. */
  circuit: { order: number[]; thrown: number; unsealedUntil: string | null };
  wheels: { turning: boolean; until: string | null };
  tiles: { safe: number[]; shuffleAt: string | null };
  stations: { powered: number; of: number };
  simulation: { active: boolean; level: number; kills: number; out: number; endsAt: string | null };
  chests: { serial: number; hidden: boolean; locked: boolean; refillAt: string | null }[];
  statues: { at: { x: number; y: number }; standing: number; awake: number; of: number }[];
  players: { serial: number; name: string; points: number; count: number; chance: number }[];
}

interface Kept {
  points?: number;
  count?: number;
}
interface Placed {
  things: number[];
  spawner?: number;
  door?: number;
  switches: number[];
  wheels?: number;
  barrier: number[];
  rows: number[][];
  stations: { pieces: number[]; docks: number[] }[];
  chests: number[];
}
interface Circuit {
  order: number[];
  index: number;
  fails: number;
  /** When the door seals again, while it is unsealed (ms). */
  until?: number;
}
interface Simulation {
  active: boolean;
  level: number;
  kills: number;
  endsAt: number;
  out: number[];
}
interface Statues {
  /** Each point's statues standing, and the automatons awake from them by the statue's serial. */
  points: { statues: number[]; next?: number }[];
  awake: Record<string, number>;
}
interface LootRevamp {
  generate(
    thing: Thing,
    options: { budget: number; luck?: number; prefix?: number; suffix?: number },
  ): void;
  clear(thing: Thing): void;
  luckOf(who: Being): number;
}
interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
  ): Thing | undefined;
}
interface Locks {
  lock(chest: Thing, strength?: number, hardest?: number): void;
  isLocked(thing: Thing): boolean;
  trap(chest: Thing, harm: number, poison?: number): void;
  watch(hooks: { picked?(chest: Thing, by: Being): void; unlocked?(chest: Thing): void }): void;
}
interface Combat {
  harm(target: Being, amount: number, kinds: Partial<Record<ResistKind, number>>, by?: Being): void;
}

const KEPT = 'kotlCity';
const NEAR_HAL = 8;
const SPEAK_EVERY = 25_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const SHUTS_AFTER_SECONDS = 20;
const JOURNAL_WINDOW = windowKind(0x7d, import.meta.url, "a journal of Kotl City's");
const TURN_IN_WINDOW = windowKind(0x7f6c, import.meta.url, "Hal's turn-in");
const REWARDS_WINDOW = windowKind(0x7f6d, import.meta.url, "Hal's rewards");
const CLAIM_WINDOW = windowKind(0x7f6e, import.meta.url, "a reward of Hal's claimed");
const RING_WINDOW = windowKind(0x7f6f, import.meta.url, "Katalkotl's Ring's skill");
const RING_SURE_WINDOW = windowKind(0x7f70, import.meta.url, "Katalkotl's Ring's skill asked");

/** The rewards as Hal's list shows them. */
const REWARD_ROWS: readonly RewardRow<string>[] = REWARDS.map((one) => ({
  key: one.key,
  graphic: one.graphic,
  hue: one.hue,
  name: { cliloc: one.cliloc },
  cost: one.cost,
}));
const TURN_IN = {
  title: { cliloc: 1155592 }, // Turn In Artifacts of the Kotl
  intro: { cliloc: 1154520 }, // Click a minor artifact to turn in for reward points.
  verb: 'Turn in',
};
const REWARDS_TITLE = { cliloc: 1156988 }; // Artifacts of the Kotl
const claimOf = (reward: { cost: number; graphic: number; hue?: number }) =>
  claimQuestion({ kind: CLAIM_WINDOW, text: `It costs ${reward.cost} points.`, reward });

tradePreviews('kotl city hal', {
  turnIn: { ...TURN_IN, graphics: [0x13b9, 0x1f09, 0x1b76], kind: TURN_IN_WINDOW },
  rewards: { title: REWARDS_TITLE, rewards: REWARD_ROWS, kind: REWARDS_WINDOW },
  claim: claimOf,
  description:
    'Hal of Kotl City: Artifacts of the Kotl turned in for points, his rewards for them, and a reward claimed.',
  file: import.meta.url,
});
ringPreviews('katalkotls ring', {
  skills: RING_SKILLS,
  bonus: RING_BONUS,
  kinds: [RING_WINDOW, RING_SURE_WINDOW],
  description:
    "Katalkotl's Ring: the third skill it is to give a bonus to, and whether they are sure.",
  file: import.meta.url,
});

/** A journal of the city's (the game's own window): its page, its title and its words. */
const journalSheet = (journal: { title: number; body: number }) =>
  reader({
    width: 500,
    height: 640,
    at: [10, 10],
    frame: 0,
    kind: JOURNAL_WINDOW,
    picture: { picture: 0x761c, x: 0, y: 0 },
    title: { x: 50, y: 20, cliloc: 1154645, args: `#${journal.title}`, width: 450, height: 20 },
    body: { x: 95, y: 50, cliloc: journal.body, width: 380, height: 600, scroll: true },
  });

previews(
  'kotl city journal',
  { "Dr. Spector's journal": () => journalSheet(JOURNALS[1]!) },
  {
    description:
      "A journal found in Kotl City, read from the pack: Dr. Spector's, or the Great Work's.",
    file: import.meta.url,
  },
);

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

export default system(
  'kotl-city',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    command,
    every,
    after,
    onDeath,
    onArrive,
    forbid,
  }) => {
    const mine = settings(
      seasonSettings(
        'Treasures of Kotl City',
        'The Treasures of Kotl City of Time of Legends (Publish 94): while it runs, creatures slain in Kotl City give Artifacts of the Kotl, which Hal the Researcher takes for reward points. The city itself, its puzzles and its rewards stand either way.',
        KOTL_SEASON,
      ),
    );

    // The time of its own timers, in milliseconds: the world's, as the game's clock runs on from the moment the
    // scripts were read. Its season is the scheduler's (eventSeason), by the world's clock in the shard's time zone.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const tol = (): boolean => engine.era.atLeast('tol');
    const terMurOpen = (): boolean => engine.maps().some((map) => map.id === TER_MUR && map.open);
    const season = () => seasonOf(mine, KOTL_SEASON);
    const { running } = eventSeason(engine, {
      name: 'treasures of kotl city',
      title: 'The Treasures of Kotl City: Artifacts of the Kotl from its creatures',
      mode: () => mine.running,
      season,
      allowed: () => tol() && terMurOpen(),
      file: import.meta.url,
    });

    const kept = (saved: Readonly<Record<string, unknown>>): Kept =>
      (saved[KEPT] as Kept | undefined) ?? {};
    const keep = (who: Being, change: Kept): void => {
      const next = { ...kept(who.saved), ...change };
      who.save(KEPT, (next.points ?? 0) === 0 && (next.count ?? 0) === 0 ? undefined : next);
    };
    const describe = (saved: Readonly<Record<string, unknown>>) => ({
      points: kept(saved).points ?? 0,
      count: kept(saved).count ?? 0,
    });

    const lootRevamp = (): LootRevamp | undefined => use<LootRevamp>('loot-revamp');
    const luckOf = (who: Being): number =>
      lootRevamp()?.luckOf(who) ?? Math.max(0, propertyOf(who, 'luck'));
    const harm = (target: Being, amount: number): void => {
      const combat = use<Combat>('combat');
      if (combat) combat.harm(target, amount, { energy: 100 });
      else target.damage(amount);
    };
    const shock = (who: Being): void => {
      harm(who, between(SHOCK[0], SHOCK[1]));
      who.effect(0x3818, { speed: 1, duration: 11 });
      who.sound(0x665);
    };
    const here = (at: At): Required<Spot> => ({ ...at });
    const thingOf = (serial: number | undefined): Thing | undefined => {
      const thing = serial === undefined ? undefined : shard.thing(serial);
      return thing?.exists ? thing : undefined;
    };

    // ---- the Artifacts of the Kotl ----------------------------------------------------------------

    const isArtifact = (thing: Thing): boolean => thing.data['crest'] === 'kotl';

    /** An Artifact of the Kotl, made in a container or given to someone (their pack, else their bank, else at their feet). */
    function makeArtifact(
      into: Thing,
      budget: number,
      luck: number,
      by?: Being,
    ): Thing | undefined {
      const magic = use<MagicItems>('magic-items');
      const revamp = lootRevamp();
      if (!magic || !revamp) return undefined;
      const made = magic.make(into, { properties: 5, intensity: [50, 100] }, by);
      if (!made) return undefined;
      revamp.clear(made);
      revamp.generate(made, {
        budget: Math.max(KOTL_ARTIFACT.leastBudget, budget),
        luck,
        prefix: 0,
        suffix: 0,
      });
      made.setHue(KOTL_ARTIFACT.hue);
      made.set('crest', 'kotl');
      made.set('nameLine', { cliloc: KOTL_ARTIFACT.cliloc, args: `#${made.label}` });
      return made;
    }

    function giveArtifact(to: Being, budget: number): Thing | undefined {
      let where: 'pack' | 'bank' | 'ground' = 'pack';
      const luck = luckOf(to);
      let made =
        to.pack && to.pack.fits(0x1f09, 1) ? makeArtifact(to.pack, budget, luck, to) : undefined;
      if (!made && to.bankBox.fits(0x1f09, 1)) {
        made = makeArtifact(to.bankBox, budget, luck, to);
        where = 'bank';
      }
      if (!made && to.pack) {
        made = makeArtifact(to.pack, budget, luck, to);
        if (made) {
          made.place({ map: to.map, x: to.x, y: to.y, z: to.z });
          where = 'ground';
        }
      }
      if (!made) return undefined;
      to.sound(0x5b4);
      to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      if (where === 'bank') to.tellCliloc(1079730); // The item has been placed into your bank box.
      if (where === 'ground') to.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      shard.emit('artifact', {
        ...engine.describe(to),
        serial: made.serial,
        graphic: made.graphic,
        where,
      });
      return made;
    }

    onDeath((victim, killer) => {
      if (victim.isPlayer) return;
      // A warrior of the simulation counts four times: known before its death is noted.
      const simulated = simulation().out.includes(victim.serial);
      noteDeath(victim);
      if (!running() || !inKotlCity(victim.map, victim.x, victim.y)) return;
      if (victim.masterSerial !== undefined || victim.summoned || victim.noKillAwards) return;
      const fame = victim.natural?.fame ?? 0;
      if (fame <= 0) return;
      const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
        victim,
      );
      for (const who of earnedBy(victim, killer, shard, rights, true)) {
        const count = (kept(who.saved).count ?? 0) + countGain(fame, luckOf(who), simulated);
        if (artifactChance(count) > Math.random()) {
          if (giveArtifact(who, creatureBudget(fame, victim.kind))) {
            keep(who, { count: 0 });
            continue;
          }
        }
        keep(who, { count });
      }
    });

    // ---- Hal: turning in and the rewards ---------------------------------------------------------

    const isHal = (who: Being): boolean => !who.isPlayer && who.kind === 'hal';
    const artifactsIn = (by: Being): Thing[] =>
      (by.pack?.contents() ?? []).filter(
        (thing) => isArtifact(thing) && thing.container?.serial === by.pack?.serial,
      );

    function turnIn(hal: Being, by: Being): void {
      if (by.dead || !by.isPlayer) return;
      const found = running() ? artifactsIn(by) : [];
      if (found.length === 0) return void by.tellCliloc(1156903, hal); // Bring me items of the Kotl and I will reward you with valuable items.
      showTurnIn(by, {
        kind: TURN_IN_WINDOW,
        ...TURN_IN,
        things: () => (by.dead || !by.isPlayer ? undefined : running() ? artifactsIn(by) : []),
        closed: () => void by.tellCliloc(1156903, hal),
        hand: (thing) => {
          if (!running() || !thing.exists || thing.container?.serial !== by.pack?.serial)
            return false;
          if (hal.gone || by.distanceTo(hal) > 7) {
            by.tellCliloc(500446); // That is too far away.
            return false;
          }
          const points = (kept(by.saved).points ?? 0) + 1;
          keep(by, { points });
          thing.remove();
          by.tellCliloc(1156902, undefined, { args: String(points) }); // You have turned in ~1_COUNT~ artifacts of the Kotl
          shard.emit('turned-in', { ...engine.describe(by), points });
          return artifactsIn(by).length > 0;
        },
      });
    }

    function showRewards(hal: Being, by: Being): void {
      if (!tol() || !by.isPlayer || by.dead || by.distanceTo(hal) > 5) return;
      showRewardsList<string>(by, {
        kind: REWARDS_WINDOW,
        view: () => ({
          title: REWARDS_TITLE,
          points: kept(by.saved).points ?? 0,
          rewards: REWARD_ROWS,
        }),
        chosen: (key) => {
          const reward = REWARDS.find((one) => one.key === key);
          if (!reward) return;
          confirmThen(by, claimOf(reward), (yes) => {
            if (yes && !hal.gone && by.distanceTo(hal) <= 7) claim(by, reward.key);
          });
        },
      });
    }

    /** Makes a reward's thing into a container: a recipe of its number, a deed of its title, a banner of its tribe. */
    function make(into: Thing, key: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !into.fits(reward.graphic, 1)) return undefined;
      const made = into.add(reward.kind, 1, { apart: true });
      if (!made) return undefined;
      if (reward.recipe !== undefined) made.set('recipe', reward.recipe);
      if (reward.title !== undefined) made.set('title', reward.title);
      if (reward.banner !== undefined) {
        engine.setGraphic(made, reward.banner);
        made.set('cliloc', reward.banner + 1084024);
      }
      return made;
    }

    function claim(by: Being, key: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !tol()) return undefined;
      const now = kept(by.saved).points ?? 0;
      if (now < reward.cost) return void by.tellCliloc(1073122); // You don't have enough points for that!
      const made = by.pack ? make(by.pack, key) : undefined;
      if (!made) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      keep(by, { points: now - reward.cost });
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      by.sound(0x5a7);
      shard.emit('reward', { ...engine.describe(by), reward: key, cost: reward.cost });
      return made;
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (!tol() || !isHal(target) || !viewer.isPlayer) return [];
      return [
        {
          cliloc: 1155592, // Turn In Artifacts of the Kotl
          range: 2,
          enabled: running() && artifactsIn(viewer).length > 0,
          run: () => turnIn(target, viewer),
        },
        { cliloc: 1155593, range: 2, run: () => showRewards(target, viewer) }, // Claim Rewards
      ];
    }

    const beingTooltip = (who: Being): readonly TooltipLine[] =>
      tol() && isHal(who) ? [{ cliloc: 1157038 }] : []; // Artifacts of the Kotl City Trader

    // ---- the reward things ---------------------------------------------------------------------

    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);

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

    function useRing(ring: Thing, by: Being): void {
      if (!inPack(ring, by) || !by.isPlayer || ring.data['ringSkill'] !== undefined) return;
      chooseRingSkill(by, {
        skills: RING_SKILLS,
        bonus: RING_BONUS,
        kinds: [RING_WINDOW, RING_SURE_WINDOW],
        then: (skill) => {
          if (!ring.exists || ring.data['ringSkill'] !== undefined) return;
          const bonuses = {
            ...((ring.data['skillBonuses'] as Record<string, number> | undefined) ?? {}),
          };
          bonuses[skill] = (bonuses[skill] ?? 0) + RING_BONUS;
          ring.set('skillBonuses', bonuses);
          ring.set('ringSkill', skill);
          by.showAfresh();
        },
      });
    }

    /** A banner turned from the pack: west to north and back. */
    function turnBanner(banner: Thing, by: Being): void {
      if (!inPack(banner, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const north = BANNERS.find(
        (one) => one.west === banner.graphic || one.west - 1 === banner.graphic,
      );
      if (!north) return;
      const next = banner.graphic === north.west ? north.west - 1 : north.west;
      engine.setGraphic(banner, next);
      banner.set('cliloc', next + 1084024);
    }

    function hangmanName(piece: Thing): string | undefined {
      const by = use<{ placedBy(piece: Thing): number | undefined }>('addons')?.placedBy(piece);
      return by === undefined ? undefined : shard.nameOf(by);
    }

    function readJournal(journal: Thing, by: Being): void {
      if (!inPack(journal, by)) return;
      const which = JOURNALS.find((one) => one.kind === journal.kind);
      if (!which) return;
      journalSheet(which).showThen(by, () => {});
    }

    // ---- what is placed ------------------------------------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const circuit = (): Circuit =>
      store.get<Circuit>('circuit') ?? { order: [], index: 0, fails: 0 };
    const simulation = (): Simulation =>
      store.get<Simulation>('simulation') ?? {
        active: false,
        level: 0,
        kills: 0,
        endsAt: 0,
        out: [],
      };

    function fixed(what: string | number, at: Required<Spot>, hue?: number): Thing | undefined {
      const thing = shard.create(what, at);
      if (!thing) return undefined;
      thing.place(at);
      thing.setFixed(true);
      if (hue) thing.setHue(hue);
      return thing;
    }

    function place(): number {
      if (placed() || !tol() || !terMurOpen()) return 0;
      store.delete('removed');
      const all: number[] = [];
      const note = (thing: Thing | undefined): number | undefined => {
        if (!thing) return undefined;
        all.push(thing.serial);
        return thing.serial;
      };
      const door = note(fixed('kotl door', here(DOOR), KOTL_HUE));
      if (door !== undefined) thingOf(door)?.set('locked', true);
      const switches = Array.from({ length: SWITCHES }, (_, i) =>
        note(fixed('kotl switch', { ...PUZZLE, x: PUZZLE.x + i })),
      ).filter((serial): serial is number => serial !== undefined);
      switches.forEach((serial, i) => thingOf(serial)?.set('switch', i));
      const wheels = note(fixed('wheels of time', here(WHEELS)));
      const barrier = BARRIER_PIECES.flatMap(([graphic, dx, dy, dz]) => {
        const serial = note(
          fixed(
            graphic,
            { ...BARRIER, x: BARRIER.x + dx, y: BARRIER.y + dy, z: BARRIER.z + dz },
            KOTL_HUE,
          ),
        );
        thingOf(serial)?.set('rise', BARRIER.z + dz);
        return serial === undefined ? [] : [serial];
      });
      for (const at of SIGHT_BLOCKERS)
        thingOf(note(fixed(SIGHT_BLOCKER, here(at))))?.setHidden(true);
      const rows = TILE_ROWS.map((start) =>
        Array.from({ length: TILES_PER_ROW }, (_, i) =>
          note(fixed('kotl energy tile', { ...start, y: start.y + i })),
        ).filter((serial): serial is number => serial !== undefined),
      );
      const stations = STATIONS.map((at, index) => {
        const pieces = [
          ...STATION_PIECES.map(([graphic, dx, dy, dz, cliloc]) => {
            const piece = fixed(
              graphic,
              { ...at, x: at.x + dx, y: at.y + dy, z: at.z + dz },
              STATION_PLAIN.has(graphic) ? 0 : KOTL_HUE,
            );
            if (piece && cliloc) piece.set('cliloc', cliloc);
            return note(piece);
          }),
          note(
            fixed(STATION_FLOOR[0], {
              ...at,
              x: at.x + STATION_FLOOR[1],
              y: at.y + STATION_FLOOR[2],
            }),
          ),
        ].filter((serial): serial is number => serial !== undefined);
        const docks = DOCKS.flatMap(([dx, dy, dz]) => {
          const dock = fixed(
            'power core dock',
            { ...at, x: at.x + dx, y: at.y + dy, z: at.z + dz },
            KOTL_HUE,
          );
          dock?.set('station', index);
          const serial = note(dock);
          return serial === undefined ? [] : [serial];
        });
        return { pieces, docks };
      });
      const chests = CHESTS.flatMap(({ at, graphic }) => {
        const chest = fixed('kotl regal chest', here(at), KOTL_HUE);
        if (!chest) return [];
        if (graphic !== chest.graphic) engine.setGraphic(chest, graphic);
        fill(chest);
        note(chest);
        return [chest.serial];
      });
      const spawner = engine.addSpawner({
        kind: 'hal',
        count: 1,
        ...HAL,
        range: 0,
        respawnSeconds: 300,
      }).id;
      store.set('placed', {
        things: all,
        spawner,
        ...(door !== undefined ? { door } : {}),
        switches,
        ...(wheels !== undefined ? { wheels } : {}),
        barrier,
        rows,
        stations,
        chests,
      } satisfies Placed);
      newCircuit();
      shuffleTiles();
      store.set('statues', { points: STATUE_POINTS.map(() => ({ statues: [] })), awake: {} });
      tendStatues(true);
      const made = all.length + statueCount() + 1;
      shard.emit('placed', { made });
      return made;
    }

    function remove(): number {
      const was = placed();
      endSimulation(false);
      let taken = 0;
      if (was?.spawner !== undefined && engine.removeSpawner(was.spawner)) taken++;
      const statues = store.get<Statues>('statues');
      for (const serial of [
        ...(was?.things ?? []),
        ...(statues?.points.flatMap((one) => one.statues) ?? []),
      ]) {
        const thing = thingOf(serial);
        if (thing && !thing.container && !thing.holder) {
          thing.remove();
          taken++;
        }
      }
      for (const serial of Object.values(statues?.awake ?? {})) {
        // A kept serial is its automaton's while it lives, through a restart too.
        const automaton = shard.creature(serial, 'kotl automaton');
        if (automaton && !automaton.dead && automaton.masterSerial === undefined)
          engine.remove(automaton);
      }
      // Taken away on purpose: not laid again by the clock until staff place it.
      store.set('removed', true);
      for (const key of [
        'placed',
        'circuit',
        'simulation',
        'statues',
        'wheelsUntil',
        'tilesAt',
        'refills',
      ])
        store.delete(key);
      if (was) shard.emit('removed', { taken });
      return taken;
    }

    // ---- the ways in --------------------------------------------------------------------------

    const pads = new Map(PADS.map((pad) => [`${pad.from.x},${pad.from.y}`, pad]));
    onArrive((who) => {
      if (who.map !== TER_MUR || !placed()) return;
      if (who.isPlayer) {
        const pad = pads.get(`${who.x},${who.y}`);
        // A ghost goes by them as the living do: one fallen in the city walks out to Hal.
        if (pad && Math.abs(pad.from.z - who.z) <= 12) {
          const from = { map: who.map, x: who.x, y: who.y, z: who.z };
          if (engine.teleport(who, pad.to))
            use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
          return;
        }
      }
      if (!who.isPlayer) return;
      halSpeaks(who);
      noticeChests(who);
      wakeStatues(who);
    });

    // ---- the circuit and the Time Room's door ----------------------------------------------------

    function newCircuit(): void {
      const left = Array.from({ length: SWITCHES }, (_, i) => i);
      const order: number[] = [];
      const count = between(CIRCUIT[0], CIRCUIT[1]);
      while (order.length < count) order.push(left.splice(random(left.length), 1)[0]!);
      store.set('circuit', { order, index: 0, fails: 0 } satisfies Circuit);
      for (const serial of placed()?.switches ?? []) {
        const one = thingOf(serial);
        if (one && one.graphic !== SWITCH_LIT) {
          engine.setGraphic(one, SWITCH_LIT);
          if (one.spot) engine.soundAt({ map: TER_MUR, ...one.spot }, 0x051);
        }
      }
    }

    const door = (): Thing | undefined => thingOf(placed()?.door);
    function sealDoor(): void {
      const shut = door();
      if (shut) {
        if (engine.doorIsOpen(shut)) engine.swingDoor(shut);
        shut.set('locked', true);
      }
      newCircuit();
    }

    function useSwitch(thing: Thing, by: Being): void {
      if (!thing.spot || by.map !== TER_MUR || by.distanceTo({ map: TER_MUR, ...thing.spot }) > 2)
        return;
      const state = circuit();
      if (state.until !== undefined || thing.graphic !== SWITCH_LIT) return;
      const index = Number(thing.data['switch'] ?? -1);
      if (index === state.order[state.index]) {
        engine.setGraphic(thing, SWITCH_THROWN);
        engine.soundAt({ map: TER_MUR, ...thing.spot }, 0x051);
        by.tellCliloc(1157028, by, { hue: 1154 }); // *You activate the switch!*
        if (state.index + 1 >= state.order.length) {
          const unsealed = door();
          unsealed?.set('locked', false);
          by.tellCliloc(1157019, by, { hue: 1154 }); // *You hear a low hum as the door to the Time Room unseals...*
          by.sound(0x667);
          store.set('circuit', {
            ...state,
            index: state.index + 1,
            fails: 0,
            until: clock() + DOOR_OPEN_MINUTES * MINUTE,
          });
          shard.emit('unsealed', { ...engine.describe(by) });
          return;
        }
        store.set('circuit', { ...state, index: state.index + 1, fails: 0 });
        return;
      }
      const fails = state.fails + 1;
      shock(by);
      by.tellCliloc(1157029, by, { hue: 1154 }); // *The switch shorts out and electrocutes you! You are vulnerable to more energy damage in your shocked state!*
      if (fails > 5 && fails > random(15)) {
        by.tellCliloc(1157031, thing, { hue: 1154 }); // *Circuit Fault! Generating new circuit sequence!*
        return newCircuit();
      }
      store.set('circuit', { ...state, fails });
    }

    function useDoor(shut: Thing, by: Being): void {
      const at = shut.spot;
      if (!at || by.distanceTo({ map: shut.map ?? TER_MUR, ...at }) > 2)
        return void by.tellCliloc(1019045, by); // I can't reach that.
      if (shut.data['locked'] === true && !by.isStaff) return void by.tellCliloc(1157017, by); // *The door is sealed shut. There is likely a switch that controls it nearby.*
      if (engine.swingDoor(shut))
        engine.later(SHUTS_AFTER_SECONDS, () => {
          if (shut.exists && engine.doorIsOpen(shut)) engine.swingDoor(shut);
        });
    }

    // ---- the Wheels of Time, the barrier and the tiles --------------------------------------------

    const wheelsUntil = (): number | undefined => store.get<number>('wheelsUntil');
    function setBarrier(down: boolean): void {
      for (const serial of placed()?.barrier ?? []) {
        const piece = thingOf(serial);
        if (!piece?.spot) continue;
        const rise = Number(piece.data['rise'] ?? 0);
        piece.place({
          map: TER_MUR,
          x: piece.spot.x,
          y: piece.spot.y,
          z: down ? rise - BARRIER_SINK : rise,
        });
      }
    }
    function useWheels(wheels: Thing, by: Being): void {
      if (!wheels.spot || by.distanceTo({ map: TER_MUR, ...wheels.spot }) > 1)
        return void by.tellCliloc(1019045, by); // I can't reach that.
      if (wheelsUntil() !== undefined) return void by.tellCliloc(1157021); // The wheels of time have already been set in motion.
      by.tellCliloc(1157020, by, { hue: 1154 }); // the wheels begin to turn
      by.sound(0x0ff);
      setBarrier(true);
      store.set('wheelsUntil', clock() + WHEELS_HOURS * HOUR);
    }
    function stopWheels(): void {
      store.delete('wheelsUntil');
      if (simulation().active) endSimulation(true);
      setBarrier(false);
    }

    function shuffleTiles(): void {
      for (const row of placed()?.rows ?? []) {
        const safe = random(row.length);
        row.forEach((serial, i) => thingOf(serial)?.set('safe', i === safe ? true : undefined));
      }
      store.set('tilesAt', clock() + TILES_SHUFFLE_HOURS * HOUR);
    }
    function stepTile(tile: Thing, who: Being): void {
      if (tile.data['safe'] === true || who.dead) return;
      if (!who.isPlayer && who.master?.isPlayer !== true) return;
      shock(who);
    }

    // ---- the docking stations and the simulation ------------------------------------------------

    const stationPowered = (index: number): boolean =>
      (placed()?.stations[index]?.docks ?? []).some((serial) =>
        (thingOf(serial)?.contents() ?? []).some((one) => one.kind === 'stasis chamber power core'),
      );
    const poweredCount = (): number =>
      (placed()?.stations ?? []).filter((_, i) => stationPowered(i)).length;
    function lightStation(index: number, on: boolean): void {
      for (const serial of placed()?.stations[index]?.pieces ?? []) {
        const piece = thingOf(serial);
        if (!piece) continue;
        for (const [off, lit] of POWERED) {
          if (on && piece.graphic === off) engine.setGraphic(piece, lit);
          if (!on && piece.graphic === lit) engine.setGraphic(piece, off);
        }
      }
    }

    function dock(socket: Thing, given: Thing, by: Being): boolean {
      if (given.kind !== 'stasis chamber power core') {
        by.tellCliloc(1157024); // The docking station only accepts power cores.
        return false;
      }
      const index = Number(socket.data['station'] ?? -1);
      if (index < 0 || stationPowered(index)) {
        by.tellCliloc(1157025); // This power station is already active.
        return false;
      }
      if (!given.putIn(socket)) return false;
      lightStation(index, true);
      if (poweredCount() >= STATIONS.length && !simulation().active) beginSimulation();
      return true;
    }
    // A core set in a dock stays there until it is spent.
    forbid('lift', (by, thing) =>
      thing.kind === 'stasis chamber power core' &&
      thing.container?.kind === 'power core dock' &&
      !by.isStaff
        ? 'That is locked in place.'
        : undefined,
    );

    function beginSimulation(): void {
      store.set('simulation', {
        active: true,
        level: 0,
        kills: 0,
        endsAt: clock() + SIMULATION.minutes * MINUTE,
        out: [],
      } satisfies Simulation);
      for (const who of shard.players())
        if (inKotlCity(who.map, who.x, who.y)) who.tellCliloc(1157026); // [Kotl City Hologenerator]:  Great Battle simulation now active! Proceed to city center!
      for (let i = 0; i < SIMULATION.spawnAt(0); i++) later(spawnWarrior);
      shard.emit('simulation', { begun: true });
    }
    const later = (run: () => void): void =>
      void after(between(SIMULATION.delay[0], SIMULATION.delay[1]), run);
    /** What the simulation raises. A serial kept of one counts only while it is still one of these. */
    const SIMULATION_KINDS = ['spectral kotl warrior', 'spectral myrmidex warrior'] as const;

    function spawnWarrior(): void {
      const sim = simulation();
      if (!sim.active) return;
      const [bx, by, bw, bh] = SIMULATION.bounds;
      for (let tries = 0; tries < 30; tries++) {
        const spot = { map: TER_MUR, x: bx + random(bw), y: by + random(bh) };
        const z = engine.standableZ(spot);
        if (z === undefined) continue;
        const kind = SIMULATION_KINDS[random(2)]!;
        // Of the simulation only: not saved, gone at a restart with the simulation.
        const made = shard.spawn(kind, { ...spot, z }, { passing: true });
        if (!made) return;
        // On the city's built floor, the thickset build: 1,200 to 1,400 hit points, and next to nothing resisted.
        if (engine.staticCount({ ...spot, z }) > 0) floorBuild(made);
        made.setHome(SIMULATION.home, SIMULATION.homeRange);
        store.set('simulation', { ...simulation(), out: [...simulation().out, made.serial] });
        return;
      }
    }
    function floorBuild(warrior: Creature): void {
      const hits = between(1200, 1400);
      warrior.setHitsMax(hits);
      warrior.setHits(hits);
      const want: Record<ResistKind, readonly [number, number]> = {
        physical: [1, 10],
        fire: [1, 10],
        cold: [1, 10],
        poison: [8, 10],
        energy: [5, 10],
      };
      const change: Partial<Record<ResistKind, number>> = {};
      for (const [kind, [low, high]] of Object.entries(want) as [
        ResistKind,
        readonly [number, number],
      ][])
        change[kind] = between(low, high) - (warrior.resists[kind] ?? 0);
      warrior.setResistMod('kotl floor', change);
      warrior.data['floorBuild'] = true;
    }

    function noteDeath(victim: Being): void {
      // A statue's automaton: its statue is gone, and another stands later.
      const statues = store.get<Statues>('statues');
      const woke = Object.entries(statues?.awake ?? {}).find(
        ([, serial]) => serial === victim.serial,
      );
      if (statues && woke) {
        thingOf(Number(woke[0]))?.remove();
        const awake = { ...statues.awake };
        delete awake[woke[0]];
        store.set('statues', { ...statues, awake });
      }
      // A wild automaton slain in the city may leave its head.
      if (
        isAutomaton(victim.kind) &&
        victim.masterSerial === undefined &&
        inKotlCity(victim.map, victim.x, victim.y) &&
        Math.random() < HEAD_DROP
      )
        after(0, () => {
          shard
            .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
            .filter((thing) => thing.graphic === 0x2006)
            .at(-1)
            ?.add('inoperative automaton head', 1);
        });
      const sim = simulation();
      if (!sim.active || !sim.out.includes(victim.serial)) return;
      const out = sim.out.filter((serial) => serial !== victim.serial);
      let { level, kills } = sim;
      kills++;
      if (kills >= SIMULATION.killsAt(level)) {
        if (level >= SIMULATION.levels) {
          store.set('simulation', { ...sim, out, kills });
          return endSimulation(true);
        }
        const more = SIMULATION.spawnAt(level + 1) - SIMULATION.spawnAt(level);
        level++;
        kills = 0;
        for (let i = 0; i < more; i++) later(spawnWarrior);
      }
      store.set('simulation', { ...sim, out, level, kills });
      later(spawnWarrior);
    }

    /** A simulation kept through a restart: the warriors that went with it are raised again for its level. */
    function resumeSimulation(): void {
      const sim = simulation();
      const out = sim.out.filter((serial) => {
        const warrior = shard.creature(serial, SIMULATION_KINDS);
        return warrior !== undefined && !warrior.dead;
      });
      store.set('simulation', { ...sim, out });
      for (let i = out.length; i < SIMULATION.spawnAt(sim.level); i++) later(spawnWarrior);
      (placed()?.stations ?? []).forEach((_, index) => lightStation(index, true));
    }

    /** The simulation ends: its warriors go, the cores are spent, and (unless the city is going) the barrier rises again. */
    function endSimulation(told: boolean): void {
      const sim = simulation();
      for (const serial of sim.out) {
        const warrior = shard.creature(serial, SIMULATION_KINDS);
        if (warrior && !warrior.dead) engine.remove(warrior);
      }
      (placed()?.stations ?? []).forEach((station, index) => {
        for (const serial of station.docks)
          for (const core of thingOf(serial)?.contents() ?? []) core.remove();
        lightStation(index, false);
      });
      const was = sim.active;
      store.delete('simulation');
      if (was && wheelsUntil() !== undefined) {
        store.delete('wheelsUntil');
        setBarrier(false);
      }
      if (was && told) shard.emit('simulation', { begun: false, level: sim.level });
    }

    // ---- the regal chests ----------------------------------------------------------------------

    const locks = (): Locks | undefined => use<Locks>('locks');
    function fill(chest: Thing): void {
      for (const thing of chest.contents()) thing.remove();
      for (let i = between(CHEST_FILL.gems[0], CHEST_FILL.gems[1]); i > 0; i--)
        chest.add(GEMS[random(GEMS.length)]!, 1);
      chest.add(0x0eed, between(CHEST_FILL.gold[0], CHEST_FILL.gold[1]));
      const maybe = (chance: number, kind: string): void => {
        if (Math.random() < chance && engine.named(kind)) chest.add(kind, 1, { apart: true });
      };
      maybe(CHEST_FILL.core, 'stasis chamber power core');
      // The card of Semidar is the Myrmidex Threat's (Publish 93), where its script is.
      maybe(CHEST_FILL.card, 'card of semidar');
      maybe(CHEST_FILL.head, 'inoperative automaton head');
      if (Math.random() < CHEST_FILL.artifact && running())
        makeArtifact(chest, chestBudget(Math.random(), Math.random()), 0);
      if (Math.random() < CHEST_FILL.journal) chest.add(JOURNALS[random(JOURNALS.length)]!.kind, 1);
      chest.set('lockable', true);
      locks()?.lock(chest, CHEST_FILL.lock - between(1, 10), CHEST_FILL.lock);
      locks()?.trap(chest, CHEST_FILL.trap);
      chest.setHidden(true);
    }
    const refills = (): Record<string, number> =>
      store.get<Record<string, number>>('refills') ?? {};
    const isChest = (thing: Thing): boolean =>
      thing.kind === 'kotl regal chest' && (placed()?.chests.includes(thing.serial) ?? false);
    function opened(chest: Thing): void {
      if (!isChest(chest) || refills()[chest.serial] !== undefined) return;
      store.set('refills', {
        ...refills(),
        [chest.serial]: clock() + between(CHEST_FILL.refill[0], CHEST_FILL.refill[1]) * MINUTE,
      });
    }
    // Told when a chest is picked open or unlocked by magic: it is laid again ten to fifteen minutes on.
    after(0, () =>
      locks()?.watch({ picked: (chest) => opened(chest), unlocked: (chest) => opened(chest) }),
    );

    const hiddenChests = (): Thing[] =>
      (placed()?.chests ?? []).flatMap((serial) => {
        const chest = thingOf(serial);
        return chest?.hidden && chest.spot ? [chest] : [];
      });
    function found(chest: Thing): void {
      chest.setHidden(false);
    }
    function reveal(by: Being, at: Spot, range: number): number {
      if (!tol() || by.map !== TER_MUR) return 0;
      let count = 0;
      for (const chest of hiddenChests()) {
        const spot = chest.spot!;
        if (Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y)) > range) continue;
        const skill = by.skill('Detecting Hidden');
        if (skill < CHEST_FILL.reveal) continue;
        if (!by.checkSkill('Detecting Hidden', (skill - CHEST_FILL.reveal) / 20, chest)) continue;
        found(chest);
        count++;
      }
      return count;
    }
    function noticeChests(who: Being): void {
      if (who.dead || !inKotlCity(who.map, who.x, who.y)) return;
      const skill = who.skill('Detecting Hidden');
      if (skill < CHEST_FILL.reveal) return;
      for (const chest of hiddenChests()) {
        const spot = chest.spot!;
        if (Math.max(Math.abs(spot.x - who.x), Math.abs(spot.y - who.y)) > 4) continue;
        if (random(300) < Math.trunc(skill)) found(chest);
      }
    }

    // ---- the automaton statues ------------------------------------------------------------------

    const statues = (): Statues =>
      store.get<Statues>('statues') ?? {
        points: STATUE_POINTS.map(() => ({ statues: [] })),
        awake: {},
      };
    const statueCount = (): number =>
      statues().points.reduce((sum, one) => sum + one.statues.length, 0);
    function raiseStatue(index: number): number | undefined {
      const point = STATUE_POINTS[index]!;
      for (let tries = 0; tries < 20; tries++) {
        const spot = {
          map: TER_MUR,
          x: point.at.x + between(-STATUE_RANGE, STATUE_RANGE),
          y: point.at.y + between(-STATUE_RANGE, STATUE_RANGE),
        };
        const z = engine.standableZ(spot);
        if (z === undefined) continue;
        return fixed('automaton statue', { ...spot, z })?.serial;
      }
      return undefined;
    }
    /** Keeps each point's statues standing: those gone are replaced a minute or two after the first of them went (at once when first placed). */
    function tendStatues(now = false): void {
      if (!placed()) return;
      const state = statues();
      const points = state.points.map((one, index) => {
        const standing = one.statues.filter((serial) => thingOf(serial) !== undefined);
        const want = STATUE_POINTS[index]!.count;
        if (standing.length >= want) return { statues: standing };
        if (!now && one.next === undefined)
          return {
            statues: standing,
            next: clock() + between(STATUE_DELAY[0], STATUE_DELAY[1]) * 1000,
          };
        if (!now && (one.next ?? 0) > clock()) return { statues: standing, next: one.next };
        const raised = [...standing];
        for (let i = want - standing.length; i > 0; i--) {
          const serial = raiseStatue(index);
          if (serial !== undefined) raised.push(serial);
        }
        return raised.length >= want
          ? { statues: raised }
          : { statues: raised, next: clock() + between(STATUE_DELAY[0], STATUE_DELAY[1]) * 1000 };
      });
      // An automaton gone from the world (not slain: taken away) frees its statue too.
      const awake = Object.fromEntries(
        Object.entries(state.awake).filter(([statue, serial]) => {
          const automaton = shard.creature(serial, 'kotl automaton');
          if (automaton && !automaton.dead) return true;
          thingOf(Number(statue))?.remove();
          return false;
        }),
      );
      store.set('statues', { points, awake } satisfies Statues);
    }
    function wakeStatues(who: Being): void {
      if (who.isStaff || who.dead || !inKotlCity(who.map, who.x, who.y)) return;
      const state = statues();
      for (const serial of state.points.flatMap((one) => one.statues)) {
        const statue = thingOf(serial);
        if (!statue?.spot || statue.hidden || state.awake[serial] !== undefined) continue;
        if (
          Math.max(Math.abs(statue.spot.x - who.x), Math.abs(statue.spot.y - who.y)) >
          STATUE_WAKE.range
        )
          continue;
        if (Math.random() >= STATUE_WAKE.chance) continue;
        const automaton = shard.spawn('kotl automaton', { map: TER_MUR, ...statue.spot });
        if (!automaton) continue;
        statue.setHidden(true);
        store.set('statues', {
          ...statues(),
          awake: { ...statues().awake, [serial]: automaton.serial },
        });
        automaton.attack(who);
      }
    }

    // ---- Hal's word ----------------------------------------------------------------------------

    let halSpoke = 0;
    function halSpeaks(who: Being): void {
      if (!running() || clock() < halSpoke) return;
      if (Math.max(Math.abs(who.x - HAL.x), Math.abs(who.y - HAL.y)) > NEAR_HAL) return;
      const hal = who.nearby(NEAR_HAL).find((one) => isHal(one));
      if (!hal) return;
      halSpoke = clock() + SPEAK_EVERY;
      who.tellCliloc(1156903, hal); // Bring me items of the Kotl and I will reward you with valuable items.
    }

    // ---- keeping it as the setting and the clock say ---------------------------------------------

    function tick(): void {
      if (!tol() || !terMurOpen()) return;
      if (!placed() && !store.get<boolean>('removed')) place();
      const state = circuit();
      if (state.until !== undefined && state.until <= clock()) sealDoor();
      const until = wheelsUntil();
      if (until !== undefined && until <= clock()) stopWheels();
      const sim = simulation();
      if (sim.active && sim.endsAt <= clock()) endSimulation(true);
      if ((store.get<number>('tilesAt') ?? 0) <= clock()) shuffleTiles();
      const due = refills();
      const left: Record<string, number> = {};
      for (const [serial, at] of Object.entries(due)) {
        const chest = thingOf(Number(serial));
        if (!chest) continue;
        if (at > clock()) left[serial] = at;
        else fill(chest);
      }
      store.set('refills', left);
      tendStatues();
    }
    // A simulation under way when the server stopped carries on where it was, at its level and kills and to its
    // end: its warriors are not saved, so as many as its level holds are raised again, and the cores stay docked.
    after(1, () => {
      const sim = simulation();
      if (sim.active && sim.endsAt > clock()) resumeSimulation();
      tick();
    });
    every(60, tick);

    // ---- for staff ------------------------------------------------------------------------------

    function status(): KotlStatus {
      const state = circuit();
      const sim = simulation();
      const until = wheelsUntil();
      const tilesAt = store.get<number>('tilesAt');
      const s = season();
      const iso = (ms: number | undefined): string | null =>
        ms !== undefined ? new Date(ms).toISOString() : null;
      const st = statues();
      return {
        setting: mine.running,
        running: running(),
        season: {
          starts: `${String(s.from[0]).padStart(2, '0')}-${String(s.from[1]).padStart(2, '0')}`,
          days: s.days,
        },
        placed: placed() !== undefined,
        removed: store.get<boolean>('removed') === true,
        hal: shard.everyone().some((one) => isHal(one) && !one.dead),
        circuit: {
          order: [...state.order],
          thrown: Math.min(state.index, state.order.length),
          unsealedUntil: iso(state.until),
        },
        wheels: { turning: until !== undefined, until: iso(until) },
        tiles: {
          safe: (placed()?.rows ?? []).map((row) =>
            row.findIndex((serial) => thingOf(serial)?.data['safe'] === true),
          ),
          shuffleAt: iso(tilesAt),
        },
        stations: { powered: poweredCount(), of: STATIONS.length },
        simulation: {
          active: sim.active,
          level: sim.level,
          kills: sim.kills,
          out: sim.out.length,
          endsAt: sim.active ? iso(sim.endsAt) : null,
        },
        chests: (placed()?.chests ?? []).flatMap((serial) => {
          const chest = thingOf(serial);
          return chest
            ? [
                {
                  serial,
                  hidden: chest.hidden,
                  locked: locks()?.isLocked(chest) ?? false,
                  refillAt: iso(refills()[serial]),
                },
              ]
            : [];
        }),
        statues: STATUE_POINTS.map((point, i) => ({
          at: { x: point.at.x, y: point.at.y },
          standing: (st.points[i]?.statues ?? []).filter(
            (serial) => thingOf(serial) && !thingOf(serial)!.hidden,
          ).length,
          awake: (st.points[i]?.statues ?? []).filter((serial) => st.awake[serial] !== undefined)
            .length,
          of: point.count,
        })),
        players: shard
          .players()
          .filter((who) => (kept(who.saved).points ?? 0) > 0 || (kept(who.saved).count ?? 0) > 0)
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            ...describe(who.saved),
            chance: Math.min(1, artifactChance(kept(who.saved).count ?? 0)),
          })),
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!tol()) return { error: 'Kotl City is from Time of Legends on.' };
      if (action === 'place') {
        if (!terMurOpen())
          return { error: 'Kotl City is on Ter Mur, which this world does not have open.' };
        if (placed()) return 'Kotl City is placed already.';
        return `Placed ${place()} things of Kotl City.`;
      }
      if (action === 'remove') return `Took away ${remove()} things of Kotl City.`;
      if (!placed()) return { error: 'Kotl City is not placed.' };
      if (action === 'reset') {
        endSimulation(true);
        if (wheelsUntil() !== undefined) stopWheels();
        sealDoor();
        shuffleTiles();
        for (const serial of placed()?.chests ?? []) {
          const chest = thingOf(serial);
          if (chest) fill(chest);
        }
        store.delete('refills');
        tendStatues(true);
        return 'Kotl City is set as it first was: the door sealed, the barrier up, the stations spent, the chests laid and hidden.';
      }
      if (action === 'simulate') {
        if (simulation().active) return 'The battle simulation is under way already.';
        beginSimulation();
        return 'The battle simulation has begun.';
      }
      if (action === 'end') {
        if (!simulation().active) return { error: 'No battle simulation is under way.' };
        endSimulation(true);
        return 'The battle simulation has ended.';
      }
      const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
      if (action === 'points' || action === 'artifact' || action === 'reward') {
        if (!who?.isPlayer) return { error: 'There is no player of that serial in the game.' };
        if (action === 'points') {
          const points = body['points'];
          if (typeof points !== 'number' || !Number.isInteger(points) || points < 0)
            return { error: 'The points are a whole number, nothing or more.' };
          keep(who, { points });
          return `${who.name} has ${points} points.`;
        }
        if (action === 'artifact') {
          const budget = typeof body['budget'] === 'number' ? body['budget'] : 300;
          return giveArtifact(who, budget)
            ? `Gave ${who.name} an Artifact of the Kotl.`
            : { error: 'It could not be made.' };
        }
        const key = typeof body['key'] === 'string' ? body['key'] : '';
        if (!REWARDS.some((one) => one.key === key))
          return { error: `The reward is one of ${REWARDS.map((one) => one.key).join(', ')}.` };
        return who.pack && make(who.pack, key)
          ? `Gave ${who.name} the reward.`
          : { error: 'Their pack has no room.' };
      }
      return {
        error: 'Say the action: place, remove, reset, simulate, end, points, artifact or reward.',
      };
    }

    command('kotlcity', {
      access: 'admin',
      usage: 'kotlcity [place | remove | reset | simulate | end | status]',
      help: "places Kotl City's fixtures, chests and Hal (from Time of Legends, where Ter Mur is open); remove takes them away; reset sets the city as it first was; simulate begins the battle simulation, end ends it; status says how it stands",
      run(by, args) {
        const action = args[0] ?? 'status';
        if (action === 'status') {
          const s = status();
          return by.tell(
            `Treasures of Kotl City: the setting is ${s.setting}, and it ${s.running ? 'runs' : 'does not run'}; ${s.placed ? 'placed' : 'not placed'}; ${s.stations.powered} of ${s.stations.of} stations powered; the simulation ${s.simulation.active ? `is at level ${s.simulation.level}` : 'is not under way'}; ${s.players.length} players have points or a count.`,
          );
        }
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('kotl-city', {
      running,
      place,
      remove,
      status,
      staff,
      giveArtifact,
      isArtifact,
      turnIn,
      showRewards,
      claim,
      make,
      describe,
      menu,
      beingTooltip,
      useSwitch,
      useDoor,
      useWheels,
      stepTile,
      dock,
      reveal,
      readJournal,
      useRing,
      useTitleDeed,
      turnBanner,
      hangmanName,
      // The statues are raised here, not by the world's spawns.
      ownsKinds: () => ['automatonstatue'],
      seasonalEvent: (): SeasonalEvent => ({
        key: 'kotl-city',
        name: 'Treasures of Kotl City',
        since: 'tol',
        publish: 'Publish 94',
        mode: mine.running as SeasonalEvent['mode'],
        running: running(),
        season: season(),
        setting: { script: 'system:kotl-city', name: 'running' },
        about:
          'Creatures slain in Kotl City give Artifacts of the Kotl, which Hal the Researcher takes for reward points.',
      }),
    } satisfies KotlCity);
  },
  {
    about:
      "The Treasures of Kotl City, from Time of Legends (Publish 94): the city below the Valley of Eodon's pyramid with its circuit, the Time Room, the Wheels of Time, the energy tiles, the power cores and the battle simulation, the hidden regal chests and the automaton statues; Artifacts of the Kotl while the event runs, and Hal the Researcher's rewards.",
    since: 'tol',
  },
);
