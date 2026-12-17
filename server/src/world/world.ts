import { LAWLESS, type Law } from './law.ts';
import { EventBus } from '../events.ts';
import { ChangeLog } from '../storage/change-log.ts';
import { builtInContent, type Content, type WeaponDefinition } from './content.ts';
import type { MapDefinition } from './definitions.ts';
import { ItemIndex, type ItemRecord } from './item.ts';
import { SecureTrades } from './secure-trade.ts';
import { EYE_HEIGHT, lineOfSight } from './line-of-sight.ts';
import { itemTraits, type ItemTraits } from './item-traits.ts';
import { directionOffset, type CharacterRecord, type Mobile, type Race } from './mobile.ts';
import {
  canFit,
  checkMovement,
  overFlightPath,
  restingZ,
  roomToLie,
  standableZ,
  surfaceZ,
  type Gait,
  type Point3,
  type Terrain,
} from './movement.ts';
import type { CorpseRecord } from '../../scripts/game/engines/corpses.ts';
import type { CreatureKeeper, SavedCreature } from './creature-save.ts';
import type { HouseRecord } from './houses.ts';
import type { MultiData } from './multis.ts';
import type { SpawnerRecord } from '../../scripts/game/engines/npcs.ts';
import { TileFlag } from './tile-data.ts';
import { DEFAULT_ERA, atLeast, isEraKey, type EraKey } from './eras.ts';
import { burdenChanged } from './status.ts';
import { contentsChanged, itemChanged, itemGone, type Describer } from './tooltips.ts';
import type { TileData } from './tile-data.ts';
import { SECTOR_SHIFT, sectorKeyOf, stripSectors, type Spot2 } from './sectors.ts';
import type { BoardRequest, BookRequest } from '../network/handlers/text.ts';
import type { ClientRequest } from '../network/handlers/services.ts';
import type { BodyType } from './body-types.ts';
import type { StaticTile, TileMatrix } from './tile-matrix.ts';
import { havenOf, type Haven } from './haven.ts';
import { maginciaOf, type Magincia } from './magincia.ts';

export interface GameMap extends MapDefinition {
  /** Terrain, when the client data files are available. */
  tiles: TileMatrix | undefined;
}

/** How far, in tiles, clients are told about what is around them, unless a client asks for more. */
export const UPDATE_RANGE = 18;
/**
 * The most a client may ask to be shown (0xC8), from Time of Legends:
 * Publish 96 (9 February 2017) "Increased display radius from 18 to 24
 * tiles", the classic client's by the size of its game window, "a minimum
 * 18 tiles and a maximum of 24 tiles". Before it, 18 for everyone.
 */
export const MAX_UPDATE_RANGE = 24;

/** Puts a mobile into a sector of an index, or takes it out. */
function file(sectors: Map<number, Set<Mobile>>, key: number, mobile: Mobile): void {
  let sector = sectors.get(key);
  if (!sector) sectors.set(key, (sector = new Set()));
  sector.add(mobile);
}
function unfile(sectors: Map<number, Set<Mobile>>, key: number, mobile: Mobile): void {
  const sector = sectors.get(key);
  if (sector?.delete(mobile) && sector.size === 0) sectors.delete(key);
}

/** Whether a mobile is a player, or a creature that serves someone (it has a master, or was summoned). */
const isPerson = (mobile: Mobile): boolean =>
  !mobile.npc || mobile.npc.master !== undefined || mobile.npc.summoned === true;
/** The graphic of a wall of stone, which the client data marks as impassable. */
const BARRIER = 0x80;
/** The staff's grey body: whoever wears it walks through doors. */
const GM_BODY = 0x3db;

/** Everything that is live in the game. Only touched from the main thread. */
/** Where what the world says of itself is kept, with what scripts keep: its era, and its moves between eras. */
const WORLD_STORE = '~world';

/** A world's move from one era to another. */
export interface EraMove {
  readonly from: EraKey;
  readonly to: EraKey;
  readonly time: string;
  /** Who moved it. */
  readonly by: string;
  /** The backup made before the move, which is the way back; none for a world nobody had played in. */
  readonly backup: string | null;
}

/** A character a player has asked for, before it is made: skills by number, in tenths of a point. */
export interface NewCharacter {
  readonly name: string;
  readonly account: string;
  readonly race: Race;
  readonly female: boolean;
  readonly profession: number;
  readonly stats: { readonly str: number; readonly dex: number; readonly int: number };
  readonly skills: ReadonlyMap<number, number>;
  readonly at: { readonly map: number; readonly x: number; readonly y: number; readonly z: number };
  /** Where they begin is a script's own choice, which the era's starting places leave alone. */
  readonly placed?: boolean;
}

