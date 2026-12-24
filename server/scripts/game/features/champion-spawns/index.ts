import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { CHAMPION_LOOT } from './_artifacts.ts';
import type { Virtues } from '../../social/virtues.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import { declareJob, scheduleOf } from '../../schedule/_api.ts';

/**
 * Champion spawns, from Lord Blackthorn's Revenge on: Publish 16 (July
 * 2002, in that expansion's year) brought the champions of evil and their
 * scrolls of power, so by the era rule they are its; before it there are
 * none, nor the Harrower (harrower.ts), nor their things (items.ts).
 *
 * A champion spawn is an altar on a platform. While it runs, creatures of
 * its kind come about it, four ranks of them, nearer the altar the higher
 * the rank. Each kill of the rank now spawning counts: at nine tenths of
 * the kills a level needs (256 at the first five levels, then 128, 64 and
 * 32) a red skull is lit and the count starts again; between, white skulls
 * show how far it has come. Ten minutes without a level lost takes a white
 * skull's worth, or a red one where there was none. At sixteen red skulls
 * the champion itself comes: Semidar of the Abyss, Mephitis of the
 * arachnids, Rikktor of the cold blooded, Lord Oaks of the forest, Barracoon
 * of the vermin, or Neira of the unholy; and from Stygian Abyss, in Bedlam
 * on Malas, Ilhenir of the corrupt (plague spawn and boglings, plague beasts
 * and bog things, plague beast lords and interred grizzles, fetid essences and
 * pestilent bandages), and on Felucca, in the Abyss's lairs beyond its
 * dungeons, the Abyssal Infernal of terror (horde minions and chaos daemons,
 * stone harpies and arcane daemons, pit fiends and molochs, arch daemons and
 * Abyssal abominations) and the Primeval Lich of the infused (gore fiends and
 * vampire bats, flesh golems and dark wisps, undead gargoyles and wights,
 * skeletal drakes and dream wraiths): Publish 60, the expansion's own,
 * brought both. What the two do is in game/creatures/_sa-champions.ts. From Time of
 * Legends (Publish 90), in the Valley of Eodon on Ter Mur and in its copy on
 * Felucca reached from Destard's Ancient Wyrm lair, the Dragon Turtle of the
 * valley (myrmidex drones and larvae, silverback gorillas and wild tigers,
 * greater phoenixes and infernos, then the spawn's own weaker dimetrosaurs
 * and allosaurs): it has no skull, and its egg goes every time to one who
 * fought it ("The Dragon Turtle egg will drop via the Dragon Turtle Champ
 * spawn"), from which its hatchling hatches (game/features/battle-chickens/index.ts).
 *
 * The champion dead, on Felucca: six scrolls of power (110, 115 or 120 in a
 * skill) dealt among those who fought it near it, and its skull to one of
 * them (from Stygian Abyss their scrolls may be of Throwing or Mysticism
 * too). The dead who fought are dealt scrolls too, as the living are; before
 * Samurai Empire theirs go into their pack, and from it on theirs, and any won by a dead
 * protector through Justice, go into their corpse (into their pack if it is
 * gone). A protector shares in them only within 100 tiles of the champion. The skull
 * and the artifacts below still go to the living; anywhere, a shower of gold about it, and now and then an artifact
 * to one who fought it: its own (one time in twenty), one it shares with
 * other champions (one in ten), or something to decorate a house (about one
 * in seven), from _artifacts.ts (Stygian Abyss's two choose their
 * own among several). The six skulls call up the
 * Harrower in the star room (harrower.ts). A black moongate opens at the
 * altar to the star room for two minutes (from Mondain's Legacy on, only
 * where the altar is on Felucca), and ten minutes later the spawn
 * may start again. Of a group of spawns (the dungeons of Felucca, its lost
 * lands) only one, chosen each day, starts again; Ilshenar's always do.
 * The day turns at midnight by the shard's clock (game/schedule: UTC's,
 * unless staff have set another time zone).
 * From High Seas on, a ghost in a running spawn whose body is gone is sent
 * to the nearest shrine of its lands, every five to eight minutes; on
 * Felucca, too, whoever comes back into the game inside a spawn's reach is
 * sent to the nearest shrine, and a ghost whose body is gone cannot walk in.
 * From High Seas on, too, the body of a spawn's creature lies only a minute
 * (the champion's the usual time), wherever the spawn is.
 * Nobody recalls, gates or journeys by Sacred Journey out of a spawn or into
 * it, nor marks a rune in it.
 *
 * From Mondain's Legacy (Publish 57, December 2008), a spawn's creatures
 * reward those who kill them as it is levelled: on Felucca one kill in a
 * thousand by a player (or a player's pet) gives a scroll, as often a
 * scroll of transcendence of 0.6 to 1.0 points in any skill of the era as a
 * wondrous scroll of power (105) of a skill the champions' scrolls are of;
 * on Ilshenar, Tokuno and Malas fifteen in ten thousand a scroll of
 * transcendence of 0.1 to 0.5. Felucca's are shared by Justice as the
 * champions' scrolls are, and the dead get theirs in their corpse.
 *
 * From Endless Journey (Publish 101), while the Treasures of Khaldun run
 * (game/features/treasures-of-khaldun/index.ts raises and takes it away), Khal Ankur's spawn deep
 * in Khaldun on Felucca and on Trammel: skelemental knights and Blood,
 * skelemental mages and viscera, cultist ambushers and shadow fiends, then
 * his cultist warriors; no skull. On Felucca four of his six scrolls of power
 * are 120s, and every scroll of the spawn (his and its levelling's) is shard
 * bound, which no power scroll book takes.
 *
 * From Time of Legends (Publish 90) every champion, wherever it is, deals
 * six mastery primers among those who fought it, as the scrolls are dealt
 * (the reference's number; the notes say only that all champion spawns give them).
 *
 * From Endless Journey an Endless Journey account has no scrolls, rewards,
 * monster kill points or virtue points of a champion spawn (Publish 99;
 * game/social/endless-accounts.ts): it is dealt no scroll of power or transcendence, no
 * primer, skull or artifact, counts no kill toward a champion title and
 * earns no Valor. The gold on the ground is anyone's.
 *
 * Nobody may recall, gate or mark within a spawn's reach, nor build there,
 * and the young are not spared there. A champion that strays more than 250
 * tiles is brought back.
 *
 * Staff raise the spawns with [champions. What each spawn has come to is
 * kept in the system's store. Offered as "champion-spawns".
 */

interface ChampionType {
  name: string;
  /** The expansion it came with, where later than the first. */
  since?: 'sa' | 'tol' | 'ej';
  /** Its champion's own thing, given every time to one who fought it: the Dragon Turtle's egg. */
  own?: { kind: string; cliloc?: number };
  levels: readonly (readonly string[])[];
  champion: string;
  skull?: { name: string; hue: number };
}

