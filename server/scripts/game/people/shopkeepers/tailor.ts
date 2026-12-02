import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';
import { STYGIAN_WARES, offTerMur } from './_stygian-wares.ts';

/**
 * Sells a tailor's tools and dyes, clothes and hats, and cloth, cotton,
 * wool, flax and thread to work; buys them back, with skirts, full aprons
 * and bonnets. On Ter Mur, from Stygian Abyss on, cloth and its tools and the
 * gargoyles' robes and cloth armour in their place.
 *
 * The game's list and prices. The game dyes its hats and cloth a colour of
 * the shop's own; here they are sold plain. Cut leather is this server's
 * own, for new tailors. The third number is what the shopkeeper pays for
 * one, where it buys them at all; the fourth is how many it stocks (twenty
 * if not said).
 */
export default creature(
  'tailor',
  townsperson('the tailor', 0, {
    outfit: {
      feet: ['sandals', 'shoes'],
    },
    sells: [
      ...offTerMur([
        ware('sewing kit', 3, 1),
        ware('scissors', 11, 6),
        ware('dye tub', 8, 4),
        ware('dyes', 8, 4),
        ware('shirt', 12, 6),
        ware('short pants', 7, 3),
        ware('fancy shirt', 21, 10),
        ware('long pants', 10, 5),
        ware('fancy dress', 26, 12),
        ware('plain dress', 13, 7),
        ware('kilt', 11, 5),
        ware('half apron', 10, 5),
        ware('robe', 18, 9),
        ware('cloak', 8, 4),
        ware('doublet', 13, 7),
        ware('tunic', 18, 9),
        ware('jester suit', 26, 13),
        ware('jester hat', 12, 6),
        ware('floppy hat', 7, 3),
        ware('wide brim hat', 8, 4),
        ware('cap', 10, 5),
        ware('tall straw hat', 8, 4),
        ware('straw hat', 7, 4),
        ware('wizards hat', 11, 5),
        ware('leather cap', 10),
        ware('feathered hat', 10, 5),
        ware('tricorne hat', 8, 4),
        ware('bandana', 6, 3),
        ware('skull cap', 7, 3),
        ware('bolt of cloth', 100, 50),
        ware('cut cloth', 2, 1, 100),
        ware('uncut cloth', 2, 1),
        ware('cotton', 102, 51),
        ware('wool', 62, 31),
        ware('flax', 102, 51),
        ware('spool of thread', 18, 9),
        ware('cut leather', 6, 3, 100),
        // From High Seas, Armor Refinement's raw material (Publish 81: 50 gold, at least 500 in stock).
        ware('leather braid', 50, undefined, 500, 'hs'),
      ]),
      ...STYGIAN_WARES.tailor,
    ],
    alsoBuys: { skirt: 5, 'full apron': 5, bonnet: 4 },
  }),
);
