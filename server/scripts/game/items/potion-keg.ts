import { item, type Being, type Thing } from '@uojs/server/scripting';
import { POTIONS, type PotionKind, type Potions } from './potions.ts';

/**
 * A potion keg, in every era:
 * a tinker's, made from a keg, ten bottles, a lid and a tap.
 *
 * - A potion dropped on it is poured in, as many of a pile as it has room
 *   for, up to a hundred, each bottle given back empty into the pack (or the
 *   potion is not poured, if the pack has no room). Only one kind at a time:
 *   it will not mix.
 * - Double-clicked from within two paces, with an empty bottle in the pack,
 *   it fills the bottle with one of what it holds.
 * - It is called for what it holds ("a keg of greater heal potions", or "a
 *   specially lined keg for potions"), says how full it is, and weighs twenty
 *   stones and up to eighty more as it fills.
 *
 * What it holds is kept with it: the potion's kind (`potion`) and how many
 * (`held`). Every potion will go in but Mondain's Legacy's two poisons, the
 * darkglow and the parasitic (502232).
 */
const BOTTLE = 0x0f0e;
const MOST = 100;

const potions = (thing: Thing): Potions | undefined => thing.engine.service<Potions>('potions');
/** How many potions a keg holds. */
export const heldIn = (keg: Thing): number =>
  typeof keg.data['held'] === 'number' ? keg.data['held'] : 0;
/** The kind of potion a keg holds, if it holds any. */
export const potionIn = (keg: Thing): string | undefined =>
  heldIn(keg) > 0 && typeof keg.data['potion'] === 'string' ? keg.data['potion'] : undefined;

/** The words for how full a keg is. */
export function fullness(held: number): number {
  if (held <= 0) return 502246; // The keg is empty.
  if (held < 5) return 502248; // The keg is nearly empty.
  if (held < 20) return 502249; // The keg is not very full.
  if (held < 30) return 502250; // The keg is about one quarter full.
  if (held < 40) return 502251; // The keg is about one third full.
  if (held < 47) return 502252; // The keg is almost half full.
  if (held < 54) return 502254; // The keg is approximately half full.
  if (held < 70) return 502253; // The keg is more than half full.
  if (held < 80) return 502255; // The keg is about three quarters full.
  if (held < 96) return 502256; // The keg is very full.
  if (held < 100) return 502257; // The liquid is almost to the top of the keg.
  return 502258; // The keg is completely full.
}

const nameOf = (keg: Thing): string => {
  const kind = keg.data['potion'];
  return heldIn(keg) > 0 && typeof kind === 'string'
    ? `a keg of ${kind}s`
    : 'a specially lined keg for potions';
};

/**
 * Sets what a keg holds, and so its name and weight: the one way a keg's contents change, for the
 * keg itself and for whatever else draws on it (a plant watered from one, game/features/plants).
 */
export function setHeld(keg: Thing, kind: string | undefined, held: number, by?: Being): void {
  keg.set('held', held > 0 ? held : undefined);
  keg.set('potion', held > 0 ? kind : undefined);
  keg.set('weight', 20 + Math.floor((Math.max(0, Math.min(held, MOST)) * 80) / MOST));
  keg.rename(nameOf(keg));
  by?.refreshStatus();
}

/** Takes so many potions out of a keg, its name and weight with them. False, and nothing taken, if it holds fewer. */
export function draw(keg: Thing, amount: number, by?: Being): boolean {
  const held = heldIn(keg);
  if (amount <= 0 || held < amount) return false;
  setHeld(keg, potionIn(keg), held - amount, by);
  return true;
}

/** All the empty bottles in a pack, however deep. */
function bottlesIn(container: Thing | undefined): Thing[] {
  return (container?.contents() ?? []).flatMap((thing) =>
    thing.graphic === BOTTLE && thing.madeAs === undefined
      ? [thing]
      : thing.isContainer
        ? bottlesIn(thing)
        : [],
  );
}

export default item('potion keg', {
  name: 'a specially lined keg for potions',
  graphic: 0x1940,
  onReceive(keg, given, by) {
    const potion = potions(keg)?.potionOf(given);
    // The darkglow and parasitic poisons will not go in a keg.
    if (!potion || potion.poison?.sort !== undefined) {
      by.tellCliloc(502232); // The keg is not designed to hold that type of object.
      return false;
    }
    const held = heldIn(keg);
    const toHold = Math.min(MOST - held, given.amount);
    if (toHold <= 0) {
      by.tellCliloc(502233); // The keg will not hold any more!
      return false;
    }
    if (held > 0 && keg.data['potion'] !== potion.kind) {
      by.tellCliloc(502236); // You decide that it would be a bad idea to mix different types of potions.
      return false;
    }
    if (!by.pack?.fits(BOTTLE, toHold)) {
      by.tellCliloc(502238); // You don't have room for the empty bottle in your backpack.
      return false;
    }
    by.pack.add(BOTTLE, toHold);
    setHeld(keg, potion.kind, held + toHold, by);
    by.sound(0x240);
    by.tellCliloc(502237); // You place the empty bottle in your backpack.
    // One is used up by the server for taking it; the rest of what is poured, here.
    if (toHold > 1) given.consume(toHold - 1);
    return true;
  },
  onUse(keg, by) {
    const at = keg.holder?.is(by) ? undefined : (keg.spot ?? keg.holder);
    if (at && (keg.map !== by.map || by.distanceTo(at) > 2)) return by.tellCliloc(1019045, by); // I can't reach that.
    const held = heldIn(keg);
    const kind = keg.data['potion'] as PotionKind | undefined;
    if (held <= 0 || !kind) return by.tellCliloc(502246); // The keg is empty.
    const bottle = bottlesIn(by.pack)[0];
    // An empty bottle in the pack is filled; there is no targeting one elsewhere.
    if (!bottle || !by.pack) return;
    by.tellCliloc(502242); // You pour some of the keg's contents into an empty bottle...
    if (!by.pack.fits(POTIONS[kind]?.graphic ?? BOTTLE, 1)) return by.tellCliloc(502244); // ...but there is no room for the bottle in your backpack.
    bottle.consume(1);
    by.give(kind, 1);
    by.tellCliloc(502243); // ...and place it into your backpack.
    by.sound(0x240);
    setHeld(keg, kind, held - 1, by);
    if (held - 1 === 0) by.tellCliloc(502245); // The keg is now empty.
  },
  onLook: (keg) => nameOf(keg),
  tooltip: (keg) => [{ cliloc: fullness(heldIn(keg)) }],
});
