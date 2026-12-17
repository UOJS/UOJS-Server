import {
  item,
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import {
  ACTIVATE_WINDOW,
  ACTIVATORS,
  ACTIVATOR_CLILOC,
  BATTLE_TICK,
  BANANA_DROP,
  CHAMBERS,
  CHAMBER_HUE,
  CHAMBER_PIECES,
  CHAMBER_RESET,
  EMPTY_RESET,
  EODONIAN_TRIBES,
  FLAGS,
  FLAG_DEFENDERS,
  FLAG_DEFENDER_KINDS,
  FLAG_HOME,
  FLAG_RANGE,
  FLAG_REST,
  FLAG_WATCH,
  FRONT_POINTS,
  FRONT_RANGE,
  GENERATOR,
  HILL,
  HILL_CHANCE,
  HILL_KINDS,
  IDOLS,
  IDOL_REACH,
  IGNIS_EVERY,
  IGNIS_MOST,
  IGNIS_RANGE,
  INFANTRY,
  LANTERN_POSTS,
  LOS_BLOCKERS,
  MAX_WAVES,
  MIN_CREDIT,
  MORPH,
  MYRMIDEX_KINDS,
  OBJECTIVE,
  PEOPLE,
  PIT_DROP,
  PITS,
  PLEDGE_HOURS,
  QUEEN_AT,
  QUEEN_RESPAWN,
  QUESTS,
  SIDES,
  SIDE_CLILOC,
  SPAWN_ZONE,
  STASIS_STATICS,
  TER_MUR,
  TRIBESMAN_KINDS,
  VILLAGES,
  WAVE_KINDS,
  WAVE_SECONDS,
  WAVE_SIZE,
  WAYS,
  WAY_REFUSED,
  ZAP,
  ZAP_CHANCE,
  ZIPACTRIOTL_AT,
  ZIP_IDOL,
  ZIP_IDOL_TO,
  atWar,
  inPits,
  sameLeg,
  tiles,
  wayFor,
  within,
  type Rect,
  type Side,
  type Way,
} from './_data.ts';
import { inEodon } from '../valley-of-eodon/_data.ts';
import type { MlQuests } from '../../quests/_ml-quests.ts';
import { confirmDialog, previews, windowKind } from '../../_ui/index.ts';

const ALLEGIANCE_WINDOW = windowKind(0x7f43, import.meta.url, 'a change of allegiance');
const SIDE_NAMES: Readonly<Record<Side, string>> = { myrmidex: 'Myrmidex', eodonians: 'Eodonians' };

/** Asked at the other side's idol, two hours after the last pledge: Yes pledges to it. */
const allegianceSheet = (from: Side, to: Side) =>
  confirmDialog({
    title: 'Allegiance',
    text: `Your current allegiance is with the ${SIDE_NAMES[from]}.  Select yes to pledge your allegiance to the ${SIDE_NAMES[to]}.`,
    kind: ALLEGIANCE_WINDOW,
    yes: 'Yes',
    no: 'No',
  });

previews(
  'myrmidex allegiance',
  {
    'to the Myrmidex': () => allegianceSheet('eodonians', 'myrmidex'),
    'to the Eodonians': () => allegianceSheet('myrmidex', 'eodonians'),
  },
  {
    description:
      "The Myrmidex Threat's allegiance idol of the other side, from Time of Legends: a change of allegiance asked first.",
    file: import.meta.url,
  },
);

/**
 * The Myrmidex Threat, from Time of Legends' Publish 93 (worldwide 31 May
 * 2016): "Players can choose to align with the Eodonians or the Myrmidex by
 * visiting the Allegiance Idols in Sir Geoffrey's Camp or The Barrab
 * Village", and "The Myrmidex Pits are a competitive spawner, defeat your
 * enemies to push the opposing team's front line back!" What this system
 * does (its numbers in _data.ts):
 *
 * - **The allegiance.** Double-clicking an idol from three tiles pledges its
 *   side, the Eodonians (the tribes and the Britannians) or the Myrmidex
 *   (1156636); "Allegiance can be changed once every two hours", asked again
 *   in a window, never in the pits (1156632). It is saved with the
 *   character. The Myrmidex are of the Myrmidex's side and the Barrab, who
 *   worship them; the other tribes and the Britannian infantry are the
 *   Eodonians'. A pet is of its master's side.
 * - **Who fights whom.** The two sides are at war, and only with each other.
 *   The myrmidex leave those of their side alone (save one who attacks them);
 *   a tribesman goes for anyone of the other side in sight, ten tiles off,
 *   creature or player, and the myrmidex for the tribes and the Britannians
 *   as for players. Inside the pits the tribesmen and the infantry may be
 *   attacked by anyone without it being a crime.
 * - **The pits.** While a player (not staff) is in the pits, each side sends
 *   a wave of fifteen from its end every three minutes, at most two of a
 *   side at once: the Myrmidex drones first, then warriors and Barrab
 *   warriors; the Eodonians' Britannian infantry first, then infantry and
 *   tribe warriors of the five other tribes. Each walks its lane across the
 *   field toward the other side's banner, fighting what it meets. A wave
 *   wholly fallen moves the front (1156602 to 1156605). A side's wave
 *   reaching the other's banner with none of the other's there wins
 *   (1156630, 1156631): that wave goes, and those of the side in the pits
 *   with more than twenty-five points may take its quests. A kill of one of
 *   the other side, by one who did it harm, is a point, four at the front
 *   (an enemy of the fallen within twelve tiles on the same leg: 1156598 to
 *   1156601); points are lost on leaving the pits. A banner double-clicked
 *   says how each wave stands (1156606, 1156607); an enemy wave near it
 *   brings five defenders about it, once in ten minutes. Empty of players
 *   for half an hour, the field is cleared. The fallen of the field leave no
 *   loot, and no body unless a player or a player's pet killed them; a drone
 *   there carries one to five eggsacs a quarter of the time, a warrior as
 *   many moonstone crystal shards ("The shards drop from slain Myrmidex
 *   Warriors in the Pits").
 * - **The ways in.** The Barrab village's lift is for the Myrmidex's, the
 *   excavation west of Sir Geoffrey's camp for the Eodonians' (1156838,
 *   1156839); the Queen's lair north of the pits for one on Insecticide and
 *   Regicide (1156840); the Idol of Zipactriotl in the Great Pyramid for one
 *   on Destruction of Zipactriotl (1156841).
 * - **The Myrmidex Queen** stands in her lair and cannot move; she is back
 *   ten minutes after she falls.
 * - **The Kotl antechamber.** Eight stasis chambers ring it, each with two
 *   activators that two different hands must light within a second of each
 *   other ("at least two people are needed"). All eight lit, the chamber
 *   wakes and Zipactriotl with it; each chamber's generator may then be
 *   struck down (4,600 hit points; one blow in thirty zaps its striker for
 *   50 to 100 energy, 1156855), and each standing brings an Ignis Fatalis
 *   two tiles off every thirty seconds a player is near, seven in all while
 *   the chamber is awake (one slain is not replaced), who fall with it. Half an hour after Zipactriotl falls the chambers go dark.
 * - **The villages.** In the villages of the five other tribes, each step a
 *   player takes one time in two hundred raises a myrmidex hill within five
 *   tiles, up to so many in a village; each brings six to nine myrmidex
 *   upon whoever comes within seven tiles, three times, two to five minutes
 *   apart, and goes once they have all fallen. Only players rouse them
 *   ("Myrmidex ambushes no longer spawn from Eodon tamable pets").
 * - **Perfect bananas.** A silverback gorilla of the Great Ape's lair, and
 *   from Publish 93 of the Dragon Turtle's spawn, carries one to five a
 *   quarter of the time.
 *
 * Laid as the scripts are read where Ter Mur is open and the era has come
 * (staff "[myrmidex place" or "remove"): the idols, banners, ways, the
 * chambers, the Queen's and the quest givers' spawners. "[myrmidex" says how
 * it stands; "battle on|off", "wave <side>", "wake", "dark", "pledge <side>"
 * are for staff.
 *
 * Offered as "myrmidex-threat". Told: `myrmidex-threat.pledged`,
 * `myrmidex-threat.wave`, `myrmidex-threat.front`, `myrmidex-threat.victory`,
 * `myrmidex-threat.awake`, `myrmidex-threat.dark`, `myrmidex-threat.hill`,
 * `myrmidex-threat.placed`.
 *
 * Fixed from the reference server: who is at war is asked both ways alike
 * (it took the unpledged for the Myrmidex's enemies one way round); a wave's
 * place is the first free of the two (it overwrote a wave still out); the
 * lanes are walked a tile or two aside as it meant them to be; the generators
 * spawn at their own height; a myrmidex hill goes once its myrmidex are all
 * fallen (it stayed until the next restart).
 */

export interface Pledge {
  side: Side;
  /** When it was made, in milliseconds since the epoch. */
  at: number;
  /** Victorious in the pits with credit enough: the side's quests may be taken. */
  mayQuest: boolean;
}

export interface MyrmidexThreat {
  /** The side someone is of: a player's pledge, a creature's kind or tribe, a pet's master's. */
  sideOf(who: Being): Side | undefined;
  /** Whether two are of sides at war with each other. */
  enemies(a: Being, b: Being): boolean;
  /** A player's pledge, if they have made one. */
  pledgeOf(who: Being): Pledge | undefined;
  /** Pledges someone to a side as an idol does, checks and all: what came of it. */
  pledge(
    who: Being,
    side: Side,
    force?: boolean,
  ): 'pledged' | 'already' | 'too soon' | 'in the pits';
  /** Whether someone may take a side's quests: pledged to it and victorious in the pits. */
  mayQuest(who: Being, side: Side): boolean;
  /** Sets whether someone may take their side's quests (staff, the tests). */
  setMayQuest(who: Being, may: boolean): boolean;
  useIdol(idol: Thing, by: Being): void;
  useFlag(flag: Thing, by: Being): void;
  stepWay(way: Thing, who: Being): void;
  useActivator(activator: Thing, by: Being): void;
  useZipIdol(idol: Thing, by: Being): void;
  /** One of the battle's creatures has fallen (its own script asks): its body and loot as the pits have them, and what it carries. */
  fallen(self: Being, killer: Being | undefined, corpse: Thing | undefined): void;
  /** Where one of the waves walks next (game/creatures/creatures.ts asks of what this steers). */
  steer(self: Creature): number | undefined;
  /** The damageable generators' owner. */
  struck(thing: Thing, by: Being | undefined, amount: number): number;
  destroyed(thing: Thing, by: Being | undefined): void;
  /** Lays what the threat has in the world: how many things were laid. */
  place(): number;
  /** Takes it all away: how many things. */
  remove(): number;
  /** Turns the battle on or off; off, the field is cleared. */
  setBattle(on: boolean): boolean;
  /** Sends a side's wave now, if it has room for one: how many came. */
  sendWave(side: Side): number;
  /** Wakes the chambers and Zipactriotl now, as if all eight were lit. */
  wake(): boolean;
  /** Puts the chambers out again. */
  darken(): void;
  /** Someone's points in the pits now. */
  creditOf(who: Being): number;
  status(): MyrmidexStatus;
}

export interface MyrmidexStatus {
  era: boolean;
  placed: boolean;
  pledged: Record<Side, number>;
  battle: {
    active: boolean;
    players: number;
    waves: Record<Side, { slot: number; alive: number; of: number }[]>;
    credit: { serial: number; name: string; side: Side | null; points: number }[];
    victories: Record<Side, number>;
    emptyFor: number | null;
    flagsRestFor: Record<Side, number>;
  };
  chambers: {
    lit: number;
    of: number;
    awake: boolean;
    zipactriotl: number | null;
    generators: { standing: number; ignis: number };
    darkIn: number | null;
  };
  queen: { alive: boolean; hits: number | null };
  hills: { village: string; standing: number; most: number }[];
}

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));
const oneOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const HOUR = 3600 * 1000;
/** The client's directions, by the way from one spot to another. */
const directionTo = (dx: number, dy: number): number => {
  const sx = Math.sign(dx),
    sy = Math.sign(dy);
  if (sx === 0 && sy < 0) return 0;
  if (sx > 0 && sy < 0) return 1;
  if (sx > 0 && sy === 0) return 2;
  if (sx > 0 && sy > 0) return 3;
  if (sx === 0 && sy > 0) return 4;
  if (sx < 0 && sy > 0) return 5;
  if (sx < 0 && sy === 0) return 6;
  return 7;
};

