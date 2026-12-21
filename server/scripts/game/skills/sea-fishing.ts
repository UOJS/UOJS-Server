import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { buffIcons } from '../combat/_buff-icons.ts';
import {
  BAIT_FOR,
  CHARYBDIS_BAIT,
  COMMON_FISH,
  FISH_PIES,
  isCrustacean,
  PIE_SECONDS,
  PIE_SOAK_MOST,
  PLAIN_CRAB,
  PLAIN_LOBSTER,
  RARE_FISH,
  rareFish,
  type FishPie,
} from './_sea-fish.ts';

/**
 * High Seas' fishing things, from High Seas on (Publish 68, 12 October 2010,
 * and Publish 71, 21 July 2011): what is done with the fish, the bait and the
 * hooks, and the lobster traps. The catching itself is fishing.ts's.
 *
 * - **Fish pies** (16), cooked from the rare fish's steaks and meats: eaten
 *   from the pack, each gives five minutes of its effect ("You eat the
 *   ~1_val~. Mmm, tasty!", 1116285; the fish pie icon), one of each kind at a
 *   time (502173): Hit Chance, Defense Chance, Damage, Spell Damage, Casting
 *   Focus, or hit point, stamina and mana regeneration laid on as properties;
 *   ten points of Meditation or Focus; five more in a hundred of the harm
 *   Soul Charge turns to mana; or a blow's or spell's share of fire, cold,
 *   poison, energy or physical harm soaked, five points at most (three for
 *   the stone crab's physical). What each gives is the amount its own words
 *   say (the great barracuda's and the giant koi's 5, which some reckon 8).
 *   A pie eaten keeps working through a return to the game. From Endless
 *   Journey (Publish 103) a pie soaks nothing of what a player deals a player.
 * - **Carving** (in every era, as a blade's): a fish is four raw fish
 *   steaks, a whole pile at once; a rare fish four of its own steaks; a crab
 *   or lobster one meat (a rare one its own, the rest a raw fish steak).
 * - **Bait** (Publish 71): applied from the pack ("How much bait would you
 *   like to use?" where it holds more than one) to a fishing pole or a
 *   lobster trap ("You bait the hook.", 1149759; "You bait the trap.",
 *   1149760) or to more of the same (1116469), fish bait to a pole and crab
 *   or lobster bait to a trap; a pole or trap holds one kind at a time ("You
 *   swap out the old bait for new."). Baited, its fish is tried first and
 *   twice as likely (three times enhanced), a use spent each time it catches
 *   something. Charybdis's bait calls her (game/creatures/sea-bosses.ts).
 * - **Hooks** (Publish 71): a lava hook (lava fishing), a dredging hook
 *   (what a wreck gives up comes barnacle covered) and a junk proof hook
 *   (four times in five no footwear), tied on (1150884) for fifty casts, the
 *   pole taking its colour; one already on comes back to the pack; worn out
 *   the pole is plain again (1149854).
 * - **Lobster traps**: thrown from the pack into water within six tiles
 *   (1116388, 1116393 within a tile of another), a buoy bobbing (1116364)
 *   each minute and catching (its owner's Fishing tried, from 75 only in
 *   deep water): a rare crab or lobster of the waters (fishing.ts's tables,
 *   likelier the longer it is down), else one time in two a crab or a
 *   lobster, five at most; each minute one time in twenty more it is lost
 *   (1116385). Its owner, their guild or party pulls it up from within six
 *   tiles; another only on Felucca, as a crime (1149823), and never
 *   elsewhere (1116391). Emptied into the pack (1116386). The lava lobster
 *   trap is thrown into lava, and catches only the rare.
 * - **Fish oil** (Publish 71: "made from fish steaks"): a cook's, from a sack
 *   of flour and eight raw fish steaks at 60 Cooking; used on an Oracle of
 *   the Sea it charges it whole (game/creatures/sea-bosses.ts).
 * - **Lava fishing's finds**: a cracked lava rock, split with an axe by the
 *   strong (1098151) into a geode, a geode shard or a lava rock; stone
 *   footwear, which once on holds its wearer fast (1151094); a stone paver;
 *   and now and then a searing weapon, brittle and of 200 durability, lit and
 *   put out from its menu (1151175, 1151176): lit, a blow one time in five
 *   (one in ten from a bow) sears for ten to fifteen fire (1151177), burning
 *   its wielder for four and a point of mana, while they have mana.
 *
 * Kept: each trap in the water. Offered as "sea-fishing".
 */

