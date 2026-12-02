import type { PacketReader } from '@uojs/protocol';
import { drop, equip, lift, canReach } from '../../world/inventory.ts';
import { sendRevisions } from '../../world/tooltips.ts';
import { isDoor } from '../../world/doors.ts';
import type { CorpseRecord } from '../../../scripts/game/engines/corpses.ts';
import { ITEM_SERIAL_BASE, seesItem, type ItemPlace, type ItemRecord } from '../../world/item.ts';
import { canSee, disrupt, reveal } from '../../world/hiding.ts';
import { notorietyHue } from '../../world/law.ts';
import { systemMessage } from '../outgoing/world.ts';
import { containerGump } from '../../world/item-traits.ts';
import { sendStatus } from '../../world/status.ts';
import type { Mobile } from '../../world/mobile.ts';
import type { World } from '../../world/world.ts';
import { ProtocolChange, supports } from '@uojs/protocol';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import * as out from '../outgoing/items.ts';

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/** The player's corpse an item was taken from, if it came out of one, however deep inside. */
function corpseHolding(conn: Connection, origin: ItemPlace | undefined): CorpseRecord | undefined {
  const { world } = conn.ctx;
  let place = origin;
  for (let depth = 0; place?.kind === 'container' && depth < 64; depth++) {
    const corpse = world.corpses.get(place.parent);
    if (corpse) return corpse;
    place = world.items.get(place.parent)?.place;
  }
  return undefined;
}

function inSight(world: World, a: Mobile, b: Mobile): boolean {
  return world.inViewOf(a, b.map, b.x, b.y);
}

/**
 * Whether an item is where a player's client could show it: lying within
 * their sight on their map (or in something that does), or on someone they
 * can see, in their pack or on their cursor: themselves among them. Staff
 * are shown anything.
 */
function itemInSight(world: World, mobile: Mobile, item: ItemRecord): boolean {
  if (mobile.accessLevel > 0) return true;
  if (!seesItem(mobile, item)) return false;
  const root = world.items.rootOf(item);
  if (root?.kind === 'world') return world.inViewOf(mobile, root.map, root.x, root.y);
  if (root?.kind !== 'mobile') return false;
  if (root.serial === mobile.serial) return true;
  const holder = world.mobiles.get(root.serial);
  return holder !== undefined && inSight(world, mobile, holder) && canSee(mobile, holder, world);
}

/** 0x06: use something. For now: open a paperdoll or a container. */
function doubleClick(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const { world } = conn.ctx;
  // The top bit is set when the client asks for its own paperdoll by shortcut.
  const raw = reader.u32();
  const serial = raw & 0x7fffffff;
  const shortcut = (raw & 0x80000000) !== 0;
  disrupt(world, mobile);

  if (serial < ITEM_SERIAL_BASE) {
    const target = world.mobiles.get(serial);
    // A system may make something of it first: riding a pet, getting down, a pack animal's pack.
    if (
      target &&
      !shortcut &&
      canSee(mobile, target, conn.ctx.world) &&
      conn.ctx.scripts.usedBeing(mobile, target)
    )
      return;
    // Only people have a paperdoll; double-clicking an animal does nothing yet.
    // A creature whose script has something to say about being used says it; otherwise people show their paperdoll.
    if (
      target?.npc &&
      canSee(mobile, target, conn.ctx.world) &&
      conn.ctx.scripts.usedCreature(mobile, target)
    )
      return;
    if (
      target &&
      target.body >= 400 &&
      inSight(conn.ctx.world, mobile, target) &&
      canSee(mobile, target, conn.ctx.world)
    ) {
      // What the paperdoll calls them is the fame system's to say, where there is one.
      const fame = world.services.get('fame') as
        { title?(who: unknown, beholder: unknown): string } | undefined;
      const title = fame?.title?.(conn.ctx.scripts.being(target), conn.ctx.scripts.being(mobile));
      conn.send(out.paperdoll(target, target === mobile, title));
    }
    return;
  }

  const item = world.items.get(serial);
  const forbidden =
    item && !mobile.dead && canReach(world, mobile, item)
      ? world.forbidden?.('use', mobile, item)
      : undefined;
  if (forbidden !== undefined) return out.tellRefusal(conn, forbidden);
  // Using what lies within reach is handling it, for the scripts that keep account: a corpse remembers who disturbed it.
  if (item && !mobile.dead && canReach(world, mobile, item))
    world.itemHandled?.(
      mobile,
      item,
      'use',
      item.place.kind === 'container' ? world.items.get(item.place.parent) : undefined,
    );
  // Anything whose kind says what using it does: doors, spellbooks, scrolls, moongates and bandages are, and so is whatever a shard adds.
  if (item && conn.ctx.scripts.use(mobile, item)) return;
  // Another's pack, beside them: a peek, which the shard's scripts decide (Snooping).
  if (item && world.traits(item.itemId).container && !canReach(world, mobile, item)) {
    const root = world.items.rootOf(item);
    if (root?.kind === 'mobile' && root.serial !== mobile.serial) world.snoop?.(mobile, item);
    return;
  }
  if (!item || !world.traits(item.itemId).container || !canReach(world, mobile, item)) return;
  // Their own corpse may give its owner their belongings back at once, where the era has it (corpses.ts).
  const corpse = world.corpses.get(item.serial);
  const corpses = world.services.get('corpses') as
    { selfLoot?(owner: unknown, corpse: unknown): boolean } | undefined;
  if (
    corpse &&
    corpse.owner === mobile.serial &&
    !mobile.dead &&
    corpses?.selfLoot?.(conn.ctx.scripts.being(mobile), conn.ctx.scripts.thing(item))
  )
    return;
  // Looking is allowed; they are told what taking would mean.
  if (corpse && conn.ctx.world.law.lootingIsCrime(mobile, corpse))
    conn.send(systemMessage('Looting this corpse will be a criminal act!'));
  conn.send(out.containerOpen(item.serial, containerGump(item.itemId), conn.version));
  // What is kept for others in it (a creature's corpse's shares, corpses.ts) is not shown.
  const seen = world.items.childrenOf(item.serial).filter((child) => seesItem(mobile, child));
  conn.send(out.containerContents(seen, conn.version));
  sendRevisions(
    world,
    player(conn),
    seen.map((child) => child.serial),
  );
}

