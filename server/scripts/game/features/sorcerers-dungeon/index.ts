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
import { creatureBudget } from '../../items/_loot-revamp.ts';
import { propertyOf } from '../../items/_properties.ts';
import {
  eventSeason,
  seasonOf,
  seasonSettings,
  type SeasonalEvent,
} from '../seasonal-events/_data.ts';
import { Sheet, confirmThen, previews, windowKind } from '../../_ui/index.ts';
import {
  claimQuestion,
  showRewardsList,
  showTurnIn,
  tradePreviews,
  type RewardRow,
} from '../_turn-in.ts';
import {
  CAMP,
  DUNGEON,
  ENCHANTED_ARTIFACT,
  HATCHLINGS,
  HATCH_SECONDS,
  ILSHENAR,
  JAWBONE_PLACES,
  LANTERNS,
  MOST_AT_ONCE,
  NEXT_ROOM_MINUTES,
  RESEARCHER,
  REWARDS,
  ROOMS,
  SORCERERS_SEASON,
  SWEETS,
  TO_KILL,
  TRICKS,
  TRICK_CHANCE,
  TROOPS,
  TROOP_SECONDS,
  artifactChance,
  countGain,
  inRect,
} from './_data.ts';

/**
 * The Treasures of the Sorcerer's Dungeon, from Time of Legends: Publish 98
 * (on every shard with Publish 98.1, 15 August 2017), "through November
 * 14th, 2017": "The Sorcerer's Dungeon has been taken over by the Pumpkin
 * King!" It "follows the same formula as Treasures of Doom and Treasures of
 * the Kotl City".
 *
 * - **The rooms** (_data.ts): "Only one room in the dungeon is
 *   active at any time, each room is ruled by one of the Pumpkin King's
 *   minions who will appear when a quantity of the room's occupants have
 *   been killed; however be aware that new arrivals will continue to appear
 *   in the room as long as their leader survives, and he/she cannot be
 *   enticed away from his/her troops." Every two to five seconds a zombie,
 *   skeletal knight, gargoyle, lich or lich lord comes into the room, fifteen
 *   at most; when seventy have fallen its leader comes, kept to the room. In
 *   order: the Nightmare Fairy, the Jack in the Box, the Headless Elf, the
 *   Abominable Snowman, the Twisted Holiday Tree, the Rabid Reindeer, the
 *   Garish Gingerman, the Stocking Serpent, and Jack the Pumpkin King. A
 *   leader slain, the room's troops are left to be fought, and one to three
 *   minutes on the next room wakes (taking them away), after the last the
 *   first again.
 * - **Jack the Pumpkin King** (creatures/named/jack-the-pumpkin-king.ts)
 *   turns 8 to 20 of physical harm back on whoever strikes him, a pumpkin
 *   seen to fly at them, and one time in twenty, a second on, one to three
 *   cursed jack o' lanterns fall about them (1157626): each hatches an
 *   undead five to ten seconds later, unless cut first with a blade ("cut
 *   the pumpkins he drops with a sharp implement to release small piles of
 *   coins"): three times in ten it is destroyed for 25 to 100 gold (1157627),
 *   else only damaged (1157628).
 * - **Artifacts of Enchanted Origin**: each kill in the dungeon (not a pet
 *   nor a summoned creature) adds, for each living player with a right to
 *   its loot, a quarter of its fame, more by the square root of their luck in
 *   a hundred, to their count; the chance is then 0.000863 x 10^(count /
 *   235,000). One found (1157613) begins the count again: a random weapon,
 *   armour, shield or jewel of the random item generator, of the creature's
 *   budget (100 at least) and its finder's luck, named "of Enchanted Origin"
 *   (1157614) and coloured 1171; in the pack, or the bank (1079730), or at
 *   their feet (1072523).
 * - **The Researcher** outside the dungeon's way in, "Artifacts of Enchanted
 *   Origin Trader" (1157617): "This kindly scientist will tithe gold for
 *   adventuring chivalrous knights, lock karma and restore life to
 *   distressed ghosts". His menu's "Artifacts of Enchanted Origin" (1157657)
 *   takes them from the pack, a point each (1157615), only while the event
 *   runs; with none he says 1157616. "Claim Rewards" (1155593), or a
 *   double-click: each confirmed and paid for only once it is in the pack
 *   (1073621; else 1074361; too few points 1073122). The rewards and costs,
 *   as the event's page has them: Jack's Bag of Tricks (75), the Serpent's
 *   Jawbone (50), the Jack in the Box (30), the Shackled Heart of the Pumpkin
 *   King (20), the titles Hero of the Unloved, Savior of the Demented and
 *   Slayer of the Pumpkin King (20, 30, 50), and the Sterling Silver Ring
 *   and the Talons and Boots of Escaping (50 each).
 * - **The rewards' uses** (game/features/sorcerers-dungeon/items.ts): the bag "Usable
 *   during the month of October ... once per day": a sweet, or one time in
 *   ten a rare thing (rancid reindeer meat, a glass candy cane, the severed
 *   ears of an elf, a suspicious gift box, an insulting doll, spiked egg
 *   nog); the jawbone, locked down in a house, a "teleporter ... to various
 *   locations throughout Ilshenar", sixteen; the Jack in the Box springs open
 *   when wound, every twenty seconds; the heart bleeds whoever uses it, for
 *   show; the egg nog, locked down, bleeds whoever drinks it for real.
 *   Sweets give a toothache that cries out every thirty seconds while it is
 *   bad.
 *
 * It runs while the "Treasures of the Sorcerer's Dungeon" setting says:
 * off (the default), on, or in season (15 August for 92 days, as it first
 * ran; staff may change both). While it runs the Researcher and his camp
 * stand and the rooms wake in turn (from a minute after it begins); when it
 * stops they are taken away, with every creature of the rooms. Staff:
 * "[sorcerersdungeon", the panel's World page and the "sorcerers-dungeon"
 * service.
 *
 * Told: sorcerers-dungeon.artifact, .turned-in, .reward, .placed, .removed,
 * .leader (a room's leader come) and .room (a room woken). Kept: each
 * player's count and points (on the character), the room, its kills and
 * creatures (the store).
 *
 * Not followed from the reference servers: Jack's 26,000 hits and 12,000 fame
 * (another's numbers; his minions' 8,000 and the other reference's 16,000
 * fame are kept); the rare things one time in ten and the sweets the rest
 * the other way about (the page: "Collect candy, or if you're lucky a rare
 * item"); a seventeenth place for the jawbone; a room's left-over troops that
 * nothing ever took away.
 *
 * While it is placed, the dungeon's own spawners in the nine rooms are held
 * (game/creatures/creatures.ts `holdSpawners`), their creatures taken away, as the
 * reference servers reset them; when it is taken away they are let go and
 * fill again.
 */

