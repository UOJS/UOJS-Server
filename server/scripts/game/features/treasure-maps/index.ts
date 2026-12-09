import {
  system,
  client,
  type Being,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { PARAGON_ARTIFACTS } from '../../creatures/_paragon-artifacts.ts';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Alacrity } from '../../skills/alacrity.ts';
import { inEodon } from '../valley-of-eodon/_data.ts';
import type { ForgottenTreasures } from './forgotten-treasures.ts';
import { isRoad } from '../../housing/houses.ts';
import type { Locks } from '../../items/locks.ts';
import type { Maps } from '../../items/maps.ts';
import { classicConfirm, previews, windowKind } from '../../_ui/index.ts';
import {
  BRITANNIA_GUARDIANS,
  CHEST_ARTIFACTS,
  CHEST_INGREDIENTS,
  FACET_GUARDIANS,
  FACET_NAMES,
  LEVEL_SEVEN_GUARDIANS,
  MAP_EDGES,
  MAP_SIZE,
  OLD_MAP_DAYS,
  OPEN_GROUND,
  STRETCHES,
} from './_data.ts';
import {
  ARTIFACT_PACK_HUE,
  CHEST_ARTIFACTS as MINOR_CHEST_ARTIFACTS,
  CHEST_HOURS as EJ_CHEST_HOURS,
  DECODE_SKILL,
  DECORATIVE_MINORS,
  EODON_CLILOC,
  EODON_EDGES,
  EODON_MAP_SIZE,
  EODON_STRETCHES,
  FACET_CLILOC,
  FUNCTIONAL_MINORS,
  LEVEL_NAMES,
  PACKAGES,
  PACKAGE_WHO,
  RESET_DAYS,
  TER_MUR,
  TROVE,
  convertLevel,
  digReach,
  type Package,
} from './_forgotten-treasures.ts';

/**
 * Treasure maps, as they were before the newer treasure hunting of later
 * eras, in every era.
 *
 * A creature that would guard treasure (its kind's treasure level) carries a
 * treasure map one time in a hundred when it dies, of its level, for
 * Britannia: Felucca where it fell there, Trammel otherwise. The treasure
 * lies at one of the spots of the content folder's treasure.json. A youthful map (level 0), carried by creatures of
 * Haven killed by the young, leads to Haven itself.
 *
 * A map must be decoded with Cartography: from -3, 41, 51, 61 and 70 points
 * for levels one to five and six (27, 71, 81, 91 and 100 from Age of
 * Shadows on), the skill checked from ten below that to thirty above. Once
 * decoded it shows a red pin where the chest lies, and from Age of Shadows
 * on it is blessed. Its context menu decodes it, opens it, and digs: with a
 * pickaxe or a shovel in the pack, near enough by Mining (a step, two from
 * 51, three from 81, four at 100). Digging takes a dozen seconds and more,
 * standing still; the chest rises from the earth, locked and trapped by its
 * level, with gold, scrolls, magic arms, reagents and gems, and guardians of
 * the level about it (none for a level one, three for a youthful map, which
 * must be killed before its chest opens). A thing first taken out of it
 * brings another monster one time in ten; a failed pick may break something
 * inside. The chest is its finder's (and their party's): taking from it is a
 * crime in Felucca and forbidden in Trammel. It crumbles three hours after
 * it is dug up, or when its finder breaks it open from its menu.
 *
 * From Samurai Empire on a chest holds far more magic arms (32 at level
 * one, eight more for each level after) with more and stronger properties;
 * a chest never holds Samurai Empire's own arms, even on Tokuno.
 *
 * Of the specials in a chest only another treasure map is of the eras
 * before Stygian Abyss: one time in ten, three in twenty at level five, one
 * in five at six. From Age of Shadows on (when the paragons came) a chest
 * of the sixth level (and of the seventh) always holds one of the minor
 * artifacts besides, in a
 * backpack of its own colour: those the paragons give and the chests' own
 * (the Candelabra of Souls, the Dread Pirate Hat, Cold Blood, Captain
 * Quacklebush's Cutlass, the Admiral's Hearty Rum and the ship model of the
 * HMS Cape).
 *
 * From Stygian Abyss on, as Publish 67 (4 August 2010) remade treasure
 * hunting ("Hunting is back"; game/features/treasure-maps/_data.ts holds its
 * tables):
 * - A creature carries a map for the facet it dies on, Ilshenar, Malas,
 *   Tokuno and Ter Mur as well as Felucca and Trammel ("Maps were added for
 *   all facets"), its tooltip saying which ("for somewhere in Malas").
 * - Where the treasure lies is chosen afresh for each map: a spot of the
 *   facet's open country, on grass, dirt, forest, jungle or snow with
 *   nothing standing on it, off the roads, out of towns, dungeons and
 *   champion spawns, and five tiles from any house. A map shows three
 *   hundred tiles a side (two hundred on Ter Mur), kept within its facet.
 *   A youthful map still leads to Haven.
 * - A map of the fixed spots made before the world came to Stygian Abyss
 *   leads there for thirty days more; then its treasure is somewhere new and
 *   it must be decoded again ("Maps decoded before publish stay valid for 30
 *   days").
 * - Its guardians are of its facet: Britannia's but for the deepest levels
 *   of Ilshenar, Malas and Tokuno, and Ter Mur's own throughout.
 * - A chest holds no spell scrolls ("Random scrolls and reagents were
 *   removed"; the reagents were put back days later). From level two it
 *   holds one kind of imbuing ingredient, as many as its level.
 * - Its special find, one time in ten (three in twenty at level five, one
 *   in five at six), is one of: a creeping vine, a message in a bottle, a
 *   scroll of alacrity, a skeleton key, five tasty treats, a map a level
 *   deeper, a recipe scroll, or in Felucca's chests a scroll of
 *   transcendence (one to five tenths of a point; "SOTs were added to
 *   Felucca treasure chests"). Before it a level five chest holds one of the
 *   four treasure artifacts one time in two hundred, a level six one time in
 *   forty: the forged pardon, the mana phasing orb, the runed sash of
 *   warding and the surge shield.
 * What the publish says without numbers is left as it was: its "small
 * chance for high property count items" is the spread of magic Samurai
 * Empire gave the chests, its reworked lockpicking ("improved at high skill
 * levels") keeps the locks' numbers, and its "item counts were adjusted"
 * the counts.
 *
 * From High Seas on (Publish 68) a map may be of a seventh level
 * ("diabolically drawn"): decoded from 100 Cartography, its chest as the
 * sixth's with eighty magic arms, guarded by its own (Britannia's frost
 * dragons, frost and cold drakes, greater dragons and the elementals of
 * blood and poison; each facet's deepest of Publish 67's), and found in a
 * sixth level's chest (a map a level deeper), half the time on Osiredon and
 * Charybdis and a quarter on Corgul (game/creatures/sea-bosses.ts).
 *
 * From Endless Journey, as Publish 105 "Forgotten Treasures" (18 June 2019)
 * remade treasure hunting (_forgotten-treasures.ts has its tables, and
 * forgotten-treasures.ts its chests):
 * - Five levels in place of seven: the Stash (of before, the first), the
 *   Supply (the second and third), the Cache (the fourth and fifth), the
 *   Hoard (the sixth) and the Trove (the seventh). Creatures carry maps by
 *   their old level, converted as they drop ("Drop sources are
 *   unchanged"), and a paragon's chest one a level deeper than its kind's.
 * - Each map leads to the treasure of one of five professions, drawn as it
 *   is made: "A Tattered Treasure Map Leading to a Mage's Hoard", and once
 *   decoded "A Treasure Map Leading to a Mage's Hoard".
 * - Every map in the world when it comes to the era is converted, to its
 *   new level with a profession drawn, but a completed one (and those kept
 *   in Davies' Lockers as they are taken out).
 * - The Valley of Eodon has maps of its own, carried by its creatures and
 *   leading there ("for somewhere in Eodon"), with guardians of its own.
 * - Decoding takes 27, 70, 90, 100 and 100 Cartography, and a Stash may be
 *   tried from below. A decoded map's spot holds for thirty days; then it
 *   is tattered again, with its treasure somewhere new.
 * - How near a dig must be is by Cartography now, not Mining.
 * - The chest is up an hour.
 *
 * Offered as "treasure-maps".
 */