const TYPES: Readonly<Record<string, ChampionType>> = {
  abyss: {
    name: 'Abyss',
    levels: [
      ['greater mongbat', 'imp'],
      ['gargoyle', 'harpy'],
      ['fire gargoyle', 'stone gargoyle'],
      ['daemon', 'succubus'],
    ],
    champion: 'semidar',
    skull: { name: 'Pain', hue: 0x035 },
  },
  arachnid: {
    name: 'Arachnid',
    levels: [
      ['scorpion', 'giant spider'],
      ['terathan drone', 'terathan warrior'],
      ['dread spider', 'terathan matriarch'],
      ['poison elemental', 'terathan avenger'],
    ],
    champion: 'mephitis',
    skull: { name: 'Venom', hue: 0x172 },
  },
  coldblood: {
    name: 'Cold Blood',
    levels: [
      ['lizardman', 'snake'],
      ['lava lizard', 'ophidian warrior'],
      ['drake', 'ophidian archmage'],
      ['dragon', 'ophidian knight'],
    ],
    champion: 'rikktor',
    skull: { name: 'Power', hue: 0x159 },
  },
  forestlord: {
    name: 'Forest Lord',
    levels: [
      ['pixie', 'shadow wisp'],
      ['kirin', 'wisp'],
      ['centaur', 'unicorn'],
      ['ethereal warrior', 'serpentine dragon'],
    ],
    champion: 'lord oaks',
    skull: { name: 'Enlightenment', hue: 0 },
  },
  verminhorde: {
    name: 'Vermin Horde',
    levels: [
      ['giant rat', 'slime'],
      ['dire wolf', 'ratman'],
      ['hell hound', 'ratman mage'],
      ['ratman archer', 'silver serpent'],
    ],
    champion: 'barracoon',
    skull: { name: 'Greed', hue: 0x1ee },
  },
  // Stygian Abyss's, in Bedlam: the plague's creatures and the bog's, and Ilhenir.
  corrupt: {
    name: 'Corrupt',
    levels: [
      ['plague spawn', 'bogling'],
      ['plague beast', 'bog thing'],
      ['plague beast lord', 'interred grizzle'],
      ['fetid essence', 'pestilent bandage'],
    ],
    champion: 'ilhenir',
    skull: { name: 'Pain', hue: 0x035 },
    since: 'sa',
  },
  // Stygian Abyss's, in the Abyssal Lair of Felucca: the Abyssal Infernal. No skull.
  terror: {
    name: 'Terror',
    levels: [
      ['horde minion', 'chaos daemon'],
      ['stone harpy', 'arcane daemon'],
      ['pit fiend', 'moloch'],
      ['arch daemon', 'abyssal abomination'],
    ],
    champion: 'abyssal infernal',
    since: 'sa',
  },
  // Stygian Abyss's, in the Lands of the Lich on Felucca: the Primeval Lich. No skull.
  infuse: {
    name: 'Infuse',
    levels: [
      ['gore fiend', 'vampire bat'],
      ['flesh golem', 'dark wisp'],
      ['undead gargoyle', 'wight'],
      ['skeletal drake', 'dream wraith'],
    ],
    champion: 'primeval lich',
    since: 'sa',
  },
  // Time of Legends' (Publish 90), in the Valley of Eodon on Ter Mur and its copy on Felucca: the Dragon Turtle.
  // The allosaurs and dimetrosaurs are the spawn's own weaker ones. No skull; its egg, every time.
  valley: {
    name: 'Valley',
    levels: [
      ['myrmidex drone', 'myrmidex larvae'],
      ['silverback gorilla', 'wild tiger'],
      ['greater phoenix', 'infernus'],
      ['champion dimetrosaur', 'champion allosaurus'],
    ],
    champion: 'dragon turtle',
    own: { kind: 'dragon turtle egg' },
    since: 'tol',
  },
  // Endless Journey's (Publish 101), deep in Khaldun on Felucca and Trammel, while the Treasures of Khaldun run
  // (game/features/treasures-of-khaldun/index.ts raises it): Khal Ankur. Its last rank is his cultist warriors. No skull.
  khaldun: {
    name: 'Khaldun',
    levels: [
      ['skelemental knight', 'khaldun blood'],
      ['skelemental mage', 'viscera'],
      ['cultist ambusher', 'shadow fiend'],
      ['khal ankur warrior'],
    ],
    champion: 'khal ankur',
    since: 'ej',
  },
  unholyterror: {
    name: 'Unholy Terror',
    levels: [
      ['ghoul', 'shade', 'spectre', 'wraith'],
      ['bone magi', 'mummy', 'skeletal mage'],
      ['bone knight', 'lich', 'skeletal knight'],
      ['lich lord', 'rotting corpse'],
    ],
    champion: 'neira',
    skull: { name: 'Death', hue: 0x025 },
  },
};
const RANDOM_TYPES = ['abyss', 'arachnid', 'coldblood', 'verminhorde', 'unholyterror'];

interface SpawnSite {
  id: string;
  map: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  type: string | 'random';
  spawnMod?: number;
  group?: string;
  since?: 'aos' | 'sa' | 'tol' | 'ej';
  /** Raised only while a seasonal event says (`raiseEvent`), by its system's name; never by [champions. */
  event?: string;
  /** Of the six scrolls of power on Felucca, how many are sure to be 120s (Khal Ankur's four). */
  sureLegendary?: number;
  /** Its scrolls are shard bound: no power scroll book takes them (Khal Ankur's). */
  shardBound?: boolean;
}

