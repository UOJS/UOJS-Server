import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * Neil the iron worker: sells and buys a blacksmith's wares, each ware by its
 * graphic. A man of his own looks: long hair and a short beard, a ringmail
 * tunic under a doublet, short pants, a bandana and a smith's hammer.
 */
export default creature(
  'neil',
  townsperson('the iron worker', 0, {
    givenNames: ['Neil'],
    bodies: [400],
    hue: 0x83f5,
    wears: [
      [0x203c, 11, 0x46f], // long hair
      [0x203f, 16, 0x46f], // a short beard
      [0x13e3, 1, 0], // a smith's hammer
      [0x152e, 4, 0x3a], // short pants
      [0x1540, 6, 0x30], // a bandana
      [0x1f7b, 17, 0x13], // a doublet
      [0x13ec, 13, 0], // a ringmail tunic
    ],
    sells: [
      { item: 0x1bf2, price: 5, stock: 16, buys: 4 }, // iron ingot
      { item: 0x0fbb, price: 13, stock: 14, buys: 7 }, // tongs
      { item: 0x1b72, price: 66, stock: 20, buys: 33 }, // bronze shield
      { item: 0x1b73, price: 50, stock: 20, buys: 25 }, // buckler
      { item: 0x1b74, price: 123, stock: 20, buys: 62 }, // metal kite shield
      { item: 0x1b76, price: 231, stock: 20, buys: 115 }, // heater shield
      { item: 0x1b78, price: 70, stock: 20, buys: 35 }, // wooden kite shield
      { item: 0x1b7b, price: 121, stock: 20, buys: 60 }, // metal shield
      { item: 0x1b7a, price: 30, stock: 20, buys: 15 }, // wooden shield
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
      { item: 0x0f45, price: 30, stock: 20, buys: 15 }, // executioners axe
      { item: 0x0f4d, price: 60, stock: 20, buys: 30 }, // bardiche
      { item: 0x0f47, price: 26, stock: 20, buys: 13 }, // battle axe
      { item: 0x1443, price: 32, stock: 20, buys: 16 }, // two handed axe
      { item: 0x13b2, price: 35, stock: 20, buys: 17 }, // bow
      { item: 0x13f6, price: 14, stock: 20, buys: 7 }, // butcher knife
      { item: 0x0f50, price: 46, stock: 20, buys: 23 }, // crossbow
      { item: 0x13fd, price: 55, stock: 20, buys: 27 }, // heavy crossbow
      { item: 0x1441, price: 24, stock: 20, buys: 12 }, // cutlass
      { item: 0x0f52, price: 21, stock: 20, buys: 10 }, // dagger
      { item: 0x143e, price: 42, stock: 20, buys: 21 }, // halberd
      { item: 0x143d, price: 26, stock: 20, buys: 13 }, // hammer pick
      { item: 0x13ff, price: 33, stock: 20, buys: 16 }, // katana
      { item: 0x1401, price: 32, stock: 20, buys: 16 }, // kryss
      { item: 0x0f5e, price: 35, stock: 20, buys: 17 }, // broadsword
      { item: 0x0f61, price: 55, stock: 20, buys: 27 }, // longsword
      { item: 0x13b8, price: 27, stock: 20, buys: 13 }, // thin longsword
      { item: 0x13b9, price: 55, stock: 20, buys: 27 }, // viking sword
      { item: 0x0ec3, price: 15, stock: 20, buys: 7 }, // cleaver
      { item: 0x0f49, price: 40, stock: 20, buys: 20 }, // axe
      { item: 0x0f4b, price: 52, stock: 20, buys: 26 }, // double axe
      { item: 0x0e86, price: 22, stock: 20, buys: 11 }, // pickaxe
      { item: 0x0e87, price: 19, stock: 20, buys: 9 }, // pitchfork
      { item: 0x13b6, price: 36, stock: 20, buys: 18 }, // scimitar
      { item: 0x0ec4, price: 14, stock: 20, buys: 7 }, // skinning knife
      { item: 0x13fb, price: 33, stock: 20, buys: 16 }, // large battle axe
      { item: 0x13b0, price: 29, stock: 20, buys: 14 }, // war axe
      { item: 0x26bb, price: 35, stock: 20, buys: 17, since: 'aos' }, // bone harvester
      { item: 0x26c1, price: 37, stock: 20, buys: 18, since: 'aos' }, // crescent blade
      { item: 0x26bf, price: 35, stock: 20, buys: 17, since: 'aos' }, // double bladed staff
      { item: 0x26c0, price: 34, stock: 20, buys: 17, since: 'aos' }, // lance
      { item: 0x26be, price: 39, stock: 20, buys: 19, since: 'aos' }, // pike
      { item: 0x26ba, price: 39, stock: 20, buys: 19, since: 'aos' }, // scythe
      { item: 0x26c2, price: 50, stock: 20, buys: 25, since: 'aos' }, // composite bow
      { item: 0x26c3, price: 57, stock: 20, buys: 28, since: 'aos' }, // repeating crossbow
      { item: 0x0df1, price: 22, stock: 20, buys: 11 }, // black staff
      { item: 0x13b4, price: 16, stock: 20, buys: 8 }, // club
      { item: 0x13f8, price: 16, stock: 20, buys: 8 }, // gnarled staff
      { item: 0x0f5c, price: 28, stock: 20, buys: 14 }, // mace
      { item: 0x143b, price: 21, stock: 20, buys: 10 }, // maul
      { item: 0x0e89, price: 19, stock: 20, buys: 9 }, // quarter staff
      { item: 0x0e81, price: 20, stock: 20, buys: 10 }, // shepherds crook
      { item: 0x13e3, price: 21, stock: 20, buys: 10 }, // smith hammer
      { item: 0x1403, price: 23, stock: 20, buys: 11 }, // short spear
      { item: 0x0f62, price: 31, stock: 20, buys: 15 }, // spear
      { item: 0x1439, price: 25, stock: 20, buys: 12 }, // war hammer
      { item: 0x1407, price: 31, stock: 20, buys: 15 }, // war mace
      { item: 0x26bc, price: 39, stock: 20, buys: 18, since: 'aos' }, // scepter
      { item: 0x26bd, price: 40, stock: 20, buys: 16, since: 'aos' }, // bladed staff
      { item: 'malleable alloy', price: 50, stock: 500, since: 'hs' }, // High Seas' refinement metal
    ],
    alsoBuysGraphics: [
      { graphic: 0x1c04, price: 113 }, // female plate chest
      { graphic: 0x1c06, price: 18 }, // female leather chest
      { graphic: 0x1c02, price: 25 }, // female studded chest
      { graphic: 0x1c00, price: 14 }, // leather shorts
      { graphic: 0x1c08, price: 11 }, // leather skirt
      { graphic: 0x1c0a, price: 11 }, // leather bustier arms
      { graphic: 0x1c0c, price: 27 }, // studded bustier arms
    ],
  }),
);
