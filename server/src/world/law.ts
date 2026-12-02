import type { Region } from './content.ts';
import { inEra } from './eras.ts';
import type { CorpseRecord } from '../../scripts/game/engines/corpses.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * Where the law plugs in.
 *
 * What is a crime, who is a criminal or a murderer, and what colour a name
 * is drawn in, are not the server's to say: they are a script
 * (server/scripts/game/law/law.ts). The server only needs somewhere to
 * ask, because the answers go out in the client's own packets: every sight
 * of a mobile carries how it looks to whoever is looking.
 *
 * This file is that somewhere: the questions the server asks and the things
 * it reports, the client's numbers for the answers, and what is answered
 * when no law has been given: nobody is a criminal and nothing is a crime.
 */

/** How one mobile appears to another, in the client's numbers. */
export const Noto = {
  innocent: 1,
  /** A guildmate or an ally. */
  ally: 2,
  /** May be attacked without it being a crime: creatures, and people who have given cause. */
  attackable: 3,
  criminal: 4,
  /** At war with one's guild. */
  enemy: 5,
  murderer: 6,
  invulnerable: 7,
} as const;

/** The colour the client draws each notoriety in, for name labels the server sends as text. */
export function notorietyHue(value: number): number {
  if (value === Noto.murderer) return 0x22;
  if (value === Noto.innocent) return 0x59;
  if (value === Noto.ally) return 0x3f;
  if (value === Noto.enemy) return 0x90;
  if (value === Noto.invulnerable) return 0x35;
  return 0x3b2;
}

/** Someone who attacked, or was attacked by, a mobile: kept on that mobile by whatever law there is. */
export interface Aggression {
  /** Game-clock time of the last blow between the two. */
  at: number;
  /** Whether the attack was a crime (the defender was innocent to the attacker). */
  criminal: boolean;
  /** Whether the defender may report the attacker for murder if they die of it. */
  canReport: boolean;
  /** Name of the other party, kept for the murder report in case they have logged out by then. */
  name: string;
  /** Whether the other is a player and not a creature. */
  player: boolean;
  /** Whether the other is a creature that serves a player: a pet, or something a player summoned. */
  serves?: boolean;
}

export interface Law {
  /** How `target` appears to `viewer`: one of Noto's numbers. */
  notoriety(viewer: Mobile, target: Mobile): number;
  isMurderer(of: { kills?: number | undefined }): boolean;
  /** Shows a mobile afresh to everyone who can see it, since how it looks to each may have changed. */
  refresh(mobile: Mobile): void;
  /** `attacker` has done, or tried to do, harm to `target`: told for every swing and every harmful spell. */
  harmful(attacker: Mobile, target: Mobile): void;
  /** `helper` has healed or raised `target`. */
  beneficial(helper: Mobile, target: Mobile): void;
  /** Someone has done something that is a crime whoever it was done to, such as looting. */
  criminalAction(mobile: Mobile, announce: boolean): void;
  /** A character has entered the world, or is about to leave it. */
  entered(mobile: Mobile): void;
  left(mobile: Mobile): void;
  playerDied(victim: Mobile): void;
  /** Forgives a character everything. False if there is no such character. */
  pardon(serial: number): boolean;
  /** What someone pays, if anything, for coming back to life. True if they paid. */
  murdererPenalty(mobile: Mobile): boolean;
  corpseNotoriety(looter: Mobile, corpse: CorpseRecord): number;
  lootingIsCrime(looter: Mobile, corpse: CorpseRecord): boolean;
}

/** No law at all: creatures are what their kind is, everyone else is innocent, and nothing has consequences. */
export const LAWLESS: Law = {
  notoriety: (_viewer, target) => target.npc?.definition.notoriety ?? Noto.innocent,
  isMurderer: () => false,
  refresh: () => undefined,
  harmful: () => undefined,
  beneficial: () => undefined,
  criminalAction: () => undefined,
  entered: () => undefined,
  left: () => undefined,
  playerDied: () => undefined,
  pardon: () => false,
  murdererPenalty: () => false,
  corpseNotoriety: () => Noto.innocent,
  lootingIsCrime: () => false,
};

/** The town a spot is in, if any: towns are data, on each map, and whether one is guarded is said there. */
export function regionAt(
  world: World,
  at: { map: number; x: number; y: number },
): Region | undefined {
  return placeAt(world, at, 'town');
}

/** Whether the world has a region in its era: asked each time, since the era may change while the world runs. */
export function regionOpen(world: World, region: Region): boolean {
  return inEra(region, world.era);
}

/** Whether a region on the spot's map covers it: its height too, where the region has heights and the spot says one. */
export function regionCovers(
  region: Region,
  at: { map: number; x: number; y: number; z?: number | undefined },
): boolean {
  if ((region.map ?? 0) !== at.map) return false;
  if (at.z !== undefined && region.z) {
    if (region.z.min !== undefined && at.z < region.z.min) return false;
    if (region.z.max !== undefined && at.z >= region.z.max) return false;
  }
  return region.rects.some(
    ([x, y, w, h]) => at.x >= x && at.y >= y && at.x < x + w && at.y < y + h,
  );
}

/** The town, dungeon or place with no housing a spot is in, if it is in one of that kind that the world's era has. Never an area. */
export function placeAt(
  world: World,
  at: { map: number; x: number; y: number },
  kind: 'town' | 'dungeon' | 'no housing',
): Region | undefined {
  return world.content.regions.find(
    (region) =>
      (region.kind ?? 'town') === kind &&
      regionOpen(world, region) &&
      regionCovers(region, { map: at.map, x: at.x, y: at.y }),
  );
}

/** The areas a spot is in (a dungeon's icy river, a quest's forest) that the world's era has, in the content's order. */
export function areasAt(
  world: World,
  at: { map: number; x: number; y: number; z?: number | undefined },
): Region[] {
  return world.content.regions.filter(
    (region) => region.kind === 'area' && regionOpen(world, region) && regionCovers(region, at),
  );
}
