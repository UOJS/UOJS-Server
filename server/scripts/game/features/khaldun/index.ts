import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import {
  DOOR,
  HIDDEN_SWITCH,
  KHALDUN_AREA,
  KHALDUN_MAP,
  LEVER,
  MORPHS,
  PIT_BOTTOM,
  SOUNDS,
  STONE,
  type Morph,
  type Raisable,
} from './_data.ts';

/**
 * Khaldun's moving parts, in Felucca, from Publish 7 (September 2000): what
 * the dungeon's decoration cannot be, placed when staff ask ([khaldun, the
 * panel's World page, or the first setup), the places in features/khaldun/_data.ts:
 *
 * - Walls, floors and steps that change as someone comes near: the hidden
 *   passage's wall gives way and its floor and steps appear while anyone
 *   is within a tile or two, and stay until nobody is within three. The
 *   braziers and torches by the way in light as someone comes up to them,
 *   and the great teleporter's corners glow as someone steps on.
 * - Sounds heard as someone comes up to a spot: dripping, a groan, a rumble.
 * - The way in: a switch at the end of the hidden passage, seen only while
 *   someone is within two tiles of it (three, once seen), raises the stone
 *   over a lever by the entrance for a minute and a half; the lever raises the
 *   great door for five minutes. Each rises a step every second and a half,
 *   grinding, and comes down again so. A lever thrown springs back when its
 *   door begins to come down; thrown back by hand, it is only thrown back.
 *   "You hear a grinding noise echoing in the distance." to the one who threw
 *   it; "You flip the switch again, but nothing happens." while it moves.
 *   Staff who are hidden are not seen by any of them.
 *
 * Stone and door come down at once if the shard stops while they are up, as
 * the levers spring back.
 *
 * Also the pit in Khaldun's floor (placed with the decoration, on each map
 * whose Khaldun file has it, game/world/decoration.ts): used within three
 * tiles, it lets one down to the level below, on its own map, with one's
 * pets (a ghost too).
 */

export interface Khaldun {
  /** Places what is not yet placed: how many things. */
  generate(): number;
  /** Takes everything placed away. How many things. */
  remove(): number;
  status(): KhaldunStatus;
  /** A switch or the lever has been used. */
  useSwitch(thing: Thing, by: Being): void;
  /** The pit has been used. */
  usePit(thing: Thing, by: Being): void;
}

export interface KhaldunStatus {
  /** Whether Felucca, where they are, is open in this world. */
  open: boolean;
  /** How many things there are to place, and how many stand. */
  pieces: number;
  placed: number;
  /** Whether the stone over the lever and the great door are up now. */
  stoneUp: boolean;
  doorUp: boolean;
}

/** The kinds of the things that are used (features/khaldun/items.ts). */
export const KHALDUN_KINDS = {
  hiddenSwitch: 'khaldun hidden switch',
  lever: 'khaldun lever',
  pit: 'khaldun pit',
} as const;

const RAISE_STEP_SECONDS = 0.5;
const THROW_SOUND = 0x3e8;
const GRINDING = 'You hear a grinding noise echoing in the distance.';
const NOTHING_HAPPENS = 'You flip the switch again, but nothing happens.';
const MESSAGE_HUE = 0x5a;

const keyOfMorph = (one: Morph): string =>
  `morph ${one.x},${one.y},${one.z},${one.idle},${one.active}`;
const keyOfSound = (one: { x: number; y: number; z: number }): string =>
  `sound ${one.x},${one.y},${one.z}`;
const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const inArea = (who: { map: number; x: number; y: number }): boolean =>
  who.map === KHALDUN_MAP &&
  who.x >= KHALDUN_AREA[0] &&
  who.y >= KHALDUN_AREA[1] &&
  who.x < KHALDUN_AREA[2] &&
  who.y < KHALDUN_AREA[3];

