import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { REWARD_ADDONS, SHED_GRAPHICS } from './_addons.ts';
import type { RewardAddons } from './addons.ts';

/**
 * The veterans' house add-ons that work (game/features/veteran-rewards/addons.ts says
 * how): their deeds, their pieces, the garden shed's shed and barrel, and
 * the two rewards that are things rather than add-ons, the potted cactus and
 * the brazier, with the brazier's flame.
 */
const rewards = (by: Being | Thing): RewardAddons | undefined =>
  by.engine.service<RewardAddons>('reward-addons');

/** Each deed: named by the client's words, used from the pack. */
const deeds: ItemKind[] = REWARD_ADDONS.map((type) =>
  item(type.deed, {
    graphic: 0x14f0,
    since: type.since,
    onCreate: (deed) => deed.set('cliloc', type.cliloc),
    onUse: (deed, by) => rewards(by)?.useDeed(deed, by),
    tooltip: (deed) => rewards(deed)?.deedTooltip(deed) ?? [],
  }),
);

/** A piece of a placed one: what using it or dropping on it does is its add-on's. The ankh of sacrifice is used by ghosts. */
const piece = item('reward addon piece', {
  graphic: 0x14f0,
  since: 'ml',
  ghosts: true,
  onUse: (thing, by) => rewards(by)?.usePiece(thing, by),
  onReceive: (thing, given, by) => rewards(by)?.receive(thing, given, by) ?? false,
  tooltip: (thing) => rewards(thing)?.pieceTooltip(thing) ?? [],
});

/** The garden shed and its barrel: containers, opened and filled by whom the shed lets in. */
const shedParts: ItemKind[] = (
  [
    ['garden shed', SHED_GRAPHICS.south[0], SHED_GRAPHICS.east[0]],
    ['garden shed barrel', SHED_GRAPHICS.south[1], SHED_GRAPHICS.east[1]],
  ] as const
).map(([key, south, east]) =>
  item(key, {
    graphic: south,
    alsoGraphics: [east],
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1153492), // garden shed
    onUse: (thing, by) => rewards(by)?.openShed(thing, by),
    onReceive: (thing, given, by) => rewards(by)?.fillShed(thing, given, by) ?? false,
  }),
);

/** The potted cactus deed: a cactus of six, at random, into the pack (Publish 55). */
const cactusDeed = item('potted cactus deed', {
  graphic: 0x14f0,
  since: 'ml',
  onCreate: (deed) => deed.set('cliloc', 1080407), // Potted Cactus Deed
  onUse: (deed, by) => rewards(by)?.useCactusDeed(deed, by),
});
const cactus = item('reward potted cactus', {
  graphic: 0x1e0f,
  alsoGraphics: [0x1e10, 0x1e11, 0x1e12, 0x1e13, 0x1e14],
  since: 'ml',
  onCreate: (thing) => thing.set('weight', 5),
});

/** The brazier deed: a tall or short brazier, at random, into the pack (Publish 55). */
const brazierDeed = item('brazier deed', {
  graphic: 0x14f0,
  since: 'ml',
  onCreate: (deed) => deed.set('cliloc', 1080527), // Brazier Deed
  onUse: (deed, by) => rewards(by)?.useBrazierDeed(deed, by),
});
const brazier = item('reward brazier', {
  graphic: 0x19aa,
  alsoGraphics: [0x19bb],
  since: 'ml',
  onCreate: (thing) => {
    thing.set('weight', 10);
    thing.set('blessed', true);
  },
  onUse: (thing, by) => rewards(by)?.useBrazier(thing, by),
});
const flame = item('reward brazier flame', { graphic: 0x19ab, since: 'ml' });

export default [...deeds, piece, ...shedParts, cactusDeed, cactus, brazierDeed, brazier, flame];
