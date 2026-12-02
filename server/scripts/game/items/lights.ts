import {
  client,
  item,
  system,
  type Being,
  type ItemKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Houses } from '../housing/houses.ts';

/**
 * Lights that are lit and put out: candles, lanterns and torches, candelabras
 * and their stands, the heating stand, skull candles, hanging lanterns, lamp
 * posts, wall sconces and wall torches, Samurai Empire's paper and hanging
 * lanterns, and the later lamps. Every item of a light's look is that light,
 * however it came to be (made by a tinker, bought, placed in the world's
 * decoration), and each is known by its looks: unlit, lit, and the other
 * looks of the same light (the frames of a flame, a second way of facing).
 *
 * - Double-clicked from within two paces, an unlit light is lit and a lit
 *   one put out, each with its sound (0x47 and 0x3BE; a torch 0x54 and
 *   0x4BB). Lit, it gives light as the client draws it for that look, on the
 *   ground or in the hand.
 * - A candle, lantern or torch lit from the pack is taken in the left hand
 *   ("You put the candle in your left hand.", 502969; the torch 502971; a
 *   pile of torches gives one, and the rest stay in the pack, 502970); with
 *   the hand full it stays as it is (502449). Put into a container lit (its
 *   bearer's corpse too), it goes out.
 * - A light locked down in a house is for the friends of the house (from Age
 *   of Shadows on, as its access is: friends at first; 1061637 to others).
 *   One fixed in place outside any house, as the world's decoration sets its
 *   lamps, is staff's alone to light or put out: they come lit, but where
 *   the decoration files say a light stands unlit.
 * - The game lets its lights burn for ever. A setting, off by default, has
 *   them burn out as they could in its first days (a candle or lantern after
 *   20 minutes alight, a torch after 30, the standing candles and the heating
 *   stand after 25, the King's Collection lamps after an hour): then it goes
 *   out with a hiss (0x4B8) and is never lit again. What is left of its time
 *   is kept as it is put out, and across a restart.
 *
 * The event lights with a kind of their own (the holiday wall art and sign,
 * the Artisan Festival's lanterns, the Ter Mur style candelabra, the Lantern
 * of Light, the library friend lantern) keep their own scripts.
 */

/** One light's looks: unlit, lit, and other looks of it lit (which go out to `unlit`) or unlit. */
interface Looks {
  unlit: number;
  lit: number;
  alsoLit?: readonly number[];
  alsoUnlit?: readonly number[];
}

interface Light {
  name: string;
  looks: readonly Looks[];
  /** Taken in hand to be lit, and what is said then. */
  hand?: { cliloc?: number };
  /** Its sounds lit and put out, where not 0x47 and 0x3BE. */
  sounds?: readonly [lit: number, unlit: number];
  /** Minutes it burns before it burns out, where lights burn out (the setting). */
  burns?: number;
  since?: 'se' | 'sa' | 'hs' | 'tol';
}

const LIT_SOUND = 0x47;
const UNLIT_SOUND = 0x3be;
const BURNT_OUT_SOUND = 0x4b8;

