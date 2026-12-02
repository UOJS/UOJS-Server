import type { Being, Thing } from '@uojs/server/scripting';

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
    get: (who) => hex(who.body),
    set: (who, value) => whole(value, 1, 0xffff, (n) => who.setBody(n)),
  },
  hue: {
    get: (who) => hex(who.hue),
    set: (who, value) => whole(value, 0, 0xffff, (n) => who.setHue(n)),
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
    set: (who, value) => yesNo(value, (on) => who.setCriminal(on)),
  },
  frozen: {
    get: (who) => who.frozen,
    set: (who, value) => yesNo(value, (on) => who.setFrozen(on)),
  },
  squelched: {
    get: (who) => who.saved['squelched'] === true,
    set: (who, value) =>
      who.isPlayer
        ? yesNo(value, (on) => who.save('squelched', on || undefined))
        : 'Only a player can be squelched.',
  },
  hidden: {
    get: (who) => who.hidden,
    set: (who, value) => yesNo(value, (on) => (on ? who.hide() : who.reveal())),
  },
  serial: { get: (who) => hex(who.serial) },
  account: { get: (who) => who.account ?? '' },
  location: { get: (who) => `${who.x}, ${who.y}, ${who.z}` },
};
export const THING_PROPS: Readonly<Record<string, ThingProp>> = {
  name: {
    get: (thing) => thing.name,
    set: (thing, value) =>
      value.length > 60 ? 'A name is 60 characters at most.' : (thing.rename(value), undefined),
  },
  hue: {
    get: (thing) => hex(thing.hue),
    set: (thing, value) => whole(value, 0, 0xffff, (n) => thing.setHue(n)),
  },
  amount: {
    get: (thing) => thing.amount,
    set: (thing, value) => whole(value, 1, 60000, (n) => thing.setAmount(n)),
  },
  itemid: {
    get: (thing) => hex(thing.graphic),
    set: (thing, value) => whole(value, 1, 0xffff, (n) => thing.engine.setGraphic(thing, n)),
  },
  movable: {
    get: (thing) => !thing.fixed,
    set: (thing, value) => yesNo(value, (on) => thing.setFixed(!on)),
  },
  serial: { get: (thing) => hex(thing.serial) },
};

/** A property by the name typed: one of the list's own, never something every object has ("constructor"). */
export const propOf = <P>(props: Readonly<Record<string, P>>, key: string): P | undefined =>
  Object.hasOwn(props, key) ? props[key] : undefined;
