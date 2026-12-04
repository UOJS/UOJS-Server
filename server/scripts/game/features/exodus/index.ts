import {
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import {
  ARCH_ZEALOT_SPOT,
  ARTIFACT_CHANCE,
  CHEST_FOUND_SECONDS,
  CHEST_KEY_CHANCE,
  CHEST_RANGE,
  CHEST_RESPAWN,
  CHEST_SPOTS,
  COMPONENT_CHANCE,
  DECIPHER_SKILL,
  EXODUS_ARTIFACTS,
  EXODUS_RANGE,
  EXODUS_SPOT,
  FELUCCA,
  GOLD_RAIN,
  GOLD_RAIN_RANGE,
  ILSHENAR,
  ILSHENAR_SHRINES,
  KEYPUNCH_SPOT,
  KEYS,
  KEY_CHANCE,
  NEXUS_ARC,
  NEXUS_BROKEN_HUE,
  NEXUS_HOLD_SECONDS,
  NEXUS_MENDED_SECONDS,
  NEXUS_PIECES,
  NEXUS_SHOCK,
  NEXUS_SHOCKS,
  NEXUS_SHOCK_SECONDS,
  NEXUS_SPOTS,
  PUNCH_CARDS_WANTED,
  RETURN_SECONDS,
  RITUAL_DESTINATION,
  RITUAL_RANGE,
  RITUAL_SHRINES,
  SHRINE_REACH,
  TOME_LIFESPAN,
  TRAMMEL,
  VER_LOR_REG,
  VORTEX_MANA,
  VORTEX_SECONDS,
  VORTEX_STAMINA,
  VORTICES,
  WARNING_SECONDS,
  decipherRoll,
  expiryOf,
  gateOpen,
  inExodusDungeon,
  inVerLorReg,
  isShrineTile,
  lowestAfter,
  nexusPath,
  wallSeconds,
  type Node,
} from './_data.ts';
import { Sheet, previews, reader, windowKind } from '../../_ui/index.ts';

/**
 * High Seas' Exodus Encounter (Publish 79, 19 November 2012): Clockwork
 * Exodus, summoned back to Britannia by a ritual at a shrine, fought in what
 * used to be Ver Lor Reg in Ilshenar.
 *
 * - **Ver Lor Reg.** Clockwork Exodus keeps to his place there (854, 642;
 *   raised by staff with `generate`), and no Recall, Gate Travel or Mark
 *   reaches in or out (Teleport does). Once he is brought below three fifths
 *   of his health "additional groups will not be able to join the
 *   encounter" until he regenerates to three quarters. Slain, those still
 *   there are warned (1010589) eight minutes later and two minutes after
 *   that sent, with their pets, each to one of Ilshenar's shrines at random;
 *   then he is there again ("Exodus may be summoned so long as Exodus has not
 *   been killed in the last ten minutes").
 * - **The Keys** ("Keys may be collected via three paths, the Warrior, the
 *   Rogue, and the Craftsman", the Arch Zealot's words): one in ten from
 *   Dupre's men and Exodus's drones, sentinels and juggernauts to whoever
 *   killed them, one in ten in the bodies of the minion lord and Dupre's
 *   champion; a grandmaster thief's rare steal from a zealot (game/skills/monster-stealing.ts); the Exodus Dungeon's
 *   twelve hidden supply caches hold one a fifth of the time; and craftsmen
 *   make them.
 * - **The ritual** ("you must party up with those you wish to play the
 *   encounter with"; "any shrine in Trammel or Felucca, except the Chaos
 *   shrine", Spirituality's satellite before it): the altar's owner, in a
 *   party (1153596), builds it on a shrine's tiles (1153675; 500269 not
 *   there; 1153590 one there already; 1075213 while Exodus may not be
 *   joined, or while another tome stands); the summoning tome stands seven
 *   minutes. Each member, robed and with the dagger in hand (1153591), reads
 *   the rite into it (1153600, 1153597, 1153598; 1153595 not of its owner's
 *   party, 1153599 done already), then the dagger: stabbed into the tome, a
 *   quest of Valor (ten thousand karma), or into oneself, of greed and
 *   wealth (ten thousand less), as the tome's words offer (1153604, 1153605;
 *   1153603 before the rite). The owner begins the Ritual from the tome's
 *   menu (1153608; 1153610 another; 1153611 a member too far; 1153609 a
 *   member not done or not robed): each is carried with their pets into Ver
 *   Lor Reg (764, 640), their robe spent, and the tome goes.
 * - **Clockwork Exodus's fight** is his script's (creatures/named/clockwork-exodus.ts):
 *   the death vortex at whoever has moved since the last, his aura of
 *   energy, bleeding blows. Slain, one of his ten artifacts a fifth of the
 *   time to one who fought him (502088), and gold rains about where he fell.
 * - **The Exodus Dungeon.** Exodus's minions and Lord Dupre's men fight one
 *   another wherever they meet there. A drone's, sentinel's, juggernaut's and
 *   minion lord's field turns every blow while it has nine tenths of its
 *   health; a spell that lands then brings it down, and while it is down no
 *   spell harms them; whole again, it is up. Four times in ten they send a
 *   bolt of 50 back at a caster or an archer.
 * - **The Nexus**, a puzzle of the Exodus Dungeon: an exodus minion's
 *   mechanical component (a fifth of the time) is made an exotic toolkit by
 *   an adept tinker (80; 1152369, 1152370); used on a broken Nexus (1152378)
 *   it opens the Nexus's circuit (one at a time, 1152379), a grid of three
 *   to six a side to close from corner to corner, each step guessed; a
 *   wrong one, or a failed attempt to decipher the next (from 65
 *   Lockpicking), shocks (60 energy, then three of 20 while held fast;
 *   1152372). Closed, it spits out a punch card (1152371) and is whole ten
 *   minutes. Fifty punch cards fed to the keypunch reader with an exotic
 *   toolkit in it (1152375) give a Nexus deed of one's own (1152376).
 *
 * Told: exodus-encounter.raised, .slain, .returned, .altar, .ritual,
 * .artifact, .chest, .nexus. Offered as "exodus-encounter".
 */

const REACH = 32;
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

/** The Exodus Dungeon's two sides. */
const EXODUS_SIDE = new Set([
  'exodusdrone',
  'exodussentinel',
  'exodusjuggernaut',
  'exodusminionlord',
  'exoduszealot',
]);
const DUPRE_SIDE = new Set(['dupresknight', 'dupressquire', 'dupreschampion']);
/** Those whose field turns blows. */
const FIELDED = new Set(['exodusdrone', 'exodussentinel', 'exodusjuggernaut', 'exodusminionlord']);
/** Those that give a key to their killer, one time in ten. */
const KILLER_KEYS = new Set([
  'dupresknight',
  'dupressquire',
  'dupreschampion',
  'exodusdrone',
  'exodussentinel',
  'exodusjuggernaut',
]);
/** Those whose bodies may hold one. */
const BODY_KEYS = new Set(['exodusminionlord', 'dupreschampion']);

const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
const ESSENCES = [
  'essence precision',
  'essence achievement',
  'essence balance',
  'essence control',
  'essence diligence',
  'essence direction',
  'essence feeling',
  'essence order',
  'essence passion',
  'essence persistence',
  'essence singularity',
];

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

interface Exodus {
  serial?: number;
  /** The start of the shard he was made in (`engine.run`): he is kept through a restart, but a serial kept from a start before creatures were kept is no longer his. */
  run?: number;
  /** The lowest he has been brought to since he last had three quarters of his health. */
  lowest?: number;
  slainAt?: number;
  warned?: boolean;
  /** The players who have harmed him (or whose creatures have), by serial: kept over a restart for his artifact. */
  fighters?: number[];
}
interface Ritual {
  rite?: boolean;
  dagger?: 'valor' | 'greed';
}
interface Tome {
  serial: number;
  map: number;
  x: number;
  y: number;
  z: number;
  shrine: string;
  owner: number;
  until: number;
  pieces: number[];
  rituals: Record<string, Ritual>;
}
interface Chest {
  serial?: number;
  next?: number;
  foundAt?: number;
}
interface Nexus {
  pieces: number[];
  side: number;
  path: Node[];
  mendedUntil?: number;
}
interface Placed {
  nexus: Nexus[];
  reader?: number;
}

export interface ExodusEncounter {
  /** The things' own (features/exodus/items.ts). */
  useAltar(deed: Thing, by: Being): void;
  useRite(rite: Thing, by: Being): void;
  useDagger(dagger: Thing, by: Being): void;
  useTome(tome: Thing, by: Being): void;
  useCommendation(scroll: Thing, by: Being): void;
  useComponent(component: Thing, by: Being): void;
  useToolkit(toolkit: Thing, by: Being): void;
  useNexus(piece: Thing, by: Being): void;
  feedReader(reader: Thing, given: Thing, by: Being): boolean | void;
  vortex(vortex: Thing, who: Being): void;
  /** Clockwork Exodus's script: the death vortex at someone, and his death. */
  spawnVortices(boss: Being, target: Being): void;
  died(boss: Being, corpse: Thing | undefined, killer?: Being): void;
  /** A thing that lasts only so long has been made: its time is kept wherever it goes (items.ts). */
  lasting(thing: Thing): void;
  /** A creature of the Exodus Dungeon has died: the keys and components its killer or body may have. */
  slain(victim: Being, killer: Being | undefined, corpse: Thing | undefined): void;
  /** Whether a party may be carried to Exodus now. */
  mayJoin(): boolean;
  /** Supply caches found by Detecting Hidden (skills/detecting-hidden.ts): how many. */
  reveal(by: Being, at: Spot, range: number): number;
  /** Passive Detecting Hidden: whether a hidden cache near a walker is sensed. */
  sense(by: Being, range: number): boolean;
  travelForbidden(how: string, spot: Spot): string | undefined;
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  /** The spawn files' kinds the system keeps itself (game/creatures/world-spawns.ts). */
  kinds(): string[];
  generate(): number;
  remove(): number;
  staff(action: string): string | { error: string };
  status(): Record<string, unknown>;
  describe(saved: Readonly<Record<string, unknown>>): { valiantCommendation: boolean };
}

// ---- the windows --------------------------------------------------------------------------------

const TOME_WINDOW = windowKind(0x7f32, import.meta.url, 'the Exodus summoning tome');
const ZEALOT_WINDOW = windowKind(0x7f33, import.meta.url, "the Arch Zealot's account");
const NEXUS_WINDOW = windowKind(0x7f34, import.meta.url, "a Nexus's Generator Control");

/** The summoning tome read: what the ritual asks, on the stone frame. */
const summoningTome = () =>
  reader({
    width: 447,
    height: 195,
    frame: 5120,
    kind: TOME_WINDOW,
    body: { x: 17, y: 14, cliloc: 1153607, width: 412, height: 161, color: 0x7fff },
  });

/** A topic of the Arch Zealot's account: its words, and the page it turns to. */
type Topic = readonly [cliloc: number, page: number];
const TOPICS: readonly Topic[] = [
  [1153672, 2],
  [1153674, 3],
  [1153676, 4],
  [1153678, 5],
  [1153680, 6],
  [1153682, 7],
];
const LATER: readonly Topic[] = [
  [1153684, 8],
  [1153686, 9],
  [1153688, 10],
];
/** The account's ten pages: what each tells, and the topics it leads on to. */
const ZEALOT_PAGES: readonly { words: number; topics: readonly Topic[] }[] = [
  { words: 1153671, topics: TOPICS },
  { words: 1153673, topics: TOPICS.slice(1) },
  { words: 1153675, topics: TOPICS.slice(2) },
  { words: 1153677, topics: TOPICS.slice(3) },
  { words: 1153679, topics: TOPICS.slice(4) },
  { words: 1153681, topics: TOPICS.slice(5) },
  { words: 1153683, topics: LATER },
  { words: 1153685, topics: LATER.slice(1) },
  { words: 1153687, topics: LATER.slice(2) },
  { words: 1153689, topics: [] },
];

/**
 * The Arch Zealot's account of Exodus ("Exodus Arch Zealot"): ten pages the
 * client turns, each its words in white on the dark see-through page, the
 * topics it leads on to at its foot (in the last of six rows), and OKAY.
 */
function zealotAccount(): Sheet<'ok'> {
  const white = 0x7fff;
  return reader<'ok'>({
    width: 470,
    height: 450,
    frame: 0,
    kind: ZEALOT_WINDOW,
    backing: { x: 54, y: 33, width: 369, height: 400 },
    title: { x: 140, y: 60, cliloc: 1153670, width: 250, height: 24, color: white }, // Exodus Arch Zealot
    pages: ZEALOT_PAGES.map((one) => ({
      body: {
        x: 107,
        y: 110,
        cliloc: one.words,
        width: 300,
        height: 140,
        color: white,
        scroll: true,
      },
      turns: one.topics.map(([cliloc, page], n) => {
        const y = 260 + n * 20 + (6 - one.topics.length) * 20;
        return {
          page,
          x: 125,
          y,
          art: [0x26b0, 0x26b1] as const,
          label: { x: 155, y, cliloc, width: 250, height: 24, color: white },
        };
      }),
      button: { value: 'ok' as const, x: 325, y: 390, art: [0xf7, 0xf8] as const },
    })),
  });
}

/** A cell of a Nexus's grid, across and down. */
type Cell = { readonly x: number; readonly y: number };

/** What the Generator Control shows: the grid, the cells lit, the one stood on, the next where deciphered, and whether it may be. */
interface NexusView {
  side: number;
  /** The path's cells stepped so far, from the first to the one stood on. */
  lit: readonly Cell[];
  /** The path's last cell, the corner it closes at. */
  last: Cell;
  current: Cell;
  /** The next cell of the path, shown once the circuit is deciphered. */
  hint?: Cell;
  /** Whether they have the Lockpicking to try deciphering it. */
  decipher: boolean;
}

type NexusButton = 'left' | 'up' | 'right' | 'down' | 'decipher';

/**
 * A Nexus's GENERATOR CONTROL: "Use the Directional Controls to Close the
 * Grid Circuit", its four arrows, and its grid, the cells stepped lit, the
 * corner it closes at, and the marker on the cell stood on (and on the next,
 * where deciphered); "Attempt to Decipher the Circuit Path" for a lockpicker.
 */
function nexusControl(view: NexusView): Sheet<NexusButton> {
  const { side } = view;
  const sheet = new Sheet<NexusButton>({
    width: 580,
    height: 410,
    frame: 0xa28,
    kind: NEXUS_WINDOW,
  })
    .panel(95, 20, 442, 90, 0xa28)
    .cliloc(165, 35, 300, 25, 1153747) // GENERATOR CONTROL nexus
    .cliloc(165, 60, 300, 15, 1153748) // Use the Directional Controls to
    .cliloc(165, 75, 300, 15, 1153749) // Close the Grid Circuit
    .panel(365, 120, 178, 210, 0x1400)
    .button(408, 222, 'left', [0x29ea, 0x29ec])
    .button(448, 185, 'up', [0x29cc, 0x29ce])
    .button(473, 222, 'right', [0x29d6, 0x29d8])
    .button(448, 243, 'down', [0x29e0, 0x29e2])
    .panel(90, 115, 30 + 40 * side, 30 + 40 * side, 0xa28)
    .panel(100, 125, 10 + 40 * side, 10 + 40 * side, 0x1400);
  const lit = new Set(view.lit.map((cell) => `${cell.x},${cell.y}`));
  for (let i = 0; i < side; i++)
    for (let j = 0; j < side; j++) {
      const picture =
        i === view.last.x && j === view.last.y ? 0x9a8 : lit.has(`${i},${j}`) ? 0x868 : 0x25f8;
      sheet.picture(110 + 40 * i, 135 + 40 * j, picture);
    }
  sheet.picture(118 + 40 * view.current.x, 143 + 40 * view.current.y, 0x13a8);
  if (view.hint) sheet.picture(119 + 40 * view.hint.x, 143 + 40 * view.hint.y, 0x939);
  if (view.decipher)
    sheet.button(365, 350, 'decipher', [0xfa6, 0xfa7]).cliloc(405, 345, 140, 40, 1153750); // Attempt to Decipher the Circuit Path
  return sheet;
}

/** A Nexus's view so many steps along its path: the next cell shown where `hint`. */
const nexusViewOf = (
  nexus: { side: number; path: readonly Cell[] },
  step: number,
  hint: boolean,
  decipher: boolean,
): NexusView => ({
  side: nexus.side,
  lit: nexus.path.slice(0, step + 1),
  last: nexus.path[nexus.path.length - 1]!,
  current: nexus.path[step]!,
  ...(hint ? { hint: nexus.path[step + 1]! } : {}),
  decipher,
});

const SAMPLE_NEXUS = { side: 4, path: nexusPath(4, () => 0) };
const BIG_NEXUS = { side: 6, path: nexusPath(6, () => 0) };
previews(
  'exodus summoning tome',
  { 'the tome': () => summoningTome() },
  {
    description: 'Exodus: the summoning tome an altar raises on a shrine, read.',
    file: import.meta.url,
  },
);
previews(
  'exodus arch zealot',
  { 'his account': () => zealotAccount() },
  {
    description: "Exodus: the Arch Zealot's account of Exodus and its servants, from his menu.",
    file: import.meta.url,
  },
);
previews(
  'exodus nexus',
  {
    opened: {
      draw: () => nexusControl(nexusViewOf(SAMPLE_NEXUS, 0, false, true)),
      leads: { right: 'a step on', decipher: 'deciphered' },
    },
    deciphered: {
      draw: () => nexusControl(nexusViewOf(SAMPLE_NEXUS, 0, true, true)),
      leads: { right: 'a step on' },
    },
    'a step on': () => nexusControl(nexusViewOf(SAMPLE_NEXUS, 1, false, true)),
    'opened, without the Lockpicking': () =>
      nexusControl(nexusViewOf(SAMPLE_NEXUS, 0, false, false)),
    'six a side, nearly closed': () =>
      nexusControl(nexusViewOf(BIG_NEXUS, BIG_NEXUS.path.length - 2, true, true)),
  },
  {
    description:
      "Exodus: a broken Nexus's Generator Control, opened with an exotic toolkit; the right steps mend it.",
    file: import.meta.url,
  },
);

export default system(
  'exodus-encounter',
  ({ engine, shard, store, provide, use, every, after, region, adjust, onHurt, onGive }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const combat = () => use<Combat>('combat');
    const harm = (
      from: Being | undefined,
      target: Being,
      amount: number,
      kinds: Partial<Record<ResistKind, number>>,
    ): void => {
      if (from) engine.harmed(from, target);
      const fight = combat();
      if (fight) fight.harm(target, amount, kinds, from);
      else target.damage(amount, from);
    };
    const parties = () =>
      use<{
        membersOf(who: Being): Being[];
        leaderOf?(who: Being): number | undefined;
        together(who: Being, other: number): boolean;
      }>('parties');
    const inParty = (who: Being): boolean => {
      const service = parties();
      if (!service) return false;
      return service.leaderOf
        ? service.leaderOf(who) !== undefined
        : service.membersOf(who).length > 1;
    };
    const locks = () =>
      use<{
        lock(chest: Thing, strength?: number, hardest?: number): void;
        trap(chest: Thing, harm: number, poison?: number): void;
      }>('locks');
    const fame = () =>
      use<{ awardKarma(who: Being, offset: number, tell?: boolean): void }>('fame');
    const pets = () => use<{ bringAlong(master: Being, from: Spot): void }>('pets');
    const tellAll = (cliloc: number, rects: (who: Being) => boolean): void => {
      for (const who of shard.players()) if (rects(who)) who.tellCliloc(cliloc);
    };

    region('Ver Lor Reg', VER_LOR_REG, { map: ILSHENAR });

    // ---- Clockwork Exodus --------------------------------------------------------------------------

    const exodusState = (): Exodus => store.get<Exodus>('exodus') ?? {};
    const saveExodus = (state: Exodus): void => store.set('exodus', state);
    const generated = (): boolean => store.get<boolean>('generated') === true;
    const exodus = (): Creature | undefined => {
      const state = exodusState();
      const boss = shard.creature(state.serial, 'clockwork exodus', state.run);
      return boss && !boss.dead && !boss.gone ? boss : undefined;
    };
    // What is kept here outlasts a restart, so its times are the wall clock's, in seconds.
    const clock = (): number => engine.wallClock();
    /** Whether a kept time is of a clock that began again with the shard (far below any of the wall clock's): such a one is no time at all. */
    const stale = (time: number | undefined): boolean => time !== undefined && time < 1_000_000_000;

    function raise(): Creature | undefined {
      const standing = exodus();
      if (standing) return standing;
      const boss = shard.spawn('clockwork exodus', { map: ILSHENAR, ...EXODUS_SPOT });
      if (!boss) return undefined;
      boss.setHome({ map: ILSHENAR, ...EXODUS_SPOT }, EXODUS_RANGE);
      harmDone.clear();
      saveExodus({ serial: boss.serial, run: engine.run, lowest: boss.hitsMax });
      shard.emit('raised', { serial: boss.serial, map: ILSHENAR, ...EXODUS_SPOT });
      return boss;
    }

    /** Whether a party may be carried to Exodus now: he stands, and the gate is open. */
    function mayJoin(): boolean {
      const boss = exodus();
      if (!boss || !inVerLorReg(boss.map, boss.x, boss.y)) return false;
      const state = exodusState();
      const lowest = lowestAfter(boss.hits, boss.hitsMax, state.lowest ?? boss.hitsMax);
      return gateOpen(boss.hits, boss.hitsMax, lowest);
    }

    // The gate remembers how low he has been brought, until he is back to three quarters.
    const harmDone = new Map<number, Map<number, number>>();
    onHurt((who, by, amount) => {
      if (who.isPlayer || amount <= 0) return;
      if (who.kind === 'clockworkexodus') {
        const state = exodusState();
        const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
        if (state.serial === who.serial) {
          const fighters = state.fighters ?? [];
          saveExodus({
            ...state,
            lowest: lowestAfter(who.hits, who.hitsMax, state.lowest ?? who.hitsMax),
            ...(player && !fighters.includes(player.serial)
              ? { fighters: [...fighters, player.serial] }
              : {}),
          });
        }
        if (player) {
          const done = harmDone.get(who.serial) ?? new Map<number, number>();
          done.set(player.serial, (done.get(player.serial) ?? 0) + amount);
          harmDone.set(who.serial, done);
        }
      }
    });

    function died(boss: Being, corpse: Thing | undefined, killer?: Being): void {
      if (!hs()) return;
      const done = harmDone.get(boss.serial) ?? new Map<number, number>();
      // Those who fought him before a restart, which the harm kept here does not outlast.
      const kept = exodusState();
      if (kept.serial === boss.serial)
        for (const serial of kept.fighters ?? []) if (!done.has(serial)) done.set(serial, 1);
      // The killing blow counts too.
      const slayer = killer?.isPlayer
        ? killer
        : killer?.master?.isPlayer
          ? killer.master
          : undefined;
      if (slayer && !done.has(slayer.serial)) done.set(slayer.serial, 1);
      harmDone.delete(boss.serial);
      lastSpot.delete(boss.serial);
      // One of his artifacts, a fifth of the time, to one of those who fought him.
      if (Math.random() < ARTIFACT_CHANCE) {
        const fighters = [...done.keys()]
          .map((serial) => shard.being(serial))
          .filter(
            (who): who is Being =>
              who?.isPlayer === true &&
              !who.dead &&
              who.map === boss.map &&
              who.distanceTo(boss) <= REACH,
          );
        if (fighters.length > 0) {
          const to = pick(fighters);
          const kind = pick(EXODUS_ARTIFACTS);
          const made = to.pack?.add(kind, 1) ?? to.bankBox.add(kind, 1);
          if (made) {
            to.tellCliloc(502088); // A special gift has been placed in your backpack.
            shard.emit('artifact', { ...engine.describe(to), artifact: kind });
          }
        }
      }
      // The gold rains about where he fell.
      const at = { map: boss.map, x: boss.x, y: boss.y };
      for (let dx = -GOLD_RAIN_RANGE; dx <= GOLD_RAIN_RANGE; dx++)
        for (let dy = -GOLD_RAIN_RANGE; dy <= GOLD_RAIN_RANGE; dy++) {
          if (Math.sqrt(dx * dx + dy * dy) > GOLD_RAIN_RANGE) continue;
          after(Math.random() * 10, () => {
            const spot = { map: at.map, x: at.x + dx, y: at.y + dy };
            const z = engine.standableZ(spot);
            if (z === undefined) return;
            const gold = shard.create(0x0eed, { ...spot, z }, between(GOLD_RAIN[0], GOLD_RAIN[1]));
            if (gold && Math.random() < 0.3) {
              engine.sparkle({ ...spot, z }, 0x3709, 0x208);
            }
          });
        }
      void corpse;
      const state = exodusState();
      if (state.serial === boss.serial) saveExodus({ slainAt: clock() });
      shard.emit('slain', { map: boss.map, x: boss.x, y: boss.y, fighters: done.size });
    }

    // A time kept by the game's clock, which begins again with the shard, is no time: his ten
    // minutes begin again, a tome left standing goes, a cache found has its five minutes again, one
    // awaited is hidden at once, and a Nexus that was mended is broken.
    after(0, () => {
      const state = exodusState();
      if (stale(state.slainAt)) saveExodus({ slainAt: clock() });
      const tome = store.get<Tome>('tome');
      if (tome && stale(tome.until)) endTome(tome);
      const list = chests();
      if (list.some((one) => stale(one.foundAt) || stale(one.next)))
        store.set(
          'chests',
          list.map((one) => ({
            ...one,
            ...(stale(one.foundAt) ? { foundAt: clock() } : {}),
            ...(stale(one.next) ? { next: clock() } : {}),
          })),
        );
      const all = placed();
      let broken = false;
      for (const nexus of all.nexus)
        if (stale(nexus.mendedUntil)) {
          delete nexus.mendedUntil;
          setNexusHue(nexus, NEXUS_BROKEN_HUE);
          broken = true;
        }
      if (broken) store.set('placed', all);
    });

    // Ten minutes after his fall everyone is put out, warned two minutes before; then he is there again.
    every(5, () => {
      if (!hs()) return;
      const state = exodusState();
      const boss = exodus();
      if (boss && boss.hits >= boss.hitsMax * 0.75 && (state.lowest ?? boss.hitsMax) < boss.hitsMax)
        saveExodus({ ...state, lowest: boss.hitsMax });
      if (state.slainAt === undefined) {
        if (generated() && !boss) raise();
        return;
      }
      const since = clock() - state.slainAt;
      const inside = (who: Being): boolean => !who.isStaff && inVerLorReg(who.map, who.x, who.y);
      if (since >= WARNING_SECONDS && !state.warned) {
        tellAll(1010589, inside); // You will be teleported in two minutes.
        saveExodus({ ...state, warned: true });
      }
      if (since >= RETURN_SECONDS) {
        for (const who of shard.players()) {
          if (!inside(who)) continue;
          const from = { map: who.map, x: who.x, y: who.y, z: who.z };
          const to = pick(ILSHENAR_SHRINES);
          engine.teleport(who, { map: ILSHENAR, ...to });
          pets()?.bringAlong(who, from);
        }
        saveExodus({});
        if (generated()) raise();
        shard.emit('returned', {});
      }
    });

    // ---- the death vortex ------------------------------------------------------------------------

    const vortices = new Map<number, number>();
    const lastSpot = new Map<number, string>();
    function spawnVortices(boss: Being, target: Being): void {
      if (!hs() || target.dead) return;
      const here = `${target.map}:${target.x}:${target.y}`;
      if (lastSpot.get(boss.serial) === here) return;
      lastSpot.set(boss.serial, here);
      target.tellCliloc(1152692, undefined, { args: boss.name }); // ~1_CREATURE~ casts a deadly vortex at you!
      for (let i = 0; i < VORTICES; i++) {
        let spot: Required<Spot> = { map: target.map, x: target.x, y: target.y, z: target.z };
        for (let tries = 0; tries < 10; tries++) {
          const at = {
            map: target.map,
            x: target.x + between(-3, 3),
            y: target.y + between(-3, 3),
          };
          const z = engine.standableZ(at);
          if (z !== undefined) {
            spot = { ...at, z };
            break;
          }
        }
        const made = shard.create('death vortex', spot);
        if (!made) continue;
        made.setFixed(true);
        vortices.set(made.serial, -Infinity);
        after(VORTEX_SECONDS, () => {
          vortices.delete(made.serial);
          made.remove();
        });
      }
      target.tellCliloc(1152693); // The power of the Void surges around you!
    }
    function vortex(thing: Thing, who: Being): void {
      if (!thing.spot || who.dead || who.isStaff || who.kind === 'clockworkexodus') return;
      if (who.distanceTo({ ...thing.spot, map: thing.map ?? who.map }) > 1) return;
      const last = vortices.get(thing.serial);
      const now = engine.now();
      if (last === undefined || now - last < 2) return;
      vortices.set(thing.serial, now);
      if (Math.random() < 0.5) who.setMana(who.mana - Math.trunc(who.mana * VORTEX_MANA));
      else who.setStam(who.stam - Math.trunc(who.stam * VORTEX_STAMINA));
      who.tellCliloc(1152694, undefined, { hue: 0x22 }); // Your life force is drained by the death vortex!
    }
    every(1, () => {
      for (const serial of vortices.keys()) {
        const thing = shard.thing(serial);
        if (!thing?.spot) continue;
        for (const who of engine.beingsNear({ ...thing.spot, map: thing.map ?? 0 }, 1))
          vortex(thing, who);
      }
    });

    // ---- the summoning -----------------------------------------------------------------------------

    const tomeOf = (): Tome | undefined => {
      const tome = store.get<Tome>('tome');
      if (!tome) return undefined;
      if (!shard.thing(tome.serial)?.exists || tome.until <= clock()) {
        endTome(tome);
        return undefined;
      }
      return tome;
    };
    function endTome(tome: Tome): void {
      for (const serial of [tome.serial, ...tome.pieces]) shard.thing(serial)?.remove();
      store.delete('tome');
    }
    every(5, () => void tomeOf());
    const inPack = (thing: Thing, by: Being): boolean => !!by.pack && thing.isWithin(by.pack);
    const wearing = (by: Being, kind: string): Thing | undefined =>
      by.worn().find(({ thing }) => thing.kind === kind)?.thing;
    const attired = (by: Being): boolean =>
      wearing(by, 'robeof rite') !== undefined &&
      (wearing(by, 'exodus sacrifical dagger') ??
        wearing(by, 'exodus sacrifical gargish dagger')) !== undefined;

    function useAltar(deed: Thing, by: Being): void {
      if (!hs()) return;
      if (!inPack(deed, by)) return by.tellCliloc(1054107); // This item must be in your backpack.
      if (!inParty(by)) return by.tellCliloc(1153596); // You must join a party with the players you wish to perform the ritual with.
      by.tellCliloc(1153675); // The Summoning Altar must be built upon a shrine, within Trammel or Felucca it matters not...
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!deed.exists || !inPack(deed, by)) return;
        if (!spot || picked?.being || picked?.thing || (by.map !== FELUCCA && by.map !== TRAMMEL))
          return by.tellCliloc(500269); // You cannot build that there.
        const on = { map: by.map, x: spot.x, y: spot.y };
        if (by.distanceTo(on) > 2 || !engine.fixturesNear(on, 0).some(isShrineTile))
          return by.tellCliloc(500269);
        const shrine = RITUAL_SHRINES.find(
          (one) => Math.max(Math.abs(one.x - by.x), Math.abs(one.y - by.y)) <= SHRINE_REACH,
        );
        if (!shrine) return by.tellCliloc(500269);
        const standing = tomeOf();
        if (
          standing &&
          standing.map === by.map &&
          Math.max(Math.abs(standing.x - shrine.x), Math.abs(standing.y - shrine.y)) <= 5
        )
          return by.tellCliloc(1153590); // An altar has already been built here.
        // One summoning at a time, and only while Exodus may be joined.
        if (standing || !mayJoin()) return by.tellCliloc(1075213); // The master of this realm has already been summoned and is engaged in combat. ...
        const at = { map: by.map, x: shrine.x, y: shrine.y, z: shrine.z };
        const tome = shard.create('exodus summoning tome', at);
        if (!tome) return;
        tome.setFixed(true);
        const pieces: number[] = [];
        for (const [graphic, dx, dy] of [
          [0x3f7, 0, 0],
          [0x3f9, 0, 1],
          [0x3fa, 1, 0],
          [0x3f8, 1, 1],
        ] as const) {
          const piece = shard.create('exodus tome altar piece', {
            map: at.map,
            x: at.x - 1 + dx,
            y: at.y - 1 + dy,
            z: at.z - 13,
          });
          if (!piece) continue;
          engine.setGraphic(piece, graphic);
          piece.setFixed(true);
          pieces.push(piece.serial);
        }
        store.set('tome', {
          serial: tome.serial,
          ...at,
          shrine: shrine.name,
          owner: by.serial,
          until: clock() + TOME_LIFESPAN,
          pieces,
          rituals: {},
        } satisfies Tome);
        deed.remove();
        shard.emit('altar', { ...engine.describe(by), shrine: shrine.name, map: at.map });
      });
    }

    /** The tome someone aims at, if it is the one standing; and whether they are of its owner's party. */
    function tomeAimedAt(picked: Thing | undefined): Tome | undefined {
      const tome = tomeOf();
      return tome && picked?.serial === tome.serial ? tome : undefined;
    }
    const ofOwnersParty = (tome: Tome, by: Being): boolean =>
      by.serial === tome.owner || parties()?.together(by, tome.owner) === true;

    function useRite(rite: Thing, by: Being): void {
      if (!hs()) return;
      if (!inPack(rite, by)) return by.tellCliloc(1054107); // This item must be in your backpack.
      if (!inParty(by)) return by.tellCliloc(1153596);
      if (!attired(by)) return by.tellCliloc(1153591); // Thou art not properly attired to perform such a ritual.
      by.tellCliloc(1153600); // Which Summoning Tome do you wish to use this on?
      by.pickThen((picked) => {
        if (!rite.exists) return;
        const tome = tomeAimedAt(picked?.thing);
        if (
          !tome ||
          !picked?.thing?.spot ||
          by.distanceTo({ ...picked.thing.spot, map: tome.map }) > 2
        )
          return by.tellCliloc(1153601); // That is not a Summoning Tome.
        if (!ofOwnersParty(tome, by)) return by.tellCliloc(1153595); // You must first join the party of the person who built this altar.
        const mine = tome.rituals[String(by.serial)] ?? {};
        if (mine.rite) return by.tellCliloc(1153599); // You've already used this item in another ritual.
        store.set('tome', {
          ...tome,
          rituals: { ...tome.rituals, [by.serial]: { ...mine, rite: true } },
        });
        rite.remove();
        for (const listener of by.watchers()) listener.tellCliloc(1153597, by); // You place the rite within the tome and begin to meditate...
        by.tellCliloc(1153598, undefined, { args: by.name }); // ~1_PLAYER~ has read the Summoning Rite!
      });
    }

    function useDagger(dagger: Thing, by: Being): void {
      if (!hs()) return;
      if (!inParty(by)) return by.tellCliloc(1153596);
      if (!attired(by)) return by.tellCliloc(1153591);
      const tome = tomeOf();
      if (!tome?.rituals[String(by.serial)]?.rite) return by.tellCliloc(1153603); // You must first use the Summoning Rite on a Summoning Tome.
      by.tellCliloc(1153604); // Target the summoning tome or yourself to declare your intentions for performing this ritual...
      by.pickThen((picked) => {
        const now = tomeOf();
        if (!dagger.exists || !now) return;
        // Into the tome, a quest of Valor; into oneself, beside the tome, of greed and wealth.
        const self = picked?.being?.is(by) === true;
        const aimed = self ? now : tomeAimedAt(picked?.thing);
        if (!aimed || by.distanceTo({ map: aimed.map, x: aimed.x, y: aimed.y }) > 2)
          return by.tellCliloc(1153601);
        if (!ofOwnersParty(aimed, by)) return by.tellCliloc(1153595);
        const mine = aimed.rituals[String(by.serial)] ?? {};
        if (!mine.rite) return by.tellCliloc(1153603);
        if (mine.dagger) return by.tellCliloc(1153599);
        const choice = self ? 'greed' : 'valor';
        store.set('tome', {
          ...aimed,
          rituals: { ...aimed.rituals, [by.serial]: { ...mine, dagger: choice } },
        });
        dagger.remove();
        for (const listener of by.watchers()) listener.tellCliloc(1153605, by); // *You thrust the dagger into your flesh as tribute to Exodus!*
        fame()?.awardKarma(by, self ? -10000 : 10000, true);
        engine.sparkle({ map: aimed.map, x: aimed.x, y: aimed.y, z: aimed.z }, 0x373a, 0x1fe);
        by.tellCliloc(1153598, undefined, { args: by.name });
      });
    }

    function useTome(_tome: Thing, by: Being): void {
      void summoningTome().show(by);
    }

    function beginRitual(by: Being): void {
      const tome = tomeOf();
      if (!tome) return;
      if (tome.owner !== by.serial) return by.tellCliloc(1153610); // Only the altar owner can commence with the ritual.
      if (!inParty(by)) return by.tellCliloc(1153596);
      const members = parties()?.membersOf(by) ?? [by];
      if (members.some((one) => one.map !== by.map || one.distanceTo(by) > RITUAL_RANGE))
        return by.tellCliloc(1153611); // One or more members of your party are not close enough to you to perform the ritual.
      for (const one of members) {
        const done = tome.rituals[String(one.serial)];
        if (!done?.rite || !done.dagger || !wearing(one, 'robeof rite'))
          return by.tellCliloc(1153609, undefined, { args: one.name }); // ~1_PLAYER~ has not fulfilled all the requirements of the Ritual! ...
      }
      if (!mayJoin()) {
        for (const one of members) one.tellCliloc(1075213);
        return;
      }
      for (const one of members) {
        const from = { map: one.map, x: one.x, y: one.y, z: one.z };
        one.effect(0x376a, { speed: 9, duration: 32 });
        one.sound(0x1fe);
        engine.teleport(one, { map: ILSHENAR, ...RITUAL_DESTINATION });
        pets()?.bringAlong(one, from);
        wearing(one, 'robeof rite')?.remove();
      }
      shard.emit('ritual', {
        ...engine.describe(by),
        shrine: tome.shrine,
        members: members.map((one) => one.name),
      });
      after(2, () => {
        const still = store.get<Tome>('tome');
        if (still?.serial === tome.serial) endTome(still);
      });
    }

    // ---- the keys from the dungeon --------------------------------------------------------------

    function giveKey(to: Being): void {
      const made = to.pack?.add(pick(KEYS), 1);
      if (!made) return;
      to.sound(0x5b4);
      to.tellCliloc(1072223); // An item has been placed in your backpack.
    }

    function slain(victim: Being, killer: Being | undefined, corpse: Thing | undefined): void {
      if (!hs() || victim.noKillAwards) return;
      const playerOf = (one: Being | undefined): Being | undefined =>
        one?.isPlayer ? one : one?.master?.isPlayer ? one.master : undefined;
      // Each who earned a share of it by the harm they did (and whoever struck the last blow) has
      // their own chance of a Key, as each with looting rights is counted a killer.
      if (KILLER_KEYS.has(victim.kind)) {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        const players = new Map<number, Being>();
        for (const one of [...rights.map((serial) => shard.being(serial)), killer]) {
          const player = playerOf(one);
          if (player) players.set(player.serial, player);
        }
        for (const player of players.values()) if (Math.random() < KEY_CHANCE) giveKey(player);
      }
      if (BODY_KEYS.has(victim.kind) && corpse && Math.random() < KEY_CHANCE)
        corpse.add(pick(KEYS), 1);
      if (victim.kind === 'exodusminion' && corpse && Math.random() < COMPONENT_CHANCE)
        corpse.add('mechanical component', 1);
    }

    // The two sides of the Exodus Dungeon fight wherever they meet.
    every(3, () => {
      if (!hs()) return;
      for (const one of engine.creaturesOfKind(
        (kind) => EXODUS_SIDE.has(kind) || DUPRE_SIDE.has(kind),
      )) {
        if (one.dead || one.fighting || one.master !== undefined) continue;
        const mine = EXODUS_SIDE.has(one.kind)
          ? EXODUS_SIDE
          : DUPRE_SIDE.has(one.kind)
            ? DUPRE_SIDE
            : undefined;
        if (!mine || !inExodusDungeon(one.map, one.x, one.y)) continue;
        const theirs = mine === EXODUS_SIDE ? DUPRE_SIDE : EXODUS_SIDE;
        const foe = engine
          .beingsNear(one, 10)
          .find((other) => !other.dead && theirs.has(other.kind) && one.lineTo(other));
        if (foe) one.attack(foe);
      }
    });

    // The field of the drones, sentinels, juggernauts and minion lords.
    const fieldUp = (who: Being): boolean => who.data['field'] !== false;
    const bolt = (from: Being, to: Being): void => {
      engine.fly(from, to, 0x379f, 7, 0x229);
      harm(from, to, 50, { energy: 100 });
    };
    adjust('damage', (attacker, target) => {
      if (!hs() || target.isPlayer || !FIELDED.has(target.kind)) return undefined;
      if (attacker.weapon.ranged && !attacker.dead && Math.random() < 0.4) bolt(target, attacker);
      if (!fieldUp(target)) return undefined;
      target.effect(0x376a, { speed: 20, duration: 10 });
      target.sound(0x2f4);
      attacker.tell("Your weapon cannot penetrate the creature's magical barrier");
      return 0;
    });
    adjust('spellDamage', (caster, target, damage) => {
      if (!hs() || target.isPlayer || !FIELDED.has(target.kind)) return undefined;
      if (!caster.dead && Math.random() < 0.4) bolt(target, caster);
      if (!fieldUp(target)) return 0;
      if (target.hits < (target.hitsMax * 9) / 10) {
        target.data['field'] = false;
        target.effect(0x3735, { speed: 1, duration: 30 });
      }
      return damage;
    });
    every(5, () => {
      for (const one of engine.creaturesOfKind((kind) => FIELDED.has(kind)))
        if (one.data['field'] === false && one.hits >= one.hitsMax) one.data['field'] = true;
    });

    // ---- the supply caches ----------------------------------------------------------------------

    const chests = (): Chest[] => store.get<Chest[]>('chests') ?? [];
    function hideChest(index: number): number | undefined {
      const at = CHEST_SPOTS[index]!;
      let spot: Required<Spot> = { map: ILSHENAR, ...at };
      for (let tries = 0; tries < 25; tries++) {
        const near = {
          map: ILSHENAR,
          x: at.x + between(-CHEST_RANGE, CHEST_RANGE),
          y: at.y + between(-CHEST_RANGE, CHEST_RANGE),
        };
        if (!inExodusDungeon(near.map, near.x, near.y)) continue;
        const z = engine.standableZ(near);
        if (z !== undefined) {
          spot = { ...near, z };
          break;
        }
      }
      const chest = shard.create('exodus chest', spot);
      if (!chest) return undefined;
      chest.setFixed(true);
      chest.setHidden(true);
      chest.add(0x0eed, between(1500, 3000));
      for (const gem of GEMS) if (engine.named(gem)) chest.add(gem, between(1, 6));
      const maybe = (kind: string, amount: number): void =>
        void (engine.named(kind) && chest.add(kind, amount));
      if (Math.random() < 0.25) maybe('smoke bomb', between(3, 8));
      if (Math.random() < 0.25)
        maybe(pick(['parasitic potion', 'invisibility potion']), between(1, 3));
      if (Math.random() < 0.2) maybe(pick(ESSENCES), between(3, 8));
      if (Math.random() < 0.1)
        maybe(pick(['taint', 'corruption', 'blight', 'luminescent fungi']), 1);
      locks()?.lock(chest, 90, 100);
      // A poison trap: a hundred of poison and greater poison.
      locks()?.trap(chest, 100, 2);
      return chest.serial;
    }
    every(30, () => {
      if (!hs() || !generated()) return;
      const now = clock();
      const list = chests();
      let changed = false;
      for (let i = 0; i < CHEST_SPOTS.length; i++) {
        const one = list[i] ?? {};
        const chest = one.serial !== undefined ? shard.thing(one.serial) : undefined;
        if (chest?.exists) {
          if (one.foundAt !== undefined && now - one.foundAt >= CHEST_FOUND_SECONDS) {
            chest.remove();
            list[i] = { next: now + between(CHEST_RESPAWN[0], CHEST_RESPAWN[1]) };
            changed = true;
          }
          continue;
        }
        if (one.serial !== undefined) {
          list[i] = { next: now + between(CHEST_RESPAWN[0], CHEST_RESPAWN[1]) };
          changed = true;
          continue;
        }
        if ((one.next ?? 0) > now) continue;
        const serial = hideChest(i);
        if (serial !== undefined) {
          list[i] = { serial };
          changed = true;
        }
      }
      if (changed) store.set('chests', list);
    });

    function found(chestSerial: number, by: Being): boolean {
      const list = chests();
      const index = list.findIndex((one) => one.serial === chestSerial);
      const chest = shard.thing(chestSerial);
      if (index < 0 || !chest?.exists || !chest.hidden) return false;
      chest.setHidden(false);
      if (Math.random() < CHEST_KEY_CHANCE) chest.add(pick(KEYS), 1);
      list[index] = { ...list[index], foundAt: clock() };
      store.set('chests', list);
      shard.emit('chest', { ...engine.describe(by), ...chest.spot, map: chest.map });
      return true;
    }
    const hiddenChests = (): Thing[] =>
      chests().flatMap((one) => {
        const chest = one.serial !== undefined ? shard.thing(one.serial) : undefined;
        return chest?.exists && chest.hidden && chest.spot ? [chest] : [];
      });
    function reveal(by: Being, at: Spot, range: number): number {
      if (!hs()) return 0;
      let count = 0;
      for (const chest of hiddenChests()) {
        const spot = chest.spot!;
        if (chest.map !== by.map) continue;
        if (Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y)) > range) continue;
        if (by.distanceTo({ ...spot, map: by.map }) > 3 || by.skill('Detecting Hidden') < 98)
          continue;
        if (found(chest.serial, by)) count++;
      }
      return count;
    }
    /**
     * Passive Detecting Hidden (skills/passive-detection.ts), as one walks: a hidden cache within four
     * tiles may be sensed by one of 80 Detecting Hidden or more, a chance of the skill in 300. It is
     * not found by it: only Detecting Hidden used (98) finds one.
     */
    function sense(who: Being, range: number): boolean {
      if (!hs() || who.map !== ILSHENAR) return false;
      const skill = Math.trunc(who.skill('Detecting Hidden'));
      if (skill < 80) return false;
      return hiddenChests().some((chest) => {
        const spot = chest.spot!;
        const apart = Math.max(Math.abs(spot.x - who.x), Math.abs(spot.y - who.y));
        return apart <= Math.min(4, range) && random(300) < skill;
      });
    }

    // ---- the zealots and the Arch Zealot -----------------------------------------------------

    function showLore(by: Being): void {
      zealotAccount().showThen(by, (answer) => {
        if (answer) by.tell('Good Luck!');
      });
    }

    // A gargoyle hands the Arch Zealot a human's dagger, and he alters it for their talons.
    onGive((giver, receiver, thing) => {
      if (!hs() || receiver.kind !== 'exodusarchzealot' || giver.distanceTo(receiver) > 2)
        return undefined;
      if (giver.race !== 'gargoyle' || thing.kind !== 'exodus sacrifical dagger') return undefined;
      const expires = thing.data['expires'];
      thing.remove();
      const made = giver.pack?.add('exodus sacrifical gargish dagger', 1);
      if (made && typeof expires === 'number') made.set('expires', expires);
      return true;
    });

    // ---- what a key lasts ---------------------------------------------------------------------------

    const LASTING = new Set<string>([
      ...KEYS,
      'exodus sacrifical gargish dagger',
      'punch card',
      'mechanical component',
      'exotic toolkit',
    ]);
    /**
     * Every thing that lasts only so long, by serial, wherever it is: in a
     * pack or a bank, worn, on the ground, in a house, on a pack animal. Its
     * time runs out all the same. Made afresh as the server starts (from
     * every such thing in the world) and added to as each is made.
     */
    const lastingThings = new Set<number>();
    after(0, () => {
      for (const one of engine.madeAs([...LASTING])) lastingThings.add(one.serial);
    });
    every(10, () => {
      const now = engine.now();
      for (const serial of [...lastingThings]) {
        const one = shard.thing(serial);
        if (!one || !one.exists) {
          lastingThings.delete(serial);
          continue;
        }
        const expires = one.data['expires'];
        if (typeof expires !== 'number') continue;
        const due = expiryOf(expires, now);
        if (due !== expires) one.set('expires', due);
        if (due > wallSeconds()) continue;
        const who = one.holder;
        if (who) {
          who.tellCliloc(1072515, undefined, { args: `#${Number(one.data['cliloc'] ?? 0)}` }); // The ~1_name~ expired...
          engine.sparkle({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x3728, 0x201);
        } else if (one.spot) engine.sparkle(one.spot, 0x3728, 0x201);
        lastingThings.delete(serial);
        one.remove();
      }
    });

    // ---- the Scroll of Valiant Commendation -------------------------------------------------

    function useCommendation(scroll: Thing, by: Being): void {
      if (!inPack(scroll, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (by.saved['valiantCommendation'] === true || typeof scroll.data['owner'] === 'string')
        return by.tellCliloc(1049510); // Your stats are too high for this power scroll.
      by.tellCliloc(1049512); // You feel a surge of magic as the scroll enhances your powers!
      by.save('valiantCommendation', true);
      by.setStatCap(by.statCap + 5);
      scroll.set('owner', by.name);
    }

    // ---- the Nexus --------------------------------------------------------------------------------

    const placed = (): Placed => store.get<Placed>('placed') ?? { nexus: [] };
    const nexusOf = (piece: Thing): { index: number; nexus: Nexus } | undefined => {
      const all = placed().nexus;
      const index = all.findIndex((one) => one.pieces.includes(piece.serial));
      return index < 0 ? undefined : { index, nexus: all[index]! };
    };
    const mended = (nexus: Nexus): boolean => (nexus.mendedUntil ?? 0) > clock();
    const working = new Map<number, { user: number; at: number; step: number }>();

    function useComponent(component: Thing, by: Being): void {
      if (by.skill('Tinkering') < 80) return by.tellCliloc(1152370); // Only an Adept Tinker would know what to do with this.
      const kit = by.pack?.add('exotic toolkit', 1);
      if (!kit) return;
      component.remove();
      by.tellCliloc(1152369); // You successfully convert the component into an exotic tool kit.
    }

    function useToolkit(toolkit: Thing, by: Being): void {
      if (!inPack(toolkit, by)) return by.tellCliloc(500325); // I am too far away to do that.
      by.tellCliloc(1152378); // Use this on a broken Nexus.
      by.pickThen((picked) => {
        const piece = picked?.thing;
        const of = piece ? nexusOf(piece) : undefined;
        if (!of || mended(of.nexus)) return;
        openNexus(of.index, by);
      });
    }
    function useNexus(piece: Thing, by: Being): void {
      void piece;
      by.tellCliloc(1152378); // Use this on a broken Nexus.
    }

    function nexusSpot(index: number): Required<Spot> {
      const [x, y, z] = NEXUS_SPOTS[index]!;
      return { map: ILSHENAR, x, y, z };
    }
    function openNexus(index: number, by: Being): void {
      if (by.distanceTo(nexusSpot(index)) > 3) return by.tellCliloc(500446); // That is too far away.
      const now = engine.now();
      const busy = working.get(index);
      if (busy && busy.user !== by.serial) {
        const user = shard.being(busy.user);
        if (
          user &&
          user.connected &&
          !user.dead &&
          user.distanceTo(nexusSpot(index)) <= 3 &&
          now - busy.at < NEXUS_HOLD_SECONDS
        )
          return by.tellCliloc(1152379); // Someone is currently working at the Nexus.
      }
      if (busy?.user === by.serial) return;
      working.set(index, { user: by.serial, at: now, step: 0 });
      showNexus(index, by, 0, false);
    }

    function showNexus(index: number, by: Being, step: number, hint: boolean): void {
      const nexus = placed().nexus[index];
      if (!nexus) return;
      nexusControl(
        nexusViewOf(nexus, step, hint, by.skill('Lockpicking') >= DECIPHER_SKILL),
      ).showThen(by, (answer) => answerNexus(index, by, step, answer?.pressed));
    }

    function answerNexus(
      index: number,
      by: Being,
      step: number,
      button: NexusButton | undefined,
    ): void {
      const nexus = placed().nexus[index];
      const busy = working.get(index);
      if (!nexus || busy?.user !== by.serial) return;
      if (!button || by.dead) return void working.delete(index);
      if (by.distanceTo(nexusSpot(index)) > 3) {
        working.delete(index);
        return by.tellCliloc(500446); // That is too far away.
      }
      const next = nexus.path[step + 1]!;
      if (button === 'decipher') {
        if (by.skill('Lockpicking') < DECIPHER_SKILL) return;
        by.sound(0x241);
        if (decipherRoll(Math.random()) < by.skill('Lockpicking')) {
          working.set(index, { ...busy, at: engine.now() });
          return showNexus(index, by, step, true);
        }
        working.delete(index);
        return shock(by);
      }
      const current = nexus.path[step]!;
      const moved =
        button === 'left'
          ? { x: current.x - 1, y: current.y }
          : button === 'up'
            ? { x: current.x, y: current.y - 1 }
            : button === 'right'
              ? { x: current.x + 1, y: current.y }
              : button === 'down'
                ? { x: current.x, y: current.y + 1 }
                : undefined;
      if (!moved) return;
      if (moved.x !== next.x || moved.y !== next.y) {
        working.delete(index);
        return shock(by);
      }
      if (step + 1 === nexus.path.length - 1) {
        working.delete(index);
        return solve(index, by);
      }
      by.sound(0x1f4);
      working.set(index, { ...busy, at: engine.now(), step: step + 1 });
      showNexus(index, by, step + 1, false);
    }

    const shocked = new Set<number>();
    function shock(by: Being): void {
      by.tellCliloc(1152372); // The Nexus shoots an arc of energy at you!
      by.lightning();
      for (const listener of by.watchers())
        listener.tellCliloc(1114443, by, listener.is(by) ? undefined : { args: by.name }); // * Your body convulses from electric shock *
      harm(undefined, by, NEXUS_ARC, { energy: 100 });
      if (by.dead || shocked.has(by.serial)) return;
      shocked.add(by.serial);
      by.setFrozen(true);
      let left = NEXUS_SHOCKS;
      const again = (): void => {
        after(NEXUS_SHOCK_SECONDS, () => {
          if (by.gone || by.dead) {
            shocked.delete(by.serial);
            if (!by.gone) by.setFrozen(false);
            return;
          }
          by.sound(0x28);
          by.tell('* Your body convulses from electric shock *');
          harm(undefined, by, NEXUS_SHOCK, { energy: 100 });
          if (--left > 0 && !by.dead) return again();
          shocked.delete(by.serial);
          by.setFrozen(false);
        });
      };
      again();
    }

    function setNexusHue(nexus: Nexus, hue: number): void {
      for (const serial of nexus.pieces) shard.thing(serial)?.setHue(hue);
    }
    function solve(index: number, by: Being): void {
      const all = placed();
      const nexus = all.nexus[index]!;
      const spot = nexusSpot(index);
      engine.soundAt(spot, 0x211);
      engine.soundAt(spot, 0x1f3);
      engine.sparkle(spot, 0x36b0, 0);
      by.tellCliloc(1152371); // You repair the mysterious Nexus! As it whirs to life it spits out a punch card!
      by.pack?.add('punch card', 1);
      const until = clock() + NEXUS_MENDED_SECONDS;
      // Mended, it lays out a new circuit for the next time it breaks.
      all.nexus[index] = { ...nexus, mendedUntil: until, path: nexusPath(nexus.side) };
      store.set('placed', all);
      setNexusHue(nexus, 0);
      shard.emit('nexus', { ...engine.describe(by), nexus: index });
    }
    every(30, () => {
      const all = placed();
      let changed = false;
      for (const nexus of all.nexus)
        if (nexus.mendedUntil !== undefined && nexus.mendedUntil <= clock()) {
          delete nexus.mendedUntil;
          setNexusHue(nexus, NEXUS_BROKEN_HUE);
          changed = true;
        }
      if (changed) store.set('placed', all);
    });

    function feedReader(reader: Thing, given: Thing, by: Being): boolean | void {
      const isCard = given.kind === 'punch card';
      after(0.1, () => {
        if (!reader.exists) return;
        const inside = reader.contents();
        const cards = inside.filter((one) => one.kind === 'punch card');
        const count = cards.reduce((sum, one) => sum + one.amount, 0);
        if (
          inside.length >= PUNCH_CARDS_WANTED &&
          count >= PUNCH_CARDS_WANTED &&
          inside.some((one) => one.kind === 'exotic toolkit')
        ) {
          for (const card of cards) card.remove();
          reader.add('nexus deed', 1);
          by.tellCliloc(1152376); // As you feed the punch card into the machine it turns on!
        } else if (isCard) by.tellCliloc(1152375); // You feed the punch card into the machine but nothing happens.
      });
      return undefined;
    }

    // ---- staff ------------------------------------------------------------------------------------

    function generate(): number {
      if (!hs() || !engine.maps().some((one) => one.id === ILSHENAR && one.open)) return 0;
      let made = 0;
      store.set('generated', true);
      if (!exodus() && exodusState().slainAt === undefined && raise()) made++;
      const all = placed();
      if (all.nexus.length === 0) {
        for (const [x, y, z] of NEXUS_SPOTS) {
          const pieces: number[] = [];
          for (const [graphic, dx, dy] of NEXUS_PIECES) {
            const piece = shard.create('exodus nexus', { map: ILSHENAR, x: x + dx, y: y + dy, z });
            if (!piece) continue;
            engine.setGraphic(piece, graphic);
            piece.setHue(NEXUS_BROKEN_HUE);
            piece.setFixed(true);
            pieces.push(piece.serial);
          }
          all.nexus.push({ pieces, side: between(3, 6), path: [] });
          made++;
        }
        for (const nexus of all.nexus) nexus.path = nexusPath(nexus.side);
      }
      if (all.reader === undefined || !shard.thing(all.reader)?.exists) {
        const reader = shard.create('keypunch reader', { map: ILSHENAR, ...KEYPUNCH_SPOT });
        if (reader) {
          reader.setFixed(true);
          all.reader = reader.serial;
          made++;
        }
      }
      store.set('placed', all);
      return made;
    }

    function remove(): number {
      let taken = 0;
      store.delete('generated');
      const boss = exodus();
      if (boss) {
        engine.remove(boss);
        taken++;
      }
      saveExodus({});
      const all = placed();
      for (const nexus of all.nexus) {
        for (const serial of nexus.pieces) shard.thing(serial)?.remove();
        taken++;
      }
      if (all.reader !== undefined) {
        shard.thing(all.reader)?.remove();
        taken++;
      }
      store.delete('placed');
      for (const one of chests()) if (one.serial !== undefined) shard.thing(one.serial)?.remove();
      store.delete('chests');
      const tome = store.get<Tome>('tome');
      if (tome) endTome(tome);
      return taken;
    }

    function staff(action: string): string | { error: string } {
      if (action === 'place') {
        const made = generate();
        return made > 0
          ? `Placed Clockwork Exodus and the Exodus Dungeon's Nexus (${made} things).`
          : 'The Exodus Encounter stands already, or Ilshenar is not open.';
      }
      if (action === 'remove') return `Took away ${remove()} of the Exodus Encounter's things.`;
      if (action === 'raise') {
        saveExodus({});
        const boss = raise();
        return boss
          ? 'Clockwork Exodus is in Ver Lor Reg.'
          : { error: 'Clockwork Exodus could not be raised.' };
      }
      if (action === 'reset') {
        const tome = store.get<Tome>('tome');
        if (tome) endTome(tome);
        const state = exodusState();
        const boss = exodus();
        if (boss) saveExodus({ ...state, lowest: boss.hitsMax });
        return 'The summoning tome is gone, and Exodus may be joined while he has three fifths of his health.';
      }
      return { error: 'Say the action: place, remove, raise or reset.' };
    }

    function status(): Record<string, unknown> {
      const boss = exodus();
      const state = exodusState();
      const tome = store.get<Tome>('tome');
      const now = clock();
      return {
        placed: generated(),
        exodus: boss
          ? {
              serial: boss.serial,
              hits: boss.hits,
              hitsMax: boss.hitsMax,
              map: boss.map,
              x: boss.x,
              y: boss.y,
            }
          : null,
        mayJoin: mayJoin(),
        returnsInSeconds:
          state.slainAt !== undefined
            ? Math.max(0, Math.round(state.slainAt + RETURN_SECONDS - now))
            : null,
        tome: tome
          ? {
              shrine: tome.shrine,
              map: tome.map,
              owner: shard.nameOf(tome.owner) ?? null,
              secondsLeft: Math.max(0, Math.round(tome.until - now)),
              ready: Object.entries(tome.rituals)
                .filter(([, ritual]) => ritual.rite && ritual.dagger)
                .map(([serial]) => shard.nameOf(Number(serial)) ?? serial),
            }
          : null,
        chests: {
          hidden: hiddenChests().length,
          found: chests().filter((one) => one.foundAt !== undefined).length,
        },
        nexus: {
          placed: placed().nexus.length,
          mended: placed().nexus.filter(mended).length,
          reader: placed().reader !== undefined,
        },
        archZealot: ARCH_ZEALOT_SPOT,
      };
    }

    function thingMenu(viewer: Being, thing: Thing) {
      if (!hs() || thing.kind !== 'exodus summoning tome') return [];
      const tome = tomeOf();
      if (!tome || tome.serial !== thing.serial) return [];
      return [
        {
          cliloc: 1153608, // Begin the Ritual
          range: 2,
          enabled: tome.owner === viewer.serial,
          run: () => beginRitual(viewer),
        },
      ];
    }
    function menu(viewer: Being, target: Being) {
      if (!hs() || target.kind !== 'exodusarchzealot') return [];
      return [{ cliloc: 6146, range: 3, run: () => showLore(viewer) }];
    }

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs() || !inVerLorReg(spot.map ?? 0, spot.x, spot.y)) return undefined;
      if (how === 'teleportFrom' || how === 'teleportTo') return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      return 'Thy spell doth not appear to work...';
    }

    provide('exodus-encounter', {
      useAltar,
      useRite,
      useDagger,
      useTome,
      useCommendation,
      useComponent,
      useToolkit,
      useNexus,
      feedReader,
      vortex,
      spawnVortices,
      died,
      lasting: (thing: Thing) => void lastingThings.add(thing.serial),
      slain,
      mayJoin,
      reveal,
      sense,
      travelForbidden,
      thingMenu,
      menu,
      kinds: () => ['exoduschest'],
      generate,
      remove,
      staff,
      status,
      describe: (saved) => ({ valiantCommendation: saved['valiantCommendation'] === true }),
    } satisfies ExodusEncounter);
  },
  {
    since: 'hs',
    about:
      "High Seas' Exodus Encounter: Clockwork Exodus in what used to be Ver Lor Reg, summoned by a party's ritual at a shrine with the Keys (altar, rite, robe and dagger), the Exodus Dungeon's war, supply caches and Nexus puzzle, and his artifacts.",
  },
);
