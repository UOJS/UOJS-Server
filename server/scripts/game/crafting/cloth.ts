import { system, type Being, type Thing } from '@uojs/server/scripting';
import { LEATHERS, leatherKind, materialOf } from './_materials.ts';

/**
 * Cloth, from the sheep and the field to the bolt, the same before Age of Shadows and after:
 *
 * - A sheep with its fleece is shorn with a blade (items/blade.ts): a pile of
 *   wool into the shearer's pack, and the sheep goes bare (body 0xDF) until
 *   its wool has grown again, two hours on ("This sheep is not yet ready to
 *   be shorn."). A woolly sheep's body, carved, gives three of tainted wool.
 * - Crops grow in the farmers' fields: wheat, carrots, onions, cabbages,
 *   turnips and cotton in the regions' fields outside Britain, Yew, Skara
 *   Brae and Moonglow (game/world/region-spawns.ts), cotton and flax in New
 *   Haven's; lettuce and pumpkins are known too, for a point that names them.
 *   Raised with the world's spawns (game/creatures/world-spawns.ts), they
 *   are kept planted here, a plant at a time, each a while after the last
 *   as the spawn point says, within its range or its region's rectangle. A
 *   plant is picked by double-click from within two paces and in sight
 *   (1019045 if not): it leaves its crop on the ground (a sheaf of wheat, a
 *   carrot, an onion, a head of cabbage or of lettuce, a turnip, a pumpkin,
 *   cotton or flax), stands bare (wheat as stubble, a pumpkin as its vine),
 *   and is gone five minutes later; another grows in its place as the
 *   point waits.
 * - Wool, cotton or flax is spun on a spinning wheel within three paces, one
 *   at a time; the wheel turns for six seconds and gives three balls of yarn
 *   for wool (one for tainted wool), six spools of thread for cotton or flax,
 *   of the colour of what was spun. A turning wheel is in use.
 * - Yarn or thread is woven on a loom, one at a time: four go on as the
 *   cloth takes shape, and the fifth finishes a bolt of cloth, of the fifth's
 *   colour. Each loom keeps how far its cloth has come.
 * - Scissors cut a bolt into fifty pieces of cloth, and cloth into bandages,
 *   keeping its colour: what is cut goes on a pile of that colour, never on
 *   one of another. They cut hides into as many pieces of leather, of the
 *   hides' own sort, where the hides lie (from Age of Shadows on only in the
 *   pack, 502437). They cut clothing and a tailor's armour too, in the pack
 *   (502437): what tailoring makes of a single material, two or more of it,
 *   is given back, half of what it took if a player made it and one if not,
 *   of its colour; what is of leather gives its own sort of leather. What
 *   takes nothing to make, or more than one thing, will not cut (502440), nor
 *   will an artifact that only has the look of something a tailor makes.
 *
 * From Stygian Abyss one on Laifem's shearing quest has Britannian wool of a
 * sheep too (game/quests/sa-quests.ts). Deliberately left out: twice the wool
 * on Felucca (a later publish's bonus). The wheels and looms are known by their graphics, whoever put them there (a house's
 * add-on, or staff). Offered as "cloth", and the fields as "crops".
 */

/** A spinning wheel at rest, each of which turns as the graphic after it. */
export const SPINNING_WHEELS: readonly number[] = [0x1015, 0x1019, 0x101c, 0x10a4];
export const TURNING_WHEELS: readonly number[] = SPINNING_WHEELS.map((graphic) => graphic + 1);
/** A loom's two halves: east-facing (0x1060 at its head, 0x105f a step south) and south-facing (0x1061 at its head, 0x1062 a step east). */
export const LOOMS: readonly number[] = [0x1060, 0x105f, 0x1061, 0x1062];
const LOOM_HEADS: Readonly<Record<number, { head: number; dx: number; dy: number }>> = {
  0x105f: { head: 0x1060, dx: 0, dy: -1 },
  0x1062: { head: 0x1061, dx: -1, dy: 0 },
};

export const WOOL = 0x0df8,
  TAINTED_WOOL = 0x101f,
  COTTON = 0x0df9;
export const FLAX: readonly number[] = [0x1a9c, 0x1a9d];
export const YARNS: readonly number[] = [0x0e1d, 0x0e1e, 0x0e1f];
export const THREAD = 0x0fa0,
  BOLT_OF_CLOTH = 0x0f95,
  CLOTH = 0x1766,
  UNCUT_CLOTH = 0x1767,
  // Cloth and uncut cloth turned the other way.
  CLOTH_TURNED = 0x1768,
  UNCUT_CLOTH_TURNED = 0x1765,
  BANDAGE = 0x0e21;