/** What this system offers under the name "sorcerers-dungeon". */
export interface SorcerersDungeon {
  running(): boolean;
  place(): number;
  remove(): number;
  status(): SorcerersStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  giveArtifact(to: Being, budget: number): Thing | undefined;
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
  /** Jack the Pumpkin King struck: his harm turned back, and by chance jack o' lanterns. */
  jackHurt(jack: Creature, by: Being | undefined): void;
  /** A cursed jack o' lantern cut with a blade: true if it was one. */
  carve(by: Being, thing: Thing): boolean;
  useBag(bag: Thing, by: Being): void;
  useJawbone(jawbone: Thing, by: Being): void;
  useTitleDeed(deed: Thing, by: Being): void;
  /** A sweet eaten: a toothache gets worse. */
  sweetEaten(who: Being): void;
  seasonalEvent(): SeasonalEvent;
}

export interface SorcerersStatus {
  setting: string;
  running: boolean;
  season: { starts: string; days: number };
  placed: boolean;
  researcher: boolean;
  /** The room awake: its number (0 the first), its leader, how many have fallen and how many stand; the leader if he has come; when the next wakes, if one has fallen. */
  room: {
    index: number;
    boss: string;
    kills: number;
    toKill: number;
    troops: number;
    most: number;
    leader: { serial: number; hits: number; hitsMax: number } | null;
    nextAt: string | null;
  } | null;
  rooms: { index: number; boss: string; area: readonly number[] }[];
  lanterns: number;
  players: { serial: number; name: string; points: number; count: number; chance: number }[];
}

interface Kept {
  points?: number;
  count?: number;
}
interface Placed {
  spawner?: number;
  things: number[];
}
interface Rooms {
  index: number;
  kills: number;
  boss?: number;
  troops: number[];
  /** When the next troop may come (ms). */
  nextTroop?: number;
  /** When the room wakes, after a leader has fallen (ms). */
  wakeAt?: number;
  /** The last room's troops still standing, taken away as the next wakes. */
  leftOver?: number[];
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
interface Combat {
  harm(target: Being, amount: number, kinds: Partial<Record<ResistKind, number>>, by?: Being): void;
}
interface SpawnHolds {
  holdSpawners(
    owner: string,
    areas: readonly { map: number; x: number; y: number; width: number; height: number }[],
    options?: { clear?: boolean },
  ): number;
  releaseSpawners(owner: string): number;
}
interface Fame {
  karmaLocked(who: Being): boolean;
  setKarmaLocked(who: Being, locked: boolean): void;
}

const KEPT = 'sorcerersDungeon';
const RESEARCHER_KIND = 'sorcerersdungeonresearcher';
const LANTERN_KIND = "cursed jack o' lantern";
const NEAR_RESEARCHER = 8;
const SPEAK_EVERY = 25_000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;
/** The toothache: how bad a sweet makes it, how often it hurts, and from how bad it cries out. */
const ACIDITY = 32;
const ACHE_SECONDS = 30;
const ACHE_CRIES = 60;
/** What one with a bad toothache cries out (1077388 to 1077392), and says as it eases (1077393). */
const CRIES = [
  'ARRGH! My tooth hurts sooo much!',
  "You just can't find a good Britannian dentist these days...",
  'My teeth!',
  'MAKE IT STOP!',
  'AAAH! It feels like someone kicked me in the teeth!',
];

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string): string => kind.replaceAll(' ', '').toLowerCase();
const two = (n: number): string => String(n).padStart(2, '0');