export interface SeaFishing {
  eatPie(pie: Thing, by: Being): void;
  useBait(bait: Thing, by: Being): void;
  baitName(bait: Thing): { cliloc: number; args: string } | undefined;
  useHook(hook: Thing, by: Being): void;
  useTrap(trap: Thing, by: Being): void;
  trapName(trap: Thing): { cliloc: number; args?: string } | undefined;
  useOil(flask: Thing, by: Being): void;
  stoneShod(boots: Thing, by: Being): void;
  /** A blade used on a thing: a fish carved, if it is one. */
  carve(by: Being, thing: Thing): boolean;
  /** An axe used on a thing: a cracked lava rock split, if it is one. */
  crack(by: Being, thing: Thing): boolean;
  /** A blow's or a spell's harm, less what the pies its target has eaten soak of its kinds (from Endless Journey, nothing a player deals a player). */
  soak(target: Being, amount: number, kinds: Partial<Record<string, number>>, from?: Being): number;
  /** Soul Charge's share of harm turned to mana, in a hundred, raised by a lava fish pie. */
  soulChargeShare(who: Being): number;
  /** What a pole holds: its hook (and how many uses) and its bait (and how many). */
  poleOf(pole: Thing): PoleState;
  /** Spends a use of a pole's hook and, where something was caught, its bait. */
  usedPole(pole: Thing, by: Being, caught: boolean): void;
  /** Makes a searing weapon of a thing: lava fishing's mysterious weapon. */
  makeSearing(weapon: Thing): void;
  status(): Record<string, unknown>;
}

export interface PoleState {
  hook?: 'lava' | 'dredging' | 'junk proof';
  hookUses: number;
  /** The rare fish (or Charybdis) its bait attracts, by key. */
  bait?: string;
  baitUses: number;
  enhanced: boolean;
}

const HOOKS = {
  'lava hook': 'lava',
  'dredging hook': 'dredging',
  'junk proof hook': 'junk proof',
} as const;
const HOOK_KIND: Readonly<Record<string, string>> = {
  lava: 'lava hook',
  dredging: 'dredging hook',
  'junk proof': 'junk proof hook',
};
const HOOK_WORDS: Readonly<Record<string, number>> = {
  lava: 1150888,
  dredging: 1150890,
  'junk proof': 1150883,
};
const TRAP = 17615;
const BUOY = 17611;
const TRAP_RANGE = 6;
const MOST_CAUGHT = 5;
const FELUCCA = 0;
/** The sea's floor and the water drawn over it, where a trap may go. */
const WATER_LAND: readonly (readonly [number, number])[] = [
  [0x00a8, 0x00ab],
  [0x0136, 0x0137],
];
const WATER_FIXTURES: readonly (readonly [number, number])[] = [
  [0x1797, 0x179c],
  [0x346e, 0x3485],
  [0x3490, 0x34ab],
  [0x34b5, 0x35d5],
];
/** Lava, where a lava lobster trap goes and a lava hook fishes: the land's and what lies on it. */
export const LAVA_LAND: readonly (readonly [number, number])[] = [[0x1f4, 0x1f7]];
export const LAVA_FIXTURES: readonly (readonly [number, number])[] = [
  [4846, 4850],
  [4852, 4862],
  [4864, 4868],
  [4870, 4874],
  [4876, 4880],
  [4882, 4886],
  [4888, 4892],
];
const within = (ranges: readonly (readonly [number, number])[], id: number): boolean =>
  ranges.some(([low, high]) => id >= low && id <= high);
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