/** The champion spawns' sites, as far as these eras go. */
const SITES: readonly SpawnSite[] = [
  {
    id: 'deceit',
    map: 0,
    x: 5178,
    y: 708,
    z: 20,
    radius: 60,
    type: 'unholyterror',
    group: 'dungeons',
  },
  {
    id: 'despise',
    map: 0,
    x: 5557,
    y: 824,
    z: 65,
    radius: 65,
    type: 'verminhorde',
    group: 'dungeons',
  },
  {
    id: 'destard',
    map: 0,
    x: 5259,
    y: 837,
    z: 61,
    radius: 75,
    type: 'coldblood',
    group: 'dungeons',
  },
  { id: 'fire', map: 0, x: 5814, y: 1350, z: 2, radius: 50, type: 'abyss', group: 'dungeons' },
  {
    id: 'terathan keep',
    map: 0,
    x: 5190,
    y: 1605,
    z: 20,
    radius: 50,
    type: 'arachnid',
    group: 'dungeons',
  },
  {
    id: 'desert',
    map: 0,
    x: 5636,
    y: 2916,
    z: 37,
    radius: 30,
    type: 'random',
    group: 'lost lands',
  },
  {
    id: 'tortoise',
    map: 0,
    x: 5724,
    y: 3991,
    z: 42,
    radius: 20,
    type: 'random',
    spawnMod: 0.5,
    group: 'lost lands',
  },
  {
    id: 'ice west',
    map: 0,
    x: 5511,
    y: 2360,
    z: 40,
    radius: 35,
    type: 'random',
    group: 'lost lands',
  },
  {
    id: 'oasis',
    map: 0,
    x: 5549,
    y: 2640,
    z: 15,
    radius: 25,
    type: 'random',
    spawnMod: 0.75,
    group: 'lost lands',
  },
  { id: 'terra', map: 0, x: 6035, y: 2944, z: 52, radius: 35, type: 'random', group: 'lost lands' },
  {
    id: 'lord oaks',
    map: 0,
    x: 5559,
    y: 3757,
    z: 21,
    radius: 18,
    type: 'forestlord',
    spawnMod: 0.5,
    group: 'lost lands',
  },
  {
    id: 'marble',
    map: 0,
    x: 5267,
    y: 3171,
    z: 104,
    radius: 18,
    type: 'random',
    spawnMod: 0.5,
    group: 'lost lands',
  },
  {
    id: "hopper's bog",
    map: 0,
    x: 5954,
    y: 3475,
    z: 25,
    radius: 50,
    type: 'random',
    group: 'lost lands',
  },
  {
    id: 'khaldun',
    map: 0,
    x: 5982,
    y: 3882,
    z: 20,
    radius: 35,
    type: 'random',
    group: 'lost lands',
  },
  {
    id: 'ice east',
    map: 0,
    x: 6038,
    y: 2400,
    z: 46,
    radius: 20,
    type: 'random',
    spawnMod: 0.5,
    group: 'lost lands',
  },
  {
    id: 'damwin thicket',
    map: 0,
    x: 5281,
    y: 3368,
    z: 51,
    radius: 25,
    type: 'random',
    spawnMod: 0.75,
    group: 'lost lands',
  },
  {
    id: 'city of death',
    map: 0,
    x: 5207,
    y: 3637,
    z: 20,
    radius: 50,
    type: 'random',
    group: 'lost lands',
  },
  { id: 'valor', map: 2, x: 382, y: 328, z: -30, radius: 100, type: 'random', since: 'aos' },
  { id: 'humility', map: 2, x: 462, y: 926, z: -67, radius: 100, type: 'random', since: 'aos' },
  {
    id: 'spirituality',
    map: 2,
    x: 1645,
    y: 1107,
    z: 8,
    radius: 50,
    type: 'forestlord',
    since: 'aos',
  },
  // Bedlam, on Malas, from Stygian Abyss: Ilhenir's.
  {
    id: 'bedlam',
    map: 3,
    x: 174,
    y: 1629,
    z: 8,
    radius: 25,
    type: 'corrupt',
    spawnMod: 0.5,
    since: 'sa',
  },
  // The Abyss's two lairs on Felucca, from Stygian Abyss, among Felucca's dungeons.
  {
    id: 'abyss',
    map: 0,
    x: 6995,
    y: 733,
    z: 76,
    radius: 70,
    type: 'terror',
    group: 'dungeons',
    since: 'sa',
  },
  {
    id: 'lich',
    map: 0,
    x: 7000,
    y: 1004,
    z: 5,
    radius: 90,
    type: 'infuse',
    group: 'dungeons',
    since: 'sa',
  },
  // The Dragon Turtle's, from Time of Legends: in the Valley of Eodon on Ter Mur, and "A copy of this
  // Champ Spawn is available in Felucca, accessible from the Ancient Wyrm lair in Destard" (its
  // teleporters are the era's decoration), of half the creatures out at once.
  { id: 'valley', map: 5, x: 451, y: 1696, z: 65, radius: 35, type: 'valley', since: 'tol' },
  {
    id: 'valley felucca',
    map: 0,
    x: 7042,
    y: 1889,
    z: 60,
    radius: 35,
    type: 'valley',
    spawnMod: 0.5,
    since: 'tol',
  },
  // Khal Ankur's, from Endless Journey (Publish 101), deep in Khaldun: "Available in Trammel and Felucca"; on
  // Felucca "4 of the 6 powerscrolls created will be guaranteed 120 level scrolls"; and "Scrolls from the Khal
  // Ankur champ spawn will be shard bound and cannot be placed in a scroll book."
  ...[0, 1].map((map): SpawnSite => ({
    id: map === 0 ? 'khaldun felucca' : 'khaldun trammel',
    map,
    x: 5469,
    y: 1461,
    z: 20,
    radius: 35,
    type: 'khaldun',
    since: 'ej',
    event: 'treasures-of-khaldun',
    sureLegendary: 4,
    shardBound: true,
  })),
];

/** Red skulls by rank, and the kills a level of each needs. */
const rankOf = (level: number): number => (level <= 4 ? 0 : level <= 9 ? 1 : level <= 12 ? 2 : 3);
const KILLS = [256, 128, 64, 32];
const RADIUS_BY_RANK = [1, 0.75, 0.5, 0.25];
const RED_OFFSETS: readonly [number, number][] = [
  [-2, -2],
  [-1, -2],
  [0, -2],
  [1, -2],
  [2, -2],
  [2, -1],
  [2, 0],
  [2, 1],
  [2, 2],
  [1, 2],
  [0, 2],
  [-1, 2],
  [-2, 2],
  [-2, 1],
  [-2, 0],
  [-2, -1],
];
const WHITE_OFFSETS: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const SKULL = 0x1854;
const SCROLL_SKILLS = [
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Wrestling',
  'Parrying',
  'Tactics',
  'Anatomy',
  'Healing',
  'Magery',
  'Meditation',
  'Evaluating Intelligence',
  'Resisting Spells',
  'Animal Taming',
  'Animal Lore',
  'Veterinary',
  'Musicianship',
  'Provocation',
  'Discordance',
  'Peacemaking',
];
const AOS_SCROLL_SKILLS = [
  'Chivalry',
  'Focus',
  'Necromancy',
  'Stealing',
  'Stealth',
  'Spirit Speak',
];
/** Samurai Empire's skills, which power scrolls raise from that expansion on. */
const SE_SCROLL_SKILLS = ['Ninjitsu', 'Bushido'];
/** Mondain's Legacy's skill, which power scrolls raise from that expansion on. */
const ML_SCROLL_SKILLS = ['Spellweaving'];
/**
 * Stygian Abyss's skills, which power scrolls raise from that expansion on:
 * Throwing and Mysticism. Imbuing's scroll works as any other, but, a trade
 * as Blacksmithy and Tailoring are, it is not among those a champion or its
 * spawn deals (their scrolls are of the skills that are no trade).
 */
const SA_SCROLL_SKILLS = ['Throwing', 'Mysticism'];
/** Skills of a later expansion than the world's: not on a scroll of transcendence before it. */
const SKILL_SINCE: Readonly<Record<string, 'ml' | 'sa'>> = {
  Spellweaving: 'ml',
  Mysticism: 'sa',
  Imbuing: 'sa',
  Throwing: 'sa',
};
/** What a power scroll of so many points is called: "a wondrous scroll of fencing (105 Skill)". */
export const powerScrollName = (skill: string, value: number): string =>
  `a ${value === 120 ? 'legendary' : value === 115 ? 'mythical' : value === 110 ? 'exalted' : 'wondrous'} scroll of ${skill.toLowerCase()} (${value} Skill)`;
const FELUCCA = 0;
const STAR_ROOM = { map: FELUCCA, x: 5143, y: 1774, z: 0 };

interface SpawnState {
  active: boolean;
  type: string;
  level: number;
  /** The red skulls it started with this run: ten minutes without progress takes none of these away. */
  startLevel?: number;
  kills: number;
  whites: number;
  expires: number;
  out: number[];
  champion?: number;
  restartAt?: number;
  /** Whether it starts again of itself once its champion is dead: the one of its group chosen today, or one in no group. */
  restarts: boolean;
  /** Whether someone has challenged it by Valor since it started: once a run. */
  advanced?: boolean;
  /** The items of its skulls, altar, platform and idol. */
  red: number[];
  white: number[];
  fixtures: number[];
}

/** The shrines a ghost with no body is sent to from a running spawn, by map: Britannia's eight and the Chaos shrine, Ilshenar's, Malas's, Tokuno's. */
const BRITANNIA_SHRINES: readonly (readonly [number, number, number])[] = [
  [1470, 843, 0],
  [1857, 865, -1],
  [4220, 563, 36],
  [1732, 3528, 0],
  [1300, 644, 8],
  [3355, 302, 9],
  [1606, 2490, 5],
  [2500, 3931, 3],
  [4264, 3707, 0],
];
const SHRINES: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
  0: BRITANNIA_SHRINES,
  1: BRITANNIA_SHRINES,
  2: [
    [1222, 474, -17],
    [718, 1360, -60],
    [297, 1014, -19],
    [986, 1006, -36],
    [1180, 1288, -30],
    [1538, 1341, -3],
    [528, 223, -38],
  ],
  3: [[976, 517, -30]],
  4: [
    [710, 1162, 25],
    [1034, 515, 18],
    [295, 712, 55],
  ],
};

