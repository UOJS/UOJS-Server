import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The fisher: sells and buys a fisher's wares, each ware by its graphic; from
 * Mondain's Legacy the aquariums and what they take, and from Endless Journey
 * the elegant aquariums' recipes.
 */
export default creature(
  'fisherman',
  townsperson('the fisher', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'fishingPole');
      },
    },
    sells: [
      { item: 0x097a, price: 3, stock: 20, buys: 1 }, // raw fish steak
      { item: 0x09cc, price: 6, stock: 80, buys: 1 }, // fish
      { item: 0x09cd, price: 6, stock: 80, buys: 1 }, // fish
      { item: 0x09ce, price: 6, stock: 80, buys: 1 }, // fish
      { item: 0x09cf, price: 6, stock: 80, buys: 1 }, // fish
      { item: 0x0dc0, price: 15, stock: 20, buys: 7 }, // fishing pole
      // Mondain's Legacy's aquariums and what they take (game/features/aquariums/).
      { item: 'aquarium fishing net', price: 250, stock: 20, since: 'ml' },
      { item: 'aquarium food', price: 62, stock: 20, since: 'ml' },
      { item: 'fish bowl', price: 6312, stock: 20, since: 'ml' },
      { item: 'aquarium flake sphere', price: 67, stock: 20, since: 'ml' },
      { item: 'aquarium north deed', price: 250002, stock: 20, since: 'ml' },
      { item: 'aquarium east deed', price: 250002, stock: 20, since: 'ml' },
      { item: 0x0ff2, price: 15, stock: 20, since: 'ml' }, // new aquarium book
      // Endless Journey's elegant aquariums' recipes (Publish 106: "Recipes can be purchased from an NPC Fisher").
      { item: 'small elegant aquarium recipe', price: 375000, stock: 500, since: 'ej' },
      { item: 'wall mounted aquarium recipe', price: 750000, stock: 500, since: 'ej' },
      { item: 'large elegant aquarium recipe', price: 1250000, stock: 500, since: 'ej' },
    ],
  }),
);
