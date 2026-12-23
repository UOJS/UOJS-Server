import { ProtocolChange, STAFF_SUBCOMMAND, supports, type PacketReader } from '@uojs/protocol';
import { answerGump, answerTarget } from '../../world/interaction.ts';
import { answerRequest } from '../../world/tooltips.ts';
import { SPELLBOOKS, booksOf, type School } from '../../world/spellbook.ts';
import { directionOffset, type Mobile } from '../../world/mobile.ts';
import { isDoor } from '../../world/doors.ts';
import { Layer, seesItem } from '../../world/item.ts';
import { canSee } from '../../world/hiding.ts';
import { atLeast, hasContextMenus } from '../../world/eras.ts';
import { isGargoyleBody, isPersonBody } from '../../world/body-types.ts';
import { ANIMATION_TYPES, animation, newAnimation } from '../outgoing/combat.ts';
import { clilocMessage } from '../outgoing/items.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import { setStatLock } from '../outgoing/world.ts';
import { DESIGN_COMMANDS, designCommand, designQuery } from './house-design.ts';
import { raceWindowReply } from './services.ts';

const MAX_GUMP_TEXT_LENGTH = 239;

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/** 0x6C: the client's answer to a targeting cursor. A cancelled cursor has no serial and x = 0xFFFF. */
function targetResponse(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  reader.skip(1);
  const id = reader.u32();
  reader.skip(1);
  const serial = reader.u32();
  const x = reader.u16();
  const y = reader.u16();
  reader.skip(1);
  const z = reader.i8();
  answerTarget(mobile, id, serial === 0 && x === 0xffff, { serial, x, y, z });
}

/** 0xBF: a family of small requests: casting a spell (0x1C), asking for a context menu (0x13), and choosing from one (0x15). (Using a bandage on someone in one go, 0x2C, is read by the bandaging script.) */
/** 0xD6: a client asking for the tooltips of so many things at once, each by serial. */
/**
 * 0xD7: a command the client sends wrapped up (its "encoded" commands). The
 * one the server takes is 0x19, a weapon's special move chosen or let go
 * (0, then the move's number; none is 0), from Age of Shadows on; it is the
 * "weapon-abilities" system's to act on. 0x32 is the paperdoll's quest
 * button, the "quests" system's; 0x28 its guild button (ClassicUO sends it
 * with a 0x0A after), the "guilds" system's, which answers it from Samurai
 * Empire on (ServUO's GuildGumpRequest). The house design tool's commands
 * are the "house-design" system's (house-design.ts). The rest are later
 * expansions'.
 */
function encodedCommand(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  reader.u32(); // whose it is said to be: always the sender's own
  const command = reader.u16();
  // 0x32: the quest button on the paperdoll; the "quests" system opens the quest log, or from Mondain's Legacy on the "ml-quests" system its own.
  if (command === 0x32) {
    type Button = { questButton?(who: unknown): void } | undefined;
    const quests =
      (conn.ctx.world.services.get('ml-quests') as Button) ??
      (conn.ctx.world.services.get('quests') as Button);
    return void quests?.questButton?.(conn.ctx.scripts.being(mobile));
  }
  // 0x28: the guild button on the paperdoll; the "guilds" system opens the guild's window, or one to found a guild.
  if (command === 0x28) {
    const guilds = conn.ctx.world.services.get('guilds') as
      { guildButton?(who: unknown): void } | undefined;
    return void guilds?.guildButton?.(conn.ctx.scripts.being(mobile));
  }
  // The design tool of a house built to its owner's design: the "house-design" system's (house-design.ts).
  if (DESIGN_COMMANDS.has(command)) return designCommand(conn, command, reader);
  if (command !== 0x19 || reader.remaining < 5 || reader.u8() !== 0) return;
  const index = reader.u32();
  const specials = conn.ctx.world.services.get('weapon-abilities') as
    { choose?(who: unknown, index: number): void } | undefined;
  specials?.choose?.(conn.ctx.scripts.being(mobile), index);
}

