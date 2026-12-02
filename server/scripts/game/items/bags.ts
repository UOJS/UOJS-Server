import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { FORGES, type Crafting } from '../crafting/crafting.ts';
import type { Cloth } from '../crafting/cloth.ts';
import { hue } from '../people/_people.ts';

/**
 * Bags of the later expansions.
 *
 * - The small and large bag balls of Age of Shadows (0x2256, 0x2257), which
 *   provisioners and gypsy maidens sell for three gold: each a container
 *   with a bag's window that weighs a stone, and takes a dye tub's colour as
 *   a bag does (game/items/dyes.ts). Each is a name for the plain thing of
 *   its look, so any thing of their looks is one.
 * - The salvage bag of Mondain's Legacy, sold by provisioners and gypsy
 *   maidens for 1,255 gold: a bag of one of the blues (1079931) whose menu,
 *   in its owner's pack, salvages what lies in it:
 *   - Salvage Ingots melts the arms and armour of metal down as a smith does
 *     (game/crafting/crafting.ts: two thirds of what a piece a player made
 *     took, one ingot for anything else, of the metal's colour), into the
 *     pack. It asks for a smith's tool in the pack (1079822) and a forge
 *     within two paces (1044265). A coloured metal the salvager has not the
 *     Mining or Blacksmithing to work stays in the bag, and they are told so
 *     (1079975); otherwise how many of the arms and armour were salvaged
 *     (1079973). What is not of metal stays in the bag.
 *   - Salvage Cloth cuts what scissors cut, as they do (game/crafting/cloth.ts:
 *     clothing and a tailor's armour back into cloth or leather, hides into
 *     leather, bolts into cloth and cloth into bandages). It asks for
 *     scissors in the pack (1079823), says how many were cut (1079974), and
 *     the cloth, leather, bandages and bones in the bag go into the pack.
 *   - Salvage All does both, offered when there is something of each.
 *   An entry is greyed out where the bag is not in the pack or holds nothing
 *   it would salvage, and the dead are offered none.
 *
 * Ours: only what lies in the bag itself is salvaged, not what is in a
 * container within it; the smith's tool and the scissors are found anywhere
 * in the pack; and dragon barding deeds, which a smith here does not melt
 * down, are not either. Offered as "salvage-bag".
 */

const SMALL_BAG_BALL = 0x2256,
  LARGE_BAG_BALL = 0x2257,
  BAG = 0x0e76;
const SALVAGE_BAG = 'salvage bag';
/** What salvaging cloth leaves that goes on into the pack: cloth, bandages, leather and bones. */
const CUT_GOODS = new Set([0x1766, 0x1768, 0x0e21, 0x1081, 0x1082, 0x0f7e]);
const FORGE_RANGE = 2;

type Menu = { cliloc: number; range: number; enabled?: boolean; run: () => void }[];

const bagBall = (name: string, graphic: number) =>
  item(name, { graphic, plain: true, since: 'aos' });

const salvageBag = item(SALVAGE_BAG, {
  graphic: BAG,
  name: 'salvage bag',
  since: 'ml',
  onCreate(bag) {
    bag.set('cliloc', 1079931); // Salvage Bag
    bag.setHue(hue.blue());
  },
  onLook: () => ({ cliloc: 1079931 }), // Salvage Bag
});

/** Everything in a container, however deep. */
const everything = (container: Thing): Thing[] =>
  container.contents().flatMap((one) => [one, ...everything(one)]);

const salvaging = system(
  'salvage-bag',
  ({ engine, provide, use }) => {
    const crafting = () => use<Crafting>('crafting');
    const cloth = () => use<Cloth>('cloth');
    const inPack = (by: Being, bag: Thing): boolean =>
      bag.exists && by.pack !== undefined && bag.isWithin(by.pack);
    const metal = (bag: Thing): boolean =>
      bag.contents().some((one) => crafting()?.meltable(one) === true);
    const cuts = (bag: Thing): boolean =>
      bag.contents().some((one) => cloth()?.cuttable(one) === true);

    function salvageIngots(by: Being, bag: Thing): void {
      const smithing = crafting();
      if (!smithing || !by.pack) return;
      if (!everything(by.pack).some((one) => smithing.tradeOf(one) === 'Blacksmithy'))
        return by.tellCliloc(1079822); // You need a blacksmithing tool in order to salvage ingots.
      const about = engine.fixturesNear({ map: by.map, x: by.x, y: by.y, z: by.z }, FORGE_RANGE);
      if (!about.some((graphic) => FORGES.includes(graphic))) return by.tellCliloc(1044265); // You must be near a forge.
      let salvaged = 0,
        tried = 0,
        unskilled = false;
      for (const one of bag.contents()) {
        if (!one.arms) continue;
        tried++;
        const melted = smithing.meltDown(by, one);
        if (melted === 'melted') salvaged++;
        else if (melted === 'unskilled') unskilled = true;
      }
      if (unskilled)
        by.tellCliloc(1079975); // You failed to smelt some metal for lack of skill.
      else by.tellCliloc(1079973, undefined, { args: `${salvaged}\t${tried}` }); // Salvaged: ~1_COUNT~/~2_NUM~ blacksmithed items
    }

    function salvageCloth(by: Being, bag: Thing): void {
      const tailoring = cloth();
      if (!tailoring || !by.pack) return;
      if (!everything(by.pack).some((one) => one.kind === 'scissors'))
        return by.tellCliloc(1079823); // You need scissors in order to salvage cloth.
      let salvaged = 0,
        tried = 0;
      for (const one of bag.contents()) {
        if (!tailoring.cuttable(one)) continue;
        tried++;
        if (tailoring.snip(by, one)) salvaged++;
      }
      by.tellCliloc(1079974, undefined, { args: `${salvaged}\t${tried}` }); // Salvaged: ~1_COUNT~/~2_NUM~ tailored items
      if (salvaged > 0) by.sound(0x248);
      for (const one of bag.contents())
        if (CUT_GOODS.has(one.graphic) && one.movable) one.putIn(by.pack);
      by.refreshStatus();
    }

    /** Asked again as an entry is chosen: the bag may have gone, or its owner died, since the menu was shown. */
    const may = (by: Being, bag: Thing): boolean => !by.dead && inPack(by, bag);

    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (thing.kind !== SALVAGE_BAG || viewer.dead) return [];
      const mine = inPack(viewer, thing);
      const [ingots, snips] = [mine && metal(thing), mine && cuts(thing)];
      return [
        {
          cliloc: 3006277, // Salvage Ingots
          range: 2,
          enabled: ingots,
          run: () => may(viewer, thing) && salvageIngots(viewer, thing),
        },
        {
          cliloc: 3006278, // Salvage Cloth
          range: 2,
          enabled: snips,
          run: () => may(viewer, thing) && salvageCloth(viewer, thing),
        },
        {
          cliloc: 3006276, // Salvage All
          range: 2,
          enabled: ingots && snips,
          run: () => {
            if (!may(viewer, thing)) return;
            salvageIngots(viewer, thing);
            salvageCloth(viewer, thing);
          },
        },
      ];
    }

    provide('salvage-bag', { thingMenu, salvageIngots, salvageCloth });
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's salvage bag: its menu melts the metal arms and armour in it down into ingots and cuts its cloth and leather with scissors, into the pack.",
  },
);

export default [
  bagBall('small bag ball', SMALL_BAG_BALL),
  bagBall('large bag ball', LARGE_BAG_BALL),
  salvageBag,
  salvaging,
];