const DARK_YARN = 0x0e1d;
/** Hides as they are skinned, either way they lie, and the leather scissors make of them. */
const HIDES: readonly number[] = [0x1079, 0x1078];
const CUT_LEATHER = 0x1081;
/** The most one pile holds. */
const MOST_PILE = 60000;
const WOOLLY = 0xcf,
  SHORN = 0xdf;

/** What most picked plants look like for the minutes they have left. */
const PICKED = 0x0cb6;
/**
 * The crops of the farmers' fields: the spawn files' name for each, what it
 * is planted as, what it gives, and what it
 * looks like picked, where that is not bare ground.
 */
export const CROPS: Readonly<
  Record<
    string,
    {
      kind: string;
      plants: readonly number[];
      gives: readonly number[];
      picked?: readonly number[];
    }
  >
> = {
  farmablecotton: {
    kind: 'cotton plant',
    plants: [0x0c51, 0x0c52, 0x0c53, 0x0c54],
    gives: [COTTON],
  },
  farmableflax: { kind: 'flax plant', plants: [0x1a99, 0x1a9a, 0x1a9b], gives: FLAX },
  farmablewheat: {
    kind: 'wheat plant',
    plants: [0x0c55, 0x0c56, 0x0c57, 0x0c58],
    // A sheaf of wheat, for a flour mill (game/housing/addons-items.ts).
    gives: [0x1ebd],
    picked: [0x0dae, 0x0daf],
  },
  farmablecarrot: { kind: 'carrot plant', plants: [0x0c76], gives: [0x0c77, 0x0c78] },
  farmableonion: { kind: 'onion plant', plants: [0x0c6f], gives: [0x0c6d, 0x0c6e] },
  farmablecabbage: { kind: 'cabbage plant', plants: [PICKED], gives: [0x0c7b, 0x0c7c] },
  farmablelettuce: { kind: 'lettuce plant', plants: [PICKED], gives: [0x0c70, 0x0c71] },
  farmableturnip: {
    kind: 'turnip plant',
    plants: [0x0c61, 0x0c62, 0x0c63],
    gives: [0x0d39, 0x0d3a],
  },
  farmablepumpkin: {
    kind: 'pumpkin plant',
    plants: [0x0c5e, 0x0c5f, 0x0c60],
    gives: [0x0c6a, 0x0c6b, 0x0c6c],
    picked: [0x0c5e, 0x0c5f, 0x0c60],
  },
};

/** What spinning each fibre gives: so much of a graphic, and what is said. */
const SPUN: Readonly<Record<number, { graphic: number; amount: number; cliloc: number }>> = {
  [WOOL]: { graphic: DARK_YARN, amount: 3, cliloc: 1010576 }, // You put the balls of yarn in your backpack.
  [TAINTED_WOOL]: { graphic: DARK_YARN, amount: 1, cliloc: 1010574 }, // You put a ball of yarn in your backpack.
  [COTTON]: { graphic: THREAD, amount: 6, cliloc: 1010577 }, // You put the spools of thread in your backpack.
  [0x1a9c]: { graphic: THREAD, amount: 6, cliloc: 1010577 },
  [0x1a9d]: { graphic: THREAD, amount: 6, cliloc: 1010577 },
};

export interface Cloth {
  /** Shears a sheep with a blade. False if it is no sheep. */
  shear(by: Being, sheep: Being): boolean;
  /** Has someone spin wool, cotton or flax from their pack: they are asked for a wheel. */
  spin(by: Being, fibre: Thing): void;
  /** Has someone weave yarn or thread from their pack: they are asked for a loom. */
  weave(by: Being, material: Thing): void;
  /** Has someone use scissors: they are asked what to cut. */
  cut(by: Being, scissors: Thing): void;
  /** Whether scissors make anything of a thing: cloth, a bolt, hides, or clothing and a tailor's armour. */
  cuttable(thing: Thing): boolean;
  /** Cuts a thing in someone's pack as scissors would, with nothing said and no cursor (a salvage bag's): whether anything came of it. What is cut where it lies stays there. */
  snip(by: Being, thing: Thing): boolean;
}

