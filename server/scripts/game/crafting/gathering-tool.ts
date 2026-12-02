import { item } from '@uojs/server/scripting';
import { GARGOYLES_PICKAXE, PROSPECTORS_TOOL, YIELDS, type Gathering } from './gathering.ts';

/**
 * A pickaxe or a shovel, a hatchet or an axe. Used, it asks where to dig or
 * what to chop (game/crafting/gathering.ts). An axe is a weapon still: this
 * says only what using one does.
 */
const [first = 0x0e86, ...rest] = Object.values(YIELDS).flatMap((kind) => kind.tools);

export const gatheringTool = item('gathering tool', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse(tool, by) {
    by.engine.service<Gathering>('gathering')?.begin(by, tool);
  },
});

/** A pile of ore. Used beside a forge, it is smelted into ingots. */
export const ore = item('ore', {
  graphic: 0x19b9,
  alsoGraphics: [0x19b7, 0x19b8, 0x19ba],
  everyOne: true,
  onUse(pile, by) {
    by.engine.service<Gathering>('gathering')?.smelt(by, pile);
  },
});

/**
 * A gargoyle's pickaxe, of 101 to 125 uses: a pickaxe that digs every vein
 * as the next metal up, and now and then raises that metal's elemental
 * (game/crafting/gathering.ts).
 */
export const gargoylesPickaxe = item(GARGOYLES_PICKAXE, {
  graphic: 0x0e86,
  hue: 0x76c,
  onCreate(tool) {
    tool.set('cliloc', 1041281); // a gargoyle's pickaxe
    tool.set('uses', 101 + Math.floor(Math.random() * 25));
  },
  onLook: () => ({ cliloc: 1041281 }),
  onUse(tool, by) {
    by.engine.service<Gathering>('gathering')?.begin(by, tool);
  },
});

/**
 * A prospector's tool, of fifty uses: used on ground that holds ore, it
 * betters the vein there by one metal (game/crafting/gathering.ts).
 */
export const prospectorsTool = item(PROSPECTORS_TOOL, {
  graphic: 0x0fb4,
  onCreate(tool) {
    tool.set('cliloc', 1049065); // prospector's tool
    tool.set('uses', 50);
  },
  onLook: () => ({ cliloc: 1049065 }),
  onUse(tool, by) {
    by.engine.service<Gathering>('gathering')?.prospect(by, tool);
  },
});