/** What the threat lays, kept by serial. */
interface Laid {
  things: number[];
  spawners: number[];
  /** Each chamber's activators, generator and pieces. */
  chambers: { activators: [number, number]; generator: number; top: number; pieces: number[] }[];
  /** The stasis statics about ground zero. */
  statics: number[];
  flags: Record<Side, number[]>;
}

interface Wave {
  slot: number;
  creatures: Set<number>;
  size: number;
}

const service = (who: Being | Thing) => who.engine.service<MyrmidexThreat>('myrmidex-threat');

// ---- its things ---------------------------------------------------------------------------------

const things = [
  item('allegiance idol', {
    graphic: IDOLS.eodonians.graphic,
    alsoGraphics: [IDOLS.myrmidex.graphic],
    since: 'tol',
    reach: IDOL_REACH,
    // Both idols are named for the two sides together: "Myrmidex vs Eodonian Allegiance Idol".
    onLook: () => ({
      cliloc: 1156640, // ~1_TEAMS~ Allegiance Idol
      args: '#1156638', // Myrmidex vs Eodonian
    }),
    tooltip: () => [{ cliloc: 1156639 }], // Double click to declare or check allegiance
    onUse: (idol, by) => service(by)?.useIdol(idol, by),
  }),
  item('myrmidex battle flag', {
    graphic: FLAGS.eodonians.graphics[0]!,
    alsoGraphics: FLAGS.myrmidex.graphics,
    since: 'tol',
    reach: 3,
    onUse: (flag, by) => service(by)?.useFlag(flag, by),
  }),
  item('myrmidex way', {
    name: 'a teleporter',
    graphic: 0x1bc3,
    since: 'tol',
    onStep: (way, who) => service(who)?.stepWay(way, who),
  }),
  item('idol of zipactriotl', {
    graphic: ZIP_IDOL.graphic,
    since: 'tol',
    onLook: () => ({ cliloc: 1156823 }), // Idol of Zipactriotl
    onUse: (idol, by) => service(by)?.useZipIdol(idol, by),
  }),
  item('stasis chamber switch', {
    graphic: ACTIVATORS[0]![0],
    alsoGraphics: [ACTIVATORS[1]![0]],
    since: 'tol',
    onLook: () => ({ cliloc: ACTIVATOR_CLILOC }), // Stasis Chamber Activator
    onUse: (activator, by) => service(by)?.useActivator(activator, by),
  }),
  item('moonstone power generator', {
    graphic: GENERATOR.graphic,
    alsoGraphics: [GENERATOR.half, GENERATOR.low],
    since: 'tol',
    onLook: () => ({ cliloc: GENERATOR.cliloc }), // Moonstone Power Generator
  }),
  // A hill and its myrmidex are of the moment: it is never saved, so none is left standing by a restart.
  item('myrmidex hill', {
    graphic: HILL.graphic,
    since: 'tol',
    passing: true,
  }),
];

// ---- the system ---------------------------------------------------------------------------------