/** 0x09: look at something; the reply is its name shown over it. */
function singleClick(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const { world } = conn.ctx;
  const serial = reader.u32();

  if (serial < ITEM_SERIAL_BASE) {
    const target = world.mobiles.get(serial);
    if (
      !target ||
      !inSight(conn.ctx.world, mobile, target) ||
      !canSee(mobile, target, conn.ctx.world)
    )
      return;
    const hue = notorietyHue(world.law.notoriety(mobile, target));
    // What the shard's systems add: a guild's abbreviation above, "(Young)" after.
    const parts = world.nameParts?.(target, mobile);
    for (const line of parts?.above.split('\n').filter(Boolean) ?? []) {
      conn.send(
        out.unicodeMessage({
          serial,
          graphic: target.body,
          type: out.MessageType.label,
          hue,
          font: 3,
          language: 'ENU',
          name: target.name,
          text: line,
        }),
      );
    }
    const text = [parts?.before, target.name, parts?.after].filter(Boolean).join(' ');
    conn.send(
      out.unicodeMessage({
        serial,
        graphic: target.body,
        type: out.MessageType.label,
        hue,
        font: 3,
        language: 'ENU',
        name: target.name,
        text,
      }),
    );
    return;
  }

  const item = world.items.get(serial);
  // Only what is before them is looked at: a name asked for by number would tell what lies in another's bank, or far away.
  if (!item || !itemInSight(world, mobile, item)) return;
  // What a system says of it first: a player vendor's price and the seller's description.
  for (const line of conn.ctx.scripts.labels(item)) {
    if (typeof line === 'string')
      conn.send(
        out.unicodeMessage({
          serial,
          graphic: item.itemId,
          type: out.MessageType.label,
          hue: 0x3b2,
          font: 3,
          language: 'ENU',
          name: '',
          text: line,
        }),
      );
    else conn.send(out.clilocMessage(line.cliloc, 0x3b2, serial, line.args ?? ''));
  }
  // Its kind may have its own way of saying what it is: a marked rune is known by where it leads.
  const called = conn.ctx.scripts.looks(item);
  if (typeof called === 'object')
    return conn.send(out.clilocMessage(called.cliloc, 0x3b2, serial, called.args ?? ''));
  if (called !== undefined) {
    conn.send(
      out.unicodeMessage({
        serial,
        graphic: item.itemId,
        type: out.MessageType.label,
        hue: 0x3b2,
        font: 3,
        language: 'ENU',
        name: '',
        text: called,
      }),
    );
    return;
  }
  // Something of a scripted kind, or with a name of its own, is called by that name and not by what its graphic is.
  if (item.data?.name) {
    const text = item.amount > 1 ? `${item.data.name} (${item.amount})` : item.data.name;
    conn.send(
      out.unicodeMessage({
        serial,
        graphic: item.itemId,
        type: out.MessageType.label,
        hue: 0x3b2,
        font: 3,
        language: 'ENU',
        name: '',
        text,
      }),
    );
    return;
  }
  const corpse = world.corpses.get(serial);
  if (corpse) {
    conn.send(
      out.unicodeMessage({
        serial,
        graphic: item.itemId,
        type: out.MessageType.label,
        hue: notorietyHue(conn.ctx.world.law.corpseNotoriety(mobile, corpse)),
        font: 3,
        language: 'ENU',
        name: '',
        text: `the remains of ${corpse.name}`,
      }),
    );
    return;
  }
  // A house's sign reads out the house's name.
  const house = conn.ctx.houses.houseOfFitting(serial);
  if (house && !isDoor(item.itemId)) {
    conn.send(
      out.unicodeMessage({
        serial,
        graphic: item.itemId,
        type: out.MessageType.label,
        hue: 0x3b2,
        font: 3,
        language: 'ENU',
        name: '',
        text: house.name,
      }),
    );
    return;
  }
  // Item names are in the client's own string table, numbered from the graphic.
  conn.send(
    out.clilocLabel(serial, item.itemId, (item.itemId < 0x4000 ? 1020000 : 1078872) + item.itemId),
  );
}

