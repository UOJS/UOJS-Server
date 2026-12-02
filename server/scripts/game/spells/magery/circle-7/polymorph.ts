import { spell, type Being } from '@uojs/server/scripting';
import {
  pickFromSheet,
  pickFromThen,
  previews,
  selectionGrid,
  windowKind,
  type Sheet,
} from '../../../_ui/index.ts';
import type { Disguises } from '../../../magic/disguises.ts';
import { polymorphProblem } from '../../../magic/_guises.ts';

/** The list of shapes before Samurai Empire: a window of its own. */
const POLYMORPH_LIST = windowKind(0x5301, import.meta.url, 'Polymorph (before Samurai Empire)');

const disguises = (caster: Being): Disguises | undefined =>
  caster.engine.service<Disguises>('disguises');

/**
 * The caster takes another shape for a while: a second for each point of
 * Magery, and never more than two minutes. A spell of the seventh circle.
 * From Mondain's Legacy on the shape lasts until the spell is cast again,
 * and casting it again only ends it.
 *
 * What to become is chosen first, from a window, as it always was; the
 * spell is cast once that is settled, and nothing is spent before. From
 * Samurai Empire on the window has each shape as a button with its picture
 * and its name in the client's words, ten to a page.
 */
/** Each shape's button, in the order of SHAPES: the picture's graphic, the client's word for it, and where the picture sits on its button. */
const ENTRIES: readonly (readonly [art: number, cliloc: number, x: number, y: number])[] = [
  [8401, 1015236, 15, 10],
  [8405, 1015237, 17, 10],
  [8426, 1015238, 18, 10],
  [8473, 1015239, 20, 14],
  [8437, 1015240, 23, 10],
  [8399, 1015241, 22, 10],
  [8411, 1015242, 22, 12],
  [8417, 1015243, 26, 10],
  [8397, 1015244, 29, 8],
  [8398, 1015254, 29, 10],
  [8424, 1015246, 5, 10],
  [8416, 1015247, 29, 10],
  [8414, 1015248, 26, 10],
  [8409, 1015249, 22, 10],
  [8415, 1015250, 24, 9],
  [8425, 1015251, 25, 9],
  [8408, 1015252, 25, 8],
  [8403, 1015253, 25, 8],
];

/** The polymorph window from Samurai Empire on, as the game sends it: a button with a picture for each shape, ten to a page. */
const newPolymorphSheet = (): Sheet<number | 'cancel'> =>
  selectionGrid<number, 'cancel'>({
    title: 1015234, // <center>Polymorph Selection Menu</center>
    cancel: { value: 'cancel', cliloc: 1060051 }, // CANCEL
    at: [0, 0],
    entries: ENTRIES.map(([art, cliloc, x, y], i) => ({
      value: i,
      item: { graphic: art, at: [x, y] as const },
      label: { cliloc },
    })),
  });

const SHAPES: readonly (readonly [name: string, body: number])[] = [
  ['A chicken', 0xd0],
  ['A dog', 0xd9],
  ['A wolf', 0xe1],
  ['A panther', 0xd6],
  ['A gorilla', 0x1d],
  ['A black bear', 0xd3],
  ['A grizzly bear', 0xd4],
  ['A polar bear', 0xd5],
  ['A man', 0x190],
  ['A woman', 0x191],
  ['A slime', 0x33],
  ['An orc', 0x11],
  ['A lizard man', 0x21],
  ['A gargoyle', 0x04],
  ['An ogre', 0x01],
  ['A troll', 0x36],
  ['An ettin', 0x02],
  ['A daemon', 0x09],
];

/** The list of shapes before Samurai Empire: each by its name, over pages. */
const shapeList = {
  title: 'What would you become?',
  kind: POLYMORPH_LIST,
  items: SHAPES,
  label: ([name]: (typeof SHAPES)[number]) => name,
};

previews(
  'polymorph',
  {
    'from Samurai Empire': () => newPolymorphSheet(),
    'before Samurai Empire': {
      draw: () => pickFromSheet(shapeList, 0),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'page' in pressed && pressed.page === 1
          ? 'before Samurai Empire, the second page'
          : undefined,
    },
    'before Samurai Empire, the second page': () => pickFromSheet(shapeList, 1),
  },
  {
    description:
      "Polymorph's choice of what to become: the selection grid of the game's from Samurai Empire, a list before.",
    file: import.meta.url,
  },
);

export default spell('Polymorph', {
  book: 56,
  circle: 7,
  words: 'Vas Ylem Rel',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk"],
  gesture: 221,
  canCast(caster) {
    const now = disguises(caster)?.kind(caster);
    if (now === 'polymorph') {
      if (!caster.engine.era.atLeast('ml')) return 'You are already under a similar effect.';
      // From Mondain's Legacy on, the spell begun again only ends the shape, at no cost.
      disguises(caster)?.end(caster, true);
      return 'You return to your own shape.';
    }
    if (now === 'incognito' || now === 'kit') return 'You cannot polymorph while disguised.'; // 502167
    const no = polymorphProblem(caster);
    if (no) return no;
    if (typeof caster.data['polymorphInto'] === 'number') return undefined;
    // Not chosen yet: ask, and begin the spell when they have.
    const chosen = (index: number | undefined): void => {
      const shape = index === undefined ? undefined : SHAPES[index];
      if (!shape || caster.gone || caster.dead) return;
      caster.data['polymorphInto'] = shape[1];
      if (!caster.cast('Polymorph')) delete caster.data['polymorphInto'];
    };
    if (caster.engine.era.atLeast('se'))
      newPolymorphSheet().showThen(caster, (answer) =>
        chosen(typeof answer?.pressed === 'number' ? answer.pressed : undefined),
      );
    else
      pickFromThen(caster, shapeList, (shape) =>
        chosen(shape === undefined ? undefined : SHAPES.indexOf(shape)),
      );
    return 'Choose what you would become.';
  },
  cast(caster, _target, magic) {
    const body = caster.data['polymorphInto'];
    delete caster.data['polymorphInto'];
    if (typeof body !== 'number') return;
    // From Mondain's Legacy on, for as long as the caster likes.
    disguises(caster)?.polymorph(
      caster,
      body,
      caster.engine.era.atLeast('ml') ? undefined : Math.min(120, magic.magery),
    );
    magic.glow(caster, 0x373a, 10, 15, 0x209);
  },
});
