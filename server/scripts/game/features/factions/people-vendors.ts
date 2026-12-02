import { creature, type Being, type Creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../../people/_townsperson.ts';

/**
 * The shopkeepers a town's finance minister buys for the faction that holds
 * it (game/features/factions/index.ts): bottles, boards, iron ore and reagents, and
 * the horse breeder, who sells the faction's war horse to its
 * members for 500 silver and 3000 gold. They wear their faction's colour.
 */
const reagent = (item: string, price: number): ReturnType<typeof ware> =>
  ware(item, price, undefined, 20);

const FACTION_VENDORS = [
  creature(
    'faction bottle vendor',
    townsperson('the Bottle Seller', 0, { sells: [ware('empty bottle', 5, undefined, 20)] }),
  ),
  creature(
    'faction board vendor',
    townsperson('the LumberMan', 0, { sells: [ware('board', 3, undefined, 20)] }),
  ),
  creature(
    'faction ore vendor',
    townsperson('the Ore Man', 0, { sells: [ware('iron ore', 16, undefined, 20)] }),
  ),
  creature(
    'faction reagent vendor',
    townsperson('the Reagent Man', 0, {
      sells: [
        reagent('black pearl', 5),
        reagent('bloodmoss', 5),
        reagent('mandrake root', 3),
        reagent('garlic', 3),
        reagent('ginseng', 3),
        reagent('nightshade', 3),
        reagent("spiders' silk", 3),
        reagent('sulfurous ash', 3),
      ],
    }),
  ),
  creature(
    'faction horse breeder',
    townsperson('the Horse Breeder', 0, {
      onUse: (self: Creature, by: Being) =>
        by.engine
          .service<{ sellWarHorse(vendor: Creature, by: Being): void }>('factions')
          ?.sellWarHorse(self, by),
    }),
  ),
];

export default FACTION_VENDORS;
