import { system, type Being, type Picked, type Spot, type Thing } from '@uojs/server/scripting';
import { FORGES } from './crafting.ts';
import { carveBody } from '../items/blade.ts';
import {
  METALS,
  TREES,
  TREE_FALLBACK,
  VEINS,
  VEIN_FALLBACK,
  WOODS,
  boardKind,
  graniteKind,
  ingotKind,
  logKind,
  materialOf,
  oreKind,
} from './_materials.ts';
import type { Quests } from '../quests/_quests.ts';
import type { Specializations } from '../skills/specializations.ts';
import { spendRecharging, spent } from '../features/new-haven/_rewards.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';
import { SET_GEMS } from './_gem-jewels.ts';

/**
 * Getting materials from the land: ore from a mountainside or a cave, wood
 * from a tree, and ingots from ore at a forge.
 *
 * Where each is to be had is data (which ground, which of the map's
 * fixtures), read from the content folder with a little built in. How it is
 * had is here, by the pre-AOS rules:
 *
 * - The land is cut into banks, eight tiles a side for ore and four for
 *   wood. A bank holds so much, is the poorer for each success, and fills
 *   again some minutes after it was first touched.
 * - A dig or a chop takes a moment, must be made from within two paces, and
 *   comes off by the gatherer's skill. Each wears the tool. Nobody digs from
 *   a mount's back ("You can't dig while riding or flying."); wood is cut
 *   from one.
 * - A bank of ore is a vein of one metal: iron mostly, and by set odds
 *   one of the eight coloured metals. A coloured vein gives iron half the
 *   time, and always to a miner without the skill for its metal (dull copper
 *   at 65 up to valorite at 99).
 * - A gargoyle's pickaxe (a smith's bulk orders' reward) digs every vein as
 *   the next metal up: iron as dull copper, dull copper as shadow iron, and
 *   so to valorite, by that metal's skill and the same even chance of iron.
 *   One time in ten that it brings up a coloured ore, that metal's elemental
 *   rises beside the miner and goes for them. A prospector's tool (another
 *   reward, of fifty uses), used on ground that holds ore, makes its bank's
 *   vein the next metal up until the bank fills again, once for a bank; a
 *   vein of valorite cannot be bettered.
 * - Ore is smelted by using it within two paces of a forge. It takes some
 *   Mining to know how, more for a coloured metal; a failure burns half the
 *   pile away. Coloured ore gives ingots of its colour. A fire beetle
 *   (Samurai Empire's) is a forge too for smelting; smithing
 *   looks for forges among items only, so a smith still wants a real one.
 * - From Mondain's Legacy on, digging or chopping brings the gatherer out of
 *   hiding.
 * - From Mondain's Legacy on the races harvest each in their way, digging
 *   ore and cutting wood: an elf is the likelier to have a coloured vein's or
 *   tree's colour (a fifth more of the throw against its falling back to iron
 *   or plain logs; the skill it takes all the same), and a human one time in
 *   ten has a tenth more (rounded up: three ore for two, eleven logs for ten),
 *   the bank none the poorer for it. A bank an elf has
 *   worked fills no sooner than another.
 * - From Mondain's Legacy on a bank of wood is a tree of one wood, chosen
 *   afresh each time it fills: plain mostly, and by set odds oak, ash, yew,
 *   heartwood, bloodwood or frostwood (_materials.ts). A coloured tree gives
 *   plain logs half the time, and always to a lumberjack without the skill
 *   for its wood (oak 65, ash 80, yew 95, the rest 100), whose chance runs
 *   from forty below that to forty above. Its logs are of its colour ("You
 *   put some oak logs into your backpack."). A lumberjack of 100 base skill
 *   finds something more now and then with the logs, by these odds in a
 *   hundred: a bark fragment 10, luminescent fungi 3, a switch 2, a
 *   parasitic plant 1, brilliant amber 1, and on Ter Mur (from Stygian Abyss)
 *   crystal shards 1; in the pack, or at their feet.
 *   A miner of 100 base skill likewise, digging ore, one time in a thousand
 *   each: a blue diamond, a dark sapphire, an ecru citrine, a fire ruby, a
 *   perfect emerald, a turquoise or a small piece of blackrock (High Seas'
 *   Exodus Encounter's Keys are made of it, whose kind is of High Seas), and
 *   on Ter Mur crystalline blackrock.
 * - From Lord Blackthorn's Revenge's last days (Publish 16) on, a
 *   grandmaster miner who has read "Finding Glass-Quality Sand"
 *   (game/skills/specializations.ts) digs sand with a pickaxe or shovel where the ground
 *   is a shore's or the desert's and there is no ore: banks of eight tiles a
 *   side holding six to thirteen, a dig of six strokes, one at a time, by a
 *   chance from seventy points of Mining to a hundred. Anyone else is told
 *   they can't mine there.
 * - From then too, one who has read "Mining For Quality Stone" sets their
 *   pickaxes and shovels to ore and stone, or back to ore, from a tool's
 *   menu (the client's "Set to Ore" and "Set to Ore and Stone"), which is
 *   kept with them. So set, and a grandmaster by their base skill, a dig that
 *   finds ore finds high quality granite instead fifteen times in a hundred:
 *   a piece of it, of the colour the ore would have been, from the same bank.
 * - From Stygian Abyss, one who has read "Mining for Quality Gems" (the
 *   smiths of Ter Mur sell it) sets their tools to ore and gems (the
 *   client's "Set to Ore and Gems"); so set, and a grandmaster by their base
 *   skill, a dig that finds ore finds one of the nine gems instead one time
 *   in ten (1112233), from the same bank.
 * - From High Seas (Publish 68.3) a dig for ore in a dungeon, or from aboard
 *   a ship, may uncover a niter deposit in place of the ore, and a pick
 *   taken to a deposit mines it for saltpeter (game/world/cannons.ts).
 * - From High Seas (Publish 76) the Void Pool's rewards (game/features/void-pool/index.ts): a
 *   harvest map in the pack, where it leads, gives its metal or wood whatever
 *   the skill, the place never worked out, a use at a time; a smelter's
 *   talisman worn makes smelting its ore sure (1152620); a woodsman's gives
 *   two to five more logs of its wood (1152625).
 * - From Endless Journey (Publish 101), while the Treasures of Khaldun run, a
 *   Caddellite pickaxe or hatchet in the Lost Lands gathers Caddellite
 *   infused ore, granite, sand, logs and what comes with them, with now and
 *   then a rough meteorite; infused ore smelts into infused ingots
 *   (game/features/treasures-of-khaldun/index.ts).
 * - From Endless Journey an Endless Journey account's harvesting is "Only
 *   basic ore & wood" with "No sand or stone" (Publish 99;
 *   game/social/endless-accounts.ts): every vein is iron to it and every tree plain, a
 *   harvest map leads it nowhere, it digs no granite, and no sand (1158189).
 *   The notes' "No 2x Felucca Bonus" takes nothing here: no one has a
 *   Felucca bonus on this server.
 *
 * Offered to the rest of the game under the name "gathering".
 */

