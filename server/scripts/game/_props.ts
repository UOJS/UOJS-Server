import type { Being, Engine, Thing } from '@uojs/server/scripting';
import { buffIcons, hideBuffs } from './combat/_buff-icons.ts';

/**
 * The properties staff read and change by name: what [get and [set know,
 * and what [props and the panel's Properties offer to set. Not a system: a
 * file whose name begins with an underscore is a helper for the scripts
 * beside it (staff.ts, props.ts).
 */

/** Whole numbers in decimal or 0x hex; anything else is not a number. */
export function int(text: string | undefined): number | undefined {
  // A number in decimal or hex; or as a hue is shown, "1153 (0x481)", which is the first.
  const said = text?.trim().match(/^(0x[0-9a-f]+|-?\d+)(\s*\(0x[0-9a-f]+\))?$/i);
  return said ? Number(said[1]) : undefined;
}
export const hex = (n: number): string => `0x${n.toString(16)}`;
/**
 * What [get reads and [set changes: not every property there is, but the
 * short list staff need of a mobile or an item in these eras, each checked
 * as it is set.
 */
export interface BeingProp {
  get(who: Being): string | number | boolean;
  /** Sets it from what was typed: why not, or nothing when it was set. */
  set?(who: Being, value: string): string | undefined;
  /** Whether this one may have it set, where only some may: offered for setting only to them. */
  settableFor?(who: Being): boolean;
}
export interface ThingProp {
  get(thing: Thing): string | number | boolean;
  set?(thing: Thing, value: string): string | undefined;
}
export const whole = (
  value: string,
  least: number,
  most: number,
  then: (n: number) => void,
): string | undefined => {
  const n = int(value);
  if (n === undefined || n < least || n > most)
    return `That must be a whole number from ${least} to ${most}.`;
  then(n);
  return undefined;
};
export const yesNo = (value: string, then: (on: boolean) => void): string | undefined => {
  if (!/^(true|false)$/i.test(value)) return 'That must be true or false.';
  then(value.toLowerCase() === 'true');
  return undefined;
};
/** Where to, as typed for a location: x and y, and z if said. */
interface Place {
  x: number;
  y: number;
  z?: number;
  map: number;
}
/** A spot typed as "x, y" or "x, y, z": its numbers, or why not. */
function spotTyped(value: string): { x: number; y: number; z?: number } | string {
  const parts = value
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((part) => int(part));
  if ((parts.length !== 2 && parts.length !== 3) || parts.some((n) => n === undefined))
    return 'Type the spot as x, y or x, y, z.';
  const [x, y, z] = parts as number[];
  return { x: x!, y: y!, ...(z === undefined ? {} : { z }) };
}
/** A map by its number or its name, of those the world has open: its number, or why not. */
function mapTyped(engine: Engine, value: string): number | string {
  const said = value.trim().toLowerCase();
  // As the map line says it: "Trammel (1)".
  const n = int(said.match(/\((\d+)\)$/)?.[1] ?? said);
  const name = said.replace(/\s*\(\d+\)$/, '');
  const found = engine
    .maps()
    .find((one) => one.open && (one.id === n || one.name.toLowerCase() === name));
  return found ? found.id : `The world has no map "${value.trim()}" open.`;
}
/** Why a spot is not one to go to on its map, or nothing when it is. */
function offTheMap(engine: Engine, to: Place): string | undefined {
  const map = engine.maps().find((one) => one.id === to.map && one.open);
  if (!map) return `The world has no map ${to.map} open.`;
  if (to.x < 0 || to.y < 0 || to.x >= map.width || to.y >= map.height)
    return `That is off the map: ${map.name} is ${map.width} by ${map.height} tiles.`;
  if (to.z !== undefined && (to.z < -128 || to.z > 127)) return 'Z must be from -128 to 127.';
  return undefined;
}
/**
 * Moves someone to a spot, through the world's own teleporting (those who
 * see them are told, a player's client is sent the new map): at the height
 * said, else where one could stand there, else on the surface.
 */
