import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  Sheet,
  askSheet,
  askThen,
  confirm,
  confirmSheet,
  confirmThen,
  defaultTheme,
  previews,
  sample,
  windowKind,
} from '../_ui/index.ts';
import { sayCliloc } from '../people/_people.ts';
import type { Houses } from '../housing/houses.ts';
import type { Parties } from '../social/parties.ts';
import { shipsAreEnemies } from './_cannons.ts';
import {
  ACCESS_LEVELS,
  BOAT_TYPES,
  DAMAGE_LEVELS,
  EMERGENCY_CLOTH,
  EMERGENCY_MINUTES,
  EMERGENCY_WOOD,
  FADE_MS,
  MOST_COATS,
  NEW_ACCESS,
  accessOf,
  accessRank,
  boatType,
  damageLevel,
  damageStage,
  firstPaint,
  isScuttled,
  multiOf,
  paintedHue,
  permanentRepair,
  roleOf,
  sailingSpeed,
  turned,
  ACCESS_WORDS,
  type Access,
  type AccessLevel,
  type BoatType,
  type FittingRole,
  type Paint,
  type PartyAccess,
  WATER_LAND,
  inWaters,
  isWaterStatic,
  watersOf,
} from './_ships.ts';

export { BOAT_TYPES } from './_ships.ts';

/**
 * Ships: the boats of before High Seas in every era, and from High Seas its
 * rowboat and galleons and its way of sailing.
 *
 * ## Before High Seas
 *
 * A ship deed (from a shipwright) is used on water: the ship stands there,
 * facing north, if every tile of it is open water clear of anything else, on
 * Felucca or Trammel, or on Tokuno from Samurai Empire (only Ilshenar and
 * Malas refuse one). "Where do you wish to place the ship?" is shown over
 * its user's head before Samurai Empire, as a line from the server from it
 * on. Its owner gets two ship keys, one in the pack and one
 * in the bank; its planks are locked to them.
 *
 * Anyone aboard speaks to the tillerman: "forward", "back", "left", "right"
 * and the four diagonals, at full speed (a tile every quarter second ahead,
 * every half second otherwise), "slow" ones at half that, "… one" for a
 * single step, "stop" (or "furl sail"), "unfurl sail", "turn right",
 * "turn left", "come about", "drop anchor", "raise anchor", and from its
 * owner "set name", "remove name"; "name" asks it. A ship stops where it
 * would leave the water or run into anything, and turns only where it fits.
 * Whoever and whatever is aboard goes with it.
 *
 * A plank is opened and shut from aboard (shut only with nobody and nothing
 * on it); from ashore it opens if unlocked, and once open takes whoever uses
 * it aboard, with the pets beside them. One aboard who walks onto an
 * open plank steps ashore: onto the first open ground out beyond it, up to
 * six tiles off. A ship key locks and unlocks a plank. The hold is a
 * container that opens only aboard, and not while the ship moves. Whoever
 * holds a key to it, ashore, may dry dock an empty ship lying at anchor
 * (1010570) by using the tillerman (from High Seas its owner alone, from the
 * tillerman's menu): it becomes an item in the pack, to be placed again
 * as a deed is. Used from aboard, the tillerman asks its owner its name
 * (502580), and growls at anyone else. An anchored ship neither sails nor
 * turns. A ship key is a mark to recall to: the ship, a step astern of its
 * middle.
 *
 * A ship lasts thirteen days from when it was last used: a plank or a rope
 * used, a step sailed, its helm taken, or a player aboard, makes it as new.
 * From Age of Shadows its tillerman shows under his name how worn it is
 * ("This structure is like new." to "This structure is in danger of
 * collapsing.", 1043010 to 1043015), and from High Seas how damaged
 * ("State: Pristine", 1116580 on). When its time is up, with no player aboard
 * and not under way, it goes down: its tillerman cries out five times, five
 * seconds apart (1007168 to 1007172), and it is gone with all that is on
 * it. The ship is not seen to settle lower in the water as it goes. A
 * ship whose owner's character is deleted is abandoned for them: nobody may
 * dock or sail it again, and five minutes later it goes down.
 *
 * A map with a course plotted on it (its pins), given to the tillerman by
 * one aboard, is the ship's course ("A map!"; 502575 for a blank one, 502576
 * for one with no pins), and the map is handed back. "start" sails it from
 * the first nav point, "continue" from the one it is bound for, "goto 3"
 * from the third, "single 3" to the third and no further; "nav" asks which
 * it is bound for. It makes for each point the nearest of the eight ways at
 * full speed ahead, coming about first where the point lies abeam or astern,
 * and says each it reaches and when the course is done. From High Seas a
 * galleon's pilot takes a map from its crew so too.
 *
 * A ship keeps to its waters: Britannia but for sixteen tiles at its edges,
 * the Lost Lands' seas to its east, and a stretch further east; Tokuno but for sixteen tiles at its edges; it cannot
 * sail off them.
 *
 * The serpent pillars (placed by the world's decoration) carry ships to the far seas and back: when someone aboard a
 * ship within ten tiles of one says its word ("doracron", "sueacron"), and
 * nothing else, the ship is taken, with all aboard, to a place in the sea it
 * leads to where it fits, tried five times; if none will do, the tillerman
 * refuses ("Ar, I refuse to take that matey through here!"). A pillar staff
 * have made inactive does nothing but have the tillerman say so. A ship keeps
 * its height (the sea's is the same everywhere the pillars lead).
 *
 * ## High Seas (Publish 68, October 2010, and the publishes after it)
 *
 * - **The ships.** Beside the six boats, the rowboat and four galleons: the
 *   Gargoyle and Tokuno galleons (sold at the Sea Market, game/features/sea-market/index.ts),
 *   the Orc galleon (High Seas' pirates' reward) and the Britannian galleon
 *   (Publish 69.5, the Britain Library's Britannia's Waters section's
 *   reward). A deed asks first which way the ship should face. A player has
 *   one ship on the water at a time (1116758), but for rowboats.
 * - **The rowboat** is placed from the water's edge or from another ship,
 *   and its deed is kept: placing another takes away the last that nobody is
 *   in. It sails slowly, anyone may board it by its rope, and dry docked it
 *   is gone.
 * - **A galleon** stands with its fittings: its wheel, its ropes (mooring
 *   lines), its cargo hold, its cannons' pads (where its cannons stand:
 *   cannons.ts), and its pilot, who answers for it as a tillerman does.
 *   Its owner is given a ship rune in the pack and one in the bank
 *   (1149580, 1149581; into the hold if there is no room, 1149577, 1149579); a rune
 *   leads to the deck wherever the ship is (1116767 if it is gone, 1149569
 *   in dry dock, 1116617 to one it does not let aboard). A harbor master
 *   makes another for 100 gold from the bank (1149580), or for a boat of
 *   before a key; and abandons a ship for its owner, which sinks five
 *   minutes later (1150111).
 * - **Security**: a galleon's captain (its owner, and staff) sets who may
 *   board it (a passenger), command and pilot it (crew), open its hold (an
 *   officer) and change its security (a captain): for anyone, for the
 *   party it is in (always, only while the captain leads it, or never),
 *   for the captain's guild, and for each character by name, whose denial
 *   stands against the rest; another character on an account with access
 *   is a passenger. The pilot's Security Settings show the game's Passenger
 *   and Crew Manifest; a player is given a level by name from their own
 *   menu's Ship Access (1116566), offered to the owner aboard, or from the
 *   manifest's access list.
 * - **Sailing**: the anchor orders are gone; "start tracking" points to the
 *   nearest other ship within 200 tiles, and "stop tracking" stops. One who
 *   may command it pilots it from its wheel (a galleon's), its tillerman (a
 *   boat of before) or its rudder (a rowboat's): the ship is their mount, so
 *   the client steers it by the mouse (0xBF 0x33), and their own steps steer
 *   it too. Spoken orders are not taken while it is piloted. A step of a
 *   tile glides on the screens of clients from 7.0.9.0 (0xF6); older ones
 *   see it as before. Its hold may be opened while it sails (Publish 68.2).
 * - **Durability**: every ship has hit points (25,000 for a boat of before
 *   and a rowboat; 100,000 to 200,000 for a galleon) and is Pristine,
 *   Slightly, Moderately, Heavily or Severely damaged (a galleon showing it);
 *   moderately damaged or worse it makes a tile a second, and below a
 *   quarter it is scuttled (1116687) and will not sail or be piloted. On
 *   Trammel nothing scuttles a ship (Publish 68.3). Emergency repairs
 *   (55 cloth, 25 lumber) let a scuttled ship sail for six minutes;
 *   permanent repairs near land or a dock use lumber and cloth from the pack
 *   and the hold, less for a carpenter and a tailor. A ship is dry docked
 *   only Pristine (1116324) and with no cannon loaded (1116323), from its
 *   tillerman's or pilot's menu ashore, or from a dockmaster within 100
 *   tiles of it for 2,500 gold; its cannons are stowed with it, and stand on
 *   their pads again when it is put back on the water.
 * - **Enemies**: anywhere but under Trammel's rules every ship is every
 *   other's enemy and everyone's; under them a ship of nobody's or of a
 *   creature's (a pirate's) is anyone's, and a player's ship is not another
 *   player's, nor theirs unless they may harm its owner. A scuttled galleon
 *   may be boarded by its enemies; its hold is open to all, and a pirate's
 *   or a merchant's always (Publish 68.2).
 * - **Paint**: a galleon has a colour of its own; boat paint (from the boat
 *   painter) lays a coat over it, darker with each of four, each fading in
 *   two weeks; permanent paint changes its own colour, the remover takes the
 *   paint off. Only its captain paints it.
 *
 * Only a client that knows 0xF6 (from 7.0.9.0) is sent it; a Britannian
 * galleon shows its second stage of damage to the end, as the client has no
 * third; a dockmaster takes the fee he asks.
 *
 * Kept in the system's store, by the ship's serial: its kind, facing, parts,
 * key, name, owner, hit points, security and paint, and when it was last
 * used. A galleon's pilot is saved with the world's creatures and found
 * again when the server starts; one who is missing is made again, as he
 * looked. Offered as "boats".
 */

const HOLD = [0x3eae, 0x3e65, 0x3eb9, 0x3e93];
const TILLER = [0x3e4e, 0x3e55, 0x3e4b, 0x3e50];
/** Planks by facing: starboard and port, shut and open. */
const PLANKS: readonly {
  starboard: [shut: number, open: number];
  port: [shut: number, open: number];
}[] = [
  { starboard: [0x3eb2, 0x3ed4], port: [0x3eb1, 0x3ed5] },
  { starboard: [0x3e85, 0x3e84], port: [0x3e8a, 0x3e89] },
  { starboard: [0x3eb1, 0x3ed5], port: [0x3eb2, 0x3ed4] },
  { starboard: [0x3e8a, 0x3e89], port: [0x3e85, 0x3e84] },
];
const TRAMMEL = 1;
/** How near a serpent pillar its word is heard. */
const PILLAR_RANGE = 10;
const PILLAR_TRIES = 5;
const DECAY_MS = 13 * 24 * 3600 * 1000;
/** How worn a ship is said to be, from so many thousandths of its thirteen days gone. */
const WEAR: readonly (readonly [thousandths: number, cliloc: number])[] = [
  [923, 1043015], // This structure is in danger of collapsing.
  [711, 1043014], // This structure is greatly worn.
  [500, 1043013], // This structure is fairly worn.
  [289, 1043012], // This structure is somewhat worn.
  [77, 1043011], // This structure is slightly worn.
];
/** What a ship's tillerman cries as it goes down, each five seconds after the last. */
const SINKING_CRIES = [1007168, 1007169, 1007170, 1007171, 1007172];
/** The item that stands for a ship on its pilot's mount layer, which the client knows as steering one. */
export const BOAT_MOUNT = 0x3e96;
/** How far a dockmaster finds a ship to dry dock, and what it asks. */
const DOCKMASTER_RANGE = 100;
export const DOCKING_FEE = 2500;
/** A harbor master's price for a ship rune or a ship key, from the bank. */
const RUNE_FEE = 100;
const ABANDON_MINUTES = 5;
/** How far "start tracking" looks for other ships. */
const TRACKING_RANGE = 200;
/** How near land or a dock a ship must be for permanent repairs. */
const REPAIR_RANGE = 12;
/** What mends a ship: lumber (boards and logs, of any wood) and cloth (cut or not). */
const LUMBER: ReadonlySet<number> = new Set([0x1bd7, 0x1bda, 0x1bdd, 0x1be0]);
const CLOTH: ReadonlySet<number> = new Set([
  0x1766, 0x1767, 0x175d, 0x175e, 0x175f, 0x1760, 0x1761, 0x1762, 0x1763, 0x1764, 0x1765, 0x1768,
]);

interface BoatData {
  type: number;
  facing: number;
  tiller: number;
  hold: number;
  planks: [starboard: number, port: number] | [];
  key: number;
  name?: string;
  anchored?: boolean;
  owner: number;
  lastUsed: number;
  /** From High Seas: its hit points, if it has lost any. */
  hits?: number;
  /** The course plotted on the last map its tillerman (or pilot) was given: the facet, and each nav point in the world; and the nav point it is bound for (none, -1). */
  course?: { map: number; points: [x: number, y: number][] };
  nav?: number;
  /** A galleon's or a rowboat's lasting number, which its runes and its docked form know it by. */
  id?: number;
  /** A galleon's pilot, as he looks, and where he stands from the ship's middle, as it faces. */
  pilot?: PilotLook;
  access?: Access;
  paint?: Paint;
  /** Until when emergency repairs hold it together, in milliseconds since 1970. */
  propped?: number;
  /** When an abandoned ship sinks. */
  abandoned?: number;
}

interface PilotLook {
  name: string;
  body: number;
  hue: number;
  wears: [graphic: number, layer: number, hue: number][];
  at: [x: number, y: number, z: number];
}

/** What the tillerman is told: a step's direction relative to the bow (or, piloted, the way to go), how fast, and the client's speed. */
interface Order {
  relative: number;
  seconds: number;
  once?: boolean;
  /** Piloted: the way to go, whatever the ship faces. */
  heading?: number;
  /** For High Seas' speeds: full speed, and not ahead. */
  fast?: boolean;
}

type MenuEntry = { cliloc: number; range: number; run: () => void };

/** What the boats system asks of High Seas' cannons (cannons.ts). */
interface ShipCannons {
  /** A ship has turned, or shows another stage of damage: its cannons point and look anew. */
  shipChanged(ship: number): void;
  /** A ship is gone: its cannons with it. */
  shipGone(ship: number): void;
  /** A ship's cannons, by serial. */
  of(ship: number): number[];
  /** Whether any of a ship's cannons is charged, loaded or primed. */
  loaded(ship: number): boolean;
  /** A ship's cannons taken off it for its dry docked form, and what was in them put somewhere (a bank) if said. */
  stow(ship: number, emptyInto?: Thing): unknown[];
  /** A ship's cannons put back on its pads as they were stowed. */
  restore(ship: number, stowed: readonly unknown[]): void;
}

export interface Boats {
  useDeed(deed: Thing, by: Being): void;
  useDocked(docked: Thing, by: Being): void;
  usePlank(plank: Thing, by: Being): void;
  useTiller(tiller: Thing, by: Being): void;
  useKey(key: Thing, by: Being): void;
  /** What a named ship's tillerman is called: "the tiller man of the ~1_SHIP_NAME~". Nothing for one of a ship with no name. */
  tillerLook(tiller: Thing): { cliloc: number; args: string } | undefined;
  /** What a boat of before's tillerman shows under his name: how worn the ship is ("This structure is like new." to "in danger of collapsing."), and from High Seas how damaged ("State: Pristine"). */
  tillerTooltip(tiller: Thing): { cliloc: number }[];
  /** The same for a galleon's pilot; nothing for anyone else. */
  beingTooltip(who: Being): { cliloc: number }[];
  /** Whether a thing is a ship's hold, and if so whether it may be used now. */
  holdProblem(hold: Thing, by: Being): string | number | undefined;
  /** The ship someone stands on, by its serial. */
  shipOf(who: Being): number | undefined;
  /** High Seas: a galleon's wheel, a rowboat's rudder: piloting. */
  useWheel(wheel: Thing, by: Being): void;
  /** A map given to a tillerman (by its thing): the ship's course, if the map has one. Never takes the map. */
  giveMap(tiller: Thing, map: Thing, by: Being): boolean;
  /** High Seas: a galleon's or a rowboat's rope: boarding, or going ashore. */
  useLine(line: Thing, by: Being): void;
  /** High Seas: a piece of a galleon's hold opens the hold. */
  useHoldPiece(piece: Thing, by: Being): void;
  /** High Seas: boat paint and the remover. */
  usePaint(paint: Thing, by: Being): void;
  /** High Seas: mouse steering from one piloting a ship (0xBF 0x33). */
  steer(who: Being, direction: number, speed: number): void;
  /** A rune or a ship key: where it leads to now (a galleon's deck), or why it leads nowhere; nothing for anything else. */
  travelMark(thing: Thing, who: Being): Spot | number | undefined;
  /** Harms a ship (High Seas' cannons): so many hit points, from someone or nothing. */
  damage(ship: number, amount: number, by?: Being): void;
  /** What a ship is and where: its kind, the way it faces (0 north to 3 west), its owner and its middle. */
  shipInfo(ship: number):
    | {
        type: BoatType;
        facing: number;
        owner: number;
        map: number;
        x: number;
        y: number;
        z: number;
      }
    | undefined;
  /** How far someone is trusted aboard a ship. */
  levelFor(ship: number, who: Being): AccessLevel;
  /** High Seas: whether a ship is the enemy of another ship (by its serial) or of someone, to fire on and to board once scuttled. */
  isEnemy(ship: number, other: Being | number): boolean;
  /** Whether a ship is near enough land, or a dock, to be mended for good or to have cannons put aboard. */
  nearShore(ship: number): boolean;
  /** Everyone aboard a ship who is in the game. */
  aboard(ship: number): Being[];
  /** A ship's hold, by its serial. */
  holdOf(ship: number): number | undefined;
  /** A ship by its serial or by any of its parts: its serial. */
  find(serialOrPart: number): number | undefined;
  menu(viewer: Being, target: Being): MenuEntry[];
  thingMenu(viewer: Being, thing: Thing): MenuEntry[];
  status(): unknown;
}

// ---- the windows (High Seas) -------------------------------------------------------------

/** The security windows (the settings, the access list, a level granted): one of their own, each taking the other's place. */
const SECURITY_WINDOW = windowKind(0x5303, import.meta.url, 'ship security');
/** Which way a ship is to face as it is placed. */
const SHIP_FACING_WINDOW = windowKind(0x5304, import.meta.url, 'ship facing');
/** A ship's new name. */
const SHIP_NAME_WINDOW = windowKind(0x5305, import.meta.url, 'ship name');
/** Resetting security, dry docking and abandoning a ship, each asked first. */
const SHIP_CONFIRM = windowKind(0x5306, import.meta.url, 'ship confirmation');

