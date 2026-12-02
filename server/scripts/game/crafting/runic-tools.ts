import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import {
  LEATHERS,
  METALS,
  WOODS,
  runicFletcherKind,
  runicKind,
  runicMalletKind,
  runicSawKind,
} from './_materials.ts';
import type { Crafting } from './crafting.ts';

/**
 * Runic tools: a hammer of each coloured metal and a sewing kit of each
 * coloured leather, in every era (they are the rewards of smiths' and
 * tailors' bulk orders, which are older than Age of Shadows); from Mondain's
 * Legacy on a dovetail saw and fletcher's tools of oak, ash, yew and
 * heartwood. Each is the trade's tool as any other is. From Age of Shadows
 * on what it makes of its own material is given magic properties: so many,
 * so strong, by the material (_materials.ts; crafting.ts gives them). Before
 * it a hammer makes a weapon of its own metal magic by the metal (durable
 * and accurate for dull copper, up to indestructible, supremely accurate
 * and of vanquishing for valorite: crafting.ts), and a sewing kit, there
 * being no coloured leather to work then, is a sewing kit and no more.
 * Smiths' and tailors' come of their bulk orders;
 * the woods' of Heartwood's craftsmen's satchels (game/quests/reward-bags.ts),
 * with 45, 35, 25 or 15 uses by the wood. From Stygian Abyss on a mallet
 * and chisel of each coloured metal, a mason's, whose stone armour of
 * granite of its colour is given them the same way; they come one time in
 * twenty in the soulforge masters' scroll boxes (game/quests/sa-quest-items.ts). From
 * High Seas an artificer by a soul forge reforges with one instead
 * (runic-reforging.ts). Staff
 * make any with "[add oak runic dovetail saw" and the like.
 */
const HAMMER = 0x13e3;
const SEWING_KIT = 0x0f9d;
const DOVETAIL_SAW = 0x1028;
const FLETCHERS_TOOLS = 0x1022;
const MALLET_AND_CHISEL = 0x12b3;

/** Opens the trade's list; from High Seas, by a soul forge with the skill, reforges instead (runic-reforging.ts). */
const open = (tool: Thing, by: Being): void => {
  if (by.engine.service<{ use(tool: Thing, by: Being): boolean }>('runic-reforging')?.use(tool, by))
    return;
  by.engine.service<Crafting>('crafting')?.open(by, tool);
};

export default [
  ...METALS.map((metal): ItemKind =>
    item(runicKind(metal.name), {
      name: runicKind(metal.name),
      graphic: HAMMER,
      hue: metal.hue,
      onUse: open,
    }),
  ),
  ...METALS.map((metal, at): ItemKind =>
    item(runicMalletKind(metal.name), {
      graphic: MALLET_AND_CHISEL,
      hue: metal.hue,
      since: 'sa',
      onCreate(tool: Thing) {
        tool.set('cliloc', 1111796 + at); // Dull Copper Runic Mallet and Chisel, and so on
      },
      onUse: open,
    }),
  ),
  ...LEATHERS.map((leather): ItemKind =>
    item(runicKind(leather.name), {
      name: runicKind(leather.name),
      graphic: SEWING_KIT,
      hue: leather.hue,
      onUse: open,
    }),
  ),
  ...WOODS.filter((wood) => wood.runic).flatMap((wood): ItemKind[] => [
    item(runicSawKind(wood.name), {
      name: runicSawKind(wood.name),
      graphic: DOVETAIL_SAW,
      hue: wood.hue,
      since: 'ml',
      onUse: open,
    }),
    item(runicFletcherKind(wood.name), {
      name: `${wood.name} runic fletcher's tools`,
      graphic: FLETCHERS_TOOLS,
      hue: wood.hue,
      since: 'ml',
      onUse: open,
    }),
  ]),
];