export const LIGHTS: readonly Light[] = [
  // Carried in the hand.
  {
    name: 'candle',
    looks: [{ unlit: 0xa28, lit: 0xa0f, alsoLit: [0xa10, 0xa11] }],
    hand: { cliloc: 502969 }, // You put the candle in your left hand.
    burns: 20,
  },
  {
    name: 'torch',
    looks: [{ unlit: 0xf6b, lit: 0xa12, alsoLit: [0xa13, 0xa14], alsoUnlit: [0xf64] }],
    hand: { cliloc: 502971 }, // You put the torch in your left hand.
    sounds: [0x54, 0x4bb],
    burns: 30,
  },
  {
    name: 'lantern',
    looks: [
      { unlit: 0xa25, lit: 0xa22, alsoLit: [0xa23, 0xa24] },
      { unlit: 0xa18, lit: 0xa15, alsoLit: [0xa16, 0xa17] },
    ],
    hand: {},
    burns: 20,
  },
  // Standing candles and candelabras.
  { name: 'candelabra', looks: [{ unlit: 0xa27, lit: 0xb1d, alsoLit: [0xb1e, 0xb1f] }] },
  { name: 'candelabra stand', looks: [{ unlit: 0xa29, lit: 0xb26, alsoLit: [0xb27] }] },
  {
    name: 'large candle',
    looks: [{ unlit: 0xa26, lit: 0xb1a, alsoLit: [0xb1b, 0xb1c] }],
    burns: 25,
  },
  {
    name: 'long candle',
    looks: [{ unlit: 0x1433, lit: 0x1430, alsoLit: [0x1431, 0x1432] }],
    burns: 30,
  },
  {
    name: 'short candle',
    looks: [{ unlit: 0x142f, lit: 0x142c, alsoLit: [0x142d, 0x142e] }],
    burns: 25,
  },
  {
    name: 'skull candle',
    looks: [
      { unlit: 0x1853, lit: 0x1854, alsoLit: [0x1855, 0x1856] },
      { unlit: 0x1857, lit: 0x1858 },
    ],
    burns: 25,
  },
  { name: 'heating stand', looks: [{ unlit: 0x1849, lit: 0x184a }], burns: 25 },
  // Hung, or standing in the streets.
  { name: 'hanging lantern', looks: [{ unlit: 0xa1d, lit: 0xa1a, alsoLit: [0xa1b, 0xa1c] }] },
  {
    name: 'lamp post',
    looks: [
      { unlit: 0xb21, lit: 0xb20 },
      { unlit: 0xb23, lit: 0xb22 },
      { unlit: 0xb25, lit: 0xb24 },
    ],
  },
  {
    name: 'wall sconce',
    looks: [
      { unlit: 0x9fb, lit: 0x9fd, alsoLit: [0x9fe, 0x9ff] },
      { unlit: 0xa00, lit: 0xa02, alsoLit: [0xa03, 0xa04] },
    ],
  },
  {
    name: 'wall torch',
    looks: [
      { unlit: 0xa05, lit: 0xa07, alsoLit: [0xa08, 0xa09] },
      { unlit: 0xa0a, lit: 0xa0c, alsoLit: [0xa0d, 0xa0e] },
    ],
  },
  // Samurai Empire's, which carpenters and tinkers make; a hanging lantern keeps the way it faces.
  { name: 'paper lantern', looks: [{ unlit: 0x24be, lit: 0x24bd }], since: 'se' },
  { name: 'round paper lantern', looks: [{ unlit: 0x24ca, lit: 0x24c9 }], since: 'se' },
  { name: 'shoji lantern', looks: [{ unlit: 0x24bc, lit: 0x24bb }], since: 'se' },
  {
    name: 'red hanging lantern',
    looks: [
      { unlit: 0x24c2, lit: 0x24c1 },
      { unlit: 0x24c4, lit: 0x24c3 },
    ],
    since: 'se',
  },
  {
    name: 'white hanging lantern',
    looks: [
      { unlit: 0x24c6, lit: 0x24c5 },
      { unlit: 0x24c8, lit: 0x24c7 },
    ],
    since: 'se',
  },
  // The flaming scarecrow of the Halloweens, which the Sorcerer's Dungeon's camp has lit.
  {
    name: 'flaming scarecrow',
    looks: [
      { unlit: 0x9f33, lit: 0x9f34 },
      { unlit: 0x9f39, lit: 0x9f3a },
    ],
    since: 'sa',
  },
  // The King's Collection's lamps (High Seas), each facing south or east.
  {
    name: 'dragon lamp',
    looks: [
      { unlit: 0x4c4c, lit: 0x4c4d },
      { unlit: 0x4c4e, lit: 0x4c4f },
    ],
    burns: 60,
    since: 'hs',
  },
  { name: 'stained glass lamp', looks: [{ unlit: 0x4c50, lit: 0x4c51 }], burns: 60, since: 'hs' },
  {
    name: 'tall double lamp',
    looks: [
      { unlit: 0x4c56, lit: 0x4c57 },
      { unlit: 0x4c58, lit: 0x4c59 },
    ],
    burns: 60,
    since: 'hs',
  },
  {
    name: 'bird lamp',
    looks: [
      { unlit: 0x4c44, lit: 0x4c45 },
      { unlit: 0x4c46, lit: 0x4c47 },
    ],
    since: 'hs',
  },
  {
    name: 'dragon lantern',
    looks: [
      { unlit: 0x4c40, lit: 0x4c41 },
      { unlit: 0x4c42, lit: 0x4c43 },
    ],
    since: 'hs',
  },
  {
    name: 'koi lamp',
    looks: [
      { unlit: 0x4c48, lit: 0x4c49 },
      { unlit: 0x4c4a, lit: 0x4c4b },
    ],
    since: 'hs',
  },
  {
    name: 'tall lamp',
    looks: [
      { unlit: 0x4c52, lit: 0x4c53 },
      { unlit: 0x4c54, lit: 0x4c55 },
    ],
    since: 'hs',
  },
  // Time of Legends' gypsy wagon lamp.
  {
    name: 'gypsy wagon lamp',
    looks: [
      { unlit: 0x9d36, lit: 0x9d34 },
      { unlit: 0x9d37, lit: 0x9d35 },
    ],
    burns: 60,
    since: 'tol',
  },
];