// ---- the windows ------------------------------------------------------------------------------

const TURN_IN_WINDOW = windowKind(0x7f60, import.meta.url, "the Researcher's turn-in");
const REWARDS_WINDOW = windowKind(0x7f61, import.meta.url, "the Researcher's rewards");
const CLAIM_WINDOW = windowKind(0x7f62, import.meta.url, "a Researcher's reward claimed");

/** The rewards as the Researcher's list shows them. */
const REWARD_ROWS: readonly RewardRow<string>[] = REWARDS.map((one) => ({
  key: one.key,
  graphic: one.graphic,
  hue: one.hue,
  name: { cliloc: one.cliloc },
  cost: one.cost,
}));
const TITLE = { cliloc: 1157657 }; // Artifacts of Enchanted Origin
const claimOf = (reward: { cost: number; graphic: number; hue?: number }) =>
  claimQuestion({ kind: CLAIM_WINDOW, text: `It costs ${reward.cost} points.`, reward });

tradePreviews('sorcerers dungeon researcher', {
  turnIn: {
    title: TITLE,
    verb: 'Turn in',
    graphics: [0x13b9, 0x1f09, 0x1b76],
    kind: TURN_IN_WINDOW,
  },
  rewards: { title: TITLE, rewards: REWARD_ROWS, kind: REWARDS_WINDOW },
  claim: claimOf,
  description:
    "The Sorcerer's Dungeon's Researcher: Artifacts of Enchanted Origin turned in for points, his rewards for them, and a reward claimed.",
  file: import.meta.url,
});

/**
 * The Serpent's Jawbone's places (the game's own window): 370 by 428 on
 * 0x1400, "Select your destination:" and a button beside each place's name,
 * each standing for its name's number.
 */
function jawboneSheet(places: readonly number[]): Sheet<number> {
  const sheet = new Sheet<number>({ width: 370, height: 428, frame: 0, at: [100, 100] })
    .panel(0, 0, 370, 428, 0x1400)
    .cliloc(10, 10, 350, 18, 1156704, 0x56ba); // Select your destination:
  places.forEach((cliloc, i) =>
    sheet
      .button(10, 41 + i * 20, cliloc, [1209, 1210])
      .cliloc(50, 41 + i * 20, 150, 20, cliloc, 0x7fff),
  );
  return sheet;
}

previews(
  "serpent's jawbone",
  { 'the places of Ilshenar': () => jawboneSheet(JAWBONE_PLACES.map(([cliloc]) => cliloc)) },
  {
    description:
      "The Serpent's Jawbone, locked down in a house: the places in Ilshenar it carries its user to.",
    file: import.meta.url,
  },
);