export interface TreasureMaps {
  /**
   * Makes a treasure map of a level, in a container, for a facet (before
   * Stygian Abyss Felucca's or Trammel's). The level is of the seven of
   * before, which from Endless Journey is converted to its five (`ej`: the
   * level is one of the five already); there `eodon` makes a Ter Mur map
   * the Valley of Eodon's, and `package` says whose treasure it leads to.
   */
  make(into: Thing, level: number, facet: number, options?: MakeOptions): Thing | undefined;
  decode(map: Thing, by: Being): void;
  open(map: Thing, by: Being): void;
  beginDig(map: Thing, by: Being): void;
  /** Fills a chest as a treasure chest of a level. */
  fill(chest: Thing, level: number, finder: Being): void;
  /** Whether a dug-up chest will open for someone, saying why not where it will not. */
  mayOpen(chest: Thing, by: Being): boolean;
  /** A dug-up chest has been opened by someone: the first time, a quest's map is told (see QuestTreasureMaps). */
  opened(chest: Thing, by: Being): void;
}

/** How a map is made, from Endless Journey. */
export interface MakeOptions {
  ej?: boolean;
  eodon?: boolean;
  package?: Package;
}

/**
 * A quest's own treasure maps (the Town Cryer's Treasure Chase, from
 * Endless Journey): a map whose `questBy` names a system offering these is
 * decoded, dug for and has its chest opened by that system's rules, before
 * (or in place of) the plain ones. Whatever later treasure hunting makes a
 * map, a quest map keeps going through these.
 */
export interface QuestTreasureMaps {
  /**
   * Whether a quest's map is decoded for someone: `decoded` decodes it
   * without the skill's say (the quest has told them so), `refused` leaves it
   * (the quest has told them why), nothing decodes it as any map is.
   */
  decodeQuestMap?(map: Thing, by: Being): 'decoded' | 'refused' | undefined;
  /** Why someone may not dig for a quest's map (the client's words by number), or nothing if they may. */
  mayDigQuestMap?(map: Thing, by: Being): number | undefined;
  /** The chest of a quest's map, dug up from it, has been opened for the first time by someone. */
  questChestOpened?(chest: Thing, map: Thing | undefined, by: Being): void;
}

const MAP = 0x14ec;
const CHEST = 0x0e40;
const DIRT = [0x0912, 0x0913, 0x0914] as const;
const GUARDIAN_HUE = 2725;
const FELUCCA = 0;
const TRAMMEL = 1;
/** Haven, where a youthful map leads. */
const inHaven = (x: number, y: number): boolean => x >= 3314 && x <= 3814 && y >= 2345 && y <= 3095;
/** How many spots are tried for a map's treasure before giving up on the facet. */
const SPOT_TRIES = 500;
const DAY = 24 * 3600 * 1000;
/** How tattered, by level: 1041510 and on, and 1063452 for the sixth. */
const DRAWN = [
  'youthful',
  'plainly drawn',
  'expertly drawn',
  'adeptly drawn',
  'cleverly drawn',
  'deviously drawn',
  'ingeniously drawn',
  'diabolically drawn',
];
/** The skill a chest's lock takes, by level. */
const LOCK_SKILL = [0, 5, 45, 65, 75, 75, 80];
const REAGENTS = [
  'black pearl',
  'bloodmoss',
  'garlic',
  'ginseng',
  'mandrake root',
  'nightshade',
  "spiders' silk",
  'sulfurous ash',
];
const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
const CHEST_HOURS = 3;

/** Whether its owner will remove a treasure chest dug up, and lose what is still in it: the game's window, 240 square on 2620, that only its buttons close. */
const removeSheet = () =>
  classicConfirm({
    kind: windowKind(0x7c33, import.meta.url, 'a treasure chest removed'),
    width: 270,
    height: 240,
    frame: 0,
    at: [15, 15],
    closable: false,
    parts: [
      { x: 30, y: 0, panel: [240, 240], art: 2620 },
      { x: 45, y: 15, cliloc: 1048125, width: 200, height: 80, color: 0xffffff }, // When this treasure chest is removed, any items still inside of it will be lost.
      { x: 45, y: 95, cliloc: 1048126, width: 200, height: 60, color: 0xffffff }, // Are you certain you're ready to remove this chest?
      { x: 40, y: 153, agree: true, art: [4005, 4007], id: 1 },
      { x: 75, y: 155, cliloc: 1048127, width: 180, height: 40, color: 0xffffff }, // Remove the Treasure Chest
      { x: 40, y: 195, agree: false, art: [4005, 4007], id: 2 },
      { x: 75, y: 197, cliloc: 1006045, width: 180, height: 35, color: 0xffffff }, // Cancel
    ],
  });

previews(
  'treasure chest removed',
  { asked: removeSheet },
  {
    description:
      "A treasure chest dug up, its owner's Remove the chest chosen from its menu: what is still inside is lost.",
    file: import.meta.url,
  },
);
const LOOT_CHANCE = 0.01;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);
const pickOne = <T>(list: readonly T[]): T => list[random(list.length)]!;

interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
    exact?: boolean,
    tokunoArms?: boolean,
  ): Thing | undefined;
  /** Before Age of Shadows: a treasure chest's arms. */
  treasure?(into: Thing): Thing | undefined;
}

