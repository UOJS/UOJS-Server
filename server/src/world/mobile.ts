import type { SharedPackets } from '../network/shared-packets.ts';
import type { ClientVersion } from '@uojs/protocol';
import type { HueRequest, OpenGump, PromptRequest, TargetRequest } from './interaction.ts';
import type { ItemPlace, ItemRecord } from './item.ts';
import type { Aggression } from './law.ts';
import type { NpcState } from '../../scripts/game/engines/npcs.ts';
import type { TimerHandle } from './game-loop.ts';
import { SKILL_COUNT } from './skills.ts';
import type { StepPacer } from './step-pacer.ts';

/** A player character as it is saved. Its items are separate records that point back at its serial. */
export interface CharacterRecord {
  /** What scripts have chosen to remember about this character. It is saved with them. */
  props?: Record<string, unknown>;
  serial: number;
  name: string;
  female: boolean;
  body: number;
  /** What they were made as; absent on characters saved before it was kept, whose body says it. */
  race?: Race;
  hue: number;
  map: number;
  x: number;
  y: number;
  z: number;
  direction: number;
  str: number;
  dex: number;
  int: number;
  /** Current vitals; absent on characters saved before they existed, which start full. */
  hits?: number;
  stam?: number;
  mana?: number;
  dead?: boolean;
  /** Skill values in tenths of a point, by skill number; skills at zero are left out. */
  skills?: Record<string, number>;
  /** Skill locks by skill number; skills set to rise (the default) are left out. */
  skillLocks?: Record<string, number>;
  /** Murders reported against the character: the long count, which makes a murderer at five, and the short one. */
  kills?: number;
  shortMurders?: number;
  /** Whether they left the world as a criminal. */
  criminal?: boolean;
  /** Blessed by staff: nothing can harm them and they can harm nothing, and their name shows yellow. Absent when not. */
  blessed?: boolean;
  /**
   * Staff of a lower rank who may see them while they are hidden, by their characters' serials:
   * those of the same rank or higher always may. Absent when there are none.
   */
  seenBy?: number[];
  /** When the character was made, in milliseconds since 1970; absent on characters made before it was kept. */
  createdAt?: number;
  /** Time spent in the game, in milliseconds, and the played time at which each murder count next fades. */
  playedMs?: number;
  shortDecayAt?: number;
  longDecayAt?: number;
}

/** The peoples a character may be: humans always, elves from Mondain's Legacy, gargoyles from Stygian Abyss. */
export type Race = 'human' | 'elf' | 'gargoyle';

/** The race a living body belongs to: 605 and 606 (and their ghosts) are elves, 666 and 667 gargoyles, anything else human. */
export function raceOfBody(body: number): Race {
  if (body === 605 || body === 606 || body === 607 || body === 608) return 'elf';
  if (body === 666 || body === 667 || body === 694 || body === 695) return 'gargoyle';
  return 'human';
}

/**
 * Each race's bodies: a man's and a woman's, and their ghosts', as the
 * client's mobtypes.txt names them (694 the gargoyle's male ghost, 695 the
 * female's).
 */
export const RACE_BODIES: Readonly<
  Record<Race, readonly [man: number, woman: number, manGhost: number, womanGhost: number]>
> = {
  human: [400, 401, 402, 403],
  elf: [605, 606, 607, 608],
  gargoyle: [666, 667, 694, 695],
};

/** The body a ghost of a race walks as. */
export const ghostBodyOf = (race: Race, female: boolean): number =>
  RACE_BODIES[race][female ? 3 : 2];

export const MobileFlag = {
  frozen: 0x01,
  female: 0x02,
  /** A gargoyle in the air, from Stygian Abyss on. */
  flying: 0x04,
  warMode: 0x40,
  hidden: 0x80,
} as const;

export const Notoriety = {
  innocent: 1,
} as const;

/** A buff or debuff icon shown to a player (see `Mobile.buffs`). */
export interface BuffShown {
  title: number;
  secondary: number;
  args: string | undefined;
  /** Game-clock milliseconds at which it runs out; undefined for one that does not count down. */
  endsAt: number | undefined;
}

