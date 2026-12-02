import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells and buys weapons of every sort, staves, maces, spears, axes, knives,
 * swords and bows, and the newer of Age of Shadows from then on.
 *
 * The game's list and prices. The third number is what the shopkeeper pays
 * for one, where it buys them at all: a price in its own right, set by hand,
 * usually near half. The fourth is how many it stocks (twenty if not said).
 */
export default creature(
  'weaponsmith',
  townsperson('the weaponsmith', 0, {
    outfit: {
      feet: ['boots', 'thighBoots'],
      plainFeet: true,
      then: (self) => {
        wear(self, 'halfApron');
      },
    },
    sells: [
      ware('black staff', 22, 11),
      ware('club', 16, 8),
      ware('gnarled staff', 16, 8),
      ware('mace', 28, 14),
      ware('maul', 21, 10),
      ware('quarter staff', 19, 9),
      ware('shepherds crook', 20, 10),
      ware("smith's hammer", 21, 10),
      ware('short spear', 23, 11),
      ware('spear', 31, 15),
      ware('war hammer', 25, 12),
      ware('war mace', 31, 15),
      ware('scepter', 39, 20, undefined, 'aos'),
      ware('bladed staff', 40, 20, undefined, 'aos'),
      ware('hatchet', 25, 13),
      ware('war fork', 32, 16),
      ware('executioners axe', 30, 15),
      ware('bardiche', 60, 30),
      ware('battle axe', 26, 13),
      ware('two handed axe', 32, 16),
      ware('bow', 35, 17),
      ware('butcher knife', 14, 7),
      ware('crossbow', 46, 23),
      ware('heavy crossbow', 55, 27),
      ware('cutlass', 24, 12),
      ware('dagger', 21, 10),
      ware('halberd', 42, 21),
      ware('hammer pick', 26, 13),
      ware('katana', 33, 16),
      ware('kryss', 32, 16),
      ware('broadsword', 35, 17),
      ware('longsword', 55, 27),
      ware('thin longsword', 27, 13),
      ware('viking sword', 55, 27),
      ware('cleaver', 15, 7),
      ware('axe', 40, 20),
      ware('double axe', 52, 26),
      ware('pickaxe', 22, 11),
      ware('pitchfork', 19, 9),
      ware('scimitar', 36, 18),
      ware('skinning knife', 14, 7),
      ware('large battle axe', 33, 16),
      ware('war axe', 29, 14),
      // From Age of Shadows on.
      ware('bone harvester', 35, 17, undefined, 'aos'),
      ware('crescent blade', 37, 18, undefined, 'aos'),
      ware('double bladed staff', 35, 17, undefined, 'aos'),
      ware('lance', 34, 17, undefined, 'aos'),
      ware('pike', 39, 19, undefined, 'aos'),
      ware('scythe', 39, 19, undefined, 'aos'),
      ware('composite bow', 50, 25, undefined, 'aos'),
      ware('repeating crossbow', 57, 28, undefined, 'aos'),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.weapons,
    ],
  }),
);