export class World {
  readonly maps = new Map<number, GameMap>();
  tileData: TileData | undefined;
  /** What sort of thing each body is, from the client's mobtypes.txt where there is one (body-types.ts). */
  bodyTypes: ReadonlyMap<number, BodyType> | undefined;
  /** Mobiles currently in the world (players who are online). */
  readonly mobiles = new Map<number, Mobile>();
  /** Those of them who are players: being played, lingering after leaving, or dead. */
  readonly players = new Set<Mobile>();
  /** What has changed since the last save. */
  readonly changes = new ChangeLog();
  /** What scripted systems keep between restarts, by system and then by key. Change it through setScriptData. */
  readonly scriptData = new Map<string, Map<string, unknown>>();
  /** Where the game announces what happens, for the API and webhooks. */
  readonly events = new EventBus();
  private readonly characterRecords = new Map<number, CharacterRecord>();
  readonly items = new ItemIndex(this.changes);
  nextMobileSerial = 1;
  /** When each thing on the ground was put there, by the game's clock, as the save had it: decay.ts carries it over. */
  readonly savedGroundSince = new Map<number, number>();
  /** Creatures read from the save, waiting to be put back in the world once their kinds are known (as the scripts load). */
  savedCreatures: SavedCreature[] | undefined;
  /**
   * Since when creatures are saved, by the wall clock in milliseconds (a start's `engine.run` is
   * one such): a creature's serial kept from a start before then was handed out again, and is
   * nobody's. Nothing for a world that saved its creatures from the first.
   */
  creaturesSavedSince = 0;
  /** The next creature serial as last saved: no creature made from here on has a serial below it. */
  savedNextCreatureSerial = 0;
  /** Set by the creatures engine: what the save asks about creatures. */
  creatureKeeper: CreatureKeeper | undefined;
  /** The game's clock (`engine.now()`) as last saved, in milliseconds: it runs on from there at the next start. */
  savedClockMs = 0;
  /** Set by the script system: the game's clock now, in milliseconds, which the save keeps. */
  gameClockMs: (() => number) | undefined;
  private readonly spawnerRecords = new Map<number, SpawnerRecord>();
  nextSpawnerId = 1;
  /**
   * Characters whose saved record could not be read as the world was loaded: left out of the world,
   * their rows kept, but not deleted (storage/sqlite-store.ts). What tidies up after deleted
   * characters leaves theirs alone.
   */
  readonly charactersLeftOut = new Set<number>();
  /** Creatures, weapons and armour. Built-in unless a content folder was loaded. */
  content: Content = builtInContent();
  /** The client's mini-map colours for land and item graphics, when loaded. */
  radarColors: Uint16Array | undefined;
  /** Multi definitions from the client data, when loaded. */
  multis: MultiData | undefined;
  private readonly houseRecords = new Map<number, HouseRecord>();
  /** The houses each character owns, by the owner's serial: kept as houses come, go and change hands. */
  private readonly housesByOwner = new Map<number, Set<HouseRecord>>();
  /** Set by the house system: the pieces of any house standing on a tile. */
  houseStatics:
    ((map: number, x: number, y: number) => readonly StaticTile[] | undefined) | undefined;
  /** Set by the house system: the revision of a house's own design, for a house built to one. */
  houseRevision: ((serial: number) => number | undefined) | undefined;
  /** Set by the house system: a building's colour (a painted ship's), 0 for its own. */
  houseHue: ((serial: number) => number) | undefined;
  /** Set by the magic system: told when a mobile has stepped onto a tile, for what lies there to act. */
  arrived: ((mobile: Mobile) => void) | undefined;
  /** Set by the script system: a scripted kind's own weapon numbers or armour rating, where it has them (null: a kind that is no weapon, whatever its graphic). */
  kindWeapon: ((item: ItemRecord) => WeaponDefinition | null | undefined) | undefined;
  kindArmour: ((item: ItemRecord) => number | undefined) | undefined;
  /** Set by the script system: a scripted kind's own resistances, where it says them (a Virtue Shield's); else its graphic's are taken. */
  kindResists:
    | ((
        item: ItemRecord,
      ) => Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>> | undefined)
    | undefined;
  /** Set by the script system: the strength a scripted kind of armour or shield asks of its wearer, where it asks any. */
  kindArmourStrength: ((item: ItemRecord) => number | undefined) | undefined;
  /**
   * Set by the script system: what one thing of a graphic weighs, in stones,
   * where the game's scripts say otherwise than the client's tiledata (a
   * reagent's tenth of a stone); undefined where they say nothing.
   */
  graphicWeight: ((graphic: number) => number | undefined) | undefined;
  /** Set by the script system: something has been dropped onto an item. True if it took one, false if it refused, undefined to carry on as usual. */
  itemReceives:
    ((mobile: Mobile, onto: ItemRecord, item: ItemRecord) => boolean | undefined) | undefined;
  /** Set by the script system: someone has dropped something on a creature or another player. True if it was taken, which uses one up. */
  mobileReceives: ((giver: Mobile, receiver: Mobile, item: ItemRecord) => boolean) | undefined;
  /** Set by the script system: whether an item is a rune, which the travelling spells work on. */
  isRune: ((item: ItemRecord) => boolean) | undefined;
  /**
   * Set by the script system: whether an item is of a scripted kind that only
   * looks like the plain thing of its graphic, drawn otherwise than its kind
   * (a runebook before Age of Shadows, in a spellbook's look): the server's own
   * handling of that graphic is not its.
   */
  looksOnly: ((item: ItemRecord) => boolean) | undefined;
  /** Set by the script system: told when a player has been put somewhere else at once, by magic or by staff. */
  moved: ((mobile: Mobile) => void) | undefined;
  /**
   * Set by the script system: told whenever a player has come to be somewhere, however they came:
   * into the world, by a step, by magic, a gate or staff. It is how what sleeps near them is woken,
   * so it is told from the two places every such change goes through (`add` and `relocate`).
   */
  placed: ((mobile: Mobile) => void) | undefined;
  /**
   * Set by the script system: asked before something happens, for the rules a
   * shard's scripts have laid down. Why it may not, or undefined if it may.
   * `what` is "harm", "cast", "use", "lift", "drop", "equip", "step", "speak",
   * "skill", "buy" or "sell".
   */
  forbidden: ((what: string, by: Mobile, about: unknown) => string | undefined) | undefined;
  /**
   * Set by the script system: a number the server has worked out, for a
   * shard's scripts to change: "hitChance" and "damage" (who, at whom),
   * "spellDamage" (caster, target), "skillGain" and "skillGainAmount" (who,
   * the skill's name).
   */
  adjusted: ((what: string, by: Mobile, about: unknown, value: number) => number) | undefined;
  /**
   * Set by the script system: what limits an account on this shard by its
   * kind (Endless Journey's free accounts): the most characters it may have
   * made (`characters`), and the most things its player's bank box holds
   * (`bankItems`). Undefined, or an answer of undefined, where nothing does.
   */
  accountLimits:
    | {
        characters?(account: string): number | undefined;
        bankItems?(owner: Mobile): number | undefined;
      }
    | undefined;
  /** Set by the script system: the season a player sees, by the client's number (season.ts): the "seasons" system's to say. */
  seasonFor: ((mobile: Mobile) => number | undefined) | undefined;
  /** Set by the script system: what the shard's systems make of a character about to be made ('onNewCharacter'). */
  newCharacter: ((made: NewCharacter) => NewCharacter) | undefined;
  /** Set by the script system: how old a character must be before its player may delete it, in days: the "character-rules" system's to say. */
  deleteAfterDays: (() => number | undefined) | undefined;
  /** Set by the script system: what the shard's systems add to someone's name for a viewer ("(Young)", a guild's "[ABC]" above it). */
  nameParts:
    | ((
        who: Mobile,
        viewer: Mobile | undefined,
      ) => { before: string; after: string; above: string })
    | undefined;
  /** Set by the server: told of something that went wrong in work nobody waits for. */
  trouble: ((what: string, error: unknown) => void) | undefined;
  /** Set by the script system: how many seconds a player's character stays in the world once their connection has closed (the "logout" rule); none if not set. */
  lingerFor: ((mobile: Mobile) => number) | undefined;
  /**
   * Set by the script system: what someone's words are to those who hear
   * them, where not everyone hears them as said (a ghost's moans to the
   * living). Undefined if everyone does.
   */
  garbled:
    | ((
        speaker: Mobile,
        hearers: readonly Mobile[],
        text: string,
      ) => { text: string; understands(listener: Mobile): boolean } | undefined)
    | undefined;
  /** Set by the script system: a player has picked something up, or used something, which was in a container or on the ground. */
  itemHandled:
    | ((
        mobile: Mobile,
        item: ItemRecord,
        how: 'lift' | 'use',
        from: ItemRecord | undefined,
      ) => void)
    | undefined;
  /** Set by the server: takes a character who lingers after their connection closed out of the world at once. */
  departNow: ((mobile: Mobile) => void) | undefined;
  /** Whether a staff member's access level has a permission ("command:go"): set by the server, which keeps the levels. */
  staffMay: ((mobile: Mobile, permission: string) => boolean) | undefined;
  /**
   * Set by the script system: how light the world is for someone, and how
   * far they see in the dark of their own (0 full day, higher darker, to
   * about 30), as the "light-cycle" system says: the hour, a dungeon's dark,
   * a spell or a thing worn. See light.ts.
   */
  lightLevels: ((mobile: Mobile) => { global: number; personal: number }) | undefined;
  /** Set by the script system: whether `viewer` sees a player's ghost, as the "ghosts" system says (the living, only while it shows itself). Everyone does, if not set. */
  ghostSeen: ((viewer: Mobile, ghost: Mobile) => boolean) | undefined;
  /** Set by the script system: someone is about to speak aloud, before their words reach anyone (a ghost shows itself, ServUO's CheckSpeechManifest). */
  speaking: ((mobile: Mobile) => void) | undefined;
  /** Set by the script system: someone would look into a container another carries (Snooping). */
  snoop: ((by: Mobile, container: ItemRecord) => void) | undefined;
  /** The client's virtue window (gump 461): asked for (button 1, with whose in the switches) or a virtue in it chosen (by its picture's number). */
  virtueRequest:
    ((by: Mobile, serial: number, button: number, switches: readonly number[]) => void) | undefined;
  /** Set by the script system: what a player has written in a book (its cover or its pages), or a page they want shown (packets 0x93, 0xD4, 0x66). */
  bookRequest: ((by: Mobile, request: BookRequest) => void) | undefined;
  /** Set by the script system: what a player has done at a bulletin board (packet 0x71): read, posted, removed. */
  boardRequest: ((by: Mobile, request: BoardRequest) => void) | undefined;
  /** Set by the script system: what a player has asked from the client's own windows: help, chat, a profile, a pet's new name (packets 0x9B, 0xB5, 0xB3, 0xB8, 0x75). */
  clientRequest: ((by: Mobile, request: ClientRequest) => void) | undefined;
  /** Set by the script system: told when a player has put something into a container (or onto a pile in one, which is then `item`). */
  itemStored: ((mobile: Mobile, item: ItemRecord, container: ItemRecord) => void) | undefined;
  /** Set by the script system: told when something has been put down on the ground. */
  itemDropped: ((mobile: Mobile, item: ItemRecord) => void) | undefined;
  /** Set by the script system: asked when an item's time on the ground is up. False if it is to stay. */
  itemDecays: ((item: ItemRecord) => boolean) | undefined;
  /**
   * What scripted systems offer to each other, and to the engines, by name:
   * each a set of things that can be asked of it. See SystemTools.provide.
   */
  readonly services = new Map<string, Readonly<Record<string, unknown>>>();
  /** Secure trades between players: opened by dropping something on another player. */
  readonly trades = new SecureTrades(this);
  /** Set by the script system: makes the handle scripts know a mobile by, and the one they know an item by. */
  handleOf: ((mobile: Mobile) => unknown) | undefined;
  /** How the game describes things for their tooltips, from Age of Shadows on: set by the scripts. */
  describe: Describer | undefined;
  thingOf: ((item: ItemRecord) => unknown) | undefined;
  /** Set by the script system: every spell the scripts describe, in order of its number. */
  spells: (() => readonly unknown[]) | undefined;
  /**
   * The law: what is a crime, who is a criminal, what colour a name is. Given
   * by a script (server/scripts/game/law); until one is, there is none.
   */
  law: Law = LAWLESS;
  /** Told by the law each time someone does something criminal, and each time anyone does anyone harm. */
  readonly onCrime: ((mobile: Mobile) => void)[] = [];
  readonly onHarm: ((attacker: Mobile, target: Mobile) => void)[] = [];
  /**
   * Set by the script system: told each time someone's use of a skill passed
   * its roll for a gain with the skill set to rise, after any gain was made
   * and also when none could be (the skill at its cap, or no room under the
   * cap on them all). It is when the stats a skill trains may rise.
   */
  skillExercised: ((mobile: Mobile, skill: number) => void) | undefined;
  /**
   * Set by the script system: told when a player has taken part of a pile
   * and left the rest. `taken` is the part lifted, which keeps the pile's
   * serial; `rest` is what stays where the pile was, a new item with a new
   * serial. Whoever keeps a record of the pile by its serial (a trash barrel
   * of what was thrown in) moves it to `rest` here.
   */
  itemSplit: ((mobile: Mobile, taken: ItemRecord, rest: ItemRecord) => void) | undefined;
  /** Set by the script system: told when something is put on or taken off. */
  itemEquipped: ((mobile: Mobile, item: ItemRecord) => void) | undefined;
  itemUnequipped: ((mobile: Mobile, item: ItemRecord) => void) | undefined;
  /** Set by the script system: told when what someone in the world wears has changed in any way. */
  wornChanged: ((mobile: Mobile) => void) | undefined;
  /** Set by the house system: whether an item is part of a building and so cannot be picked up. */
  isFixture: ((item: { serial: number; itemId: number }) => boolean) | undefined;
  private readonly terrains = new Map<number, { base: TileMatrix; terrain: Terrain }>();
  /** Mobiles bucketed into 16x16-tile sectors, so range queries stay local. */
  private readonly sectors = new Map<number, Set<Mobile>>();
  /** The players among them, by the same sectors: asked by `playerNear`. */
  private readonly playerSectors = new Map<number, Set<Mobile>>();
  /** The players, and the creatures that serve someone (a pet, something summoned): asked by `peopleInRange`. */
  private readonly peopleSectors = new Map<number, Set<Mobile>>();
  /** The creatures at rest, with no player near to think for: asked by `restingInRange`. */
  private readonly restingSectors = new Map<number, Set<Mobile>>();
  private readonly resting = new Set<Mobile>();

