/**
 * Endless Journey's books of lore and their pages (Publishes 109 to 111):
 * the stories a page may be of, each page's words and the pictures the
 * book's window shows beside them. Of the stories only Sherry the Mouse's
 * is known, three pages long.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** One page of a story: its number, its two parts, and the window's pictures (its background, and the small ones at the upper left and the lower right, none where 0). */
export interface LorePage {
  readonly page: number;
  readonly first: string;
  readonly second: string;
  readonly background: number;
  readonly upperLeft: number;
  readonly lowerRight: number;
}

export interface LoreStory {
  readonly key: string;
  readonly name: string;
  readonly pages: readonly LorePage[];
}

export const LORE_STORIES: readonly LoreStory[] = [
  {
    key: 'sherry the mouse',
    name: 'Sherry The Mouse',
    pages: [
      {
        page: 1,
        first:
          'Once upon a time, in the city of Britain, there was a mouse named Sherry. She was a friendly mouse, one that you might offer a piece of cheese every now and again. Sherry lived a relatively normal life, for a mouse at least.',
        second:
          'This was all until that fateful day when she met the most peculiar of people whilst out rummaging the streets of Britain!',
        background: 0xaf1,
        upperLeft: 0xab6,
        lowerRight: 0,
      },
      {
        page: 2,
        first:
          'Before she could even know it Sherry the Mouse was staring straight up a very tall mage! She admired his long flowing robes and magical oddities. She squeaked up at him, "Are you a real mage?"',
        second:
          '"Why yes! Yes I am!", he replied. She was so overcome with excitement! She\'d never met a real mage before! "Can we go on an adventure? I\'ve never recalled before!" The mage, amused at her enthusiasm obliged and before long they vanished!',
        background: 0xaf1,
        upperLeft: 0xab6,
        lowerRight: 0xaaf,
      },
      {
        page: 3,
        first:
          "In an instant Sherry found herself in a frigid tundra. The Mage had taken her to ice island! She'd never seen snow before and this was quite a threat! The air was quiet and she felt herself begin to shiver. The mage, noticing her discomfort",
        second:
          'Offered Sherry a scrap of fabric which she fashioned into a makeshift coat. "Where would you like to see next?" Sherry could barely contain herself, "The world!" she squeaked!',
        background: 0xafb,
        upperLeft: 0xab6,
        lowerRight: 0xaaf,
      },
    ],
  },
];

export const loreStoryOf = (key: unknown): LoreStory | undefined =>
  LORE_STORIES.find((story) => story.key === key);
