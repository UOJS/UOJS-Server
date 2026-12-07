import { system, type Being } from '@uojs/server/scripting';
import {
  button,
  column,
  divider,
  previews,
  row,
  sample,
  text,
  window,
} from '../../game/_ui/index.ts';

/**
 * A character sheet, to show a window of a script's own making.
 *
 *     [sheet
 *
 * The window is made with the game's window library (game/_ui; the guide is
 * https://uojs.dev/docs/scripting/windows): boxes inside boxes, laid out by the server from the
 * client's own fonts, so no x or y is written anywhere. It is drawn from a
 * plain view of the character, which is also what its previews hand it, so
 * the panel's Windows page can show it without anyone in the game.
 */

// What the sheet shows, as plain values: the character's name and a list of labels and figures.
interface SheetView {
  name: string;
  figures: readonly (readonly [label: string, value: string])[];
}

// The view of someone as they are now.
const viewOf = (by: Being): SheetView => ({
  name: by.name,
  figures: [
    ['Hit points', `${by.hits} of ${by.hitsMax}`],
    ['Mana', `${by.mana} of ${by.manaMax}`],
    ['Stamina', `${by.stam} of ${by.stamMax}`],
    ['Gold in pack', String(by.gold)],
    ['Standing in', by.regions.join(', ') || 'open country'],
    ['Spells beyond the book', by.spells.join(', ') || 'none'],
  ],
});

// What its buttons stand for.
type Press = 'again' | 'close';

// The window, from the view: a column of label-and-figure rows, a rule, and two buttons side by side.
const sheet = (view: SheetView) =>
  window<Press>(
    { title: view.name, width: 340, gap: 'm' },
    column(
      { gap: 's' },
      ...view.figures.map(([label, value]) =>
        row(
          { gap: 'm' },
          text(label, { width: 150 }), // the labels in a column of their own, 150 wide
          text(value, { tone: 'gold', wrap: true, width: 'grow' }), // the figures in the theme's gold, wrapped to what is left
        ),
      ),
    ),
    divider(),
    row(
      { gap: 'l' },
      button<Press>('again', { label: 'Look again' }),
      button<Press>('close', { label: 'Close' }),
    ),
  );

// Previews: the sheet drawn from made-up views, for the panel's Windows page and the layout checker.
previews(
  'character sheet',
  {
    'a mage': () =>
      sheet({
        name: sample.name(0),
        figures: [
          ['Hit points', '72 of 80'],
          ['Mana', '100 of 100'],
          ['Stamina', '41 of 60'],
          ['Gold in pack', '1250'],
          ['Standing in', 'Britain'],
          ['Spells beyond the book', 'frost bolt'],
        ],
      }),
    'out in the wild, with many spells': () =>
      sheet({
        name: sample.name(3),
        figures: [
          ['Hit points', '12 of 95'],
          ['Mana', '3 of 40'],
          ['Stamina', '88 of 90'],
          ['Gold in pack', '0'],
          ['Standing in', 'open country'],
          ['Spells beyond the book', 'frost bolt, ember ward, call of the deep, stone skin'],
        ],
      }),
  },
  { description: 'The character sheet example ([sheet).', file: import.meta.url },
);

async function open(by: Being): Promise<void> {
  const answer = await sheet(viewOf(by)).show(by);
  // A window shows how things stood when it was drawn; looking again draws a new one.
  if (answer?.pressed === 'again') await open(by);
}

export default system(
  'character-sheet',
  ({ command }) => {
    command('sheet', { help: 'your character at a glance', run: open });
  },
  "An example: a window of a script's own making, showing a character's sheet.",
);
