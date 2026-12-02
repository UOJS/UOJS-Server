import type { HandlerEntry } from '../connection.ts';
import { characterHandlers } from './character.ts';
import { combatHandlers } from './combat.ts';
import { gameHandlers } from './game.ts';
import { itemHandlers } from './items.ts';
import { loginHandlers } from './login.ts';
import { magicHandlers } from './magic.ts';
import { movementHandlers } from './movement.ts';
import { speechHandlers } from './speech.ts';
import { serviceHandlers } from './services.ts';
import { textHandlers } from './text.ts';
import { tradeHandlers } from './trade.ts';

export function buildHandlers(): Map<number, HandlerEntry> {
  const handlers = new Map<number, HandlerEntry>();
  for (const [id, entry] of [
    ...loginHandlers,
    ...characterHandlers,
    ...gameHandlers,
    ...movementHandlers,
    ...itemHandlers,
    ...speechHandlers,
    ...combatHandlers,
    ...magicHandlers,
    ...tradeHandlers,
    ...textHandlers,
    ...serviceHandlers,
  ]) {
    if (handlers.has(id)) throw new Error(`duplicate handler for packet 0x${id.toString(16)}`);
    handlers.set(id, entry);
  }
  return handlers;
}
