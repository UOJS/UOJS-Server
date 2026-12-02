import { system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * The bag of sending and the powder of translocation that recharges it,
 * from Age of Shadows on: the Ambitious Solen
 * Queen gives the bag, and the Solen Matriarch makes the powder out of zoogi
 * fungus (game/features/solen-hives/index.ts).
 *
 * - A bag of sending (yellow, blue or red) comes with three to nine charges
 *   and holds thirty at most. Used from the pack (or by "Use the Bag of
 *   Sending" on its menu), it asks for something in the pack and sends it to
 *   the bank box for a charge: never a container or another bag, nothing
 *   that is not free to move, nothing a quest still needs, not from the jail
 *   and not from Doom's gauntlet, and not when the bank box is full. Its
 *   charges show in its tooltip.
 * - Powder of translocation, used within two paces, asks for something to
 *   recharge: each measure is a charge, up to the most the bag holds, and a
 *   bag takes 255 measures in its life before it is oversaturated.
 * - The powder recharges a bracelet of binding too, or a greater one (a
 *   veteran's reward), to 999 charges, with no end to how often
 *   (game/features/veteran-rewards/reward-items.ts).
 *
 * Differences: the ball of summoning is not on this server, so the powder
 * has no effect on it. Cursed
 * items, which the bag rejects (1054108), do not exist here either.
 *
 * Offered as "translocation", with the bag's menu entry.
 */

const MAX_CHARGES = 30;
const MAX_RECHARGES = 255;
const BRACELET_CHARGES = 999;
const HUES = [0x8a5, 0x8ad, 0x89b];
/** Doom's gauntlet, on Malas (SpellHelper.IsDoomGauntlet). */
const GAUNTLET = { map: 3, x: 256, y: 304, w: 256, h: 256 };

export interface Translocation {
  /** Makes a bag of sending what a new one is: a colour of its three, and three to nine charges. */
  newBag(bag: Thing): void;
  /** How many charges a bag of sending has. */
  charges(bag: Thing): number;
  /** Double-clicked: a bag of sending asks what to send, the powder what to recharge. */
  useBag(bag: Thing, by: Being): void;
  usePowder(powder: Thing, by: Being): void;
  bagTooltip(bag: Thing): TooltipLine[];
}

export default system(
  'translocation',
  ({ provide, use }) => {
    const charges = (bag: Thing): number =>
      typeof bag.data['charges'] === 'number' ? (bag.data['charges'] as number) : 0;
    const recharges = (bag: Thing): number =>
      typeof bag.data['recharges'] === 'number' ? (bag.data['recharges'] as number) : 0;

    function newBag(bag: Thing): void {
      bag.setHue(HUES[Math.floor(Math.random() * HUES.length)]!);
      bag.set('charges', 3 + Math.floor(Math.random() * 7));
    }

    const inPack = (by: Being, thing: Thing): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const say = (by: Being, over: Thing, number: number, hue = 0x59, args?: string): void =>
      by.tellCliloc(number, over, { hue, ...(args !== undefined ? { args } : {}) });

    /** BagOfSending.OnDoubleClick and its SendTarget. */
    function useBag(bag: Thing, by: Being): void {
      if (by.in('Jail')) return by.tell('You may not do that in jail.');
      if (!inPack(by, bag)) return say(by, bag, 1062334); // This item must be in your backpack to be used.
      if (charges(bag) <= 0) return say(by, bag, 1042544); // This item is out of charges.
      by.pickThen((picked) => {
        const thing = picked?.thing;
        if (!bag.exists) return;
        if (by.in('Jail')) return by.tell('You may not do that in jail.');
        if (!inPack(by, bag)) return say(by, bag, 1062334); // This item must be in your backpack to be used.
        if (charges(bag) <= 0) return say(by, bag, 1042544); // This item is out of charges.
        if (!thing) return;
        if (!inPack(by, thing)) return say(by, bag, 1054152); // You may only send items from your backpack to your bank box.
        if (thing.kind === 'bag of sending' || thing.isContainer)
          return by.tell('You cannot send a container through the bag of sending.');
        const quests = use<{ keepsOnDeath(who: Being, thing: Thing): boolean }>('quests');
        if (
          !thing.movable ||
          thing.data['quest'] !== undefined ||
          thing.questItem ||
          quests?.keepsOnDeath(by, thing)
        )
          return say(by, bag, 1054109); // The bag of sending rejects that item.
        if (
          by.map === GAUNTLET.map &&
          by.x >= GAUNTLET.x &&
          by.x < GAUNTLET.x + GAUNTLET.w &&
          by.y >= GAUNTLET.y &&
          by.y < GAUNTLET.y + GAUNTLET.h
        )
          return by.tellCliloc(1062089); // You cannot use that here.
        const bank = by.bankBox;
        if (!bank.fits(thing.graphic, thing.amount) || !thing.putIn(bank))
          return say(by, bag, 1054110); // Your bank box is full.
        bag.set('charges', charges(bag) - 1);
        say(by, bag, 1054150); // The item was placed in your bank box.
      });
    }

    /** PowderOfTranslocation.OnDoubleClick and its InternalTarget. */
    function usePowder(powder: Thing, by: Being): void {
      const near = (): boolean =>
        inPack(by, powder) ||
        (powder.spot !== undefined && powder.map === by.map && by.distanceTo(powder.spot) <= 2);
      if (!near()) return by.tellCliloc(1019045, by, { hue: 0x3b2 }); // I can't reach that.
      by.pickThen((picked) => {
        if (!powder.exists) return;
        if (!near()) return by.tellCliloc(1019045, by, { hue: 0x3b2 }); // I can't reach that.
        const bag = picked?.thing;
        if (!picked) return;
        // A bracelet of binding, or a veteran's greater one, holds 999 and is never oversaturated (game/features/veteran-rewards/reward-items.ts).
        if (bag?.kind === 'bracelet of binding' || bag?.kind === 'greater bracelet of binding') {
          const name = bag.kind;
          if (charges(bag) >= BRACELET_CHARGES) return say(by, powder, 1054137); // This item cannot absorb any more powder of translocation.
          const taken = Math.min(powder.amount, BRACELET_CHARGES - charges(bag));
          bag.set('charges', charges(bag) + taken);
          powder.consume(taken);
          return say(by, bag, 1054139, 0x43, name); // The ~1_translocationItem~ glows with green energy and absorbs magical power from the powder.
        }
        if (bag?.kind !== 'bag of sending') return say(by, powder, 1054140); // Powder of translocation has no effect on this item.
        if (charges(bag) >= MAX_CHARGES) return say(by, powder, 1054137); // This item cannot absorb any more powder of translocation.
        if (recharges(bag) >= MAX_RECHARGES) return say(by, powder, 1054138); // This item has been oversaturated with powder of translocation and can no longer be recharged.
        const taken = Math.min(powder.amount, MAX_CHARGES - charges(bag));
        bag.set('charges', charges(bag) + taken);
        bag.set('recharges', Math.min(MAX_RECHARGES, recharges(bag) + taken));
        powder.consume(taken);
        say(by, bag, 1054139, 0x43, 'bag of sending'); // The ~1_translocationItem~ glows with green energy and absorbs magical power from the powder.
      });
    }

    const bagTooltip = (bag: Thing): TooltipLine[] => [
      { cliloc: 1060741, args: String(charges(bag)) },
    ]; // charges: ~1_val~

    provide('translocation', {
      newBag,
      charges,
      useBag,
      usePowder,
      bagTooltip,
      // "Use the Bag of Sending", which may be chosen only with a charge left and the bag in the pack.
      thingMenu: (viewer: Being, thing: Thing) =>
        thing.kind === 'bag of sending' && !viewer.dead
          ? [
              {
                cliloc: 6189,
                range: 18,
                enabled: charges(thing) > 0 && inPack(viewer, thing),
                run: () => useBag(thing, viewer),
              },
            ]
          : [],
    } satisfies Translocation & Record<string, unknown>);
  },
  {
    since: 'aos',
    about:
      'The bag of sending, which sends things from the pack to the bank, and the powder of translocation that recharges it.',
  },
);