/** Each look of a light: the light, the look it has lit and unlit, and whether this look is a lit one. */
const BY_LOOK = new Map<number, { light: Light; lit: number; unlit: number; isLit: boolean }>();
for (const light of LIGHTS)
  for (const { unlit, lit, alsoLit = [], alsoUnlit = [] } of light.looks) {
    for (const look of [lit, ...alsoLit]) BY_LOOK.set(look, { light, lit, unlit, isLit: true });
    for (const look of [unlit, ...alsoUnlit])
      BY_LOOK.set(look, { light, lit, unlit, isLit: false });
  }

/** The light a look is, if it is one's. */
export const lightOf = (graphic: number): Light | undefined => BY_LOOK.get(graphic)?.light;
/** Whether a thing is a light, lit. */
export const isLit = (thing: Thing): boolean => BY_LOOK.get(thing.graphic)?.isLit === true;

/** What the lights system offers (`use('lights')`). */
export interface Lights {
  /** A light double-clicked: lit or put out, if whoever used it may. */
  use(light: Thing, by: Being): void;
  /** Lights it where it is: false if it is no light, is lit already, or has burnt out. */
  ignite(light: Thing): boolean;
  /** Puts it out where it is: false if it is no light, or is not lit. */
  douse(light: Thing): boolean;
}

/** Where a thing is in the world: its own spot, its holder's, or that of what it lies in. */
function whereIs(thing: Thing): Required<Spot> | undefined {
  for (let at: Thing | undefined = thing; at; at = at.container) {
    if (at.holder) return { map: at.holder.map, x: at.holder.x, y: at.holder.y, z: at.holder.z };
    if (at.spot) return { map: at.map ?? 0, x: at.spot.x, y: at.spot.y, z: at.spot.z ?? 0 };
  }
  return undefined;
}

const kinds: ItemKind[] = LIGHTS.map((light) => {
  const [first, ...rest] = light.looks.flatMap(({ unlit, lit, alsoLit = [], alsoUnlit = [] }) => [
    unlit,
    lit,
    ...alsoLit,
    ...alsoUnlit,
  ]);
  return item(light.name, {
    graphic: first!,
    alsoGraphics: rest,
    everyOne: true,
    ...(light.since ? { since: light.since } : {}),
    onUse: (thing, by) => thing.engine.service<Lights>('lights')?.use(thing, by),
  });
});

