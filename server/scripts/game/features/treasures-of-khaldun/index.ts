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
  claimQuestion,
  showRewardsList,
  showTurnIn,
  tradePreviews,
  type RewardRow,
} from '../_turn-in.ts';
import { GEMS } from '../bulk-orders/_data.ts';
import { CAMP_PIECES, ENTRANCE_PIECES, WORKSHOP_PIECES, partsOf, type Pieces } from './_pieces.ts';
import { chestBudget } from '../kotl-city/_data.ts';
import { creatureBudget } from '../../items/_loot-revamp.ts';
import { propertyOf } from '../../items/_properties.ts';
import {
  eventSeason,
  seasonOf,
  seasonSettings,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';
import {
  CADDELLITE,
  CAMP,
  CAMP_AT,
  CHEST,
  CHESTS_PER_FACET,
  CHEST_AREA,
  CHEST_FILL,
  CULT_ARTIFACT,
  DUNGEON,
  ENTRANCE_AT,
  FELUCCA,
  FENCES,
  GENERAL_SECONDS,
  GUARDS,
  INVESTIGATOR,
  KHALDUN_SEASON,
  METEORITE_CHANCE,
  METEOR_BELOW,
  METEOR_BREATH_SECONDS,
  METEOR_CHANCE,
  METEOR_REST,
  PAINTINGS,
  POLISHED_METEORITES,
  PUZZLE_ODDS,
  RELICS,
  RESEARCHER,
  REWARDS,
  SAYINGS,
  SAY_SECONDS,
  SHUT_TILE,
  SUPPLIES,
  TINKER,
  TRAMMEL,
  TREAT_MINUTES,
  WORKPLACES,
  WORKSHOP_AT,
  artifactChance,
  countGain,
  inLostLands,
  inRect,
  workplaceOf,
} from './_data.ts';

/**
 * The Treasures of Khaldun, from Endless Journey: Publish 101 (20 September
 * 2018), "Held in October and November". A cult has taken Khaldun, the
 * dungeon in the Lost Lands, and a fallen star has given its creatures
 * "Immense power": "Normal weapons, spellbooks and musical instruments have
 * no effect against this power" (the event's page). Going Gumshoe
 * (features/going-gumshoe/index.ts) leads to it, and to the camp before the
 * dungeon's way in.
 *
 * From Endless Journey, whether or not the event runs:
 *
 * - **The camp** (_data.ts), before Khaldun's way in on
 *   Trammel ("the site Sage Humbolt spoke of near 57°7'S, 5°20'E in the Lost
 *   Lands"), or on Felucca for a world without Trammel: its tents, the dug way
 *   down and its workshop on Trammel (_pieces.ts), five guards who
 *   never leave their posts, and its fences. One without the RBG Detective
 *   Branch's credential about their neck (nor a pet of theirs) passes the
 *   fences only going out ("Halt! Who goes there! Official RBG Detective
 *   personnel only!", 1158715; with it, "*nods* Please proceed, Detective",
 *   1158716). No magic carries anyone into the camp, out of it, or about it.
 * - **Khaldun on Trammel**: its spawn, as Felucca's (`spawnPoints`, raised
 *   with the world's spawns), and its decoration and teleporters (from
 *   Endless Journey: game/world/decoration.ts, game/world/teleporters.ts). Before it Trammel's copy
 *   of the dungeon stood empty and shut.
 *
 * While the "Treasures of Khaldun" setting says (off, the default; on; or in
 * season, from 1 October for 61 days, which staff may change):
 *
 * - **The camp's people**: the Researcher, "Artifacts of the Cult Trader"
 *   (1158678), who takes Artifacts of the Cult for points and gives the
 *   rewards for them, tithes gold, locks karma and raises ghosts; the Lead
 *   Investigator, who tells a detective what is known (1158700); and Krett
 *   the Tinker, who sells the Caddellite pickaxe, hatchet and fishing pole,
 *   500 gold each.
 * - **Khal Ankur's champion spawn** (game/features/champion-spawns/index.ts), deep in Khaldun on
 *   both facets. Khal Ankur comes shielded: "covered with treasure guardian's
 *   magical power" (1071372), he cannot be harmed while a General of his
 *   lives; he calls one every two to three minutes, and speaks (1158752 to
 *   1158756) every twenty to forty seconds, until a time he calls none and
 *   none lives. Below 60% of his hits, one blow in five (and then not for 200
 *   to 300 seconds), he takes on the star's colour and fourteen flashes of
 *   fire fall about him two seconds apart; then everyone within six tiles,
 *   their pets with them, is thrown about him, held three seconds ("You can
 *   move again!", 1005603), and struck for 60% of their hits (10 to 75).
 * - **The invulnerability**: a creature of the champion spawn in Khaldun is
 *   harmed only by a Caddellite weapon in hand, a spell from a Caddellite
 *   spellbook in hand or with the Caddellite mask or pendant worn, a pet fed
 *   a Caddellite tasty treat, or a creature provoked with a Caddellite
 *   instrument. Everything else does nothing.
 * - **Caddellite**: a Caddellite tool, mining, chopping or fishing in the
 *   Lost Lands, gathers "Caddellite Infused" ore, logs, fish and what comes
 *   with them (1158662), and one time in two hundred a rough meteorite
 *   (1158663, 1158665, 1158664). The infused keep it as they are worked:
 *   ore to ingots, fish to steaks, bark to wood pulp to blank scrolls, the
 *   camp's troughs give infused water. What is made all of infused things in
 *   the camp is infused too: at its fire a cook's and an alchemist's, at its
 *   table a scribe's, in its workshop the rest ("Crafting away from the camp
 *   will result in items not being caddellite infused"). Infused things pile
 *   only with their like. A rough meteorite is polished with an oil cloth
 *   into one of twelve styles ("Polishing has a 100% success rate").
 * - **Tasty treats**: a Caddellite Khaldun tasty treat, given to one's own
 *   pet, infuses it for thirty minutes ("Your pet is now Caddellite infused
 *   by this treat.", 1158685; 1113051 while it lasts; 1158687 as it ends).
 *   The Caddellite Infused icon (1158662) shows what is infused: the weapon
 *   or spellbook in hand, and the pet.
 * - **Artifacts of the Cult**: "Creatures killed in Khaldun have a chance to
 *   drop an 'Artifact of the Cult'": each kill in the dungeon (not a pet's
 *   own nor a summoned one) adds, for each living player with a right to its
 *   loot, a quarter of its fame, more by the square root of their luck in a
 *   hundred, to their count; the chance is then 0.000863 x 10^(count /
 *   235,000). One found (1062317) begins the count again: a random weapon,
 *   armour, shield or jewel of the random item generator, of the creature's
 *   budget (100 at least) and its finder's luck, "~1_ITEM~ of the Cult"
 *   (1158672), coloured 2745; in the pack, or the bank, or at their feet.
 * - **The hidden chests**: five on each facet, somewhere in Khaldun,
 *   coloured 2745. Detecting Hidden of 80 to 100 finds one where it is
 *   searched for; one of 80 or more passing within four tiles may sense it
 *   ("Your keen senses detect something hidden in the area..."), which does
 *   not find it.
 *   Locked (90, to 100) and trapped with greater poison. Six to twelve gems
 *   and 800 to 1,100 gold, and by chance a supply (three in ten: bandages,
 *   smoke bombs, invisibility potions, lockpicks, dread horn mane,
 *   corruption or taint), counterfeit platinum (one in four), a painting of
 *   a zombie, a skeleton or a lich (one in five), an Artifact of the Cult
 *   (one in ten), a relic of Hydros, Lithos, Pyros or Stratos (one in a
 *   hundred). Five minutes after one is opened it goes, and thirty seconds to
 *   a minute later another is hidden elsewhere.
 * - **The puzzle chests** of Khaldun (game/items/puzzle-chests.ts), filled while it runs, hold those
 *   rarer things too, at twice a hidden chest's odds ("Puzzle chest loot was
 *   updated to give better odds of premium rewards than hidden chests").
 *
 * The rewards and their costs, as the event's page has them: the First Aid
 * Belt (30), the Mask and the Pendant of Khal Ankur (50 each), the titles
 * Seeker of the Fallen Star, Zealot of Khal Ankur and Prophet (20, 30, 50),
 * the Cultist's Ritual Tome, the Sterling Silver Ring and the Talons and
 * Boots of Escaping (50 each). Each is had from "Claim Rewards" or a
 * double-click, confirmed and paid for only once it is in the pack.
 *
 * Staff: "[treasuresofkhaldun", the panel's World page and the
 * "treasures-of-khaldun" service. Told: treasures-of-khaldun.artifact,
 * .turned-in, .reward, .placed, .removed, .meteorite, .chest (one opened).
 * Kept: each player's count and points (on the character), what is placed
 * (the store).
 *
 * Not followed from the reference servers: points from the champion spawn's
 * creatures alone (the notes: "Creatures killed in Khaldun"); a mask's 15
 * mana (the notes: 10); a meteorite that crumbles one time in four as it is
 * polished (the notes: 100%); a tasty treat of an hour that infuses a pet
 * whether or not it was made of Caddellite in the camp (the notes: thirty
 * minutes, and nothing made away from the camp is infused); the camp's
 * people on both facets (the notes: "an NPC vendor outside Khaldun in
 * Trammel"); the quest's people from Time of Legends (they are this
 * publish's); and hidden chests that never stand (one reference server has
 * the chest, and never places it).
 *
 * Left out, for want of a source: the "Halloween costume" Khal Ankur may
 * give, and the "Peculiar decorative cult items" of the chests (neither is
 * named anywhere), and the students moving the Lycaeum's cipher text about.
 */

/** What this system offers under the name "treasures-of-khaldun". */
export interface TreasuresOfKhaldun {
  running(): boolean;
  place(): number;
  remove(): number;
  status(): KhaldunStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  seasonalEvent(): SeasonalEvent;
  // The artifacts and the Researcher.
  giveArtifact(to: Being, budget: number, into?: Thing): Thing | undefined;
  isArtifact(thing: Thing): boolean;
  turnIn(researcher: Being, by: Being): void;
  showRewards(researcher: Being, by: Being): void;
  claim(by: Being, key: string): Thing | undefined;
  make(into: Thing, key: string): Thing | undefined;
  describe(saved: Readonly<Record<string, unknown>>): { points: number; count: number };
  menu(
    viewer: Being,
    target: Being,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  useTitleDeed(deed: Thing, by: Being): void;
  // The camp.
  isDetective(who: Being): boolean;
  inCamp(spot: Spot): boolean;
  travelForbidden(how: string, spot: Spot, who?: Being): string | undefined;
  investigate(investigator: Being, by: Being): void;
  // Caddellite.
  isInfused(thing: Thing | undefined): boolean;
  /** What a harvest with a tool is infused with, if anything: Caddellite with a Caddellite tool in the Lost Lands while the event runs. */
  harvestInfusion(by: Being, tool: Thing | undefined): string | undefined;
  /** A harvest with a Caddellite tool was had: by chance a rough meteorite. */
  harvested(by: Being, tool: Thing | undefined, how: 'mining' | 'lumberjacking' | 'fishing'): void;
  /** What a thing made is infused with, if anything: Caddellite, made all of infused things in the camp's corner for its trade while the event runs. */
  craftInfusion(by: Being, trade: string, allInfused: boolean): string | undefined;
  /** A vessel filled at a trough: infused water in the camp while the event runs. */
  troughFilled(by: Being, vessel: Thing, trough: Thing): void;
  feedTreat(treat: Thing, by: Being, pet: Being): void;
  treated(pet: Being): boolean;
  polish(meteorite: Thing, by: Being): boolean;
  meteorBreath(item: Thing, by: Being): void;
  // Khal Ankur and his.
  khalAnkurThinks(self: Creature): void;
  khalAnkurHit(self: Creature, target: Being): void;
  shielded(who: Being): boolean;
  /** Whether a creature is guarded by the fallen star: one of the champion spawn's, in Khaldun, while the event runs. */
  guarded(who: Being): boolean;
  /** Whether harm from someone reaches a guarded creature. */
  mayHarm(from: Being | undefined): boolean;
  // The chests, for Detecting Hidden and the puzzle chests.
  reveal(by: Being, at: Spot, range: number): number;
  /** Detecting Hidden in passing: whether a hidden chest near the walker was sensed (`skills/passive-detection.ts`). */
  sense(by: Being, range: number): boolean;
  puzzleFilled(chest: Thing): void;
  /** The world's spawn points of Khaldun on Trammel, as Felucca's, from Endless Journey (game/creatures/world-spawns.ts). */
  spawnPoints(): readonly ReturnType<Being['engine']['spawnPoints']>[number][];
}

export interface KhaldunStatus {
  setting: string;
  running: boolean;
  season: { starts: string; days: number };
  /** The facet the camp's people stand on: Trammel's, or Felucca's where Trammel is shut. */
  campMap: number | null;
  camp: boolean;
  placed: boolean;
  researcher: boolean;
  investigator: boolean;
  tinker: boolean;
  guards: number;
  champions: {
    id: string;
    map: number;
    raised: boolean;
    khalAnkur: {
      serial: number;
      hits: number;
      hitsMax: number;
      shielded: boolean;
      generals: number;
    } | null;
  }[];
  chests: {
    serial: number;
    map: number;
    x: number;
    y: number;
    hidden: boolean;
    locked: boolean;
    goneAt: string | null;
  }[];
  treatedPets: { serial: number; name: string; master: string | null; secondsLeft: number }[];
  players: { serial: number; name: string; points: number; count: number; chance: number }[];
}

interface Kept {
  points?: number;
  count?: number;
}
interface Placed {
  spawners: number[];
  map: number;
}
interface Chest {
  serial: number;
  map: number;
  /** When it goes, once opened (ms). */
  goneAt?: number;
}
interface Pending {
  map: number;
  at: number;
}
interface AnkurState {
  /** When the next General comes, and his next word (ms). */
  nextGeneral: number;
  nextSay: number;
  /** When he may call his meteors again (ms). */
  nextMeteor: number;
  generals: number[];
  shielded: boolean;
  /** The start of the shard it was last kept in (`engine.run`): one kept from before creatures were saved is nobody's. */
  run?: number;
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
  bySpell(): boolean;
}
interface ChampionSpawns {
  raiseEvent(id: string): boolean;
  lowerEvent(id: string): boolean;
  status(): { id: string; type: string; active: boolean; level: number; kills: number }[];
}
interface Fame {
  karmaLocked(who: Being): boolean;
  setKarmaLocked(who: Being, locked: boolean): void;
}
interface BuffIcons {
  show(
    who: Being,
    kind: 'caddellite infused',
    options?: { args?: readonly (string | number)[] },
  ): void;
  hide(who: Being, ...kinds: 'caddellite infused'[]): void;
}

const KEPT = 'treasuresOfKhaldun';
const RESEARCHER_KIND = 'khaldunresearcher';
const INVESTIGATOR_KIND = 'khaldunleadinvestigator';
const TINKER_KIND = 'krettthetinker';
const GUARD_KIND = 'khalduncampguard';
const CHEST_KIND = 'khaldun hidden chest';
const WARRIOR_KIND = 'khalankurwarrior';
const CHAMPION_IDS = ['khaldun felucca', 'khaldun trammel'] as const;
const NEAR_RESEARCHER = 8;
const SPEAK_EVERY = 25_000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const SPELLBOOKS = new Set([0x0efa, 0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50, 0x2d9d, 0x225a]);
const NECK = 10,
  HELM = 6;
const BANDAGE = 0x0e21;
/** How many bandages the First Aid Belt holds. */
const BELT_HOLDS = 1000;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string): string => kind.replaceAll(' ', '').toLowerCase();
const two = (n: number): string => String(n).padStart(2, '0');

// ---- the windows ------------------------------------------------------------------------------

const TURN_IN_WINDOW = windowKind(0x7f68, import.meta.url, "Khaldun's Researcher's turn-in");
const REWARDS_WINDOW = windowKind(0x7f69, import.meta.url, "Khaldun's Researcher's rewards");
const CLAIM_WINDOW = windowKind(
  0x7f6a,
  import.meta.url,
  "a reward of Khaldun's Researcher claimed",
);
const TITLE = { cliloc: 1158744 }; // Artifacts of the Cult
/** The rewards as the Researcher's list shows them. */
const REWARD_ROWS: readonly RewardRow<string>[] = REWARDS.map((one) => ({
  key: one.key,
  graphic: one.graphic,
  hue: one.hue,
  name: { cliloc: one.cliloc },
  cost: one.cost,
}));
const claimOf = (reward: { cost: number; graphic: number; hue?: number }) =>
  claimQuestion({ kind: CLAIM_WINDOW, text: `It costs ${reward.cost} points.`, reward });

tradePreviews('treasures of khaldun researcher', {
  turnIn: {
    title: TITLE,
    verb: 'Turn in',
    graphics: [0x13b9, 0x1f09, 0x1b76],
    kind: TURN_IN_WINDOW,
  },
  rewards: { title: TITLE, rewards: REWARD_ROWS, kind: REWARDS_WINDOW },
  claim: claimOf,
  description:
    "The Treasures of Khaldun's Researcher: Artifacts of the Cult turned in for points, his rewards for them, and a reward claimed.",
  file: import.meta.url,
});

/** The Lead Investigator's words to a detective (the game's own window): the scroll, and what is known. */
const investigatorSheet = () =>
  reader({
    width: 300,
    height: 500,
    frame: 0,
    at: [50, 50],
    panel: { art: 9380 },
    body: { x: 30, y: 40, cliloc: 1158700, width: 240, height: 420, scroll: true },
  });

previews(
  'treasures of khaldun investigator',
  { 'what is known': investigatorSheet },
  {
    description:
      "The Treasures of Khaldun's Lead Investigator: what is known, told to a detective.",
    file: import.meta.url,
  },
);
/** The way from one tile to another, as the client numbers the eight (0 north, then clockwise). */
function wayTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = Math.sign(to.x - from.x),
    dy = Math.sign(to.y - from.y);
  return [
    [7, 0, 1],
    [6, -1, 2],
    [5, 4, 3],
  ][dy + 1]![dx + 1]!;
}