export default system(
  'khaldun',
  ({ engine, shard, store, provide, use, command, onArrive, after, every }) => {
    const placedSerials = (): number[] => store.get<number[]>('placed') ?? [];
    const pieceOf = (thing: Thing): string | undefined =>
      typeof thing.data['khaldun'] === 'string' ? thing.data['khaldun'] : undefined;
    const placedThings = (): Thing[] =>
      placedSerials()
        .map((serial) => shard.thing(serial))
        .filter((thing): thing is Thing => thing?.exists === true);
    const felucca = (): boolean => engine.maps().some((map) => map.id === KHALDUN_MAP && map.open);

    // ---- what stands, by what it is ----------------------------------------------------------

    /** The things that change as someone comes near, each with what it is. */
    let morphs: { thing: Thing; morph: Morph }[] = [];
    let sounds: { thing: Thing; sound: (typeof SOUNDS)[number] }[] = [];
    let hiddenSwitch: Thing | undefined;
    function know(): void {
      const byKey = new Map(placedThings().map((thing) => [pieceOf(thing), thing]));
      morphs = MORPHS.flatMap((morph) => {
        const thing = byKey.get(keyOfMorph(morph));
        return thing ? [{ thing, morph }] : [];
      });
      sounds = SOUNDS.flatMap((sound) => {
        const thing = byKey.get(keyOfSound(sound));
        return thing ? [{ thing, sound }] : [];
      });
      hiddenSwitch = byKey.get('hidden switch');
    }

    /** Whether anyone who counts (not staff who are hidden) is within so many tiles of a spot. */
    const anyoneNear = (at: Spot, range: number): boolean =>
      engine.beingsNear(at, range).some((one) => !(one.hidden && one.isStaff));

    const spotOf = (one: { x: number; y: number; z: number }): Required<Spot> => ({
      map: KHALDUN_MAP,
      x: one.x,
      y: one.y,
      z: one.z,
    });

    /** Shows a morph as whoever is near makes it: its active look while anyone is, its idle one when nobody is. */
    function refreshMorph({ thing, morph }: { thing: Thing; morph: Morph }): void {
      if (!thing.exists) return;
      const range = thing.graphic === morph.idle ? morph.near : morph.far;
      const look = anyoneNear(spotOf(morph), range) ? morph.active : morph.idle;
      if (thing.graphic !== look) engine.setGraphic(thing, look);
      if (thing.hidden !== (look === 0x1)) thing.setHidden(look === 0x1);
    }

    /** Shows the hidden switch while anyone is within two tiles of it, three once it is seen. */
    function refreshSwitch(): void {
      if (!hiddenSwitch?.exists) return;
      const seen = anyoneNear(spotOf(HIDDEN_SWITCH), hiddenSwitch.hidden ? 2 : 3);
      if (hiddenSwitch.hidden === seen) hiddenSwitch.setHidden(!seen);
    }

    // ---- coming near -------------------------------------------------------------------------

    /** Where each one about Khaldun last stood, for the sounds heard on coming up to a spot. */
    const lastAt = new Map<number, { x: number; y: number }>();
    onArrive((who) => {
      if (!inArea(who)) {
        if (lastAt.size > 0) lastAt.delete(who.serial);
        return;
      }
      const before = lastAt.get(who.serial);
      lastAt.set(who.serial, { x: who.x, y: who.y });
      if (morphs.length === 0 && sounds.length === 0 && !hiddenSwitch) return;
      for (const one of morphs)
        if (
          distance(who, one.morph) <= one.morph.far + 1 ||
          (before && distance(before, one.morph) <= one.morph.far + 1)
        )
          refreshMorph(one);
      if (distance(who, HIDDEN_SWITCH) <= 4 || (before && distance(before, HIDDEN_SWITCH) <= 4))
        refreshSwitch();
      if (who.hidden && who.isStaff) return;
      if (before && before.x === who.x && before.y === who.y) return;
      for (const { thing, sound } of sounds)
        if (
          thing.exists &&
          distance(who, sound) <= sound.range &&
          !(before && distance(before, sound) <= sound.range)
        )
          engine.soundAt(spotOf(sound), sound.sound);
    });

    // Whoever went away other than by walking (by magic, out of the game) leaves things as they would.
    every(2, () => {
      for (const one of morphs)
        if (one.thing.exists && one.thing.graphic !== one.morph.idle) refreshMorph(one);
      if (hiddenSwitch?.exists && !hiddenSwitch.hidden) refreshSwitch();
      for (const serial of lastAt.keys()) if (!shard.being(serial)) lastAt.delete(serial);
    });

    // ---- rising and falling --------------------------------------------------------------------

    /** What is moving now, by its serial: rising, or up and waiting, or coming down. */
    const moving = new Set<number>();
    const raisableOf = (thing: Thing): Raisable | undefined =>
      pieceOf(thing) === 'stone' ? STONE : pieceOf(thing) === 'door' ? DOOR : undefined;

    /** Raises a stone or door: a step every second and a half, up and, in its time, down again. */
    function raise(thing: Thing): boolean {
      const kind = raisableOf(thing);
      if (!kind || moving.has(thing.serial)) return false;
      moving.add(thing.serial);
      const downAt = engine.now() + kind.downAfter;
      let step = 0;
      let up = true;
      const tick = (): void => {
        if (!thing.exists) return void moving.delete(thing.serial);
        const at = thing.spot;
        const height = Number(thing.data['raised'] ?? 0);
        if (step++ % 3 === 0 && at) {
          const next = height + (up ? 1 : -1);
          thing.set('raised', next);
          thing.place({ map: KHALDUN_MAP, x: at.x, y: at.y, z: kind.z + next });
          if (up && next >= kind.height) {
            engine.soundAt(spotOf({ ...kind, z: kind.z + next }), kind.stopping);
            up = false;
            step = 0;
            return void after(Math.max(0, downAt - engine.now()), tick);
          }
          if (!up && next <= 0) {
            engine.soundAt(spotOf(kind), kind.stopping);
            moving.delete(thing.serial);
            return;
          }
        }
        engine.soundAt(spotOf(kind), kind.moving);
        after(RAISE_STEP_SECONDS, tick);
      };
      tick();
      return true;
    }

    /** How many times the lever has been thrown: one thrown since it was set to spring back is not sprung back. */
    let throws = 0;

    function useSwitch(thing: Thing, by: Being): void {
      const at = thing.spot;
      if (!at || thing.map !== by.map || distance(by, at) > 2)
        return by.tellCliloc(1019045, by, { hue: 0x3b2 }); // I can't reach that.
      const lever = pieceOf(thing) === 'lever';
      const raisesSerial = thing.data['raises'];
      const raises = typeof raisesSerial === 'number' ? shard.thing(raisesSerial) : undefined;
      if (lever) {
        const thrown = thing.graphic !== LEVER.graphic;
        engine.setGraphic(thing, thrown ? LEVER.graphic : LEVER.thrown);
        engine.soundAt({ ...at, map: KHALDUN_MAP }, THROW_SOUND);
        throws++;
        if (!thrown) {
          const mine = throws;
          const back = raises?.exists ? (raisableOf(raises)?.downAfter ?? 120) : 120;
          after(back, () => {
            if (throws !== mine || !thing.exists || thing.graphic === LEVER.graphic) return;
            engine.setGraphic(thing, LEVER.graphic);
            engine.soundAt({ ...at, map: KHALDUN_MAP }, THROW_SOUND);
          });
        }
      }
      if (!raises?.exists) return;
      const said = raise(raises) ? GRINDING : NOTHING_HAPPENS;
      by.tellCliloc(1042971, by, { args: said, hue: MESSAGE_HUE });
    }

    function usePit(thing: Thing, by: Being): void {
      const at = thing.spot;
      if (!at || thing.map !== by.map || distance(by, at) > 3) return by.tellCliloc(1019045); // I can't reach that.
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      if (!engine.teleport(by, { map: thing.map, ...PIT_BOTTOM })) return;
      use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(by, from);
    }

    // ---- placing -----------------------------------------------------------------------------

    function make(what: string | number, at: Required<Spot>, piece: string): Thing | undefined {
      const thing = shard.create(what, at);
      if (!thing) return undefined;
      thing.place(at);
      thing.setFixed(true);
      thing.set('khaldun', piece);
      return thing;
    }

    function generate(): number {
      if (!felucca()) return 0;
      const standing = new Map(placedThings().map((thing) => [pieceOf(thing), thing]));
      const made: Thing[] = [];
      const add = (what: string | number, at: Required<Spot>, piece: string): Thing | undefined => {
        const found = standing.get(piece);
        if (found) return found;
        const thing = make(what, at, piece);
        if (thing) {
          made.push(thing);
          standing.set(piece, thing);
        }
        return thing;
      };
      for (const morph of MORPHS) {
        const thing = add(morph.idle, spotOf(morph), keyOfMorph(morph));
        if (thing && made.includes(thing) && morph.idle === 0x1) thing.setHidden(true);
      }
      for (const sound of SOUNDS) {
        const thing = add(0x1, spotOf(sound), keyOfSound(sound));
        if (thing && made.includes(thing)) thing.setHidden(true);
      }
      const stone = add(STONE.graphic, spotOf(STONE), 'stone');
      const door = add(DOOR.graphic, spotOf(DOOR), 'door');
      const lever = add(KHALDUN_KINDS.lever, spotOf(LEVER), 'lever');
      const hidden = add(KHALDUN_KINDS.hiddenSwitch, spotOf(HIDDEN_SWITCH), 'hidden switch');
      if (hidden && made.includes(hidden)) hidden.setHidden(true);
      if (hidden && stone) hidden.set('raises', stone.serial);
      if (lever && door) lever.set('raises', door.serial);
      store.set('placed', [...placedSerials(), ...made.map((thing) => thing.serial)]);
      know();
      for (const one of morphs) refreshMorph(one);
      refreshSwitch();
      if (made.length > 0) engine.announce('khaldun.placed', { placed: made.length });
      return made.length;
    }

    function remove(): number {
      let taken = 0;
      for (const thing of placedThings()) {
        thing.remove();
        taken++;
      }
      store.set('placed', []);
      know();
      if (taken > 0) engine.announce('khaldun.placed', { removed: taken });
      return taken;
    }

    function status(): KhaldunStatus {
      const things = placedThings();
      const up = (piece: string): boolean =>
        things.some((thing) => pieceOf(thing) === piece && Number(thing.data['raised'] ?? 0) > 0);
      return {
        open: felucca(),
        pieces: MORPHS.length + SOUNDS.length + 4,
        placed: things.length,
        stoneUp: up('stone'),
        doorUp: up('door'),
      };
    }

    // Started again: the stone and door down, the lever back, as when the shard stopped they were let go.
    know();
    for (const thing of placedThings()) {
      const kind = raisableOf(thing);
      const at = thing.spot;
      if (kind && at && Number(thing.data['raised'] ?? 0) !== 0) {
        thing.set('raised', 0);
        thing.place({ map: KHALDUN_MAP, x: at.x, y: at.y, z: kind.z });
      }
      if (pieceOf(thing) === 'lever' && thing.graphic !== LEVER.graphic)
        engine.setGraphic(thing, LEVER.graphic);
    }
    for (const one of morphs) refreshMorph(one);
    refreshSwitch();

    const describe = (): string => {
      const s = status();
      if (!s.open)
        return "Khaldun's moving parts are in Felucca, which this world does not have open.";
      return s.placed === 0
        ? "Khaldun's moving parts are not placed."
        : `${s.placed} of Khaldun's ${s.pieces} moving parts stand; the stone over the lever is ${s.stoneUp ? 'up' : 'down'}, the great door ${s.doorUp ? 'up' : 'down'}.`;
    };

    command('khaldun', {
      access: 'gm',
      usage: 'khaldun [remove | status]',
      help: "places Khaldun's moving parts in Felucca (the walls and floors that change as someone comes near, the lights, the sounds, and the switch, lever, stone and door of its way in); with remove takes them away; with status says how they stand",
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of Khaldun's moving parts.`);
        if (args[0] === 'status') return by.tell(describe());
        if (!felucca())
          return by.tell(
            'Nothing was placed: Khaldun is in Felucca, which this world does not have open.',
          );
        const made = generate();
        by.tell(
          made > 0
            ? `Placed ${made} of Khaldun's moving parts.`
            : "Khaldun's moving parts are already placed.",
        );
      },
    });

    provide('khaldun', { generate, remove, status, useSwitch, usePit } satisfies Khaldun);
  },
  {
    about:
      "Khaldun's moving parts in Felucca: walls, floors and lights that change as someone comes near, its sounds, and the hidden switch, lever, stone and great door of its way in; and the pit in its floor.",
  },
);
