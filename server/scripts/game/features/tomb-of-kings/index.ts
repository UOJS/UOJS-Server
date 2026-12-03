import {
  creature,
  item,
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { gameTime } from '../../items/clocks.ts';
import type { SacredQuest } from '../../quests/sacred-quest.ts';

/**
 * The Tomb of Kings, from Stygian Abyss on: the gargoyles' kings' tomb under
 * the Holy City of Ter Mur, the way from it into the Stygian Abyss, and the
 * Arisen who walk the Holy City's road by night. Its way in is the world's
 * teleporters (the cave at the Holy City's north end); its regions and their
 * travel rules are the content's and game/magic/magic.ts's.
 *
 * - The antechamber: twelve levers (25 and 45, 217 to 229), six a side in
 *   banks of three, each opening one of the twelve kings' chambers along the
 *   hall beyond, which one drawn at random as the tomb is placed (and kept).
 *   A lever is "a lever" while its chamber is shut, "a lever (unusable)"
 *   while it is open. Pulled from beside it (or the chamber's own switch,
 *   inside, from beside it), the chamber's barrier of light comes down; it
 *   goes up again ten to fifteen minutes later.
 * - In each chamber lies a gargoyle's corpse, about which three to eight of
 *   one kind wake (silver serpents, undead guardians or putrid undead
 *   guardians), kept within five tiles of it; every fifteen minutes, one
 *   time in two, those of a chamber all gone wake again.
 * - The Serpent's Breath, at the antechamber's end: a wall of energy that
 *   none may pass and that crackles now and then, between walls of fire
 *   each flame of which burns a player beside it five to seven fire every
 *   five seconds; a sign by each flame (Order's west, Chaos's east). "Ord" said within two tiles of
 *   the Flame of Order (west) puts out the energy for two minutes; "an-ord"
 *   (or "anord") at the Flame of Chaos (east) the fire. One going back
 *   toward it from within while the Flame of Order burns is told the Breath
 *   blocks their escape (1112225).
 * - The hall's west alcove: a teleporter back to the antechamber, before the
 *   Breath (1112182); its east alcove a secret door, used from beside it, open
 *   two minutes (Niporailem's lair beyond).
 * - The bridge to the Abyss's gate, unseen until someone stands on it, when
 *   it fades in; and gone again as the last leaves. At its near end two
 *   guardians, and a line none may cross who has not done the Sacred Quest
 *   (1112226; one who has is told 1112227), nor a pet whose master has not.
 *   The gate beyond (the world's decoration) leads into the Abyss.
 * - The Arisen: from midnight to four by Ter Mur's clock at the Holy City,
 *   effete undead and putrid gargoyles, gargoyle shades and a putrid undead
 *   gargoyle rise along its road (at eleven places), and are gone
 *   again at four.
 *
 * Staff place it (`[tombofkings`, the panel's World page, POST
 * /api/world/ter-mur "tomb"); kept in the store, its chambers' and doors'
 * timers too. Told: `tomb-of-kings.breath` when a flame is quenched,
 * `tomb-of-kings.chamber` when a chamber opens, `tomb-of-kings.arisen` as
 * the Arisen rise and fall.
 */

const MAP = 5;
const at = (x: number, y: number, z: number): Required<Spot> => ({ map: MAP, x, y, z });

/** The chambers: where each barrier stands, and its switch within, by its graphic. */
const CHAMBERS: readonly { barrier: Required<Spot>; switch: Required<Spot>; graphic: number }[] = [
  ...[200, 184, 168, 152, 136, 120].map((y) => ({
    barrier: at(15, y, -5),
    switch: at(13, y - 5, 7),
    graphic: 0x1091,
  })),
  ...[200, 184, 168, 152, 136, 120].map((y) => ({
    barrier: at(55, y, -5),
    switch: at(56, y - 3, 7),
    graphic: 0x1090,
  })),
];
const LEVERS: readonly Required<Spot>[] = [
  ...[229, 227, 225, 221, 219, 217].map((y) => at(25, y, 2)),
  ...[229, 227, 225, 221, 219, 217].map((y) => at(45, y, 2)),
];
/** Where each chamber's corpse lies, from which its creatures wake. */
const CORPSES: readonly Required<Spot>[] = [
  ...[199, 183, 167, 151, 135, 119].map((y) => at(9, y, -9)),
  ...[199, 183, 167, 151, 135, 119].map((y) => at(60, y, -9)),
];
const CHAMBER_KINDS = ['silverserpent', 'undeadguardian', 'putridundeadguardian'] as const;
const FLAME_OF_ORDER = at(28, 212, 3);
const FLAME_OF_CHAOS = at(43, 212, 3);
const ENERGY: readonly Required<Spot>[] = [33, 34, 35, 36, 37].map((x) => at(x, 205, 0));
const FIRE: readonly Required<Spot>[] = [207, 206, 204, 203].flatMap((y) =>
  [33, 34, 35, 36, 37].map((x) => at(x, y, 0)),
);
const FIRE_SOUNDS = [0x1dd, 0x345, 0x346, 0x347, 0x348, 0x349, 0x34a] as const;
const ENERGY_SOUNDS = [0x1dc, 0x210, 0x2f4] as const;
/** The row before the Breath where one going back is told of it. */
const BREATH_WARNING_Y = 203;
const ANTECHAMBER = at(35, 215, -5);
const TELEPORTER = at(21, 99, 1);
const SECRET_DOOR = at(52, 99, 0);
const DOOR_GRAPHIC = 18304;
/** The bridge's pieces, each by its graphic and where it lies. */
const BRIDGE: readonly (readonly [graphic: number, x: number, y: number])[] = [
  [16880, 36, 36],
  [16882, 37, 36],
  [16883, 38, 36],
  ...[35, 34, 33, 32].flatMap(
    (y) =>
      [
        [16878, 36, y],
        [16884, 37, y],
        [16884, 38, y],
      ] as const,
  ),
  [16872, 36, 31],
  [16873, 37, 31],
  [16874, 38, 31],
];
/** The bridge's region: as long as someone stands in it, the bridge shows. */
const BRIDGE_AREA = [32, 29, 11, 9] as const;
/** The colours the bridge fades through, unseen at the first and whole at the last. */
const FADE = [
  0, 0x807, 0x806, 0x805, 0x804, 0x803, 0x7e3, 0x7e4, 0x7e5, 0x7e6, 0x7e7, 0x7e8, 0x7e9, 0x3e3,
  0x3e4, 0x380, 0,
];
/** The line before the bridge that only those who have done the Sacred Quest cross. */
const SACRED_LINE: readonly { x: number; y: number }[] = [35, 36, 37, 38, 39].map((x) => ({
  x,
  y: 38,
}));
const GUARDIANS: readonly { spot: Required<Spot>; facing: number }[] = [
  { spot: at(42, 38, 13), facing: 6 }, // west
  { spot: at(33, 38, 13), facing: 2 }, // east
];
/** The Arisen, on the Holy City's road: what, how many, how far they wander, how far from the spot they rise, and the wait between, in seconds. */
const ARISEN: readonly {
  spot: Required<Spot>;
  kind: string;
  count: number;
  home: number;
  spread: number;
  wait: readonly [number, number];
}[] = [
  {
    spot: at(996, 3862, -42),
    kind: 'effeteundeadgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [15, 30],
  },
  {
    spot: at(996, 3863, -42),
    kind: 'effeteputridgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [30, 60],
  },
  {
    spot: at(996, 3864, -42),
    kind: 'gargoyleshade',
    count: 2,
    home: 15,
    spread: 10,
    wait: [60, 90],
  },
  {
    spot: at(996, 3892, -42),
    kind: 'effeteundeadgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [15, 30],
  },
  {
    spot: at(996, 3893, -42),
    kind: 'effeteputridgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [30, 60],
  },
  {
    spot: at(996, 3917, -42),
    kind: 'effeteundeadgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [15, 30],
  },
  {
    spot: at(996, 3918, -42),
    kind: 'effeteputridgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [30, 60],
  },
  {
    spot: at(996, 3951, -42),
    kind: 'effeteundeadgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [15, 30],
  },
  {
    spot: at(996, 3952, -42),
    kind: 'effeteputridgargoyle',
    count: 5,
    home: 20,
    spread: 15,
    wait: [30, 60],
  },
  {
    spot: at(997, 3951, -42),
    kind: 'gargoyleshade',
    count: 2,
    home: 15,
    spread: 10,
    wait: [60, 90],
  },
  {
    spot: at(997, 3951, -42),
    kind: 'putridundeadgargoyle',
    count: 1,
    home: 10,
    spread: 5,
    wait: [300, 600],
  },
];
/** The Arisen walk from midnight until four, by Ter Mur's clock at the Holy City. */
const ARISEN_HOURS = [0, 4] as const;
const HOLY_CITY_X = 997;

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const same = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  a.x === b.x && a.y === b.y;

export interface TombOfKings {
  generate(): number;
  remove(): number;
  status(): unknown;
  useLever(lever: Thing, by: Being): void;
  useSwitch(button: Thing, by: Being): void;
  stepTeleporter(pad: Thing, by: Being): void;
  useDoor(door: Thing, by: Being): void;
  /** Whether a lever's chamber is open, so that the lever is of no use. */
  leverSpent(lever: Thing): boolean;
}
const tomb = (by: Being | Thing): TombOfKings | undefined =>
  by.engine.service<TombOfKings>('tomb-of-kings');

// ---- its things -------------------------------------------------------------------

const lever = item('tomb lever', {
  graphic: 0x108c,
  alsoGraphics: [0x108e],
  since: 'sa',
  onLook: (thing) => ({ cliloc: tomb(thing)?.leverSpent(thing) ? 1112129 : 1112130 }), // a lever (unusable) / a lever
  onUse: (thing, by) => tomb(by)?.useLever(thing, by),
});
const chamberSwitch = item('tomb chamber switch', {
  name: 'a switch',
  graphic: 0x1091,
  alsoGraphics: [0x1090, 0x108f, 0x1092],
  since: 'sa',
  onUse: (thing, by) => tomb(by)?.useSwitch(thing, by),
});
const barrier = item('tomb chamber barrier', { name: 'a barrier', graphic: 0x3979, since: 'sa' });
const flameOfOrder = item('flame of order', {
  graphic: 0x19ab,
  since: 'sa',
  onLook: () => ({ cliloc: 1112127 }), // Flame of Order
});
const flameOfChaos = item('flame of chaos', {
  graphic: 0x19ab,
  since: 'sa',
  onLook: () => ({ cliloc: 1112128 }), // Flame of Chaos
});
const energyBarrier = item("serpent's breath energy", {
  name: 'an energy barrier',
  graphic: 0x3967,
  since: 'sa',
});
const fireBarrier = item("serpent's breath fire", {
  name: 'a fire barrier',
  graphic: 0x3e27,
  hue: 0x47e,
  since: 'sa',
});
const teleporter = item('tomb teleporter', {
  name: 'Tomb of Kings Antechamber Teleporter',
  graphic: 0x1bc3,
  since: 'sa',
  onStep: (thing, by) => tomb(by)?.stepTeleporter(thing, by),
});
const secretDoor = item('tomb secret door', {
  graphic: DOOR_GRAPHIC,
  since: 'sa',
  onLook: () => ({ cliloc: 1020233 }), // secret door
  // A ghost opens it as the living do.
  ghosts: true,
  onUse: (thing, by) => tomb(by)?.useDoor(thing, by),
});
const chamberCorpse = item('tomb gargoyle corpse', {
  name: 'a gargoyle corpse',
  graphic: 0x2006,
  since: 'sa',
});

/** A guardian at the bridge: a statue of a gargoyle destroyer, which nobody may harm and which harms nobody. */
const guardian = creature('tomb guardian', {
  name: 'Guardian',
  since: 'sa',
  bodies: [755],
  hue: 2401,
  hits: [482, 485],
  damage: [1, 1],
  stepSeconds: 0.4,
  wrestling: 95,
  aggroRange: 0,
  invulnerable: true,
});

// ---- the system ---------------------------------------------------------------------

interface Built {
  levers: number[];
  switches: number[];
  barriers: number[];
  /** Which chamber each lever opens, by their places in their lists. */
  pairs: number[];
  /** When each chamber's barrier goes up again (by the real clock), where it is down. */
  openUntil: (number | null)[];
  corpses: number[];
  order: number;
  chaos: number;
  energy: number[];
  fire: number[];
  /** When each flame burns again (by the real clock), where it is out. */
  orderOut?: number;
  chaosOut?: number;
  teleporter: number;
  door: number;
  /** The secret door's place when it is open, and when it shuts (by the real clock). */
  doorOpenUntil?: number;
  others: number[];
  bridge: number[];
}

const tombOfKings = system(
  'tomb-of-kings',
  ({ engine, shard, store, provide, use, onSpeech, forbid, region, every, after, command }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const built = (): Built | undefined => store.get<Built>('built');
    const saveBuilt = (b: Built): void => store.set('built', b);
    const open = (): boolean => engine.maps().some((map) => map.id === MAP && map.open);
    const thing = (serial: number | undefined): Thing | undefined =>
      serial === undefined
        ? undefined
        : shard.thing(serial)?.exists
          ? shard.thing(serial)
          : undefined;
    const sacred = (): SacredQuest | undefined => use<SacredQuest>('sacred-quest');

    /** Makes one thing at exactly a spot, fixed there. */
    function make(what: string | number, spot: Required<Spot>): Thing | undefined {
      const made = shard.create(what, spot);
      if (!made) return undefined;
      made.place(spot);
      made.setFixed(true);
      return made;
    }

    // ---- placing it ----

    function generate(): number {
      if (!sa() || !open() || built()) return 0;
      const shuffled = CHAMBERS.map((_, i) => i).sort(() => Math.random() - 0.5);
      const b: Built = {
        levers: LEVERS.map((spot) => {
          const made = make('tomb lever', spot);
          if (made && Math.random() < 0.5) engine.setGraphic(made, 0x108e);
          return made?.serial ?? 0;
        }),
        switches: CHAMBERS.map((one) => {
          const made = make('tomb chamber switch', one.switch);
          if (made && made.graphic !== one.graphic) engine.setGraphic(made, one.graphic);
          return made?.serial ?? 0;
        }),
        barriers: CHAMBERS.map((one) => make('tomb chamber barrier', one.barrier)?.serial ?? 0),
        pairs: shuffled,
        openUntil: CHAMBERS.map(() => null),
        corpses: CORPSES.map((spot) => {
          const made = make('tomb gargoyle corpse', spot);
          // A corpse's look is the body its amount names: a gargoyle's.
          made?.setAmount(spot.y <= 152 ? 754 : 753);
          return made?.serial ?? 0;
        }),
        order: make('flame of order', FLAME_OF_ORDER)?.serial ?? 0,
        chaos: make('flame of chaos', FLAME_OF_CHAOS)?.serial ?? 0,
        energy: ENERGY.map((spot) => make("serpent's breath energy", spot)?.serial ?? 0),
        fire: FIRE.map((spot) => make("serpent's breath fire", spot)?.serial ?? 0),
        teleporter: 0,
        door: make('tomb secret door', SECRET_DOOR)?.serial ?? 0,
        others: [],
        bridge: [],
      };
      const pad = make('tomb teleporter', TELEPORTER);
      pad?.setHidden(true);
      b.teleporter = pad?.serial ?? 0;
      for (const [graphic, spot, name] of [
        [14186, TELEPORTER, undefined], // the sparkle on the teleporter
        [DOOR_GRAPHIC, at(18, 99, 0), undefined], // the west alcove's door, shut for good
        [3025, at(28, 208, 4), "Order Shall Steal The Serpent's Strength"],
        // Each sign by its flame: the antechamber is built the same on either side.
        [3025, at(43, 208, 4), "Chaos Shall Quell The Serpent's Wrath"],
      ] as const) {
        const made = make(graphic, spot);
        if (made && name) made.rename(name);
        if (made) b.others.push(made.serial);
      }
      for (const [graphic, x, y] of BRIDGE) {
        const made = make(graphic, at(x, y, 0));
        if (!made) continue;
        made.setHidden(true);
        b.bridge.push(made.serial);
      }
      saveBuilt(b);
      for (let i = 0; i < CORPSES.length; i++) wake(i);
      raiseGuardians();
      return (
        b.levers.length +
        b.switches.length +
        b.barriers.length +
        b.corpses.length +
        2 +
        b.energy.length +
        b.fire.length +
        2 +
        b.others.length +
        b.bridge.length
      );
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of [
        ...b.levers,
        ...b.switches,
        ...b.barriers,
        ...b.corpses,
        b.order,
        b.chaos,
        ...b.energy,
        ...b.fire,
        b.teleporter,
        b.door,
        ...b.others,
        ...b.bridge,
      ]) {
        const one = thing(serial);
        if (one) {
          one.remove();
          taken++;
        }
      }
      for (const group of woken.values()) for (const serial of group) gone(serial);
      woken.clear();
      for (const serial of guardians.values()) gone(serial);
      guardians.clear();
      for (const group of arisen.values()) for (const serial of group.out) gone(serial);
      arisen.clear();
      store.delete('built');
      return taken;
    }

    const gone = (serial: number): void => {
      const one = shard.being(serial);
      if (one && !one.isPlayer) engine.remove(one);
    };

    // ---- the chambers ----

    const chamberOfLever = (b: Built, lever: Thing): number | undefined => {
      const i = b.levers.indexOf(lever.serial);
      return i < 0 ? undefined : b.pairs[i];
    };
    const isOpen = (b: Built, chamber: number): boolean => b.openUntil[chamber] != null;

    function openChamber(chamber: number): void {
      const b = built();
      if (!b || isOpen(b, chamber)) return;
      const lever = b.pairs.indexOf(chamber);
      const leverThing = thing(b.levers[lever]);
      if (leverThing) {
        engine.setGraphic(leverThing, leverThing.graphic === 0x108c ? 0x108e : 0x108c);
        engine.soundAt(LEVERS[lever]!, 0x3e8);
      }
      thing(b.barriers[chamber])?.setHidden(true);
      b.openUntil[chamber] = Date.now() + roll(10, 15) * 60_000;
      saveBuilt(b);
      shard.emit('chamber', { chamber, lever });
    }
    function shutChamber(chamber: number): void {
      const b = built();
      if (!b || !isOpen(b, chamber)) return;
      thing(b.barriers[chamber])?.setHidden(false);
      b.openUntil[chamber] = null;
      saveBuilt(b);
    }

    function useLever(lever: Thing, by: Being): void {
      const b = built();
      if (!b || !lever.spot || by.distanceTo(lever.spot) > 1) return;
      const chamber = chamberOfLever(b, lever);
      if (chamber !== undefined && !isOpen(b, chamber)) openChamber(chamber);
    }
    function useSwitch(button: Thing, by: Being): void {
      const b = built();
      if (!b || !button.spot || by.distanceTo(button.spot) > 1) return;
      const chamber = b.switches.indexOf(button.serial);
      if (chamber < 0 || isOpen(b, chamber)) return;
      engine.soundAt(CHAMBERS[chamber]!.switch, 0x3e8);
      const flipped: Record<number, number> = {
        0x108f: 0x1090,
        0x1090: 0x108f,
        0x1091: 0x1092,
        0x1092: 0x1091,
      };
      engine.setGraphic(button, flipped[button.graphic] ?? button.graphic);
      openChamber(chamber);
    }
    const leverSpent = (lever: Thing): boolean => {
      const b = built();
      const chamber = b && chamberOfLever(b, lever);
      return b !== undefined && chamber !== undefined && isOpen(b, chamber);
    };

    /** The creatures woken in each chamber, by its place in the list. */
    const woken = new Map<number, number[]>();
    function wake(chamber: number): void {
      const corpse = CORPSES[chamber]!;
      const kind = CHAMBER_KINDS[Math.floor(Math.random() * CHAMBER_KINDS.length)]!;
      const out: number[] = [];
      for (let i = roll(3, 8); i > 0; i--) {
        const spot = near(corpse, 4);
        const made = spot && engine.makeCreature(kind, spot, 5);
        if (!made) continue;
        made.setHome(corpse, 5);
        made.data['tombChamber'] = chamber;
        out.push(made.serial);
      }
      woken.set(chamber, out);
    }
    const alive = (serial: number): boolean => {
      const one = shard.being(serial);
      return one !== undefined && !one.dead;
    };
    /** A spot near another where something may stand, or nothing. */
    function near(spot: Required<Spot>, range: number): Required<Spot> | undefined {
      for (let tries = 0; tries < 10; tries++) {
        const x = spot.x + roll(-range, range);
        const y = spot.y + roll(-range, range);
        const z = engine.standableZ({ map: spot.map, x, y });
        if (z !== undefined && Math.abs(z - spot.z) <= 16) return { map: spot.map, x, y, z };
      }
      return engine.standableZ(spot) !== undefined ? spot : undefined;
    }
    // Every fifteen minutes (the first a minute after the server starts), one time in two, a chamber whose creatures are all gone wakes again.
    let nextWake = engine.now() + 60;
    every(30, () => {
      if (!built() || engine.now() < nextWake) return;
      nextWake = engine.now() + 15 * 60;
      for (let i = 0; i < CORPSES.length; i++) {
        if ((woken.get(i) ?? []).some(alive)) continue;
        if (Math.random() < 0.5) wake(i);
      }
    });

    // ---- the guardians ----

    const guardians = new Map<number, number>();
    function raiseGuardians(): void {
      GUARDIANS.forEach((one, i) => {
        const was = guardians.get(i);
        if (was !== undefined && alive(was)) return;
        const made = engine.makeCreature('tombguardian', one.spot, 0);
        if (!made) return;
        made.face(one.facing);
        made.setFrozen(true);
        made.data['tombGuardian'] = i;
        guardians.set(i, made.serial);
      });
    }
    // The tomb's creatures are saved, the guardians and the chambers' woken: they are known again by what is
    // written on them. A guardian stands frozen at its post, which is not saved with it.
    for (const one of engine.creaturesOfKind((kind) => kind === 'tombguardian')) {
      const post = one.data['tombGuardian'];
      if (typeof post !== 'number' || !GUARDIANS[post] || one.dead) continue;
      if (guardians.has(post)) {
        engine.remove(one);
        continue;
      }
      one.face(GUARDIANS[post].facing);
      one.setFrozen(true);
      guardians.set(post, one.serial);
    }
    for (const one of engine.creatures()) {
      const chamber = one.data['tombChamber'];
      if (typeof chamber !== 'number' || one.dead) continue;
      woken.set(chamber, [...(woken.get(chamber) ?? []), one.serial]);
    }

    // The Chaos sign of a tomb built while it stood by the Flame of Order goes beside its own flame.
    for (const serial of built()?.others ?? []) {
      const sign = thing(serial);
      if (sign?.name === "Chaos Shall Quell The Serpent's Wrath" && sign.spot?.x === 28)
        sign.place(at(43, 208, 4));
    }

    // ---- the Serpent's Breath ----

    const breathOut = (which: 'order' | 'chaos'): boolean => {
      const b = built();
      const until = which === 'order' ? b?.orderOut : b?.chaosOut;
      return until !== undefined && until > Date.now();
    };
    function quench(which: 'order' | 'chaos', by: Being): void {
      const b = built();
      if (!b || breathOut(which)) return;
      const until = Date.now() + 2 * 60_000;
      if (which === 'order') b.orderOut = until;
      else b.chaosOut = until;
      saveBuilt(b);
      thing(which === 'order' ? b.order : b.chaos)?.setHidden(true);
      for (const serial of which === 'order' ? b.energy : b.fire) thing(serial)?.setHidden(true);
      shard.emit('breath', { flame: which, ...engine.describe(by) });
    }
    function rekindle(which: 'order' | 'chaos'): void {
      const b = built();
      if (!b) return;
      if (which === 'order') delete b.orderOut;
      else delete b.chaosOut;
      saveBuilt(b);
      thing(which === 'order' ? b.order : b.chaos)?.setHidden(false);
      for (const serial of which === 'order' ? b.energy : b.fire) thing(serial)?.setHidden(false);
    }

    onSpeech((speaker, text) => {
      if (!sa() || !built() || speaker.map !== MAP) return;
      const said = text.trim().toLowerCase();
      if (said === 'ord' && speaker.distanceTo(FLAME_OF_ORDER) <= 2) quench('order', speaker);
      else if ((said === 'an-ord' || said === 'anord') && speaker.distanceTo(FLAME_OF_CHAOS) <= 2)
        quench('chaos', speaker);
    });

    // The fire burns those beside it: each flame on its own, so one beside three is burnt three times.
    const burnKinds: Partial<Record<ResistKind, number>> = { fire: 100 };
    every(5, () => {
      const b = built();
      if (!b) return;
      // The energy wall crackles now and then while the Flame of Order burns, where someone is by to hear.
      if (!breathOut('order') && engine.playerNear(ENERGY[2]!, 18))
        for (const spot of ENERGY)
          if (Math.random() < 5 / 27.5)
            engine.soundAt(spot, ENERGY_SOUNDS[roll(0, ENERGY_SOUNDS.length - 1)]!);
      if (breathOut('chaos')) return;
      for (const spot of FIRE)
        for (const who of engine.beingsNear(spot, 1)) {
          if (!who.isPlayer || who.dead || who.isStaff) continue;
          const amount = roll(5, 7);
          const combat = use<{
            harm(target: Being, amount: number, kinds: Partial<Record<ResistKind, number>>): void;
          }>('combat');
          if (combat) combat.harm(who, amount, burnKinds);
          else who.damage(amount);
        }
      // Each wall of fire crackles now and then (every five to fifty seconds), where someone is by to hear.
      if (!engine.playerNear(ENERGY[2]!, 18)) return;
      for (const spot of FIRE)
        if (Math.random() < 5 / 27.5)
          engine.soundAt(spot, FIRE_SOUNDS[roll(0, FIRE_SOUNDS.length - 1)]!);
    });

    // ---- what bars the way ----

    const onLine = (to: Spot, line: readonly { x: number; y: number }[]): boolean =>
      to.map === MAP && line.some((one) => same(one, to));
    /** Whether a step onto a spot is barred, and in what words. */
    function barred(
      who: Being,
      to: Spot,
    ): string | { cliloc: number } | { quiet: true } | undefined {
      const b = built();
      if (!b || to.map !== MAP) return undefined;
      if (!breathOut('order') && onLine(to, ENERGY)) return { quiet: true };
      for (const [i, one] of CHAMBERS.entries())
        if (!isOpen(b, i) && same(one.barrier, to)) return { quiet: true };
      if (onLine(to, SACRED_LINE)) {
        const master = who.isPlayer ? who : who.master;
        if (!master || !(sacred()?.mayEnter(master) ?? false)) return { cliloc: 1112226 }; // Thou must be on a Sacred Quest to pass through.
        if (who.isPlayer && !onLine(who, SACRED_LINE)) who.tellCliloc(1112227); // May the Virtues guide thine quest.
      }
      // Going back toward the Breath while the Flame of Order burns.
      if (
        who.isPlayer &&
        to.y === BREATH_WARNING_Y &&
        who.y < BREATH_WARNING_Y &&
        to.x >= 33 &&
        to.x <= 37 &&
        !breathOut('order')
      )
        who.tellCliloc(1112225); // The Serpent's Breath burns brighter than ever, blocking your escape! ...
      return undefined;
    }
    forbid('step', (who, to) => barred(who, to));
    forbid('creatureStep', (who, to) => {
      const why = barred(who, to);
      return why === undefined ? undefined : true;
    });

    // ---- the teleporter and the secret door ----

    function stepTeleporter(_pad: Thing, by: Being): void {
      if (!by.isPlayer || !built()) return;
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      if (!engine.teleport(by, ANTECHAMBER)) return;
      use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(by, from);
      by.sound(0x1fe);
      engine.sparkle(ANTECHAMBER, 0x3728, 0);
      by.tellCliloc(1112182); // You have been returned to the antechamber of the tomb, directly in front of the Serpent's Breath.
    }
    function useDoor(door: Thing, by: Being): void {
      const b = built();
      if (!b || !door.spot || by.distanceTo(door.spot) > 1 || b.doorOpenUntil !== undefined) return;
      door.remove();
      b.door = 0;
      b.doorOpenUntil = Date.now() + 120_000;
      saveBuilt(b);
    }
    function shutDoor(): void {
      const b = built();
      if (!b) return;
      delete b.doorOpenUntil;
      // Shut again once nobody stands in its way.
      b.door = make('tomb secret door', SECRET_DOOR)?.serial ?? 0;
      saveBuilt(b);
    }

    // ---- the bridge ----

    const onBridge = new Set<number>();
    let fade = 0;
    region('ToK Bridge', [BRIDGE_AREA], {
      map: MAP,
      // Only a player on it shows it.
      onEnter: (who) => void (who.isPlayer && onBridge.add(who.serial)),
      onLeave: (who) => void onBridge.delete(who.serial),
    });
    every(0.33, () => {
      const b = built();
      if (!b) return;
      for (const serial of onBridge)
        if (!shard.being(serial) || shard.being(serial)!.map !== MAP) onBridge.delete(serial);
      const want = onBridge.size > 0 ? FADE.length - 1 : 0;
      if (fade === want) return;
      fade += fade < want ? 1 : -1;
      for (const serial of b.bridge) {
        const piece = thing(serial);
        if (!piece) continue;
        piece.setHue(FADE[fade]!);
        piece.setHidden(fade === 0);
      }
    });

    // ---- the Arisen ----

    const arisen = new Map<number, { out: number[]; next: number }>();
    const arisenHour = (): boolean => {
      const hours = gameTime(MAP, HOLY_CITY_X).hours;
      return hours >= ARISEN_HOURS[0] && hours < ARISEN_HOURS[1];
    };
    let risen = false;
    every(5, () => {
      if (!built() || !sa()) return;
      const now = arisenHour();
      if (now !== risen) {
        risen = now;
        shard.emit('arisen', { risen: now });
        if (!now) {
          for (const group of arisen.values()) for (const serial of group.out) gone(serial);
          arisen.clear();
        }
      }
      if (!now) return;
      const clock = engine.now();
      ARISEN.forEach((one, i) => {
        const group = arisen.get(i) ?? { out: [], next: 0 };
        group.out = group.out.filter(alive);
        arisen.set(i, group);
        if (group.out.length >= one.count || clock < group.next) return;
        const spot = near(one.spot, one.spread);
        // Of the night hours only: not saved, they are gone at a restart.
        const made: Creature | undefined =
          spot && engine.makeCreature(one.kind, spot, one.home, undefined, { passing: true });
        if (made) {
          made.setHome(one.spot, one.home);
          group.out.push(made.serial);
        }
        group.next = clock + roll(one.wait[0], one.wait[1]);
      });
    });

    // ---- the clocks: chambers, flames and the door come back when their time is up; the guardians stand ----

    every(5, () => {
      const b = built();
      if (!b) return;
      const now = Date.now();
      b.openUntil.forEach((until, i) => {
        if (until != null && until <= now) shutChamber(i);
      });
      if (b.orderOut !== undefined && b.orderOut <= now) rekindle('order');
      if (b.chaosOut !== undefined && b.chaosOut <= now) rekindle('chaos');
      if (
        b.doorOpenUntil !== undefined &&
        b.doorOpenUntil <= now &&
        engine.beingsNear(SECRET_DOOR, 0).length === 0
      )
        shutDoor();
      raiseGuardians();
    });
    // After a restart the guardians stand (made again only where one was killed), and the bridge, if it was
    // caught showing, is unseen until someone stands on it. The chambers' creatures are saved: one emptied wakes
    // again in its time, as ever.
    after(1, () => {
      const b = built();
      if (!b) return;
      raiseGuardians();
      if (onBridge.size > 0) return;
      fade = 0;
      for (const serial of b.bridge) {
        const piece = thing(serial);
        if (piece && !piece.hidden) piece.setHidden(true);
      }
    });

    function status(): unknown {
      const b = built();
      return {
        placed: b !== undefined,
        chambersOpen: b ? b.openUntil.filter((one) => one != null).length : 0,
        orderOut: b ? breathOut('order') : false,
        chaosOut: b ? breathOut('chaos') : false,
        arisen: risen,
        arisenOut: [...arisen.values()].reduce(
          (sum, group) => sum + group.out.filter(alive).length,
          0,
        ),
        chamberCreatures: [...woken.values()].reduce(
          (sum, group) => sum + group.filter(alive).length,
          0,
        ),
      };
    }

    command('tombofkings', {
      access: 'admin',
      usage: 'tombofkings [remove | status]',
      help: "places the Tomb of Kings' levers, chambers, Serpent's Breath, bridge, guardians and Arisen on Ter Mur; with remove takes them away",
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of the Tomb of Kings' things.`);
        if (args[0] === 'status') return by.tell(JSON.stringify(status()));
        const made = generate();
        by.tell(
          made > 0
            ? `Placed ${made} of the Tomb of Kings' things.`
            : 'The Tomb of Kings stands already, or Ter Mur is not open in this era.',
        );
      },
    });

    provide('tomb-of-kings', {
      generate,
      remove,
      status,
      useLever,
      useSwitch,
      stepTeleporter,
      useDoor,
      leverSpent,
    } satisfies TombOfKings);
  },
  {
    since: 'sa',
    about:
      "The Tomb of Kings, from Stygian Abyss on: the levers and kings' chambers, the Serpent's Breath and its flames, the hidden bridge and its guardians before the Abyss, and the Arisen of the Holy City's road by night.",
  },
);

export default [
  lever,
  chamberSwitch,
  barrier,
  flameOfOrder,
  flameOfChaos,
  energyBarrier,
  fireBarrier,
  teleporter,
  secretDoor,
  chamberCorpse,
  guardian,
  tombOfKings,
];
