import type { Being, Thing } from '@uojs/server/scripting';
import type { Locks } from '../../items/locks.ts';

/** What the spells that work on chests have in common: who to ask (game/items/locks.ts), and what will not do. */
export const locks = (caster: Being): Locks | undefined => caster.engine.service<Locks>('locks');

/** Why a thing is no chest to cast one of these on, if it is not. */
export const notAChest = (
  caster: Being,
  thing: Thing | undefined,
  otherwise: string,
): string | undefined => (thing && locks(caster)?.isChest(thing) ? undefined : otherwise);
