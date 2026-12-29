import { builtInTier } from '../accounts/access-levels.ts';
import { OWN, setGameFolder } from './fresh-helpers.ts';
import type { OwnerWork } from '../profiler.ts';
import type { ApiFault, CharacterStanding, CleanView, ListedApi } from './system-api.ts';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';
import { who } from '../events.ts';
import type { KernelKind } from '../core.ts';
import type { Logger } from '../log.ts';
import { manaUpdate, skillList, skillUpdate, stamUpdate } from '../network/outgoing/combat.ts';
import { addBuff, removeBuff } from '../network/outgoing/buffs.ts';
import {
  EffectBlend as BLENDS,
  EffectKind,
  graphicEffect,
  raceChangeWindow,
  music,
  sound,
} from '../network/outgoing/effects.ts';
import { gumpLimits, gumpPacket, tooLarge } from '../network/outgoing/gumps.ts';
import { changeGender, changeRace } from '../world/race.ts';
import {
  SpeedMode,
  clearWeaponAbility,
  clilocMessage,
  healthBarPoison,
  healthBarYellow,
  speedControl,
  toggleSpecialAbility,
  unicodeMessage,
} from '../network/outgoing/items.ts';
import {
  removeObject,
  setStatLock,
  statCapOf,
  statLocks,
  statLocksOf,
} from '../network/outgoing/world.ts';
import { showGroundItem } from '../world/show-item.ts';
import { paperdollFor } from '../world/show-paperdoll.ts';
import {
  houseCustomization,
  houseDesign,
  houseRevision,
} from '../network/outgoing/house-design.ts';
import { bondedStatus, mapCommand, mapDetails } from '../network/outgoing/items.ts';
import { containerContents, containerOpen, wornItem } from '../network/outgoing/items.ts';
import { buyList, contextMenu, endTrade, sellList, shopOpen } from '../network/outgoing/trade.ts';
import { burdenOf, growthOf, holdProblem, unitWeight } from '../world/weight.ts';
import { systemMessage } from '../network/outgoing/world.ts';
import type { AfflictionSystem } from '../../scripts/game/engines/afflictions.ts';
import type { CombatSystem } from '../../scripts/game/engines/combat.ts';
import type { Content, WeaponDefinition } from '../world/content.ts';
import type {
  EquipmentLabel,
  ModerationStepDone,
  ResistKind,
  TooltipLine,
  WeaponNumbers,
} from './api.ts';

/**
 * A weapon's numbers from Age of Shadows on, in the world's era: from High
 * Seas on, what Publish 81 set them to (`hs`), where it changed them.
 */
/** How many a line of loot gives: a number, a range, or the game's dice ("5d10+25"); one if not said. */
/** How long a creature's body lies when its laying out does not say: the game's seven minutes. */
const CARCASS_SECONDS = 420;

export function rollAmount(amount: Loot['amount']): number {
  if (amount === undefined) return 1;
  if (typeof amount === 'number') return amount;
  if (typeof amount === 'string') {
    const dice = /^(\d+)d(\d+)(?:\+(\d+))?$/.exec(amount);
    if (!dice) throw new Error(`"${amount}" is not dice`);
    let total = Number(dice[3] ?? 0);
    for (let i = 0; i < Number(dice[1]); i++)
      total += 1 + Math.floor(Math.random() * Number(dice[2]));
    return total;
  }
  return amount[0] + Math.floor(Math.random() * (amount[1] - amount[0] + 1));
}

/**
 * A spawner's spec a script gives, checked for its shape and bounds as the
 * panel's are and given back as it is to be kept; throws, saying what is
 * wrong, where it will not do.
 */
function scriptSpec(given: SpawnerSpec): SpawnerSpec {
  const checked = checkSpawnerSpec(
    given,
    () => true,
    () => true,
  );
  if ('problem' in checked) throw new Error(`spawner spec: ${checked.problem}`);
  return checked.spec;
}

function aosInEra(aos: NonNullable<WeaponNumbers['aos']>, era: EraKey): WeaponDefinition['aos'] {
  const { hs, ...before } = aos;
  if (!hs || !atLeast(era, 'hs')) return before;
  const strength = hs.strength ?? before.strength;
  return {
    ...before,
    damage: hs.damage,
    ...(strength !== undefined ? { strength } : {}),
    ...(hs.abilities ? { abilities: hs.abilities } : {}),
    ml: {
      damage: hs.damage,
      seconds: hs.seconds,
      ...((hs.strength ?? before.ml?.strength ?? strength) !== undefined
        ? { strength: hs.strength ?? before.ml?.strength ?? strength }
        : {}),
    },
  };
}

/**
 * A weapon as the game holds it, from a script's numbers: the skill by its
 * name, and what the script leaves unsaid from `under` (the plain weapon of
 * the graphic, for a kind of its own); its numbers from Age of Shadows on are
 * the world's era's.
 */
function weaponFrom(
  numbers: WeaponNumbers,
  era: EraKey,
  under?: WeaponDefinition,
): WeaponDefinition {
  const skill = SKILL_NAMES.findIndex((name) => name.toLowerCase() === numbers.skill.toLowerCase());
  return {
    ...under,
    skill: skill >= 0 ? skill : (under?.skill ?? 43),
    damage: numbers.damage,
    speed: numbers.speed,
    ...(numbers.strength !== undefined ? { strength: numbers.strength } : {}),
    ...(numbers.action !== undefined ? { action: numbers.action } : {}),
    ...(numbers.hitSound !== undefined ? { hitSound: numbers.hitSound } : {}),
    ...(numbers.missSound !== undefined ? { missSound: numbers.missSound } : {}),
    ...(numbers.axe ? { axe: true } : {}),
    ...(numbers.ranged ? { ranged: { ...numbers.ranged } } : {}),
    ...(numbers.aos ? { aos: aosInEra(numbers.aos, era) } : {}),
    ...(numbers.since ? { since: numbers.since } : {}),
    ...(numbers.onlyMarked ? { onlyMarked: true } : {}),
  };
}
import { chasePaceOf, type CreatureDefinition } from '../world/creatures.ts';
import type { GameLoop, TimerHandle } from '../world/game-loop.ts';
import { canSee, hide, reveal, seesHidden } from '../world/hiding.ts';
import { armourRating } from '../world/armour.ts';
import {
  GumpLayout,
  askHue,
  askPlacement,
  askPrompt,
  askTarget,
  closeGump,
  showGump,
  type GumpAnswer,
} from '../world/interaction.ts';
import {
  Affix,
  boardDisplay,
  boardMessage,
  boardSummary,
  bookHeader,
  bookPages,
  clilocAffix,
} from '../network/outgoing/text.ts';
import { carriedGold, goldIn, sendStatus } from '../world/status.ts';
import {
  announceItem,
  canReach,
  joinPileIn,
  pileFor,
  removeItem,
  takeOff,
} from '../world/inventory.ts';
import { clientLabel, graphicNamed, nameOfGraphic } from '../world/item-names.ts';
import {
  ITEM_SERIAL_BASE,
  Layer,
  TRANSIENT_MOBILE_BASE,
  seesItem,
  type ItemPlace,
  type ItemRecord,
} from '../world/item.ts';
import type { BuffShown, Mobile } from '../world/mobile.ts';
import type { SavedCreature } from '../world/creature-save.ts';
import { actionReadyAt, takeAction } from '../world/action-delay.ts';
import type { NpcSystem } from '../../scripts/game/engines/npcs.ts';
import type { SkillUseSystem } from '../world/skill-use.ts';
import { announceArrival, announceDeparture, showMobile } from '../world/presence.ts';
import {
  SKILL_CAP,
  SKILL_NAMES,
  Skill,
  checkSkill,
  setSkill,
  skillCapOf,
  skillPoints,
  totalSkillCapOf,
} from '../world/skills.ts';
import { ItemId, containerGumpFor } from '../world/item-traits.ts';
import { type World } from '../world/world.ts';
import type { Canvas, Engine } from './api.ts';
import type { HouseRecord, HouseSystem } from '../world/houses.ts';
import {
  RUNE,
  bookKind,
  booksOf,
  hasSpell,
  inscribe,
  scrollSpell,
  spellList,
  spellSet,
  spellsIn,
  withSpells,
} from '../world/spellbook.ts';
import {
  ANIMATION_TYPES,
  GARGOYLE_BODIES,
  animation,
  gargoyleAction,
  newAnimation,
  attackTarget,
  damageDealt,
  deathAnimation,
  deathStatus,
  hitsUpdate,
  swing as swingAt,
} from '../network/outgoing/combat.ts';
import { mobileUpdate, warMode } from '../network/outgoing/world.ts';
import {
  HIT_LOCATIONS,
  armourAt,
  armourValue,
  meditationPenalty,
  shieldOf,
  shieldRating,
} from '../world/armour.ts';
import { disrupt, refreshView, showChange, unhide } from '../world/hiding.ts';
import { RUNNING, ghostBodyOf, raceOfBody } from '../world/mobile.ts';
import { findPath } from '../world/pathfinding.ts';
import { announceUpdate, moveMobile, tellMoved } from '../world/presence.ts';
import { putBack } from '../world/inventory.ts';
import { CursorMood, targetCursor } from '../network/outgoing/effects.ts';
import {
  containerItem,
  spellbookContentBits,
  spellbookContents,
} from '../network/outgoing/items.ts';
import { questArrow, weather } from '../network/outgoing/world.ts';
import { basePersonalLight, checkLight } from '../world/light.ts';
import { SEASONS, checkSeason, seasonOf } from '../world/season.ts';
import {
  chatMessage,
  openBrowser as openBrowserPacket,
  profile as profilePacket,
} from '../network/outgoing/services.ts';
import { bodyTypeOf } from '../world/body-types.ts';
import { carryLimit } from '../world/weight.ts';
import { areasAt, placeAt, regionAt, regionCovers, regionOpen } from '../world/law.ts';
import type {
  EffectBlend,
  EffectPlace,
  EffectSpec,
  EraInfo,
  HouseFacts,
  NameParts,
  Picked,
} from './api.ts';
import type { SettingSpec, SettingSpecs, SettingValues, SpellInfo } from './api.ts';
import type {
  Ability,
  Being,
  Creature,
  CreatureHooks,
  CreatureKind,
  CreatureScript,
  ItemHooks,
  ItemKind,
  Loot,
  SkillKind,
  SpellKind,
  Spot,
  SystemKind,
  Thing,
  Tooltips,
  Trade,
  WindowAnswer,
} from './api.ts';
import { waitMs } from './api.ts';
import { SystemHost } from './systems.ts';
import { RESIST_KINDS } from '../world/content.ts';
import {
  ERAS,
  atLeast,
  eraOf,
  inEra,
  isEraKey,
  spanInWords,
  type EraKey,
  type EraSpan,
} from '../world/eras.ts';
import { startCitiesNow } from '../world/definitions.ts';
import { checkSpawnerSpec, type SpawnerSpec } from '../world/spawner-spec.ts';
import { creatureSettings, withCreatureSettings } from './creature-settings.ts';
import {
  forgetLists,
  mobileChanged,
  sendLists,
  sendRevisions,
  tooltipsOn,
} from '../world/tooltips.ts';

type AnyKind = CreatureKind | ItemKind | SystemKind | SpellKind | SkillKind | KernelKind;
const MADE: readonly string[] = ['creature', 'item', 'system', 'spell', 'skill', 'kernel'];

/** A gargoyle player's least points in its people's own skills, from Stygian Abyss on, by skill number: Mysticism, Imbuing and Throwing. */
const GARGOYLE_SKILL_FLOORS: Readonly<Record<number, number>> = { 55: 30, 56: 30, 57: 20 };
/** What only a whole server has, which the staff's commands ask of it. */
export interface ServerServices {
  save(): Promise<void>;
  saveStats: { lastMs: number; maxMs: number; rows: number };
  cities: readonly {
    city: string;
    map: number;
    x: number;
    y: number;
    z: number;
    since?: EraKey;
    until?: EraKey;
  }[];
  /** The characters on an account, and the account a character is on. */
  accounts?(account: string): readonly number[];
  accountOf?(serial: number): string | undefined;
  /** An account's staff rank, as its role says: 0 for a player. */
  staffRankOf?(account: string): number;
  /** When an account was made, in milliseconds since 1970. */
  accountCreated?(account: string): number | undefined;
  /** The shard's name, as the server list shows it. */
  name?: string;
  /** The gold in an account's currency account on this shard; undefined for no such account. */
  accountGold?(account: string): number | undefined;
  /** Sets it. False, and nothing changed, for no such account or a sum it cannot hold. */
  setAccountGold?(account: string, gold: number): boolean;
  /** An account's kind on this shard, "full" or "endless" (Endless Journey's free account); undefined for no such account. */
  accountKind?(account: string): 'full' | 'endless' | undefined;
  /** Sets it, and saves it. False, and nothing changed, for no such account or kind. */
  setAccountKind?(account: string, kind: 'full' | 'endless'): boolean;
  /** When a character of an account was last in the game on this shard (or, never seen, when it was made), in milliseconds since 1970. */
  accountLastSeen?(account: string): number | undefined;
  /** The names of all the accounts on this shard. */
  accountNames?(): readonly string[];
  /** Bans an account or lifts its ban, putting its player out of the game. False if there is no such account. */
  banAccount?(
    account: string,
    banned: boolean,
    how?: { by?: string; reason?: string; until?: number },
  ): Promise<boolean>;
  /** An account's history of moderation, oldest first; undefined for no such account. */
  accountHistory?(account: string): readonly ModerationStepDone[] | undefined;
  /** Writes a note (a staff comment) on an account. False for no such account. */
  noteAccount?(account: string, by: string, text: string): Promise<boolean>;
  /** Puts an entry in the firewall: why not, or undefined when it was. */
  firewall?(entry: string, by: string, note?: string): Promise<string | undefined>;
  /** Saves and stops the server. False if it was not started in a way that lets it. */
  shutdown?(): boolean;
}

/** How many of each there are after a reading of the scripts. */
export interface ScriptCounts {
  creatures: number;
  items: number;
  systems: number;
  spells: number;
  skills: number;
  failed: number;
}

/**
 * Runs scripts: finds them, keeps the kinds of creature and item they
 * describe, and calls them at the moments they asked about.
 *
 * The rest of the server knows nothing of scripts beyond the handful of
 * calls it makes here ("this creature is thinking", "this item was used").
 * A script that throws is caught here, logged against its kind, and the game
 * goes on: one bad script must not stop a server.
 */

export interface ScriptDeps {
  world: World;
  loop: GameLoop;
  npcs: NpcSystem;
  combat: CombatSystem;
  afflictions: AfflictionSystem;
  log: Logger;
  /** Puts a mobile somewhere else at once and tells everyone who needs to know. */
  teleport(mobile: Mobile, to: { x: number; y: number; z: number; map?: number }): void;
  /** Where the game's own scripts are, asked each time the scripts are read. Nowhere, if not given. */
  gameDir?: () => string | null;
}

/**
 * Whether two scripts for one name are a mistake. A shard's script replacing
 * one of the game's is not, and nor is the game's replacing what is built
 * into the server; two of the shard's, or two of the game's, are.
 */
const clashes = (
  earlier: { file: string; game?: boolean },
  later: { game?: boolean; mixed?: boolean },
): boolean =>
  earlier.file !== 'built in' && Boolean(earlier.game) === Boolean(later.game) && !later.mixed;

/** Names compared as the computer orders them, whatever the language the server runs in. */
const houseFacts = (house: HouseRecord): HouseFacts => ({
  serial: house.serial,
  name: house.name,
  owner: house.owner,
  multi: house.multiId,
  map: house.map,
  x: house.x,
  y: house.y,
  z: house.z,
});
const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The order systems are set up in, which is the order everything they add is
 * asked in: by name, the game's before the shard's and what is mixed in from
 * another era last, except where a system says it goes before or after
 * another. Never by the file a system is in, so that moving files changes
 * nothing. Systems that each say they go before the other are set up by name,
 * and handed back as `circular` (with any that wait on them).
 */
export function startOrder(
  systems: readonly {
    key: string;
    /** 0 the game's own, 1 the shard's, 2 mixed in from another era. */
    group: number;
    before?: readonly string[];
    after?: readonly string[];
  }[],
): { order: string[]; circular: string[] } {
  const group = new Map(systems.map((one) => [one.key, one.group]));
  const waitsFor = new Map(systems.map((one) => [one.key, new Set<string>()]));
  const goesBefore = new Map(systems.map((one) => [one.key, new Set<string>()]));
  for (const { key, before = [], after = [] } of systems) {
    for (const other of after) if (group.has(other)) waitsFor.get(key)?.add(other);
    for (const other of before)
      if (group.has(other)) {
        waitsFor.get(other)?.add(key);
        goesBefore.get(key)?.add(other);
      }
  }
  // Only the system that says so moves: one that goes before another is set up just before it, one that goes after another just after it; the rest keep their places.
  const earlier = (a: [number, string], b: [number, string]): boolean =>
    a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const place = new Map<string, [number, string]>();
  const placeOf = (key: string, seen = new Set<string>()): [number, string] => {
    const known = place.get(key);
    if (known) return known;
    let best: [number, string] = [group.get(key) ?? 0, key];
    seen.add(key);
    for (const other of goesBefore.get(key) ?? [])
      if (!seen.has(other)) {
        const theirs = placeOf(other, seen);
        if (earlier(theirs, best)) best = theirs;
      }
    seen.delete(key);
    place.set(key, best);
    return best;
  };
  const first = (a: string, b: string): number => {
    const [x, y] = [placeOf(a), placeOf(b)];
    return x[0] - y[0] || byName(x[1], y[1]) || byName(a, b);
  };
  const order: string[] = [];
  const circular: string[] = [];
  const left = new Set(group.keys());
  while (left.size > 0) {
    const ready = [...left].filter((key) =>
      [...(waitsFor.get(key) ?? [])].every((other) => !left.has(other)),
    );
    // Each of those left waits on another: the first by name goes, so that every one is still set up.
    if (ready.length === 0) for (const key of left) if (!circular.includes(key)) circular.push(key);
    const next = (ready.length > 0 ? ready : [...left]).sort(first)[0]!;
    left.delete(next);
    order.push(next);
  }
  return { order, circular };
}

/** The eras a script says it is for. An engine is for every era: there is one of each, read as the server starts. */
function spanOf(kind: AnyKind): EraSpan {
  const said = kind.made === 'system' ? kind : kind.made === 'kernel' ? {} : kind.script;
  return {
    ...(said.since ? { since: said.since } : {}),
    ...(said.until ? { until: said.until } : {}),
  };
}

/** The server's own folder: paths to scripts that do not say where they start are taken from here. */
export const SERVER_ROOT = join(import.meta.dirname, '..', '..');
/** A scripts folder as written in the configuration, made into a full path. */
export const scriptsPath = (dir: string | null): string | null =>
  dir === null || dir === '' ? null : isAbsolute(dir) ? dir : join(SERVER_ROOT, dir);

export interface ScriptError {
  time: string;
  /** The file, or the kind and the moment: "creature orc, onHit". */
  where: string;
  message: string;
}

interface Registered<K> {
  /** Part of the game as it comes: built into the server, or one of the game's own scripts. A shard's script of the same name replaces it without comment. */
  game?: boolean;
  /** Written for another era, and mixed in by staff: it takes the place of any script of the same name, without comment. */
  mixed?: boolean;
  kind: K;
  /** The file it came from, relative to the scripts folder; "built in" for the server's own. */
  file: string;
}

/** What scripts know about one mobile, for as long as it is in the world. */
interface Memory {
  data: Record<string, unknown>;
  readyAt: Map<string, number>;
  noticed: Map<number, number>;
  /** A creature's title, kept apart from its name: "the seeker of adventure". */
  title?: string;
  /** Whether its death gives no awards, where that has been said of this one and not of its kind. */
  noKillAwards?: boolean;
}

/**
 * A line that is the client's own words by number: "#" and the number, and after a tab what fills
 * its blanks. What a rule that forbids by number hands back (`forbid`), and what `tell` and `say`
 * show in the client's own language. "#" alone is a refusal without a word.
 */
const BY_NUMBER = /^#(\d*)(?:\t([\s\S]*))?$/;
/** The number and blanks of such a line; nothing for ordinary words. A number of 0 is no words at all. */
export function wordsByNumber(text: string): { cliloc: number; args: string } | undefined {
  const found = BY_NUMBER.exec(text);
  return found ? { cliloc: Number(found[1] || 0), args: found[2] ?? '' } : undefined;
}
/** Each start of the shard has a number no other start has: see `Engine.run`. */
let lastRun = 0;

const SCRIPT_FILE = /\.(ts|mts|js|mjs)$/;
const NOTICE_RANGE = 8;
const NOTICE_AGAIN_MS = 30_000;
const SPEECH_RANGE = 12;
const USE_RANGE = 2;
const MAX_SEPARATE = 20;
const MAX_STACK = 60_000;
/** The highest cap a script may set on a skill, or on them all, in points: the client is told them in tenths, in sixteen bits. */
const MOST_CAP = 6000;
/** The most things a script may have a container hold: the client is shown them all at once. */
const MOST_HELD = 1000;
/** How often each player's season, and what they can carry, are looked at, to tell them if they have changed. */
const RULES_CHECK_MS = 5000;
/** How a skill or a stat is locked, by the client's numbers. */
const LOCKS = ['up', 'down', 'locked'] as const;
/** A lock as a script says it, which is one of those. */
function checkedLock(lock: (typeof LOCKS)[number]): (typeof LOCKS)[number] {
  if (!LOCKS.includes(lock))
    throw new TypeError(`"${String(lock)}" is no lock: up, down or locked`);
  return lock;
}
/** The kind a script's window is shown as when it does not say its own. */
const WINDOW_GUMP = 0x2002;
/** The window a ghost is asked in whether they would be raised: the same one a healer's offer comes in. */
const RESURRECT_GUMP = 0x1003;
/** The same offer from a healer who is a creature: a window of its own, so that one does not answer for the other. */
const HEALER_GUMP = 0x1001;
/** What the resurrection window says of why it is offered: the client's lines 1011023 to 1011026. */
const RESURRECTION_MESSAGES = {
  'chaos shrine': 1011023,
  'virtue shrine': 1011024,
  healer: 1011025,
  generic: 1011026,
} as const;

/**
 * The client's resurrection window, as it is drawn: "Resurrection" over why it is offered, and
 * CONTINUE (1) or CANCEL (0).
 */
function resurrectionWindow(message: number): GumpLayout {
  return new GumpLayout()
    .page(0)
    .background(0, 0, 400, 350, 2600)
    .localized(0, 20, 400, 35, 1011022) // <center>Resurrection</center>
    .localized(50, 55, 300, 140, message, { back: true, scroll: true })
    .button(200, 227, 0, 4005, 4007)
    .localized(235, 230, 110, 35, 1011012) // CANCEL
    .button(65, 227, 1, 4005, 4007)
    .localized(100, 230, 110, 35, 1011011); // CONTINUE
}

/**
 * The window of a healer who asks a fee: "Wishing to rejoin the living, are you?", the price in
 * gold, and a choice to pay (switch 1) or stay dead (switch 0), answered by its button (2). It
 * cannot be closed but by its button.
 */
function pricedResurrectionWindow(price: number): GumpLayout {
  return new GumpLayout()
    .noClose()
    .page(0)
    .picture(0, 0, 3600)
    .tiled(0, 14, 15, 200, 3603)
    .tiled(380, 14, 14, 200, 3605)
    .picture(0, 201, 3606)
    .tiled(15, 201, 370, 16, 3607)
    .tiled(15, 0, 370, 16, 3601)
    .picture(380, 0, 3602)
    .picture(380, 201, 3608)
    .tiled(15, 15, 365, 190, 2624)
    .radio(30, 140, 1, true, 9727, 9730)
    .localized(65, 145, 300, 25, 1060015, { color: 0x7fff }) // Grudgingly pay the money
    .radio(30, 175, 0, false, 9727, 9730)
    .localized(65, 178, 300, 25, 1060016, { color: 0x7fff }) // I'd rather stay dead, you scoundrel!!!
    .localized(30, 20, 360, 35, 1060017, { color: 0x7fff }) // Wishing to rejoin the living, are you? ...
    .localized(30, 105, 345, 40, 1060018, { color: 0x5b2d }) // Do you accept the fee, which will be withdrawn from your bank?
    .picture(65, 72, 5605)
    .tiled(80, 90, 200, 1, 9107)
    .tiled(95, 92, 200, 1, 9157)
    .text(90, 70, String(price), 1645)
    .localized(140, 70, 100, 25, 1023823, { color: 0x7fff }) // gold coins
    .button(290, 175, 2, 247, 248)
    .tiled(15, 14, 365, 1, 9107)
    .tiled(380, 14, 1, 190, 9105)
    .tiled(15, 205, 365, 1, 9107)
    .tiled(15, 14, 1, 190, 9105)
    .tiled(0, 0, 395, 1, 9157)
    .tiled(394, 0, 1, 217, 9155)
    .tiled(0, 216, 395, 1, 9157)
    .tiled(0, 0, 1, 217, 9155);
}
/** The most windows one mobile with no client is answered for, as closed, in one tick of the game. */
const UNSHOWN_ANSWERS = 100;
/** The first number given to a spell that is not one of the book's. */
const NEW_SPELLS_FROM = 1000;
const CREATURE_HOOKS: readonly (keyof CreatureHooks)[] = [
  'onSpawn',
  'onThink',
  'onNotice',
  'onSpeech',
  'onUse',
  'onSwing',
  'onHit',
  'onHurt',
  'onDeath',
  'onOrder',
  'mayRename',
];
const ITEM_HOOKS: readonly (keyof ItemHooks)[] = [
  'onUse',
  'onEquip',
  'onUnequip',
  'onHit',
  'onStruck',
  'onStep',
  'onReceive',
  'onLook',
  'onDrop',
  'onDecay',
];

/** A label as the core shows it over a thing clicked: words, the client's words by number, or equipment info. */
export type ShownLabel =
  | string
  | { cliloc: number; args?: string }
  | {
      equipment: {
        name: number;
        crafter?: string;
        unidentified?: boolean;
        attributes?: { cliloc: number; charges?: number }[];
      };
    };

const tiles = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Where what staff have changed about the scripts is kept, with the rest of what scripts keep: settings by script, and which are switched off. */
const SETTINGS_STORE = '~scripts';

/** How the list of scripts names one script, for switching it: the file it is in, what kind of thing it is, and its name. */
const refOf = (file: string, kind: { made: string; key: string }): string =>
  `${file}#${kind.made}:${kind.key}`;

/** Why a value will not do for a setting, if it will not. */
export function settingProblem(spec: SettingSpec, value: unknown): string | undefined {
  if (spec.type === 'boolean')
    return typeof value === 'boolean' ? undefined : 'it is either on or off';
  if (spec.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'it must be a number';
    if (spec.step === undefined && !Number.isInteger(value)) return 'it must be a whole number';
    if (spec.min !== undefined && value < spec.min) return `it cannot be less than ${spec.min}`;
    if (spec.max !== undefined && value > spec.max) return `it cannot be more than ${spec.max}`;
    return undefined;
  }
  if (typeof value !== 'string') return 'it must be words';
  if (spec.type === 'choice')
    return spec.options.includes(value)
      ? undefined
      : `it must be one of: ${spec.options.join(', ')}`;
  return value.length > (spec.maxLength ?? 200)
    ? `it cannot be longer than ${spec.maxLength ?? 200} characters`
    : undefined;
}

/** Every script file under a folder, however deep, in a settled order. */
function scriptFiles(dir: string): string[] {
  const files: string[] = [];
  // What each entry is comes with the listing: asking the disk about each of some thousands of files apart is slow.
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const listed of entries) {
    const entry = listed.name;
    // Files and folders that begin with an underscore or a dot are a script writer's own: helpers, drafts.
    if (entry.startsWith('_') || entry.startsWith('.') || entry === 'node_modules') continue;
    // The engines are read by the server itself, by name, as it starts (engines.ts).
    if (entry === 'engines') continue;
    const path = join(dir, entry);
    // A link is followed to what it leads to, which only the disk can say.
    const isFolder = listed.isSymbolicLink() ? statSync(path).isDirectory() : listed.isDirectory();
    if (isFolder) files.push(...scriptFiles(path));
    else if (SCRIPT_FILE.test(entry) && !entry.endsWith('.d.ts')) files.push(path);
  }
  return files;
}

/** The kinds a script file exports: each on its own, or several in a list (one file for every coloured ore, say). */
const exportedKinds = (module: Record<string, unknown>): AnyKind[] =>
  Object.values(module)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter(isKind);

const isKind = (value: unknown): value is AnyKind => {
  const made = (value as { made?: unknown } | null)?.made;
  return typeof made === 'string' && MADE.includes(made);
};

/**
 * Reads a folder of scripts and hands back what they describe, without
 * putting any of it to use: for a server that is assembled by hand, as the
 * tests assemble theirs, to add with ScriptSystem.builtin. Given a second
 * argument, only the files it says yes to are read, by their path within
 * the folder.
 */
/** The script files `readScripts` has read, by path: each is one module however often it is asked for. */
const read = new Map<string, Promise<Record<string, unknown>>>();

/**
 * A script file's module. Read once it is the same module ever after, as it is to Node: asked for
 * again (a test makes many servers), it is at hand without being found on the disk again.
 */
function moduleOf(file: string): Promise<Record<string, unknown>> {
  let module = read.get(file);
  if (!module) {
    module = import(pathToFileURL(file).href) as Promise<Record<string, unknown>>;
    read.set(file, module);
    // One that would not read is asked for again the next time.
    module.catch(() => read.delete(file));
  }
  return module;
}

export async function readScripts(
  dir: string,
  wanted: (file: string) => boolean = () => true,
): Promise<AnyKind[]> {
  const kinds: AnyKind[] = [];
  for (const file of scriptFiles(dir))
    if (wanted(relative(dir, file).replaceAll('\\', '/')))
      kinds.push(...exportedKinds(await moduleOf(file)));
  return kinds;
}

/**
 * Lays out a window whose parts the script has placed. Returns the layout
 * and what each button, box and tick is called, in the order the client
 * numbers them. One bigger than the client's packet allows throws
 * WindowTooLarge: nothing is cut short. Exported for what shows a window
 * outside the scripts (the panel's previews, drawn by the browser and shown
 * to staff in the game).
 */
export function canvasLayout(
  canvas: Canvas,
  version: ClientVersion | undefined,
): {
  layout: GumpLayout;
  buttons: Map<number, string>;
  entries: string[];
  checks: string[];
  /** The number the client is told each of `checks` by (its switch), in the same order. */
  switches: number[];
  /** The things whose properties it shows, by serial. */
  properties: number[];
} {
  const limits = gumpLimits(version);
  const width = Math.max(40, Math.round(canvas.width));
  const height = Math.max(40, Math.round(canvas.height));
  if (width > limits.width) throw tooLarge(version, `${width} pixels wide`, limits.width);
  if (height > limits.height) throw tooLarge(version, `${height} pixels tall`, limits.height);
  if (canvas.parts.length > limits.parts)
    throw tooLarge(version, `of ${canvas.parts.length} parts`, limits.parts);
  const boxes = canvas.parts.filter((part) => 'entry' in part).length;
  if (boxes > limits.entries)
    throw tooLarge(version, `of ${boxes} boxes to type in`, limits.entries);
  // A number a part says for itself, if it will do as one.
  const saidId = (said: number | undefined): number | undefined =>
    said !== undefined && Number.isInteger(said) && said >= 0 && said <= 0x7fffffff
      ? said
      : undefined;
  // The numbers the parts say for themselves are theirs wherever they come in the window: none is given to a part that says none.
  const saidButtons = new Set<number>();
  const switchTaken = new Set<number>();
  for (const part of canvas.parts) {
    if (!('x' in part)) continue;
    if ('button' in part) {
      const id = saidId(part.id);
      if (id !== undefined) saidButtons.add(id);
    } else if ('check' in part || 'radio' in part) {
      const id = saidId(part.id);
      if (id !== undefined) switchTaken.add(id);
    }
  }
  // What each button is called, by the number the client is told: its own `id`, or the lowest one not said and not yet given.
  const buttons = new Map<number, string>();
  const nextButton = (): number => {
    let id = 1;
    while (buttons.has(id) || saidButtons.has(id)) id++;
    return id;
  };
  const entries: string[] = [];
  const checks: string[] = [];
  // The number of each tick and round button: its own `id`, or the lowest one not said and not yet given, from 1.
  const switches: number[] = [];
  const switchOf = (said: number | undefined): number => {
    let id = saidId(said);
    if (id === undefined) {
      id = 1;
      while (switchTaken.has(id)) id++;
      switchTaken.add(id);
    }
    switches.push(id);
    return id;
  };
  const properties: number[] = [];
  const layout = new GumpLayout();
  if (canvas.frame !== 0) layout.background(0, 0, width, height, canvas.frame ?? 5054);
  const whole = (n: number): number => (Number.isFinite(n) ? Math.round(n) : 0);
  if (canvas.closable === false) layout.noClose();
  let group = 0;
  for (const part of canvas.parts) {
    if (!('x' in part)) {
      layout.page(Math.max(0, whole(part.page)));
      continue;
    }
    const x = whole(part.x);
    const y = whole(part.y);
    if ('radio' in part) {
      if ((part.group ?? 0) !== group) layout.group((group = whole(part.group ?? 0)));
      checks.push(part.radio);
      layout.radio(
        x,
        y,
        switchOf(part.id),
        part.on === true,
        part.art?.[0] ?? 208,
        part.art?.[1] ?? 209,
      );
    } else if ('cliloc' in part)
      layout.localized(x, y, whole(part.width), whole(part.height), whole(part.cliloc), {
        ...(part.color !== undefined ? { color: whole(part.color) } : {}),
        back: part.back === true,
        scroll: part.scroll === true,
        ...(part.args !== undefined ? { args: part.args } : {}),
      });
    else if ('tiled' in part)
      layout.tiled(x, y, whole(part.width), whole(part.height), whole(part.tiled));
    else if ('alpha' in part) layout.alpha(x, y, whole(part.alpha[0]), whole(part.alpha[1]));
    else if ('turn' in part)
      layout.turn(
        x,
        y,
        Math.max(0, whole(part.turn)),
        part.art?.[0] ?? 4005,
        part.art?.[1] ?? 4007,
      );
    else if ('text' in part) {
      // The whole line, as it was measured: the client draws it as far as it runs, or to its box's edge with `crop`.
      const line = part.text.replace(/\s+/g, ' ');
      if (part.crop)
        layout.croppedText(
          x,
          y,
          Math.max(0, whole(part.crop[0])),
          Math.max(0, whole(part.crop[1])),
          line,
          part.hue ?? 0,
        );
      else layout.text(x, y, line, part.hue ?? 0);
    } else if ('words' in part) {
      const text = part.words.replaceAll('\n', '<br>');
      if (part.scroll) layout.scroll(x, y, whole(part.width), whole(part.height), text);
      else layout.paragraph(x, y, whole(part.width), whole(part.height), text, part.back === true);
    } else if ('button' in part) {
      const id = saidId(part.id) ?? nextButton();
      buttons.set(id, part.button);
      layout.button(x, y, id, part.art?.[0] ?? 4005, part.art?.[1] ?? 4007);
      if (part.tooltip !== undefined) layout.tooltip(whole(part.tooltip));
    } else if ('entry' in part) {
      entries.push(part.entry);
      layout.entry(
        x,
        y,
        whole(part.width),
        part.height !== undefined ? whole(part.height) : 20,
        entries.length,
        part.value ?? '',
        whole(part.hue ?? 0),
        part.limit !== undefined ? Math.max(0, whole(part.limit)) : undefined,
      );
    } else if ('check' in part) {
      checks.push(part.check);
      layout.check(
        x,
        y,
        switchOf(part.id),
        part.on === true,
        part.art?.[0] ?? 210,
        part.art?.[1] ?? 211,
      );
    } else if ('item' in part) {
      layout.item(x, y, part.item, part.hue ?? 0);
      // A thing, or a thing's serial (a window drawn from a plain view): one gone has no tooltip to show.
      const serial =
        typeof part.properties === 'number'
          ? whole(part.properties)
          : part.properties?.exists
            ? part.properties.serial
            : undefined;
      if (serial !== undefined && serial > 0) {
        layout.itemProperty(serial);
        properties.push(serial);
      }
    } else if ('picture' in part) layout.picture(x, y, part.picture, part.hue ?? 0);
    else if ('panel' in part)
      layout.background(x, y, whole(part.panel[0]), whole(part.panel[1]), part.art ?? 3000);
  }
  return { layout, buttons, entries, checks, switches, properties };
}

/**
 * The readings of the scripts in this process, numbered once for all of them. Each file of a reading
 * is imported with its number (`?v=`), and Node keeps every module it has read by its URL for as long
 * as the process lives: a runtime made afresh (the server restarted within the process) that counted
 * from 0 again would be handed the copies read the first time round, its scripts as they were then.
 */
let readings = 0;

export class ScriptSystem {
  private readonly systems: SystemHost;
  private systemKinds: Registered<SystemKind>[] = [];
  private creatures = new Map<string, Registered<CreatureKind>>();
  private items = new Map<string, Registered<ItemKind>>();
  /** Every plain item (the catalogue) read, its name given way to a kind described by hand or not: their numbers are their graphics'. */
  private plainKinds: ItemKind[] = [];
  /** Who may wear each graphic, by the catalogue's `race` and `gargoyles`: made from the plain items when first asked. */
  private wearersByGraphic:
    | Map<number, { race: 'elf' | 'gargoyle' | undefined; gargoyles: boolean | undefined }>
    | undefined;
  private spells = new Map<string, Registered<SpellKind> & { id: number; replaced?: string }>();
  /** The game's engines that are scripts, by name, and which of them have been set up: each is set up once. */
  private kernels = new Map<string, Registered<KernelKind>>();
  private readonly installed = new Map<string, string>();
  /** Scripted skills, by the client's number for the skill. */
  private skills = new Map<number, Registered<SkillKind>>();
  /** Skills the shard adds, which the client's list does not have, by name in lower case. */
  private ownSkills = new Map<string, Registered<SkillKind>>();
  private spellInfos = new Map<number, SpellInfo>();
  private houses: HouseSystem | undefined;
  private readonly handles = new WeakMap<Mobile, Creature>();
  /** What a handle on an item is made as: see `thing`. */
  private ThingHandle: (new (item: ItemRecord) => Thing) | undefined;
  /** What a handle on a being is made as: see `makeBeing`. */
  private Handle: (new (mobile: Mobile) => Creature) | undefined;
  /** A character's bank box, made the first time it is needed. */
  bankBoxOf: (owner: number) => ItemRecord = () => {
    throw new Error('not ready');
  };
  private server: ServerServices | undefined;
  /** The server's own machinery, as scripts reach it. Each part does nothing if the system behind it is not there. */
  readonly engine: Engine;
  /** Kinds that every item of a graphic belongs to, by graphic. */
  private everyOne = new Map<number, ItemKind>();
  private readonly builtIn: Registered<AnyKind>[] = [];
  private loaded: Registered<AnyKind>[] = [];
  /** The settings each script offers, by "made:key" ("system:pets", "spell:fireball"). */
  private readonly offered = new Map<string, SettingSpecs>();
  /** The timers set through a being's handle (`after`), still to run, with whose they are: stopped as the scripts are read again. */
  readonly beingTimers = new Map<TimerHandle, Mobile>();
  /** Creatures' bodies waiting to go, by serial, with the time each goes (`decaysAt`): set when laid out, and for saved ones at each load. */
  private readonly carcasses = new Map<number, number>();
  /** What each saved creature still waiting for its kind wore and carried, by its serial: out of the world, kept in the save. */
  private readonly setAside = new Map<number, ItemRecord[]>();
  /** Scripts that were found and left out because they are switched off. */
  private switchedOff: {
    ref: string;
    made: string;
    key: string;
    file: string;
    game: boolean;
    /** Whether it is of the world's era: switched on again, it is in use, or is to be mixed in. */
    ofEra: boolean;
  }[] = [];
  /** Scripts written for other eras than the world's, and not mixed in: read, but put to no use. */
  private outOfEra: {
    ref: string;
    made: string;
    key: string;
    file: string;
    game: boolean;
    since?: EraKey;
    until?: EraKey;
    eras: string;
  }[] = [];
  /** The eras each script in use says it is for, and whether it is mixed in from another, by how the list names it. */
  private eraFacts = new Map<string, EraSpan & { mixed: boolean }>();
  private readonly memory = new WeakMap<Mobile, Memory>();
  /** Questions put to players in windows and not yet answered, by player and kind of window. */
  private readonly asking = new Map<string, (answer: GumpAnswer | undefined) => void>();
  /** How many windows each mobile with no client has been answered for unshown, and in which tick of the game: see `answersUnshown`. */
  private readonly unshown = new WeakMap<Mobile, { tick: number; count: number }>();
  /** The content as the data files gave it, and as it is once the scripts have been laid over it. */
  private base: Content | undefined;
  private applied: Content | undefined;
  /** This runtime's latest reading of the scripts: a number no other reading in the process has had (`readings`). */
  private generation = 0;
  /** The latest reading of the scripts begun: one begun before it gives way to it (`load`). */
  private latestLoad: Promise<ScriptCounts> | undefined;
  /** This start of the shard, as no other start is numbered: the world's clock when it began, or one more than the last. */
  private readonly runNumber = (lastRun = Math.max(Date.now(), lastRun + 1));
  private dir: string | null = null;
  private gameDir: string | null = null;
  readonly errors: ScriptError[] = [];
  private readonly reported = new Map<string, number>();

  private readonly deps: ScriptDeps;
  /** Measures every piece of script work by where it is ("system creatures, a timer"): the server's profiler. */
  measure: (<T>(label: string, run: () => T) => T) | undefined;
  /** The profiler's claims and totals by owner, for systems to count their work and read it. */
  work:
    | {
        claim(owner: string, match: (label: string) => boolean): () => void;
        of(owner: string): OwnerWork;
      }
    | undefined;

  constructor(deps: ScriptDeps) {
    this.deps = deps;
    const { world, combat } = deps;
    this.systems = new SystemHost(this, deps);
    // The world asks here what an item is in a fight, since a kind may say otherwise than its graphic does.
    world.kindWeapon = (item) => this.weaponOf(item);
    world.kindArmour = (item) => this.itemKind(item)?.script.armour;
    world.kindResists = (item) => this.itemKind(item)?.script.resists;
    // What one thing of a graphic weighs: the "item-weights" system's to say (game/items/item-weights.ts), else tiledata's.
    world.graphicWeight = (graphic) =>
      (
        world.services.get('item-weights') as
          { of?(graphic: number): number | undefined } | undefined
      )?.of?.(graphic);
    world.itemReceives = (mobile, onto, item) => this.receives(mobile, onto, item);
    world.mobileReceives = (giver, receiver, item) => this.systems.given(giver, receiver, item);
    world.itemEquipped = (mobile, item) => this.equipped(mobile, item, true);
    world.itemUnequipped = (mobile, item) => this.equipped(mobile, item, false);
    world.wornChanged = (mobile) => this.systems.gearChanged(mobile);
    // The save keeps the game's clock, so that it runs on from there at the next start.
    world.gameClockMs = () => deps.loop.now();
    deps.npcs.removed = (mobile) => {
      for (const those of this.marked.values()) those.delete(mobile);
    };
    // And what scripts keep about each creature, with the creature.
    deps.npcs.remembered = (mobile) => {
      const memory = this.memory.get(mobile);
      if (!memory) return undefined;
      return {
        data: memory.data,
        ...(memory.title !== undefined ? { title: memory.title } : {}),
        ...(memory.noKillAwards !== undefined ? { noKillAwards: memory.noKillAwards } : {}),
      };
    };
    const itemOf = (thing: Thing): ItemRecord | undefined => world.items.get(thing.serial);
    /** Where an effect plays: a spot as it is; someone, or something on the ground, where it is; something carried, where its carrier is. With the serial the client follows, where there is one. */
    const effectPlace = (
      place: EffectPlace,
    ): { map: number; x: number; y: number; z: number; serial: number } | undefined => {
      if (!('serial' in place) || typeof place.serial !== 'number')
        return {
          map: (place as Spot).map ?? 0,
          x: (place as Spot).x,
          y: (place as Spot).y,
          z: (place as Spot).z ?? 0,
          serial: 0,
        };
      const mobile = world.mobiles.get(place.serial);
      if (mobile)
        return { map: mobile.map, x: mobile.x, y: mobile.y, z: mobile.z, serial: mobile.serial };
      const item = world.items.get(place.serial);
      if (!item) return undefined;
      if (item.place.kind === 'world')
        return {
          map: item.place.map,
          x: item.place.x,
          y: item.place.y,
          z: item.place.z,
          serial: item.serial,
        };
      const root = world.items.rootOf(item);
      const carrier = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
      return carrier
        ? { map: carrier.map, x: carrier.x, y: carrier.y, z: carrier.z, serial: carrier.serial }
        : undefined;
    };
    /** How many effects a second each player may be sent, their share now, and how many were sent and left out since the server started. */
    let effectRate = 400;
    const effectBuckets = new WeakMap<Mobile, { tokens: number; at: number }>();
    const effectCounts = { sent: 0, dropped: 0 };
    const BLEND_NUMBER: Readonly<Record<EffectBlend, number>> = {
      normal: BLENDS.normal,
      darken: BLENDS.darken,
      lighten: BLENDS.lighten,
      'lighten more': BLENDS.lightenMore,
      'lighten less': BLENDS.lightenLess,
      'half transparent': BLENDS.halfTransparent,
      shadow: BLENDS.shadow,
    };
    /** The packet for one effect, where it plays and from where to where; nothing for one whose place is gone. */
    const effectPacket = (
      one: EffectSpec,
    ):
      | {
          packet: Buffer;
          map: number;
          from: { x: number; y: number; z: number };
          to: { x: number; y: number; z: number };
        }
      | undefined => {
      const look = {
        graphic: Math.max(0, Math.min(0xffff, Math.round(one.graphic))) || 0,
        speed: Math.max(0, Math.min(255, Math.round(one.speed ?? 10))),
        duration: Math.max(0, Math.min(255, Math.round(one.duration ?? 10))),
        hue: Math.max(0, Math.min(0xffff, Math.round(one.hue ?? 0))) || 0,
        blend: BLEND_NUMBER[one.blend ?? 'normal'] ?? 0,
      };
      if ('from' in one) {
        const [from, to] = [effectPlace(one.from), effectPlace(one.to)];
        if (!from || !to || from.map !== to.map) return undefined;
        return {
          packet: graphicEffect({
            kind: EffectKind.moving,
            source: from.serial,
            target: to.serial,
            from,
            to,
            ...look,
            explodes: one.explodes === true,
            fixedDirection: one.fixedDirection === true,
          }),
          map: from.map,
          from,
          to,
        };
      }
      const lightning = 'lightning' in one;
      const at = effectPlace(lightning ? one.lightning : one.at);
      if (!at) return undefined;
      return {
        packet: graphicEffect({
          kind: lightning
            ? EffectKind.lightning
            : at.serial !== 0
              ? EffectKind.fixedOnObject
              : EffectKind.fixedLocation,
          source: at.serial,
          target: at.serial,
          from: at,
          to: at,
          ...look,
          ...(lightning ? { graphic: 0 } : {}),
        }),
        map: at.map,
        from: at,
        to: at,
      };
    };
    const engineOf = this;
    /** A character's bank box, made the first time it is needed. */
    const bankBoxOf = (owner: number): ItemRecord =>
      world.items.equippedOn(owner, Layer.bank) ??
      world.items.create(0x0e7c, { kind: 'equipped', parent: owner, layer: Layer.bank });
    this.bankBoxOf = bankBoxOf;
    /** The trades as scripts are handed them, by the content's own trades they were worked out from. */
    const craftsFor = new WeakMap<Content['crafts'], Readonly<Record<string, Trade>>>();
    /** What scripts are told of the era, made anew only as it changes: they ask at every turn. */
    let era: EraInfo | undefined;
    this.engine = {
      armourMaterial: (graphic) => world.content.materials.get(graphic),
      resistsOf: (graphic) => {
        const given = world.content.resists.get(graphic);
        if (!given) return undefined;
        const resists = { physical: 0, fire: 0, cold: 0, poison: 0, energy: 0 };
        for (const kind of RESIST_KINDS) resists[kind] = given[kind] ?? 0;
        return resists;
      },
      armsGraphics: () => {
        const weapons: number[] = [];
        const ranged: number[] = [];
        // Not one that is a weapon only from a later era than the world's (the smith's hammer before Age of Shadows).
        for (const [graphic, weapon] of world.content.weapons)
          if (weapon.since === undefined || atLeast(world.era, weapon.since))
            (weapon.ranged ? ranged : weapons).push(graphic);
        const armour: number[] = [];
        const shields: number[] = [];
        for (const graphic of world.content.armor.keys())
          (world.traits(graphic).layer === Layer.twoHanded ? shields : armour).push(graphic);
        return { weapons, ranged, armour, shields };
      },
      setSpells: (book, spells) => {
        const item = world.items.get(book.serial);
        if (item) world.items.setData(item, { ...item.data, ...withSpells(spellSet(spells)) });
      },
      spellsIn: (book) => {
        const item = world.items.get(book.serial);
        return item ? spellList(item) : [];
      },
      get haven() {
        return world.haven;
      },
      get maginciaOnMap() {
        return world.maginciaOnMap;
      },
      get era() {
        const key = world.era;
        if (era?.key !== key)
          era = { key, name: eraOf(key).name, atLeast: (other: EraKey) => atLeast(key, other) };
        return era;
      },
      conjure: (graphic, at, field, seconds) => {
        const maker = this.mobileOf(field.by);
        const mapId = at.map ?? 0;
        const map = world.map(mapId);
        if (
          !maker ||
          at.x < 0 ||
          at.y < 0 ||
          at.x >= map.width ||
          at.y >= map.height ||
          !(seconds > 0)
        )
          return undefined;
        // Not on water or in a wall, nor where a field that bars the way stands (stone, energy). Those that do not (fire,
        // poison, paralysis) do not keep another from being laid over them: both are there, and each does its work.
        const z = world.standableZ(mapId, at.x, at.y);
        if (
          z === undefined ||
          world.items.at(mapId, at.x, at.y).some((lying) => lying.data?.field?.blocks === true)
        )
          return undefined;
        const piece = world.items.create(
          graphic,
          { kind: 'world', map: mapId, x: at.x, y: at.y, z },
          1,
          0,
          true,
        );
        world.items.setData(piece, {
          field: {
            kind: field.kind,
            caster: maker.serial,
            magery: field.magery,
            blocks: field.blocks,
          },
        });
        announceItem(world, piece);
        const spot = { x: at.x, y: at.y, z };
        const sparkle = graphicEffect({
          kind: EffectKind.fixedLocation,
          source: 0,
          target: 0,
          graphic: 0x376a,
          from: spot,
          to: spot,
          speed: 9,
          duration: 10,
        });
        for (const viewer of world.watchersOf(mapId, at.x, at.y)) viewer.client?.send(sparkle);
        deps.loop.after(
          seconds * 1000,
          () => world.items.get(piece.serial) && removeItem(world, piece),
        );
        return this.thing(piece);
      },
      fieldOf: (thing) => {
        const made = itemOf(thing)?.data?.field;
        return made ? { kind: made.kind, by: made.caster, magery: made.magery } : undefined;
      },
      soundAt: (at, soundId) => {
        const heard = sound(soundId, { x: at.x, y: at.y, z: at.z ?? 0 });
        for (const viewer of world.watchersOf(at.map ?? 0, at.x, at.y)) viewer.client?.send(heard);
      },
      helped: (by, whom) => {
        const [helper, helped] = [this.mobileOf(by), this.mobileOf(whom)];
        if (helper && helped) world.law.beneficial(helper, helped);
      },
      harmed: (by, whom) => {
        const [offender, victim] = [this.mobileOf(by), this.mobileOf(whom)];
        if (offender && victim) world.law.harmful(offender, victim);
      },
      offerResurrection: (healer, ghost, then, options = {}) => {
        const [raiser, dead] = [this.mobileOf(healer), this.mobileOf(ghost)];
        if (!raiser || !dead) return;
        const kind = raiser.npc ? HEALER_GUMP : RESURRECT_GUMP;
        // Asked first, since where they stand may be no place to be alive: in the client's own window.
        if (options.price !== undefined && options.price > 0) {
          const price = Math.round(options.price);
          showGump(
            dead,
            kind,
            pricedResurrectionWindow(price),
            (answer) => {
              if (answer.button !== 2) return;
              if (!answer.switches.includes(1))
                return void dead.client?.send(clilocMessage(1060019)); // You decide against paying the healer, and thus remain dead.
              this.run('an offer of resurrection for a fee, accepted', then);
            },
            { x: 150, y: 50 },
          );
          return;
        }
        const message = options.message ?? (raiser.npc ? 'healer' : 'generic');
        showGump(
          dead,
          kind,
          resurrectionWindow(RESURRECTION_MESSAGES[message]),
          (answer) => {
            if (answer.button === 1) this.run('an offer of resurrection, accepted', then);
          },
          { x: 100, y: 0 },
        );
      },
      now: () => deps.loop.now() / 1000,
      wallClock: () => Date.now() / 1000,
      run: this.runNumber,
      get reading() {
        return engineOf.version;
      },
      named: (name) => {
        const found = this.named(name);
        return found
          ? {
              graphic: found.itemId,
              ...(found.kind !== undefined ? { kind: found.kind } : {}),
              ...(found.hue !== undefined ? { hue: found.hue } : {}),
              ...(found.label !== undefined ? { label: found.label } : {}),
            }
          : undefined;
      },
      get namesVersion() {
        return engineOf.version;
      },
      clientNameOf: (graphic) => String(clientLabel(graphic)),
      layShelves: (vendor, lines) => {
        const keeper = this.mobileOf(vendor);
        if (!keeper) throw new Error('there is no such shopkeeper');
        const { items } = world;
        // Shelves from an older laying-out are cleared away.
        for (const layer of [Layer.shopBuy, Layer.shopResale]) {
          const old = items.equippedOn(keeper.serial, layer);
          if (old) items.delete(old);
        }
        // A vendor's shelves are not saved, nor what lies on them: it is stocked afresh after a restart.
        const wares = items.create(
          ItemId.backpack,
          { kind: 'equipped', parent: keeper.serial, layer: Layer.shopBuy },
          1,
          0,
          true,
        );
        const resale = items.create(
          ItemId.backpack,
          { kind: 'equipped', parent: keeper.serial, layer: Layer.shopResale },
          1,
          0,
          true,
        );
        const shown = lines.map((line, i) =>
          this.thing(
            items.create(
              line.graphic,
              { kind: 'container', parent: wares.serial, x: i + 1, y: 1 },
              line.amount,
              line.hue ?? 0,
            ),
          ),
        );
        return { wares: this.thing(wares), resale: this.thing(resale), shown };
      },
      openShop: (buyer, vendor, shelves, lines) => {
        const client = this.mobileOf(buyer)?.client;
        const [wares, resale] = [itemOf(shelves.wares), itemOf(shelves.resale)];
        if (!client || !wares || !resale) return;
        const shown = lines.flatMap((line) => itemOf(line.thing) ?? []);
        // The order of these packets is the client's: it must know the containers before their contents,
        // the contents before the prices that are pinned onto them, and all of it before the window opens.
        client.send(wornItem(wares));
        client.send(wornItem(resale));
        // Prices pair with the contents from the end backwards (see buyList), so the contents go in reverse.
        client.send(containerContents([...shown].reverse(), client.version));
        client.send(
          buyList(
            wares.serial,
            lines.map((line) => ({ price: line.price, name: line.name })),
          ),
        );
        const buyerMobile = this.mobileOf(buyer);
        if (buyerMobile)
          sendRevisions(
            world,
            buyerMobile,
            shown.map((one) => one.serial),
          );
        client.send(shopOpen(vendor.serial, client.version));
      },
      offerSale: (seller, vendor, offers) => {
        const client = this.mobileOf(seller)?.client;
        client?.send(
          sellList(
            vendor.serial,
            offers.flatMap((offer) => {
              const sold = itemOf(offer.thing);
              return sold ? [{ item: sold, price: offer.price, name: offer.name }] : [];
            }),
          ),
        );
      },
      endTrade: (player, vendor) => this.mobileOf(player)?.client?.send(endTrade(vendor.serial)),
      contextMenu: (viewer, target, entries) =>
        this.mobileOf(viewer)?.client?.send(
          contextMenu(
            target.serial,
            entries.map((entry, index) => ({
              index,
              cliloc: entry.cliloc,
              enabled: entry.enabled,
            })),
          ),
        ),
      bankBoxOf: (serial) =>
        world.characters.has(serial) ? this.thing(bankBoxOf(serial)) : undefined,
      openTrade: (from, to) => {
        const [a, b] = [this.mobileOf(from), this.mobileOf(to)];
        return a !== undefined && b !== undefined && world.trades.begin(a, b) !== undefined;
      },
      showBankBox: (owner) => {
        const box = bankBoxOf(owner.serial);
        this.mobileOf(owner)?.client?.send(wornItem(box));
        return this.thing(box);
      },
      openBank: (owner) => {
        const mobile = this.mobileOf(owner);
        const client = mobile?.client;
        if (!mobile || !client) return;
        const box = bankBoxOf(mobile.serial);
        // Open until they take a step.
        mobile.bankOpenAt = { map: mobile.map, x: mobile.x, y: mobile.y, z: mobile.z };
        // The window before its contents: the client empties a container's window as it opens it.
        client.send(containerOpen(box.serial, 0x4a, client.version));
        client.send(containerContents(world.items.childrenOf(box.serial), client.version));
        sendRevisions(
          world,
          mobile,
          world.items.childrenOf(box.serial).map((one) => one.serial),
        );
      },
      forbidden: (what, by, about) => {
        const mobile = this.mobileOf(by);
        if (!mobile) return undefined;
        const found = (one: { serial: number }): Mobile | ItemRecord | undefined =>
          world.mobiles.get(one.serial) ?? world.items.get(one.serial);
        // Putting and trading are asked about an offer: the thing, and what it goes into or whom it is offered to.
        // Without both there is nothing to ask the rules about, but for a trade opened with nothing in it yet.
        if (what === 'put' || what === 'trade') {
          const offer = about as unknown as { thing?: Thing; into?: Being | Thing; to?: Being };
          const item = offer.thing ? itemOf(offer.thing) : undefined;
          const into = what === 'put' && offer.into ? found(offer.into) : undefined;
          const to = what === 'trade' ? this.mobileOf(offer.to) : undefined;
          if (!(into ?? to) || (!item && (what === 'put' || offer.thing))) return undefined;
          return world.forbidden?.(what, mobile, into ? { item, into } : { to, item });
        }
        if (typeof about !== 'object' || !('serial' in about))
          return world.forbidden?.(what, mobile, about);
        // Someone or something no longer in the world is nothing a rule can be asked about.
        const subject = found(about);
        return subject ? world.forbidden?.(what, mobile, subject) : undefined;
      },
      adjusted: (what, by, about, value) => {
        const mobile = this.mobileOf(by);
        const subject = typeof about === 'object' ? this.mobileOf(about) : about;
        // Nobody to ask about is for harm with nobody behind it; one who cannot be found is not that.
        return mobile && (subject !== undefined || about === undefined)
          ? (world.adjusted?.(what, mobile, subject, value) ?? value)
          : value;
      },
      layCorpse: (victim, take, law, options = {}) => {
        const dead = this.mobileOf(victim);
        if (!dead) throw new Error('there is nobody to lay out');
        const { items } = world;
        const corpse = items.create(
          ItemId.corpse,
          { kind: 'world', map: dead.map, x: dead.x, y: dead.y, z: dead.z },
          dead.body,
          dead.hue,
        );
        const record = {
          serial: corpse.serial,
          owner: dead.serial,
          name: dead.name,
          direction: dead.direction & 7,
          died: Date.now(),
          bones: false,
          worn: [] as { serial: number; layer: number }[],
          hair: [] as { serial: number; itemId: number; hue: number; layer: number }[],
          ...law,
        };
        // Hair and beard stay with the ghost but are drawn on the body too, under serials of their own.
        for (const grown of items.childrenOf(dead.serial)) {
          if (
            grown.place.kind === 'equipped' &&
            (grown.place.layer === Layer.hair || grown.place.layer === Layer.facialHair)
          )
            record.hair.push({
              serial: items.allocateSerial(),
              itemId: grown.itemId,
              hue: grown.hue,
              layer: grown.place.layer,
            });
        }
        let takenOff = false;
        for (const thing of take) {
          const taken = itemOf(thing);
          if (!taken) continue;
          // What they were wearing is remembered, so that clients can draw the body dressed while it is still in it.
          if (taken.place.kind === 'equipped' && taken.place.parent === dead.serial) {
            record.worn.push({ serial: taken.serial, layer: taken.place.layer });
            takenOff = true;
          }
          // The owner's client is told each thing has gone; everyone else is shown the ghost afresh.
          dead.client?.send(removeObject(taken.serial));
          // From the pack, where it lay, if asked; otherwise anywhere in the corpse.
          const lay =
            options.keepPlaces && taken.place.kind === 'container'
              ? { x: taken.place.x, y: taken.place.y }
              : { x: 30 + Math.floor(Math.random() * 60), y: 90 + Math.floor(Math.random() * 40) };
          // What death takes off them is off them: each thing's kind is told, as when it is taken off by hand.
          takeOff(world, taken, { kind: 'container', parent: corpse.serial, ...lay });
        }
        if (takenOff) this.systems.gearChanged(dead);
        world.addCorpse(record);
        for (const viewer of world.watchersOf(dead.map, dead.x, dead.y))
          if (viewer.client) showGroundItem(world, viewer, corpse);
        return this.thing(corpse);
      },
      corpseOf: (thing) => {
        const record = world.corpses.get(thing.serial);
        return record
          ? {
              owner: record.owner,
              name: record.name,
              died: record.died,
              bones: record.bones,
              worn: record.worn.map((one) => ({ ...one })),
            }
          : undefined;
      },
      lootingIsCrime: (looter, thing) => {
        const [mobile, record] = [this.mobileOf(looter), world.corpses.get(thing.serial)];
        return (
          mobile !== undefined && record !== undefined && world.law.lootingIsCrime(mobile, record)
        );
      },
      corpses: () =>
        [...world.corpses.keys()]
          .flatMap((serial) => world.items.get(serial) ?? [])
          .map((corpse) => this.thing(corpse)),
      madeAs: (kinds) => {
        const wanted = new Set(kinds);
        const found: Thing[] = [];
        for (const item of world.items.all())
          if (item.data?.kind !== undefined && wanted.has(item.data.kind))
            found.push(this.thing(item));
        return found;
      },
      remake: (thing, key) => {
        const item = itemOf(thing);
        const kind = this.items.get(key.trim().toLowerCase())?.kind;
        if (!item || !kind) return false;
        const { kind: _was, name: _named, ...rest } = item.data ?? {};
        // A kind that is every thing of its look is not written on what it makes; any other is.
        world.items.setData(item, {
          ...rest,
          ...(kind.script.everyOne ? {} : { kind: kind.key }),
          ...(kind.script.name ? { name: kind.script.name } : {}),
        });
        world.items.setItemId(item, kind.script.graphic & 0xffff);
        world.items.setHue(item, kind.script.hue ?? 0);
        if (kind.script.onCreate)
          this.run(`item ${kind.key}, onCreate`, () => kind.script.onCreate?.(this.thing(item)));
        announceItem(world, item);
        return true;
      },
      turnToBones: (thing, graphic) => {
        const record = world.corpses.get(thing.serial);
        const corpse = itemOf(thing);
        if (!record || !corpse || corpse.place.kind !== 'world') return;
        const watching = world
          .watchersOf(corpse.place.map, corpse.place.x, corpse.place.y)
          .filter((m) => m.client);
        for (const viewer of watching) viewer.client?.send(removeObject(corpse.serial));
        record.bones = true;
        world.items.setHue(corpse, 0);
        world.items.setItemId(corpse, graphic);
        world.changes.corpse(record);
        for (const viewer of watching) showGroundItem(world, viewer, corpse);
      },
      characterLeftOut: (serial) => world.charactersLeftOut.has(serial),
      character: (serial) => {
        const record = world.characters.get(serial);
        if (!record) return undefined;
        const saved = (): void => world.changes.character(serial);
        const server = this.server;
        return {
          get name() {
            return record.name;
          },
          get criminal() {
            return record.criminal === true;
          },
          set criminal(on) {
            record.criminal = on;
            saved();
          },
          get kills() {
            return record.kills ?? 0;
          },
          set kills(n) {
            record.kills = n;
            saved();
          },
          get shortMurders() {
            return record.shortMurders ?? 0;
          },
          set shortMurders(n) {
            record.shortMurders = n;
            saved();
          },
          get playedMs() {
            return record.playedMs ?? 0;
          },
          get shortDecayAt() {
            return record.shortDecayAt;
          },
          set shortDecayAt(ms) {
            record.shortDecayAt = ms;
            saved();
          },
          get longDecayAt() {
            return record.longDecayAt;
          },
          set longDecayAt(ms) {
            record.longDecayAt = ms;
            saved();
          },
          get staffRank() {
            // In the game, as they are playing now; out of it, as their account's role says.
            const mobile = world.mobiles.get(serial);
            if (mobile && !mobile.npc) return mobile.accessLevel;
            const account = server?.accountOf?.(serial);
            return account ? (server?.staffRankOf?.(account) ?? 0) : 0;
          },
          get seenBy() {
            return [...(record.seenBy ?? [])];
          },
          setSeenBy: (serials) => {
            // In the game, through the being, so those near are told at once.
            const mobile = world.mobiles.get(serial);
            if (mobile && !mobile.npc) return this.being(mobile).setSeenBy(serials);
            const kept = [...new Set(serials.filter((one) => Number.isInteger(one) && one > 0))];
            if (kept.length > 0) record.seenBy = kept;
            else delete record.seenBy;
            saved();
          },
          get saved() {
            return record.props ?? {};
          },
          save(key, value) {
            const props = { ...record.props };
            if (value === undefined) delete props[key];
            else props[key] = value;
            record.props = props;
            saved();
          },
        };
      },
      reportCrime: (of) => {
        const mobile = this.mobileOf(of);
        if (mobile) for (const told of world.onCrime) told(mobile);
      },
      reportHarm: (attacker, target) => {
        const [by, to] = [this.mobileOf(attacker), this.mobileOf(target)];
        if (by && to) for (const told of world.onHarm) told(by, to);
      },
      announce: (type, data) => void world.events.emit(type, data),
      describe: (of) => {
        const mobile = this.mobileOf(of);
        return mobile ? who(mobile) : { serial: of.serial, name: of.name };
      },
      swingDoor: (door) => {
        const item = itemOf(door);
        return item ? this.houses?.swing(item) : undefined;
      },
      doorIsOpen: (door) => {
        const item = itemOf(door);
        return item ? this.houses?.isOpen(item) : undefined;
      },
      houseOf: (fitting) => {
        const item = itemOf(fitting);
        const house = item && this.houses?.houseOfDoor(item);
        return house ? { serial: house.serial, name: house.name, owner: house.owner } : undefined;
      },
      later: (seconds, then) =>
        void deps.loop.after(waitMs(seconds), () => this.run('something put off till later', then)),
      attempt: (where, call) => this.run(where, call),
      service: <Api extends object>(name: string) => world.services.get(name) as Api | undefined,
      settingsOf: (made, name) => this.settingValues(`${made}:${name.toLowerCase()}`),
      hitLocations: HIT_LOCATIONS.map((location) => location.chance),
      shoot: (from, to, graphic) => {
        const archer = this.mobileOf(from);
        const struck = 'serial' in to ? this.mobileOf(to as Being) : undefined;
        if (!archer || ('serial' in to && !struck)) return;
        const spot = struck ?? { x: to.x, y: to.y, z: to.z ?? 0 };
        const flight = graphicEffect({
          kind: EffectKind.moving,
          source: archer.serial,
          target: struck?.serial ?? 0,
          graphic,
          from: archer,
          to: spot,
          speed: 18,
          duration: 1,
        });
        for (const viewer of world.watchersOf(archer.map, archer.x, archer.y))
          viewer.client?.send(flight);
      },
      leaveOnGround: (graphic, at) => {
        const map = at.map ?? 0;
        const lying = world.items
          .at(map, at.x, at.y)
          .find((item) => item.itemId === graphic && !item.fixed && item.amount < 60000);
        if (lying) world.items.setAmount(lying, lying.amount + 1);
        announceItem(
          world,
          lying ??
            world.items.create(graphic, { kind: 'world', map, x: at.x, y: at.y, z: at.z ?? 0 }),
        );
      },
      creatureSwings: (attacker, target) => {
        const [swinger, struck] = [this.mobileOf(attacker), this.mobileOf(target)];
        return !swinger || !struck || this.swing(swinger, struck) !== false;
      },
      blowLanded: (attacker, target, weapon, damage) => {
        const [swinger, struck] = [this.mobileOf(attacker), this.mobileOf(target)];
        if (!swinger || !struck) return damage;
        return this.struck(
          swinger,
          struck,
          this.hit(swinger, struck, weapon && itemOf(weapon), damage),
        );
      },
      lootInto: (creature, into) => {
        const mobile = this.mobileOf(creature);
        const kind = mobile ? this.creatureKind(mobile) : undefined;
        const container = world.items.get(into.serial);
        if (kind && container) this.fill(container, kind.script.loot ?? []);
      },
      layCarcass: (victim, loot, lastsSeconds = CARCASS_SECONDS) => {
        const dead = this.mobileOf(victim);
        if (!dead) throw new Error('there is nobody to lay out');
        // A corpse item's amount is the body it shows. It is saved, with what is in it, and goes when its time is up,
        // on the game's clock, restart or not.
        const corpse = world.items.create(
          ItemId.corpse,
          { kind: 'world', map: dead.map, x: dead.x, y: dead.y, z: dead.z },
          dead.body,
          dead.hue,
        );
        world.items.setData(corpse, {
          ...corpse.data,
          // Whose it was is gone with them, so the body is called after them from the start.
          ...(dead.name ? { name: `the remains of ${dead.name}` } : {}),
          decaysAt: deps.loop.now() + Math.max(1, lastsSeconds) * 1000,
        });
        for (const { graphic, amount, x, y } of loot)
          world.items.create(graphic, { kind: 'container', parent: corpse.serial, x, y }, amount);
        this.carcassDecays(corpse);
        announceItem(world, corpse);
        return this.thing(corpse);
      },
      setCarcassDecay: (thing, seconds) => {
        const corpse = itemOf(thing);
        if (!corpse || corpse.data?.decaysAt === undefined || !(seconds >= 0)) return;
        world.items.setData(corpse, { ...corpse.data, decaysAt: deps.loop.now() + seconds * 1000 });
        this.carcassDecays(corpse);
      },
      tellHurt: (who, amount, by) => {
        const mobile = this.mobileOf(who);
        if (mobile) this.hurt(mobile, amount, this.mobileOf(by));
      },
      tellDied: (victim, by, corpse) => {
        const dead = this.mobileOf(victim);
        if (dead) this.died(dead, this.mobileOf(by), corpse && itemOf(corpse));
      },
      tellWardSpent: (who) => {
        const mobile = this.mobileOf(who);
        if (mobile) this.systems.wardSpent(mobile);
      },
      openSpellbook: (by, book) => {
        const [reader, item] = [this.mobileOf(by), itemOf(book)];
        const client = reader?.client;
        if (!reader || !item || !client) return;
        if (!booksOf(world, reader).includes(item))
          return void client.send(
            systemMessage(
              'The spellbook must be in your backpack (and not in a container within) to open.',
            ),
          );
        // The client must know the book as an item before it will open it.
        client.send(
          item.place.kind === 'equipped' ? wornItem(item) : containerItem(item, client.version),
        );
        client.send(containerOpen(item.serial, 0xffff, client.version));
        // As a set of bits where tooltips are on and the client reads it, as an item for each spell otherwise.
        const kind = bookKind(item.itemId);
        client.send(
          kind && tooltipsOn(world) && supports(client.version, ProtocolChange.newSpellbook)
            ? spellbookContentBits(item.serial, item.itemId, kind.first, spellsIn(item))
            : spellbookContents(item.serial, spellList(item), client.version),
        );
      },
      inscribe: (book, scroll) => {
        const [into, from] = [itemOf(book), itemOf(scroll)];
        return into && from ? inscribe(world, into, from) : 'not a scroll';
      },
      readScroll: (by, scroll) =>
        void (
          world.services.get('magic') as { readScroll?(by: Being, scroll: Thing): void } | undefined
        )?.readScroll?.(by, scroll),
      enterGate: (who, gate) =>
        void (
          world.services.get('magic') as { enterGate?(who: Being, gate: Thing): void } | undefined
        )?.enterGate?.(who, gate),
      spells: () => [...this.spellInfos.values()].sort((a, b) => a.id - b.id),
      spell: (id) => this.spellInfos.get(id),
      inSpellbook: (caster, id) => {
        const mobile = this.mobileOf(caster);
        return mobile !== undefined && booksOf(world, mobile).some((book) => hasSpell(book, id));
      },
      scrollSpell: (scroll) => scrollSpell(scroll.graphic),
      isRune: (thing) => {
        const item = itemOf(thing);
        return item !== undefined && (world.isRune ? world.isRune(item) : item.itemId === RUNE);
      },
      runeMark: (rune) => itemOf(rune)?.data?.mark,
      markRune: (rune, at, name) => {
        const item = itemOf(rune);
        if (item)
          world.items.setData(item, {
            ...item.data,
            mark: { map: at.map, x: at.x, y: at.y, z: at.z },
            name,
          });
      },
      conjureGate: (at, leadsTo, seconds) => {
        const gate = world.items.create(
          0x0f6c,
          { kind: 'world', map: at.map, x: at.x, y: at.y, z: at.z },
          1,
          0,
          true,
        );
        gate.data = { gate: { map: leadsTo.map, x: leadsTo.x, y: leadsTo.y, z: leadsTo.z } };
        announceItem(world, gate);
        // A time that is no number is no time at all: the gate is gone at once.
        deps.loop.after(
          seconds > 0 ? seconds * 1000 : 0,
          () => world.items.get(gate.serial) && removeItem(world, gate),
        );
      },
      gateOf: (thing) => itemOf(thing)?.data?.gate,
      beingsNear: (at, range) =>
        world.mobilesInRange(at.map ?? 0, at.x, at.y, range).map((m) => this.being(m)),
      peopleNear: (at, range) =>
        world.peopleInRange(at.map ?? 0, at.x, at.y, range).map((m) => this.being(m)),
      playerNear: (at, range) => world.playerNear(at.map ?? 0, at.x, at.y, range),
      rest: (creature, on) => {
        const mobile = this.mobileOf(creature);
        if (mobile?.npc) world.setResting(mobile, on);
      },
      restingNear: (at, range) =>
        world.restingInRange(at.map ?? 0, at.x, at.y, range).map((m) => this.being(m) as Creature),
      glow: (on, graphic, speed, duration, soundId, loose = false) => {
        const mobile = this.mobileOf(on);
        if (!mobile) return;
        const at = { x: mobile.x, y: mobile.y, z: mobile.z };
        const effect = graphicEffect({
          kind: EffectKind.fixedOnObject,
          source: mobile.serial,
          target: loose ? 0 : mobile.serial,
          graphic,
          from: at,
          to: at,
          speed,
          duration,
        });
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y)) {
          viewer.client?.send(effect);
          if (soundId) viewer.client?.send(sound(soundId, mobile));
        }
      },
      fly: (from, to, graphic, speed, soundId) => {
        const [source, struck] = [this.mobileOf(from), this.mobileOf(to)];
        if (!source || !struck) return;
        const effect = graphicEffect({
          kind: EffectKind.moving,
          source: source.serial,
          target: struck.serial,
          graphic,
          from: { x: source.x, y: source.y, z: source.z },
          to: { x: struck.x, y: struck.y, z: struck.z },
          speed,
          duration: 15,
          explodes: true,
        });
        for (const viewer of world.watchersOf(struck.map, struck.x, struck.y)) {
          viewer.client?.send(effect);
          if (soundId) viewer.client?.send(sound(soundId, struck));
        }
      },
      bolt: (on, soundId) => {
        const mobile = this.mobileOf(on);
        if (!mobile) return;
        const at = { x: mobile.x, y: mobile.y, z: mobile.z };
        const effect = graphicEffect({
          kind: EffectKind.lightning,
          source: mobile.serial,
          target: mobile.serial,
          graphic: 0,
          from: at,
          to: at,
          speed: 0,
          duration: 0,
        });
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y)) {
          viewer.client?.send(effect);
          if (soundId) viewer.client?.send(sound(soundId, mobile));
        }
      },
      showVirtues: (viewer, beheld, pictures, own) => {
        const to = this.mobileOf(viewer);
        const whose = this.mobileOf(beheld);
        if (!to?.client || !whose) return;
        let layout = '{ page 0 }{ gumppic 30 40 104 }{ page 1 }';
        for (const p of pictures)
          layout += `{ gumppic ${p.x} ${p.y} ${p.gump} hue=${p.hue} class=VirtueGumpItem }`;
        if (own) layout += '{ button 57 269 2027 2027 1 0 1 }{ button 186 269 2071 2071 1 0 2 }';
        to.client.send(gumpPacket(to.client.version, whose.serial, 461, 0, 0, layout, []));
      },
      effect: (effects) => {
        const list: readonly EffectSpec[] = Array.isArray(effects)
          ? effects
          : [effects as EffectSpec];
        // Who sees where: asked once for each patch of the world, however many effects play in it.
        const seen = new Map<string, Mobile[]>();
        const watchers = (map: number, x: number, y: number): Mobile[] => {
          const key = `${map}:${x >> 3}:${y >> 3}`;
          let found = seen.get(key);
          if (!found) seen.set(key, (found = [...world.watchersOf(map, x, y)]));
          return found;
        };
        const at = deps.loop.now() / 1000;
        for (const one of list) {
          const sent = effectPacket(one);
          if (!sent) continue;
          const { packet, map, from, to } = sent;
          const heard = one.sound ? sound(one.sound, from) : undefined;
          const only = one.seenBy ? new Set(one.seenBy.map((who) => who.serial)) : undefined;
          const priority = one.priority ?? 'normal';
          const told = new Set<Mobile>();
          for (const end of to === from ? [from] : [from, to])
            for (const viewer of watchers(map, end.x, end.y)) {
              if (told.has(viewer)) continue;
              told.add(viewer);
              if (only && !only.has(viewer.serial)) continue;
              if (!viewer.client) continue;
              // Each player's share a second: what matters least is left out first, what matters most never.
              let bucket = effectBuckets.get(viewer);
              if (!bucket) effectBuckets.set(viewer, (bucket = { tokens: effectRate, at }));
              bucket.tokens = Math.min(effectRate, bucket.tokens + (at - bucket.at) * effectRate);
              bucket.at = at;
              // Low ones only while more than half the share is left; the rest while any is.
              const short =
                priority === 'high'
                  ? false
                  : priority === 'low'
                    ? bucket.tokens <= effectRate / 2
                    : bucket.tokens < 1;
              if (short) {
                effectCounts.dropped++;
                continue;
              }
              bucket.tokens -= 1;
              effectCounts.sent++;
              viewer.client.send(packet);
              if (heard) viewer.client.send(heard);
            }
        }
      },
      setEffectBudget: (perSecond) => {
        effectRate = Math.max(10, Math.min(5000, Math.round(perSecond)));
      },
      effectCounts: () => ({ ...effectCounts, perSecond: effectRate }),
      sparkle: (at, graphic, soundId) => {
        const spot = { x: at.x, y: at.y, z: at.z ?? 0 };
        const effect = graphicEffect({
          kind: EffectKind.fixedLocation,
          source: 0,
          target: 0,
          graphic,
          from: spot,
          to: spot,
          speed: 10,
          duration: 10,
        });
        for (const viewer of world.watchersOf(at.map ?? 0, at.x, at.y)) {
          viewer.client?.send(effect);
          if (soundId) viewer.client?.send(sound(soundId, spot));
        }
      },
      markOf: (rune) => {
        const item = itemOf(rune);
        return item?.data?.mark ? (item.data.name ?? 'somewhere') : undefined;
      },
      offerLife: (healer) =>
        void (
          world.services.get('creatures') as { offerLife?(healer: Being): void } | undefined
        )?.offerLife?.(healer),
      mapName: (map) => world.map(map).name,
      mapSize: (map) => ({ width: world.map(map).width, height: world.map(map).height }),
      cities: () =>
        startCitiesNow(this.server?.cities ?? [], world).map((c) => ({
          name: c.city,
          map: c.map,
          x: c.x,
          y: c.y,
          z: c.z,
        })),
      maps: () =>
        [...world.maps.values()].map((map) => ({
          id: map.id,
          name: map.name,
          width: map.width,
          height: map.height,
          trammelRules: map.trammelRules === true,
          open: world.mapOpen(map.id),
        })),
      places: () =>
        (world.content.places ?? [])
          .filter((place) => inEra(place, world.era) && world.mapOpen(place.map))
          .map((place) => ({
            name: place.name,
            path: place.path,
            map: place.map,
            x: place.x,
            y: place.y,
            ...(place.z === undefined ? {} : { z: place.z }),
          })),
      teleport: (who, to) => {
        const mobile = this.mobileOf(who);
        if (!mobile) return false;
        // To another map only if the world has it and its era has come.
        const mapId = to.map ?? mobile.map;
        if (mapId !== mobile.map && !world.mapOpen(mapId)) return false;
        const map = world.maps.get(mapId);
        if (!map || to.x < 0 || to.y < 0 || to.x >= map.width || to.y >= map.height) return false;
        const z = to.z ?? world.surfaceZ(mapId, to.x, to.y, mobile.z);
        deps.teleport(mobile, { x: to.x, y: to.y, z, map: mapId });
        return true;
      },
      creatureKinds: () => Object.keys(world.content.creatures),
      spawnAt: (kind, where, range, options = {}) => {
        const at = this.mobileOf(where);
        const made =
          at && world.content.creatures[kind]
            ? deps.npcs.spawn(
                kind,
                { map: at.map, x: at.x, y: at.y, z: at.z },
                range,
                undefined,
                options,
              )
            : undefined;
        return made ? this.being(made) : undefined;
      },
      remove: (creature) => {
        const mobile = this.mobileOf(creature);
        if (mobile?.npc) deps.npcs.remove(mobile);
      },
      resurrect: (who) => {
        const mobile = this.mobileOf(who);
        return mobile !== undefined && combat.resurrect(mobile);
      },
      shortItemNames: () => ItemId,
      skillNames: () => SKILL_NAMES,
      nameParts: (who, viewer) => this.nameParts(who, viewer),
      shortSkillNames: () => Skill,
      lyingAbout: (seconds) => {
        const cutoff = deps.loop.now() - seconds * 1000;
        const found: Thing[] = [];
        for (const [serial, since] of world.items.groundSince) {
          if (since > cutoff) continue;
          const lying = world.items.get(serial);
          if (
            !lying ||
            lying.place.kind !== 'world' ||
            lying.transient ||
            lying.fixed ||
            world.isFixture?.(lying) ||
            world.corpses.has(serial)
          )
            continue;
          found.push(this.thing(lying));
        }
        return found;
      },
      inHouse: (thing) => {
        const place = itemOf(thing)?.place;
        return (
          place?.kind === 'world' && this.houses?.houseAt(place.map, place.x, place.y) !== undefined
        );
      },
      mayDecay: (thing) => {
        const found = itemOf(thing);
        return found === undefined || world.itemDecays?.(found) !== false;
      },
      putDownAfresh: (thing) => {
        if (!world.items.groundSince.has(thing.serial)) return;
        world.items.groundSince.set(thing.serial, deps.loop.now());
        // The time it has lain is saved with it.
        const lying = world.items.get(thing.serial);
        if (lying && !lying.transient) world.changes.item(lying);
      },
      thingsNear: (who, range, only) => {
        const mobile = this.mobileOf(who);
        if (!mobile) return [];
        const found: Thing[] = [];
        for (const item of world.items.inRange(mobile.map, mobile.x, mobile.y, range)) {
          if (only?.graphics && !only.graphics.has(item.itemId)) continue;
          if (only?.kinds && !only.kinds.has(this.itemKind(item)?.key ?? '')) continue;
          found.push(this.thing(item));
        }
        return found;
      },
      thingsWithin: (map, x1, y1, x2, y2) => {
        const [left, right] = [Math.min(x1, x2), Math.max(x1, x2)];
        const [top, bottom] = [Math.min(y1, y2), Math.max(y1, y2)];
        const x = (left + right) >> 1;
        const y = (top + bottom) >> 1;
        const range = Math.max(right - x, x - left, bottom - y, y - top);
        return world.items
          .inRange(map, x, y, range)
          .filter(
            ({ place }) =>
              place.kind === 'world' &&
              place.x >= left &&
              place.x <= right &&
              place.y >= top &&
              place.y <= bottom,
          )
          .map((found) => this.thing(found));
      },
      everyThing: () => [...world.items.all()].map((item) => this.thing(item)),
      placeScenery: (graphic, where) => {
        const at = this.mobileOf(where);
        if (!at || !Number.isInteger(graphic) || graphic < 1 || graphic > 0xffff) return undefined;
        const made = world.items.create(graphic, {
          kind: 'world',
          map: at.map,
          x: at.x,
          y: at.y,
          z: at.z,
        });
        world.items.setFixed(made, true);
        announceItem(world, made);
        return this.thing(made);
      },
      // The kinds scripts describe: not the names of plain items (the catalogue), which are their graphics.
      itemKindNames: () =>
        [...this.items.entries()].filter(([, { kind }]) => !kind.script.plain).map(([key]) => key),
      itemKinds: () =>
        [...this.items.values()].map(({ kind }) => ({
          key: kind.key,
          name: kind.script.name ?? kind.key,
          graphic: kind.script.graphic,
          ...(kind.script.hue ? { hue: kind.script.hue } : {}),
          plain: kind.script.plain === true,
        })),
      graphicInfo: (graphic) => {
        const traits = world.traits(graphic);
        return {
          name: world.tileData?.itemNames[graphic] ?? '',
          weapon: world.content.weapons.has(graphic),
          armour: world.content.armor.has(graphic),
          layer: traits.layer,
          container: traits.container,
          stackable: traits.stackable,
        };
      },
      graphicCount: () => Math.min(0x10000, world.tileData?.itemNames.length ?? 0),
      creatureInfo: (key) => {
        const c = Object.hasOwn(world.content.creatures, key)
          ? world.content.creatures[key]
          : undefined;
        if (!c) return undefined;
        return {
          name: c.name,
          body: c.bodies[0] ?? 0,
          hue: c.hue ?? 0,
          hits: c.hits,
          notoriety: c.notoriety,
          hostile: c.aggroRange > 0,
          ...(c.taming !== undefined ? { taming: c.taming } : {}),
          ridable: c.ridable === true,
          vendor: c.vendor !== undefined,
          healer: c.healer === true,
          banker: c.banker === true,
          invulnerable: c.invulnerable === true,
          ...(c.since ? { since: c.since } : {}),
          scripted: this.creatures.has(key),
        };
      },
      stacks: (graphic) => world.traits(graphic).stackable,
      spawners: (map) =>
        [...world.spawners.values()]
          .filter((s) => map === undefined || s.map === map)
          .map((s) => ({
            id: s.id,
            kind: s.kind,
            count: s.count,
            map: s.map,
            x: s.x,
            y: s.y,
            z: s.z,
            range: s.range,
            respawnSeconds: s.respawnSeconds,
            ...(s.spec ? { spec: s.spec } : {}),
          })),
      spawner: (id) => {
        const s = world.spawners.get(id);
        return (
          s && {
            id: s.id,
            kind: s.kind,
            count: s.count,
            map: s.map,
            x: s.x,
            y: s.y,
            z: s.z,
            range: s.range,
            respawnSeconds: s.respawnSeconds,
            ...(s.spec ? { spec: s.spec } : {}),
          }
        );
      },
      makeCreature: (kind, at, range, spawner, options = {}) => {
        const made = deps.npcs.spawn(
          kind,
          { map: at.map ?? 0, x: at.x, y: at.y, z: at.z ?? 0 },
          range,
          spawner,
          options,
        );
        return made && this.being(made);
      },
      creatures: () => [...deps.npcs.npcs].map((mobile) => this.being(mobile)),
      creaturesOfKind: (matches) => {
        const found: Creature[] = [];
        for (const [kind, ofKind] of deps.npcs.byKind)
          if (matches(kind)) for (const mobile of ofKind) found.push(this.being(mobile));
        return found;
      },
      creaturesWith: (key) => this.creaturesWith(key).map((mobile) => this.being(mobile)),
      teleporters: () => world.content.teleporters ?? [],
      decoration: () => world.content.decoration ?? { lists: [], books: {}, classes: {} },
      treasureSpots: () => world.content.treasure ?? [],
      bulkOrderLists: (trade) => world.content.bulkOrders?.[trade],
      spawnPoints: () => world.content.spawns ?? [],
      inPlace: (name, spot) => {
        const at = { map: spot.map ?? 0, x: spot.x, y: spot.y };
        return world.content.regions.some(
          (region) => region.name === name && regionOpen(world, region) && regionCovers(region, at),
        );
      },
      placeAt: (spot) => {
        const at = { map: spot.map ?? 0, x: spot.x, y: spot.y };
        const found =
          placeAt(world, at, 'dungeon') ??
          placeAt(world, at, 'town') ??
          placeAt(world, at, 'no housing');
        if (!found) return undefined;
        return {
          name: found.name,
          // Asked for by kind, it is never an area.
          kind: (found.kind ?? 'town') as 'town' | 'dungeon' | 'no housing',
          guarded: found.guarded,
          ...(found.type !== undefined ? { type: found.type } : {}),
        };
      },
      areasAt: (spot) =>
        areasAt(world, { map: spot.map ?? 0, x: spot.x, y: spot.y, z: spot.z }).map((area) => ({
          name: area.name,
          ...(area.type !== undefined ? { type: area.type } : {}),
          ...(area.parent !== undefined ? { parent: area.parent } : {}),
          ...(area.z !== undefined ? { z: area.z } : {}),
        })),
      crafts: () => {
        // Worked out once for the trades as the content has them, and again only when the content is read afresh.
        const content = world.content.crafts;
        const known = craftsFor.get(content);
        if (known) return known;
        const trades: Readonly<Record<string, Trade>> = Object.fromEntries(
          Object.entries(content).map(([name, trade]) => [
            name,
            {
              skill: SKILL_NAMES[trade.skill] ?? '',
              chanceAtMin: trade.chanceAtMin,
              recipes: trade.recipes.map((recipe) => ({
                ...recipe,
                alsoSkills: (recipe.alsoSkills ?? []).map((also) => ({
                  ...also,
                  skill: SKILL_NAMES[also.skill] ?? '',
                })),
                all: recipe.all === true,
                plain: recipe.plain === true,
              })),
              ...(trade.alters ? { alters: trade.alters } : {}),
            },
          ]),
        );
        craftsFor.set(content, trades);
        return trades;
      },
      harvest: (what) => world.content.harvest[what],
      fixturesNear: (at, range) => {
        const map = world.map(at.map ?? 0);
        // Given a height, only what stands within sixteen of it: not a forge on the floor above, nor one under a bridge.
        const level = at.z;
        const near = (z: number): boolean =>
          level === undefined || (z + 16 >= level && level + 16 >= z);
        const found: number[] = [];
        for (let y = at.y - range; y <= at.y + range; y++) {
          for (let x = at.x - range; x <= at.x + range; x++) {
            if (map.tiles?.contains(x, y))
              for (const fixed of map.tiles.staticsAt(x, y))
                if (near(fixed.z)) found.push(fixed.id);
            for (const item of world.items.at(map.id, x, y))
              if (item.place.kind !== 'world' || near(item.place.z)) found.push(item.itemId);
          }
        }
        return found;
      },
      groundAt: (at) => {
        const tiles = world.map(at.map ?? 0).tiles;
        return tiles?.contains(at.x, at.y)
          ? {
              land: tiles.landId(at.x, at.y),
              fixtures: tiles.staticsAt(at.x, at.y).map((fixed) => fixed.id),
            }
          : undefined;
      },
      surfacesAt: (at) => {
        const map = world.map(at.map);
        const top = (id: number, z: number): number =>
          z + (world.tileData?.itemCalcHeight(id) ?? 0);
        const found: number[] = [];
        if (map.tiles?.contains(at.x, at.y)) {
          if (map.tiles.landZ(at.x, at.y) === at.z) found.push(map.tiles.landId(at.x, at.y));
          for (const fixed of map.tiles.staticsAt(at.x, at.y))
            if (top(fixed.id, fixed.z) === at.z) found.push(fixed.id);
        }
        for (const item of world.items.at(map.id, at.x, at.y))
          if (item.place.kind === 'world' && top(item.itemId, item.place.z) === at.z)
            found.push(item.itemId);
        return found;
      },
      floorBelow: (at) => {
        const map = world.map(at.map);
        const data = world.tileData;
        if (!data || !map.tiles?.contains(at.x, at.y)) return undefined;
        let floor: number | undefined;
        for (const tile of [
          ...map.tiles.staticsAt(at.x, at.y),
          ...(world.houseStatics?.(map.id, at.x, at.y) ?? []),
        ]) {
          const flags = data.itemFlag(tile.id);
          if ((flags & 0x200) === 0 || (flags & 0x40) !== 0 || tile.z > at.z) continue;
          if (floor === undefined || tile.z > floor) floor = tile.z;
        }
        return floor;
      },
      stepFrom: (at, direction) => {
        const map = at.map ?? 0;
        const next = world.tryStep({ map, x: at.x, y: at.y, z: at.z ?? 0 }, direction & 7);
        return next && { map, x: next.x, y: next.y, z: next.z };
      },
      creatureThinks: (creature) => {
        const mobile = this.mobileOf(creature);
        if (mobile?.npc) this.think(mobile);
      },
      // A spec is checked as the panel's are, for its shape and bounds, and kept as checked. A kind or
      // group nobody has is left to the spawner to say it cannot make, as for the content's spawns.
      addSpawner: (spawner) =>
        world.addSpawner(
          spawner.spec === undefined ? spawner : { ...spawner, spec: scriptSpec(spawner.spec) },
        ),
      changeSpawner: (id, change) =>
        world.changeSpawner(
          id,
          change.spec === undefined ? change : { ...change, spec: scriptSpec(change.spec) },
        ),
      removeSpawner: (id) => {
        if (!world.deleteSpawner(id)) return false;
        deps.npcs.clearSpawner(id);
        return true;
      },
      houses: (map) =>
        [...world.houses.values()]
          .filter((h) => h.map === map)
          .map((h) => ({
            name: h.name,
            x: h.x,
            y: h.y,
            multi: h.multiId,
            owner: world.characters.get(h.owner)?.name,
          })),
      footprint: (multi, centre) => this.houses?.footprint(multi, centre),
      get buildingsKnown() {
        return world.multis !== undefined;
      },
      houseAt: (at) => {
        const house = this.houses?.houseAt(at.map ?? 0, at.x, at.y);
        return house ? { serial: house.serial, name: house.name, owner: house.owner } : undefined;
      },
      standableZ: (at) => world.standableZ(at.map ?? 0, at.x, at.y),
      lineOfSight: (from, to) =>
        (from.map ?? 0) === (to.map ?? 0) &&
        world.lineOfSight(
          from.map ?? 0,
          { x: from.x, y: from.y, z: from.z ?? world.surfaceZ(from.map ?? 0, from.x, from.y, 0) },
          { x: to.x, y: to.y, z: to.z ?? world.surfaceZ(to.map ?? 0, to.x, to.y, 0) },
        ),
      wallAt: (at) => world.wallAt(at.map ?? 0, at.x, at.y, at.z ?? 0),
      staticCount: (at) => world.staticCount(at.map ?? 0, at.x, at.y),
      eachStatic: (map, area, each) => world.eachStatic(map, area, each),
      canFit: (at, height) => world.canFit(at.map ?? 0, at.x, at.y, at.z ?? 0, height ?? 16),
      raiseHouse: (owner, multi, centre, name, options) => {
        const mobile =
          typeof owner === 'number'
            ? { serial: owner, map: centre.map ?? 0, z: centre.z ?? 0 }
            : this.mobileOf(owner);
        const house =
          mobile &&
          this.houses?.raise(
            mobile,
            multi,
            { map: centre.map ?? mobile.map, x: centre.x, y: centre.y, z: centre.z ?? mobile.z },
            name,
            options?.bare === true ? { bare: true } : {},
          );
        return house ? { serial: house.serial, name: house.name } : undefined;
      },
      allHouses: () => [...world.houses.values()].map(houseFacts),
      house: (serial) => {
        const house = world.houses.get(serial);
        return house && houseFacts(house);
      },
      housesOf: (owner) => [...world.housesOwnedBy(owner)].map(houseFacts),
      setHouse: (serial, change) => {
        world.changeHouse(serial, change);
      },
      charactersOf: (account) => [...(this.server?.accounts?.(account) ?? [])],
      duplicate: (thing, to) => {
        const item = itemOf(thing);
        if (!item) return undefined;
        let place: ItemPlace;
        if ('serial' in to) {
          const into = itemOf(to);
          if (!into) return undefined;
          place = {
            kind: 'container',
            parent: into.serial,
            x: 44 + Math.floor(Math.random() * 100),
            y: 65 + Math.floor(Math.random() * 60),
          };
        } else {
          const map = to.map ?? 0;
          place = {
            kind: 'world',
            map,
            x: to.x,
            y: to.y,
            z: to.z ?? world.surfaceZ(map, to.x, to.y, 0),
          };
        }
        const copy = world.items.create(item.itemId, place, item.amount, item.hue);
        if (item.data) world.items.setData(copy, structuredClone(item.data));
        announceItem(world, copy);
        return this.thing(copy);
      },
      banAccount: (account, banned, how) =>
        this.server?.banAccount?.(account, banned, how) ?? Promise.resolve(false),
      accountHistory: (account) => this.server?.accountHistory?.(account),
      noteAccount: (account, by, text) =>
        this.server?.noteAccount?.(account, by, text) ?? Promise.resolve(false),
      firewall: (entry, by, note) =>
        this.server?.firewall
          ? this.server.firewall(entry, by, note)
          : Promise.resolve('The firewall is not open to scripts here.'),
      shutdown: () => this.server?.shutdown?.() ?? false,
      accountCreated: (account) => this.server?.accountCreated?.(account),
      get shardName() {
        return engineOf.server?.name ?? 'UOJS';
      },
      accountGold: (account) => this.server?.accountGold?.(account),
      setAccountGold: (account, gold) => this.server?.setAccountGold?.(account, gold) ?? false,
      accountKind: (account) => this.server?.accountKind?.(account),
      setAccountKind: (account, kind) => this.server?.setAccountKind?.(account, kind) ?? false,
      accountLastSeen: (account) => this.server?.accountLastSeen?.(account),
      accountNames: () => [...(this.server?.accountNames?.() ?? [])],
      accountOfCharacter: (serial) => this.server?.accountOf?.(serial),
      setHouseFitting: (serial, thing, fitting) => {
        const house = world.houses.get(serial);
        const item = itemOf(thing);
        if (!house || !item) return;
        if (fitting) this.houses?.addFitting(house, item);
        else this.houses?.dropFitting(house, item.serial);
      },
      multiPieces: (multi) => {
        const def = world.multis?.get(multi);
        if (!def) return undefined;
        return {
          pieces: [...def.structure, ...def.fittings].map((part) => ({
            graphic: part.itemId,
            x: part.x,
            y: part.y,
            z: part.z,
          })),
          fittings: def.fittings.map((part) => ({
            graphic: part.itemId,
            x: part.x,
            y: part.y,
            z: part.z,
          })),
          minX: def.minX,
          minY: def.minY,
          maxX: def.maxX,
          maxY: def.maxY,
        };
      },
      tileInfo: (graphic) => {
        const flags = world.tileData?.itemFlag(graphic) ?? 0;
        return {
          height: world.tileData?.itemHeight(graphic) ?? 0,
          roof: (flags & 0x10000000) !== 0,
          wall: (flags & 0x10) !== 0,
          surface: (flags & 0x200) !== 0,
          impassable: (flags & 0x40) !== 0,
          // (Tile data laid over in part, as some tests do, may not name its graphics.)
          name: world.tileData?.itemName?.(graphic) ?? '',
        };
      },
      landInfo: (land) => ({
        name: world.tileData?.landName?.(land) ?? '',
        impassable: ((world.tileData?.landFlag(land) ?? 0) & 0x40) !== 0,
      }),
      houseDesign: (serial) => {
        const design = this.houses?.designOf(serial);
        return design
          ? {
              revision: design.revision,
              pieces: design.pieces.map((piece) => ({
                graphic: piece.id,
                x: piece.x,
                y: piece.y,
                z: piece.z,
              })),
            }
          : undefined;
      },
      setHouseDesign: (serial, design) => {
        const house = world.houses.get(serial);
        if (house)
          this.houses?.setDesign(
            house,
            design
              ? {
                  revision: design.revision,
                  pieces: design.pieces.map((piece) => ({
                    id: piece.graphic,
                    x: piece.x,
                    y: piece.y,
                    z: piece.z,
                  })),
                }
              : undefined,
          );
      },
      showHouseDesign: (to, serial, design, asked = true) => {
        const mobile = this.mobileOf(to);
        const house = world.houses.get(serial);
        const def = house && world.multis?.get(house.multiId);
        if (!mobile?.client || !house || !def) return;
        const pieces = design.pieces.map((piece) => ({
          id: piece.graphic,
          x: piece.x,
          y: piece.y,
          z: piece.z,
        }));
        mobile.client.send(
          houseDesign(
            serial,
            design.revision,
            pieces,
            { minX: def.minX, minY: def.minY, maxX: def.maxX, maxY: def.maxY + 1 },
            (id) => (world.tileData?.itemHeight(id) ?? 0) <= 0,
            asked,
          ),
        );
      },
      showHouseRevision: (to, serial, revision) =>
        this.mobileOf(to)?.client?.send(houseRevision(serial, revision)),
      showRaceWindow: (to, race) => {
        const mobile = this.mobileOf(to);
        const number = race === undefined ? 0xff : ['human', 'elf', 'gargoyle'].indexOf(race) + 1;
        mobile?.client?.send(raceChangeWindow(mobile.female, number));
      },
      setHouseDesigning: (who, serial, on) =>
        this.mobileOf(who)?.client?.send(houseCustomization(serial, on)),
      setWalkArea: (who, area) => {
        const mobile = this.mobileOf(who);
        if (mobile) mobile.walkArea = area;
      },
      hideFrom: (viewer, thing, hidden) => {
        const mobile = this.mobileOf(viewer);
        const item = itemOf(thing);
        if (!mobile?.client || !item) return;
        if (hidden) mobile.client.send(removeObject(item.serial));
        else if (item.place.kind === 'world') showGroundItem(world, mobile, item);
      },
      fittingsOf: (serial) =>
        (world.houses.get(serial)?.fittings ?? []).flatMap((one) => {
          const item = world.items.get(one);
          return item ? [this.thing(item)] : [];
        }),
      moveMulti: (serial, by) => {
        const house = world.houses.get(serial);
        return (
          house !== undefined &&
          this.houses !== undefined &&
          this.houses.move(
            house,
            {
              dx: by.dx,
              dy: by.dy,
              ...(by.turns !== undefined ? { turns: by.turns } : {}),
              ...(by.multi !== undefined ? { multiId: by.multi } : {}),
            },
            by.smooth,
          )
        );
      },
      setMultiHue: (serial, hue) => {
        const house = world.houses.get(serial);
        if (house) this.houses?.setHue(house, hue);
      },
      multiHue: (serial) => this.houses?.hueOf(serial) ?? 0,
      setGraphic: (thing, graphic) => {
        const item = itemOf(thing);
        if (!item) return;
        const kind = this.itemKind(item);
        world.items.setItemId(item, graphic & 0xffff);
        // A thing given a look its kind does not claim keeps its kind, in its data: a runebook drawn as a spellbook.
        if (kind && this.itemKind(item)?.key !== kind.key)
          world.items.setData(item, { ...item.data, kind: kind.key });
        announceItem(world, item);
      },
      razeHouse: (serial) => {
        const house = world.houses.get(serial);
        if (house) this.houses?.demolish(house);
      },
      save: async () => {
        world.creatureKeeper?.settle();
        await this.server?.save();
        return this.server?.saveStats.lastMs ?? 0;
      },
      load: () => ({
        players: [...world.mobiles.values()].filter((m) => m.client).length,
        creatures: deps.npcs.npcs.size,
        items: world.items.size,
        spawners: world.spawners.size,
        tickMs: deps.loop.stats.lastMs,
        worstTickMs: deps.loop.stats.maxMs,
        missedTicks: deps.loop.stats.overruns,
        saveMs: this.server?.saveStats.lastMs ?? 0,
        worstSaveMs: this.server?.saveStats.maxMs ?? 0,
        rowsSaved: this.server?.saveStats.rows ?? 0,
      }),
      ownSkillNames: () => [...this.ownSkills.values()].map(({ kind }) => kind.key),
      ownSkills: (of) => this.ownSkillsOf(of),
      useOwnSkill: (by, name) => this.useOwnSkill(by, name),
      newSpells: () => this.newSpells(),
    };
    // The travelling spells work on anything that is a rune: by its kind where a script says what a rune is, by its look otherwise.
    world.looksOnly = (item) => {
      const named = item.data?.kind;
      const kind = named !== undefined ? this.items.get(named)?.kind : undefined;
      return (
        kind !== undefined &&
        kind.script.graphic !== item.itemId &&
        !(kind.script.alsoGraphics ?? []).includes(item.itemId)
      );
    };
    world.isRune = (item) =>
      this.items.has('recall rune')
        ? this.itemKind(item)?.key === 'recall rune'
        : item.itemId === RUNE;
    world.forbidden = (what, by, about) => this.systems.forbidden(what, by, about);
    world.adjusted = (what, by, about, value) => this.systems.adjusted(what, by, about, value);
    // The client's virtue window: button 1 with whose in the switches asks for it; any other is a virtue chosen in one's own.
    world.virtueRequest = (by, serial, button, switches) =>
      this.systems.virtueRequest(
        by,
        world.mobiles.get(button === 1 ? (switches[0] ?? serial) : serial),
        button,
      );
    // A peek into what another carries: a player vendor's wares are there to be browsed (game/economy/player-vendors.ts); anyone else's is Snooping (game/skills/thievery.ts).
    world.snoop = (by, container) => {
      const vendors = world.services.get('player-vendors') as
        { browse?(by: Being, container: Thing): boolean } | undefined;
      if (
        this.run('system player-vendors, browse', () =>
          vendors?.browse?.(this.being(by), this.thing(container)),
        ) === true
      )
        return;
      (
        world.services.get('thievery') as { snoop?(by: Being, container: Thing): void } | undefined
      )?.snoop?.(this.being(by), this.thing(container));
    };
    // What is written in a book, and done at a bulletin board, is the "books" and "bulletin-boards" systems' to make something of.
    world.bookRequest = (by, request) => {
      const books = world.services.get('books') as
        { request?(by: Being, book: Thing, request: unknown): void } | undefined;
      const book = world.items.get(request.book);
      if (book)
        this.run('system books, request', () =>
          books?.request?.(this.being(by), this.thing(book), request),
        );
    };
    world.boardRequest = (by, request) => {
      const boards = world.services.get('bulletin-boards') as
        { request?(by: Being, board: Thing, request: unknown): void } | undefined;
      const board = world.items.get(request.board);
      if (board)
        this.run('system bulletin-boards, request', () =>
          boards?.request?.(this.being(by), this.thing(board), request),
        );
    };
    // What is asked from the client's own windows is a system's to answer: "help", "chat", "profiles", "pets" for a pet's new name, and "heritage" for the race window.
    world.clientRequest = (by, request) => {
      const [name, method] =
        request.kind === 'help'
          ? ['help', 'request']
          : request.kind === 'profile'
            ? ['profiles', 'request']
            : request.kind === 'rename'
              ? ['pets', 'renameRequest']
              : request.kind === 'heritage'
                ? ['heritage', 'reply']
                : ['chat', 'request'];
      const offered = world.services.get(name) as
        Record<string, ((by: Being, request: unknown) => void) | undefined> | undefined;
      const answer = offered?.[method];
      if (answer) this.run(`system ${name}, ${method}`, () => answer(this.being(by), request));
      else if (request.kind === 'help' || request.kind === 'chat-open')
        by.client?.send(
          systemMessage(
            request.kind === 'help'
              ? 'There is no help to be had on this shard.'
              : 'The chat system has been disabled.',
          ),
        );
    };
    world.nameParts = (who, viewer) =>
      this.nameParts(this.being(who), viewer ? this.being(viewer) : undefined);
    // The strength a scripted kind of armour or shield asks of its wearer.
    world.kindArmourStrength = (item) => this.itemKind(item)?.script.armourStrength;
    // A use of a skill has passed its roll for a gain, whether or not the skill could rise: the systems that mind are told.
    world.skillExercised = (mobile, skill) =>
      this.systems.skillExercised(mobile, SKILL_NAMES[skill] ?? '');
    // Part of a pile has been lifted and the rest left where it was.
    world.itemSplit = (mobile, taken, rest) => this.systems.split(mobile, taken, rest);
    // How long a player's character stays in the world after their connection closes: the "logout" system's to say.
    world.lingerFor = (mobile) => {
      const logout = world.services.get('logout') as
        { lingerSeconds?(who: Being): number } | undefined;
      return (
        this.run('system logout, lingerSeconds', () =>
          logout?.lingerSeconds?.(this.being(mobile)),
        ) ?? 0
      );
    };
    // Someone about to speak: the "ghosts" system's to know, for a ghost shows itself as it speaks.
    world.speaking = (mobile) => {
      const ghosts = world.services.get('ghosts') as { speaking?(who: Being): void } | undefined;
      if (ghosts?.speaking)
        this.run('system ghosts, speaking', () => ghosts.speaking?.(this.being(mobile)));
    };
    // Whether someone sees a player's ghost: the "ghosts" system's to say.
    world.ghostSeen = (viewer, ghost) => {
      const ghosts = world.services.get('ghosts') as
        { seen?(viewer: Being, ghost: Being): boolean } | undefined;
      if (!ghosts?.seen) return true;
      return (
        this.run('system ghosts, seen', () =>
          ghosts.seen?.(this.being(viewer), this.being(ghost)),
        ) !== false
      );
    };
    // How light the world is for someone: the "light-cycle" system's to say, from what the server would have it be with no system (full day, and their own sight).
    world.lightLevels = (mobile) => {
      const base = { global: 0, personal: basePersonalLight(mobile) };
      const light = world.services.get('light-cycle') as
        | {
            levels?(
              who: Being,
              base: { global: number; personal: number },
            ): { global: number; personal: number } | undefined;
          }
        | undefined;
      return (
        this.run('system light-cycle, levels', () => light?.levels?.(this.being(mobile), base)) ??
        base
      );
    };
    // The season someone sees: the "seasons" system's to say.
    world.seasonFor = (mobile) => {
      const seasons = world.services.get('seasons') as
        { seasonFor?(who: Being): string | undefined } | undefined;
      const said = this.run('system seasons, seasonFor', () =>
        seasons?.seasonFor?.(this.being(mobile)),
      );
      const number = SEASONS.findIndex((one) => one === said);
      return number < 0 ? undefined : number;
    };
    // A player is told of a change of it, or of what they can carry, within a few seconds, whatever changed: a setting, the hour, a system switched off.
    const showRules = (): void => {
      for (const mobile of world.players) {
        if (mobile.entering) continue;
        checkSeason(world, mobile);
        if (mobile.burdenShown && mobile.burdenShown.limit !== carryLimit(world, mobile))
          sendStatus(world, mobile);
      }
      deps.loop.after(RULES_CHECK_MS, showRules, 'seasons and carrying');
    };
    deps.loop.after(RULES_CHECK_MS, showRules, 'seasons and carrying');
    // How a character starts, and how soon one may be deleted.
    world.newCharacter = (made) => this.systems.newCharacter(made);
    world.deleteAfterDays = () => {
      const rules = world.services.get('character-rules') as
        { deleteAfterDays?(): number } | undefined;
      const days = this.run('system character-rules, deleteAfterDays', () =>
        rules?.deleteAfterDays?.(),
      );
      return typeof days === 'number' && days >= 0 ? days : undefined;
    };
    // Whose ears someone's words reach as they were said: the "spirit-speak" system's to say, for the dead.
    world.garbled = (speaker, hearers, text) => {
      const spirits = world.services.get('spirit-speak') as
        | {
            garble?(
              speaker: Being,
              hearers: Being[],
              text: string,
            ): { text: string; understands(listener: Being): boolean } | undefined;
          }
        | undefined;
      const found = this.run('system spirit-speak, garble', () =>
        spirits?.garble?.(
          this.being(speaker),
          hearers.map((one) => this.being(one)),
          text,
        ),
      );
      return found
        ? {
            text: found.text,
            understands: (listener) =>
              this.run('system spirit-speak, understands', () =>
                found.understands(this.being(listener)),
              ) !== false,
          }
        : undefined;
    };
    world.itemHandled = (mobile, item, how, from) => this.systems.handled(mobile, item, how, from);
    world.itemStored = (mobile, item, container) => this.systems.stored(mobile, item, container);
    // The gold a secure trade may offer from an account: what the "account-gold" system says, if there is one (Time of Legends).
    const currency = ():
      | {
          tradeBalance?(who: Being): number | undefined;
          tradeSettle?(
            one: Being,
            other: Being,
            oneGold: number,
            otherGold: number,
          ): false | (() => void);
        }
      | undefined => world.services.get('account-gold');
    world.trades.currency = {
      balance: (mobile) => currency()?.tradeBalance?.(this.being(mobile)),
      settle: (one, other, oneGold, otherGold) =>
        currency()?.tradeSettle?.(this.being(one), this.being(other), oneGold, otherGold) ?? false,
    };
    // What limits an account by its kind: what the "endless-accounts" system says, if there is one (Endless Journey's free accounts).
    const limits = ():
      | {
          characterSlots?(account: string): number | undefined;
          bankItems?(owner: Being): number | undefined;
        }
      | undefined => world.services.get('endless-accounts');
    world.accountLimits = {
      characters: (account) => limits()?.characterSlots?.(account),
      bankItems: (owner) => limits()?.bankItems?.(this.being(owner)),
    };
    // The pause before a trader's tick may change: what the "trade-window" system says, if there is one (Endless Journey).
    world.trades.pause = {
      seconds: (mobile) =>
        (
          world.services.get('trade-window') as { tickPause?(who: Being): number } | undefined
        )?.tickPause?.(this.being(mobile)) ?? 0,
      now: () => this.deps.loop.now() / 1000,
    };
    world.itemDropped = (mobile, item) => {
      const kind = this.itemKind(item);
      if (kind?.script.onDrop)
        this.run(`item ${kind.key}, onDrop`, () =>
          kind.script.onDrop?.(this.thing(item), this.being(mobile)),
        );
    };
    world.itemDecays = (item) => {
      const kind = this.itemKind(item);
      return (
        !kind?.script.onDecay ||
        this.run(`item ${kind.key}, onDecay`, () => kind.script.onDecay?.(this.thing(item))) !==
          false
      );
    };
    world.handleOf = (mobile) => this.being(mobile);
    // A player has come to be somewhere, however they came: the systems that mind are told (what sleeps near them is woken).
    world.placed = (mobile) => this.systems.placed(mobile);
    world.thingOf = (item) => this.thing(item);
    // From Age of Shadows on, what things say in their tooltips is the "tooltips" system's to say.
    const describer = (): Tooltips | undefined =>
      world.services.get('tooltips') as Tooltips | undefined;
    world.describe = {
      item: (item) => describer()?.item(this.thing(item)),
      mobile: (mobile) => describer()?.being(this.being(mobile)),
    };
    world.spells = () => this.engine.spells();
    // A player whose connection has closed, or who has left the world, has no window open any more.
    world.events.subscribe((event) => {
      if (event.type === 'player.disconnect' || event.type === 'player.leave')
        this.closeWindows(Number(event.data['serial']));
      // One who has left the world has left every region they stood in.
      if (event.type === 'player.leave') this.systems.left(Number(event.data['serial']));
    });
    world.onCrime.push((mobile) => this.systems.crime(mobile));
    world.onHarm.push((attacker, target) => this.systems.harm(attacker, target));
  }

  /**
   * Joins the scripts to the systems that cast spells and use skills, so that
   * scripted ones take their place among the server's own. Without this the
   * scripts for creatures, items and systems still run.
   */
  attach(to: { skills?: SkillUseSystem; houses?: HouseSystem; server?: ServerServices }): void {
    if (to.server) this.server = to.server;
    if (to.houses) this.houses = to.houses;
    if (to.skills) {
      to.skills.isScripted = (id) => this.skills.has(id);
      to.skills.scripted = (mobile, id) => {
        const entry = this.skills.get(id);
        if (!entry) return undefined;
        const { key, script } = entry.kind;
        // Using it may take its time (it may ask the player something): run() catches its failure then too.
        const answer = this.run(`skill ${key}`, () => script.use?.(this.being(mobile)));
        return (
          Math.max(
            0,
            typeof answer === 'number' && Number.isFinite(answer) ? answer : (script.delay ?? 10),
          ) * 1000
        );
      };
    }
  }

  /** Looks up what each spell's reagents are, by name, once the scripts have been read: a name nothing is known by is reported. */
  private applySpells(): void {
    const infos = new Map<number, SpellInfo>();
    for (const { kind, file, id } of this.spells.values()) {
      const reagents: number[] = [];
      for (const reagent of kind.script.reagents ?? []) {
        const graphic = typeof reagent === 'number' ? reagent : this.named(reagent)?.itemId;
        if (graphic === undefined)
          this.fail(
            file,
            new Error(
              `the spell "${kind.key}" asks for "${String(reagent)}", and there is no item called that`,
            ),
          );
        else reagents.push(graphic);
      }
      infos.set(id, { id, key: kind.key, name: kind.name, reagents, script: kind.script });
    }
    this.spellInfos = infos;
  }

  // ---- finding and keeping scripts -----------------------------------------

  /** Adds a kind that is part of the server itself: there whether or not a scripts folder is. */
  /** The kinds built in, as `builtin` was given them. */
  get builtins(): readonly AnyKind[] {
    return this.builtIn.map(({ kind }) => kind);
  }

  builtin(kind: AnyKind): void {
    this.builtIn.push({ kind, file: 'built in', game: true });
  }

  /**
   * Reads every script in a folder, or reads them all again. Returns how many
   * kinds there now are. A file that will not load is reported and left out;
   * the others are unaffected.
   */
  load(dir: string | null = this.dir): Promise<ScriptCounts> {
    const reading = this.read(dir);
    this.latestLoad = reading;
    return reading;
  }

  /**
   * One reading of the scripts. A reading begun while an earlier one is still reading files takes its place: the
   * earlier stops at once and answers with the later's counts, so the creatures are put back, and told of it, once.
   */
  private async read(dir: string | null): Promise<ScriptCounts> {
    this.dir = dir;
    const found: Registered<AnyKind>[] = [];
    let failed = 0;
    const gameDir = this.deps.gameDir?.() ?? null;
    this.gameDir = gameDir;
    if (gameDir && !existsSync(gameDir))
      this.deps.log.warn(
        `the game's scripts folder ${gameDir} does not exist; the game has no spells, skills or shops without it`,
      );
    if (dir && !existsSync(dir))
      this.deps.log.warn(
        `scripts folder ${dir} does not exist; only the game's own scripts are in use`,
      );
    // The game's own first, then the shard's, which may replace them.
    const files = [
      ...(gameDir && existsSync(gameDir)
        ? scriptFiles(gameDir).map((file) => ({
            file,
            name: `game/${relative(gameDir, file).replaceAll('\\', '/')}`,
            game: true,
          }))
        : []),
      ...(dir && existsSync(dir)
        ? scriptFiles(dir).map((file) => ({
            file,
            name: relative(dir, file).replaceAll('\\', '/'),
            game: false,
          }))
        : []),
    ];
    const generation = (this.generation = ++readings);
    setGameFolder(gameDir && existsSync(gameDir) ? pathToFileURL(gameDir).href : undefined);
    if (gameDir && existsSync(gameDir)) this.followMoves(gameDir);
    const off = new Set(this.offRefs());
    const mixedIn = new Set(this.mixedRefs());
    const era = this.deps.world.era;
    this.switchedOff = [];
    this.outOfEra = [];
    this.eraFacts.clear();
    // Mixed in from another era: read after everything else, so each takes the place of whatever has its name.
    const mixed: Registered<AnyKind>[] = [];
    for (const { file, name, game } of files) {
      try {
        // The number makes Node read the file again; without it a changed script would never be seen. A shard's own are
        // marked, so that the helpers beside them are read again with them (fresh-helpers.ts).
        const module = (await import(
          `${pathToFileURL(file).href}?v=${generation}${game ? '' : `&${OWN}`}`
        )) as Record<string, unknown>;
        if (generation !== this.generation) break;
        const kinds = exportedKinds(module);
        if (kinds.length === 0)
          throw new Error(
            'it exports nothing made with creature(), item(), system(), spell(), skill() or kernel()',
          );
        for (const kind of kinds) {
          // One that is switched off is as if it were not there: a shard's that stood in for one of the game's lets the game's back in.
          const ref = refOf(name, kind);
          const span = spanOf(kind);
          if (kind.made !== 'kernel' && off.has(ref))
            this.switchedOff.push({
              ref,
              made: kind.made,
              key: kind.key,
              file: name,
              game,
              ofEra: inEra(span, era),
            });
          else if (inEra(span, era)) {
            found.push({ kind, file: name, ...(game ? { game } : {}) });
            this.eraFacts.set(ref, { ...span, mixed: false });
          } else if (mixedIn.has(ref)) {
            mixed.push({ kind, file: name, ...(game ? { game } : {}), mixed: true });
            this.eraFacts.set(ref, { ...span, mixed: true });
          } else
            this.outOfEra.push({
              ref,
              made: kind.made,
              key: kind.key,
              file: name,
              game,
              ...span,
              eras: spanInWords(span),
            });
        }
      } catch (error) {
        if (generation !== this.generation) break;
        failed++;
        this.fail(name, error);
      }
    }
    // A later reading has begun since: it does all that follows, once.
    if (generation !== this.generation && this.latestLoad) return this.latestLoad;
    found.push(...mixed);
    this.loaded = found;
    this.offered.clear();
    this.register();
    // What spells, skills, creatures and items offer is said in their scripts; a system says its own as it starts.
    for (const { kind } of [
      ...this.spells.values(),
      ...this.skills.values(),
      ...this.ownSkills.values(),
      ...this.creatures.values(),
      ...this.items.values(),
    ]) {
      if (kind.script.settings)
        this.offered.set(`${kind.made}:${kind.key.toLowerCase()}`, kind.script.settings);
    }
    this.installKernels();
    this.apply();
    this.applySpells();
    // What describes things may have changed: every tooltip is worked out afresh when next asked.
    forgetLists(this.deps.world);
    // The creatures that were saved come back now their kinds are known, before the systems start and look for them.
    const restored = this.restoreCreatures();
    // Systems are taken down and set up afresh, so nothing from an older reading of their files is left running:
    // nor what was set to run later through a being's handle.
    // A creature in the world from before this reading that loses a timer so is told again that it was put back
    // (`onRestore`), once, to set it afresh. One that lost none lost nothing: one just put back from the save is told
    // once, as it comes back, and its timers are not set twice.
    const live = new Set<Mobile>();
    for (const [timer, mobile] of this.beingTimers) {
      this.deps.loop.cancel(timer);
      if (this.deps.npcs.npcs.has(mobile)) live.add(mobile);
    }
    this.beingTimers.clear();
    // Creatures' bodies from the save go when their time is up, as they would have without the restart.
    for (const item of this.deps.world.items.all())
      if (item.data?.decaysAt !== undefined) this.carcassDecays(item);
    this.systems.reset();
    for (const { kind, file } of this.systemKinds) this.systems.start(kind, file);
    for (const mobile of restored) this.restored(mobile);
    for (const mobile of live) this.restored(mobile, false);
    const counts: ScriptCounts = {
      creatures: this.creatures.size,
      items: this.items.size,
      systems: this.systemKinds.length,
      spells: this.spells.size,
      skills: this.skills.size + this.ownSkills.size,
      failed,
    };
    this.deps.log.info(
      `scripts: ${counts.creatures} creature kinds, ${counts.items} item kinds, ${counts.systems} ${counts.systems === 1 ? 'system' : 'systems'}, ${counts.spells} ${counts.spells === 1 ? 'spell' : 'spells'} and ${counts.skills} ${counts.skills === 1 ? 'skill' : 'skills'}${files.length > 0 ? ` (${files.filter((f) => f.game).length} files of the game's own, ${files.filter((f) => !f.game).length} of the shard's)` : ''}${failed ? `, ${failed} files failed` : ''}`,
    );
    this.deps.world.events.emit('scripts.loaded', { ...counts, files: files.length });
    return counts;
  }

  private register(): void {
    const creatures = new Map<string, Registered<CreatureKind>>();
    const items = new Map<string, Registered<ItemKind>>();
    const plainKinds: ItemKind[] = [];
    const everyOne = new Map<number, ItemKind>();
    // A shard's own script for a kind replaces the server's.
    const systems = new Map<string, Registered<SystemKind>>();
    const spells = new Map<string, Registered<SpellKind> & { id: number; replaced?: string }>();
    const skills = new Map<number, Registered<SkillKind>>();
    const ownSkills = new Map<string, Registered<SkillKind>>();
    // A spell in no book is numbered once all are read, by name (below): until then each has a number of its own below zero.
    let fresh = -1;
    // Where each system's name was first read: the game's, the shard's or mixed in. One that takes the place of another takes its place in the order.
    const systemGroups = new Map<string, number>();
    const kernels = new Map<string, Registered<KernelKind>>();
    // What is built in is for its eras like any script; outside them it is simply not there.
    for (const entry of [
      ...this.builtIn.filter(({ kind }) => inEra(spanOf(kind), this.deps.world.era)),
      ...this.loaded,
    ]) {
      const { kind, file } = entry;
      if (kind.made === 'kernel') {
        const earlier = kernels.get(kind.key);
        if (earlier && clashes(earlier, entry))
          this.fail(
            file,
            new Error(
              `the kernel script "${kind.key}" is already described in ${earlier.file}; this one is used`,
            ),
          );
        kernels.set(kind.key, { ...entry, kind });
      } else if (kind.made === 'spell') {
        const earlier = spells.get(kind.key);
        if (earlier && clashes(earlier, entry))
          this.fail(
            file,
            new Error(
              `the spell "${kind.key}" is already described in ${earlier.file}; this one is used`,
            ),
          );
        // A spell may take the place of one of the book's by naming it, or by saying the same place in the book.
        const replaces = kind.script.replaces?.trim().toLowerCase();
        const named =
          replaces === undefined
            ? undefined
            : (spells.get(replaces) ??
              [...spells.values()].find((other) => other.replaced === replaces));
        if (replaces !== undefined && !named) {
          this.fail(
            file,
            new Error(
              `the spell "${kind.key}" would replace "${kind.script.replaces ?? ''}", and the book has no spell of that name`,
            ),
          );
          continue;
        }
        const id = kind.script.book ?? named?.id ?? earlier?.id ?? fresh--;
        for (const other of [...spells.values()]) {
          if (other.id !== id || other.kind.key === kind.key) continue;
          if (clashes(other, entry))
            this.fail(
              file,
              new Error(
                `the spell "${kind.key}" takes the place of ${other.replaced ?? other.kind.key}, which "${other.kind.key}" in ${other.file} already has; this one is used`,
              ),
            );
          spells.delete(other.kind.key);
        }
        spells.set(kind.key, {
          ...entry,
          kind,
          id,
          ...(replaces !== undefined ? { replaced: replaces } : {}),
        });
      } else if (kind.made === 'skill') {
        const id = SKILL_NAMES.findIndex((name) => name.toLowerCase() === kind.key.toLowerCase());
        if (id < 0) {
          // Not one of the client's: a skill of the shard's own.
          const earlier = ownSkills.get(kind.key.toLowerCase());
          if (earlier && clashes(earlier, entry))
            this.fail(
              file,
              new Error(
                `the skill "${kind.key}" is already described in ${earlier.file}; this one is used`,
              ),
            );
          ownSkills.set(kind.key.toLowerCase(), { ...entry, kind });
          continue;
        }
        if (!kind.script.use) {
          this.fail(
            file,
            new Error(
              `the skill "${kind.key}" is one of the client's, so its script needs a use() that says what using it does`,
            ),
          );
          continue;
        }
        const earlier = skills.get(id);
        if (earlier && clashes(earlier, entry))
          this.fail(
            file,
            new Error(
              `the skill "${kind.key}" is already described in ${earlier.file}; this one is used`,
            ),
          );
        skills.set(id, { ...entry, kind });
      } else if (kind.made === 'system') {
        const earlier = systems.get(kind.key);
        if (earlier && clashes(earlier, entry))
          this.fail(
            file,
            new Error(
              `the system "${kind.key}" is already described in ${earlier.file}; this one is used`,
            ),
          );
        systems.set(kind.key, { ...entry, kind });
        if (!systemGroups.has(kind.key))
          systemGroups.set(kind.key, entry.mixed ? 2 : entry.game ? 0 : 1);
      } else if (kind.made === 'creature') {
        const earlier = creatures.get(kind.key);
        if (earlier && clashes(earlier, entry))
          this.fail(
            file,
            new Error(
              `the creature "${kind.key}" is already described in ${earlier.file}; this one is used`,
            ),
          );
        creatures.set(kind.key, { ...entry, kind });
      } else {
        const earlier = items.get(kind.key);
        // Its numbers are its graphics' even where its name gives way (plainNumbers).
        if (kind.script.plain) plainKinds.push(kind);
        // A plain item's name gives way to a kind described by hand, whichever is read first.
        if (earlier && kind.script.plain && !earlier.kind.script.plain) continue;
        if (
          earlier &&
          !(earlier.kind.script.plain && !kind.script.plain) &&
          clashes(earlier, entry)
        )
          this.fail(
            file,
            new Error(
              `the item "${kind.key}" is already described in ${earlier.file}; this one is used`,
            ),
          );
        items.set(kind.key, { ...entry, kind });
      }
    }
    // Everything is kept, and gone through, by name: which file a kind is in, and where that file is, changes nothing.
    const sorted = <K, V>(map: Map<K, V>, by: (a: K, b: K) => number): Map<K, V> =>
      new Map([...map].sort(([a], [b]) => by(a, b)));
    const sortedItems = sorted(items, byName);
    for (const { kind } of sortedItems.values()) {
      if (kind.script.everyOne)
        for (const graphic of [kind.script.graphic, ...(kind.script.alsoGraphics ?? [])])
          everyOne.set(graphic, kind);
    }
    // The spells in no book are numbered from NEW_SPELLS_FROM by name.
    let next = NEW_SPELLS_FROM;
    const sortedSpells = sorted(spells, byName);
    for (const spell of sortedSpells.values()) if (spell.id < 0) spell.id = next++;
    const { order, circular } = startOrder(
      [...systems.values()].map(({ kind }) => ({
        key: kind.key,
        group: systemGroups.get(kind.key) ?? 0,
        ...(kind.before ? { before: kind.before } : {}),
        ...(kind.after ? { after: kind.after } : {}),
      })),
    );
    if (circular.length > 0)
      this.fail(
        systems.get(circular[0]!)?.file ?? 'built in',
        new Error(
          `the systems ${circular.join(', ')} each say they go before or after another of them; they are set up by name`,
        ),
      );
    this.creatures = sorted(creatures, byName);
    this.naturals = new WeakMap();
    this.items = sortedItems;
    this.plainKinds = plainKinds.sort((a, b) => byName(a.key, b.key));
    this.wearersByGraphic = undefined;
    this.everyOne = everyOne;
    this.spells = sortedSpells;
    this.kernels = sorted(kernels, byName);
    this.skills = sorted(skills, (a, b) => a - b);
    this.ownSkills = sorted(ownSkills, byName);
    this.systemKinds = order.map((key) => systems.get(key)!);
  }

  /**
   * Sets up the game's engines that are scripts: each once, the first time
   * the scripts are read, since an engine holds the game's state and cannot
   * be put down and picked up again while the game runs. One that has changed
   * since is left as it was, and that is said in the log.
   */
  private installKernels(): void {
    const { world, loop, npcs, combat, afflictions, log } = this.deps;
    for (const { kind, file } of this.kernels.values()) {
      const already = this.installed.get(kind.key);
      if (already !== undefined) {
        if (already !== file)
          log.warn(
            `the kernel script "${kind.key}" is now described in ${file}, but the one from ${already} is in use until the server is restarted`,
          );
        continue;
      }
      this.installed.set(kind.key, file);
      this.run(`kernel ${kind.key}, starting`, () =>
        kind.install({ world, loop, npcs, combat, afflictions, log }),
      );
    }
  }

  /**
   * What the data files say of things by their graphic, with each kind that
   * is another thing in a different look (`sameAs`) given what is said of
   * that thing: an arcane robe is a robe, arcane gloves are leather gloves.
   */
  /**
   * The plain items' numbers (the catalogue, game/items/catalogue) laid over
   * what is built in, by graphic: every weapon's and every piece of armour's,
   * however a thing of its graphic was made. A weapon only in a thing marked
   * as one (the smithy hammer) takes a graphic only no weapon has already.
   */
  /** Who may wear a graphic, as the catalogue of plain items says: nothing for one it says nothing of. */
  wearersOf(
    graphic: number,
  ): { race: 'elf' | 'gargoyle' | undefined; gargoyles: boolean | undefined } | undefined {
    if (!this.wearersByGraphic) {
      const found = new Map<
        number,
        { race: 'elf' | 'gargoyle' | undefined; gargoyles: boolean | undefined }
      >();
      for (const { script } of this.plainKinds) {
        if (script.race === undefined && script.gargoyles === undefined) continue;
        for (const one of [script.graphic, ...(script.alsoGraphics ?? [])])
          found.set(one, { race: script.race, gargoyles: script.gargoyles });
      }
      this.wearersByGraphic = found;
    }
    return this.wearersByGraphic.get(graphic);
  }

  private plainNumbers(base: Content): Content {
    const armor = new Map(base.armor),
      resists = new Map(base.resists),
      materials = new Map(base.materials),
      meditation = new Map(base.meditation),
      weapons = new Map(base.weapons);
    const plain = [...this.plainKinds].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const marked: [number, WeaponDefinition][] = [];
    for (const kind of plain) {
      const s = kind.script;
      const graphics = [s.graphic, ...(s.alsoGraphics ?? [])];
      const weapon = s.weapon ? weaponFrom(s.weapon, this.deps.world.era) : undefined;
      for (const graphic of graphics) {
        if (weapon?.onlyMarked) marked.push([graphic, weapon]);
        else if (weapon) weapons.set(graphic, weapon);
        if (s.armour !== undefined) {
          armor.set(graphic, s.armour);
          if (s.meditation !== undefined && s.meditation < 1) meditation.set(graphic, s.meditation);
          else meditation.delete(graphic);
          if (s.material) materials.set(graphic, s.material);
          else materials.delete(graphic);
        }
        if (s.resists) resists.set(graphic, { ...s.resists });
        else if (s.armour !== undefined) resists.delete(graphic);
      }
    }
    for (const [graphic, weapon] of marked) if (!weapons.has(graphic)) weapons.set(graphic, weapon);
    return { ...base, armor, resists, materials, meditation, weapons };
  }

  private lookAlikes(
    base: Content,
  ): Pick<Content, 'armor' | 'resists' | 'materials' | 'meditation' | 'weapons'> {
    const armor = new Map(base.armor),
      resists = new Map(base.resists),
      materials = new Map(base.materials),
      meditation = new Map(base.meditation),
      weapons = new Map(base.weapons);
    const copy = <T>(map: Map<number, T>, from: number, to: number): void => {
      const value = map.get(from);
      if (value === undefined) map.delete(to);
      else map.set(to, value);
    };
    for (const { kind } of this.items.values()) {
      const like = kind.script.sameAs;
      if (like === undefined || !kind.script.everyOne) continue;
      for (const graphic of [kind.script.graphic, ...(kind.script.alsoGraphics ?? [])]) {
        copy(armor, like, graphic);
        copy(resists, like, graphic);
        copy(materials, like, graphic);
        copy(meditation, like, graphic);
        copy(weapons, like, graphic);
      }
    }
    return { armor, resists, materials, meditation, weapons };
  }

  /**
   * Lays the scripted creatures over the ones from the data files. Call again
   * whenever the data is read again; creatures already in the world take up
   * their kind's new numbers and behaviour at once.
   */
  apply(): void {
    const { world } = this.deps;
    if (world.content !== this.applied) this.base = world.content;
    // The plain items' numbers are a part of what is there before anything is laid over it.
    const base = this.plainNumbers(this.base ?? world.content);
    const merged: Record<string, CreatureDefinition> = {};
    // A creature of a later expansion than the world's is not made: one its extracted entry says is, and one whose script is for other eras.
    const later = new Set(
      this.outOfEra.filter((script) => script.made === 'creature').map((script) => script.key),
    );
    for (const [key, definition] of Object.entries(base.creatures))
      if (!later.has(key) && (!definition.since || atLeast(this.deps.world.era, definition.since)))
        merged[key] = definition;
    for (const { kind, file } of this.creatures.values()) {
      const definition = this.definitionOf(kind, base.creatures);
      if (!definition) {
        this.fail(
          file,
          new Error(
            `the creature "${kind.key}" needs bodies, hits and damage, or a basedOn that exists`,
          ),
        );
        continue;
      }
      // Every creature's numbers are settings, without its script asking: what staff have changed is laid over what the script says.
      const script = `creature:${kind.key.toLowerCase()}`;
      const offered = { ...creatureSettings(definition), ...kind.script.settings };
      this.offered.set(script, offered);
      merged[kind.key] = withCreatureSettings(definition, offered, this.settingValues(script));
    }
    this.applied = world.content = { ...base, creatures: merged, ...this.lookAlikes(base) };
    for (const mobile of this.deps.npcs.npcs) {
      const fresh = mobile.npc && merged[mobile.npc.kind];
      if (mobile.npc && fresh) mobile.npc.definition = fresh;
    }
  }

  private definitionOf(
    kind: CreatureKind,
    known: Readonly<Record<string, CreatureDefinition>>,
  ): CreatureDefinition | undefined {
    const s = kind.script;
    const base = known[s.basedOn?.toLowerCase().replaceAll(' ', '') ?? kind.key];
    if (s.basedOn && !base) return undefined;
    const bodies = s.bodies ?? base?.bodies;
    const hits = s.hits ?? base?.hits;
    const damage = s.damage ?? base?.damage;
    if (!bodies?.length || !hits || !damage) return undefined;
    const aggroRange = s.aggroRange ?? base?.aggroRange ?? 0;
    const optional = <T>(key: string, value: T | undefined): Record<string, T> =>
      value === undefined ? {} : { [key]: value };
    return {
      ...base,
      name: s.name ?? base?.name ?? kind.key,
      bodies,
      hits,
      damage,
      stepMs:
        s.stepSeconds !== undefined ? Math.round(s.stepSeconds * 1000) : (base?.stepMs ?? 400),
      ...(s.chaseSeconds !== undefined ? { chaseMs: chasePaceOf(s.chaseSeconds) } : {}),
      swingMs:
        s.swingSeconds !== undefined ? Math.round(s.swingSeconds * 1000) : (base?.swingMs ?? 2000),
      wrestling: s.wrestling ?? base?.wrestling ?? 50,
      aggroRange,
      // Named red if it goes for players, grey if it only fights back, and yellow if it cannot be harmed at all.
      // Or as its script says it is named, for one of good standing that may be hurt, or one always reckoned a murderer.
      notoriety:
        (s.invulnerable ?? base?.invulnerable)
          ? 7
          : s.notoriety
            ? { innocent: 1, attackable: 3, murderer: 6 }[s.notoriety]
            : // One that goes only for the evil is no murderer to everyone else.
              aggroRange > 0 && (s.goesFor ?? base?.goesFor) !== 'evil'
              ? 6
              : base && base.notoriety !== 6
                ? base.notoriety
                : 3,
      ...optional('invulnerable', s.invulnerable ?? base?.invulnerable),
      ...optional('banker', s.banker ?? base?.banker),
      ...optional('taming', s.taming ?? base?.taming),
      ...optional('petSlots', s.petSlots ?? base?.petSlots),
      ...optional('healer', s.healer ?? base?.healer),
      ...optional('givenNames', s.givenNames ?? base?.givenNames),
      ...optional('wears', s.wears ?? base?.wears),
      ...optional(
        'vendor',
        s.sells
          ? {
              sells: s.sells,
              ...(s.alsoBuys ? { alsoBuys: s.alsoBuys } : {}),
              ...(s.alsoBuysGraphics ? { alsoBuysGraphics: s.alsoBuysGraphics } : {}),
            }
          : base?.vendor,
      ),
      ...optional('hue', s.hue ?? base?.hue),
      ...optional('tactics', s.tactics ?? base?.tactics),
      ...optional('anatomy', s.anatomy ?? base?.anatomy),
      ...optional('str', s.str ?? base?.str),
      ...optional('dex', s.dex ?? base?.dex),
      ...optional('int', s.int ?? base?.int),
      ...optional('skills', s.skills ? this.skillsByNumber(kind.key, s.skills) : base?.skills),
      ...optional('poisonImmune', s.poisonImmune ?? base?.poisonImmune),
      ...optional('flees', s.flees ?? base?.flees),
      ...optional('fleesByChance', s.fleesByChance ?? base?.fleesByChance),
      ...optional('bleedImmune', s.bleedImmune ?? base?.bleedImmune),
      ...optional('rummages', s.rummages ?? base?.rummages),
      ...optional('subdueBeforeTame', s.subdueBeforeTame ?? base?.subdueBeforeTame),
      ...optional(
        'statLossAfterTame',
        s.statLossAfterTame ?? s.subdueBeforeTame ?? base?.statLossAfterTame,
      ),
      ...optional('ranged', s.ranged ?? base?.ranged),
      ...optional('carves', s.carves ?? base?.carves),
      ...optional('sound', s.sound ?? base?.sound),
      ...optional('sounds', s.sounds ?? base?.sounds),
      ...optional('eats', s.eats ?? base?.eats),
      ...optional('goesFor', s.goesFor ?? base?.goesFor),
      ...optional('initialInnocent', s.initialInnocent ?? base?.initialInnocent),
      ...optional('swims', s.swims ?? base?.swims),
      ...optional('waterOnly', s.waterOnly ?? base?.waterOnly),
      ...optional('pack', s.pack ?? base?.pack),
      ...optional('dispels', s.dispels ?? base?.dispels),
      ...optional(
        'ignoresYoungProtection',
        s.ignoresYoungProtection ?? base?.ignoresYoungProtection,
      ),
      ...optional('resists', s.resists ? this.resistRanges(kind.key, s.resists) : base?.resists),
      ...optional('damageTypes', s.damageTypes ?? base?.damageTypes),
      ...optional('armor', s.armor ?? base?.armor),
      ...optional('gold', s.gold ?? base?.gold),
      ...optional('fame', s.fame ?? base?.fame),
      ...optional('karma', s.karma ?? base?.karma),
      ...optional('treasureLevel', s.treasureLevel ?? base?.treasureLevel),
      ...optional('hideKind', s.hideKind ?? base?.hideKind),
      ...optional('ridable', s.ridable ?? base?.ridable),
      ...optional('packAnimal', s.packAnimal ?? base?.packAnimal),
    };
  }

  /** A creature's resistances as its script says them, each as a range. One that is no percentage is reported and left out. */
  private resistRanges(
    key: string,
    said: NonNullable<CreatureKind['script']['resists']>,
  ): NonNullable<CreatureDefinition['resists']> {
    const ranges: Record<string, readonly [number, number]> = {};
    for (const [kind, value] of Object.entries(said)) {
      const [low, high] = typeof value === 'number' ? [value, value] : (value ?? [0, 0]);
      if (!RESIST_KINDS.includes(kind as never))
        this.fail(
          `creature ${key}`,
          new Error(`"${kind}" is not a kind of harm: use physical, fire, cold, poison or energy`),
        );
      else if (!(low >= -100 && high <= 100 && low <= high))
        this.fail(
          `creature ${key}`,
          new Error(`its ${kind} resistance is not a percentage, or not from least to most`),
        );
      else ranges[kind] = [low, high];
    }
    return ranges;
  }

  /** A creature's skills as its script names them, by the server's numbers for them. A name that is no skill's is reported and left out. */
  private skillsByNumber(
    key: string,
    named: Readonly<Record<string, number>>,
  ): Record<number, number> {
    const skills: Record<number, number> = {};
    for (const [name, points] of Object.entries(named)) {
      const id = SKILL_NAMES.findIndex((known) => known.toLowerCase() === name.toLowerCase());
      if (id < 0) this.fail(`creature ${key}`, new Error(`there is no skill called "${name}"`));
      else skills[id] = points;
    }
    return skills;
  }

  /** What there is, for the panel and the API. */
  summary(): {
    folder: string | null;
    gameFolder: string | null;
    era: { key: EraKey; name: string };
    kernels: unknown[];
    systems: unknown[];
    off: unknown[];
    outOfEra: unknown[];
    spells: unknown[];
    skills: unknown[];
    creatures: unknown[];
    items: unknown[];
    errors: ScriptError[];
  } {
    return {
      folder: this.dir,
      gameFolder: this.gameDir,
      era: { key: this.deps.world.era, name: eraOf(this.deps.world.era).name },
      kernels: [
        ...[...this.kernels.values()].map(({ kind, file }) => ({
          key: kind.key,
          file: this.installed.get(kind.key) ?? file,
        })),
        // The engines the server itself reads by name as it starts: the shard's own of a name is used in place of the game's.
        ...[
          ...new Map([...this.enginesIn(this.gameDir, 'game/'), ...this.enginesIn(this.dir, '')]),
        ].map(([key, file]) => ({ key, file })),
      ],
      systems: (this.systems.summary() as { key: string; file: string }[]).map((running) => ({
        ...running,
        about: this.systemKinds.find(({ kind }) => kind.key === running.key)?.kind.about ?? null,
        ...this.managed('system', running.key, running.file),
      })),
      // Whether each is of the era is the runtime's own, for an import: not shown.
      off: this.switchedOff.map(({ ofEra: _ofEra, ...shown }) => shown),
      outOfEra: this.outOfEra,
      spells: [...this.spells.values()]
        .sort((x, y) => x.id - y.id)
        .map(({ kind, file, id, replaced }) => ({
          key: kind.key,
          name: kind.name,
          file,
          id,
          circle: kind.script.circle,
          words: kind.script.words,
          target: kind.script.target ?? 'self',
          // In the client's spellbook, at this place; or in no book, and learnt.
          book: id < NEW_SPELLS_FROM ? id : null,
          replaces: replaced ?? null,
          reagents: (kind.script.reagents ?? []).map(String),
          ...this.managed('spell', kind.key, file),
        })),
      skills: [
        ...[...this.skills.entries()].map(([id, { kind, file }]) => ({
          key: SKILL_NAMES[id] ?? kind.key,
          file,
          id,
          delay: kind.script.delay ?? 10,
          own: false,
          usable: true,
          ...this.managed('skill', kind.key, file),
        })),
        ...[...this.ownSkills.values()].map(({ kind, file }) => ({
          key: kind.key,
          file,
          id: null,
          delay: kind.script.delay ?? 10,
          own: true,
          usable: kind.script.use !== undefined,
          ...this.managed('skill', kind.key, file),
        })),
      ],
      creatures: [...this.creatures.values()].map(({ kind, file }) => ({
        key: kind.key,
        name: this.deps.world.content.creatures[kind.key]?.name ?? kind.key,
        file,
        basedOn: kind.script.basedOn ?? null,
        abilities: (kind.script.abilities ?? []).map((ability) => ability.name),
        hooks: CREATURE_HOOKS.filter((hook) => kind.script[hook] !== undefined),
        loot: (kind.script.loot ?? []).length,
        // What it is by nature, beyond what it does at particular moments: said in words, for the list of scripts.
        traits: [
          (kind.script.aggroRange ?? 0) > 0 ? 'goes for people on sight' : undefined,
          kind.script.ranged ? 'fights from a distance' : undefined,
          kind.script.flees !== undefined ? 'runs when badly hurt' : undefined,
          kind.script.pack ? `hunts with its pack (${kind.script.pack})` : undefined,
          kind.script.dispels ? 'sends back what is summoned against it' : undefined,
          kind.script.poisonImmune !== undefined ? 'proof against poison' : undefined,
          kind.script.bleedImmune ? 'does not bleed' : undefined,
          kind.script.rummages ? 'rummages through corpses' : undefined,
          kind.script.ignoresYoungProtection
            ? "attacks young players from Mondain's Legacy on"
            : undefined,
          kind.script.subdueBeforeTame ? 'must be beaten into submission to be tamed' : undefined,
          kind.script.taming !== undefined ? `can be tamed (${kind.script.taming})` : undefined,
          kind.script.carves ? 'can be carved' : undefined,
        ].filter((trait): trait is string => trait !== undefined),
        ...this.managedBriefly('creature', kind.key, file),
      })),
      items: [...this.items.values()].map(({ kind, file }) => ({
        key: kind.key,
        name: kind.script.name ?? kind.key,
        file,
        graphic: kind.script.graphic,
        weapon: kind.script.weapon !== undefined && kind.script.weapon !== false,
        armour: kind.script.armour ?? null,
        everyOne: kind.script.everyOne === true,
        plain: kind.script.plain === true,
        hooks: ITEM_HOOKS.filter((hook) => kind.script[hook] !== undefined),
        ...this.managed('item', kind.key, file),
      })),
      errors: [...this.errors].reverse(),
    };
  }

  // ---- settings, and switching scripts off ---------------------------------

  /** What the panel needs to manage a script: how to name it when switching it, what it offers, and what each setting is now. */
  private managed(
    made: string,
    key: string,
    file: string,
  ): {
    ref: string;
    script: string;
    settings: unknown[];
    since?: EraKey;
    until?: EraKey;
    eras?: string;
    mixed?: true;
  } {
    const script = `${made}:${key.toLowerCase()}`;
    const kept = this.keptSettings(script);
    const values = this.settingValues(script);
    return {
      ...this.eraOfScript(`${file}#${made}:${key}`),
      ref: `${file}#${made}:${key}`,
      script,
      settings: Object.entries(this.offered.get(script) ?? {}).map(([name, spec]) => ({
        key: name,
        ...spec,
        default: this.defaultOf(spec),
        value: values[name],
        changed: name in kept,
      })),
    };
  }

  /**
   * The same for a creature, of which there are hundreds, each with a score of
   * settings: how many it has and how many are changed, and not the settings
   * themselves, which are asked for one creature at a time (settingsFor).
   */
  private managedBriefly(
    made: string,
    key: string,
    file: string,
  ): {
    ref: string;
    script: string;
    settings: unknown[];
    settingCount: number;
    changedCount: number;
  } {
    const script = `${made}:${key.toLowerCase()}`;
    const offered = this.offered.get(script) ?? {};
    return {
      ...this.eraOfScript(`${file}#${made}:${key}`),
      ref: `${file}#${made}:${key}`,
      script,
      settings: [],
      settingCount: Object.keys(offered).length,
      changedCount: Object.keys(this.keptSettings(script)).filter((name) => name in offered).length,
    };
  }

  /** The eras a script in use says it is for, and whether it is mixed in from another, for the list of scripts. */
  private eraOfScript(ref: string): {
    since?: EraKey;
    until?: EraKey;
    eras?: string;
    mixed?: true;
  } {
    const facts = this.eraFacts.get(ref);
    const span = {
      ...(facts?.since ? { since: facts.since } : {}),
      ...(facts?.until ? { until: facts.until } : {}),
    };
    return {
      ...span,
      ...(span.since || span.until ? { eras: spanInWords(span) } : {}),
      ...(facts?.mixed ? { mixed: true as const } : {}),
    };
  }

  /** The settings of one script, each with what it is now: undefined if nothing by that name offers any. */
  settingsFor(script: string): { script: string; settings: unknown[] } | undefined {
    const [made, ...rest] = script.split(':');
    const key = rest.join(':');
    if (!made || !this.offered.has(`${made}:${key.toLowerCase()}`)) return undefined;
    const { settings } = this.managed(made, key, '');
    return { script: `${made}:${key.toLowerCase()}`, settings };
  }

  /** What has been changed from the defaults for a script, as it is saved. */
  private keptSettings(script: string): Record<string, unknown> {
    return (
      (this.deps.world.scriptData.get(SETTINGS_STORE)?.get(script) as
        Record<string, unknown> | undefined) ?? {}
    );
  }

  /** A script says what settings it offers; what it is given back reads each one afresh every time. */
  offerSettings<S extends SettingSpecs>(made: string, key: string, specs: S): SettingValues<S> {
    const script = `${made}:${key.toLowerCase()}`;
    for (const [name, spec] of Object.entries(specs)) {
      if (settingProblem(spec, spec.default) !== undefined)
        throw new Error(
          `the setting "${name}" has a default that it would not itself accept: ${settingProblem(spec, spec.default) ?? ''}`,
        );
      for (const [era, value] of Object.entries(spec.byEra ?? {})) {
        if (!isEraKey(era))
          throw new Error(`the setting "${name}" has a default for "${era}", which is not an era`);
        if (settingProblem(spec, value) !== undefined)
          throw new Error(
            `the setting "${name}" has a default for ${eraOf(era).name} that it would not itself accept: ${settingProblem(spec, value) ?? ''}`,
          );
      }
    }
    this.offered.set(script, { ...this.offered.get(script), ...specs });
    return this.settingValues(script) as SettingValues<S>;
  }

  /** The settings of a script as they are now: what was changed where it still fits what is offered, and the default otherwise. */
  private settingValues(script: string): Readonly<Record<string, number | boolean | string>> {
    const values = {};
    for (const name of Object.keys(this.offered.get(script) ?? {})) {
      // Read again and again by scripts, and almost never changed: worked out afresh only when something it came of has.
      let from: { spec: SettingSpec; kept: unknown; era: EraKey } | undefined;
      let value: number | boolean | string;
      Object.defineProperty(values, name, {
        enumerable: true,
        get: (): number | boolean | string | undefined => {
          const spec = this.offered.get(script)?.[name];
          if (!spec) return undefined;
          const kept = this.keptSettings(script)[name];
          const { era } = this.deps.world;
          if (!from || from.spec !== spec || from.kept !== kept || from.era !== era) {
            value =
              kept !== undefined && settingProblem(spec, kept) === undefined
                ? (kept as number | boolean | string)
                : this.defaultOf(spec);
            from = { spec, kept, era };
          }
          return value;
        },
      });
    }
    return values;
  }

  /** What a setting is when nobody has changed it: its default, or the one its script gives for the world's era. */
  private defaultOf(spec: SettingSpec): number | boolean | string {
    let value = spec.default;
    for (const era of ERAS) {
      if (!atLeast(this.deps.world.era, era.key)) break;
      const given = spec.byEra?.[era.key];
      if (given !== undefined) value = given;
    }
    return value;
  }

  /** Changes a setting, or with nothing to set it to, puts it back as its script has it. Throws, saying why, if it will not do. */
  setSetting(
    script: string,
    name: string,
    value: unknown,
  ): { label: string; value: number | boolean | string } {
    const spec = this.offered.get(script)?.[name];
    if (!spec) throw new Error(`there is no setting "${name}" on ${script.replace(':', ' ')}`);
    const kept = { ...this.keptSettings(script) };
    if (value === undefined || value === null) delete kept[name];
    else {
      const problem = settingProblem(spec, value);
      if (problem !== undefined) throw new Error(`${spec.label}: ${problem}`);
      kept[name] = value;
    }
    this.deps.world.setScriptData(
      SETTINGS_STORE,
      script,
      Object.keys(kept).length > 0 ? kept : undefined,
    );
    const now = this.settingValues(script)[name] ?? this.defaultOf(spec);
    // A creature's numbers are part of what it is: its kind is described afresh, and those alive are brought into line.
    if (script.startsWith('creature:')) {
      this.apply();
      this.conform(script.slice('creature:'.length));
    }
    this.deps.world.events.emit('scripts.setting', {
      script,
      setting: name,
      value: now,
      reset: !(name in kept),
    });
    return { label: spec.label, value: now };
  }

  /**
   * Brings the creatures of a kind that are alive into line with its numbers
   * as they now are: their skills, what the description says of their
   * strength and wits, and hit points no further out than the kind allows.
   */
  private conform(key: string): void {
    for (const mobile of this.deps.npcs.npcs) {
      const definition = mobile.npc?.kind.toLowerCase() === key ? mobile.npc.definition : undefined;
      if (!definition || mobile.dead) continue;
      // A pet's numbers are its own by now (trained, bred), a paragon's are its kind's made greater, and what was
      // summoned has what its caller's spell gave it: all are left be.
      if (
        mobile.npc?.master !== undefined ||
        mobile.npc?.summoned ||
        this.being(mobile).data['paragon'] === true
      )
        continue;
      mobile.skills[Skill.wrestling] = Math.round(definition.wrestling * 10);
      mobile.skills[Skill.tactics] = Math.round((definition.tactics ?? 50) * 10);
      mobile.skills[Skill.anatomy] = Math.round((definition.anatomy ?? 0) * 10);
      for (const [id, points] of Object.entries(definition.skills ?? {}))
        mobile.skills[Number(id)] = Math.round(points * 10);
      if (definition.str !== undefined) mobile.str = definition.str;
      if (definition.dex !== undefined)
        mobile.stam = Math.min(mobile.stam, (mobile.stamMax = mobile.dex = definition.dex));
      if (definition.int !== undefined)
        mobile.mana = Math.min(mobile.mana, (mobile.manaMax = mobile.int = definition.int));
      // Within the kind's range as the era makes it: before Age of Shadows the creatures system scales it.
      const [low, high] =
        (
          this.deps.world.services.get('creatures') as
            { hitRange?(hits: readonly [number, number]): readonly [number, number] } | undefined
        )?.hitRange?.(definition.hits) ?? definition.hits;
      const most = Math.min(high, Math.max(low, mobile.hitsMax));
      if (most !== mobile.hitsMax) {
        // As hurt as it was, in proportion.
        mobile.hits = Math.max(1, Math.round((mobile.hits / mobile.hitsMax) * most));
        mobile.hitsMax = most;
        for (const viewer of this.deps.world.watchersOf(mobile.map, mobile.x, mobile.y))
          viewer.client?.send(hitsUpdate(mobile, false));
      }
      if (
        (mobile.notoriety === 3 || mobile.notoriety === 6) &&
        (definition.notoriety === 3 || definition.notoriety === 6)
      )
        mobile.notoriety = definition.notoriety;
    }
  }

  /** Scripts from other eras than the world's that staff have mixed in, by how the list names them. */
  private mixedRefs(): string[] {
    const kept = this.deps.world.scriptData.get(SETTINGS_STORE)?.get('mixed');
    return Array.isArray(kept) ? kept.filter((ref): ref is string => typeof ref === 'string') : [];
  }

  /**
   * Brings the saved switches up to date where the game's scripts have moved:
   * they name a script by its path, and the game folder's _moved.json says
   * where each moved file now is. Without it a script staff switched off would
   * come back on, and one they mixed in from another era would drop out. Each
   * one changed is saved, and said in the log. A table is followed once: some
   * paths are used again (items/food.ts was the food, and is now the food
   * system), and a switch saved since names the file that is there now.
   */
  private followMoves(gameDir: string): void {
    const table = join(gameDir, '_moved.json');
    if (!existsSync(table)) return;
    let moved: Record<string, string>;
    let text: string;
    try {
      text = readFileSync(table, 'utf8');
      moved = (JSON.parse(text) as { moved?: Record<string, string> }).moved ?? {};
    } catch (error) {
      this.deps.log.warn(
        `${table} could not be read, so saved switches are as they were: ${String(error)}`,
      );
      return;
    }
    const followed = createHash('sha1').update(text).digest('hex');
    if (this.deps.world.scriptData.get(SETTINGS_STORE)?.get('moved') === followed) return;
    this.deps.world.setScriptData(SETTINGS_STORE, 'moved', followed);
    for (const list of ['off', 'mixed'] as const) {
      const refs = list === 'off' ? this.offRefs() : this.mixedRefs();
      let changed = false;
      const now = refs.map((ref) => {
        const hash = ref.indexOf('#');
        const path = ref.startsWith('game/') && hash > 0 ? ref.slice('game/'.length, hash) : '';
        if (!Object.hasOwn(moved, path)) return ref;
        changed = true;
        const to = `game/${moved[path]}${ref.slice(hash)}`;
        this.deps.log.info(`a saved switch named ${ref}, which has moved: it is now ${to}`);
        return to;
      });
      if (changed) this.deps.world.setScriptData(SETTINGS_STORE, list, [...new Set(now)].sort());
    }
  }

  private offRefs(): string[] {
    const kept = this.deps.world.scriptData.get(SETTINGS_STORE)?.get('off');
    return Array.isArray(kept) ? kept.filter((ref): ref is string => typeof ref === 'string') : [];
  }

  /**
   * Switches a script off, or back on, by how the list of scripts names it
   * (its `ref`), and reads the scripts again so that it takes. Throws for a
   * name that is no script's.
   */
  async switchScript(ref: string, on: boolean): Promise<ScriptCounts> {
    const known = [
      ...this.loaded
        .filter(({ kind }) => kind.made !== 'kernel')
        .map(({ kind, file }) => refOf(file, kind)),
      ...this.switchedOff.map((script) => script.ref),
      ...this.outOfEra.map((script) => script.ref),
    ];
    if (!known.includes(ref)) throw new Error('there is no such script to switch');
    // One from another era is mixed in by switching it on, and taken out again by switching it off.
    if (this.outOfEra.some((script) => script.ref === ref) || this.eraFacts.get(ref)?.mixed) {
      const mixed = new Set(this.mixedRefs());
      if (on) mixed.add(ref);
      else mixed.delete(ref);
      this.deps.world.setScriptData(
        SETTINGS_STORE,
        'mixed',
        mixed.size > 0 ? [...mixed].sort() : undefined,
      );
      this.deps.world.events.emit('scripts.switched', { ref, on, mixed: true });
      return this.load();
    }
    const off = new Set(this.offRefs());
    if (on) off.delete(ref);
    else off.add(ref);
    this.deps.world.setScriptData(
      SETTINGS_STORE,
      'off',
      off.size > 0 ? [...off].sort() : undefined,
    );
    this.deps.world.events.emit('scripts.switched', { ref, on });
    return this.load();
  }

  /**
   * What staff have set up of the scripts, as an export of a shard's settings carries it
   * (admin/settings-transfer.ts): each script's settings changed from what it has, by script, and
   * the scripts switched off and those mixed in from another era, by how the list names them.
   */
  setup(): { settings: Record<string, Record<string, unknown>>; off: string[]; mixed: string[] } {
    const settings: Record<string, Record<string, unknown>> = {};
    for (const [script, kept] of this.deps.world.scriptData.get(SETTINGS_STORE) ?? []) {
      if (!script.includes(':') || !kept || typeof kept !== 'object' || Array.isArray(kept))
        continue;
      if (Object.keys(kept).length > 0) settings[script] = { ...(kept as object) };
    }
    return { settings, off: this.offRefs(), mixed: this.mixedRefs() };
  }

  /**
   * Where a script named as the list names it stands here: in use (`on`), mixed in from another
   * era (`mixed`), switched off (`off`), of another era and not mixed in (`outOfEra`); undefined
   * for none of this shard's scripts.
   */
  scriptState(ref: string): 'on' | 'mixed' | 'off' | 'outOfEra' | undefined {
    if (this.switchedOff.some((script) => script.ref === ref)) return 'off';
    if (this.outOfEra.some((script) => script.ref === ref)) return 'outOfEra';
    const used = this.loaded.some(
      ({ kind, file }) => kind.made !== 'kernel' && refOf(file, kind) === ref,
    );
    if (!used) return undefined;
    return this.eraFacts.get(ref)?.mixed ? 'mixed' : 'on';
  }

  /** Whether a script switched off is of another era than the world's: switched on, it is mixed in. */
  offOfAnotherEra(ref: string): boolean {
    return this.switchedOff.some((script) => script.ref === ref && !script.ofEra);
  }

  /**
   * Which scripts are switched off and which are mixed in from another era, both at once, then
   * read again once: what an import of another shard's settings sets. Each script switched is
   * told as switching it one at a time would.
   */
  async setSwitches(off: readonly string[], mixed: readonly string[]): Promise<ScriptCounts> {
    const before = { off: new Set(this.offRefs()), mixed: new Set(this.mixedRefs()) };
    const after = { off: new Set(off), mixed: new Set(mixed) };
    this.deps.world.setScriptData(
      SETTINGS_STORE,
      'off',
      after.off.size > 0 ? [...after.off].sort() : undefined,
    );
    this.deps.world.setScriptData(
      SETTINGS_STORE,
      'mixed',
      after.mixed.size > 0 ? [...after.mixed].sort() : undefined,
    );
    for (const ref of new Set([...before.off, ...after.off]))
      if (before.off.has(ref) !== after.off.has(ref))
        this.deps.world.events.emit('scripts.switched', { ref, on: !after.off.has(ref) });
    for (const ref of new Set([...before.mixed, ...after.mixed]))
      if (before.mixed.has(ref) !== after.mixed.has(ref))
        this.deps.world.events.emit('scripts.switched', {
          ref,
          on: after.mixed.has(ref),
          mixed: true,
        });
    return this.load();
  }

  /**
   * One of a script's settings as an import would change it: its label, what it is now and what
   * it is when nobody has changed it, and why a value will not do for it, if it will not; where no
   * script here offers it, `unknown` true.
   */
  settingCheck(
    script: string,
    name: string,
    value: unknown,
  ): { label: string; problem?: string; now: unknown; default: unknown } | { unknown: true } {
    const spec = this.offered.get(script)?.[name];
    if (!spec) return { unknown: true };
    const now = this.settingValues(script)[name];
    const problem = settingProblem(spec, value);
    return {
      label: spec.label,
      now,
      default: this.defaultOf(spec),
      ...(problem ? { problem } : {}),
    };
  }

  /**
   * Whether a script, named as its settings are kept (`made:key`), is one of this shard's that is
   * switched off or of another era, so that nothing offers its settings now.
   */
  keptAside(script: string): boolean {
    if (this.offered.has(script)) return false;
    return [...this.switchedOff, ...this.outOfEra].some(
      (one) => one.made !== 'kernel' && `${one.made}:${one.key.toLowerCase()}` === script,
    );
  }

  /**
   * Keeps a setting of a script that is switched off or of another era, or with nothing to keep
   * forgets it: the script takes it once it is in use again, checking it then against what it
   * offers, as it does every setting it is given.
   */
  keepSetting(script: string, name: string, value: number | boolean | string | undefined): void {
    const kept = { ...this.keptSettings(script) };
    if (value === undefined) delete kept[name];
    else kept[name] = value;
    this.deps.world.setScriptData(
      SETTINGS_STORE,
      script,
      Object.keys(kept).length > 0 ? kept : undefined,
    );
  }

  private enginesIn(dir: string | null, prefix: string): [string, string][] {
    const folder = dir === null ? undefined : join(dir, 'engines');
    if (folder === undefined || !existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((file) => file.endsWith('.ts') && !file.startsWith('_'))
      .sort()
      .map((file) => [file.slice(0, -3), `${prefix}engines/${file}`]);
  }

  /** Whether a creature kind has a script, and what it can do, for lists of creatures. */
  describeCreature(key: string): { scripted: boolean; abilities: string[] } {
    const script = this.creatures.get(key)?.kind.script;
    return {
      scripted: script !== undefined,
      abilities: (script?.abilities ?? []).map((ability) => ability.name),
    };
  }

  /** Counts each reading of the scripts, so that whatever was worked out from them can tell when it is out of date. */
  get version(): number {
    return this.generation;
  }

  /**
   * What a name means: a scripted kind of that name, or failing that the
   * plain item the server knows by it. A kind that is simply "every item with
   * this graphic" has no identity beyond the graphic, so it is just that.
   */
  named(name: string): { itemId: number; kind?: string; hue?: number; label?: string } | undefined {
    const kind = this.items.get(name.trim().toLowerCase())?.kind;
    if (kind) {
      const { graphic, hue, name: label, everyOne, plain } = kind.script;
      // The server's own name for a plain item is the one meant, where the catalogue's is of another graphic: a blank scroll.
      if (plain) {
        const own = graphicNamed(name);
        return own !== undefined ? { itemId: own } : { itemId: graphic, ...(hue ? { hue } : {}) };
      }
      return everyOne
        ? { itemId: graphic }
        : { itemId: graphic, kind: kind.key, ...(hue ? { hue } : {}), ...(label ? { label } : {}) };
    }
    const itemId = graphicNamed(name);
    return itemId === undefined ? undefined : { itemId };
  }

  /** The kinds of item there are, by name, for making one. */
  itemKinds(): { key: string; name: string; graphic: number; hue: number; plain: boolean }[] {
    return [...this.items.values()].map(({ kind }) => ({
      key: kind.key,
      name: kind.script.name ?? kind.key,
      graphic: kind.script.graphic,
      hue: kind.script.hue ?? 0,
      // Only a name for a plain item (the catalogue's): made by it, it is the plain item of its graphic.
      plain: kind.script.plain === true,
    }));
  }

  // ---- when a script goes wrong -----------------------------------------------

  fail(where: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.errors.push({ time: new Date().toISOString(), where, message });
    if (this.errors.length > 100) this.errors.shift();
    // The same fault in a creature that thinks four times a second is said once a minute, not four times a second.
    const now = Date.now();
    if (now - (this.reported.get(where) ?? 0) < 60_000) return;
    this.reported.set(where, now);
    this.deps.log.error(
      `script: ${where}: ${error instanceof Error ? (error.stack ?? message) : message}`,
    );
    this.deps.world.events.emit('script.error', { where, message });
  }

  run<T>(where: string, call: () => T): T | undefined {
    try {
      const measure = this.measure;
      const answer = measure ? measure(where, call) : call();
      // A script may take its time (an async ability, a timer that waits): a failure after its first
      // wait is still its own, caught here rather than left to end the shard.
      if (answer instanceof Promise) answer.catch((error: unknown) => this.fail(where, error));
      return answer;
    } catch (error) {
      this.fail(where, error);
      return undefined;
    }
  }

  // ---- what kind a thing is ----------------------------------------------------

  /** A creature's abilities by name, and the strongest poison they carry. */
  private abilitiesOf(mobile: Mobile): {
    abilities: readonly string[];
    poisonLevel: number | undefined;
  } {
    const abilities = this.abilitiesFor(mobile);
    const levels = abilities.flatMap((ability) =>
      ability.poisonLevel !== undefined ? [ability.poisonLevel] : [],
    );
    return {
      abilities: abilities.map((ability) => ability.name),
      poisonLevel: levels.length > 0 ? Math.max(...levels) : undefined,
    };
  }

  /**
   * What creatures are by nature, by their kind's definition: worked out once for a kind, and
   * afresh when its definition is (another era, a changed setting) or the scripts are read again.
   */
  private naturals = new WeakMap<
    CreatureDefinition,
    { kind: string; natural: Creature['natural'] }
  >();

  private naturalOf(mobile: Mobile): Creature['natural'] {
    const definition = mobile.npc?.definition;
    const boost = mobile.npc?.boost;
    const quicker = boost?.speed ?? 1;
    const damageTypes = mobile.npc?.damageTypes ?? definition?.damageTypes;
    return definition
      ? {
          swingSeconds: definition.swingMs / 1000 / quicker,
          gold: definition.gold,
          aggroRange: definition.aggroRange,
          stepSeconds: definition.stepMs / 1000 / quicker,
          chaseSeconds: definition.chaseMs === undefined ? undefined : definition.chaseMs / 1000,
          taming: definition.taming,
          // A copy, as the kind's own is not a script's to change.
          damageTypes: damageTypes && Object.freeze({ ...damageTypes }),
          hits: definition.hits,
          resists: Object.fromEntries(
            Object.entries(definition.resists ?? {}).map(([kind, range]) => [
              kind,
              typeof range === 'number' ? [range, range] : range,
            ]),
          ) as Partial<Record<ResistKind, readonly [number, number]>>,
          stats: {
            str: definition.str ?? definition.hits[1],
            dex: definition.dex ?? 10,
            int: definition.int ?? 10,
          },
          petSlots: definition.petSlots ?? 1,
          poisonImmune: definition.poisonImmune,
          flees: definition.flees,
          carves: definition.carves,
          fame: Math.trunc((definition.fame ?? 0) * (boost?.fame ?? 1)),
          karma: Math.trunc((definition.karma ?? 0) * (boost?.karma ?? 1)),
          treasureLevel: definition.treasureLevel,
          hideKind: definition.hideKind,
          ridable: definition.ridable === true,
          packAnimal: definition.packAnimal === true,
          sound: definition.sound,
          pack: definition.pack,
          dispels: definition.dispels === true,
          bleedImmune: definition.bleedImmune === true,
          fleesByChance: definition.fleesByChance === true,
          rummages: definition.rummages === true,
          subdueBeforeTame: definition.subdueBeforeTame === true,
          statLossAfterTame: definition.statLossAfterTame === true,
          ignoresYoungProtection: definition.ignoresYoungProtection === true,
          sounds: definition.sounds,
          eats: definition.eats,
          goesFor: definition.goesFor,
          initialInnocent: definition.initialInnocent === true,
          swims: definition.swims === true || definition.waterOnly === true,
          waterOnly: definition.waterOnly === true,
          noKillAwards: this.scriptSays(mobile, 'noKillAwards') === true,
          ...this.abilitiesOf(mobile),
        }
      : undefined;
  }

  /** What a creature does beyond swinging: its own (a trained pet's), or else its kind's. */
  abilitiesFor(mobile: Mobile): readonly Ability[] {
    return mobile.npc?.abilities ?? this.creatureKind(mobile)?.script.abilities ?? [];
  }

  private creatureKind(mobile: Mobile): CreatureKind | undefined {
    return mobile.npc ? this.creatures.get(mobile.npc.kind)?.kind : undefined;
  }

  itemKind(item: ItemRecord): ItemKind | undefined {
    const named = item.data?.kind;
    return (
      (named !== undefined ? this.items.get(named)?.kind : undefined) ??
      this.everyOne.get(item.itemId)
    );
  }

  private weaponOf(item: ItemRecord): WeaponDefinition | null | undefined {
    const kind = this.itemKind(item);
    const numbers = kind?.script.weapon;
    // A kind that says it is no weapon is none, whatever its look is.
    if (numbers === false) return null;
    // A kind of several looks fights, in any of them, as the plain weapon of its first: a wand of any of the four.
    // Not one that is every thing of its looks (a craftsman's tool): each of those fights as its own graphic does,
    // so that a saw is no smith's hammer, nor a sledge hammer one.
    if (!numbers)
      return kind && !kind.script.everyOne && item.itemId !== kind.script.graphic
        ? this.deps.world.content.weapons.get(kind.script.graphic)
        : undefined;
    // The plain weapon with this graphic lends what the script does not say: how it is swung, how it sounds, what it shoots.
    const weapon = weaponFrom(
      numbers,
      this.deps.world.era,
      this.deps.world.content.weapons.get(item.itemId),
    );
    // A kind with numbers of its own is a weapon in every era, whatever its graphic is in itself.
    delete weapon.since;
    delete weapon.onlyMarked;
    return weapon;
  }

  // ---- handles -------------------------------------------------------------------

  /**
   * What is added to someone's name where it is shown as words: what the systems add, and for a
   * creature with a title, the title first after its name ("Bertram" and "the seeker of adventure").
   */
  private nameParts(who: Being, viewer: Being | undefined): Required<NameParts> {
    const parts = this.systems.nameParts(who, viewer);
    const mobile = this.mobileOf(who);
    const title = mobile?.npc ? this.memory.get(mobile)?.title : undefined;
    return title ? { ...parts, after: parts.after ? `${title} ${parts.after}` : title } : parts;
  }

  /** What a creature's kind says in its script of something the world's own record of a kind has no place for; its `basedOn` kind's where it says nothing. */
  private scriptSays<K extends keyof CreatureScript>(
    mobile: Mobile,
    what: K,
  ): CreatureScript[K] | undefined {
    let kind = this.creatureKind(mobile);
    for (let depth = 0; kind && depth < 5; depth++) {
      const said = kind.script[what];
      if (said !== undefined) return said;
      const base = kind.script.basedOn?.toLowerCase().replaceAll(' ', '');
      kind = base !== undefined && base !== kind.key ? this.creatures.get(base)?.kind : undefined;
    }
    return undefined;
  }

  /**
   * What scripts keep about a mobile, watched: whatever is set in it or taken out of it marks a
   * creature for the save. What is changed inside an object kept there is not seen here; the
   * save's slow check finds it.
   */
  private watched(mobile: Mobile, data: Record<string, unknown>): Record<string, unknown> {
    const { npcs } = this.deps;
    const { marked } = this;
    const list = (key: string | symbol, kept: boolean): void => {
      if (marked.size === 0 || !mobile.npc) return;
      const those = marked.get(key as string);
      if (kept && npcs.npcs.has(mobile)) those?.add(mobile);
      else those?.delete(mobile);
    };
    for (const key of marked.keys()) list(key, data[key] !== undefined);
    // What an effect lays on a player (`laid …`) may change what their status bar shows.
    const isLaid = (key: string | symbol): boolean =>
      !mobile.npc && typeof key === 'string' && key.startsWith('laid ');
    const laid = (key: string | symbol): void => {
      if (isLaid(key)) this.laidChanged(mobile);
    };
    return new Proxy(data, {
      set(target, key, value) {
        const was = Reflect.get(target, key);
        const done = Reflect.set(target, key, value);
        if (was !== value) list(key, value !== undefined);
        if (was !== value || typeof value === 'object') npcs.mark(mobile);
        // Laid again as it was (an effect that renews itself every tick) changes nothing shown.
        if (was !== value && isLaid(key) && !isDeepStrictEqual(was, value)) laid(key);
        return done;
      },
      deleteProperty(target, key) {
        const had = Reflect.has(target, key);
        const done = Reflect.deleteProperty(target, key);
        if (had) {
          list(key, false);
          npcs.mark(mobile);
          laid(key);
        }
        return done;
      },
    });
  }

  /** Players something was laid on or lifted from, whose status bars are sent again once the work in hand is done. */
  private readonly laidOn = new Set<Mobile>();

  private laidChanged(mobile: Mobile): void {
    if (this.laidOn.size === 0)
      queueMicrotask(() => {
        const those = [...this.laidOn];
        this.laidOn.clear();
        const { world } = this.deps;
        for (const one of those) {
          if (!one.client || one.entering || world.mobiles.get(one.serial) !== one) continue;
          try {
            sendStatus(world, one);
          } catch (error) {
            world.trouble?.(`the status bar of ${one.name}`, error);
          }
        }
      });
    this.laidOn.add(mobile);
  }

  /** The creatures with something kept under a name in their data, by the names asked for so far. */
  private readonly marked = new Map<string, Set<Mobile>>();

  private creaturesWith(key: string): Mobile[] {
    const { npcs } = this.deps.npcs;
    let those = this.marked.get(key);
    if (!those) {
      those = new Set();
      for (const mobile of npcs)
        if (this.memory.get(mobile)?.data[key] !== undefined) those.add(mobile);
      this.marked.set(key, those);
    }
    return [...those].filter((mobile) => npcs.has(mobile));
  }

  private memoryOf(mobile: Mobile): Memory {
    let memory = this.memory.get(mobile);
    if (!memory)
      this.memory.set(
        mobile,
        (memory = { data: this.watched(mobile, {}), readyAt: new Map(), noticed: new Map() }),
      );
    return memory;
  }

  private mobileOf(being: Being | undefined): Mobile | undefined {
    return being ? this.deps.world.mobiles.get(being.serial) : undefined;
  }

  /** A handle on anyone in the world, for scripts. */
  being(mobile: Mobile): Creature {
    let handle = this.handles.get(mobile);
    if (!handle) this.handles.set(mobile, (handle = this.makeBeing(mobile)));
    return handle;
  }

  /**
   * A handle is one small object that holds its mobile and nothing else. All it can do it has
   * from the one object every handle shares (`beingMembers`), each member of which finds its
   * mobile through `this`: a world of tens of thousands of creatures holds one set of these
   * functions, not one for each creature.
   */
  private makeBeing(mobile: Mobile): Creature {
    this.Handle ??= handleClass(this.beingMembers());
    return new this.Handle(mobile);
  }

  /** What every handle on a being can do: made once, and shared by them all. */
  private beingMembers(): Creature {
    const system = this;
    const { world, combat, afflictions, npcs, loop } = this.deps;
    const viewers = (mobile: Mobile): Mobile[] => world.watchersOf(mobile.map, mobile.x, mobile.y);
    const here = (mobile: Mobile): boolean => world.mobiles.get(mobile.serial) === mobile;
    /** Tells their client of one buff or debuff icon, with the time it has left, if it is a client that draws them: not while it is still being shown the world, which `showBuffsAgain` is for. */
    const sendBuff = (mobile: Mobile, icon: number, shown: BuffShown): void => {
      const client = here(mobile) && !mobile.entering ? mobile.client : undefined;
      if (!client || !supports(client.version, ProtocolChange.buffIcons)) return;
      const left =
        shown.endsAt === undefined ? 0 : Math.max(0, Math.ceil((shown.endsAt - loop.now()) / 1000));
      client.send(addBuff(mobile.serial, icon, shown.title, shown.secondary, left, shown.args));
    };
    /** A stat as it stands, with all that raises and lowers it: from Mondain's Legacy on a player's is held at 150. */
    const effectiveStat = (mobile: Mobile, stat: 'str' | 'dex' | 'int'): number => {
      const mods = mobile.statMods[stat];
      const value = Math.max(1, mobile.record[stat] + mods.buff + mods.curse + mods.items);
      return !mobile.npc && atLeast(world.era, 'ml') ? Math.min(150, value) : value;
    };
    /**
     * A player's maximum hit points: half their strength and fifty. From Age of Shadows on that is
     * of their strength as it stands; before it, of their own strength, with all that raises or
     * lowers it (Bless, Strength, Weaken, Curse) counted in full.
     */
    const playerHitsMax = (mobile: Mobile): number => {
      const own = mobile.record.str;
      const hits = atLeast(world.era, 'aos')
        ? 50 + Math.floor(mobile.str / 2)
        : 50 + Math.floor(own / 2) + (mobile.str - own);
      return Math.max(1, hits + mobile.vitalMods.hits);
    };
    /** A player who has left the world: they say nothing and are not seen or heard where they last stood. */
    const absent = (mobile: Mobile): boolean => !mobile.npc && !here(mobile);
    const speak = (mobile: Mobile, text: string, type: number, hue: number): void => {
      if (absent(mobile)) return;
      const packet = unicodeMessage({
        serial: mobile.serial,
        graphic: mobile.body,
        type,
        hue,
        font: 3,
        language: 'ENU',
        name: mobile.name,
        text,
      });
      for (const listener of world.mobilesInRange(mobile.map, mobile.x, mobile.y, 15))
        listener.client?.send(packet);
    };
    return {
      engine: system.engine,
      get serial() {
        const mobile = mobileBehind(this);
        return mobile.serial;
      },
      get name() {
        const mobile = mobileBehind(this);
        return mobile.name;
      },
      get isPlayer() {
        const mobile = mobileBehind(this);
        return !mobile.npc;
      },
      get isStaff() {
        const mobile = mobileBehind(this);
        return mobile.accessLevel > 0;
      },
      may(permission: string) {
        const mobile = mobileBehind(this);
        if (mobile.accessLevel === 0 || mobile.npc) return false;
        // Where the server keeps no levels (a test's world): a game master's or an admin's, by rank.
        if (!world.staffMay)
          return (
            mobile.accessLevel >=
            ((system.permissionTier(permission) ?? builtInTier(permission)) === 'gm' ? 1 : 2)
          );
        return world.staffMay(mobile, permission);
      },
      get address() {
        const mobile = mobileBehind(this);
        const from = (mobile.client as { remoteAddress?: string } | undefined)?.remoteAddress;
        return from?.startsWith('::ffff:') ? from.slice(7) : from;
      },
      get x() {
        const mobile = mobileBehind(this);
        return mobile.x;
      },
      get y() {
        const mobile = mobileBehind(this);
        return mobile.y;
      },
      get z() {
        const mobile = mobileBehind(this);
        return mobile.z;
      },
      get hits() {
        const mobile = mobileBehind(this);
        return mobile.hits;
      },
      get hitsMax() {
        const mobile = mobileBehind(this);
        return mobile.hitsMax;
      },
      get mana() {
        const mobile = mobileBehind(this);
        return mobile.mana;
      },
      get stam() {
        const mobile = mobileBehind(this);
        return mobile.stam;
      },
      get manaMax() {
        const mobile = mobileBehind(this);
        return mobile.manaMax;
      },
      get stamMax() {
        const mobile = mobileBehind(this);
        return mobile.stamMax;
      },
      get dead() {
        const mobile = mobileBehind(this);
        return mobile.dead || !here(mobile);
      },
      get paralyzed() {
        const mobile = mobileBehind(this);
        return mobile.paralyzed;
      },
      statMod(stat, kind) {
        const mobile = mobileBehind(this);
        return mobile.statMods[stat][kind];
      },
      setStatMod(stat, kind, offset) {
        const mobile = mobileBehind(this);
        return void (mobile.statMods[stat][kind] = offset);
      },
      vitalMod(vital) {
        const mobile = mobileBehind(this);
        return mobile.vitalMods[vital];
      },
      setVitalMod(vital, offset) {
        const mobile = mobileBehind(this);
        return void (mobile.vitalMods[vital] = offset);
      },
      get nightSightWorn() {
        const mobile = mobileBehind(this);
        return mobile.nightSightWorn;
      },
      setNightSightWorn(on) {
        const mobile = mobileBehind(this);
        if (mobile.nightSightWorn === on) return;
        mobile.nightSightWorn = on;
        // Their sight in the dark is asked again: lit by what they wear unless a spell lights it more.
        checkLight(world, mobile);
      },
      get actionReadyAt() {
        const mobile = mobileBehind(this);
        return mobile.npc ? 0 : actionReadyAt(mobile) / 1000;
      },
      takeAction() {
        const mobile = mobileBehind(this);
        if (mobile.npc) return true;
        return takeAction(mobile, loop.now(), (cliloc) =>
          mobile.client?.send(clilocMessage(cliloc)),
        );
      },
      recomputeStats() {
        const mobile = mobileBehind(this);
        for (const stat of ['str', 'dex', 'int'] as const)
          mobile[stat] = effectiveStat(mobile, stat);
        // A creature's hit points are its kind's, not a matter of strength.
        if (!mobile.npc) mobile.hitsMax = playerHitsMax(mobile);
        mobile.stamMax = Math.max(1, mobile.dex + mobile.vitalMods.stam);
        mobile.manaMax = Math.max(0, mobile.int + mobile.vitalMods.mana);
        if (mobile.hits > mobile.hitsMax) combat.setHits(mobile, mobile.hitsMax);
        if (mobile.stam > mobile.stamMax) {
          mobile.stam = mobile.stamMax;
          mobile.client?.send(stamUpdate(mobile));
        }
        if (mobile.mana > mobile.manaMax) {
          mobile.mana = mobile.manaMax;
          mobile.client?.send(manaUpdate(mobile));
        }
        combat.recover(mobile);
        sendStatus(world, mobile);
      },
      setPoison(level, by) {
        const mobile = mobileBehind(this);
        mobile.poison =
          level === undefined
            ? undefined
            : {
                level: Math.min(4, Math.max(0, Math.floor(level))),
                ticks: 0,
                last: 0,
                from: system.mobileOf(by)?.serial,
              };
        if (!here(mobile)) return;
        // The packet that turns a health bar green, or back.
        const packet = healthBarPoison(mobile.serial, mobile.poison ? mobile.poison.level + 1 : 0);
        for (const viewer of viewers(mobile)) viewer.client?.send(packet);
      },
      setYellowBar(on) {
        const mobile = mobileBehind(this);
        if (!here(mobile)) return;
        const packet = healthBarYellow(mobile.serial, on);
        for (const viewer of viewers(mobile)) viewer.client?.send(packet);
      },
      clearSpecialMove() {
        const mobile = mobileBehind(this);
        return mobile.client?.send(clearWeaponAbility());
      },
      showMoveIcon(spell, lit) {
        const mobile = mobileBehind(this);
        return mobile.client?.send(toggleSpecialAbility(spell, lit));
      },
      setSpeed(mode) {
        const mobile = mobileBehind(this);
        const to =
          mode === 'mount'
            ? SpeedMode.mount
            : mode === 'walk'
              ? SpeedMode.walk
              : mode === 'walk fast'
                ? SpeedMode.walkFast
                : SpeedMode.normal;
        mobile.speedMode = to;
        mobile.client?.send(speedControl(to));
      },
      get speed() {
        const mobile = mobileBehind(this);
        return (['normal', 'mount', 'walk', 'walk fast'] as const)[mobile.speedMode] ?? 'normal';
      },
      setParalyzed(on) {
        const mobile = mobileBehind(this);
        mobile.paralyzed = on;
        if (!here(mobile)) return;
        // Shown afresh, frozen or free, to everyone who can see them.
        tellMoved(world, mobile, viewers(mobile));
      },
      get wards() {
        const mobile = mobileBehind(this);
        return {
          reactiveArmour: mobile.reactiveArmour,
          magicReflect: mobile.magicReflect,
          protection: mobile.protection,
          armourBonus: mobile.armourBonus,
          nightSight: mobile.nightSight,
          lockedUntil: mobile.defensiveLockedUntil / 1000,
        };
      },
      setWard(ward, value) {
        const mobile = mobileBehind(this);
        if (ward === 'lockedUntil') mobile.defensiveLockedUntil = value * 1000;
        else mobile[ward] = value;
        if (ward === 'armourBonus' && here(mobile)) sendStatus(world, mobile);
      },
      setHitsMax(most) {
        const mobile = mobileBehind(this);
        if (!mobile.npc || mobile.dead) return;
        const next = Math.max(1, Math.round(most));
        if (next === mobile.hitsMax) return;
        mobile.hits = Math.max(1, Math.round((mobile.hits / Math.max(1, mobile.hitsMax)) * next));
        mobile.hitsMax = next;
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
          viewer.client?.send(hitsUpdate(mobile, false));
      },
      get resists() {
        const mobile = mobileBehind(this);
        const total = { physical: 0, fire: 0, cold: 0, poison: 0, energy: 0 };
        const add = (change: Partial<Record<keyof typeof total, number>> | undefined): void => {
          for (const kind of RESIST_KINDS) total[kind] += change?.[kind] ?? 0;
        };
        if (mobile.npc) add(mobile.npc.resists);
        else {
          for (const worn of world.items.childrenOf(mobile.serial)) {
            if (
              worn.place.kind !== 'equipped' ||
              worn.place.layer === Layer.backpack ||
              worn.place.layer === Layer.bank
            )
              continue;
            // Its own kind's, where a script says them (a Virtue Shield's), as its armour is; else its graphic's.
            add(world.kindResists?.(worn) ?? world.content.resists.get(worn.itemId));
            const own = worn.data?.props?.['resists'];
            if (own && typeof own === 'object')
              add(own as Partial<Record<keyof typeof total, number>>);
          }
        }
        for (const change of mobile.resistMods.values()) add(change);
        return total;
      },
      resistMod(source) {
        const mobile = mobileBehind(this);
        return mobile.resistMods.get(source);
      },
      setResistMod(source, change) {
        const mobile = mobileBehind(this);
        if (change) mobile.resistMods.set(source, { ...change });
        else mobile.resistMods.delete(source);
        if (here(mobile)) sendStatus(world, mobile);
      },
      setNightSight(on) {
        const mobile = mobileBehind(this);
        return void (mobile.nightSight = on);
      },
      showBuff(icon, view) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return;
        const seconds = Math.max(0, Math.floor(view.seconds ?? 0));
        const shown = {
          title: view.title,
          secondary: view.secondary ?? view.title + 1,
          args: view.args,
          endsAt: seconds > 0 ? loop.now() + seconds * 1000 : undefined,
        };
        mobile.buffs.set(icon & 0xffff, shown);
        sendBuff(mobile, icon & 0xffff, shown);
      },
      hideBuff(icon) {
        const mobile = mobileBehind(this);
        if (!mobile.buffs.delete(icon & 0xffff)) return;
        const client = here(mobile) && !mobile.entering ? mobile.client : undefined;
        if (client && supports(client.version, ProtocolChange.buffIcons))
          client.send(removeBuff(mobile.serial, icon & 0xffff));
      },
      get buffs() {
        const mobile = mobileBehind(this);
        return [...mobile.buffs].map(([icon, shown]) => ({
          icon,
          title: shown.title,
          secondary: shown.secondary,
          args: shown.args,
          seconds:
            shown.endsAt === undefined
              ? undefined
              : Math.max(0, Math.ceil((shown.endsAt - loop.now()) / 1000)),
        }));
      },
      showBuffsAgain() {
        const mobile = mobileBehind(this);
        for (const [icon, shown] of mobile.buffs) sendBuff(mobile, icon, shown);
      },
      watchers() {
        const mobile = mobileBehind(this);
        return viewers(mobile).map((viewer) => system.being(viewer));
      },
      worn() {
        const mobile = mobileBehind(this);
        return world.items
          .childrenOf(mobile.serial)
          .flatMap((worn) =>
            worn.place.kind === 'equipped'
              ? [{ thing: system.thing(worn), layer: worn.place.layer }]
              : [],
          );
      },
      get pack() {
        const mobile = mobileBehind(this);
        const pack = world.items.equippedOn(mobile.serial, Layer.backpack);
        return pack ? system.thing(pack) : undefined;
      },
      get bankBox() {
        const mobile = mobileBehind(this);
        return system.thing(system.bankBoxOf(mobile.serial));
      },
      get bankIfAny() {
        const mobile = mobileBehind(this);
        const box = world.items.equippedOn(mobile.serial, Layer.bank);
        return box ? system.thing(box) : undefined;
      },
      get shop() {
        const mobile = mobileBehind(this);
        return mobile.npc?.definition.vendor;
      },
      get banker() {
        const mobile = mobileBehind(this);
        return mobile.npc?.definition.banker === true;
      },
      refreshStatus() {
        const mobile = mobileBehind(this);
        return sendStatus(world, mobile);
      },
      hear(id) {
        const mobile = mobileBehind(this);
        return mobile.client?.send(sound(id, mobile));
      },
      playMusic(song) {
        const mobile = mobileBehind(this);
        return mobile.client?.send(music(song));
      },
      dress(graphic, layer, options = {}) {
        const mobile = mobileBehind(this);
        const made = world.items.create(
          graphic,
          { kind: 'equipped', parent: mobile.serial, layer },
          1,
          options.hue ?? 0,
          options.passing === true,
        );
        announceItem(world, made);
        return system.thing(made);
      },
      get quarrels() {
        const mobile = mobileBehind(this);
        return { aggressors: mobile.aggressors, aggressed: mobile.aggressed };
      },
      setCriminal(on) {
        const mobile = mobileBehind(this);
        if (mobile.criminal === on) return;
        mobile.criminal = on;
        world.changes.character(mobile.serial);
      },
      setMurders(short, long) {
        const mobile = mobileBehind(this);
        const was = world.law.isMurderer(mobile);
        mobile.shortMurders = Math.max(0, Math.floor(short));
        mobile.kills = Math.max(0, Math.floor(long));
        if (!mobile.npc)
          Object.assign(mobile.record, { shortMurders: mobile.shortMurders, kills: mobile.kills });
        world.changes.character(mobile.serial);
        // A murderer's name is red to all who see them: those near are told as it turns, whatever changed the counts.
        if (!mobile.npc && world.law.isMurderer(mobile) !== was) this.showAfresh();
      },
      get playedMs() {
        const mobile = mobileBehind(this);
        return mobile.npc ? 0 : (mobile.record.playedMs ?? 0) + (loop.now() - mobile.enteredAt);
      },
      get createdAt() {
        const mobile = mobileBehind(this);
        return mobile.npc ? undefined : mobile.record.createdAt;
      },
      get kindNotoriety() {
        const mobile = mobileBehind(this);
        return mobile.npc?.definition.notoriety;
      },
      setBaseStat(stat, value) {
        // Its own stat, a creature's as a player's: what is raised or lowered for now goes on it again, it is saved
        // (a creature's with it), and the pools it makes follow.
        this.setRawStat(stat, Math.floor(value));
      },
      showAfresh() {
        const mobile = mobileBehind(this);
        if (!here(mobile)) return;
        tellMoved(world, mobile, viewers(mobile));
        // And what their tooltip says, which may be what changed ("(Young)" after their name).
        mobileChanged(world, mobile);
      },
      showTo(viewer) {
        const mobile = mobileBehind(this);
        const them = system.mobileOf(viewer);
        if (!them?.client || !here(mobile)) return;
        if (!world.inViewOf(them, mobile.map, mobile.x, mobile.y)) return;
        showMobile(world, them, mobile);
      },
      get hostile() {
        const mobile = mobileBehind(this);
        return (mobile.npc?.definition.aggroRange ?? 0) > 0;
      },
      get criminal() {
        const mobile = mobileBehind(this);
        return mobile.criminal;
      },
      get murderer() {
        const mobile = mobileBehind(this);
        return !mobile.npc && world.law.isMurderer(mobile);
      },
      get murders() {
        const mobile = mobileBehind(this);
        return { short: mobile.shortMurders, long: mobile.kills };
      },
      get town() {
        const mobile = mobileBehind(this);
        const region = regionAt(world, mobile);
        return region ? { name: region.name, guarded: region.guarded === true } : undefined;
      },
      get gone() {
        const mobile = mobileBehind(this);
        return !here(mobile);
      },
      get poisonLevel() {
        const mobile = mobileBehind(this);
        return mobile.poison?.level;
      },
      canReach(thing) {
        const mobile = mobileBehind(this);
        const item = world.items.get(thing.serial);
        return item !== undefined && canReach(world, mobile, item);
      },
      notices(other) {
        const mobile = mobileBehind(this);
        const them = system.mobileOf(other);
        return them !== undefined && canSee(mobile, them, world);
      },
      lineTo(to) {
        const mobile = mobileBehind(this);
        if (!('serial' in to)) return world.sees(mobile, { x: to.x, y: to.y, z: to.z ?? mobile.z });
        const what = 'graphic' in to ? world.items.get(to.serial) : system.mobileOf(to);
        return what !== undefined && world.sees(mobile, what);
      },
      get casting() {
        const mobile = mobileBehind(this);
        return mobile.castTimer !== undefined;
      },
      get castingCircle() {
        const mobile = mobileBehind(this);
        return mobile.castTimer !== undefined ? mobile.castStarted?.circle : undefined;
      },
      get aiming() {
        const mobile = mobileBehind(this);
        return mobile.spellTarget;
      },
      setAiming(on) {
        const mobile = mobileBehind(this);
        return void (mobile.spellTarget = on);
      },
      beginCasting(seconds, circle, then, walking = false) {
        const mobile = mobileBehind(this);
        loop.cancel(mobile.castTimer);
        // A time that is no number is the script's mistake: a timer set for it would never come due.
        const delay = waitMs(seconds);
        mobile.castStarted = { at: loop.now(), delay, circle, walking };
        mobile.castTimer = loop.after(delay - 100, () => {
          mobile.castTimer = undefined;
          mobile.castStarted = undefined;
          system.run(`${mobile.npc?.kind ?? 'a player'}, on finishing a casting`, then);
        });
      },
      breakCasting() {
        const mobile = mobileBehind(this);
        if (!mobile.castTimer || !mobile.castStarted) return undefined;
        const { at, delay } = mobile.castStarted;
        loop.cancel(mobile.castTimer);
        mobile.castTimer = undefined;
        mobile.castStarted = undefined;
        return (loop.now() - at) / delay;
      },
      stopCasting() {
        const mobile = mobileBehind(this);
        loop.cancel(mobile.castTimer);
        mobile.castTimer = undefined;
        mobile.castStarted = undefined;
        mobile.spellTarget = false;
      },
      get spellReadyAt() {
        const mobile = mobileBehind(this);
        return mobile.nextSpellAt / 1000;
      },
      setSpellReadyAt(seconds) {
        const mobile = mobileBehind(this);
        return void (mobile.nextSpellAt = Math.round(seconds * 1e6) / 1e3);
      },
      dismissCursor() {
        const mobile = mobileBehind(this);
        mobile.targetRequest = undefined;
        mobile.client?.send(targetCursor(0, 0, CursorMood.cancel));
      },
      utter(words, gesture) {
        const mobile = mobileBehind(this);
        const spoken = unicodeMessage({
          serial: mobile.serial,
          graphic: mobile.body,
          type: 10,
          hue: 0x3b2,
          font: 3,
          language: 'ENU',
          name: mobile.name,
          text: words,
        });
        for (const viewer of viewers(mobile)) {
          viewer.client?.send(spoken);
          // A rider casts without the gesture: the client has none for one on a mount.
          if (gesture >= 0 && !world.items.equippedOn(mobile.serial, Layer.mount))
            viewer.client?.send(animation(mobile.serial, gesture));
        }
      },
      setMana(mana) {
        const mobile = mobileBehind(this);
        if (Number.isNaN(mana)) return;
        mobile.mana = Math.max(0, Math.floor(mana));
        mobile.client?.send(manaUpdate(mobile));
        combat.recover(mobile);
      },
      get carrying() {
        const mobile = mobileBehind(this);
        return mobile.holding !== undefined;
      },
      get held() {
        const mobile = mobileBehind(this);
        return mobile.holding ? system.thing(mobile.holding.item) : undefined;
      },
      get overloaded() {
        const mobile = mobileBehind(this);
        return mobile.weight > carryLimit(world, mobile);
      },
      get carryLimit() {
        const mobile = mobileBehind(this);
        return carryLimit(world, mobile);
      },
      get hidingMark() {
        const mobile = mobileBehind(this);
        return mobile.hiddenToken;
      },
      stow(thing, at) {
        const mobile = mobileBehind(this);
        const held = world.items.get(thing.serial);
        const pack = world.items.equippedOn(mobile.serial, Layer.backpack);
        if (!held || !pack) return;
        const wearer =
          held.place.kind === 'equipped' ? world.mobiles.get(held.place.parent) : undefined;
        for (const viewer of viewers(mobile)) viewer.client?.send(removeObject(held.serial));
        world.items.move(held, {
          kind: 'container',
          parent: pack.serial,
          ...(at ?? {
            x: 60 + Math.floor(Math.random() * 60),
            y: 70 + Math.floor(Math.random() * 40),
          }),
        });
        announceItem(world, held);
        if (wearer) world.itemUnequipped?.(wearer, held);
      },
      putOn(thing, layer) {
        const mobile = mobileBehind(this);
        const item = world.items.get(thing.serial);
        if (!item || world.items.equippedOn(mobile.serial, layer)) return false;
        // Gone from wherever it was shown: a container, the ground, someone else.
        const root = world.items.rootOf(item);
        const at =
          root?.kind === 'world'
            ? root
            : root?.kind === 'mobile'
              ? world.mobiles.get(root.serial)
              : undefined;
        // Whoever could see it where it was: the owner alone for what is in a pack, everyone in sight for the rest.
        const sawIt = mobile.entering
          ? []
          : item.place.kind === 'container' && root?.kind === 'mobile'
            ? [world.mobiles.get(root.serial)]
            : at
              ? world.watchersOf(at.map, at.x, at.y)
              : [];
        for (const viewer of sawIt)
          if (viewer && !viewer.entering) viewer.client?.send(removeObject(item.serial));
        world.items.move(item, { kind: 'equipped', parent: mobile.serial, layer });
        announceItem(world, item);
        world.itemEquipped?.(mobile, item);
        return true;
      },
      setLight(level) {
        const mobile = mobileBehind(this);
        mobile.lightLevel = Math.max(0, Math.round(level));
        checkLight(world, mobile);
      },
      get lightLevel() {
        const mobile = mobileBehind(this);
        return mobile.lightLevel;
      },
      showWeather(type, density, temperature) {
        const mobile = mobileBehind(this);
        return mobile.client?.send(weather(type, density, temperature));
      },
      openBrowser(url) {
        const mobile = mobileBehind(this);
        const packet = openBrowserPacket(url);
        if (!packet || !mobile.client) return false;
        mobile.client.send(packet);
        return true;
      },
      get season() {
        const mobile = mobileBehind(this);
        return SEASONS[seasonOf(world, mobile)] ?? 'spring';
      },
      setSeason(season) {
        const mobile = mobileBehind(this);
        const number = season === undefined ? -1 : SEASONS.indexOf(season);
        if (season !== undefined && number < 0)
          throw new TypeError(`there is no season "${season}"`);
        mobile.season = number < 0 ? undefined : number;
        checkSeason(world, mobile);
      },
      checkSeason() {
        const mobile = mobileBehind(this);
        checkSeason(world, mobile);
      },
      checkLight(force) {
        const mobile = mobileBehind(this);
        return checkLight(world, mobile, force === true);
      },
      pointAt(at) {
        const mobile = mobileBehind(this);
        const client = mobile.client;
        if (!client) return;
        const serial = at && 'serial' in at ? (at as Being).serial : 0;
        client.send(questArrow(at !== undefined, at?.x ?? 0, at?.y ?? 0, serial, client.version));
      },
      setHits(hits) {
        const mobile = mobileBehind(this);
        if (Number.isNaN(hits)) return;
        mobile.hits = Math.min(mobile.hitsMax, Math.max(0, Math.round(hits)));
        if (!mobile.npc) world.changes.character(mobile.serial);
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
          viewer.client?.send(hitsUpdate(mobile, viewer === mobile));
      },
      setStam(stam) {
        const mobile = mobileBehind(this);
        if (Number.isNaN(stam)) return;
        mobile.stam = Math.min(mobile.stamMax, Math.max(0, Math.floor(stam)));
        mobile.client?.send(stamUpdate(mobile));
      },
      setVitalsQuietly(vitals) {
        const mobile = mobileBehind(this);
        if (vitals.hits !== undefined) mobile.hits = vitals.hits;
        if (vitals.stam !== undefined) mobile.stam = vitals.stam;
        if (vitals.mana !== undefined) mobile.mana = vitals.mana;
      },
      setFighting(other) {
        const mobile = mobileBehind(this);
        const them = system.mobileOf(other);
        if (them) {
          mobile.combatant = them;
          mobile.client?.send(attackTarget(them.serial));
        } else {
          if (mobile.combatant) mobile.client?.send(attackTarget(0));
          mobile.combatant = undefined;
        }
      },
      get weapon() {
        const mobile = mobileBehind(this);
        const npc = mobile.npc;
        // What a creature fights with is its own: teeth and claws, or for one that fights from a distance, what it throws or shoots. It needs no arrows.
        if (npc) {
          // A creature made stronger than its kind hits so much harder.
          const more = npc.boost?.damage ?? 0;
          // One given harm of its own (a trained pet) has that in place of its kind's.
          const [least, most] = npc.damage ?? npc.definition.damage;
          // One given a reach of its own (an Eodon tribesman with a bow) shoots so, whatever its kind does.
          const ranged = npc.ranged ?? npc.definition.ranged;
          return {
            skill: 'Wrestling',
            damage: [least + more, most + more] as const,
            speed: 0,
            ...(ranged ? { ranged: { ...ranged, ammo: 0 } } : {}),
          };
        }
        for (const layer of [Layer.oneHanded, Layer.twoHanded]) {
          const held = world.items.equippedOn(mobile.serial, layer);
          const weapon = held && world.weaponOf(held);
          if (!held || !weapon) continue;
          return {
            skill: SKILL_NAMES[weapon.skill] ?? 'Wrestling',
            damage: weapon.damage,
            speed: weapon.speed,
            thing: system.thing(held),
            ...(weapon.action !== undefined ? { action: weapon.action } : {}),
            ...(weapon.hitSound !== undefined ? { hitSound: weapon.hitSound } : {}),
            ...(weapon.missSound !== undefined ? { missSound: weapon.missSound } : {}),
            ...(weapon.axe ? { axe: true } : {}),
            ...(weapon.ranged ? { ranged: weapon.ranged } : {}),
            ...(weapon.aos ? { aos: weapon.aos } : {}),
          };
        }
        // Bare hands: from Age of Shadows on, 1 to 6 at speed 50; from Mondain's Legacy a swing of two and a half seconds.
        return {
          skill: 'Wrestling',
          damage: [1, 8] as const,
          speed: 30,
          action: 31,
          aos: {
            damage: [1, 6] as const,
            speed: 50,
            abilities: ['Disarm', 'ParalyzingBlow'] as const,
            ml: { damage: [1, 6] as const, seconds: 2.5 },
          },
        };
      },
      get natural() {
        const mobile = mobileBehind(this);
        const npc = mobile.npc;
        if (!npc) return undefined;
        // The same for every creature of the kind, but for one with something of its own (a paragon, a trained pet).
        if (npc.boost || npc.damageTypes || npc.abilities) return system.naturalOf(mobile);
        let kept = system.naturals.get(npc.definition);
        if (kept?.kind !== npc.kind) {
          const natural = system.naturalOf(mobile);
          // Shared by them all, so nobody's to change.
          if (natural)
            for (const part of [natural.resists, natural.stats, natural.abilities, natural])
              Object.freeze(part);
          kept = { kind: npc.kind, natural };
          system.naturals.set(npc.definition, kept);
        }
        return kept.natural;
      },
      get shieldRating() {
        const mobile = mobileBehind(this);
        return shieldOf(world, mobile) ? shieldRating(world, mobile) : undefined;
      },
      armourAt(part) {
        const mobile = mobileBehind(this);
        return armourAt(world, mobile, part);
      },
      get armourValue() {
        const mobile = mobileBehind(this);
        return armourValue(world, mobile);
      },
      armourPieceAt(part) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return undefined;
        let best: { rating: number; worn: ItemRecord } | undefined;
        for (const layer of HIT_LOCATIONS[part]?.layers ?? []) {
          const worn = world.items.equippedOn(mobile.serial, layer);
          const rating = (worn && world.armourOf(worn)) ?? 0;
          if (worn && rating > (best?.rating ?? 0)) best = { rating, worn };
        }
        return best && system.thing(best.worn);
      },
      get shield() {
        const mobile = mobileBehind(this);
        const held = shieldOf(world, mobile);
        return held && system.thing(held.item);
      },
      get meditationPenalty() {
        const mobile = mobileBehind(this);
        return meditationPenalty(world, mobile);
      },
      get meditationHindered() {
        const mobile = mobileBehind(this);
        return meditationPenalty(world, mobile, false) > 0;
      },
      get movingUntil() {
        const mobile = mobileBehind(this);
        return mobile.movingUntil / 1000;
      },
      get connected() {
        const mobile = mobileBehind(this);
        return mobile.client !== undefined;
      },
      promptThen(then) {
        const mobile = mobileBehind(this);
        const answered = (text: string | undefined): void =>
          void system.run(`${mobile.npc?.kind ?? 'a player'}, on answering a prompt`, () =>
            then(text),
          );
        if (!mobile.client || !here(mobile)) return answered(undefined);
        askPrompt(
          mobile,
          (text) => answered(text),
          () => answered(undefined),
        );
      },
      prompt() {
        return new Promise((resolve) => this.promptThen(resolve));
      },
      pickHue(graphic, then) {
        const mobile = mobileBehind(this);
        if (!mobile.client || !here(mobile)) return;
        askHue(
          mobile,
          graphic & 0xffff,
          (hue) =>
            void system.run(`${mobile.npc?.kind ?? 'a player'}, on picking a colour`, () =>
              then(hue),
            ),
        );
      },
      showBook(book, view) {
        const mobile = mobileBehind(this);
        const client = here(mobile) ? mobile.client : undefined;
        if (!client || !book.exists) return;
        client.send(
          bookHeader(book.serial, view.writable, view.pages.length, view.title, view.author),
        );
        client.send(
          bookPages(
            book.serial,
            view.pages.map((lines, i) => ({ page: i + 1, lines })),
          ),
        );
      },
      showBookPage(book, page, lines) {
        const mobile = mobileBehind(this);
        if (here(mobile) && book.exists)
          mobile.client?.send(bookPages(book.serial, [{ page, lines }]));
      },
      showBoard(board, name) {
        const mobile = mobileBehind(this);
        const item = world.items.get(board.serial);
        const client = here(mobile) ? mobile.client : undefined;
        if (!item || !client) return;
        client.send(boardDisplay(item.serial, name));
        client.send(containerContents(world.items.childrenOf(item.serial), client.version));
      },
      showBoardPost(board, post, view, whole) {
        const mobile = mobileBehind(this);
        const client = here(mobile) ? mobile.client : undefined;
        if (!client || !board.exists || !post.exists) return;
        if (whole)
          client.send(
            boardMessage(
              board.serial,
              post.serial,
              view.poster,
              view.subject,
              view.time,
              view.look,
              view.lines,
            ),
          );
        else
          client.send(
            boardSummary(
              board.serial,
              post.serial,
              view.thread,
              view.poster,
              view.subject,
              view.time,
            ),
          );
      },
      lookIn(container) {
        const mobile = mobileBehind(this);
        const item = world.items.get(container.serial);
        const client = mobile.client;
        if (!item || !client) return;
        client.send(
          containerOpen(item.serial, containerGumpFor(item.itemId, client.version), client.version),
        );
        // What is kept for others in it is not shown (seesItem).
        const seen = world.items.childrenOf(item.serial).filter((one) => seesItem(mobile, one));
        client.send(containerContents(seen, client.version));
        sendRevisions(
          world,
          mobile,
          seen.map((one) => one.serial),
        );
      },
      setAlias(name) {
        const mobile = mobileBehind(this);
        const clean = name?.trim().slice(0, 30);
        mobile.name = clean || mobile.record.name;
      },
      get hue() {
        const mobile = mobileBehind(this);
        return mobile.hue;
      },
      setHue(hue, options) {
        const mobile = mobileBehind(this);
        if (options?.keep && hue !== undefined && !mobile.npc) mobile.record.hue = hue;
        mobile.hue = hue ?? mobile.record.hue;
        if (options?.keep && !mobile.npc) world.changes.character(mobile.serial);
      },
      get master() {
        const mobile = mobileBehind(this);
        const owner =
          mobile.npc?.master === undefined ? undefined : world.mobiles.get(mobile.npc.master);
        return owner ? system.being(owner) : undefined;
      },
      get masterSerial() {
        const mobile = mobileBehind(this);
        return mobile.npc?.master;
      },
      get facing() {
        const mobile = mobileBehind(this);
        return mobile.direction & 7;
      },
      face(direction) {
        const mobile = mobileBehind(this);
        mobile.direction = direction & 7;
        // One no longer in the world is shown to nobody: their clients would draw someone who is not there.
        if (here(mobile)) announceUpdate(world, mobile);
      },
      step(direction, running = false) {
        const mobile = mobileBehind(this);
        if (!here(mobile)) return false;
        // Held fast, by a spell or by staff, nobody takes a step, creatures as players.
        if (mobile.paralyzed) return false;
        const facing = direction & 7;
        let to = world.tryStep(mobile, facing);
        // A creature's step may be barred by a rule (a pet at a quest's gate); a player's is the movement handler's to ask.
        if (
          to &&
          mobile.npc &&
          world.forbidden?.('creatureStep', mobile, { map: mobile.map, ...to }) !== undefined
        )
          to = undefined;
        if (to) moveMobile(world, mobile, to, running ? facing | RUNNING : facing);
        return to !== undefined;
      },
      pathTo(target) {
        const mobile = mobileBehind(this);
        if (!here(mobile)) return undefined;
        // Someone, wherever they are now; or a tile of the map they are on.
        if ('serial' in target) {
          const them = system.mobileOf(target);
          return them ? findPath(world, mobile, them) : undefined;
        }
        return findPath(world, mobile, { x: target.x, y: target.y });
      },
      animate(action, frames) {
        const mobile = mobileBehind(this);
        // A gargoyle's body has its movements numbered as its own frames are, on the ground and in the air.
        const gargoyle = GARGOYLE_BODIES.has(mobile.body);
        const packet = gargoyle
          ? animation(mobile.serial, gargoyleAction(action, mobile.flying), 10)
          : frames === undefined
            ? animation(mobile.serial, action)
            : animation(mobile.serial, action, frames);
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
          viewer.client?.send(packet);
      },
      animateAs(type, action = 0) {
        const mobile = mobileBehind(this);
        const packet = newAnimation(mobile.serial, ANIMATION_TYPES[type], action);
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
          if (viewer.client && supports(viewer.client.version, ProtocolChange.worldItemSA))
            viewer.client.send(packet);
      },
      get flying() {
        const mobile = mobileBehind(this);
        return mobile.flying;
      },
      setFlying(on) {
        const mobile = mobileBehind(this);
        if (mobile.flying === on) return;
        mobile.flying = on;
        if (!here(mobile)) return;
        // Drawn in the air, or on the ground, to everyone who can see them, themselves included.
        mobile.client?.send(mobileUpdate(mobile));
        tellMoved(
          world,
          mobile,
          viewers(mobile).filter((viewer) => viewer !== mobile),
        );
      },
      get overFlightPath() {
        const mobile = mobileBehind(this);
        return world.overFlightPath(mobile.map, mobile.x, mobile.y);
      },
      get canLand() {
        const mobile = mobileBehind(this);
        return world.canFit(mobile.map, mobile.x, mobile.y, mobile.z);
      },
      get ghostBody() {
        const mobile = mobileBehind(this);
        return ghostBodyOf(mobile.race, mobile.female);
      },
      showSwingAt(target) {
        const mobile = mobileBehind(this);
        mobile.client?.send(swingAt(mobile.serial, target.serial));
      },
      showDamage(amount, dealtBy) {
        const mobile = mobileBehind(this);
        const from = system.mobileOf(dealtBy);
        const packet = damageDealt(mobile.serial, amount);
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
          if (viewer === mobile || viewer === from) viewer.client?.send(packet);
      },
      showDeath(corpse) {
        const mobile = mobileBehind(this);
        const packet = deathAnimation(mobile.serial, corpse?.serial ?? 0);
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
          if (viewer !== mobile) viewer.client?.send(packet);
      },
      disrupt() {
        const mobile = mobileBehind(this);
        return disrupt(world, mobile);
      },
      unhide() {
        const mobile = mobileBehind(this);
        return unhide(world, mobile);
      },
      setDead(on) {
        const mobile = mobileBehind(this);
        mobile.dead = on;
        // A creature that stays dead, or comes back, is shown so to everyone near.
        if (mobile.npc && world.mobiles.has(mobile.serial))
          for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y))
            viewer.client?.send(bondedStatus(mobile.serial, on));
      },
      setBody(body, options) {
        const mobile = mobileBehind(this);
        if (options?.keep && body !== undefined && !mobile.npc) mobile.record.body = body;
        mobile.body = body ?? mobile.record.body;
        // A creature's people go by its body (a shopkeeper made a gargoyle on Ter Mur is one).
        if (mobile.npc) mobile.race = raceOfBody(mobile.body);
        if (!mobile.npc) world.changes.character(mobile.serial);
      },
      setRace(race, looks) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return false;
        changeRace(world, mobile, race, looks);
        this.redraw();
        return true;
      },
      setFemale(female) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return false;
        if (mobile.female === female) return true;
        // A disguise goes by what they were, and gives back the hair it hid: it ends first. A shape taken for a while stays.
        const disguises = world.services.get('disguises') as
          | { kind?(who: Being): string | undefined; end?(who: Being, quietly?: boolean): void }
          | undefined;
        system.run('system disguises, end', () => {
          const kind = disguises?.kind?.(this);
          if (kind === 'kit' || kind === 'incognito') disguises?.end?.(this);
        });
        // Someone's own body may be the very shape a spell gave them.
        changeGender(world, mobile, female, disguises?.kind?.(this) === 'polymorph');
        // What they may no longer wear goes into their pack (the "race-equipment" system).
        const gear = world.services.get('race-equipment') as
          { putAway?(who: Being): void } | undefined;
        system.run('system race-equipment, putAway', () => gear?.putAway?.(this));
        this.redraw();
        return true;
      },
      setWarMode(on, tell = true) {
        const mobile = mobileBehind(this);
        const was = mobile.warMode;
        mobile.warMode = on;
        if (tell) mobile.client?.send(warMode(on));
        // A player's ghost in war mode shows itself to the living (game/combat/ghosts.ts), and out of it fades from their sight.
        if (was !== on && mobile.dead && !mobile.npc && world.mobiles.get(mobile.serial) === mobile)
          showChange(world, mobile);
      },
      get warMode() {
        const mobile = mobileBehind(this);
        return mobile.warMode;
      },
      showDeathScreen() {
        const mobile = mobileBehind(this);
        mobile.client?.send(deathStatus());
        mobile.client?.send(warMode(false));
      },
      redraw() {
        const mobile = mobileBehind(this);
        // One no longer in the world is shown to nobody: their clients would draw someone who is not there.
        if (!here(mobile)) return;
        mobile.client?.send(mobileUpdate(mobile));
        sendStatus(world, mobile);
        for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y)) {
          if (!viewer.client) continue;
          // The client keeps the old body unless the mobile is removed first.
          if (viewer !== mobile) viewer.client.send(removeObject(mobile.serial));
          showMobile(world, viewer, mobile);
        }
        // What they see may have changed with them: the dead see ghosts, and the living, risen, no longer do.
        refreshView(world, mobile);
      },
      putBack() {
        const mobile = mobileBehind(this);
        return void putBack(world, mobile);
      },
      closeBank() {
        const mobile = mobileBehind(this);
        return void (mobile.bankOpenAt = undefined);
      },
      cancelPick() {
        const mobile = mobileBehind(this);
        const waiting = mobile.targetRequest;
        mobile.targetRequest = undefined;
        waiting?.onCancel?.();
      },
      get hidden() {
        const mobile = mobileBehind(this);
        return mobile.hidden;
      },
      get poisoned() {
        const mobile = mobileBehind(this);
        return mobile.poison !== undefined;
      },
      get str() {
        const mobile = mobileBehind(this);
        return mobile.str;
      },
      get dex() {
        const mobile = mobileBehind(this);
        return mobile.dex;
      },
      get int() {
        const mobile = mobileBehind(this);
        return mobile.int;
      },
      get body() {
        const mobile = mobileBehind(this);
        return mobile.body;
      },
      get bodyType() {
        const mobile = mobileBehind(this);
        return bodyTypeOf(world.bodyTypes, mobile.body);
      },
      get female() {
        const mobile = mobileBehind(this);
        return mobile.female === true;
      },
      get race() {
        const mobile = mobileBehind(this);
        return mobile.race;
      },
      get invulnerable() {
        const mobile = mobileBehind(this);
        return mobile.npc
          ? mobile.npc.definition.invulnerable === true
          : mobile.record.blessed === true;
      },
      get blessed() {
        const mobile = mobileBehind(this);
        return !mobile.npc && mobile.record.blessed === true;
      },
      setBlessed(on, by) {
        const mobile = mobileBehind(this);
        if (mobile.npc || (mobile.record.blessed === true) === on) return;
        if (on) mobile.record.blessed = true;
        else delete mobile.record.blessed;
        world.changes.character(mobile.serial);
        // Told here, so each change is told once, whichever way it came ([blessed, [set blessed, the panel).
        world.events.emit(on ? 'staff.blessed' : 'staff.unblessed', {
          serial: mobile.serial,
          name: mobile.name,
          ...(by ? { by } : {}),
        });
        if (!here(mobile)) return;
        // Their name's colour is told afresh to everyone who can see them, themselves too.
        tellMoved(world, mobile, viewers(mobile));
      },
      seesHidden(other) {
        const mobile = mobileBehind(this);
        const them = system.mobileOf(other);
        return them !== undefined && seesHidden(mobile, them);
      },
      get seenBy() {
        const mobile = mobileBehind(this);
        return mobile.npc ? [] : [...(mobile.record.seenBy ?? [])];
      },
      setSeenBy(serials) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return;
        const kept = [...new Set(serials.filter((one) => Number.isInteger(one) && one > 0))];
        if (kept.length > 0) mobile.record.seenBy = kept;
        else delete mobile.record.seenBy;
        world.changes.character(mobile.serial);
        // Those near who may now see them, or may no longer, are told so at once.
        if (here(mobile) && mobile.hidden) showChange(world, mobile);
      },
      runCommand(text) {
        const mobile = mobileBehind(this);
        const typed = text.trim();
        return system.runCommand(mobile, typed.startsWith('[') ? typed : `[${typed}`);
      },
      get staffRank() {
        const mobile = mobileBehind(this);
        return mobile.accessLevel;
      },
      get fighting() {
        const mobile = mobileBehind(this);
        return mobile.combatant ? system.being(mobile.combatant) : undefined;
      },
      get armour() {
        const mobile = mobileBehind(this);
        return armourRating(world, mobile);
      },
      get inHands() {
        const mobile = mobileBehind(this);
        return [Layer.oneHanded, Layer.twoHanded]
          .flatMap((layer) => world.items.equippedOn(mobile.serial, layer) ?? [])
          .map((held) => system.thing(held));
      },
      get busy() {
        const mobile = mobileBehind(this);
        return mobile.targetRequest !== undefined;
      },
      get meditating() {
        const mobile = mobileBehind(this);
        return mobile.meditating;
      },
      meditate(on = true) {
        const mobile = mobileBehind(this);
        if (mobile.meditating === on) return;
        mobile.meditating = on;
        if (!mobile.npc && here(mobile))
          world.events.emit('player.meditation', { ...who(mobile), on });
      },
      hide() {
        const mobile = mobileBehind(this);
        return hide(world, mobile);
      },
      reveal(message) {
        const mobile = mobileBehind(this);
        return reveal(world, mobile, message);
      },
      sneak(steps) {
        const mobile = mobileBehind(this);
        return void (mobile.stealthSteps = Math.max(0, Math.floor(steps)));
      },
      get stealthSteps() {
        const mobile = mobileBehind(this);
        return mobile.hidden ? Math.max(0, mobile.stealthSteps) : 0;
      },
      get house() {
        const mobile = mobileBehind(this);
        const here = system.houses?.houseAt(mobile.map, mobile.x, mobile.y);
        return here ? { owner: here.owner } : undefined;
      },
      get besideHouse() {
        const mobile = mobileBehind(this);
        return [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ].some(
          ([dx, dy]) =>
            system.houses?.houseAt(mobile.map, mobile.x + (dx ?? 0), mobile.y + (dy ?? 0)) !==
            undefined,
        );
      },
      tellCliloc(number, over, options = {}) {
        const mobile = mobileBehind(this);
        if (options.affix !== undefined) {
          const graphic =
            over === undefined ? 0xffff : 'graphic' in over ? over.graphic : over.body;
          return void mobile.client?.send(
            clilocAffix(
              number,
              options.affix.text,
              options.affix.before ? Affix.prepend : Affix.append,
              {
                ...(over ? { serial: over.serial, graphic } : {}),
                ...(options.hue !== undefined ? { hue: options.hue } : {}),
                ...(options.args !== undefined ? { args: options.args } : {}),
              },
            ),
          );
        }
        mobile.client?.send(
          over || options.hue !== undefined || options.args !== undefined
            ? clilocMessage(
                number,
                options.hue ?? 0x3b2,
                over?.serial ?? 0xffffffff,
                options.args ?? '',
              )
            : clilocMessage(number),
        );
      },
      get data() {
        const mobile = mobileBehind(this);
        return system.memoryOf(mobile).data;
      },
      get saved() {
        const mobile = mobileBehind(this);
        return mobile.npc ? {} : (mobile.record.props ?? {});
      },
      get map() {
        const mobile = mobileBehind(this);
        return mobile.map;
      },
      get regions() {
        const mobile = mobileBehind(this);
        return system.systems.regionsAt(mobile);
      },
      in(region) {
        const mobile = mobileBehind(this);
        return system.systems.regionsAt(mobile).includes(region);
      },
      skill(name) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        if (typeof id !== 'number') return system.ownSkill(mobile, id) / 10;
        let points = skillPoints(mobile, id);
        for (const mod of mobile.skillMods.values()) if (mod.skill === id) points += mod.points;
        // From Mondain's Legacy a human player is at least passable at everything: any skill
        // counts as 20 points if it is lower. It is not shown, totalled or learnt from.
        if (!mobile.npc && mobile.race === 'human' && atLeast(world.era, 'ml'))
          points = Math.max(points, 20);
        // From Stygian Abyss a gargoyle player is the same at its people's own: Imbuing and
        // Mysticism at 30 (Master Artisan, Mystic Insight) and Throwing at 20 (Deadly Aim).
        if (!mobile.npc && mobile.race === 'gargoyle' && atLeast(world.era, 'sa'))
          points = Math.max(points, GARGOYLE_SKILL_FLOORS[id] ?? 0);
        return points;
      },
      baseSkill(name) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        return typeof id === 'number' ? skillPoints(mobile, id) : system.ownSkill(mobile, id) / 10;
      },
      setSkillMod(source, name, amount) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        if (typeof id !== 'number') return;
        const was = mobile.skillMods.get(source);
        if (amount === undefined) mobile.skillMods.delete(source);
        else mobile.skillMods.set(source, { skill: id, points: amount });
        // The skill window shows the skill with what modifies it: it is told of the change, and of the skill it left.
        // Taking off one that was never laid changes nothing, and tells the client nothing.
        if (was === undefined ? amount !== undefined : was.skill !== id || was.points !== amount) {
          mobile.client?.send(skillUpdate(mobile, id));
          if (was && was.skill !== id) mobile.client?.send(skillUpdate(mobile, was.skill));
        }
      },
      get rawStats() {
        const mobile = mobileBehind(this);
        return { str: mobile.record.str, dex: mobile.record.dex, int: mobile.record.int };
      },
      skillLock(name) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        const lock = typeof id === 'number' ? (mobile.skillLocks[id] ?? 0) : 0;
        return lock === 1 ? 'down' : lock === 2 ? 'locked' : 'up';
      },
      setSkillLock(name, lock) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        if (mobile.npc || typeof id !== 'number') return false;
        mobile.skillLocks[id] = LOCKS.indexOf(checkedLock(lock));
        world.changes.character(mobile.serial);
        mobile.client?.send(skillUpdate(mobile, id));
        return true;
      },
      setStatLock(stat, lock) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return false;
        setStatLock(mobile, ['str', 'dex', 'int'].indexOf(stat), LOCKS.indexOf(checkedLock(lock)));
        world.changes.character(mobile.serial);
        mobile.client?.send(statLocks(mobile));
        return true;
      },
      get statLocks() {
        const mobile = mobileBehind(this);
        const name = (lock: number): 'up' | 'down' | 'locked' =>
          lock === 1 ? 'down' : lock === 2 ? 'locked' : 'up';
        const [str, dex, int] = statLocksOf(mobile);
        return { str: name(str), dex: name(dex), int: name(int) };
      },
      setRawStat(stat, value) {
        const mobile = mobileBehind(this);
        mobile.record[stat] = Math.max(1, Math.round(value));
        world.changes.character(mobile.serial);
        mobile.changed?.(mobile);
        // Only what the stat makes: a rise in the middle of a fight changes nothing else about it.
        mobile[stat] = effectiveStat(mobile, stat);
        if (stat === 'str' && !mobile.npc) mobile.hitsMax = playerHitsMax(mobile);
        if (stat === 'dex') mobile.stamMax = Math.max(1, mobile.dex + mobile.vitalMods.stam);
        if (stat === 'int') mobile.manaMax = Math.max(0, mobile.int + mobile.vitalMods.mana);
        sendStatus(world, mobile);
      },
      get statCap() {
        const mobile = mobileBehind(this);
        return statCapOf(mobile);
      },
      setStatCap(cap) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return;
        mobile.record.props = { ...mobile.record.props, statCap: Math.round(cap) };
        world.changes.character(mobile.serial);
        sendStatus(world, mobile);
      },
      checkSkill(name, chance, about) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        // A chance below nothing is too hard to try and one of 1 or more no challenge: neither teaches, so both are passed on as they are.
        const odds = Number.isNaN(chance) ? 0 : chance;
        return typeof id === 'number'
          ? checkSkill(world, mobile, id, odds, about ? { serial: about.serial } : undefined)
          : system.checkOwnSkill(mobile, id, odds);
      },
      skillCap(name) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        return typeof id === 'number' ? skillCapOf(mobile, id) / 10 : 100;
      },
      get totalSkillCap() {
        const mobile = mobileBehind(this);
        return totalSkillCapOf(mobile) / 10;
      },
      setTotalSkillCap(points, options) {
        const mobile = mobileBehind(this);
        if (mobile.npc || Number.isNaN(points)) return;
        const props = { ...mobile.record.props };
        // What the game's own rules give takes the place of nothing a script has set.
        if (options?.usual && props['ownTotalSkillCap'] === true) return;
        const tenths = Math.round(Math.min(MOST_CAP, Math.max(1, points ?? 700)) * 10);
        if (tenths === 7000) delete props['totalSkillCap'];
        else props['totalSkillCap'] = tenths;
        if (options?.usual || points === undefined) delete props['ownTotalSkillCap'];
        else props['ownTotalSkillCap'] = true;
        mobile.record.props = props;
        world.changes.character(mobile.serial);
      },
      mayRename(who) {
        return system.mayRename(mobileBehind(this), mobileBehind(who));
      },
      waitBeforeSkill(seconds) {
        const mobile = mobileBehind(this);
        mobile.nextSkillAt = system.deps.loop.now() + Math.max(0, seconds) * 1000;
      },
      get skillReadyAt() {
        const mobile = mobileBehind(this);
        return mobile.nextSkillAt / 1000;
      },
      setSkillCap(name, points) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        if (typeof id !== 'number' || Number.isNaN(points)) return;
        // A creature's are its own, not saved: a trained pet's, which its script gives it again.
        if (mobile.npc) {
          const tenths = Math.round(Math.min(120, Math.max(100, points)) * 10);
          const caps = { ...mobile.npc.skillCaps };
          if (tenths === SKILL_CAP) delete caps[id];
          else caps[id] = tenths;
          mobile.npc.skillCaps = caps;
          npcs.mark(mobile);
          return;
        }
        const caps = {
          ...((mobile.record.props?.['skillCaps'] as Record<string, number> | undefined) ?? {}),
          [String(id)]: Math.round(Math.min(MOST_CAP, Math.max(0, points)) * 10),
        };
        mobile.record.props = { ...mobile.record.props, skillCaps: caps };
        world.changes.character(mobile.serial);
        mobile.client?.send(skillList(mobile));
      },
      setSkill(name, points) {
        const mobile = mobileBehind(this);
        const id = system.skillId(name);
        if (typeof id === 'number') setSkill(world, mobile, id, points);
        else
          system.setOwnSkill(
            mobile,
            id,
            Math.round(
              Math.min(system.ownSkills.get(id)?.kind.script.cap ?? 100, 100, Math.max(0, points)) *
                10,
            ),
          );
      },
      get spells() {
        const mobile = mobileBehind(this);
        if (mobile.npc) return [];
        const fresh = system.newSpells().map((spell) => spell.key);
        const learnt = Array.isArray(mobile.record.props?.['spells'])
          ? (mobile.record.props['spells'] as unknown[])
          : [];
        return mobile.accessLevel > 0 ? fresh : fresh.filter((key) => learnt.includes(key));
      },
      knows(name) {
        return this.spells.includes(name.trim().toLowerCase());
      },
      learn(name) {
        const mobile = mobileBehind(this);
        const key = system.newSpell(name);
        if (mobile.npc) return false;
        const learnt = Array.isArray(mobile.record.props?.['spells'])
          ? (mobile.record.props['spells'] as unknown[]).filter(
              (k): k is string => typeof k === 'string',
            )
          : [];
        if (learnt.includes(key)) return false;
        mobile.record.props = { ...mobile.record.props, spells: [...learnt, key] };
        world.changes.character(mobile.serial);
        return true;
      },
      forget(name) {
        const mobile = mobileBehind(this);
        const key = name.trim().toLowerCase();
        const learnt = Array.isArray(mobile.record?.props?.['spells'])
          ? (mobile.record.props['spells'] as unknown[])
          : [];
        if (mobile.npc || !learnt.includes(key)) return false;
        mobile.record.props = { ...mobile.record.props, spells: learnt.filter((k) => k !== key) };
        world.changes.character(mobile.serial);
        return true;
      },
      send(packet) {
        const mobile = mobileBehind(this);
        if (packet.length > 0 && here(mobile)) mobile.client?.send(Buffer.from(packet));
      },
      showPaperdoll(of) {
        const mobile = mobileBehind(this);
        const shown = mobileBehind(of);
        if (here(mobile) && here(shown)) mobile.client?.send(paperdollFor(world, mobile, shown));
      },
      showProfile(of, shown) {
        const mobile = mobileBehind(this);
        if (here(mobile))
          mobile.client?.send(
            profilePacket(
              shown.writable ? of.serial : 0,
              shown.header.slice(0, 120),
              shown.body,
              shown.footer,
            ),
          );
      },
      chat(number, param1 = '', param2 = '', from) {
        const mobile = mobileBehind(this);
        if (!here(mobile) || mobile.npc) return;
        mobile.client?.send(chatMessage(number & 0xffff, param1, param2, from ? 'ENU' : ''));
      },
      get frozen() {
        const mobile = mobileBehind(this);
        return mobile.frozen;
      },
      setFrozen(on, by = '') {
        const mobile = mobileBehind(this);
        const was = mobile.frozen;
        mobile.setFrozen(on, by);
        if (mobile.frozen === was || !here(mobile)) return;
        // Shown afresh, frozen or free, to everyone who can see them.
        tellMoved(world, mobile, viewers(mobile));
      },
      logOut() {
        const mobile = mobileBehind(this);
        if (mobile.npc || !here(mobile)) return;
        // Ended normally once what was last sent (a kick's words, the camping message) has gone,
        // rather than reset, so the client is not cut off mid-packet.
        const client = mobile.client;
        if (client?.closeAfterSend) client.closeAfterSend();
        else client?.close?.();
      },
      showMap(map, view) {
        const mobile = mobileBehind(this);
        const client = here(mobile) ? mobile.client : undefined;
        if (!client || !map.exists) return;
        client.send(
          mapDetails(map.serial, view.bounds, view.width, view.height, view.facet, client.version),
        );
        client.send(mapCommand(map.serial, 5, 0, 0, 0));
        for (const pin of view.pins ?? []) client.send(mapCommand(map.serial, 1, 0, pin.x, pin.y));
        client.send(mapCommand(map.serial, 7, view.editable ? 1 : 0, 0, 0));
      },
      cast(name, options = {}) {
        const mobile = mobileBehind(this);
        const wanted = name.trim().toLowerCase();
        // By its own name, or by the name of the book's spell whose place it has taken.
        const id =
          system.spells.get(wanted)?.id ??
          [...system.spells.values()].find((spell) => spell.replaced === wanted)?.id;
        const magic = world.services.get('magic') as
          | {
              cast?(
                caster: Being,
                id: number,
                scroll: Thing | undefined,
                options: {
                  granted?: boolean;
                  free?: boolean;
                  at?: Picked;
                  charged?: Thing;
                  wand?: Thing;
                },
              ): void;
            }
          | undefined;
        if (id === undefined || !magic?.cast || !here(mobile)) return false;
        const before = mobile.castTimer;
        // What it is aimed at, if that is already chosen, as a click would have picked it.
        const aim = options.at;
        const at: Picked | undefined =
          aim === undefined
            ? undefined
            : !('serial' in aim)
              ? { spot: { x: aim.x, y: aim.y, z: aim.z ?? mobile.z } }
              : 'graphic' in aim
                ? { thing: aim }
                : { being: aim };
        magic.cast(this, id, options.scroll, {
          granted: true,
          free: options.free === true,
          ...(at ? { at } : {}),
          ...(options.charged ? { charged: options.charged } : {}),
          ...(options.wand ? { wand: options.wand } : {}),
        });
        // Begun if the casting clock is now running; otherwise they have been told why not.
        return mobile.castTimer !== undefined && mobile.castTimer !== before;
      },
      showThen(window, then) {
        const mobile = mobileBehind(this);
        // What is done with the answer is the script's, and so is its going wrong.
        const answered = (given: WindowAnswer | undefined): void =>
          void system.run(`${mobile.npc?.kind ?? 'a player'}, on answering a window`, () =>
            then(given),
          );
        if (!mobile.client || !here(mobile)) {
          if (system.answersUnshown(mobile)) answered(undefined);
          return () => undefined;
        }
        // As big as the packet the client is sent allows; a window bigger throws, and nothing is shown.
        const { layout, buttons, entries, checks, switches, properties } = canvasLayout(
          window,
          mobile.client.version,
        );
        // The things whose properties the window shows: their lists go first, wherever the things are.
        if (properties.length > 0) sendLists(world, mobile, properties);
        const kind =
          window.kind !== undefined
            ? 0x5000 + Math.min(0xffff, Math.max(1, Math.round(window.kind)))
            : WINDOW_GUMP;
        const at = window.at
          ? { x: Math.round(window.at[0]), y: Math.round(window.at[1]) }
          : undefined;
        return system.ask(
          mobile,
          kind,
          layout,
          (answer) => {
            const button = answer && buttons.get(answer.button);
            if (!answer || button === undefined) return answered(undefined);
            const text: Record<string, string> = {};
            entries.forEach((key, i) => void (text[key] = (answer.text.get(i + 1) ?? '').trim()));
            answered({
              button,
              text,
              checked: checks.filter((_key, i) => answer.switches.includes(switches[i]!)),
            } satisfies WindowAnswer);
          },
          at,
        );
      },
      show(window) {
        return new Promise((resolve) => this.showThen(window, resolve));
      },
      get gold() {
        const mobile = mobileBehind(this);
        return carriedGold(world, mobile);
      },
      save(key, value) {
        const mobile = mobileBehind(this);
        if (mobile.npc) return;
        const props = { ...mobile.record.props };
        if (value === undefined) delete props[key];
        else props[key] = value;
        mobile.record.props = props;
        world.changes.character(mobile.serial);
      },
      pay(amount) {
        const mobile = mobileBehind(this);
        const owed = Math.round(amount);
        const purse = goldIn(world, world.items.equippedOn(mobile.serial, Layer.backpack));
        // (A sum that is no number is refused with the rest: it is not less than nothing, nor more than they have.)
        if (!(owed >= 0) || purse.total < owed) return false;
        let left = owed;
        for (const pile of purse.piles) {
          if (left <= 0) break;
          const taken = Math.min(left, pile.amount);
          left -= taken;
          if (taken === pile.amount) removeItem(world, pile);
          else {
            world.items.setAmount(pile, pile.amount - taken);
            announceItem(world, pile);
          }
        }
        sendStatus(world, mobile);
        return true;
      },
      get account() {
        const mobile = mobileBehind(this);
        return mobile.npc ? undefined : system.server?.accountOf?.(mobile.serial);
      },
      pickPlacement(multi, offset, then) {
        const mobile = mobileBehind(this);
        const answered = (spot: Required<Spot> | undefined): void =>
          void system.run(`${mobile.npc?.kind ?? 'a player'}, on placing`, () => then(spot));
        if (!mobile.client || !here(mobile)) return answered(undefined);
        askPlacement(
          mobile,
          multi,
          offset,
          (answer) => answered({ map: mobile.map, x: answer.x, y: answer.y, z: answer.z }),
          () => answered(undefined),
        );
      },
      pickThen(then, prompt, options = {}) {
        const mobile = mobileBehind(this);
        // What is done with the answer is the script's, and so is its going wrong.
        const answered = (picked: Picked | undefined): void =>
          void system.run(`${mobile.npc?.kind ?? 'a player'}, on picking`, () => then(picked));
        if (!mobile.client || !here(mobile)) return answered(undefined);
        if (prompt) mobile.client.send(systemMessage(prompt));
        askTarget(
          mobile,
          {
            location: options.ground !== false && options.mood === undefined,
            ...(options.mood ? { mood: options.mood } : {}),
          },
          (answer) => {
            // Every spot says its map: one who has gone to another facet between two clicks (a staff member's two
            // corners) is not taken to have clicked twice on the same one.
            const them = world.mobiles.get(answer.serial);
            if (them)
              return answered({
                being: system.being(them),
                spot: { map: them.map, x: them.x, y: them.y, z: them.z },
              });
            const it = answer.serial ? world.items.get(answer.serial) : undefined;
            if (it) {
              const root = world.items.rootOf(it);
              return answered({
                thing: system.thing(it),
                // Lying on the ground, at its own height (an upper floor's, a table's); in a box on the ground, the box's
                // spot, its height left to where one can stand there.
                spot:
                  it.place.kind === 'world'
                    ? { map: it.place.map, x: it.place.x, y: it.place.y, z: it.place.z }
                    : root?.kind === 'world'
                      ? { map: root.map, x: root.x, y: root.y }
                      : { map: mobile.map, x: answer.x, y: answer.y, z: answer.z },
              });
            }
            answered(
              answer.serial
                ? undefined
                : { spot: { map: mobile.map, x: answer.x, y: answer.y, z: answer.z } },
            );
          },
          () => answered(undefined),
        );
      },
      pick(prompt, options) {
        return new Promise((resolve) => this.pickThen(resolve, prompt, options));
      },
      get kind() {
        const mobile = mobileBehind(this);
        return mobile.npc?.kind ?? '';
      },
      get home() {
        const mobile = mobileBehind(this);
        return mobile.npc
          ? { ...mobile.npc.home, z: mobile.z }
          : { x: mobile.x, y: mobile.y, z: mobile.z };
      },
      get range() {
        const mobile = mobileBehind(this);
        return mobile.npc?.range ?? 0;
      },
      get roams() {
        return mobileBehind(this).npc?.roams === true;
      },
      get spawner() {
        const mobile = mobileBehind(this);
        return mobile.npc?.spawner;
      },
      setMaster(master) {
        const mobile = mobileBehind(this);
        const npc = mobile.npc;
        if (!npc) return;
        if (master !== undefined) npc.master = typeof master === 'number' ? master : master.serial;
        else delete npc.master;
        world.servingChanged(mobile);
        // Its spawner makes another in its place: one with a master is nobody's to count.
        if (master !== undefined && npc.spawner !== undefined) {
          (
            world.services.get('creatures') as
              { leftSpawner?(creature: Creature): void } | undefined
          )?.leftSpawner?.(this);
          npc.spawner = undefined;
        }
        npcs.mark(mobile);
      },
      get summoned() {
        const mobile = mobileBehind(this);
        return mobile.npc?.summoned === true;
      },
      setSummoned(on) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        mobile.npc.summoned = on;
        world.servingChanged(mobile);
        // What is summoned is not saved.
        if (on) npcs.setPassing(mobile, true);
      },
      get passing() {
        const mobile = mobileBehind(this);
        return mobile.npc !== undefined && npcs.isPassing(mobile);
      },
      setPassing(on) {
        const mobile = mobileBehind(this);
        npcs.setPassing(mobile, on);
      },
      get boost() {
        const mobile = mobileBehind(this);
        return mobile.npc?.boost;
      },
      setBoost(boost) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        if (boost) mobile.npc.boost = { ...boost };
        else delete mobile.npc.boost;
        npcs.mark(mobile);
      },
      setDamage(damage) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        if (damage)
          mobile.npc.damage = [
            Math.max(0, Math.round(damage[0])),
            Math.max(0, Math.round(Math.max(damage[0], damage[1]))),
          ];
        else delete mobile.npc.damage;
        npcs.mark(mobile);
      },
      setDamageTypes(kinds) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        if (kinds) mobile.npc.damageTypes = { ...kinds };
        else delete mobile.npc.damageTypes;
        npcs.mark(mobile);
      },
      get abilities() {
        const mobile = mobileBehind(this);
        return system.abilitiesFor(mobile);
      },
      setAbilities(abilities) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        if (abilities) mobile.npc.abilities = [...abilities];
        else delete mobile.npc.abilities;
      },
      setRanged(ranged) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        if (ranged) mobile.npc.ranged = { range: ranged.range, effect: ranged.effect };
        else delete mobile.npc.ranged;
        npcs.mark(mobile);
      },
      setHome(at, range) {
        const mobile = mobileBehind(this);
        const npc = mobile.npc;
        if (!npc) return;
        npc.home = { x: at?.x ?? mobile.x, y: at?.y ?? mobile.y };
        if (range !== undefined) npc.range = Math.max(0, Math.floor(range));
        delete npc.roams;
        npcs.mark(mobile);
      },
      rename(name) {
        const mobile = mobileBehind(this);
        // The client's packets that have room for thirty letters of a name (the status bar, who said a line) are cut
        // as they are written; where a name is shown as words (over a head, in a tooltip) it is shown whole.
        const clean = name
          .replace(/[\u0000-\u001f]/g, '')
          .trim()
          .slice(0, 80);
        if (!mobile.npc || !clean) return;
        mobile.name = clean;
        this.showAfresh();
      },
      get title() {
        const mobile = mobileBehind(this);
        return mobile.npc ? system.memoryOf(mobile).title : undefined;
      },
      setTitle(title) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        const memory = system.memoryOf(mobile);
        const clean = title
          ?.replace(/[\u0000-\u001f]/g, '')
          .trim()
          .slice(0, 80);
        if ((clean || undefined) === memory.title) return;
        if (clean) memory.title = clean;
        else delete memory.title;
        npcs.mark(mobile);
        this.showAfresh();
      },
      get noKillAwards() {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return false;
        return (
          system.memory.get(mobile)?.noKillAwards ??
          system.scriptSays(mobile, 'noKillAwards') === true
        );
      },
      setNoKillAwards(on) {
        const mobile = mobileBehind(this);
        if (!mobile.npc) return;
        const memory = system.memoryOf(mobile);
        if (on === undefined) delete memory.noKillAwards;
        else memory.noKillAwards = on;
        npcs.mark(mobile);
      },
      setName(name) {
        const mobile = mobileBehind(this);
        const clean = name
          .replace(/[\u0000-\u001f]/g, '')
          .trim()
          .slice(0, 30);
        if (!clean || clean === mobile.name) return;
        mobile.name = clean;
        // A player's character keeps it: it is saved with them.
        if (!mobile.npc && world.characters.get(mobile.serial)) {
          mobile.record.name = clean;
          world.changes.character(mobile.serial);
        }
        this.showAfresh();
      },
      get target() {
        const mobile = mobileBehind(this);
        return mobile.combatant ? system.being(mobile.combatant) : undefined;
      },
      is(other) {
        const mobile = mobileBehind(this);
        return other?.serial === mobile.serial;
      },
      distanceTo(to) {
        const mobile = mobileBehind(this);
        // Another map is no distance that can be walked: nothing there is within any range.
        const map = (to as { map?: number }).map;
        return map !== undefined && map !== mobile.map ? Infinity : tiles(mobile, to);
      },
      canSee(other) {
        const mobile = mobileBehind(this);
        // A thing: a clear line from their eyes to its middle (or to who carries it).
        if (!('isPlayer' in other)) {
          const item = world.items.get(other.serial);
          return item !== undefined && world.sees(mobile, item);
        }
        const them = system.mobileOf(other);
        return (
          them !== undefined &&
          them.map === mobile.map &&
          canSee(mobile, them, world) &&
          world.sees(mobile, them)
        );
      },
      tell(text) {
        const mobile = mobileBehind(this);
        const numbered = wordsByNumber(text);
        if (!numbered) return void mobile.client?.send(systemMessage(text));
        if (numbered.cliloc > 0)
          mobile.client?.send(clilocMessage(numbered.cliloc, 0x3b2, 0xffffffff, numbered.args));
      },
      damage(amount, by) {
        const mobile = mobileBehind(this);
        if (here(mobile) && amount > 0)
          combat.damage(mobile, Math.round(amount), system.mobileOf(by));
      },
      heal(amount, by) {
        const mobile = mobileBehind(this);
        if (!here(mobile) || mobile.dead || !(amount > 0)) return;
        // What the shard's systems make of it (a berserk rage blocks some, game/features/cleanup-britannia/index.ts).
        const healed = world.adjusted ? world.adjusted('heal', mobile, undefined, amount) : amount;
        if (!(healed > 0)) return;
        const before = mobile.hits;
        combat.setHits(mobile, mobile.hits + Math.round(healed));
        // The systems hear of what it truly mended, and by whom (onHeal).
        system.systems.healed(mobile, mobile.hits - before, system.mobileOf(by));
      },
      poison(level, by) {
        const mobile = mobileBehind(this);
        return here(mobile) && afflictions.poison(mobile, level, system.mobileOf(by));
      },
      cure(by) {
        const mobile = mobileBehind(this);
        return afflictions.cure(mobile, system.mobileOf(by) ?? 'staff');
      },
      slay(by) {
        const mobile = mobileBehind(this);
        if (here(mobile) && !mobile.dead) combat.kill(mobile, system.mobileOf(by));
      },
      lightning() {
        const mobile = mobileBehind(this);
        if (absent(mobile)) return;
        const packet = graphicEffect({
          kind: EffectKind.lightning,
          source: mobile.serial,
          target: mobile.serial,
          graphic: 0,
          from: mobile,
          to: mobile,
          speed: 0,
          duration: 0,
        });
        for (const viewer of viewers(mobile)) viewer.client?.send(packet);
      },
      paralyze(seconds) {
        const mobile = mobileBehind(this);
        if (here(mobile)) afflictions.paralyze(mobile, seconds * 1000);
      },
      refresh(amount) {
        const mobile = mobileBehind(this);
        if (!here(mobile) || mobile.dead || !(amount > 0)) return;
        mobile.stam = Math.min(mobile.stamMax, mobile.stam + Math.round(amount));
        mobile.client?.send(stamUpdate(mobile));
      },
      drainMana(amount) {
        const mobile = mobileBehind(this);
        const taken = Math.min(mobile.mana, Math.max(0, Math.round(amount)));
        if (!(taken > 0)) return 0;
        mobile.mana -= taken;
        mobile.client?.send(manaUpdate(mobile));
        combat.recover(mobile);
        return taken;
      },
      effect(graphic, options = {}) {
        const mobile = mobileBehind(this);
        if (absent(mobile)) return;
        const packet = graphicEffect({
          kind: EffectKind.fixedOnObject,
          source: mobile.serial,
          target: mobile.serial,
          graphic,
          from: mobile,
          to: mobile,
          speed: options.speed ?? 10,
          duration: options.duration ?? 16,
        });
        for (const viewer of viewers(mobile)) viewer.client?.send(packet);
      },
      sound(id) {
        const mobile = mobileBehind(this);
        if (absent(mobile)) return;
        const packet = sound(id, mobile);
        for (const viewer of viewers(mobile)) viewer.client?.send(packet);
      },
      moveTo(spot) {
        const mobile = mobileBehind(this);
        if (!here(mobile)) return false;
        const z = world.standableZ(mobile.map, spot.x, spot.y);
        if (z === undefined) return false;
        if (mobile.npc) {
          announceDeparture(world, mobile);
          world.relocate(mobile, { x: spot.x, y: spot.y, z });
          announceArrival(world, mobile);
        } else system.deps.teleport(mobile, { x: spot.x, y: spot.y, z });
        return true;
      },
      give(what, amount = 1) {
        const mobile = mobileBehind(this);
        const pack = world.items.equippedOn(mobile.serial, Layer.backpack);
        const made =
          pack &&
          system.createItem(
            what,
            {
              kind: 'container',
              parent: pack.serial,
              x: 44 + Math.floor(Math.random() * 100),
              y: 65 + Math.floor(Math.random() * 60),
            },
            amount,
          );
        return made ? system.thing(made) : undefined;
      },
      attack(who) {
        const mobile = mobileBehind(this);
        const them = system.mobileOf(who);
        if (them) combat.attack(mobile, them);
      },
      stopFighting() {
        const mobile = mobileBehind(this);
        return combat.stop(mobile);
      },
      say(text, hue = 0x3b2) {
        const mobile = mobileBehind(this);
        const numbered = wordsByNumber(text);
        if (!numbered) return speak(mobile, text, 0, hue);
        if (numbered.cliloc > 0) this.sayCliloc(numbered.cliloc, { args: numbered.args, hue });
      },
      sayCliloc(number, options = {}) {
        const mobile = mobileBehind(this);
        if (absent(mobile)) return;
        const packet = clilocMessage(
          number,
          options.hue ?? 0x3b2,
          mobile.serial,
          options.args ?? '',
        );
        const except = options.except?.serial;
        for (const listener of world.mobilesInRange(mobile.map, mobile.x, mobile.y, 15))
          if (listener.serial !== except) listener.client?.send(packet);
      },
      emote(text) {
        const mobile = mobileBehind(this);
        return speak(mobile, `*${text}*`, 2, 0x23);
      },
      nearby(range) {
        const mobile = mobileBehind(this);
        return world
          .mobilesInRange(mobile.map, mobile.x, mobile.y, range)
          .filter((m) => m !== mobile)
          .sort((a, b) => tiles(a, mobile) - tiles(b, mobile))
          .map((m) => system.being(m));
      },
      prey(range) {
        const mobile = mobileBehind(this);
        return world
          .peopleInRange(mobile.map, mobile.x, mobile.y, range)
          .filter(
            (m) => m.client && !m.dead && !m.hidden && m.accessLevel === 0 && world.sees(mobile, m),
          )
          .sort((a, b) => tiles(a, mobile) - tiles(b, mobile))
          .map((m) => system.being(m));
      },
      spawn(kind, options = {}) {
        const mobile = mobileBehind(this);
        const made: Creature[] = [];
        const key = kind.toLowerCase().replaceAll(' ', '');
        for (let i = 0; i < Math.min(20, options.count ?? 1); i++) {
          // Beside it, on a tile something can stand on; failing that, where it stands itself.
          const near = options.at ?? {
            x: mobile.x + Math.floor(Math.random() * 3) - 1,
            y: mobile.y + Math.floor(Math.random() * 3) - 1,
          };
          const z = world.standableZ(mobile.map, near.x, near.y);
          const at =
            z === undefined
              ? { map: mobile.map, x: mobile.x, y: mobile.y, z: mobile.z }
              : { map: mobile.map, x: near.x, y: near.y, z };
          const helper = npcs.spawn(key, at, undefined, undefined, {
            passing: options.passing === true,
          });
          if (helper) made.push(system.being(helper));
        }
        return made;
      },
      shoot(at, graphic, options = {}) {
        const mobile = mobileBehind(this);
        const them = system.mobileOf(at);
        if (!them) return;
        const packet = graphicEffect({
          kind: EffectKind.moving,
          source: mobile.serial,
          target: them.serial,
          graphic,
          from: mobile,
          to: them,
          speed: options.speed ?? 7,
          duration: 0,
          explodes: options.explodes === true,
        });
        for (const viewer of viewers(mobile)) viewer.client?.send(packet);
      },
      drop(what, amount = 1) {
        const mobile = mobileBehind(this);
        const made = system.createItem(
          what,
          { kind: 'world', map: mobile.map, x: mobile.x, y: mobile.y, z: mobile.z },
          amount,
        );
        return made ? system.thing(made) : undefined;
      },
      order(what, about) {
        const mobile = mobileBehind(this);
        return system.order(mobile, what, system.mobileOf(about));
      },
      after(seconds, then) {
        const mobile = mobileBehind(this);
        const kind = mobile.npc?.kind ?? 'someone';
        // Kept, so that reading the scripts again stops it: what it would run is of the older reading.
        const timer = loop.after(waitMs(seconds), () => {
          system.beingTimers.delete(timer);
          if (here(mobile) && !mobile.dead) system.run(`creature ${kind}, a timer`, then);
        });
        system.beingTimers.set(timer, mobile);
      },
      ready(name, seconds) {
        const mobile = mobileBehind(this);
        const { readyAt } = system.memoryOf(mobile);
        const now = loop.now();
        if (now < (readyAt.get(name) ?? 0)) return false;
        readyAt.set(name, now + seconds * 1000);
        return true;
      },
      remove() {
        const mobile = mobileBehind(this);
        if (mobile.npc) npcs.remove(mobile);
      },
    };
  }

  /**
   * What a skill's name means: the client's number for it, or for a skill the
   * shard adds, the name it is kept under. A name nothing is known by is a
   * mistake in the script.
   */
  private skillId(name: string): number | string {
    const wanted = name.trim().toLowerCase();
    const id = SKILL_NAMES.findIndex((known) => known.toLowerCase() === wanted);
    if (id >= 0) return id;
    if (this.ownSkills.has(wanted)) return wanted;
    throw new Error(`there is no skill called "${name}"`);
  }

  // ---- skills and spells the shard adds ------------------------------------------

  /** A player's standing in one of the shard's own skills, in tenths of a point. They are kept with the character. */
  private ownSkill(mobile: Mobile, key: string): number {
    const kept = mobile.npc
      ? undefined
      : (mobile.record.props?.['skills'] as Record<string, unknown> | undefined)?.[key];
    return typeof kept === 'number' && Number.isFinite(kept) ? kept : 0;
  }

  private setOwnSkill(mobile: Mobile, key: string, tenths: number): void {
    if (mobile.npc) return;
    const kept = (mobile.record.props?.['skills'] as Record<string, unknown> | undefined) ?? {};
    mobile.record.props = { ...mobile.record.props, skills: { ...kept, [key]: tenths } };
    this.deps.world.changes.character(mobile.serial);
  }

  /**
   * Tries one of the shard's own skills, and perhaps improves it, by the rule
   * the client's skills improve by (skills.ts). They do not count toward the
   * cap on the client's skills, which knows nothing of them.
   */
  private checkOwnSkill(mobile: Mobile, key: string, chance: number): boolean {
    // Nothing is learnt from what is too hard to try, nor from what is no challenge at all.
    if (chance < 0) return false;
    if (chance >= 1) return true;
    const success = Math.random() < chance;
    if (mobile.npc || mobile.dead) return success;
    const base = this.ownSkill(mobile, key);
    const cap = Math.round(
      Math.min(100, Math.max(0, this.ownSkills.get(key)?.kind.script.cap ?? 100)) * 10,
    );
    if (base >= cap) return success;
    const name = this.ownSkills.get(key)?.kind.key ?? key;
    const usual =
      base < 100
        ? 1
        : Math.max(0.01, ((1000 - base) / 1000 + (1 - chance) * (success ? 0.5 : 0.2)) / 2);
    const now = this.deps.world.adjusted?.('skillGain', mobile, name, usual) ?? usual;
    if (now >= 1 || (now > 0 && now >= Math.random())) {
      this.setOwnSkill(mobile, key, base + 1);
      // The client's list would show one of its own skills moving; this one is told.
      mobile.client?.send(
        systemMessage(
          `Your skill in ${name} has increased by 0.1. It is now ${((base + 1) / 10).toFixed(1)}.`,
        ),
      );
      this.deps.world.events.emit('skill.gain', {
        serial: mobile.serial,
        name: mobile.name,
        skill: null,
        skillName: name,
        points: (base + 1) / 10,
        was: base / 10,
        gained: 0.1,
      });
    }
    return success;
  }

  /** How many skills the shard adds to the client's own. */
  get ownSkillCount(): number {
    return this.ownSkills.size;
  }

  /** The skills the shard adds, as one player has them, for the window that lists them. */
  ownSkillsOf(who: Being): { name: string; points: number; usable: boolean }[] {
    const mobile = this.mobileOf(who);
    return [...this.ownSkills.entries()].map(([key, { kind }]) => ({
      name: kind.key,
      points: mobile ? this.ownSkill(mobile, key) / 10 : 0,
      usable: kind.script.use !== undefined,
    }));
  }

  /** Has a player use one of the shard's own skills, as choosing one of the client's from its list would. */
  useOwnSkill(who: Being, name: string): void {
    const mobile = this.mobileOf(who);
    const entry = this.ownSkills.get(name.trim().toLowerCase());
    const use = entry?.kind.script.use;
    if (!mobile || !entry || !use) return;
    const tell = (text: string): void => mobile.client?.send(systemMessage(text));
    if (mobile.dead) return tell('You cannot do that while dead.');
    // The one clock every skill shares, and none while a spell is in the making.
    if (this.deps.loop.now() < mobile.nextSkillAt || mobile.castTimer || mobile.spellTarget)
      return tell('You must wait a few moments to use another skill.');
    const forbidden = this.deps.world.forbidden?.('skill', mobile, entry.kind.key);
    if (forbidden !== undefined) return this.being(mobile).tell(forbidden);
    const answer = this.run(`skill ${entry.kind.key}`, () => use(this.being(mobile)));
    mobile.nextSkillAt =
      this.deps.loop.now() +
      Math.max(
        0,
        typeof answer === 'number' && Number.isFinite(answer)
          ? answer
          : (entry.kind.script.delay ?? 10),
      ) *
        1000;
  }

  /** The spells that are not in the book, which players learn and cast from a window. */
  newSpells(): { key: string; words: string; circle: number; reagents: string[] }[] {
    return [...this.spells.values()]
      .filter((spell) => spell.id >= NEW_SPELLS_FROM)
      .map(({ kind }) => ({
        key: kind.key,
        words: kind.script.words,
        circle: kind.script.circle,
        reagents: (kind.script.reagents ?? []).map((r) =>
          typeof r === 'number' ? (nameOfGraphic(r) ?? `0x${r.toString(16)}`) : r,
        ),
      }));
  }

  /** The name a new spell is kept under. One of the book's, or one nobody has described, is a mistake in the script. */
  private newSpell(name: string): string {
    const key = name.trim().toLowerCase();
    const spell = this.spells.get(key);
    if (!spell) throw new Error(`there is no scripted spell called "${name}"`);
    if (spell.id < NEW_SPELLS_FROM)
      throw new Error(
        `the spell "${name}" is in the spellbook, and is learnt as the book's spells are`,
      );
    return key;
  }

  /** A packet has come from a player's client. True if a system took it, and the server is to leave it be. */
  packet(mobile: Mobile, id: number, packet: Uint8Array): boolean {
    return this.systems.packet(mobile, id, packet);
  }

  /** How long a packet is that the server does not know but a system has asked for. */
  packetLength(id: number): number | undefined {
    return this.systems.packetLength(id);
  }

  /**
   * Shows a player a script's window and waits for its answer. A player has
   * one of a kind open at a time: a second window of the same kind closes the
   * first, which is then answered as if it had been closed by hand. Returns a
   * way to take it away unanswered, which is told as a close.
   */
  private ask(
    mobile: Mobile,
    typeId: number,
    layout: GumpLayout,
    answered: (answer: GumpAnswer | undefined) => void,
    at?: { x: number; y: number },
  ): () => void {
    const key = `${mobile.serial}:${typeId}`;
    // The one open is closed first. What its answer shows of the same kind in its turn is closed too, since this one
    // takes its place on the screen: a few times over, and no more for a script that would go round for ever.
    for (let closed = 0; closed < 8; closed++) {
      const open = this.asking.get(key);
      if (!open) break;
      open(undefined);
    }
    let done = false;
    const once = (answer: GumpAnswer | undefined): void => {
      if (done) return;
      done = true;
      if (this.asking.get(key) === once) this.asking.delete(key);
      answered(answer);
    };
    this.asking.set(key, once);
    let serial: number | undefined;
    try {
      serial = showGump(
        mobile,
        typeId,
        layout,
        (answer) => once(answer.button === 0 ? undefined : answer),
        at,
      );
    } catch (error) {
      // Too big for the client's packet: never shown, so never answered.
      done = true;
      if (this.asking.get(key) === once) this.asking.delete(key);
      throw error;
    }
    return () => {
      if (done) return;
      if (serial !== undefined) closeGump(mobile, serial);
      once(undefined);
    };
  }

  /**
   * A player's client is gone (their connection closed, or their character has left the world), and
   * with it every window it showed: each still waiting on an answer is answered as closed, so that no
   * script waits for ever on someone who cannot answer.
   */
  private closeWindows(serial: number): void {
    const theirs = `${serial}:`;
    for (const [key, answer] of [...this.asking]) if (key.startsWith(theirs)) answer(undefined);
  }

  /**
   * Whether a window that cannot be shown, its mobile having no client, is answered as closed. It is,
   * but not without end: a script that shows its window again whenever it is closed would go round
   * for ever on such answers, so after a hundred to one mobile in one tick of the game no more are
   * given, and that is said once.
   */
  private answersUnshown(mobile: Mobile): boolean {
    const tick = this.deps.loop.tick;
    const kept = this.unshown.get(mobile);
    if (!kept || kept.tick !== tick) {
      this.unshown.set(mobile, { tick, count: 1 });
      return true;
    }
    kept.count++;
    if (kept.count === UNSHOWN_ANSWERS + 1)
      this.fail(
        `${mobile.npc?.kind ?? 'a player'}, on answering a window`,
        new Error(
          `a window was shown ${UNSHOWN_ANSWERS} times in one moment to ${mobile.name}, who has no client to see it: a script shows it again each time it is closed, and is told no more`,
        ),
      );
    return kept.count <= UNSHOWN_ANSWERS;
  }

  /**
   * A handle on an item, for scripts. Made each time it is asked for, and small: its item, and
   * behind it the members every such handle shares (`thingMembers`), as a being's are.
   */
  thing(item: ItemRecord): Thing {
    this.ThingHandle ??= thingClass(this.thingMembers());
    return new this.ThingHandle(item);
  }

  /** What every handle on an item can do: made once, and shared by them all. */
  private thingMembers(): Thing {
    const system = this;
    const { world } = this.deps;
    const exists = (item: ItemRecord): boolean => world.items.get(item.serial) === item;
    return {
      engine: system.engine,
      get serial() {
        const item = itemBehind(this);
        return item.serial;
      },
      get exists() {
        const item = itemBehind(this);
        return exists(item);
      },
      get map() {
        const item = itemBehind(this);
        const root = exists(item) ? world.items.rootOf(item) : undefined;
        return root?.kind === 'world'
          ? root.map
          : root?.kind === 'mobile'
            ? world.mobiles.get(root.serial)?.map
            : undefined;
      },
      contents() {
        const item = itemBehind(this);
        return world.items.childrenOf(item.serial).map((inside) => system.thing(inside));
      },
      get madeAs() {
        const item = itemBehind(this);
        return item.data?.kind;
      },
      get isContainer() {
        const item = itemBehind(this);
        return world.traits(item.itemId).container === true;
      },
      get stacks() {
        const item = itemBehind(this);
        return world.traits(item.itemId).stackable === true;
      },
      get clientName() {
        return this.givenName ?? String(this.label);
      },
      isWithin(container) {
        const item = itemBehind(this);
        const outer = world.items.get(container.serial);
        return outer !== undefined && item !== outer && world.items.isWithin(item, outer);
      },
      setAmount(amount) {
        const item = itemBehind(this);
        if (exists(item) && Number.isFinite(amount)) world.items.setAmount(item, amount);
      },
      split(amount) {
        const item = itemBehind(this);
        const share = Math.floor(amount);
        if (!exists(item) || !(share > 0) || share >= item.amount) return undefined;
        world.items.setAmount(item, item.amount - share);
        announceItem(world, item);
        const made = world.items.create(item.itemId, { ...item.place }, share, item.hue);
        if (item.data) world.items.setData(made, structuredClone(item.data));
        announceItem(world, made);
        return system.thing(made);
      },
      get gold() {
        const item = itemBehind(this);
        return goldIn(world, item).total;
      },
      takeGold(amount) {
        const item = itemBehind(this);
        const purse = goldIn(world, item);
        let left = Math.round(amount);
        // (A sum that is no number is refused with the rest.)
        if (!(left >= 0) || purse.total < left) return false;
        for (const pile of purse.piles) {
          if (left <= 0) break;
          const taken = Math.min(pile.amount, left);
          left -= taken;
          if (taken === pile.amount) removeItem(world, pile);
          else {
            world.items.setAmount(pile, pile.amount - taken);
            announceItem(world, pile);
          }
        }
        return true;
      },
      fits(graphic, amount) {
        const item = itemBehind(this);
        const joins =
          world.traits(graphic).stackable &&
          world.items
            .childrenOf(item.serial)
            .some((s) => s.itemId === graphic && s.hue === 0 && s.amount + amount <= MAX_STACK);
        return (
          holdProblem(
            world,
            item,
            { weight: Math.ceil(unitWeight(world, graphic) * amount), items: 1 },
            joins,
          ) === undefined
        );
      },
      canHold(other, by) {
        const item = itemBehind(this);
        const thing = world.items.get(other.serial);
        if (!exists(item) || !thing || thing === item || world.items.isWithin(item, thing))
          return false;
        // Stowed for someone, onto a pile it joins: only what the pile grows by, and no more things.
        const pile =
          by && world.trades.boxAround(item) === undefined
            ? pileFor(world, mobileBehind(by), item, thing)
            : undefined;
        if (pile) return holdProblem(world, item, growthOf(world, pile, thing), true) === undefined;
        return holdProblem(world, item, burdenOf(world, thing)) === undefined;
      },
      add(what, amount = 1, options) {
        const item = itemBehind(this);
        const spot = (): { x: number; y: number } => ({
          x: 44 + Math.floor(Math.random() * 100),
          y: 65 + Math.floor(Math.random() * 60),
        });
        const found = typeof what === 'number' ? { itemId: what } : system.named(what);
        if (!found) return undefined;
        // A thing that does not pile up is simply made: by its name, as `give` makes it, so that a kind that is every thing
        // of its look (a talisman, an elven quiver) is told it has been made.
        if (!world.traits(found.itemId).stackable) {
          const made = system.createItem(
            found.kind ?? (typeof what === 'string' ? what : found.itemId),
            { kind: 'container', parent: item.serial, ...spot() },
            amount,
          );
          if (made && options?.infused !== undefined)
            world.items.setData(made, { ...made.data, infused: options.infused });
          return made && system.thing(made);
        }
        // Things that pile up top up a pile of the very same already there (its kind and its colour) before starting another.
        const hue = found.hue ?? 0;
        // Whole things only, and a count that is no number is none.
        let left = Number.isFinite(amount) ? Math.round(amount) : 0;
        let last: ItemRecord | undefined;
        for (const stack of options?.apart ? [] : world.items.childrenOf(item.serial)) {
          if (left <= 0) break;
          if (
            stack.data?.questItem ||
            stack.itemId !== found.itemId ||
            stack.hue !== hue ||
            stack.data?.kind !== found.kind ||
            stack.data?.infused !== options?.infused ||
            // Nor does something plain go on an exceptional pile (a fine cook's cakes).
            stack.data?.props?.['quality'] !== undefined ||
            stack.amount >= MAX_STACK
          )
            continue;
          const added = Math.min(left, MAX_STACK - stack.amount);
          world.items.setAmount(stack, stack.amount + added);
          announceItem(world, stack);
          left -= added;
          last = stack;
        }
        while (left > 0) {
          const pile = Math.min(left, MAX_STACK);
          let made: ItemRecord | undefined;
          if (found.kind !== undefined)
            made = system.createItem(
              found.kind,
              { kind: 'container', parent: item.serial, ...spot() },
              pile,
            );
          else
            announceItem(
              world,
              (made = world.items.create(
                found.itemId,
                { kind: 'container', parent: item.serial, ...spot() },
                pile,
              )),
            );
          // An infused pile is made so, and piles only with its like.
          if (made && options?.infused !== undefined)
            world.items.setData(made, { ...made.data, infused: options.infused });
          last = made ?? last;
          left -= pile;
        }
        return last && system.thing(last);
      },
      get kind() {
        const item = itemBehind(this);
        return system.itemKind(item)?.key;
      },
      get hue() {
        const item = itemBehind(this);
        return item.hue;
      },
      setHue(hue) {
        const item = itemBehind(this);
        if (item.hue === hue) return;
        world.items.setHue(item, hue);
        announceItem(world, item);
      },
      get shownHue() {
        const item = itemBehind(this);
        return item.data?.shownHue;
      },
      setShownHue(hue) {
        const item = itemBehind(this);
        if (!exists(item) || item.data?.shownHue === hue) return;
        const data = { ...item.data };
        if (hue === undefined) delete data.shownHue;
        else data.shownHue = Math.max(0, Math.min(0xffff, Math.round(hue)));
        world.items.setData(item, data);
        announceItem(world, item);
      },
      get infused() {
        const item = itemBehind(this);
        return item.data?.infused;
      },
      setInfused(what) {
        const item = itemBehind(this);
        if (!exists(item) || item.data?.infused === what) return;
        const data = { ...item.data };
        if (what === undefined) delete data.infused;
        else data.infused = what;
        world.items.setData(item, data);
        announceItem(world, item);
      },
      get questItem() {
        const item = itemBehind(this);
        return item.data?.questItem === true;
      },
      setQuestItem(on) {
        const item = itemBehind(this);
        if (!exists(item) || (item.data?.questItem === true) === on) return;
        const data = { ...item.data };
        if (on) data.questItem = true;
        else delete data.questItem;
        world.items.setData(item, data);
      },
      get graphic() {
        const item = itemBehind(this);
        return item.itemId;
      },
      // An artifact's own name, by the client's number for it (`cliloc` in its data), or its graphic's.
      get label() {
        const item = itemBehind(this);
        const own = item.data?.props?.['cliloc'];
        return typeof own === 'number' ? own : clientLabel(item.itemId);
      },
      get wornOn() {
        const item = itemBehind(this);
        const layer = world.traits(item.itemId).layer;
        return layer >= 1 && layer <= Layer.lastWorn && layer !== Layer.backpack
          ? layer
          : undefined;
      },
      get inside() {
        const item = itemBehind(this);
        return item.place.kind === 'container' ? { x: item.place.x, y: item.place.y } : undefined;
      },
      get givenName() {
        const item = itemBehind(this);
        const kind = system.itemKind(item);
        return item.data?.name ?? (kind && !kind.script.everyOne ? kind.script.name : undefined);
      },
      get ownTooltip() {
        const item = itemBehind(this);
        const ask = system.itemKind(item)?.script.tooltip;
        const lines = ask
          ? system.run(`item ${system.itemKind(item)?.key ?? ''}, tooltip`, () =>
              ask(system.thing(item)),
            )
          : undefined;
        return Array.isArray(lines) ? lines : [];
      },
      get wearers() {
        const item = itemBehind(this);
        const own = system.itemKind(item)?.script;
        const plain = system.wearersOf(item.itemId);
        return {
          race: own?.race ?? plain?.race,
          gargoyles: own?.gargoyles ?? plain?.gargoyles ?? true,
        };
      },
      get arms() {
        const item = itemBehind(this);
        const weapon = world.weaponOf(item);
        if (weapon) {
          return {
            weapon: {
              damage: weapon.damage,
              skill: SKILL_NAMES[weapon.skill] ?? 'Wrestling',
              ranged: weapon.ranged !== undefined,
              speed: weapon.speed,
              strength: weapon.strength,
              range: weapon.ranged?.range ?? 1,
              twoHanded: world.traits(item.itemId).layer === Layer.twoHanded,
              axe: weapon.axe === true,
              aos: weapon.aos,
            },
          };
        }
        const armour = world.armourOf(item);
        if (armour === undefined) return undefined;
        const resists = { physical: 0, fire: 0, cold: 0, poison: 0, energy: 0 };
        const given = world.kindResists?.(item) ?? world.content.resists.get(item.itemId);
        const own = item.data?.props?.['resists'] as
          Partial<Record<keyof typeof resists, number>> | undefined;
        for (const kind of RESIST_KINDS) resists[kind] = (given?.[kind] ?? 0) + (own?.[kind] ?? 0);
        return { armour, resists, meditation: world.content.meditation.get(item.itemId) ?? 1 };
      },
      get container() {
        const item = itemBehind(this);
        const parent =
          exists(item) && item.place.kind === 'container'
            ? world.items.get(item.place.parent)
            : undefined;
        return parent ? system.thing(parent) : undefined;
      },
      get amount() {
        const item = itemBehind(this);
        return item.amount;
      },
      get stackable() {
        const item = itemBehind(this);
        return world.traits(item.itemId).stackable;
      },
      get name() {
        const item = itemBehind(this);
        return (
          item.data?.name ??
          system.itemKind(item)?.script.name ??
          world.tileData?.itemName(item.itemId) ??
          ''
        );
      },
      get data() {
        const item = itemBehind(this);
        return item.data?.props ?? {};
      },
      get weight() {
        const item = itemBehind(this);
        return burdenOf(world, item).weight;
      },
      get holder() {
        const item = itemBehind(this);
        const root = exists(item) ? world.items.rootOf(item) : undefined;
        const holder = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
        return holder ? system.being(holder) : undefined;
      },
      get spot() {
        const item = itemBehind(this);
        return exists(item) && item.place.kind === 'world'
          ? { x: item.place.x, y: item.place.y, z: item.place.z }
          : undefined;
      },
      consume(count = 1) {
        const item = itemBehind(this);
        // Whole things only; fewer than none, or a count that is no number, is not to be had.
        const amount = Math.ceil(count);
        if (!exists(item) || !(amount >= 0) || item.amount < amount) return false;
        // Whoever carries it is lighter for it, and their status bar says so.
        const root = world.items.rootOf(item);
        const carrier = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
        if (item.amount > amount) {
          world.items.setAmount(item, item.amount - amount);
          announceItem(world, item);
        } else removeItem(world, item);
        if (carrier) sendStatus(world, carrier);
        return true;
      },
      remove() {
        const item = itemBehind(this);
        if (exists(item)) removeItem(world, item);
      },
      rename(name) {
        const item = itemBehind(this);
        if (exists(item)) world.items.setData(item, { ...item.data, name: name.slice(0, 60) });
      },
      set(key, value) {
        const item = itemBehind(this);
        if (!exists(item)) return;
        const props = { ...item.data?.props, [key]: value };
        // Set to nothing, it is forgotten.
        if (value === undefined) delete props[key];
        world.items.setData(item, { ...item.data, props });
      },
      say(text, hue = 0x22) {
        const item = itemBehind(this);
        if (!exists(item)) return;
        const root = world.items.rootOf(item);
        const carrier = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
        const where = root?.kind === 'world' ? root : carrier;
        if (!where) return;
        const words = unicodeMessage({
          serial: carrier?.serial ?? item.serial,
          graphic: carrier?.body ?? item.itemId,
          type: 0,
          hue,
          font: 3,
          language: 'ENU',
          name: carrier?.name ?? '',
          text,
        });
        for (const viewer of world.watchersOf(where.map, where.x, where.y))
          viewer.client?.send(words);
      },
      sayCliloc(number, args = '', hue = 0x3b2) {
        const item = itemBehind(this);
        if (!exists(item)) return;
        const root = world.items.rootOf(item);
        const carrier = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
        const where = root?.kind === 'world' ? root : carrier;
        if (!where) return;
        const words = clilocMessage(number, hue, carrier?.serial ?? item.serial, args);
        for (const viewer of world.watchersOf(where.map, where.x, where.y))
          viewer.client?.send(words);
      },
      get hidden() {
        const item = itemBehind(this);
        return item.data?.props?.['hidden'] === true;
      },
      get seenBy() {
        const item = itemBehind(this);
        const kept = item.data?.props?.['seenBy'] as
          { serials?: number[]; until?: number } | undefined;
        return kept?.serials && (kept.until === undefined || Date.now() < kept.until)
          ? [...kept.serials]
          : undefined;
      },
      setSeenBy(serials, untilMs) {
        const item = itemBehind(this);
        if (!exists(item)) return;
        const props = { ...item.data?.props };
        if (serials)
          props['seenBy'] = {
            serials: [...serials],
            ...(untilMs !== undefined ? { until: untilMs } : {}),
          };
        else delete props['seenBy'];
        world.items.setData(item, { ...item.data, props });
        if (item.place.kind !== 'world') return;
        const { map, x, y } = item.place;
        // On the ground it is shown to those who now see it, and gone from the sight of the rest.
        for (const viewer of world.watchersOf(map, x, y)) {
          if (viewer.accessLevel > 0 || viewer.npc) continue;
          if (seesItem(viewer, item)) showGroundItem(world, viewer, item);
          else viewer.client?.send(removeObject(item.serial));
        }
      },
      setHidden(on) {
        const item = itemBehind(this);
        if (!exists(item) || (item.data?.props?.['hidden'] === true) === on) return;
        const props = { ...item.data?.props };
        if (on) props['hidden'] = true;
        else delete props['hidden'];
        world.items.setData(item, { ...item.data, props });
        if (item.place.kind !== 'world') return;
        const { map, x, y } = item.place;
        // Gone from the sight of all but staff, or shown to them again.
        for (const viewer of world.watchersOf(map, x, y)) {
          if (viewer.accessLevel > 0) continue;
          if (on) viewer.client?.send(removeObject(item.serial));
          else showGroundItem(world, viewer, item);
        }
      },
      get fixed() {
        const item = itemBehind(this);
        return item.fixed === true;
      },
      get named() {
        const item = itemBehind(this);
        return typeof item.data?.name === 'string';
      },
      setFixed(fixed) {
        const item = itemBehind(this);
        if (!exists(item)) return;
        world.items.setFixed(item, fixed);
      },
      place(at) {
        const item = itemBehind(this);
        if (!exists(item)) return false;
        const root = world.items.rootOf(item);
        const where =
          root?.kind === 'world'
            ? root
            : root?.kind === 'mobile'
              ? world.mobiles.get(root.serial)
              : undefined;
        if (where)
          for (const viewer of world.watchersOf(where.map, where.x, where.y))
            viewer.client?.send(removeObject(item.serial));
        // Taken off whoever wore it, who is told as when they take it off themselves (the move tells their gear).
        const wearer =
          item.place.kind === 'equipped' ? world.mobiles.get(item.place.parent) : undefined;
        world.items.move(item, {
          kind: 'world',
          map: at.map ?? where?.map ?? 0,
          x: at.x,
          y: at.y,
          z: at.z ?? 0,
        });
        announceItem(world, item);
        if (wearer) world.itemUnequipped?.(wearer, item);
        return true;
      },
      stow(container, by) {
        const item = itemBehind(this);
        const into = world.items.get(container.serial);
        if (!exists(item) || !into || into === item || world.items.isWithin(into, item))
          return false;
        const wearer =
          item.place.kind === 'equipped' ? world.mobiles.get(item.place.parent) : undefined;
        if (joinPileIn(world, mobileBehind(by), into, item)) {
          if (wearer) world.itemUnequipped?.(wearer, item);
          return true;
        }
        return this.putIn(container);
      },
      putIn(container, at) {
        const item = itemBehind(this);
        const into = world.items.get(container.serial);
        if (!exists(item) || !into || into === item || world.items.isWithin(into, item))
          return false;
        // Gone from wherever it was shown, then shown in the container.
        const root = world.items.rootOf(item);
        const where =
          root?.kind === 'world'
            ? root
            : root?.kind === 'mobile'
              ? world.mobiles.get(root.serial)
              : undefined;
        if (where)
          for (const viewer of world.watchersOf(where.map, where.x, where.y))
            viewer.client?.send(removeObject(item.serial));
        const spot = at ?? {
          x: 44 + Math.floor(Math.random() * 100),
          y: 65 + Math.floor(Math.random() * 60),
        };
        const wearer =
          item.place.kind === 'equipped' ? world.mobiles.get(item.place.parent) : undefined;
        world.items.move(item, { kind: 'container', parent: into.serial, x: spot.x, y: spot.y });
        announceItem(world, item);
        if (wearer) world.itemUnequipped?.(wearer, item);
        return true;
      },
      setHolds(stones) {
        const item = itemBehind(this);
        if (exists(item))
          world.items.setData(item, { ...item.data, holds: Math.max(1, Math.round(stones)) });
      },
      setHoldsItems(count) {
        const item = itemBehind(this);
        if (!exists(item) || Number.isNaN(count)) return;
        const { holdsItems: _was, ...rest } = item.data ?? {};
        world.items.setData(
          item,
          count === undefined
            ? rest
            : { ...rest, holdsItems: Math.min(MOST_HELD, Math.max(1, Math.round(count))) },
        );
      },
      get movable() {
        const item = itemBehind(this);
        return (
          exists(item) &&
          !item.fixed &&
          !world.isFixture?.(item) &&
          !world.corpses.has(item.serial) &&
          item.itemId !== ItemId.corpse
        );
      },
      keep(kept = true) {
        const item = itemBehind(this);
        if (!exists(item)) return;
        const data = { ...item.data, keep: true };
        if (!kept) delete (data as { keep?: boolean }).keep;
        world.items.setData(item, data);
        // Where it is now decides afresh whether it is saved.
        world.items.move(item, item.place);
      },
    };
  }

  // ---- making things --------------------------------------------------------------

  /**
   * Makes an item: a scripted kind by its name, or a plain one by its graphic.
   * A pile of something that stacks is one item; things that do not stack are
   * made one by one, up to twenty, and the first is returned.
   */
  createItem(
    what: string | number,
    place: ItemPlace,
    amount = 1,
    passing = false,
  ): ItemRecord | undefined {
    const { world } = this.deps;
    // A name is a scripted kind, or failing that a plain item the server knows by it.
    const found = typeof what === 'string' ? this.named(what) : { itemId: what };
    if (!found) return undefined;
    const kind = found.kind === undefined ? undefined : this.items.get(found.kind)?.kind;
    // A kind that is every item of its graphic is not written on what is made, but made by its name it is told so all the same.
    const byName =
      typeof what === 'string' ? this.items.get(what.trim().toLowerCase())?.kind : undefined;
    // A plain item's name runs nothing of its own: what it is, is its graphic's.
    const everyOne = kind ?? (byName?.script.plain ? undefined : byName);
    const graphic = found.itemId;
    if (!Number.isInteger(graphic) || graphic < 1 || graphic > 0xffff) return undefined;
    const stackable = world.traits(graphic).stackable;
    const count = Number.isFinite(amount) ? Math.max(1, Math.round(amount)) : 1;
    let first: ItemRecord | undefined;
    for (let i = 0; i < (stackable ? 1 : Math.min(MAX_SEPARATE, count)); i++) {
      const made = world.items.create(
        graphic,
        place,
        stackable ? Math.min(MAX_STACK, count) : 1,
        kind?.script.hue ?? found.hue ?? 0,
        passing || kind?.script.passing === true,
      );
      if (kind)
        world.items.setData(made, {
          kind: kind.key,
          ...(kind.script.name ? { name: kind.script.name } : {}),
        });
      if (everyOne?.script.onCreate)
        this.run(`item ${everyOne.key}, onCreate`, () =>
          everyOne.script.onCreate?.(this.thing(made)),
        );
      announceItem(world, made);
      first ??= made;
    }
    return first;
  }

  // ---- the moments the server tells scripts about ---------------------------------

  /**
   * Puts back the creatures that were saved, as the scripts load: each as it was, its scripts'
   * notes about it with it, and nothing told of it being made (no `onSpawn`). One whose kind is not
   * loaded (its file failed to load, is switched off, is of another era or is gone) is not lost:
   * it waits, its saved row and what it wore and carried kept as they were but out of the world,
   * and is put back at a later reading of the scripts once its kind is there again.
   */
  /**
   * Removes a creature's body, with what is still in it, when its `decaysAt` comes: once for each
   * time it is given, however often asked. A body given a new time goes at that one only.
   */
  private carcassDecays(corpse: ItemRecord): void {
    const at = corpse.data?.decaysAt;
    if (at === undefined || this.carcasses.get(corpse.serial) === at) return;
    this.carcasses.set(corpse.serial, at);
    const { world, loop } = this.deps;
    loop.after(Math.max(0, at - loop.now()), () => {
      if (this.carcasses.get(corpse.serial) === at) this.carcasses.delete(corpse.serial);
      const still = world.items.get(corpse.serial);
      if (still && still.data?.decaysAt === at) removeItem(world, still);
    });
  }

  private restoreCreatures(): Mobile[] {
    const { world, npcs, log } = this.deps;
    const saved = world.savedCreatures;
    if (!saved) return [];
    const back: Mobile[] = [];
    const waiting: SavedCreature[] = [];
    const missing = new Map<string, number>();
    for (const one of saved) {
      // Its kind is not loaded: it waits for it, with what it wore and carried set aside.
      if (!world.content.creatures[one.kind]) {
        waiting.push(one);
        missing.set(one.kind, (missing.get(one.kind) ?? 0) + 1);
        continue;
      }
      // One whose serial is in the world already is a stale copy: the live one owns its row.
      if (world.mobiles.has(one.serial)) {
        this.setAside.delete(one.serial);
        continue;
      }
      const aside = this.setAside.get(one.serial);
      if (aside) world.items.putBack(aside);
      let mobile: Mobile | undefined;
      try {
        mobile = npcs.restore(one);
      } catch (error) {
        log.error(
          `creature ${one.serial} (${one.kind}) could not be put back, and is kept to try again: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      if (!mobile) {
        waiting.push(one);
        continue;
      }
      this.setAside.delete(one.serial);
      const memory = this.memoryOf(mobile);
      const data = one.data ?? {};
      // What a spell or a blow laid on it for a while ("laid …") was to be lifted by a timer, which is not saved: it goes,
      // but for one that keeps its own end (by the game's clock, which runs on) and has not reached it.
      for (const [key, laid] of Object.entries(data)) {
        if (!key.startsWith('laid ')) continue;
        const ends =
          laid && typeof laid === 'object' ? (laid as { ends?: unknown }).ends : undefined;
        if (typeof ends !== 'number' || ends <= this.deps.loop.now() / 1000) delete data[key];
      }
      memory.data = this.watched(mobile, data);
      if (one.title !== undefined) memory.title = one.title;
      if (one.noKillAwards !== undefined) memory.noKillAwards = one.noKillAwards;
      npcs.settled(mobile);
      back.push(mobile);
    }
    world.savedCreatures = waiting.length > 0 ? waiting : undefined;
    const waitingSerials = new Set(waiting.map((one) => one.serial));
    // What a creature wears and carries is on nobody while it waits: it is set aside, kept in the save. What is on a
    // creature that was not saved at all (a save cut short) goes, with what is inside it.
    const astray = [...world.items.all()].filter(
      (item) =>
        item.place.kind === 'equipped' &&
        item.place.parent >= TRANSIENT_MOBILE_BASE &&
        item.place.parent < ITEM_SERIAL_BASE &&
        !world.mobiles.has(item.place.parent),
    );
    for (const item of astray) {
      if (world.items.get(item.serial) !== item || item.place.kind !== 'equipped') continue;
      const wearer = item.place.parent;
      if (waitingSerials.has(wearer)) {
        const aside = this.setAside.get(wearer) ?? [];
        aside.push(...world.items.setAside(item));
        this.setAside.set(wearer, aside);
      } else world.items.delete(item);
    }
    if (back.length > 0) log.info(`creatures: ${back.length} put back as they were saved`);
    if (missing.size > 0)
      log.warn(
        `creatures: ${waiting.length} saved ${waiting.length === 1 ? 'creature is' : 'creatures are'} kept out of the world until ${missing.size === 1 ? 'its kind loads' : 'their kinds load'} (a script that failed, is switched off, is of another era or is gone): ${[...missing].map(([kind, n]) => `${n} ${kind}`).join(', ')}. They stay in the save, with what they wear and carry, and come back when the scripts are read again with their kinds.`,
      );
    return back;
  }

  /**
   * A creature put back from the save: its kind's script is told (`onRestore`), once the systems are up. So is
   * one already in the world as the scripts are read again (not `fromSave`), whose timers that reading stopped;
   * the systems, started afresh, are told only of those from the save.
   */
  private restored(mobile: Mobile, fromSave = true): void {
    if (!this.deps.npcs.npcs.has(mobile)) return;
    const kind = this.creatureKind(mobile);
    if (kind?.script.onRestore)
      this.run(`creature ${kind.key}, onRestore`, () =>
        kind.script.onRestore?.(this.being(mobile)),
      );
    if (fromSave) this.systems.creatureRestored(mobile);
  }

  /** A creature has just been put into the world. */
  spawned(mobile: Mobile): void {
    const kind = this.creatureKind(mobile);
    if (kind?.script.onSpawn)
      this.run(`creature ${kind.key}, onSpawn`, () => kind.script.onSpawn?.(this.being(mobile)));
    this.systems.spawned(mobile);
  }

  /** A creature is thinking, which only happens while a player is near. */
  think(mobile: Mobile): void {
    const kind = this.creatureKind(mobile);
    const own = mobile.npc?.abilities;
    if (!kind && !own) return;
    const script: CreatureScript = kind?.script ?? {};
    const key = kind?.key ?? mobile.npc?.kind ?? '';
    const self = this.being(mobile);
    if (script.onNotice) {
      const { noticed } = this.memoryOf(mobile);
      const now = this.deps.loop.now();
      for (const who of self.prey(NOTICE_RANGE)) {
        if (now - (noticed.get(who.serial) ?? -Infinity) < NOTICE_AGAIN_MS) continue;
        noticed.set(who.serial, now);
        this.run(`creature ${key}, onNotice`, () => script.onNotice?.(self, who));
      }
    }
    if (script.onThink) this.run(`creature ${key}, onThink`, () => script.onThink?.(self));
    const target = self.target;
    if (!target) return;
    for (const ability of own ?? script.abilities ?? []) {
      if (ability.think)
        this.run(`creature ${key}, ${ability.name}`, () => ability.think?.(self, target));
    }
  }

  /** A line of speech that begins like a command. True if a scripted system took it. */
  command(mobile: Mobile, speech: string): boolean {
    return this.systems.command(mobile, speech);
  }

  /** A command run for someone by a script: true only if it was theirs to use and ran (Systems.runCommand). */
  runCommand(mobile: Mobile, speech: string): boolean {
    return this.systems.runCommand(mobile, speech);
  }

  /** The commands scripted systems add that someone of a rank may use, for the server's own list. */
  commandsFor(
    may: (permission: string) => boolean,
  ): { name: string; usage: string; help: string; level: number }[] {
    return this.systems.commandsFor(may);
  }

  /** A player has been put somewhere else at once: the regions they are in may have changed. */
  moved(mobile: Mobile): void {
    this.systems.moved(mobile);
  }

  /** Someone has said something: every system that listens, and every scripted creature in earshot that does, hears it. */
  heard(
    speaker: Mobile,
    text: string,
    keywords: readonly number[] = [],
    garbled?: { text: string; understands(listener: Mobile): boolean },
  ): void {
    this.systems.heard(speaker, text, keywords);
    const { world } = this.deps;
    for (const mobile of world.mobilesInRange(speaker.map, speaker.x, speaker.y, SPEECH_RANGE)) {
      const kind = mobile === speaker ? undefined : this.creatureKind(mobile);
      // A creature hears what it can make of the words: a ghost's are only moans to it, as to any of the living.
      const words = garbled && !garbled.understands(mobile) ? garbled.text : text;
      if (kind?.script.onSpeech)
        this.run(`creature ${kind.key}, onSpeech`, () =>
          kind.script.onSpeech?.(this.being(mobile), this.being(speaker), words),
        );
    }
  }

  /** A player has double-clicked someone, themselves included: true if a system made something of it (onUseBeing). */
  /** What the systems offer the panel and the API (`api`), as the API lists it. */
  apis(): ListedApi[] {
    return this.systems.listApis();
  }

  /** A system's page of a character, as its `character.view` lays it out (cleaned), or null for none. */
  characterView(system: string, serial: number): { value: CleanView | null } | ApiFault {
    return this.systems.characterView(system, serial);
  }

  /** Each system's line on a character's page, where its `api` says how it stands there. */
  characterStanding(serial: number): CharacterStanding[] {
    return this.systems.characterStanding(serial);
  }

  /** The systems' own events, by their whole type, each with what it is. */
  apiEvents(): Record<string, string> {
    return this.systems.apiEvents();
  }

  /** Asks a system's read or action for the panel or the API, with what was sent checked first. */
  callApi(
    kind: 'read' | 'action',
    system: string,
    name: string,
    sent: Readonly<Record<string, unknown>>,
    may: (permission: string) => boolean,
  ): { value: unknown } | ApiFault {
    return this.systems.callApi(kind, system, name, sent, may);
  }

  /** The systems' staff commands and panel actions, as permissions an access level can have. */
  permissions(): ReturnType<SystemHost['permissions']> {
    return this.systems.permissions();
  }

  /** The old tier a command's or an action's permission belongs to. */
  permissionTier(permission: string): 'gm' | 'admin' | undefined {
    return this.systems.permissionTier(permission);
  }

  usedBeing(by: Mobile, target: Mobile): boolean {
    return this.systems.usedBeing(by, target);
  }

  /** A creature has been double-clicked. Returns false if no script had anything to say about it. */
  usedCreature(by: Mobile, mobile: Mobile): boolean {
    const kind = this.creatureKind(mobile);
    if (
      !kind?.script.onUse ||
      by.dead ||
      by.map !== mobile.map ||
      tiles(by, mobile) > USE_RANGE ||
      !this.deps.world.sees(by, mobile)
    )
      return false;
    this.run(`creature ${kind.key}, onUse`, () =>
      kind.script.onUse?.(this.being(mobile), this.being(by)),
    );
    return true;
  }

  /**
   * Whether `by` may give `other` a new name: staff one of lower standing; a creature's master their own, but not from
   * jail; or anyone the creature's kind lets (`mayRename`: a perched parrot, a co-owner of its house). Never oneself.
   */
  mayRename(by: Mobile, other: Mobile): boolean {
    if (other === by) return false;
    if (by.accessLevel > 0 && by.accessLevel > other.accessLevel) return true;
    if (!other.npc) return false;
    if (other.npc.master === by.serial)
      return !this.being(by).regions.some((region) => region.toLowerCase().includes('jail'));
    const kind = this.creatureKind(other);
    if (!kind?.script.mayRename) return false;
    return (
      this.run(`creature ${kind.key}, mayRename`, () =>
        kind.script.mayRename?.(this.being(other), this.being(by)),
      ) === true
    );
  }

  /** Tells a creature to do something, by a word its script knows. Returns false if its script does not take orders. */
  order(mobile: Mobile, what: string, about?: Mobile): boolean {
    const kind = this.creatureKind(mobile);
    if (!kind?.script.onOrder) return false;
    this.run(`creature ${kind.key}, onOrder`, () =>
      kind.script.onOrder?.(this.being(mobile), what, about ? this.being(about) : undefined),
    );
    return true;
  }

  /** What an item says it is called when looked at, if its kind has something to say. */
  /**
   * Lines shown over a thing when it is clicked, before its name, where a
   * system has more to say of it than its name: a player vendor's price for
   * it ("player-vendors"). Each is the client's own words by number with its
   * blanks filled, or words of the script's.
   */
  labels(item: ItemRecord): readonly (string | { cliloc: number; args?: string })[] {
    const vendors = this.deps.world.services.get('player-vendors') as
      | {
          labels?(
            thing: Thing,
          ): readonly (string | { cliloc: number; args?: string })[] | undefined;
        }
      | undefined;
    if (!vendors?.labels) return [];
    return (
      this.run('system player-vendors, labels', () => vendors.labels?.(this.thing(item))) ?? []
    );
  }

  /**
   * What an item's kind says it is called when looked at, by `viewer` where known: one label, several (shown one
   * above the next, in order), or nothing to leave it to its name. Labels that are neither words, the client's
   * words by number nor equipment info are dropped; several that come to one are that one.
   */
  looks(item: ItemRecord, viewer?: Mobile): ShownLabel | readonly ShownLabel[] | undefined {
    const kind = this.itemKind(item);
    if (!kind?.script.onLook) return undefined;
    const called = this.run(`item ${kind.key}, onLook`, () =>
      kind.script.onLook?.(this.thing(item), viewer ? this.being(viewer) : undefined),
    );
    const number = (n: unknown): n is number =>
      typeof n === 'number' && Number.isInteger(n) && n >= 0;
    const label = (one: unknown): ShownLabel | undefined => {
      if (typeof one === 'string') return one !== '' ? one : undefined;
      if (!one || typeof one !== 'object') return undefined;
      const equipment = (one as Partial<EquipmentLabel>).equipment;
      if (equipment && typeof equipment === 'object') {
        if (!number(equipment.name)) return undefined;
        const attributes = (Array.isArray(equipment.attributes) ? equipment.attributes : [])
          .filter((a) => a && number(a.cliloc))
          .map((a) =>
            typeof a.charges === 'number'
              ? { cliloc: a.cliloc, charges: Math.trunc(a.charges) }
              : { cliloc: a.cliloc },
          );
        return {
          equipment: {
            name: equipment.name,
            ...(typeof equipment.crafter === 'string' ? { crafter: equipment.crafter } : {}),
            ...(equipment.unidentified === true ? { unidentified: true } : {}),
            ...(attributes.length > 0 ? { attributes } : {}),
          },
        };
      }
      const { cliloc, args } = one as Partial<TooltipLine>;
      if (!number(cliloc)) return undefined;
      return typeof args === 'string' ? { cliloc, args } : { cliloc };
    };
    if (!Array.isArray(called)) return label(called);
    const labels = (called as readonly unknown[])
      .map(label)
      .filter((one): one is ShownLabel => one !== undefined);
    return labels.length === 0 ? undefined : labels.length === 1 ? labels[0] : labels;
  }

  /** Something has been dropped onto an item. True if it took one, false if it refused, undefined if its kind has no say. */
  private receives(by: Mobile, onto: ItemRecord, given: ItemRecord): boolean | undefined {
    const kind = this.itemKind(onto);
    if (!kind?.script.onReceive) return undefined;
    const answer = this.run(`item ${kind.key}, onReceive`, () =>
      kind.script.onReceive?.(this.thing(onto), this.thing(given), this.being(by)),
    );
    return typeof answer === 'boolean' ? answer : undefined;
  }

  /** A creature is about to swing. Returns false if its script would have it do something else this time. */
  swing(attacker: Mobile, target: Mobile): boolean {
    const kind = this.creatureKind(attacker);
    if (!kind?.script.onSwing) return true;
    return (
      this.run(`creature ${kind.key}, onSwing`, () =>
        kind.script.onSwing?.(this.being(attacker), this.being(target)),
      ) !== false
    );
  }

  /** A blow has landed. Returns how hard it lands once the attacker's script, its abilities and its weapon have had their say. */
  hit(attacker: Mobile, target: Mobile, weapon: ItemRecord | undefined, damage: number): number {
    const say = (where: string, call: () => number | void): void => {
      const changed = this.run(where, call);
      if (typeof changed === 'number' && Number.isFinite(changed))
        damage = Math.max(0, Math.round(changed));
    };
    const kind = this.creatureKind(attacker);
    if (kind || attacker.npc?.abilities) {
      const self = this.being(attacker);
      const them = this.being(target);
      const key = kind?.key ?? attacker.npc?.kind ?? '';
      if (kind?.script.onHit)
        say(`creature ${key}, onHit`, () => kind.script.onHit?.(self, them, damage));
      for (const ability of this.abilitiesFor(attacker))
        if (ability.hit)
          say(`creature ${key}, ${ability.name}`, () => ability.hit?.(self, them, damage));
    }
    const made = weapon && this.itemKind(weapon);
    if (weapon && made?.script.onHit)
      say(`item ${made.key}, onHit`, () =>
        made.script.onHit?.(this.thing(weapon), this.being(attacker), this.being(target), damage),
      );
    return damage;
  }

  /** A blow is about to land on someone. Returns how hard, once whatever they wear has had its say. */
  struck(attacker: Mobile, target: Mobile, damage: number): number {
    for (const item of this.deps.world.items.childrenOf(target.serial)) {
      const kind = item.place.kind === 'equipped' ? this.itemKind(item) : undefined;
      if (!kind?.script.onStruck) continue;
      const changed = this.run(`item ${kind.key}, onStruck`, () =>
        kind.script.onStruck?.(this.thing(item), this.being(target), this.being(attacker), damage),
      );
      if (typeof changed === 'number' && Number.isFinite(changed))
        damage = Math.max(0, Math.round(changed));
    }
    return damage;
  }

  private hurt(mobile: Mobile, amount: number, from: Mobile | undefined): void {
    this.systems.hurt(mobile, amount, from);
    const kind = this.creatureKind(mobile);
    if (!kind && !mobile.npc?.abilities) return;
    const self = this.being(mobile);
    const by = from ? this.being(from) : undefined;
    const key = kind?.key ?? mobile.npc?.kind ?? '';
    if (kind?.script.onHurt)
      this.run(`creature ${key}, onHurt`, () => kind.script.onHurt?.(self, by, amount));
    for (const ability of this.abilitiesFor(mobile))
      if (ability.hurt)
        this.run(`creature ${key}, ${ability.name}`, () => ability.hurt?.(self, by, amount));
  }

  private died(victim: Mobile, by: Mobile | undefined, corpse: ItemRecord | undefined): void {
    this.systems.died(victim, by, corpse);
    const kind = this.creatureKind(victim);
    if (!kind) return;
    if (corpse) this.fill(corpse, kind.script.loot ?? [], by);
    const self = this.being(victim);
    const killer = by ? this.being(by) : undefined;
    for (const ability of this.abilitiesFor(victim))
      if (ability.death)
        this.run(`creature ${kind.key}, ${ability.name}`, () => ability.death?.(self, killer));
    if (kind.script.onDeath)
      this.run(`creature ${kind.key}, onDeath`, () =>
        kind.script.onDeath?.(self, killer, corpse ? this.thing(corpse) : undefined),
      );
  }

  private fill(corpse: ItemRecord, loot: readonly Loot[], killer?: Mobile, depth = 0): void {
    for (const entry of loot) {
      if (!inEra(entry, this.deps.world.era)) continue;
      if (entry.chance !== undefined && Math.random() >= entry.chance) continue;
      if (entry.of) {
        // Lines given together, so many times over: the number is drawn once, each line afresh each time.
        const [least, most]: readonly [number, number] =
          typeof entry.times === 'number' ? [entry.times, entry.times] : (entry.times ?? [1, 1]);
        const span = Math.max(0, Math.floor(most) - Math.floor(least));
        const times = Math.floor(least) + Math.floor(Math.random() * (span + 1));
        // A line of lines within itself would never end; a hundred times is more than any body is given.
        if (depth < 4)
          for (let i = 0; i < Math.min(100, times); i++)
            this.fill(corpse, entry.of, killer, depth + 1);
        continue;
      }
      if (entry.magic) {
        // Made by the era's script, where it has one.
        const maker = this.deps.world.services.get('magic-items') as
          | { make?(into: Thing, magic: NonNullable<Loot['magic']>, killer?: Being): void }
          | undefined;
        maker?.make?.(this.thing(corpse), entry.magic, killer ? this.being(killer) : undefined);
        continue;
      }
      if (entry.instrument) {
        // An instrument that slays: the era's script makes it, where it has one.
        const maker = this.deps.world.services.get('magic-items') as
          { instrument?(into: Thing, killer?: Being): void } | undefined;
        maker?.instrument?.(this.thing(corpse), killer ? this.being(killer) : undefined);
        continue;
      }
      if (entry.item === undefined) continue;
      const amount = rollAmount(entry.amount);
      // Given several things it might be, it is one of them.
      const what =
        typeof entry.item === 'object'
          ? entry.item[Math.floor(Math.random() * entry.item.length)]
          : entry.item;
      if (what === undefined) continue;
      const made = this.createItem(
        what,
        {
          kind: 'container',
          parent: corpse.serial,
          x: 40 + Math.floor(Math.random() * 60),
          y: 50 + Math.floor(Math.random() * 40),
        },
        amount,
      );
      if (!made)
        this.fail(
          `loot on ${this.deps.world.corpses.get(corpse.serial)?.name ?? 'a corpse'}`,
          new Error(`there is no item called "${String(what)}"`),
        );
    }
  }

  /** An item has been double-clicked. Returns false if it is of no scripted kind that can be used. */
  use(by: Mobile, item: ItemRecord): boolean {
    const named = this.itemKind(item);
    // A kind of its own that says nothing of being used is used as the plain thing of its graphic is: an artifact
    // sword carves as a sword does.
    const kind = named?.script.onUse ? named : (this.everyOne.get(item.itemId) ?? named);
    if (!kind?.script.onUse) return false;
    // The dead use nothing, but what says it is for them (an ankh).
    if (by.dead && kind.script.ghosts !== true) return true;
    // What says it may be used from further off (an archery butte), may be, from the ground, in sight.
    const reach = kind.script.reach;
    const root = this.deps.world.items.rootOf(item);
    const fromAfar =
      reach !== undefined &&
      root?.kind === 'world' &&
      root.map === by.map &&
      Math.max(Math.abs(root.x - by.x), Math.abs(root.y - by.y)) <= reach &&
      (kind.script.needsSight === false || this.deps.world.sees(by, item));
    // A player vendor's customer may use some of its goods, out of reach in its pack: a bulk order book, to buy its deeds (game/economy/player-vendors.ts).
    const wares = (): boolean =>
      root?.kind === 'mobile' &&
      root.serial !== by.serial &&
      this.run('system player-vendors, mayUse', () =>
        (
          this.deps.world.services.get('player-vendors') as
            { mayUse?(by: Being, thing: Thing): boolean } | undefined
        )?.mayUse?.(this.being(by), this.thing(item)),
      ) === true;
    const within = canReach(this.deps.world, by, item);
    if (!fromAfar && !within && !wares()) {
      by.client?.send(systemMessage('That is too far away.'));
      return true;
    }
    // The shard's rules on using things, asked of what is within reach before it comes here, are asked of what is used
    // from further off too: through a wall, where it needs no clear line to it, as much as in plain sight.
    if (!within && fromAfar && !by.dead) {
      const forbidden = this.deps.world.forbidden?.('use', by, item);
      if (forbidden !== undefined) {
        this.being(by).tell(forbidden);
        return true;
      }
    }
    this.run(`item ${kind.key}, onUse`, () =>
      kind.script.onUse?.(this.thing(item), this.being(by)),
    );
    return true;
  }

  private equipped(mobile: Mobile, item: ItemRecord, on: boolean): void {
    const kind = this.itemKind(item);
    const hook = on ? kind?.script.onEquip : kind?.script.onUnequip;
    if (kind && hook)
      this.run(`item ${kind.key}, ${on ? 'onEquip' : 'onUnequip'}`, () =>
        hook(this.thing(item), this.being(mobile)),
      );
  }

  /** Someone has arrived on a tile: whatever lies there that minds being stepped on is told. */
  stepped(mobile: Mobile): void {
    this.systems.moved(mobile);
    this.systems.arrived(mobile);
    if (mobile.dead) return;
    for (const item of this.deps.world.items.at(mobile.map, mobile.x, mobile.y)) {
      const kind = this.itemKind(item);
      if (
        kind?.script.onStep &&
        item.place.kind === 'world' &&
        Math.abs(item.place.z - mobile.z) <= 8
      ) {
        this.run(`item ${kind.key}, onStep`, () =>
          kind.script.onStep?.(this.thing(item), this.being(mobile)),
        );
      }
    }
  }
}

/** Where a handle keeps its mobile: a key of the server's own, so that no script reaches it by name. */
const HELD = Symbol('the mobile a handle is of');

/**
 * The mobile a handle is of, for a member of the handle to act on. Asked of `this`, so a member
 * taken off its handle and called alone has none: it says so, where it would otherwise fail on
 * whatever it first touched.
 */
function mobileBehind(handle: unknown): Mobile {
  const mobile = (handle as { [HELD]?: Mobile } | undefined)?.[HELD];
  if (mobile === undefined)
    throw new TypeError(
      'a method of a being was called apart from the being: call it as being.method(...), or bind it first (being.method.bind(being))',
    );
  return mobile;
}

/** Where a being stands: what a handle shows of its own, so that a being spread into an object gives its place. */
const PLACE = ['map', 'x', 'y', 'z'] as const;

/**
 * The kind of object a handle is: its mobile, and behind it the members all handles share. Its
 * place it also has as properties of its own, read through the same shared getters: scripts hand
 * a being where a spot is wanted and spread it (`{ ...who, z }`), which copies only what an object
 * has of its own. The getters being the same functions on every handle, they cost a handle nothing.
 */
function handleClass(members: Creature): new (mobile: Mobile) => Creature {
  const place: PropertyDescriptorMap = {};
  for (const name of PLACE) {
    const get = Object.getOwnPropertyDescriptor(members, name)?.get;
    if (!get) throw new Error(`a being has no ${name} to show`);
    place[name] = { get, enumerable: true, configurable: true };
  }
  class Handle {
    constructor(mobile: Mobile) {
      Object.defineProperty(this, HELD, { value: mobile });
      Object.defineProperties(this, place);
    }
  }
  Object.setPrototypeOf(Handle.prototype, members);
  return Handle as unknown as new (mobile: Mobile) => Creature;
}

/** Where a handle on an item keeps its item: out of every script's reach, and quick to make, as there are very many. */
class ItemHeld {
  readonly #item: ItemRecord;
  constructor(item: ItemRecord) {
    this.#item = item;
  }
  static of(handle: unknown): ItemRecord | undefined {
    return typeof handle === 'object' && handle !== null && #item in handle
      ? handle.#item
      : undefined;
  }
}

/** The item a handle is of, for a member of the handle to act on: see `mobileBehind`. */
function itemBehind(handle: unknown): ItemRecord {
  const item = ItemHeld.of(handle);
  if (item === undefined)
    throw new TypeError(
      'a method of a thing was called apart from the thing: call it as thing.method(...), or bind it first (thing.method.bind(thing))',
    );
  return item;
}

/** The kind of object a handle on an item is: its item, and behind it the members all such handles share. */
function thingClass(members: Thing): new (item: ItemRecord) => Thing {
  class Handle extends ItemHeld {}
  Object.setPrototypeOf(Handle.prototype, members);
  return Handle as unknown as new (item: ItemRecord) => Thing;
}
