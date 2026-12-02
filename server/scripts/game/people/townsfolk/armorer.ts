import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';
import { TOKUNO_WARES } from '../shopkeepers/_tokuno-wares.ts';

/**
 * The armourer: sells and buys leather, studded, plate, chain and ring
 * armour, helmets and metal shields, each ware by its graphic.
 */
export default creature(
  'armorer',
  townsperson('the armourer', 0, {
    outfit: {
      feet: 'boots',
      then: (self) => {
        wear(self, 'halfApron', hue.yellow());
        wear(self, 'bascinet');
      },
    },
    sells: [
      { item: 0x13cd, price: 80, stock: 20, buys: 40 }, // leather arms
      { item: 0x13cc, price: 101, stock: 20, buys: 52 }, // leather chest
      { item: 0x13c6, price: 60, stock: 20, buys: 30 }, // leather gloves
      { item: 0x13c7, price: 74, stock: 20, buys: 37 }, // leather gorget
      { item: 0x13cb, price: 80, stock: 20, buys: 40 }, // leather legs
      { item: 0x1db9, price: 10, stock: 20, buys: 5 }, // leather cap
      { item: 0x1c06, price: 116, stock: 20, buys: 18 }, // female leather chest
      { item: 0x1c0a, price: 97, stock: 20, buys: 11 }, // leather bustier arms
      { item: 0x1c00, price: 86, stock: 20, buys: 14 }, // leather shorts
      { item: 0x1c08, price: 87, stock: 20, buys: 11 }, // leather skirt
      { item: 0x13dc, price: 87, stock: 20, buys: 43 }, // studded arms
      { item: 0x13db, price: 128, stock: 20, buys: 64 }, // studded chest
      { item: 0x13d5, price: 79, stock: 20, buys: 39 }, // studded gloves
      { item: 0x13d6, price: 73, stock: 20, buys: 36 }, // studded gorget
      { item: 0x13da, price: 103, stock: 20, buys: 51 }, // studded legs
      { item: 0x1c02, price: 142, stock: 20, buys: 71 }, // female studded chest
      { item: 0x1c0c, price: 120, stock: 20, buys: 60 }, // studded bustier arms
      { item: 0x1b72, price: 66, stock: 20, buys: 33 }, // bronze shield
      { item: 0x1b73, price: 50, stock: 20, buys: 25 }, // buckler
      { item: 0x1b74, price: 123, stock: 20, buys: 62 }, // metal kite shield
      { item: 0x1b76, price: 231, stock: 20, buys: 115 }, // heater shield
      { item: 0x1b78, price: 70, stock: 20, buys: 35 }, // wooden kite shield
      { item: 0x1b7b, price: 121, stock: 20, buys: 60 }, // metal shield
      { item: 0x1413, price: 104, stock: 20, buys: 52 }, // plate gorget
      { item: 0x1415, price: 243, stock: 20, buys: 121 }, // plate chest
      { item: 0x1411, price: 218, stock: 20, buys: 109 }, // plate legs
      { item: 0x1410, price: 188, stock: 20, buys: 94 }, // plate arms
      { item: 0x1414, price: 155, stock: 20, buys: 72 }, // plate gloves
      { item: 0x1412, price: 21, stock: 20, buys: 10 }, // plate helm
      { item: 0x1408, price: 18, stock: 20, buys: 9 }, // close helm
      { item: 0x140a, price: 31, stock: 20, buys: 9 }, // helmet
      { item: 0x140e, price: 18, stock: 20, buys: 9 }, // norse helm
      { item: 0x140c, price: 18, stock: 20, buys: 9 }, // bascinet
      { item: 0x13bb, price: 17, stock: 20, buys: 6 }, // chain coif
      { item: 0x13bf, price: 143, stock: 20, buys: 71 }, // chain chest
      { item: 0x13be, price: 149, stock: 20, buys: 74 }, // chain legs
      { item: 0x13ec, price: 121, stock: 20, buys: 60 }, // ringmail chest
      { item: 0x13f0, price: 90, stock: 20, buys: 45 }, // ringmail legs
      { item: 0x13ee, price: 85, stock: 20, buys: 42 }, // ringmail arms
      { item: 0x13eb, price: 93, stock: 20, buys: 26 }, // ringmail gloves
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.leatherArmour,
      ...TOKUNO_WARES.armour,
    ],
    alsoBuysGraphics: [
      { graphic: 0x1c02, price: 25 }, // female studded chest
      { graphic: 0x1c0c, price: 27 }, // studded bustier arms
      { graphic: 0x1c04, price: 113 }, // female plate chest
    ],
  }),
);
