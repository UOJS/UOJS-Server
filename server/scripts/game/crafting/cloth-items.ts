import { item, type Being } from '@uojs/server/scripting';
import {
  COTTON,
  CROPS,
  FLAX,
  TAINTED_WOOL,
  THREAD,
  WOOL,
  YARNS,
  type Cloth,
  type Crops,
} from './cloth.ts';

/**
 * What cloth is made from and with (game/crafting/cloth.ts): wool, cotton and
 * flax, spun on a wheel; yarn and thread, woven on a loom; scissors, which
 * cut a bolt into cloth and cloth into bandages; and the crops of the
 * farmers' fields (wheat, vegetables, cotton and flax), picked by hand.
 */
const cloth = (by: Being): Cloth | undefined => by.engine.service<Cloth>('cloth');

const wool = item('wool', {
  graphic: WOOL,
  everyOne: true,
  onUse: (fibre, by) => cloth(by)?.spin(by, fibre),
});
const taintedWool = item('tainted wool', {
  graphic: TAINTED_WOOL,
  everyOne: true,
  onUse: (fibre, by) => cloth(by)?.spin(by, fibre),
});
const cotton = item('cotton', {
  graphic: COTTON,
  everyOne: true,
  onUse: (fibre, by) => cloth(by)?.spin(by, fibre),
});
const flax = item('flax', {
  graphic: FLAX[0]!,
  alsoGraphics: FLAX.slice(1),
  everyOne: true,
  onUse: (fibre, by) => cloth(by)?.spin(by, fibre),
});
const yarn = item('yarn', {
  graphic: YARNS[0]!,
  alsoGraphics: YARNS.slice(1),
  everyOne: true,
  onUse: (material, by) => cloth(by)?.weave(by, material),
});
const thread = item('spool of thread', {
  graphic: THREAD,
  everyOne: true,
  onUse: (material, by) => cloth(by)?.weave(by, material),
});
const scissors = item('scissors', {
  graphic: 0x0f9f,
  everyOne: true,
  onUse: (tool, by) => cloth(by)?.cut(by, tool),
});

const plants = Object.values(CROPS).map((crop) =>
  item(crop.kind, {
    graphic: crop.plants[0]!,
    onUse: (plant, by) => by.engine.service<Crops>('crops')?.pick(by, plant),
  }),
);

export default [wool, taintedWool, cotton, flax, yarn, thread, scissors, ...plants];
