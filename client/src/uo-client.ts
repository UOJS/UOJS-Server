import {
  PacketReader,
  ProtocolChange,
  clientVersion,
  readGumpBody,
  realClock,
  supports,
  type ClientVersion,
  type Clock,
  STAFF_SUBCOMMAND,
  StaffAssembler,
  staffFrames,
} from '@uojs/protocol';
import * as out from './outgoing.ts';
import { PacketStream } from './packet-stream.ts';
import { WALK_DELAY_MS, Walker, type StepOutcome } from './walker.ts';

export interface UoClientOptions {
  host?: string;
  port?: number;
  /**
   * The address of this machine to connect from (a loopback one such as 127.0.0.77), so the server
   * sees the client at an address of its own: for trying what the server does by address.
   */
  localAddress?: string;
  /** Version reported to the server, which decides packet formats. */
  version?: ClientVersion;
  /** How long to wait for the server before a call fails. */
  timeoutMs?: number;
  clock?: Clock;
  /**
   * Sends a ping this often while in the world, as a real client does, so a long wait (a fight left to run)
   * is not taken for a dead connection: the server drops a client that has sent nothing for 5 minutes.
   */
  keepAliveMs?: number;
}

export interface Shard {
  index: number;
  name: string;
}

export interface StartCity {
  index: number;
  city: string;
  building: string;
  /** Where the city is, as a client of the new character list (7.0.13.0 on) is told it. */
  at?: { map: number; x: number; y: number; z: number };
}

/** A mobile as the server has described it to us. */
export interface MobileView {
  serial: number;
  body: number;
  x: number;
  y: number;
  z: number;
  /** Facing 0-7, with 0x80 set while running. */
  direction: number;
  hue: number;
  flags: number;
  notoriety: number;
}

export interface PlayerView {
  serial: number;
  body: number;
  hue: number;
  flags: number;
  name: string | undefined;
  hits: number | undefined;
  hitsMax: number | undefined;
  stam: number | undefined;
  mana: number | undefined;
  map: number;
  mapWidth: number;
  mapHeight: number;
}

/** An item as the server has described it to us. */
export interface ItemView {
  serial: number;
  itemId: number;
  hue: number;
  amount: number;
  where:
    | { kind: 'world'; x: number; y: number; z: number }
    | { kind: 'container'; parent: number; x: number; y: number }
    | { kind: 'equipped'; parent: number; layer: number };
}

/** An answer on the staff channel: what was asked for, or why not. */
export type StaffAnswer =
  { ok: true; data: Record<string, unknown> } | { ok: false; status: number; message: string };

/** One entry of a context menu: its position, its text as a string-table number, and whether it can be chosen. */
export interface MenuEntry {
  index: number;
  cliloc: number;
  enabled: boolean;
}

/** One line of a shop window. `name` is as sent: usually a number in the client's string table. */
export interface ShopLine {
  serial: number;
  itemId: number;
  amount: number;
  price: number;
  name: string;
}

/** Something said within earshot. */
export interface Heard {
  serial: number;
  name: string;
  type: number;
  text: string;
}

/** A secure trade open with someone: its window, as the server has described it. */
export interface TradeView {
  /** Who it is with, and their name. */
  with: number;
  name: string;
  /** Our box, which names the trade in everything said of it, and theirs. `contentsOf` lists what is in each. */
  mine: number;
  theirs: number;
  /** Whether each side has ticked to accept. */
  accepted: boolean;
  theirsAccepted: boolean;
  /** What they offer from their account, once the server has said (a Time of Legends client). */
  offered: { gold: number; platinum: number } | undefined;
  /** What our own account holds, once the server has said. */
  ledger: { gold: number; platinum: number } | undefined;
}

/** A book the server has opened: its cover, and the pages sent so far by their number from 1. */
export interface BookView {
  writable: boolean;
  pageCount: number;
  title: string;
  author: string;
  pages: Map<number, string[]>;
}

/** A message of a bulletin board: its line in the list, and once it has been sent whole, its lines and its poster's look. */
export interface BoardMessageView {
  /** The message it answers, when its line in the list has been sent; 0 for none. */
  thread: number | undefined;
  poster: string;
  subject: string;
  time: string;
  lines: string[] | undefined;
  look: { body: number; hue: number; worn: { graphic: number; hue: number }[] } | undefined;
}

/** A bulletin board the server has opened. Its messages are also its contents, as items. */
export interface BoardView {
  name: string;
  messages: Map<number, BoardMessageView>;
}

/** A map item the server has shown: the stretch of the world it is of, its size in pixels and its pins. */
export interface MapView {
  bounds: [x1: number, y1: number, x2: number, y2: number];
  width: number;
  height: number;
  /** Which facet it is of, where the client is told (0xF5). */
  facet: number | undefined;
  pins: { x: number; y: number }[];
  /** Whether it may be drawn on. */
  editable: boolean;
}

/** An icon by the status bar: its title and description by cliloc number, the seconds it had left when sent (0 for no count), and what fills the description's blanks. */
export interface BuffView {
  icon: number;
  title: number;
  secondary: number;
  seconds: number;
  args: string | undefined;
}

/** A line of the client's own words with something before or after it (0xCC). */
export interface AffixedMessage {
  serial: number;
  cliloc: number;
  affix: string;
  /** True where the affix goes before the words, false where after. */
  prepend: boolean;
  args: string;
}

/** A line or an order for the chat window (0xB2), by the client's number for it. */
export interface ChatLine {
  number: number;
  language: string;
  param1: string;
  param2: string;
}

export const BACKPACK_LAYER = 21;
/** The layer a mount is worn on: with one there, the character is riding. */
export const MOUNT_LAYER = 25;
/** The flag on a mobile that says it is in the air (a gargoyle, from Stygian Abyss on). */
const FLYING_FLAG = 0x04;
/** The window (0x24) a spellbook opens with: what is sent as its contents are its spells. */
const SPELLBOOK_GUMP = 0xffff;
/** The window a vendor's wares open with. */
const SHOP_GUMP = 0x30;
/** The bodies of the dead: a human's ghost, a man's and a woman's, an elf's and a gargoyle's. */
const GHOST_BODIES: ReadonlySet<number> = new Set([402, 403, 607, 608, 694, 695]);
/** How many serials one tooltip request (0xD6) carries. */
const TOOLTIPS_A_REQUEST = 15;
/** How far a client keeps objects, in tiles; ClassicUO allows up to 24. */
const VIEW_RANGE = 24;
/**
 * The server makes a player wait half a second between uses (0x06), lifts (0x07) and, from
 * Stygian Abyss, war-mode changes (0x72), refusing one that comes too soon. Like a player who
 * waits for the hand to be free, the client holds such a packet (and everything after it, to keep
 * the order) until the half second has passed, with a little to spare for the trip.
 */
const PACED: ReadonlySet<number> = new Set([0x06, 0x07, 0x72]);
const ACTION_SPACING_MS = 550;

/** The server refused the login (packet 0x82). */
export class LoginRejectedError extends Error {
  readonly reason: number;

  constructor(reason: number) {
    super(`login rejected by the server (reason ${reason})`);
    this.reason = reason;
  }
}

type Handler = (reader: PacketReader) => void;

/** Text up to a NUL, which is passed over, or to the end of the packet. */
function cString(r: PacketReader, encoding: 'latin1' | 'utf8'): string {
  const bytes: number[] = [];
  while (r.remaining > 0) {
    const byte = r.u8();
    if (byte === 0) break;
    bytes.push(byte);
  }
  return Buffer.from(bytes).toString(encoding);
}

/** UTF-8 text in so many bytes, cut at the NUL that ends it. */
function counted(r: PacketReader, length: number): string {
  const bytes = r.bytes(Math.min(length, r.remaining));
  const end = bytes.indexOf(0);
  return bytes.toString('utf8', 0, end === -1 ? bytes.length : end);
}

/**
 * A headless Ultima Online client for developing and testing the server.
 *
 * It speaks the real protocol over TCP and keeps the state a client would
 * (shards, characters, the player, nearby mobiles, the journal), but draws
 * nothing and reads no client data files. It grows with the server: it
 * understands exactly the packets the server sends today, and fails loudly on
 * any other so a new packet cannot go unnoticed.
 */
export class UoClient {
  readonly version: ClientVersion;
  readonly walker: Walker;

  shards: Shard[] = [];
  /** Character name per slot; null is an empty slot. Set once logged in to the game server. */
  characters: (string | null)[] = [];
  cities: StartCity[] = [];
  featureFlags = 0;
  characterListFlags = 0;
  /** Tooltip revisions the server has announced, by serial (0xDC). */
  readonly tooltipRevisions = new Map<number, number>();
  /** Tooltips the server has sent, by serial (0xD6): each line's cliloc number and its arguments. */
  readonly tooltips = new Map<
    number,
    { hash: number; lines: { cliloc: number; args: string }[] }
  >();