function tooltipRequest(conn: Connection, reader: PacketReader): void {
  const serials: number[] = [];
  while (reader.remaining >= 4 && serials.length < 32) serials.push(reader.u32());
  answerRequest(conn.ctx.world, player(conn), serials);
}

function extendedCommand(conn: Connection, reader: PacketReader): void {
  const kind = reader.u16();
  const mobile = player(conn);
  if (kind === 0x1c) {
    // A 1 says the serial of the spellbook it is cast from comes before the spell's number.
    if (reader.u16() === 1) reader.skip(4);
    conn.ctx.magic.cast(mobile, reader.u16());
  } else if (kind === 0x13) {
    // Not in an era before context menus, whatever a client sends.
    if (hasContextMenus(conn.ctx.world.era)) conn.ctx.trade.showMenu(mobile, reader.u32());
  } else if (kind === 0x09 || kind === 0x0a) {
    // The client's Disarm (0x09) and StunPunch (0x0A) macros, of the eras before Age of Shadows: the "wrestling-moves" system's to act on.
    const wrestling = conn.ctx.world.services.get('wrestling-moves') as
      { request?(who: unknown, move: 'stun' | 'disarm'): void } | undefined;
    wrestling?.request?.(conn.ctx.scripts.being(mobile), kind === 0x09 ? 'disarm' : 'stun');
  } else if (kind === 0x1e && reader.remaining >= 4) {
    // A client asking for the design of a house built to one.
    designQuery(conn, reader.u32());
  } else if (kind === 0x10) {
    // An older client asking for one thing's tooltip.
    answerRequest(conn.ctx.world, mobile, [reader.u32()]);
  } else if (kind === 0x15) {
    const serial = reader.u32();
    const index = reader.u16();
    if (hasContextMenus(conn.ctx.world.era)) conn.ctx.trade.chooseMenu(mobile, serial, index);
  } else if (kind === 0x1a && reader.remaining >= 2) {
    // A stat's lock changed in the status window: 0 strength, 1 dexterity, 2 intelligence; to rise, fall or be held.
    const [stat, lock] = [reader.u8(), reader.u8()];
    if (stat > 2 || lock > 2 || mobile.npc) return;
    setStatLock(mobile, stat, lock);
    conn.ctx.world.changes.character(mobile.serial);
  } else if (kind === 0x2a) {
    // The race window of Mondain's Legacy's heritage, answered (services.ts).
    raceWindowReply(conn, reader);
  } else if (kind === 0x33 && reader.remaining >= 7) {
    // High Seas' mouse steering, from one piloting a ship: a serial, the way to go (twice) and a speed (0 to stop, 1 slow, 2 fast).
    // The serial is the client's own; the ship steered is the one this connection's character pilots, whatever it says.
    reader.skip(4);
    const direction = reader.u8() & 7;
    reader.skip(1);
    const speed = reader.u8();
    const boats = conn.ctx.world.services.get('boats') as
      { steer?(who: unknown, direction: number, speed: number): void } | undefined;
    boats?.steer?.(conn.ctx.scripts.being(mobile), direction, Math.min(2, speed));
  } else if (kind === STAFF_SUBCOMMAND) {
    // A staff tool beside the client, asking for an admin function.
    conn.ctx.staff?.receive(conn, reader.bytes());
  }
}

/**
 * The book the client's "open spellbook" macro (0x12 type 0x43) asks for.
 * Written as a number in text, it is ServUO's numbering (its
 * OpenSpellbookRequest): 1 a mage's, 2 a necromancer's, 3 a paladin's, 4 a
 * ninja's, 5 a samurai's, 6 an arcanist's, 7 a mystic's. ClassicUO sends the
 * client's own book type as a bare byte instead: 0 a mage's, 1 a
 * necromancer's, 2 a paladin's, 4 Bushido, 5 Ninjitsu, 6 Spellweaving, 7
 * Mysticism (its SpellBookType). A
 * digit is text, anything below one a byte.
 */
