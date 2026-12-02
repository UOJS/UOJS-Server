import { corpseDress, worldItem } from '../network/outgoing/items.ts';
import { seesItem, type ItemRecord } from './item.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';
import { sendRevisions } from './tooltips.ts';

/** Bodies clients draw clothes on: a man's and a woman's of each race. */
const HUMAN_BODIES: readonly number[] = [400, 401, 605, 606, 666, 667];

/**
 * Shows a client an item lying on the ground. For most items that is one
 * packet. A player's corpse also says which way it lies and, while it is
 * still flesh, what it is wearing: the clothes come as the corpse's contents
 * and then as a list of which of them go on which part of the body, in that
 * order, because the client takes each thing's look from the first.
 */
export function showGroundItem(world: World, to: Mobile, item: ItemRecord): void {
  const client = to.client;
  if (!client) return;
  // A hidden thing (a faction's trap) is seen by staff alone, until it is revealed.
  if (item.data?.props?.['hidden'] === true && to.accessLevel === 0) return;
  // One a script keeps for some (a quest's own find) is seen by them alone, and by staff.
  if (!seesItem(to, item)) return;
  const record = world.corpses.get(item.serial);
  client.send(worldItem(item, client.version, record && !record.bones ? record.direction : 0));
  sendRevisions(world, to, [item.serial]);
  if (!record || record.bones || !HUMAN_BODIES.includes(item.amount)) return;

  const pieces = record.worn.flatMap(({ serial, layer }) => {
    const worn = world.items.get(serial);
    // Only what is still in the corpse: a looted shirt is no longer on the body.
    return worn && worn.place.kind === 'container' && worn.place.parent === item.serial
      ? [{ serial, itemId: worn.itemId, hue: worn.hue, layer }]
      : [];
  });
  for (const packet of corpseDress(item.serial, [...pieces, ...record.hair], client.version))
    client.send(packet);
}
