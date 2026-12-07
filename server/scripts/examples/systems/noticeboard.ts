import { system } from '@uojs/server/scripting';
import { button, check, entry, previews, sample, text, window } from '../../game/_ui/index.ts';

/**
 * A noticeboard, to show a window that asks for something back.
 *
 *     [notices        read the board, post to it, take your own notices down
 *
 * The window is made with the game's window library (game/_ui; the guide is
 * https://uojs.dev/docs/scripting/windows): words, boxes to tick, a box to type in and a button,
 * stacked down and laid out by the server. What comes back is the button
 * pressed, what was typed and what was ticked, each by the name the script
 * gave it.
 */

interface Notice {
  by: number;
  name: string;
  text: string;
}

// The most notices the board holds: the oldest come down as new ones go up.
const MOST = 12;

// What the window shows, as plain values: each notice in words, and whether the one looking may take it down.
interface BoardView {
  notices: readonly { words: string; mayTakeDown: boolean }[];
}

// The window, from the view. Its one button stands for 'done'; the ticks are named by the notice's place.
const board = (view: BoardView) =>
  window<'done'>(
    { title: 'The noticeboard', width: 420, gap: 'm' },
    view.notices.length === 0 && text('The board is bare.', { tone: 'muted' }),
    // Your own notices, and for staff everyone's, have a box to tick for taking them down.
    ...view.notices.map((notice, i) =>
      notice.mayTakeDown
        ? check(String(i), { label: notice.words })
        : text(notice.words, { wrap: true }),
    ),
    text('Pin up a notice:'),
    entry('text', { limit: 80 }),
    button('done', { label: 'Post, and take down what is ticked' }),
  );

previews(
  'noticeboard',
  {
    bare: () => board({ notices: [] }),
    'three notices, one your own': () =>
      board({
        notices: [
          { words: `${sample.name(1)}: Arrows for sale, ask at the bowyer's.`, mayTakeDown: false },
          { words: `${sample.name(0)}: Lost, a grey cat answering to Smoke.`, mayTakeDown: true },
          { words: `${sample.name(2)}: ${sample.words(1)}`, mayTakeDown: false },
        ],
      }),
  },
  { description: 'The noticeboard example ([notices).', file: import.meta.url },
);

export default system(
  'noticeboard',
  ({ store, command }) => {
    const notices = (): Notice[] => store.get<Notice[]>('notices') ?? [];

    command('notices', {
      help: 'read the noticeboard, and post to it',
      async run(by) {
        const now = notices();
        const answer = await board({
          notices: now.map((notice) => ({
            words: `${notice.name}: ${notice.text}`,
            mayTakeDown: notice.by === by.serial || by.isStaff,
          })),
        }).show(by);
        if (answer?.pressed !== 'done') return;

        // The board is read again: others may have changed it while this window was open.
        const taken = new Set(now.filter((_, i) => answer.on(String(i))));
        let after = notices().filter(
          (notice) =>
            ![...taken].some((gone) => gone.by === notice.by && gone.text === notice.text),
        );
        const typed = answer.typed('text').trim();
        if (typed !== '')
          after = [...after, { by: by.serial, name: by.name, text: typed }].slice(-MOST);
        store.set('notices', after);
        by.tell(
          typed !== ''
            ? 'Your notice is pinned to the board.'
            : taken.size > 0
              ? 'Taken down.'
              : 'You leave the board as it was.',
        );
      },
    });
  },
  'An example: notices players post for everyone to read.',
);