  private readonly corpseRecords = new Map<number, CorpseRecord>();

  /** Players' corpses, by the serial of the corpse item. Add and remove through the methods below. */
  get corpses(): ReadonlyMap<number, CorpseRecord> {
    return this.corpseRecords;
  }

  addCorpse(corpse: CorpseRecord): void {
    this.corpseRecords.set(corpse.serial, corpse);
    this.changes.corpse(corpse);
  }

  /** Puts back a corpse read from the database, without marking it as changed. */
  restoreCorpse(corpse: CorpseRecord): void {
    this.corpseRecords.set(corpse.serial, corpse);
  }

  constructor(definitions: readonly MapDefinition[]) {
    // A corpse's record goes when its item does, however that happens; and so does what its tooltip said.
    this.items.onDeleted = (item) => {
      if (this.corpseRecords.delete(item.serial)) this.changes.corpseDeleted(item.serial);
      itemGone(this, item);
    };
    // A changed item may say something else in its tooltip: those who see it are told.
    this.items.onChanged = (item) => itemChanged(this, item);
    // And a container says what it weighs with all it holds.
    this.items.onContentsChanged = (container) => contentsChanged(this, container);
    // As does the status bar of whoever carries it.
    this.items.onBurdenChanged = (holder) => burdenChanged(this, holder);
    this.items.onWornChanged = (serial) => {
      const mobile = this.mobiles.get(serial);
      if (mobile) this.wornChanged?.(mobile);
    };
    for (const definition of definitions)
      this.maps.set(definition.id, { ...definition, tiles: undefined });
    if (this.maps.size === 0) throw new Error('at least one map must be defined');
  }