export interface Crops {
  /** The spawn files' names for the crops this system grows. */
  kinds(): readonly string[];
  /** Plants a field for a spawn point's crops, and keeps it planted. False if it has none, or is already planted. */
  sow(point: {
    id: string;
    map: number;
    x: number;
    y: number;
    z: number;
    range: number;
    minDelay: number;
    maxDelay: number;
    entries: readonly { kind: string; max: number }[];
    /** Where its crops are planted, in place of the square of its range: its corners, each tile of it included (any spawn point's `area`). */
    area?: Rect;
  }): boolean;
  /** Takes every field away, plants and all. How many fields there were. */
  clear(): number;
  /** Each field's crop, as staff see it beside the spawners: how many it keeps, how many grow, and its spawn point's wait. */
  spawners(): {
    id: string;
    kind: string;
    count: number;
    standing: number;
    map: number;
    x: number;
    y: number;
    range: number;
    respawnSeconds: number;
  }[];
  /** Takes away a field's crop (a spawner's `id`), plants and all. True if there was such a one. */
  removeSpawn(id: string): boolean;
  /** Has someone pick a plant. */
  pick(by: Being, plant: Thing): void;
}

/** A rectangle by its corners, each tile of it included, in either order. */
interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A field's area as corners west-north and east-south, whichever shape it was kept in; undefined for one that says no tile. */
function rectOf(
  area: Field['area'],
): { x: number; y: number; width: number; height: number } | undefined {
  if (!area) return undefined;
  const [x1, y1, x2, y2] =
    'width' in area
      ? [area.x, area.y, area.x + area.width - 1, area.y + area.height - 1]
      : [area.x1, area.y1, area.x2, area.y2];
  if (![x1, y1, x2, y2].every(Number.isFinite)) return undefined;
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const width = Math.max(x1, x2) - x + 1;
  const height = Math.max(y1, y2) - y + 1;
  return width > 0 && height > 0 ? { x, y, width, height } : undefined;
}

interface Field {
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  minDelay: number;
  maxDelay: number;
  /**
   * Where its crops are planted: its corners. A field sown before 2026-12-15 may
   * keep its region's west and north edges, width and height instead (`rectOf`).
   */
  area?: Rect | { x: number; y: number; width: number; height: number };
  /** Each crop it grows, by its spawn-file name: how many at most, the plants standing, and when the next may be planted (seconds since 1970, which hold over a restart). */
  crops: Record<string, { max: number; plants: number[]; next: number }>;
}