interface Yield {
  /** What the data calls where it is found. */
  from: string;
  skill: string;
  /** What is had, by graphic, and how many at a time. */
  graphic: number;
  amount: number;
  /** How big a bank is, a side; how much one holds; and how many minutes until it fills again. */
  bank: number;
  holds: readonly [min: number, max: number];
  refillMinutes: readonly [min: number, max: number];
  seconds: number;
  /** How many strokes a dig takes, each of `seconds`: one, unless said. */
  strokes?: number;
  action: number;
  sounds: readonly number[];
  words: { none: string; fail: string; got: string; far: string };
}

const ORE = 0x19b9;
const INGOT = 0x1bf2;
const LOG = 0x1bdd;
/** A plain board, as a Harvester's Axe makes them (Endless Journey). */
const BOARD = 0x1bd7;
const GRANITE = 0x1779;
const RANGE = 2;
/** A body, which an axe carves. */
const CORPSE = 0x2006;

/** A bank that has been touched: what is left in it, when it fills again, its vein, and whether a prospector has bettered that. */
interface Bank {
  left: number;
  refillAt: number;
  vein: string | undefined;
  prospected?: boolean;
}

/** What each kind of tool gathers. */
export const YIELDS: Readonly<Record<string, Yield & { tools: readonly number[] }>> = {
  ore: {
    // A pickaxe or a shovel; from Time of Legends the rock hammer, a bulk orders' reward (game/features/bulk-orders/rewards.ts).
    tools: [0x0e85, 0x0e86, 0x0f39, 0x0f3a, 0x9e7e, 0x9e7f],
    from: 'ore',
    skill: 'Mining',
    graphic: ORE,
    amount: 2,
    bank: 8,
    holds: [10, 34],
    refillMinutes: [10, 20],
    seconds: 1.6,
    action: 11,
    sounds: [0x125, 0x126],
    words: {
      none: 'There is no metal here to mine.',
      fail: 'You loosen some rocks but fail to find any useable ore.',
      got: 'You dig some ore and put it in your backpack.',
      far: 'You have moved too far away to continue mining.',
    },
  },
  wood: {
    tools: [
      0x0f43, 0x0f44, 0x0f45, 0x0f46, 0x0f47, 0x0f48, 0x0f49, 0x0f4a, 0x0f4b, 0x0f4c, 0x13fa,
      0x13fb, 0x13af, 0x13b0, 0x1442, 0x1443,
      // The gargoyles' axe (Stygian Abyss), an axe as the others are.
      0x48b2, 0x48b3,
    ],
    from: 'wood',
    skill: 'Lumberjacking',
    graphic: LOG,
    amount: 10,
    bank: 4,
    holds: [20, 45],
    refillMinutes: [20, 30],
    seconds: 3.2,
    action: 13,
    sounds: [0x13e],
    words: {
      none: "There's not enough wood here to harvest.",
      fail: 'You hack at the tree for a while, but fail to produce any useable wood.',
      got: 'You put some logs into your backpack.',
      far: 'You have moved too far away to continue chopping.',
    },
  },
  // Dug with a mining tool where there is no ore, by one who has learnt how (begin).
  sand: {
    tools: [],
    from: 'sand',
    skill: 'Mining',
    graphic: 0x11ea,
    amount: 1,
    bank: 8,
    holds: [6, 13],
    refillMinutes: [10, 20],
    seconds: 1.6,
    strokes: 6,
    action: 11,
    sounds: [0x125, 0x126],
    words: {
      none: 'There is no sand here to mine.',
      fail: 'You dig for a while but fail to find any of sufficient quality for glassblowing.',
      got: 'You carefully dig up sand of sufficient quality for glassblowing.',
      far: 'You have moved too far away to continue mining.',
    },
  },
};
/** From Mondain's Legacy on: an elf's better chance of a vein's or tree's colour, and a human's tenth more one time in ten. */
const ELF_BONUS = 0.2;
const HUMAN_CHANCE = 0.1;
const HUMAN_MORE = 1.1;
/** The chance of finding granite in place of ore, for one set to dig both. */
const STONE_CHANCE = 0.15;
/** From Time of Legends the rock hammer's looks, and its chance of granite: one time in two. */
const ROCK_HAMMERS = [0x9e7e, 0x9e7f];
const ROCK_HAMMER_STONE_CHANCE = 0.5;
/** A mining tool's menu, in the client's words: what it is set to, and setting it. */
const [MINING_ORE, MINING_ORE_AND_STONE, SET_TO_ORE, SET_TO_ORE_AND_STONE] = [
  6178, 6179, 6176, 6177,
];
/** From Stygian Abyss: "Mining : Ore and Gems" and "Set to Ore and Gems". */
const [MINING_ORE_AND_GEMS, SET_TO_ORE_AND_GEMS] = [1112239, 1112237];
/** The chance of a gem in place of ore, for one set to dig both. */
const GEM_CHANCE = 0.1;

/** A gargoyle's pickaxe and a prospector's tool, by kind; and by the name a smith's order gave one made as a plain tool. */
export const GARGOYLES_PICKAXE = "gargoyle's pickaxe";
export const PROSPECTORS_TOOL = "prospector's tool";
const isA = (tool: Thing, kind: string): boolean =>
  tool.kind === kind || tool.name === kind || tool.name === `a ${kind}`;