/** Set in a direction byte while the mobile is running. */
export const RUNNING = 0x80;

/** A movement request as the client sends it: facing (with RUNNING) and its sequence number. */
export interface MoveRequest {
  direction: number;
  sequence: number;
}

/** Whatever receives packets on a player's behalf (their connection). */
export interface PacketSink {
  send(packet: Buffer): void;
  /**
   * Sends packets that others are sent alike. With `soon` they may wait a few
   * hundredths of a second to go with what follows them, in the order they
   * were sent: anything sent plainly takes them along at once.
   */
  share?(packets: SharedPackets, soon?: boolean): void;
  /** Client version, which decides the layout of some packets. */
  readonly version: ClientVersion | undefined;
  /** Closes the connection, as if the player had quit. */
  close?(): void;
  /** Closes the connection once what was sent has reached the client, ending it as a normal close rather than a reset. */
  closeAfterSend?(): void;
}

/** [dx, dy] for the eight facings, starting north and going clockwise. */
const DIRECTION_OFFSETS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

export function directionOffset(direction: number): readonly [number, number] {
  return DIRECTION_OFFSETS[direction & 7] ?? [0, 0];
}

/**
 * How many tiles lie between two places, as the client measures it (the
 * larger of the two gaps). Places on different maps are no distance apart
 * that can be walked: infinitely far. One that names no map (a bare spot) is
 * taken to be on the other's.
 */
