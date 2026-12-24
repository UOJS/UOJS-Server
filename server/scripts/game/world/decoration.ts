import {
  client,
  system,
  type Being,
  type DecorationList,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { DecorationFixtures } from './decoration-items.ts';
import { SPIKE_TRAPS } from './traps-items.ts';
import type { Books } from '../items/books.ts';
import type { FillableContainers } from './fillable-containers.ts';
import type { Locks } from '../items/locks.ts';
import type { PuzzleChests } from '../items/puzzle-chests.ts';
import type { SacredQuest } from '../quests/sacred-quest.ts';
import { DOOR_LINKS, doorFacing } from '../housing/_doors.ts';
import { DOOR_AREAS, darkWoodDoor, findDoorways, type Doorway } from './_door-frames.ts';

/**
 * The world's decoration, from the decoration files (the content folder's
 * decoration.json), placed when staff ask.
 *
 * Every list on a map the world has open, whose expansion's era has come
 * (Haven and the quests of Age of Shadows wait for it; Tokuno's and the
 * Samurai quests on Malas for Samurai Empire; New Haven, Heartwood and
 * Mondain's Legacy's dungeons for Mondain's Legacy), is placed where it
 * stands, as scenery that nobody can pick up and that never decays (and what
 * an era took away, the Haven of before's from Mondain's Legacy, is taken
 * away as it is asked again):
 *
 * - ordinary things by their look, so that what this server's own kinds
 *   are by their look (chests and crates, beverages, clocks, forges and
 *   anvils, the training dummies and archery buttes, the bulletin boards,
 *   the lamp posts and lanterns) work as they do anywhere;
 * - doors, gates and the dungeons' secret doors, each facing as its file says;
 * - signs and fixtures named in the client's own words (game/world/decoration-items.ts);
 * - the shrines' ankhs, both halves, bloodied where the file says;
 * - add-ons (ovens, beds, looms, troughs and the rest), each piece where
 *   the add-on puts it;
 * - the dungeons' traps, as real traps (game/world/traps.ts);
 * - keyword teleporters and Wind's skill teleporter, unseen; warnings and hints;
 * - the books of the libraries and the journals in the dungeons, with
 *   their words, sealed; blank books as blank books;
 * - Khaldun's puzzle chests, filled and locked by their own system
 *   (game/items/puzzle-chests.ts);
 * - the Community Collections' donation boxes in the Vesper Museum and the
 *   Moonglow Zoo, from Mondain's Legacy on (game/features/collections/index.ts);
 * - the serpent pillars that carry ships to the far seas, each with its word
 *   and the sea it leads to (what they do is the boats system's);
 * - Malas's mark containers: a pouch, or a heap of bones of hue 1102,
 *   that takes nothing but recall runes, and marks each one that goes in for
 *   the hidden place it leads to, named "strange location", so that a rune
 *   taken out leads there. One of them locks itself: a lock no pick opens,
 *   which Unlock does (a strength of -255), and which locks again five
 *   minutes after it is opened, a time kept across a restart. A locked one
 *   takes nothing but from staff.
 * - From Stygian Abyss on, Ter Mur's (game/world/decoration-items.ts): the
 *   Royal City's smithy, loom and soul forges, the Shrine of Singularity's
 *   books, the Abyss's ankhs and its resurrection gates, the Tomb of Kings'
 *   gate to the Abyss (a moongate that always leads there), the Underworld's
 *   memorial stone and its way into the Abyss, which only one who has done
 *   the Sacred Quest may take. Its blockers are unseen.
 *
 * A thing is not placed where one of the same look
 * already stands at the same height (a door, where any door stands within
 * a few steps of its height), so asking again places only what is missing:
 * what a later era brings, or what was taken away.
 *
 * What is not placed, said to staff by the type the file gives it, the
 * commonest first:
 * what other systems place (the dungeon stairs' teleporters, the public
 * moongates, Doom's and the star room's fittings, Mondain's Legacy's dungeon
 * entrances and the Citadel's secret walls: game/features/ml-dungeons/index.ts; the Underworld's
 * secret walls, vine-covered walls, switches, key fragments and quest hints:
 * game/features/underworld/index.ts; the gates out of the Stygian Abyss's instanced lairs:
 * game/features/peerless/sa.ts); and what belongs to quests and systems this server does
 * not have (the quest teleporters and barriers, Haven's cannons). What the files say of a light's shape (its "Light" setting) is left to the client, which
 * lights each lamp by its look; a dye tub keeps its own colour. A fillable
 * container (a town's chest, crate, barrel or bookcase) is handed to the
 * fillable containers system (fillable-containers.ts), which fills it with
 * what its shop keeps, or the content its file says, and fills it again.
 *
 * And the towns' doors: the map files hold the frames of their doorways but
 * not their doors, which are hung here in each doorway the map's frames make
 * (game/world/_door-frames.ts), a dark wood door, or a double door, whose
 * halves swing together. Where a door of the files stands in a doorway
 * already, it is left as it is. Two doors of the files hung side by side as a
 * double door's halves swing together too.
 *
 * Staff do it with [decorate (or "remove" to take it all away again), or
 * from the World page of the panel.
 */

/** Where the towns' doors are kept among what was placed, as a file's things are. */
const TOWN_DOORS = 'town doors';

/** The types of the files that are placed by other systems, belong to what this server does not have, or are of later eras. */
const LEFT_OUT: ReadonlySet<string> = new Set([
  // Placed by other systems: the teleporters system's stairs, the public moongates, the champion spawns' and Doom's own.
  'Teleporter',
  'PublicMoongate',
  'ChampionSkullPlatform',
  'BellOfTheDead',
  'SummoningAltar',
  // Quests' own things, which their quest lines place (Haven's, Dark Tides', Haochi's and Emino's: game/features/uzeraans-turmoil/index.ts, game/features/dark-tides/index.ts, game/features/dojo-quests/haochi.ts, game/features/dojo-quests/emino.ts), and systems not here.
  'CrystalTeleporter',
  'DarkTidesTeleporter',
  'UzeraanTurmoilTeleporter',
  'WhiteNinjaQuestTeleporter',
  'GreenNinjaQuestTeleporter',
  'BlueNinjaQuestTeleporter',
  'TeleportRope',
  'VaultOfSecretsBarrier',
  'CrystalCaveBarrier',
  'GuardianBarrier',
  'MaabusCoffin',
  'KronusScrollBox',
  'DaemonBloodChest',
  'EminosKatanaChest',
  'HaochisTreasureChest',
  'HaochisKatanaGenerator',
  'HonorCandle',
  'Cannon',
  'RejuvinationAnkhWest',
  'RejuvinationAnkhNorth',
  'RecallRune',
  'EasterEggs',
  // Mondain's Legacy's dungeons' own ways in and about, which ask something of whoever uses them (a bone machete, a ticket, a rope, a quest), and the Citadel's secret walls and their switches: the ml-dungeons system places them, with what they ask.
  'SanctuaryTele',
  'PaintedCavesTele',
  'BlightedGroveTele',
  'BlightedGroveTreeInTele',
  'BlightedGroveTreeOutTele',
  'PrismOfLightTele',
  'PrismOfLightTeleFel',
  'ParoxysmusTele',
  'ParoxysmusTeleFel',
  'TwistedWealdTele',
  'BedlamTele',
  'LabyrinthTele',
  'LabyrinthIslandTele',
  'SecretWall',
  'SecretSwitch',
  // Stygian Abyss's: the Underworld's secret walls, switches, key fragments and quest hints, which its system places with its puzzles (game/features/underworld/index.ts); and the instanced lairs' gates out, which their system places (game/features/peerless/sa.ts).
  'SecretShadowWallNS',
  'SecretDungeonWallNS',
  'UnderworldSwitchWE',
  'Bluekeyfragment',
  'Redkeyfragment',
  'DuganMissingQuestCorpse',
  'FlintLostLogbookHint',
  'FlintLostBarrelHint',
  'InstanceExitGate',
]);
/** The Community Collections' donation boxes in Vesper and Moonglow, by the files' types: this server's kinds (game/features/collections/items-donation-boxes.ts). */
const DONATION_BOXES: Readonly<Record<string, string>> = {
  VesperDonationBox: 'vesper donation box',
  MoonglowDonationBox: 'moonglow donation box',
};
/**
 * Whole files that other systems place: Doom (game/features/doom/index.ts) and the
 * star room (game/features/champion-spawns/index.ts, game/features/champion-spawns/harrower.ts); and the blockers around Ihara
 * Soko in Zento, which are the Treasures of Tokuno's to place with him.
 */
const FILES_LEFT_OUT: ReadonlySet<string> = new Set([
  'Malas/doom.cfg',
  'Malas/summoning quest.cfg',
  'Felucca/_star room.cfg',
  'Tokuno/treasures of tokuno.cfg',
]);

/**
 * The systems asked whether one place of a list, on one map, is gone in the
 * world's era though its list is not (`decorationGone`): what Endless
 * Journey's Britain Commons built over on Trammel, which Felucca keeps
 * (game/features/britain-commons/index.ts). Such a place is not decorated, and what stood there
 * is taken away as the decoration is asked again.
 */
const SPOT_SYSTEMS = ['britain-commons'];

/**
 * Whole files of a later era than their facet's, where the content does not
 * say: Khaldun on Trammel, opened with Endless Journey's Treasures of
 * Khaldun (Publish 101: Khal Ankur's spawn "Available in Trammel and
 * Felucca", the camp "outside Khaldun in Trammel").
 */
const FILE_SINCE: Readonly<Record<string, DecorationList['since']>> = {
  'Trammel/khaldun.cfg': 'ej',
};

/** The files' trap types, and this server's kinds. */
const TRAPS: Readonly<Record<string, string>> = {
  SpikeTrap: 'spike trap',
  SawTrap: 'saw trap',
  GasTrap: 'gas trap',
  GiantSpikeTrap: 'giant spike trap',
  MushroomTrap: 'mushroom trap',
  FireColumnTrap: 'fire column trap',
  FlameSpurtTrap: 'flame spurt trap',
  StoneFaceTrap: 'stone face trap',
  StoneFaceTrapNoDamage: 'harmless stone face trap',
};
const UNSEEN = new Set([
  'flame spurt trap',
  'giant spike trap',
  'keyword teleporter',
  'skill teleporter',
]);

/** The creatures the Deceit brazier calls up, as this server keys them (those it has no script for are left out). */
const BRAZIER_CREATURES = [
  'FireSteed',
  'Skeleton',
  'SkeletalKnight',
  'SkeletalMage',
  'Mummy',
  'BoneKnight',
  'Lich',
  'LichLord',
  'BoneMagi',
  'Wraith',
  'Shade',
  'Spectre',
  'Zombie',
  'RottingCorpse',
  'Ghoul',
  'Balron',
  'Daemon',
  'Imp',
  'GreaterMongbat',
  'Mongbat',
  'IceFiend',
  'Gargoyle',
  'StoneGargoyle',
  'FireGargoyle',
  'HordeMinion',
  'Gazer',
  'ElderGazer',
  'GazerLarva',
  'Harpy',
  'StoneHarpy',
  'HeadlessOne',
  'HellHound',
  'HellCat',
  'Phoenix',
  'LavaLizard',
  'SandVortex',
  'ShadowWisp',
  'SwampTentacle',
  'PredatorHellCat',
  'Wisp',
  'GiantSpider',
  'DreadSpider',
  'FrostSpider',
  'Scorpion',
  'ArcticOgreLord',
  'Cyclops',
  'Ettin',
  'EvilMage',
  'FrostTroll',
  'Ogre',
  'OgreLord',
  'Orc',
  'OrcishLord',
  'OrcishMage',
  'OrcBrute',
  'Ratman',
  'RatmanMage',
  'OrcCaptain',
  'Troll',
  'Titan',
  'EvilMageLord',
  'OrcBomber',
  'RatmanArcher',
  'Dragon',
  'Drake',
  'Snake',
  'GreaterDragon',
  'IceSerpent',
  'GiantSerpent',
  'IceSnake',
  'LavaSerpent',
  'Lizardman',
  'Wyvern',
  'WhiteWyrm',
  'ShadowWyrm',
  'SilverSerpent',
  'LavaSnake',
  'EarthElemental',
  'PoisonElemental',
  'FireElemental',
  'SnowElemental',
  'IceElemental',
  'ToxicElemental',
  'WaterElemental',
  'Efreet',
  'AirElemental',
  'Golem',
  'Sewerrat',
  'GiantRat',
  'DireWolf',
  'TimberWolf',
  'Cougar',
  'Alligator',
].map((name) => name.toLowerCase());
/** How far off a warning hears a player come, at most: one may reach eighteen tiles, but the files' reach three at most, and looking further at every step is costly. */
const WARNING_REACH = 5;
const BRAZIER_DELAY = 15 * 60;
const BRAZIER_RANGE = 5;
/** How long a mark container that locks itself stays open, in seconds. */
const RELOCK = 5 * 60;
/** The hue of a mark container of bones. */
const BONE_HUE = 1102;

const ORDER = ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'];
const MAPS: Readonly<Record<string, number>> = {
  felucca: 0,
  trammel: 1,
  ilshenar: 2,
  malas: 3,
  tokuno: 4,
  termur: 5,
};

const number = (text: string | true | undefined): number | undefined => {
  if (typeof text !== 'string') return undefined;
  const n = /^0x[0-9a-f]+$/i.test(text.trim()) ? parseInt(text.trim(), 16) : Number(text.trim());
  return Number.isFinite(n) ? n : undefined;
};
/** "(683, 2233, -2)" as a spot. */
const point = (
  text: string | true | undefined,
): { x: number; y: number; z: number } | undefined => {
  if (typeof text !== 'string') return undefined;
  const parts = text
    .replace(/[()\s]/g, '')
    .split(',')
    .map(Number);
  return parts.length === 3 && parts.every(Number.isInteger)
    ? { x: parts[0]!, y: parts[1]!, z: parts[2]! }
    : undefined;
};
/** "(5922, 2645)" as a place on a map. */
const point2 = (text: string | true | undefined): { x: number; y: number } | undefined => {
  if (typeof text !== 'string') return undefined;
  const parts = text
    .replace(/[()\s]/g, '')
    .split(',')
    .map(Number);
  return parts.length === 2 && parts.every(Number.isInteger)
    ? { x: parts[0]!, y: parts[1]! }
    : undefined;
};
/** "0:0:1" (hours, minutes, seconds) as seconds. */
const seconds = (text: string | true | undefined): number => {
  if (typeof text !== 'string') return 0;
  const parts = text.split(':').map(Number);
  return parts.reduce((sum, n) => sum * 60 + (Number.isFinite(n) ? n : 0), 0);
};
const yes = (text: string | true | undefined): boolean =>
  text === true || (typeof text === 'string' && text.toLowerCase() === 'true');

export interface Decoration {
  /** Places what is not yet placed: how many things (`doors` of them the towns' doors), and the types left out with how many of each. */
  generate(): { placed: number; doors: number; leftOut: { type: string; count: number }[] };
  /** Takes away everything placed from the decoration. How many things. */
  remove(): number;
  /**
   * How it stands, counted in places, as the files give them: how many the
   * content has, how many this world places (for its maps and era, less what
   * is left out or built over), and at how many of those it stands. And how
   * many things stand from it: a place may be several, as a bed's pieces.
   * And how many of the towns' doors hang in their doorways.
   */
  status(): { pieces: number; open: number; standing: number; placed: number; doors: number };
}

export default system(
  'decoration',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    command,
    onSpeech,
    onArrive,
    onLogout,
    onStore,
    after,
    every,
    forbid,
  }) => {
    const placed = (): Record<string, number[]> =>
      store.get<Record<string, number[]>>('placed') ?? {};
    const classOf = (type: string) => engine.decoration().classes[type];
    const is = (type: string, base: string): boolean =>
      type === base || (classOf(type)?.chain.includes(base) ?? false);
    const eraAt = (): number => ORDER.indexOf(engine.era.key);
    /** Whether a list is of the world's era: come, and not taken away by a later one (the Haven of before's, by Mondain's Legacy). */
    const inEraNow = (list: DecorationList): boolean => {
      const since = list.since ?? FILE_SINCE[list.file];
      return (
        (since === undefined || ORDER.indexOf(since) <= eraAt()) &&
        (list.until === undefined || ORDER.indexOf(list.until) > eraAt())
      );
    };

    /** Whether a place of a list's file is gone on a map in the world's era (see SPOT_SYSTEMS). */
    const gone = (file: string, map: number, x: number, y: number): boolean =>
      SPOT_SYSTEMS.some(
        (name) =>
          use<{ decorationGone?(file: string, map: number, x: number, y: number): boolean }>(
            name,
          )?.decorationGone?.(file, map, x, y) === true,
      );

    /** Whether a list's things are not placed: of what this server does not have, or another system places them. */
    function notPlaced(list: DecorationList): boolean {
      const pieces = classOf(list.type)?.components;
      return (
        LEFT_OUT.has(list.type) || (is(list.type, 'BaseAddon') && !(pieces && pieces.length > 0))
      );
    }

    /** Where a place's first thing stands: the spot itself, or for a piece-built one with none there, its first piece. */
    function headAt(
      list: DecorationList,
      spot: DecorationList['spots'][number],
    ): [number, number, number] {
      const pieces = is(list.type, 'BaseAddon') ? classOf(list.type)?.components : undefined;
      if (!pieces || pieces.some(([, dx, dy, dz]) => dx === 0 && dy === 0 && dz === 0))
        return [spot[0], spot[1], spot[2]];
      const [, dx, dy, dz] = pieces[0]!;
      return [spot[0] + dx, spot[1] + dy, spot[2] + dz];
    }

    /** The lists to be placed now, each with the maps of its that are open. */
    function openLists(): { list: DecorationList; maps: number[] }[] {
      const open = new Map(
        engine
          .maps()
          .filter((map) => map.open)
          .map((map) => [map.id, map]),
      );
      return engine
        .decoration()
        .lists.filter((list) => !FILES_LEFT_OUT.has(list.file) && inEraNow(list))
        .map((list) => ({ list, maps: list.maps.filter((id) => open.has(id)) }))
        .filter((one) => one.maps.length > 0);
    }

    /** Whether something of this look already stands there, as [Decorate's FindItem asks. */
    function standing(graphic: number, at: Required<Spot>, door: boolean): boolean {
      if (door) {
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            for (const thing of shard.thingsAt({ map: at.map, x: at.x + dx, y: at.y + dy })) {
              if (
                !client.doors.includes(thing.graphic) ||
                Math.abs((thing.spot?.z ?? 0) - at.z) >= 8
              )
                continue;
              // An open door stands aside from where it was hung: it counts where it hangs shut.
              if ((dx === 0 && dy === 0) || engine.doorIsOpen(thing)) return true;
            }
          }
        return false;
      }
      return shard
        .thingsAt(at)
        .some((thing) => thing.graphic === graphic && thing.spot?.z === at.z);
    }

    /** Makes one thing at exactly a spot, fixed there. */
    function make(what: string | number, at: Required<Spot>, graphic?: number): Thing | undefined {
      const thing = shard.create(what, at);
      if (!thing) return undefined;
      if (graphic !== undefined && thing.graphic !== graphic) engine.setGraphic(thing, graphic);
      thing.place(at);
      thing.setFixed(true);
      return thing;
    }

    /** Places one of a list's things at a spot: the things made, or nothing if it stands there already. */
    function placeOne(
      list: DecorationList,
      spot: DecorationList['spots'][number],
      map: number,
    ): Thing[] {
      const at = { map, x: spot[0], y: spot[1], z: spot[2] };
      const { type, graphic } = list;
      const params = list.params ?? {};
      const made: Thing[] = [];
      const add = (
        what: string | number,
        where: Required<Spot>,
        look?: number,
      ): Thing | undefined => {
        const thing = make(what, where, look);
        if (thing) made.push(thing);
        return thing;
      };

      if (is(type, 'BaseDoor')) {
        if (standing(graphic, at, true)) return [];
        add(graphic, at);
      } else if (type === 'AnkhWest' || type === 'AnkhNorth') {
        const west = type === 'AnkhWest';
        const head = params['Bloodied'] ? (west ? 0x1d98 : 0x1e5d) : graphic;
        if (standing(head, at, false)) return [];
        add(head, at);
        add(west ? head - 1 : head + 1, {
          ...at,
          x: at.x + (west ? 0 : 1),
          y: at.y + (west ? 1 : 0),
        });
      } else if (TRAPS[type]) {
        const kind = TRAPS[type]!;
        // A spike trap's file may give it with its spikes out: it is placed with them in.
        const look =
          kind === 'spike trap'
            ? (SPIKE_TRAPS.find((one) => graphic >= one.base && graphic <= one.out)?.base ??
              graphic)
            : graphic;
        if (standing(look, at, false)) return [];
        add(kind, at, look);
      } else if (DONATION_BOXES[type]) {
        if (standing(graphic, at, false)) return [];
        add(DONATION_BOXES[type]!, at);
      } else if (type === 'KhaldunPitTeleporter') {
        // Khaldun's pit, which lets one down to the level below (game/features/khaldun/items.ts).
        if (standing(graphic, at, false)) return [];
        const pit = add('khaldun pit', at, graphic);
        pit?.set('cliloc', 1016511); // the floor of the cavern seems to have collapsed here - a faint light is visible at the bottom of the pit
        pit?.setHue(1);
      } else if (type === 'LocalizedStatic' || type === 'LocalizedSign') {
        if (standing(graphic, at, false)) return [];
        add('localized decoration', at, graphic)?.set(
          'cliloc',
          number(params['LabelNumber']) ?? 1020000 + graphic,
        );
      } else if (type === 'KeywordTeleporter' || type === 'SkillTeleporter') {
        if (standing(graphic, at, false)) return [];
        const to = point(params['PointDest']);
        const toMap =
          typeof params['MapDest'] === 'string' ? MAPS[params['MapDest'].toLowerCase()] : map;
        const thing = add(
          type === 'KeywordTeleporter' ? 'keyword teleporter' : 'skill teleporter',
          at,
          graphic,
        );
        if (!thing) return made;
        thing.set('to', to ? { map: toMap ?? map, ...to } : undefined);
        thing.set('effects', {
          source: yes(params['SourceEffect']),
          dest: yes(params['DestEffect']),
          sound: number(params['SoundID']) ?? 0,
          delay: seconds(params['Delay']),
          creatures: yes(params['Creatures']),
        });
        if (type === 'KeywordTeleporter')
          thing.set('keyword', {
            word: String(params['Substring'] ?? '').toLowerCase(),
            range: number(params['Range']) ?? 0,
          });
        else {
          const fixed = number(params['RequiredFixedPoint']);
          thing.set('needs', {
            skill: String(params['Skill'] ?? 'Magery'),
            points: fixed !== undefined ? fixed / 10 : (number(params['Required']) ?? 0),
            message: number(params['MessageNumber']),
            text: typeof params['MessageString'] === 'string' ? params['MessageString'] : undefined,
          });
        }
      } else if (type === 'WarningItem' || type === 'HintItem') {
        if (standing(graphic, at, false)) return [];
        const thing = add(type === 'HintItem' ? 'hint item' : 'warning item', at, graphic);
        thing?.set('warning', {
          range: Math.min(WARNING_REACH, number(params['Range']) ?? 0),
          cliloc: number(params['WarningNumber']),
          text: typeof params['WarningString'] === 'string' ? params['WarningString'] : undefined,
          hint: number(params['HintNumber']),
          hintText: typeof params['HintString'] === 'string' ? params['HintString'] : undefined,
          reset: seconds(params['ResetDelay']),
        });
      } else if (type === 'SerpentPillar') {
        if (standing(graphic, at, false)) return [];
        const [start, end] = [point2(params['DestStart']), point2(params['DestEnd'])];
        // The area from its start to its end: the end itself is just outside it.
        add('serpent pillar', at, graphic)?.set('pillar', {
          word: typeof params['Word'] === 'string' ? params['Word'].toLowerCase() : '',
          active: true,
          ...(start && end ? { area: [start.x, start.y, end.x - start.x, end.y - start.y] } : {}),
        });
      } else if (type === 'ResGate' || type === 'MemorialStone') {
        if (standing(graphic, at, false)) return [];
        add(type === 'ResGate' ? 'resurrection gate' : 'memorial stone', at, graphic);
      } else if (type === 'Moongate' || type === 'UnderworldTele') {
        if (standing(graphic, at, false)) return [];
        const to = point(params[type === 'Moongate' ? 'Target' : 'PointDest']);
        const mapParam = params[type === 'Moongate' ? 'TargetMap' : 'MapDest'];
        const toMap = typeof mapParam === 'string' ? MAPS[mapParam.toLowerCase()] : map;
        const thing = add(type === 'Moongate' ? 'fixed moongate' : 'abyss teleporter', at, graphic);
        thing?.set('to', to ? { map: toMap ?? map, ...to } : undefined);
        if (type === 'UnderworldTele') thing?.setHidden(true);
      } else if (type === 'MarkContainer') {
        if (standing(graphic, at, false)) return [];
        const thing = add('mark container', at, graphic);
        const target = point(spot[3]);
        const toMap =
          (typeof params['TargetMap'] === 'string'
            ? MAPS[params['TargetMap'].toLowerCase()]
            : undefined) ?? MAPS['malas']!;
        if (thing)
          adoptMarkContainer(
            thing,
            target ? { map: toMap, ...target } : undefined,
            yes(params['Bone']),
            yes(params['Locked']),
          );
      } else if (is(type, 'PuzzleChest')) {
        if (standing(graphic, at, false)) return [];
        const thing = add('puzzle chest', at, graphic);
        // Made, it is adopted already; asked again in case the puzzle chests had not yet started.
        const puzzles = use<PuzzleChests>('puzzle-chests');
        if (thing && puzzles && !puzzles.puzzleOf(thing)) puzzles.adopt(thing);
      } else if (is(type, 'BaseAddon')) {
        const pieces = classOf(type)?.components;
        if (!pieces || pieces.length === 0) return [];
        const head = pieces.find(([, dx, dy, dz]) => dx === 0 && dy === 0 && dz === 0);
        const headLook = graphic > 0 ? graphic : (head?.[0] ?? pieces[0]![0]);
        if (
          standing(
            head ? headLook : pieces[0]![0],
            head
              ? at
              : {
                  ...at,
                  x: at.x + pieces[0]![1],
                  y: at.y + pieces[0]![2],
                  z: at.z + pieces[0]![3],
                },
            false,
          )
        )
          return [];
        for (const [look, dx, dy, dz] of pieces)
          add(dx === 0 && dy === 0 && dz === 0 ? headLook : look, {
            map,
            x: at.x + dx,
            y: at.y + dy,
            z: at.z + dz,
          });
      } else {
        if (standing(graphic, at, false)) return [];
        const thing = add(graphic, at);
        if (thing && is(type, 'FillableContainer'))
          use<FillableContainers>('fillable-containers')?.adopt(
            thing,
            type,
            typeof params['ContentType'] === 'string' ? params['ContentType'] : undefined,
          );
        // A library's book, with its words, sealed; a blank book stays a blank book.
        const words = engine.decoration().books[type];
        if (thing && words && is(type, 'BaseBook'))
          use<Books>('books')?.write(thing, {
            title: words.title,
            author: words.author,
            pages: words.pages.map((page) => [...page]),
            writable: false,
          });
      }

      for (const thing of made) {
        // A blocker bars the way unseen.
        if (UNSEEN.has(thing.kind ?? '') || type === 'Blocker') thing.setHidden(true);
        const hue = number(params['Hue']);
        if (hue !== undefined && type !== 'DyeTub') thing.setHue(hue);
        if (typeof params['Name'] === 'string' && params['Name'] !== '')
          thing.rename(params['Name']);
      }
      return made;
    }

    /**
     * Takes away what was placed from lists of an era the world has moved
     * past (the Haven of before's, from Mondain's Legacy): a file's all, where
     * all its lists are past; else what stands where its past lists put things.
     */
    function retire(): void {
      const lists = engine.decoration().lists;
      const was = placed();
      const left = { ...was };
      for (const [file, serials] of Object.entries(was)) {
        const of = lists.filter((list) => list.file === file);
        const past = of.filter((list) => !inEraNow(list) && !FILES_LEFT_OUT.has(list.file));
        if (past.length === 0) {
          // What stands where a later era built over (Britain Commons on Trammel).
          const kept = serials.filter((serial) => {
            const thing = shard.thing(serial);
            if (!thing?.exists) return false;
            const at = thing.spot;
            if (at && thing.map !== undefined && gone(file, thing.map, at.x, at.y)) {
              thing.remove();
              return false;
            }
            return true;
          });
          if (kept.length !== serials.length) left[file] = kept;
          continue;
        }
        const all = past.length === of.length;
        const spots = new Set(
          past.flatMap((list) =>
            list.maps.flatMap((map) => list.spots.map(([x, y, z]) => `${map},${x},${y},${z}`)),
          ),
        );
        const kept: number[] = [];
        for (const serial of serials) {
          const thing = shard.thing(serial);
          if (!thing?.exists) continue;
          const at = thing.spot;
          if (
            all ||
            (at && spots.has(`${thing.map},${at.x},${at.y},${at.z ?? 0}`)) ||
            (at && thing.map !== undefined && gone(file, thing.map, at.x, at.y))
          )
            thing.remove();
          else kept.push(serial);
        }
        if (kept.length > 0) left[file] = kept;
        else delete left[file];
      }
      store.set('placed', left);
    }

    /**
     * Each open map's doorways by its frames, found once (the map's files do not change while the
     * shard runs). Whether a door fits in each is asked as it is hung, as what stands there may change.
     */
    const doorways = new Map<number, Doorway[]>();
    function doorwaysOf(map: number): Doorway[] {
      let found = doorways.get(map);
      if (!found) {
        found = (DOOR_AREAS[map] ?? []).flatMap((area) =>
          findDoorways(area, (part, each) => engine.eachStatic(map, part, each)),
        );
        doorways.set(map, found);
      }
      return found;
    }

    /**
     * Hangs a door in every doorway of the open maps that has none, where it fits: how many, with
     * their serials kept. A doorway with a door in it already (one of the files', or hung before) is
     * left. A double door's two halves go up together or not at all, but one of them hung before and
     * standing alone has its other half hung again beside it.
     */
    function hangDoors(serials: number[]): number {
      const ours = new Set(serials);
      let hung = 0;
      for (const map of engine
        .maps()
        .filter((one) => one.open)
        .map((one) => one.id)) {
        for (const doorway of doorwaysOf(map)) {
          const spots = doorway.doors.map((door) => ({ map, x: door.x, y: door.y, z: door.z }));
          const looks = doorway.doors.map((door) => darkWoodDoor(door.facing));
          const there = spots.map((at, i) => standing(looks[i]!, at, true));
          if (there.every(Boolean)) continue;
          // Half a double door: only one this hung, still in its doorway, has its other half again.
          const kept = there.map((is, i) =>
            is
              ? shard
                  .thingsAt(spots[i]!)
                  .find(
                    (one) =>
                      ours.has(one.serial) &&
                      one.graphic === looks[i] &&
                      one.spot?.z === spots[i]!.z,
                  )
              : undefined,
          );
          if (there.some((is, i) => is && !kept[i])) continue;
          if (spots.some((at, i) => !there[i] && !engine.canFit(at))) continue;
          const made = spots.map((at, i) => kept[i] ?? make(looks[i]!, at));
          if (made.some((door) => !door)) {
            for (const [i, door] of made.entries()) if (!kept[i]) door?.remove();
            continue;
          }
          const [first, second] = made as Thing[];
          if (first && second) {
            first.set('link', second.serial);
            second.set('link', first.serial);
          }
          for (const [i, door] of (made as Thing[]).entries())
            if (!kept[i]) {
              serials.push(door.serial);
              hung++;
            }
        }
      }
      return hung;
    }

    /**
     * Has the files' double doors swing together: a west half with its east half beside it, a north
     * half with its south half below it, of one door and one height, that have no other half yet.
     */
    function pairDoors(): void {
      const single = new Map<string, Thing>();
      const spotOf = (thing: Thing, dx = 0, dy = 0): string => {
        const at = thing.spot!;
        return `${thing.map},${at.x + dx},${at.y + dy},${at.z ?? 0}`;
      };
      const paired = (door: Thing): boolean => {
        const link = door.data['link'];
        return typeof link === 'number' && shard.thing(link)?.exists === true;
      };
      for (const [file, serials] of Object.entries(placed())) {
        if (file === TOWN_DOORS) continue;
        for (const serial of serials) {
          const thing = shard.thing(serial);
          if (!thing?.exists || !thing.spot || !client.doors.includes(thing.graphic)) continue;
          // One standing open is aside from where it hangs: it is paired another time.
          if (!engine.doorIsOpen(thing) && !paired(thing)) single.set(spotOf(thing), thing);
        }
      }
      for (const door of single.values()) {
        if (paired(door)) continue;
        const facing = doorFacing(door.graphic);
        const half = facing === undefined ? undefined : DOOR_LINKS[facing];
        if (facing === undefined || !half) continue;
        const [linkFacing, dx, dy] = half;
        const other = single.get(spotOf(door, dx, dy));
        // Its other half is the same door, two graphics on for each facing.
        if (!other || other.graphic - door.graphic !== 2 * (linkFacing - facing) || paired(other))
          continue;
        if (doorFacing(other.graphic) !== linkFacing) continue;
        door.set('link', other.serial);
        other.set('link', door.serial);
      }
    }
    // A world decorated before its files' double doors were paired has them paired as it starts.
    // Those found open then have shut themselves by the second time (game/items/door.ts).
    after(1, pairDoors);
    after(30, pairDoors);

    function generate(): {
      placed: number;
      doors: number;
      leftOut: { type: string; count: number }[];
    } {
      retire();
      const done = { ...placed() };
      const missing = new Map<string, number>();
      let count = 0;
      for (const { list, maps } of openLists()) {
        if (notPlaced(list)) {
          missing.set(list.type, (missing.get(list.type) ?? 0) + list.spots.length * maps.length);
          continue;
        }
        const serials = done[list.file] ?? [];
        // As [Decorate does: each place on each map in turn.
        for (const spot of list.spots)
          for (const map of maps) {
            if (gone(list.file, map, spot[0], spot[1])) continue;
            for (const thing of placeOne(list, spot, map)) {
              serials.push(thing.serial);
              count++;
            }
          }
        done[list.file] = serials;
      }
      const hung = done[TOWN_DOORS] ?? [];
      const doors = hangDoors(hung);
      done[TOWN_DOORS] = hung;
      count += doors;
      store.set('placed', done);
      pairDoors();
      const leftOut = [...missing]
        .sort((a, b) => b[1] - a[1])
        .map(([type, n]) => ({ type, count: n }));
      engine.announce('world.decorated', { placed: count, doors, leftOut: leftOut.slice(0, 50) });
      return { placed: count, doors, leftOut };
    }

    function remove(): number {
      let taken = 0;
      for (const serials of Object.values(placed())) {
        for (const serial of serials) {
          const thing = shard.thing(serial);
          if (thing?.exists) {
            thing.remove();
            taken++;
          }
        }
      }
      store.set('placed', {});
      return taken;
    }

    /**
     * How many places the files list, and the places this world has now, by file, where each one's
     * first thing stands (with how many times it is listed there). These change only with the
     * content, the era, the maps open and the systems that say a place is gone, so they are worked
     * out again only when one of those changes: the panel asks for the status every few seconds.
     */
    let placesWorked:
      | {
          from: { decoration: object; era: string; maps: string; spots: readonly unknown[] };
          pieces: number;
          places: ReadonlyMap<string, ReadonlyMap<PlaceKey, number>>;
          open: number;
        }
      | undefined;
    /** A spot as one number where it fits in one (every spot of a map does), or as words where not: quicker to look up. */
    type PlaceKey = number | string;
    const placeKey = (map: number, x: number, y: number, z: number): PlaceKey =>
      Number.isInteger(map) &&
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      Number.isInteger(z) &&
      map >= 0 &&
      map < 256 &&
      x >= 0 &&
      x < 16384 &&
      y >= 0 &&
      y < 16384 &&
      z >= -1024 &&
      z < 1024
        ? ((map * 16384 + x) * 16384 + y) * 2048 + (z + 1024)
        : `${map},${x},${y},${z}`;
    function placesNow(): {
      pieces: number;
      places: ReadonlyMap<string, ReadonlyMap<PlaceKey, number>>;
      open: number;
    } {
      const from = {
        decoration: engine.decoration(),
        era: engine.era.key,
        maps: engine
          .maps()
          .filter((map) => map.open)
          .map((map) => map.id)
          .join(','),
        spots: SPOT_SYSTEMS.map((name) => use(name)),
      };
      const was = placesWorked?.from;
      if (
        placesWorked &&
        was!.decoration === from.decoration &&
        was!.era === from.era &&
        was!.maps === from.maps &&
        was!.spots.every((one, i) => one === from.spots[i])
      )
        return placesWorked;
      const pieces = from.decoration.lists.reduce(
        (sum, list) => sum + list.spots.length * list.maps.length,
        0,
      );
      const places = new Map<string, Map<PlaceKey, number>>();
      let open = 0;
      for (const { list, maps } of openLists()) {
        if (notPlaced(list)) continue;
        let ofFile = places.get(list.file);
        if (!ofFile) places.set(list.file, (ofFile = new Map()));
        for (const spot of list.spots)
          for (const map of maps) {
            if (gone(list.file, map, spot[0], spot[1])) continue;
            const [x, y, z] = headAt(list, spot);
            const key = placeKey(map, x, y, z);
            ofFile.set(key, (ofFile.get(key) ?? 0) + 1);
            open++;
          }
      }
      placesWorked = { from, pieces, places, open };
      return placesWorked;
    }

    function status(): {
      pieces: number;
      open: number;
      standing: number;
      placed: number;
      doors: number;
    } {
      const { pieces, places, open } = placesNow();
      // A place stands where a thing placed from its file is there; each place is counted as many times as it is listed.
      const taken = new Map<string, Map<PlaceKey, number>>();
      let standing = 0;
      let things = 0;
      let doors = 0;
      for (const [file, serials] of Object.entries(placed())) {
        const ofFile = places.get(file);
        let takenOfFile = taken.get(file);
        for (const serial of serials) {
          const thing = shard.thing(serial);
          if (!thing?.exists) continue;
          things++;
          if (file === TOWN_DOORS) doors++;
          if (!ofFile) continue;
          const at = thing.spot;
          if (!at) continue;
          const key = placeKey(thing.map!, at.x, at.y, at.z ?? 0);
          const listed = ofFile.get(key) ?? 0;
          if (listed === 0) continue;
          if (!takenOfFile) taken.set(file, (takenOfFile = new Map()));
          const used = takenOfFile.get(key) ?? 0;
          if (used < listed) {
            takenOfFile.set(key, used + 1);
            standing++;
          }
        }
      }
      return { pieces, open, standing, placed: things, doors };
    }

    // ---- what the fittings do ----------------------------------------------------------

    const where = (thing: Thing): Required<Spot> | undefined =>
      thing.spot && thing.map !== undefined
        ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
        : undefined;
    /** Who is being taken somewhere by a teleporter now. */
    const teleporting = new Set<number>();

    type Effects = {
      source: boolean;
      dest: boolean;
      sound: number;
      delay: number;
      creatures: boolean;
    };
    /** Whom a teleporter takes: players only (unless it takes creatures), nobody carrying a trade order, and from Mondain's Legacy nobody dragging something. */
    function mayTeleport(teleporter: Thing, who: Being): boolean {
      const effects = teleporter.data['effects'] as Effects | undefined;
      if (!effects?.creatures && !who.isPlayer) return false;
      // The Underworld's way into the Abyss takes only one who has done the Sacred Quest.
      if (
        teleporter.kind === 'abyss teleporter' &&
        !(use<SacredQuest>('sacred-quest')?.mayEnter(who) ?? false)
      ) {
        who.tellCliloc(1077196); // You may not enter this area.
        return false;
      }
      if (who.carrying && engine.era.atLeast('ml')) {
        who.tellCliloc(1071955); // You cannot teleport while dragging an object.
        return false;
      }
      // Nor one carrying a trade order, without a word, as the world's own teleporters (teleporters.ts; game/features/city-loyalty/city-trades.ts).
      if (use<{ carrying(who: Being): boolean }>('city-trades')?.carrying(who)) return false;
      return teleporter.data['to'] !== undefined;
    }

    function teleport(teleporter: Thing, who: Being, stillHere?: () => boolean): void {
      if (teleporting.has(who.serial)) return who.tell('Teleport in progress...');
      const to = teleporter.data['to'] as Required<Spot> | undefined;
      const effects = (teleporter.data['effects'] as Effects | undefined) ?? {
        source: false,
        dest: false,
        sound: 0,
        delay: 0,
        creatures: false,
      };
      if (!to) return;
      const go = (): void => {
        teleporting.delete(who.serial);
        if (who.isPlayer && !who.connected) return;
        if (stillHere && !stillHere()) return;
        const from = { map: who.map, x: who.x, y: who.y, z: who.z };
        const show = !who.hidden || !who.isStaff;
        if (effects.source && show) engine.sparkle(from, 0x3728, 0);
        if (!engine.teleport(who, to)) return;
        use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
        if (effects.dest && show) engine.sparkle(to, 0x3728, 0);
        if (effects.sound > 0 && show) engine.soundAt(to, effects.sound);
      };
      if (effects.delay <= 0) return go();
      // A teleporter that takes its time holds them where they stand until it is done.
      teleporting.add(who.serial);
      who.setFrozen(true);
      who.tell(`Teleporting in ${effects.delay} second${effects.delay === 1 ? '' : 's'}`);
      after(effects.delay, () => {
        who.setFrozen(false);
        go();
      });
    }

    /** Within a teleporter's or a warning's reach: on its map, within so many tiles. */
    const within = (who: Being, thing: Thing, range: number): boolean => {
      const at = where(thing);
      return (
        at !== undefined &&
        at.map === who.map &&
        Math.max(Math.abs(who.x - at.x), Math.abs(who.y - at.y)) <= range
      );
    };

    // A keyword teleporter: its word, spoken within its reach.
    onSpeech((speaker, text) => {
      const said = text.toLowerCase();
      for (const thing of engine.thingsNear(speaker, 18)) {
        if (thing.kind !== 'keyword teleporter' || thing.container !== undefined) continue;
        const keyword = thing.data['keyword'] as { word: string; range: number } | undefined;
        if (
          !keyword ||
          keyword.word === '' ||
          !said.includes(keyword.word) ||
          !within(speaker, thing, keyword.range)
        )
          continue;
        if (!mayTeleport(thing, speaker)) continue;
        // It is still within reach, and on the same map, when the time comes.
        return teleport(thing, speaker, () => within(speaker, thing, keyword.range));
      }
    });

    /** Those told a skill teleporter's message lately, which is said no more than every five seconds. */
    const toldLately = new Set<string>();
    function stepTeleporter(teleporter: Thing, who: Being): void {
      if (!mayTeleport(teleporter, who)) return;
      const needs = teleporter.data['needs'] as
        { skill: string; points: number; message?: number; text?: string } | undefined;
      if (needs && who.skill(needs.skill) < needs.points) {
        const key = `${teleporter.serial}:${who.serial}`;
        if (toldLately.has(key)) return;
        toldLately.add(key);
        after(5, () => toldLately.delete(key));
        if (needs.text) who.tell(needs.text);
        else if (needs.message) who.tellCliloc(needs.message, teleporter);
        return;
      }
      teleport(teleporter, who);
    }

    /** A moongate that always leads to one place: a player stepping into it is taken there a second later, if still in it, with their pets. */
    function stepGate(gate: Thing, who: Being): void {
      if (!who.isPlayer || !gate.data['to']) return;
      if (who.hidden && !who.isStaff) who.reveal();
      after(1, () => {
        const at = where(gate);
        if (!at || !gate.exists || who.gone || who.map !== at.map || who.distanceTo(at) > 1) return;
        if (who.carrying && engine.era.atLeast('ml')) return who.tellCliloc(1071955); // You cannot teleport while dragging an object.
        const to = gate.data['to'] as Required<Spot>;
        const from = { map: who.map, x: who.x, y: who.y, z: who.z };
        if (!engine.teleport(who, to)) return;
        use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
        if (!who.hidden) who.sound(0x1fe);
      });
    }

    /** A resurrection gate or memorial stone offers a ghost life, as a shrine's ankh does. */
    function offerLife(at: Thing, ghost: Being): void {
      if (!ghost.isPlayer || !ghost.dead) return;
      use<{ offer(ghost: Being, ankh: Thing): void }>('shrines')?.offer(ghost, at);
    }

    // A warning speaks when a player comes within its reach, and its neighbours with it; a hint tells that player alone.
    type Warning = {
      range: number;
      cliloc?: number;
      text?: string;
      hint?: number;
      hintText?: string;
      reset: number;
    };
    const lastWarned = new Map<number, number>();
    const lastAt = new Map<number, { map: number; x: number; y: number }>();
    function broadcast(thing: Thing, who: Being, done: Set<number>): void {
      const warning = thing.data['warning'] as Warning | undefined;
      if (
        !warning ||
        done.has(thing.serial) ||
        engine.now() < (lastWarned.get(thing.serial) ?? -Infinity) + warning.reset
      )
        return;
      done.add(thing.serial);
      lastWarned.set(thing.serial, engine.now());
      if (thing.kind === 'hint item') {
        if (warning.text) who.tell(warning.text);
        else if (warning.cliloc) who.tellCliloc(warning.cliloc);
      } else if (warning.text) thing.say(warning.text, 0x3b2);
      else if (warning.cliloc) thing.sayCliloc(warning.cliloc, undefined, 0x3b2);
      // Every other warning within five tiles speaks too.
      for (const other of engine.thingsNear(who, WARNING_REACH + 5))
        if (
          (other.kind === 'warning item' || other.kind === 'hint item') &&
          other.serial !== thing.serial &&
          near(thing, other, 5)
        )
          broadcast(other, who, done);
    }
    const near = (a: Thing, b: Thing, range: number): boolean =>
      a.spot !== undefined &&
      b.spot !== undefined &&
      a.map === b.map &&
      Math.max(Math.abs(a.spot.x - b.spot.x), Math.abs(a.spot.y - b.spot.y)) <= range;

    function useHint(hint: Thing, by: Being): void {
      const warning = hint.data['warning'] as Warning | undefined;
      if (warning?.hintText) by.tell(warning.hintText);
      else if (warning?.hint) by.tellCliloc(warning.hint);
    }

    // ---- Malas's mark containers ----------------------------------------------

    type Mark = { target?: Required<Spot>; autoLock: boolean; relockAt?: number };
    const markOf = (thing: Thing): Mark | undefined =>
      thing.kind === 'mark container'
        ? (thing.data['markContainer'] as Mark | undefined)
        : undefined;
    const markContainers = (): number[] => store.get<number[]>('markContainers') ?? [];
    /** When each open one that locks itself locks again, in the engine's seconds. */
    const relockDue = new Map<number, number>();

    function adoptMarkContainer(
      thing: Thing,
      target: Required<Spot> | undefined,
      bone: boolean,
      locked: boolean,
    ): void {
      thing.set('markContainer', {
        ...(target ? { target } : {}),
        autoLock: locked,
      } satisfies Mark);
      thing.set('lockable', true);
      if (bone) thing.setHue(BONE_HUE);
      if (locked) use<Locks>('locks')?.lock(thing, -255);
      store.set('markContainers', [
        ...markContainers().filter((one) => one !== thing.serial),
        thing.serial,
      ]);
    }

    /** Opened, one that locks itself locks again five minutes on. */
    function relockLater(thing: Thing, seconds = RELOCK): void {
      const mark = markOf(thing);
      if (!mark?.autoLock) return;
      relockDue.set(thing.serial, engine.now() + seconds);
      thing.set('markContainer', { ...mark, relockAt: Date.now() + seconds * 1000 });
    }

    function relock(thing: Thing): void {
      relockDue.delete(thing.serial);
      const mark = markOf(thing);
      if (!mark) return;
      const { relockAt: _done, ...rest } = mark;
      thing.set('markContainer', rest);
      use<Locks>('locks')?.lock(thing, -255);
    }

    // However it came to be open (a spell of Unlock, or staff), it locks again; after a restart, when it was due.
    every(10, () => {
      const locks = use<Locks>('locks');
      const kept: number[] = [];
      for (const serial of markContainers()) {
        const thing = shard.thing(serial);
        const mark = thing?.exists ? markOf(thing) : undefined;
        if (!thing || !mark) {
          relockDue.delete(serial);
          continue;
        }
        kept.push(serial);
        if (!mark.autoLock || locks?.isLocked(thing)) {
          relockDue.delete(serial);
          continue;
        }
        const due = relockDue.get(serial);
        if (due === undefined)
          relockLater(
            thing,
            mark.relockAt !== undefined ? Math.max(0, (mark.relockAt - Date.now()) / 1000) : RELOCK,
          );
        else if (due <= engine.now()) relock(thing);
      }
      if (kept.length !== markContainers().length) store.set('markContainers', kept);
    });
    // Asked once every system has started: the locks start after this.
    after(0, () =>
      use<Locks>('locks')?.watch({
        unlocked: (thing) => void (markOf(thing) && relockLater(thing)),
      }),
    );

    // Nothing but a rune goes in, and only while it is open (staff open any); a rune is marked once it is in.
    forbid('put', (by, { thing, into }) => {
      if (!('isContainer' in into) || into.kind !== 'mark container') return undefined;
      if (!engine.isRune(thing)) return ' ';
      if (use<Locks>('locks')?.isLocked(into) && !by.isStaff) return 'It appears to be locked.';
      return undefined;
    });
    onStore((_by, thing, container) => {
      const target = markOf(container)?.target;
      if (target && engine.isRune(thing)) engine.markRune(thing, target, 'strange location');
    });

    // The Deceit brazier: when it may next call something up, by serial.
    const brazierReady = new Map<number, number>();
    const brazierWarned = new Set<number>();
    function useBrazier(brazier: Thing, by: Being): void {
      const at = where(brazier);
      if (!at) return;
      if (by.map !== at.map || by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
      if (engine.now() < (brazierReady.get(brazier.serial) ?? 0))
        return brazier.sayCliloc(500760, undefined, 0x3b2); // The brazier fizzes and pops, but nothing seems to happen.
      const known = new Set(engine.creatureKinds());
      const kinds = BRAZIER_CREATURES.filter((kind) => known.has(kind));
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      if (!kind) return;
      let spot: Required<Spot> = at;
      for (let i = 0; i < 10; i++) {
        const x = at.x + Math.floor(Math.random() * (BRAZIER_RANGE * 2 + 1)) - BRAZIER_RANGE;
        const y = at.y + Math.floor(Math.random() * (BRAZIER_RANGE * 2 + 1)) - BRAZIER_RANGE;
        const z = engine.standableZ({ map: at.map, x, y });
        if (z !== undefined) {
          spot = { map: at.map, x, y, z };
          break;
        }
      }
      engine.sparkle(spot, 0x3709, 0x225);
      brazierReady.set(brazier.serial, engine.now() + BRAZIER_DELAY);
      after(1, () => {
        const made = engine.makeCreature(kind, spot, BRAZIER_RANGE);
        made?.setHome(at, BRAZIER_RANGE);
        engine.sparkle(spot, 0x3709, 0x225);
      });
    }

    // Where a player last stood is forgotten when they leave the game.
    onLogout((who) => void lastAt.delete(who.serial));

    onArrive((who) => {
      if (!who.isPlayer) return;
      const was = lastAt.get(who.serial);
      lastAt.set(who.serial, { map: who.map, x: who.x, y: who.y });
      const from = was && was.map === who.map ? was : undefined;
      const cameWithin = (thing: Thing, range: number): boolean =>
        within(who, thing, range) &&
        !(
          from &&
          thing.spot &&
          Math.max(Math.abs(from.x - thing.spot.x), Math.abs(from.y - thing.spot.y)) <= range
        );
      for (const thing of engine.thingsNear(who, WARNING_REACH)) {
        if (thing.container !== undefined) continue;
        if (thing.kind === 'warning item' || thing.kind === 'hint item') {
          const warning = thing.data['warning'] as Warning | undefined;
          if (warning && cameWithin(thing, warning.range)) broadcast(thing, who, new Set());
        } else if (thing.kind === 'memorial stone') {
          // A ghost coming beside it is offered life.
          if (who.dead && cameWithin(thing, 1)) offerLife(thing, who);
        } else if (thing.kind === 'deceit brazier') {
          // Coming beside it while it is ready: a warning, two seconds later.
          if (
            who.isStaff ||
            who.hidden ||
            engine.now() < (brazierReady.get(thing.serial) ?? 0) ||
            !cameWithin(thing, 1) ||
            brazierWarned.has(thing.serial)
          )
            continue;
          brazierWarned.add(thing.serial);
          after(2, () => {
            brazierWarned.delete(thing.serial);
            if (thing.exists) thing.sayCliloc(500761, undefined, 0x3b2); // Heed this warning well, and use this brazier at your own peril.
          });
        }
      }
    });

    command('decorate', {
      access: 'gm',
      usage: 'decorate [remove]',
      help: "places the world's decoration, for the maps and era the world has; with remove, takes it away again",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} pieces of the world's decoration.`);
        const made = generate();
        by.tell(
          `Placed ${made.placed} pieces of the world's decoration${made.doors > 0 ? `, ${made.doors} of them the towns' doors` : ''}.`,
        );
        if (made.leftOut.length > 0)
          by.tell(
            `Left out, as this server has nothing of theirs or another system places them: ${made.leftOut
              .slice(0, 15)
              .map((one) => `${one.type} (${one.count})`)
              .join(
                ', ',
              )}${made.leftOut.length > 15 ? `, and ${made.leftOut.length - 15} more` : ''}.`,
          );
      },
    });

    provide('decoration', {
      generate,
      remove,
      status,
      useHint,
      stepTeleporter,
      useBrazier,
      stepGate,
      offerLife,
    } satisfies Decoration & DecorationFixtures);
  },
  "The world's decoration: signs, lights, furniture, doors, ankhs, books, traps and teleporters, placed when staff ask from the decoration files.",
);
