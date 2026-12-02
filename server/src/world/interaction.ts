import {
  CursorKind,
  CursorMood,
  closeGumpPacket,
  multiCursor,
  targetCursor,
} from '../network/outgoing/effects.ts';
import { gumpPacket } from '../network/outgoing/gumps.ts';
import { huePicker, unicodePrompt } from '../network/outgoing/text.ts';
import type { Mobile } from './mobile.ts';

/**
 * The two ways the server asks a player something and waits for the answer:
 * a targeting cursor ("pick something") and a gump ("here is a window").
 *
 * Both are kept on the mobile with an id the client must echo back, so an
 * answer is only accepted for a question that was actually asked, once.
 * Neither blocks anything; the answer arrives later as a packet and runs the
 * callback then, or never if the player ignores it.
 */

export interface TargetAnswer {
  /** Serial of the object picked, or 0 when a spot on the ground was picked. */
  serial: number;
  x: number;
  y: number;
  z: number;
  /**
   * Where the client says: the graphic of what was picked when it is no
   * object with a serial, which tells one of the map's own statics (its
   * graphic) from bare ground (0). Not said by whoever answers without it.
   */
  graphic?: number;
}

export interface TargetRequest {
  id: number;
  onTarget(answer: TargetAnswer): void;
  onCancel?(): void;
}

let nextTargetId = 1;
let nextGumpSerial = 1;

/** Asks a player to pick a target. A new request replaces one not yet answered, which counts as cancelled. */
export function askTarget(
  mobile: Mobile,
  options: { location?: boolean; mood?: 'neutral' | 'harmful' | 'helpful' },
  onTarget: (answer: TargetAnswer) => void,
  onCancel?: () => void,
): void {
  mobile.targetRequest?.onCancel?.();
  const id = nextTargetId++;
  mobile.targetRequest = { id, onTarget, ...(onCancel ? { onCancel } : {}) };
  mobile.client?.send(
    targetCursor(
      options.location ? CursorKind.location : CursorKind.object,
      id,
      CursorMood[options.mood ?? 'neutral'],
    ),
  );
}

/** Asks for a spot with a house's outline on the cursor (packet 0x99); the answer comes back as any cursor's does. */
export function askPlacement(
  mobile: Mobile,
  multi: number,
  offset: { x: number; y: number; z: number },
  onTarget: (answer: TargetAnswer) => void,
  onCancel?: () => void,
): void {
  mobile.targetRequest?.onCancel?.();
  const id = nextTargetId++;
  mobile.targetRequest = { id, onTarget, ...(onCancel ? { onCancel } : {}) };
  mobile.client?.send(multiCursor(id, multi, offset, mobile.client.version));
}

/** Handles the client's reply to a targeting cursor. Replies to anything but the current request are ignored. */
export function answerTarget(
  mobile: Mobile,
  id: number,
  cancelled: boolean,
  answer: TargetAnswer,
): void {
  const request = mobile.targetRequest;
  if (!request || request.id !== id) return;
  mobile.targetRequest = undefined;
  if (cancelled) request.onCancel?.();
  else request.onTarget(answer);
}

export interface GumpAnswer {
  /** The button pressed; 0 means the window was closed. */
  button: number;
  switches: number[];
  text: Map<number, string>;
}

export interface OpenGump {
  typeId: number;
  onAnswer(answer: GumpAnswer): void;
}

/** A small builder for gump layouts, so callers do not hand-assemble the client's command strings. */
export class GumpLayout {
  private readonly commands: string[] = [];
  readonly lines: string[] = [];

  private add(...parts: (string | number)[]): this {
    this.commands.push(`{ ${parts.join(' ')} }`);
    return this;
  }

  background(x: number, y: number, width: number, height: number, graphic = 5054): this {
    return this.add('resizepic', x, y, graphic, width, height);
  }

  text(x: number, y: number, text: string, hue = 0): this {
    this.lines.push(text);
    return this.add('text', x, y, hue, this.lines.length - 1);
  }

  /** A line of words cut off where it runs past a box: the client draws none of it past the box's edge. */
  croppedText(x: number, y: number, width: number, height: number, text: string, hue = 0): this {
    this.lines.push(text);
    return this.add('croppedtext', x, y, width, height, hue, this.lines.length - 1);
  }

  /** Wrapped text in a box, on a backing if `back`. */
  paragraph(x: number, y: number, width: number, height: number, text: string, back = false): this {
    this.lines.push(text);
    return this.add('htmlgump', x, y, width, height, this.lines.length - 1, back ? 1 : 0, 0);
  }

