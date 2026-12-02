import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';
import { PRESET_MAPS } from '../../items/maps-items.ts';

/**
 * Sells blank maps, mapmaker's pens and blank scrolls, and maps of the
 * cities of Britannia and the roads between them; buys blank maps, pens and
 * maps back.
 *
 * Prices are a mapmaker's usual ones: a city map, from seven to ten gold, is
 * here always eight. The third number is what the mapmaker pays for one.
 */
export default creature(
  'mapmaker',
  townsperson('the mapmaker', 0, {
    sells: [
      ware('blank map', 5, 2, 40),
      ware("mapmaker's pen", 8, 4),
      ware('blank scroll', 12, 6, 40),
      ...PRESET_MAPS.map((name) => ware(name, 8, 3)),
    ],
    alsoBuys: { 'local map': 3, 'city map': 3, 'world map': 3 },
  }),
);