const threat = system(
  'myrmidex-threat',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    after,
    every,
    onArrive,
    onDeath,
    onHurt,
    forbid,
    region,
    command,
  }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const terMurOpen = (): boolean => engine.maps().some((map) => map.id === TER_MUR && map.open);
    const ready = (): boolean => tol() && terMurOpen();
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const tribes = () => use<{ tribeOf(who: Being): string | undefined }>('eodon-tribes');
    const laid = (): Laid | undefined => store.get<Laid>('laid');
    const now = (): number => engine.now();

    // ---- sides -------------------------------------------------------------------------------

    function pledgeOf(who: Being): Pledge | undefined {
      const kept = who.saved['myrmidexAllegiance'] as Pledge | undefined;
      return kept && (kept.side === 'myrmidex' || kept.side === 'eodonians') ? kept : undefined;
    }

    function sideOf(who: Being): Side | undefined {
      if (who.isPlayer) return pledgeOf(who)?.side;
      // A pet, or something summoned, is of its master's side.
      const master = who.master;
      if (master) return master.isPlayer ? pledgeOf(master)?.side : sideOf(master);
      if (MYRMIDEX_KINDS.has(who.kind)) return 'myrmidex';
      if (who.kind === INFANTRY) return 'eodonians';
      if (TRIBESMAN_KINDS.has(who.kind)) {
        const tribe = tribes()?.tribeOf(who) ?? (who.data['tribe'] as string | undefined);
        if (!tribe) return undefined;
        return tribe === 'Barrab' ? 'myrmidex' : 'eodonians';
      }
      return undefined;
    }

    const enemies = (a: Being, b: Being): boolean => tol() && atWar(sideOf(a), sideOf(b));

    function pledge(
      who: Being,
      side: Side,
      force = false,
    ): 'pledged' | 'already' | 'too soon' | 'in the pits' {
      const kept = pledgeOf(who);
      if (kept?.side === side) return 'already';
      if (!force && kept && kept.at + PLEDGE_HOURS * HOUR > Date.now()) return 'too soon';
      if (!force && kept && inPits(who)) return 'in the pits';
      who.save('myrmidexAllegiance', { side, at: Date.now(), mayQuest: false } satisfies Pledge);
      credit.delete(who.serial);
      // You have declared allegiance to the ~1_SIDE~!  You may only change your allegiance once every 2 hours.
      who.tellCliloc(1156636, undefined, { args: `#${SIDE_CLILOC[side]}` });
      engine.announce('myrmidex-threat.pledged', { ...engine.describe(who), side });
      return 'pledged';
    }

    const mayQuest = (who: Being, side: Side): boolean => {
      const kept = pledgeOf(who);
      return kept?.side === side && kept.mayQuest;
    };
    function setMayQuest(who: Being, may: boolean): boolean {
      const kept = pledgeOf(who);
      if (!kept) return false;
      who.save('myrmidexAllegiance', { ...kept, mayQuest: may });
      return true;
    }

    function useIdol(idol: Thing, by: Being): void {
      if (!by.isPlayer || by.dead || !tol()) return;
      const at = idol.spot;
      if (!at || by.map !== idol.map || by.distanceTo(at) > IDOL_REACH)
        return by.tellCliloc(1149687); // You are too far away.
      const side = (idol.data['side'] as Side | undefined) ?? 'eodonians';
      const kept = pledgeOf(by);
      if (!kept) return void pledge(by, side);
      if (kept.side === side)
        // You have already declared allegiance to the ~1_SIDE~!  You may only change your allegiance once every 2 hours.
        return by.tellCliloc(1156637, undefined, { args: `#${SIDE_CLILOC[kept.side]}` });
      if (kept.at + PLEDGE_HOURS * HOUR > Date.now()) return by.tellCliloc(1156633); // You cannot declare allegiance to that side.
      allegianceSheet(kept.side, side).showThen(by, (answer) => {
        if (answer?.pressed !== true || by.gone) return;
        if (inPits(by)) return by.tellCliloc(1156632); // You cannot switch allegiance in the midst of the battle field!
        pledge(by, side);
      });
    }

    // The myrmidex leave those of their own side alone, unless attacked by them (game/creatures/creatures.ts asks before going for anyone).
    forbid('harm', (by, target) => {
      if (!tol() || by.isPlayer || by.master || !MYRMIDEX_KINDS.has(by.kind)) return undefined;
      if (sideOf(target) !== 'myrmidex' || !(target.isPlayer || target.master)) return undefined;
      if (by.quarrels.aggressors.has(target.serial)) return undefined;
      const master = target.master;
      if (master && by.quarrels.aggressors.has(master.serial)) return undefined;
      return true;
    });

    /** Whether a creature of the threat should look for a foe of its own: not one with a master, not one fighting. */
    const looksForFoes = (one: Creature): boolean =>
      !one.dead &&
      !one.gone &&
      one.master === undefined &&
      !one.summoned &&
      (!one.target || one.target.dead) &&
      (MYRMIDEX_KINDS.has(one.kind) || TRIBESMAN_KINDS.has(one.kind) || one.kind === INFANTRY);

    /** The nearest of the other side in sight, ten tiles off: creatures, players and their pets (not staff, nor the hidden). */
    function foeFor(self: Creature, range = 10): Being | undefined {
      const side = sideOf(self);
      if (!side) return undefined;
      let best: Being | undefined;
      let distance = Infinity;
      for (const other of engine.beingsNear(self, range)) {
        if (other.is(self) || other.dead || other.hidden || other.staffRank > 0) continue;
        if (!atWar(side, sideOf(other))) continue;
        // The myrmidex go for players by their own nature already: what is left is creatures.
        const d = tiles(self, other);
        if (d >= distance || !self.lineTo(other)) continue;
        if (engine.forbidden('harm', self, other) !== undefined) continue;
        best = other;
        distance = d;
      }
      return best;
    }

    // Every two seconds, each of the threat's creatures near a player and at rest goes for the nearest foe of the other side it sees.
    every(2, () => {
      if (!tol()) return;
      const seen = new Set<number>();
      for (const player of shard.players()) {
        if (player.map !== TER_MUR || !inEodon(player)) continue;
        for (const near of engine.beingsNear(player, 24)) {
          if (near.isPlayer || seen.has(near.serial)) continue;
          seen.add(near.serial);
          const one = near as Creature;
          if (!looksForFoes(one) || one.data['steeredBy'] === 'myrmidex-threat') continue;
          const foe = foeFor(one);
          if (foe) {
            one.setWarMode(true, false);
            one.attack(foe);
          }
        }
      }
    });

    // ---- the pits: their region, credit and waves ---------------------------------------------

    /** Each player's points in the pits, by serial: kept in the store, so that they go on through a restart. */
    const credit = {
      all: (): Record<string, number> => store.get<Record<string, number>>('credit') ?? {},
      get(serial: number): number | undefined {
        return this.all()[String(serial)];
      },
      has(serial: number): boolean {
        return this.get(serial) !== undefined;
      },
      set(serial: number, points: number): void {
        store.set('credit', { ...this.all(), [String(serial)]: points });
      },
      delete(serial: number): void {
        if (!this.has(serial)) return;
        const rest = { ...this.all() };
        delete rest[String(serial)];
        store.set('credit', rest);
      },
      clear(): void {
        store.delete('credit');
      },
      entries: (): [number, number][] =>
        Object.entries(credit.all()).map(([serial, points]) => [Number(serial), points]),
    };
    const waves: Record<Side, Wave[]> = { myrmidex: [], eodonians: [] };
    const waveOf = new Map<number, { side: Side; slot: number }>();
    const lastWave: Record<Side, number> = { myrmidex: -Infinity, eodonians: -Infinity };
    const flagRest: Record<Side, number> = { myrmidex: 0, eodonians: 0 };
    const victories: Record<Side, number> = { myrmidex: 0, eodonians: 0 };
    let emptySince: number | undefined;
    /** Who harmed each of the field's fallen, by its serial: the players with a right to its credit. */
    const harmedBy = new Map<number, Set<number>>();
    const battleOn = (): boolean => store.get<boolean>('battle') !== false;

    // Points are lost on leaving the pits, however one leaves.
    region('the Myrmidex Pits', [PITS], {
      map: TER_MUR,
      onLeave: (who) => void credit.delete(who.serial),
    });
    onArrive((who) => {
      if (who.isPlayer && credit.has(who.serial) && !inPits(who)) credit.delete(who.serial);
    });

    const playersInPits = (staffToo = false): Being[] =>
      shard
        .players()
        .filter((who) => inPits(who) && !who.gone && (staffToo || who.staffRank === 0));
    const tellPits = (cliloc: number): void => {
      for (const who of playersInPits(true)) who.tellCliloc(cliloc);
    };

    const aliveIn = (wave: Wave): Creature[] =>
      [...wave.creatures]
        .map((serial) => shard.being(serial) as Creature | undefined)
        .filter((one): one is Creature => one !== undefined && !one.dead && !one.gone);

    /** A creature of a side's wave, at a spot: its kind by the wave's make, a tribe warrior of the right tribe. Of the battle of the moment, it is not saved: a restart ends the waves. */
    function makeFighter(side: Side, kindName: string, at: Required<Spot>): Creature | undefined {
      const barrab = kindName === 'barrab tribe warrior';
      const kind = barrab ? 'tribe warrior' : kindName;
      const made = shard.spawn(kind, at, { passing: true });
      if (!made) return undefined;
      if (kind === 'tribe warrior') {
        made.data['spawnArgs'] = [barrab ? 'Barrab' : oneOf(EODONIAN_TRIBES)];
        made.order('spawn args');
      }
      // In the pits the tribesmen and infantry may be attacked by anyone.
      made.data['notoriety'] = 3;
      made.data['battle'] = side;
      return made;
    }

    /** A spot in a rectangle where something may stand, if one is found in twenty tries. */
    function spotIn(rect: Rect): Required<Spot> | undefined {
      for (let i = 0; i < 20; i++) {
        const x = rect[0] + random(0, rect[2] - 1),
          y = rect[1] + random(0, rect[3] - 1);
        const z = engine.standableZ({ map: TER_MUR, x, y });
        if (z !== undefined) return { map: TER_MUR, x, y, z };
      }
      return undefined;
    }

    /** Sets one of a wave walking its lane: false, and it is gone, if it stands nowhere it may walk from. */
    function setWalking(one: Creature, side: Side): boolean {
      const way = wayFor(one, side);
      if (!way) {
        one.remove();
        return false;
      }
      one.data['way'] = way.points;
      one.data['wayAt'] = way.from;
      one.data['steeredBy'] = 'myrmidex-threat';
      const point = way.points[way.from]!;
      one.setHome({ map: TER_MUR, x: point.x, y: point.y, z: one.z }, 10);
      return true;
    }

    function sendWave(side: Side): number {
      const taken = new Set(waves[side].map((wave) => wave.slot));
      const slot = [...Array(MAX_WAVES).keys()].find((one) => !taken.has(one));
      if (slot === undefined) return 0;
      const wave: Wave = { slot, creatures: new Set(), size: 0 };
      const kinds = WAVE_KINDS[side][slot] ?? WAVE_KINDS[side][0]!;
      for (let i = 0; i < WAVE_SIZE; i++) {
        const at = spotIn(SPAWN_ZONE[side]);
        if (!at) continue;
        const one = makeFighter(side, oneOf(kinds), at);
        if (!one || !setWalking(one, side)) continue;
        // The fallen of a wave leave no loot (fallen, below).
        one.data['wave'] = slot;
        wave.creatures.add(one.serial);
        waveOf.set(one.serial, { side, slot });
      }
      wave.size = wave.creatures.size;
      lastWave[side] = now();
      if (wave.size === 0) return 0;
      waves[side].push(wave);
      engine.announce('myrmidex-threat.wave', { side, slot, size: wave.size });
      return wave.size;
    }

    /** Takes a whole wave off the field, its creatures with it. */
    function clearWave(side: Side, wave: Wave): void {
      for (const one of aliveIn(wave)) one.remove();
      for (const serial of wave.creatures) waveOf.delete(serial);
      waves[side] = waves[side].filter((one) => one !== wave);
    }

    /** Clears the field: every creature of it with no master goes. */
    function clearField(): void {
      for (const side of SIDES) for (const wave of [...waves[side]]) clearWave(side, wave);
      for (const one of engine.creatures())
        if (
          inPits(one) &&
          !one.dead &&
          one.master === undefined &&
          !one.summoned &&
          (MYRMIDEX_KINDS.has(one.kind) || TRIBESMAN_KINDS.has(one.kind) || one.kind === INFANTRY)
        )
          one.remove();
      credit.clear();
      harmedBy.clear();
    }

    function setBattle(on: boolean): boolean {
      store.set('battle', on);
      if (!on) clearField();
      return on;
    }

    /** A side's wave wholly fallen: the front moves. */
    function checkWaves(): void {
      for (const side of SIDES)
        for (const wave of [...waves[side]]) {
          if (aliveIn(wave).length > 0) continue;
          for (const serial of wave.creatures) waveOf.delete(serial);
          waves[side] = waves[side].filter((one) => one !== wave);
          // The Eodonians have secured new ground, the front line has moved up! (the Myrmidex's wave fallen); and the other way.
          tellPits(
            side === 'myrmidex'
              ? wave.slot === 0
                ? 1156604
                : 1156605
              : wave.slot === 0
                ? 1156602
                : 1156603,
          );
          engine.announce('myrmidex-threat.front', { fallen: side, slot: wave.slot });
        }
    }

    /** A side's wave at the other's banner, with none of the other side's there: the side has won. */
    function checkVictory(): void {
      for (const side of SIDES) {
        const other: Side = side === 'myrmidex' ? 'eodonians' : 'myrmidex';
        const goal = OBJECTIVE[side];
        const opposed = waves[other].some((wave) => aliveIn(wave).some((one) => within(goal, one)));
        if (opposed) continue;
        const breaching = waves[side].filter((wave) =>
          aliveIn(wave).some((one) => within(goal, one)),
        );
        if (breaching.length === 0) continue;
        for (const wave of breaching) clearWave(side, wave);
        victories[side]++;
        // The Myrmidex are victorious!  ...  / The Eodonians are victorious!  ...
        tellPits(side === 'myrmidex' ? 1156630 : 1156631);
        const winners: number[] = [];
        for (const who of playersInPits(true)) {
          if (pledgeOf(who)?.side !== side || (credit.get(who.serial) ?? 0) <= MIN_CREDIT) continue;
          setMayQuest(who, true);
          credit.delete(who.serial);
          winners.push(who.serial);
        }
        engine.announce('myrmidex-threat.victory', { side, winners });
        return;
      }
    }

    every(BATTLE_TICK, () => {
      if (!ready() || !battleOn()) return;
      if (playersInPits().length > 0) {
        emptySince = undefined;
        for (const side of SIDES)
          if (now() - lastWave[side] >= WAVE_SECONDS && waves[side].length < MAX_WAVES)
            sendWave(side);
      } else if (emptySince === undefined) emptySince = now();
      else if (now() - emptySince >= EMPTY_RESET) {
        emptySince = undefined;
        clearField();
      }
      checkVictory();
      checkWaves();
      checkFlags();
    });

    /** Each of a wave's steps: to its next point while it has no foe, a fight with the nearest foe it sees. */
    function steer(self: Creature): number | undefined {
      const way = self.data['way'] as { x: number; y: number }[] | undefined;
      const side = self.data['battle'] as Side | undefined;
      if (!way || !side || self.master) {
        delete self.data['steeredBy'];
        return undefined;
      }
      if (self.target && !self.target.dead) return undefined;
      const foe = foeFor(self);
      if (foe) {
        self.setWarMode(true, false);
        self.attack(foe);
        return undefined;
      }
      let at = Number(self.data['wayAt'] ?? 0);
      // Close enough to its point: on to the next. At its last it stays, at the banner.
      while (at < way.length && tiles(self, way[at]!) <= 1) at++;
      self.data['wayAt'] = at;
      // At its way's end it keeps there.
      if (at >= way.length) {
        const last = way[way.length - 1]!;
        if (tiles(self.home, last) > 0)
          self.setHome({ map: TER_MUR, x: last.x, y: last.y, z: self.z }, 4);
        return undefined;
      }
      const point = way[at]!;
      self.setHome({ map: TER_MUR, x: point.x, y: point.y, z: self.z }, 10);
      const facing = directionTo(point.x - self.x, point.y - self.y);
      for (const turn of [facing, (facing + 1) & 7, (facing + 7) & 7])
        if (self.step(turn, false)) return 300;
      self.face(facing);
      return 600;
    }

    // Who harms one of the field's creatures (or a player's pet does) has a right to its credit; the blow that kills
    // is not told as harm, so its striker is given it at the death.
    function harmedOne(who: Being, by: Being | undefined): void {
      if (!by || who.isPlayer || !inPits(who)) return;
      const player = by.isPlayer ? by : by.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      let set = harmedBy.get(who.serial);
      if (!set) harmedBy.set(who.serial, (set = new Set()));
      set.add(player.serial);
    }
    onHurt(harmedOne);

    /** Whether a fallen one of the field was at the front: an enemy of it other than its killer within twelve tiles, on the same leg. */
    const atFront = (fallen: Being, killer: Being): boolean =>
      engine
        .beingsNear(fallen, FRONT_RANGE)
        .some(
          (other) =>
            !other.is(killer) &&
            !other.is(fallen) &&
            !other.dead &&
            sameLeg(fallen, other) &&
            atWar(sideOf(fallen), sideOf(other)),
        );

    onDeath((victim, killer) => {
      if (victim.isPlayer || !tol()) return;
      harmedOne(victim, killer);
      const rights = harmedBy.get(victim.serial);
      harmedBy.delete(victim.serial);
      // The field's credit, while the battle is on, for a creature of no master.
      if (inPits(victim) && battleOn() && victim.master === undefined && rights) {
        const side = sideOf(victim);
        for (const serial of rights) {
          const player = shard.being(serial);
          if (!player || !player.isPlayer || !enemies(player, victim) || !inPits(player)) continue;
          const front = atFront(victim, player);
          const points = front ? FRONT_POINTS : 1;
          credit.set(player.serial, (credit.get(player.serial) ?? 0) + points);
          if (side === 'myrmidex')
            // You assist the Eodonians in pushing back the Myrmidex! / You kill one of the Myrmidex away from the front ranks and gain little recognition.
            player.tellCliloc(front ? 1156599 : 1156600);
          // You assist the Myrmidex in pushing back the Eodonians! / You kill one of the Eodonians away from the front ranks and gain little recognition.
          else player.tellCliloc(front ? 1156598 : 1156601);
        }
      }
      waveOf.delete(victim.serial);
    });

    function fallen(self: Being, killer: Being | undefined, corpse: Thing | undefined): void {
      if (!tol() || !corpse || !inPits(self)) return;
      // A wave's fallen leave no loot.
      if (self.data['battle'] !== undefined) for (const thing of corpse.contents()) thing.remove();
      // In the pits a drone carries eggsacs, and a warrior moonstone crystal shards, a quarter of the time.
      if (Math.random() < PIT_DROP.chance) {
        if (self.kind === 'myrmidexdrone')
          corpse.add('myrmidex eggsac', random(PIT_DROP.amount[0], PIT_DROP.amount[1]));
        if (self.kind === 'myrmidexwarrior')
          corpse.add('moonstone crystal shard', random(PIT_DROP.amount[0], PIT_DROP.amount[1]));
      }
      // No body is left of one no player (nor a player's pet) killed.
      const byPlayer =
        killer !== undefined && (killer.isPlayer || killer.master?.isPlayer === true);
      if (!byPlayer)
        after(0, () => {
          if (corpse.exists) corpse.remove();
        });
    }

    // The Kurak's ambusher's essence (game/features/valley-of-eodon/eodonian-potions.ts) asks who is an enemy in the pits; the harm itself is told here.

    // ---- the banners ---------------------------------------------------------------------------

    function useFlag(flag: Thing, by: Being): void {
      if (!by.isPlayer || !tol()) return;
      const at = flag.spot;
      if (!at || by.map !== flag.map || by.distanceTo(at) > 3) return by.tellCliloc(500618); // That is too far away!
      let delay = 0;
      for (const side of SIDES)
        for (const wave of [...waves[side]].sort((a, b) => a.slot - b.slot)) {
          const lost = wave.size - aliveIn(wave).length;
          // Myrmidex have lost ~1_VAL~ of ~2_VAL~ from wave ~3_VAL~ of their front line. (and the Eodonians')
          const cliloc = side === 'myrmidex' ? 1156606 : 1156607;
          const args = `${lost}\t${wave.size}\t${wave.slot + 1}`;
          if (delay === 0) by.tellCliloc(cliloc, undefined, { args });
          else after(delay, () => !by.gone && by.tellCliloc(cliloc, undefined, { args }));
          delay++;
        }
    }

    /** An enemy wave near a banner brings out its defenders, once in ten minutes. */
    function checkFlags(): void {
      for (const side of SIDES) {
        if (now() < flagRest[side]) continue;
        const other: Side = side === 'myrmidex' ? 'eodonians' : 'myrmidex';
        const watch = FLAG_WATCH[side];
        const near = waves[other].some((wave) =>
          aliveIn(wave).some((one) => tiles(one, watch) <= FLAG_RANGE),
        );
        if (!near) continue;
        flagRest[side] = now() + FLAG_REST;
        const flag = FLAGS[side].at;
        const home = FLAG_HOME[side];
        for (let i = 0; i < FLAG_DEFENDERS; i++) {
          const at = spotIn([flag.x - 5, flag.y - 5, 10, 10]);
          if (!at) continue;
          const one = makeFighter(side, oneOf(FLAG_DEFENDER_KINDS[side]), at);
          one?.setHome({ map: TER_MUR, ...home }, 15);
        }
      }
    }

    // ---- the ways in -------------------------------------------------------------------------

    function stepWay(way: Thing, who: Being): void {
      // A ghost goes by them as the living do: one fallen in the pits or the lair walks out.
      if (!tol()) return;
      const kept = way.data['way'] as Way | undefined;
      if (!kept) return;
      // A creature of its own does not use them; a pet goes as its master may.
      const rider = who.isPlayer ? who : who.master;
      if (!rider) return;
      if (!who.isStaff) {
        if (kept.side && sideOf(rider) !== kept.side)
          return rider.tellCliloc(WAY_REFUSED[kept.side]);
        if (kept.quest === 'queen' && quests()?.holds(rider, QUESTS.regicide) !== true)
          return rider.tellCliloc(WAY_REFUSED.queen); // You must be on the "Insecticide & Regicide" quest to enter.
      }
      const from = { map: TER_MUR, x: who.x, y: who.y, z: who.z };
      if (!engine.teleport(who, { map: TER_MUR, ...kept.to })) return;
      if (who.isPlayer)
        use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
    }

    function useZipIdol(_idol: Thing, by: Being): void {
      if (!by.isPlayer || by.dead || !tol()) return;
      if (!by.isStaff && quests()?.holds(by, QUESTS.destruction) !== true)
        // You must be on the "Destruction of Zipactriotl" quest to enter. Visit the Barrabian Tinker in the Barrab village to the Southwest.
        return by.tellCliloc(1156841);
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      engine.sparkle(from, 0x3728, 0x1fe);
      if (!engine.teleport(by, { map: TER_MUR, ...ZIP_IDOL_TO })) return;
      use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(by, from);
      engine.sparkle({ map: TER_MUR, ...ZIP_IDOL_TO }, 0x3728, 0);
    }

    // ---- the Kotl antechamber ------------------------------------------------------------------

    /** Each chamber lit, by its index; each activator's lighter and when. */
    const lighting = new Map<number, { by: number; at: number }>();
    const lit = (): boolean[] => store.get<boolean[]>('lit') ?? CHAMBERS.map(() => false);
    /**
     * Zipactriotl of the chamber, while it lives: saved, it is still awake after a restart. A start
     * kept beside its serial was one from before creatures were saved, when no creature outlived one.
     */
    const zipactriotl = (): Creature | undefined => {
      const one = shard.creature(
        store.get<number>('zipactriotl'),
        'zipactriotl',
        store.get<number>('zipactriotlRun'),
      );
      return one && !one.dead ? one : undefined;
    };
    /** The Ignis Fatalis each generator has brought forth, by the generator's serial. They are not saved. */
    const ignis = new Map<number, Set<number>>();
    /** When the chambers go dark, Zipactriotl fallen: on the game's clock, which runs on over a restart. */
    let darkAt = store.get<number>('darkAt');
    const setDarkAt = (at: number | undefined): void => {
      darkAt = at;
      if (at === undefined) store.delete('darkAt');
      else store.set('darkAt', at);
    };

    function chamberOf(thing: Thing): number | undefined {
      const index = thing.data['chamber'];
      return typeof index === 'number' ? index : undefined;
    }

    function useActivator(activator: Thing, by: Being): void {
      if (!by.isPlayer || by.dead || !tol()) return;
      const index = chamberOf(activator);
      const chamber = index !== undefined ? laid()?.chambers[index] : undefined;
      const at = activator.spot;
      if (index === undefined || !chamber || !at || by.distanceTo(at) > 2) return;
      if (lit()[index] || zipactriotl()) return;
      const which = chamber.activators.indexOf(activator.serial);
      if (which < 0 || lighting.has(activator.serial)) return;
      lighting.set(activator.serial, { by: by.serial, at: now() });
      engine.setGraphic(activator, ACTIVATORS[which]![1]);
      engine.soundAt({ map: TER_MUR, x: at.x, y: at.y, z: at.z ?? 0 }, 0x051);
      const [one, two] = chamber.activators.map((serial) => lighting.get(serial));
      if (one && two && one.by !== two.by) {
        const lights = [...lit()];
        lights[index] = true;
        store.set('lit', lights);
        if (lights.every(Boolean)) wake();
        return;
      }
      // Not both lit by two hands within a second: they go out.
      after(ACTIVATE_WINDOW, () => {
        if (lit()[index]) return;
        for (let i = 0; i < 2; i++) {
          const serial = chamber.activators[i]!;
          lighting.delete(serial);
          const thing = shard.thing(serial);
          if (thing?.exists && thing.graphic !== ACTIVATORS[i]![0]) {
            engine.setGraphic(thing, ACTIVATORS[i]![0]);
            engine.soundAt(
              { map: TER_MUR, x: thing.spot?.x ?? 0, y: thing.spot?.y ?? 0, z: thing.spot?.z ?? 0 },
              0x051,
            );
          }
        }
      });
    }

    /** The stasis statics turn to their other look. */
    function morph(): void {
      for (const serial of laid()?.statics ?? []) {
        const thing = shard.thing(serial);
        const to = thing ? MORPH.get(thing.graphic) : undefined;
        if (thing && to !== undefined) engine.setGraphic(thing, to);
      }
    }

    function wake(): boolean {
      if (!ready() || zipactriotl() || !laid()) return false;
      store.set(
        'lit',
        CHAMBERS.map(() => true),
      );
      const boss = shard.spawn('zipactriotl', { map: TER_MUR, ...ZIPACTRIOTL_AT });
      if (!boss) return false;
      boss.data['quest'] = true;
      store.set('zipactriotl', boss.serial);
      store.delete('zipactriotlRun');
      store.delete('ignisMade');
      morph();
      setDarkAt(undefined);
      engine.announce('myrmidex-threat.awake', { zipactriotl: boss.serial });
      return true;
    }

    function darken(): void {
      const was = store.get<boolean[]>('lit')?.some(Boolean) || zipactriotl() !== undefined;
      const boss = zipactriotl();
      if (boss) boss.remove();
      store.delete('zipactriotl');
      store.set(
        'lit',
        CHAMBERS.map(() => false),
      );
      lighting.clear();
      setDarkAt(undefined);
      const kept = laid();
      if (!kept) return;
      for (const [i, chamber] of kept.chambers.entries()) {
        for (const [j, serial] of chamber.activators.entries()) {
          const thing = shard.thing(serial);
          if (thing?.exists) engine.setGraphic(thing, ACTIVATORS[j]![0]);
        }
        // A generator struck down stands again, whole.
        let generator = shard.thing(chamber.generator);
        if (!generator?.exists) {
          const at = CHAMBERS[i]!;
          generator = layGenerator(i, at);
          if (generator) chamber.generator = generator.serial;
        } else layGeneratorHits(generator);
        const top = shard.thing(chamber.top);
        top?.setHidden(false);
        killIgnis(chamber.generator);
      }
      store.set('laid', kept);
      if (was) {
        morph();
        engine.announce('myrmidex-threat.dark', {});
      }
    }

    function killIgnis(generator: number): void {
      for (const serial of ignis.get(generator) ?? []) {
        const one = shard.being(serial);
        if (one && !one.dead) one.slay();
      }
      ignis.delete(generator);
      const made = { ...ignisMade() };
      if (made[String(generator)] === undefined) return;
      delete made[String(generator)];
      store.set('ignisMade', made);
    }
    /** How many Ignis Fatalis each generator has brought forth since the chamber woke: seven at most, slain or not. Kept, as a restart does not wake it anew. */
    const ignisMade = (): Record<string, number> =>
      store.get<Record<string, number>>('ignisMade') ?? {};

    const damageable = () =>
      use<{
        make(thing: Thing, options: { hits: number; owner: string }): void;
        hitsOf(thing: Thing): { hits: number; hitsMax: number } | undefined;
      }>('damageable');
    function layGeneratorHits(generator: Thing): void {
      damageable()?.make(generator, { hits: GENERATOR.hits, owner: 'myrmidex-threat' });
      engine.setGraphic(generator, GENERATOR.graphic);
    }
    function layGenerator(
      index: number,
      at: { x: number; y: number; z: number },
    ): Thing | undefined {
      const spot = { map: TER_MUR, x: at.x, y: at.y, z: at.z + 5 };
      const generator = shard.create('moonstone power generator', spot);
      if (!generator) return undefined;
      generator.place(spot);
      generator.setFixed(true);
      generator.set('chamber', index);
      layGeneratorHits(generator);
      return generator;
    }

    function struck(thing: Thing, by: Being | undefined, amount: number): number {
      if (!tol()) return 0;
      const hits = damageable()?.hitsOf(thing);
      if (hits) {
        const after = hits.hits - amount;
        if (after <= hits.hitsMax * 0.1) engine.setGraphic(thing, GENERATOR.low);
        else if (after <= hits.hitsMax * 0.5) engine.setGraphic(thing, GENERATOR.half);
      }
      if (by && Math.random() < ZAP_CHANCE) {
        by.tellCliloc(1156855, by, { hue: 0x23 }); // *Arcing energy from the generator zaps you!*
        const combat = use<{
          harm(t: Being, n: number, k: Partial<Record<ResistKind, number>>, f?: Being): void;
        }>('combat');
        const zap = random(ZAP[0], ZAP[1]);
        if (combat) combat.harm(by, zap, { energy: 100 });
        else by.damage(zap);
        by.effect(0x3818, { speed: 1, duration: 11 });
        if (thing.spot)
          engine.soundAt(
            { map: TER_MUR, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 },
            0x1dc,
          );
      }
      return amount;
    }

    function destroyed(thing: Thing): void {
      const index = chamberOf(thing);
      if (thing.spot)
        engine.soundAt(
          { map: TER_MUR, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 },
          0x665,
        );
      killIgnis(thing.serial);
      const chamber = index !== undefined ? laid()?.chambers[index] : undefined;
      if (chamber) shard.thing(chamber.top)?.setHidden(true);
      thing.remove();
    }

    // While Zipactriotl is awake each standing generator brings forth its Ignis Fatalis while a player is near.
    every(IGNIS_EVERY, () => {
      if (!ready() || !zipactriotl()) return;
      for (const chamber of laid()?.chambers ?? []) {
        const generator = shard.thing(chamber.generator);
        if (!generator?.exists || !generator.spot) continue;
        const spot = { map: TER_MUR, ...generator.spot };
        const out = ignis.get(generator.serial) ?? new Set<number>();
        for (const serial of out)
          if (!shard.being(serial) || shard.being(serial)!.dead) out.delete(serial);
        ignis.set(generator.serial, out);
        const count = ignisMade()[String(generator.serial)] ?? 0;
        if (count >= IGNIS_MOST) continue;
        const near = engine
          .beingsNear(spot, IGNIS_RANGE)
          .some((one) => !one.dead && (one.isPlayer || one.master?.isPlayer === true));
        if (!near) continue;
        const x = spot.x + (Math.random() < 0.5 ? 2 : -2),
          y = spot.y + (Math.random() < 0.5 ? 2 : -2);
        const z = engine.standableZ({ map: TER_MUR, x, y }) ?? spot.z ?? 0;
        const made = shard.spawn('ignis fatalis', { map: TER_MUR, x, y, z }, { passing: true });
        if (made) {
          out.add(made.serial);
          store.set('ignisMade', { ...ignisMade(), [String(generator.serial)]: count + 1 });
        }
      }
    });

    // ---- the villages' myrmidex hills -----------------------------------------------------------

    interface Hill {
      village: string;
      rounds: number;
      next: number;
      out: Set<number>;
    }
    const hills = new Map<number, Hill>();
    const villageAt = (at: { x: number; y: number }) =>
      VILLAGES.find((village) => village.rects.some((rect) => within(rect, at)));

    function raiseHill(who: Being, village: (typeof VILLAGES)[number]): void {
      let at: Required<Spot> | undefined;
      for (let i = 0; i < 10 && !at; i++) {
        const x = who.x + random(-5, 5),
          y = who.y + random(-5, 5);
        const z = engine.standableZ({ map: TER_MUR, x, y });
        if (z !== undefined) at = { map: TER_MUR, x, y, z };
      }
      at ??= { map: TER_MUR, x: who.x, y: who.y, z: who.z };
      const hill = shard.create('myrmidex hill', at);
      if (!hill) return;
      hill.place(at);
      hill.setFixed(true);
      hill.set('village', village.tribe);
      hills.set(hill.serial, { village: village.tribe, rounds: 0, next: 0, out: new Set() });
      engine.announce('myrmidex-threat.hill', {
        village: village.tribe,
        x: at.x,
        y: at.y,
        by: who.serial,
      });
      rouseHill(hill, who);
    }

    function rouseHill(hill: Thing, who: Being): void {
      const kept = hills.get(hill.serial);
      const spot = hill.spot;
      if (!kept || !spot || kept.rounds >= HILL.rounds || now() < kept.next) return;
      for (const serial of kept.out)
        if (!shard.being(serial) || shard.being(serial)!.dead) kept.out.delete(serial);
      if (kept.out.size > 0) return;
      kept.rounds++;
      kept.next = now() + random(HILL.rest[0], HILL.rest[1]);
      const count = random(HILL.size[0], HILL.size[1]);
      for (let i = 0; i < count; i++)
        after(0.333 * (i + 1), () => {
          if (!hill.exists) return;
          let at: Required<Spot> = { map: TER_MUR, x: spot.x, y: spot.y, z: spot.z ?? 0 };
          for (let j = 0; j < 25; j++) {
            const x = spot.x + random(-3, 3),
              y = spot.y + random(-3, 3);
            const z = engine.standableZ({ map: TER_MUR, x, y });
            if (z !== undefined) {
              at = { map: TER_MUR, x, y, z };
              break;
            }
          }
          const one = shard.spawn(oneOf(HILL_KINDS), at, { passing: true });
          if (!one) return;
          kept.out.add(one.serial);
          if (!who.dead && !who.gone) one.attack(who);
        });
    }

    onArrive((who) => {
      if (!who.isPlayer || who.dead || who.staffRank > 0 || who.map !== TER_MUR || !ready()) return;
      const village = villageAt(who);
      if (!village) return;
      // A hill near by rouses its myrmidex.
      for (const [serial] of hills) {
        const hill = shard.thing(serial);
        if (hill?.spot && tiles(hill.spot, who) <= HILL.range) rouseHill(hill, who);
      }
      if (village.most === 0) return;
      const standing = [...hills.values()].filter((one) => one.village === village.tribe).length;
      if (standing >= village.most || Math.random() >= HILL_CHANCE) return;
      raiseHill(who, village);
    });

    // A hill whose myrmidex have all fallen, its rounds done, goes.
    every(30, () => {
      for (const [serial, kept] of hills) {
        const hill = shard.thing(serial);
        if (!hill?.exists) {
          hills.delete(serial);
          continue;
        }
        for (const one of kept.out)
          if (!shard.being(one) || shard.being(one)!.dead) kept.out.delete(one);
        if (kept.rounds >= HILL.rounds && kept.out.size === 0) {
          hill.remove();
          hills.delete(serial);
        }
      }
    });

    // ---- deaths elsewhere ------------------------------------------------------------------------

    onDeath((victim) => {
      if (victim.isPlayer || !tol()) return;
      // Zipactriotl of the chamber fallen: half an hour, and it goes dark.
      if (victim.kind === 'zipactriotl' && victim.serial === store.get<number>('zipactriotl'))
        zipactriotlGone();
    });
    /** Zipactriotl of the chamber is no more: half an hour, and it goes dark. */
    function zipactriotlGone(): void {
      store.delete('zipactriotl');
      store.delete('zipactriotlRun');
      setDarkAt(now() + CHAMBER_RESET);
      darkLater();
    }
    function darkLater(): void {
      after(Math.max(0, (darkAt ?? now()) - now()), () => {
        if (darkAt !== undefined && now() >= darkAt - 1 && !zipactriotl()) darken();
      });
    }
    // One taken away without being slain is as one fallen, or the chambers would stay lit with nothing in them.
    every(5, () => {
      if (store.get<number>('zipactriotl') !== undefined && darkAt === undefined && !zipactriotl())
        zipactriotlGone();
    });

    /** Perfect bananas on a silverback gorilla of the Great Ape's lair or of the Dragon Turtle's spawn (asked by its script). */
    function gorillaFallen(self: Being, corpse: Thing | undefined): void {
      if (!corpse || !tol()) return;
      const inLair = engine.inPlace('GreatApeLair', self);
      const ofSpawn =
        typeof self.data['championSpawn'] === 'string' ||
        typeof self.data['championSpawn'] === 'number';
      if ((inLair || ofSpawn) && Math.random() < BANANA_DROP.chance)
        corpse.add('perfect banana', random(BANANA_DROP.amount[0], BANANA_DROP.amount[1]));
    }

    // ---- laying it in the world --------------------------------------------------------------------

    const fixedAt = (
      what: number | string,
      at: { x: number; y: number; z: number },
      map = TER_MUR,
    ): Thing | undefined => {
      const spot = { map, ...at };
      const thing = shard.create(what, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      return thing;
    };

    function place(): number {
      if (!ready() || laid()) return 0;
      const kept: Laid = {
        things: [],
        spawners: [],
        chambers: [],
        statics: [],
        flags: { myrmidex: [], eodonians: [] },
      };
      const keep = (thing: Thing | undefined): Thing | undefined => {
        if (thing) kept.things.push(thing.serial);
        return thing;
      };
      // The idols.
      for (const side of SIDES) {
        const idol = keep(fixedAt('allegiance idol', IDOLS[side].at));
        if (!idol) continue;
        engine.setGraphic(idol, IDOLS[side].graphic);
        if (IDOLS[side].hue) idol.setHue(IDOLS[side].hue);
        idol.set('side', side);
      }
      // The banners and their lantern posts.
      for (const at of LANTERN_POSTS) keep(fixedAt(0xa1f, at));
      for (const side of SIDES)
        FLAGS[side].graphics.forEach((graphic, i) => {
          const at = { ...FLAGS[side].at, x: FLAGS[side].at.x - i };
          const flag = keep(fixedAt('myrmidex battle flag', at));
          if (!flag) return;
          engine.setGraphic(flag, graphic);
          if (FLAGS[side].hue) flag.setHue(FLAGS[side].hue);
          flag.set('side', side);
          kept.flags[side].push(flag.serial);
        });
      // The ways in and out, unseen but by staff.
      for (const way of WAYS) {
        const thing = keep(fixedAt('myrmidex way', way.from));
        if (!thing) continue;
        thing.set('way', way);
        thing.setHidden(true);
      }
      for (const at of LOS_BLOCKERS) keep(fixedAt(0x21a2, at))?.setHidden(true);
      // The Idol of Zipactriotl.
      keep(fixedAt('idol of zipactriotl', ZIP_IDOL.at));
      // The stasis chamber's statics.
      for (const [graphic, x, y, z] of STASIS_STATICS) {
        const thing = fixedAt(graphic, { x, y, z });
        if (thing) kept.statics.push(thing.serial);
      }
      // The eight chambers.
      CHAMBERS.forEach((at, index) => {
        const pieces: number[] = [];
        for (const [graphic, dx, dy, dz, cliloc] of CHAMBER_PIECES) {
          const piece = fixedAt(graphic, { x: at.x + dx, y: at.y + dy, z: at.z + dz });
          if (!piece) continue;
          if (cliloc === undefined) piece.setHue(CHAMBER_HUE);
          else piece.set('nameLine', { cliloc });
          pieces.push(piece.serial);
        }
        const switches = ACTIVATORS.map(([, , dx, dy, dz]) => {
          const one = fixedAt('stasis chamber switch', {
            x: at.x + dx,
            y: at.y + dy,
            z: at.z + dz,
          });
          one?.set('chamber', index);
          return one;
        });
        ACTIVATORS.forEach(
          ([graphic], i) => switches[i] && engine.setGraphic(switches[i]!, graphic),
        );
        const generator = layGenerator(index, at);
        const top = pieces.at(-1);
        if (!generator || top === undefined || !switches[0] || !switches[1]) return;
        kept.chambers.push({
          activators: [switches[0].serial, switches[1].serial],
          generator: generator.serial,
          top,
          pieces,
        });
      });
      // The Queen's spawner, and the givers'.
      kept.spawners.push(
        engine.addSpawner({
          kind: 'myrmidexqueen',
          count: 1,
          map: TER_MUR,
          ...QUEEN_AT,
          range: 0,
          respawnSeconds: QUEEN_RESPAWN,
        }).id,
      );
      for (const person of PEOPLE) {
        if (!engine.maps().some((map) => map.id === person.map && map.open)) continue;
        kept.spawners.push(
          engine.addSpawner({
            ...person,
            kind: person.kind.replaceAll(' ', ''),
            count: 1,
            range: 0,
            respawnSeconds: 300,
          }).id,
        );
      }
      store.set('laid', kept);
      store.delete('removed');
      store.set(
        'lit',
        CHAMBERS.map(() => false),
      );
      const count =
        kept.things.length + kept.statics.length + kept.chambers.length * 3 + kept.spawners.length;
      engine.announce('myrmidex-threat.placed', { placed: count });
      return count;
    }

    function remove(): number {
      const kept = laid();
      if (!kept) return 0;
      clearField();
      const boss = zipactriotl();
      if (boss) boss.remove();
      store.delete('zipactriotl');
      let taken = 0;
      const drop = (serial: number): void => {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      };
      for (const serial of [...kept.things, ...kept.statics]) drop(serial);
      for (const chamber of kept.chambers) {
        for (const serial of [...chamber.activators, chamber.generator, ...chamber.pieces])
          drop(serial);
        killIgnis(chamber.generator);
      }
      for (const id of kept.spawners) if (engine.removeSpawner(id)) taken++;
      for (const [serial] of hills) drop(serial);
      hills.clear();
      store.delete('laid');
      store.set('removed', true);
      store.set(
        'lit',
        CHAMBERS.map(() => false),
      );
      engine.announce('myrmidex-threat.placed', { removed: taken });
      return taken;
    }

    // ---- staff ----------------------------------------------------------------------------------

    function status(): MyrmidexStatus {
      const pledged: Record<Side, number> = { myrmidex: 0, eodonians: 0 };
      for (const who of shard.players()) {
        const side = pledgeOf(who)?.side;
        if (side) pledged[side]++;
      }
      const queen = engine
        .creatures()
        .find((one) => one.kind === 'myrmidexqueen' && !one.dead && one.map === TER_MUR);
      const boss = zipactriotl();
      const standing = (laid()?.chambers ?? []).filter(
        (one) => shard.thing(one.generator)?.exists,
      ).length;
      return {
        era: tol(),
        placed: laid() !== undefined,
        pledged,
        battle: {
          active: battleOn(),
          players: playersInPits().length,
          waves: {
            myrmidex: waves.myrmidex.map((wave) => ({
              slot: wave.slot,
              alive: aliveIn(wave).length,
              of: wave.size,
            })),
            eodonians: waves.eodonians.map((wave) => ({
              slot: wave.slot,
              alive: aliveIn(wave).length,
              of: wave.size,
            })),
          },
          credit: credit.entries().map(([serial, points]) => {
            const who = shard.being(serial);
            return {
              serial,
              name: who?.name ?? shard.nameOf(serial) ?? '',
              side: who ? (sideOf(who) ?? null) : null,
              points,
            };
          }),
          victories: { ...victories },
          emptyFor: emptySince === undefined ? null : Math.floor(now() - emptySince),
          flagsRestFor: {
            myrmidex: Math.max(0, Math.ceil(flagRest.myrmidex - now())),
            eodonians: Math.max(0, Math.ceil(flagRest.eodonians - now())),
          },
        },
        chambers: {
          lit: lit().filter(Boolean).length,
          of: CHAMBERS.length,
          awake: boss !== undefined,
          zipactriotl: boss ? boss.hits : null,
          generators: {
            standing,
            ignis: [...ignis.values()].reduce((sum, set) => sum + set.size, 0),
          },
          darkIn: darkAt === undefined ? null : Math.max(0, Math.ceil(darkAt - now())),
        },
        queen: { alive: queen !== undefined, hits: queen ? queen.hits : null },
        hills: VILLAGES.filter((one) => one.most > 0).map((village) => ({
          village: village.tribe,
          standing: [...hills.values()].filter((one) => one.village === village.tribe).length,
          most: village.most,
        })),
      };
    }

    command('myrmidex', {
      access: 'gm',
      usage:
        'myrmidex [place | remove | battle on|off | wave myrmidex|eodonians | wake | dark | pledge myrmidex|eodonians | victor]',
      help: "[myrmidex: the Myrmidex Threat: lay or take away its idols, banners, ways, chambers and spawners; the pits' battle; Zipactriotl's chambers; a pledge.",
      async run(by: Being, args: string[]) {
        const [what, arg] = args;
        if (what === 'place') return by.tell(`Laid ${place()} of the Myrmidex Threat's things.`);
        if (what === 'remove')
          return by.tell(`Took away ${remove()} of the Myrmidex Threat's things.`);
        if (what === 'battle')
          return by.tell(`The battle in the pits is ${setBattle(arg !== 'off') ? 'on' : 'off'}.`);
        if (what === 'wave' && (arg === 'myrmidex' || arg === 'eodonians'))
          return by.tell(`Sent ${sendWave(arg)} of the ${arg}.`);
        if (what === 'wake')
          return by.tell(
            wake() ? 'Zipactriotl wakes.' : 'Zipactriotl is awake already, or nothing is laid.',
          );
        if (what === 'dark') return (darken(), by.tell('The chambers go dark.'));
        if (what === 'pledge' && (arg === 'myrmidex' || arg === 'eodonians')) {
          const picked = await by.pick('Pledge whom?');
          const who = picked?.being;
          if (!who?.isPlayer) return by.tell('That is no player.');
          pledge(who, arg, true);
          return by.tell(`${who.name} is pledged to the ${arg}.`);
        }
        if (what === 'victor') {
          const picked = await by.pick("Who may take their side's quests?");
          const who = picked?.being;
          if (!who?.isPlayer || !setMayQuest(who, true))
            return by.tell('They have pledged to no side.');
          return by.tell(`${who.name} may take the ${pledgeOf(who)?.side}'s quests.`);
        }
        const s = status();
        by.tell(
          `The Myrmidex Threat: ${s.placed ? 'laid' : 'not laid'}; the battle ${s.battle.active ? 'on' : 'off'} with ${s.battle.players} in the pits; ${s.chambers.lit} of ${s.chambers.of} chambers lit, Zipactriotl ${s.chambers.awake ? 'awake' : 'asleep'}; the Queen ${s.queen.alive ? 'stands' : 'is fallen'}.`,
        );
      },
    });

    provide('myrmidex-threat', {
      sideOf,
      enemies,
      pledgeOf,
      pledge,
      mayQuest,
      setMayQuest,
      useIdol,
      useFlag,
      stepWay,
      useActivator,
      useZipIdol,
      fallen,
      steer,
      struck,
      destroyed,
      place,
      remove,
      setBattle,
      sendWave,
      wake,
      darken,
      creditOf: (who: Being) => credit.get(who.serial) ?? 0,
      status,
      gorillaFallen,
    } satisfies MyrmidexThreat & Record<string, unknown>);

    // Laid as the scripts are read, where Ter Mur is open and nothing is laid yet.
    after(0, () => {
      if (!ready()) return;
      if (!laid() && store.get<boolean>('removed') !== true) place();
      else if (laid()) {
        // A restart: Zipactriotl is saved and the chambers stay lit while it lives; fallen, they go
        // dark when they were to. Its Ignis Fatalis and the pits' waves are not saved.
        if (zipactriotl()) setDarkAt(undefined);
        else if (darkAt !== undefined && store.get<boolean[]>('lit')?.some(Boolean)) darkLater();
        else darken();
      }
    });
  },
  {
    about:
      "The Myrmidex Threat, from Time of Legends: the Eodonians' and the Myrmidex's allegiance and who fights whom, the battle in the Myrmidex Pits, the ways into the pits, the Queen's lair and the Kotl antechamber, Zipactriotl's stasis chambers, and the myrmidex hills of the villages.",
    since: 'tol',
  },
);

export default [...things, threat];
