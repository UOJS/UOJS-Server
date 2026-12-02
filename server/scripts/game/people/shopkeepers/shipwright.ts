import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { BOAT_TYPES } from '../../world/boats.ts';

/**
 * Sells ship deeds (each ship's deed, twenty of each) and spyglasses; ships
 * themselves are game/world/boats.ts. From High Seas one at the Sea Market
 * or the Tokuno Docks (game/features/sea-market/) sells the Tokuno and Gargoyle
 * galleons' deeds and the rowboat's too. The Orc galleon and the Britannian
 * are not sold: the one is High Seas' pirates' prize, the other the Britain
 * Library's reward.
 */
export default creature(
  'shipwright',
  townsperson('the shipwright', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'smithHammer');
      },
    },
    sells: [
      ...BOAT_TYPES.filter((type) => type.sort === 'classic').map((type) =>
        ware(type.deed, type.price ?? 0, undefined, 20),
      ),
      ...['tokuno ship deed', 'gargoyle ship deed', 'rowboat deed'].map((deed) => ({
        ...ware(
          deed,
          BOAT_TYPES.find((type) => type.deed === deed)?.price ?? 0,
          undefined,
          20,
          'hs',
        ),
        area: 'the Sea Market|the Tokuno Docks',
      })),
      { item: 0x14f5, price: 3, buys: 1 },
    ],
  }),
);
