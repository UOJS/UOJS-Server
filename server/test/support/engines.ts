import { loadEngine } from '../../src/engines.ts';
import { GAME_DIR } from './game.ts';

/**
 * The game's engines, for tests that assemble a server by hand. They are
 * scripts, read from the game's scripts folder as a server reads them; this
 * hands each out under the name its script gives it, as a thing to make and
 * as a type.
 */
const afflictions = await loadEngine<typeof import('../../scripts/game/engines/afflictions.ts')>(
  'afflictions',
  [GAME_DIR],
);
export const { AfflictionSystem } = afflictions;
export type AfflictionSystem = InstanceType<typeof afflictions.AfflictionSystem>;
const combat = await loadEngine<typeof import('../../scripts/game/engines/combat.ts')>('combat', [
  GAME_DIR,
]);
export const { CombatSystem } = combat;
export type CombatSystem = InstanceType<typeof combat.CombatSystem>;
const corpses = await loadEngine<typeof import('../../scripts/game/engines/corpses.ts')>(
  'corpses',
  [GAME_DIR],
);
export const { CorpseSystem } = corpses;
/** How long a corpse lies, and how long it is bones: the corpses script's own numbers, in the milliseconds the tests' clocks keep. */
export const CORPSE_MS = 7 * 60_000;
export const BONES_MS = 7 * 60_000;
export type CorpseSystem = InstanceType<typeof corpses.CorpseSystem>;
// Where a house stands is the server's own; what may be done with one is a script.
export { HouseSystem } from '../../src/world/houses.ts';
const magic = await loadEngine<typeof import('../../scripts/game/engines/magic.ts')>('magic', [
  GAME_DIR,
]);
export const { MagicSystem, Reagent } = magic;
export type MagicSystem = InstanceType<typeof magic.MagicSystem>;
const npcs = await loadEngine<typeof import('../../scripts/game/engines/npcs.ts')>('npcs', [
  GAME_DIR,
]);
export const { NpcSystem } = npcs;
export type NpcSystem = InstanceType<typeof npcs.NpcSystem>;
const trade = await loadEngine<typeof import('../../scripts/game/engines/trade.ts')>('trade', [
  GAME_DIR,
]);
export const { TradeSystem } = trade;
export type TradeSystem = InstanceType<typeof trade.TradeSystem>;
export type { CorpseRecord } from '../../scripts/game/engines/corpses.ts';