function moveBeing(who: Being, to: Place): string | undefined {
  const { engine } = who;
  const off = offTheMap(engine, to);
  if (off) return off;
  const z = to.z ?? engine.standableZ({ x: to.x, y: to.y, map: to.map });
  return engine.teleport(who, { x: to.x, y: to.y, map: to.map, ...(z === undefined ? {} : { z }) })
    ? undefined
    : 'They could not be moved there.';
}
/** Why a thing is not one to move by its location: it is carried, or in a container. */
function notLying(thing: Thing): string | undefined {
  if (thing.spot && thing.map !== undefined) return undefined;
  if (thing.holder)
    return `It is carried by ${thing.holder.name}: only what lies in the world is moved by its location.`;
  if (thing.container)
    return `It is in ${thing.container.name}: only what lies in the world is moved by its location.`;
  return 'It is not in the world.';
}
/** Moves something lying in the world to another spot, through the item index: at the height said, else where one could stand there, else at its own height. */
function moveThing(thing: Thing, to: Place): string | undefined {
  const off = offTheMap(thing.engine, to);
  if (off) return off;
  const z =
    to.z ?? thing.engine.standableZ({ x: to.x, y: to.y, map: to.map }) ?? thing.spot?.z ?? 0;
  return thing.place({ x: to.x, y: to.y, z, map: to.map })
    ? undefined
    : 'It could not be moved there.';
}
/** A being's place, one part of it changed. */
const beingPlace = (who: Being, change: Partial<Place>): string | undefined =>
  moveBeing(who, { x: who.x, y: who.y, map: who.map, ...change });
/** A thing's place, one part of it changed; refused for what does not lie in the world. */
const thingPlace = (thing: Thing, change: Partial<Place>): string | undefined => {
  const why = notLying(thing);
  if (why) return why;
  const spot = thing.spot!;
  return moveThing(thing, { x: spot.x, y: spot.y, map: thing.map!, ...change });
};
/** A whole number for one part of a place. */
const coordinate = (value: string, least: number, most: number): number | string => {
  const n = int(value);
  return n === undefined || n < least || n > most
    ? `That must be a whole number from ${least} to ${most}.`
    : n;
};
/** Sets one part of a place from what was typed, through `then`. */
const placePart =
  (key: 'x' | 'y' | 'z') =>
  (value: string, then: (change: Partial<Place>) => string | undefined): string | undefined => {
    const n = key === 'z' ? coordinate(value, -128, 127) : coordinate(value, 0, 0xffff);
    return typeof n === 'string' ? n : then({ [key]: n });
  };