/** How often a gargoyle's pickaxe raises the elemental of the coloured ore it dug. */
const ELEMENTAL_CHANCE = 0.1;

/** What this system offers under the name "gathering". */
export interface Gathering {
  /** What a tool gathers ("ore", "wood"); nothing for what is no such tool. */
  yieldOf(tool: Thing): string | undefined;
  /** Asks someone where to dig or chop with a tool, and has them do it. */
  begin(by: Being, tool: Thing): void;
  /** Does with a tool what its cursor does, aimed where said: true if a plain dig or chop was begun (a shard's assist repeats a stroke so). */
  harvestAt(by: Being, tool: Thing, picked: Picked): boolean;
  /** The stroke someone last began by answering their own cursor (not one a system aimed), taken so that it is told once: the tool, the spot, where they stood, and when. Nothing if none since. */
  takeCursorStroke(
    by: Being,
  ): { tool: number; spot: Spot; stood: Spot & { map: number }; at: number } | undefined;
  /** Carves a body as a blade or an axe used on it does: what its creature yields, left in it, once; too far off or nothing to carve, it says so. */
  carve(by: Being, body: Thing): void;
  /** Asks someone where to prospect with a prospector's tool, and betters the vein there. */
  prospect(by: Being, tool: Thing): void;
  /** Whether a thing is a prospector's tool, by its kind or by its name. */
  prospects(tool: Thing): boolean;
  /** Smelts a pile of ore at a forge near whoever holds it. */
  smelt(by: Being, ore: Thing): void;
  /** How much is left in the bank a spot lies in, of something ("ore", "wood", "sand"); nothing for one not yet touched. */
  left(what: string, at: { map: number; x: number; y: number }): number | undefined;
  /** Whether a spot is ground or a tree that yields what is asked (`ore`, `wood`...), and its bank is not worked out: where a dig or a chop would find something. */
  holds(what: string, at: { map: number; x: number; y: number }): boolean;
  /** Whether a spot is ground or a tree of the sort that yields what is asked, worked out or not. */
  groundYields(what: string, at: { map: number; x: number; y: number }): boolean;
  /** Whether someone digs stone as well as ore: set to, and able to (the book read, a grandmaster by base skill). */
  minesStone(by: Being): boolean;
  /** Sets someone's mining tools to ore alone, or to ore and stone, as a tool's menu does: false, and they are told why, if it cannot be or already is. */
  setMineStone(by: Being, stone: boolean): boolean;
  /** Whether someone digs gems as well as ore, from Stygian Abyss: set to, and able to (the gem mining book read, a grandmaster by base skill). */
  minesGems(by: Being): boolean;
  /** Sets someone's mining tools to ore and gems, or back to ore alone: false, and they are told why, if it cannot be or already is. */
  setMineGems(by: Being, gems: boolean): boolean;
  /** A mining tool's menu (game/economy/trade.ts asks). */
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
}

