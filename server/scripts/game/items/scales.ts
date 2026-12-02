import { item } from '@uojs/server/scripting';

/**
 * A pair of scales, in every era: used, it asks what to weigh (502431), and
 * says what one of the thing chosen weighs, in stones. The thing must lie on
 * the ground within a pace or be in the weigher's own pack, not worn and not
 * in someone else's keeping, and be something that can be picked up; the
 * scales do not weigh themselves.
 */
export default item('scales', {
  graphic: 0x1852,
  alsoGraphics: [0x1851],
  everyOne: true,
  onUse(scales, by) {
    by.tellCliloc(502431); // What would you like to weigh?
    by.pickThen(
      (picked) => {
        const thing = picked?.thing;
        if (!thing?.exists) return by.tell('You cannot weigh that object.');
        if (thing.serial === scales.serial) return by.tell('It cannot weight itself.');
        const holder = thing.holder;
        let outer = thing;
        while (outer.container) outer = outer.container;
        const worn = holder?.worn().some((one) => one.thing.serial === thing.serial) === true;
        const near =
          outer.spot !== undefined && outer.map === by.map && by.distanceTo(outer.spot) <= 1;
        if ((holder && !holder.is(by)) || worn || (!holder && !near))
          return by.tell(
            "You decide that item's current location is too awkward to get an accurate result.",
          );
        if (!thing.movable) return by.tell('You cannot weigh that object.');
        const one =
          thing.amount > 1 && !thing.isContainer ? thing.weight / thing.amount : thing.weight;
        const weight = Math.round(one * 10) / 10;
        by.tell(
          `${thing.amount > 1 ? 'You place one item on the scale. ' : 'You place that item on the scale. '}${
            weight <= 0 ? 'It is lighter than a feather.' : `It weighs ${weight} stones.`
          }`,
        );
      },
      undefined,
      { ground: false },
    );
  },
});
