/**
 * The eras of Ultima Online, as a shard chooses among them.
 *
 * A shard's era is the latest expansion it includes, and the expansions came
 * one after another, so an era includes every one before it. "Pre-AOS" is
 * the shard whose era is Lord Blackthorn's Revenge: everything up to, and not
 * including, Age of Shadows.
 *
 * What a script or a piece of content belongs to is said the same way:
 * `since` the expansion that brought it, `until` the one that replaced it
 * (not including that one). A script that says neither is for every era.
 *
 * The client is told at login which expansions' content to show: those are
 * the flags here, as ServUO's ExpansionInfo has them.
 */

import { ProtocolChange, formatVersion } from '@uojs/protocol';

export type EraKey =
  't2a' | 'uor' | 'td' | 'lbr' | 'aos' | 'se' | 'ml' | 'sa' | 'hs' | 'tol' | 'ej';

/**
 * How far the server has come with an era. A built one can be chosen; one in
 * development can be chosen with a warning, for a shard that is trying it
 * out; a planned one cannot be chosen yet.
 */
export type EraState = 'built' | 'in development' | 'planned';

export interface Era {
  readonly key: EraKey;
  readonly name: string;
  /** The year it was released. */
  readonly year: number;
  readonly state: EraState;
  /** What is said of it where it is chosen: how far it has come, in a sentence. */
  readonly about: string;
  /** What a world loses as it comes to this era, said before it moves: High Seas' end of the factions. */
  readonly ends?: string;
  /** The client its content needs, as ServUO's ExpansionInfo has it: older clients play, but do not show all of it. */
  readonly client?: string;
  /** 0xB9: the expansions' content the client should show. */
  readonly features: number;
  /** 0xA9: what the character list tells the client the server can do. */
  readonly listFlags: number;
}

const PRE_AOS =
  "The pre-AOS rules, which every era up to Lord Blackthorn's Revenge shares here; the eras differ in what the client is told to show.";
/**
 * The character list's word that the server has context menus. They came with Publish 14 (30 November 2001,
 * in Third Dawn's years): before it, in The Second Age's and Renaissance's, a client opens none, and
 * everything is done by speech, double-click or the game's windows.
 */
const CONTEXT_MENUS = 0x08;

const TOL_ABOUT =
  "The Time of Legends rules, Publish 90 (8 October 2015) to Publish 98.2 (17 October 2017): the skill masteries of sixteen skills and the bards', with their primers, passives and abilities; the Humility and Spirituality virtues; Mortal Strike's rework (Publish 94) and Publish 96's combat pass (the weapon moves at 30 and 60 Tactics, Block, Disarm, Double Shot, Moving Shot, Armor Ignore and the spell damage caps between players), the view range of up to 24 tiles, and pets doing players half the harm (Publishes 97 and 98.1); the Valley of Eodon (its moongate, places, spawns, the dinosaurs and tigers with their moves, the Dragon Turtle's champion spawn, the Valley's slayers and the Fey slayer three times as hard, Aloron's and Darden's armour, the tailor's recipes and the macaw nests), the tribes of Eodon, Shadowguard and its artifacts, the Valley of One, A Time For Legends, the Myrmidex Threat with its pits, quests, potions and rewards, and the Treasures of Kotl City with the Kotl and blackrock automatons; animal training (Publish 97, as 98.2 left it); the bulk order revamp of eight trades with its points and rewards (Publishes 95 and 96); account gold, platinum, the wall safe, the auction safe and the runic atlas (Publishes 90 and 91); Doom's rework with Bone Breaker, Swarm and Sparks (Publish 96); the Treasures of the Sorcerer's Dungeon (Publish 98); the Artisan Festival round the loyalty cities, funded from their treasuries (Publishes 95 and 98.2); the 18th, 19th and 20th anniversary gifts; the dungeons' stealable artifacts; and the veterans' rewards of its publishes with the twentieth year's title.";

/**
 * Endless Journey, Publish 99 (5 April 2018) to Publish 111 (22 September
 * 2021), as far as this server goes: UO went on publishing after it with no
 * expansion, and the server takes the era no further than that.
 */