  player: PlayerView | undefined;
  /** Other mobiles in view, by serial. */
  readonly mobiles = new Map<number, MobileView>();
  /** System and speech text received, oldest first. */
  readonly journal: string[] = [];
  /** Only the messages from the server itself, without speech. */
  readonly systemMessages: string[] = [];
  /** Every item the server has told us about: on the ground, worn by someone, or in an opened container. */
  readonly items = new Map<number, ItemView>();
  /** Containers whose window the server has opened for us. */
  readonly openContainers = new Set<number>();
  /** Paperdolls opened for us, by mobile serial. `own` means we may drag items off it. */
  readonly paperdolls = new Map<number, { title: string; own: boolean }>();
  readonly heard: Heard[] = [];
  /** Context menus the server has shown, by what they are for. */
  readonly menus = new Map<number, MenuEntry[]>();
  /** Messages the server sent by number, for the client to put into words. */
  readonly clilocs: number[] = [];
  /** The same messages with who sent them and the words filled into them, oldest first (0xC1). */
  readonly clilocMessages: { serial: number; cliloc: number; type: number; args: string }[] = [];
  /** Set to be handed every packet from the server as it comes, whole, after this client has read it. */
  packetTap: ((id: number, packet: Buffer) => void) | undefined;
  /**
   * Set to be handed every staff-channel packet from the server as it comes (what follows the subcommand),
   * in place of this client putting the answers together itself: for carrying them on to a tool elsewhere.
   */
  staffTap: ((part: Buffer) => void) | undefined;
  private readonly staffParts = new StaffAssembler();
  private readonly staffAnswers = new Map<number, StaffAnswer>();
  private nextStaffId = 1;
  /** Mobiles whose health bar the server has turned green. */
  readonly poisoned = new Set<number>();
  /** Mobiles whose health bar the server has turned yellow: mortally wounded, not to be healed for now. */
  readonly yellowed = new Set<number>();
  /** What each corpse in view is wearing, by corpse serial. */
  readonly corpseWear = new Map<number, { layer: number; serial: number }[]>();
  /** A vendor's wares, once the server has opened the shop window: what a real client would list. */
  shop: { vendor: number; wares: ShopLine[] } | undefined;
  /** What a vendor has offered to buy from us. */
  sellOffers: { vendor: number; offers: ShopLine[] } | undefined;
  /** How many dealings with vendors the server has declared finished. */
  tradesEnded = 0;
  /** How we appear to ourselves: 1 innocent, 4 criminal, 6 murderer. Refreshed by every step and every update about us. */
  notoriety = 1;
  /** Gold in our pack as the status bar last reported it. */
  gold = 0;
  /** Stones carried and the most that can be, as the status bar last reported them. */
  weight = 0;
  weightMax = 0;
  private priced: { container: number; wares: ShopLine[] } | undefined;
  /** Name labels from single clicks: text for mobiles, a cliloc number for items. */
  readonly labels = new Map<number, string | number>();
  /** Name and health the server has reported for mobiles, by serial. For others, health is scaled to 25. */
  readonly statuses = new Map<number, { name: string; hits: number; hitsMax: number }>();
  /** Health of mobiles the server has reported; for others it is scaled to 25. */
  readonly hitPoints = new Map<number, { hits: number; hitsMax: number }>();
  /** Our skills by number: value in points, and lock (0 up, 1 down, 2 locked). */
  readonly skills = new Map<number, { value: number; lock: number }>();
  /** Damage numbers shown to us, oldest first. */
  readonly damageSeen: { serial: number; amount: number }[] = [];
  /** Mobiles we have watched die. */
  readonly deaths = new Set<number>();
  /** Who the server says we are fighting. */
  fighting: number | undefined;
  /** True once the server has told us we died, until we are placed alive again. */
  dead = false;
  /** The targeting cursor the server is waiting on, if any: kind 0 picks an object, 1 a spot. */
  targetCursor: { id: number; kind: number; mood: number } | undefined;
  /** Graphical effects and sounds the server has shown us, oldest first. */
  readonly effects: { kind: number; graphic: number; source: number; target: number }[] = [];
  readonly sounds: number[] = [];
  /** Gumps open on our screen, by serial. */
  readonly gumps = new Map<number, { typeId: number; layout: string; lines: string[] }>();
  /** Houses and other multis in view, by serial. */
  readonly houses = new Map<number, { multiId: number; x: number; y: number; z: number }>();
  /** Secure trades open, by our own box in each. A trade the server closes is gone from here. */
  readonly trades = new Map<number, TradeView>();
  /** Books the server has opened, by serial. */
  readonly books = new Map<number, BookView>();
  /** Bulletin boards the server has opened, by serial. */
  readonly boards = new Map<number, BoardView>();
  /** Map items the server has shown, by serial. */
  readonly maps = new Map<number, MapView>();
  /** The spells of each spellbook the server has opened, by their numbers (a mage's from 1, a necromancer's from 101). */
  readonly spellbooks = new Map<number, number[]>();
  /** Bushido and Ninjitsu ability icons as the server last lit (true) or darkened them (0xBF 0x25), by the number the server sends (UOJS sends the spell number, 401 to 508). */
  readonly abilityIcons = new Map<number, boolean>();
  /** The line of words the server is waiting for in the speech bar, if any (0xC2). */
  prompt: { serial: number; id: number } | undefined;
  /** The hue picker the server has opened and waits on, if any, and the graphic it shows (0x95). */
  huePicker: { id: number; graphic: number } | undefined;
  /** What the server has sent the chat window, oldest first. */
  readonly chat: ChatLine[] = [];
  /** Profiles the server has shown, by whose they are (0 for one sent as not ours to write in). */
  readonly profiles = new Map<number, { header: string; footer: string; body: string }>();
  /** The icons showing by our status bar, by icon number. */
  readonly buffs = new Map<number, BuffView>();
  /** The lines of `clilocs` that came with something before or after them, oldest first. */
  readonly affixed: AffixedMessage[] = [];
  /** The weather the server last described: its type (0 rain, 1 a storm, 2 snow, 3 a storm brewing, 0xFE or 0xFF none), how thick, how warm. */
  weather: { type: number; density: number; temperature: number } | undefined;
  /** The music the server last had played, by its number; nothing once it is stopped. */
  music: number | undefined;
  /** Every piece of music the server has had played, oldest first. */
  readonly musicPlayed: number[] = [];
  /** Where the arrow at the edge of the screen points, while the server has one up. `serial` is what it points at, where told. */
  questArrow: { x: number; y: number; serial: number | undefined } | undefined;
  /** The revision of its design the server has announced for each house built to one (0xBF 0x1D). */
  readonly houseRevisions = new Map<number, number>();
  /** Designs sent (0xD8), by house: the revision, how many pieces, and how many compressed blocks carried them. */
  readonly houseDesigns = new Map<number, { revision: number; pieces: number; blocks: number }>();
  /** The house whose design tool the server has opened for us, until it closes it. */
  designing: number | undefined;
  /** Ships' steps the server has shown as glides (0xF6), oldest first: the ship, its speed, the way it went and the way it faces. */
  readonly shipMoves: { serial: number; speed: number; moving: number; facing: number }[] = [];
  /** Serial of the item on our cursor. */
  holding: number | undefined;
  /** Reason from the last refused lift (packet 0x27). */
  lastLiftRejection: number | undefined;
  /** How many of each packet id the server has sent. */
  readonly received = new Map<number, number>();
  inWorld = false;
  warMode = false;

  private readonly host: string;
  private readonly port: number;
  private readonly localAddress: string | undefined;
  private readonly timeoutMs: number;
  private readonly clock: Clock;
  private stream: PacketStream | undefined;
  /** When the next use, lift or war-mode change may go (see `PACED`), and what waits behind it. */
  private actionReadyAt = 0;
  private outbox: Buffer[] = [];
  private outboxTimer: NodeJS.Timeout | undefined;
  private loggingIn = false;
  private closedError: Error | undefined;
  private closed = false;
  private rejection: number | undefined;
  /** The client's popup message the server last sent (0x53), by its number: 5 is another character of the account still in the world. */
  popup: number | undefined;
  /** Why the server last refused to delete a character (packet 0x85), if it did. */
  deleteRefusal: number | undefined;
  private relay: { host: string; port: number; key: number } | undefined;
  private hasCharacterList = false;
  /** The container whose window just opened, until what is in it comes: a list of nothing names no container. */
  private opening: number | undefined;
  /** The books whose window opened as a spellbook's: what is listed as in them are spells, not things. */
  private readonly spellWindows = new Set<number>();
  private lastPong: number | undefined;
  private nextPing = 1;
  private readonly keepAliveMs: number | undefined;
  private keepAlive: ReturnType<typeof setInterval> | undefined;
  private readonly watchers = new Set<() => void>();
  private readonly handlers: ReadonlyMap<number, Handler>;

  constructor(options: UoClientOptions = {}) {
    this.host = options.host ?? '127.0.0.1';
    this.port = options.port ?? 2593;
    this.localAddress = options.localAddress;
    this.version = options.version ?? clientVersion(7, 0, 95, 0);
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.clock = options.clock ?? realClock;
    this.walker = new Walker(this.clock, (packet) => this.send(packet));
    this.keepAliveMs = options.keepAliveMs;
    this.handlers = this.buildHandlers();
  }

  /** The player's position as shown on screen, which runs ahead of the server while steps are unconfirmed. */
  get position(): { x: number; y: number; z: number; direction: number } {
    const { x, y, z, direction } = this.walker;
    return { x, y, z, direction };
  }

  /**
   * Logs in to the login server, follows its relay to the game server and
   * logs in there. Afterwards `characters` and `cities` are filled in.
   *
   * `shard` chooses from the login server's list (`shards`): by a shard's
   * index in it, or by its name. Left out, it is the first shard.
   */
  async login(account: string, password: string, shard?: number | string): Promise<void> {
    if (this.loggingIn) throw new Error('a login is already in progress');
    this.loggingIn = true;
    try {
      const hadStream = this.stream !== undefined;
      this.disconnect();
      this.stream = undefined;
      this.inWorld = false;
      if (hadStream) {
        this.closed = true;
        this.notify();
      }
      this.shards = [];
      this.characters = [];
      this.cities = [];
      this.featureFlags = 0;
      this.characterListFlags = 0;
      this.relay = undefined;
      this.rejection = undefined;
      this.deleteRefusal = undefined;
      this.hasCharacterList = false;
      this.player = undefined;
      await this.loginThroughRelay(account, password, shard);
    } catch (error) {
      this.disconnect();
      throw error;
    } finally {
      this.loggingIn = false;
    }
  }