export default system(
  'treasures-of-khaldun',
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
    onLogin,
    onGearChange,
    adjust,
    forbid,
  }) => {
    const mine = settings(
      seasonSettings(
        'Treasures of Khaldun',
        "The Treasures of Khaldun of Endless Journey (Publish 101): while it runs, Khal Ankur's champion spawn stands in Khaldun, its creatures harmed only by Caddellite, Caddellite is gathered in the Lost Lands and worked in the camp, Khaldun's creatures give Artifacts of the Cult, hidden chests lie in it, and the Researcher at the camp takes the artifacts for rewards.",
        KHALDUN_SEASON,
      ),
    );

    // The time of its own timers, in milliseconds: the world's, as the game's clock runs on from the moment the
    // scripts were read. Its season is the scheduler's (eventSeason), by the world's clock in the shard's time zone.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const ej = (): boolean => engine.era.atLeast('ej');
    const mapOpen = (id: number): boolean => engine.maps().some((map) => map.id === id && map.open);
    /** The facet of the camp's people: Trammel's ("outside Khaldun in Trammel"), or Felucca's where Trammel is shut. */
    const campMap = (): number | undefined =>
      mapOpen(TRAMMEL) ? TRAMMEL : mapOpen(FELUCCA) ? FELUCCA : undefined;
    const season = () => seasonOf(mine, KHALDUN_SEASON);
    const { running } = eventSeason(engine, {
      name: 'treasures of khaldun',
      title: "The Treasures of Khaldun: Khal Ankur's spawn and the Artifacts of the Cult",
      mode: () => mine.running,
      season,
      allowed: () => ej() && campMap() !== undefined,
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
    const inKhaldun = (spot: Spot & { map?: number }): boolean =>
      ((spot.map ?? -1) === FELUCCA || spot.map === TRAMMEL) &&
      engine.placeAt(spot)?.name === DUNGEON;
    const inCamp = (spot: Spot): boolean =>
      ej() &&
      (spot.map === FELUCCA || spot.map === TRAMMEL) &&
      spot.map === campMap() &&
      inRect(CAMP, spot.x, spot.y);
    const thingOf = (serial: number): Thing | undefined => {
      const one = shard.thing(serial);
      return one?.exists ? one : undefined;
    };
    const alive = (serial: number | undefined): Being | undefined => {
      if (serial === undefined) return undefined;
      const one = shard.being(serial);
      return one && !one.dead && !one.gone ? one : undefined;
    };

    // ---- the Artifacts of the Cult -------------------------------------------------------------

    const isArtifact = (thing: Thing): boolean => thing.data['crest'] === 'cult';

    function makeArtifact(into: Thing, budget: number, by: Being | undefined): Thing | undefined {
      const magic = use<MagicItems>('magic-items');
      const revamp = lootRevamp();
      if (!magic || !revamp) return undefined;
      const made = magic.make(into, { properties: 5, intensity: [50, 100] }, by);
      if (!made) return undefined;
      revamp.clear(made);
      revamp.generate(made, {
        budget: Math.max(CULT_ARTIFACT.leastBudget, budget),
        luck: by ? luckOf(by) : 0,
        prefix: 0,
        suffix: 0,
      });
      made.setHue(CULT_ARTIFACT.hue);
      made.set('crest', 'cult');
      made.set('nameLine', { cliloc: CULT_ARTIFACT.cliloc, args: `#${made.label}` });
      return made;
    }

    function giveArtifact(to: Being, budget: number, into?: Thing): Thing | undefined {
      if (into) return makeArtifact(into, budget, to);
      let where: 'pack' | 'bank' | 'ground' = 'pack';
      let made = to.pack?.fits(0x1f09, 1) ? makeArtifact(to.pack, budget, to) : undefined;
      if (!made && to.bankBox.fits(0x1f09, 1)) {
        made = makeArtifact(to.bankBox, budget, to);
        where = 'bank';
      }
      if (!made && to.pack) {
        made = makeArtifact(to.pack, budget, to);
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
      noteDeath(victim);
      if (!running() || !inKhaldun(victim)) return;
      // A death that gives no awards (a form laid down for another to rise) gives none here.
      if (victim.masterSerial !== undefined || victim.summoned || victim.noKillAwards) return;
      const fame = victim.natural?.fame ?? 0;
      if (fame <= 0) return;
      const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
        victim,
      );
      for (const who of earnedBy(victim, killer, shard, rights, true)) {
        const count = (kept(who.saved).count ?? 0) + countGain(fame, luckOf(who));
        if (artifactChance(count) > Math.random()) {
          if (giveArtifact(who, creatureBudget(fame, victim.kind))) {
            keep(who, { count: 0 });
            continue;
          }
        }
        keep(who, { count });
      }
    });

    // ---- the Researcher: turning in and the rewards ----------------------------------------------

    const isResearcher = (who: Being): boolean =>
      !who.isPlayer && bare(who.kind ?? '') === RESEARCHER_KIND;
    const artifactsIn = (by: Being): Thing[] =>
      (by.pack?.contents() ?? []).filter(
        (thing) => isArtifact(thing) && thing.container?.serial === by.pack?.serial,
      );

    function turnIn(researcher: Being, by: Being): void {
      if (!running() || by.dead || !by.isPlayer) return;
      const found = artifactsIn(by);
      if (found.length === 0) return void by.tellCliloc(1158675, researcher); // Bring me items of the Cult and I will reward you with valuable items.
      showTurnIn(by, {
        kind: TURN_IN_WINDOW,
        title: TITLE,
        verb: 'Turn in',
        things: () => (running() && !by.dead && by.isPlayer ? artifactsIn(by) : undefined),
        closed: () => void by.tellCliloc(1158675, researcher),
        hand: (thing) => {
          if (!thing.exists || thing.container?.serial !== by.pack?.serial) return false;
          if (researcher.gone || by.distanceTo(researcher) > 7) {
            by.tellCliloc(500446); // That is too far away.
            return false;
          }
          const points = (kept(by.saved).points ?? 0) + 1;
          keep(by, { points });
          thing.remove();
          by.tellCliloc(1158674, undefined, { args: String(points) }); // You have turned in ~1_COUNT~ artifacts of the Cult
          shard.emit('turned-in', { ...engine.describe(by), points });
          return artifactsIn(by).length > 0;
        },
      });
    }

    function showRewards(researcher: Being, by: Being): void {
      if (!by.isPlayer || by.dead || by.distanceTo(researcher) > 5) return;
      showRewardsList<string>(by, {
        kind: REWARDS_WINDOW,
        view: () => ({ title: TITLE, points: kept(by.saved).points ?? 0, rewards: REWARD_ROWS }),
        chosen: (key) => {
          const reward = REWARDS.find((one) => one.key === key);
          if (!reward) return;
          confirmThen(by, claimOf(reward), (yes) => {
            if (yes && !researcher.gone && by.distanceTo(researcher) <= 7) claim(by, reward.key);
          });
        },
      });
    }

    /** Makes a reward's thing into a container: a deed of its title. */
    function make(into: Thing, key: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !into.fits(reward.graphic, 1)) return undefined;
      const made = into.add(reward.kind, 1);
      if (!made) return undefined;
      if (reward.title !== undefined) made.set('title', reward.title);
      return made;
    }

    function claim(by: Being, key: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !ej()) return undefined;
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
      if (!ej() || !isResearcher(target) || !viewer.isPlayer || viewer.dead) return [];
      const fame = use<Fame>('fame');
      const locked = fame?.karmaLocked(viewer) ?? false;
      return [
        {
          cliloc: 1157652, // Turn In Artifacts of The Cult
          range: 2,
          enabled: running() && artifactsIn(viewer).length > 0,
          run: () => turnIn(target, viewer),
        },
        { cliloc: 1155593, range: 2, run: () => showRewards(target, viewer) }, // Claim Rewards
        // "will tithe gold for adventuring knights, locks karma, and restores life to distressed ghosts"
        {
          cliloc: 3006198, // Tithe Gold
          range: 2,
          run: () => void use<{ tithe(who: Being): Promise<void> }>('chivalry')?.tithe(viewer),
        },
        {
          cliloc: locked ? 3006197 : 3006196, // Unlock Karma / Lock Karma
          range: 2,
          run: () => {
            if (!fame) return;
            fame.setKarmaLocked(viewer, !locked);
            viewer.tellCliloc(!locked ? 1060192 : 1060191); // Your karma has been locked. / unlocked.
          },
        },
      ];
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      return ej() && isResearcher(who) ? [{ cliloc: 1158678 }] : []; // Artifacts of the Cult Trader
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

    // The Researcher's word to whoever comes near.
    let spokeAt = 0;
    onArrive((who) => {
      if (!who.isPlayer || who.dead) return;
      // Nearly every step is nowhere near, so that is asked first.
      if (
        Math.max(Math.abs(who.x - RESEARCHER.x), Math.abs(who.y - RESEARCHER.y)) > NEAR_RESEARCHER
      )
        return;
      if (Date.now() < spokeAt || who.map !== campMap() || !running()) return;
      const researcher = who.nearby(NEAR_RESEARCHER).find((one) => isResearcher(one));
      if (!researcher) return;
      spokeAt = Date.now() + SPEAK_EVERY;
      who.tellCliloc(1158675, researcher); // Bring me items of the Cult and I will reward you with valuable items.
    });

    // ---- the camp --------------------------------------------------------------------------------

    /** Whether someone wears the RBG Detective Branch's credential about their neck (a pet, its master). */
    function isDetective(who: Being): boolean {
      const one = who.isPlayer ? who : (who.master ?? who);
      return one
        .worn()
        .some(({ thing, layer }) => layer === NECK && thing.kind === 'rbg detective credential');
    }

    const isGuard = (who: Being): boolean => !who.isPlayer && bare(who.kind ?? '') === GUARD_KIND;
    /** A guard near says so: the way is shut, or open to a detective. */
    function guardSays(who: Being, pass: boolean): void {
      const player = who.isPlayer ? who : who.master;
      if (!player?.isPlayer) return;
      const guard = who.nearby(10).find(isGuard);
      if (!guard) return;
      const key = pass ? 'guardPassAt' : 'guardHaltAt';
      if (Number(player.data[key] ?? 0) > clock()) return;
      player.data[key] = clock() + 5 * SECOND;
      player.tellCliloc(pass ? 1158716 : 1158715, guard, { hue: 0x47e }); // *nods* Please proceed, Detective / Halt! Who goes there! Official RBG Detective personnel only!
    }
    /** The fence a tile is of, if it is one. */
    const fenceAt = (x: number, y: number) =>
      FENCES.find((fence) => fence.tiles.some(([fx, fy]) => fx === x && fy === y));
    /** Whether a step onto a fence is refused: true to stop it. */
    function fenced(who: Being, to: Spot): boolean {
      if (!ej() || who.isStaff) return false;
      const map = to.map ?? who.map;
      if (!inRect(CAMP, to.x, to.y) || map !== campMap()) return false;
      const fence = fenceAt(to.x, to.y);
      if (!fence) return false;
      const detective = isDetective(who);
      if (detective) {
        guardSays(who, true);
        return false;
      }
      // Along a fence, one already on it goes on.
      if (fenceAt(who.x, who.y)) return false;
      const shut = to.x === SHUT_TILE[0] && to.y === SHUT_TILE[1];
      if (!shut && fence.ways.includes(wayTo(who, to))) return false;
      guardSays(who, false);
      return true;
    }
    forbid('step', (who, to) => (fenced(who, to) ? { quiet: true } : undefined));
    forbid('creatureStep', (who, to) => who.masterSerial !== undefined && fenced(who, to));

    /** No magic into the camp, out of it, or about it. */
    function travelForbidden(how: string, spot: Spot, who?: Being): string | undefined {
      if (who?.isStaff || !inCamp(spot)) return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      if (how === 'teleportTo') return 'You cannot teleport from here to the destination.';
      return 'Thy spell doth not appear to work...';
    }

    /** The Lead Investigator, to a detective: what is known (1158700). */
    function investigate(investigator: Being, by: Being): void {
      if (!ej() || by.dead || by.distanceTo(investigator) > 3 || !isDetective(by)) return;
      investigator.face(wayTo(investigator, by));
      investigatorSheet().showThen(by, () => undefined);
    }

    /** The camp's built pieces, laid on Trammel from Endless Journey: how many parts were laid. */
    function layPieces(
      pieces: Pieces,
      at: { x: number; y: number; z: number },
      map: number,
    ): number[] {
      const made: number[] = [];
      for (const part of partsOf(pieces)) {
        const spot = { map, x: at.x + part.dx, y: at.y + part.dy, z: at.z + part.dz };
        if (
          shard.thingsAt(spot).some((one) => one.graphic === part.graphic && one.spot?.z === spot.z)
        )
          continue;
        const thing = shard.create(part.graphic, spot);
        if (!thing) continue;
        thing.place(spot);
        thing.setFixed(true);
        if (part.hue) thing.setHue(part.hue);
        made.push(thing.serial);
      }
      return made;
    }
    const camp = (): { things: number[]; guards: number[]; map: number } | undefined =>
      store.get<{ things: number[]; guards: number[]; map: number }>('camp');
    /** The camp from Endless Journey: its pieces on Trammel, its guards on its facet. */
    function layCamp(): number {
      const map = campMap();
      if (!ej() || map === undefined || camp()) return 0;
      const things =
        map === TRAMMEL
          ? [
              ...layPieces(CAMP_PIECES, CAMP_AT, map),
              ...layPieces(ENTRANCE_PIECES, ENTRANCE_AT, map),
              ...layPieces(WORKSHOP_PIECES, WORKSHOP_AT, map),
            ]
          : [];
      const guards = GUARDS.map(
        (at) =>
          engine.addSpawner({
            kind: GUARD_KIND,
            count: 1,
            map,
            ...at,
            range: 0,
            respawnSeconds: 300,
          }).id,
      );
      store.set('camp', { things, guards, map });
      return things.length + guards.length;
    }
    function liftCamp(): number {
      const was = camp();
      if (!was) return 0;
      let taken = 0;
      for (const serial of was.things) {
        const thing = thingOf(serial);
        if (thing) {
          thing.remove();
          taken++;
        }
      }
      for (const id of was.guards) if (engine.removeSpawner(id)) taken++;
      store.delete('camp');
      return taken;
    }

    // ---- Caddellite ------------------------------------------------------------------------------

    const isInfused = (thing: Thing | undefined): boolean => thing?.infused === CADDELLITE;
    const isTool = (thing: Thing | undefined): boolean => thing?.data['caddelliteTool'] === true;

    function harvestInfusion(by: Being, tool: Thing | undefined): string | undefined {
      return running() && isTool(tool) && inLostLands(by.map, by.x, by.y) ? CADDELLITE : undefined;
    }
    function harvested(
      by: Being,
      tool: Thing | undefined,
      how: 'mining' | 'lumberjacking' | 'fishing',
    ): void {
      if (harvestInfusion(by, tool) === undefined || METEORITE_CHANCE <= Math.random()) return;
      const made = by.give('rough meteorite', 1) ?? by.drop('rough meteorite', 1);
      if (!made) return;
      // You discover a meteorite in the dirt! / in the tree! / entangled in your line!
      by.tellCliloc(how === 'mining' ? 1158663 : how === 'lumberjacking' ? 1158665 : 1158664);
      shard.emit('meteorite', { ...engine.describe(by), how });
    }
    function craftInfusion(by: Being, trade: string, allInfused: boolean): string | undefined {
      if (!allInfused || !running() || by.map !== campMap()) return undefined;
      const rect = WORKPLACES[workplaceOf(trade)];
      return inRect(rect, by.x, by.y) ? CADDELLITE : undefined;
    }
    function troughFilled(by: Being, vessel: Thing, trough: Thing): void {
      const at = trough.spot;
      const infused =
        running() && at !== undefined && inCamp({ map: trough.map ?? by.map, x: at.x, y: at.y });
      vessel.setInfused(infused ? CADDELLITE : undefined);
    }
    function polish(meteorite: Thing, by: Being): boolean {
      if (meteorite.kind !== 'rough meteorite' || meteorite.data['polished'] === true) return false;
      if (!meteorite.holder?.is(by)) {
        by.tellCliloc(1005425); // You may only wipe down items you are holding or carrying.
        return true;
      }
      engine.setGraphic(meteorite, POLISHED_METEORITES[random(POLISHED_METEORITES.length)]!);
      meteorite.setHue(0);
      meteorite.set('polished', true);
      by.sound(0x248);
      return true;
    }

    // ---- the tasty treats and the icon -----------------------------------------------------------

    /** The pets fed a Caddellite treat, by serial: until when (ms), and whose. Kept in the store, that its end is told whatever became of the pet. */
    const treats = (): Record<string, { until: number; by: number; name: string }> =>
      store.get<Record<string, { until: number; by: number; name: string }>>('treats') ?? {};
    const treated = (pet: Being): boolean =>
      !pet.dead && (treats()[String(pet.serial)]?.until ?? 0) > clock();
    function feedTreat(treat: Thing, by: Being, pet: Being): void {
      if (pet.isPlayer || pet.master?.is(by) !== true || pet.dead)
        return void by.tellCliloc(500329); // That's not your pet!
      if (treated(pet)) return void by.tellCliloc(1113051); // Your pet is still enjoying the last tasty treat!
      // One not made of Caddellite at the camp infuses nothing ("Crafting away from the camp will result in items not being caddellite infused").
      if (!isInfused(treat)) return void by.tell('That treat holds no Caddellite.');
      store.set('treats', {
        ...treats(),
        [String(pet.serial)]: {
          until: clock() + TREAT_MINUTES * MINUTE,
          by: by.serial,
          name: pet.name,
        },
      });
      by.tellCliloc(1158685); // Your pet is now Caddellite infused by this treat.
      pet.sound(0x1ea);
      engine.glow(pet, 0x373a, 10, 15, 0);
      treat.consume(1);
      showIcon(by);
    }
    function showIcon(who: Being): void {
      if (!who.isPlayer) return;
      const icons = use<BuffIcons>('buff-icons');
      if (!icons) return;
      const held = who.inHands.find(isInfused);
      // Only the pets fed a treat are looked at, never everyone in the world: this runs at every change of gear.
      const pet = Object.keys(treats())
        .map((serial) => shard.being(Number(serial)))
        .find((one) => one !== undefined && one.masterSerial === who.serial && treated(one));
      if (!held && !pet) return icons.hide(who, 'caddellite infused');
      const weapon = held !== undefined && held.arms?.weapon !== undefined;
      const book = held !== undefined && SPELLBOOKS.has(held.graphic);
      icons.show(who, 'caddellite infused', {
        args: [weapon ? 100 : 0, book ? 100 : 0, pet?.name ?? '', pet ? 100 : 0],
      });
    }
    onGearChange((who) => showIcon(who));

    // The First Aid Belt holds bandages, of one sort, a thousand at most.
    forbid('put', (_by, { thing, into }) => {
      if ('isPlayer' in into || into.kind !== 'khaldun first aid belt') return undefined;
      const inside = into.contents();
      const sortOf = (one: Thing): string =>
        one.kind === 'enhanced bandage' ? 'enhanced' : one.graphic === BANDAGE ? 'plain' : '';
      if (!sortOf(thing) || inside.some((one) => sortOf(one) !== sortOf(thing)))
        return 'The container can not hold that type of object.'; // 1074836
      const held = inside.reduce((sum, one) => sum + one.amount, 0);
      if (held + thing.amount > BELT_HOLDS) return 'That container cannot hold more items.'; // 1080017
      return undefined;
    });
    onLogin((who) => after(1, () => !who.gone && showIcon(who)));

    // ---- the fallen star's guard: what harms Khal Ankur's own ------------------------------------

    const siteOf = (who: Being): string | undefined => {
      const id = who.data['championSpawn'] ?? who.data['championOf'];
      return typeof id === 'string' && (CHAMPION_IDS as readonly string[]).includes(id)
        ? id
        : undefined;
    };
    const guarded = (who: Being): boolean =>
      !who.isPlayer && running() && siteOf(who) !== undefined && inKhaldun(who);
    /** Whether harm from someone reaches what the fallen star guards. */
    function mayHarm(from: Being | undefined): boolean {
      if (!from) return false;
      if (!from.isPlayer) {
        // A pet fed a Caddellite treat; a creature provoked by one playing a Caddellite instrument.
        if (from.masterSerial !== undefined) return treated(from);
        return from.data['provokedWith'] === CADDELLITE;
      }
      const spell = use<Combat>('combat')?.bySpell() === true;
      const held = from.inHands.filter(isInfused);
      if (!spell) return held.some((thing) => thing.arms?.weapon !== undefined);
      return (
        held.some((thing) => SPELLBOOKS.has(thing.graphic)) ||
        from
          .worn()
          .some(({ thing, layer }) => (layer === NECK || layer === HELM) && isInfused(thing))
      );
    }
    adjust('harm', (target, from, damage) => {
      if (damage <= 0 || target.isPlayer) return damage;
      if (shielded(target)) return 0;
      return guarded(target) && !mayHarm(from) ? 0 : damage;
    });

    // ---- Khal Ankur ------------------------------------------------------------------------------

    const ankurs = (): Record<string, AnkurState> =>
      store.get<Record<string, AnkurState>>('ankurs') ?? {};
    const ankurOf = (self: Being): AnkurState | undefined => {
      const state = ankurs()[String(self.serial)];
      return state?.run === engine.run ? state : undefined;
    };
    const setAnkur = (self: Being, state: AnkurState | undefined): void => {
      const all = { ...ankurs() };
      if (state) all[String(self.serial)] = { ...state, run: engine.run };
      else delete all[String(self.serial)];
      store.set('ankurs', all);
    };
    // A restart: Khal Ankur and his Generals are saved, and his again as they stood. What is kept of one
    // from before creatures were saved, whose serials were handed out again, is let go.
    {
      const all = ankurs();
      const now: Record<string, AnkurState> = {};
      for (const [serial, state] of Object.entries(all)) {
        if (state.run === engine.run) {
          now[serial] = state;
          continue;
        }
        const one = shard.creature(Number(serial), 'khalankur', state.run ?? -1);
        if (!one || one.dead) continue;
        const generals = state.generals.filter((general) => {
          const kept = shard.creature(general, WARRIOR_KIND, state.run ?? -1);
          return kept !== undefined && !kept.dead;
        });
        now[serial] = { ...state, generals, run: engine.run };
      }
      store.set('ankurs', now);
    }
    // His star colour is the meteors' coming, whose timers a restart or a reload ends: he is himself again, and may call them anew.
    for (const one of engine.creaturesOfKind((kind) => bare(kind) === 'khalankur'))
      if (!one.dead && one.hue !== 0) one.setHue(0);
    /** Khal Ankur is shielded while a General of his lives, from the moment he comes as a champion. */
    const shielded = (who: Being): boolean =>
      !who.isPlayer && bare(who.kind ?? '') === 'khalankur' && ankurOf(who)?.shielded === true;

    function raiseGeneral(self: Creature): Creature | undefined {
      for (let tries = 0; tries < 25; tries++) {
        const x = self.x + between(-4, 4),
          y = self.y + between(-4, 4);
        const z = engine.standableZ({ map: self.map, x, y });
        if (z === undefined) continue;
        const at = { map: self.map, x, y, z };
        const made = engine.makeCreature(WARRIOR_KIND, at, 8);
        if (!made) return undefined;
        made.order('rank general');
        made.data['championSpawn'] = self.data['championOf'];
        made.data['untamable'] = true;
        made.setHome(at, 8);
        engine.glow(made, 0x3709, 1, 30, 0);
        return made;
      }
      return undefined;
    }

    function khalAnkurThinks(self: Creature): void {
      if (typeof self.data['championOf'] !== 'string') return;
      const now = clock();
      let state = ankurOf(self);
      if (!state) {
        // Come as a champion: shielded, until his Generals are gone.
        state = { nextGeneral: 0, nextSay: 0, nextMeteor: 0, generals: [], shielded: true };
      }
      if (!state.shielded) return void (ankurOf(self) ?? setAnkur(self, state));
      const generals = state.generals.filter((serial) => alive(serial));
      if (now >= state.nextSay) {
        const line = SAYINGS[random(SAYINGS.length)]!;
        for (const who of self.nearby(18))
          if (who.isPlayer) who.tellCliloc(line, self, { hue: 0x25 });
        state = { ...state, nextSay: now + between(SAY_SECONDS[0], SAY_SECONDS[1]) * SECOND };
      }
      if (now >= state.nextGeneral) {
        const general = raiseGeneral(self);
        state = {
          ...state,
          generals: general ? [...generals, general.serial] : generals,
          nextGeneral: now + between(GENERAL_SECONDS[0], GENERAL_SECONDS[1]) * SECOND,
        };
      } else if (generals.length === 0) state = { ...state, generals, shielded: false };
      else state = { ...state, generals };
      setAnkur(self, state);
    }

    function khalAnkurHit(self: Creature, _target: Being): void {
      const state = ankurOf(self);
      const now = clock();
      if (self.hue !== 0 || self.hits >= self.hitsMax * METEOR_BELOW) return;
      if (state && now < state.nextMeteor) return;
      if (METEOR_CHANCE <= Math.random()) return;
      self.setHue(2745);
      let tick = 1;
      const flash = (): void => {
        if (self.dead || self.gone) return;
        if (tick < 15) {
          const x = self.x + between(-7, 7),
            y = self.y + between(-7, 7);
          const z = engine.standableZ({ map: self.map, x, y }) ?? self.z;
          engine.sparkle({ map: self.map, x, y, z }, 0x3789, 0);
          tick++;
          return void after(2, flash);
        }
        clearAround(self);
      };
      after(2, flash);
      setAnkur(self, {
        ...(state ?? { nextGeneral: 0, nextSay: 0, generals: [], shielded: false }),
        nextMeteor: now + between(METEOR_REST[0], METEOR_REST[1]) * SECOND,
      });
    }

    /** His meteors fall: everyone near thrown about him, held three seconds and struck. */
    function clearAround(self: Creature): void {
      const spots: Required<Spot>[] = [];
      for (let dx = -7; dx <= 7; dx++)
        for (let dy = -7; dy <= 7; dy++) {
          if (dx * dx + dy * dy > 49) continue;
          const z = engine.standableZ({ map: self.map, x: self.x + dx, y: self.y + dy });
          if (z !== undefined) spots.push({ map: self.map, x: self.x + dx, y: self.y + dy, z });
        }
      for (const spot of spots) if (Math.random() < 0.5) engine.sparkle(spot, 0x3789, 0);
      after(0.5, () => {
        if (self.dead || self.gone) return;
        const combat = use<Combat>('combat');
        for (const who of self.nearby(6)) {
          if (who.dead || who.isStaff) continue;
          if (!who.isPlayer && who.masterSerial === undefined && !who.summoned) continue;
          const spot = spots[random(spots.length)];
          if (spot) engine.teleport(who, spot);
          who.setFrozen(true);
          // On the game's clock, that a reload of the scripts meanwhile does not leave them held.
          engine.later(3, () => {
            if (who.gone) return;
            who.setFrozen(false);
            who.tellCliloc(1005603); // You can move again!
          });
          const amount = Math.max(10, Math.min(75, Math.trunc(who.hits * 0.6)));
          if (combat) combat.harm(who, amount, { physical: 100 }, self);
          else who.damage(amount, self);
        }
      });
      self.setHue(0);
    }

    /** One of his Generals, or anything of the spawn, gone: kept count. */
    function noteDeath(victim: Being): void {
      if (bare(victim.kind ?? '') === 'khalankur') {
        const state = ankurOf(victim);
        // His Generals go with him.
        for (const serial of state?.generals ?? []) {
          const one = alive(serial);
          if (one && !one.isPlayer) (one as Creature).remove();
        }
        setAnkur(victim, undefined);
      }
    }

    // ---- the Mask and the Pendant: Meteor Breath ------------------------------------------------

    function meteorBreath(item: Thing, by: Being): void {
      if (!by.worn().some(({ thing }) => thing.serial === item.serial))
        return void by.tellCliloc(1116250); // That must be equipped before you can use it.
      const wait = Number(item.data['chargeSeconds'] ?? 0);
      if (Number(item.data['charges'] ?? 1) <= 0 || wait > 0)
        return void by.tellCliloc(1074882, undefined, { args: String(Math.max(1, wait)) }); // You must wait ~1_val~ seconds for this to recharge.
      if (by.town?.guarded) return void by.tell('You cannot cast this in town!');
      const spell = engine.spell(55); // Meteor Swarm
      if (!spell) return;
      use<{
        cast(caster: Being, id: number, scroll?: Thing, options?: { worn?: Thing }): void;
      }>('magic')?.cast(by, 55, undefined, { worn: item });
    }
    // Spent, a charge comes back five minutes later, counted only while it is worn. Only those who may
    // be wearing a spent piece are looked at: whoever's gear has changed (a charge spent is such a
    // change) or who has come into the game, until they are found to wear none.
    const recharging = new Set<number>();
    for (const who of shard.players()) recharging.add(who.serial);
    onLogin((who) => recharging.add(who.serial));
    onGearChange((who) => {
      if (who.isPlayer) recharging.add(who.serial);
    });
    every(1, () => {
      for (const serial of [...recharging]) {
        const who = shard.being(serial);
        let spent = false;
        if (who && !who.gone)
          for (const { thing } of who.worn()) {
            if (thing.kind !== 'mask of khal ankur' && thing.kind !== 'pendant of khal ankur')
              continue;
            if (Number(thing.data['charges'] ?? 1) > 0) continue;
            spent = true;
            const left = Number(thing.data['chargeSeconds'] ?? METEOR_BREATH_SECONDS) - 1;
            if (left > 0) thing.set('chargeSeconds', left);
            else {
              thing.set('chargeSeconds', undefined);
              thing.set('charges', 1);
            }
          }
        if (!spent) recharging.delete(serial);
      }
    });

    // ---- the hidden chests -----------------------------------------------------------------------

    const locks = (): Locks | undefined => use<Locks>('locks');
    const chests = (): Chest[] => store.get<Chest[]>('chests') ?? [];
    const setChests = (next: Chest[]): void => store.set('chests', next);
    const pending = (): Pending[] => store.get<Pending[]>('pendingChests') ?? [];

    /** The rarer things of a Khaldun chest, each at so many times its odds (a puzzle chest's, twice). */
    function premium(chest: Thing, odds: number, budget: number): void {
      if (Math.random() < CHEST_FILL.counterfeit * odds)
        chest.add('counterfeit platinum', 1, { apart: true });
      if (Math.random() < CHEST_FILL.painting * odds)
        chest.add(PAINTINGS[random(PAINTINGS.length)]!, 1);
      if (Math.random() < CHEST_FILL.artifact * odds) makeArtifact(chest, budget, undefined);
      if (Math.random() < CHEST_FILL.relic * odds) chest.add(RELICS[random(RELICS.length)]!, 1);
    }
    /** The budget of an Artifact of the Cult found in a chest: a treasure chest's (game/features/kotl-city/_data.ts). */
    const budget = (): number => chestBudget(Math.random(), Math.random());
    function fill(chest: Thing): void {
      for (const thing of chest.contents()) thing.remove();
      for (let i = between(CHEST_FILL.gems[0], CHEST_FILL.gems[1]); i > 0; i--)
        chest.add(GEMS[random(GEMS.length)]!, 1);
      chest.add(0x0eed, between(CHEST_FILL.gold[0], CHEST_FILL.gold[1]));
      if (Math.random() < CHEST_FILL.supply) {
        const [kind, least, most] = SUPPLIES[random(SUPPLIES.length)]!;
        if (engine.named(kind)) chest.add(kind, between(least, most));
      }
      premium(chest, 1, budget());
      chest.set('lockable', true);
      locks()?.lock(chest, CHEST.lock, CHEST.hardest);
      locks()?.trap(chest, 1, CHEST.poison);
      chest.setHidden(true);
    }
    /** A spot in Khaldun a chest may stand on: forty tries. */
    function chestSpot(map: number): Required<Spot> | undefined {
      for (let tries = 0; tries < 40; tries++) {
        const x = CHEST_AREA[0] + random(CHEST_AREA[2]);
        const y = CHEST_AREA[1] + random(CHEST_AREA[3]);
        const z = engine.standableZ({ map, x, y });
        if (z === undefined || !inKhaldun({ map, x, y, z })) continue;
        if (shard.thingsAt({ map, x, y }).length > 0) continue;
        return { map, x, y, z };
      }
      return undefined;
    }
    function hideChest(map: number): Chest | undefined {
      const at = chestSpot(map);
      if (!at) return undefined;
      const chest = shard.create(CHEST_KIND, at);
      if (!chest) return undefined;
      engine.setGraphic(chest, CHEST.graphics[random(CHEST.graphics.length)]!);
      chest.place(at);
      chest.setFixed(true);
      chest.setHue(CHEST.hue);
      fill(chest);
      return { serial: chest.serial, map };
    }
    const isHiddenChest = (thing: Thing): boolean =>
      chests().some((one) => one.serial === thing.serial);
    function opened(chest: Thing): void {
      if (!isHiddenChest(chest)) return;
      const list = chests();
      const one = list.find((c) => c.serial === chest.serial)!;
      if (one.goneAt !== undefined) return;
      setChests(
        list.map((c) =>
          c.serial === chest.serial ? { ...c, goneAt: clock() + CHEST.goneMinutes * MINUTE } : c,
        ),
      );
      shard.emit('chest', { serial: chest.serial, map: one.map });
    }
    after(0, () =>
      locks()?.watch({ picked: (chest) => opened(chest), unlocked: (chest) => opened(chest) }),
    );
    function tendChests(): void {
      const now = clock();
      const keepList: Chest[] = [];
      const later = [...pending()];
      for (const one of chests()) {
        const chest = thingOf(one.serial);
        if (!chest || (one.goneAt !== undefined && one.goneAt <= now)) {
          chest?.remove();
          later.push({
            map: one.map,
            at: now + between(CHEST.againSeconds[0], CHEST.againSeconds[1]) * SECOND,
          });
          continue;
        }
        keepList.push(one);
      }
      const due = later.filter((one) => one.at <= now);
      const wait = later.filter((one) => one.at > now);
      for (const one of due) {
        if (!running() || !mapOpen(one.map)) continue;
        const made = hideChest(one.map);
        if (made) keepList.push(made);
        else wait.push({ map: one.map, at: now + MINUTE });
      }
      setChests(keepList);
      store.set('pendingChests', wait);
    }
    const hiddenChests = (): Thing[] =>
      chests().flatMap((one) => {
        const chest = thingOf(one.serial);
        return chest?.hidden && chest.spot ? [chest] : [];
      });
    function reveal(by: Being, at: Spot, range: number): number {
      if (!ej()) return 0;
      let count = 0;
      for (const chest of hiddenChests()) {
        const spot = chest.spot!;
        if (chest.map !== by.map) continue;
        if (Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y)) > range) continue;
        const skill = by.skill('Detecting Hidden');
        if (skill < CHEST.reveal[0]) continue;
        if (
          !by.checkSkill(
            'Detecting Hidden',
            (skill - CHEST.reveal[0]) / (CHEST.reveal[1] - CHEST.reveal[0]),
          )
        )
          continue;
        chest.setHidden(false);
        count++;
      }
      return count;
    }
    /**
     * Detecting Hidden in passing (`skills/passive-detection.ts`): a hidden chest within four tiles
     * of a walker with 80 or more may be sensed, a roll out of three hundred against their skill.
     * Sensed, not found: the walker is told something is hidden near, and the chest stays hidden.
     */
    function sense(who: Being, range: number): boolean {
      if (!ej() || chests().length === 0 || !inKhaldun(who)) return false;
      const skill = who.skill('Detecting Hidden');
      if (skill < CHEST.reveal[0]) return false;
      const reach = Math.min(range, CHEST.noticeRange);
      let sensed = false;
      for (const chest of hiddenChests()) {
        const spot = chest.spot!;
        if (chest.map !== who.map) continue;
        if (Math.max(Math.abs(spot.x - who.x), Math.abs(spot.y - who.y)) > reach) continue;
        if (random(300) < Math.trunc(skill)) sensed = true;
      }
      return sensed;
    }
    /** A Khaldun puzzle chest filled while the event runs: the rarer things too, at twice the odds. */
    function puzzleFilled(chest: Thing): void {
      if (!running() || chest.map === undefined || !chest.spot) return;
      if (!inKhaldun({ map: chest.map, x: chest.spot.x, y: chest.spot.y })) return;
      premium(chest, PUZZLE_ODDS, budget());
    }

    // ---- placing and taking away -----------------------------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');

    function place(): number {
      const map = campMap();
      if (placed() || !ej() || map === undefined) return 0;
      const spawners = [
        engine.addSpawner({
          kind: RESEARCHER_KIND,
          count: 1,
          map,
          ...RESEARCHER,
          range: 0,
          respawnSeconds: 300,
        }).id,
        engine.addSpawner({
          kind: INVESTIGATOR_KIND,
          count: 1,
          map,
          ...INVESTIGATOR,
          range: 0,
          respawnSeconds: 300,
        }).id,
        engine.addSpawner({
          kind: TINKER_KIND,
          count: 1,
          map,
          ...TINKER,
          range: 0,
          respawnSeconds: 300,
        }).id,
      ];
      store.set('placed', { spawners, map } satisfies Placed);
      const champions = use<ChampionSpawns>('champion-spawns');
      let raised = 0;
      for (const id of CHAMPION_IDS) if (champions?.raiseEvent(id)) raised++;
      const made: Chest[] = [...chests()];
      for (const facet of [FELUCCA, TRAMMEL]) {
        if (!mapOpen(facet)) continue;
        for (let i = made.filter((one) => one.map === facet).length; i < CHESTS_PER_FACET; i++) {
          const chest = hideChest(facet);
          if (chest) made.push(chest);
        }
      }
      setChests(made);
      const count = spawners.length + raised + made.length;
      shard.emit('placed', { made: count });
      return count;
    }

    function remove(): number {
      const was = placed();
      let taken = 0;
      for (const id of was?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      const champions = use<ChampionSpawns>('champion-spawns');
      for (const id of CHAMPION_IDS) if (champions?.lowerEvent(id)) taken++;
      for (const one of chests()) {
        const chest = thingOf(one.serial);
        if (chest) {
          chest.remove();
          taken++;
        }
      }
      store.delete('chests');
      store.delete('pendingChests');
      store.delete('placed');
      if (was) shard.emit('removed', { taken });
      return taken;
    }

    /** What stands is what the setting says: placed while the event runs, taken away when it stops; the camp from Endless Journey. */
    function sync(): void {
      if (ej() && !camp()) layCamp();
      else if (!ej() && camp()) liftCamp();
      if (running() && !placed()) place();
      else if (!running() && placed()) remove();
    }
    after(1, sync);
    every(60, sync);
    /** What is kept of a Khal Ankur who is no more (gone without dying: taken away) is let go, that nothing else comes by it. */
    function tendAnkurs(): void {
      const all = ankurs();
      const left: Record<string, AnkurState> = {};
      for (const [serial, state] of Object.entries(all)) {
        const one = shard.creature(Number(serial), 'khalankur', state.run ?? -1);
        if (one && !one.dead && !one.gone) left[serial] = state;
      }
      if (Object.keys(left).length !== Object.keys(all).length) store.set('ankurs', left);
    }
    after(1, tendAnkurs);
    every(5, () => {
      tendAnkurs();
      if (placed()) tendChests();
      // A treat's infusion worn off: its master is told.
      const all = treats();
      const ended = Object.entries(all).filter(([, one]) => one.until <= clock());
      if (ended.length === 0) return;
      const left = { ...all };
      for (const [serial, one] of ended) {
        delete left[serial];
        const master = shard.being(one.by);
        if (master?.isPlayer) {
          master.tellCliloc(1158687); // Your pet is no longer Caddellite infused.
          showIcon(master);
        }
      }
      store.set('treats', left);
    });

    /** Khaldun's points on Felucca, made Trammel's: worked out once for the world's spawn points, which change only with the content. */
    const trammelPoints = (all: ReturnType<typeof engine.spawnPoints>) =>
      all
        .filter(
          (point) =>
            point.map === FELUCCA &&
            engine.placeAt({ map: FELUCCA, x: point.x, y: point.y })?.name === DUNGEON,
        )
        .map((point) => ({
          ...point,
          id: `trammel khaldun ${point.id}`,
          map: TRAMMEL,
          since: 'ej' as const,
        }));
    let worked:
      | { from: ReturnType<typeof engine.spawnPoints>; points: ReturnType<typeof trammelPoints> }
      | undefined;

    /** Khaldun on Trammel, as Felucca's, from Endless Journey: its spawn points (raised with the world's). */
    function spawnPoints() {
      if (!ej() || !mapOpen(TRAMMEL)) return [];
      // Asked each time the world's spawns are tended: looking up every point's region each time was the most of their cost.
      const all = engine.spawnPoints();
      if (worked?.from !== all) worked = { from: all, points: trammelPoints(all) };
      return [...worked.points];
    }

    // ---- for staff -------------------------------------------------------------------------------

    function status(): KhaldunStatus {
      const s = season();
      // Only the creatures of the kinds asked about are looked at, the living ones, in one pass:
      // the panel asks this every few seconds, and a world holds tens of thousands of creatures.
      const asked = new Set([
        RESEARCHER_KIND,
        INVESTIGATOR_KIND,
        TINKER_KIND,
        GUARD_KIND,
        'khalankur',
      ]);
      const living = new Map<string, Being[]>();
      for (const one of engine.creaturesOfKind((kind) => asked.has(bare(kind)))) {
        if (one.dead) continue;
        const kind = bare(one.kind ?? '');
        let ofKind = living.get(kind);
        if (!ofKind) living.set(kind, (ofKind = []));
        ofKind.push(one);
      }
      const kinds = (kind: string) => (living.get(kind)?.length ?? 0) > 0;
      const raised = new Set(
        (use<ChampionSpawns>('champion-spawns')?.status() ?? []).map((one) => one.id),
      );
      const ankur = living.get('khalankur') ?? [];
      return {
        setting: mine.running,
        running: running(),
        season: { starts: `${two(s.from[0])}-${two(s.from[1])}`, days: s.days },
        campMap: campMap() ?? null,
        camp: camp() !== undefined,
        placed: placed() !== undefined,
        researcher: kinds(RESEARCHER_KIND),
        investigator: kinds(INVESTIGATOR_KIND),
        tinker: kinds(TINKER_KIND),
        guards: living.get(GUARD_KIND)?.length ?? 0,
        champions: CHAMPION_IDS.map((id) => {
          const one = ankur.find((a) => a.data['championOf'] === id);
          const state = one ? ankurOf(one) : undefined;
          return {
            id,
            map: id === 'khaldun felucca' ? FELUCCA : TRAMMEL,
            raised: raised.has(id),
            khalAnkur: one
              ? {
                  serial: one.serial,
                  hits: one.hits,
                  hitsMax: one.hitsMax,
                  shielded: state?.shielded === true,
                  generals: (state?.generals ?? []).filter((serial) => alive(serial)).length,
                }
              : null,
          };
        }),
        chests: chests().flatMap((one) => {
          const chest = thingOf(one.serial);
          return chest?.spot
            ? [
                {
                  serial: one.serial,
                  map: one.map,
                  x: chest.spot.x,
                  y: chest.spot.y,
                  hidden: chest.hidden,
                  locked: locks()?.isLocked(chest) ?? false,
                  goneAt: one.goneAt !== undefined ? new Date(one.goneAt).toISOString() : null,
                },
              ]
            : [];
        }),
        treatedPets: Object.entries(treats())
          .filter(([, one]) => one.until > clock())
          .map(([serial, one]) => ({
            serial: Number(serial),
            name: one.name,
            master: shard.nameOf(one.by) ?? null,
            secondsLeft: Math.max(0, Math.round((one.until - clock()) / 1000)),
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
      if (!ej()) return { error: 'The Treasures of Khaldun are from Endless Journey on.' };
      if (action === 'place') {
        if (!running())
          return {
            error:
              'The Treasures of Khaldun are not running: set its setting to on, or in season while it is.',
          };
        if (placed()) return 'The Treasures of Khaldun are placed already.';
        return `Placed ${place()} things of the Treasures of Khaldun.`;
      }
      if (action === 'remove') return `Took away ${remove()} things of the Treasures of Khaldun.`;
      if (action === 'camp') {
        liftCamp();
        return `Laid the camp again: ${layCamp()} things and guards.`;
      }
      if (action === 'chests') {
        if (!placed()) return { error: 'The Treasures of Khaldun are not placed.' };
        for (const one of chests()) thingOf(one.serial)?.remove();
        setChests([]);
        store.delete('pendingChests');
        const made: Chest[] = [];
        for (const facet of [FELUCCA, TRAMMEL])
          if (mapOpen(facet))
            for (let i = 0; i < CHESTS_PER_FACET; i++) {
              const chest = hideChest(facet);
              if (chest) made.push(chest);
            }
        setChests(made);
        return `Hid ${made.length} chests in Khaldun.`;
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
            ? `Gave ${who.name} an Artifact of the Cult.`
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
        error: 'Say the action: place, remove, camp, chests, points, artifact or reward.',
      };
    }

    command('treasuresofkhaldun', {
      access: 'gm',
      usage: 'treasuresofkhaldun [place | remove | camp | chests | status]',
      help: "places the Treasures of Khaldun's people, Khal Ankur's champion spawn and the hidden chests (while the event's setting runs it); remove takes them away; camp lays the camp before Khaldun again; chests hides the chests afresh; status says how it stands",
      run(by, args) {
        const action = args[0] ?? 'status';
        if (action === 'status') {
          const s = status();
          return by.tell(
            `Treasures of Khaldun: the setting is ${s.setting}, and it ${s.running ? 'runs' : 'does not run'}; ${s.placed ? 'placed' : 'not placed'}; the camp ${s.camp ? 'laid' : 'not laid'}; ${s.chests.length} chests; ${s.champions.filter((one) => one.raised).length} champion spawns; ${s.players.length} players have points or a count.`,
          );
        }
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('treasures-of-khaldun', {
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
      useTitleDeed,
      isDetective,
      inCamp,
      travelForbidden,
      investigate,
      isInfused,
      harvestInfusion,
      harvested,
      craftInfusion,
      troughFilled,
      feedTreat,
      treated,
      polish,
      meteorBreath,
      khalAnkurThinks,
      khalAnkurHit,
      shielded,
      guarded,
      mayHarm,
      reveal,
      sense,
      puzzleFilled,
      spawnPoints,
      seasonalEvent: (): SeasonalEvent => ({
        key: 'treasures-of-khaldun',
        name: 'Treasures of Khaldun',
        since: 'ej',
        publish: 'Publish 101',
        mode: mine.running as SeasonalEvent['mode'],
        running: running(),
        season: season(),
        setting: { script: 'system:treasures-of-khaldun', name: 'running' },
        about:
          "Khal Ankur's champion spawn stands in Khaldun, its creatures harmed only by Caddellite; Caddellite is gathered in the Lost Lands and worked in the camp; Khaldun's creatures give Artifacts of the Cult, which the Researcher takes for rewards, and hidden chests lie in it.",
      }),
    } satisfies TreasuresOfKhaldun);
  },
  {
    about:
      "The Treasures of Khaldun, from Endless Journey (Publish 101): the camp before Khaldun and Khaldun on Trammel; and while the event runs (staff turn it on, or let it run in season) Khal Ankur's champion spawn and its invulnerability to all but Caddellite, Caddellite's harvesting and crafting, Artifacts of the Cult and the Researcher's rewards, and the hidden chests.",
    since: 'ej',
  },
);