  /** Every player character, online or not, by serial. Add and remove through the methods below. */
  get characters(): ReadonlyMap<number, CharacterRecord> {
    return this.characterRecords;
  }

  addCharacter(character: CharacterRecord): void {
    this.characterRecords.set(character.serial, character);
    if (character.serial >= this.nextMobileSerial) this.nextMobileSerial = character.serial + 1;
    this.changes.character(character.serial);
  }

  /** Removes a character and everything it owns. */
  deleteCharacter(serial: number): void {
    // One still lingering in the world after their player left goes from it first.
    const lingering = this.mobiles.get(serial);
    if (lingering?.lingering) this.departNow?.(lingering);
    for (const item of this.items.childrenOf(serial)) this.items.delete(item);
    const gone = this.characterRecords.get(serial);
    if (gone) this.events.emit('character.deleted', { serial, name: gone.name });
    this.characterRecords.delete(serial);
    this.changes.characterDeleted(serial);
  }

  get houses(): ReadonlyMap<number, HouseRecord> {
    return this.houseRecords;
  }

  /** The houses a character owns. */
  housesOwnedBy(owner: number): Iterable<HouseRecord> {
    return this.housesByOwner.get(owner) ?? [];
  }

  /** Keeps a house's record, and whose it is. */
  private keepHouse(house: HouseRecord): void {
    this.forgetHouse(house.serial);
    this.houseRecords.set(house.serial, house);
    this.own(house);
  }

  private forgetHouse(serial: number): HouseRecord | undefined {
    const house = this.houseRecords.get(serial);
    if (!house) return undefined;
    this.houseRecords.delete(serial);
    this.disown(house);
    return house;
  }

  private own(house: HouseRecord): void {
    let theirs = this.housesByOwner.get(house.owner);
    if (!theirs) this.housesByOwner.set(house.owner, (theirs = new Set()));
    theirs.add(house);
  }

  private disown(house: HouseRecord): void {
    const theirs = this.housesByOwner.get(house.owner);
    if (theirs?.delete(house) && theirs.size === 0) this.housesByOwner.delete(house.owner);
  }

  addHouse(house: HouseRecord): void {
    this.keepHouse(house);
    this.changes.house(house);
    this.events.emit('house.placed', {
      serial: house.serial,
      name: house.name,
      owner: house.owner,
      map: house.map,
      x: house.x,
      y: house.y,
    });
  }

  /** Gives a house a new owner or name (at most 60 letters). Use this, not assignment, so the change is saved. */
  changeHouse(serial: number, change: { owner?: number; name?: string }): void {
    const house = this.houseRecords.get(serial);
    if (!house) return;
    if (change.owner !== undefined && change.owner !== house.owner) {
      this.disown(house);
      house.owner = change.owner;
      this.own(house);
    }
    if (change.name !== undefined) house.name = change.name.slice(0, 60);
    this.changes.house(house);
  }

  /** Puts back a house read from the database, without marking it as changed. */
  restoreHouse(house: HouseRecord): void {
    this.keepHouse(house);
  }

  deleteHouse(serial: number): void {
    const house = this.forgetHouse(serial);
    if (!house) return;
    this.changes.houseDeleted(serial);
    this.events.emit('house.demolished', {
      serial,
      name: house.name,
      owner: house.owner,
      map: house.map,
      x: house.x,
      y: house.y,
    });
  }

  /**
   * A map's terrain as movement should see it: the client's land and statics,
   * plus the walls and floors of houses, plus items on the ground that block
   * or can be stood on (a closed door, a table).
   */
  private terrain(map: GameMap): Terrain | undefined {
    const base = map.tiles;
    const data = this.tileData;
    if (!base || !data) return undefined;
    const cached = this.terrains.get(map.id);
    if (cached?.base === base) return cached.terrain;

    const solid = TileFlag.impassable | TileFlag.surface;
    const terrain: Terrain = {
      data,
      tiles: {
        contains: (x, y) => base.contains(x, y),
        landId: (x, y) => base.landId(x, y),
        landZ: (x, y) => base.landZ(x, y),
        staticsAt: (x, y) => {
          const fixed = base.staticsAt(x, y);
          const built = this.houseStatics?.(map.id, x, y);
          const lying = this.items.at(map.id, x, y);
          if (!built && lying.length === 0) return fixed;
          const all = built ? [...fixed, ...built] : [...fixed];
          for (const item of lying) {
            if (item.place.kind !== 'world') continue;
            // A conjured barrier stands in for a stone wall, so it blocks even where its own graphic would not.
            if (item.data?.field?.blocks) all.push({ id: BARRIER, z: item.place.z });
            else if ((data.itemFlag(item.itemId) & solid) !== 0)
              all.push({ id: item.itemId, z: item.place.z });
          }
          return all;
        },
      },
    };
    this.terrains.set(map.id, { base, terrain });
    return terrain;
  }

  /** What movement is checked against on a map, or undefined without the client's files: for work that asks of many tiles at once (pathfinding.ts). One step is `tryStep`. */
  terrainOf(mapId: number): Terrain | undefined {
    return this.terrain(this.map(mapId));
  }

  get spawners(): ReadonlyMap<number, SpawnerRecord> {
    return this.spawnerRecords;
  }

  addSpawner(spawner: Omit<SpawnerRecord, 'id'>): SpawnerRecord {
    const record = { ...spawner, id: this.nextSpawnerId++ };
    this.spawnerRecords.set(record.id, record);
    this.changes.spawner(record);
    this.events.emit('spawner.added', { ...record });
    return record;
  }

  /** Puts back a spawner read from the database, without marking it as changed. */
  restoreSpawner(record: SpawnerRecord): void {
    this.spawnerRecords.set(record.id, record);
    if (record.id >= this.nextSpawnerId) this.nextSpawnerId = record.id + 1;
  }

  /** Changes a spawner where it is, keeping its number: what it keeps, how many, where, how far and how soon. Nothing if there is no such spawner. */
  changeSpawner(id: number, change: Partial<Omit<SpawnerRecord, 'id'>>): SpawnerRecord | undefined {
    const before = this.spawnerRecords.get(id);
    if (!before) return undefined;
    const record = { ...before, ...change, id };
    this.spawnerRecords.set(id, record);
    this.changes.spawner(record);
    this.events.emit('spawner.changed', { ...record, before: { ...before } });
    return record;
  }

  deleteSpawner(id: number): boolean {
    if (!this.spawnerRecords.delete(id)) return false;
    this.changes.spawnerDeleted(id);
    this.events.emit('spawner.removed', { id });
    return true;
  }

  allocateMobileSerial(): number {
    return this.nextMobileSerial++;
  }

  traits(itemId: number): ItemTraits {
    return itemTraits(this.tileData, itemId, this.era);
  }

  map(id: number): GameMap {
    const map = this.maps.get(id) ?? this.maps.values().next().value;
    if (!map) throw new Error('no maps defined');
    return map;
  }

  /** Which Haven Trammel's map files have, or undefined where it cannot be told from them (no files, or no Trammel). */
  get havenOnMap(): Haven | undefined {
    return havenOf(this.maps.get(1)?.tiles);
  }