export default system(
  'gathering',
  ({ engine, shard, settings, provide, use }) => {
    const mine = settings({
      orePerDig: { label: 'Ore from one dig', type: 'number', default: 2, min: 1, max: 100 },
      logsPerChop: { label: 'Logs from one stroke', type: 'number', default: 10, min: 1, max: 100 },
      beginnersChancePercent: {
        label: 'Least chance of finding anything',
        help: "The chance is the gatherer's skill, and never less than this: with nothing here, someone with no skill could never learn.",
        type: 'number',
        default: 5,
        min: 0,
        max: 100,
        unit: '%',
      },
      toolUses: {
        label: 'Uses a pickaxe or an axe has',
        help: 'Tools already in use keep what they have left.',
        type: 'number',
        default: 50,
        min: 1,
        max: 10000,
      },
    });
    /** How many of something come of one go at it. */
    const amountOf = (what: string, kind: Yield): number =>
      what === 'ore' ? mine.orePerDig : what === 'wood' ? mine.logsPerChop : kind.amount;

    const between = (min: number, max: number): number =>
      min + Math.floor(Math.random() * (max - min + 1));
    /** Each bank that has been touched: what is left in it, and when it fills again, by the game's clock in seconds. */
    const banks = new Map<string, Bank>();

    /** The metal of a new bank of ore, by the veins' odds; nothing for iron. */
    function vein(): string | undefined {
      let roll = Math.random() * 100;
      for (const one of VEINS) if ((roll -= one.percent) < 0) return one.metal;
      return undefined;
    }

    /** From Mondain's Legacy on, the wood of a new bank of it, by the trees' odds; nothing for plain wood. */
    function tree(): string | undefined {
      if (!engine.era.atLeast('ml')) return undefined;
      let roll = Math.random() * 100;
      for (const one of TREES) if ((roll -= one.percent) < 0) return one.wood;
      return undefined;
    }

    const yieldOf = (tool: Thing): string | undefined =>
      Object.keys(YIELDS).find((name) => YIELDS[name]?.tools.includes(tool.graphic));
    const keyOf = (what: string, size: number, at: { map: number; x: number; y: number }): string =>
      `${what}:${at.map}:${Math.floor(at.x / size)}:${Math.floor(at.y / size)}`;

    function bankAt(what: string, kind: Yield, at: { map: number; x: number; y: number }): Bank {
      const key = keyOf(what, kind.bank, at);
      let bank = banks.get(key);
      if (!bank || engine.now() >= bank.refillAt)
        banks.set(
          key,
          (bank = {
            left: between(kind.holds[0], kind.holds[1]),
            refillAt: engine.now() + between(kind.refillMinutes[0], kind.refillMinutes[1]) * 60,
            vein: what === 'ore' ? vein() : what === 'wood' ? tree() : undefined,
          }),
        );
      return bank;
    }

    /** Whether a tile is one of those something is had from. */
    function yields(kind: Yield, at: { map: number; x: number; y: number }): boolean {
      const [tiles, ground] = [engine.harvest(kind.from), engine.groundAt(at)];
      if (!tiles || !ground) return false;
      return (
        tiles.land.includes(ground.land) ||
        ground.fixtures.some((fixture) => tiles.fixtures.includes(fixture))
      );
    }

    function wearTool(by: Being, tool: Thing): void {
      // A tool that recharges (Jacob's Pickaxe) is never worn out.
      if (spendRecharging(by, tool) !== undefined) return;
      const left = (typeof tool.data['uses'] === 'number' ? tool.data['uses'] : mine.toolUses) - 1;
      if (left > 0) return tool.set('uses', left);
      tool.remove();
      by.tell('You have worn out your tool!');
      by.refreshStatus();
    }

    /** Whether someone is of a race whose harvesting is its own, from Mondain's Legacy on. */
    const racial = (by: Being, race: 'human' | 'elf'): boolean =>
      engine.era.atLeast('ml') && by.isPlayer && by.race === race;

    /** Whether someone is held to Endless Journey's free account's limits: plain ore and wood only. */
    const endless = (by: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(by) === true;
    const khaldun = () =>
      use<{
        harvestInfusion(by: Being, tool: Thing | undefined): string | undefined;
        harvested(by: Being, tool: Thing | undefined, how: 'mining' | 'lumberjacking'): void;
      }>('treasures-of-khaldun');
    const specializations = (): Specializations | undefined =>
      use<Specializations>('specializations');
    const niter = () =>
      use<{
        found(by: Being, at: { map: number; x: number; y: number }): boolean;
        mineNiter(by: Being, deposit: Thing, wear: () => void): void;
      }>('cannons');
    /** High Seas' Void Pool rewards (game/features/void-pool/index.ts): the harvest maps and the smelter's and woodsman's talismans. */
    const voidPool = () =>
      use<{
        harvestMapFor(
          by: Being,
          what: 'ore' | 'wood',
          at: { map: number; x: number; y: number },
          bank: number,
          spend?: boolean,
        ): string | undefined;
        smelterAssists(by: Being, metal: string | undefined): boolean;
        woodsmanBonus(by: Being, wood: string | undefined): number;
      }>('void-pool');
    /** The metal or wood a harvest map in someone's pack makes of a dig or a chop there, spending a use only when asked to. */
    const mapped = (
      by: Being,
      what: string,
      kind: Yield,
      at: { map: number; x: number; y: number },
      spend: boolean,
    ): string | undefined =>
      (what === 'ore' || what === 'wood') && !endless(by)
        ? voidPool()?.harvestMapFor(by, what, at, kind.bank, spend)
        : undefined;

    /** Whether someone may dig or chop with a tool now: false, and they are told why, if not. */
    function ready(by: Being, tool: Thing, what: string): boolean {
      if (by.dead) return (by.tell('You cannot do that while dead.'), false);
      if (!tool.holder?.is(by)) return (by.tell('The tool must be on your person to use.'), false);
      if (spent(tool)) return (by.tellCliloc(1072306), false); // You must wait a moment for it to recharge.
      // Nobody digs from the saddle, nor a gargoyle from the air (Stygian Abyss); wood is cut from either.
      if (
        what !== 'wood' &&
        (by.flying || use<{ isMounted(who: Being): boolean }>('mounts')?.isMounted(by) === true)
      )
        return (by.tellCliloc(501864), false); // You can't dig while riding or flying.
      return true;
    }

    /** The stroke each last began from their own cursor, until taken (takeCursorStroke). */
    const cursorStrokes = new Map<
      number,
      { tool: number; spot: Spot; stood: Spot & { map: number }; at: number }
    >();

    function begin(by: Being, tool: Thing): void {
      const what = yieldOf(tool);
      if (!what || !YIELDS[what] || !ready(by, tool, what)) return;
      by.pickThen(
        (picked) => {
          if (picked && harvestAt(by, tool, picked) && picked.spot) {
            const stroke = {
              tool: tool.serial,
              spot: picked.spot,
              stood: { map: by.map, x: by.x, y: by.y },
              at: engine.now(),
            };
            cursorStrokes.set(by.serial, stroke);
            // Kept only for the moment it is asked after, so none pile up.
            engine.later(1, () => {
              if (cursorStrokes.get(by.serial) === stroke) cursorStrokes.delete(by.serial);
            });
          }
        },
        what === 'ore' ? 'Where do you wish to dig?' : 'What do you want to use this item on?',
      );
    }

    /**
     * What a tool does where it is aimed, as its cursor has it: digs or chops there, or does what
     * it does to what was aimed at (carves a body, takes up an add-on, digs for a treasure map).
     * True if a plain dig or chop was begun: not for what else it was taken to (a niter deposit, the
     * caldera's lava rocks, a body), which goes its own way.
     */
    function harvestAt(by: Being, tool: Thing, picked: Picked): boolean {
      const what = yieldOf(tool);
      const kind = what === undefined ? undefined : YIELDS[what];
      if (!what || !kind) return false;
      if (!ready(by, tool, what)) return false;
      const spot = picked.spot;
      if (!spot) return false;
      // An axe carves a body as a blade does (game/items/blade.ts), at a blade's reach.
      if (what === 'wood' && picked?.thing?.graphic === CORPSE)
        return (carveBody(by, picked.thing), false);
      // An axe taken to a house's add-on takes it apart for its deed (game/housing/addons.ts).
      if (
        what === 'wood' &&
        picked?.thing &&
        by.distanceTo(spot) <= RANGE &&
        use<{ chop(by: Being, piece: Thing): boolean }>('addons')?.chop(by, picked.thing)
      )
        return false;
      // From Time of Legends an axe takes up a piece of Shadowguard's canal (game/features/shadowguard/index.ts).
      if (
        what === 'wood' &&
        picked?.thing &&
        by.distanceTo(spot) <= RANGE &&
        use<{ chop(by: Being, thing: Thing): boolean }>('shadowguard')?.chop(by, picked.thing)
      )
        return false;
      // From Stygian Abyss an axe destroys a barrel, tub or bucket of water (game/items/beverages.ts).
      if (
        what === 'wood' &&
        picked?.thing &&
        by.distanceTo(spot) <= RANGE &&
        use<{ chop(by: Being, thing: Thing): boolean }>('beverages')?.chop(by, picked.thing)
      )
        return false;
      // From High Seas an owner's axe destroys their temporary forge (game/features/void-pool/index.ts).
      if (
        what === 'wood' &&
        picked?.thing &&
        by.distanceTo(spot) <= RANGE &&
        use<{ chop(by: Being, thing: Thing): boolean }>('void-pool')?.chop(by, picked.thing)
      )
        return false;
      // A shovel or pickaxe used on a treasure map digs for its treasure: the way in where there are no
      // context menus, before Publish 14, and beside the map's Dig for Treasure after (HarvestTarget).
      if (what === 'ore' && picked?.thing?.kind === 'treasure map')
        return (
          use<{ beginDig(map: Thing, by: Being): void }>('treasure-maps')?.beginDig(
            picked.thing,
            by,
          ),
          false
        );
      const at = { map: by.map, x: spot.x, y: spot.y };
      if (by.distanceTo(at) > RANGE) return (by.tell('That is too far away.'), false);
      // From High Seas an axe splits a cracked lava rock that lava fishing brought up (game/skills/sea-fishing.ts).
      if (
        what === 'wood' &&
        picked?.thing &&
        use<{ crack(by: Being, rock: Thing): boolean }>('sea-fishing')?.crack(by, picked.thing)
      )
        return false;
      // From High Seas a niter deposit is mined for saltpeter (game/world/cannons.ts).
      if (what === 'ore' && picked?.thing?.kind === 'niter deposit')
        return (niter()?.mineNiter(by, picked.thing, () => wearTool(by, tool)), false);
      // A grave dug for a quest: the Witch's Apprentice's bones (HarvestTarget, before any mining).
      if (what === 'ore' && use<Quests>('quests')?.gather(by, { what: 'dig', at, tool }))
        return false;
      // From Time of Legends, stone dug from the Great Volcano's caldera is the Jukari's lava rocks (features/valley-of-one/index.ts).
      if (
        what === 'ore' &&
        use<{ dig(by: Being, tool: Thing, wear: () => void): boolean }>('valley-of-one')?.dig(
          by,
          tool,
          () => wearTool(by, tool),
        )
      )
        return false;
      if (by.data['gathering']) return (by.tell('You are already doing that.'), false);
      // Where there is no ore a pick or a shovel finds sand, for one who has learnt how.
      const sand = YIELDS['sand'];
      if (
        what === 'ore' &&
        sand &&
        engine.era.atLeast('lbr') &&
        !yields(kind, at) &&
        yields(sand, at)
      ) {
        if (!specializations()?.canUse(by, 'sandMining')) return (by.tellCliloc(501862), false); // You can't mine there.
        if (endless(by)) return (by.tellCliloc(1158189), false); // Endless Journey accounts cannot use this feature.
        dig(by, tool, 'sand', sand, at);
        return by.data['gathering'] === true;
      }
      if (!yields(kind, at)) return (by.tell(kind.words.none), false);
      dig(by, tool, what, kind, at);
      return by.data['gathering'] === true;
    }

    /** Digs or chops at a spot, stroke by stroke, and gathers what comes of it. */
    function dig(
      by: Being,
      tool: Thing,
      what: string,
      kind: Yield,
      at: { map: number; x: number; y: number },
    ): void {
      if (bankAt(what, kind, at).left <= 0 && !mapped(by, what, kind, at, false))
        return by.tell(kind.words.none);
      by.data['gathering'] = true;
      // From Mondain's Legacy on, a dig or a chop gives a hidden gatherer away.
      if (engine.era.atLeast('ml')) by.reveal();
      const stroke = (): void => {
        by.animate(kind.action);
        by.sound(kind.sounds[Math.floor(Math.random() * kind.sounds.length)] ?? 0);
      };
      stroke();
      const strokes = kind.strokes ?? 1;
      for (let next = 1; next < strokes; next++)
        engine.later(kind.seconds * next, () => {
          if (!by.gone && !by.dead && by.data['gathering']) stroke();
        });
      engine.later(kind.seconds * strokes, () => {
        delete by.data['gathering'];
        if (by.gone || by.dead || !tool.exists) return;
        if (by.map !== at.map || by.distanceTo(at) > RANGE) return by.tell(kind.words.far);
        const bank = bankAt(what, kind, at);
        // From High Seas a harvest map leads to its metal or wood, where the place is never worked out (game/features/void-pool/index.ts).
        const forced = mapped(by, what, kind, at, false);
        if (bank.left <= 0 && !forced) return by.tell(kind.words.none);
        // From High Seas a dig in a dungeon or from aboard a ship may uncover a niter deposit in place of ore.
        if (what === 'ore' && niter()?.found(by, at)) return;
        wearTool(by, tool);
        // A coloured vein gives iron half the time, and always to one without the skill for its metal; a coloured tree plain logs.
        // From Mondain's Legacy on an elf is the likelier to have the colour: a fifth more of the throw.
        // A gargoyle's pickaxe digs the vein as the next metal up.
        const gargoyles = what === 'ore' && !forced && isA(tool, GARGOYLES_PICKAXE);
        const metal = (what === 'wood' ? WOODS : METALS).find(
          (one) => one.name === (forced ?? (gargoyles ? better(bank.vein) : bank.vein)),
        );
        const knowsNature = racial(by, 'elf') ? ELF_BONUS : 0;
        const coloured = forced
          ? metal
          : !endless(by) &&
              metal &&
              Math.random() + knowsNature >= (what === 'wood' ? TREE_FALLBACK : VEIN_FALLBACK) &&
              (by.skill(kind.skill) >= metal.gatherSkill || by.isStaff)
            ? metal
            : undefined;
        // By skill alone for iron, with a sliver of a chance for the rawest hand, who would otherwise never learn; a coloured metal
        // from forty points below what it takes to forty above. Sand from seventy points to a hundred.
        const odds =
          what === 'sand'
            ? (by.skill(kind.skill) - 70) / 30
            : coloured && !forced
              ? (by.skill(kind.skill) - (coloured.gatherSkill - 40)) / 80
              : Math.max(mine.beginnersChancePercent / 100, by.skill(kind.skill) / 100);
        if (!by.checkSkill(kind.skill, odds) && !by.isStaff) return by.tell(kind.words.fail);
        if (!by.pack) return;
        // From Endless Journey, while the Treasures of Khaldun run, a Caddellite tool in the Lost Lands gathers Caddellite infused (game/features/treasures-of-khaldun/index.ts).
        const infused = khaldun()?.harvestInfusion(by, tool);
        const apart = infused !== undefined ? { infused } : undefined;
        if (infused !== undefined)
          khaldun()?.harvested(by, tool, what === 'wood' ? 'lumberjacking' : 'mining');
        // A harvest map spends a use on what it gave.
        if (forced) mapped(by, what, kind, at, true);
        // From Stygian Abyss a gem, one dig in ten, for one set to dig gems too.
        if (
          what === 'ore' &&
          !forced &&
          minesGems(by) &&
          !endless(by) &&
          Math.random() < GEM_CHANCE
        ) {
          const [gem, graphic] = SET_GEMS[Math.floor(Math.random() * SET_GEMS.length)]!;
          bank.left -= 1;
          by.pack.add(graphic, 1, apart);
          by.refreshStatus();
          by.tellCliloc(1112233); // You carefully extract a glistening gem from the vein!
          return void engine.announce('resource.gathered', {
            ...engine.describe(by),
            what: 'gem',
            graphic,
            amount: 1,
            gem,
          });
        }
        // Granite, of the colour the ore would have been, for one set to dig stone too.
        if (
          what === 'ore' &&
          !forced &&
          minesStone(by) &&
          !endless(by) &&
          Math.random() <
            (ROCK_HAMMERS.includes(tool.graphic) ? ROCK_HAMMER_STONE_CHANCE : STONE_CHANCE)
        ) {
          bank.left -= 1;
          by.pack.add(coloured ? graniteKind(coloured.name) : 'granite', 1, apart);
          by.refreshStatus();
          by.tellCliloc(1044606); // You carefully extract some workable stone from the ore vein!
          return void engine.announce('resource.gathered', {
            ...engine.describe(by),
            what: 'granite',
            graphic: GRANITE,
            amount: 1,
            ...(coloured ? { metal: coloured.name } : {}),
          });
        }
        const taken = forced ? amountOf(what, kind) : Math.min(amountOf(what, kind), bank.left);
        if (!forced) bank.left -= taken;
        // From Mondain's Legacy on a human, one time in ten, has a tenth more (rounded up) of ore or logs, the bank none the poorer for it.
        const more = Math.ceil(taken * HUMAN_MORE);
        // From High Seas a woodsman's talisman worn gives two to five more of its wood (game/features/void-pool/index.ts).
        const talisman =
          what === 'wood' && coloured ? (voidPool()?.woodsmanBonus(by, coloured.name) ?? 0) : 0;
        const amount =
          (what !== 'sand' &&
          racial(by, 'human') &&
          (forced || bank.left + taken >= more) &&
          Math.random() < HUMAN_CHANCE
            ? more
            : taken) + talisman;
        // From Endless Journey a Harvester's Axe with charges left makes boards of the logs as they are chopped, a charge
        // each time (Publish 102: "magically transforms logs into boards"; features/huntmaster/items-ej.ts).
        const axeCharges = Number(tool.data['harvesterCharges'] ?? 0);
        const asBoards = what === 'wood' && axeCharges > 0 && engine.era.atLeast('ej');
        if (asBoards) tool.set('harvesterCharges', axeCharges - 1);
        // On a pile of the same, if there is one: sand by its kind, whose look is of its era.
        const pile =
          what === 'sand'
            ? by.pack.add('sand', amount, apart)
            : asBoards
              ? by.pack.add(coloured ? boardKind(coloured.name) : BOARD, amount, apart)
              : by.pack.add(
                  coloured
                    ? what === 'wood'
                      ? logKind(coloured.name)
                      : oreKind(coloured.name)
                    : kind.graphic,
                  amount,
                  apart,
                );
        by.refreshStatus();
        // "You dig some dull copper ore and put it in your backpack.", "You put some oak logs into your backpack.", and so on, in the client's words.
        if (asBoards)
          by.tellCliloc(1158776); // The axe magically creates boards from your logs.
        else if (coloured && what === 'wood') by.tellCliloc(1072541 + WOODS.indexOf(coloured));
        else if (coloured) by.tellCliloc(1007073 + METALS.indexOf(coloured));
        else if (what === 'sand')
          by.tellCliloc(1044631); // You carefully dig up sand of sufficient quality for glassblowing.
        else by.tell(kind.words.got);
        engine.announce('resource.gathered', {
          ...engine.describe(by),
          what,
          graphic: pile?.graphic ?? kind.graphic,
          amount,
          ...(coloured ? { [what === 'wood' ? 'wood' : 'metal']: coloured.name } : {}),
        });
        if (what === 'wood') woodBonus(by, infused);
        if (what === 'ore') oreBonus(by, infused);
        // A gargoyle's pickaxe, one time in ten, raises the elemental of the coloured ore it dug, which goes for the miner.
        if (gargoyles && coloured && Math.random() < ELEMENTAL_CHANCE) {
          const spots = [-1, 0, 1]
            .flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })))
            .filter(({ dx, dy }) => dx !== 0 || dy !== 0)
            .sort(() => Math.random() - 0.5);
          const place = (dx: number, dy: number) =>
            shard.spawn(`${coloured.name} elemental`, {
              map: by.map,
              x: by.x + dx,
              y: by.y + dy,
              z: by.z,
            });
          let risen = undefined as ReturnType<typeof place>;
          for (const { dx, dy } of spots) if ((risen = place(dx, dy))) break;
          (risen ?? place(0, 0))?.attack(by);
        }
      });
    }

    /** The metal a step above a vein's: dull copper above iron, and nothing above valorite. */
    const better = (vein: string | undefined): string | undefined => {
      const at = vein === undefined ? -1 : METALS.findIndex((one) => one.name === vein);
      return METALS[at + 1]?.name ?? vein;
    };

    const prospects = (tool: Thing): boolean => isA(tool, PROSPECTORS_TOOL);

    /**
     * A prospector's tool, used from the pack or the hand on ground that
     * holds ore within two paces: the bank's vein is the next metal up until
     * it fills again. Once for a bank; valorite cannot be bettered. Each
     * bettering is a use, and the last is the end of the tool.
     */
    function prospect(by: Being, tool: Thing): void {
      const ore = YIELDS['ore'];
      if (by.dead || !ore) return;
      const held = (): boolean =>
        tool.exists && (tool.holder?.is(by) === true || (!!by.pack && tool.isWithin(by.pack)));
      if (!held()) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!spot || by.gone || by.dead) return;
        if (!held()) return by.tellCliloc(1042001);
        const at = { map: by.map, x: spot.x, y: spot.y };
        if (by.distanceTo(at) > RANGE) return by.tellCliloc(500446); // That is too far away.
        if (!yields(ore, at)) return by.tellCliloc(1049048); // You cannot use your prospector tool on that.
        const bank = bankAt('ore', ore, at);
        if (bank.prospected) return by.tellCliloc(1049049); // That ore looks to be prospected already.
        const next = better(bank.vein);
        if (next === bank.vein) return by.tellCliloc(1049061); // You cannot improve valorite ore through prospecting.
        bank.vein = next;
        bank.prospected = true;
        // You sift through the ore and find dull copper can be mined there. (And so on, to valorite.)
        by.tellCliloc(1049050 + METALS.findIndex((one) => one.name === next));
        const left = (typeof tool.data['uses'] === 'number' ? tool.data['uses'] : 50) - 1;
        if (left > 0) return tool.set('uses', left);
        tool.remove();
        by.tellCliloc(1049062); // You have used up your prospector's tool.
        by.refreshStatus();
      });
    }

    /** What a grandmaster lumberjack may find besides, from Mondain's Legacy on, with the client's words for each; crystal shards only on Ter Mur (from Stygian Abyss). */
    const WOOD_BONUSES: readonly (readonly [
      percent: number,
      kind: string,
      cliloc: number,
      map?: number,
    ])[] = [
      [10, 'bark fragment', 1072548],
      [3, 'luminescent fungi', 1072550],
      [2, 'switch item', 1072547],
      [1, 'parasitic plant', 1072549],
      [1, 'brilliant amber', 1072551],
      [1, 'crystal shards', 1113756, 5],
    ];
    function woodBonus(by: Being, infused: string | undefined): void {
      if (!engine.era.atLeast('ml') || by.baseSkill('Lumberjacking') < 100) return;
      let roll = Math.random() * 100;
      const found = WOOD_BONUSES.filter(([, , , map]) => map === undefined || map === by.map).find(
        ([percent]) => (roll -= percent) < 0,
      );
      if (!found) return;
      const [, kind, cliloc] = found;
      const graphic = engine.named(kind)?.graphic;
      if (graphic === undefined) return;
      const made = by.pack?.fits(graphic, 1)
        ? by.pack.add(kind, 1, infused !== undefined ? { infused } : undefined)
        : by.drop(kind, 1);
      if (infused !== undefined && made && made.infused === undefined) made.setInfused(infused);
      if (!made) return;
      by.tellCliloc(cliloc);
      engine.announce('resource.gathered', {
        ...engine.describe(by),
        what: kind,
        graphic,
        amount: 1,
        bonus: true,
      });
    }

    /** What a grandmaster miner may find besides, from Mondain's Legacy on: each a tenth of one in a hundred, with the client's words for each; crystalline blackrock only on Ter Mur (from Stygian Abyss). */
    const ORE_BONUSES: readonly (readonly [kind: string, cliloc: number, map?: number])[] = [
      ['blue diamond', 1072562],
      ['dark sapphire', 1072567],
      ['ecru citrine', 1072570],
      ['fire ruby', 1072564],
      ['perfect emerald', 1072566],
      ['turquoise', 1072568],
      ['small pieceof blackrock', 1077180],
      ['crystalline blackrock', 1113344, 5],
    ];
    function oreBonus(by: Being, infused: string | undefined): void {
      if (!engine.era.atLeast('ml') || by.baseSkill('Mining') < 100) return;
      const here = ORE_BONUSES.filter(([, , map]) => map === undefined || map === by.map);
      const found = here[Math.floor(Math.random() * 1000)];
      if (!found) return;
      const [kind, cliloc] = found;
      const graphic = engine.named(kind)?.graphic;
      if (graphic === undefined) return;
      const made = by.pack?.fits(graphic, 1)
        ? by.pack.add(kind, 1, infused !== undefined ? { infused } : undefined)
        : by.drop(kind, 1);
      if (infused !== undefined && made && made.infused === undefined) made.setInfused(infused);
      if (!made) return;
      by.tellCliloc(cliloc);
      engine.announce('resource.gathered', {
        ...engine.describe(by),
        what: kind,
        graphic,
        amount: 1,
        bonus: true,
      });
    }

    // ---- granite ------------------------------------------------------------------

    const minesStone = (by: Being): boolean =>
      engine.era.atLeast('lbr') &&
      by.saved['mineStone'] === true &&
      specializations()?.canUse(by, 'stoneMining') === true;

    function setMineStone(by: Being, stone: boolean): boolean {
      const set = by.saved['mineStone'] === true;
      if (!stone) {
        if (!set && by.saved['mineGems'] !== true) return (by.tellCliloc(1054021), false); // You are already set to mine only ore!
        by.save('mineStone', undefined);
        by.save('mineGems', undefined);
        by.tellCliloc(1054020); // You are now set to mine only ore.
        return true;
      }
      if (set) return (by.tellCliloc(1054023), false); // You are already set to mine both ore and stone!
      if (!specializations()?.canUse(by, 'stoneMining')) return (by.tellCliloc(1054024), false); // You have not learned how to mine stone or you do not have enough skill!
      by.save('mineStone', true);
      by.save('mineGems', undefined);
      by.tellCliloc(1054022); // You are now set to mine both ore and stone.
      return true;
    }

    // ---- gems (Stygian Abyss) ---------------------------------------------------------

    const minesGems = (by: Being): boolean =>
      engine.era.atLeast('sa') &&
      by.saved['mineGems'] === true &&
      specializations()?.canUse(by, 'gemMining') === true;

    function setMineGems(by: Being, gems: boolean): boolean {
      if (!gems) return setMineStone(by, false);
      if (by.saved['mineGems'] === true) return (by.tellCliloc(1112235), false); // You are already set to mine both ore and gems!
      if (!engine.era.atLeast('sa') || !specializations()?.canUse(by, 'gemMining'))
        return (by.tellCliloc(1112234), false); // You have not learned how to mine gems or you do not have enough skill!
      by.save('mineGems', true);
      by.save('mineStone', undefined);
      by.tellCliloc(1112236); // You are now set to mine both ore and gems.
      return true;
    }

    /** A pickaxe's or a shovel's menu, in its holder's pack or hand: what they are set to, and the two settings, each offered where it would change something. */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (yieldOf(thing) !== 'ore' || !engine.era.atLeast('lbr') || !thing.holder?.is(viewer))
        return [];
      const stone = viewer.saved['mineStone'] === true;
      const sa = engine.era.atLeast('sa');
      const gems = sa && viewer.saved['mineGems'] === true;
      const able = specializations()?.canUse(viewer, 'stoneMining') === true;
      const ableGems = specializations()?.canUse(viewer, 'gemMining') === true;
      return [
        {
          cliloc: gems ? MINING_ORE_AND_GEMS : stone ? MINING_ORE_AND_STONE : MINING_ORE,
          range: RANGE,
          enabled: false,
          run: () => undefined,
        },
        {
          cliloc: SET_TO_ORE,
          range: RANGE,
          enabled: stone || gems,
          run: () => void setMineStone(viewer, false),
        },
        {
          cliloc: SET_TO_ORE_AND_STONE,
          range: RANGE,
          enabled: !stone && able,
          run: () => void setMineStone(viewer, true),
        },
        // From Stygian Abyss, for one who has read "Mining for Quality Gems".
        ...(sa
          ? [
              {
                cliloc: SET_TO_ORE_AND_GEMS,
                range: RANGE,
                enabled: !gems && ableGems,
                run: () => void setMineGems(viewer, true),
              },
            ]
          : []),
      ];
    }

    /**
     * A fire beetle within two paces, tamed or wild, counts as a forge for
     * smelting. Leaving out a bonded pet's ghost is Mondain's Legacy's rule,
     * not Samurai Empire's, and is not here.
     */
    const fireBeetleNear = (by: Being): boolean =>
      by
        .nearby(RANGE)
        .some((other) => !other.isPlayer && other.kind.replaceAll(' ', '') === 'firebeetle');

    /**
     * Iron takes fifty points of Mining to be sure of: nothing can be done with
     * it below twenty-five, and nothing goes wrong from seventy-five. A coloured
     * metal is the same twenty-five either side of what it takes to mine it,
     * and cannot be smelted at all by one with less.
     */
    function smelt(by: Being, ore: Thing): void {
      if (!ore.exists || by.dead) return;
      if (!by.canReach(ore)) return by.tell('That is too far away.');
      const about = engine.fixturesNear({ map: by.map, x: by.x, y: by.y, z: by.z }, RANGE);
      if (!about.some((graphic) => FORGES.includes(graphic)) && !fireBeetleNear(by))
        return by.tell('You must be near a forge to smelt ore.');
      const skill = by.skill('Mining');
      const metal = materialOf(ore);
      const difficulty = metal?.gatherSkill ?? 50;
      // From High Seas a smelter's talisman of the ore's metal, worn, makes it sure for anyone (game/features/void-pool/index.ts).
      const assisted = metal !== undefined && voidPool()?.smelterAssists(by, metal.name) === true;
      if ((metal ? skill < difficulty : skill < 25) && !by.isStaff && !assisted)
        return by.tell('You have no idea how to smelt this strange ore!');
      by.sound(0x2b);
      // What it is smelted at, for the anti-macro rule: a forge that is an item, or else the fire beetle. A forge of
      // the map's own is a new target each time it is picked, which the rule never counts: the ore stands in for it.
      const at =
        engine.thingsNear(by, RANGE).find((one) => FORGES.includes(one.graphic)) ??
        (about.some((graphic) => FORGES.includes(graphic))
          ? ore
          : by
              .nearby(RANGE)
              .find(
                (other) => !other.isPlayer && other.kind.replaceAll(' ', '') === 'firebeetle',
              )) ??
        ore;
      if (
        !assisted &&
        !by.checkSkill('Mining', (skill - (difficulty - 25)) / 50, at) &&
        !by.isStaff
      ) {
        // Half of it burns away; the last of a pile is simply lost.
        ore.consume(Math.max(1, Math.ceil(ore.amount / 2)));
        by.refreshStatus();
        return by.tell('You burn away the impurities but are left with less useable metal.');
      }
      const ingots = ore.amount * 2;
      // Caddellite infused ore gives infused ingots (game/features/treasures-of-khaldun/index.ts).
      const infused = ore.infused;
      ore.remove();
      by.pack?.add(
        metal ? ingotKind(metal.name) : INGOT,
        ingots,
        infused !== undefined ? { infused } : undefined,
      );
      by.refreshStatus();
      if (assisted)
        by.tellCliloc(1152620); // The magic of your talisman guides your hands as you purify the metal. Success is ensured!
      else by.tell('You smelt the ore removing the impurities and put the metal in your backpack.');
    }

    provide('gathering', {
      yieldOf,
      begin,
      harvestAt,
      takeCursorStroke(by) {
        const stroke = cursorStrokes.get(by.serial);
        cursorStrokes.delete(by.serial);
        return stroke;
      },
      carve: carveBody,
      holds: (what: string, at: { map: number; x: number; y: number }): boolean => {
        const kind = YIELDS[what];
        if (kind === undefined || !yields(kind, at)) return false;
        // A bank not dug yet, or refilled since, is full.
        const bank = banks.get(keyOf(what, kind.bank, at));
        return !bank || engine.now() >= bank.refillAt || bank.left > 0;
      },
      groundYields: (what: string, at: { map: number; x: number; y: number }): boolean => {
        const kind = YIELDS[what];
        return kind !== undefined && yields(kind, at);
      },
      prospect,
      prospects,
      smelt,
      left: (what, at) => {
        const kind = YIELDS[what];
        return kind && banks.get(keyOf(what, kind.bank, at))?.left;
      },
      minesStone,
      setMineStone,
      minesGems,
      setMineGems,
      thingMenu,
    } satisfies Gathering);
  },
  'Getting materials from the land: digging ore, coloured as its vein is, and sand and granite for those who have learnt how; cutting wood, from Mondain’s Legacy on coloured as its tree is; and smelting ore into ingots.',
);
