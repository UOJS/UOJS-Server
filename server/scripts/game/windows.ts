import { system } from '@uojs/server/scripting';
import { themes, useDefaultTheme, useWorldEra } from './_ui/index.ts';

/**
 * The look of the shard's windows: which theme a window laid out by the
 * server is drawn in when it names none (`_ui/theme.ts`). The game's own
 * windows in their classic looks keep theirs whatever is chosen here.
 *
 * Read again with the scripts, the choice is let go before the system sets
 * it up anew: switched off, windows are in the standard theme.
 */
useDefaultTheme(undefined);
useWorldEra(undefined);

export default system(
  'windows',
  ({ engine, settings }) => {
    const names = themes().map((one) => one.name);
    const mine = settings({
      theme: {
        label: 'Theme of windows',
        help: `How the windows laid out by the server look when they name no theme of their own: ${names.join(', ')}. The game's windows in their classic looks keep theirs.`,
        type: 'choice',
        default: 'standard',
        options: names,
      },
    });
    useDefaultTheme(() => String(mine.theme));
    // A skill picker drawn with no one to show it to (a preview) offers the skills of the world's era.
    useWorldEra(() => engine.era);
  },
  "How the shard's windows look: the theme of those that name none.",
);
