import { item, type Being, type Thing } from '@uojs/server/scripting';
import { switchSheet } from './statuettes.ts';
import type { Houses } from '../housing/houses.ts';

/**
 * Samurai Empire's wind chimes, which tinkers make from that expansion on.
 * Its paper, round paper, shoji and hanging lanterns are lights like any
 * other (items/lights.ts). The rest of
 * what the expansion's trades make for a house (shoji and bamboo screens, low
 * tables, chests, cabinets and armoires, an urn, a tower sculpture, goza
 * mats) is furniture, a container or an add-on by its look alone
 * (item-traits, game/housing/addons-items.ts).
 *
 * - Wind chimes, plain or fancy (BaseWindChimes): the owner of the house they
 *   stand in turns them on or off (502691 to anyone else); turned on and
 *   locked down, they chime (0x505 to 0x507) whenever someone comes within
 *   two paces, anyone but staff hidden from sight (wind-chimes.ts).
 *   The tooltip says whether they are on (502695, 502696).
 */

/** Wind chimes, plain and fancy: turned on or off by the house's owner. */
export const WIND_CHIMES = [0x2832, 0x2833];

function chimes(chime: Thing, by: Being): void {
  const spot = chime.spot;
  const house = spot ? chime.engine.houseAt({ map: chime.map ?? by.map, ...spot }) : undefined;
  // The house's owner, as its statuettes have it (staff too).
  const owns =
    house !== undefined &&
    (by.engine.service<Houses>('houses')?.owns(by, house.serial) ?? house.owner === by.serial);
  if (!owns) return by.tellCliloc(502691); // You must be the owner to use this.
  const on = chime.data['turnedOn'] === true;
  switchSheet(on).showThen(by, (answer) => {
    if (answer?.pressed !== true) return by.tellCliloc(502694); // Cancelled action.
    if (!chime.exists) return;
    chime.set('turnedOn', on ? undefined : true);
    if (!on && chime.data['lockedDown'] === undefined) by.tellCliloc(502693); // Remember, this only works when locked down.
  });
}

const windChimes = item('wind chimes', {
  graphic: 0x2832,
  everyOne: true,
  since: 'se',
  onUse: chimes,
  tooltip: (chime) => [{ cliloc: chime.data['turnedOn'] === true ? 502695 : 502696 }], // turned on / turned off
});
const fancyWindChimes = item('fancy wind chimes', {
  graphic: 0x2833,
  everyOne: true,
  since: 'se',
  onUse: chimes,
  tooltip: (chime) => [{ cliloc: chime.data['turnedOn'] === true ? 502695 : 502696 }],
});

export default [windChimes, fancyWindChimes];