  /**
   * A box to type a line into, what is typed drawn in a hue. What was typed
   * comes back with the answer under `id`. With `limit`, the client takes no
   * more than so many letters (`textentrylimited`).
   */
  entry(
    x: number,
    y: number,
    width: number,
    height: number,
    id: number,
    initial = '',
    hue = 0,
    limit?: number,
  ): this {
    this.lines.push(initial);
    return limit === undefined
      ? this.add('textentry', x, y, width, height, hue, id, this.lines.length - 1)
      : this.add('textentrylimited', x, y, width, height, hue, id, this.lines.length - 1, limit);
  }

  /** A box to tick, in pictures off and on. The ticked ones come back with the answer by `id`. */
  check(x: number, y: number, id: number, on = false, off = 210, ticked = 211): this {
    return this.add('checkbox', x, y, off, ticked, on ? 1 : 0, id);
  }

  /** The picture of an item. */
  item(x: number, y: number, graphic: number, hue = 0): this {
    return hue ? this.add('tilepichue', x, y, graphic, hue) : this.add('tilepic', x, y, graphic);
  }

  /** One of the client's own pictures for windows (its "gump art"), by number. */
  picture(x: number, y: number, art: number, hue = 0): this {
    return hue ? this.add('gumppic', x, y, art, `hue=${hue}`) : this.add('gumppic', x, y, art);
  }

  /** Wrapped text in a box, with a scrollbar if there is more than fits. */
  scroll(x: number, y: number, width: number, height: number, text: string): this {
    this.lines.push(text);
    return this.add('htmlgump', x, y, width, height, this.lines.length - 1, 1, 1);
  }

  /** Words of the client's own, by their number in its table, wrapped in a box: in a colour (15-bit, as ServUO's gumps give it) or the client's own, on a backing, with a scrollbar if they run past it. With `args`, what fills its blanks (separated by tabs). */
  localized(
    x: number,
    y: number,
    width: number,
    height: number,
    cliloc: number,
    options: { color?: number; back?: boolean; scroll?: boolean; args?: string } = {},
  ): this {
    const back = options.back ? 1 : 0;
    const scroll = options.scroll ? 1 : 0;
    if (options.args !== undefined)
      return this.add(
        'xmfhtmltok',
        x,
        y,
        width,
        height,
        back,
        scroll,
        options.color ?? 0,
        cliloc,
        `@${options.args}@`,
      );
    if (options.color !== undefined)
      return this.add('xmfhtmlgumpcolor', x, y, width, height, cliloc, back, scroll, options.color);
    return this.add('xmfhtmlgump', x, y, width, height, cliloc, back, scroll);
  }

  /** A round button of a group, only one of which may be on: the one on comes back with the answer by `id`. */
  radio(x: number, y: number, id: number, on = false, off = 208, pressed = 209): this {
    return this.add('radio', x, y, off, pressed, on ? 1 : 0, id);
  }

  /** Starts a new group of round buttons: one of each group may be on. */
  group(number: number): this {
    return this.add('group', number);
  }

  /** One of the client's pictures for windows, repeated to fill a box. */
  tiled(x: number, y: number, width: number, height: number, art: number): this {
    return this.add('gumppictiled', x, y, width, height, art);
  }

  /** A see-through patch: what lies under it shows dimly through. */
  alpha(x: number, y: number, width: number, height: number): this {
    return this.add('checkertrans', x, y, width, height);
  }

  /** The window may not be closed with a right-click: only by its buttons. */
  noClose(): this {
    return this.add('noclose');
  }

  /** Everything after this is on the numbered page; what comes before any page is on them all. */
  page(number: number): this {
    return this.add('page', number);
  }

  /** A button that turns to another page without closing the window. */
  turn(x: number, y: number, page: number, normal = 4005, pressed = 4007): this {
    return this.add('button', x, y, normal, pressed, 0, page, 0);
  }

  /** Words of the client's own, by number, shown when the pointer rests on what was laid out just before. */
  tooltip(cliloc: number): this {
    return this.add('tooltip', cliloc);
  }

  /** The properties of an item, by its serial, shown when the pointer rests on what was laid out just before. */
  itemProperty(serial: number): this {
    return this.add('itemproperty', serial);
  }

  /** A button that closes the window and reports `id`. */
  button(x: number, y: number, id: number, normal = 4005, pressed = 4007): this {
    return this.add('button', x, y, normal, pressed, 1, 0, id);
  }

  toString(): string {
    return this.commands.join('');
  }
}

/**
 * Shows a gump to a player and runs `onAnswer` when they press a button or
 * close it. It goes compressed (0xDD) to a client that reads that, plain
 * (0xB0) to an older one; one too big for the client's packet throws
 * WindowTooLarge, and then nothing is shown and the window open stays.
 */
