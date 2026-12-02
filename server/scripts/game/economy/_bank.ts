import type { Being, Engine } from '@uojs/server/scripting';

/**
 * Paying from the bank and into it, as every system that does should: what
 * the bank holds is its gold and checks (trade.ts), and from Time of Legends
 * the account's gold first (account-gold.ts). A world without the trade
 * system counts the box's coins alone.
 */
interface Bank {
  balance(who: Being): number;
  takeFromBank(who: Being, amount: number): boolean;
}
interface Accounts {
  deposit(who: Being, amount: number, why: string): boolean;
}

/** What someone has in the bank to pay with. */
export const bankBalance = (who: Being): number =>
  who.engine.service<Bank>('trade')?.balance(who) ?? who.bankBox.gold;

/** Takes so much from someone's bank. False, and nothing taken, if there is not so much. */
export function payFromBank(who: Being, amount: number): boolean {
  if (amount <= 0) return amount === 0;
  const bank = who.engine.service<Bank>('trade');
  if (bank) return bank.takeFromBank(who, amount);
  const box = who.bankBox;
  return box.gold >= amount && box.takeGold(amount);
}

/** From Time of Legends: puts gold in someone's account. False, and nothing done, where there is no account gold. */
export const payIntoAccount = (who: Being, amount: number, why = 'bank'): boolean =>
  Math.floor(amount) > 0 &&
  who.engine.service<Accounts>('account-gold')?.deposit(who, Math.floor(amount), why) === true;

/**
 * From Time of Legends: puts gold in the account of a character by serial,
 * in the game or not. False, and nothing done, where there is no account gold.
 */
export function payIntoAccountOf(
  engine: Engine,
  serial: number,
  amount: number,
  why: string,
): boolean {
  const gold = Math.floor(amount);
  if (gold <= 0 || engine.service<{ on(): boolean }>('account-gold')?.on() !== true) return false;
  const account = engine.accountOfCharacter(serial);
  const was = account ? engine.accountGold(account) : undefined;
  if (!account || was === undefined || !engine.setAccountGold(account, was + gold)) return false;
  engine.announce('account.gold', { serial, account, change: gold, gold: was + gold, why });
  return true;
}

/**
 * Puts gold in someone's bank: from Time of Legends into their account,
 * before it as coins in the box (in piles of 60,000 at most). `why` is said
 * with the account's change.
 */
export function payIntoBank(who: Being, amount: number, why: string): void {
  const gold = Math.floor(amount);
  if (gold <= 0) return;
  if (who.engine.service<Accounts>('account-gold')?.deposit(who, gold, why)) return;
  const box = who.bankBox;
  for (let left = gold; left > 0; left -= 60_000) box.add('gold', Math.min(60_000, left));
}
