import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { STYGIAN_WARES, offTerMur } from './_stygian-wares.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells a smith's iron and tongs, shields, plate, chain and ring armour and
 * helms, and weapons of every sort, the newer of Age of Shadows from then
 * on; buys them back, with leather and studded armour for women and plate
 * for women, and ingots and ore. On Ter Mur, from Stygian Abyss on, the
 * gargoyles' metal, tongs, plate and stone armour and weapons in their place.
 *
 * The game's list and prices; the shovel is this server's own. A helm is
 * sold facing the one way, the way that is armour here. The third number is
 * what the shopkeeper pays for one, where it buys them at all; the fourth is
 * how many it stocks (twenty if not said).
 */
export default creature(
  'blacksmith',
  townsperson('the blacksmith', 0, {
    outfit: {
      feet: 'bare',
      then: (self) => {
        if (Math.random() < 0.5) wear(self, 'ringmailChest');
        else wear(self, 'fullApron');
        wear(self, 'bascinet');
        wear(self, 'smithHammer');
      },
    },
    sells: [
      ...offTerMur([
        ware('iron ingot', 5, 4, 100),
        ware('tongs', 13, 7),
        ware('shovel', 12, 6),
        // Shields.
        ware('bronze shield', 66, 33),
        ware('buckler', 50, 25),
        ware('metal kite shield', 123, 62),
        ware('heater shield', 231, 115),
        ware('wooden kite shield', 70, 35),
        ware('metal shield', 121, 60),
        ware('wooden shield', 30, 15),
        // Plate, helms, chain and ring.
        ware('plate gorget', 104, 52),
        ware('plate chest', 243, 121),
        ware('plate legs', 218, 109),
        ware('plate arms', 188, 94),
        ware('plate gloves', 155, 72),
        ware('plate helm', 21, 10),
        ware('close helm', 18, 9),
        ware('helmet', 31, 9),
        ware('norse helm', 18, 9),
        ware('bascinet', 18, 9),
        ware('chain coif', 17, 6),
        ware('chain chest', 143, 71),
        ware('chain legs', 149, 74),
        ware('ringmail chest', 121, 60),
        ware('ringmail legs', 90, 45),
        ware('ringmail arms', 85, 42),
        ware('ringmail gloves', 93, 26),
        // Weapons.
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
        // From Age of Shadows on.
        ware('bone harvester', 35, 17, undefined, 'aos'),
        ware('crescent blade', 37, 18, undefined, 'aos'),
        ware('double bladed staff', 35, 17, undefined, 'aos'),
        ware('lance', 34, 17, undefined, 'aos'),
        ware('pike', 39, 19, undefined, 'aos'),
        ware('scythe', 39, 19, undefined, 'aos'),
        ware('composite bow', 50, 25, undefined, 'aos'),
        ware('repeating crossbow', 57, 28, undefined, 'aos'),
        ware('scepter', 39, 20, undefined, 'aos'),
        ware('bladed staff', 40, 20, undefined, 'aos'),
        // From High Seas, Armor Refinement's raw material (Publish 81: 50 gold, at least 500 in stock).
        ware('malleable alloy', 50, undefined, 500, 'hs'),
      ]),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.armour,
      ...TOKUNO_WARES.weapons,
      // On Ter Mur, from Stygian Abyss on.
      ...STYGIAN_WARES.smith,
      ...STYGIAN_WARES.armour,
      ...STYGIAN_WARES.weapons,
    ],
    alsoBuys: {
      'iron ore': 2,
      'female plate chest': 113,
      'female leather chest': 18,
      'female studded chest': 25,
      'leather shorts': 14,
      'leather skirt': 11,
      'leather bustier arms': 11,
      'studded bustier arms': 27,
    },
  }),
);