const EJ_ABOUT =
  "The Endless Journey rules, Publish 99 (5 April 2018) to Publish 111 (22 September 2021), as far as this server goes, for a client folder of the era's years (Britain Commons in its Trammel map, the contest castles and keeps among its multis): its rules of fighting, skills and pets: Splintering Weapon sparing Disarm, Infectious Strike and Injected Strike, and a player splintered immune to another splinter's bleeding and slowing for fifteen seconds (Publishes 103 and 108); Discordance on players, one at a time, taking what their things add to their skills for five seconds, eight from a bard on the Discordance mastery (Publishes 103 and 108); fish pies soaking nothing a player deals a player (Publish 103); the Last Parry Chance a shield or weapon shows (Publish 104); Evasion's wait counted from its end, and no moongate entered in the heat of battle (Publish 104); Remove Curse in two seconds, As One at Combat Training's mana and six, a skill raised by a thing put on in a fight with players rising fifteen seconds on, and the shatter potion's eight tiles, its minute of immunity for a player hit and its thrower's six seconds without hiding (Publish 108); soulstones refused on an active mastery or out of one's own body, and a mastery's passives held only with its skill (Publish 100); no invisibility potion drunk while casting, nor a special move readied while it takes hold (Publish 99); a pause before a secure trade's tick may change (Publish 100); the windrunner of four slots and the palomino and lasher trained, and an older pet's slots set by its strength as it begins training (Publish 100); bonded ghosts coming along whatever they were told (Publish 107); impossible numbers of a pet's drawn again (Publish 110); bonded pets that never go wild but heed nobody until fed, ghosts kept a day of their master's play, pack animals and hirelings kept a day by the auto stable, and the greater phoenix and the turkeys among a bird slayer's (Publish 111); the cannon rework, with the culverin, carronade and blundercannon, the magazine and PREP (Publish 104), and Rising Tide, with its plunderbeacons, cargo and the Black Market's doubloons and rewards (Publishes 104 and 110); the account vaults, 125 items shared by an account's characters, rented for gold from the Vault Managers of nine banks and auctioned at Britain Commons' gazebo when unpaid (2018); the Town Cryer, the paper the criers at the banks, the starting inns and the Eodon moongate hand out, with its News, the event moderators', governors' and guilds' posts, its greeting and its nine quests, the loyalty cities' freestanding boards, and Britain Commons on Trammel with its banker and stable master (Publish 99); and the Treasures of Khaldun, with Khal Ankur's champion spawn harmed only by Caddellite, the Caddellite tools, gathering and crafting at the camp before Khaldun, Artifacts of the Cult and the Researcher's rewards, the hidden chests, Khaldun on Trammel, and Going Gumshoe to the camp's credential (Publish 101); and the Artisan Festival's later rewards, its elf's word of the tree, stained glass windows and blankets (Publishes 103, 107, 109 and 111); and the holiday gift tokens of 2018 (a wreath, a candlelit sign or a recipe book that keeps, sorts and sells recipe scrolls) and 2019 (holiday wall art, a dove cage or a jolly holiday tree) (Publishes 103 and 107); and the treasure map revamp, with five levels from Stash to Trove each leading to a profession's treasure, chests of a quality by Cartography with the profession's and facet's arms, scrolls, decorations and finds, maps of the Valley of Eodon, the grubber, the trap only Remove Trap takes apart with its Ancient Chest Guardians, Magic Unlock to a Cache, and the trap training kits (Publish 105); and astronomy, a thousand constellations to find with a telescope by night, chart, name and hand to Willebrord the Astronomer by the Moonglow Telescope for the ledger, the telescope recipe and the Astronomer title, with the 21st anniversary's brass orrery or telescope (Publish 101); and the Krampus encounter, icy creatures and Krampus's minions ambushing the trade routes in waves and then Krampus with his guardians, his whips, recipes, titles and coin purse, the whips' recipes and the shield orb (Publishes 103, 107 and 111); and the Huntmaster's raptor, sea serpent, scorpion, giant toad, platinum drake, gorilla and kraken with the barbecue recipes, satchels, bushels, Harvester's Axe and bake-kitsune hat (Publishes 102, 106, 109 and 111), Clean Up Britannia's points exchange at Britain Commons and Publish 105's values (Publishes 100 and 105), and the 22nd, 23rd and 24th anniversaries' copper, silver plated and opal gifts (Publishes 106, 109 and 111); and Jolly Roger, Admiral Jack's wreck and the adventure through Iver's Rounding, Sherry's lutes and Castle Sallé Dacil to the Well of Souls, and the shrine battles mysterious fragments from the treasure chests lure out, with their virtue titles, Fellowship artifacts, the Tabard of Virtue and the Cloak of the Virtuous (Publishes 107 and 108); and Forsaken Foes, the Soulbound, the ethereal soulbinder and the Fellowship's shop of Halloween 2019 rewards, the tailoring recipes 1100 to 1111, the elegant aquariums and ancient creatures, containers moved and Alliance security (Publish 106); and the thirty-three contest castles and keeps with Securely Replace This House (Publishes 101 to 107), the auction safes' auctions in the vendor search (Publish 107) and house decay with barrels (Publish 108); and the interior decorator's Get Hue (Publish 101); and the veterans' rewards of Publishes 104, 108 and 110 (the statuettes, the embroidery tool, the repair and tinker benches, the water wheel, the granite cart, glass kiln and sculpting tool, the war boar, the book straps and the totem of essence) with the twenty-second year's title, the books of lore, and the Ultima Store's items to be had from staff (the Virtue Shield, the decorative sets, guildstones, the Capybara, the soulstone vessel, the pet whistle, the Pet Castle, the transmogrification potions and the Anvil of Artifacts), and Mondain's Legacy's house hitching post; and the Endless Journey accounts, a kind each account has on the shard, full unless the shard's settings or staff say (or, by a setting, an idle account's lapse), held to Publish 99's limits (two characters, a bank box of twenty things, public houses only and no house, vendor, auction safe or guild of its own, plain ore and wood, no Justice, nothing from champion spawns, no elections, a bulk order a day and no bribes, no pack animal ridden laden, no veterans' rewards or holiday gifts, safe logout only at inns) and the later publishes' (no trade orders, no house barrels broken, the dead taken somewhere safe, the vendor search without names and a minute apart, the Help chat only).";