const BOOK_BY_TEXT: Readonly<Record<number, School>> = {
  1: 'magery',
  2: 'necromancy',
  3: 'chivalry',
  4: 'ninjitsu',
  5: 'bushido',
  6: 'spellweaving',
  7: 'mysticism',
};
const BOOK_BY_BYTE: Readonly<Record<number, School>> = {
  0: 'magery',
  1: 'necromancy',
  2: 'chivalry',
  4: 'bushido',
  5: 'ninjitsu',
  6: 'spellweaving',
  7: 'mysticism',
};

/**
 * The client's virtue macros (0x12 type 0xF4), by the number it sends:
 * Honor, Sacrifice and Valor, each as the picture of it in the virtue window
 * (ServUO's VirtueMacroRequest, which asks as if that picture were chosen).
 */
const VIRTUE_MACROS: Readonly<Record<number, number>> = { 1: 107, 2: 110, 3: 112 };

/**
 * 0x12: requests that carry text. Type 0x56 is "cast spell" from a macro and
 * 0x27 "cast spell" from a book (its number, and the book's serial after it);
 * type 0x24 is "use skill" from every client; type 0x43 opens a spellbook of a
 * school (BOOK_BY_TEXT, BOOK_BY_BYTE); type 0xF4 invokes a virtue, as if
 * chosen in one's own virtue window (the virtues system's to answer, through
 * `world.virtueRequest`): 1 Honor, 2 Sacrifice, 3 Valor; any other is a
 * virtue not active yet.
 */
function textCommand(conn: Connection, reader: PacketReader): void {
  const type = reader.u8();
  const mobile = player(conn);
  if (type === 0x58) return openDoorMacro(conn, mobile);
  if (type === 0xc7) return emote(conn, mobile, reader.ascii(reader.remaining));
  if (type === 0x43 && reader.remaining > 0) {
    const raw = reader.bytes();
    const first = raw[0] ?? 0;
    const school =
      first < 0x30
        ? BOOK_BY_BYTE[first]
        : BOOK_BY_TEXT[Number.parseInt(raw.toString('latin1'), 10)];
    const graphic = SPELLBOOKS.find((one) => one.school === school)?.graphic;
    const book = booksOf(conn.ctx.world, mobile).find((one) => one.itemId === graphic);
    if (book)
      conn.ctx.scripts.engine.openSpellbook(
        conn.ctx.scripts.being(mobile),
        conn.ctx.scripts.thing(book),
      );
    return;
  }
  // Each carries a number as text; a skill's is followed by a space and a zero, a book's spell by the book's serial.
  const number = Number.parseInt(reader.ascii(reader.remaining), 10);
  if (!Number.isInteger(number)) return;
  if (type === 0x56 || type === 0x27) conn.ctx.magic.cast(mobile, number);
  else if (type === 0x24) conn.ctx.skills.use(mobile, number);
  else if (type === 0xf4)
    conn.ctx.world.virtueRequest?.(mobile, mobile.serial, VIRTUE_MACROS[number] ?? 0, []);
}

/**
 * The client's "Open Door" macro (0x12 type 0x58): the door on the tile they face, within their
 * height and in sight, is used as a double-click would ("Opening door...", 500024). The dead are
 * told "I am dead and cannot do that." (1019048).
 */
function openDoorMacro(conn: Connection, mobile: Mobile): void {
  const { world } = conn.ctx;
  const [dx, dy] = directionOffset(mobile.direction & 7);
  const [x, y] = [mobile.x + dx, mobile.y + dy];
  const door = world.items
    .at(mobile.map, x, y)
    .find(
      (item) =>
        item.place.kind === 'world' &&
        isDoor(item.itemId) &&
        item.place.z + (world.tileData?.itemHeight(item.itemId) ?? 20) > mobile.z &&
        mobile.z + 16 > item.place.z &&
        seesItem(mobile, item) &&
        world.sees(mobile, item),
    );
  if (!door) return;
  if (mobile.dead) return conn.send(clilocMessage(1019048, 0x3b2, mobile.serial));
  conn.send(clilocMessage(500024));
  conn.ctx.scripts.use(mobile, door);
}