/**
 * High Seas' placement window (1116329), as the game sends it: on a 220 by 170
 * frame, WEST and NORTH, then SOUTH and EAST, two by two, numbered 1 to 4;
 * each the ship's facing (3, 0, 2 and 1).
 */
export function shipPlacementSheet(): Sheet<number> {
  const sheet = new Sheet<number>({
    width: 220,
    height: 170,
    frame: 0x13be,
    kind: SHIP_FACING_WINDOW,
    at: [0, 0],
  })
    .panel(10, 10, 200, 150, 0xbb8)
    .cliloc(20, 20, 180, 70, 1116329, { back: true }); // Select the ship direction for placement.
  (
    [
      [55, 100, 1116330, 20, 3], // WEST
      [150, 100, 1116331, 115, 0], // NORTH
      [55, 125, 1116332, 20, 2], // SOUTH
      [150, 125, 1116333, 115, 1], // EAST
    ] as const
  ).forEach(([x, y, cliloc, at, facing], i) =>
    sheet.cliloc(x, y, 50, 25, cliloc).button(at, y, facing, [0xfa5, 0xfa7], { id: i + 1 }),
  );
  return sheet;
}

/** The client's words 1150112. */
const ABANDON_WARNING =
  'WARNING: Your ship and all items aboard it or in its cargo hold will be deleted if you continue. Make certain you wish to abandon your ship before proceeding. Are you sure you wish to abandon your ship?';

/** A ship's question, OKAY or CANCEL, in the shard's theme. */
const shipConfirm = (title: string, text: string) => ({
  title,
  text,
  kind: SHIP_CONFIRM,
  theme: defaultTheme(),
});

// The colours of the manifest's words, as the game has them (15-bit).
const LABEL = 0x7fff;
const NO_HUE = 0x3def;
const LEVEL_HUES: Readonly<Record<AccessLevel, number>> = {
  none: 0x5ef7,
  denied: 0x7ce7,
  passenger: 0x1cff,
  crew: 0x1fe7,
  officer: 0x7fe7,
  captain: 0x7de7,
};
/** The levels as the game numbers them in its windows: N/A 0, deny 1, passenger 2, crew 3, officer 4, captain 5. */
const LEVEL_NUMBERS: readonly AccessLevel[] = [
  'none',
  'denied',
  'passenger',
  'crew',
  'officer',
  'captain',
];

/** The ship and its owner, at the head of each of the manifest's windows. */
export interface Manifest {
  ship?: string;
  owner?: string;
}

/** The manifest's frame (320 by 385) and head: its title, the ship's name ("unnamed ship") and its owner's ("Unknown"). */
function manifestSheet<T>(head: Manifest): Sheet<T> {
  return new Sheet<T>({
    width: 320,
    height: 385,
    frame: 0xa3c,
    kind: SECURITY_WINDOW,
    at: [100, 100],
  })
    .cliloc(10, 10, 300, 18, 1149724, 0x7fef) // <CENTER>Passenger and Crew Manifest</CENTER>
    .cliloc(10, 38, 75, 18, 1149761, LABEL) // Ship:
    .text(80, 38, head.ship || 'unnamed ship', 0x53)
    .cliloc(10, 56, 75, 18, 1149762, LABEL) // Owner:
    .text(80, 56, head.owner || 'Unknown', 0x53);
}

/** What Security Settings' buttons stand for: a level for anyone, a party or a guild; who a party counts; the access list. */
export type SecurityPress =
  { field: 'public' | 'party' | 'guild'; level: AccessLevel } | { counts: PartyAccess } | 'list';

/**
 * Security Settings, as the game sends it: who a party counts (Never, When I
 * am Party Leader, When I am a Party Member; 1001 to 1003, the one in force
 * unpressable), the access anyone, the captain's party and guild has, each
 * a page of its five levels (1100, 1200 and 1300 on, by the level's number),
 * and ACCESS LIST (2000).
 */
export function securitySheet(
  access: Pick<Access, 'public' | 'party' | 'partyCounts' | 'guild'>,
  head: Manifest = {},
): Sheet<SecurityPress> {
  const sheet = manifestSheet<SecurityPress>(head);
  const choice = (x: number, y: number, now: boolean, value: SecurityPress, id: number): void =>
    void (now ? sheet.picture(x, y, 0xfa6) : sheet.button(x, y, value, [0xfa5, 0xfa7], { id }));
  sheet.cliloc(10, 79, 300, 18, 1149743, LABEL); // Party membership modifies access to this ship:
  (
    [
      ['never', 1149778], // Never
      ['leader', 1149744], // When I am Party Leader
      ['members', 1149745], // When I am a Party Member
    ] as const
  ).forEach(([counts, cliloc], i) => {
    choice(55, 97 + i * 18, access.partyCounts === counts, { counts }, 1001 + i);
    sheet.cliloc(90, 99 + i * 18, 210, 18, cliloc, LABEL);
  });
  const fields = [
    ['public', 1149731, 156], // Public Access:
    ['party', 1149732, 173], // Party Access:
    ['guild', 1149733, 191], // Guild Access:
  ] as const;
  fields.forEach(([field, cliloc, y], i) => {
    sheet.cliloc(10, y + 2, i === 0 ? 125 : 150, 18, cliloc, LABEL);
    sheet.turn(140, y, i + 2, [0xfa5, 0xfa7]);
    sheet.cliloc(175, y + 2, 125, 18, ACCESS_WORDS[access[field]], LEVEL_HUES[access[field]]);
  });
  sheet.cliloc(195, 357, 100, 18, 1149734, LABEL); // ACCESS LIST
  sheet.button(160, 355, 'list', [0xfa5, 0xfa7], { id: 2000 });
  // A page of levels for each: N/A, passenger, crew, officer and deny, in that order down it.
  fields.forEach(([field, cliloc], i) => {
    const x = 30 + i * 40;
    sheet.page(i + 2);
    sheet.panel(x, 215, 190, 130, 0xa3c);
    sheet.cliloc(x + 50, 220, 100, 18, cliloc, LABEL);
    (['none', 'passenger', 'crew', 'officer', 'denied'] as const).forEach((level, row) => {
      const now = access[field] === level;
      choice(
        x + 10,
        243 + row * 18,
        now,
        { field, level },
        1100 + i * 100 + LEVEL_NUMBERS.indexOf(level),
      );
      sheet.cliloc(
        x + 45,
        245 + row * 18,
        140,
        18,
        ACCESS_WORDS[level],
        now ? LEVEL_HUES[level] : LABEL,
      );
    });
  });
  return sheet;
}

/** Someone given access by name: their serial, their name, the level. */
export interface AccessEntry {
  serial: number;
  name: string;
  level: AccessLevel;
}
/** What the access list's buttons stand for: MAIN MENU (1), or one on it (2 on), to see in Grant Access. */
export type ListPress = 'main' | { change: number };

/**
 * The access list, as the game sends it: each on it (not the owner) by name
 * and level, ten to a page, a button to each; the pages turned at the foot;
 * MAIN MENU.
 */
export function accessListSheet(
  entries: readonly AccessEntry[],
  head: Manifest = {},
): Sheet<ListPress> {
  const sheet = manifestSheet<ListPress>(head);
  sheet.button(10, 355, 'main', [0xfa5, 0xfa7], { id: 1 });
  sheet.cliloc(45, 357, 100, 18, 1149777, LABEL); // MAIN MENU
  const pages = Math.max(1, Math.ceil(entries.length / 10));
  for (let page = 1; page <= pages; page++) {
    sheet.page(page);
    if (page > 1) sheet.turn(270, 390, page - 1, [4014, 4016]);
    if (page < pages) sheet.turn(310, 390, page + 1, [4005, 4007]);
    entries.slice((page - 1) * 10, page * 10).forEach((one, row) => {
      const y = 79 + row * 25;
      const i = (page - 1) * 10 + row;
      sheet.button(10, y, { change: one.serial }, [0xfa5, 0xfa7], { id: i + 2 });
      sheet.text(45, y + 2, one.name, 0x3e7);
      sheet.cliloc(160, y + 2, 150, 18, ACCESS_WORDS[one.level], LEVEL_HUES[one.level]);
    });
  }
  return sheet;
}

/** Someone as Grant Access shows them: their name, their level aboard now, and what gives it. */
export interface GrantView {
  name: string;
  level: AccessLevel;
  access: Pick<Access, 'public' | 'party' | 'guild'>;
  inParty: boolean;
  inGuild: boolean;
}
/** What Grant Access's buttons stand for: off the list (1), a level (2 to 6), MAIN MENU (7), ACCESS LIST (8). */
export type GrantPress = 'remove' | 'main' | 'list' | { level: AccessLevel };

/**
 * Grant Access, as the game sends it: the player, their effective level,
 * whether the public, the party and the guild settings reach them (YES or
 * NO, and at what level), and their place on the list: REMOVE FROM LIST, and
 * the five levels to give (the one they have unpressable).
 */
export function grantSheet(view: GrantView, head: Manifest = {}): Sheet<GrantPress> {
  const sheet = manifestSheet<GrantPress>(head);
  const { level, access } = view;
  sheet.cliloc(10, 79, 125, 18, 1149763, LABEL); // Player:
  sheet.text(140, 79, view.name, 0x30);
  sheet.cliloc(10, 97, 125, 18, 1149768, LABEL); // Effective Level:
  sheet.cliloc(140, 97, 160, 18, ACCESS_WORDS[level], LEVEL_HUES[level]);
  const isPublic = access.public !== 'denied';
  (
    [
      [120, 1149731, isPublic, access.public, 100], // Public Access:
      [138, 1149769, view.inParty, access.party, 50], // Is Party Member:
      [156, 1149770, view.inGuild, access.guild, 50], // Is Guild Member
    ] as const
  ).forEach(([y, cliloc, yes, given, width]) => {
    sheet.cliloc(10, y, 125, 18, cliloc, LABEL);
    sheet.cliloc(140, y, 50, 18, yes ? 1149756 : 1149757, yes ? LEVEL_HUES.crew : NO_HUE); // YES / NO
    if (yes) sheet.cliloc(200, y, width, 18, ACCESS_WORDS[given], LEVEL_HUES[given]);
  });
  sheet.cliloc(10, 179, 300, 18, 1149747, LABEL); // Access List Status:
  if (level === 'none') {
    sheet.picture(65, 197, 0xfa6);
    sheet.cliloc(100, 199, 200, 18, 1149775, NO_HUE); // NOT IN ACCESS LIST
  } else {
    sheet.button(65, 197, 'remove', [0xfa5, 0xfa7], { id: 1 });
    sheet.cliloc(100, 199, 200, 18, 1149776, NO_HUE); // REMOVE FROM LIST
  }
  (['denied', 'passenger', 'crew', 'officer', 'captain'] as const).forEach((one, i) => {
    const y = 215 + i * 18;
    if (level === one) sheet.picture(65, y, 0xfa6);
    else sheet.button(65, y, { level: one }, [0xfa5, 0xfa7], { id: i + 2 });
    sheet.cliloc(100, y + 2, 100, 18, ACCESS_WORDS[one], level === one ? LEVEL_HUES[one] : LABEL);
  });
  sheet.button(10, 355, 'main', [0xfa5, 0xfa7], { id: 7 });
  sheet.cliloc(45, 357, 100, 18, 1149777, LABEL); // MAIN MENU
  sheet.button(160, 355, 'list', [0xfa5, 0xfa7], { id: 8 });
  sheet.cliloc(195, 357, 100, 18, 1149734, LABEL); // ACCESS LIST
  return sheet;
}

const sampleAccess = (count: number): AccessEntry[] =>
  sample.names(count).map((name, i) => ({
    serial: 100 + i,
    name,
    level: (['passenger', 'crew', 'officer', 'denied', 'captain'] as const)[i % 5]!,
  }));
const sampleHead: Manifest = { ship: 'The Gull', owner: 'Captain' };

previews(
  'ship security',
  {
    'as a new galleon has it': {
      draw: () => securitySheet(NEW_ACCESS(), sampleHead),
      leads: { list: 'the access list' },
    },
    'open to its crew': {
      draw: () =>
        securitySheet(
          {
            public: 'passenger',
            party: 'crew',
            partyCounts: 'leader',
            guild: 'officer',
          },
          sampleHead,
        ),
      leads: { list: 'the access list' },
    },
    'nobody named': () => accessListSheet([], sampleHead),
    'the access list': {
      draw: () => accessListSheet(sampleAccess(4), sampleHead),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'change' in pressed
          ? 'access granted'
          : undefined,
    },
    'a long access list': () => accessListSheet(sampleAccess(40), sampleHead),
    'access granted': () =>
      grantSheet(
        {
          name: sample.name(3),
          level: 'crew',
          access: { public: 'passenger', party: 'none', guild: 'officer' },
          inParty: false,
          inGuild: true,
        },
        sampleHead,
      ),
  },
  {
    description:
      "A galleon's Passenger and Crew Manifest, from High Seas: what anyone, the party and the guild may do aboard, and those given access by name.",
    file: import.meta.url,
  },
);
previews(
  'ship facing',
  { 'four ways': () => shipPlacementSheet() },
  {
    description:
      'Which way a High Seas ship is to face, as its deed or its dry docked ship is placed.',
    file: import.meta.url,
  },
);
previews(
  'ship questions',
  {
    'reset security': () =>
      confirmSheet(
        shipConfirm('Reset Security', "Are you sure you wish to clear your ship's access list?"),
      ),
    'dry dock': () =>
      confirmSheet(shipConfirm('Dry dock', 'Are you sure you want to dry dock this ship?')),
    'abandon ship': () => confirmSheet(shipConfirm('Abandon Ship', ABANDON_WARNING)),
    rename: () =>
      askSheet({
        title: 'Rename Ship',
        text: 'Enter the new name of the ship:',
        limit: 40,
        value: 'The Gull',
        kind: SHIP_NAME_WINDOW,
      }),
  },
  {
    description:
      "What a ship's captain is asked: to reset its security, to dry dock or abandon it, its new name.",
    file: import.meta.url,
  },
);