const random = (n: number): number => Math.floor(Math.random() * n);
/** A body's look, and how long that of a spawn's creature lies before it goes. */
const SPAWN_CARCASS_SECONDS = 60;
const keyOf = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');

export interface ChampionTypeInfo {
  key: string;
  name: string;
  champion: string;
  since: string | null;
  levels: string[][];
  skull: string | null;
  artifacts: { unique: string[]; shared: string[]; decorative: string[] };
}

export interface ChampionSpawns {
  /** Raises the spawns for the maps and era the world has: how many were raised. */
  generate(): number;
  remove(): number;
  /** Whether a spot is within a spawn's reach, where nobody may recall, gate or mark. */
  within(spot: Spot): boolean;
  /**
   * Where magic may not carry anyone (game/magic/magic.ts asks): out of a spawn's reach or into
   * it by recall or gate, nor a rune marked in it; teleporting is free.
   */
  travelForbidden(how: string, spot: Spot): string | undefined;
  status(): { id: string; type: string; active: boolean; level: number; kills: number }[];
  /** The kinds of spawn the world's era has: each one's champion, the era it came with, its creatures by rank, its skull and its artifacts. */
  types(): ChampionTypeInfo[];
  /** The skills a champion's scrolls of power (and a levelled spawn's wondrous ones) are of in the world's era. */
  scrollSkills(): string[];
  /** How far along the running spawn whose reach a spot is in has come (its level), if it is in one: the darker it grows there (game/world/light-cycle.ts). */
  levelAt(spot: Spot): number | undefined;
  /** Raises a seasonal event's spawn (Khal Ankur's) by its id, and starts it, where its map is open and its era has come: true if it was raised now. */
  raiseEvent(id: string): boolean;
  /** Takes a seasonal event's spawn away, its creatures and champion with it: true if it stood. */
  lowerEvent(id: string): boolean;
  /** The spawns raised only by a seasonal event: each one's id, the system it is of, and its place. */
  eventSites(): { id: string; event: string; map: number; x: number; y: number; z: number }[];
}

