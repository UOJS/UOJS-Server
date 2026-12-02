import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * The docks alchemist, from High Seas (Publish 68.1: "Adding 2 alchemist to
 * the docks where you can find the fishmongers"; placed beside each
 * fishmonger, game/skills/professional-fishing.ts): an alchemist's lesser
 * potions, reagents and tools, hair dye, and the saltpeter a cannon's black
 * powder is made of (game/world/cannons-items.ts), which it buys back.
 */
export default creature(
  'docks alchemist',
  townsperson('the alchemist', 0, {
    outfit: {
      feet: ['shoes', 'sandals'],
      then: (self) => {
        wear(self, 'halfApron');
      },
    },
    since: 'hs',
    skills: { Alchemy: 92, 'Taste Identification': 76 },
    sells: [
      ware('saltpeter', 167, 10, 20),
      ware('refresh potion', 15, 7, 10),
      ware('agility potion', 15, 7, 10),
      ware('night sight potion', 15, 7, 10),
      ware('lesser heal potion', 15, 7, 10),
      ware('strength potion', 15, 7, 10),
      ware('lesser poison potion', 15, 7, 10),
      ware('lesser cure potion', 15, 7, 10),
      ware('lesser explosion potion', 21, 10, 10),
      ware('mortar and pestle', 8, 4, 10),
      ware('black pearl', 5, 3, 20),
      ware('bloodmoss', 5, 3, 20),
      ware('garlic', 3, 2, 20),
      ware('ginseng', 3, 2, 20),
      ware('mandrake root', 3, 2, 20),
      ware('nightshade', 3, 2, 20),
      ware("spiders' silk", 3, 2, 20),
      ware('sulfurous ash', 3, 2, 20),
      ware('empty bottle', 5, 3, 100),
      ware('heating stand', 2, undefined, 100),
      { item: 0x0eff, price: 37, stock: 10, buys: 19 }, // hair dye
    ],
  }),
);
