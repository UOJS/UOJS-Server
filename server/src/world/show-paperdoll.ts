import { paperdoll } from '../network/outgoing/items.ts';
import { dresses } from './inventory.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * Someone's paperdoll as a player is shown it. What it calls them is the fame system's to say, where
 * there is one. Things may be dragged off it where it is their own, or a creature's they may dress:
 * the client lets nobody lift from a paperdoll it was not told so of.
 */
export function paperdollFor(world: World, viewer: Mobile, of: Mobile): Buffer {
  const fame = world.services.get('fame') as
    { title?(who: unknown, beholder: unknown): string } | undefined;
  const title = fame?.title?.(world.handleOf?.(of), world.handleOf?.(viewer));
  return paperdoll(of, of === viewer || dresses(world, viewer, of), title);
}