  private async loginThroughRelay(
    account: string,
    password: string,
    shard?: number | string,
  ): Promise<void> {
    await this.open(this.host, this.port, false);
    this.send(out.loginSeed(0x7f000001, this.version));
    this.send(out.accountLogin(account, password));
    await this.until(() => this.shards.length > 0, 'the shard list');

    let index = 0;
    if (shard !== undefined) {
      const chosen = this.shards.find((one) =>
        typeof shard === 'number' ? one.index === shard : one.name === shard,
      );
      if (!chosen) {
        const listed = this.shards.map((one) => `${one.index} "${one.name}"`).join(', ');
        throw new Error(`the login server lists no shard ${JSON.stringify(shard)}: ${listed}`);
      }
      index = chosen.index;
    }
    this.send(out.selectServer(index));
    await this.until(() => this.relay !== undefined, 'the relay to the game server');
    const relay = this.relay;
    if (!relay) throw new Error('no relay');

    // The login server connection is finished; the game server is a new one. Letting go of the
    // old stream first means its close is not mistaken for the new connection closing.
    const loginStream = this.stream;
    this.stream = undefined;
    loginStream?.close();
    await this.open(relay.host, relay.port, true);
    this.send(out.gameSeed(relay.key));
    this.send(out.gameLogin(relay.key, account, password));
    await this.until(() => this.hasCharacterList, 'the character list');
  }

  /** Creates a character in the first free slot and enters the world with it. */
  async createCharacter(character: out.NewCharacter): Promise<void> {
    this.popup = undefined;
    this.send(out.createCharacter(character, this.version));
    await this.enteredOrRefused();
  }

  /** Enters the world with the character in a slot. */
  async playCharacter(slot: number): Promise<void> {
    const name = this.characters[slot];
    if (!name) throw new Error(`no character in slot ${slot}`);
    this.popup = undefined;
    this.send(out.playCharacter(slot, name));
    await this.enteredOrRefused();
  }

  /** Waits to enter the world; fails if the server answers with one of the client's popups (0x53) instead. */
  private async enteredOrRefused(): Promise<void> {
    await this.until(() => this.inWorld || this.popup !== undefined, 'entering the world');
    if (!this.inWorld && this.popup !== undefined)
      throw new Error(`the server refused to enter the world (popup ${this.popup})`);
  }

  /**
   * Deletes the character in a slot; resolves when the server sends the updated list. Fails if
   * the server refuses (packet 0x85), with its reason in `deleteRefusal`: 1 nobody in the slot,
   * 2 the character is in the world, 3 it was made too lately.
   */
  async deleteCharacter(slot: number): Promise<void> {
    const before = this.received.get(0x86) ?? 0;
    this.deleteRefusal = undefined;
    this.send(out.deleteCharacter(slot));
    await this.until(() => (this.received.get(0x86) ?? 0) > before, 'the updated character list');
    if (this.deleteRefusal !== undefined)
      throw new Error(`the server refused to delete the character (reason ${this.deleteRefusal})`);
  }