export function tilesApart(
  a: { x: number; y: number; map?: number },
  b: { x: number; y: number; map?: number },
): number {
  if (a.map !== undefined && b.map !== undefined && a.map !== b.map) return Infinity;
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** A character that is in the world. Backed by its saved record. */
export class Mobile {
  serial: number;
  /** What they were made as. Kept on the record; for creatures it goes by their body. */
  race: Race;
  str: number;
  dex: number;
  int: number;
  warMode = false;
  /**
   * Told when something saved of this mobile changes but what `drifted` tells: its map, its looks, whether it
   * is dead or hidden, its notoriety. Set by the creatures engine on a creature, so that the save
   * writes it; nothing for a player, whose record is written its own way.
   */
  changed: ((mobile: Mobile) => void) | undefined;
  /**
   * Told when what changes all the time does: where it stands on its map, which way it faces, and
   * its hit points, stamina and mana. Set with `changed`, for a save that need not follow each step.
   */
  drifted: ((mobile: Mobile) => void) | undefined;
  private held_name!: string;
  private held_female!: boolean;
  private held_body!: number;
  private held_hue!: number;
  private held_map!: number;
  private held_x!: number;
  private held_y!: number;
  private held_z!: number;
  private held_direction!: number;
  private held_hits!: number;
  private held_hitsMax!: number;
  private held_stam!: number;
  private held_stamMax!: number;
  private held_mana!: number;
  private held_manaMax!: number;
  private held_dead!: boolean;
  private held_notoriety: number = Notoriety.innocent;
  private held_hidden: boolean = false;
  get name(): string {
    return this.held_name;
  }
  set name(value: string) {
    if (this.held_name === value) return;
    this.held_name = value;
    this.changed?.(this);
  }
  get female(): boolean {
    return this.held_female;
  }
  set female(value: boolean) {
    if (this.held_female === value) return;
    this.held_female = value;
    this.changed?.(this);
  }
  get body(): number {
    return this.held_body;
  }
  set body(value: number) {
    if (this.held_body === value) return;
    this.held_body = value;
    this.changed?.(this);
  }
  get hue(): number {
    return this.held_hue;
  }
  set hue(value: number) {
    if (this.held_hue === value) return;
    this.held_hue = value;
    this.changed?.(this);
  }
  get map(): number {
    return this.held_map;
  }
  set map(value: number) {
    if (this.held_map === value) return;
    this.held_map = value;
    this.bankOpenAt = undefined;
    this.changed?.(this);
  }
  get x(): number {
    return this.held_x;
  }
  set x(value: number) {
    if (this.held_x === value) return;
    this.held_x = value;
    this.bankOpenAt = undefined;
    this.drifted?.(this);
  }
  get y(): number {
    return this.held_y;
  }
  set y(value: number) {
    if (this.held_y === value) return;
    this.held_y = value;
    this.bankOpenAt = undefined;
    this.drifted?.(this);
  }
  get z(): number {
    return this.held_z;
  }
  set z(value: number) {
    if (this.held_z === value) return;
    this.held_z = value;
    this.bankOpenAt = undefined;
    this.drifted?.(this);
  }
  /** Facing 0-7, with RUNNING set while running. */
  get direction(): number {
    return this.held_direction;
  }
  set direction(value: number) {
    if (this.held_direction === value) return;
    this.held_direction = value;
    this.drifted?.(this);
  }
  get hits(): number {
    return this.held_hits;
  }
  set hits(value: number) {
    if (this.held_hits === value) return;
    this.held_hits = value;
    this.drifted?.(this);
  }
  get hitsMax(): number {
    return this.held_hitsMax;
  }
  set hitsMax(value: number) {
    if (this.held_hitsMax === value) return;
    this.held_hitsMax = value;
    this.changed?.(this);
  }
  get stam(): number {
    return this.held_stam;
  }
  set stam(value: number) {
    if (this.held_stam === value) return;
    this.held_stam = value;
    this.drifted?.(this);
  }
  get stamMax(): number {
    return this.held_stamMax;
  }
  set stamMax(value: number) {
    if (this.held_stamMax === value) return;
    this.held_stamMax = value;
    this.changed?.(this);
  }
  get mana(): number {
    return this.held_mana;
  }
  set mana(value: number) {
    if (this.held_mana === value) return;
    this.held_mana = value;
    this.drifted?.(this);
  }
  get manaMax(): number {
    return this.held_manaMax;
  }
  set manaMax(value: number) {
    if (this.held_manaMax === value) return;
    this.held_manaMax = value;
    this.changed?.(this);
  }
  get dead(): boolean {
    return this.held_dead;
  }
  set dead(value: boolean) {
    if (this.held_dead === value) return;
    this.held_dead = value;
    this.changed?.(this);
  }
  /** How clients colour this mobile's name. */
  get notoriety(): number {
    return this.held_notoriety;
  }
  set notoriety(value: number) {
    if (this.held_notoriety === value) return;
    this.held_notoriety = value;
    this.changed?.(this);
  }
  /** Out of sight of everyone but staff; see hiding.ts. */
  get hidden(): boolean {
    return this.held_hidden;
  }
  set hidden(value: boolean) {
    if (this.held_hidden === value) return;
    this.held_hidden = value;
    this.changed?.(this);
  }
  /** Skill values in tenths of a point, indexed by skill number. */
  readonly skills = new Uint16Array(SKILL_COUNT);
  // Made when first asked for: most creatures never have any, and there are tens of thousands of them.
  private skillLocksHeld: Uint8Array | undefined;
  get skillLocks(): Uint8Array {
    return (this.skillLocksHeld ??= new Uint8Array(SKILL_COUNT));
  }
  /** Who this mobile is fighting. When its next swing comes is the combat script's to keep. */
  combatant: Mobile | undefined;
  /** Set while a spell is being cast. */
  castTimer: TimerHandle | undefined;
  /** The targeting cursor the player has been asked to answer, if any. */
  targetRequest: TargetRequest | undefined;
  /** The line the player has been asked to type into their speech bar (a prompt), if any. */
  promptRequest: PromptRequest | undefined;
  /** The colour the player has been asked to pick from the client's hue picker, if any. */
  hueRequest: HueRequest | undefined;
  /** Gumps open on the player's screen, by their serial. */
  // Made when first asked for: most creatures never have any, and there are tens of thousands of them.
  private gumpsHeld: Map<number, OpenGump> | undefined;
  get gumps(): Map<number, OpenGump> {
    return (this.gumpsHeld ??= new Map());
  }
  /** 0 for players; staff levels are in commands.ts. Set from the server configuration at login. */
  accessLevel = 0;
  /** Set for creatures; undefined for player characters. */
  npc: NpcState | undefined;

  /** The player's connection; undefined for anything not player-controlled, and for a player lingering after theirs closed. */
  client: PacketSink | undefined;
  /**
   * How far, in tiles, their client asked to be shown what is around them
   * (0xC8): 18 until it asks, and never less. What the era allows of it is
   * the world's to say (World.viewRangeOf).
   */
  viewRange = 18;
  /** For a player whose connection has closed and who stays in the world a while: when they go, and the account they were played from. */
  lingering: { timer: TimerHandle; account: string } | undefined;
  /** Movement sequence number expected next from the client; 0 right after login or a resync. */
  moveSequence = 0;
  /** Requests dropped while waiting for the client to restart its sequence. */
  staleSteps = 0;
  /** Applies movement requests at the legal speed; set for players in the world. */
  pacer: StepPacer<MoveRequest> | undefined;
  /** The item on the player's cursor, and where it came from in case it has to go back. */
  holding: { item: ItemRecord; origin: ItemPlace } | undefined;
  /** Where the player stood when their bank box was opened. It is open only while they still stand there. */
  bankOpenAt: { map: number; x: number; y: number; z: number } | undefined;
  /** Called before each step a player takes; returns why they cannot take it, if they cannot. */
  onStep: ((running: boolean) => string | undefined) | undefined;
  /** What the character carries, with their own body, in stones. Brought up to date whenever their status bar is sent. */
  weight = 0;
  /** The weight and gold their status bar last showed, and the most they could carry. */
  burdenShown: { weight: number; gold: number; limit: number } | undefined;
  /** Steps walked, for the stamina that walking costs. */
  stepsTaken = 0;
  /** Whether they have been told they are carrying too much, so they are told once and not on every change. */
  overloaded = false;
  /** When they were last told they are too tired to move, so a held-down key does not fill the journal. */
  fatigueToldAt = 0;
  /**
   * Where someone designing a house walks: anywhere within these bounds, at
   * this height, through walls and all, and nowhere outside them (ServUO's
   * PlayerMobile.CheckMovement for a DesignContext). Not saved.
   */
  walkArea: { map: number; x1: number; y1: number; x2: number; y2: number; z: number } | undefined;
  /** What magic, potions and the like have added to and taken from each stat for now (see afflictions.ts), and what worn things add (game/items/item-properties.ts). */
  readonly statMods = {
    str: { buff: 0, curse: 0, items: 0 },
    dex: { buff: 0, curse: 0, items: 0 },
    int: { buff: 0, curse: 0, items: 0 },
  };
  /** What worn things add to the most hit points, stamina and mana, from Age of Shadows on, with an elf's own mana from Mondain's Legacy (game/items/item-properties.ts). Not saved. */
  readonly vitalMods = { hits: 0, stam: 0, mana: 0 };
  /** Sees in the dark by something worn, or as an elf from Mondain's Legacy on, whatever the spell does (game/items/item-properties.ts). */
  nightSightWorn = false;
  /** Changes every time they hide or are revealed, so a timer set for one hiding does not end another. */
  hiddenToken = 0;
  /** Steps Stealth has earned that may still be taken unseen. */
  stealthSteps = 0;
  /** In a meditative trance, which doubles how fast mana returns. */
  meditating = false;
  /** Game-clock time before which another skill cannot be used. */
  nextSkillAt = 0;
  /** Game-clock time at which their last step is finished. An archer cannot loose until a second after it. */
  movingUntil = 0;
  /**
   * True while they are coming into the world, before their client has been
   * shown it: what is put on them or in their pack then (a new character's
   * kit) is not told to their own client item by item, which learns of it
   * with the rest as it comes in.
   */
  entering = false;
  /**
   * How fast their client has been told to let them move (0xBF 0x26): 0 as
   * usual, 1 on foot as fast as a rider, 2 at a walk only, 3 as fast as a
   * rider but at a walk. Their steps are paced to it. Not saved: whatever
   * set it sets it again as they come back.
   */
  speedMode = 0;
  /**
   * In the air, as a gargoyle flies from Stygian Abyss on: drawn so (flag
   * 0x04), paced as a rider, and able to cross the tiles made to be flown
   * over. When and why is the scripts' to say (game/people/flying.ts). Not
   * saved: one who comes back comes back on foot, unless where they are
   * cannot be stood on.
   */
  flying = false;
  /** Bandages being applied by this mobile: to whom, how often the healer's fingers have slipped, and the timer that finishes the work. */
  /** Held fast by a spell, a blow or a field: cannot step or cast. Set through `paralyzed`. */
  private paralysis = false;
  /**
   * Held fast by staff, or while waiting to be taken somewhere ("stuck"), as
   * ServUO's Frozen: no spell or cure frees them. Not saved, as in ServUO.
   */
  get frozen(): boolean {
    return this.holds.size > 0;
  }
  /** What holds them so, by name: staff's freeze apart from the scripts', so that none ends another's. */
  private readonly holds = new Set<string>();
  /** Starts or ends one hold; staff letting go ends every one. */
  setFrozen(on: boolean, by: string): void {
    if (on) this.holds.add(by);
    else if (by === 'staff') this.holds.clear();
    else this.holds.delete(by);
  }
  /** Held fast, by paralysis or by being frozen: cannot step or cast. Setting it is paralysis alone; being frozen outlasts it. */
  get paralyzed(): boolean {
    return this.paralysis || this.frozen;
  }
  set paralyzed(on: boolean) {
    this.paralysis = on;
  }
  /** Poisoned: how strongly, how many times it has bitten, how hard last time, and who is to blame. */
  poison: { level: number; ticks: number; last: number; from: number | undefined } | undefined;
  /** Protective spells: melee damage Reactive Armor will still soak up, circles of spells Magic Reflection will still turn, and the chance Protection saves a spell from a blow. */
  /** Skills raised or lowered for a while, by name ("protection"): the skill by number and by how many points. Not saved. */
  // Made when first asked for: most creatures never have any, and there are tens of thousands of them.
  private skillModsHeld: Map<string, { skill: number; points: number }> | undefined;
  get skillMods(): Map<string, { skill: number; points: number }> {
    return (this.skillModsHeld ??= new Map());
  }
  /** What spells and the like have laid on their resistances, by name: read by the rules of Age of Shadows and after. Not saved. */
  // Made when first asked for: most creatures never have any, and there are tens of thousands of them.
  private resistModsHeld:
    | Map<string, Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>>
    | undefined;
  get resistMods(): Map<
    string,
    Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>
  > {
    return (this.resistModsHeld ??= new Map());
  }
  reactiveArmour = 0;
  magicReflect = 0;
  protection = 0;
  /** Game-clock time until which no new protective spell will take. */
  defensiveLockedUntil = 0;
  /** Armour added by Arch Protection. */
  armourBonus = 0;
  nightSight = false;
  /** How far they see in the dark of their own: the level a Night Sight spell has given them (ServUO's LightLevel), 0 for none. Not saved, as the spell is not. */
  lightLevel = 0;
  /** The light levels their client was last sent, the world's and their own (0x4F and 0x4E), so that the same is not sent again. */
  lastGlobalLight = -1;
  lastPersonalLight = -1;
  /** The season a script has shown them, by the client's number, and the one their client was last sent (0xBC; world/season.ts). Not saved. */
  season: number | undefined;
  lastSeason = -1;
  /** While the words are being spoken: when the casting began, how long it takes, and the spell's circle. */
  castStarted: { at: number; delay: number; circle: number; walking?: boolean } | undefined;
  /** A spell is cast and waiting for its target. */
  spellTarget = false;
  /** Game-clock time before which another spell cannot be begun. */
  nextSpellAt = 0;
  /** Flagged a criminal: grey to everyone and fair game, for two minutes after their last crime. */
  criminal = false;
  kills: number;
  shortMurders: number;
  /** Those who attacked this mobile, and those it attacked, by serial; see notoriety.ts. */
  // Made when first asked for: most creatures never have any, and there are tens of thousands of them.
  private aggressorsHeld: Map<number, Aggression> | undefined;
  get aggressors(): Map<number, Aggression> {
    return (this.aggressorsHeld ??= new Map());
  }
  private aggressedHeld: Map<number, Aggression> | undefined;
  get aggressed(): Map<number, Aggression> {
    return (this.aggressedHeld ??= new Map());
  }
  /** Game-clock time at which this session began, for counting time played. */
  enteredAt = 0;
  /**
   * The buff and debuff icons their client has been told of (0xDF), by icon
   * number: the client's words for its title and description, what fills the
   * description's blanks, and the game-clock time it runs out, if it counts
   * down. Which icons, and when, is the scripts' to say. Not saved.
   */
  // Made when first asked for: most creatures never have any, and there are tens of thousands of them.
  private buffsHeld: Map<number, BuffShown> | undefined;
  get buffs(): Map<number, BuffShown> {
    return (this.buffsHeld ??= new Map());
  }

  readonly record: CharacterRecord;

  constructor(record: CharacterRecord) {
    this.record = record;
    this.serial = record.serial;
    this.name = record.name;
    this.female = record.female;
    this.body = record.body;
    this.race = record.race ?? raceOfBody(record.body);
    this.hue = record.hue;
    this.map = record.map;
    this.x = record.x;
    this.y = record.y;
    this.z = record.z;
    this.direction = record.direction;
    this.str = record.str;
    this.dex = record.dex;
    this.int = record.int;
    this.hitsMax = 50 + Math.floor(this.str / 2);
    this.stamMax = this.dex;
    this.manaMax = this.int;
    this.dead = record.dead === true;
    this.kills = record.kills ?? 0;
    this.shortMurders = record.shortMurders ?? 0;
    this.hits = this.dead ? 0 : Math.min(this.hitsMax, record.hits ?? this.hitsMax);
    this.stam = Math.min(this.stamMax, record.stam ?? this.stamMax);
    this.mana = Math.min(this.manaMax, record.mana ?? this.manaMax);
    for (const [id, value] of Object.entries(record.skills ?? {})) this.skills[Number(id)] = value;
    for (const [id, lock] of Object.entries(record.skillLocks ?? {}))
      this.skillLocks[Number(id)] = lock;
    // The saved body is the living one; a dead character walks the world as a ghost.
    if (this.dead) this.body = ghostBodyOf(this.race, this.female);
  }

  get packetFlags(): number {
    return (
      (this.paralyzed ? MobileFlag.frozen : 0) |
      (this.female ? MobileFlag.female : 0) |
      (this.flying ? MobileFlag.flying : 0) |
      (this.warMode ? MobileFlag.warMode : 0) |
      (this.hidden ? MobileFlag.hidden : 0)
    );
  }

  /** Copies the state that can change in play back to the saved record. */
  writeBack(): void {
    this.record.map = this.map;
    this.record.x = this.x;
    this.record.y = this.y;
    this.record.z = this.z;
    this.record.direction = this.direction & 7;
    this.record.hits = this.hits;
    this.record.stam = this.stam;
    this.record.mana = this.mana;
    this.record.dead = this.dead;
    this.record.kills = this.kills;
    this.record.shortMurders = this.shortMurders;
    this.record.criminal = this.criminal;
    const skills: Record<string, number> = {};
    const locks: Record<string, number> = {};
    for (let id = 0; id < SKILL_COUNT; id++) {
      const value = this.skills[id] ?? 0;
      const lock = this.skillLocks[id] ?? 0;
      if (value !== 0) skills[id] = value;
      if (lock !== 0) locks[id] = lock;
    }
    this.record.skills = skills;
    this.record.skillLocks = locks;
  }
}