export default system(
  'cloth',
  ({ engine, shard, store, settings, provide, use, every, onLogin }) => {
    const mine = settings({
      woolHours: {
        label: 'Time for a sheep to grow its wool again',
        type: 'number',
        default: 2,
        min: 0.1,
        max: 48,
        step: 0.1,
        unit: 'hours',
      },
      spinSeconds: {
        label: 'Time a spinning wheel turns',
        type: 'number',
        default: 6,
        min: 1,
        max: 60,
        unit: 'seconds',
      },
    });

    /**
     * Puts so many of something in a container, all of a colour: on a pile of
     * that very colour where there is one, and never on a pile of another
     * (which would lose the colour, or give it to the whole pile). What does
     * not pile up comes as so many things.
     */
    const putIn = (container: Thing, graphic: number, amount: number, hue: number): void => {
      if (!hue) return void container.add(graphic, amount);
      const pile = engine.stacks(graphic)
        ? container
            .contents()
            .find(
              (one) =>
                one.graphic === graphic &&
                one.hue === hue &&
                !one.questItem &&
                one.infused === undefined &&
                one.amount + amount <= MOST_PILE,
            )
        : undefined;
      if (pile) return pile.setAmount(pile.amount + amount);
      const before = new Set(container.contents().map((one) => one.serial));
      container.add(graphic, amount, { apart: true });
      for (const one of container.contents())
        if (!before.has(one.serial) && one.graphic === graphic) one.setHue(hue);
    };
    const inPack = (by: Being, thing: Thing): boolean =>
      thing.exists && by.pack !== undefined && thing.isWithin(by.pack);
    const near = (by: Being, thing: Thing, reach: number): boolean => {
      const spot = thing.spot;
      return (
        spot !== undefined &&
        thing.map === by.map &&
        by.distanceTo(spot) <= reach &&
        by.lineTo(thing)
      );
    };

    // ---- sheep ----------------------------------------------------------------

    /**
     * When each shorn sheep has its wool again, by serial, in milliseconds
     * since 1970. Sheep are saved, shorn or not, and the list with them: it
     * holds over a restart.
     */
    const shorn = (): Record<string, number> => store.get<Record<string, number>>('shorn') ?? {};
    const keepShorn = (all: Record<string, number>): void => store.set('shorn', all);
    // A list kept before sheep were saved names serials that were handed out again at a restart: those of
    // its start of the shard that are no longer sheep's are forgotten, and the list is of no one start after.
    {
      const run = store.get<number>('shornRun');
      if (run !== undefined) {
        const all = shorn();
        for (const serial of Object.keys(all))
          if (!shard.creature(Number(serial), 'sheep', run)) delete all[serial];
        keepShorn(all);
        store.delete('shornRun');
      }
    }

    function shear(by: Being, sheep: Being): boolean {
      if (sheep.isPlayer || sheep.kind !== 'sheep') return false;
      const ready = shorn()[String(sheep.serial)];
      if (sheep.body === SHORN || (ready !== undefined && Date.now() < ready)) {
        by.tellCliloc(500449, sheep); // This sheep is not yet ready to be shorn.
        return true;
      }
      by.give(WOOL, 1);
      by.tellCliloc(500452); // You place the gathered wool into your backpack.
      // Britannian wool for one on Laifem's first quest, from Stygian Abyss (game/quests/sa-quests.ts).
      use<{ sheared(by: Being): void }>('sa-quests')?.sheared(by);
      keepShorn({
        ...shorn(),
        [String(sheep.serial)]: Date.now() + mine.woolHours * 3600 * 1000,
      });
      sheep.setBody(SHORN);
      return true;
    }

    // The wool grows back; a sheep no longer in the world is forgotten.
    every(30, () => {
      const all = shorn();
      let changed = false;
      for (const [serial, ready] of Object.entries(all)) {
        const sheep = shard.creature(Number(serial), 'sheep');
        if (sheep && Date.now() < ready) continue;
        if (sheep && sheep.body === SHORN) sheep.setBody(WOOLLY);
        delete all[serial];
        changed = true;
      }
      if (changed) keepShorn(all);
    });

    // ---- spinning -------------------------------------------------------------

    /** What a turning wheel owes whoever was spinning on it, kept until they are back if they have left. */
    const owed = (): Record<
      string,
      { graphic: number; amount: number; hue: number; cliloc: number }[]
    > => store.get('owed') ?? {};
    const hand = (
      serial: number,
      made: { graphic: number; amount: number; hue: number; cliloc: number },
    ): void => {
      const who = shard.being(serial);
      if (!who?.pack) {
        store.set('owed', {
          ...owed(),
          [String(serial)]: [...(owed()[String(serial)] ?? []), made],
        });
        return;
      }
      putIn(who.pack, made.graphic, made.amount, made.hue);
      who.tellCliloc(made.cliloc);
    };
    onLogin((who) => {
      const due = owed()[String(who.serial)];
      if (!due) return;
      const rest = { ...owed() };
      delete rest[String(who.serial)];
      store.set('owed', rest);
      for (const made of due) hand(who.serial, made);
    });

    /**
     * The wheels turning, each with who is spinning on it and what it owes
     * them: saved as the spinning begins, so a spin cut short by a restart is
     * not lost. Any left turning when the server stopped come to rest again,
     * and what they owed is handed over (kept for the spinner's return, if
     * they are not in the game). A wheel kept by its serial alone (as they
     * were once kept) owes nothing.
     */
    interface Spinning {
      wheel: number;
      spinner: number;
      made: { graphic: number; amount: number; hue: number; cliloc: number };
    }
    const turning = (): (Spinning | number)[] => store.get<(Spinning | number)[]>('turning') ?? [];
    const wheelOf = (one: Spinning | number): number => (typeof one === 'number' ? one : one.wheel);
    const stopped = turning();
    store.set('turning', []);
    for (const one of stopped) {
      const wheel = shard.thing(wheelOf(one));
      if (wheel?.exists && TURNING_WHEELS.includes(wheel.graphic))
        engine.setGraphic(wheel, wheel.graphic - 1);
      if (typeof one !== 'number') hand(one.spinner, one.made);
    }

    function spin(by: Being, fibre: Thing): void {
      if (!inPack(by, fibre)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const spun = SPUN[fibre.graphic];
      if (!spun) return;
      by.tellCliloc(502655); // What spinning wheel do you wish to spin this on?
      by.pickThen(
        (picked) => {
          const wheel = picked?.thing;
          if (!fibre.exists) return;
          if (
            !wheel ||
            (!SPINNING_WHEELS.includes(wheel.graphic) && !TURNING_WHEELS.includes(wheel.graphic))
          )
            return by.tellCliloc(502658); // Use that on a spinning wheel.
          if (!near(by, wheel, 3)) return by.tellCliloc(500446); // That is too far away.
          if (!inPack(by, fibre)) return by.tellCliloc(1042001);
          if (TURNING_WHEELS.includes(wheel.graphic)) return by.tellCliloc(502656); // That spinning wheel is being used.
          const spinning: Spinning = {
            wheel: wheel.serial,
            spinner: by.serial,
            made: {
              graphic: spun.graphic,
              amount: spun.amount,
              hue: fibre.hue,
              cliloc: spun.cliloc,
            },
          };
          fibre.consume(1);
          engine.setGraphic(wheel, wheel.graphic + 1);
          store.set('turning', [...turning(), spinning]);
          engine.later(mine.spinSeconds, () => {
            // Handed over once only: at a restart before now, it was handed over as the server started.
            const left = turning();
            const mineNow = (one: Spinning | number): boolean =>
              typeof one !== 'number' &&
              one.wheel === spinning.wheel &&
              one.spinner === spinning.spinner;
            if (!left.some(mineNow)) return;
            if (wheel.exists && TURNING_WHEELS.includes(wheel.graphic))
              engine.setGraphic(wheel, wheel.graphic - 1);
            store.set(
              'turning',
              left.filter((one) => !mineNow(one)),
            );
            hand(spinning.spinner, spinning.made);
          });
        },
        undefined,
        { ground: false },
      );
    }

    // ---- weaving --------------------------------------------------------------

    /** The half of a loom that keeps how far its cloth has come: its head, where it stands beside the half picked. */
    function loomHead(half: Thing): Thing {
      const partner = LOOM_HEADS[half.graphic];
      const spot = half.spot;
      if (!partner || !spot || half.map === undefined) return half;
      return (
        shard
          .thingsAt({ map: half.map, x: spot.x + partner.dx, y: spot.y + partner.dy, z: spot.z })
          .find((one) => one.graphic === partner.head) ?? half
      );
    }

    function weave(by: Being, material: Thing): void {
      if (!inPack(by, material)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(500366); // Select a loom to use that on.
      by.pickThen(
        (picked) => {
          const half = picked?.thing;
          if (!material.exists) return;
          if (!half || !LOOMS.includes(half.graphic)) return by.tellCliloc(500367); // Try using that on a loom.
          if (!near(by, half, 3)) return by.tellCliloc(500446); // That is too far away.
          if (!inPack(by, material)) return by.tellCliloc(1042001);
          const loom = loomHead(half);
          const phase = Number(loom.data['phase'] ?? 0);
          const hue = material.hue;
          material.consume(1);
          if (phase < 4) {
            loom.set('phase', phase + 1);
            return by.tellCliloc(1010001 + phase); // the cloth taking shape, a step at a time
          }
          loom.set('phase', 0);
          if (by.pack) putIn(by.pack, BOLT_OF_CLOTH, 1, hue);
          by.tellCliloc(500368); // You create some cloth and put it in your backpack.
          engine.announce('craft.made', {
            ...engine.describe(by),
            trade: 'Weaving',
            item: 'bolt of cloth',
            graphic: BOLT_OF_CLOTH,
            amount: 1,
            exceptional: false,
          });
        },
        undefined,
        { ground: false },
      );
    }

    // ---- scissors -------------------------------------------------------------

    /**
     * What scissors make of something, by its graphic: so many of another for
     * each one. A bolt of cloth whichever way it lies (eight looks), cloth
     * either way it is folded, and uncut cloth either way.
     */
    const CUTS: Readonly<Record<number, { graphic: number; each: number }>> = {
      ...Object.fromEntries(
        [0, 1, 2, 3, 4, 5, 6, 7].map((turn) => [
          BOLT_OF_CLOTH + turn,
          { graphic: CLOTH, each: 50 },
        ]),
      ),
      [CLOTH]: { graphic: BANDAGE, each: 1 },
      [CLOTH_TURNED]: { graphic: BANDAGE, each: 1 },
      [UNCUT_CLOTH]: { graphic: BANDAGE, each: 1 },
      [UNCUT_CLOTH_TURNED]: { graphic: BANDAGE, each: 1 },
    };

    function cut(by: Being, scissors: Thing): void {
      by.tellCliloc(502434); // What should I use these scissors on?
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!scissors.exists) return;
          // From Age of Shadows on, aiming them at oneself has its own words.
          if (picked?.being?.is(by) && engine.era.atLeast('aos'))
            return by.tellCliloc(1062845 + Math.floor(Math.random() * 3));
          // A plague beast lord and its innards: its organs and veins cut open, its mutation core cut free
          // (game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts, which says and sounds it all).
          const dissection = engine.service<{
            scissor(
              by: Being,
              scissors: Thing,
              target: { being?: Being; thing?: Thing },
            ): boolean | undefined;
          }>('plague-beast-dissection');
          if (dissection?.scissor(by, scissors, { being: picked?.being, thing }) !== undefined)
            return;
          const into = thing ? CUTS[thing.graphic] : undefined;
          if (thing && thing.movable && HIDES.includes(thing.graphic)) return cutHides(by, thing);
          if (thing && !into && thing.movable && isClothing(thing)) return cutClothing(by, thing);
          if (!thing || !into || !thing.movable) return by.tellCliloc(502440); // Scissors can not be used on that to produce anything.
          if (
            !by.canReach(thing) ||
            (!thing.holder?.is(by) && thing.spot && by.distanceTo(thing.spot) > 2)
          )
            return by.tellCliloc(500446); // That is too far away.
          cutCloth(by, thing, into);
          by.sound(0x248);
        },
        undefined,
        { ground: false },
      );
    }

    /** Cloth or a bolt cut where it lies: in its container, or on the ground. */
    function cutCloth(by: Being, thing: Thing, into: { graphic: number; each: number }): void {
      const amount = Math.min(thing.amount, Math.floor(MOST_PILE / into.each));
      const hue = thing.hue;
      const container = thing.container;
      const spot =
        thing.spot && thing.map !== undefined ? { map: thing.map, ...thing.spot } : undefined;
      thing.consume(amount);
      if (container?.exists) putIn(container, into.graphic, amount * into.each, hue);
      else if (spot) {
        const made = shard.create(into.graphic, spot, amount * into.each);
        if (made && hue) made.setHue(hue);
      } else if (by.pack) putIn(by.pack, into.graphic, amount * into.each, hue);
    }

    /** Whether scissors make anything of a thing: cloth, a bolt, hides, or clothing and a tailor's armour. */
    const cuttable = (thing: Thing): boolean =>
      thing.movable &&
      (CUTS[thing.graphic] !== undefined || HIDES.includes(thing.graphic) || isClothing(thing));

    /** Cuts a thing in someone's pack as scissors would, with nothing said and no cursor (a salvage bag's): whether anything came of it. */
    function snip(by: Being, thing: Thing): boolean {
      if (!thing.exists || !thing.movable || !by.pack || !thing.isWithin(by.pack)) return false;
      if (HIDES.includes(thing.graphic)) return cutHides(by, thing, true);
      const into = CUTS[thing.graphic];
      if (into) {
        cutCloth(by, thing, into);
        return true;
      }
      return isClothing(thing) && cutClothing(by, thing, true);
    }

    /**
     * Hides cut into leather of their own sort, a piece for each, where they
     * lie: in their container, or on the ground. From Age of Shadows on only
     * in the pack. With `quiet` nothing is said or heard. Whether they were cut.
     */
    function cutHides(by: Being, hides: Thing, quiet = false): boolean {
      const no = (cliloc: number): false => {
        if (!quiet) by.tellCliloc(cliloc);
        return false;
      };
      if (engine.era.atLeast('aos') && !(by.pack && hides.isWithin(by.pack))) return no(502437); // Items you wish to cut must be in your backpack.
      if (
        !by.canReach(hides) ||
        (!hides.holder?.is(by) && hides.spot && by.distanceTo(hides.spot) > 2)
      )
        return no(500446); // That is too far away.
      const sort = materialOf(hides);
      const leather = sort?.sort === 'leather' ? leatherKind(sort.name) : CUT_LEATHER;
      const amount = hides.amount;
      const [hue, infused, container] = [hides.hue, hides.infused, hides.container];
      const spot =
        hides.spot && hides.map !== undefined ? { map: hides.map, ...hides.spot } : undefined;
      hides.consume(amount);
      const into = container?.exists ? container : spot ? undefined : by.pack;
      // Plain hides of a colour keep it; a coloured leather is its own kind, of its own colour.
      if (typeof leather === 'number' && hue && into && infused === undefined)
        putIn(into, leather, amount, hue);
      else {
        const made = into
          ? into.add(leather, amount, infused !== undefined ? { infused } : undefined)
          : spot && shard.create(leather, spot, amount);
        if (made && infused !== undefined && made.infused === undefined) made.setInfused(infused);
        if (made && typeof leather === 'number' && hue && !into) made.setHue(hue);
      }
      if (!quiet) by.sound(0x248);
      return true;
    }

    /** What scissors cut back into what it was made of: clothing and a tailor's armour, worn, and a tailor's recipe. */
    const isClothing = (thing: Thing): boolean =>
      thing.wornOn !== undefined && !thing.arms?.weapon && tailored(thing) !== undefined;
    /** The tailor's recipe a thing was made by: the one that names its very kind, else the plain thing's; none for an artifact that only looks like one. */
    const tailored = (thing: Thing) => {
      const made = (engine.crafts()['Tailoring']?.recipes ?? []).filter(
        (recipe) =>
          recipe.graphic === thing.graphic || recipe.alsoGraphics?.includes(thing.graphic),
      );
      return (
        made.find((recipe) => recipe.label === thing.kind) ??
        (thing.data['artifact'] === true ? undefined : made[0])
      );
    };

    /** Cuts a piece of clothing back into what it was made of. With `quiet` nothing is said or heard. Whether it was cut. */
    function cutClothing(by: Being, thing: Thing, quiet = false): boolean {
      const no = (cliloc: number): false => {
        if (!quiet) by.tellCliloc(cliloc);
        return false;
      };
      if (!by.pack || !thing.isWithin(by.pack)) return no(502437); // Items you wish to cut must be in your backpack.
      const need = tailored(thing)?.needs;
      if (!need || need.length !== 1 || (need[0]?.amount ?? 0) < 2) return no(502440); // Scissors can not be used on that to produce anything.
      const [what] = need;
      if (!what) return false;
      const each = thing.data['crafted'] === true ? Math.floor(what.amount / 2) : 1;
      const amount = Math.min(thing.amount, Math.floor(MOST_PILE / each));
      const hue = thing.hue;
      const leather =
        typeof thing.data['material'] === 'string'
          ? LEATHERS.find((one) => one.name === thing.data['material'])
          : undefined;
      thing.consume(amount);
      // A coloured leather is its own kind, of its own colour; anything else keeps the colour of what was cut.
      if (leather) by.pack.add(leatherKind(leather.name), amount * each);
      else putIn(by.pack, what.graphics[0] ?? CLOTH, amount * each, hue);
      if (!quiet) by.sound(0x248);
      return true;
    }

    provide('cloth', { shear, spin, weave, cut, cuttable, snip } satisfies Cloth);

    // ---- the fields -----------------------------------------------------------

    const fields = (): Record<string, Field> => store.get<Record<string, Field>>('fields') ?? {};
    const between = (low: number, high: number): number =>
      low + Math.random() * Math.max(0, high - low);

    /** Plants one of a crop somewhere in a field, as a plant nobody can lift. */
    function plant(field: Field, name: string): number | undefined {
      const crop = CROPS[name];
      if (!crop) return undefined;
      // Its area, or the square of its range, kept to the map: a few points' areas reach over its edge.
      const area = rectOf(field.area);
      const size = engine.mapSize(field.map);
      const west = Math.max(0, area ? area.x : field.x - field.range);
      const north = Math.max(0, area ? area.y : field.y - field.range);
      const east = Math.min(size.width - 1, area ? area.x + area.width - 1 : field.x + field.range);
      const south = Math.min(
        size.height - 1,
        area ? area.y + area.height - 1 : field.y + field.range,
      );
      if (east < west || south < north) return undefined;
      for (let tries = 0; tries < 10; tries++) {
        const x = west + Math.floor(Math.random() * (east - west + 1));
        const y = north + Math.floor(Math.random() * (south - north + 1));
        const z =
          engine.standableZ({ map: field.map, x, y }) ??
          (engine.groundAt({ map: field.map, x, y }) ? undefined : field.z);
        if (z === undefined) continue;
        const made = shard.create(crop.kind, { map: field.map, x, y, z });
        if (!made) return undefined;
        made.setFixed(true);
        engine.setGraphic(
          made,
          crop.plants[Math.floor(Math.random() * crop.plants.length)] ?? made.graphic,
        );
        return made.serial;
      }
      return undefined;
    }

    function sow(point: Parameters<Crops['sow']>[0]): boolean {
      const all = fields();
      const grown = point.entries.filter(
        (entry) => CROPS[entry.kind.toLowerCase().replaceAll(' ', '')] !== undefined,
      );
      if (grown.length === 0 || all[point.id]) return false;
      const field: Field = {
        map: point.map,
        x: point.x,
        y: point.y,
        z: point.z,
        range: Math.max(1, point.range),
        minDelay: point.minDelay,
        maxDelay: point.maxDelay,
        ...(point.area ? { area: { ...point.area } } : {}),
        crops: {},
      };
      // Planted full at first, as a spawner is when it is first raised.
      for (const entry of grown) {
        const name = entry.kind.toLowerCase().replaceAll(' ', '');
        const plants: number[] = [];
        for (let i = 0; i < entry.max; i++) {
          const made = plant(field, name);
          if (made !== undefined) plants.push(made);
        }
        field.crops[name] = { max: entry.max, plants, next: 0 };
      }
      store.set('fields', { ...all, [point.id]: field });
      return true;
    }

    function clear(): number {
      const all = fields();
      for (const field of Object.values(all))
        for (const crop of Object.values(field.crops))
          for (const serial of crop.plants) shard.thing(serial)?.remove();
      store.set('fields', {});
      return Object.keys(all).length;
    }

    // Each field is kept planted: a plant a while after the last, as its spawn point waits. A picked plant goes after five minutes.
    every(5, () => {
      const all = fields();
      if (Object.keys(all).length === 0) return;
      const now = engine.wallClock();
      for (const field of Object.values(all)) {
        for (const [name, crop] of Object.entries(field.crops)) {
          crop.plants = crop.plants.filter((serial) => {
            const one = shard.thing(serial);
            const picked = Number(one?.data['pickedAt'] ?? 0);
            if (one?.exists && picked > 0 && Date.now() - picked >= 5 * 60 * 1000) one.remove();
            // One planted nowhere (a field's area misread before 2026-12-15) cannot be saved: it goes, and another grows.
            // One in a hand or a container has no spot, and is left alone.
            const at = one?.spot;
            if (one?.exists && at && (!Number.isFinite(at.x) || !Number.isFinite(at.y)))
              one.remove();
            return one?.exists === true;
          });
          // A picked plant is no longer the field's: another grows in its place as the point waits.
          const growing = crop.plants.filter((serial) => !shard.thing(serial)?.data['pickedAt']);
          if (growing.length >= crop.max || now < crop.next) continue;
          const made = plant(field, name);
          if (made !== undefined) crop.plants.push(made);
          crop.next = now + between(field.minDelay, field.maxDelay);
        }
      }
      store.set('fields', all);
    });

    function pick(by: Being, plant: Thing): void {
      const crop = Object.values(CROPS).find((one) => one.kind === plant.kind);
      const spot = plant.spot;
      if (!crop || !spot || plant.map === undefined || plant.container) return;
      if (by.map !== plant.map || by.distanceTo(spot) > 2 || !by.lineTo(plant))
        return by.tellCliloc(1019045, by); // I can't reach that.
      if (plant.data['pickedAt']) return;
      plant.set('pickedAt', Date.now());
      // Its field grows another in its place as the point waits, from now.
      const all = fields();
      for (const field of Object.values(all))
        for (const grown of Object.values(field.crops))
          if (grown.plants.includes(plant.serial)) {
            grown.next = Math.max(
              grown.next,
              engine.wallClock() + between(field.minDelay, field.maxDelay),
            );
            store.set('fields', all);
          }
      const bare = crop.picked ?? [PICKED];
      engine.setGraphic(plant, bare[Math.floor(Math.random() * bare.length)] ?? PICKED);
      shard.create(crop.gives[Math.floor(Math.random() * crop.gives.length)] ?? COTTON, {
        map: plant.map,
        ...spot,
      });
      engine.later(5 * 60, () => plant.exists && plant.remove());
    }

    function spawners(): ReturnType<Crops['spawners']> {
      return Object.entries(fields()).flatMap(([id, field]) =>
        Object.entries(field.crops).map(([name, crop]) => ({
          id: `crops:${id}:${name}`,
          kind: name,
          count: crop.max,
          standing: crop.plants.filter((serial) => {
            const one = shard.thing(serial);
            return one?.exists === true && !one.data['pickedAt'];
          }).length,
          map: field.map,
          x: field.x,
          y: field.y,
          range: field.range,
          respawnSeconds: Math.round((field.minDelay + field.maxDelay) / 2),
        })),
      );
    }

    function removeSpawn(spawnerId: string): boolean {
      const [, id = '', name = ''] = /^crops:(.+):([a-z]+)$/.exec(spawnerId) ?? [];
      const all = fields();
      const field = all[id];
      const crop = field?.crops[name];
      if (!field || !crop) return false;
      for (const serial of crop.plants) shard.thing(serial)?.remove();
      delete field.crops[name];
      if (Object.keys(field.crops).length === 0) delete all[id];
      store.set('fields', all);
      return true;
    }

    provide('crops', {
      kinds: () => Object.keys(CROPS),
      sow,
      clear,
      pick,
      spawners,
      removeSpawn,
    } satisfies Crops);
  },
  "Cloth: shearing sheep, the crops of the farmers' fields (wheat, vegetables, cotton and flax), spinning on a wheel, weaving bolts on a loom, and cutting cloth with scissors.",
);
