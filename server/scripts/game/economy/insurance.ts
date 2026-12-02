import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews } from '../_ui/index.ts';
import { payFromBank, payIntoBank } from './_bank.ts';

/**
 * Item insurance, from Age of Shadows on.
 *
 * A player's own context menu offers "Toggle Item Insurance": each thing they
 * pick, worn or in their backpack, is insured for 600 gold from their bank
 * (the charge in that era), or no longer insured. Not insurable: what
 * piles up, containers, the shroud of the dead, what is cursed (Stygian
 * Abyss's scroll binder). When they die, what is
 * insured stays with them, in their backpack, and its insurance is used up;
 * with "Auto Renew Inventory Insurance" chosen, it is bought again then and
 * there, as far as the bank allows. Half of what insuring it costs goes to
 * whoever killed them, if a player did (1060397), and buying it again then
 * costs the other half. From Samurai Empire on, cancelling the
 * auto-renewal is asked about first, in a gump of its own.
 *
 * An insured thing says so in its tooltip.
 *
 * From High Seas' Publish 86 (25 September 2014), "item insurance will now
 * scale up based on item intensity": a magic thing costs what it holds by
 * Imbuing's weights (game/crafting/imbuing.ts), between 10 and 800 gold; anything else
 * 600 still; and from Publish 80 (12 December 2012) nothing in a locked
 * container may be insured. A Prized thing (the random item generator's,
 * game/items/loot-revamp.ts: "Insurance cost is increased", Publish 86) costs twice
 * that. (What a shopkeeper sells may cost its price there, as the game later
 * had it: that is not here.)
 */

const COST = 600;
/** From High Seas: the least and most insurance costs by what a thing holds. */
const HS_COST = { least: 10, most: 800 } as const;
const DEATH_SHROUD = 0x204e;
/** The client's words for the menu: Auto Renew Inventory Insurance, Toggle Item Insurance, Cancel Renewing Inventory Insurance. */
const AUTO_RENEW = 3006200;
const TOGGLE = 3006201;
const CANCEL_RENEW = 3006202;

/** Disabling auto-renewal, as the game asks it from Samurai Empire on: DISABLE IT! stands for true, CANCEL for false. */
function disableSheet(): Sheet<boolean> {
  return new Sheet<boolean>({ width: 240, height: 142, frame: 0x13be, at: [250, 200] })
    .tiled(6, 6, 228, 100, 0xa40)
    .tiled(6, 116, 228, 20, 0xa40)
    .alpha(6, 6, 228, 142)
    .cliloc(8, 8, 228, 100, 1071021, 0x7fff) // You are about to disable inventory insurance auto-renewal.
    .button(6, 116, false, [0xfb1, 0xfb2])
    .cliloc(40, 118, 450, 20, 1060051, 0x7fff) // CANCEL
    .button(114, 116, true, [0xfa5, 0xfa7])
    .cliloc(148, 118, 450, 20, 1071022, 0x7fff); // DISABLE IT!
}

previews(
  'insurance auto-renewal',
  { 'disable it': disableSheet },
  {
    description: "Cancelling insurance's auto-renewal from one's own menu, from Samurai Empire on.",
    file: import.meta.url,
  },
);

