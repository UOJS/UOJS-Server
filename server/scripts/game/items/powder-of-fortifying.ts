import { item, type Being, type Thing } from '@uojs/server/scripting';
import { conditionOf } from '../combat/combat.ts';
import { propertiesOf } from './_properties.ts';
import { ANTIQUE_POWDERED } from './_loot-revamp.ts';

/**
 * A powder of fortifying, a reward of the smiths' bulk orders, in every era
 * (game/features/bulk-orders/index.ts): ten uses, each shown in its tooltip.
 *
 * Used from the pack on a weapon, a piece of armour or a shield in the pack
 * (from Mondain's Legacy on, one worn as well), it adds up to ten points to
 * the most condition it can have, and to its condition, never past 255 in
 * all before what its Durability property adds; the powder is used up with
 * its last use (1049086). Jewellery and clothing cannot take it (1049083),
 * nor what is as lasting as it can be (1049085).
 *
 * From Stygian Abyss on a Brittle thing cannot take it (1149799): Publish 67
 * (August 2010), "Brittle: the item cannot be fortified". From High Seas an
 * Antique thing (Publish 86) takes it three times, each mending it whole at a
 * lower most: 250, then 200, then 150; then no more (1049085).
 */

const USES = 10;
/** The most a thing's condition may be fortified to, before its Durability property is counted. */
const MOST = 255;

const random = (n: number): number => Math.floor(Math.random() * n);

/** Fortifies a thing with one use of a powder: the client's words for what came of it. */
export function fortify(powder: Thing, by: Being, target: Thing): number {
  if (!powder.exists || Number(powder.data['uses'] ?? 0) <= 0) return 1049086; // You have used up your powder of temperament.
  if (!target.arms) return 1049083; // You cannot use the powder on that item.
  if (by.engine.era.atLeast('sa') && (propertiesOf(target)['brittle'] ?? 0) > 0) return 1149799; // That cannot be used on brittle items.
  // What says so of itself takes no powder: High Seas' Exodus Encounter's artifacts (Publish 79, Update 1).
  if (target.data['noFortify'] === true) return 1049083; // You cannot use the powder on that item.
  const inPack = (thing: Thing): boolean => !!by.pack && thing.isWithin(by.pack);
  const worn =
    by.engine.era.atLeast('ml') && by.worn().some(({ thing }) => thing.serial === target.serial);
  if (!inPack(powder) || !(inPack(target) || worn)) return 1042001; // That must be in your pack for you to use it.
  // From High Seas an Antique thing takes it three times, each mending it whole at a lower most: 250, 200, 150 (Publish 86).
  if (by.engine.era.atLeast('hs') && (propertiesOf(target)['antique'] ?? 0) > 0) {
    const times = Number(target.data['antiquePowdered'] ?? 0);
    const most = ANTIQUE_POWDERED[times];
    if (most === undefined) return 1049085; // The item cannot be improved any further.
    target.set('maxHits', most);
    target.set('hits', most);
    target.set('antiquePowdered', times + 1);
    return spent(powder, by);
  }
  // A thing that has not yet taken a knock is given the condition it would have then.
  const bonus = Math.max(0, propertiesOf(target)['durabilityBonus'] ?? 0);
  const state = conditionOf(target) ?? {
    hits: 0,
    most: Math.trunc(((31 + random(50)) * (100 + bonus)) / 100),
  };
  if (conditionOf(target) === undefined) state.hits = state.most;
  const plain = Math.trunc((state.most * 100) / (100 + bonus));
  const added = Math.min(10, MOST - plain);
  const most = Math.min(MOST, Math.trunc(((plain + Math.max(0, added)) * (100 + bonus)) / 100));
  if (added <= 0 || most <= state.most) return 1049085; // The item cannot be improved any further.
  target.set('hits', Math.min(most, state.hits + (most - state.most)));
  target.set('maxHits', most);
  return spent(powder, by);
}

/** A use of the powder spent on a thing it has fortified: the client's words for what came of it. */
function spent(powder: Thing, by: Being): number {
  by.sound(0x247);
  const left = Number(powder.data['uses']) - 1;
  if (left <= 0) {
    powder.remove();
    by.tellCliloc(1049084); // You successfully use the powder on the item.
    return 1049086; // You have used up your powder of fortifying.
  }
  powder.set('uses', left);
  return 1049084; // You successfully use the powder on the item.
}

export default item('powder of fortifying', {
  graphic: 0x1006,
  hue: 2419,
  onCreate(thing) {
    thing.set('cliloc', 1049082); // powder of fortifying
    thing.set('uses', USES);
    thing.set('weight', 1);
  },
  onUse(powder, by) {
    if (!by.pack || !powder.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    by.pickThen(
      (picked) => {
        const target = picked?.thing;
        if (!target) return by.tellCliloc(1049083); // You cannot use the powder on that item.
        const spot = target.spot;
        if (!target.holder?.is(by) && (!spot || by.distanceTo(spot) > 2))
          return by.tellCliloc(500446); // That is too far away.
        by.tellCliloc(fortify(powder, by, target));
      },
      undefined,
      { ground: false },
    );
  },
  tooltip: (thing) => [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
});