  /**
   * Which Haven this world has (haven.ts): the one its map files have, and
   * where that cannot be told, the one of its era, New Haven being of
   * Mondain's Legacy's time.
   */
  get haven(): Haven {
    return this.havenOnMap ?? (atLeast(this.era, 'ml') ? 'new haven' : 'old haven');
  }

  /** Which Magincia the map files have (Felucca's, or Trammel's where Felucca's do not tell), or undefined where they do not tell: the ruins' years' data, or none. */
  get maginciaOnMap(): Magincia | undefined {
    return maginciaOf(this.maps.get(0)?.tiles) ?? maginciaOf(this.maps.get(1)?.tiles);
  }

  /**
   * Which Magincia this world has (magincia.ts): the one its map files have,
   * and where that cannot be told, the one of its era, New Magincia being of
   * High Seas' time.
   */
  get magincia(): Magincia {
    return this.maginciaOnMap ?? (atLeast(this.era, 'hs') ? 'new magincia' : 'old magincia');
  }

  /** Lets go of the maps' files: when the server stops, or the world is done with. Nothing may be asked of the terrain after. */
  closeMaps(): void {
    for (const map of this.maps.values()) map.tiles?.close();
  }

  /** How many blocks each map's patch files replace, by the map's number: what clients are told (0xBF 0x18). */
  get mapPatches(): ({ land: number; statics: number } | undefined)[] {
    const counts: ({ land: number; statics: number } | undefined)[] = [];
    for (const map of this.maps.values()) counts[map.id] = map.tiles?.patches;
    return counts;
  }

  private static sectorKey(map: number, sectorX: number, sectorY: number): number {
    return sectorKeyOf(map, sectorX, sectorY);
  }

  private sectorOf(mobile: Mobile): number {
    return World.sectorKey(mobile.map, mobile.x >> SECTOR_SHIFT, mobile.y >> SECTOR_SHIFT);
  }

  private enterSector(mobile: Mobile): void {
    const key = this.sectorOf(mobile);
    file(this.sectors, key, mobile);
    if (!mobile.npc) file(this.playerSectors, key, mobile);
    if (isPerson(mobile)) file(this.peopleSectors, key, mobile);
    if (this.resting.has(mobile)) file(this.restingSectors, key, mobile);
  }

  private leaveSector(mobile: Mobile): void {
    const key = this.sectorOf(mobile);
    unfile(this.sectors, key, mobile);
    unfile(this.playerSectors, key, mobile);
    unfile(this.peopleSectors, key, mobile);
    if (this.resting.has(mobile)) unfile(this.restingSectors, key, mobile);
  }

  /** A creature has got a master or lost one, or has become something summoned or stopped being it: call it after the change. */
  servingChanged(mobile: Mobile): void {
    if (this.mobiles.get(mobile.serial) !== mobile) return;
    const key = this.sectorOf(mobile);
    if (isPerson(mobile)) file(this.peopleSectors, key, mobile);
    else unfile(this.peopleSectors, key, mobile);
  }

  /** Marks a creature as at rest, or as no longer so: `restingInRange` finds those that are. One that leaves the world is not. */
  setResting(mobile: Mobile, on: boolean): void {
    if (this.resting.has(mobile) === on) return;
    if (on) {
      if (this.mobiles.get(mobile.serial) !== mobile) return;
      this.resting.add(mobile);
      file(this.restingSectors, this.sectorOf(mobile), mobile);
    } else {
      this.resting.delete(mobile);
      unfile(this.restingSectors, this.sectorOf(mobile), mobile);
    }
  }

  add(mobile: Mobile): void {
    this.mobiles.set(mobile.serial, mobile);
    this.enterSector(mobile);
    if (!mobile.npc) {
      this.players.add(mobile);
      this.placed?.(mobile);
    }
  }

  remove(mobile: Mobile): void {
    this.mobiles.delete(mobile.serial);
    this.players.delete(mobile);
    this.leaveSector(mobile);
    this.resting.delete(mobile);
  }

  /**
   * Whether a player is within `range` tiles of a point (a square, as the client measures it):
   * one being played, one lingering after leaving, or one dead. Asked of the players' own
   * index by sector, so it costs the same however many creatures stand about.
   */
  playerNear(map: number, x: number, y: number, range: number): boolean {
    if (this.players.size === 0) return false;
    const minX = Math.max(0, x - range) >> SECTOR_SHIFT;
    const minY = Math.max(0, y - range) >> SECTOR_SHIFT;
    const maxX = (x + range) >> SECTOR_SHIFT;
    const maxY = (y + range) >> SECTOR_SHIFT;
    for (let sx = minX; sx <= maxX; sx++) {
      for (let sy = minY; sy <= maxY; sy++) {
        const players = this.playerSectors.get(World.sectorKey(map, sx, sy));
        if (!players) continue;
        for (const player of players)
          if (Math.abs(player.x - x) <= range && Math.abs(player.y - y) <= range) return true;
      }
    }
    return false;
  }

  /** Moves a mobile, to another map if one is said, keeping the sector index right. Use this instead of assigning x/y. */
  relocate(mobile: Mobile, to: Point3 & { map?: number }, walking = false): void {
    // Most steps stay within a sector, and leave the index as it is.
    const stays =
      (to.map === undefined || to.map === mobile.map) &&
      to.x >> SECTOR_SHIFT === mobile.x >> SECTOR_SHIFT &&
      to.y >> SECTOR_SHIFT === mobile.y >> SECTOR_SHIFT;
    if (!stays) this.leaveSector(mobile);
    if (to.map !== undefined) mobile.map = to.map;
    mobile.x = to.x;
    mobile.y = to.y;
    mobile.z = to.z;
    if (!stays) this.enterSector(mobile);
    // Put there by something, and not by a step of its own: a creature is saved with what moved it (a ship, a house).
    if (!walking) mobile.changed?.(mobile);
    if (this.characterRecords.has(mobile.serial)) this.changes.character(mobile.serial);
    if (!mobile.npc) this.placed?.(mobile);
  }

  /** The most any client is shown in the world's era: 24 tiles from Time of Legends, 18 before. */
  maxViewRange(): number {
    return atLeast(this.era, 'tol') ? MAX_UPDATE_RANGE : UPDATE_RANGE;
  }

  /** How far a mobile is shown what is around it: what its client asked for, as far as the era allows. */
  viewRangeOf(mobile: Mobile): number {
    return Math.max(UPDATE_RANGE, Math.min(mobile.viewRange, this.maxViewRange()));
  }

  /** Whether a point is within a mobile's sight, by its own view range. */
  inViewOf(viewer: Mobile, map: number, x: number, y: number): boolean {
    const range = this.viewRangeOf(viewer);
    return viewer.map === map && Math.abs(viewer.x - x) <= range && Math.abs(viewer.y - y) <= range;
  }