export default system(
  'insurance',
  ({ engine, shard, provide, use }) => {
    const insured = (thing: Thing): boolean => thing.data['insured'] === true;
    /** What insuring a thing costs: 600, and from High Seas by what it holds. */
    const costOf = (thing: Thing): number => {
      if (!engine.era.atLeast('hs')) return COST;
      const weight = use<{ weightOf(thing: Thing): number }>('imbuing')?.weightOf(thing) ?? 0;
      const cost = weight > 0 ? Math.min(HS_COST.most, Math.max(HS_COST.least, weight)) : COST;
      // A Prized thing's insurance is more (Publish 86, "Insurance cost is increased"): twice, as the game has it.
      const prized = (thing.data['properties'] as Record<string, unknown> | undefined)?.['prized'];
      return prized ? cost * 2 : cost;
    };
    const autoRenews = (who: Being): boolean => who.saved['autoRenewInsurance'] === true;

    /** Whether a thing can be insured at all: not what stays with its owner anyway, being blessed. */
    const insurable = (thing: Thing): boolean =>
      !thing.stacks &&
      !thing.isContainer &&
      thing.graphic !== DEATH_SHROUD &&
      thing.data['blessed'] !== true &&
      thing.data['cursed'] !== true;

    /** Whether a thing is inside a locked container, however deep. */
    const inLocked = (thing: Thing): boolean => {
      for (let at = thing.container, depth = 0; at && depth < 32; at = at.container, depth++)
        if (at.data['locked'] === true) return true;
      return false;
    };

    /** Takes so much gold from someone's bank box: false, and nothing taken, if there is not so much. */
    function fromBank(who: Being, gold: number): boolean {
      if (!payFromBank(who, gold)) return false;
      who.tellCliloc(1060398, undefined, { args: String(gold) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
      return true;
    }

    /** Asks for things to insure or uninsure, one after another, until the cursor is let go. */
    function toggle(who: Being): void {
      who.tellCliloc(1060868); // Target the item you wish to toggle insurance status on <ESC> to cancel
      who.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing) return;
          const holder = thing.holder;
          if (!holder?.is(who)) {
            who.tellCliloc(1060871); // You can only insure items that you have equipped or that are in your backpack
            return toggle(who);
          }
          if (insured(thing)) {
            thing.set('insured', undefined);
            who.tellCliloc(1060874); // You cancel the insurance on the item
            return toggle(who);
          }
          // From High Seas' Publish 80 (12 December 2012) nothing in a locked container may be insured.
          if (!insurable(thing) || (engine.era.atLeast('hs') && inLocked(thing))) {
            who.tellCliloc(1060869); // You cannot insure that
            return toggle(who);
          }
          if (!fromBank(who, costOf(thing))) return who.tellCliloc(1061079); // You lack the funds to purchase the insurance
          thing.set('insured', true);
          who.tellCliloc(1060873); // You have insured the item
          toggle(who);
        },
        undefined,
        { ground: false },
      );
    }

    /** Auto-renewal stopped: at once before Samurai Empire, once confirmed from it on. */
    function cancelRenew(who: Being): void {
      const stop = (): void => {
        who.save('autoRenewInsurance', undefined);
        who.tellCliloc(1061075, undefined, { hue: 0x23 }); // You have cancelled automatically reinsuring all insured items upon death
      };
      if (!engine.era.atLeast('se')) return stop();
      disableSheet().showThen(who, (answer) => {
        if (who.dead) return;
        if (answer?.pressed === true) stop();
        else who.tellCliloc(1042021); // Cancelled.
      });
    }

    /** What a player's own context menu offers. */
    function selfMenu(who: Being): { cliloc: number; range: number; run: () => void }[] {
      if (who.dead) return [];
      return [
        { cliloc: TOGGLE, range: 0, run: () => toggle(who) },
        autoRenews(who)
          ? {
              cliloc: CANCEL_RENEW,
              range: 0,
              run: () => cancelRenew(who),
            }
          : {
              cliloc: AUTO_RENEW,
              range: 0,
              run: () => (who.save('autoRenewInsurance', true), who.tellCliloc(1060881)),
            }, // You have selected to automatically reinsure all insured items upon death
      ];
    }

    /** What each killer has been given for the insured things of one they killed, until they are told. */
    const awarded = new Map<number, number>();

    /**
     * Whether a thing stays with someone who has died: if it is insured. Its
     * insurance is spent, and bought again if they chose that and can pay.
     */
    function keeps(victim: Being, thing: Thing, killer?: Being): boolean {
      // What is cursed is never kept, however it came to be insured: it goes to the body.
      if (!insured(thing) || thing.data['cursed'] === true) return false;
      thing.set('insured', undefined);
      // The player who did the killing (a pet's kill is its master's), if one did.
      const by =
        killer && !killer.isPlayer && killer.masterSerial !== undefined
          ? shard.being(killer.masterSerial)
          : killer;
      const award = by?.isPlayer && !by.is(victim) ? by : undefined;
      const cost = costOf(thing);
      const half = Math.trunc(cost / 2);
      if (autoRenews(victim)) {
        // Killed by a player, it is bought again for half: the other half is what the killer is given.
        if (fromBank(victim, award ? half : cost)) thing.set('insured', true);
        else victim.tellCliloc(1061079, undefined, { hue: 0x23 }); // You lack the funds to purchase the insurance
      }
      // Half of what insurance is worth goes to that player, told once for all of it.
      if (award && half > 0) {
        payIntoBank(award, half, 'insurance');
        const before = awarded.get(award.serial);
        awarded.set(award.serial, (before ?? 0) + half);
        if (before === undefined)
          engine.later(0, () => {
            const sum = awarded.get(award.serial) ?? 0;
            awarded.delete(award.serial);
            if (sum > 0)
              shard.being(award.serial)?.tellCliloc(1060397, undefined, { args: String(sum) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
          });
      }
      return true;
    }

    provide('insurance', {
      selfMenu,
      menu: (viewer: Being, target: Being) => (viewer.is(target) ? selfMenu(viewer) : []),
      keeps,
      insured: (thing: Thing) => insured(thing),
    });
  },
  {
    about:
      'Item insurance, from Age of Shadows on: what is insured stays with its owner when they die, for 600 gold from the bank.',
    since: 'aos',
  },
);
