import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells and buys leather, studded, plate, chain and ring armour, helms and
 * shields; buys plate made for women too.
 *
 * The game's list and prices; the wooden shield is this server's own. A helm
 * is sold facing the one way, the way that is armour here. The third number
 * is what the shopkeeper pays for one, where it buys them at all: a price in
 * its own right, set by hand, usually near half. The fourth is how many it
 * stocks (twenty if not said).
 */
export default creature(
  'armourer',
  townsperson('the armourer', 0, {
    outfit: {
      feet: 'boots',
      then: (self) => {
        wear(self, 'halfApron', hue.yellow());
        wear(self, 'bascinet');
      },
    },
    sells: [
      // Leather.
      ware('leather arms', 80, 40),
      ware('leather chest', 101, 52),
      ware('leather gloves', 60, 30),
      ware('leather gorget', 74, 37),
      ware('leather legs', 80, 40),
      ware('leather cap', 10, 5),
      ware('female leather chest', 116, 18),
      ware('leather bustier arms', 97, 11),
      ware('leather shorts', 86, 14),
      ware('leather skirt', 87, 11),
      // Studded.
      ware('studded arms', 87, 43),
      ware('studded chest', 128, 64),
      ware('studded gloves', 79, 39),
      ware('studded gorget', 73, 36),
      ware('studded legs', 103, 51),
      ware('female studded chest', 142, 71),
      ware('studded bustier arms', 120, 60),
      // Shields.
      ware('buckler', 50, 25),
      ware('wooden shield', 30, 15),
      ware('bronze shield', 66, 33),
      ware('wooden kite shield', 70, 35),
      ware('metal shield', 121, 60),
      ware('metal kite shield', 123, 62),
      ware('heater shield', 231, 115),
      // Plate.
      ware('plate gorget', 104, 52),
      ware('plate chest', 243, 121),
      ware('plate legs', 218, 109),
      ware('plate arms', 188, 94),
      ware('plate gloves', 155, 72),
      // Helms.
      ware('plate helm', 21, 10),
      ware('close helm', 18, 9),
      ware('helmet', 31, 9),
      ware('norse helm', 18, 9),
      ware('bascinet', 18, 9),
      // Chain and ring.
      ware('chain coif', 17, 6),
      ware('chain chest', 143, 71),
      ware('chain legs', 149, 74),
      ware('ringmail chest', 121, 60),
      ware('ringmail legs', 90, 45),
      ware('ringmail arms', 85, 42),
      ware('ringmail gloves', 93, 26),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.leatherArmour,
      ...TOKUNO_WARES.armour,
    ],
    alsoBuys: { 'female plate chest': 113 },
  }),
);