export default system(
  'treasure-maps',
  ({ engine, shard, store, provide, use, every, after, onDeath, forbid }) => {
    const maps = (): Maps | undefined => use<Maps>('maps');
    const isYoung = (who: Being): boolean =>
      use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) ?? false;
    const levelOf = (map: Thing): number => Number(map.data['level'] ?? 1);
    const decoderOf = (map: Thing): number | undefined =>
      typeof map.data['decoder'] === 'number' ? map.data['decoder'] : undefined;
    const completed = (map: Thing): boolean => map.data['completed'] === true;
    const isTreasureMap = (thing: Thing): boolean => thing.kind === 'treasure map';
    const isTreasureChest = (thing: Thing): boolean => thing.kind === 'treasure chest';
    /** Whether treasure hunting is Publish 67's: from Stygian Abyss on. */
    const revamped = (): boolean => engine.era.atLeast('sa');
    /** Whether it is Publish 105's: from Endless Journey on. */
    const forgotten = (): boolean => engine.era.atLeast('ej');
    const forgottenTreasures = (): ForgottenTreasures | undefined =>
      use<ForgottenTreasures>('forgotten-treasures');
    const packageOf = (map: Thing): Package =>
      PACKAGES.includes(map.data['package'] as Package) ? (map.data['package'] as Package) : 'mage';
    /** The facet a map is for. */
    const facetOf = (map: Thing): number => Number(map.data['facet'] ?? TRAMMEL);
    const facetOpen = (facet: number): boolean =>
      engine.maps().some((one) => one.id === facet && one.open);
    /** The system whose quest a map (or its chest) is, if any. */
    const questOf = (thing: Thing): QuestTreasureMaps | undefined =>
      typeof thing.data['questBy'] === 'string'
        ? use<QuestTreasureMaps>(thing.data['questBy'])
        : undefined;

    /** The skill it takes to decode a map of a level. */
    /** The deepest level a map may be: six, and from High Seas seven (Publish 68: level seven maps "can be found in Level 6 treasure chests"). */
    const deepest = (): number => (forgotten() ? TROVE : engine.era.atLeast('hs') ? 7 : 6);
    function leastSkill(level: number): number {
      if (forgotten()) return DECODE_SKILL[level] ?? 100;
      const aos = engine.era.atLeast('aos');
      return (
        [
          0,
          aos ? 27 : -3,
          aos ? 71 : 41,
          aos ? 81 : 51,
          aos ? 91 : 61,
          aos ? 100 : 70,
          aos ? 100 : 70,
          100,
        ][level] ?? 100
      );
    }
    const knowsEnough = (map: Thing, by: Being): boolean =>
      by.skill('Cartography') >= leastSkill(levelOf(map));

    /** What a map is called: by how it is drawn, and whether it has been read. */
    function name(map: Thing): void {
      const level = levelOf(map);
      // Publish 105's: by whose treasure it leads to, and its level.
      if (map.data['ej'] === true && level > 0) {
        const leading = `Leading to ${PACKAGE_WHO[packageOf(map)]}'s ${LEVEL_NAMES[level] ?? 'Stash'}`;
        return map.rename(
          decoderOf(map) === undefined && !completed(map)
            ? `A Tattered Treasure Map ${leading}`
            : `A Treasure Map ${leading}`,
        );
      }
      // The client's own names, which say nothing of the facet or the finder: the tooltip (and, before it, a click) says those.
      map.rename(nameText(map));
    }

    /** A map's name as the client's cliloc: tattered until decoded (1041510 on, 1063452, 1116790), drawn once read (1041516 on, 1063453, 1116773). */
    function nameCliloc(map: Thing): number {
      const level = Math.max(0, Math.min(7, levelOf(map)));
      const read = decoderOf(map) !== undefined || completed(map);
      if (level === 6) return read ? 1063453 : 1063452;
      if (level === 7) return read ? 1116773 : 1116790;
      return (read ? 1041516 : 1041510) + level;
    }

    /** The words of a map's name, as its cliloc says them. */
    function nameText(map: Thing): string {
      const level = Math.max(0, Math.min(7, levelOf(map)));
      const drawn = DRAWN[level]!;
      const read = decoderOf(map) !== undefined || completed(map);
      if (level === 7 && read) return 'A Diabolically Drawn Treasure Map';
      if (!read) return `a tattered, ${drawn} treasure map`;
      return `${/^[aeiou]/.test(drawn) ? 'an' : 'a'} ${drawn} treasure map`;
    }

    /** What a click on a map says, where there is no tooltip to say the rest: its name and who completed it, or its name and its facet. */
    function looks(map: Thing): string | { cliloc: number; args?: string } | undefined {
      if (map.data['ej'] === true && levelOf(map) > 0) return undefined;
      if (completed(map))
        return `${nameText(map)} completed by ${String(map.data['completedBy'] ?? 'someone')}`;
      if (decoderOf(map) !== undefined) return { cliloc: nameCliloc(map) };
      // ~1~~2~~3~: the name, a space, and "for somewhere in" the facet.
      return {
        cliloc: 1041522,
        args: ['#' + nameCliloc(map), ' ', '#' + facetLine(map)].join('\t'),
      };
    }

    /** Whether treasure may lie at a spot, by Publish 67: open country with nothing on it, off the roads, out of towns, dungeons and champion spawns, and away from houses. */
    function fit(facet: number, x: number, y: number): boolean {
      const ground = engine.groundAt({ map: facet, x, y });
      if (!ground) return false;
      const land = engine.landInfo(ground.land);
      if (land.impassable || isRoad(ground.land) || !OPEN_GROUND.has(land.name.toLowerCase()))
        return false;
      for (const fixture of ground.fixtures) {
        const info = engine.tileInfo(fixture);
        if (info.impassable || !OPEN_GROUND.has(info.name.toLowerCase())) return false;
      }
      const z = engine.standableZ({ map: facet, x, y });
      if (z === undefined) return false;
      const spot = { map: facet, x, y, z };
      const place = engine.placeAt(spot);
      if (place && (place.kind === 'town' || place.kind === 'dungeon')) return false;
      if (use<{ within(spot: Spot): boolean }>('champion-spawns')?.within(spot)) return false;
      for (let dx = -5; dx <= 5; dx++)
        for (let dy = -5; dy <= 5; dy++)
          if (engine.houseAt({ map: facet, x: x + dx, y: y + dy, z })) return false;
      return true;
    }

    /** A spot of a facet's open country, chosen afresh: within one of its stretches, and fit. */
    function randomSpot(facet: number, eodon = false): { x: number; y: number } | undefined {
      const size = engine.mapSize(facet);
      const stretches = (eodon ? EODON_STRETCHES : (STRETCHES[facet] ?? []))
        .map(([x, y, w, h]) => {
          const x2 = Math.min(size.width - 1, x + w);
          const y2 = Math.min(size.height - 1, y + h);
          return [x, y, x2 - x, y2 - y] as const;
        })
        .filter(([, , w, h]) => w > 0 && h > 0);
      if (stretches.length === 0) return undefined;
      for (let tries = 0; tries < SPOT_TRIES; tries++) {
        const [x, y, w, h] = pickOne(stretches);
        const at = { x: x + random(w), y: y + random(h) };
        if (fit(facet, at.x, at.y)) return at;
      }
      return undefined;
    }

    /** Has a map show the stretch about its treasure, with a pin where it lies, kept within its facet. */
    function chart(map: Thing, facet: number, at: { x: number; y: number }): void {
      const eodon = map.data['eodon'] === true;
      const size = eodon ? EODON_MAP_SIZE : revamped() ? MAP_SIZE(facet) : 300;
      const edges = eodon ? EODON_EDGES : revamped() ? MAP_EDGES[facet] : undefined;
      let x1 = Math.max(0, at.x - between(size / 4, (size / 4) * 3));
      let y1 = Math.max(0, at.y - between(size / 4, (size / 4) * 3));
      let x2 = x1 + size;
      let y2 = y1 + size;
      if (edges) {
        x2 = Math.min(edges.x[1], Math.max(edges.x[0], x2));
        y2 = Math.min(edges.y[1], Math.max(edges.y[0], y2));
      } else {
        x2 = Math.min(5119, x2);
        y2 = Math.min(4095, y2);
      }
      x1 = x2 - size;
      y1 = y2 - size;
      map.set('pins', []);
      maps()?.show(map, facet, [x1, y1, x2, y2], 300, 300);
      maps()?.pinWorld(map, at.x, at.y);
    }

    function make(
      into: Thing,
      asked: number,
      facet: number,
      options: MakeOptions = {},
    ): Thing | undefined {
      // From Endless Journey a level of before is the five's, unless it is one of them already.
      const ej = forgotten();
      const level = Math.min(deepest(), ej && !options.ej ? convertLevel(asked) : asked);
      const eodon = ej && level > 0 && facet === TER_MUR && options.eodon === true;
      const onFacet =
        level === 0
          ? TRAMMEL
          : revamped() && FACET_NAMES[facet] !== undefined && facetOpen(facet)
            ? facet
            : facet === FELUCCA
              ? FELUCCA
              : TRAMMEL;
      let at: { x: number; y: number } | undefined;
      // From Publish 67 a map's treasure lies at a spot chosen afresh; before it, and for a youthful map, at one of the fixed spots.
      const chosenAfresh = revamped() && level > 0;
      if (chosenAfresh) at = randomSpot(onFacet, eodon);
      if (!at) {
        // Only Britannia has fixed spots to fall back on.
        if (onFacet > TRAMMEL) return undefined;
        const spots = engine.treasureSpots();
        const chosen = level === 0 ? spots.filter((spot) => inHaven(spot.x, spot.y)) : spots;
        if (chosen.length === 0) return undefined;
        at = pickOne(chosen);
      }
      const before = new Set(into.contents().map((thing) => thing.serial));
      into.add('treasure map', 1);
      const map = into
        .contents()
        .find((thing) => !before.has(thing.serial) && isTreasureMap(thing));
      if (!map) return undefined;
      map.set('level', level);
      map.set('facet', onFacet);
      map.set('chest', [at.x, at.y]);
      map.set('protected', true);
      if (chosenAfresh) map.set('afresh', true);
      if (ej) {
        map.set('ej', true);
        if (level > 0) map.set('package', options.package ?? PACKAGES[random(PACKAGES.length)]!);
        if (eodon) map.set('eodon', true);
      }
      // Three hundred tiles a side (two hundred on Ter Mur), with the chest somewhere in its middle half.
      chart(map, onFacet, at);
      name(map);
      return map;
    }

    /**
     * A map of the fixed spots made before the world came to Stygian Abyss:
     * thirty days from when it is first looked at under it, then its treasure
     * is somewhere new and it must be decoded again. True if it was moved now.
     */
    function moveIfOld(map: Thing): boolean {
      modernise(map);
      if (staleSpot(map)) return true;
      if (!revamped() || completed(map) || levelOf(map) === 0 || map.data['afresh'] === true)
        return false;
      const until = Number(map.data['oldUntil'] ?? 0);
      if (!until) {
        map.set('oldUntil', Date.now() + OLD_MAP_DAYS * DAY);
        return false;
      }
      if (until > Date.now()) return false;
      const facet = facetOf(map);
      const at = randomSpot(facet);
      if (!at) return false;
      map.set('chest', [at.x, at.y]);
      map.set('afresh', true);
      map.set('oldUntil', undefined);
      map.set('decoder', undefined);
      map.set('blessed', undefined);
      chart(map, facet, at);
      name(map);
      return true;
    }

    /**
     * A map of before in a world come to Endless Journey: its level the
     * five's, with a profession drawn. A completed one is left as it was
     * (as Publish 105 left Davies' Lockers' completed maps). True if it was converted.
     */
    function modernise(map: Thing): boolean {
      if (!forgotten() || map.data['ej'] === true || completed(map)) return false;
      map.set('ej', true);
      const level = convertLevel(levelOf(map));
      map.set('level', level);
      if (level > 0) map.set('package', PACKAGES[random(PACKAGES.length)]!);
      name(map);
      return true;
    }

    /**
     * From Endless Journey a decoded map's spot holds thirty days from its
     * decoding; then it is tattered again, its treasure somewhere new on its
     * facet. True if it was moved now.
     */
    function staleSpot(map: Thing): boolean {
      if (!forgotten() || completed(map) || levelOf(map) === 0) return false;
      const until = Number(map.data['resetAt'] ?? 0);
      if (!until || until > Date.now() || questOf(map)) return false;
      const facet = facetOf(map);
      const at = randomSpot(facet, map.data['eodon'] === true);
      if (!at) return false;
      map.set('chest', [at.x, at.y]);
      map.set('decoder', undefined);
      map.set('blessed', undefined);
      map.set('resetAt', undefined);
      chart(map, facet, at);
      name(map);
      return true;
    }

    /** A youthful map is the young's; anyone else who decoded one finds it a plain map. */
    function youngEnough(map: Thing, by: Being): boolean {
      if (by.isStaff || isYoung(by)) return true;
      if (decoderOf(map) === by.serial) {
        map.set('level', 1);
        name(map);
        by.tellCliloc(1046446); // This is now a level one treasure map.
        return true;
      }
      return false;
    }

    function decode(map: Thing, by: Being): void {
      moveIfOld(map);
      if (completed(map) || decoderOf(map) !== undefined) return;
      // A quest's map is decoded by its quest's rules: refused, or decoded without the skill's say.
      const quest = questOf(map)?.decodeQuestMap?.(map, by);
      if (quest === 'refused') return;
      const level = levelOf(map);
      if (quest === 'decoded') {
        // Its quest has said so.
      } else if (level === 0) {
        if (!youngEnough(map, by)) return by.tellCliloc(1046447); // Only a young player may use this treasure map.
      } else {
        const least = leastSkill(level);
        const skill = by.skill('Cartography');
        if (skill < least && level !== 1) return by.tellCliloc(503013); // The map is too difficult to attempt to decode.
        const chance = (skill - (least - 10)) / 40;
        // Handed over as worked out: a map too hard to try teaches nothing.
        if (!by.checkSkill('Cartography', chance)) return by.tellCliloc(503018); // You fail to make anything of the map.
      }
      if (quest !== 'decoded') by.tellCliloc(503019); // You successfully decode a treasure map!
      map.set('decoder', by.serial);
      if (engine.era.atLeast('aos')) map.set('blessed', true);
      if (forgotten() && level > 0) map.set('resetAt', Date.now() + RESET_DAYS * DAY);
      name(map);
      open(map, by);
    }

    function open(map: Thing, by: Being): void {
      if (moveIfOld(map)) return by.tellCliloc(503031); // You did not decode this map and have no clue where to look for the treasure.
      if (completed(map))
        by.tellCliloc(503014); // This treasure hunt has already been completed.
      else if (levelOf(map) === 0 && !youngEnough(map, by))
        return by.tellCliloc(1046447); // Only a young player may use this treasure map.
      else if (decoderOf(map) !== by.serial && !knowsEnough(map, by))
        return by.tellCliloc(503031); // You did not decode this map and have no clue where to look for the treasure.
      else by.tellCliloc(503017); // The treasure is marked by the red pin. Grab a shovel and go dig it up!
      by.sound(0x249);
      maps()?.open(map, by);
    }

    /** A pickaxe or a shovel in the pack. */
    const diggingTool = (by: Being): boolean => {
      const tools = new Set([0x0e85, 0x0e86, 0x0f39, 0x0f3a]);
      const look = (inside: Thing | undefined): boolean =>
        (inside?.contents() ?? []).some(
          (thing) => tools.has(thing.graphic) || (thing.isContainer && look(thing)),
        );
      return look(by.pack);
    };

    /** Who is digging now, by serial. */
    const digging = new Set<number>();

    /** Whether someone has a map to dig by: in their own pack, or lying loose on the ground near them and not behind a wall. */
    const handles = (map: Thing, by: Being): boolean =>
      (by.pack !== undefined && map.isWithin(by.pack)) ||
      (map.container === undefined && map.holder === undefined && by.canReach(map));

    function beginDig(map: Thing, by: Being): void {
      if (!handles(map, by)) return by.tellCliloc(500446); // That is too far away.
      if (moveIfOld(map)) return by.tellCliloc(503031); // You did not decode this map and have no clue where to look for the treasure.
      // Not yet decoded by anyone: there is nothing to dig by (a shovel used on it, as its menu offers no Dig).
      if (decoderOf(map) === undefined) return by.tellCliloc(503031);
      if (completed(map)) return by.tellCliloc(503028); // The treasure for this map has already been found.
      const refused = questOf(map)?.mayDigQuestMap?.(map, by);
      if (refused !== undefined) return by.tellCliloc(refused);
      if (levelOf(map) === 0 && !youngEnough(map, by)) return by.tellCliloc(1046447); // Only a young player may use this treasure map.
      if (decoderOf(map) !== by.serial && !knowsEnough(map, by)) return by.tellCliloc(503031); // You did not decode this map and have no clue where to look for the treasure.
      if (digging.has(by.serial)) return by.tellCliloc(503020); // You are already digging treasure.
      if (by.map !== Number(map.data['facet'])) return by.tellCliloc(1010479); // You seem to be in the right place, but may be on the wrong facet!
      by.tellCliloc(503033); // Where do you wish to dig?
      by.pickThen(
        (picked) => {
          const spot = picked?.thing?.holder ?? picked?.spot ?? picked?.being;
          if (!spot || !map.exists) return;
          if (!handles(map, by)) return by.tellCliloc(500446); // That is too far away.
          // It may have gone out of date, and been moved and forgotten, while the cursor was open.
          if (moveIfOld(map) || decoderOf(map) === undefined) return by.tellCliloc(503031);
          // A spot within six tiles and in sight, as any target of the shovel's.
          if (Math.max(Math.abs(spot.x - by.x), Math.abs(spot.y - by.y)) > 6)
            return by.tellCliloc(500446); // That is too far away.
          if (!by.lineTo({ map: by.map, x: spot.x, y: spot.y, z: spot.z }))
            return by.tellCliloc(500237); // Target cannot be seen.
          dig(map, by, { x: spot.x, y: spot.y });
        },
        undefined,
        { ground: true },
      );
    }

    /** Where to dig: near enough by Mining, or a hint. */
    function dig(map: Thing, by: Being, at: { x: number; y: number }): void {
      if (completed(map)) return by.tellCliloc(503028); // The treasure for this map has already been found.
      if (decoderOf(map) !== by.serial && !knowsEnough(map, by)) return by.tellCliloc(503031);
      if (digging.has(by.serial)) return by.tellCliloc(503020); // You are already digging treasure.
      if (!diggingTool(by)) return by.tell('You must have a digging tool to dig for treasure.');
      if (by.map !== Number(map.data['facet'])) return by.tellCliloc(1010479);
      const [cx, cy] = (map.data['chest'] as [number, number] | undefined) ?? [0, 0];
      // How near: by Mining, and from Endless Journey by Cartography ("Dig radius: Now based on Cartography").
      const mining = by.skill('Mining');
      const reach = forgotten()
        ? digReach(by.skill('Cartography'))
        : mining >= 100
          ? 4
          : mining >= 81
            ? 3
            : mining >= 51
              ? 2
              : 1;
      const off = Math.max(Math.abs(at.x - cx), Math.abs(at.y - cy));
      if (off <= reach) {
        if (by.x === cx && by.y === cy) return by.tellCliloc(503030); // The chest can't be dug up because you are standing on top of it.
        const z = engine.standableZ({ map: by.map, x: cx, y: cy });
        if (z === undefined || shard.at({ map: by.map, x: cx, y: cy, z }).length > 0)
          return by.tellCliloc(503021); // You have found the treasure chest but something is keeping it from being dug up.
        return startDigging(map, by, { map: by.map, x: cx, y: cy, z });
      }
      if (levelOf(map) > 0) return by.tellCliloc(off <= 8 ? 503032 : 503035); // You dig and dig but no treasure seems to be here. / ...but fail to find any treasure.
      if (off <= 8) return by.tell('The treasure chest is very close!');
      const dx = Math.sign(cx - at.x),
        dy = Math.sign(cy - at.y);
      const way =
        dy < 0
          ? dx < 0
            ? 'northwest'
            : dx > 0
              ? 'northeast'
              : 'north'
          : dy > 0
            ? dx < 0
              ? 'southwest'
              : dx > 0
                ? 'southeast'
                : 'south'
            : dx < 0
              ? 'west'
              : 'east';
      by.tell(`Try looking for the treasure chest more to the ${way}.`);
    }

    /** The digging: a tick a second, standing still; dirt, then the chest rising fifteen steps. */
    function startDigging(map: Thing, by: Being, at: Required<Spot>): void {
      digging.add(by.serial);
      const from = { x: by.x, y: by.y };
      const dirt: Thing[] = [];
      let chest: Thing | undefined;
      let count = 0;
      // Anything else done meanwhile stops the dig without a word: a skill used, something used or lifted, and before
      // Endless Journey a spell begun.
      const skillAt = by.skillReadyAt;
      const actionAt = by.actionReadyAt;
      const spellsStop = !forgotten();
      let cast = false;
      let live = true;
      const watchCasting = (): void => {
        if (!live) return;
        if (by.casting) cast = true;
        engine.later(0.25, watchCasting);
      };
      if (spellsStop) watchCasting();
      const stop = (): void => {
        live = false;
        digging.delete(by.serial);
        chest?.remove();
        for (const one of dirt) one.remove();
      };
      const tick = (): void => {
        // Dug up by another meanwhile (a map shared on the ground), it is not dug up twice.
        if (!map.exists || completed(map) || by.dead || !shard.being(by.serial)) return stop();
        if (
          by.skillReadyAt !== skillAt ||
          by.actionReadyAt !== actionAt ||
          (spellsStop && (cast || by.casting))
        )
          return stop();
        if (by.x !== from.x || by.y !== from.y) {
          by.tellCliloc(503023); // You cannot move around while digging up treasure. You will need to start digging anew.
          return stop();
        }
        // Someone come to stand where the chest rises stops the dig.
        if (shard.at(at).some((one) => !one.dead)) {
          by.tellCliloc(503024); // You stop digging because something is directly on top of the treasure chest.
          return stop();
        }
        count++;
        by.reveal();
        if (count > 1 && dirt.length === 0) {
          for (const [x, y] of [
            [at.x, at.y],
            [at.x, at.y - 1],
          ] as const) {
            // Never saved: a patch a restart caught would have no timer left to take it away.
            const made = shard.create(DIRT[0], { map: at.map, x, y, z: at.z }, 1, {
              passing: true,
            });
            if (made) {
              made.setFixed(true);
              dirt.push(made);
              engine.later(120, () => made.exists && made.remove());
            }
          }
        }
        if (count === 5) dirt[0] = turn(dirt[0], DIRT[1]) ?? dirt[0]!;
        else if (count === 10) {
          dirt[0] = turn(dirt[0], DIRT[2]) ?? dirt[0]!;
          dirt[1] = turn(dirt[1], DIRT[2]) ?? dirt[1]!;
        } else if (count > 10) {
          if (!chest) {
            // Fifteen steps under the ground, to rise a step a second.
            chest = shard.create('treasure chest', at);
            chest?.place({ ...at, z: at.z - 15 });
            chest?.setFixed(true);
            chest?.set('temporary', true);
            chest?.set('level', levelOf(map));
            chest?.set('owner', by.serial);
            // Should the shard stop while it rises, it crumbles with the chests whose time is up.
            if (chest) store.set(String(chest.serial), Date.now() + 60 * 1000);
          } else if (chest.spot)
            chest.place({ map: at.map, x: at.x, y: at.y, z: (chest.spot.z ?? 0) + 1 });
          if (chest) engine.soundAt(at, 0x33b);
        }
        if (chest?.spot && (chest.spot.z ?? 0) >= at.z) {
          live = false;
          return finish(map, by, chest, at);
        }
        if (count <= 10) {
          if (by.body >= 400 && by.body <= 401 && !by.worn().some(({ layer }) => layer === 25))
            by.animate(11, 5);
          engine.later(0.9, () => by.sound(0x125 + (count % 2)));
        }
        engine.later(1, tick);
      };
      tick();
    }

    /** A patch of dirt at its next look: the patch that takes its place. */
    const turn = (thing: Thing | undefined, graphic: number): Thing | undefined => {
      if (!thing?.exists || !thing.spot || thing.map === undefined) return undefined;
      const spot = { map: thing.map, ...thing.spot };
      thing.remove();
      const again = shard.create(graphic, spot, 1, { passing: true });
      again?.setFixed(true);
      if (again) engine.later(120, () => again.exists && again.remove());
      return again;
    };

    function finish(map: Thing, by: Being, chest: Thing, at: Required<Spot>): void {
      digging.delete(by.serial);
      chest.set('temporary', undefined);
      chest.set('dugAt', Date.now());
      const ej = forgotten() && map.data['ej'] === true && levelOf(map) > 0;
      store.set(
        String(chest.serial),
        Date.now() + (ej ? EJ_CHEST_HOURS : CHEST_HOURS) * 3600 * 1000,
      );
      map.set('completed', true);
      map.set('completedBy', by.name);
      // Who, by serial: a cartographer's tattered wall map takes maps they dug up themselves (game/crafting/crafting.ts).
      map.set('completer', by.serial);
      map.set('resetAt', undefined);
      name(map);
      const level = levelOf(map);
      const publish105 = ej ? forgottenTreasures() : undefined;
      if (publish105) {
        // Publish 105's chest: its quality, lock, trap and treasure, and what comes up about it.
        chest.set('guardians', publish105.dug(chest, map, by, at));
        chest.set('guardiansRun', undefined);
        addAlso(map, chest);
        finishQuest(map, chest);
        return announceDug(by, level, at);
      }
      fill(chest, level, by);
      addAlso(map, chest);
      finishQuest(map, chest);
      // Guardians: three for a youthful map, none for a plain one, four for the rest.
      const count = level === 0 ? 3 : level === 1 ? 0 : 4;
      const guardians: number[] = [];
      for (let i = 0; i < count; i++) {
        const guardian = spawnNear(level, at, true);
        if (guardian) guardians.push(guardian.serial);
      }
      chest.set('guardians', guardians);
      chest.set('guardiansRun', undefined);
      announceDug(by, level, at);
    }

    /** A quest's special map holds a thing of the quest's besides (the Myrmidex Threat's gemologist's, Time of Legends on), whichever way the chest is filled. */
    function addAlso(map: Thing, chest: Thing): void {
      const also = map.data['chestAlso'];
      if (typeof also === 'string') chest.add(also, 1);
    }

    /** A quest's map: its chest is the quest's too, told when it is first opened. */
    function finishQuest(map: Thing, chest: Thing): void {
      if (typeof map.data['questBy'] !== 'string') return;
      chest.set('questBy', map.data['questBy']);
      chest.set('questMap', map.serial);
    }

    function announceDug(by: Being, level: number, at: Required<Spot>): void {
      engine.announce('treasure.dug', {
        ...engine.describe(by),
        level,
        x: at.x,
        y: at.y,
        map: at.map,
      });
    }

    /** Something of a level's guardians, near a spot. */
    function spawnNear(
      level: number,
      at: Required<Spot>,
      guardian: boolean,
      target?: Being,
    ): Creature | undefined {
      // From Publish 105 the five levels' own, by facet and the Valley of Eodon.
      const publish105 = forgotten() && level > 0 ? forgottenTreasures() : undefined;
      if (publish105) return publish105.spawn(level, at, inEodon(at), guardian, target);
      // From Publish 67 the guardians are the facet's own.
      const table = revamped()
        ? (FACET_GUARDIANS[at.map] ?? BRITANNIA_GUARDIANS)
        : BRITANNIA_GUARDIANS;
      // High Seas' seventh level has guardians of its own on each facet.
      const kinds =
        level === 7
          ? (LEVEL_SEVEN_GUARDIANS[revamped() ? at.map : FELUCCA] ??
            LEVEL_SEVEN_GUARDIANS[FELUCCA]!)
          : (table[level] ?? table[1]!);
      for (let tries = 0; tries < 10; tries++) {
        const x = at.x - 3 + random(7),
          y = at.y - 3 + random(7);
        const z = engine.standableZ({ map: at.map, x, y });
        if (z === undefined) continue;
        const made = shard.spawn(pickOne(kinds), { map: at.map, x, y, z });
        if (!made) return undefined;
        made.setHome({ map: at.map, x: at.x, y: at.y, z: at.z }, 5);
        if (guardian)
          made.rename(level === 0 ? 'a chest guardian (Guardian)' : `${made.name} (Guardian)`);
        made.setHue(GUARDIAN_HUE);
        if (target) made.attack(target);
        return made;
      }
      return undefined;
    }

    /** A treasure chest filled, with only what is of these eras. */
    function fill(chest: Thing, level: number, finder: Being): void {
      const locks = use<Locks>('locks');
      if (level === 0) {
        locks?.lock(chest, 0); // It cannot be picked: it opens when its guardians are dead.
        chest.add('gold', between(50, 100));
        if (Math.random() < 0.75) make(chest, 0, TRAMMEL);
      } else {
        const skill = LOCK_SKILL[level] ?? 80;
        locks?.lock(chest, skill - 10);
        locks?.trap(chest, level * 25);
        chest.add('gold', level * 5000);
        // Publish 67 took the spell scrolls out of the chests.
        if (!revamped())
          for (let i = 0; i < level * 5; i++) chest.add(client.scrolls[random(64)]!, 1);
        const magic = use<MagicItems>('magic-items');
        // Before Age of Shadows, arms of any level of each magic alike; from it, properties by the chest's spread.
        // From Samurai Empire on a chest holds eight more for every level (32 at the first, 72 at the sixth).
        const arms = engine.era.atLeast('se') ? 24 + level * 8 : level * 6;
        for (let i = 0; i < arms; i++) {
          if (engine.era.atLeast('aos')) magic?.make(chest, chestMagic(), finder, true, false);
          else magic?.treasure?.(chest);
        }
      }
      const reagents = level === 0 ? 12 : between(40, 60) * (level + 1);
      const counts = new Map<string, number>();
      for (let i = 0; i < reagents; i++) {
        const one = pickOne(REAGENTS);
        counts.set(one, (counts.get(one) ?? 0) + 1);
      }
      for (const [reagent, amount] of counts) chest.add(reagent, amount);
      for (let i = 0; i < (level === 0 ? 2 : level * 3 + 1); i++) chest.add(pickOne(GEMS), 1);
      // From High Seas, Armor Refinement's components (Publish 81): two tries, more from the fifth level, a tenth each.
      if (level > 0)
        use<{ roll(into: Thing, rolls: number, chance: number): boolean }>(
          'armour-refinement',
        )?.roll(chest, 2 + (level >= 5 ? level - 2 : 0), 0.1);
      if (level >= 6 && engine.era.atLeast('aos')) minorArtifact(chest);
      if (level > 0 && revamped()) return fillPublish67(chest, level, finder);
      if (level > 0) {
        const special = level >= 6 ? 0.2 : level >= 5 ? 0.15 : 0.1;
        if (Math.random() < special)
          make(
            chest,
            between(level, Math.min(deepest(), level + 1)),
            Number(finder.map === FELUCCA ? FELUCCA : TRAMMEL),
          );
      }
    }

    /** One of the minor artifacts, in a backpack of its own colour: a chest of the sixth level's or deeper, from Age of Shadows on (when the paragons brought them). */
    function minorArtifact(chest: Thing): void {
      const key = pickOne([...FUNCTIONAL_MINORS, ...DECORATIVE_MINORS]);
      const known =
        PARAGON_ARTIFACTS.find((one) => one.key === key) ??
        MINOR_CHEST_ARTIFACTS.find((one) => one.key === key);
      const pack = chest.add('backpack', 1, { apart: true });
      pack?.setHue(ARTIFACT_PACK_HUE);
      const into = pack ?? chest;
      if (!known) return void into.add(key, 1, { apart: true });
      const made = into.add(known.graphic, 1, { apart: true });
      if (made) dressArtifact(made, known);
    }

    /** What Publish 67 put in a chest besides: an imbuing ingredient, and now and then an artifact or a special find. */
    function fillPublish67(chest: Thing, level: number, finder: Being): void {
      const facet = chest.map ?? finder.map;
      if (level >= 2) chest.add(pickOne(CHEST_INGREDIENTS), level, { apart: true });
      const roll = Math.random();
      if (level >= 7) {
        // The seventh level's own: a coffin's piece or a master skeleton key one time in forty,
        // else one of the four artifacts one time in ten, else a special find one time in four.
        if (roll < 0.025) {
          const [first, second] =
            Math.random() < 0.5
              ? (['coffin piece', 'master skeleton key'] as const)
              : (['master skeleton key', 'coffin piece'] as const);
          if (!chest.add(first, 1)) chest.add(second, 1);
        } else if (Math.random() < 0.1) chest.add(pickOne(CHEST_ARTIFACTS), 1);
        else if (Math.random() < 0.25) special(chest, level, facet);
      } else if (level >= 6 && roll < 0.025) chest.add(pickOne(CHEST_ARTIFACTS), 1);
      else if (level === 5 && roll < 0.005) chest.add(pickOne(CHEST_ARTIFACTS), 1);
      else {
        const chance = level >= 6 ? 0.2 : level >= 5 ? 0.15 : 0.1;
        if (Math.random() < chance) special(chest, level, facet);
      }
    }

    /** One of Publish 67's special finds (the eighth, a scroll of transcendence, only in Felucca's chests). */
    function special(chest: Thing, level: number, facet: number, which?: number): void {
      const kinds = facet === FELUCCA ? 8 : 7;
      switch (which ?? random(kinds)) {
        case 0:
          chest.add('creeping vine', 1);
          return;
        case 1:
          chest.add('message in a bottle', 1)?.set('facet', facet === FELUCCA ? FELUCCA : TRAMMEL);
          return;
        case 2:
          use<Alacrity>('alacrity')?.make(chest);
          return;
        case 3:
          chest.add('skeleton key', 1);
          return;
        case 4:
          for (let i = 0; i < 5; i++) chest.add('tasty treat', 1, { apart: true });
          return;
        case 5:
          make(chest, Math.min(deepest(), level + 1), facet);
          return;
        case 6:
          chest.add('recipe scroll', 1);
          return;
        default: {
          const skills = engine.skillNames();
          const scroll = chest.add('scroll of transcendence', 1, { apart: true });
          scroll?.set('skill', skills[random(skills.length)]!);
          scroll?.set('value', between(1, 5) / 10);
        }
      }
    }

    /** For a chest's arms: how many properties, and how strong; more and stronger from Samurai Empire on. */
    function chestMagic(): { properties: number; intensity: readonly [number, number] } {
      const roll = random(15);
      if (engine.era.atLeast('se')) {
        if (roll < 1) return { properties: between(3, 5), intensity: [50, 100] };
        if (roll < 3) return { properties: between(2, 5), intensity: [40, 80] };
        if (roll < 6) return { properties: between(2, 4), intensity: [30, 60] };
        if (roll < 10) return { properties: between(1, 3), intensity: [20, 40] };
        return { properties: 1, intensity: [10, 20] };
      }
      if (roll < 1) return { properties: between(2, 5), intensity: [20, 70] };
      if (roll < 3) return { properties: between(2, 4), intensity: [20, 50] };
      if (roll < 6) return { properties: between(2, 3), intensity: [20, 40] };
      if (roll < 10) return { properties: between(1, 2), intensity: [10, 30] };
      return { properties: 1, intensity: [10, 20] };
    }

    /**
     * Whether a chest's guardians live: saved, they guard it still after a restart. A chest dug before
     * creatures were saved keeps the start of the shard they were of ("guardiansRun"): they are gone.
     */
    const guardiansAlive = (chest: Thing): boolean => {
      const run = chest.data['guardiansRun'];
      return ((chest.data['guardians'] as number[] | undefined) ?? []).some(
        (serial) =>
          shard.creature(serial, undefined, typeof run === 'number' ? run : undefined)?.dead ===
          false,
      );
    };

    /** A youthful chest opens once its guardians are dead. */
    function mayOpen(chest: Thing, by: Being): boolean {
      if (by.isStaff) return true;
      if (chest.data['temporary'] === true) return false;
      if (Number(chest.data['level']) === 0) {
        if (guardiansAlive(chest)) {
          by.tellCliloc(1046448); // You must first kill the guardians before you may open this chest.
          return false;
        }
        use<Locks>('locks')?.unlock(chest);
      }
      return true;
    }

    /** A dug-up chest opened: a quest's is told its first opening. */
    function opened(chest: Thing, by: Being): void {
      const quest = questOf(chest);
      if (!quest || chest.data['questOpened'] === true) return;
      chest.set('questOpened', true);
      const map = shard.thing(Number(chest.data['questMap'] ?? 0));
      engine.attempt('treasure maps, a quest chest opened', () =>
        quest.questChestOpened?.(chest, map, by),
      );
    }

    /** The chest a thing is in, however deep. */
    const chestOf = (thing: Thing): Thing | undefined => {
      for (let inside = thing.container; inside; inside = inside.container)
        if (isTreasureChest(inside)) return inside;
      return undefined;
    };

    /** Whose the chest is: the finder's, and their party's; another's is a crime in Felucca and forbidden where Trammel's rules hold. */
    forbid('lift', (by, thing) => {
      const chest = chestOf(thing);
      if (!chest) return undefined;
      if (chest.data['temporary'] === true) return { cliloc: 500169 }; // You cannot pick that up.
      const owner = Number(chest.data['owner']);
      const partners = use<{ together(a: Being, b: number): boolean }>('parties');
      const allowed =
        by.isStaff ||
        !chest.data['owner'] ||
        owner === by.serial ||
        partners?.together(by, owner) === true;
      if (!allowed) {
        const trammel = engine.maps().find((one) => one.id === by.map)?.trammelRules === true;
        if (trammel) return { cliloc: 1010631 }; // You did not discover this chest!
        use<{ criminalAction(who: Being, announce: boolean): void }>('law')?.criminalAction(
          by,
          true,
        );
      }
      // The first time each thing is taken, one time in ten another monster comes.
      const lifted = (chest.data['lifted'] as number[] | undefined) ?? [];
      if (!lifted.includes(thing.serial)) {
        chest.set('lifted', [...lifted, thing.serial]);
        by.reveal();
        if (Math.random() < 0.1 && chest.spot && chest.map !== undefined)
          spawnNear(
            Number(chest.data['level'] ?? 1),
            { map: chest.map, x: chest.spot.x, y: chest.spot.y, z: chest.spot.z ?? 0 },
            false,
            by,
          );
      }
      return undefined;
    });

    // A failed pick may break something inside: one time in four, before Endless Journey
    // ("Failing to unlock a chest no longer destroys items"). Magic Unlock opens one only to the second level.
    // Asked once every system has started: the locks start after this.
    after(0, () =>
      use<Locks>('locks')?.watch({
        refuse(chest, _by, act) {
          if (act !== 'unlock' || !isTreasureChest(chest) || chest.data['ej'] === true)
            return undefined;
          return Number(chest.data['level'] ?? 1) > 2 ? 503099 : undefined; // My spell does not seem to have an effect on that lock.
        },
        failed(chest, by) {
          if (!isTreasureChest(chest) || forgotten()) return;
          const inside = chest.contents().filter((thing) => !thing.isContainer);
          if (inside.length === 0 || Math.random() >= 0.25) return;
          pickOne(inside).remove();
          by.sound(0x1de);
          by.tell('The sound of gas escaping is heard from the chest.');
        },
      }),
    );

    // A creature that would guard treasure carries a map of it, now and then.
    onDeath((victim, killer) => {
      if (victim.isPlayer || victim.summoned || victim.masterSerial !== undefined) return;
      let level = victim.natural?.treasureLevel;
      if (level === undefined || level < 0 || Math.random() >= LOOT_CHANCE) return;
      const by =
        killer && !killer.isPlayer && killer.masterSerial !== undefined
          ? shard.being(killer.masterSerial)
          : killer;
      if (
        level === 1 &&
        victim.map === TRAMMEL &&
        inHaven(victim.x, victim.y) &&
        by?.isPlayer &&
        isYoung(by)
      )
        level = 0;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      // From Publish 67 a map is for the facet its carrier died on; before it, Felucca's or Trammel's.
      // From Publish 105 one killed in the Valley of Eodon carries a map of the Valley.
      if (body)
        make(
          body,
          Math.min(forgotten() ? 7 : 6, level),
          revamped() ? victim.map : victim.map === FELUCCA ? FELUCCA : TRAMMEL,
          { eodon: inEodon(victim) },
        );
    });

    // A chest crumbles three hours after it was dug up.
    every(60, () => {
      const now = Date.now();
      for (const key of store.keys()) {
        const until = store.get<number>(key) ?? 0;
        const chest = shard.thing(Number(key));
        if (!chest?.exists) store.delete(key);
        else if (until <= now) {
          chest.remove();
          store.delete(key);
        }
      }
    });

    /** What a treasure map's and a chest's context menus offer. */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (isTreasureMap(thing) && !completed(thing)) {
        moveIfOld(thing);
        if (decoderOf(thing) === undefined)
          return [{ cliloc: 3006147, range: 2, run: () => decode(thing, viewer) }];
        return [
          { cliloc: 3006150, range: 2, run: () => open(thing, viewer) },
          {
            cliloc: 3006148,
            range: 2,
            enabled: diggingTool(viewer) && handles(thing, viewer),
            run: () =>
              diggingTool(viewer)
                ? beginDig(thing, viewer)
                : viewer.tell('You must have a digging tool to dig for treasure.'),
          },
        ];
      }
      if (isTreasureChest(thing) && !viewer.dead) {
        const owner = Number(thing.data['owner']) === viewer.serial;
        return [
          { cliloc: 3006149, range: 3, enabled: owner, run: () => void removeAsked(thing, viewer) },
        ];
      }
      return [];
    }

    async function removeAsked(chest: Thing, by: Being): Promise<void> {
      const answer = await removeSheet().show(by);
      if (
        answer?.pressed !== true ||
        !chest.exists ||
        Number(chest.data['owner']) !== by.serial ||
        !chest.spot ||
        by.distanceTo(chest.spot) > 3
      )
        return;
      by.tellCliloc(1048124, undefined, { hue: 0x8a5 }); // The old, rusted chest crumbles when you hit it.
      chest.remove();
      store.delete(String(chest.serial));
    }

    /** For staff and the API: how treasure hunting stands in the world's era. */
    function status(): {
      revamped: boolean;
      forgotten: boolean;
      deepest: number;
      levels: string[];
      facets: { map: number; name: string; open: boolean }[];
      eodon: boolean;
      chests: number;
      disarming: { by: string; chest: number; level: number }[];
      ancientGuardians: number;
      kitPrice: number | null;
    } {
      const publish105 = forgotten() ? forgottenTreasures()?.status() : undefined;
      return {
        revamped: revamped(),
        forgotten: forgotten(),
        deepest: deepest(),
        levels: forgotten() ? LEVEL_NAMES.slice(1).map(String) : DRAWN.slice(1, deepest() + 1),
        eodon: forgotten() && facetOpen(TER_MUR),
        facets: Object.entries(FACET_NAMES)
          .map(([id, facetName]) => ({
            map: Number(id),
            name: facetName,
            open: facetOpen(Number(id)),
          }))
          .filter((one) => revamped() || one.map <= TRAMMEL),
        chests: store.keys().length,
        disarming: publish105?.disarming ?? [],
        ancientGuardians: publish105?.ancientGuardians ?? 0,
        kitPrice: publish105?.kitPrice ?? null,
      };
    }

    /** The facet a map is for in words, by the client's: "for somewhere in Eodon" and the rest. */
    function facetLine(map: Thing): number {
      if (map.data['eodon'] === true) return EODON_CLILOC;
      return FACET_CLILOC[facetOf(map)] ?? FACET_CLILOC[TRAMMEL]!;
    }

    // A world come to Endless Journey has every map in it converted.
    if (forgotten()) {
      let converted = 0;
      for (const map of engine.madeAs(['treasure map'])) if (modernise(map)) converted++;
      if (converted > 0) {
        shard.log(
          `The treasure maps became Publish 105's five levels: ${converted} converted, each with a profession drawn.`,
        );
        shard.emit('converted', { maps: converted });
      }
    }

    provide('treasure-maps', {
      make,
      decode,
      open,
      beginDig,
      fill,
      mayOpen,
      opened,
      thingMenu,
      status,
      special,
      randomSpot,
      modernise,
      refreshName: name,
      looks,
      facetLine,
      convertLevel,
      deepest,
    } satisfies TreasureMaps & Record<string, unknown>);
  },
  'Treasure maps: carried by creatures, decoded with Cartography, dug up with a shovel, their chests guarded; from Stygian Abyss on, for every facet and leading to spots chosen afresh.',
);

export { MAP as TREASURE_MAP, CHEST as TREASURE_CHEST };
