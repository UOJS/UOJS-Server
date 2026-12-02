import { client, item, type Thing } from '@uojs/server/scripting';
import type { Quests } from '../quests/_quests.ts';

/**
 * A bank check: a banker writes one for so much gold of a player's ("check
 * 5000"), into their bank box, and it is worth that much wherever the bank's
 * gold is counted: their balance, a withdrawal, a purchase paid from the bank
 * (game/economy/trade.ts). Used in the bank box it is cashed: the gold goes
 * into the box in piles of up to 60,000, and what will not fit comes back as
 * a check for the rest. It is blessed, so it is never lost at death. Its
 * tooltip says its worth, from Mondain's Legacy on as "5,000".
 * Cashing one does the "cash bank check" objective of a quest that asks for
 * it (the new players' quests: Dark Tides, Uzeraan's Turmoil).
 *
 * It is cashed only in the bank box (1047026), and before Time of Legends it
 * is not turned into gold on being put in a bank box or a trade. From Time
 * of Legends (Publish 90, account gold) a check put in the bank goes into
 * the account (game/economy/account-gold.ts), as one cashed there does; one
 * in a trade stays a check.
 */
export const CHECK_GRAPHIC = 0x14f0;
export const CHECK_HUE = 0x34;
/** The most gold one pile holds, which a check is cashed in. */
const PILE = 60000;
const GOLD = 0x0eed;

/** What a check is worth, in gold. */
export const worthOf = (check: Thing): number =>
  Math.max(0, Math.floor(Number(check.data['worth'] ?? 0)));

/** Writes a check for so much gold into a container. Nothing if it could not be made. */
export function writeCheck(into: Thing, worth: number): Thing | undefined {
  const check = into.add('bank check');
  check?.set('worth', Math.floor(worth));
  return check;
}

/** The checks in a container, however deep. */
export function checksIn(container: Thing): Thing[] {
  const found: Thing[] = [];
  const look = (inside: Thing, depth: number): void => {
    for (const thing of inside.contents()) {
      if (thing.kind === 'bank check') found.push(thing);
      else if (depth < 16 && thing.isContainer) look(thing, depth + 1);
    }
  };
  look(container, 0);
  return found;
}

export default item('bank check', {
  name: 'a bank check',
  graphic: CHECK_GRAPHIC,
  hue: CHECK_HUE,
  onCreate: (check) => check.set('blessed', true),
  onUse(check, by) {
    const box = by.worn().find(({ layer }) => layer === client.layers.bank)?.thing;
    if (!box || !check.isWithin(box)) return by.tellCliloc(1047026); // That must be in your bank box to use it.
    let left = worthOf(check);
    // From Time of Legends, into the account (account-gold.ts), as putting it in the bank does.
    const accounts = by.engine.service<{
      deposit(who: typeof by, amount: number, why: string): boolean;
    }>('account-gold');
    if (left > 0 && accounts?.deposit(by, left, 'check')) {
      check.remove();
      by.tellCliloc(1042763, undefined, { args: left.toLocaleString('en-US') }); // ~1_AMOUNT~ gold was deposited in your account.
      const quest = by.engine.service<Quests>('quests')?.of(by)?.find('cash bank check');
      if (quest && !quest.completed) quest.complete();
      return;
    }
    check.remove();
    let deposited = 0;
    while (left > 0) {
      const pile = Math.min(PILE, left);
      if (!box.fits(GOLD, pile)) {
        // What will not fit comes back as a check for the rest, in the pack.
        if (by.pack) writeCheck(by.pack, left);
        break;
      }
      box.add(GOLD, pile);
      deposited += pile;
      left -= pile;
    }
    by.tellCliloc(1042672, undefined, { affix: { text: String(deposited) } }); // Gold was deposited in your account:
    by.refreshStatus();
    // A quest that asks for a check to be cashed (Dark Tides' and Uzeraan's Turmoil's CashBankCheckObjective): its objective "cash bank check" is done.
    const asked = by.engine.service<Quests>('quests')?.of(by)?.find('cash bank check');
    if (asked && !asked.completed) asked.complete();
  },
  onLook: (check) => `A bank check: ${worthOf(check)}`,
  // value: ~1_val~ (from Mondain's Legacy on with its thousands marked: "5,000")
  tooltip: (check) => [
    {
      cliloc: 1060738,
      args: check.engine.era.atLeast('ml')
        ? worthOf(check).toLocaleString('en-US')
        : String(worthOf(check)),
    },
  ],
});
