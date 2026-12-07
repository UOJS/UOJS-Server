import { clientDataDir } from '../config.ts';
import type { ServerContext } from '../network/connection.ts';
import { clientArtOf } from '../world/client-art.ts';
import type { Mobile, PacketSink } from '../world/mobile.ts';
import { HttpError, type Read } from './admin-api.ts';

/**
 * Staff's own command buttons: a staff member's `[` commands run from the
 * panel as their character in the game, with what the game told them back;
 * the commands they may use, for a picker; and the buttons and places each
 * account keeps on the server, so they follow them from browser to tool.
 */

/** Where each account's buttons are kept, with what the scripts keep: `account:<name in small letters>`. */
const STORE = '~staff-prefs';
/** How long to listen after the last line the game sent, and at most, for a command's replies. */
const QUIET_MS = 250;
const MOST_MS = 1500;
/** Enough for [help, which lists every command staff may use: a line each. */
const MOST_LINES = 400;
export const MOST_BUTTONS = 40;

export interface StaffButton {
  label: string;
  kind: 'command' | 'place' | 'action';
  /** A command's words, as typed after "[". */
  text?: string;
  /** A place's spot. */
  place?: { map: number; x: number; y: number; z?: number };
  /** An action's path ("/api/...") and what is sent with it. */
  path?: string;
  body?: Record<string, unknown>;
  /** Asks before it runs. */
  confirm?: boolean;
}

export interface StaffPrefs {
  buttons: StaffButton[];
  /** The browser's saved places have been moved in: the panel no longer offers to. */
  placesMoved?: boolean;
}

// ---- what the game tells someone, listened to for a moment ----

type Listener = (line: string) => void;
const listening = new WeakMap<
  PacketSink,
  { listeners: Set<Listener>; send: PacketSink['send']; own: boolean }
>();

/**
 * Listens to the system messages a character's client is sent, as lines of words, until the
 * returned function is called. The client's own `send` is wrapped while anyone listens and put
 * back as it was after.
 */
function listen(
  client: PacketSink,
  words: (packet: Buffer) => string | undefined,
  heard: Listener,
): () => void {
  let held = listening.get(client);
  if (!held) {
    const own = Object.prototype.hasOwnProperty.call(client, 'send');
    const send = client.send;
    const made = { listeners: new Set<Listener>(), send, own };
    held = made;
    listening.set(client, made);
    (client as { send: PacketSink['send'] }).send = function (packet: Buffer) {
      send.call(this, packet);
      const line = words(packet);
      if (line !== undefined) for (const one of made.listeners) one(line);
    };
  }
  held.listeners.add(heard);
  const kept = held;
  return () => {
    kept.listeners.delete(heard);
    if (kept.listeners.size > 0 || listening.get(client) !== kept) return;
    listening.delete(client);
    if (kept.own) (client as { send: PacketSink['send'] }).send = kept.send;
    else delete (client as { send?: PacketSink['send'] }).send;
  };
}

const SYSTEM = 0xffffffff;

/** The client's own words filled in, as it fills them: "~1_NAME~" by the first of the tab-parted args. */
const filled = (words: string, args: string): string => {
  const parts = args.split('\t');
  return words.replace(/~(\d+)_[^~]*~/g, (_, n: string) => parts[Number(n) - 1] ?? '');
};

/** A system message's words, from the packets that carry one; undefined for any other packet. */
export function messageWords(
  packet: Buffer,
  cliloc: (id: number) => string | undefined,
): string | undefined {
  const id = packet[0];
  if (packet.length < 14 || packet.readUInt32BE(3) !== SYSTEM) return undefined;
  if (id === 0x1c && packet.length > 44)
    return packet.toString(
      'latin1',
      44,
      packet.indexOf(0, 44) < 0 ? packet.length : packet.indexOf(0, 44),
    );
  if (id === 0xae && packet.length > 48) {
    let text = '';
    for (let at = 48; at + 1 < packet.length; at += 2) {
      const code = packet.readUInt16BE(at);
      if (code === 0) break;
      text += String.fromCharCode(code);
    }
    return text;
  }
  if (id === 0xc1 && packet.length >= 48) {
    const number = packet.readUInt32BE(14);
    let args = '';
    for (let at = 48; at + 1 < packet.length; at += 2) {
      const code = packet.readUInt16LE(at);
      if (code === 0) break;
      args += String.fromCharCode(code);
    }
    const words = cliloc(number);
    return words === undefined
      ? `#${number}${args ? ` ${args.replaceAll('\t', ', ')}` : ''}`
      : filled(words, args);
  }
  if (id === 0xcc && packet.length >= 49) {
    const number = packet.readUInt32BE(14);
    const prepend = (packet[18]! & 1) === 1;
    const end = packet.indexOf(0, 49);
    const affix = packet.toString('latin1', 49, end < 0 ? packet.length : end);
    let args = '';
    for (let at = end + 1; end >= 0 && at + 1 < packet.length; at += 2) {
      const code = packet.readUInt16BE(at);
      if (code === 0) break;
      args += String.fromCharCode(code);
    }
    const words = cliloc(number) ?? `#${number}`;
    return prepend ? affix + filled(words, args) : filled(words, args) + affix;
  }
  return undefined;
}

/** The client's words by number, where the shard has its client folder; nothing where not. */
function clilocOf(ctx: ServerContext): (id: number) => string | undefined {
  return (id) => {
    try {
      const folder = clientDataDir(ctx.config, ctx.world.era).dir;
      return folder ? clientArtOf(folder).cliloc(id) : undefined;
    } catch {
      return undefined;
    }
  };
}