  /**
   * One walk, run or turn request, paced as a real client paces it. Fails if
   * the server leaves it unanswered: the pacing may hold a request back for
   * a step's time, and the server then has as long as for anything else.
   */
  step(direction: number, run = false): Promise<StepOutcome> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('timed out waiting for the server to answer a step')),
        this.timeoutMs + WALK_DELAY_MS,
      );
      this.walker.step(direction, run).then(
        (outcome) => {
          clearTimeout(timer);
          resolve(outcome);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }

  /**
   * Walks a list of directions. A step in a new direction needs a turn first,
   * which this sends. Stops at the first step the server does not confirm and
   * returns how many steps were taken.
   */
  async walk(directions: readonly number[], run = false): Promise<number> {
    let taken = 0;
    for (const direction of directions) {
      if ((this.walker.requestFacing & 7) !== (direction & 7)) {
        if ((await this.step(direction, run)) !== 'confirmed') return taken;
      }
      if ((await this.step(direction, run)) !== 'confirmed') return taken;
      taken++;
    }
    return taken;
  }

  /** Chooses a weapon's special move by its number, as the ability book or its icons would (0 lets it go). */
  async chooseMove(index: number): Promise<void> {
    this.send(out.specialMove(this.player?.serial ?? 0, index));
    await this.ping();
  }

  /** Makes ready for a wrestler's move before Age of Shadows, or leaves off, as the StunPunch and Disarm macros do. */
  async wrestlingMove(move: 'stun' | 'disarm'): Promise<void> {
    this.send(out.wrestlingMove(move));
    await this.ping();
  }

  /** Round trip to the server in milliseconds. */
  async ping(): Promise<number> {
    const sequence = this.nextPing;
    this.nextPing = (this.nextPing % 255) + 1;
    this.lastPong = undefined;
    const started = this.clock.now();
    this.send(out.ping(sequence));
    await this.until(() => this.lastPong === sequence, 'the ping reply');
    return this.clock.now() - started;
  }

  /** Asks the server for our real position; resolves when it arrives. */
  async resync(): Promise<void> {
    const before = this.received.get(0x20) ?? 0;
    this.send(out.resyncRequest());
    await this.until(() => (this.received.get(0x20) ?? 0) > before, 'the position update');
  }

  async setWarMode(enabled: boolean): Promise<void> {
    const before = this.received.get(0x72) ?? 0;
    this.send(out.warMode(enabled));
    await this.until(() => (this.received.get(0x72) ?? 0) > before, 'the war mode reply');
  }

  /** Items worn by a mobile (ourselves by default). */
  equipment(mobile = this.player?.serial): ItemView[] {
    return [...this.items.values()].filter(
      (item) => item.where.kind === 'equipped' && item.where.parent === mobile,
    );
  }

  /**
   * Items the server has shown us inside a container. For a spellbook they
   * are its spells (`spellbooks`), each as the entry the server lists it by
   * to a client that reads no other form: its amount is the spell's number.
   */
  contentsOf(container: number): ItemView[] {
    const spells = this.spellbooks.get(container);
    if (spells)
      return spells.map((spell): ItemView => ({
        serial: 0x7fffffff - (spell - 1),
        itemId: 0,
        hue: 0,
        amount: spell,
        where: { kind: 'container', parent: container, x: 0, y: 0 },
      }));
    return [...this.items.values()].filter(
      (item) => item.where.kind === 'container' && item.where.parent === container,
    );
  }

  /** Items lying on the ground in view. */
  groundItems(): ItemView[] {
    return [...this.items.values()].filter((item) => item.where.kind === 'world');
  }

  get backpack(): ItemView | undefined {
    return this.equipment().find(
      (item) => item.where.kind === 'equipped' && item.where.layer === BACKPACK_LAYER,
    );
  }

  /** Double-clicks a container and resolves with its contents once the server has opened it. */
  async openContainer(serial: number): Promise<ItemView[]> {
    const before = this.received.get(0x3c) ?? 0;
    this.openContainers.delete(serial);
    this.send(out.doubleClick(serial));
    // A spellbook's spells may come as a set of bits, with no list of contents at all.
    await this.until(
      () =>
        this.openContainers.has(serial) &&
        ((this.received.get(0x3c) ?? 0) > before || this.spellbooks.has(serial)),
      'the container to open',
    );
    return this.contentsOf(serial);
  }

  /** Asks for the context menu of something, as a click does. Resolves with its entries; none if the server offers nothing. */
  async contextMenu(serial: number): Promise<MenuEntry[]> {
    this.menus.delete(serial);
    this.send(out.menuRequest(serial));
    await this.ping();
    return this.menus.get(serial) ?? [];
  }

  /** Picks an entry from a context menu. What follows (a shop window, the bank) arrives as it would after speech. */
  chooseMenu(serial: number, index: number): void {
    this.send(out.menuChoice(serial, index));
  }

  /** Asks the nearest vendor for its wares by saying so, and resolves with them once the shop window opens. */
  async browse(words = 'vendor buy'): Promise<ShopLine[]> {
    this.shop = undefined;
    this.say(words);
    await this.until(() => this.shop !== undefined, 'the shop window');
    return (this.shop as { wares: ShopLine[] } | undefined)?.wares ?? [];
  }

  /**
   * Buys from the open shop window and waits for the server to have dealt
   * with it. A vendor that finishes says so (`tradesEnded`) before the round
   * trip is over; one the server does not know says nothing, and that is not
   * waited for.
   */
  async buy(lines: readonly { serial: number; amount: number }[]): Promise<void> {
    this.send(out.buyRequest(this.shop?.vendor ?? 0, lines));
    await this.ping();
  }

  /** Asks the nearest vendor what it would buy, and resolves with its offers (none if it wants nothing). */
  async offers(words = 'vendor sell'): Promise<ShopLine[]> {
    this.sellOffers = undefined;
    this.say(words);
    // The server answers speech before it reads what comes next, so its offers are here by the ping's reply.
    await this.ping();
    return (this.sellOffers as { offers: ShopLine[] } | undefined)?.offers ?? [];
  }

  /**
   * Sells to the vendor that made the offers and waits for the server to have
   * dealt with it, whether anything was sold or not: as with `buy`, a vendor
   * that finishes says so before the round trip is over.
   */
  async sell(lines: readonly { serial: number; amount: number }[]): Promise<void> {
    this.send(out.sellRequest(this.sellOffers?.vendor ?? 0, lines));
    await this.ping();
  }

  /** Whether the server has us riding: a mount worn on its layer. The walker paces by it. */
  get mounted(): boolean {
    return this.walker.mounted;
  }

  /** Resolves with a secure trade once the server has opened one: the one with `who`, or any. */
  async waitForTrade(who?: number, timeoutMs = this.timeoutMs): Promise<TradeView> {
    const find = (): TradeView | undefined =>
      [...this.trades.values()].find((trade) => who === undefined || trade.with === who);
    await this.until(() => find() !== undefined, 'a secure trade', timeoutMs);
    const trade = find();
    if (!trade) throw new Error('the secure trade went missing');
    return trade;
  }

  /** The trade named by our box in it, or with none named the only one open. */
  private tradeOf(box: number | undefined): TradeView {
    const trade = box === undefined ? [...this.trades.values()][0] : this.trades.get(box);
    if (!trade || (box === undefined && this.trades.size !== 1))
      throw new Error(
        box === undefined
          ? `${this.trades.size} secure trades are open: say which by our box in it`
          : 'no secure trade is open with that box',
      );
    return trade;
  }

  /**
   * Offers an item to someone, as dragging it onto them does: the server
   * opens a secure trade and puts it in our box. With a trade with them open
   * already it goes into our box there, as dragging onto the window does.
   * Resolves true if the server took it.
   */
  async offer(serial: number, to: number, amount?: number): Promise<boolean> {
    if (!(await this.lift(serial, amount))) return false;
    const open = [...this.trades.values()].find((trade) => trade.with === to);
    return this.dropOnto(open ? open.mine : to);
  }

  /** Ticks our side of a secure trade (or with false unticks it), and waits for the server to have dealt with it. */
  async acceptTrade(accepted = true, box?: number): Promise<void> {
    this.send(out.secureTrade(2, this.tradeOf(box).mine, accepted ? 1 : 0));
    await this.ping();
  }

  /** Closes a secure trade's window, which calls the trade off, and waits for the server to have dealt with it. */
  async cancelTrade(box?: number): Promise<void> {
    this.send(out.secureTrade(1, this.tradeOf(box).mine));
    await this.ping();
  }

  /** Offers gold and platinum from the account in a secure trade, as a Time of Legends client may. */
  async offerTradeGold(gold: number, platinum = 0, box?: number): Promise<void> {
    this.send(out.secureTrade(3, this.tradeOf(box).mine, gold, platinum));
    await this.ping();
  }

  /** Resolves when the server asks for a line of words in the speech bar. */
  async waitForPrompt(timeoutMs = this.timeoutMs): Promise<void> {
    await this.until(() => this.prompt !== undefined, 'a prompt', timeoutMs);
  }

  /** Answers the server's prompt with what was typed. */
  answerPrompt(text: string): void {
    const prompt = this.prompt;
    if (!prompt) throw new Error('there is no prompt to answer');
    this.prompt = undefined;
    this.send(out.promptReply(prompt.serial, prompt.id, text));
  }

  /** Puts the server's prompt away unanswered, as Escape does. */
  cancelPrompt(): void {
    const prompt = this.prompt;
    if (!prompt) throw new Error('there is no prompt to answer');
    this.prompt = undefined;
    this.send(out.promptReply(prompt.serial, prompt.id, undefined));
  }

  /** Resolves when the server opens the hue picker. */
  async waitForHuePicker(timeoutMs = this.timeoutMs): Promise<void> {
    await this.until(() => this.huePicker !== undefined, 'the hue picker', timeoutMs);
  }

  /** Picks a colour in the hue picker the server opened. */
  pickHue(hue: number): void {
    const picker = this.huePicker;
    if (!picker) throw new Error('the hue picker is not open');
    this.huePicker = undefined;
    this.send(out.hueReply(picker.id, picker.graphic, hue));
  }

  /** Double-clicks a book and resolves with it once the server has opened it. Its pages come when asked for (`bookPages`), or as the server sends them. */
  async openBook(serial: number): Promise<BookView> {
    this.books.delete(serial);
    this.send(out.doubleClick(serial));
    await this.until(() => this.books.has(serial), 'the book to open');
    return this.bookOf(serial);
  }

  private bookOf(serial: number): BookView {
    const book = this.books.get(serial);
    if (!book) throw new Error('that book is not open');
    return book;
  }

  /** Asks for pages of an open book by their numbers from 1, as turning to them does, and resolves with each page's lines. */
  async bookPages(serial: number, pages: readonly number[]): Promise<string[][]> {
    const book = this.bookOf(serial);
    for (const page of pages) book.pages.delete(page);
    this.send(
      out.bookPages(
        serial,
        pages.map((page) => ({ page })),
      ),
    );
    await this.until(() => pages.every((page) => book.pages.has(page)), 'the pages of the book');
    return pages.map((page) => book.pages.get(page) ?? []);
  }

  /** Writes a page of a book: all of its lines, as the client sends a page that was typed on. */
  writeBookPage(serial: number, page: number, lines: readonly string[]): void {
    this.send(out.bookPages(serial, [{ page, lines }]));
  }

  /** Writes a book's title and author. */
  writeBookCover(serial: number, title: string, author: string): void {
    this.send(out.bookCover(serial, title, author));
  }

  /** Double-clicks a bulletin board and resolves with it once the server has opened it. Its messages are its contents (`contentsOf`); each one's line in the list comes when asked for. */
  async openBoard(serial: number): Promise<BoardView> {
    this.boards.delete(serial);
    this.send(out.doubleClick(serial));
    await this.until(() => this.boards.has(serial), 'the bulletin board to open');
    // What the board holds follows its opening; a round trip has it here.
    await this.ping();
    return this.boards.get(serial) ?? { name: '', messages: new Map() };
  }

  /** Asks for a message's line in a board's list (who, what about, when), as the client does for each message a board holds. */
  async boardSummary(board: number, message: number): Promise<BoardMessageView | undefined> {
    this.send(out.boardRequest(4, board, message));
    await this.ping();
    return this.boards.get(board)?.messages.get(message);
  }

  /** Asks for a message of a board whole, as opening it does. Nothing if the server sends none. */
  async readBoardMessage(board: number, message: number): Promise<BoardMessageView | undefined> {
    const known = this.boards.get(board)?.messages.get(message);
    if (known) known.lines = undefined;
    this.send(out.boardRequest(3, board, message));
    await this.ping();
    const sent = this.boards.get(board)?.messages.get(message);
    return sent?.lines ? sent : undefined;
  }

  /** Posts a message to a board, in answer to another (`thread`) or to none, and waits for the server to have dealt with it. */
  async postToBoard(
    board: number,
    subject: string,
    lines: readonly string[],
    thread = 0,
  ): Promise<void> {
    this.send(out.boardPost(board, thread, subject, lines));
    await this.ping();
  }

  /** Takes a message down from a board, and waits for the server to have dealt with it. */
  async removeFromBoard(board: number, message: number): Promise<void> {
    this.send(out.boardRequest(6, board, message));
    await this.ping();
  }

  /** Presses the Chat button, offering a name (our own by default), and waits for the server to have dealt with it. What it sends is in `chat`. */
  async openChat(name = this.player?.name ?? ''): Promise<void> {
    this.send(out.chatOpen(name));
    await this.ping();
  }

  /** Does something in the chat window by its action number (0x61 says something, 0x62 joins a channel, 0x63 makes one, 0x43 leaves), and waits for the server to have dealt with it. */
  async chatAction(action: number, param = ''): Promise<void> {
    this.send(out.chatAction(action, param));
    await this.ping();
  }

  /** Asks for someone's profile (our own by default), as opening the scroll on a paperdoll does. Nothing if the server shows none. */
  async profile(
    serial = this.player?.serial ?? 0,
  ): Promise<{ header: string; footer: string; body: string } | undefined> {
    // One the viewer may not write in is sent with no serial.
    this.profiles.delete(serial);
    this.profiles.delete(0);
    this.send(out.profileRequest(serial));
    await this.ping();
    return this.profiles.get(serial) ?? this.profiles.get(0);
  }

  /** Writes a profile (our own by default), and waits for the server to have dealt with it. */
  async writeProfile(text: string, serial = this.player?.serial ?? 0): Promise<void> {
    this.send(out.profileRequest(serial, text));
    await this.ping();
  }

  /** Double-clicks a spellbook and resolves with its spells' numbers once the server has opened it. */
  async openSpellbook(serial: number): Promise<number[]> {
    // The window opening forgets the spells it showed before; they follow it, in one form or the other.
    this.openContainers.delete(serial);
    this.send(out.doubleClick(serial));
    await this.until(
      () => this.openContainers.has(serial) && this.spellbooks.has(serial),
      'the spellbook to open',
    );
    return this.spellbooks.get(serial) ?? [];
  }

  /** Asks for the design of a house built to its owner's, as a client does on being told a revision it has not got, and resolves with what the server sends, if anything. */
  async houseDesign(
    house: number,
  ): Promise<{ revision: number; pieces: number; blocks: number } | undefined> {
    this.houseDesigns.delete(house);
    this.send(out.designRequest(house));
    await this.ping();
    return this.houseDesigns.get(house);
  }

  async openPaperdoll(serial = this.player?.serial ?? 0): Promise<{ title: string; own: boolean }> {
    this.paperdolls.delete(serial);
    this.send(out.doubleClick(serial));
    await this.until(() => this.paperdolls.has(serial), 'the paperdoll');
    return this.paperdolls.get(serial) ?? { title: '', own: false };
  }

  /** Double-clicks something (a door, say) and waits for the server to have dealt with it. */
  async use(serial: number): Promise<void> {
    this.send(out.doubleClick(serial));
    await this.ping();
  }

  /** Single-clicks something and returns the label the server answers with, if any. */
  async look(serial: number): Promise<string | number | undefined> {
    this.labels.delete(serial);
    this.send(out.singleClick(serial));
    await this.ping();
    return this.labels.get(serial);
  }

  /** Asks for a mobile's status bar and returns the name and health the server reports. */
  async health(
    serial: number,
  ): Promise<{ name: string; hits: number; hitsMax: number } | undefined> {
    this.statuses.delete(serial);
    this.send(out.statusRequest(serial));
    await this.ping();
    return this.statuses.get(serial);
  }

  /** Attacks a mobile. Resolves true if the server accepted it as our opponent. */
  async attack(serial: number): Promise<boolean> {
    const before = this.received.get(0xaa) ?? 0;
    this.send(out.attackRequest(serial));
    await this.until(() => (this.received.get(0xaa) ?? 0) > before, 'the attack reply');
    return this.fighting === serial;
  }

  /** Asks for our skill list and resolves with it. */
  async requestSkills(): Promise<Map<number, { value: number; lock: number }>> {
    const before = this.received.get(0x3a) ?? 0;
    this.send(out.skillsRequest(this.player?.serial ?? 0));
    await this.until(() => (this.received.get(0x3a) ?? 0) > before, 'the skill list');
    return this.skills;
  }

  setSkillLock(id: number, lock: number): void {
    this.send(out.skillLock(id, lock));
  }

  /** Starts casting a spell by its number. Follow with `waitForTarget` and a target call for spells that need one. */
  cast(spell: number): void {
    this.targetCursor = undefined;
    this.send(out.castSpell(spell));
  }

  /** Resolves when the server puts up a targeting cursor. */
  async waitForTarget(timeoutMs = this.timeoutMs): Promise<void> {
    await this.until(() => this.targetCursor !== undefined, 'a targeting cursor', timeoutMs);
  }

  private answerTarget(serial: number, x: number, y: number, z: number): void {
    const cursor = this.targetCursor;
    if (!cursor) throw new Error('there is no targeting cursor to answer');
    this.targetCursor = undefined;
    this.send(out.targetReply(cursor.kind, cursor.id, serial, x, y, z));
  }

  targetObject(serial: number): void {
    this.answerTarget(serial, 0, 0, 0);
  }

  targetLocation(x: number, y: number, z: number): void {
    this.answerTarget(0, x, y, z);
  }

  cancelTarget(): void {
    this.answerTarget(0, 0xffff, 0xffff, 0);
  }

  /** Resolves with the first open gump of a type once the server has sent one. */
  async waitForGump(
    typeId: number,
    timeoutMs = this.timeoutMs,
  ): Promise<{ serial: number; layout: string; lines: string[] }> {
    const find = (): [number, { typeId: number; layout: string; lines: string[] }] | undefined =>
      [...this.gumps].find(([, gump]) => gump.typeId === typeId);
    await this.until(() => find() !== undefined, 'a gump', timeoutMs);
    const [serial, gump] = find() ?? [0, { typeId, layout: '', lines: [] }];
    return { serial, layout: gump.layout, lines: gump.lines };
  }

  /** Presses a button on an open gump; 0 closes it. */
  pressGump(
    serial: number,
    button: number,
    text: Readonly<Record<number, string>> = {},
    ticked: readonly number[] = [],
  ): void {
    const gump = this.gumps.get(serial);
    if (!gump) throw new Error('that gump is not open');
    this.gumps.delete(serial);
    this.send(out.gumpReply(serial, gump.typeId, button, text, ticked));
  }

  /**
   * Asks the server for one of its admin functions over the game connection,
   * as a staff tool beside a real client does, and resolves with its answer.
   * A player who is not staff gets no answer and this times out.
   */
  async staff(
    request:
      | { op: 'hello' | 'you' | 'target' }
      | { op: 'read'; path: string; query?: Record<string, unknown> }
      | { op: 'act'; path: string; body?: Record<string, unknown> },
    timeoutMs = this.timeoutMs,
  ): Promise<StaffAnswer> {
    const id = this.nextStaffId++;
    for (const frame of staffFrames(id, request)) this.send(frame);
    await this.until(() => this.staffAnswers.has(id), 'an answer on the staff channel', timeoutMs);
    const answer = this.staffAnswers.get(id);
    this.staffAnswers.delete(id);
    if (!answer) throw new Error('the staff answer went missing');
    return answer;
  }

  /** Uses an item on a target without a cursor, as the client's "bandage self" and "bandage target" keys do. */
  useItemOn(item: number, target: number): void {
    this.send(out.useItemOn(item, target));
  }

  /** Uses a skill from the skill list, as clicking its button does. */
  useSkill(skill: number): void {
    this.send(out.useSkill(skill));
  }

  /** Whether the server has us hidden: the flag it sets on our own mobile. */
  get hidden(): boolean {
    return ((this.player?.flags ?? 0) & 0x80) !== 0;
  }

  /** Says something. Pass `keywords` to send it the way a client does when it recognises keywords. */
  say(text: string, type = 0, keywords?: readonly number[]): void {
    this.send(out.speech(text, type, 0x34, keywords));
  }

  /**
   * Picks an item up onto the cursor. The server only answers a lift when it
   * refuses, so this waits one round trip and reports whether a refusal came.
   */
  async lift(serial: number, amount = this.items.get(serial)?.amount ?? 1): Promise<boolean> {
    const before = this.received.get(0x27) ?? 0;
    this.holding = serial;
    this.send(out.liftRequest(serial, amount));
    await this.ping();
    return (this.received.get(0x27) ?? 0) === before;
  }

  /** Drops the held item on the ground. Resolves true if the server accepted it. */
  dropOnGround(x: number, y: number, z: number): Promise<boolean> {
    return this.release((serial) =>
      out.dropRequest(serial, x, y, z, out.NO_CONTAINER, this.version),
    );
  }

  /** Drops the held item into a container, onto a stack, or onto a mobile (which means its pack). */
  dropOnto(target: number, x = 0xffff, y = 0xffff): Promise<boolean> {
    return this.release((serial) => out.dropRequest(serial, x, y, 0, target, this.version));
  }

  /** Wears the held item. Resolves true if the server accepted it. */
  equip(layer: number): Promise<boolean> {
    return this.release((serial) => out.equipRequest(serial, layer, this.player?.serial ?? 0));
  }

  private async release(build: (serial: number) => Buffer): Promise<boolean> {
    if (this.holding === undefined) throw new Error('nothing is being held');
    const before = this.received.get(0x29) ?? 0;
    this.send(build(this.holding));
    this.holding = undefined;
    await this.ping();
    return (this.received.get(0x29) ?? 0) > before;
  }

  /**
   * Asks for the tooltips of so many things, as a client does when the pointer rests on them, and
   * waits for them all. A request carries fifteen serials at most, so more go in as many requests.
   */
  async askTooltips(serials: readonly number[], timeoutMs?: number): Promise<void> {
    for (const serial of serials) this.tooltips.delete(serial);
    for (let at = 0; at === 0 || at < serials.length; at += TOOLTIPS_A_REQUEST)
      this.send(out.tooltipRequest(serials.slice(at, at + TOOLTIPS_A_REQUEST)));
    await this.until(
      () => serials.every((serial) => this.tooltips.has(serial)),
      'the tooltips',
      timeoutMs,
    );
  }

  /** Sends raw bytes, for tests that need to send something a real client would not. */
  send(packet: Buffer): void {
    if (
      this.outbox.length === 0 &&
      !(PACED.has(packet[0] ?? -1) && Date.now() < this.actionReadyAt)
    ) {
      this.transmit(packet);
      return;
    }
    this.outbox.push(packet);
    this.flushOutbox();
  }

  /** Sends what waits, in order, until a paced packet must wait for the action clock. */
  private flushOutbox(): void {
    if (this.outboxTimer) return;
    while (this.outbox.length > 0) {
      const next = this.outbox[0] as Buffer;
      const wait = PACED.has(next[0] ?? -1) ? this.actionReadyAt - Date.now() : 0;
      if (wait > 0) {
        this.outboxTimer = setTimeout(() => {
          this.outboxTimer = undefined;
          this.flushOutbox();
        }, wait);
        return;
      }
      this.outbox.shift();
      this.transmit(next);
    }
  }

  private transmit(packet: Buffer): void {
    if (PACED.has(packet[0] ?? -1)) this.actionReadyAt = Date.now() + ACTION_SPACING_MS;
    this.stream?.send(packet);
  }

  private dropOutbox(): void {
    clearTimeout(this.outboxTimer);
    this.outboxTimer = undefined;
    this.outbox = [];
    this.actionReadyAt = 0;
  }

  /**
   * Resolves once `condition` holds, checking again after every packet. Fails
   * if the server refuses the login, the connection closes, or time runs out.
   */
  until(condition: () => boolean, what: string, timeoutMs = this.timeoutMs): Promise<void> {
    return new Promise((resolve, reject) => {
      let timer: NodeJS.Timeout | undefined;
      const finish = (error?: Error): void => {
        clearTimeout(timer);
        this.watchers.delete(check);
        if (error) reject(error);
        else resolve();
      };
      const check = (): void => {
        if (condition()) finish();
        else if (this.rejection !== undefined) finish(new LoginRejectedError(this.rejection));
        else if (this.closed)
          finish(this.closedError ?? new Error(`connection closed while waiting for ${what}`));
      };
      this.watchers.add(check);
      timer = setTimeout(() => finish(new Error(`timed out waiting for ${what}`)), timeoutMs);
      check();
    });
  }

  /** Resolves when the server closes the connection. */
  async untilClosed(timeoutMs = this.timeoutMs): Promise<void> {
    await this.until(() => false, 'the connection to close', timeoutMs).catch((error: unknown) => {
      if (!this.closed) throw error;
    });
  }

  disconnect(): void {
    clearInterval(this.keepAlive);
    this.keepAlive = undefined;
    this.walker.stop();
    this.dropOutbox();
    this.stream?.close();
  }

  private async open(host: string, port: number, compressed: boolean): Promise<void> {
    const events = {
      packet: (id: number, packet: Buffer, headerSize: number): void => {
        if (this.stream === stream) this.dispatch(id, packet, headerSize);
      },
      closed: (error: Error | undefined): void => {
        if (this.stream !== stream) return;
        this.closed = true;
        this.closedError = error;
        this.inWorld = false;
        clearInterval(this.keepAlive);
        this.keepAlive = undefined;
        this.walker.stop();
        this.notify();
      },
    };
    const stream: PacketStream = await PacketStream.open(
      host,
      port,
      this.version,
      compressed,
      events,
      this.timeoutMs,
      this.localAddress,
    );
    this.dropOutbox();
    this.stream = stream;
    this.closed = false;
    this.closedError = undefined;
  }

  private dispatch(id: number, packet: Buffer, headerSize: number): void {
    this.received.set(id, (this.received.get(id) ?? 0) + 1);
    this.handlers.get(id)?.(new PacketReader(packet, headerSize));
    this.packetTap?.(id, packet);
    this.notify();
  }

  private notify(): void {
    for (const check of [...this.watchers]) check();
  }

  private readMobile(r: PacketReader, serial: number): MobileView {
    const body = r.u16();
    const x = r.u16();
    const y = r.u16();
    const z = r.i8();
    const direction = r.u8();
    return { serial, body, x, y, z, direction, hue: r.u16(), flags: r.u8(), notoriety: r.u8() };
  }

  /** The player appears in mobile packets too; only appearance is taken from those, never position. */
  private seeMobile(mobile: MobileView): void {
    if (this.player && mobile.serial === this.player.serial) {
      this.player.body = mobile.body;
      this.player.hue = mobile.hue;
      this.player.flags = mobile.flags;
      this.walker.flying = (mobile.flags & FLYING_FLAG) !== 0;
      this.notoriety = mobile.notoriety;
    } else {
      this.mobiles.set(mobile.serial, mobile);
    }
  }

  private readCharacterSlots(r: PacketReader): void {
    const count = r.u8();
    this.characters = [];
    for (let i = 0; i < count; i++) {
      const name = r.ascii(30);
      r.skip(30);
      this.characters.push(name === '' ? null : name);
    }
  }

  private buildHandlers(): Map<number, Handler> {
    const handlers = new Map<number, Handler>();
    const on = (id: number, handler: Handler): void => void handlers.set(id, handler);

    // Login
    on(0x82, (r) => (this.rejection = r.u8()));
    on(0x53, (r) => (this.popup = r.u8()));
    on(0x85, (r) => (this.deleteRefusal = r.u8()));
    on(0xa8, (r) => {
      r.skip(1);
      const count = r.u16();
      this.shards = [];
      for (let i = 0; i < count; i++) {
        const index = r.u16();
        this.shards.push({ index, name: r.ascii(32) });
        r.skip(1 + 1 + 4);
      }
    });
    on(0x8c, (r) => {
      const host = [r.u8(), r.u8(), r.u8(), r.u8()].join('.');
      this.relay = { host, port: r.u16(), key: r.u32() };
    });
    on(0xdc, (r) => {
      const serial = r.u32();
      this.tooltipRevisions.set(serial, r.u32());
    });
    on(0xd6, (r) => {
      r.u16();
      const serial = r.u32();
      r.u16();
      const hash = r.u32();
      const lines: { cliloc: number; args: string }[] = [];
      while (r.remaining >= 4) {
        const cliloc = r.u32();
        if (cliloc === 0) break;
        const length = r.u16();
        lines.push({ cliloc, args: length > 0 ? r.bytes(length).toString('utf16le') : '' });
      }
      this.tooltips.set(serial, { hash, lines });
    });
    on(0xb9, (r) => {
      this.featureFlags = supports(this.version, ProtocolChange.extendedFeatures)
        ? r.u32()
        : r.u16();
    });
    on(0xa9, (r) => {
      this.readCharacterSlots(r);
      const newFormat = supports(this.version, ProtocolChange.newCharacterList);
      const cityCount = r.u8();
      this.cities = [];
      for (let i = 0; i < cityCount; i++) {
        const index = r.u8();
        const city = r.ascii(newFormat ? 32 : 31);
        const building = r.ascii(newFormat ? 32 : 31);
        if (newFormat) {
          const [x, y, z, map] = [r.u32(), r.u32(), r.u32() | 0, r.u32()];
          r.skip(8); // the description's cliloc, and nothing
          this.cities.push({ index, city, building, at: { map, x, y, z } });
        } else this.cities.push({ index, city, building });
      }
      this.characterListFlags = r.u32();
      this.hasCharacterList = true;
    });
    on(0x86, (r) => this.readCharacterSlots(r));

    // Entering the world
    on(0x1b, (r) => {
      const serial = r.u32();
      r.skip(4);
      const body = r.u16();
      const position = { x: r.u16(), y: r.u16(), z: r.i16() };
      const direction = r.u8();
      r.skip(1 + 4 + 2 + 2);
      this.player = {
        serial,
        body,
        hue: 0,
        flags: 0,
        name: undefined,
        hits: undefined,
        hitsMax: undefined,
        stam: undefined,
        mana: undefined,
        map: 0,
        mapWidth: r.u16(),
        mapHeight: r.u16(),
      };
      this.mobiles.clear();
      this.checkMount();
      this.walker.serverUpdate(position, direction);
    });
    on(0xbf, (r) => {
      const kind = r.u16();
      if (kind === 0x08 && this.player) this.player.map = r.u8();
      // How fast the server lets us move: the walker paces by it.
      if (kind === 0x26) this.walker.speedMode = r.u8();
      if (kind === 0x25) {
        const ability = r.u16();
        this.abilityIcons.set(ability, r.u8() !== 0);
      }
      if (kind === 0x1b) {
        // A spellbook's spells as a set of bits, its lowest byte first, bit 0 the first spell of its school.
        r.skip(2);
        const book = r.u32();
        r.skip(2);
        const first = r.u16();
        const spells: number[] = [];
        for (let byte = 0; byte < 8 && r.remaining > 0; byte++) {
          const bits = r.u8();
          for (let bit = 0; bit < 8; bit++)
            if ((bits & (1 << bit)) !== 0) spells.push(first + byte * 8 + bit);
        }
        this.spellbooks.set(book, spells);
        this.spellWindows.add(book);
        if (this.opening === book) this.opening = undefined;
      }
      if (kind === 0x1d) {
        const house = r.u32();
        this.houseRevisions.set(house, r.u32());
      }
      if (kind === 0x20) {
        // The design tool opened (4) or closed (5) for a house.
        const house = r.u32();
        const what = r.u8();
        if (what === 4) this.designing = house;
        else if (what === 5 && this.designing === house) this.designing = undefined;
      }
      if (kind === STAFF_SUBCOMMAND) {
        const part = r.bytes();
        if (this.staffTap) this.staffTap(part);
        else {
          const whole = this.staffParts.add(part);
          if (whole) this.staffAnswers.set(whole.id, whole.message as StaffAnswer);
        }
      }
      if (kind === 0x14) {
        // Read as a real client does: a layout number of 2 or more means the newer entry form.
        const newer = r.u16() >= 2;
        const serial = r.u32();
        const entries: MenuEntry[] = [];
        for (let count = r.u8(); count > 0; count--) {
          const cliloc = newer ? r.u32() : 0;
          const index = r.u16();
          const text = newer ? cliloc : r.u16() + 3_000_000;
          entries.push({ index, cliloc: text, enabled: (r.u16() & 1) === 0 });
        }
        this.menus.set(serial, entries);
      }
    });
    on(0x55, () => {
      this.inWorld = true;
      // Started on entering the world, since a login closes the login server's connection on its way.
      if (this.keepAliveMs && !this.keepAlive) {
        this.keepAlive = setInterval(() => {
          if (this.inWorld && !this.closed) this.send(out.ping(0));
        }, this.keepAliveMs);
        this.keepAlive.unref();
      }
    });

    // The player
    on(0x20, (r) => {
      r.skip(4);
      const body = r.u16();
      r.skip(1);
      const hue = r.u16();
      const flags = r.u8();
      const x = r.u16();
      const y = r.u16();
      r.skip(2);
      const direction = r.u8();
      const z = r.i8();
      if (this.player) Object.assign(this.player, { body, hue, flags });
      this.walker.flying = (flags & FLYING_FLAG) !== 0;
      if (!GHOST_BODIES.has(body)) this.dead = false;
      this.walker.serverUpdate({ x, y, z }, direction);
      this.forgetDistant(x, y);
    });
    on(0x21, (r) => {
      const sequence = r.u8();
      const x = r.u16();
      const y = r.u16();
      const direction = r.u8();
      this.walker.deny(sequence, { x, y, z: r.i8() }, direction);
    });
    on(0x22, (r) => {
      this.walker.confirm(r.u8());
      // Every step confirmed says how we look to ourselves.
      this.notoriety = r.u8();
    });
    on(0x72, (r) => (this.warMode = r.u8() !== 0));
    on(0x73, (r) => (this.lastPong = r.u8()));
    on(0x11, (r) => {
      const serial = r.u32();
      const name = r.ascii(30);
      const hits = r.u16();
      const hitsMax = r.u16();
      this.statuses.set(serial, { name, hits, hitsMax });
      if (this.player && serial === this.player.serial) {
        Object.assign(this.player, { name, hits, hitsMax });
        if (r.remaining >= 18) {
          r.skip(1);
          const layout = r.u8();
          r.skip(1 + 6);
          this.player.stam = r.u16();
          r.skip(2);
          this.player.mana = r.u16();
          r.skip(2);
          this.gold = r.u32();
          r.skip(2);
          this.weight = r.u16();
          // Layout 5 carries the limit; before it a client works it out from strength.
          if (layout >= 5) this.weightMax = r.u16();
        }
      }
    });

    // Others
    on(0x78, (r) => {
      const serial = r.u32();
      this.seeMobile(this.readMobile(r, serial));
      // This packet lists everything the mobile wears, so it replaces what we knew.
      for (const item of this.equipment(serial)) this.items.delete(item.serial);
      const alwaysHue = supports(this.version, ProtocolChange.newMobileIncoming);
      for (let itemSerial = r.u32(); itemSerial !== 0; itemSerial = r.u32()) {
        let itemId = r.u16();
        const layer = r.u8();
        const hue = alwaysHue || (itemId & 0x8000) !== 0 ? r.u16() : 0;
        if (!alwaysHue) itemId &= 0x7fff;
        const where = { kind: 'equipped' as const, parent: serial, layer };
        this.items.set(itemSerial, { serial: itemSerial, itemId, hue, amount: 1, where });
      }
      if (serial === this.player?.serial) this.checkMount();
    });
    on(0x77, (r) => this.seeMobile(this.readMobile(r, r.u32())));
    on(0x1d, (r) => {
      const serial = r.u32();
      this.mobiles.delete(serial);
      this.houses.delete(serial);
      this.forgetItem(serial);
      // What went may have been what we rode.
      if (this.walker.mounted) this.checkMount();
    });
    on(0x1c, (r) => {
      r.skip(4 + 2 + 1 + 2 + 2 + 30);
      const text = r.ascii(r.remaining);
      this.journal.push(text);
      this.systemMessages.push(text);
    });

    // Items
    const readContained = (r: PacketReader): ItemView => {
      const serial = r.u32();
      const itemId = r.u16() + r.u8();
      const amount = Math.max(1, r.u16());
      const x = r.u16();
      const y = r.u16();
      if (supports(this.version, ProtocolChange.dropGridIndex)) r.skip(1);
      const parent = r.u32();
      return { serial, itemId, hue: r.u16(), amount, where: { kind: 'container', parent, x, y } };
    };
    on(0x24, (r) => {
      const serial = r.u32();
      this.openContainers.add(serial);
      const gump = r.u16();
      // Gump 0x30 is a shop: the window is built from the prices that came just before it.
      if (gump === SHOP_GUMP) {
        if (this.priced) this.shop = { vendor: serial, wares: this.priced.wares };
        return;
      }
      // What is in it comes next; a spellbook's are its spells, unknown until they come.
      this.opening = serial;
      this.spellbooks.delete(serial);
      if (gump === SPELLBOOK_GUMP) this.spellWindows.add(serial);
      else this.spellWindows.delete(serial);
    });
    on(0x74, (r) => {
      const container = r.u32();
      // Like a real client: prices pair with the container's contents from the last item backwards.
      const contents = this.contentsOf(container).reverse();
      const wares: ShopLine[] = [];
      for (let count = r.u8(), i = 0; i < count; i++) {
        const price = r.u32();
        const name = r.ascii(r.u8()).replace(/\0+$/, '');
        const item = contents[i];
        if (item)
          wares.push({
            serial: item.serial,
            itemId: item.itemId,
            amount: item.amount,
            price,
            name,
          });
      }
      this.priced = { container, wares };
    });
    on(0x9e, (r) => {
      const vendor = r.u32();
      const offers: ShopLine[] = [];
      for (let count = r.u16(); count > 0; count--) {
        const serial = r.u32();
        const itemId = r.u16();
        r.skip(2);
        const amount = r.u16();
        const price = r.u16();
        offers.push({ serial, itemId, amount, price, name: r.ascii(r.u16()) });
      }
      this.sellOffers = { vendor, offers };
    });
    on(0x3b, () => void this.tradesEnded++);
    on(0x89, (r) => {
      // What a corpse wears: layer (sent one higher) and item, until a zero.
      const corpse = r.u32();
      const worn: { layer: number; serial: number }[] = [];
      for (
        let layer = r.u8();
        layer !== 0 && r.remaining >= 4;
        layer = r.remaining > 0 ? r.u8() : 0
      )
        worn.push({ layer: layer - 1, serial: r.u32() });
      this.corpseWear.set(corpse, worn);
    });
    on(0x3c, (r) => {
      const listed: ItemView[] = [];
      for (let count = r.u16(); count > 0; count--) listed.push(readContained(r));
      // A list of nothing names no container: it is of the one whose window just opened, now empty.
      const opened = this.opening;
      this.opening = undefined;
      if (listed.length === 0 && opened !== undefined) {
        if (this.spellWindows.has(opened)) this.spellbooks.set(opened, []);
        else for (const old of this.contentsOf(opened)) this.forgetItem(old.serial);
      }
      // The packet is the whole of a container, so what we knew of that container is replaced.
      const parents = new Set<number>();
      for (const item of listed)
        if (item.where.kind === 'container') parents.add(item.where.parent);
      for (const parent of parents) {
        if (this.spellWindows.has(parent)) this.spellbooks.set(parent, []);
        else for (const old of this.contentsOf(parent)) this.forgetItem(old.serial);
      }
      for (const item of listed) {
        // A spellbook's contents are not things: each is a spell, its number sent as an amount, and
        // its serial made from the number alone, the same in every book.
        const spells =
          item.where.kind === 'container' ? this.spellbooks.get(item.where.parent) : undefined;
        if (spells) spells.push(item.amount);
        else this.items.set(item.serial, item);
      }
    });
    on(0x25, (r) => {
      const item = readContained(r);
      this.items.set(item.serial, item);
    });
    on(0x2e, (r) => {
      const serial = r.u32();
      const itemId = r.u16() + r.u8();
      const layer = r.u8();
      const parent = r.u32();
      this.items.set(serial, {
        serial,
        itemId,
        hue: r.u16(),
        amount: 1,
        where: { kind: 'equipped', parent, layer },
      });
      if (parent === this.player?.serial) this.checkMount();
    });
    on(0xf3, (r) => {
      r.skip(2);
      const isMulti = r.u8() === 2;
      const serial = r.u32();
      const itemId = r.u16() + r.u8();
      const amount = Math.max(1, r.u16());
      r.skip(2);
      const where = { kind: 'world' as const, x: r.u16(), y: r.u16(), z: r.i8() };
      if (isMulti) {
        this.houses.set(serial, { multiId: itemId, x: where.x, y: where.y, z: where.z });
        return;
      }
      r.skip(1);
      this.items.set(serial, { serial, itemId, hue: r.u16(), amount, where });
    });
    on(0x1a, (r) => {
      // The high bits of the fixed fields say which of the others follow: an amount, a facing, a hue, flags.
      const rawSerial = r.u32();
      const itemId = r.u16() & 0x7fff;
      const amount = (rawSerial & 0x80000000) !== 0 ? Math.max(1, r.u16()) : 1;
      const rawX = r.u16();
      const rawY = r.u16();
      if ((rawX & 0x8000) !== 0) r.skip(1);
      const where = { kind: 'world' as const, x: rawX & 0x7fff, y: rawY & 0x3fff, z: r.i8() };
      const hue = (rawY & 0x8000) !== 0 ? r.u16() : 0;
      if ((rawY & 0x4000) !== 0) r.skip(1);
      const serial = rawSerial & 0x7fffffff;
      // A graphic from 0x4000 is a house or other multi, by its number above that.
      if (itemId >= 0x4000) {
        this.houses.set(serial, { multiId: itemId - 0x4000, x: where.x, y: where.y, z: where.z });
        return;
      }
      this.items.set(serial, { serial, itemId, hue, amount, where });
    });
    on(0x27, (r) => {
      this.lastLiftRejection = r.u8();
      this.holding = undefined;
    });
    on(0x88, (r) => {
      const serial = r.u32();
      const title = r.ascii(60);
      this.paperdolls.set(serial, { title, own: (r.u8() & 0x02) !== 0 });
    });

    // Vitals, combat and skills
    on(0xa1, (r) => {
      const serial = r.u32();
      const hitsMax = r.u16();
      const hits = r.u16();
      this.hitPoints.set(serial, { hits, hitsMax });
      if (this.player && serial === this.player.serial)
        Object.assign(this.player, { hits, hitsMax });
    });
    on(0xa2, (r) => {
      if (this.player && r.u32() === this.player.serial) {
        r.skip(2);
        this.player.mana = r.u16();
      }
    });
    on(0xa3, (r) => {
      if (this.player && r.u32() === this.player.serial) {
        r.skip(2);
        this.player.stam = r.u16();
      }
    });
    on(0xaa, (r) => {
      const serial = r.u32();
      this.fighting = serial === 0 ? undefined : serial;
    });
    on(0x0b, (r) => void this.damageSeen.push({ serial: r.u32(), amount: r.u16() }));
    on(0xaf, (r) => {
      const serial = r.u32();
      this.deaths.add(serial);
      this.mobiles.delete(serial);
    });
    on(0x2c, () => (this.dead = true));
    on(0x3a, (r) => {
      const type = r.u8();
      const single = type === 0xff || type === 0xdf;
      const hasCap = (type >= 1 && type <= 3) || type === 0xdf;
      while (r.remaining >= 2) {
        const wireId = r.u16();
        if (!single && wireId === 0) break;
        const value = r.u16();
        r.skip(2);
        const lock = r.u8();
        if (hasCap) r.skip(2);
        this.skills.set(single ? wireId : wireId - 1, { value: value / 10, lock });
        if (single) break;
      }
    });

    // Targeting, effects and gumps
    on(0x6c, (r) => {
      const kind = r.u8();
      const id = r.u32();
      this.targetCursor = { id, kind, mood: r.u8() };
    });
    const effect: Handler = (r) => {
      const kind = r.u8();
      const source = r.u32();
      const target = r.u32();
      this.effects.push({ kind, graphic: r.u16(), source, target });
    };
    on(0x70, effect);
    on(0xc0, effect);
    on(0x54, (r) => {
      r.skip(1);
      this.sounds.push(r.u16());
    });
    // A gump, plain (0xB0) or compressed (0xDD): kept as the same layout and lines either way.
    for (const id of [0xb0, 0xdd])
      on(id, (r) => {
        const { serial, typeId, layout, lines } = readGumpBody(id, r);
        this.gumps.set(serial, { typeId, layout, lines: [...lines] });
      });

    // Speech and labels
    on(0xae, (r) => {
      const serial = r.u32();
      r.skip(2);
      const type = r.u8();
      r.skip(2 + 2 + 4);
      const name = r.ascii(30);
      const text = r.unicodeNull();
      if (type === 6) {
        this.labels.set(serial, text);
      } else {
        this.heard.push({ serial, name, type, text });
        this.journal.push(name + ': ' + text);
      }
    });
    on(0xc1, (r) => {
      const serial = r.u32();
      r.skip(2);
      const type = r.u8();
      r.skip(2 + 2);
      const cliloc = r.u32();
      // A label names something; anything else is a message in the client's own words.
      if (type === 6) return void this.labels.set(serial, cliloc);
      this.clilocs.push(cliloc);
      r.skip(Math.min(30, r.remaining));
      const args = r.remaining >= 2 ? r.bytes().toString('utf16le').replace(/\0.*$/s, '') : '';
      this.clilocMessages.push({ serial, cliloc, type, args });
    });
    on(0x17, (r) => {
      // Each entry is a bar's colour (1 green for poison, 2 yellow) and whether it is on.
      const serial = r.u32();
      for (let count = r.u16(); count > 0 && r.remaining >= 3; count--) {
        const colour = r.u16();
        const bar = colour === 1 ? this.poisoned : colour === 2 ? this.yellowed : undefined;
        if (r.u8() > 0) bar?.add(serial);
        else bar?.delete(serial);
      }
    });
    on(0xcc, (r) => {
      // The client's own words with something before or after them: read as 0xC1, and the affix kept.
      const serial = r.u32();
      r.skip(2);
      const type = r.u8();
      r.skip(2 + 2);
      const cliloc = r.u32();
      const prepend = (r.u8() & 1) !== 0;
      r.skip(30);
      const affix = cString(r, 'latin1');
      const args = r.unicodeNull();
      if (type === 6) this.labels.set(serial, cliloc);
      else this.clilocs.push(cliloc);
      this.affixed.push({ serial, cliloc, affix, prepend, args });
    });

    // Secure trades
    on(0x6f, (r) => {
      const action = r.u8();
      if (action === 0) {
        const them = r.u32();
        const mine = r.u32();
        const theirs = r.u32();
        const name = r.u8() !== 0 ? r.ascii(30) : '';
        this.trades.set(mine, {
          with: them,
          name,
          mine,
          theirs,
          accepted: false,
          theirsAccepted: false,
          offered: undefined,
          ledger: undefined,
        });
        return;
      }
      const box = r.u32();
      const trade = this.trades.get(box);
      if (!trade) return;
      if (action === 1) {
        // Over: the window goes, and what was shown in its boxes with it.
        this.trades.delete(box);
        for (const side of [trade.mine, trade.theirs])
          for (const item of this.contentsOf(side)) this.forgetItem(item.serial);
      } else if (action === 2) {
        trade.accepted = r.u32() !== 0;
        trade.theirsAccepted = r.u32() !== 0;
      } else if (action === 3) trade.offered = { gold: r.u32(), platinum: r.u32() };
      else if (action === 4) trade.ledger = { gold: r.u32(), platinum: r.u32() };
    });

    // What is read and written: prompts, the hue picker, books, bulletin boards, maps
    on(0xc2, (r) => {
      const serial = r.u32();
      this.prompt = { serial, id: r.u32() };
    });
    on(0x95, (r) => {
      const id = r.u32();
      r.skip(2);
      this.huePicker = { id, graphic: r.u16() };
    });
    on(0xd4, (r) => {
      const serial = r.u32();
      r.skip(1);
      const writable = r.u8() !== 0;
      const pageCount = r.u16();
      const title = counted(r, r.u16());
      const author = counted(r, r.u16());
      this.books.set(serial, { writable, pageCount, title, author, pages: new Map() });
    });
    on(0x66, (r) => {
      const book = this.books.get(r.u32());
      for (let count = r.u16(); count > 0 && r.remaining >= 4; count--) {
        const page = r.u16();
        const lines: string[] = [];
        for (let left = r.u16(); left > 0 && r.remaining > 0; left--)
          lines.push(cString(r, 'utf8'));
        book?.pages.set(page, lines);
      }
    });
    on(0x71, (r) => {
      const action = r.u8();
      const serial = r.u32();
      if (action === 0) {
        this.boards.set(serial, { name: counted(r, 30), messages: new Map() });
        return;
      }
      if (action !== 1 && action !== 2) return;
      let board = this.boards.get(serial);
      if (!board) this.boards.set(serial, (board = { name: '', messages: new Map() }));
      const message = r.u32();
      // A message's line in the list says which it answers; the message whole does not.
      const thread = action === 1 ? r.u32() : board.messages.get(message)?.thread;
      const [poster, subject, time] = [counted(r, r.u8()), counted(r, r.u8()), counted(r, r.u8())];
      const view: BoardMessageView = {
        thread,
        poster,
        subject,
        time,
        lines: action === 1 ? board.messages.get(message)?.lines : [],
        look: action === 1 ? board.messages.get(message)?.look : undefined,
      };
      if (action === 2) {
        const [body, hue] = [r.u16(), r.u16()];
        const worn: { graphic: number; hue: number }[] = [];
        for (let count = r.u8(); count > 0; count--) worn.push({ graphic: r.u16(), hue: r.u16() });
        view.look = { body, hue, worn };
        for (let count = r.u8(); count > 0; count--) view.lines?.push(counted(r, r.u8()));
      }
      board.messages.set(message, view);
    });
    for (const id of [0x90, 0xf5])
      on(id, (r) => {
        const serial = r.u32();
        r.skip(2);
        const bounds: MapView['bounds'] = [r.u16(), r.u16(), r.u16(), r.u16()];
        const [width, height] = [r.u16(), r.u16()];
        const facet = id === 0xf5 ? r.u16() : undefined;
        this.maps.set(serial, { bounds, width, height, facet, pins: [], editable: false });
      });
    on(0x56, (r) => {
      // What is done to an open map's pins: one added (1), all taken off (5), or whether it may be drawn on (7).
      const map = this.maps.get(r.u32());
      const command = r.u8();
      const number = r.u8();
      if (!map) return;
      if (command === 1) map.pins.push({ x: r.u16(), y: r.u16() });
      else if (command === 5) map.pins = [];
      else if (command === 7) map.editable = number !== 0;
    });

    // The client's own windows: chat, a profile, the icons by the status bar
    on(0xb2, (r) => {
      const number = r.u16();
      const language = r.ascii(4);
      this.chat.push({ number, language, param1: r.unicodeNull(), param2: r.unicodeNull() });
    });
    on(0xb8, (r) => {
      const serial = r.u32();
      const header = cString(r, 'latin1');
      const footer = r.unicodeNull();
      this.profiles.set(serial, { header, footer, body: r.unicodeNull() });
    });
    on(0xdf, (r) => {
      r.skip(4);
      const icon = r.u16();
      // A 1 says the icon is being added, and what it is follows; a 0 takes it away.
      if (r.u16() === 0) return void this.buffs.delete(icon);
      r.skip(4 + 2 + 2 + 4);
      const seconds = r.u16();
      r.skip(3);
      const title = r.u32();
      const secondary = r.u32();
      r.skip(4);
      // What fills the description's blanks, if anything does: after a tab, in little-endian UTF-16 to a NUL.
      let args: string | undefined;
      if (r.u16() !== 0) {
        r.skip(2);
        const text = r.bytes(r.remaining & ~1).toString('utf16le');
        args = (text.split('\0')[0] ?? '').replace(/^\t/, '');
      }
      this.buffs.set(icon, { icon, title, secondary, seconds, args });
    });

    // The world about us: weather, music, the arrow to a quarry, houses' designs, ships under way
    on(0x65, (r) => (this.weather = { type: r.u8(), density: r.u8(), temperature: r.i8() }));
    on(0x6d, (r) => {
      const song = r.u16();
      // 0x1FFF stops the music.
      this.music = song === 0x1fff ? undefined : song;
      if (song !== 0x1fff) this.musicPlayed.push(song);
    });
    on(0xba, (r) => {
      const active = r.u8() !== 0;
      const [x, y] = [r.u16(), r.u16()];
      // From High Seas on, what it points at comes too.
      const serial = r.remaining >= 4 ? r.u32() : undefined;
      this.questArrow = active ? { x, y, serial } : undefined;
    });
    on(0xd8, (r) => {
      r.skip(2);
      const house = r.u32();
      const revision = r.u32();
      const pieces = r.u16();
      r.skip(2);
      this.houseDesigns.set(house, { revision, pieces, blocks: r.u8() });
      this.houseRevisions.set(house, revision);
    });
    on(0xf6, (r) => {
      // A ship's step: it and everything aboard are where the packet says, moved together.
      const serial = r.u32();
      const speed = r.u8();
      const moving = r.u8();
      const facing = r.u8();
      const to = { x: r.u16(), y: r.u16(), z: r.i16() };
      const ship = this.houses.get(serial);
      const by = ship ? { dx: to.x - ship.x, dy: to.y - ship.y } : undefined;
      if (ship) Object.assign(ship, to);
      this.shipMoves.push({ serial, speed, moving, facing });
      for (let count = r.u16(); count > 0 && r.remaining >= 10; count--) {
        const aboard = r.u32();
        const at = { x: r.u16(), y: r.u16(), z: r.i16() };
        if (aboard === this.player?.serial) {
          // We are carried with it: our steps are not started again, as they are when the server places us.
          if (by) this.walker.carry(by.dx, by.dy, at.z);
          else if (this.walker.unconfirmedSteps === 0)
            this.walker.carry(at.x - this.walker.x, at.y - this.walker.y, at.z);
          continue;
        }
        const mobile = this.mobiles.get(aboard);
        if (mobile) Object.assign(mobile, at);
        const item = this.items.get(aboard);
        if (item?.where.kind === 'world') item.where = { kind: 'world', ...at };
      }
    });

    return handlers;
  }

  /**
   * Drops what is too far away to be on screen, as a real client does. The
   * server does not send removals for things a teleport leaves behind.
   */
  private forgetDistant(x: number, y: number): void {
    const far = (ox: number, oy: number): boolean =>
      Math.abs(ox - x) > VIEW_RANGE || Math.abs(oy - y) > VIEW_RANGE;
    for (const mobile of [...this.mobiles.values()]) {
      if (far(mobile.x, mobile.y)) {
        this.mobiles.delete(mobile.serial);
        for (const item of this.equipment(mobile.serial)) this.items.delete(item.serial);
      }
    }
    for (const item of this.groundItems()) {
      if (item.where.kind === 'world' && far(item.where.x, item.where.y))
        this.forgetItem(item.serial);
    }
  }

  /** Tells the walker whether we ride: whether the server has something on our mount layer. */
  private checkMount(): void {
    const me = this.player?.serial;
    let mounted = false;
    if (me !== undefined)
      for (const item of this.items.values())
        if (
          item.where.kind === 'equipped' &&
          item.where.parent === me &&
          item.where.layer === MOUNT_LAYER
        ) {
          mounted = true;
          break;
        }
    this.walker.mounted = mounted;
  }

  /** Forgets an item and anything we knew to be inside it. */
  private forgetItem(serial: number): void {
    if (!this.items.delete(serial)) return;
    this.openContainers.delete(serial);
    for (const item of this.contentsOf(serial)) this.forgetItem(item.serial);
  }
}