  /**
   * The players being played that a point is within sight of, each by their own view range: whom
   * to tell what happens there, since only a client is told anything. Found in the players' own
   * index by sector, so telling of a creature's step costs the same however many other creatures
   * stand about it.
   */
  watchersOf(map: number, x: number, y: number): Mobile[] {
    const found: Mobile[] = [];
    if (this.players.size === 0) return found;
    const most = this.maxViewRange();
    const minX = Math.max(0, x - most) >> SECTOR_SHIFT;
    const minY = Math.max(0, y - most) >> SECTOR_SHIFT;
    const maxX = (x + most) >> SECTOR_SHIFT;
    const maxY = (y + most) >> SECTOR_SHIFT;
    for (let sx = minX; sx <= maxX; sx++) {
      for (let sy = minY; sy <= maxY; sy++) {
        const players = this.playerSectors.get(World.sectorKey(map, sx, sy));
        if (!players) continue;
        for (const player of players) {
          if (!player.client) continue;
          const range = most === UPDATE_RANGE ? most : this.viewRangeOf(player);
          if (Math.abs(player.x - x) <= range && Math.abs(player.y - y) <= range)
            found.push(player);
        }
      }
    }
    return found;
  }

  /**
   * After a step from `from` to `to`, the watchers (`watchersOf`) who saw both, those who see only
   * where it went, and those who saw only where it was: all found in one look about.
   */
  watchersOfMove(
    map: number,
    from: Spot2,
    to: Spot2,
    but: Mobile,
  ): { still: Mobile[]; met: Mobile[]; left: Mobile[] } {
    const [still, met, left]: [Mobile[], Mobile[], Mobile[]] = [[], [], []];
    const most = this.maxViewRange();
    // Far apart (a script sent them on as they stepped), nothing is gained by one look about the two.
    if (Math.abs(from.x - to.x) > most || Math.abs(from.y - to.y) > most) {
      const saw = new Set(this.watchersOf(map, from.x, from.y));
      saw.delete(but);
      for (const player of this.watchersOf(map, to.x, to.y))
        if (player !== but) (saw.delete(player) ? still : met).push(player);
      return { still, met, left: [...saw] };
    }
    const minX = Math.max(0, Math.min(from.x, to.x) - most) >> SECTOR_SHIFT;
    const minY = Math.max(0, Math.min(from.y, to.y) - most) >> SECTOR_SHIFT;
    const maxX = (Math.max(from.x, to.x) + most) >> SECTOR_SHIFT;
    const maxY = (Math.max(from.y, to.y) + most) >> SECTOR_SHIFT;
    for (let sx = minX; sx <= maxX; sx++) {
      for (let sy = minY; sy <= maxY; sy++) {
        const players = this.playerSectors.get(World.sectorKey(map, sx, sy));
        if (!players) continue;
        for (const player of players) {
          if (!player.client || player === but) continue;
          const range = most === UPDATE_RANGE ? most : this.viewRangeOf(player);
          const sees = Math.abs(player.x - to.x) <= range && Math.abs(player.y - to.y) <= range;
          const saw = Math.abs(player.x - from.x) <= range && Math.abs(player.y - from.y) <= range;
          if (sees) (saw ? still : met).push(player);
          else if (saw) left.push(player);
        }
      }
    }
    return { still, met, left };
  }

  /** Mobiles within `range` tiles of a point (a square, as the client measures it). */
  mobilesInRange(map: number, x: number, y: number, range = UPDATE_RANGE): Mobile[] {
    return World.inRangeOf(this.sectors, map, x, y, range);
  }

  /**
   * The players within `range` tiles of a point, with the creatures that serve someone (a pet,
   * something summoned), the dead and the hidden among them: whom a monster may go for. It costs
   * the same however many wild creatures stand about.
   */
  peopleInRange(map: number, x: number, y: number, range: number): Mobile[] {
    return World.inRangeOf(this.peopleSectors, map, x, y, range);
  }

  /** The creatures at rest (`setResting`) within `range` tiles of a point. */
  restingInRange(map: number, x: number, y: number, range: number): Mobile[] {
    return World.inRangeOf(this.restingSectors, map, x, y, range);
  }

  /**
   * The mobiles within `range` tiles of `at` that are not within it of `but`: who has come into
   * sight after a step from `but` to `at`, and the other way about who has gone out of it. Only
   * the sectors of the strip between the two are looked through.
   */
  mobilesComeInto(map: number, at: Spot2, but: Spot2, range: number): Mobile[] {
    const found: Mobile[] = [];
    for (const key of stripSectors(map, at, but, range)) {
      const sector = this.sectors.get(key);
      if (!sector) continue;
      for (const mobile of sector)
        if (
          Math.abs(mobile.x - at.x) <= range &&
          Math.abs(mobile.y - at.y) <= range &&
          (Math.abs(mobile.x - but.x) > range || Math.abs(mobile.y - but.y) > range)
        )
          found.push(mobile);
    }
    return found;
  }

  private static inRangeOf(
    sectors: ReadonlyMap<number, ReadonlySet<Mobile>>,
    map: number,
    x: number,
    y: number,
    range: number,
  ): Mobile[] {
    const found: Mobile[] = [];
    if (sectors.size === 0) return found;
    const minX = Math.max(0, x - range) >> SECTOR_SHIFT;
    const minY = Math.max(0, y - range) >> SECTOR_SHIFT;
    const maxX = (x + range) >> SECTOR_SHIFT;
    const maxY = (y + range) >> SECTOR_SHIFT;
    for (let sx = minX; sx <= maxX; sx++) {
      for (let sy = minY; sy <= maxY; sy++) {
        const sector = sectors.get(World.sectorKey(map, sx, sy));
        if (!sector) continue;
        for (const mobile of sector) {
          if (Math.abs(mobile.x - x) <= range && Math.abs(mobile.y - y) <= range)
            found.push(mobile);
        }
      }
    }
    return found;
  }

  /**
   * Where one step in `facing` from a point would lead, or undefined if it is
   * blocked. Without terrain data every step inside the map is allowed.
   */
  tryStep(from: Point3 & { map: number }, facing: number, gait?: Gait): Point3 | undefined {
    const map = this.map(from.map);
    const [dx, dy] = directionOffset(facing);
    const x = from.x + dx;
    const y = from.y + dy;
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return undefined;
    // Someone designing a house walks the floor they are on, walls or none, and no further.
    const area = (from as { walkArea?: Mobile['walkArea'] }).walkArea;
    if (area && area.map === from.map)
      return x >= area.x1 && x <= area.x2 && y >= area.y1 && y <= area.y2
        ? { x, y, z: area.z }
        : undefined;
    const terrain = this.terrain(map);
    if (!terrain) return { x, y, z: from.z };

    const z = checkMovement(terrain, from, facing, gait ?? this.gaitOf(from));
    return z === undefined ? undefined : { x, y, z };
  }

