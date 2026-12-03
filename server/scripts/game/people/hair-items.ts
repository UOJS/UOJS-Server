import { item } from '@uojs/server/scripting';
import { Sheet, previews } from '../_ui/index.ts';
import type { HairStylists } from './hair-stylists.ts';

/**
 * Hair dye and the hair restyling deed; what they do with one's hair is
 * game/people/hair-stylists.ts.
 *
 * - Hair dye, used within a pace, opens the window of the usual colours for
 *   hair; one chosen dyes hair and beard alike, and the dye is used up (it
 *   must still be in the pack). One with no hair and no beard cannot use it.
 * - Special hair dye and special beard dye, blessed, which the hair stylist
 *   sells for 500,000 gold: used within a pace, each opens the window of
 *   the bright colours; one chosen dyes the hair alone, or the beard alone,
 *   and the dye is used up (it must still be in the pack). One with no hair,
 *   or no beard, cannot use theirs.
 * - A hair restyling deed ("a coupon for a free hair restyling"), blessed,
 *   used from the pack, offers the ten styles of hair (bald among them) with
 *   their pictures, and gives the one chosen for nothing. An elf, from
 *   Mondain's Legacy on, is offered the elves' eight styles and bald.
 */

const HAIR_DYE = item('hair dye', {
  name: 'hair dye',
  graphic: 0x0eff,
  everyOne: true,
  onUse(dye, by) {
    const at = dye.holder ?? dye.spot;
    if (!dye.holder?.is(by) && (!at || by.distanceTo(at) > 1)) return by.tellCliloc(1019045, by); // I can't reach that.
    const stylists = by.engine.service<HairStylists>('hair-stylists');
    stylists?.chooseColour(
      by,
      'regular',
      (hue) => {
        if (!dye.exists) return;
        if (!by.pack || !dye.isWithin(by.pack)) return by.tellCliloc(1042010); // You must have the object in your backpack to use it.
        if (hue === undefined) return by.tellCliloc(501200); // You decide not to dye your hair
        const { hair, beard } = stylists.hairOf(by);
        if (!hair && !beard) return by.tellCliloc(502623); // You cannot use this. You have no hair to dye.
        stylists.setColour(by, hue, { hair: true, beard: true });
        by.tellCliloc(501199); // You dye your hair.
        dye.consume(1);
        by.sound(0x4e);
      },
      'hair dye',
    );
  },
});

/** A dye of the bright colours for the hair alone, or the beard alone. */
const specialDye = (name: string, which: 'hair' | 'beard') =>
  item(name, {
    name,
    graphic: 0x0e26,
    onCreate(dye) {
      dye.set('blessed', true);
    },
    onUse(dye, by) {
      const at = dye.holder ?? dye.spot;
      if (!dye.holder?.is(by) && (!at || by.distanceTo(at) > 1)) return by.tellCliloc(1019045, by); // I can't reach that.
      const stylists = by.engine.service<HairStylists>('hair-stylists');
      stylists?.chooseColour(
        by,
        'bright',
        (hue) => {
          if (!dye.exists) return;
          if (!by.pack || !dye.isWithin(by.pack)) return by.tellCliloc(1042010); // You must have the object in your backpack to use it.
          if (hue === undefined) return by.tellCliloc(501200); // You decide not to dye your hair
          if (!stylists.hairOf(by)[which]) return by.tellCliloc(502623); // You cannot use this. You have no hair to dye.
          stylists.setColour(by, hue, which === 'hair' ? { hair: true } : { beard: true });
          by.tellCliloc(501199); // You dye your hair.
          dye.consume(1);
          by.sound(0x4e);
        },
        which === 'hair' ? 'special hair dye' : 'special beard dye',
      );
    },
  });
const SPECIAL_HAIR_DYE = specialDye('special hair dye', 'hair');
const SPECIAL_BEARD_DYE = specialDye('special beard dye', 'beard');