const lights = system(
  'lights',
  ({ engine, settings, store, provide, every, after, onStore, onDeath, shard }) => {
    const mine = settings({
      burnOut: {
        label: 'Lights burn out',
        help: 'The game lets its lights burn for ever. On, a candle, lantern or torch, a standing candle, the heating stand and the later lamps burn out after their time alight (20 minutes to an hour) and are never lit again.',
        type: 'boolean',
        default: false,
      },
    });

    /** The lights burning out, by serial: when each does, by the wall clock. */
    const burning = (): Record<string, number> =>
      store.get<Record<string, number>>('burning') ?? {};
    const keep = (serial: number, until: number | undefined): void => {
      const now = { ...burning() };
      if (until === undefined) delete now[String(serial)];
      else now[String(serial)] = until;
      if (Object.keys(now).length === 0) store.delete('burning');
      else store.set('burning', now);
    };

    function sound(light: Thing, id: number): void {
      const at = whereIs(light);
      if (at) engine.soundAt(at, id);
    }

    function ignite(light: Thing): boolean {
      const looks = BY_LOOK.get(light.graphic);
      if (!looks || looks.isLit || light.data['burntOut'] === true) return false;
      sound(light, looks.light.sounds?.[0] ?? LIT_SOUND);
      engine.setGraphic(light, looks.lit);
      if (mine.burnOut && looks.light.burns !== undefined) {
        const left = Number(light.data['burnLeft'] ?? looks.light.burns * 60);
        const until = engine.wallClock() + Math.max(0, left);
        light.set('burnsUntil', until);
        keep(light.serial, until);
      }
      return true;
    }

    /** Puts a light out; `burnt` when its time is up, never to be lit again. */
    function putOut(light: Thing, burnt = false): boolean {
      const looks = BY_LOOK.get(light.graphic);
      if (!looks || !looks.isLit) return false;
      engine.setGraphic(light, looks.unlit);
      const until = light.data['burnsUntil'];
      if (burnt) {
        light.set('burntOut', true);
        light.set('burnLeft', undefined);
      } else if (typeof until === 'number')
        light.set('burnLeft', Math.max(0, until - engine.wallClock()));
      light.set('burnsUntil', undefined);
      keep(light.serial, undefined);
      sound(light, burnt ? BURNT_OUT_SOUND : (looks.light.sounds?.[1] ?? UNLIT_SOUND));
      return true;
    }

    /** Whether someone may light or put out a light where it is: nothing said where the game says nothing. */
    function may(light: Thing, by: Being): boolean {
      if (by.isStaff) return true;
      // Carried: the bearer's own, not a vendor's wares nor another's.
      if (light.holder) return light.holder.is(by);
      const at = whereIs(light);
      const house = at ? engine.houseAt(at) : undefined;
      // Fixed in place out of any house: the world's own lamps.
      if (!house) return !light.fixed;
      if (light.data['lockedDown'] === undefined) return true;
      const houses = engine.service<Houses>('houses');
      const allowed = engine.era.atLeast('aos')
        ? (houses?.lockedAccess(by, light, 'friend') ?? true)
        : (houses?.befriends(by, house.serial) ?? true);
      if (!allowed) by.tellCliloc(1061637, light); // You are not allowed to access this.
      return allowed;
    }

    /** A hand light lit from the pack: taken in hand first, one of a pile. */
    function takeInHand(light: Thing, by: Being, hand: { cliloc?: number }): void {
      const layer = light.wornOn ?? 2;
      const taken = by.worn().find((one) => one.layer === layer);
      if (taken || engine.forbidden('equip', by, light) !== undefined) return by.tellCliloc(502449); // You cannot hold this item.
      const rest = light.amount > 1 ? light.split(light.amount - 1) : undefined;
      if (!by.putOn(light, layer)) {
        // Put back together as it was.
        if (rest) {
          light.setAmount(light.amount + rest.amount);
          rest.remove();
        }
        return by.tellCliloc(502449);
      }
      if (hand.cliloc !== undefined) by.tellCliloc(hand.cliloc);
      if (rest) by.tellCliloc(502970); // You put the remaining unlit torches into your backpack.
      ignite(light);
    }

    function use(light: Thing, by: Being): void {
      const looks = BY_LOOK.get(light.graphic);
      if (!looks || light.data['burntOut'] === true) return;
      const at = whereIs(light);
      if (!at || by.distanceTo(at) > 2) return;
      if (!may(light, by)) return;
      if (looks.isLit) {
        putOut(light);
        return;
      }
      // In the pack, a hand light is taken in hand to be lit.
      const inPack = light.holder !== undefined && light.container !== undefined;
      if (looks.light.hand && inPack && light.holder!.is(by))
        takeInHand(light, by, looks.light.hand);
      else ignite(light);
    }

    provide('lights', { use, ignite, douse: (light: Thing) => putOut(light) } satisfies Lights);

    // A hand light put into a container lit goes out: by hand, or into its bearer's corpse.
    const putAway = (thing: Thing): void => {
      const looks = BY_LOOK.get(thing.graphic);
      if (looks?.isLit && looks.light.hand) putOut(thing);
    };
    onStore((_by, thing) => putAway(thing));
    onDeath((victim) => {
      const where = { map: victim.map, x: victim.x, y: victim.y, z: victim.z };
      after(0, () => {
        for (const corpse of shard.thingsAt(where))
          if (corpse.graphic === client.corpse) corpse.contents().forEach(putAway);
      });
    });

    // Lights alight burn out as their time comes, while the setting is on.
    every(5, () => {
      const now = burning();
      const serials = Object.keys(now);
      if (serials.length === 0 || !mine.burnOut) return;
      const clock = engine.wallClock();
      for (const serial of serials) {
        const light = shard.thing(Number(serial));
        if (!light || !isLit(light) || light.data['burnsUntil'] === undefined) {
          keep(Number(serial), undefined);
          continue;
        }
        if (clock >= now[serial]!) putOut(light, true);
      }
    });
  },
  'Lights lit and put out (candles, lanterns, torches, candelabras, lamps and the rest), and, where a setting has it, burning out.',
);

export default [...kinds, lights];
