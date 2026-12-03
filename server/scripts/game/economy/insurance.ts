import { art, client, system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import { quiverKindOf } from '../items/_quivers.ts';
import { bankBalance, payFromBank, payIntoBank } from './_bank.ts';

/**
 * Item insurance, from Age of Shadows on.
 *
 * A player's own context menu offers "Toggle Item Insurance": each thing they
 * pick, worn or in their backpack (however deep), is insured for 600 gold
 * from their bank (the charge in that era), or no longer insured. What has
 * been paid for stays paid for: insured again after being cancelled, it costs
 * nothing until a death uses the insurance up. Not insurable: what piles up,
 * containers (but for a quiver, from Mondain's Legacy), the shroud of the
 * dead, what is blessed or cursed (Stygian Abyss's scroll binder), a bag of
 * sending, a key ring, a mount, a runebook, a potion keg, a faction's sigil,
 * and the balms, lotions, gems of salvation, seeds of life and mana draughts
 * that monsters are stolen from. When they die, what is insured stays with
 * them, in their backpack, and its insurance is used up; what is insured or
 * blessed inside a bag in the pack is first taken out of the bag, so the
 * bag goes to the body without it (`gather`, which the body asks first). With
 * "Auto Renew Inventory Insurance" chosen, it is bought again then and there,
 * as far as the bank allows. Half of what insuring it costs goes to whoever
 * killed them, if a player did (1060397), and buying it again then costs the
 * other half. From Samurai Empire on, cancelling the auto-renewal is asked
 * about first, in a gump of its own.
 *
 * From Stygian Abyss on, the menu offers "Open Item Insurance Menu" (1114299)
 * in place of the two auto-renewal entries: a window listing all they wear
 * and carry that may be insured, four to a page, each with its cost and
 * whether it is insured, the gold in the bank, what insuring all that is
 * ticked costs and how many deaths the bank pays for, and "AUTO REINSURE".
 * What is ticked differently is insured or cancelled once "Do you wish to
 * insure all newly selected items?" is accepted.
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
/** The client's words for the menu: Auto Renew Inventory Insurance, Toggle Item Insurance, Cancel Renewing Inventory Insurance, and Stygian Abyss's Open Item Insurance Menu. */
const AUTO_RENEW = 3006200;
const TOGGLE = 3006201;
const CANCEL_RENEW = 3006202;
const OPEN_MENU = 1114299;
const { layers } = client;
/** What may never be insured, by kind: what is spent or handed on rather than kept (the game's own list). */
const NEVER = new Set([
  'bag of sending',
  'key ring',
  'runebook',
  'potion keg',
  'vvv potion keg',
  'faction sigil',
  'vvv sigil',
  'balm of strength',
  'balm of wisdom',
  'balm of swiftness',
  'balm of protection',
  'stone skin lotion',
  'life shield lotion',
  'gem of salvation',
  'seed of life',
  'mana draught',
]);
/** The insurance window's kind, and its confirmation's. */
const MENU_WINDOW = windowKind(0x4953, import.meta.url, 'the item insurance menu');
const CONFIRM_WINDOW = windowKind(0x4954, import.meta.url, 'insuring what is newly selected');
/** How many things the insurance window lists to a page. */
const PER_PAGE = 4;
/** The insurance window's rows: each thing, what insuring it costs, and whether it is ticked. */
interface MenuRow {
  thing: Thing;
  cost: number;
  insure: boolean;
}
/** What a button of the insurance window stands for. */
type MenuPress = 'cancel' | 'auto' | 'ok' | 'prev' | 'next' | { row: number };

/** Disabling auto-renewal, as the game asks it from Samurai Empire on: DISABLE IT! stands for true, CANCEL for false. */
function disableSheet(): Sheet<boolean> {
  return new Sheet<boolean>({ width: 240, height: 142, frame: 0x13be, at: [250, 200] })
    .tiled(6, 6, 228, 100, 0xa40)
    .tiled(6, 116, 228, 20, 0xa40)
    .alpha(6, 6, 228, 142)
    .cliloc(8, 8, 228, 100, 1071021, 0x7fff) // You are about to disable inventory insurance auto-renewal.
    .button(6, 116, false, [0xfb1, 0xfb2], { id: 0 })
    .cliloc(40, 118, 450, 20, 1060051, 0x7fff) // CANCEL
    .button(114, 116, true, [0xfa5, 0xfa7], { id: 1 })
    .cliloc(148, 118, 450, 20, 1071022, 0x7fff); // DISABLE IT!
}

/** Stygian Abyss's item insurance window: a page of four of what may be insured, its costs and the bank's gold. */
function menuSheet(
  rows: readonly MenuRow[],
  page: number,
  balance: number,
  autoRenews: boolean,
): Sheet<MenuPress> {
  const sheet = new Sheet<MenuPress>({
    width: 520,
    height: 510,
    frame: 0x13be,
    kind: MENU_WINDOW,
    at: [25, 50],
  })
    .tiled(10, 10, 500, 30, 0xa40)
    .tiled(10, 50, 500, 355, 0xa40)
    .tiled(10, 415, 500, 80, 0xa40)
    .alpha(10, 10, 500, 485)
    .button(15, 470, 'cancel', [0xfb1, 0xfb2], { id: 0 })
    .cliloc(50, 472, 80, 20, 1011012, 0x7fff) // CANCEL
    .button(360, 10, 'auto', autoRenews ? [9723, 9724] : [9720, 9722], { id: 1 })
    .cliloc(395, 14, 105, 20, 1114122, 0x7fff) // AUTO REINSURE
    .button(395, 470, 'ok', [0xfa5, 0xfa6], { id: 2 })
    .cliloc(430, 472, 50, 20, 1006044, 0x7fff) // OK
    .cliloc(10, 14, 150, 20, 1114121, 0x7fff) // <CENTER>ITEM INSURANCE MENU</CENTER>
    .cliloc(45, 54, 70, 20, 1062214, 0x7fff) // Item
    .cliloc(250, 54, 70, 20, 1061038, 0x7fff) // Cost
    .cliloc(400, 54, 70, 20, 1114311, 0x7fff); // Insured
  const cost = rows.reduce((sum, row) => sum + (row.insure ? row.cost : 0), 0);
  sheet
    .cliloc(15, 420, 300, 20, 1114310, 0x7fff) // GOLD AVAILABLE:
    .text(215, 420, String(balance), 0x481)
    .cliloc(15, 435, 300, 20, 1114123, 0x7fff) // TOTAL COST OF INSURANCE:
    .text(215, 435, String(cost), 0x481);
  if (cost !== 0)
    sheet
      .cliloc(15, 450, 300, 20, 1114125, 0x7fff) // NUMBER OF DEATHS PAYABLE:
      .text(215, 450, String(Math.floor(balance / cost)), 0x481);
  for (
    let i = page * PER_PAGE, y = 72;
    i < (page + 1) * PER_PAGE && i < rows.length;
    i++, y += 75
  ) {
    const { thing, insure } = rows[i]!;
    // The thing on its tile, its drawn pixels in the tile's middle, with its tooltip.
    const drawn = art.itemBounds(thing.graphic)?.drawn;
    sheet
      .picture(40, y, 0x918)
      .item(
        40 + (drawn ? 40 - Math.floor(drawn.width / 2) - drawn.x : 0),
        y + (drawn ? 30 - Math.floor(drawn.height / 2) - drawn.y : 0),
        thing.graphic,
        { hue: thing.hue, properties: thing },
      )
      .button(400, y, { row: i }, insure ? [9723, 9724] : [9720, 9722], { id: 100 + i })
      .text(250, y, String(rows[i]!.cost), insure ? 0x481 : 0x66c);
  }
  if (page >= 1)
    sheet
      .button(15, 380, 'prev', [0xfae, 0xfaf], { id: 3 })
      .cliloc(50, 380, 450, 20, 1044044, 0x7fff); // PREV PAGE
  if ((page + 1) * PER_PAGE < rows.length)
    sheet
      .button(400, 380, 'next', [0xfa5, 0xfa7], { id: 4 })
      .cliloc(435, 380, 70, 20, 1044045, 0x7fff); // NEXT PAGE
  return sheet;
}

/** Asking whether to insure what was newly ticked: ACCEPT stands for true, CANCEL for false. */
function confirmSheet(): Sheet<boolean> {
  return new Sheet<boolean>({
    width: 240,
    height: 142,
    frame: 0x13be,
    kind: CONFIRM_WINDOW,
    at: [250, 200],
  })
    .tiled(6, 6, 228, 100, 0xa40)
    .tiled(6, 116, 228, 20, 0xa40)
    .alpha(6, 6, 228, 142)
    .cliloc(8, 8, 228, 100, 1114300, 0x7fff) // Do you wish to insure all newly selected items?
    .button(6, 116, false, [0xfb1, 0xfb2], { id: 0 })
    .cliloc(40, 118, 450, 20, 1060051, 0x7fff) // CANCEL
    .button(114, 116, true, [0xfa5, 0xfa7], { id: 1 })
    .cliloc(148, 118, 450, 20, 1073996, 0x7fff); // ACCEPT
}

previews(
  'insurance menu',
  {
    'nothing ticked': () => menuSheet([], 0, 12_345, false),
    'insure what is newly selected': confirmSheet,
  },
  {
    description: "Stygian Abyss's item insurance window, from one's own menu.",
    file: import.meta.url,
  },
);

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

    /**
     * Whether a thing can be insured at all: not what stays with its owner
     * anyway, being blessed, nor what is spent or handed on; no container but
     * a quiver.
     */
    const insurable = (thing: Thing): boolean => {
      if (thing.data['blessed'] === true || thing.data['cursed'] === true) return false;
      if (quiverKindOf(thing)) return true;
      return (
        !thing.stacks &&
        !thing.isContainer &&
        thing.graphic !== DEATH_SHROUD &&
        thing.wornOn !== layers.mount &&
        !NEVER.has(thing.kind ?? '') &&
        !NEVER.has(thing.madeAs ?? '')
      );
    };
    /** Whether a thing's insurance is paid for: it costs nothing to insure again until a death spends it. */
    const paid = (thing: Thing): boolean => thing.data['paidInsurance'] === true;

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

    /**
     * Insures a thing, or cancels its insurance, with what is said of it:
     * 'refused' where it cannot be (not theirs, not insurable), 'broke' where
     * the bank cannot pay for it.
     */
    function toggleOne(who: Being, thing: Thing): 'done' | 'refused' | 'broke' {
      if (!thing.holder?.is(who)) {
        who.tellCliloc(1060871, undefined, { hue: 0x23 }); // You can only insure items that you have equipped or that are in your backpack
        return 'refused';
      }
      if (insured(thing)) {
        thing.set('insured', undefined);
        who.tellCliloc(1060874, undefined, { hue: 0x35 }); // You cancel the insurance on the item
        return 'done';
      }
      // From High Seas' Publish 80 (12 December 2012) nothing in a locked container may be insured.
      if (!insurable(thing) || (engine.era.atLeast('hs') && inLocked(thing))) {
        who.tellCliloc(1060869, undefined, { hue: 0x23 }); // You cannot insure that
        return 'refused';
      }
      // What was paid for and cancelled is insured again for nothing.
      if (!paid(thing)) {
        if (!fromBank(who, costOf(thing))) {
          who.tellCliloc(1061079, undefined, { hue: 0x23 }); // You lack the funds to purchase the insurance
          return 'broke';
        }
        thing.set('paidInsurance', true);
      }
      thing.set('insured', true);
      who.tellCliloc(1060873, undefined, { hue: 0x23 }); // You have insured the item
      return 'done';
    }

    /** Asks for things to insure or uninsure, one after another, until the cursor is let go or the bank runs dry. */
    function toggle(who: Being): void {
      who.tellCliloc(1060868); // Target the item you wish to toggle insurance status on <ESC> to cancel
      who.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing || who.dead) return;
          // Short of gold, the cursor is not given again.
          if (toggleOne(who, thing) !== 'broke') toggle(who);
        },
        undefined,
        { ground: false },
      );
    }

    /** All someone wears and carries that the insurance window lists: what is insured or may be, but nothing straight inside a locked container. */
    function listed(who: Being): Thing[] {
      const found: Thing[] = [];
      const shows = (thing: Thing): boolean =>
        thing.container?.data['locked'] !== true && (insured(thing) || insurable(thing));
      for (const { thing, layer } of who.worn())
        if (
          layer !== layers.hair &&
          layer !== layers.facialHair &&
          layer !== layers.backpack &&
          layer <= layers.lastWorn &&
          shows(thing)
        )
          found.push(thing);
      const walk = (container: Thing, depth: number): void => {
        if (depth > 32) return;
        for (const thing of container.contents()) {
          if (shows(thing)) found.push(thing);
          if (thing.isContainer) walk(thing, depth + 1);
        }
      };
      if (who.pack) walk(who.pack, 0);
      return found;
    }

    /** From Stygian Abyss: the item insurance window, with what is ticked to be insured. */
    function openMenu(who: Being, rows?: MenuRow[], page = 0): void {
      if (who.dead) return;
      if (!rows) {
        const things = listed(who);
        if (things.length === 0) return who.tellCliloc(1114915, undefined, { hue: 0x35 }); // None of your current items meet the requirements for insurance.
        rows = things.map((thing) => ({ thing, cost: costOf(thing), insure: insured(thing) }));
      }
      const shown = rows;
      menuSheet(shown, page, bankBalance(who), autoRenews(who)).showThen(who, (answer) => {
        const pressed = answer?.pressed;
        if (pressed === undefined || pressed === 'cancel' || who.dead) return;
        if (pressed === 'auto') {
          if (autoRenews(who)) return cancelRenew(who, () => openMenu(who, shown, page));
          renew(who);
          return openMenu(who, shown, page);
        }
        if (pressed === 'ok')
          return confirmSheet().showThen(who, (sure) => {
            if (who.dead) return;
            if (sure?.pressed !== true) {
              who.tellCliloc(1042021); // Cancelled.
              return openMenu(who, shown, page);
            }
            for (const row of shown)
              if (row.thing.exists && insured(row.thing) !== row.insure) toggleOne(who, row.thing);
          });
        if (pressed === 'prev') return openMenu(who, shown, Math.max(0, page - 1));
        if (pressed === 'next')
          return openMenu(who, shown, (page + 1) * PER_PAGE < shown.length ? page + 1 : page);
        const row = shown[pressed.row];
        if (row) row.insure = !row.insure;
        openMenu(who, shown, page);
      });
    }

    /** Auto-renewal chosen. */
    function renew(who: Being): void {
      who.save('autoRenewInsurance', true);
      who.tellCliloc(1060881, undefined, { hue: 0x23 }); // You have selected to automatically reinsure all insured items upon death
    }

    /** Auto-renewal stopped: at once before Samurai Empire, once confirmed from it on. */
    function cancelRenew(who: Being, then?: () => void): void {
      const stop = (): void => {
        who.save('autoRenewInsurance', undefined);
        who.tellCliloc(1061075, undefined, { hue: 0x23 }); // You have cancelled automatically reinsuring all insured items upon death
      };
      if (!engine.era.atLeast('se')) return stop();
      disableSheet().showThen(who, (answer) => {
        if (who.dead) return;
        if (answer?.pressed === true) stop();
        else who.tellCliloc(1042021); // Cancelled.
        // Asked from the insurance window, the window comes back.
        then?.();
      });
    }

    /** What a player's own context menu offers. */
    function selfMenu(who: Being): { cliloc: number; range: number; run: () => void }[] {
      if (who.dead) return [];
      const toggleEntry = { cliloc: TOGGLE, range: 0, run: () => toggle(who) };
      // From Stygian Abyss the window has auto-renewal, and the menu opens it.
      if (engine.era.atLeast('sa'))
        return [{ cliloc: OPEN_MENU, range: 0, run: () => openMenu(who) }, toggleEntry];
      return [
        toggleEntry,
        autoRenews(who)
          ? { cliloc: CANCEL_RENEW, range: 0, run: () => cancelRenew(who) }
          : { cliloc: AUTO_RENEW, range: 0, run: () => renew(who) },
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
      thing.set('paidInsurance', undefined);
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
        if (fromBank(victim, award ? half : cost)) {
          thing.set('insured', true);
          thing.set('paidInsurance', true);
        } else victim.tellCliloc(1061079, undefined, { hue: 0x23 }); // You lack the funds to purchase the insurance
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

    /**
     * Before a body is laid out: what is insured or blessed inside a bag in
     * someone's pack, however deep, is taken out onto the pack itself, so the
     * bag goes to the body without it and `keeps` is asked of it as of all
     * else in the pack. Asked by the body (game/combat/corpses.ts) first.
     */
    function gather(victim: Being): void {
      const pack = victim.pack;
      if (!pack) return;
      const lifted: Thing[] = [];
      const walk = (container: Thing, depth: number): void => {
        if (depth > 32) return;
        for (const thing of container.contents()) {
          if (depth > 0 && (insured(thing) || thing.data['blessed'] === true)) lifted.push(thing);
          if (thing.isContainer) walk(thing, depth + 1);
        }
      };
      walk(pack, 0);
      for (const thing of lifted) if (thing.exists) victim.stow(thing);
    }

    provide('insurance', {
      selfMenu,
      gather,
      openMenu: (who: Being) => openMenu(who),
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