  /**
   * How something moves (movement.ts): a gargoyle in the air may cross what
   * is made to be flown over (Mobile's flying); a creature goes over water
   * if its kind swims, and over nothing else if it lives in water; and a
   * creature takes a diagonal with one side clear where a player needs both.
   * The dead (a ghost, a dead bonded pet) and one in the staff's grey body
   * (0x3db) walk through doors, as the client lets them.
   * A bare spot is someone on foot. A way found for a creature from spot to
   * spot (pathfinding.ts) is asked with the creature's own gait.
   */
  gaitOf(from: object): Gait {
    const mover = from as { flying?: boolean; npc?: Mobile['npc']; dead?: boolean; body?: number };
    const kind = mover.npc?.definition;
    return {
      ...(mover.dead === true || mover.body === GM_BODY ? { passesDoors: true } : {}),
      ...(mover.flying === true ? { flying: true } : {}),
      ...(kind?.swims || kind?.waterOnly ? { swims: true } : {}),
      ...(kind?.waterOnly ? { waterOnly: true } : {}),
      ...(mover.npc ? { cutsCorners: true } : {}),
    };
  }

  /** Whether a map is one this world has and may be travelled to in its era. */
  mapOpen(id: number): boolean {
    const map = this.maps.get(id);
    return map !== undefined && (map.since === undefined || atLeast(this.era, map.since));
  }

  /**
   * The era the world is in. It is kept with the world and not in the config
   * file, because moving forward is something done to the world's data: a
   * world made before eras were kept is pre-AOS, which is all there was.
   */
  get era(): EraKey {
    const kept = this.scriptData.get(WORLD_STORE)?.get('era');
    return isEraKey(kept) ? kept : DEFAULT_ERA;
  }

  /** The world's moves from one era to another, oldest first, with the backup made before each. */
  get eraHistory(): readonly EraMove[] {
    const kept = this.scriptData.get(WORLD_STORE)?.get('eraHistory');
    return Array.isArray(kept) ? (kept as EraMove[]) : [];
  }

  /** Puts the world in an era, noting the move. Whether it may move is for whoever calls this to have checked. */
  setEra(era: EraKey, move: Omit<EraMove, 'from' | 'to' | 'time'>): void {
    const from = this.era;
    this.setScriptData(WORLD_STORE, 'era', era);
    this.setScriptData(WORLD_STORE, 'eraHistory', [
      ...this.eraHistory,
      { from, to: era, time: new Date().toISOString(), ...move },
    ]);
  }

  /** Sets, or with `undefined` removes, one of the things a scripted system keeps, and marks it for saving. */
  setScriptData(system: string, key: string, value: unknown): void {
    let kept = this.scriptData.get(system);
    if (!kept) this.scriptData.set(system, (kept = new Map()));
    if (value === undefined) kept.delete(key);
    else kept.set(key, value);
    this.changes.script(system, key);
  }

  /**
   * What an item is as a weapon, if it is one: by its scripted kind if that
   * says, or else by its graphic. One that is a weapon only from a later era
   * (the smith's hammer, from Age of Shadows on) is none before it.
   */
  weaponOf(item: ItemRecord): WeaponDefinition | undefined {
    const own = this.kindWeapon?.(item);
    if (own === null) return undefined;
    const weapon = own ?? this.content.weapons.get(item.itemId);
    if (weapon?.since !== undefined && !atLeast(this.era, weapon.since)) return undefined;
    // A graphic that is a tool too is a weapon only in a thing made or found as the weapon.
    if (weapon?.onlyMarked && item.data?.props?.['asWeapon'] !== true) return undefined;
    // Numbers staff gave this one weapon of its own ([props), in every era's place.
    const given = item.data?.props?.['ownWeapon'] as
      { damage?: [number, number]; speed?: number; strength?: number; range?: number } | undefined;
    if (!weapon || !given || typeof given !== 'object') return weapon;
    const mine = <
      T extends { damage: readonly [number, number]; speed: number; strength?: number },
    >(
      numbers: T,
    ): T => ({
      ...numbers,
      ...(given.damage ? { damage: given.damage } : {}),
      ...(given.speed !== undefined ? { speed: given.speed } : {}),
      ...(given.strength !== undefined ? { strength: given.strength } : {}),
    });
    return {
      ...mine(weapon),
      ...(weapon.aos ? { aos: mine(weapon.aos) } : {}),
      ...(weapon.ranged && given.range !== undefined
        ? { ranged: { ...weapon.ranged, range: given.range } }
        : {}),
    };
  }

  /** What an item is worth as armour or as a shield, if anything: by its scripted kind if that says, or else by its graphic. */
  armourOf(item: ItemRecord): number | undefined {
    const rating = this.kindArmour?.(item) ?? this.content.armor.get(item.itemId);
    // What a script has added to this one piece, as the making of an exceptional one does.
    const added = item.data?.props?.['armourBonus'];
    return rating !== undefined && typeof added === 'number' ? rating + added : rating;
  }

  /**
   * Whether there is a clear line between two points on a map: no hill, wall,
   * window, building or closed door in the way. Without terrain data nothing
   * is ever in the way.
   */
  lineOfSight(mapId: number, from: Point3, to: Point3): boolean {
    const map = this.map(mapId);
    const base = map.tiles;
    const data = this.tileData;
    if (!base || !data) return true;
    return lineOfSight(
      {
        data,
        tiles: base,
        objectsAt: (x, y) => {
          const built = this.houseStatics?.(mapId, x, y) ?? [];
          const lying = this.items.at(mapId, x, y);
          if (lying.length === 0) return built;
          const all = [...built];
          for (const item of lying) {
            // A conjured barrier stands in for the wall of stone it is.
            if (item.place.kind === 'world')
              all.push({
                id: item.data?.field?.blocks ? BARRIER : item.itemId,
                z: item.place.z,
              });
          }
          return all;
        },
      },
      from,
      to,
    );
  }

  /**
   * Whether a mobile has a clear line to someone, to something, or to a spot:
   * from its eyes to the other's chest, to the middle of the thing, or to the
   * spot itself. Staff see through everything, and anyone can see what they
   * carry. This is about walls, not about the hidden; see hiding.ts for those.
   */
  sees(viewer: Mobile, target: Mobile | ItemRecord | Point3): boolean {
    if (viewer === target || viewer.accessLevel > 0) return true;
    const eye = { x: viewer.x, y: viewer.y, z: viewer.z + EYE_HEIGHT };
    if ('itemId' in target) {
      const root = this.items.rootOf(target);
      if (!root) return false;
      if (root.kind === 'mobile') {
        const holder = this.mobiles.get(root.serial);
        return holder !== undefined && this.sees(viewer, holder);
      }
      if (root.map !== viewer.map) return false;
      // What is inside something is where that thing is.
      let outer = target;
      for (let place = outer.place; place.kind === 'container'; place = outer.place) {
        const parent = this.items.get(place.parent);
        if (!parent) break;
        outer = parent;
      }
      const z = outer.place.kind === 'world' ? outer.place.z : 0;
      return this.lineOfSight(root.map, eye, {
        x: root.x,
        y: root.y,
        z: z + Math.floor((this.tileData?.itemHeight(outer.itemId) ?? 0) / 2) + 1,
      });
    }
    if ('serial' in target) {
      return (
        target.map === viewer.map &&
        this.lineOfSight(viewer.map, eye, {
          x: target.x,
          y: target.y,
          z: target.z + EYE_HEIGHT,
        })
      );
    }
    return this.lineOfSight(viewer.map, eye, target);
  }