export function showGump(
  mobile: Mobile,
  typeId: number,
  layout: GumpLayout,
  onAnswer: (answer: GumpAnswer) => void,
  at: { x: number; y: number } = { x: 120, y: 120 },
): number | undefined {
  if (!mobile.client) return undefined;
  const serial = nextGumpSerial;
  const packet = gumpPacket(
    mobile.client.version,
    serial,
    typeId,
    at.x,
    at.y,
    layout.toString(),
    layout.lines,
  );
  nextGumpSerial++;
  // One window of a kind at a time: a new one replaces the old. The client is told to close the old first, by its
  // kind: ClassicUO puts a window in place of another only where both its serial and its kind are the same, and
  // each window here has a serial of its own, so without this a window drawn again (one that counts down, a run's
  // status) is left behind on the screen once for every drawing. Closed so, the client keeps where the player had
  // moved it, and the new one opens there.
  let replaced = false;
  for (const [open, shown] of mobile.gumps)
    if (shown.typeId === typeId) {
      mobile.gumps.delete(open);
      replaced = true;
    }
  if (replaced) mobile.client.send(closeGumpPacket(typeId));
  mobile.gumps.set(serial, { typeId, onAnswer });
  mobile.client.send(packet);
  return serial;
}

/** Takes a window away from a player's screen unanswered, if it is still open. Whoever showed it is not told. */
export function closeGump(mobile: Mobile, serial: number): void {
  const open = mobile.gumps.get(serial);
  if (!open) return;
  mobile.gumps.delete(serial);
  // The client closes its windows of a kind by the kind's number; there is only ever one of a kind open.
  mobile.client?.send(closeGumpPacket(open.typeId));
}

/**
 * A line the player is asked to type into their own speech bar: the client's
 * prompt (packet 0xC2, as ServUO's Prompt sends it). What they type comes
 * back as 0xC2, or 0x9A from a client that answers in single bytes; Escape
 * answers with nothing. Kept on the mobile with the id the client echoes.
 */
export interface PromptRequest {
  id: number;
  onText(text: string): void;
  onCancel?(): void;
}

let nextPromptId = 1;

/** Asks a player for a line of text in their speech bar. A new prompt takes the place of one not yet answered, which counts as cancelled. */
export function askPrompt(
  mobile: Mobile,
  onText: (text: string) => void,
  onCancel?: () => void,
): void {
  const old = mobile.promptRequest;
  const id = nextPromptId++;
  mobile.promptRequest = { id, onText, ...(onCancel ? { onCancel } : {}) };
  old?.onCancel?.();
  mobile.client?.send(unicodePrompt(mobile.serial, id));
}

/**
 * Handles the client's reply to a prompt: the serial and id it was asked
 * with, whether it was answered (false for Escape) and the text. A reply to
 * anything but the prompt now open is ignored, as is one longer than the 128
 * characters ServUO allows.
 */
export function answerPrompt(
  mobile: Mobile,
  serial: number,
  id: number,
  answered: boolean,
  text: string,
): void {
  const request = mobile.promptRequest;
  if (!request || request.id !== id || serial !== mobile.serial || text.length > 128) return;
  mobile.promptRequest = undefined;
  if (answered) request.onText(text);
  else request.onCancel?.();
}

/** A colour the player is asked to pick from the client's hue picker (packet 0x95), for something of a graphic. */
export interface HueRequest {
  id: number;
  onHue(hue: number): void;
}

let nextHueId = 1;

/** Opens the client's hue picker, showing an item of a graphic. A new one takes the place of one not yet answered, which is told nothing. */
export function askHue(mobile: Mobile, graphic: number, onHue: (hue: number) => void): void {
  const id = nextHueId++;
  mobile.hueRequest = { id, onHue };
  mobile.client?.send(huePicker(id, graphic));
}

/**
 * Handles the client's choice of a colour. ServUO keeps the hue to its low
 * fourteen bits and within the range of dyes (Utility.ClipDyedHue: 2 to
 * 1001); so is it here.
 */
export function answerHue(mobile: Mobile, id: number, hue: number): void {
  const request = mobile.hueRequest;
  if (!request || request.id !== id) return;
  mobile.hueRequest = undefined;
  const clipped = hue & 0x3fff;
  request.onHue(Math.min(1001, Math.max(2, clipped)));
}

/** Handles the client's reply to a gump. A reply for a window that is not open is ignored. */
export function answerGump(
  mobile: Mobile,
  serial: number,
  typeId: number,
  answer: GumpAnswer,
): void {
  const open = mobile.gumps.get(serial);
  if (!open || open.typeId !== typeId) return;
  mobile.gumps.delete(serial);
  open.onAnswer(answer);
}