export default system(
  'sea-fishing',
  ({ engine, shard, store, provide, use, after, every, onLogin, onGearChange, forbid, adjust }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);

    // ---- fish pies ------------------------------------------------------------------------

    /** The pies someone is under, by effect: until when (by the wall clock), and which pie. */
    type Eaten = Record<string, { until: number; pie: string }>;
    const effectKey = (pie: FishPie): string => {
      const effect = pie.effect;
      if ('property' in effect) return effect.property;
      if ('skill' in effect) return `skill ${effect.skill}`;
      if ('soak' in effect) return `soak ${effect.soak}`;
      return 'soul charge';
    };
    const eatenBy = (who: Being): Eaten => (who.saved['fishPies'] as Eaten | undefined) ?? {};
    const laidKey = (effect: string): string => `laid fish pie ${effect}`;
    const ends = new Map<string, () => void>();

    function lay(who: Being, pie: FishPie, seconds: number): void {
      const effect = effectKey(pie);
      const kind = pie.effect;
      if ('property' in kind) who.data[laidKey(effect)] = { [kind.property]: pie.amount };
      else if ('skill' in kind) who.setSkillMod(laidKey(effect), kind.skill, pie.amount);
      else if ('soulCharge' in kind) who.data[laidKey(effect)] = { soulChargeShare: pie.amount };
      else who.data[laidKey(effect)] = { [`soak ${kind.soak}`]: pie.amount };
      buffIcons(who)?.show(who, 'fish pie', { seconds, secondary: pie.cliloc });
      const serial = who.serial;
      ends.get(`${serial}:${effect}`)?.();
      ends.set(
        `${serial}:${effect}`,
        after(seconds, () => {
          ends.delete(`${serial}:${effect}`);
          const still = shard.being(serial);
          if (still) unlay(still, effect);
        }),
      );
    }
    function unlay(who: Being, effect: string): void {
      const kept = { ...eatenBy(who) };
      delete kept[effect];
      who.save('fishPies', Object.keys(kept).length > 0 ? kept : undefined);
      delete who.data[laidKey(effect)];
      if (effect.startsWith('skill ')) who.setSkillMod(laidKey(effect), effect.slice(6), undefined);
      who.recomputeStats();
      if (Object.keys(kept).length === 0) buffIcons(who)?.hide(who, 'fish pie');
    }

    function eatPie(thing: Thing, by: Being): void {
      const pie = FISH_PIES.find((one) => one.key === thing.kind);
      if (!pie || !hs()) return;
      if (!inPack(thing, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const effect = effectKey(pie);
      const eaten = eatenBy(by);
      if ((eaten[effect]?.until ?? 0) > Date.now()) return by.tellCliloc(502173); // You are already under a similar effect.
      by.save('fishPies', {
        ...eaten,
        [effect]: { until: Date.now() + PIE_SECONDS * 1000, pie: pie.key },
      });
      lay(by, pie, PIE_SECONDS);
      by.recomputeStats();
      by.effect(0x375a, { speed: 10, duration: 15 });
      by.sound(0x1e7);
      by.tellCliloc(1116285, undefined, { args: `#${pie.cliloc}` }); // You eat the ~1_val~.  Mmm, tasty!
      thing.consume(1);
      engine.announce('fishing.pie', {
        ...engine.describe(by),
        pie: pie.key,
        seconds: PIE_SECONDS,
      });
    }

    // What was eaten before leaving the game still works on coming back, for the time it has left.
    onLogin((who) => {
      const eaten = eatenBy(who);
      for (const [effect, { until, pie }] of Object.entries(eaten)) {
        const left = (until - Date.now()) / 1000;
        const kind = FISH_PIES.find((one) => one.key === pie);
        if (left <= 0 || !kind || !hs()) unlay(who, effect);
        else lay(who, kind, left);
      }
    });

    function soak(
      target: Being,
      amount: number,
      kinds: Partial<Record<string, number>>,
      from?: Being,
    ): number {
      if (!hs() || amount <= 0) return amount;
      // From Endless Journey (Publish 103): "Magic fish pies no longer soak player vs player damage."
      if (engine.era.atLeast('ej') && target.isPlayer && from?.isPlayer) return amount;
      let left = amount;
      for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy']) {
        const laid = target.data[laidKey(`soak ${kind}`)] as Record<string, number> | undefined;
        const most = laid?.[`soak ${kind}`];
        const share = kinds[kind] ?? 0;
        if (!most || share <= 0) continue;
        left -= Math.trunc(Math.min(Math.min(PIE_SOAK_MOST, most), (left * share) / 100));
      }
      return Math.max(0, left);
    }
    const soulChargeShare = (who: Being): number => {
      const laid = who.data[laidKey('soul charge')] as { soulChargeShare?: number } | undefined;
      return 30 + (hs() ? (laid?.soulChargeShare ?? 0) : 0);
    };

    // ---- carving --------------------------------------------------------------------------

    const OLD_FISH = new Set([0x09cc, 0x09cd, 0x09ce, 0x09cf]);
    function carve(by: Being, thing: Thing): boolean {
      const kind = thing.kind;
      const rare = rareFish(kind);
      const common = COMMON_FISH.find((one) => one.key === kind);
      const old = thing.madeAs === undefined && OLD_FISH.has(thing.graphic);
      if (!rare && !common && !old) return false;
      if (thing.data['crate'] !== undefined && !by.isStaff) return true; // a fishmonger's order is not carved in its crate
      const amount = thing.amount;
      const each = isCrustacean(kind) ? 1 : 4;
      const into = rare?.steak?.key ?? 0x097a;
      // A Caddellite infused fish gives infused steaks (game/features/treasures-of-khaldun/index.ts).
      const infused = thing.infused;
      thing.remove();
      // What piles up comes as one pile; anything else one at a time.
      const graphic = typeof into === 'number' ? into : (engine.named(into)?.graphic ?? 0x097a);
      const count = amount * each;
      const give = (n: number) =>
        (infused !== undefined ? by.pack?.add(into, n, { infused }) : by.give(into, n)) ??
        by.drop(into, n);
      if (engine.stacks(graphic)) void give(count);
      else for (let i = 0; i < count; i++) give(1)?.setInfused(infused);
      by.sound(0x57);
      return true;
    }

    // ---- bait ------------------------------------------------------------------------------

    const baitOf = (bait: Thing): (typeof BAIT_FOR)[number] | undefined =>
      BAIT_FOR.find((one) => one.key === bait.data['for']);
    const isFishBait = (key: string | undefined): boolean =>
      key === CHARYBDIS_BAIT.key || (key !== undefined && !isCrustacean(key));

    function baitName(bait: Thing): { cliloc: number; args: string } | undefined {
      const target = baitOf(bait);
      if (!target) return undefined;
      return bait.data['enhanced']
        ? { cliloc: 1116464, args: `#1116470\t#${target.cliloc}` } // ~1_token~ ~2_token~ bait
        : { cliloc: 1116465, args: `#${target.cliloc}` }; // ~1_token~ bait
    }

    function useBait(bait: Thing, by: Being): void {
      if (!hs() || !inPack(bait, by)) return by.tellCliloc(1042001);
      const uses = Number(bait.data['uses'] ?? 1);
      const target = (amount: number): void => {
        by.tell(
          'Target the fishing pole or lobster trap that you would like to apply the bait to.',
        );
        by.pickThen((picked) => applyBait(bait, by, picked?.thing, amount));
      };
      if (uses <= 1) return target(1);
      by.tell('How much bait would you like to use?');
      by.promptThen((text) => {
        if (text === undefined) return by.tell('Not applying bait...');
        const asked = Math.trunc(Number(text));
        target(Math.max(1, Math.min(uses, Number.isFinite(asked) && asked > 0 ? asked : 1)));
      });
    }

    function applyBait(bait: Thing, by: Being, onto: Thing | undefined, amount: number): void {
      if (!onto || !bait.exists || onto.serial === bait.serial) return;
      const key = String(bait.data['for'] ?? '');
      const enhanced = bait.data['enhanced'] === true;
      const uses = Number(bait.data['uses'] ?? 1);
      if (onto.kind === 'bait') {
        if (!inPack(onto, by) || onto.data['for'] !== key) return;
        onto.set('uses', Number(onto.data['uses'] ?? 1) + amount);
        if (uses - amount <= 0) {
          bait.remove();
          return by.tellCliloc(1116469); // You combine these baits into one cup and destroy the other cup.
        }
        bait.set('uses', uses - amount);
        return by.tell('You combine these baits into one cup.');
      }
      const pole = isPole(onto);
      const trap = onto.kind === 'lobster trap' || onto.kind === 'lava lobster trap';
      if (!pole && !trap) return;
      // Their own pole or trap, in hand or in the pack: not another's, nor a trap out in the water.
      if (!onto.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (pole && !isFishBait(key))
        return by.tell('Think again before applying lobster or crab bait to a fishing pole!');
      if (trap && isFishBait(key))
        return by.tell('Think again before applying fish bait to a lobster trap!');
      const before = onto.data['bait'] as string | undefined;
      if (before !== undefined && before !== key) by.tell('You swap out the old bait for new.');
      onto.set('baitUses', (before === key ? Number(onto.data['baitUses'] ?? 0) : 0) + amount);
      onto.set('bait', key);
      if (enhanced) onto.set('enhancedBait', true);
      else if (before !== key) onto.set('enhancedBait', undefined);
      by.tellCliloc(pole ? 1149759 : 1149760); // You bait the hook. / You bait the trap.
      if (uses - amount <= 0) {
        bait.remove();
        by.tellCliloc(1116467); // Your bait is used up so you destroy the container.
      } else bait.set('uses', uses - amount);
    }

    // ---- hooks -----------------------------------------------------------------------------

    const isPole = (thing: Thing): boolean => thing.graphic === 0x0dc0 || thing.graphic === 0x0dbf;
    function poleOf(pole: Thing): PoleState {
      const hook = pole.data['hook'] as PoleState['hook'];
      const bait = pole.data['bait'] as string | undefined;
      return {
        ...(hook && hs() ? { hook } : {}),
        hookUses: Number(pole.data['hookUses'] ?? 0),
        ...(bait && hs() ? { bait } : {}),
        baitUses: Number(pole.data['baitUses'] ?? 0),
        enhanced: pole.data['enhancedBait'] === true,
      };
    }

    function useHook(hook: Thing, by: Being): void {
      const sort = HOOKS[hook.kind as keyof typeof HOOKS];
      if (!sort || !hs() || !inPack(hook, by)) return by.tellCliloc(1042001);
      by.pickThen((picked) => {
        const pole = picked?.thing;
        if (!pole || !hook.exists || !inPack(hook, by) || !isPole(pole)) return;
        if (!pole.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
        const old = pole.data['hook'] as string | undefined;
        if (old) {
          const back = by.give(HOOK_KIND[old] ?? 'lava hook', 1);
          back?.set('uses', Number(pole.data['hookUses'] ?? 0));
        } else pole.set('originalHue', pole.hue);
        pole.set('hook', sort);
        pole.set('hookUses', Number(hook.data['uses'] ?? 50));
        pole.setHue(hook.hue);
        by.tellCliloc(1150884); // You tie the hook to the fishing line.
        hook.remove();
      });
    }

    function usedPole(pole: Thing, by: Being, caught: boolean): void {
      if (!hs()) return;
      if (pole.data['hook']) {
        const left = Number(pole.data['hookUses'] ?? 0) - 1;
        if (left <= 0) {
          pole.set('hook', undefined);
          pole.set('hookUses', undefined);
          pole.setHue(Number(pole.data['originalHue'] ?? 0));
          by.tellCliloc(1149854); // As the magic of the hook fades, it transforms to a normal fishhook.  The fishing pole returns to normal.
        } else pole.set('hookUses', left);
      }
      if (caught && pole.data['bait']) {
        const left = Number(pole.data['baitUses'] ?? 0) - 1;
        if (left <= 0) {
          pole.set('bait', undefined);
          pole.set('baitUses', undefined);
          pole.set('enhancedBait', undefined);
        } else pole.set('baitUses', left);
      }
    }

    // ---- lobster traps ---------------------------------------------------------------------

    /** The traps in the water, by serial. */
    const traps = (): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('trap:'))
        .map((key) => Number(key.slice(5)));
    const isTrap = (thing: Thing): boolean =>
      thing.kind === 'lobster trap' || thing.kind === 'lava lobster trap';

    function trapName(trap: Thing): { cliloc: number; args?: string } | undefined {
      const lava = trap.kind === 'lava lobster trap';
      if (trap.graphic === BUOY && trap.data['owner'] !== undefined)
        return {
          cliloc: 1116390,
          args: shard.nameOf(Number(trap.data['owner'])) ?? 'someone',
        }; // ~1_NAME~'s lobster trap
      if (lava) return { cliloc: 1116474 }; // lava lobster trap
      const count = trap.contents().length;
      return {
        cliloc: count === 0 ? 1116389 : count >= MOST_CAUGHT ? 1149599 : 1096487,
      }; // empty lobster trap / full lobster trap / lobster trap
    }

    const tileFits = (lava: boolean, at: Spot): boolean => {
      const ground = engine.groundAt(at);
      if (!ground) return false;
      return lava
        ? within(LAVA_LAND, ground.land) || ground.fixtures.some((id) => within(LAVA_FIXTURES, id))
        : within(WATER_LAND, ground.land) ||
            ground.fixtures.some((id) => within(WATER_FIXTURES, id));
    };

    function useTrap(trap: Thing, by: Being): void {
      if (!hs()) return;
      if (inPack(trap, by)) {
        if (trap.graphic === BUOY) engine.setGraphic(trap, TRAP);
        const caught = trap.contents();
        if (caught.length > 0) {
          for (const thing of caught) {
            if (!by.pack || !thing.putIn(by.pack))
              thing.place({ map: by.map, x: by.x, y: by.y, z: by.z });
            by.tellCliloc(1116386, undefined, {
              args:
                thing.data['cliloc'] !== undefined
                  ? `#${String(thing.data['cliloc'])}`
                  : thing.name,
            }); // You remove ~1_ITEM~ from the trap and put it in your pack.
          }
          return by.tell('You dump the contents of the lobster trap into your pack.');
        }
        by.tellCliloc(500974); // What water do you want to fish in?
        return by.pickThen((picked) => throwTrap(trap, by, picked?.spot), undefined, {
          ground: true,
        });
      }
      if (trap.graphic === BUOY && trap.data['owner'] !== undefined) {
        if (mayPull(trap, by)) pullUp(trap, by);
        return;
      }
      by.tellCliloc(1042001); // That must be in your pack for you to use it.
    }

    function throwTrap(trap: Thing, by: Being, spot: Spot | undefined): void {
      if (!spot || !trap.exists || store.get(`trap:${trap.serial}`)) return;
      const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? -5 };
      if (by.distanceTo(at) > TRAP_RANGE) return by.tellCliloc(1116388); // The trap is too cumbersome to deploy that far away.
      if (!tileFits(trap.kind === 'lava lobster trap', at))
        return by.tell('You cannot deploy a trap there!');
      if (
        traps().some((serial) => {
          const other = shard.thing(serial);
          const lies = other?.spot;
          return (
            other?.map === at.map &&
            lies !== undefined &&
            Math.max(Math.abs(lies.x - at.x), Math.abs(lies.y - at.y)) <= 1
          );
        })
      )
        return by.tellCliloc(1116393); // The location is too close to another trap.
      trap.set('owner', by.serial);
      trap.set('bobs', 0);
      trap.set('fishing', by.skill('Fishing'));
      engine.setGraphic(trap, BUOY);
      trap.place(at);
      trap.setFixed(true);
      store.set(`trap:${trap.serial}`, { owner: by.serial, since: Date.now() });
      engine.soundAt(at, 0x025 + random(3));
      engine.announce('fishing.trap', {
        ...engine.describe(by),
        trap: trap.serial,
        map: at.map,
        x: at.x,
        y: at.y,
      });
    }

    function mayPull(trap: Thing, by: Being): boolean {
      const owner = Number(trap.data['owner']);
      const lies = trap.spot;
      if (!lies || by.distanceTo({ map: trap.map ?? by.map, ...lies }) > TRAP_RANGE) {
        by.tellCliloc(500295); // You are too far away to do that.
        return false;
      }
      if (owner === by.serial || by.isStaff) return true;
      const guilds = use<{ guildOf(who: Being): { id: string } | undefined }>('guilds');
      const theirs = shard.being(owner);
      if (theirs && guilds?.guildOf(by) && guilds.guildOf(by)?.id === guilds.guildOf(theirs)?.id)
        return true;
      if (use<{ together(who: Being, other: number): boolean }>('parties')?.together(by, owner))
        return true;
      if (by.map === FELUCCA) {
        // A criminal by the law's own rules: its time, the icon and the guards' notice.
        const law = use<{ criminalAction(who: Being, announce: boolean): void }>('law');
        if (law) law.criminalAction(by, false);
        else by.setCriminal(true);
        by.tellCliloc(1149823); // The owner of the lobster trap notices you committing a criminal act!
        theirs?.tell(`You notice ${by.name} taking your lobster trap out of the water!`);
        return true;
      }
      by.tellCliloc(1116391); // You realize that the trap isn't yours so you leave it alone.
      return false;
    }

    function pullUp(trap: Thing, by: Being): void {
      store.delete(`trap:${trap.serial}`);
      trap.setFixed(false);
      engine.setGraphic(trap, TRAP);
      trap.set('owner', undefined);
      trap.set('bobs', undefined);
      if (!by.pack || !trap.putIn(by.pack)) trap.place({ map: by.map, x: by.x, y: by.y, z: by.z });
    }

    const fishing = ():
      | {
          rareFor?(
            fisher: { fishing: number; map: number; x: number; y: number },
            how: { trap: true; bait?: string; enhanced?: boolean; bump: number; lavaOnly: boolean },
          ): string | undefined;
          isDeepWater(at: { map: number; x: number; y: number }): boolean;
        }
      | undefined => use('fishing');

    function bob(trap: Thing): void {
      const lies = trap.spot;
      const map = trap.map;
      if (!lies || map === undefined) return void store.delete(`trap:${trap.serial}`);
      const bobs = Number(trap.data['bobs'] ?? 0) + 1;
      trap.set('bobs', bobs);
      trap.sayCliloc(1116364); // **bob**
      const owner = shard.being(Number(trap.data['owner']));
      const at = { map, x: lies.x, y: lies.y };
      if (owner && (!fishing()?.isDeepWater(at) || owner.baseSkill('Fishing') >= 75))
        owner.checkSkill('Fishing', owner.skill('Fishing') / owner.skillCap('Fishing'));
      // Lost to the sea, the likelier the longer it has been down.
      if (bobs * 5 > random(100)) return lose(trap);
      if (trap.contents().length >= MOST_CAUGHT) return;
      const fishingSkill = owner?.skill('Fishing') ?? Number(trap.data['fishing'] ?? 0);
      const lava = trap.kind === 'lava lobster trap';
      const bait = trap.data['bait'] as string | undefined;
      const special = fishing()?.rareFor?.(
        { fishing: fishingSkill, ...at },
        {
          trap: true,
          ...(bait ? { bait } : {}),
          enhanced: trap.data['enhancedBait'] === true,
          bump: bobs / 100,
          lavaOnly: lava,
        },
      );
      let caught: Thing | undefined;
      if (special) {
        caught = trap.add(special, 1, { apart: true });
        if (caught && rareFish(special)) {
          caught.set('fisher', owner?.name ?? shard.nameOf(Number(trap.data['owner'])));
          caught.set('caught', Date.now());
          caught.set('weight', between(10, 200));
          engine.announce('fishing.rare', {
            fisher: Number(trap.data['owner']),
            fish: special,
            legendary: rareFish(special)?.legendary === true,
            weight: Number(caught.data['weight']),
            map,
            x: lies.x,
            y: lies.y,
          });
        }
      } else if (!lava && Math.random() < 0.5)
        caught = trap.add(Math.random() < 0.5 ? PLAIN_CRAB.key : PLAIN_LOBSTER.key, 1);
      if (!caught) return;
      owner?.tell('It looks like you caught something!');
      if (bait) {
        const left = Number(trap.data['baitUses'] ?? 0) - 1;
        if (left <= 0) {
          trap.set('bait', undefined);
          trap.set('baitUses', undefined);
          trap.set('enhancedBait', undefined);
          owner?.tell('You have used up the bait on your lobster trap.');
        } else trap.set('baitUses', left);
      }
    }

    function lose(trap: Thing): void {
      store.delete(`trap:${trap.serial}`);
      const lies = trap.spot;
      const name = shard.nameOf(Number(trap.data['owner'])) ?? 'someone';
      if (lies && trap.map !== undefined) {
        const at = { map: trap.map, ...lies };
        engine.soundAt(at, 0x025 + random(3));
        for (const who of engine.beingsNear(at, 12))
          if (who.isPlayer) who.tellCliloc(1116385, undefined, { args: name }); // ~1_NAME~'s trap bouy is pulled beneath the waves.
      }
      engine.announce('fishing.trap-lost', {
        owner: Number(trap.data['owner']),
        trap: trap.serial,
      });
      trap.remove();
    }

    every(60, () => {
      if (!hs()) return;
      for (const serial of traps()) {
        const trap = shard.thing(serial);
        if (!trap?.exists || trap.graphic !== BUOY || !isTrap(trap)) {
          store.delete(`trap:${serial}`);
          continue;
        }
        bob(trap);
      }
    });

    // ---- fish oil ---------------------------------------------------------------------------

    function useOil(flask: Thing, by: Being): void {
      if (!hs() || !inPack(flask, by)) return by.tellCliloc(1042001);
      by.pickThen((picked) => {
        const oracle = picked?.thing;
        if (!oracle || oracle.kind !== 'oracle of the sea' || !flask.exists) return;
        if (!inPack(flask, by) || !oracle.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
        if (Number(oracle.data['uses'] ?? 0) >= 5) return by.tell('That is already fully charged!');
        oracle.set('uses', 5);
        by.tell('You charge the oracle with the fish oil.');
        flask.consume(1);
      });
    }

    // ---- lava fishing's finds -------------------------------------------------------------------

    function crack(by: Being, rock: Thing): boolean {
      if (rock.kind !== 'cracked lava rock south' && rock.kind !== 'cracked lava rock east')
        return false;
      by.hear(0x3b3);
      if (by.rawStats.str < random(150)) {
        by.tell('You swing, but fail to crack the rock any further.');
        return true;
      }
      const found = [
        'geode east',
        'geode south',
        'geode shard east',
        'geode shard south',
        'lava rock',
      ][random(5)]!;
      by.give(found, 1) ?? by.drop(found, 1);
      by.tell('You have split the lava rock!');
      rock.remove();
      return true;
    }

    const FEET = 3;
    const shod = (who: Being): boolean =>
      who.worn().some(({ thing, layer }) => layer === FEET && thing.kind === 'stone footwear');
    function stoneShod(boots: Thing, by: Being): void {
      const names: Readonly<Record<number, string>> = {
        5899: 'boots',
        5900: 'boots',
        5901: 'sandals',
        5902: 'sandals',
        5903: 'shoes',
        5904: 'shoes',
        5905: 'thigh boots',
        5906: 'thigh boots',
      };
      by.tellCliloc(1151094, undefined, { args: names[boots.graphic] ?? 'foot wear' }); // You manage to equip the stone ~1_token~ and find you can no longer move!
    }
    // In stone footwear nobody takes a step.
    forbid('step', (who) => (!who.dead && shod(who) ? { quiet: true } : undefined));

    // ---- searing weapons -------------------------------------------------------------------------

    const SEARED = 1174,
      PUT_OUT = 2500;
    function makeSearing(weapon: Thing): void {
      weapon.set('searing', 'out');
      const properties = { ...((weapon.data['properties'] as Record<string, number>) ?? {}) };
      properties['brittle'] = 1;
      weapon.set('properties', properties);
      weapon.set('hits', 200);
      weapon.set('maxHits', 200);
      weapon.setHue(PUT_OUT);
    }
    function toggleSearing(weapon: Thing, by: Being): void {
      if (!by.inHands.some((held) => held.serial === weapon.serial)) return;
      const lit = weapon.data['searing'] === 'lit';
      weapon.set('searing', lit ? 'out' : 'lit');
      weapon.setHue(lit ? PUT_OUT : SEARED);
      by.tellCliloc(lit ? 1151176 : 1151175); // You extinguish your weapon. / You ignite your weapon.
    }
    // Put away, it goes out.
    onGearChange((who) => {
      for (const thing of who.pack?.contents() ?? [])
        if (thing.data['searing'] === 'lit') {
          thing.set('searing', 'out');
          thing.setHue(PUT_OUT);
        }
    });
    const combat = ():
      | {
          harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
        }
      | undefined => use('combat');
    adjust('damage', (attacker, target, damage) => {
      if (!hs() || attacker.mana <= 0) return damage;
      const weapon = attacker.inHands.find((held) => held.data['searing'] === 'lit');
      if (!weapon) return damage;
      const ranged = attacker.weapon.ranged !== undefined;
      if ((ranged ? 10 : 20) <= random(100)) return damage;
      const seared = between(10, 15);
      // After the blow, as its own harm.
      engine.later(0, () => {
        if (target.dead || attacker.gone) return;
        combat()?.harm(target, seared, { fire: 100 }, attacker);
        combat()?.harm(attacker, 4, { physical: 100 });
        target.effect(0x36f4, { speed: 1, duration: 11 });
        attacker.setMana(Math.max(0, attacker.mana - 1));
        attacker.tellCliloc(1151177); // The searing attack cauterizes the wound on impact.
      });
      return damage;
    });

    // ---- menus -----------------------------------------------------------------------------

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!hs() || thing.data['searing'] === undefined) return [];
      if (!viewer.inHands.some((held) => held.serial === thing.serial)) return [];
      return [
        {
          cliloc: thing.data['searing'] === 'lit' ? 1151174 : 1151173, // Extinguish / Ignite
          range: 1,
          run: () => toggleSearing(thing, viewer),
        },
      ];
    }

    function status(): Record<string, unknown> {
      return {
        traps: traps().flatMap((serial) => {
          const trap = shard.thing(serial);
          const lies = trap?.spot;
          if (!trap || !lies) return [];
          return [
            {
              serial,
              kind: trap.kind,
              owner: shard.nameOf(Number(trap.data['owner'])) ?? null,
              map: trap.map,
              x: lies.x,
              y: lies.y,
              bobs: Number(trap.data['bobs'] ?? 0),
              caught: trap.contents().length,
              bait: trap.data['bait'] ?? null,
            },
          ];
        }),
        rareFish: RARE_FISH.length,
        pies: FISH_PIES.length,
        eating: shard.players().flatMap((who) => {
          const eaten = Object.entries(eatenBy(who)).filter(([, one]) => one.until > Date.now());
          return eaten.length > 0 ? [{ who: who.name, pies: eaten.map(([, one]) => one.pie) }] : [];
        }),
      };
    }

    provide('sea-fishing', {
      eatPie,
      useBait,
      baitName,
      useHook,
      useTrap,
      trapName,
      useOil,
      stoneShod,
      carve,
      crack,
      soak,
      soulChargeShare,
      poleOf,
      usedPole,
      makeSearing,
      status,
      thingMenu,
      hookWords: (hook: string) => HOOK_WORDS[hook],
    } satisfies SeaFishing & Record<string, unknown>);
  },
  "High Seas' fishing things: fish pies, carving fish, bait and hooks, lobster traps, fish oil, and lava fishing's finds and searing weapons.",
);
