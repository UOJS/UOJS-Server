/**
 * The server's own parts, for the scripts that are the game's engines:
 *
 *     import { kernel, Noto, showMobile, type Mobile } from '@uojs/server/core';
 *
 * There are two kinds of script. Most are written against the handles in
 * `@uojs/server/scripting` (a Being, a Thing, a system's tools), which keep
 * a script working while the server underneath it changes. A few are parts
 * of the game that cannot be told apart from the machinery: the law decides
 * the colour of every name in every packet that shows someone. Those are
 * kernel scripts. They are written against what is here, the server's own
 * world, mobiles, items and packets, as ServUO's scripts are written against
 * its core, and they plug themselves in where the server asks.
 *
 * A kernel script is set up once, when the server starts. Changing one
 * takes a restart; reading the scripts again leaves it as it is.
 *
 * What is exported grows as engines move out of the server. It is the
 * server's own code, so it changes with the server: a kernel script is for
 * those who would otherwise be editing the server itself.
 */
import type { Logger } from './log.ts';
import type { AfflictionSystem } from '../scripts/game/engines/afflictions.ts';
import type { CombatSystem } from '../scripts/game/engines/combat.ts';
import type { GameLoop } from './world/game-loop.ts';
import type { NpcSystem } from '../scripts/game/engines/npcs.ts';
import type { World } from './world/world.ts';

/** What a kernel script is handed to set itself up with: the server's working parts. */
export interface Core {
  world: World;
  loop: GameLoop;
  npcs: NpcSystem;
  combat: CombatSystem;
  afflictions: AfflictionSystem;
  log: Logger;
}

export interface KernelKind {
  readonly made: 'kernel';
  readonly key: string;
  readonly install: (core: Core) => void;
}

/**
 * Says what one of the game's engines is. `install` is run once as the
 * server starts, and plugs the engine in where the server asks for it (the
 * law, for one, at `core.world.law`). A shard's kernel script of the same
 * name is used in place of the game's.
 */
export function kernel(key: string, install: (core: Core) => void): KernelKind {
  const clean = key.trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(clean))
    throw new Error(
      `"${key}" will not do as the name of a kernel script: use letters, digits and hyphens, starting with a letter`,
    );
  return { made: 'kernel', key: clean, install };
}

// Everything the server's own files export, under the names they have there.
export * from './events.ts';
export * from './log.ts';
export * from './network/outgoing/combat.ts';
export * from './network/outgoing/effects.ts';
export * from './network/outgoing/items.ts';
export * from './network/outgoing/trade.ts';
export * from './network/outgoing/world.ts';
export * from './world/armour.ts';
export * from './world/content.ts';
export * from './world/creatures.ts';
export * from './world/decay.ts';
export * from './world/doors.ts';
export * from './world/game-loop.ts';
export * from './world/hiding.ts';
export * from './world/houses.ts';
export * from './world/interaction.ts';
export * from './world/inventory.ts';
export * from './world/item-names.ts';
export * from './world/item-traits.ts';
export * from './world/item.ts';
export * from './world/law.ts';
export * from './world/line-of-sight.ts';
export * from './world/mobile.ts';
export * from './world/movement.ts';
export * from './world/multis.ts';
export * from './world/pathfinding.ts';
export * from './world/presence.ts';
export * from './world/skill-use.ts';
export * from './world/skills.ts';
export * from './world/spellbook.ts';
export * from './world/status.ts';
export * from './world/vendors.ts';
export * from './world/weight.ts';
export * from './world/world.ts';
export * from './world/show-item.ts';
export * from './world/tile-matrix.ts';
export * from './world/tile-data.ts';
export * from './world/definitions.ts';
export * from './world/step-pacer.ts';
export type { ScriptSystem } from './scripting/runtime.ts';
export * as combatPackets from './network/outgoing/combat.ts';
export * as effectsPackets from './network/outgoing/effects.ts';
export * as itemsPackets from './network/outgoing/items.ts';
export * as tradePackets from './network/outgoing/trade.ts';
export * as worldPackets from './network/outgoing/world.ts';