export const ERAS: readonly Era[] = [
  {
    key: 't2a',
    name: 'The Second Age',
    year: 1998,
    state: 'built',
    about: PRE_AOS,
    features: 0x01,
    listFlags: 0,
  },
  {
    key: 'uor',
    name: 'Renaissance',
    year: 2000,
    state: 'built',
    about: PRE_AOS,
    features: 0x03,
    listFlags: 0,
  },
  {
    key: 'td',
    name: 'Third Dawn',
    year: 2001,
    state: 'built',
    about: PRE_AOS,
    features: 0x07,
    listFlags: CONTEXT_MENUS,
  },
  {
    key: 'lbr',
    name: "Lord Blackthorn's Revenge",
    year: 2002,
    state: 'built',
    about: PRE_AOS,
    features: 0x0f,
    listFlags: CONTEXT_MENUS,
  },
  {
    key: 'aos',
    name: 'Age of Shadows',
    year: 2003,
    state: 'built',
    about:
      'The Age of Shadows rules: resistances against five kinds of harm, special moves, item properties and tooltips, magic loot and paragons, Necromancy and Chivalry, fame and karma, coloured hides and runic tools, insurance, the vendor economy, and the necromancer and paladin professions.',
    features: 0x801f,
    listFlags: CONTEXT_MENUS | 0x20,
  },
  {
    key: 'se',
    name: 'Samurai Empire',
    year: 2004,
    state: 'built',
    about:
      'The Samurai Empire rules: Tokuno and its creatures, Bushido and Ninjitsu, the samurai and ninja professions and their quests, the Honor virtue, Exorcism, the new weapons, armour and special moves, the changes to fighting, magic and skills, the Treasures of Tokuno, and the new guild system.',
    features: 0x805f,
    listFlags: CONTEXT_MENUS | 0xa0,
  },
  {
    key: 'ml',
    name: "Mondain's Legacy",
    year: 2005,
    state: 'built',
    about:
      "The Mondain's Legacy rules: the elves, the changes to fighting, magic and skills, its weapon moves, Spellweaving and the arcanist, its quests (over two hundred, with their ninety givers and the reward bags) and Heritage, New Haven in place of the Haven of before with its skill trainers' apprentice quests, recipe scrolls and the things they teach, its dungeons and the peerless, its artifacts, talismans and quivers, the Community Collections of Vesper, Moonglow and the Britain Library with the Cloak of Humility, buff icons, and the scrolls of transcendence a champion spawn's creatures give as it is levelled.",
    features: 0x82df,
    listFlags: CONTEXT_MENUS | 0x1a0,
  },
  {
    key: 'sa',
    name: 'Stygian Abyss',
    year: 2009,
    state: 'built',
    about:
      "The Stygian Abyss rules: Ter Mur as the sixth map (from the client's map5 files), with its Royal City as a start city where gargoyles begin, its moongates and its travel rules; Stygian Abyss's creatures made only from it; Ilhenir's champion spawn in Bedlam, and on Felucca the Abyssal Infernal's and the Primeval Lich's (with its lever puzzle), whose scrolls of power may be of Throwing and Mysticism; the gargoyle race, with its flight, Berserk and its other gifts, and the rule of who may wear what; Mysticism, its sixteen spells, book, scrolls and stones; the expansion's item properties (the eaters, Soul Charge, Casting Focus, Resonance, Reactive Paralyze, Hit Mana Drain, Hit Fatigue, Hit Curse, Splintering Weapon, Blood Drinker, Battle Lust) and its leech; Throwing, with the boomerang, cyclone and soul glaive and their moves; the gargoyles' armour and jewels, and their arms as loot on Ter Mur; the trades' Stygian Abyss recipes, basket weaving, the soul forges, altering things into a gargoyle's, and Jaacar's rotworm stew; Imbuing at the soul forges, unravelling, and the ingredients Ter Mur's creatures carry; the Void Plague's korpre and their evolving; the instanced lairs of Medusa and the Stygian Dragon, three copies of each fought a party at a time with a queue, and the Slasher of Veils, with their artifacts; creatures' own weapon moves; Ter Mur's quests on Mondain's Legacy's engine, the tiered ones among them, with their rewards; the Underworld's secrets: the Tripartite Key's rooms, the Maze of Death, Navrey Night-Eyes' lair, the Puzzle Room and the Experimental Room; battle chicken breeding, Sutek's clockwork pets, Niporailem's lair, staining with natural dyes and the scroll binder; Publish 64's gardening resources (cotton from flax, bark from the cypresses, the sugar canes' sugar) and the Seed of Renewal; and Publish 67's treasure hunting, for every facet and to spots chosen afresh, with Brittle, the chests' artifacts, skeleton keys and scrolls of alacrity.",
    features: 0xd82df,
    listFlags: CONTEXT_MENUS | 0x1a0,
  },
  {
    key: 'hs',
    name: 'High Seas',
    year: 2010,
    state: 'built',
    about:
      "The High Seas rules: Publish 68's fifth more room in houses and in the bank box (150 things); the rules of its publishes: one Magic Arrow or Nether Bolt in flight, Death Strike in three seconds and at most 50 on a player, Detecting Hidden finding only the fair game on Trammel's rules, Hit Lower Attack and Defense shorter from a bow, potions of two stones, house lists of 250 and co-owners of ten houses at most (Publish 69); Spell Damage Increase to 30% between players for one who keeps to a school of spells, the Poison spell weakening with range, Lightning Strike at ten mana, Enemy of One as a toggle, Block, Dual Wield, Defense Mastery, Psychic Attack and Force Arrow reworked (with Samurai Empire's own forms before), Consecrate Weapon by chance, Divine Fury by skill and karma, a healer curing their own poison or bleeding halfway, and Poisoning a resistance (Publishes 71 and 75); the new cure table and Alacrity paused while away (Publish 75); nothing insured in a locked container (Publish 80); the weapon moves' new costs and changes, armour lessening the stamina a wound costs and lowering mana costs, the gargoyles' Hit Chance cap of 45, Hit Lower Defense by a share of the defence, and Balanced weapons that cannot parry (Publish 81); healing that aggresses the healed one's foes and 720 skill points for everyone (Publish 82); Dismount's cost and insurance by what a thing holds (Publish 86); the revamped dungeons' spawns in place of the old ones in Shame, Wrong, Covetous and Despise; its ships: the Gargoyle, Tokuno, Orc and Britannian galleons and the rowboat, piloted from the helm and steered by the mouse, sailing smoothly for the clients that can show it, with hit points and repairs, security, ship runes and paint, and the Sea Market with its dockmaster, shipwright and boat painter (Publishes 68 and 69.5); the galleons' light and heavy cannons, swabbed, charged, loaded, primed and fired at enemy ships, their crews and the sea's beasts with cannonballs, grapeshot and flame and frost shot, their supplies crafted, and saltpeter from the docks alchemists and from niter deposits (Publishes 68 and 68.3); the random item generator for all loot, named Minor Magic Items to Legendary Artifacts with at most one drawback (Publishes 73 and 86), Runic Reforging at a soul forge (Publish 74), Armor Refinement and its amalgamator (Publishes 81 and 83), and Assassin Honed and Bane (Publishes 74 and 83); the waters' own fish, rare and legendary, the sixteen fish pies, lobster traps, fish trophies, the fishmongers' orders, the crab fishers and the Winds Tavern, the wrecks' new finds and ships' strongboxes, level seven treasure maps, Osiredon and Corgul (Publishes 68 to 68.3), and bait, hooks, lava fishing, searing weapons, fish oil and Charybdis with the Oracle of the Sea (Publish 71); Clean Up Britannia with its rewards and stewards (Publishes 72 to 86); City Loyalty with its elections, governors, trade deals, City Trades and the Traders quest (Publishes 74 to 86); and the end of the factions with Vice vs Virtue in their place: guilds' members at odds on Felucca, the battles for the eight cities with their altars, sigil and priests, silver and the Silver Traders' rewards (Publish 86).",
    ends: "The factions end: Publish 86 took every player out of them, so their stones, monoliths and sigils, their guards, shopkeepers and traps are taken away, and every member's place in them. Vice vs Virtue takes their place: guilds' members join it from the guild window.",
    client: formatVersion(ProtocolChange.highSeas),
    features: 0xf82df,
    listFlags: CONTEXT_MENUS | 0x1a0,
  },
  {
    key: 'tol',
    name: 'Time of Legends',
    year: 2015,
    state: 'built',
    about: TOL_ABOUT,
    client: formatVersion(ProtocolChange.timeOfLegends),
    features: 0x7f82df,
    listFlags: CONTEXT_MENUS | 0x1a0,
  },
  {
    key: 'ej',
    name: 'Endless Journey',
    year: 2018,
    state: 'built',
    about: EJ_ABOUT,
    ends: 'Every cannon becomes a culverin or carronade, keeping what it held and its wear, and the light and heavy ammunition, powder charges and cannon deeds become those of Endless Journey, each pile keeping its amount.',
    client: formatVersion(ProtocolChange.endlessJourney),
    features: 0xff82df,
    listFlags: CONTEXT_MENUS | 0x1a0,
  },
];