export default system(
  'sorcerers-dungeon',
  ({ engine, shard, store, settings, provide, use, command, every, after, onDeath, onArrive }) => {
    const mine = settings(
      seasonSettings(
        "Treasures of the Sorcerer's Dungeon",
        "The Treasures of the Sorcerer's Dungeon of Time of Legends (Publish 98): while it runs, the Pumpkin King's minions hold the Sorcerer's Dungeon in Ilshenar a room at a time, its creatures give Artifacts of Enchanted Origin, and the Researcher outside takes them for rewards.",
        SORCERERS_SEASON,
      ),
    );

    // The time of its own timers, in milliseconds: the world's, as the game's clock runs on from the moment the
    // scripts were read. Its season is the scheduler's (eventSeason), by the world's clock in the shard's time zone.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const tol = (): boolean => engine.era.atLeast('tol');
    const ilshenarOpen = (): boolean =>
      engine.maps().some((map) => map.id === ILSHENAR && map.open);
    const season = () => seasonOf(mine, SORCERERS_SEASON);
    const { running } = eventSeason(engine, {
      name: "treasures of the sorcerer's dungeon",
      title:
        "The Treasures of the Sorcerer's Dungeon: the Pumpkin King's minions and their artifacts",
      mode: () => mine.running,
      season,
      allowed: () => tol() && ilshenarOpen(),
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
    const inDungeon = (spot: Spot & { map?: number }): boolean =>
      (spot.map ?? -1) === ILSHENAR && engine.placeAt(spot)?.name === DUNGEON;

    // ---- the Artifacts of Enchanted Origin ---------------------------------------------------------

    const isArtifact = (thing: Thing): boolean => thing.data['crest'] === 'enchanted origin';

    function makeArtifact(into: Thing, budget: number, by: Being): Thing | undefined {
      const magic = use<MagicItems>('magic-items');
      const revamp = lootRevamp();
      if (!magic || !revamp) return undefined;
      const made = magic.make(into, { properties: 5, intensity: [50, 100] }, by);
      if (!made) return undefined;
      revamp.clear(made);
      revamp.generate(made, {
        budget: Math.max(ENCHANTED_ARTIFACT.leastBudget, budget),
        luck: luckOf(by),
        prefix: 0,
        suffix: 0,
      });
      made.setHue(ENCHANTED_ARTIFACT.hue);
      made.set('crest', 'enchanted origin');
      made.set('nameLine', { cliloc: ENCHANTED_ARTIFACT.cliloc, args: `#${made.label}` });
      return made;
    }

    function giveArtifact(to: Being, budget: number): Thing | undefined {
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
      to.tellCliloc(1157613); // You notice some of your fallen foes' equipment to be of enchanted origin and decide it may be of some value...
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
      if (!running() || !inDungeon(victim)) return;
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

    // ---- the rooms -------------------------------------------------------------------------------

    const rooms = (): Rooms => store.get<Rooms>('rooms') ?? { index: 0, kills: 0, troops: [] };
    const setRooms = (next: Rooms): void => store.set('rooms', next);
    /** A creature of the rooms, living: one raised here (its room is written on it). Saved, the rooms' creatures are there after a restart, the room as it stood. */
    const creatureOf = (serial: number | undefined): Being | undefined => {
      if (serial === undefined) return undefined;
      const one = shard.being(serial);
      return one && !one.dead && !one.gone && one.data['sorcerersRoom'] !== undefined
        ? one
        : undefined;
    };
    /** Takes a creature of the rooms out of the world: true if there was one. */
    const takeAway = (one: Being | undefined): boolean => {
      if (!one || one.isPlayer) return false;
      (one as Creature).remove();
      return true;
    };
    const centreOf = (area: readonly number[]): { x: number; y: number } => ({
      x: area[0]! + Math.floor(area[2]! / 2),
      y: area[1]! + Math.floor(area[3]! / 2),
    });
    /** A spot in a room a creature could stand on: twenty tries. */
    function spotIn(area: readonly number[]): Required<Spot> | undefined {
      for (let tries = 0; tries < 20; tries++) {
        const x = area[0]! + random(area[2]!);
        const y = area[1]! + random(area[3]!);
        const z = engine.standableZ({ map: ILSHENAR, x, y });
        if (z !== undefined) return { map: ILSHENAR, x, y, z };
      }
      return undefined;
    }
    /** Makes one of a room's creatures, kept to the room. */
    function raise(kind: string, index: number): Creature | undefined {
      const room = ROOMS[index]!;
      const at = spotIn(room.area);
      if (!at) return undefined;
      const range = Math.ceil(Math.max(room.area[2], room.area[3]) / 2);
      const made = engine.makeCreature(bare(kind), at, range);
      if (!made) return undefined;
      made.setHome({ map: ILSHENAR, ...centreOf(room.area), z: at.z }, range);
      made.data['sorcerersRoom'] = index;
      return made;
    }

    function noteDeath(victim: Being): void {
      const state = rooms();
      if (state.boss === victim.serial) {
        const index = (state.index + 1) % ROOMS.length;
        setRooms({
          index,
          kills: 0,
          troops: [],
          leftOver: state.troops,
          wakeAt: clock() + between(NEXT_ROOM_MINUTES[0], NEXT_ROOM_MINUTES[1]) * MINUTE,
        });
        shard.emit('leader-slain', { boss: ROOMS[state.index]!.boss, next: ROOMS[index]!.boss });
        return;
      }
      if (state.troops.includes(victim.serial))
        setRooms({
          ...state,
          kills: state.kills + 1,
          troops: state.troops.filter((serial) => serial !== victim.serial),
        });
    }

    /** One beat of the rooms: a waking room woken, a leader come, a troop come, as their times say. */
    function tendRooms(): void {
      if (!running() || !placed()) return;
      let state = rooms();
      const now = clock();
      if (state.wakeAt !== undefined) {
        if (now < state.wakeAt) return;
        for (const serial of state.leftOver ?? []) takeAway(creatureOf(serial));
        state = { index: state.index, kills: 0, troops: [] };
        setRooms(state);
        shard.emit('room', { index: state.index, boss: ROOMS[state.index]!.boss });
      }
      // What stood and is gone (a staff member's doing) is not waited on.
      const troops = state.troops.filter((serial) => creatureOf(serial));
      if (troops.length !== state.troops.length) setRooms((state = { ...state, troops }));
      const room = ROOMS[state.index]!;
      if (state.boss !== undefined && !creatureOf(state.boss)) {
        // A leader gone without a death (taken away): the room is as before he came.
        setRooms((state = { ...state, boss: undefined }));
      }
      if (state.boss === undefined && state.kills >= TO_KILL) {
        const boss = raise(room.boss, state.index);
        if (boss) {
          setRooms({ ...state, boss: boss.serial });
          shard.emit('leader', { boss: room.boss, serial: boss.serial });
        }
        return;
      }
      const leader = creatureOf(state.boss);
      const leaderHome = !leader || inRect(room.area, leader.x, leader.y);
      if (troops.length >= MOST_AT_ONCE || !leaderHome) return;
      if (state.nextTroop === undefined) {
        setRooms({
          ...state,
          nextTroop: now + between(TROOP_SECONDS[0], TROOP_SECONDS[1]) * SECOND,
        });
        return;
      }
      if (now < state.nextTroop) return;
      const made = raise(TROOPS[random(TROOPS.length)]!, state.index);
      setRooms({
        ...state,
        troops: made ? [...troops, made.serial] : troops,
        nextTroop: now + between(TROOP_SECONDS[0], TROOP_SECONDS[1]) * SECOND,
      });
    }

    /** Takes every creature of the rooms away, and the rooms back to the first. */
    function clearRooms(): number {
      const state = rooms();
      let taken = 0;
      for (const serial of [
        ...state.troops,
        ...(state.leftOver ?? []),
        ...(state.boss !== undefined ? [state.boss] : []),
      ]) {
        if (takeAway(creatureOf(serial))) taken++;
      }
      store.delete('rooms');
      return taken;
    }

    // ---- Jack the Pumpkin King and his jack o' lanterns ------------------------------------------

    const lanterns = (): { serial: number; at: number }[] =>
      store.get<{ serial: number; at: number }[]>('lanterns') ?? [];
    let jackStriking = false;
    function jackHurt(jack: Creature, by: Being | undefined): void {
      if (!by || by.is(jack) || jackStriking || by.dead) return;
      jackStriking = true;
      try {
        const amount = between(8, 20);
        const combat = use<Combat>('combat');
        if (combat) combat.harm(by, amount, { physical: 100 }, jack);
        else by.damage(amount, jack);
        jack.shoot(by, LANTERNS[random(LANTERNS.length)]!, { speed: 10 });
        jack.sound(0x491);
        if (0.05 > Math.random()) after(1, () => dropLanterns(by));
      } finally {
        jackStriking = false;
      }
    }
    function dropLanterns(at: Being): void {
      if (at.gone) return;
      const made: { serial: number; at: number }[] = [];
      for (let i = 0, n = between(1, 3); i < n; i++) {
        const x = at.x + between(-1, 1),
          y = at.y + between(-1, 1);
        const z = engine.standableZ({ map: at.map, x, y }) ?? at.z;
        const lantern = shard.create(LANTERN_KIND, { map: at.map, x, y, z });
        if (!lantern) continue;
        engine.setGraphic(lantern, LANTERNS[random(LANTERNS.length)]!);
        lantern.setFixed(true);
        made.push({
          serial: lantern.serial,
          at: clock() + between(HATCH_SECONDS[0], HATCH_SECONDS[1]) * SECOND,
        });
      }
      if (made.length > 0) store.set('lanterns', [...lanterns(), ...made]);
    }
    /** Each jack o' lantern whose time has come hatches its undead, and is gone. */
    function hatch(): void {
      const list = lanterns();
      if (list.length === 0) return;
      const now = clock();
      const left: { serial: number; at: number }[] = [];
      for (const one of list) {
        const lantern = shard.thing(one.serial);
        if (!lantern?.exists || !lantern.spot) continue;
        if (one.at > now) {
          left.push(one);
          continue;
        }
        const spot = {
          map: lantern.map ?? ILSHENAR,
          x: lantern.spot.x,
          y: lantern.spot.y,
          z: lantern.spot.z ?? 0,
        };
        lantern.remove();
        shard.spawn(bare(HATCHLINGS[random(HATCHLINGS.length)]!), spot);
      }
      if (left.length > 0) store.set('lanterns', left);
      else store.delete('lanterns');
    }
    function carve(by: Being, thing: Thing): boolean {
      if (thing.kind !== LANTERN_KIND || !thing.spot) return false;
      if (by.map !== thing.map || by.distanceTo({ map: by.map, ...thing.spot }) > 2) {
        by.tellCliloc(500446); // That is too far away.
        return true;
      }
      const spot = {
        map: thing.map ?? by.map,
        x: thing.spot.x,
        y: thing.spot.y,
        z: thing.spot.z ?? 0,
      };
      engine.soundAt(spot, 0x48f);
      engine.sparkle(spot, 0x3728, 0);
      if (0.3 > Math.random()) {
        by.tellCliloc(1157627); // You destroy the Jack O' Lantern.
        thing.remove();
        shard.create('gold', spot, between(25, 100));
        store.set(
          'lanterns',
          lanterns().filter((one) => one.serial !== thing.serial),
        );
      } else by.tellCliloc(1157628); // You damage the Jack O' Lantern.
      return true;
    }

    // ---- the Researcher: turning in and the rewards ------------------------------------------------

    const isResearcher = (who: Being): boolean =>
      !who.isPlayer && bare(who.kind ?? '') === RESEARCHER_KIND;
    const artifactsIn = (by: Being): Thing[] =>
      (by.pack?.contents() ?? []).filter(
        (thing) => isArtifact(thing) && thing.container?.serial === by.pack?.serial,
      );

    function turnIn(researcher: Being, by: Being): void {
      if (!running() || by.dead || !by.isPlayer) return;
      const found = artifactsIn(by);
      if (found.length === 0) return void by.tellCliloc(1157616, researcher); // Bring me items of Enchanted Origin and I will reward you with valuable items.
      showTurnIn(by, {
        kind: TURN_IN_WINDOW,
        title: TITLE,
        verb: 'Turn in',
        things: () => (running() && !by.dead && by.isPlayer ? artifactsIn(by) : undefined),
        closed: () => void by.tellCliloc(1157616, researcher),
        hand: (thing) => {
          if (!thing.exists || thing.container?.serial !== by.pack?.serial) return false;
          if (researcher.gone || by.distanceTo(researcher) > 7) {
            by.tellCliloc(500446); // That is too far away.
            return false;
          }
          const points = (kept(by.saved).points ?? 0) + 1;
          keep(by, { points });
          thing.remove();
          by.tellCliloc(1157615, undefined, { args: String(points) }); // You have turned in ~1_COUNT~ artifacts of Enchanted Origin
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
      if (!tol() || !isResearcher(target) || !viewer.isPlayer || viewer.dead) return [];
      const fame = use<Fame>('fame');
      const locked = fame?.karmaLocked(viewer) ?? false;
      return [
        {
          cliloc: 1157657, // Artifacts of Enchanted Origin
          range: 2,
          enabled: running() && artifactsIn(viewer).length > 0,
          run: () => turnIn(target, viewer),
        },
        { cliloc: 1155593, range: 2, run: () => showRewards(target, viewer) }, // Claim Rewards
        // "This kindly scientist will tithe gold for adventuring chivalrous knights, lock karma ..."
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
      return tol() && isResearcher(who) ? [{ cliloc: 1157617 }] : []; // Artifacts of Enchanted Origin Trader
    }

    // ---- the rewards' uses ------------------------------------------------------------------------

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

    /** Jack's Bag of Tricks: in October, once a day, a sweet or, by luck, a rare thing (staff may use it whenever). */
    function useBag(bag: Thing, by: Being): void {
      if (!inPack(bag, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      // The calendar's month and day, as the game's own was.
      const now = Date.now();
      if (new Date(now).getUTCMonth() !== 9 && !by.isStaff) return void by.tellCliloc(1157632); // This only works during the Month of October.
      const next = Number(bag.data['nextUse'] ?? 0);
      if (next > now) return void by.tellCliloc(1157633); // You have already used this today.
      const kind =
        TRICK_CHANCE > Math.random()
          ? TRICKS[random(TRICKS.length)]!
          : SWEETS[random(SWEETS.length)]!;
      const made = by.give(kind, 1) ?? by.drop(kind, 1);
      if (!made) return;
      bag.set('nextUse', now + DAY);
    }

    function useJawbone(jawbone: Thing, by: Being): void {
      if (
        !jawbone.spot ||
        jawbone.map !== by.map ||
        by.distanceTo({ map: by.map, ...jawbone.spot }) > 2
      )
        return void by.tellCliloc(1019045); // I can't reach that.
      const lockedIn =
        typeof jawbone.data['lockedDown'] === 'number' && !jawbone.holder
          ? engine.houseAt({ map: by.map, ...jawbone.spot })?.serial
          : undefined;
      if (lockedIn === undefined) return void by.tellCliloc(502692); // This must be in a house and be locked down to work.
      jawboneSheet(JAWBONE_PLACES.map(([cliloc]) => cliloc)).showThen(by, (answer) => {
        const place = JAWBONE_PLACES.find(([cliloc]) => cliloc === answer?.pressed);
        if (!place || !jawbone.exists) return;
        const [, x, y, z] = place;
        if (
          !jawbone.spot ||
          by.map !== jawbone.map ||
          by.distanceTo({ map: by.map, ...jawbone.spot }) > 2
        )
          return void by.tellCliloc(1076766); // That is too far away.
        if (typeof jawbone.data['lockedDown'] !== 'number') return void by.tellCliloc(502692);
        if (by.murderer) return void by.tellCliloc(1019004); // You are not allowed to travel there.
        if (by.criminal) return void by.tellCliloc(1005561, undefined, { hue: 0x22 }); // Thou'rt a criminal and cannot escape so easily.
        // The heat of battle is a quarrel with another player they struck at; a fight with a monster holds no one.
        if (
          use<{ heatOfBattle(who: Being, aggressedOnly?: boolean): boolean }>('law')?.heatOfBattle(
            by,
            true,
          ) ??
          [...by.quarrels.aggressed.values()].some((quarrel) => quarrel.player)
        )
          return void by.tellCliloc(1005564, undefined, { hue: 0x22 }); // Wouldst thou flee during the heat of battle??
        if (by.map === ILSHENAR && Math.abs(by.x - x) <= 1 && Math.abs(by.y - y) <= 1)
          return void by.tellCliloc(1019003); // You are already there.
        engine.glow(by, 0x3728, 10, 10, 496);
        const to = { map: ILSHENAR, x, y, z };
        engine.teleport(by, to);
        engine.soundAt(to, 0x1fe);
      });
    }

    // The toothaches: how bad each is.
    const aches = new Map<number, number>();
    function sweetEaten(who: Being): void {
      aches.set(who.serial, (aches.get(who.serial) ?? 0) + ACIDITY);
      who.tellCliloc(1077387); // You feel as if you could eat as much as you wanted!
    }
    every(ACHE_SECONDS, () => {
      for (const [serial, acidity] of [...aches]) {
        const who = shard.being(serial);
        const now = acidity - 1;
        if (!who || who.gone || who.dead || now <= 0) {
          aches.delete(serial);
          continue;
        }
        aches.set(serial, now);
        if (now === ACHE_CRIES)
          who.tellCliloc(1077393); // The extreme pain in your teeth subsides.
        else if (now > ACHE_CRIES) {
          who.say(CRIES[random(CRIES.length)]!);
          if (
            Math.random() < 0.5 &&
            who.bodyType === 'human' &&
            !who.worn().some(({ layer }) => layer === 25)
          )
            who.animate(32, 5);
        }
      }
    });

    // ---- the Researcher's word -------------------------------------------------------------------

    let spokeAt = 0;
    onArrive((who) => {
      if (!who.isPlayer || who.dead || who.map !== ILSHENAR || !running()) return;
      if (
        Math.max(Math.abs(who.x - RESEARCHER.x), Math.abs(who.y - RESEARCHER.y)) > NEAR_RESEARCHER
      )
        return;
      if (Date.now() < spokeAt) return;
      const researcher = who.nearby(NEAR_RESEARCHER).find((one) => isResearcher(one));
      if (!researcher) return;
      spokeAt = Date.now() + SPEAK_EVERY;
      who.tellCliloc(1157616, researcher); // Bring me items of Enchanted Origin and I will reward you with valuable items.
    });

    // ---- placing and taking away -------------------------------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const roomAreas = ROOMS.map((room) => ({
      map: ILSHENAR,
      x: room.area[0],
      y: room.area[1],
      width: room.area[2],
      height: room.area[3],
    }));
    /** The dungeon's own spawn in the rooms is held while the event runs, its creatures taken away (as the reference servers reset those spawners), and let go when it stops. */
    const holdRooms = (clear: boolean): number =>
      use<SpawnHolds>('creatures')?.holdSpawners('sorcerers-dungeon', roomAreas, { clear }) ?? 0;
    const releaseRooms = (): number =>
      use<SpawnHolds>('creatures')?.releaseSpawners('sorcerers-dungeon') ?? 0;

    function place(): number {
      if (placed() || !tol() || !ilshenarOpen()) return 0;
      const spawner = engine.addSpawner({
        kind: RESEARCHER_KIND,
        count: 1,
        ...RESEARCHER,
        range: 0,
        respawnSeconds: 300,
      }).id;
      const things: number[] = [];
      for (const [graphic, x, y, z] of CAMP) {
        const spot = { map: ILSHENAR, x, y, z };
        if (shard.thingsAt(spot).some((one) => one.graphic === graphic)) continue;
        const made = shard.create(graphic, spot);
        if (!made) continue;
        made.place(spot);
        made.setFixed(true);
        things.push(made.serial);
      }
      store.set('placed', { spawner, things } satisfies Placed);
      const held = holdRooms(true);
      setRooms({
        index: rooms().index,
        kills: 0,
        troops: [],
        wakeAt: clock() + MINUTE,
      });
      const made = 1 + things.length;
      shard.emit('placed', { made, held });
      return made;
    }

    function remove(): number {
      const was = placed();
      let taken = 0;
      if (was?.spawner !== undefined && engine.removeSpawner(was.spawner)) taken++;
      for (const serial of was?.things ?? []) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      taken += clearRooms();
      for (const one of lanterns()) {
        const lantern = shard.thing(one.serial);
        if (lantern?.exists) {
          lantern.remove();
          taken++;
        }
      }
      store.delete('lanterns');
      store.delete('placed');
      releaseRooms();
      if (was) shard.emit('removed', { taken });
      return taken;
    }

    /** What stands is what the setting says: placed while the event runs, taken away when it stops. */
    function sync(): void {
      if (running() && !placed()) place();
      else if (!running() && placed()) remove();
      // Held while placed, though the hold was lost (the creatures script reloaded).
      else if (placed()) holdRooms(false);
    }
    after(1, sync);
    every(60, sync);
    every(1, () => {
      tendRooms();
      hatch();
    });

    // ---- for staff ------------------------------------------------------------------------------

    function status(): SorcerersStatus {
      const s = season();
      const state = rooms();
      const leader = creatureOf(state.boss);
      return {
        setting: mine.running,
        running: running(),
        season: { starts: `${two(s.from[0])}-${two(s.from[1])}`, days: s.days },
        placed: placed() !== undefined,
        researcher: shard.everyone().some((one) => isResearcher(one) && !one.dead),
        room: placed()
          ? {
              index: state.index,
              boss: ROOMS[state.index]!.boss,
              kills: state.kills,
              toKill: TO_KILL,
              troops: state.troops.filter((serial) => creatureOf(serial)).length,
              most: MOST_AT_ONCE,
              leader: leader
                ? { serial: leader.serial, hits: leader.hits, hitsMax: leader.hitsMax }
                : null,
              nextAt: state.wakeAt !== undefined ? new Date(state.wakeAt).toISOString() : null,
            }
          : null,
        rooms: ROOMS.map((room, index) => ({ index, boss: room.boss, area: [...room.area] })),
        lanterns: lanterns().length,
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
      if (!tol())
        return { error: "The Treasures of the Sorcerer's Dungeon are from Time of Legends on." };
      if (action === 'place') {
        if (!running())
          return {
            error:
              "The Treasures of the Sorcerer's Dungeon are not running: set its setting to on, or in season while it is.",
          };
        if (placed()) return "The Treasures of the Sorcerer's Dungeon are placed already.";
        return `Placed ${place()} things of the Treasures of the Sorcerer's Dungeon.`;
      }
      if (action === 'remove')
        return `Took away ${remove()} things and creatures of the Treasures of the Sorcerer's Dungeon.`;
      if (action === 'room') {
        if (!placed()) return { error: "The Treasures of the Sorcerer's Dungeon are not placed." };
        const index = body['index'];
        if (
          typeof index !== 'number' ||
          !Number.isInteger(index) ||
          index < 0 ||
          index >= ROOMS.length
        )
          return { error: `The room is a number from 0 to ${ROOMS.length - 1}.` };
        clearRooms();
        setRooms({ index, kills: 0, troops: [] });
        shard.emit('room', { index, boss: ROOMS[index]!.boss });
        return `The room of the ${ROOMS[index]!.boss} is awake.`;
      }
      if (action === 'leader') {
        if (!placed()) return { error: "The Treasures of the Sorcerer's Dungeon are not placed." };
        const state = rooms();
        if (state.wakeAt !== undefined) return { error: 'No room is awake: the next wakes soon.' };
        if (creatureOf(state.boss)) return { error: 'The leader of this room has come already.' };
        setRooms({ ...state, kills: Math.max(state.kills, TO_KILL) });
        tendRooms();
        return `The ${ROOMS[state.index]!.boss} has come.`;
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
            ? `Gave ${who.name} an Artifact of Enchanted Origin.`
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
        error: 'Say the action: place, remove, room, leader, points, artifact or reward.',
      };
    }

    command('sorcerersdungeon', {
      access: 'admin',
      usage: 'sorcerersdungeon [place | remove | room <0-8> | leader | status]',
      help: "places the Treasures of the Sorcerer's Dungeon's Researcher and camp (while the event's setting runs it); remove takes them and the rooms' creatures away; room wakes a room by its number; leader brings the awake room's leader now; status says how it stands",
      run(by, args) {
        const action = args[0] ?? 'status';
        if (action === 'status') {
          const s = status();
          return by.tell(
            `Treasures of the Sorcerer's Dungeon: the setting is ${s.setting}, and it ${s.running ? 'runs' : 'does not run'}; ${s.placed ? 'placed' : 'not placed'}; ${s.room ? `the ${s.room.boss}'s room, ${s.room.kills} of ${s.room.toKill} fallen, ${s.room.troops} standing${s.room.leader ? ', its leader come' : ''}` : 'no room awake'}; ${s.players.length} players have points or a count.`,
          );
        }
        const said = staff(action, action === 'room' ? { index: Number(args[1]) } : {});
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('sorcerers-dungeon', {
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
      jackHurt,
      carve,
      useBag,
      useJawbone,
      useTitleDeed,
      sweetEaten,
      seasonalEvent: (): SeasonalEvent => ({
        key: 'sorcerers-dungeon',
        name: "Treasures of the Sorcerer's Dungeon",
        since: 'tol',
        publish: 'Publish 98',
        mode: mine.running as SeasonalEvent['mode'],
        running: running(),
        season: season(),
        setting: { script: 'system:sorcerers-dungeon', name: 'running' },
        about:
          "The Pumpkin King's minions hold the Sorcerer's Dungeon a room at a time; its creatures give Artifacts of Enchanted Origin, which the Researcher takes for rewards.",
      }),
    } satisfies SorcerersDungeon);
  },
  {
    about:
      "The Treasures of the Sorcerer's Dungeon, from Time of Legends (Publish 98): the Pumpkin King's minions in the Sorcerer's Dungeon a room at a time, Jack the Pumpkin King and his jack o' lanterns, Artifacts of Enchanted Origin, and the Researcher's rewards; an event staff turn on, or let run in season.",
    since: 'tol',
  },
);