/**
 * The client's bow and salute (0x12 type 0xC7, "bow" or "salute"): played by a living person or
 * gargoyle on foot. Before Stygian Abyss as the old movements 32 and 33; from it as the emote of
 * the newer clients (0 and 1), and as the old movements to a client too old for them.
 */
function emote(conn: Connection, mobile: Mobile, said: string): void {
  const { world } = conn.ctx;
  const which = said.replace(/\0+$/, '').trim().toLowerCase();
  const index = which === 'bow' ? 0 : which === 'salute' ? 1 : undefined;
  if (index === undefined || mobile.dead) return;
  if (world.items.equippedOn(mobile.serial, Layer.mount) !== undefined) return;
  if (!isPersonBody(world.bodyTypes, mobile.body) && !isGargoyleBody(mobile.body)) return;
  const sa = atLeast(world.era, 'sa');
  const old = animation(mobile.serial, 32 + index);
  const fresh = newAnimation(mobile.serial, ANIMATION_TYPES.emote, index);
  for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y)) {
    const client = viewer.client;
    if (!client || !canSee(viewer, mobile, world)) continue;
    client.send(sa && supports(client.version, ProtocolChange.worldItemSA) ? fresh : old);
  }
}

/** 0xB1: a button pressed on a gump, with the state of its switches and text boxes. */
function gumpResponse(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const typeId = reader.u32();
  const button = reader.u32();

  // A virtue's picture pressed in the client's virtue window is answered with whose, the window and
  // the picture, and nothing after (ClassicUO's VirtueGumpPic). Any longer reply is read in full.
  if (typeId === VIRTUE_GUMP && reader.remaining === 0)
    return void conn.ctx.world.virtueRequest?.(mobile, serial, button, []);

  // Counts are held to what the packet itself holds (four bytes a switch, at
  // least four a box), so a window as big as the compressed gump packet allows
  // can be answered and a false count cannot make the server reserve more.
  const switchCount = reader.u32();
  if (switchCount * 4 > reader.remaining)
    throw new ProtocolError('gump reply with too many switches');
  const switches = Array.from({ length: switchCount }, () => reader.u32());

  const textCount = reader.u32();
  if (textCount * 4 > reader.remaining)
    throw new ProtocolError('gump reply with too many text entries');
  const text = new Map<number, string>();
  for (let i = 0; i < textCount; i++) {
    const id = reader.u16();
    const length = reader.u16();
    if (length > MAX_GUMP_TEXT_LENGTH) throw new ProtocolError('gump reply with text too long');
    let value = '';
    for (let c = 0; c < length; c++) value += String.fromCharCode(reader.u16());
    text.set(id, value);
  }
  // The virtue window is the client's own: asked for from the paperdoll, answered by the virtues' script.
  if (typeId === VIRTUE_GUMP)
    return void conn.ctx.world.virtueRequest?.(mobile, serial, button, switches);
  answerGump(mobile, serial, typeId, { button, switches, text });
}

/** The client's number for its virtue window. */
const VIRTUE_GUMP = 461;

export const magicHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x6c, { states: ['ingame'], handle: targetResponse }],
  [
    0xbf,
    {
      states: ['login', 'charselect', 'ingame'],
      handle: (conn, reader) => (conn.mobile ? extendedCommand(conn, reader) : undefined),
    },
  ],
  [0xd6, { states: ['ingame'], handle: tooltipRequest }],
  [0xd7, { states: ['ingame'], handle: encodedCommand }],
  [0x12, { states: ['ingame'], handle: textCommand }],
  [0xb1, { states: ['ingame'], handle: gumpResponse }],
];