  /**
   * Where a mobile could stand on a tile, or undefined if it could not. Without terrain, any tile on the map at height 0.
   * With a `gait` (a creature kind's `swims` and `waterOnly`), where one moving so could be: on the water, for those.
   */
  standableZ(mapId: number, x: number, y: number, gait?: Gait): number | undefined {
    const map = this.map(mapId);
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return undefined;
    const terrain = this.terrain(map);
    return terrain ? standableZ(terrain, x, y, gait) : 0;
  }

  /**
   * How far above where it would come to rest a thing put down on a tile
   * lies, for what already lies there: each thing lying loose on the tile
   * from that height up raises it by its own height, so that things put down
   * on one spot lie one above another. Null if the pile already reaches
   * `maxZ`, as high as whoever puts it down can reach; 0 without client data.
   */
  pileHeight(mapId: number, x: number, y: number, restingAt: number, maxZ: number): number | null {
    const data = this.tileData;
    if (!data) return 0;
    let rise = 0;
    for (const item of this.items.at(mapId, x, y)) {
      if (item.place.kind !== 'world' || item.place.z < restingAt || item.place.z > maxZ) continue;
      // What can be stood on is part of what the thing rests on already; a closed door or a
      // conjured wall is not lain on but in the way (roomToLie).
      if ((data.itemFlag(item.itemId) & TileFlag.surface) !== 0 || this.blocksLying(item)) continue;
      const height = data.itemCalcHeight(item.itemId);
      if (item.place.z + height >= maxZ) return null;
      rise += height;
    }
    return restingAt + rise > maxZ ? null : rise;
  }

  /**
   * How much strength a piece of armour or a shield asks of whoever would
   * wear it, if any: its scripted kind's (`world.kindArmourStrength`) or its
   * graphic's (`content.armourStrength`), less its own Lower Requirements
   * from Age of Shadows on.
   */
  armourStrengthOf(item: ItemRecord): number | undefined {
    const needs = this.kindArmourStrength?.(item) ?? this.content.armourStrength?.get(item.itemId);
    if (!needs || !(needs > 0)) return undefined;
    const lower = atLeast(this.era, 'aos')
      ? (item.data?.props?.['properties'] as Record<string, unknown> | undefined)?.[
          'lowerRequirements'
        ]
      : undefined;
    return typeof lower === 'number'
      ? Math.trunc((needs * (100 - Math.min(100, Math.max(0, lower)))) / 100)
      : needs;
  }

  /** Every one of the map's own statics in an area (`x0, y0` to short of `x1, y1`), by its tile, graphic and height: none without terrain. */
  eachStatic(
    mapId: number,
    area: readonly [number, number, number, number],
    each: (x: number, y: number, graphic: number, z: number) => void,
  ): void {
    // Only the map asked for: none of another's where the world lacks it.
    this.maps.get(mapId)?.tiles?.eachStatic(area[0], area[1], area[2], area[3], each);
  }

  /** How many of the map's own statics lie on a tile: none without terrain. */
  staticCount(mapId: number, x: number, y: number): number {
    const map = this.map(mapId);
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return 0;
    return map.tiles?.staticsAt(x, y).length ?? 0;
  }

  /** Whether a person (sixteen high) has room at a height on a tile, on something to stand on there. Without terrain, anywhere on the map. */
  canFit(mapId: number, x: number, y: number, z: number, height = 16): boolean {
    const map = this.map(mapId);
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    const terrain = this.terrain(map);
    return terrain ? canFit(terrain, x, y, z, height) : true;
  }

  /** Whether a tile is one made to be flown over (Stygian Abyss's flight paths). */
  overFlightPath(mapId: number, x: number, y: number): boolean {
    const map = this.map(mapId);
    const terrain = this.terrain(map);
    return terrain ? overFlightPath(terrain, x, y) : false;
  }

  /**
   * Whether a wall stands on a tile within a man's height of a height: one of
   * the map's or a building's. Without terrain there are no walls.
   */
  wallAt(mapId: number, x: number, y: number, z: number): boolean {
    const map = this.map(mapId);
    const terrain = this.terrain(map);
    if (!terrain || !terrain.tiles.contains(x, y)) return false;
    return terrain.tiles
      .staticsAt(x, y)
      .some(
        (tile) =>
          (terrain.data.itemFlag(tile.id) & TileFlag.wall) !== 0 &&
          z + 16 > tile.z &&
          tile.z + terrain.data.itemHeight(tile.id) > z,
      );
  }

  /**
   * Where something put down on a tile comes to rest: the top of the highest
   * thing there to lie on (the ground, a floor, a table, of the map's, a
   * building's or lying there) that is no higher than `maxZ`. Null if there
   * is nothing to lie on (water, rock, off the map); undefined without
   * terrain, where nothing is known of the tile.
   */
  restingZ(mapId: number, x: number, y: number, maxZ: number): number | null | undefined {
    const map = this.map(mapId);
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
    const terrain = this.terrain(map);
    return terrain ? (restingZ(terrain, x, y, maxZ) ?? null) : undefined;
  }

  /**
   * Whether a thing of this graphic, come to rest at `z` on a tile, has room there: no wall or
   * other fixed part of the map or of a building stands where it would lie, nor a blocker put
   * there (a closed door, a conjured wall), and the ground does not rise through it. What else
   * lies loose there is the pile it lies on top of, so not in its way. True without client data,
   * where nothing is known of the tile.
   */
  roomToLie(mapId: number, x: number, y: number, z: number, itemId: number): boolean {
    const map = this.map(mapId);
    const terrain = this.terrain(map);
    if (!terrain || !map.tiles) return true;
    const fixed: StaticTile[] = [...map.tiles.staticsAt(x, y)];
    const built = this.houseStatics?.(mapId, x, y);
    if (built) fixed.push(...built);
    for (const lying of this.items.at(mapId, x, y)) {
      if (lying.place.kind !== 'world' || !this.blocksLying(lying)) continue;
      fixed.push({ id: lying.data?.field?.blocks ? BARRIER : lying.itemId, z: lying.place.z });
    }
    const height = Math.max(1, terrain.data.itemHeight(itemId));
    return roomToLie(terrain, fixed, x, y, z, height);
  }

  /** Whether a thing put on the ground stands in the way of what is put down there, rather than being lain on: a closed door, a conjured wall. */
  private blocksLying(item: ItemRecord): boolean {
    if (item.data?.field?.blocks) return true;
    const data = this.tileData;
    return data !== undefined && (data.itemFlag(item.itemId) & TileFlag.impassable) !== 0;
  }

  /** The height to stand at on a tile, for placing something there directly. Falls back to `fallback` without terrain. */
  surfaceZ(mapId: number, x: number, y: number, fallback: number): number {
    const map = this.map(mapId);
    const terrain = this.terrain(map);
    return terrain ? surfaceZ(terrain, x, y) : fallback;
  }
}
