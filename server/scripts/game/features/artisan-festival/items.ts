import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { PRESENTS, REWARD_TYPES, STAR, TREE_LOOKS, looksOf, type RewardType } from './_data.ts';
import type { ArtisanFestival } from './index.ts';

/**
 * The Artisan Festival's things (game/features/artisan-festival/index.ts), from
 * Time of Legends' Publish 95: the city's holiday tree and its star, the
 * presents laid under it, Santa's Gift Bag by the elf (1157280), the Special
 * Gift a winner is given (0x9E1A, "A Special Gift for ~1_NAME~", 1157163),
 * and the rewards, each of Virtue or of Vice:
 *
 * - paper lanterns ("can be toggled on and off; act as light sources") and
 *   wood sculptures ("animated; toggled by double-clicking"), within two
 *   paces, or in the pack;
 * - throw pillows and paintings;
 * - from Endless Journey, stained glass windows (Publish 109 and 111) and
 *   blankets, which "can be double-clicked to fold and unfold" (Publish
 *   109).
 *
 * Each reward may be turned between its two ways from its menu (Rotate,
 * 1151586): in the pack, or where it stands in a house by one of the
 * house's owners. Every one is marked an Artisan Festival reward
 * (`artisanFestivalReward`), as Clean Up Britannia values them.
 */
const festival = (thing: Thing): ArtisanFestival | undefined =>
  thing.engine.service<ArtisanFestival>('artisan-festival');

const fixedThing = (key: string, graphic: number, alsoGraphics: readonly number[] = []) =>
  item(key, {
    graphic,
    alsoGraphics,
    since: 'tol',
    onCreate(thing) {
      thing.setFixed(true);
    },
  });

const reward = (type: RewardType): ItemKind => {
  const { kind, cliloc, since } = REWARD_TYPES[type];
  const [graphic, ...alsoGraphics] = looksOf(type);
  return item(kind, {
    graphic: graphic!,
    alsoGraphics,
    since,
    onCreate(thing) {
      thing.set('artisanFestivalReward', true);
    },
    onLook: () => ({ cliloc }),
    onUse(thing: Thing, by: Being) {
      festival(thing)?.useReward(thing, by);
    },
  });
};

export default [
  fixedThing('artisan festival tree', TREE_LOOKS[1]![0]!, Object.values(TREE_LOOKS).flat()),
  fixedThing('artisan festival star', STAR.graphic),
  fixedThing('artisan festival present', PRESENTS.looks[0], PRESENTS.looks.slice(1)),
  item("santa's gift bag", {
    graphic: 0x9db5,
    since: 'tol',
    onCreate(bag) {
      bag.setFixed(true);
    },
    onLook: () => ({ cliloc: 1157280 }), // Santa's Gift Bag
    onUse: (bag, by) => festival(bag)?.claim(bag, by),
  }),
  item('artisan festival special gift', {
    graphic: 0x9e1a,
    since: 'tol',
    onLook: (gift) => ({ cliloc: 1157163, args: String(gift.data['ownerName'] ?? 'Somebody') }), // A Special Gift for ~1_NAME~
  }),
  reward('lantern'),
  reward('pillow'),
  reward('painting'),
  reward('sculpture'),
  reward('stained glass window'),
  reward('blanket'),
];