export default system(
  'boats',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    onSpeech,
    onUseBeing,
    onLogout,
    onDeath,
    forbid,
    every,
    after,
    nameAs,
    onGive,
    on,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const dataOf = (ship: number): BoatData | undefined => store.get<BoatData>(`boat:${ship}`);
    const save = (ship: number, data: BoatData): void => store.set(`boat:${ship}`, data);
    const ships = (): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('boat:'))
        .map((key) => Number(key.slice(5)));
    const recordOf = (ship: number) => engine.house(ship);
    const typeOf = (data: BoatData): BoatType => boatType(data.type);
    /** The ship a thing is a part of: a galleon's or a rowboat's by what it knows, a boat of before's by its store. */
    const partOf = (thing: Thing): number | undefined => {
      const own = thing.data['ship'];
      if (typeof own === 'number' && dataOf(own)) return own;
      return ships().find((ship) => {
        const d = dataOf(ship);
        return (
          d !== undefined &&
          (d.tiller === thing.serial ||
            d.hold === thing.serial ||
            (d.planks as number[]).includes(thing.serial))
        );
      });
    };
    const shipOf = (who: Being): number | undefined => {
      const at = engine.houseAt(who);
      return at && dataOf(at.serial) ? at.serial : undefined;
    };
    const moving = new Map<number, { order: Order; cancel?: () => void }>();
    /** The ships going down now: each cries out five times, five seconds apart, and is gone. */
    const sinking = new Set<number>();
    /** Who pilots which ship, by the ship. */
    const pilots = new Map<number, number>();
    /** A galleon's pilot, by the ship. */
    const pilotMen = new Map<number, number>();
    /** Who is tracking ships, and the ship they are pointed at. */
    const tracking = new Map<number, { ship: number; x: number; y: number }>();

    const most = (data: BoatData): number => typeOf(data).hits;
    const hitsOf = (data: BoatData): number => Math.min(most(data), data.hits ?? most(data));
    const levelOf = (data: BoatData): number => (hs() ? damageLevel(hitsOf(data), most(data)) : 0);
    const propped = (data: BoatData): boolean => (data.propped ?? 0) > Date.now();
    const scuttled = (data: BoatData): boolean =>
      hs() && !propped(data) && isScuttled(hitsOf(data), most(data));
    /** The multi a ship shows for where it faces and how damaged it is. */
    const shownMulti = (data: BoatData, facing = data.facing): number => {
      const type = typeOf(data);
      return type.sort === 'galleon'
        ? multiOf(type, facing, damageStage(levelOf(data), type))
        : multiOf(type, facing);
    };
    const pilotOf = (ship: number): Being | undefined => {
      const serial = pilotMen.get(ship);
      const man = serial !== undefined ? shard.being(serial) : undefined;
      return man && !man.gone ? man : undefined;
    };
    /** The fittings a ship's script made, with what each is. */
    const fixtures = (ship: number): { thing: Thing; role: FittingRole }[] =>
      engine.fittingsOf(ship).flatMap((thing) => {
        const role = thing.data['shipPart'];
        return typeof role === 'string' ? [{ thing, role: role as FittingRole }] : [];
      });
    const aboard = (ship: number): Being[] =>
      shard.players().filter((who) => !who.gone && shipOf(who) === ship);
    /** High Seas' cannons (cannons.ts), which stand on a galleon's pads and go where it goes. */
    const cannons = (): ShipCannons | undefined => use<ShipCannons>('cannons');

    // ---- how worn a ship is -------------------------------------------------------

    /** How worn a ship is, in the client's words, by how long since it was last used of the thirteen days it lasts. */
    const wearOf = (data: BoatData): number => {
      const worn = Math.floor(((Date.now() - data.lastUsed) * 1000) / DECAY_MS);
      return WEAR.find(([least]) => worn >= least)?.[1] ?? 1043010; // This structure is like new.
    };
    /** What a ship's tillerman or pilot shows under his name: how worn it is, and from High Seas how damaged. */
    const shipLines = (data: BoatData): { cliloc: number }[] =>
      typeOf(data).sort === 'rowboat'
        ? []
        : [{ cliloc: wearOf(data) }, ...(hs() ? [{ cliloc: 1116580 + levelOf(data) }] : [])]; // State: Pristine
    /** Has a boat of before's tillerman described anew when what he shows has changed. */
    function retip(data: BoatData): void {
      const tiller = typeOf(data).sort === 'classic' ? shard.thing(data.tiller) : undefined;
      if (!tiller) return;
      const shows = shipLines(data)
        .map((line) => line.cliloc)
        .join(',');
      if (tiller.data['shows'] !== shows) tiller.set('shows', shows);
    }
    /** A ship used is as new again; one who uses a worn one may be told so. */
    function refresh(ship: number, by?: Being): void {
      const data = dataOf(ship);
      if (!data) return;
      if (by && wearOf(data) > 1043010) by.tellCliloc(1043294); // Your ship's age and contents have been refreshed.
      const next = { ...data, lastUsed: Date.now() };
      save(ship, next);
      retip(next);
    }

    // ---- who may do what ----------------------------------------------------------

    /** How far someone is trusted aboard a ship: a galleon by its security; anyone in a rowboat; a boat of before by its keys, which are not asked here. */
    function levelFor(ship: number, who: Being): AccessLevel {
      const data = dataOf(ship);
      if (!data) return 'none';
      if (who.isStaff || who.serial === data.owner) return 'captain';
      if (typeOf(data).sort !== 'galleon') return 'crew';
      const { inParty, ownerLeads, inGuild } = tiesOf(data, who);
      const others = who.account
        ? engine.charactersOf(who.account).filter((serial) => serial !== who.serial)
        : [];
      return accessOf(data.access ?? NEW_ACCESS(), {
        serial: who.serial,
        staff: false,
        owner: false,
        inParty,
        ownerLeads,
        inGuild,
        others,
      });
    }
    /** Whether someone is in a ship's captain's party (and the captain leads it), and in the captain's guild. */
    function tiesOf(
      data: BoatData,
      who: Being,
    ): { inParty: boolean; ownerLeads: boolean; inGuild: boolean } {
      const guilds = use<{
        guildOf(who: Being): { id: string } | undefined;
        details(id: string): { members: number[] } | undefined;
      }>('guilds');
      const guild = guilds?.guildOf(who);
      const parties = use<Parties>('parties');
      return {
        inParty: parties?.together(who, data.owner) === true,
        ownerLeads: parties?.leaderOf?.(who) === data.owner,
        inGuild:
          guild !== undefined && (guilds?.details(guild.id)?.members ?? []).includes(data.owner),
      };
    }
    const atLeast = (ship: number, who: Being, level: AccessLevel): boolean =>
      accessRank(levelFor(ship, who)) >= accessRank(level);
    /** Who may give the ship orders: anyone aboard a boat of before or a rowboat, the crew of a galleon. */
    const mayCommand = (ship: number, who: Being): boolean => atLeast(ship, who, 'crew');

    // ---- where a ship may be ----------------------------------------------------

    /** Whether a ship fits: every tile of it open water, and nothing else there but what is aboard. */
    function fits(multi: number, centre: Required<Spot>, ship?: number): boolean {
      const plan = engine.footprint(multi, centre);
      if (!plan) return false;
      for (const tile of plan.tiles) {
        const at = { map: centre.map, x: tile.x, y: tile.y };
        if (!inWaters(centre.map, tile.x, tile.y)) return false;
        const ground = engine.groundAt(at);
        if (ground) {
          const water = WATER_LAND.has(ground.land) || ground.fixtures.some(isWaterStatic);
          if (!water || ground.fixtures.some((id) => !isWaterStatic(id))) return false;
        }
        const other = engine.houseAt(at);
        if (other && other.serial !== ship) return false;
        if (ship === undefined && (shard.at(at).length > 0 || shard.thingsAt(at).length > 0))
          return false;
        if (
          ship !== undefined &&
          (shard.at(at).some((one) => shipOf(one) !== ship) ||
            shard
              .thingsAt(at)
              .some(
                (thing) =>
                  !partOf(thing) &&
                  engine.houseAt({ map: centre.map, ...(thing.spot ?? at) })?.serial !== ship,
              ))
        )
          return false;
      }
      return true;
    }

    // ---- launching ------------------------------------------------------------

    /** A player's ship on the water, but for rowboats. */
    const shipOwnedBy = (owner: number): number | undefined =>
      ships().find((ship) => {
        const data = dataOf(ship);
        return (
          data?.owner === owner && typeOf(data).sort !== 'rowboat' && recordOf(ship) !== undefined
        );
      });

    /** High Seas' placement window: which way the ship should face (1116329), as west, north, south and east. */
    function chooseFacing(by: Being, then: (facing: number) => void): void {
      shipPlacementSheet().showThen(by, (answer) => {
        if (answer !== undefined) then(answer.pressed);
      });
    }

    function launch(
      by: Being,
      typeIndex: number,
      then: () => void,
      kept: {
        name?: string;
        id?: number;
        access?: Access;
        base?: number;
        cannons?: unknown[];
      } = {},
    ): void {
      const type = BOAT_TYPES[typeIndex]!;
      if (watersOf(by.map).length === 0) return by.tellCliloc(1010567); // You may not place a boat from this location.
      const on = shipOf(by);
      const onRowboat = on !== undefined && typeOf(dataOf(on)!).sort === 'rowboat';
      // From High Seas a rowboat may be put out from another ship, but not from a rowboat.
      if (
        (on !== undefined && !(hs() && type.sort === 'rowboat' && !onRowboat)) ||
        (on === undefined && engine.houseAt(by))
      )
        return by.tellCliloc(1010568); // You may not place a ship while on another ship or inside a house.
      if (hs() && type.sort !== 'rowboat' && !by.isStaff && shipOwnedBy(by.serial) !== undefined)
        return by.tellCliloc(1116758); // You already have a ship deployed!
      const place = (facing: number): void => {
        // Over their own head before Samurai Empire, a line from the server from it on.
        if (engine.era.atLeast('se'))
          by.tellCliloc(502482); // Where do you wish to place the ship?
        else by.tellCliloc(502482, by, { hue: 0x3b2 });
        const multi = multiOf(type, facing);
        const offset = type.sort === 'classic' && typeIndex >= 4 ? -1 : 0;
        by.pickPlacement(multi, { x: 0, y: offset, z: 0 }, (spot) => {
          if (!spot) return;
          const centre = { map: spot.map, x: spot.x, y: spot.y - offset, z: -5 };
          if (engine.placeAt(centre)?.kind === 'dungeon') return by.tellCliloc(502488); // You can not place a ship inside a dungeon.
          if (!fits(multi, centre)) return by.tellCliloc(1043284); // A ship can not be created here.
          if (
            hs() &&
            type.sort !== 'rowboat' &&
            !by.isStaff &&
            shipOwnedBy(by.serial) !== undefined
          )
            return by.tellCliloc(1116758);
          const made = engine.raiseHouse(by, multi, centre, kept.name ?? 'a ship', { bare: true });
          if (!made) return by.tellCliloc(1043284);
          const ok =
            type.sort === 'classic'
              ? fitClassic(made.serial, by, typeIndex, centre, facing, kept)
              : fitHighSeas(made.serial, by, typeIndex, centre, facing, kept);
          if (!ok) {
            engine.razeHouse(made.serial);
            store.delete(`boat:${made.serial}`);
            return by.tellCliloc(1043284);
          }
          if (type.sort === 'rowboat') retireRowboats(by.serial, made.serial);
          // A galleon dry docked with its cannons has them back on their pads.
          if (kept.cannons) cannons()?.restore(made.serial, kept.cannons);
          then();
          // A veteran's lighthouse is told of (game/features/veteran-rewards/addons.ts).
          use<{ shipPlaced(by: Being, rowboat: boolean): void }>('reward-addons')?.shipPlaced(
            by,
            type.sort === 'rowboat',
          );
          shard.emit('placed', {
            ship: made.serial,
            kind: type.name,
            owner: by.serial,
            map: centre.map,
            x: centre.x,
            y: centre.y,
          });
        });
      };
      if (hs()) chooseFacing(by, place);
      else place(0);
    }

    /** A boat of before's parts: its tillerman, hold and planks, and its keys. */
    function fitClassic(
      ship: number,
      by: Being,
      typeIndex: number,
      centre: Required<Spot>,
      facing: number,
      kept: { name?: string },
    ): boolean {
      const type = BOAT_TYPES[typeIndex]!;
      const at = (dx: number, dy: number): Required<Spot> => {
        const [x, y] = turned(dx, dy, facing);
        return { map: centre.map, x: centre.x + x, y: centre.y + y, z: centre.z };
      };
      const part = (
        graphic: number,
        spot: Required<Spot>,
        container = false,
      ): Thing | undefined => {
        const thing = shard.create(container ? 'ship hold' : graphic, spot);
        if (container && thing) engine.setGraphic(thing, graphic);
        thing?.setFixed(true);
        if (container) thing?.set('shipHold', ship);
        thing?.set('ship', ship);
        return thing;
      };
      const planks = PLANKS[facing]!;
      const tiller = part(TILLER[facing]!, at(0, -type.tiller!));
      const hold = part(HOLD[facing]!, at(0, -type.hold!), true);
      const starboard = part(planks.starboard[0], at(type.plank![0], type.plank![1]));
      const port = part(planks.port[0], at(-type.plank![0], type.plank![1]));
      if (!tiller || !hold || !starboard || !port) {
        for (const one of [tiller, hold, starboard, port]) one?.remove();
        return false;
      }
      tiller.rename('a tiller man');
      hold.rename("the ship's hold");
      const key = 1 + Math.floor(Math.random() * 0xfffffffe);
      save(ship, {
        type: typeIndex,
        facing,
        tiller: tiller.serial,
        hold: hold.serial,
        planks: [starboard.serial, port.serial],
        key,
        ...(kept.name ? { name: kept.name } : {}),
        owner: by.serial,
        lastUsed: Date.now(),
      });
      for (const plank of [starboard, port]) plank.set('locked', true);
      // Two keys: in the bank and in the pack.
      for (const [where, cliloc] of [
        [engine.showBankBox(by), 502484],
        [by.pack, 502485],
      ] as const) {
        if (!where) continue;
        const before = new Set(where.contents().map((thing) => thing.serial));
        where.add('ship key', 1);
        where
          .contents()
          .find((thing) => !before.has(thing.serial))
          ?.set('keyValue', key);
        by.tellCliloc(cliloc);
      }
      return true;
    }

    /** The kinds of item each of a galleon's or a rowboat's fittings is made as. */
    const FIXTURE_KINDS: Readonly<Record<FittingRole, string>> = {
      wheel: 'ship wheel',
      line: 'mooring line',
      hold: 'galleon hold',
      'hold piece': 'hold piece',
      'cannon pad': 'cannon pad',
      mast: 'ship fixture',
      deck: 'ship fixture',
      rudder: 'rowboat rudder',
    };

    /** Makes one of a ship's fittings: of its kind, in the graphic the multi gives it, fixed, and known as the ship's. */
    function makeFixture(
      ship: number,
      role: FittingRole,
      graphic: number,
      spot: Required<Spot>,
      hue: number,
    ): Thing | undefined {
      const thing = shard.create(FIXTURE_KINDS[role], spot);
      if (!thing) return undefined;
      engine.setGraphic(thing, graphic);
      thing.setFixed(true);
      thing.set('ship', ship);
      thing.set('shipPart', role);
      if (role === 'hold') {
        thing.set('shipHold', ship);
        const stones = boatType(dataOf(ship)?.type ?? 0).holdStones;
        if (stones) thing.setHolds(stones);
      }
      if (hue && role !== 'line' && role !== 'wheel') thing.setHue(hue);
      engine.setHouseFitting(ship, thing, true);
      return thing;
    }

    /** A rowboat's or a galleon's fittings, from its multi, its pilot, its security, its paint and its runes. */
    function fitHighSeas(
      ship: number,
      by: Being,
      typeIndex: number,
      centre: Required<Spot>,
      facing: number,
      kept: { name?: string; id?: number; access?: Access; base?: number; npc?: boolean },
    ): boolean {
      const type = BOAT_TYPES[typeIndex]!;
      const galleon = type.sort === 'galleon';
      const paint: Paint | undefined = galleon
        ? { base: kept.base ?? firstPaint(Math.random(), Math.random()) }
        : undefined;
      const data: BoatData = {
        type: typeIndex,
        facing,
        tiller: 0,
        hold: 0,
        planks: [],
        key: 0,
        ...(kept.name ? { name: kept.name } : {}),
        owner: by.serial,
        lastUsed: Date.now(),
        id: kept.id ?? 1 + Math.floor(Math.random() * 0x7ffffffe),
        ...(galleon ? { access: kept.access ?? NEW_ACCESS(), paint } : {}),
      };
      save(ship, data);
      const pieces = engine.multiPieces(multiOf(type, facing));
      if (!pieces) return false;
      const hue = paintedHue(paint);
      for (const fitting of pieces.fittings) {
        const role = roleOf(type, fitting, facing);
        const thing = makeFixture(
          ship,
          role,
          fitting.graphic,
          {
            map: centre.map,
            x: centre.x + fitting.x,
            y: centre.y + fitting.y,
            z: centre.z + fitting.z,
          },
          hue,
        );
        if (!thing) return false;
        if (role === 'hold') data.hold = thing.serial;
        if (role === 'wheel' || role === 'rudder') data.tiller ||= thing.serial;
      }
      if (galleon) {
        const [px, py] = turned(0, type.pilot ?? 0, facing);
        const man = makePilot(ship, data, [px, py, type.deck ?? 0]);
        if (!man) return false;
        if (hue) engine.setMultiHue(ship, hue);
      }
      save(ship, data);
      // A pirate's or a merchant's galleon (game/features/npc-ships/index.ts) has no runes.
      if (galleon && kept.id === undefined && !kept.npc) {
        // Its runes: one in the pack and one in the bank, or the hold where there is no room.
        const hold = shard.thing(data.hold);
        for (const [where, made, failed] of [
          [by.pack, 1149580, 1149577],
          [engine.showBankBox(by), 1149581, 1149579],
        ] as const) {
          const rune = makeRune(ship, where) ?? (hold ? makeRune(ship, hold) : undefined);
          by.tellCliloc(where && rune?.container?.serial === where.serial ? made : failed);
        }
      }
      return true;
    }

    /** A recall rune that leads to a galleon, wherever it sails, made in a container. */
    function makeRune(ship: number, into: Thing | undefined): Thing | undefined {
      const data = dataOf(ship);
      if (!into || !data?.id) return undefined;
      const before = new Set(into.contents().map((one) => one.serial));
      if (!into.fits(engine.named('recall rune')?.graphic ?? 0x1f14, 1)) return undefined;
      into.add('recall rune', 1);
      const rune = into.contents().find((one) => !before.has(one.serial));
      if (!rune) return undefined;
      rune.set('shipRune', data.id);
      const record = recordOf(ship);
      if (record) engine.markRune(rune, record, runeName(data));
      return rune;
    }
    const runeName = (data: BoatData): string =>
      `the ship ${data.name ? `the ${data.name}` : 'the Unnamed Ship'}`;

    /** Retires a player's last rowboat, nobody aboard, when they put out another. */
    function retireRowboats(owner: number, keep: number): void {
      for (const ship of ships()) {
        const data = dataOf(ship);
        if (ship === keep || data?.owner !== owner || typeOf(data).sort !== 'rowboat') continue;
        if (aboard(ship).length > 0) continue;
        sink(ship, 'replaced');
      }
    }

    function useDeed(deed: Thing, by: Being): void {
      const typeIndex = BOAT_TYPES.findIndex((type) => type.deed === deed.kind);
      if (typeIndex < 0) return;
      if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      // A rowboat's deed is kept, to put out another.
      launch(by, typeIndex, () => BOAT_TYPES[typeIndex]!.sort !== 'rowboat' && deed.consume(1));
    }

    function useDocked(docked: Thing, by: Being): void {
      if (!docked.holder?.is(by)) return by.tellCliloc(1042001);
      const typeIndex = Number(docked.data['shipType'] ?? 0);
      const text = (key: string): string | undefined =>
        typeof docked.data[key] === 'string' ? (docked.data[key] as string) : undefined;
      const number = (key: string): number | undefined =>
        typeof docked.data[key] === 'number' ? (docked.data[key] as number) : undefined;
      const name = text('shipName');
      const id = number('shipId');
      const base = number('shipHue');
      const access = docked.data['shipAccess'] as Access | undefined;
      const stowed = Array.isArray(docked.data['shipCannons'])
        ? (docked.data['shipCannons'] as unknown[])
        : undefined;
      launch(
        by,
        typeIndex,
        () => {
          docked.consume(1);
          if (id !== undefined) store.delete(`docked:${id}`);
        },
        {
          ...(name ? { name } : {}),
          ...(id !== undefined ? { id } : {}),
          ...(access ? { access } : {}),
          ...(base !== undefined ? { base } : {}),
          ...(stowed ? { cannons: stowed } : {}),
        },
      );
    }

    /**
     * A galleon put on the water for someone who is no player (High Seas'
     * pirates and merchants, game/features/npc-ships/index.ts): of a kind by its deed, facing a
     * way, centred on a spot of open water where it fits, with its fittings
     * and its pilot but no runes, owned by nobody until its captain is put
     * aboard (`setOwner`). Its serial, or nothing if it does not fit; told
     * `roomToTurn`, nothing either where it could not come about, fitting
     * there every way it may face.
     */
    function launchFor(
      deed: string,
      at: { map: number; x: number; y: number },
      facing = 0,
      roomToTurn = false,
    ): number | undefined {
      const owner = { serial: 0 } as Being;
      const typeIndex = BOAT_TYPES.findIndex((type) => type.deed === deed);
      const type = BOAT_TYPES[typeIndex];
      if (!type || type.sort !== 'galleon' || !hs() || watersOf(at.map).length === 0) return;
      const multi = multiOf(type, facing);
      const centre = { map: at.map, x: at.x, y: at.y, z: -5 };
      if (!fits(multi, centre)) return undefined;
      if (roomToTurn && [0, 1, 2, 3].some((way) => !fits(multiOf(type, way), centre)))
        return undefined;
      const made = engine.raiseHouse(0, multi, centre, 'a ship', { bare: true });
      if (!made) return undefined;
      if (!fitHighSeas(made.serial, owner, typeIndex, centre, facing, { npc: true })) {
        engine.razeHouse(made.serial);
        store.delete(`boat:${made.serial}`);
        return undefined;
      }
      shard.emit('placed', {
        ship: made.serial,
        kind: type.name,
        owner: null,
        npc: true,
        map: centre.map,
        x: centre.x,
        y: centre.y,
      });
      return made.serial;
    }
    /** Gives a ship to someone: a pirate's or a merchant's galleon to its captain once he is aboard. */
    function setOwner(ship: number, owner: number): void {
      const data = dataOf(ship);
      if (!data) return;
      save(ship, { ...data, owner });
      engine.setHouse(ship, { owner });
    }

    // ---- a galleon's pilot ------------------------------------------------------

    /** Makes a galleon's pilot where he stands (from the ship's middle), as he looked if he was made before. */
    function makePilot(
      ship: number,
      data: BoatData,
      at: [number, number, number],
    ): Being | undefined {
      const record = recordOf(ship);
      if (!record) return undefined;
      const spot = {
        map: record.map,
        x: record.x + at[0],
        y: record.y + at[1],
        z: record.z + at[2],
      };
      const man = shard.spawn('galleon pilot', spot);
      if (!man) return undefined;
      man.data['galleon'] = ship;
      man.setFrozen(true);
      man.face(data.facing * 2);
      const look = data.pilot;
      if (look) {
        man.setBody(look.body);
        man.setHue(look.hue);
        for (const { thing, layer } of man.worn()) if (layer !== 21) thing.remove();
        for (const [graphic, layer, hue] of look.wears) man.dress(graphic, layer, { hue });
        (man as Creature).rename(look.name);
        data.pilot = { ...look, at };
      } else {
        data.pilot = {
          name: man.name,
          body: man.body,
          hue: man.hue,
          wears: man
            .worn()
            .filter(({ layer }) => layer !== 21 && layer <= 24)
            .map(
              ({ thing, layer }) => [thing.graphic, layer, thing.hue] as [number, number, number],
            ),
          at,
        };
      }
      pilotMen.set(ship, man.serial);
      return man;
    }
    // "Ishmael the Pilot of the Pequod": a pilot is named by his ship.
    nameAs((who) => {
      const ship = who.data['galleon'];
      const data =
        typeof ship === 'number' && who.kind === 'galleonpilot' ? dataOf(ship) : undefined;
      return data
        ? { after: `the Pilot of ${data.name ? `the ${data.name}` : 'an unnamed ship'}` }
        : undefined;
    });
    /** What a ship says: its pilot overhead, to all who see him; a tillerman (or a rudder) to whoever spoke. */
    function shipSay(ship: number, cliloc: number, to: Being | undefined, args?: string): void {
      const man = pilotOf(ship);
      if (man) {
        for (const listener of man.watchers())
          listener.tellCliloc(cliloc, man, args !== undefined ? { args } : undefined);
        return;
      }
      to?.tellCliloc(cliloc, undefined, args !== undefined ? { args } : undefined);
    }
    const tillerSay = (ship: number, cliloc: number, to: Being, args?: string): void =>
      shipSay(ship, cliloc, to, args);

    // ---- planks and keys ------------------------------------------------------

    function setPlank(plank: Thing, ship: number, open: boolean): void {
      const data = dataOf(ship);
      if (!data) return;
      const side = data.planks[0] === plank.serial ? 'starboard' : 'port';
      engine.setGraphic(plank, PLANKS[data.facing]![side][open ? 1 : 0]);
      plank.set('open', open || undefined);
    }

    function usePlank(plank: Thing, by: Being): void {
      const ship = partOf(plank);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data || !plank.spot) return;
      // From Endless Journey one who uses the plank of a worn ship is told it is as new again.
      refresh(ship, engine.era.atLeast('ej') ? by : undefined);
      if (pilotedBy(by) !== undefined) return by.tellCliloc(1116610); // You can't do that while piloting a ship!
      if (by.distanceTo(plank.spot) > 8) return;
      const open = plank.data['open'] === true;
      if (shipOf(by) === ship) {
        // It shuts only when nobody and nothing is on it.
        const at = { map: plank.map ?? by.map, x: plank.spot.x, y: plank.spot.y };
        if (
          open &&
          (shard.at(at).length > 0 ||
            shard.thingsAt(at).some((thing) => thing.serial !== plank.serial))
        )
          return;
        return setPlank(plank, ship, !open);
      }
      if (plank.data['locked'] === true) {
        if (!by.isStaff) return by.tellCliloc(502503); // That is locked.
        by.tellCliloc(502502); // That is locked, but you open it with your godly powers.
      }
      if (!open) return setPlank(plank, ship, true);
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      const moved = engine.teleport(by, {
        map: plank.map ?? by.map,
        x: plank.spot.x,
        y: plank.spot.y,
        z: (plank.spot.z ?? 0) + 3,
      });
      // The pets beside them come aboard with them.
      if (moved) use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(by, from);
    }

    function useKey(key: Thing, by: Being): void {
      if (!key.holder?.is(by)) return by.tellCliloc(501661); // That key is unreachable.
      by.tellCliloc(501662); // What shall I use this key on?
      by.pickThen(
        (picked) => {
          const plank = picked?.thing;
          const ship = plank ? partOf(plank) : undefined;
          const data = ship !== undefined ? dataOf(ship) : undefined;
          if (!plank || !data || !(data.planks as number[]).includes(plank.serial))
            return by.tellCliloc(501666); // You can't unlock that!
          if (data.key !== key.data['keyValue']) return by.tellCliloc(501668); // This key doesn't seem to unlock that.
          if (plank.data['open'] === true) return by.tellCliloc(501671); // You cannot currently lock that.
          const locked = plank.data['locked'] === true;
          plank.set('locked', locked ? undefined : true);
          by.tellCliloc(locked ? 1048001 : 1048000); // You unlock it. / You lock it.
        },
        undefined,
        { ground: false },
      );
    }

    /** Which way an open plank reaches out from its ship, by its look. */
    const PLANK_WAYS: Readonly<Record<number, readonly [number, number]>> = {
      0x3ed4: [1, 0],
      0x3ed5: [-1, 0],
      0x3e84: [0, 1],
      0x3e89: [0, -1],
    };
    /** How long a ship sails before its being used is written again. */
    const USED_WRITE_MS = 60_000;
    /** How far beyond its plank a ship's crew may step ashore. */
    const PLANK_REACH = 6;

    // One aboard who walks onto an open plank steps ashore: onto the first open ground out beyond it, within six
    // tiles, no ship's, at whatever height it lies. Where that is the very next tile, they walk on.
    forbid('step', (who, to) => {
      const ship = shipOf(who);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data || data.planks.length === 0) return undefined;
      const plank = shard
        .thingsAt({ map: who.map, x: to.x, y: to.y })
        .find(
          (thing) =>
            (data.planks as number[]).includes(thing.serial) && thing.data['open'] === true,
        );
      const way = plank ? PLANK_WAYS[plank.graphic] : undefined;
      if (!way) return undefined;
      for (let i = 1; i <= PLANK_REACH; i++) {
        const spot = { map: who.map, x: to.x + way[0] * i, y: to.y + way[1] * i };
        if (engine.houseAt(spot)) continue;
        const z = engine.standableZ(spot);
        const ground = engine.groundAt(spot);
        if (
          z === undefined ||
          (ground && WATER_LAND.has(ground.land) && ground.fixtures.length === 0)
        )
          continue;
        // Ground more than eight above or below them is still stepped onto, at its own height: a shore
        // higher than the deck is reached all the same.
        const near = Math.abs(z - who.z) <= 8;
        if (i === 1 && (!near || Math.abs(z - who.z) <= 2)) return undefined;
        engine.teleport(who, { ...spot, z });
        return { quiet: true };
      }
      return undefined;
    });

    // An open plank that is locked shuts itself every five seconds, when nobody stands on it.
    every(5, () => {
      for (const ship of ships()) {
        const data = dataOf(ship);
        for (const serial of data?.planks ?? []) {
          const plank = shard.thing(serial);
          if (
            plank?.data['open'] === true &&
            plank.data['locked'] === true &&
            plank.spot &&
            plank.map !== undefined &&
            shard.at({ map: plank.map, ...plank.spot }).length === 0
          )
            setPlank(plank, ship, false);
        }
      }
    });

    // ---- ropes: boarding a galleon or a rowboat, and going ashore ---------------------

    /** Where one aboard may step ashore nearest a rope: open ground on land or a dock within eight tiles of it, no ship's. */
    function shoreNear(line: Thing, who: Being): Required<Spot> | undefined {
      const at = line.spot;
      if (!at || line.map === undefined) return undefined;
      let best: Required<Spot> | undefined;
      for (let dx = -8; dx <= 8; dx++)
        for (let dy = -8; dy <= 8; dy++) {
          const spot = { map: line.map, x: at.x + dx, y: at.y + dy };
          if (engine.houseAt(spot)) continue;
          const z = engine.standableZ(spot);
          const ground = engine.groundAt(spot);
          if (
            z === undefined ||
            (ground && WATER_LAND.has(ground.land) && ground.fixtures.length === 0)
          )
            continue;
          const here = { ...spot, z };
          if (!best || who.distanceTo(here) < who.distanceTo(best)) best = here;
        }
      return best;
    }

    function useLine(line: Thing, by: Being): void {
      const ship = partOf(line);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data || !line.spot) return;
      const on = shipOf(by) === ship;
      if (by.distanceTo({ map: line.map ?? by.map, ...line.spot }) > (on ? 3 : 8))
        return by.tellCliloc(500295); // You are too far away to do that.
      if (moving.has(ship)) return by.tellCliloc(1116611); // You can't use that while the ship is moving!
      if (pilotedBy(by) !== undefined) return by.tellCliloc(1116610); // You can't do that while piloting a ship!
      // From Endless Journey one who uses the rope of a worn ship (no rowboat) is told it is as new again.
      refresh(ship, engine.era.atLeast('ej') && typeOf(data).sort !== 'rowboat' ? by : undefined);
      if (on) {
        const shore = shoreNear(line, by);
        if (!shore) return by.tellCliloc(1149796); // You can not dock a ship this far out to sea. You must be near land or shallow water.
        return void engine.teleport(by, shore);
      }
      if (shipOf(by) !== undefined || engine.houseAt(by)) return by.tellCliloc(1149795); // You may not dock a ship while on another ship or inside a house.
      if (!atLeast(ship, by, 'passenger') && !scuttledGalleonOpen(ship, by))
        return by.tellCliloc(1116617); // You do not have permission to board this ship.
      engine.teleport(by, {
        map: line.map ?? by.map,
        x: line.spot.x,
        y: line.spot.y,
        z: line.spot.z ?? 0,
      });
    }
    /** A scuttled galleon may be boarded by its enemies (anyone, where Trammel's rules do not hold): the prize of a fight. */
    const scuttledGalleonOpen = (ship: number, by: Being): boolean => {
      const data = dataOf(ship);
      return data !== undefined && scuttled(data) && isEnemy(ship, by);
    };
    /** Whether a ship is a player's: a pirate's or a merchant's is a creature's. */
    const ownerIsPlayer = (data: BoatData): boolean => engine.character(data.owner) !== undefined;
    const trammelAt = (map: number): boolean =>
      engine.maps().find((one) => one.id === map)?.trammelRules === true;
    /**
     * Whether a ship is the enemy of another ship or of someone: anywhere but
     * under Trammel's rules, always; under them a ship of nobody's or of a
     * creature's is, a player's ship is not another player's, and is a
     * player's enemy only if its owner is someone they may harm.
     */
    function isEnemy(ship: number, other: Being | number): boolean {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return false;
      const trammel = trammelAt(record.map);
      if (typeof other === 'number') {
        const theirs = dataOf(other);
        if (!theirs || other === ship) return false;
        return shipsAreEnemies({
          trammel,
          ownerIsPlayer: ownerIsPlayer(data),
          otherIsPlayer: ownerIsPlayer(theirs),
        });
      }
      if (!trammel || !ownerIsPlayer(data) || !other.isPlayer) return true;
      if (other.serial === data.owner) return false;
      const owner = shard.being(data.owner);
      return owner !== undefined && engine.forbidden('harm', other, owner) === undefined;
    }

    // ---- the hold -------------------------------------------------------------

    function holdProblem(hold: Thing, by: Being): string | number | undefined {
      const ship = Number(hold.data['shipHold'] ?? 0);
      const data = ship ? dataOf(ship) : undefined;
      if (!ship || by.isStaff) return undefined;
      if (shipOf(by) !== ship) return 502490; // You must be on the ship to open the hold.
      // From High Seas the hold may be opened under sail (Publish 68.2).
      if (moving.has(ship) && !hs()) return 502491; // You can not open the hold while the ship is moving.
      // A galleon's hold, for its officers; anyone's once it is scuttled, and a pirate's or a merchant's always (Publish 68.2).
      if (
        data &&
        typeOf(data).sort === 'galleon' &&
        ownerIsPlayer(data) &&
        !scuttled(data) &&
        !atLeast(ship, by, 'officer')
      )
        return 1010436; // You do not have permission to do this.
      return undefined;
    }
    const holdOf = (thing: Thing): Thing | undefined => {
      for (let at: Thing | undefined = thing; at; at = at.container)
        if (at.data['shipHold']) return at;
      return undefined;
    };
    forbid('use', (by, thing) => {
      const hold = holdOf(thing);
      const problem = hold ? holdProblem(hold, by) : undefined;
      if (typeof problem === 'number') by.tellCliloc(problem);
      return problem !== undefined ? ' ' : undefined;
    });
    forbid('lift', (by, thing) => {
      const hold = thing.container ? holdOf(thing.container) : undefined;
      return hold && holdProblem(hold, by) !== undefined ? 'You can not do that now.' : undefined;
    });
    function useHoldPiece(piece: Thing, by: Being): void {
      const ship = partOf(piece);
      const hold = ship !== undefined ? shard.thing(dataOf(ship)?.hold ?? 0) : undefined;
      if (!hold) return;
      const problem = holdProblem(hold, by);
      if (typeof problem === 'number') return by.tellCliloc(problem);
      if (problem === undefined) by.lookIn(hold);
    }

    // ---- moving ---------------------------------------------------------------

    const OFFSETS: readonly (readonly [number, number])[] = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ];

    /** One step in a direction relative to the bow (or, piloted, a heading): false, and the ship stopped, if it would not fit. */
    function step(ship: number, order: Order, speed = 0): boolean {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return false;
      // Relative: 0 ahead, 2 right, 4 astern, 6 left, odd the diagonals; in eighths of a turn.
      const heading = order.heading ?? (data.facing * 2 + order.relative) % 8;
      const [dx, dy] = OFFSETS[heading]!;
      const centre = { map: record.map, x: record.x + dx, y: record.y + dy, z: record.z };
      if (!fits(record.multi, centre, ship)) return false;
      engine.moveMulti(ship, {
        dx,
        dy,
        ...(hs() && speed > 0
          ? { smooth: { moving: heading, facing: data.facing * 2, speed } }
          : {}),
      });
      // A ship wears over days: that it is under way need not be written at every step.
      if (Math.abs(Date.now() - data.lastUsed) >= USED_WRITE_MS)
        save(ship, { ...data, lastUsed: Date.now() });
      followTracked(ship);
      return true;
    }

    /** Lays a ship's fittings out afresh for another multi of it (turned, or damaged): each to where the new one has it, in its look. */
    function relayout(ship: number, data: BoatData, multi: number): void {
      const record = recordOf(ship);
      const pieces = engine.multiPieces(multi);
      if (!record || !pieces) return;
      const type = typeOf(data);
      const left = fixtures(ship);
      const hue = paintedHue(data.paint);
      for (const fitting of pieces.fittings) {
        const role = roleOf(type, fitting, data.facing);
        const spot = {
          map: record.map,
          x: record.x + fitting.x,
          y: record.y + fitting.y,
          z: record.z + fitting.z,
        };
        // The one of its sort already there, or else the nearest of its sort.
        let best = -1;
        let bestDistance = Infinity;
        left.forEach((one, i) => {
          if (one.role !== role || !one.thing.spot) return;
          const d =
            Math.abs(one.thing.spot.x - spot.x) +
            Math.abs(one.thing.spot.y - spot.y) +
            Math.abs((one.thing.spot.z ?? 0) - spot.z);
          if (d < bestDistance) [best, bestDistance] = [i, d];
        });
        if (best < 0) {
          makeFixture(ship, role, fitting.graphic, spot, hue);
          continue;
        }
        const [one] = left.splice(best, 1);
        if (!one) continue;
        if (bestDistance > 0) one.thing.place(spot);
        if (one.thing.graphic !== fitting.graphic) engine.setGraphic(one.thing, fitting.graphic);
      }
      // What the new one has no place for goes, but for the hold and its goods.
      for (const one of left) {
        if (one.role === 'hold') continue;
        engine.setHouseFitting(ship, one.thing, false);
        one.thing.remove();
      }
    }

    function turn(ship: number, quarters: number, by: Being | undefined, to?: number): boolean {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return false;
      const facing = to ?? (((data.facing + quarters) % 4) + 4) % 4;
      const turns = (((facing - data.facing) % 4) + 4) % 4;
      if (turns === 0) return true;
      const multi = shownMulti(data, facing);
      if (!fits(multi, { map: record.map, x: record.x, y: record.y, z: record.z }, ship)) {
        if (by) tillerSay(ship, 501423, by); // Ar, can't turn sir.
        return false;
      }
      engine.moveMulti(ship, { dx: 0, dy: 0, turns, multi });
      const now: BoatData = { ...data, facing };
      if (now.pilot) {
        const [px, py] = turned(...unturnedPilot(data), facing);
        now.pilot = { ...now.pilot, at: [px, py, now.pilot.at[2]] };
      }
      save(ship, now);
      if (typeOf(data).sort === 'classic') {
        // The parts take their shapes for the new heading.
        const part = (serial: number): Thing | undefined => shard.thing(serial);
        const tiller = part(data.tiller);
        const hold = part(data.hold);
        if (tiller) engine.setGraphic(tiller, TILLER[facing]!);
        if (hold) engine.setGraphic(hold, HOLD[facing]!);
        for (const serial of data.planks) {
          const plank = part(serial);
          if (plank) setPlank(plank, ship, plank.data['open'] === true);
        }
      } else relayout(ship, now, multi);
      cannons()?.shipChanged(ship);
      pilotOf(ship)?.face(facing * 2);
      const pilot = pilots.get(ship);
      if (pilot !== undefined) shard.being(pilot)?.face(facing * 2);
      return true;
    }
    /** Where a galleon's pilot stands facing north. */
    const unturnedPilot = (data: BoatData): [number, number] => {
      const at = data.pilot?.at ?? [0, 0, 0];
      return turned(at[0], at[1], 4 - data.facing);
    };

    function stop(ship: number): void {
      moving.get(ship)?.cancel?.();
      moving.delete(ship);
    }

    /** How long a step of an order takes now, and the client's speed: the order's own before High Seas; High Seas' speeds, as the ship is, from it. */
    function pace(ship: number, order: Order): { seconds: number; client: number } {
      const data = dataOf(ship);
      if (!hs() || !data) return { seconds: order.seconds, client: 0 };
      const state = { sort: typeOf(data).sort, level: levelOf(data), propped: propped(data) };
      // Steered by the mouse: a tile each quarter second fast, each second slow.
      if (order.heading !== undefined)
        return order.fast
          ? sailingSpeed({ fast: true, drift: false }, state)
          : sailingSpeed({ fast: false, drift: true }, state);
      const drift = ![0, 1, 7].includes(order.relative);
      const fast = order.fast ?? order.seconds <= 0.5;
      return sailingSpeed({ fast, drift }, state);
    }

    // ---- plotted courses (every era; a galleon's from High Seas) ------------------------

    /**
     * A map given to a ship's tillerman (a galleon's pilot) by one aboard who
     * may command it: its pins are the ship's course, nav point by nav point
     * in the world, and the map is handed back. A blank map, or one with no
     * pins, will not do.
     */
    function giveMap(ship: number, map: Thing, by: Being): void {
      const data = dataOf(ship);
      if (!data || shipOf(by) !== ship || !mayCommand(ship, by)) return;
      const shown = use<{
        of(map: Thing):
          | {
              bounds: number[];
              width: number;
              height: number;
              facet: number;
              pins: { x: number; y: number }[];
            }
          | undefined;
      }>('maps')?.of(map);
      if (!shown) return tillerSay(ship, 502575, by); // Ar, that is not a map, tis but a blank piece of paper!
      if (shown.pins.length === 0) return tillerSay(ship, 502576, by); // Arrrr, this map has no course on it!
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = shown.bounds;
      // A pin is a pixel of the map as the client draws it: so far across its width, so far down its height.
      const points = shown.pins.map(
        (pin) =>
          [
            x1 + Math.trunc((pin.x * (x2 - x1)) / Math.max(1, shown.width)),
            y1 + Math.trunc((pin.y * (y2 - y1)) / Math.max(1, shown.height)),
          ] as [number, number],
      );
      stop(ship);
      save(ship, { ...data, course: { map: shown.facet, points }, nav: -1 });
      tillerSay(ship, 502577, by); // A map!
    }

    /** Why a ship cannot sail its course now, in the client's words; nothing if it can. */
    function courseProblem(data: BoatData, map: number): number | undefined {
      if (!data.course) return 502513; // I have seen no map, sir.
      if (data.course.map !== map) return 502514; // The map is too far away from me, sir.
      const nav = data.nav ?? -1;
      if (watersOf(map).length === 0 || nav < 0 || nav >= data.course.points.length) return 1042551; // I don't see that navpoint, sir.
      return undefined;
    }

    /**
     * Sails a ship along its course from its nav point: each step the way to
     * the point, among the eight, turning first if it lies astern or abeam
     * (to port for one astern), at full speed ahead. At each point it makes
     * for the next ("Heading to nav point", 1042875) until the last ("The
     * course is completed, sir.", 502515); told `single`, it stops at the
     * first ("We have arrived at nav point", 1042874), bound for the next.
     *
     * Sailed `around` (a pirate's or a merchant's own course), what is in its
     * way is steered round rather than stopped at: blocked, it drifts a
     * point or two to one side of its way, and keeps to that side until its
     * way is clear again; with no room to come about, it drifts on without
     * turning. Only where nothing will do does it stop.
     */
    function followCourse(
      ship: number,
      single: boolean,
      by: Being | undefined,
      slow = false,
      around = false,
    ): void {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return;
      const problem = courseProblem(data, record.map);
      if (problem !== undefined) {
        if (by) tillerSay(ship, problem, by);
        return;
      }
      if (data.anchored && !hs()) {
        if (by) tillerSay(ship, 501419, by); // Ar, the anchor is down sir!
        return;
      }
      if (scuttled(data)) {
        if (by) tillerSay(ship, 1116687, by); // Arr, we be scuttled!
        return;
      }
      stop(ship);
      if (by) tillerSay(ship, 501429, by); // Aye aye sir.
      const order: Order = { relative: 0, seconds: slow ? 0.5 : 0.25, fast: !slow };
      const run = { order, cancel: undefined as (() => void) | undefined };
      moving.set(ship, run);
      const again = (seconds: number): void => {
        let live = true;
        run.cancel = () => void (live = false);
        engine.later(seconds, () => live && go());
      };
      /** Which side it steers round to while something is in its way: 1 to starboard, -1 to port, 0 its own way. */
      let side = 0;
      /** A step a point or two to one side of a heading, the side it keeps to first: its seconds, or nothing if none fits. */
      const roundabout = (heading: number, facing: number): number | undefined => {
        for (const points of [1, 2])
          for (const way of side === 0 ? [1, -1] : [side, -side]) {
            const relative = (heading + way * points - facing * 2 + 16) % 8;
            const speed = pace(ship, { relative, seconds: order.seconds, fast: !slow });
            if (!step(ship, { relative, seconds: order.seconds }, speed.client)) continue;
            side = way;
            return speed.seconds;
          }
        return undefined;
      };
      const go = (): void => {
        if (moving.get(ship) !== run) return;
        const now = dataOf(ship);
        const here = recordOf(ship);
        if (!now || !here) return void moving.delete(ship);
        const why = courseProblem(now, here.map) ?? (scuttled(now) ? 1116687 : undefined);
        if (why !== undefined) {
          moving.delete(ship);
          if (by) tillerSay(ship, why, by);
          return;
        }
        const nav = now.nav ?? 0;
        const [tx, ty] = now.course!.points[nav]!;
        const dx = tx - here.x;
        const dy = ty - here.y;
        if (dx === 0 && dy === 0) {
          if (single && by) tillerSay(ship, 1042874, by, String(nav + 1)); // We have arrived at nav point ~1_POINT_NUM~ , sir.
          if (nav + 1 < now.course!.points.length) {
            save(ship, { ...now, nav: nav + 1 });
            if (single) return void moving.delete(ship);
            if (by) tillerSay(ship, 1042875, by, String(nav + 2)); // Heading to nav point ~1_POINT_NUM~, sir.
            return go();
          }
          save(ship, { ...now, nav: -1 });
          moving.delete(ship);
          if (!single && by) tillerSay(ship, 502515, by); // The course is completed, sir.
          return;
        }
        // The way to it, among the eight: straight along the one axis where the other is less than half of it.
        const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
        const sx = ax * 2 < ay ? 0 : Math.sign(dx);
        const sy = ay * 2 < ax ? 0 : Math.sign(dy);
        const heading = OFFSETS.findIndex(([ox, oy]) => ox === sx && oy === sy);
        const relative = (heading - now.facing * 2 + 8) % 8;
        if (relative >= 2 && relative <= 6) {
          // Abeam or astern, it comes about first: to starboard for what lies to starboard, else to port.
          if (turn(ship, relative <= 3 ? 1 : -1, by)) return again(0.5);
          if (!around) return void moving.delete(ship);
          // No room to come about: it drifts its way as it faces, or round what is in it.
          const drift = pace(ship, { relative, seconds: order.seconds, fast: !slow });
          if (step(ship, { relative, seconds: order.seconds }, drift.client))
            return again(drift.seconds);
          const round = roundabout(heading, now.facing);
          return round === undefined ? void moving.delete(ship) : again(round);
        }
        const speed = pace(ship, { relative, seconds: order.seconds, fast: !slow });
        if (step(ship, { relative, seconds: order.seconds }, speed.client)) {
          side = 0;
          return again(speed.seconds);
        }
        const round = around ? roundabout(heading, now.facing) : undefined;
        if (round !== undefined) return again(round);
        moving.delete(ship);
        if (by) tillerSay(ship, 501424, by); // Ar, we've stopped sir.
      };
      go();
    }

    /** "goto 3", "single 3": the nav point by its number, from one. */
    function navNamed(data: BoatData, said: string): number | undefined {
      const found = /(\d+)/.exec(said);
      const number = found ? Number(found[1]) - 1 : -1;
      return data.course && number >= 0 && number < data.course.points.length ? number : undefined;
    }

    function sail(ship: number, order: Order, by: Being | undefined): void {
      stop(ship);
      const run = { order, cancel: undefined as (() => void) | undefined };
      moving.set(ship, run);
      const go = (): void => {
        if (moving.get(ship) !== run) return;
        const data = dataOf(ship);
        if (data && scuttled(data)) {
          moving.delete(ship);
          if (by) tillerSay(ship, 1116687, by); // Arr, we be scuttled!
          return;
        }
        const speed = pace(ship, order);
        if (!step(ship, order, speed.client)) {
          moving.delete(ship);
          if (by) tillerSay(ship, 501424, by); // Ar, we've stopped sir.
          return;
        }
        if (order.once) return void moving.delete(ship);
        let live = true;
        run.cancel = () => void (live = false);
        engine.later(speed.seconds, () => live && go());
      };
      go();
    }

    /** The orders, by the client's keyword and by the words. */
    const ORDERS: readonly { keyword: number; words: RegExp; order?: Order; act?: string }[] = [
      { keyword: 0x45, words: /^forward$/, order: { relative: 0, seconds: 0.25, fast: true } },
      { keyword: 0x46, words: /^back(ward)?$/, order: { relative: 4, seconds: 0.5, fast: true } },
      { keyword: 0x47, words: /^left$/, order: { relative: 6, seconds: 0.5, fast: true } },
      { keyword: 0x48, words: /^right$/, order: { relative: 2, seconds: 0.5, fast: true } },
      {
        keyword: 0x4b,
        words: /^forward left$/,
        order: { relative: 7, seconds: 0.5, fast: true },
      },
      {
        keyword: 0x4c,
        words: /^forward right$/,
        order: { relative: 1, seconds: 0.5, fast: true },
      },
      {
        keyword: 0x4d,
        words: /^back(ward)? left$/,
        order: { relative: 5, seconds: 0.5, fast: true },
      },
      {
        keyword: 0x4e,
        words: /^back(ward)? right$/,
        order: { relative: 3, seconds: 0.5, fast: true },
      },
      { keyword: 0x52, words: /^slow forward$/, order: { relative: 0, seconds: 0.5, fast: false } },
      {
        keyword: 0x53,
        words: /^slow back(ward)?$/,
        order: { relative: 4, seconds: 1, fast: false },
      },
      { keyword: 0x50, words: /^slow left$/, order: { relative: 6, seconds: 1, fast: false } },
      { keyword: 0x51, words: /^slow right$/, order: { relative: 2, seconds: 1, fast: false } },
      {
        keyword: 0x54,
        words: /^slow forward left$/,
        order: { relative: 7, seconds: 1, fast: false },
      },
      {
        keyword: 0x55,
        words: /^slow forward right$/,
        order: { relative: 1, seconds: 1, fast: false },
      },
      {
        keyword: 0x57,
        words: /^slow back(ward)? left$/,
        order: { relative: 5, seconds: 1, fast: false },
      },
      {
        keyword: 0x56,
        words: /^slow back(ward)? right$/,
        order: { relative: 3, seconds: 1, fast: false },
      },
      {
        keyword: 0x58,
        words: /^left one$/,
        order: { relative: 6, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x59,
        words: /^right one$/,
        order: { relative: 2, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x5a,
        words: /^forward one$/,
        order: { relative: 0, seconds: 0.25, once: true, fast: true },
      },
      {
        keyword: 0x5b,
        words: /^back(ward)? one$/,
        order: { relative: 4, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x5c,
        words: /^forward left one$/,
        order: { relative: 7, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x5d,
        words: /^forward right one$/,
        order: { relative: 1, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x5f,
        words: /^back(ward)? left one$/,
        order: { relative: 5, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x5e,
        words: /^back(ward)? right one$/,
        order: { relative: 3, seconds: 0.5, once: true, fast: true },
      },
      {
        keyword: 0x68,
        words: /^unfurl sail$/,
        order: { relative: 0, seconds: 0.25, fast: true },
      },
      { keyword: 0x4f, words: /^(stop|furl sail)$/, act: 'stop' },
      { keyword: 0x69, words: /^furl sail$/, act: 'stop' },
      { keyword: 0x49, words: /^(turn right|starboard)$/, act: 'right' },
      { keyword: 0x65, words: /^starboard$/, act: 'right' },
      { keyword: 0x4a, words: /^(turn left|port)$/, act: 'left' },
      { keyword: 0x66, words: /^port$/, act: 'left' },
      { keyword: 0x67, words: /^(come about|turn around)$/, act: 'about' },
      { keyword: 0x6a, words: /^drop anchor$/, act: 'drop' },
      { keyword: 0x6b, words: /^raise anchor$/, act: 'raise' },
      { keyword: 0x43, words: /^remove name$/, act: 'unname' },
      { keyword: 0x42, words: /^set name /, act: 'name' },
      { keyword: 0x44, words: /^name$/, act: 'sayname' },
      { keyword: -1, words: /^start tracking$/, act: 'track' },
      { keyword: -1, words: /^stop tracking$/, act: 'untrack' },
      { keyword: 0x60, words: /^nav$/, act: 'nav' },
      { keyword: 0x61, words: /^start$/, act: 'start' },
      { keyword: 0x62, words: /^continue$/, act: 'continue' },
      { keyword: 0x63, words: /^goto\s*\d+$/, act: 'goto' },
      { keyword: 0x64, words: /^single\s*\d+$/, act: 'single' },
    ];

    function rename(ship: number, data: BoatData, name: string | undefined, by: Being): void {
      const next: BoatData = { ...data };
      if (name) next.name = name;
      else delete next.name;
      save(ship, next);
      pilotOf(ship)?.showAfresh();
      // A boat of before's tillerman is called by the ship: he is described anew.
      if (typeOf(next).sort === 'classic') shard.thing(next.tiller)?.set('shipName', name);
      shard.emit('renamed', { ship, name: name ?? null, by: by.serial });
      return name ? tillerSay(ship, 1042885, by, name) : tillerSay(ship, 502534, by); // This ship is now called the ~1_NEW_SHIP_NAME~. / This ship now has no name.
    }

    onSpeech((speaker, text, keywords) => {
      const ship = speaker.isPlayer && !speaker.dead ? shipOf(speaker) : undefined;
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data) return;
      const said = text.trim().toLowerCase();
      // By the words; or by the client's keywords for them, the last of those it heard ("slow forward" is heard as "forward" too).
      const found =
        ORDERS.find((one) => one.words.test(said)) ??
        keywords.flatMap((keyword) => ORDERS.find((one) => one.keyword === keyword) ?? []).at(-1);
      if (!found) return;
      // High Seas: no anchor, tracking instead; orders from the crew alone, and none while it is piloted.
      if (hs()) {
        if (found.act === 'drop' || found.act === 'raise') return;
        if (found.act === 'track' || found.act === 'untrack')
          return found.act === 'track' ? track(speaker, ship) : untrack(speaker, true);
        if (!mayCommand(ship, speaker) || pilots.has(ship)) return;
      } else if (found.act === 'track' || found.act === 'untrack') return;
      if (found.order) {
        if (data.anchored && !hs()) return tillerSay(ship, 501419, speaker); // Ar, the anchor is down sir!
        if (scuttled(data)) return tillerSay(ship, 1116687, speaker); // Arr, we be scuttled!
        tillerSay(ship, 501429, speaker); // Aye aye sir.
        return sail(ship, found.order, speaker);
      }
      switch (found.act) {
        case 'stop':
          if (!moving.has(ship)) return tillerSay(ship, 501443, speaker); // Er, the ship is not moving sir.
          stop(ship);
          return tillerSay(ship, 501429, speaker);
        case 'right':
        case 'left':
        case 'about': {
          if (data.anchored && !hs()) return tillerSay(ship, 501419, speaker); // Ar, the anchor is down sir!
          if (scuttled(data)) return tillerSay(ship, 1116687, speaker);
          const going = moving.get(ship)?.order;
          stop(ship);
          tillerSay(ship, 501429, speaker);
          engine.later(0.5, () => {
            if (
              turn(ship, found.act === 'right' ? 1 : found.act === 'left' ? -1 : 2, speaker) &&
              going
            )
              sail(ship, going, speaker);
          });
          return;
        }
        case 'drop':
          if (data.anchored) return tillerSay(ship, 501445, speaker); // Ar, the anchor was already dropped sir.
          stop(ship);
          save(ship, { ...data, anchored: true });
          return tillerSay(ship, 501444, speaker); // Ar, anchor dropped sir.
        case 'raise':
          if (!data.anchored) return tillerSay(ship, 501447, speaker); // Ar, the anchor has not been dropped sir.
          save(ship, { ...data, anchored: undefined });
          return tillerSay(ship, 501446, speaker); // Ar, anchor raised sir.
        case 'name':
        case 'unname': {
          if (speaker.serial !== data.owner && !speaker.isStaff)
            return tillerSay(ship, 1042880, speaker); // Arr! Only the owner of the ship may change its name!
          const name =
            found.act === 'name'
              ? text.trim().slice('set name '.length).trim().slice(0, 40)
              : undefined;
          return rename(ship, data, name, speaker);
        }
        case 'sayname':
          return data.name
            ? tillerSay(ship, 1042881, speaker, data.name)
            : tillerSay(ship, 502526, speaker); // This is the ~1_BOAT_NAME~. / Ar, this ship has no name.
        case 'nav':
          return (data.nav ?? -1) < 0
            ? tillerSay(ship, 1042882, speaker) // I have no current nav point.
            : tillerSay(ship, 1042883, speaker, String((data.nav ?? 0) + 1)); // My current destination navpoint is nav ~1_NAV_POINT_NUM~.
        case 'start':
          if (data.course) save(ship, { ...data, nav: 0 });
          return followCourse(ship, false, speaker);
        case 'continue':
          return followCourse(ship, false, speaker);
        case 'goto':
        case 'single': {
          const nav = navNamed(data, said);
          if (nav === undefined) return tillerSay(ship, 1042551, speaker); // I don't see that navpoint, sir.
          save(ship, { ...data, nav });
          return followCourse(ship, found.act === 'single', speaker);
        }
      }
    });

    // ---- tracking other ships (High Seas) -----------------------------------------

    function track(who: Being, from: number): void {
      const here = recordOf(from);
      if (!here) return;
      const nearest = engine
        .allHouses()
        .filter(
          (one) =>
            one.serial !== from &&
            dataOf(one.serial) !== undefined &&
            one.map === here.map &&
            Math.max(Math.abs(one.x - here.x), Math.abs(one.y - here.y)) <= TRACKING_RANGE,
        )
        .sort(
          (a, b) =>
            Math.max(Math.abs(a.x - here.x), Math.abs(a.y - here.y)) -
            Math.max(Math.abs(b.x - here.x), Math.abs(b.y - here.y)),
        )[0];
      if (!nearest) return;
      tracking.set(who.serial, { ship: nearest.serial, x: nearest.x, y: nearest.y });
      who.pointAt({ map: nearest.map, x: nearest.x, y: nearest.y });
    }
    function untrack(who: Being, lost: boolean): void {
      if (!tracking.delete(who.serial)) return;
      who.pointAt();
      if (lost) who.tellCliloc(503177); // You have lost your quarry.
    }
    /** A ship that moved is followed by every arrow on it. */
    function followTracked(ship: number): void {
      const record = recordOf(ship);
      for (const [serial, arrow] of tracking) {
        if (arrow.ship !== ship || !record) continue;
        arrow.x = record.x;
        arrow.y = record.y;
        shard.being(serial)?.pointAt({ map: record.map, x: record.x, y: record.y });
      }
    }
    every(2.5, () => {
      for (const [serial, arrow] of [...tracking]) {
        const who = shard.being(serial);
        const record = recordOf(arrow.ship);
        if (
          !who ||
          who.gone ||
          !record ||
          record.map !== who.map ||
          who.distanceTo({ map: record.map, x: record.x, y: record.y }) > TRACKING_RANGE
        ) {
          if (who && !who.gone) untrack(who, true);
          else tracking.delete(serial);
        }
      }
    });

    // ---- piloting (High Seas) -------------------------------------------------------

    /** The ship someone pilots, if any. */
    const pilotedBy = (who: Being): number | undefined => {
      for (const [ship, serial] of pilots) if (serial === who.serial) return ship;
      return undefined;
    };
    const mountOf = (who: Being): Thing | undefined =>
      who.worn().find(({ layer }) => layer === 25)?.thing;

    function takeHelm(ship: number, by: Being): void {
      const data = dataOf(ship);
      if (!data) return;
      if (shipOf(by) !== ship) return by.tellCliloc(1116724); // You cannot pilot a ship unless you are aboard it!
      if (typeOf(data).sort === 'galleon' && !mayCommand(ship, by)) return by.tellCliloc(1116726); // This is not your ship!
      const current = pilots.get(ship);
      const holder = current !== undefined ? shard.being(current) : undefined;
      if (holder && holder.serial === by.serial) return void letGo(ship, true);
      if (
        holder &&
        (holder.serial === data.owner ||
          accessRank(levelFor(ship, by)) < accessRank(levelFor(ship, holder)))
      )
        return by.tellCliloc(502221); // Someone else is already using this item.
      if (use<{ isFlying(who: Being): boolean }>('flying')?.isFlying(by))
        return by.tellCliloc(1116615); // You cannot pilot a ship while flying!
      const mount = mountOf(by);
      if (mount && mount.kind !== 'boat mount') return by.tellCliloc(1010097); // You cannot use this while mounted or flying.
      if (!holder && scuttled(data)) return by.tellCliloc(1116725); // This ship is too damaged to sail!
      if (holder) letGo(ship, true);
      stop(ship);
      const item = shard.create('boat mount', { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!item) return;
      item.set('ship', ship);
      if (!by.putOn(item, 25)) return item.remove();
      pilots.set(ship, by.serial);
      by.face(data.facing * 2);
      by.tellCliloc(1116727); // You are now piloting this vessel.
      refresh(ship, by);
      for (const other of aboard(ship))
        if (other.serial !== by.serial) other.tellCliloc(1149664, undefined, { args: by.name }); // ~1_NAME~ has assumed control of the ship.
      shard.emit('piloted', { ship, pilot: by.serial, piloting: true });
    }

    function letGo(ship: number, told: boolean): void {
      const serial = pilots.get(ship);
      if (serial === undefined) return;
      pilots.delete(ship);
      stop(ship);
      const who = shard.being(serial);
      const mount = who ? mountOf(who) : undefined;
      if (mount?.kind === 'boat mount') mount.remove();
      if (who && !who.gone && told) {
        who.tellCliloc(1149592); // You are no longer piloting this vessel.
        refresh(ship, who);
        for (const other of aboard(ship))
          if (other.serial !== serial) other.tellCliloc(1149668, undefined, { args: who.name }); // ~1_NAME~ has relinquished control of the ship.
      }
      shard.emit('piloted', { ship, pilot: serial, piloting: false });
    }

    /**
     * Mouse steering: speed 0 stops, 1 sails slowly that way and 2 fast; told
     * to go fast more than an eighth of a turn off the bow, the ship first
     * comes about to face the nearest way it can (a quarter turn's).
     */
    function steer(who: Being, direction: number, speed: number): void {
      const ship = pilotedBy(who);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data) return;
      if (speed <= 0) return stop(ship);
      if (scuttled(data)) {
        stop(ship);
        return tillerSay(ship, 1116687, who);
      }
      const off = (direction - data.facing * 2 + 8) % 8;
      const order: Order = {
        relative: off,
        seconds: speed > 1 ? 0.25 : 1,
        heading: direction,
        fast: speed > 1,
      };
      if (speed > 1 && off > 1 && off !== 7) {
        const to = (direction % 2 === 0 ? direction : direction - 1) / 2;
        stop(ship);
        engine.later(0.5, () => {
          if (pilots.get(ship) === who.serial && turn(ship, 0, undefined, to))
            sail(ship, order, undefined);
        });
        return;
      }
      const running = moving.get(ship)?.order;
      if (running && running.heading === direction && running.fast === order.fast) return;
      sail(ship, order, undefined);
    }

    // A pilot's own steps steer the ship (a client that walks rather than steers by the mouse).
    forbid('step', (who, to) => {
      const ship = pilotedBy(who);
      if (ship === undefined) return undefined;
      const dx = Math.sign(to.x - who.x);
      const dy = Math.sign(to.y - who.y);
      const direction = OFFSETS.findIndex(([x, y]) => x === dx && y === dy);
      if (direction >= 0) steer(who, direction, 1);
      return { quiet: true };
    });

    // A pilot who dies, leaves the game, leaves the ship, or is knocked from the helm lets go of it.
    onDeath((victim) => {
      const ship = pilotedBy(victim);
      if (ship !== undefined) letGo(ship, true);
    });
    onLogout((who) => {
      for (const [ship, serial] of [...pilots]) if (serial === who.serial) letGo(ship, false);
      tracking.delete(who.serial);
    });
    every(1, () => {
      for (const [ship, serial] of [...pilots]) {
        const who = shard.being(serial);
        if (!who || who.gone || shipOf(who) !== ship || mountOf(who)?.kind !== 'boat mount')
          letGo(ship, who !== undefined && !who.gone);
      }
    });

    function useWheel(wheel: Thing, by: Being): void {
      if (!hs()) return;
      const ship = partOf(wheel);
      if (ship === undefined) return;
      takeHelm(ship, by);
    }

    // ---- damage and repairs (High Seas) ----------------------------------------------

    /** Sets a ship's hit points, showing its damage as its multi does, and what its tillerman says of being scuttled. */
    function setHits(ship: number, hits: number, by?: Being): void {
      const data = dataOf(ship);
      if (!data) return;
      const top = most(data);
      const was = levelOf(data);
      const next: BoatData = { ...data };
      const value = Math.max(0, Math.min(top, Math.round(hits)));
      if (value >= top) delete next.hits;
      else next.hits = value;
      save(ship, next);
      const now = levelOf(next);
      if (now === was) return;
      retip(next);
      if (typeOf(next).sort === 'galleon') {
        const multi = shownMulti(next);
        const record = recordOf(ship);
        if (record && record.multi !== multi) {
          engine.moveMulti(ship, { dx: 0, dy: 0, multi });
          relayout(ship, next, multi);
          cannons()?.shipChanged(ship);
        }
      }
      // Arr, we be scuttled! (A ship under way takes its new pace at its next step.)
      if (now === 4) shipSay(ship, 1116687, by);
    }

    function damage(ship: number, amount: number, by?: Being): void {
      const data = dataOf(ship);
      if (!data || !hs() || amount <= 0) return;
      let hits = hitsOf(data) - amount;
      // On Trammel nothing scuttles a ship (Publish 68.3).
      const floor = Math.ceil((most(data) * 25) / 100);
      if (recordOf(ship)?.map === TRAMMEL) hits = Math.max(hits, Math.min(hitsOf(data), floor));
      setHits(ship, hits, by);
      shard.emit('damaged', { ship, amount, hits: hitsOf(dataOf(ship)!), by: by?.serial ?? null });
    }

    /** What of a kind of thing someone and a galleon's hold have, and a way to use it up: lumber or cloth. */
    function supplies(
      by: Being,
      ship: number,
      kinds: (thing: Thing) => boolean,
    ): {
      have: number;
      use(amount: number): void;
    } {
      const hold = shard.thing(dataOf(ship)?.hold ?? 0);
      const holdIsGalleons = hold?.kind === 'galleon hold';
      const found: Thing[] = [];
      const walk = (where: Thing | undefined): void => {
        for (const thing of where?.contents() ?? []) {
          if (kinds(thing)) found.push(thing);
          else if (thing.isContainer) walk(thing);
        }
      };
      walk(by.pack);
      if (holdIsGalleons) walk(hold);
      return {
        have: found.reduce((sum, thing) => sum + thing.amount, 0),
        use(amount: number) {
          let left = amount;
          for (const thing of found) {
            if (left <= 0) break;
            const take = Math.min(left, thing.amount);
            thing.consume(take);
            left -= take;
          }
        },
      };
    }
    const isLumber = (thing: Thing): boolean => LUMBER.has(thing.graphic);
    const isCloth = (thing: Thing): boolean => CLOTH.has(thing.graphic);

    function emergencyRepairs(ship: number, by: Being): void {
      const data = dataOf(ship);
      if (!data) return;
      if (!isScuttled(hitsOf(data), most(data))) return by.tellCliloc(1116595); // Your ship is not in need of emergency repairs in order to sail.
      if (propped(data))
        return by.tellCliloc(1116592, undefined, {
          args: String(Math.ceil(((data.propped ?? 0) - Date.now()) / 60000)),
        }); // Your ship is underway with emergency repairs holding for an estimated ~1_TIME~ more minutes.
      const wood = supplies(by, ship, isLumber);
      const cloth = supplies(by, ship, isCloth);
      if (wood.have < EMERGENCY_WOOD || cloth.have < EMERGENCY_CLOTH)
        return by.tellCliloc(1116591, undefined, { args: `${EMERGENCY_CLOTH}\t${EMERGENCY_WOOD}` }); // You need a minimum of ~1_CLOTH~ yards of cloth and ~2_WOOD~ pieces of lumber to effect emergency repairs.
      wood.use(EMERGENCY_WOOD);
      cloth.use(EMERGENCY_CLOTH);
      const until = Date.now() + EMERGENCY_MINUTES * 60000;
      save(ship, { ...data, propped: until });
      by.tellCliloc(1116592, undefined, { args: String(EMERGENCY_MINUTES) });
      shard.emit('repaired', { ship, by: by.serial, emergency: true });
      after(EMERGENCY_MINUTES * 60, () => {
        const now = dataOf(ship);
        if (now?.propped !== until) return;
        save(ship, { ...now, propped: undefined });
        for (const who of aboard(ship)) who.tellCliloc(1116765); // The emergency repairs have given out!
      });
    }

    /** Whether a ship is near enough land, or a dock, to be mended for good. */
    function nearLandOrDock(ship: number): boolean {
      const record = recordOf(ship);
      if (!record) return false;
      for (let dx = -REPAIR_RANGE; dx <= REPAIR_RANGE; dx++)
        for (let dy = -REPAIR_RANGE; dy <= REPAIR_RANGE; dy++) {
          const ground = engine.groundAt({ map: record.map, x: record.x + dx, y: record.y + dy });
          if (!ground) continue;
          if (!WATER_LAND.has(ground.land)) return true;
          if (
            ground.fixtures.some((id) => {
              const name = engine.tileInfo(id).name.toLowerCase();
              return name === 'wooden plank' || name === 'pier';
            })
          )
            return true;
        }
      return false;
    }

    function permanentRepairs(ship: number, by: Being): void {
      const data = dataOf(ship);
      if (!data) return;
      if (!nearLandOrDock(ship)) return by.tellCliloc(1116594); // Your ship must be near shore or a sea market in order to effect permanent repairs.
      if (hitsOf(data) >= most(data)) return by.tellCliloc(1116596); // Your ship is in pristine condition and does not need repairs.
      const wood = supplies(by, ship, isLumber);
      const cloth = supplies(by, ship, isCloth);
      const durability = (hitsOf(data) / most(data)) * 100;
      const plan = permanentRepair(
        durability,
        { carpentry: by.skill('Carpentry'), tailoring: by.skill('Tailoring') },
        { wood: wood.have, cloth: cloth.have },
      );
      if ('wanted' in plan)
        return by.tellCliloc(1116593, undefined, {
          args: `${plan.wanted.cloth}\t${plan.wanted.wood}`,
        }); // You need a minimum of ~1_CLOTH~ yards of cloth and ~2_WOOD~ pieces of lumber to effect repairs to this ship.
      wood.use(plan.wood);
      cloth.use(plan.cloth);
      const hits = hitsOf(data) + (most(data) - hitsOf(data)) * plan.share;
      save(ship, { ...dataOf(ship)!, propped: undefined });
      setHits(ship, hits, by);
      const now = Math.floor((hitsOf(dataOf(ship)!) / most(data)) * 100);
      by.tellCliloc(1116598, undefined, { args: `${plan.cloth}\t${plan.wood}\t${now}` }); // You effect permanent repairs using ~1_CLOTH~ yards of cloth and ~2_WOOD~ pieces of lumber. The ship is now ~3_DMGPCT~% repaired.
      shard.emit('repaired', {
        ship,
        by: by.serial,
        emergency: false,
        hits: hitsOf(dataOf(ship)!),
      });
    }

    // ---- paint (High Seas) ------------------------------------------------------------

    function showPaint(ship: number, data: BoatData): void {
      const hue = paintedHue(data.paint);
      engine.setMultiHue(ship, hue);
      for (const { thing, role } of fixtures(ship))
        if (role !== 'line' && role !== 'wheel') thing.setHue(hue);
    }

    function usePaint(paint: Thing, by: Being): void {
      if (!paint.holder?.is(by)) return;
      const remover = paint.kind === 'boat paint remover';
      if (!remover) by.tellCliloc(1116613); // Select the main mast of the ship you wish to dye.
      by.pickThen((picked) => {
        const spot = picked?.thing?.spot ?? picked?.spot ?? picked?.being;
        const at = spot ? engine.houseAt({ map: by.map, x: spot.x, y: spot.y }) : undefined;
        const ship = picked?.thing ? (partOf(picked.thing) ?? at?.serial) : at?.serial;
        const data = ship !== undefined ? dataOf(ship) : undefined;
        if (ship === undefined || !data || typeOf(data).sort !== 'galleon' || shipOf(by) !== ship)
          return by.tellCliloc(1116612); // You must target the main mast of the ship you wish to dye.
        if (!atLeast(ship, by, 'captain'))
          return by.tell('You must be the captain to paint this ship!');
        const now: Paint = { ...(data.paint ?? { base: 0 }) };
        if (remover) {
          if (now.paint === undefined) return;
          delete now.paint;
          delete now.coats;
          delete now.fades;
        } else if (paint.data['permanent'] === true) {
          if ((now.coats ?? 0) > 0) return by.tellCliloc(1149826); // You cannot apply this paint to your ship while it has other paints on it...
          now.base = paint.hue;
          by.tellCliloc(1116775); // You apply the permanent paint to your ship.  This is now the base color of your ship.
        } else {
          if ((now.coats ?? 0) > 0 && now.paint !== paint.hue) return by.tellCliloc(1149826);
          if ((now.coats ?? 0) >= MOST_COATS) return by.tellCliloc(1116774); // You have reached this paint color's maximum intensity.
          now.paint = paint.hue;
          now.coats = (now.coats ?? 0) + 1;
          now.fades = Date.now() + FADE_MS;
          by.tellCliloc(1116771); // You apply a fresh coat of paint to your ship.
        }
        paint.consume(1);
        const next = { ...data, paint: now };
        save(ship, next);
        showPaint(ship, next);
        shard.emit('painted', { ship, by: by.serial, hue: paintedHue(now) });
      });
    }

    // A coat of paint fades every two weeks.
    every(60, () => {
      for (const ship of ships()) {
        const data = dataOf(ship);
        const paint = data?.paint;
        if (!data || !paint?.coats || (paint.fades ?? 0) > Date.now()) continue;
        const coats = paint.coats - 1;
        const now: Paint =
          coats > 0 ? { ...paint, coats, fades: Date.now() + FADE_MS } : { base: paint.base };
        const next = { ...data, paint: now };
        save(ship, next);
        showPaint(ship, next);
      }
    });

    // ---- security windows (High Seas) ---------------------------------------------------

    /** The head of a ship's manifest windows: its name and its owner's. */
    const headOf = (data: BoatData): Manifest => ({
      ...(data.name ? { ship: data.name } : {}),
      ...(shard.nameOf(data.owner) ? { owner: shard.nameOf(data.owner)! } : {}),
    });
    /** Saves a ship's security as it is now changed, and says so. */
    function setAccess(ship: number, by: Being, data: BoatData, next: Access): void {
      save(ship, { ...data, access: next });
      shard.emit('access', { ship, by: by.serial, access: next });
    }

    /** Security Settings: shown again after each change, as the game does. */
    function securityWindow(ship: number, by: Being): void {
      const data = dataOf(ship);
      if (!data || !atLeast(ship, by, 'captain')) return;
      securitySheet(data.access ?? NEW_ACCESS(), headOf(data)).showThen(by, (answer) => {
        const now = dataOf(ship);
        if (!answer || !now || !atLeast(ship, by, 'captain')) return;
        const { pressed } = answer;
        if (pressed === 'list') return accessList(ship, by);
        const next: Access = { ...(now.access ?? NEW_ACCESS()) };
        if ('counts' in pressed) next.partyCounts = pressed.counts;
        else next[pressed.field] = pressed.level;
        setAccess(ship, by, now, next);
        securityWindow(ship, by);
      });
    }

    /** The access list: those given a level by name, each to see in Grant Access. */
    function accessList(ship: number, by: Being): void {
      const data = dataOf(ship);
      if (!data || !atLeast(ship, by, 'captain')) return;
      const entries = Object.entries(data.access?.list ?? {})
        .filter(([serial]) => Number(serial) !== data.owner)
        .map(([serial, level]) => ({
          serial: Number(serial),
          name: shard.nameOf(Number(serial)) ?? 'someone',
          level,
        }));
      accessListSheet(entries, headOf(data)).showThen(by, (answer) => {
        if (!answer || !dataOf(ship) || !atLeast(ship, by, 'captain')) return;
        if (answer.pressed === 'main') return securityWindow(ship, by);
        grantWindow(ship, by, answer.pressed.change);
      });
    }

    /**
     * Grant Access for someone (by serial): their effective level and what gives it,
     * to be put on the list at a level or taken off it. Shown again after each
     * change, as the game does.
     */
    function grantWindow(ship: number, by: Being, serial: number): void {
      const data = dataOf(ship);
      if (!data || !atLeast(ship, by, 'captain')) return;
      const access = data.access ?? NEW_ACCESS();
      const who = shard.being(serial);
      const listed = access.list[String(serial)];
      const ties = who ? tiesOf(data, who) : { inParty: false, inGuild: false };
      const view: GrantView = {
        name: shard.nameOf(serial) ?? 'someone',
        // One not in the game now has what the list gives them.
        level: who ? levelFor(ship, who) : (listed ?? 'none'),
        access,
        inParty: ties.inParty,
        inGuild: ties.inGuild,
      };
      grantSheet(view, headOf(data)).showThen(by, (answer) => {
        const now = dataOf(ship);
        if (!answer || !now || !atLeast(ship, by, 'captain')) return;
        const { pressed } = answer;
        if (pressed === 'main') return securityWindow(ship, by);
        if (pressed === 'list') return accessList(ship, by);
        const had = now.access ?? NEW_ACCESS();
        const list = { ...had.list };
        if (pressed === 'remove') delete list[String(serial)];
        else if (ACCESS_LEVELS.includes(pressed.level)) list[String(serial)] = pressed.level;
        setAccess(ship, by, now, { ...had, list });
        if (pressed === 'remove') return accessList(ship, by);
        grantWindow(ship, by, serial);
      });
    }

    function resetSecurity(ship: number, by: Being): void {
      confirmThen(
        by,
        shipConfirm('Reset Security', "Are you sure you wish to clear your ship's access list?"),
        (sure) => {
          const now = dataOf(ship);
          if (!sure || !now || !atLeast(ship, by, 'captain')) return;
          const next: Access = { ...(now.access ?? NEW_ACCESS()), list: {} };
          save(ship, { ...now, access: next });
          shard.emit('access', { ship, by: by.serial, access: next });
        },
      );
    }

    /** The captain stations the pilot elsewhere on the deck (1116736). */
    function movePilot(ship: number, by: Being): void {
      by.tellCliloc(1116736); // Where do you wish to station the pilot?
      by.pickThen((picked) => {
        const spot = picked?.spot;
        const data = dataOf(ship);
        const record = recordOf(ship);
        const man = pilotOf(ship);
        if (!spot || !data || !record || !man) return;
        const at = { map: record.map, x: spot.x, y: spot.y };
        const z = engine.standableZ(at);
        if (
          engine.houseAt(at)?.serial !== ship ||
          z === undefined ||
          shard.at(at).length > 0 ||
          shard.thingsAt(at).length > 0
        ) {
          by.tellCliloc(1011577); // This is an invalid location.
          return movePilot(ship, by);
        }
        engine.teleport(man, { ...at, z });
        if (data.pilot)
          save(ship, {
            ...data,
            pilot: { ...data.pilot, at: [at.x - record.x, at.y - record.y, z - record.z] },
          });
      });
    }

    // ---- runes and keys: travelling to a ship --------------------------------------------

    function findById(id: number): number | undefined {
      return ships().find((ship) => dataOf(ship)?.id === id);
    }

    /** Where a ship's runes lead: its deck, so far astern of its middle (a boat of before: a step astern of it, three higher). */
    function deckOf(ship: number): Required<Spot> | undefined {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return undefined;
      const type = typeOf(data);
      const [dx, dy] = turned(0, type.sort === 'galleon' ? (type.rune ?? 0) : 1, data.facing);
      const at = { map: record.map, x: record.x + dx, y: record.y + dy };
      return { ...at, z: engine.standableZ(at) ?? record.z + (type.deck ?? 3) };
    }

    function travelMark(thing: Thing, who: Being): Spot | number | undefined {
      const runeOf = thing.data['shipRune'];
      if (typeof runeOf === 'number') {
        const ship = findById(runeOf);
        if (ship === undefined) return store.get(`docked:${runeOf}`) ? 1149569 : 1116767; // That ship is in dry dock. / The ship could not be located.
        if (!atLeast(ship, who, 'passenger') && !scuttledGalleonOpen(ship, who)) return 1116617; // You do not have permission to board this ship.
        return deckOf(ship);
      }
      if (thing.kind === 'ship key') {
        const ship = ships().find((one) => dataOf(one)?.key === thing.data['keyValue']);
        return ship === undefined ? 502357 : deckOf(ship); // I can not recall from that object.
      }
      return undefined;
    }

    // ---- the serpent pillars ---------------------------------------------------

    /** What the decoration keeps on a serpent pillar: its word, whether it works, and the sea it leads to (x, y, width, height). */
    type Pillar = { word: string; active?: boolean; area?: [number, number, number, number] };

    /** Takes a ship, all aboard and its parts, so many tiles at once. */
    function carry(ship: number, dx: number, dy: number): void {
      const record = recordOf(ship);
      if (!record) return;
      engine.moveMulti(ship, { dx, dy });
      const data = dataOf(ship);
      if (data) save(ship, { ...data, lastUsed: Date.now() });
      followTracked(ship);
    }

    onSpeech((speaker, text) => {
      const said = text.toLowerCase();
      for (const thing of engine.thingsNear(speaker, PILLAR_RANGE)) {
        if (thing.kind !== 'serpent pillar' || thing.container !== undefined) continue;
        const pillar = thing.data['pillar'] as Pillar | undefined;
        if (!pillar || pillar.word === '' || said !== pillar.word) continue;
        const ship = shipOf(speaker);
        const record = ship !== undefined ? recordOf(ship) : undefined;
        if (ship === undefined || !record) return;
        if (pillar.active === false || !pillar.area) return tillerSay(ship, 502507, speaker); // Ar, Legend has it that these pillars are inactive! No man knows how it might be undone!
        const [x, y, width, height] = pillar.area;
        for (let i = 0; i < PILLAR_TRIES; i++) {
          const to = {
            map: record.map,
            x: x + Math.floor(Math.random() * width),
            y: y + Math.floor(Math.random() * height),
            z: record.z,
          };
          if (fits(record.multi, to, ship)) return carry(ship, to.x - record.x, to.y - record.y);
        }
        return tillerSay(ship, 502508, speaker); // Ar, I refuse to take that matey through here!
      }
    });

    // ---- dry docking ----------------------------------------------------------

    const hasKey = (where: Thing | undefined, key: number): boolean =>
      (where?.contents() ?? []).some(
        (thing) =>
          (thing.kind === 'ship key' && thing.data['keyValue'] === key) ||
          (thing.isContainer && hasKey(thing, key)),
      );

    /** Why a ship may not be dry docked by someone now, in the client's words; nothing if it may. */
    function dockProblem(ship: number, by: Being): number | undefined {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return 502581; // I cannot find the ship!
      if (by.dead) return 502493; // You appear to be dead.
      if (hs() && hitsOf(data) < most(data)) return 1116324; // The ship must be fully repaired before it can be docked!
      if (cannons()?.loaded(ship)) return 1116323; // You cannot dock the ship with loaded weapons on deck!
      if (typeOf(data).sort === 'classic' && !hasKey(by.pack, data.key) && !by.isStaff)
        return 502494; // You must have a key to the ship to dock the boat.
      // Before High Seas, when ships had anchors, only one at anchor is docked.
      if (typeOf(data).sort === 'classic' && !hs() && !data.anchored) return 1010570; // You must lower the anchor to dock the boat.
      const parts = new Set([
        data.tiller,
        data.hold,
        ...data.planks,
        ...engine.fittingsOf(ship).map((thing) => thing.serial),
        // Its cannons are no clutter: they are stowed with it.
        ...(cannons()?.of(ship) ?? []),
      ]);
      const plan = engine.footprint(record.multi, record) ?? { tiles: [] };
      // Anyone aboard, a creature as much as a player; but for a galleon's own pilot.
      const man = pilotMen.get(ship);
      const creatureAboard = plan.tiles.some((tile) =>
        shard
          .at({ map: record.map, x: tile.x, y: tile.y })
          .some((one) => !one.isPlayer && !one.dead && one.serial !== man && shipOf(one) === ship),
      );
      if (aboard(ship).length > 0 || creatureAboard) return 502495; // You cannot dock the ship with beings on board!
      if (
        plan.tiles.some((tile) =>
          shard
            .thingsAt({ map: record.map, x: tile.x, y: tile.y })
            .some((thing) => !parts.has(thing.serial)),
        )
      )
        return 502496; // You cannot dock the ship with a cluttered deck.
      if ((shard.thing(data.hold)?.contents().length ?? 0) > 0) return 502497; // Make sure your hold is empty, and try again!
      return undefined;
    }

    /** Who may dry dock a ship: before High Seas whoever holds its key (which is asked for after); from it, its owner alone. */
    const mayDock = (data: BoatData, by: Being): boolean =>
      by.isStaff || by.serial === data.owner || (!hs() && typeOf(data).sort === 'classic');

    async function dryDock(ship: number, by: Being, fee = 0): Promise<void> {
      const data = dataOf(ship);
      if (!data) return;
      if (!mayDock(data, by)) return;
      const problem = dockProblem(ship, by);
      if (problem !== undefined) return by.tellCliloc(problem);
      if (
        fee > 0 &&
        by.gold < fee &&
        (use<{ balance(who: Being): number }>('trade')?.balance(by) ?? 0) < fee
      )
        return by.tellCliloc(1116506, undefined, { args: String(fee) }); // The price is ~1_price~ and I will accept nothing less!
      const sure = await confirm(
        by,
        shipConfirm('Dry dock', 'Are you sure you want to dry dock this ship?'),
      );
      // Asked again: the ship may have changed while they thought.
      const kept = sure ? dataOf(ship) : undefined;
      if (!kept || !mayDock(kept, by)) return;
      const again = dockProblem(ship, by);
      if (again !== undefined) return by.tellCliloc(again);
      const type = typeOf(kept);
      // The ship in dry dock is made before anything is taken: with nowhere to put it, the ship stays on the water.
      const docked = type.sort === 'rowboat' ? undefined : by.give('dry docked ship', 1);
      if (type.sort !== 'rowboat' && !docked) return;
      if (
        fee > 0 &&
        !by.pay(fee) &&
        !use<{ takeFromBank(who: Being, amount: number): boolean }>('trade')?.takeFromBank(by, fee)
      ) {
        docked?.remove();
        return by.tellCliloc(1116506, undefined, { args: String(fee) });
      }
      stop(ship);
      if (type.sort === 'rowboat') {
        // A rowboat is not kept: dry docked, it is gone.
        sink(ship, 'docked');
        return;
      }
      // The keys go with it.
      const sweep = (where: Thing | undefined): void => {
        for (const thing of where?.contents() ?? []) {
          if (thing.kind === 'ship key' && thing.data['keyValue'] === kept.key) thing.remove();
          else if (thing.isContainer) sweep(thing);
        }
      };
      if (type.sort === 'classic') {
        sweep(by.pack);
        sweep(engine.showBankBox(by));
      }
      dockedOf(ship, kept, docked);
      sink(ship, 'docked');
      use<{ shipDocked(by: Being): void }>('reward-addons')?.shipDocked(by);
    }

    /** Makes a dry docked ship of one afloat: its kind, name, number, access, paint and cannons, kept on it. */
    function dockedOf(ship: number, data: BoatData, docked: Thing | undefined): Thing | undefined {
      const type = typeOf(data);
      docked?.set('shipType', data.type);
      if (data.name) docked?.set('shipName', data.name);
      if (data.id !== undefined) {
        docked?.set('shipId', data.id);
        store.set(`docked:${data.id}`, true);
      }
      if (data.access) docked?.set('shipAccess', data.access);
      if (data.paint) docked?.set('shipHue', data.paint.base);
      const stowed = cannons()?.stow(ship) ?? [];
      if (stowed.length > 0) docked?.set('shipCannons', stowed);
      docked?.rename(
        `${data.name ? `the ${data.name}` : type.sort === 'galleon' ? `a ${type.name}` : 'a ship'} (dry docked)`,
      );
      return docked;
    }

    /**
     * From High Seas, a ship that decays, of an account with a veteran's
     * lighthouse standing in a house (game/features/veteran-rewards/addons.ts), is not lost: it lies
     * dry docked in that house's moving crate, with the weapons from its hold
     * (Publish 85: "Recovers any ship except rowboats", "All weapons will be
     * saved", "All other items will be destroyed"). True if it was.
     */
    function recover(ship: number, data: BoatData): boolean {
      if (!hs() || typeOf(data).sort === 'rowboat') return false;
      const lighthouse = use<{
        lighthouseHouse(account: string | undefined): number | undefined;
        shipRecovered(owner: number, house: number, docked: Thing): void;
      }>('reward-addons');
      const house = lighthouse?.lighthouseHouse(engine.accountOfCharacter(data.owner));
      const crates = use<Houses>('houses');
      const at = house !== undefined ? crates?.banSpotOf(house) : undefined;
      if (house === undefined || !crates || !at) return false;
      for (const thing of shard.thing(data.hold)?.contents() ?? [])
        if (thing.arms?.weapon) crates.dropInCrate(house, thing);
      const docked = dockedOf(ship, data, shard.create('dry docked ship', at));
      if (!docked) return false;
      crates.dropInCrate(house, docked);
      sink(ship, 'recovered');
      lighthouse?.shipRecovered(data.owner, house, docked);
      return true;
    }

    async function useTiller(tiller: Thing, by: Being): Promise<void> {
      const ship = partOf(tiller);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data) return;
      // From High Seas the tillerman is the helm.
      if (hs()) {
        // Hailed from far off only to dry dock the ship: the helm is taken from beside him.
        if (shipOf(by) === ship && !by.canReach(tiller)) return by.tellCliloc(500295); // You are too far away to do that.
        return takeHelm(ship, by);
      }
      // From aboard, its owner is asked its name; anyone else is growled at.
      if (shipOf(by) === ship) {
        if (by.serial !== data.owner && !by.isStaff)
          return tillerSay(ship, 1042876 + Math.floor(Math.random() * 4), by); // Arr, don't do that! / Arr, leave me alone! / Arr, watch what thour'rt doing, matey! / Arr! Do that again and I'll throw ye overhead!
        tillerSay(ship, 502580, by); // What dost thou wish to name thy ship?
        return askName(ship, by);
      }
      return dryDock(ship, by);
    }

    function sink(
      ship: number,
      why: 'docked' | 'decayed' | 'staff' | 'abandoned' | 'replaced' | 'recovered',
    ): void {
      const data = dataOf(ship);
      const record = recordOf(ship);
      stop(ship);
      letGo(ship, true);
      sinking.delete(ship);
      const man = pilotOf(ship);
      pilotMen.delete(ship);
      if (man) (man as Creature).remove?.();
      for (const serial of [data?.tiller, data?.hold, ...(data?.planks ?? [])])
        if (serial) shard.thing(serial)?.remove();
      for (const thing of engine.fittingsOf(ship)) thing.remove();
      // Its cannons go down with it (a ship dry docked has stowed them first).
      cannons()?.shipGone(ship);
      store.delete(`boat:${ship}`);
      engine.razeHouse(ship);
      for (const [serial, arrow] of [...tracking])
        if (arrow.ship === ship) {
          const who = shard.being(serial);
          if (who) untrack(who, true);
        }
      if (why !== 'docked' && why !== 'recovered' && data?.id !== undefined)
        store.delete(`docked:${data.id}`);
      shard.emit(why === 'docked' ? 'docked' : 'sunk', {
        ship,
        kind: data ? typeOf(data).name : null,
        owner: data?.owner ?? null,
        why,
        ...(record ? { map: record.map, x: record.x, y: record.y } : {}),
      });
    }

    /**
     * A ship whose time is up goes down: its tillerman (or its pilot) cries
     * out five times, five seconds apart, for whoever is near to hear, and
     * then it is gone, or lies dry docked by its owner's lighthouse.
     */
    function founder(ship: number): void {
      if (sinking.has(ship)) return;
      sinking.add(ship);
      stop(ship);
      let cries = 0;
      const cry = (): void => {
        const data = dataOf(ship);
        if (!data || !sinking.has(ship)) return;
        const words = SINKING_CRIES[cries++];
        if (words === undefined) {
          sinking.delete(ship);
          if (recover(ship, data))
            return shard.log(
              `a ship (0x${ship.toString(16)}) has decayed, and was kept by its lighthouse`,
            );
          shard.log(`a ship (0x${ship.toString(16)}) has sunk`);
          return sink(ship, 'decayed');
        }
        if (pilotOf(ship)) shipSay(ship, words, undefined);
        else if (typeOf(data).sort === 'classic')
          shard.thing(data.tiller)?.sayCliloc(words, undefined, 0x3b2);
        after(5, cry);
      };
      after(1, cry);
    }

    // A ship with a player aboard is kept as new. One left alone for thirteen days goes down, if it is not moving; an
    // abandoned one when its time is up.
    every(60, () => {
      const manned = new Set(shard.players().map((who) => (who.gone ? undefined : shipOf(who))));
      for (const ship of ships()) {
        const data = dataOf(ship);
        if (!data) continue;
        if (data.abandoned !== undefined && data.abandoned <= Date.now()) {
          shard.log(`an abandoned ship (0x${ship.toString(16)}) has sunk`);
          sink(ship, 'abandoned');
          continue;
        }
        if (sinking.has(ship)) continue;
        if (manned.has(ship)) {
          refresh(ship);
          continue;
        }
        retip(data);
        if (Date.now() - data.lastUsed < DECAY_MS || moving.has(ship)) continue;
        founder(ship);
      }
    });

    // ---- the harbor master and the dockmaster ------------------------------------------

    function harborRune(by: Being, master: Being): void {
      const ship = shipOwnedBy(by.serial);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data) return sayCliloc(master, 1116767); // The ship could not be located.
      const bank = use<{ takeFromBank(who: Being, amount: number): boolean }>('trade');
      if (!bank?.takeFromBank(by, RUNE_FEE)) return sayCliloc(master, 500192); // Begging thy pardon, but thou canst not afford that.
      if (typeOf(data).sort === 'galleon') {
        makeRune(ship, by.pack);
        return sayCliloc(master, 1149580); // A recall rune to your ship has been placed in your backpack.
      }
      const key = by.give('ship key', 1);
      key?.set('keyValue', data.key);
    }

    async function abandon(by: Being): Promise<void> {
      const ship = shipOwnedBy(by.serial);
      if (ship === undefined) return;
      const sure = await confirm(by, shipConfirm('Abandon Ship', ABANDON_WARNING));
      const data = dataOf(ship);
      if (!sure || !data) return by.tellCliloc(1042021); // Cancelled.
      const at = Date.now() + ABANDON_MINUTES * 60000;
      save(ship, { ...data, abandoned: at });
      by.tellCliloc(1150111); // Your ship has been abandoned. It will decay within five minutes.
      after(ABANDON_MINUTES * 60, () => {
        const now = dataOf(ship);
        if (now?.abandoned === at) sink(ship, 'abandoned');
      });
    }

    /**
     * A character deleted: each ship they owned is abandoned for them, and goes down five minutes later as an
     * abandoned ship does, with all aboard it and in its hold, for nobody may dock or sail it again; and they are
     * taken off every other ship's access list.
     */
    on('character.deleted', (event) => {
      const serial = Number(event['serial']);
      if (!Number.isInteger(serial)) return;
      for (const ship of ships()) {
        const data = dataOf(ship);
        if (!data) continue;
        if (data.owner === serial) {
          if (data.abandoned !== undefined) continue;
          const at = Date.now() + ABANDON_MINUTES * 60000;
          save(ship, { ...data, abandoned: at });
          shard.log(`a ship (0x${ship.toString(16)}) is abandoned: its owner was deleted`);
          after(ABANDON_MINUTES * 60, () => {
            if (dataOf(ship)?.abandoned === at) sink(ship, 'abandoned');
          });
        } else if (data.access?.list[String(serial)] !== undefined) {
          const list = { ...data.access.list };
          delete list[String(serial)];
          save(ship, { ...data, access: { ...data.access, list } });
        }
      }
    });

    function dockmasterDock(by: Being, master: Being): void {
      const ship = shipOwnedBy(by.serial);
      const record = ship !== undefined ? recordOf(ship) : undefined;
      if (
        ship === undefined ||
        !record ||
        record.map !== master.map ||
        master.distanceTo({ map: record.map, x: record.x, y: record.y }) > DOCKMASTER_RANGE
      )
        return sayCliloc(master, 502581); // I cannot find the ship!
      void dryDock(ship, by, DOCKING_FEE);
    }

    // ---- what clicking on things and people offers --------------------------------------

    function menu(viewer: Being, target: Being): MenuEntry[] {
      if (!hs() || viewer.dead) return [];
      const galleon = target.data['galleon'];
      if (typeof galleon === 'number' && target.kind === 'galleonpilot')
        return pilotMenu(galleon, viewer);
      if (target.kind === 'harbormaster')
        return [
          { cliloc: 1149570, range: 6, run: () => harborRune(viewer, target) }, // Ship Recall Rune
          ...(shipOwnedBy(viewer.serial) !== undefined &&
          dataOf(shipOwnedBy(viewer.serial)!)?.abandoned === undefined
            ? [{ cliloc: 1150110, range: 6, run: () => void abandon(viewer) }] // Abandon Ship
            : []),
        ];
      if (target.kind === 'dockmaster')
        return [{ cliloc: 1149575, range: 5, run: () => dockmasterDock(viewer, target) }]; // Dry Dock
      // A galleon's owner, aboard it, may set another player's access from that player's menu.
      const on = shipOf(viewer);
      const data = on !== undefined ? dataOf(on) : undefined;
      if (
        target.isPlayer &&
        !target.is(viewer) &&
        on !== undefined &&
        data !== undefined &&
        typeOf(data).sort === 'galleon' &&
        data.owner === viewer.serial
      )
        return [{ cliloc: 1116566, range: 15, run: () => grantWindow(on, viewer, target.serial) }]; // Ship Access
      return [];
    }

    function pilotMenu(ship: number, viewer: Being): MenuEntry[] {
      const data = dataOf(ship);
      if (!data) return [];
      if (shipOf(viewer) !== ship)
        return [{ cliloc: 1116520, range: 12, run: () => void dryDock(ship, viewer) }]; // Dry Dock
      const entries: MenuEntry[] = [];
      if (atLeast(ship, viewer, 'crew'))
        entries.push(
          { cliloc: 1116589, range: 5, run: () => emergencyRepairs(ship, viewer) }, // Emergency Repairs
          { cliloc: 1116590, range: 5, run: () => permanentRepairs(ship, viewer) }, // Permanent Repairs
        );
      if (atLeast(ship, viewer, 'captain'))
        entries.push(
          { cliloc: 1111680, range: 5, run: () => askName(ship, viewer) }, // Rename Ship
          { cliloc: 1116729, range: 5, run: () => movePilot(ship, viewer) }, // Move Tillerman
          { cliloc: 1149786, range: 5, run: () => securityWindow(ship, viewer) }, // Security Settings
          { cliloc: 1060700, range: 5, run: () => resetSecurity(ship, viewer) }, // Reset Security
        );
      return entries;
    }

    function askName(ship: number, by: Being): void {
      const named = dataOf(ship)?.name;
      askThen(
        by,
        {
          title: 'Rename Ship',
          text: 'Enter the new name of the ship:',
          limit: 40,
          kind: SHIP_NAME_WINDOW,
          ...(named !== undefined ? { value: named } : {}),
        },
        (name) => {
          const data = dataOf(ship);
          if (name === undefined || !data || (by.serial !== data.owner && !by.isStaff)) return;
          rename(ship, data, name.trim().slice(0, 40) || undefined, by);
        },
      );
    }

    function thingMenu(viewer: Being, thing: Thing): MenuEntry[] {
      if (!hs()) return [];
      const ship = partOf(thing);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data) return [];
      const type = typeOf(data);
      const role = thing.data['shipPart'];
      // A boat of before's tillerman, as a galleon's pilot.
      if (type.sort === 'classic' && thing.serial === data.tiller) {
        if (shipOf(viewer) === ship)
          return [
            ...(viewer.serial === data.owner || viewer.isStaff
              ? [{ cliloc: 1111680, range: 3, run: () => askName(ship, viewer) }]
              : []),
            { cliloc: 1116589, range: 5, run: () => emergencyRepairs(ship, viewer) },
            { cliloc: 1116590, range: 5, run: () => permanentRepairs(ship, viewer) },
          ];
        return viewer.serial === data.owner || viewer.isStaff
          ? [{ cliloc: 1116520, range: 12, run: () => void dryDock(ship, viewer) }]
          : [];
      }
      // A rowboat's rope, from ashore: dry docking it is the end of it.
      if (type.sort === 'rowboat' && role === 'line' && shipOf(viewer) !== ship)
        return [{ cliloc: 1116520, range: 12, run: () => void dryDock(ship, viewer) }];
      return [];
    }

    // A map given to a galleon's pilot is its course (from High Seas, when galleons came).
    onGive((giver, receiver, thing) => {
      const ship = receiver.data['galleon'];
      if (receiver.kind !== 'galleonpilot' || typeof ship !== 'number' || !dataOf(ship))
        return undefined;
      if (use<{ of(map: Thing): unknown }>('maps') && isMap(thing)) giveMap(ship, thing, giver);
      return false;
    });
    /** Whether a thing is a map, plotted or not: whatever the maps system draws, and the blank ones. */
    const isMap = (thing: Thing): boolean =>
      thing.data['bounds'] !== undefined || /\bmaps?\b|chart/.test(thing.kind ?? '');

    onUseBeing((by, target) => {
      const ship = target.data['galleon'];
      if (target.kind !== 'galleonpilot' || typeof ship !== 'number' || !dataOf(ship)) return false;
      const data = dataOf(ship)!;
      if (by.serial !== data.owner && !by.isStaff) return false;
      if (shipOf(by) === ship) askName(ship, by);
      else void dryDock(ship, by);
      return true;
    });

    // ---- staff, the panel and the API ------------------------------------------------

    function describe(ship: number): Record<string, unknown> | undefined {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return undefined;
      const type = typeOf(data);
      const pilot = pilots.get(ship);
      return {
        serial: ship,
        kind: type.name,
        sort: type.sort,
        name: data.name ?? null,
        owner: data.owner,
        ownerName: shard.nameOf(data.owner) ?? null,
        map: record.map,
        x: record.x,
        y: record.y,
        facing: ['north', 'east', 'south', 'west'][data.facing],
        multi: record.multi,
        hits: hs() ? hitsOf(data) : null,
        hitsMax: hs() ? most(data) : null,
        damage: hs() ? DAMAGE_LEVELS[levelOf(data)] : null,
        scuttled: scuttled(data),
        moving: moving.has(ship),
        piloted: pilot !== undefined ? (shard.nameOf(pilot) ?? pilot) : null,
        aboard: aboard(ship).map((who) => who.name),
        hold: shard.thing(data.hold)?.contents().length ?? 0,
        // A pirate's or a merchant's (game/features/npc-ships/index.ts), or nobody's but a player's.
        npc: use<{ sortOf(ship: number): string | undefined }>('npc-ships')?.sortOf(ship) ?? null,
        hue: type.sort === 'galleon' ? paintedHue(data.paint) : null,
        paint: data.paint ?? null,
        access: data.access
          ? {
              ...data.access,
              list: Object.fromEntries(
                Object.entries(data.access.list).map(([serial, level]) => [
                  shard.nameOf(Number(serial)) ?? serial,
                  level,
                ]),
              ),
            }
          : null,
        abandoned: data.abandoned !== undefined ? new Date(data.abandoned).toISOString() : null,
        // A galleon's cannons (cannons.ts): each with its size, place, state and damage.
        cannons:
          use<{ describeShip(ship: number): unknown[] }>('cannons')?.describeShip(ship) ?? [],
        course: data.course
          ? { map: data.course.map, points: data.course.points, nav: data.nav ?? -1 }
          : null,
        lastUsed: new Date(data.lastUsed).toISOString(),
      };
    }

    /** Carries a ship off to somewhere it fits within some stretches of sea (the tide at the Sea Market), tried 25 times; false if nowhere would do. */
    function carryOff(
      ship: number,
      rects: readonly (readonly [number, number, number, number])[],
    ): boolean {
      const record = recordOf(ship);
      const data = dataOf(ship);
      if (!record || !data || rects.length === 0) return false;
      for (let i = 0; i < 25; i++) {
        const [x, y, w, h] = rects[Math.floor(Math.random() * rects.length)]!;
        const to = {
          map: record.map,
          x: x + Math.floor(Math.random() * (w + 1)),
          y: y + Math.floor(Math.random() * (h + 1)),
          z: record.z,
        };
        if (!fits(record.multi, to, ship)) continue;
        stop(ship);
        carry(ship, to.x - record.x, to.y - record.y);
        const told = new Set<number>();
        for (const who of [...aboard(ship), shard.being(data.owner)])
          if (who && !who.gone && !told.has(who.serial)) {
            told.add(who.serial);
            who.tellCliloc(1149785); // A strong tide comes and carries your boat to deeper water.
          }
        return true;
      }
      return false;
    }

    /** Carries a ship to a spot of the same facet, stopping it, if it fits there: Corgul's island and back (game/creatures/sea-bosses.ts). */
    function warp(ship: number, to: { x: number; y: number }): boolean {
      const record = recordOf(ship);
      if (!record) return false;
      const at = { map: record.map, x: to.x, y: to.y, z: record.z };
      if (!fits(record.multi, at, ship)) return false;
      stop(ship);
      carry(ship, at.x - record.x, at.y - record.y);
      return true;
    }

    function shipInfo(ship: number) {
      const data = dataOf(ship);
      const record = recordOf(ship);
      if (!data || !record) return undefined;
      return {
        type: typeOf(data),
        facing: data.facing,
        owner: data.owner,
        map: record.map,
        x: record.x,
        y: record.y,
        z: record.z,
      };
    }

    function find(serial: number): number | undefined {
      if (dataOf(serial)) return serial;
      const thing = shard.thing(serial);
      if (thing) return partOf(thing);
      const being = shard.being(serial);
      const galleon = being?.data['galleon'];
      return typeof galleon === 'number' ? galleon : undefined;
    }

    /** Staff's hand on a ship: its hit points, mended whole, sunk, or given back to its owner dry docked. */
    function staff(
      serial: number,
      action: { hits?: number; repair?: boolean; sink?: boolean; dock?: boolean; stop?: boolean },
    ): string | { error: string } {
      const ship = find(serial);
      const data = ship !== undefined ? dataOf(ship) : undefined;
      if (ship === undefined || !data) return { error: 'There is no such ship.' };
      const name = data.name ? `the ${data.name}` : `a ${typeOf(data).name}`;
      if (action.sink) {
        sink(ship, 'staff');
        return `${name} was sunk.`;
      }
      if (action.stop) {
        stop(ship);
        letGo(ship, true);
        return `${name} was stopped.`;
      }
      if (action.repair || action.hits !== undefined) {
        if (!hs()) return { error: 'Ships have hit points from High Seas on.' };
        setHits(ship, action.repair ? most(data) : (action.hits ?? most(data)));
        if (action.repair) save(ship, { ...dataOf(ship)!, propped: undefined });
        return `${name} has ${hitsOf(dataOf(ship)!).toLocaleString('en-US')} of ${most(data).toLocaleString('en-US')} hit points.`;
      }
      if (action.dock) {
        if (!ownerIsPlayer(data))
          return { error: "A pirate's or a merchant's ship is not docked." };
        const owner = shard.being(data.owner);
        if (!owner || owner.gone) return { error: 'Its owner is not in the game.' };
        if (aboard(ship).length > 0) return { error: 'Somebody is aboard.' };
        const hold = shard.thing(data.hold);
        // What is in the hold goes to the owner's bank, so that nothing is lost.
        const bank = engine.showBankBox(owner);
        for (const thing of hold?.contents() ?? []) if (bank) thing.putIn(bank);
        setHits(ship, most(data));
        const docked = owner.give('dry docked ship', 1);
        if (!docked) return { error: "It could not be put in its owner's pack." };
        docked.set('shipType', data.type);
        if (data.name) docked.set('shipName', data.name);
        if (data.id !== undefined) {
          docked.set('shipId', data.id);
          store.set(`docked:${data.id}`, true);
        }
        if (data.access) docked.set('shipAccess', data.access);
        if (data.paint) docked.set('shipHue', data.paint.base);
        // Its cannons are stowed with it, unloaded: what was in them goes to the bank.
        const stowed = cannons()?.stow(ship, bank) ?? [];
        if (stowed.length > 0) docked.set('shipCannons', stowed);
        docked.rename(`${data.name ? `the ${data.name}` : `a ${typeOf(data).name}`} (dry docked)`);
        // A boat of before's keys go with it, as when its owner docks it.
        const sweep = (where: Thing | undefined): void => {
          for (const thing of where?.contents() ?? []) {
            if (thing.kind === 'ship key' && thing.data['keyValue'] === data.key) thing.remove();
            else if (thing.isContainer) sweep(thing);
          }
        };
        if (typeOf(data).sort === 'classic') {
          sweep(owner.pack);
          sweep(bank);
        }
        sink(ship, 'docked');
        return `${name} was dry docked into ${owner.name}'s pack.`;
      }
      return { error: 'Say what to do: hits, repair, stop, dock or sink.' };
    }

    function status(): unknown {
      return {
        highSeas: hs(),
        kinds: BOAT_TYPES.filter((type) => !type.since || engine.era.atLeast(type.since)).map(
          (type) => ({
            name: type.name,
            sort: type.sort,
            deed: type.deed,
            hits: type.hits,
            price: type.price ?? null,
            cannons: type.cannons?.length ?? 0,
            holdStones: type.holdStones ?? null,
          }),
        ),
        ships: ships().flatMap((ship) => describe(ship) ?? []),
        docked: store.keys().filter((key) => key.startsWith('docked:')).length,
      };
    }

    // ---- when the server starts ---------------------------------------------------

    // Nobody pilots a ship when its system starts: a pilot left on the helm when the scripts were read again gets down.
    for (const who of shard.players())
      for (const { thing, layer } of who.worn())
        if (layer === 25 && thing.kind === 'boat mount') thing.remove();

    for (const ship of ships()) {
      const data = dataOf(ship);
      if (!data || !recordOf(ship)) {
        if (data && !recordOf(ship)) store.delete(`boat:${ship}`);
        continue;
      }
      const type = typeOf(data);
      if (type.sort === 'classic') {
        // The fittings the client's data marks for a boat of before stood beside its own parts, raised with it by mistake: they go.
        const own = new Set([data.tiller, data.hold, ...data.planks]);
        for (const thing of engine.fittingsOf(ship))
          if (!own.has(thing.serial) && thing.data['shipPart'] === undefined) {
            engine.setHouseFitting(ship, thing, false);
            thing.remove();
          }
        continue;
      }
      if (type.sort === 'galleon') {
        // His pilot comes back as he was: found (saved with the creatures, or still there when the scripts were only read again), or made afresh.
        const found = engine
          .creatures()
          .find((one) => !one.gone && one.kind === 'galleonpilot' && one.data['galleon'] === ship);
        if (found) pilotMen.set(ship, found.serial);
        else if (data.pilot) {
          makePilot(ship, data, data.pilot.at);
          save(ship, data);
        }
        const hue = paintedHue(data.paint);
        if (hue) engine.setMultiHue(ship, hue);
      }
    }

    provide('boats', {
      useDeed,
      useDocked,
      usePlank,
      useTiller: (tiller: Thing, by: Being) => void useTiller(tiller, by),
      useKey,
      tillerLook: (tiller: Thing) => {
        const ship = partOf(tiller);
        const name = ship !== undefined ? dataOf(ship)?.name : undefined;
        return name ? { cliloc: 1042884, args: name } : undefined; // the tiller man of the ~1_SHIP_NAME~
      },
      // What a tillerman shows under his name from Age of Shadows on, and a galleon's pilot: how worn the ship is, and from High Seas how damaged.
      tillerTooltip: (tiller: Thing) => {
        const ship = partOf(tiller);
        const data = ship !== undefined ? dataOf(ship) : undefined;
        return data && data.tiller === tiller.serial ? shipLines(data) : [];
      },
      beingTooltip: (who: Being) => {
        const ship = who.data['galleon'];
        const data =
          typeof ship === 'number' && who.kind === 'galleonpilot' ? dataOf(ship) : undefined;
        return data ? shipLines(data) : [];
      },
      holdProblem,
      shipOf,
      useWheel,
      useLine,
      giveMap: (tiller: Thing, map: Thing, by: Being): boolean => {
        const ship = partOf(tiller);
        if (ship === undefined || !isMap(map)) return false;
        giveMap(ship, map, by);
        return false;
      },
      useHoldPiece,
      usePaint,
      steer,
      travelMark,
      damage,
      shipInfo,
      levelFor,
      isEnemy,
      nearShore: nearLandOrDock,
      aboard,
      find,
      menu,
      thingMenu,
      status,
      // The panel's and the API's.
      describe,
      staff,
      setHits,
      pilotedBy,
      holdOf: (ship: number) => dataOf(ship)?.hold,
      carryOff,
      // High Seas' sea bosses (game/creatures/sea-bosses.ts): a ship carried to Corgul's island and back, and who is aboard.
      warp,
      aboardOf: (ship: number) => aboard(ship),
      // For the pirates' and merchants' ships (game/features/npc-ships/index.ts).
      launchFor,
      setOwner,
      setCourse: (ship: number, points: readonly (readonly [number, number])[]) => {
        const data = dataOf(ship);
        const record = recordOf(ship);
        if (!data || !record) return;
        save(ship, {
          ...data,
          course: { map: record.map, points: points.map(([x, y]) => [x, y]) },
          nav: 0,
        });
      },
      followCourse: (ship: number, slow = true) => followCourse(ship, false, undefined, slow, true),
      sailWay: (ship: number, relative: number) =>
        sail(ship, { relative: ((relative % 8) + 8) % 8, seconds: 0.25, fast: true }, undefined),
      turnBy: (ship: number, quarters: number) => turn(ship, quarters, undefined),
      stopShip: (ship: number) => stop(ship),
      // A ship struck by a wave (Charybdis's, game/creatures/named/charydbis.ts): stopped, and carried one step the
      // wave's way (0 north, clockwise in eighths), whatever it faces. Whether it moved.
      pushShip: (ship: number, heading: number): boolean => {
        stop(ship);
        return step(ship, { relative: 0, heading: ((heading % 8) + 8) % 8, seconds: 0.5 });
      },
      isMoving: (ship: number) => moving.has(ship),
      sinkShip: (ship: number) => sink(ship, 'staff'),
    } satisfies Boats & Record<string, unknown>);
  },
  'Boats: placed on water from a deed, sailed by speaking to the tillerman, with planks, keys, a hold, dry docking and decay; from High Seas the rowboat and galleons, piloting, durability and repairs, security, paint and ship runes.',
);