export default system(
  'champion-spawns',
  ({ engine, shard, store, provide, use, command, every, onDeath, onLogin, forbid }) => {
    const stateOf = (id: string): SpawnState | undefined => store.get<SpawnState>(`spawn:${id}`);
    const save = (id: string, state: SpawnState): void => store.set(`spawn:${id}`, state);
    const open = (site: SpawnSite): boolean =>
      engine.maps().some((map) => map.id === site.map && map.open) &&
      (!site.since || engine.era.atLeast(site.since));
    const raised = (): SpawnSite[] => SITES.filter((site) => stateOf(site.id) !== undefined);
    // What is kept of a spawn outlasts a restart, so its times are the wall clock's, in seconds.
    const now = (): number => Date.now() / 1000;
    /** A time kept by a clock that began again at each restart (far below any of the wall clock's): no time at all. */
    const kept = (time: number | undefined): number | undefined =>
      time !== undefined && time > 1_000_000_000 ? time : undefined;
    /** Those who fought something: whoever earned a right to it by the harm they did, whichever of the two struck first. */
    const foughtBy = (victim: Being, killer: Being | undefined): Set<number> => {
      const fought = new Set<number>(
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [],
      );
      const last = killer?.master ?? killer;
      if (last?.isPlayer) fought.add(last.serial);
      return fought;
    };
    /** One of a spawn's own creatures by a kept serial, only if it is still one of the spawn's (each carries its mark). */
    const spawned = (site: SpawnSite, serial: number): Being | undefined => {
      const one = shard.being(serial);
      return one && !one.isPlayer && one.data['championSpawn'] === site.id ? one : undefined;
    };
    /** A spawn's champion by its kept serial, likewise. */
    const championOf = (site: SpawnSite, serial: number | undefined): Being | undefined => {
      const one = serial !== undefined ? shard.being(serial) : undefined;
      return one && !one.isPlayer && one.data['championOf'] === site.id ? one : undefined;
    };
    const pickType = (site: SpawnSite): string =>
      site.type === 'random' ? RANDOM_TYPES[random(RANDOM_TYPES.length)]! : site.type;

    function placeFixture(
      graphic: number,
      site: SpawnSite,
      dx: number,
      dy: number,
      dz: number,
      hue = 0,
    ): number {
      const thing = shard.create(graphic, {
        map: site.map,
        x: site.x + dx,
        y: site.y + dy,
        z: site.z + dz,
      });
      if (!thing) return 0;
      thing.place({ map: site.map, x: site.x + dx, y: site.y + dy, z: site.z + dz });
      thing.setFixed(true);
      if (hue) thing.setHue(hue);
      return thing.serial;
    }

    /** The platform, the pentagram altar and the idol. */
    function build(site: SpawnSite): number[] {
      const made: number[] = [];
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++) made.push(placeFixture(0x3ee, site, dx, dy, -20, 0x452));
      const altar = [0x0fe6, 0x0fe7, 0x0fe8, 0x0fe9, 0x0fea, 0x0feb, 0x0fec, 0x0fed, 0x0fee];
      altar.forEach((graphic, i) =>
        made.push(placeFixture(graphic, site, (i % 3) - 1, Math.floor(i / 3) - 1, -15, 0x455)),
      );
      made.push(placeFixture(0x1f18, site, 0, 3, -15));
      return made.filter(Boolean);
    }

    function generate(): number {
      let made = 0;
      for (const site of SITES) {
        // A seasonal event's spawn is its event's to raise (raiseEvent).
        if (stateOf(site.id) || !open(site) || site.event !== undefined) continue;
        raiseSite(site);
        made++;
      }
      chooseToday(true);
      // The star room's platform, where their skulls call up the Harrower (harrower.ts).
      use<{ generate(): number }>('harrower')?.generate();
      engine.announce('world.spawns', { champions: made });
      return made;
    }

    /** Raises one spawn: its fixtures, at rest until it starts. */
    function raiseSite(site: SpawnSite): void {
      const state: SpawnState = {
        active: false,
        type: pickType(site),
        level: 0,
        kills: 0,
        whites: 0,
        expires: 0,
        out: [],
        restarts: site.group === undefined,
        red: [],
        white: [],
        fixtures: build(site),
      };
      save(site.id, state);
    }

    /** Takes one spawn away: its creatures, its champion and its fixtures. True if it stood. */
    function lowerSite(site: SpawnSite): boolean {
      const state = stateOf(site.id);
      if (!state) return false;
      const champion = championOf(site, state.champion);
      if (champion && !champion.dead) engine.remove(champion);
      stop(site, state);
      for (const serial of [...state.fixtures, ...state.red, ...state.white])
        shard.thing(serial)?.remove();
      store.delete(`spawn:${site.id}`);
      return true;
    }

    /** A seasonal event's spawn, raised and started at once: it is of no group, and starts again of itself. */
    function raiseEvent(id: string): boolean {
      const site = SITES.find((one) => one.id === id && one.event !== undefined);
      if (!site || stateOf(site.id) || !open(site)) return false;
      raiseSite(site);
      start(site);
      return true;
    }
    function lowerEvent(id: string): boolean {
      const site = SITES.find((one) => one.id === id && one.event !== undefined);
      return site ? lowerSite(site) : false;
    }

    function remove(): number {
      let taken = 0;
      for (const site of SITES) if (lowerSite(site)) taken++;
      store.delete('chosen');
      use<{ remove(): number }>('harrower')?.remove();
      return taken;
    }

    /**
     * Which day it is, by the shard's clock: days counted from 1970, turning
     * at the shard's midnight. Without the calendar, UTC's: the same number
     * the calendar gives in UTC, so a choice kept holds either way.
     */
    const today = (): number =>
      scheduleOf(engine)?.period('day') ?? Math.floor(Date.now() / 86_400_000);

    /** Each day, one of each group is chosen to start again of itself; the rest run on but do not restart. */
    function chooseToday(force = false): void {
      const chosen = store.get<{ day: number; ids: string[] }>('chosen');
      const day = today();
      if (!force && chosen?.day === day) return;
      const groups = new Map<string, SpawnSite[]>();
      for (const site of raised())
        if (site.group) groups.set(site.group, [...(groups.get(site.group) ?? []), site]);
      const ids: string[] = [];
      for (const sites of groups.values()) ids.push(sites[random(sites.length)]!.id);
      store.set('chosen', { day, ids });
      for (const site of raised()) {
        const state = stateOf(site.id)!;
        const restarts = !site.group || ids.includes(site.id);
        if (state.restarts !== restarts) save(site.id, { ...state, restarts });
        // A chosen spawn not yet running starts now.
        if (
          restarts &&
          !state.active &&
          state.restartAt === undefined &&
          state.champion === undefined
        )
          start(site);
      }
    }

    // The day's choice is made as the shard's day turns; if the server was down over midnight, once as it
    // comes back. Staff doing it now on the panel choose afresh. The check each second below makes it too,
    // where this could not: without the calendar, or with a day turned before the job was first named.
    declareJob({
      name: 'champion spawns daily choice',
      title: 'One spawn of each group chosen to start again of itself',
      rule: { every: 'day' },
      catchUp: 'once',
      // The day last chosen for, as kept: a day turned before the job was first named is chosen for at once.
      since: () => {
        const day = store.get<{ day: number }>('chosen')?.day;
        return day === undefined ? undefined : day * 86400;
      },
      run: ({ byStaff }) => chooseToday(byStaff),
      file: import.meta.url,
    });

    function start(site: SpawnSite): void {
      const state = stateOf(site.id);
      if (!state) return;
      // Where it starts: one in ten at four red skulls, and so down to none.
      const roll = Math.random();
      const level = roll < 0.1 ? 4 : roll < 0.25 ? 3 : roll < 0.5 ? 2 : roll < 0.75 ? 1 : 0;
      const next: SpawnState = {
        ...state,
        active: true,
        type: site.type === 'random' ? pickType(site) : state.type,
        level: 0,
        ...(level > 0 ? { startLevel: level } : {}),
        kills: 0,
        whites: 0,
        expires: now() + 600,
        restartAt: undefined,
        out: [],
      };
      if (level === 0) delete next.startLevel;
      delete next.champion;
      delete next.restartAt;
      delete next.advanced;
      save(site.id, next);
      for (const serial of state.fixtures) {
        const thing = shard.thing(serial);
        if (thing && thing.hue === 0x455) thing.setHue(0);
      }
      for (let i = 0; i < level; i++) addRed(site);
    }

    function stop(site: SpawnSite, state: SpawnState): void {
      for (const serial of state.out) {
        const one = spawned(site, serial);
        if (one) engine.remove(one);
      }
      for (const serial of [...state.red, ...state.white]) shard.thing(serial)?.remove();
      save(site.id, { ...state, active: false, out: [], red: [], white: [] });
    }

    function addRed(site: SpawnSite): void {
      const state = stateOf(site.id);
      if (!state || state.level >= 16) return;
      const [dx, dy] = RED_OFFSETS[state.level]!;
      const skull = placeFixture(SKULL, site, dx, dy, -15, 0x26);
      engine.soundAt(site, 0x29);
      for (const serial of state.white) shard.thing(serial)?.remove();
      save(site.id, {
        ...state,
        level: state.level + 1,
        kills: 0,
        whites: 0,
        white: [],
        red: [...state.red, skull],
        expires: now() + 600,
      });
    }

    function removeRed(site: SpawnSite, state: SpawnState): SpawnState {
      const last = state.red.at(-1);
      if (last) shard.thing(last)?.remove();
      return { ...state, level: Math.max(0, state.level - 1), red: state.red.slice(0, -1) };
    }

    function setWhites(site: SpawnSite, state: SpawnState, whites: number): SpawnState {
      const white = [...state.white];
      while (white.length < whites) {
        const [dx, dy] = WHITE_OFFSETS[white.length]!;
        white.push(placeFixture(SKULL, site, dx, dy, -15));
        engine.soundAt(site, 0x29);
      }
      while (white.length > whites) shard.thing(white.pop()!)?.remove();
      return { ...state, whites, white };
    }

    /** Fills the spawn with its rank's creatures, nearer the altar the higher the rank. */
    function fill(site: SpawnSite, state: SpawnState): SpawnState {
      const rank = rankOf(state.level);
      const needed = KILLS[rank]!;
      const alive = state.out.filter((serial) => {
        const one = spawned(site, serial);
        return one !== undefined && !one.dead;
      });
      // Only those of the rank now spawning count toward how many may be out: a lower rank's linger beside them.
      const ofRank = alive.filter(
        (serial) => shard.being(serial)?.data['championRank'] === rank,
      ).length;
      let want = Math.max(3, Math.trunc(needed * 0.5 * (site.spawnMod ?? 1)));
      if (state.level >= 16) want = Math.min(want, needed - state.kills);
      const kinds = TYPES[state.type]?.levels[rank] ?? [];
      const reach = Math.max(1, Math.trunc(site.radius * RADIUS_BY_RANK[rank]!));
      const out = [...alive];
      for (let i = ofRank; i <= want && kinds.length > 0; i++) {
        let at: Required<Spot> = { map: site.map, x: site.x, y: site.y, z: site.z };
        for (let tries = 0; tries < 20; tries++) {
          const x = site.x + random(reach * 2 + 1) - reach,
            y = site.y + random(reach * 2 + 1) - reach;
          const z = engine.standableZ({ map: site.map, x, y });
          if (z !== undefined) {
            at = { map: site.map, x, y, z };
            break;
          }
        }
        const made = engine.makeCreature(keyOf(kinds[random(kinds.length)]!), at, reach);
        if (!made) break;
        made.data['championSpawn'] = site.id;
        made.data['championRank'] = rank;
        made.data['untamable'] = true;
        out.push(made.serial);
      }
      return { ...state, out };
    }

    // Every second: count, light skulls, fill.
    every(1, () => {
      for (const site of raised()) {
        let state = stateOf(site.id)!;
        if (!state.active) {
          if (
            state.restartAt !== undefined &&
            now() >= (kept(state.restartAt) ?? 0) &&
            state.restarts
          )
            start(site);
          continue;
        }
        if (state.champion !== undefined) {
          const champion = championOf(site, state.champion);
          // Gone from the world without dying (removed by staff, or from a start before creatures were kept): it is called up again.
          if (!champion) {
            const without: SpawnState = { ...state, out: [] };
            delete without.champion;
            save(site.id, without);
            summonChampion(site, without);
            continue;
          }
          // A champion that strays more than 250 tiles is brought back to its altar.
          if (
            champion &&
            !champion.dead &&
            (champion.map !== site.map || champion.distanceTo(site) > 250)
          )
            engine.teleport(champion, { map: site.map, x: site.x, y: site.y, z: site.z - 15 });
          continue;
        }
        const needed = KILLS[rankOf(state.level)]!;
        const percent = (state.kills / needed) * 100;
        if (percent >= 90) {
          if (state.level < 16) {
            addRed(site);
            state = stateOf(site.id)!;
          }
          if (state.level >= 16) {
            summonChampion(site, state);
            continue;
          }
        } else {
          const whites = Math.min(4, Math.trunc(percent / 20));
          if (whites !== state.whites) state = setWhites(site, state, whites);
        }
        // Ten minutes without a level: the count is lost, and a red skull where there was no white one,
        // but never one of those it started with.
        if (kept(state.expires) === undefined) state = { ...state, expires: now() + 600 };
        else if (now() >= state.expires) {
          state =
            state.whites === 0 && state.level > (state.startLevel ?? 0)
              ? removeRed(site, state)
              : state;
          state = setWhites(site, { ...state, kills: 0 }, 0);
          state = { ...state, expires: now() + 600 };
        }
        save(site.id, fill(site, state));
      }
      chooseToday();
    });

    // From High Seas on, every five to eight minutes a ghost in a running spawn whose body is gone is
    // sent to the nearest shrine of its lands.
    const ghostsAt = new Map<string, number>();
    every(15, () => {
      if (!engine.era.atLeast('hs')) return;
      for (const site of raised()) {
        if (!stateOf(site.id)?.active) {
          ghostsAt.delete(site.id);
          continue;
        }
        const due = ghostsAt.get(site.id);
        if (due !== undefined && engine.now() < due) continue;
        ghostsAt.set(site.id, engine.now() + (5 + random(4)) * 60);
        if (due === undefined) continue;
        const ghosts = shard
          .players()
          .filter((who) => who.dead && who.map === site.map && who.distanceTo(site) <= site.radius);
        if (ghosts.length === 0) continue;
        const bodies = new Set(
          engine.corpses().flatMap((thing) => {
            const body = engine.corpseOf(thing);
            return body ? [body.owner] : [];
          }),
        );
        for (const ghost of ghosts) if (!bodies.has(ghost.serial)) toShrine(ghost);
      }
    });

    /** Sends someone to the nearest shrine of their lands. */
    function toShrine(who: Being): void {
      const map = SHRINES[who.map] ? who.map : 1;
      const [x, y, z] = [...SHRINES[map]!].sort(
        (a, b) => Math.hypot(a[0] - who.x, a[1] - who.y) - Math.hypot(b[0] - who.x, b[1] - who.y),
      )[0]!;
      engine.teleport(who, { map, x, y, z });
    }
    /** Whether a spot is within the reach of a Felucca spawn, raised, where its own rules for ghosts and the absent hold. */
    const withinFelucca = (spot: Spot): boolean =>
      (spot.map ?? 0) === 0 &&
      raised().some(
        (site) =>
          site.map === 0 &&
          Math.abs(spot.x - site.x) <= site.radius &&
          Math.abs(spot.y - site.y) <= site.radius,
      );
    const hasBody = (who: Being): boolean =>
      engine.corpses().some((thing) => engine.corpseOf(thing)?.owner === who.serial);

    // From High Seas on, with the ghosts' sweep, on Felucca: nobody comes back into the game inside a
    // spawn's reach, where they left it, but at the nearest shrine...
    onLogin((who) => {
      if (!engine.era.atLeast('hs') || who.isStaff || !withinFelucca(who)) return;
      toShrine(who);
    });
    // ...and a ghost whose body is gone does not walk into one.
    forbid('step', (who, to) =>
      who.dead &&
      engine.era.atLeast('hs') &&
      withinFelucca(to) &&
      !withinFelucca(who) &&
      !hasBody(who)
        ? { quiet: true }
        : undefined,
    );

    function summonChampion(site: SpawnSite, state: SpawnState): void {
      const type = TYPES[state.type];
      if (!type) return;
      for (const serial of state.out) {
        const one = spawned(site, serial);
        if (one) engine.remove(one);
      }
      const champion = engine.makeCreature(
        keyOf(type.champion),
        { map: site.map, x: site.x, y: site.y, z: site.z - 15 },
        18,
      );
      if (!champion) return;
      champion.data['championOf'] = site.id;
      save(site.id, { ...state, out: [], champion: champion.serial });
    }

    /** Whether someone (or the master of a pet) is held to Endless Journey's free account's limits, which have nothing of a spawn. */
    const endless = (who: Being | undefined): boolean =>
      who !== undefined && use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    /** A kill of the rank now spawning counts toward the level, whoever made it. True if it counted. */
    function countKill(site: SpawnSite, state: SpawnState, victim: Being): boolean {
      if (victim.data['championRank'] !== rankOf(state.level) || state.level >= 16) return false;
      save(site.id, {
        ...state,
        kills: state.kills + 1,
        out: state.out.filter((serial) => serial !== victim.serial),
      });
      return true;
    }

    /** The body a spawn's creature has just left is given a minute before it goes (the engine leaves any other as it is). */
    function shortenCarcass(corpse: Thing | undefined): void {
      if (corpse?.exists) engine.setCarcassDecay(corpse, SPAWN_CARCASS_SECONDS);
    }

    // A kill of the rank now spawning counts; the champion's death is the end.
    onDeath((victim, killer, corpse) => {
      const site = SITES.find(
        (one) => one.id === victim.data['championSpawn'] || one.id === victim.data['championOf'],
      );
      const state = site ? stateOf(site.id) : undefined;
      if (!site || !state?.active) return;
      // From High Seas on, the body of a spawn's creature (not the champion's) goes in a minute, so they do not pile up.
      if (victim.data['championSpawn'] === site.id && engine.era.atLeast('hs'))
        shortenCarcass(corpse);
      // A death that is a change of form counts for nothing.
      if (victim.noKillAwards) return;
      if (victim.data['championOf'] === site.id) return championDied(site, state, victim, killer);
      // An Endless Journey account (or its pet) has nothing of a spawn: no scroll, kill points or virtue.
      if (endless(killer)) return void countKill(site, state, victim);
      // Any of its creatures, of whatever rank, may reward its killer as the spawn is levelled.
      if (state.champion === undefined) levellingReward(site, killer);
      // Each of its creatures slain counts its rank toward its killer's champion title (game/social/titles.ts).
      const slayer = killer?.master ?? killer;
      const rank = victim.data['championRank'];
      if (slayer?.isPlayer && typeof rank === 'number')
        use<{ championKill(by: Being, type: string, rank: number): void }>('titles')?.championKill(
          slayer,
          state.type,
          rank,
        );
      // Valor, to whoever killed it: forty points for each rank of what was slain (game/social/virtues.ts).
      if (slayer?.isPlayer && typeof rank === 'number')
        use<Virtues>('virtues')?.award(slayer, 'valor', (rank + 1) * 40, [1054030, 1054032]);
      countKill(site, state, victim);
    });

    /**
     * A scroll of power (or of transcendence), to someone: into their pack,
     * or from SE on, if they are dead, into their corpse while it lies there.
     */
    function giveScroll(
      to: Being,
      kind: 'power scroll' | 'scroll of transcendence' = 'power scroll',
    ): Thing | undefined {
      if (to.dead && engine.era.atLeast('se')) {
        const corpse = engine
          .corpses()
          .map((thing) => ({ thing, kept: engine.corpseOf(thing) }))
          .filter(({ kept }) => kept?.owner === to.serial && !kept.bones)
          .sort((a, b) => b.kept!.died - a.kept!.died)[0]?.thing;
        if (corpse) return corpse.add(kind, 1);
      }
      return to.give(kind, 1) ?? to.drop(kind, 1);
    }

    /** The skills a champion's scrolls of power are of, in the world's era. */
    const scrollSkills = (): string[] => [
      ...SCROLL_SKILLS,
      ...(engine.era.atLeast('aos') ? AOS_SCROLL_SKILLS : []),
      ...(engine.era.atLeast('se') ? SE_SCROLL_SKILLS : []),
      ...(engine.era.atLeast('ml') ? ML_SCROLL_SKILLS : []),
      ...(engine.era.atLeast('sa') ? SA_SCROLL_SKILLS : []),
    ];

    /** Makes a scroll what it is: its skill and points, a power scroll's name, and whether it is shard bound (Khal Ankur's spawn's). */
    function dressScroll(
      scroll: Thing | undefined,
      skill: string,
      value: number,
      site?: SpawnSite,
    ): void {
      if (!scroll) return;
      scroll.set('skill', skill);
      scroll.set('value', value);
      if (scroll.kind === 'power scroll') scroll.rename(powerScrollName(skill, value));
      if (site?.shardBound) scroll.set('shardBound', true);
    }

    /**
     * A scroll for one who killed a spawn's creature as it was levelled (from
     * Mondain's Legacy): on Felucca with Justice's share, anywhere else not.
     */
    function levelScroll(
      site: SpawnSite,
      to: Being,
      kind: 'power scroll' | 'scroll of transcendence',
      skill: string,
      value: number,
    ): void {
      dressScroll(giveScroll(to, kind), skill, value, site);
      to.tellCliloc(kind === 'power scroll' ? 1049524 : 1094936); // You have received a scroll of power! / a Scroll of Transcendence!
      engine.announce('champion.scroll', {
        spawn: site.id,
        to: engine.describe(to),
        kind,
        skill,
        value,
        levelling: true,
      });
      if (site.map !== FELUCCA) return;
      // A protector by Justice is dealt the same (game/social/virtues.ts).
      for (const protector of use<Virtues>('virtues')?.justiceBonus(to) ?? [])
        dressScroll(giveScroll(protector, kind), skill, value, site);
    }

    /** The skills a scroll of transcendence may be of: every skill of the world's era. */
    const transcendenceSkills = (): string[] =>
      engine.skillNames().filter((name) => {
        const since = SKILL_SINCE[name];
        return !since || engine.era.atLeast(since);
      });

    // From Mondain's Legacy, a spawn's creatures killed by a player may give a scroll as it is levelled.
    function levellingReward(site: SpawnSite, killer: Being | undefined): void {
      const by = killer?.master ?? killer;
      if (!by?.isPlayer || !engine.era.atLeast('ml')) return;
      const anySkill = (): string => {
        const all = transcendenceSkills();
        return all[random(all.length)]!;
      };
      if (site.map === FELUCCA) {
        if (Math.random() >= 0.001) return;
        if (Math.random() < 0.5)
          levelScroll(site, by, 'scroll of transcendence', anySkill(), (6 + random(5)) / 10);
        else {
          const skills = scrollSkills();
          levelScroll(site, by, 'power scroll', skills[random(skills.length)]!, 105);
        }
      } else if ([2, 3, 4].includes(site.map) && Math.random() < 0.0015)
        // Ilshenar, Malas and Tokuno.
        levelScroll(site, by, 'scroll of transcendence', anySkill(), (1 + random(5)) / 10);
    }

    function championDied(
      site: SpawnSite,
      state: SpawnState,
      champion: Being,
      killer: Being | undefined,
    ): void {
      const type = TYPES[state.type];
      // Those who fought it, near it, on its map.
      const fought = foughtBy(champion, killer);
      // An Endless Journey account is dealt nothing (Publish 99).
      const fighters = shard
        .players()
        .filter(
          (who) =>
            fought.has(who.serial) &&
            who.map === champion.map &&
            who.distanceTo(champion) <= 100 &&
            !endless(who),
        );
      const near = fighters.filter((who) => !who.dead);
      // The dead are dealt scrolls too, in every era (only the right to them is asked):
      // before SE into their pack, from SE into their corpse (giveScroll).
      const dealt = fighters;
      if (site.map === 0 && dealt.length > 0) {
        const shuffled = [...dealt].sort(() => Math.random() - 0.5);
        const skills = scrollSkills();
        for (let i = 0; i < 6; i++) {
          const to = shuffled[i % shuffled.length]!;
          const roll = Math.random();
          // Khal Ankur's first four on Felucca are 120s; the rest, and every other champion's, by the usual odds.
          const value =
            i < (site.sureLegendary ?? 0) ? 120 : roll < 0.05 ? 120 : roll < 0.4 ? 115 : 110;
          const skill = skills[random(skills.length)]!;
          dressScroll(giveScroll(to), skill, value, site);
          to.tellCliloc(1049524); // You have received a scroll of power!
          engine.announce('champion.scroll', {
            spawn: site.id,
            to: engine.describe(to),
            kind: 'power scroll',
            skill,
            value,
            levelling: false,
          });
          // Whoever protects them by Justice may be dealt one too (game/social/virtues.ts).
          // Only protectors within 100 tiles of the champion.
          for (const protector of use<Virtues>('virtues')?.justiceBonus(to, champion) ?? [])
            dressScroll(giveScroll(protector), skills[random(skills.length)]!, value, site);
        }
        // Eight hundred Valor to each who fought it.
        for (const who of dealt)
          use<Virtues>('virtues')?.award(who, 'valor', 800, [1054030, 1054032]);
      }
      if (site.map === 0) {
        if (type?.skull) {
          // To one of those who fought it, the fallen too, into their pack; with none, it lies where the champion fell.
          const to = dealt[random(dealt.length)];
          const skull = to
            ? (to.give('champion skull', 1) ?? to.drop('champion skull', 1))
            : shard.create('champion skull', {
                map: champion.map,
                x: champion.x,
                y: champion.y,
                z: champion.z,
              });
          skull?.rename(`a champion skull of ${type.skull.name}`);
          if (type.skull.hue) skull?.setHue(type.skull.hue);
          skull?.set('skull', type.skull.name);
        }
      }
      // From Time of Legends (Publish 90) every champion gives mastery primers: six, dealt among those who fought it as the scrolls are (game/skills/masteries.ts).
      if (engine.era.atLeast('tol') && dealt.length > 0) {
        const shuffled = [...dealt].sort(() => Math.random() - 0.5);
        for (let i = 0; i < 6; i++) {
          const to = shuffled[i % shuffled.length]!;
          const primer = use<{ givePrimer(to: Being): Thing | undefined }>('masteries')?.givePrimer(
            to,
          );
          if (primer) to.tellCliloc(1156209); // You have received a mastery primer!
        }
      }
      // A shower of gold: fifty piles about it, a quarter second apart.
      const at = { map: champion.map, x: champion.x, y: champion.y, z: champion.z };
      for (let i = 0; i < 50; i++) {
        engine.later(i * 0.25, () => {
          const x = at.x + random(13) - 6,
            y = at.y + random(13) - 6;
          const z = engine.standableZ({ map: at.map, x, y }) ?? at.z;
          shard.create('gold', { map: at.map, x, y, z }, 4000 + random(1501));
          engine.sparkle({ map: at.map, x, y, z }, [0x3709, 0x36bd, 0x36fe][random(3)]!, 0x208);
        });
      }
      // A champion's own thing, every time, to one who fought it near: the Dragon Turtle's egg.
      if (type?.own && near.length > 0) {
        const to = near[random(near.length)]!;
        const made = to.give(type.own.kind, 1) ?? to.drop(type.own.kind, 1);
        if (made) {
          to.sound(0x5b4);
          to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
          engine.announce('champion.artifact', {
            spawn: site.id,
            to: engine.describe(to),
            artifact: type.own.kind,
          });
        }
      }
      // Now and then an artifact, to one who fought it: one time in twenty its own, one in ten one it shares with others, one in seven or so something to set about a house.
      const roll = Math.random();
      const loot = CHAMPION_LOOT[type?.champion ?? ''];
      if (near.length > 0 && roll < 0.3) {
        const to = near[random(near.length)]!;
        // From each list, one at random: Stygian Abyss's champions have several of their own.
        const shared =
          roll >= 0.05 && roll < 0.15
            ? loot?.shared
            : roll >= 0.15
              ? loot?.decorative
              : loot?.unique;
        const pick = shared && shared.length > 0 ? shared[random(shared.length)] : undefined;
        if (pick) {
          const made =
            to.give(pick.kind ?? pick.graphic, 1) ?? to.drop(pick.kind ?? pick.graphic, 1);
          if (made) {
            dressArtifact(made, pick);
            to.sound(0x5b4);
            to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
          }
        }
      }
      // The black moongate to the star room, for two minutes: from Mondain's Legacy on only on Felucca.
      const gate =
        !engine.era.atLeast('ml') || site.map === FELUCCA
          ? shard.create(
              'champion moongate',
              { map: site.map, x: site.x, y: site.y, z: site.z },
              1,
              { passing: true },
            )
          : undefined;
      if (gate) {
        gate.setFixed(true);
        engine.later(120, () => gate.exists && gate.remove());
      }
      engine.soundAt(site, 0x20e);
      stop(site, state);
      for (const serial of state.fixtures) {
        const thing = shard.thing(serial);
        if (thing && thing.graphic >= 0x0fe6 && thing.graphic <= 0x0fee) thing.setHue(0x455);
      }
      const after = stateOf(site.id)!;
      const next: SpawnState = { ...after, restartAt: now() + 600 };
      delete next.champion;
      save(site.id, next);
      engine.announce('champion.defeated', {
        spawn: site.id,
        champion: type?.champion ?? '',
        by: killer ? engine.describe(killer) : null,
      });
    }

    /** Whether a spot is within a running spawn's square. */
    const within = (spot: Spot): boolean =>
      raised().some(
        (site) =>
          (spot.map ?? 0) === site.map &&
          Math.abs(spot.x - site.x) <= site.radius &&
          Math.abs(spot.y - site.y) <= site.radius,
      );

    // Within a spawn nobody recalls, gates, marks or journeys by Sacred Journey.
    forbid('cast', (caster, spell) =>
      ['recall', 'gate travel', 'mark', 'sacred journey'].includes(spell.toLowerCase()) &&
      within(caster)
        ? 'Thy spell doth not appear to work...'
        : undefined,
    );
    /** Nobody recalls or gates out of a spawn's reach or into it, nor marks a rune there; teleporting is free. */
    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!within(spot)) return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.'; // 1019004
      if (how === 'recallFrom' || how === 'gateFrom' || how === 'mark')
        return 'Thy spell doth not appear to work...'; // 501802
      return undefined;
    }

    command('champions', {
      access: 'gm',
      usage: 'champions [remove | status]',
      help: 'raises the champion spawns for the maps and era the world has; with remove takes them away; with status says how each stands',
      run(by: Being, args) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} champion spawns.`);
        if (args[0] === 'status') {
          const lines = status();
          if (!lines.length)
            return by.tell('There are no champion spawns. Say [champions to raise them.');
          for (const line of lines)
            by.tell(
              `${line.id}: ${line.type}, ${line.active ? `level ${line.level}, ${line.kills} kills` : 'resting'}`,
            );
          return;
        }
        by.tell(`Raised ${generate()} champion spawns.`);
      },
    });

    /** Valor used on a champion's idol (game/social/virtues.ts): what it costs, if the challenge is heard. */
    function challenge(by: Being, idol: Thing, valor: number, knight: boolean): number | undefined {
      const site = raised().find(
        (one) => stateOf(one.id)!.fixtures.includes(idol.serial) && idol.graphic === 0x1f18,
      );
      const state = site ? stateOf(site.id) : undefined;
      if (!site || !state) return void by.tellCliloc(1054035); // You must target a Champion Idol to challenge the Champion's spawn!
      // A spawn at rest holds no challenge: a Knight may start it though its last run was challenged.
      if (state.active && state.advanced) return void by.tellCliloc(1054038); // The Champion of this region has already been challenged!
      if (state.active) {
        if (state.champion !== undefined) return undefined;
        const [needed, consumed] = (
          [
            [2500, 2500],
            [5000, 5000],
            [10000, 7500],
            [20000, 10000],
          ] as const
        )[rankOf(state.level)]!;
        if (valor < needed) return void by.tellCliloc(1054039); // The Champion of this region ignores your challenge. You must further prove your valor.
        by.tellCliloc(1054037); // Your challenge is heard by the Champion of this region! Beware its wrath!
        save(site.id, { ...state, advanced: true, kills: 0 });
        addRed(site);
        return consumed;
      }
      if (!knight) return void by.tellCliloc(1054036); // You must be a Knight of Valor to summon the champion's spawn in this manner!
      by.tellCliloc(1054037);
      start(site);
      return 11000;
    }

    const status = (): {
      id: string;
      type: string;
      active: boolean;
      level: number;
      kills: number;
    }[] =>
      raised().map((site) => {
        const state = stateOf(site.id)!;
        return {
          id: site.id,
          type: TYPES[state.type]?.name ?? state.type,
          active: state.active,
          level: state.level,
          kills: state.kills,
        };
      });

    const levelAt = (spot: Spot): number | undefined => {
      // Asked at every player's step: where it is first, and only then whether it is raised.
      const site = SITES.find(
        (one) =>
          (spot.map ?? 0) === one.map &&
          Math.abs(spot.x - one.x) <= one.radius &&
          Math.abs(spot.y - one.y) <= one.radius &&
          stateOf(one.id) !== undefined,
      );
      const state = site && stateOf(site.id);
      return state?.active ? state.level : undefined;
    };

    /** The kinds of spawn the world's era has, with their champions, creatures and artifacts, and the skills of its scrolls. */
    const types = (): ChampionTypeInfo[] =>
      Object.entries(TYPES)
        .filter(([, type]) => !type.since || engine.era.atLeast(type.since))
        .map(([key, type]) => {
          const loot = CHAMPION_LOOT[type.champion];
          return {
            key,
            name: type.name,
            champion: type.champion,
            since: type.since ?? null,
            levels: type.levels.map((kinds) => [...kinds]),
            skull: type.skull?.name ?? null,
            artifacts: {
              unique: [
                ...(type.own ? [type.own.kind] : []),
                // The Orc Chieftain Helm is there twice, once for each of its two ways.
                ...new Set((loot?.unique ?? []).map((one) => one.key)),
              ],
              shared: (loot?.shared ?? []).map((one) => one.key),
              decorative: (loot?.decorative ?? []).map((one) => one.key),
            },
          };
        });

    provide('champion-spawns', {
      generate,
      remove,
      within,
      travelForbidden,
      status,
      types,
      scrollSkills,
      challenge,
      levelAt,
      raiseEvent,
      lowerEvent,
      eventSites: () =>
        SITES.filter((site) => site.event !== undefined).map((site) => ({
          id: site.id,
          event: site.event!,
          map: site.map,
          x: site.x,
          y: site.y,
          z: site.z,
        })),
    } satisfies ChampionSpawns & Record<string, unknown>);
  },
  {
    since: 'lbr',
    about:
      "Champion spawns, from Lord Blackthorn's Revenge on: the altars, ranks of creatures and skulls, the champions, scrolls of power and gold.",
  },
);

export { STAR_ROOM };