/** 0x07: pick an item up onto the cursor. */
function liftRequest(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const amount = reader.u16();
  disrupt(conn.ctx.world, mobile);
  // Under Trammel's rules, what would be a crime to take is not to be taken at all.
  const item = conn.ctx.world.items.get(serial);
  const from = item ? corpseHolding(conn, item.place) : undefined;
  if (
    from &&
    conn.ctx.world.map(mobile.map).trammelRules &&
    conn.ctx.world.law.lootingIsCrime(mobile, from)
  ) {
    conn.send(out.liftRejected(out.LiftReject.belongsToAnother));
    conn.send(out.clilocMessage(1010049)); // You may not loot this corpse.
    return;
  }
  const reason = lift(conn.ctx.world, mobile, serial, amount);
  if (reason !== undefined) conn.send(out.liftRejected(reason));
  else {
    // What it was taken from, for the scripts that keep account (a corpse remembers who disturbed it).
    const origin = mobile.holding?.origin;
    const lifted = mobile.holding?.item;
    if (lifted)
      conn.ctx.world.itemHandled?.(
        mobile,
        lifted,
        'lift',
        origin?.kind === 'container' ? conn.ctx.world.items.get(origin.parent) : undefined,
      );
    // What is carried or worn may have changed, and with it the gold and armour on the status bar.
    sendStatus(conn.ctx.world, mobile);
    // Taking from the corpse of someone who had done the taker no wrong is a crime.
    const corpse = corpseHolding(conn, mobile.holding?.origin);
    if (corpse && corpse.owner !== mobile.serial) reveal(conn.ctx.world, mobile);
    if (corpse && conn.ctx.world.law.lootingIsCrime(mobile, corpse))
      conn.ctx.world.law.criminalAction(mobile, true);
  }
}

/** 0x08: put the held item down. Clients from 6.0.1.7 add a grid slot byte, which is not used. */
function dropRequest(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const x = reader.u16();
  const y = reader.u16();
  const z = reader.i8();
  if (supports(conn.version, ProtocolChange.dropGridIndex)) reader.skip(1);
  drop(conn.ctx.world, mobile, serial, x, y, z, reader.u32());
  sendStatus(conn.ctx.world, mobile);
}

/** 0x13: wear the held item. */
function equipRequest(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const layer = reader.u8();
  equip(conn.ctx.world, mobile, serial, layer, reader.u32());
  sendStatus(conn.ctx.world, mobile);
}

export const itemHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x06, { states: ['ingame'], handle: doubleClick }],
  [0x09, { states: ['ingame'], handle: singleClick }],
  [0x07, { states: ['ingame'], handle: liftRequest }],
  [0x08, { states: ['ingame'], handle: dropRequest }],
  [0x13, { states: ['ingame'], handle: equipRequest }],
];