/** The era a world is in when nothing has said otherwise: pre-AOS. */
export const DEFAULT_ERA: EraKey = 'lbr';

const BY_KEY = new Map(ERAS.map((era, at) => [era.key, { era, at }]));

export const isEraKey = (value: unknown): value is EraKey =>
  typeof value === 'string' && BY_KEY.has(value as EraKey);

/** Whether an era has context menus: the client is told so, and the server answers asking for one only then. */
export const hasContextMenus = (key: EraKey): boolean =>
  (eraOf(key).listFlags & CONTEXT_MENUS) !== 0;

export function eraOf(key: EraKey): Era {
  const found = BY_KEY.get(key);
  if (!found) throw new Error(`there is no era "${key}"`);
  return found.era;
}

/** Whether `era` is `other` or later. */
export const atLeast = (era: EraKey, other: EraKey): boolean =>
  (BY_KEY.get(era)?.at ?? 0) >= (BY_KEY.get(other)?.at ?? 0);

/** What something is for: since the expansion that brought it, until the one that replaced it. */
export interface EraSpan {
  readonly since?: EraKey;
  readonly until?: EraKey;
}

/** Whether something written for `span` belongs in a shard of `era`. */
export const inEra = (span: EraSpan, era: EraKey): boolean =>
  (span.since === undefined || atLeast(era, span.since)) &&
  (span.until === undefined || !atLeast(era, span.until));