/**
 * Runs a "[" command as a character in the game, as if they had typed it, and answers with what
 * the game told them back: the lines sent at once, and those that follow within a moment (a
 * command may ask for a click, which is answered in the game, after this has answered).
 * Who may use which command is decided where every command is: by the character's rank.
 */
export async function runStaffCommand(
  ctx: ServerContext,
  mobile: Mobile,
  text: string,
): Promise<{ command: string; ran: boolean; replies: string[] }> {
  const typed = text
    .trim()
    .replace(/^\[+/, '')
    .replace(/[\u0000-\u001f\u007f]/g, '');
  if (typed === '') throw new HttpError(400, 'Say which command to run.');
  if (typed.length > 200) throw new HttpError(400, 'A command is at most 200 letters.');
  const command = `[${typed}`;
  const client = mobile.client;
  const replies: string[] = [];
  const cliloc = clilocOf(ctx);
  let last = Date.now();
  const stop = client
    ? listen(
        client,
        (packet) => messageWords(packet, cliloc),
        (line) => {
          if (replies.length < MOST_LINES) replies.push(line);
          last = Date.now();
        },
      )
    : () => undefined;
  try {
    const ran = ctx.scripts.command(mobile, command);
    const began = Date.now();
    // What a command says straight away is in already; a moment more catches what follows from timers.
    while (Date.now() - began < MOST_MS && Date.now() - last < QUIET_MS)
      await new Promise((resolve) => setTimeout(resolve, 50));
    return { command, ran, replies };
  } finally {
    stop();
  }
}

// ---- the commands someone may use ----

export function commandsRead(ctx: ServerContext): Read {
  return (admin, _query, staff) => {
    const may = staff?.may ?? ((permission: string) => ctx.roles.may(admin, permission));
    // The old tier each is, by default: player, gm or admin.
    const words = ['player', 'gm', 'admin'];
    return {
      commands: [
        { name: 'help', usage: 'help', help: 'lists the commands you can use', level: 'player' },
        ...ctx.scripts
          .commandsFor(may)
          .map((one) => ({
            name: one.name,
            usage: one.usage,
            help: one.help,
            level: words[one.level] ?? 'admin',
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      ],
    };
  };
}

// ---- each account's buttons ----

const keyOf = (account: string): string => `account:${account.toLowerCase()}`;

export function prefsOf(ctx: ServerContext, account: string): StaffPrefs {
  const kept = ctx.world.scriptData.get(STORE)?.get(keyOf(account)) as StaffPrefs | undefined;
  return kept && Array.isArray(kept.buttons) ? kept : { buttons: [] };
}

/** A button as sent, checked; a reason when it will not do. */
function buttonOf(value: unknown, i: number): StaffButton | string {
  const b = (value ?? {}) as Record<string, unknown>;
  const which = `Button ${i + 1}`;
  const label = typeof b['label'] === 'string' ? b['label'].trim() : '';
  if (label === '' || label.length > 30) return `${which} needs a label of 1 to 30 letters.`;
  const confirm = b['confirm'] === true ? { confirm: true } : {};
  if (b['kind'] === 'command') {
    const text = typeof b['text'] === 'string' ? b['text'].trim().replace(/^\[+/, '') : '';
    if (text === '' || text.length > 200) return `${which} needs a command of 1 to 200 letters.`;
    return { label, kind: 'command', text, ...confirm };
  }
  if (b['kind'] === 'place') {
    const p = (b['place'] ?? {}) as Record<string, unknown>;
    const int = (key: string, least: number, most: number) =>
      Number.isInteger(p[key]) && (p[key] as number) >= least && (p[key] as number) <= most;
    if (
      !int('map', 0, 255) ||
      !int('x', 0, 0xffff) ||
      !int('y', 0, 0xffff) ||
      (p['z'] !== undefined && !int('z', -128, 127))
    )
      return `${which} needs a place: whole numbers map, x, y and, if said, z.`;
    return {
      label,
      kind: 'place',
      place: {
        map: p['map'] as number,
        x: p['x'] as number,
        y: p['y'] as number,
        ...(p['z'] === undefined ? {} : { z: p['z'] as number }),
      },
      ...confirm,
    };
  }
  if (b['kind'] === 'action') {
    const path = typeof b['path'] === 'string' ? b['path'].trim() : '';
    if (!/^\/api\/[a-z0-9/_-]+$/.test(path))
      return `${which} needs the path of an action, such as /api/save.`;
    const body = b['body'] ?? {};
    if (
      typeof body !== 'object' ||
      body === null ||
      Array.isArray(body) ||
      JSON.stringify(body).length > 4000
    )
      return `${which}'s body is to be an object of at most 4000 letters as JSON.`;
    return { label, kind: 'action', path, body: body as Record<string, unknown>, ...confirm };
  }
  return `${which} is a command, a place or an action ("kind").`;
}

/** Keeps an account's buttons, in place of what it had: every one checked first. */
export function savePrefs(
  ctx: ServerContext,
  account: string,
  body: Record<string, unknown>,
): StaffPrefs {
  const buttons = body['buttons'];
  if (!Array.isArray(buttons)) throw new HttpError(400, 'Send your `buttons`, a list.');
  if (buttons.length > MOST_BUTTONS)
    throw new HttpError(400, `You may keep at most ${MOST_BUTTONS} buttons.`);
  const checked: StaffButton[] = [];
  for (const [i, one] of buttons.entries()) {
    const button = buttonOf(one, i);
    if (typeof button === 'string') throw new HttpError(422, button);
    checked.push(button);
  }
  const was = prefsOf(ctx, account);
  const prefs: StaffPrefs = {
    buttons: checked,
    ...(body['placesMoved'] === true || was.placesMoved ? { placesMoved: true } : {}),
  };
  ctx.world.setScriptData(STORE, keyOf(account), prefs);
  return prefs;
}
