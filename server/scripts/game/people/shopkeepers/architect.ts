import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';
import { HOUSE_TYPES } from '../../housing/houses.ts';

/**
 * Sells house deeds before Age of Shadows (twenty of each), and from it the
 * house placement tool (627 gold, and it buys one back for 301). The houses themselves are game/housing/houses.ts.
 * And the interior decorator, from Third Dawn (10,001 gold, bought back for
 * 5,000: game/housing/interior-decorator.ts).
 */
export default creature(
  'architect',
  townsperson('the architect', 0, {
    sells: [
      ...HOUSE_TYPES.filter((type) => !type.unsold).map((type) => ({
        ...ware(type.deed, type.price, undefined, 20),
        until: 'aos' as const,
      })),
      ware('house placement tool', 627, 301, 20, 'aos'),
      ware('interior decorator', 10001, 5000, 20, 'td'),
    ],
  }),
);