/** The deed's styles: what each is called, its hair for a woman and a man, and its picture for each. */
const DEED_STYLES: readonly {
  label: readonly [female: string, male: string];
  item: readonly [number, number];
  gump: readonly [number, number];
}[] = [
  { label: ['Bald', 'Bald'], item: [0, 0], gump: [0, 0] },
  { label: ['Short', 'Short'], item: [0x203b, 0x203b], gump: [0xed1c, 0xc60c] },
  { label: ['Long', 'Long'], item: [0x203c, 0x203c], gump: [0xed1d, 0xc60d] },
  { label: ['Ponytail', 'Ponytail'], item: [0x203d, 0x203d], gump: [0xed1e, 0xc60e] },
  { label: ['Mohawk', 'Mohawk'], item: [0x2044, 0x2044], gump: [0xed27, 0xc60f] },
  { label: ['Pageboy', 'Pageboy'], item: [0x2045, 0x2045], gump: [0xed26, 0xed26] },
  { label: ['Buns', 'Receding'], item: [0x2046, 0x2048], gump: [0xed28, 0xede5] },
  { label: ['2-tails', '2-tails'], item: [0x2049, 0x2049], gump: [0xede6, 0xede6] },
  { label: ['Topknot', 'Topknot'], item: [0x204a, 0x204a], gump: [0xed29, 0xed29] },
  { label: ['Curly', 'Curly'], item: [0x2047, 0x2047], gump: [0xed25, 0xc618] },
];
/** The elves' styles, as the others are: bald and their eight. */
const ELF_DEED_STYLES: typeof DEED_STYLES = [
  { label: ['Bald', 'Bald'], item: [0, 0], gump: [0, 0] },
  { label: ['Long Feather', 'Long Feather'], item: [0x2fc0, 0x2fc0], gump: [0xedf5, 0xc6e5] },
  { label: ['Short', 'Short'], item: [0x2fc1, 0x2fc1], gump: [0xedf6, 0xc6e6] },
  { label: ['Mullet', 'Mullet'], item: [0x2fc2, 0x2fc2], gump: [0xedf7, 0xc6e7] },
  { label: ['Topknot', 'Topknot'], item: [0x2fce, 0x2fce], gump: [0xeddc, 0xc6cc] },
  { label: ['Long Braid', 'Long Braid'], item: [0x2fcf, 0x2fcf], gump: [0xeddd, 0xc6cd] },
  { label: ['Spiked', 'Spiked'], item: [0x2fd1, 0x2fd1], gump: [0xeddf, 0xc6cf] },
  { label: ['Flower', 'Mid Long'], item: [0x2fcc, 0x2fbf], gump: [0xedda, 0xc6e4] },
  { label: ['Buns', 'Long'], item: [0x2fd0, 0x2fcd], gump: [0xedde, 0xc6cb] },
];
/** Where each style sits in the window: its box, its words, its picture and its button. */
const LAYOUT: readonly (readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
])[] = [
  [425, 280, 342, 295, 0, 0, 310, 292],
  [235, 60, 150, 75, 168, 20, 118, 73],
  [235, 115, 150, 130, 168, 70, 118, 128],
  [235, 170, 150, 185, 168, 130, 118, 183],
  [235, 225, 150, 240, 168, 185, 118, 238],
  [425, 60, 342, 75, 358, 18, 310, 73],
  [425, 115, 342, 130, 358, 75, 310, 128],
  [425, 170, 342, 185, 358, 125, 310, 183],
  [425, 225, 342, 240, 358, 185, 310, 238],
  [235, 280, 150, 295, 168, 245, 118, 292],
];

/**
 * The deed's Hairstyle Selection, as the game sends it: the ten styles for a
 * woman or a man (an elf's nine), each with its picture in a box and its
 * button, and CANCEL. A button stands for the style's place in the list.
 */
export function deedSheet(female: boolean, elf = false): Sheet<number | 'cancel'> {
  const f = female ? 0 : 1;
  const sheet = new Sheet<number | 'cancel'>({ width: 400, height: 385, frame: 0xa28 })
    .text(140, 15, 'HAIRSTYLE SELECTION MENU')
    .button(75, 330, 'cancel')
    .text(110, 332, 'CANCEL');
  (elf ? ELF_DEED_STYLES : DEED_STYLES).forEach((style, i) => {
    const [boxX, boxY, wordsX, wordsY, pictureX, pictureY, buttonX, buttonY] = LAYOUT[i]!;
    sheet.text(wordsX - 100, wordsY - 10, style.label[f]);
    if (pictureX !== 0)
      sheet
        .panel(boxX - 100, boxY - 10, 50, 50, 0xa3c)
        .picture(pictureX - 100, pictureY - 10, style.gump[f]);
    sheet.button(buttonX - 100, buttonY - 10, i, [0xfa5, 0xfa7]);
  });
  return sheet;
}

previews(
  'hairstyle selection',
  {
    "a man's styles": () => deedSheet(false),
    "a woman's styles": () => deedSheet(true),
    "an elf's styles": () => deedSheet(false, true),
  },
  {
    description: 'A hair restyling deed: a new style of hair, for nothing.',
    file: import.meta.url,
  },
);

const HAIR_RESTYLING_DEED = item('hair restyling deed', {
  name: 'a coupon for a free hair restyling',
  graphic: 0x14f0,
  // Blessed from the moment it is made, so an unused one stays with its owner at death.
  onCreate(deed) {
    deed.set('blessed', true);
  },
  onUse(deed, by) {
    // One made before it was blessed so is blessed when first used.
    if (!deed.data['blessed']) deed.set('blessed', true);
    if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const f = by.female ? 0 : 1;
    const elf = by.race === 'elf' && by.engine.era.atLeast('ml');
    const styles = elf ? ELF_DEED_STYLES : DEED_STYLES;
    deedSheet(by.female, elf).showThen(by, (answer) => {
      const style = typeof answer?.pressed === 'number' ? styles[answer.pressed] : undefined;
      if (!style || by.dead || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
      by.engine.service<HairStylists>('hair-stylists')?.setStyle(by, 'hair', style.item[f]);
      deed.remove();
    });
  },
});

export default [HAIR_DYE, SPECIAL_HAIR_DYE, SPECIAL_BEARD_DYE, HAIR_RESTYLING_DEED];