/** A span in words: "since Age of Shadows", "until Age of Shadows", or both. */
export function spanInWords(span: EraSpan): string {
  const parts = [
    span.since && `since ${eraOf(span.since).name}`,
    span.until && `until ${eraOf(span.until).name}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'every era';
}

/** Checks the eras a script or a piece of content says it is for, throwing with what is wrong. */
export function checkSpan(what: string, span: EraSpan): EraSpan {
  for (const end of ['since', 'until'] as const) {
    const value = span[end];
    if (value !== undefined && !isEraKey(value))
      throw new Error(
        `${what} says it is ${end === 'since' ? 'since' : 'until'} "${String(value)}", which is not an era: use one of ${ERAS.map((era) => era.key).join(', ')}`,
      );
  }
  if (span.since && span.until && !atLeast(span.until, span.since))
    throw new Error(`${what} is until an era that is not after the one it is since`);
  if (span.since && span.until === span.since)
    throw new Error(`${what} is since and until the same era, so it is for none`);
  return {
    ...(span.since ? { since: span.since } : {}),
    ...(span.until ? { until: span.until } : {}),
  };
}

/** Why a world cannot move to the era asked for. */
export class EraChangeError extends Error {}

/**
 * Why a world in era `from` cannot move to `to`, if it cannot. Forward only,
 * except for a world nobody has played in, which may start in any era built.
 * An era in development may be moved to (the panel says what that means
 * first); a planned one may not.
 */
export function eraChangeProblem(from: EraKey, to: EraKey, played: boolean): string | undefined {
  if (!isEraKey(to)) return `there is no era "${String(to)}"`;
  if (to === from) return `the world is in ${eraOf(to).name} already`;
  if (eraOf(to).state === 'planned') return `${eraOf(to).name} is not built yet`;
  if (played && !atLeast(to, from))
    return `a world moves forward only: it is in ${eraOf(from).name}, and going back is done by restoring the backup made when it moved forward`;
  return undefined;
}