const stat = (key: 'str' | 'dex' | 'int'): BeingProp => ({
  get: (who) => who[key],
  set: (who, value) => whole(value, 1, 65000, (n) => who.setBaseStat(key, n)),
});
export const BEING_PROPS: Readonly<Record<string, BeingProp>> = {
  name: {
    get: (who) => who.name,
    set: (who, value) =>
      value.length > 30 ? 'A name is 30 characters at most.' : (who.setName(value), undefined),
  },
  body: {
    get: (who) => String(who.body),
    // Their own body from now on, kept over a restart, and shown at once.
    set: (who, value) =>
      whole(value, 1, 0xffff, (n) => {
        who.setBody(n, { keep: true });
        who.redraw();
      }),
  },
  female: {
    get: (who) => who.female,
    settableFor: (who) => who.isPlayer,
    // Their body, hair and armour go with it, kept over a restart.
    set: (who, value) =>
      who.isPlayer
        ? yesNo(value, (on) => void who.setFemale(on))
        : "Only a player's can be set: a creature's is settled as it is made.",
  },
  hue: {
    get: (who) => String(who.hue),
    set: (who, value) =>
      whole(value, 0, 0xffff, (n) => {
        who.setHue(n, { keep: true });
        who.redraw();
      }),
  },
  str: stat('str'),
  dex: stat('dex'),
  int: stat('int'),
  hits: {
    get: (who) => who.hits,
    set: (who, value) => whole(value, 0, 65000, (n) => who.setHits(n)),
  },
  stam: {
    get: (who) => who.stam,
    set: (who, value) => whole(value, 0, 65000, (n) => who.setStam(n)),
  },
  mana: {
    get: (who) => who.mana,
    set: (who, value) => whole(value, 0, 65000, (n) => who.setMana(n)),
  },
  fame: {
    get: (who) => Number(who.saved['fame'] ?? 0),
    set: (who, value) =>
      who.isPlayer
        ? whole(value, 0, 32000, (n) => who.save('fame', n))
        : 'Only a player keeps fame.',
  },
  karma: {
    get: (who) => Number(who.saved['karma'] ?? 0),
    set: (who, value) =>
      who.isPlayer
        ? whole(value, -32000, 32000, (n) => who.save('karma', n))
        : 'Only a player keeps karma.',
  },
  kills: {
    get: (who) => who.murders.long,
    set: (who, value) =>
      whole(value, 0, 1000, (n) => who.setMurders(Math.min(n, who.murders.short), n)),
  },
  criminal: {
    get: (who) => who.criminal,
    set: (who, value) =>
      yesNo(value, (on) => {
        who.setCriminal(on);
        // The client's Criminal icon follows (from High Seas on).
        if (on) buffIcons(who)?.show(who, 'criminal');
        else hideBuffs(who, 'criminal');
      }),
  },
  frozen: {
    get: (who) => who.frozen,
    set: (who, value) => yesNo(value, (on) => who.setFrozen(on, 'staff')),
  },
  squelched: {
    get: (who) => who.saved['squelched'] === true,
    set: (who, value) =>
      who.isPlayer
        ? yesNo(value, (on) => who.save('squelched', on || undefined))
        : 'Only a player can be squelched.',
  },
  blessed: {
    get: (who) => who.blessed,
    set: (who, value) =>
      who.isPlayer ? yesNo(value, (on) => who.setBlessed(on)) : 'Only a character can be blessed.',
  },
  range: {
    get: (who) => (who as { range?: number }).range ?? 0,
    settableFor: (who) => !who.isPlayer,
    // A creature's home becomes where it stands now, to wander so many tiles from: one placed by hand keeps to it from then on.
    set: (who, value) => {
      const creature = who as { setHome?(at?: undefined, range?: number): void };
      if (who.isPlayer || !creature.setHome) return 'Only a creature keeps to a home.';
      return whole(value, 0, 100, (n) => creature.setHome!(undefined, n));
    },
  },
  hidden: {
    get: (who) => who.hidden,
    set: (who, value) => yesNo(value, (on) => (on ? who.hide() : who.unhide())),
  },
  serial: { get: (who) => hex(who.serial) },
  account: { get: (who) => who.account ?? '' },
  location: {
    get: (who) => `${who.x}, ${who.y}, ${who.z}`,
    set: (who, value) => {
      const spot = spotTyped(value);
      return typeof spot === 'string' ? spot : beingPlace(who, spot);
    },
  },
  x: { get: (who) => who.x, set: (who, value) => placePart('x')(value, (c) => beingPlace(who, c)) },
  y: { get: (who) => who.y, set: (who, value) => placePart('y')(value, (c) => beingPlace(who, c)) },
  z: { get: (who) => who.z, set: (who, value) => placePart('z')(value, (c) => beingPlace(who, c)) },
  map: {
    get: (who) => who.map,
    set: (who, value) => {
      const map = mapTyped(who.engine, value);
      return typeof map === 'string' ? map : beingPlace(who, { map });
    },
  },
};
export const THING_PROPS: Readonly<Record<string, ThingProp>> = {
  name: {
    get: (thing) => thing.name,
    set: (thing, value) =>
      value.length > 60 ? 'A name is 60 characters at most.' : (thing.rename(value), undefined),
  },
  hue: {
    get: (thing) => String(thing.hue),
    set: (thing, value) => whole(value, 0, 0xffff, (n) => thing.setHue(n)),
  },
  amount: {
    get: (thing) => thing.amount,
    set: (thing, value) => whole(value, 1, 60000, (n) => thing.setAmount(n)),
  },
  itemid: {
    get: (thing) => String(thing.graphic),
    set: (thing, value) => whole(value, 1, 0xffff, (n) => thing.engine.setGraphic(thing, n)),
  },
  movable: {
    get: (thing) => !thing.fixed,
    set: (thing, value) => yesNo(value, (on) => thing.setFixed(!on)),
  },
  serial: { get: (thing) => hex(thing.serial) },
  location: {
    get: (thing) => {
      const spot = thing.spot;
      return spot ? `${spot.x}, ${spot.y}, ${spot.z ?? 0}` : '';
    },
    set: (thing, value) => {
      const spot = spotTyped(value);
      return typeof spot === 'string' ? spot : thingPlace(thing, spot);
    },
  },
  x: {
    get: (thing) => thing.spot?.x ?? '',
    set: (thing, value) => placePart('x')(value, (c) => thingPlace(thing, c)),
  },
  y: {
    get: (thing) => thing.spot?.y ?? '',
    set: (thing, value) => placePart('y')(value, (c) => thingPlace(thing, c)),
  },
  z: {
    get: (thing) => thing.spot?.z ?? '',
    set: (thing, value) => placePart('z')(value, (c) => thingPlace(thing, c)),
  },
  map: {
    get: (thing) => thing.map ?? '',
    set: (thing, value) => {
      const why = notLying(thing);
      if (why) return why;
      const map = mapTyped(thing.engine, value);
      return typeof map === 'string' ? map : thingPlace(thing, { map });
    },
  },
};

/** Whether a thing lies in the world, where its location may be set: what is carried or in a container is not. */
export const liesInWorld = (thing: Thing): boolean => notLying(thing) === undefined;

/** A property by the name typed: one of the list's own, never something every object has ("constructor"). */
export const propOf = <P>(props: Readonly<Record<string, P>>, key: string): P | undefined =>
  Object.hasOwn(props, key) ? props[key] : undefined;
