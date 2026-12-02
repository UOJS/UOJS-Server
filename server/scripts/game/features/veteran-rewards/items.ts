import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { ANKH_GRAPHICS, HEADS, WALL_DECORATIONS, type VeteranRewards } from './index.ts';

/**
 * A veteran's rewards that are things of their own (game/features/veteran-rewards/index.ts
 * says how they are had): the reward cloak and robe (with, from Mondain's
 * Legacy, the plain dress, and from Stygian Abyss the gargish robe and fancy
 * robe), and the deeds of the house decorations with what they place. The dye
 * tubs, ethereal mounts and statuettes are their own kinds' (game/items/dyes.ts,
 * game/items/ethereal-mounts.ts, game/items/statuettes-items.ts), and the later years' things are
 * items-reward-items.ts's and items-addons.ts's.
 *
 * The reward clothes are blessed, of the
 * colour and name of their year, take no dye, give three points against
 * physical harm from Age of Shadows on, and before it add two to their wearer's
 * armour rating merely by being worn.
 */
const rewards = (by: Being): VeteranRewards | undefined =>
  by.engine.service<VeteranRewards>('veteran-rewards');

const dressed = (thing: Thing): void => {
  thing.set('blessed', true);
  thing.set('resists', { physical: 3 });
  thing.set('virtualArmour', 2);
};
const rewardCloak = item('reward cloak', { name: 'a cloak', graphic: 0x1515, onCreate: dressed });
const rewardRobe = item('reward robe', { name: 'a robe', graphic: 0x1f03, onCreate: dressed });
// The plain dress of each year's colours from Mondain's Legacy (Publish 55: "You may now choose a Plain Dress with 3%
// Physical Resist"), and the gargoyles' robe and fancy robe from Stygian Abyss (Publish 66's "SA Entitlement check for
// the gargish Vet Rewards"), worn by gargoyles alone.
const rewardDress = item('reward dress', {
  name: 'a plain dress',
  graphic: 0x1f01,
  alsoGraphics: [0x1f02],
  gargoyles: false,
  since: 'ml',
  onCreate: dressed,
});
const rewardGargishRobe = item('reward gargish robe', {
  name: 'a gargish robe',
  graphic: 0x4000,
  alsoGraphics: [0x4001],
  race: 'gargoyle',
  since: 'sa',
  onCreate: dressed,
});
const rewardGargishFancyRobe = item('reward gargish fancy robe', {
  name: 'a gargish fancy robe',
  graphic: 0x4002,
  alsoGraphics: [0x4003],
  race: 'gargoyle',
  since: 'sa',
  onCreate: dressed,
});

const blessed = (thing: Thing): void => thing.set('blessed', true);
const useDeed = (deed: Thing, by: Being): void => rewards(by)?.useDeed(deed, by);
const useDecoration = (piece: Thing, by: Being): void => rewards(by)?.useDecoration(piece, by);

const wallDeeds: ItemKind[] = WALL_DECORATIONS.flatMap((wall) => [
  item(wall.deed, {
    name: wall.deedName,
    graphic: 0x14f0,
    since: wall.deed === 'banner deed' ? 'lbr' : 'aos',
    onCreate: (deed) => (blessed(deed), deed.set('cliloc', wall.deedCliloc)),
    onUse: useDeed,
  }),
  item(wall.placed, {
    name: wall.placedName,
    graphic: wall.looks[0]!,
    since: wall.deed === 'banner deed' ? 'lbr' : 'aos',
    onUse: useDecoration,
  }),
]);

const flamingHeadDeed = item('flaming head deed', {
  name: 'a flaming head deed',
  graphic: 0x14f0,
  since: 'lbr',
  onCreate: (deed) => (blessed(deed), deed.set('cliloc', 1041050)),
  onUse: useDeed,
});
const flamingHead = item('reward flaming head', {
  name: 'a flaming head',
  graphic: HEADS.north[0],
  since: 'lbr',
  onCreate: (head) => head.set('cliloc', 1041266),
  onUse: useDecoration,
});

const stoneAnkhDeed = item('stone ankh deed', {
  name: 'a stone ankh deed',
  graphic: 0x14f0,
  since: 'aos',
  onCreate: (deed) => (blessed(deed), deed.set('cliloc', 1049773)),
  onUse: useDeed,
});
const stoneAnkh = item('reward stone ankh', {
  name: 'a stone ankh',
  graphic: ANKH_GRAPHICS[0]!,
  since: 'aos',
  onUse: useDecoration,
});

export default [
  rewardCloak,
  rewardRobe,
  rewardDress,
  rewardGargishRobe,
  rewardGargishFancyRobe,
  ...wallDeeds,
  flamingHeadDeed,
  flamingHead,
  stoneAnkhDeed,
  stoneAnkh,
];
