import {
  client,
  system,
  type Alteration,
  type Being,
  type Recipe,
  type Thing,
  type Trade,
  type EraKey,
} from '@uojs/server/scripting';
import { conditionOf } from '../combat/combat.ts';
import { lastingOf, relast } from '../combat/_condition.ts';
import {
  craftItemSheet,
  craftSheet,
  markQuery,
  type CraftView,
  type Making,
  type MaterialLine,
  type Selections,
} from './_craft-gump.ts';
import { spendRecharging, spent } from '../features/new-haven/_rewards.ts';
import type { SoulForges } from './soul-forges.ts';
import type { Specializations } from '../skills/specializations.ts';
import type { Staining } from './staining.ts';
import type { Locks } from '../items/locks.ts';
import type { Beverages, Drink } from '../items/beverages.ts';
import { OLD_RUNEBOOK } from '../magic/runebook.ts';
import { blessBook } from '../magic/spellbook.ts';
import { SHIELD_ORB_RECIPE, WHIP_RECIPES } from '../features/krampus/items.ts';
import { AQUARIUM_RECIPES } from '../features/aquariums/_data.ts';
import { STORE_HEAT, STORE_WATER } from '../features/store-items/_data.ts';
import { HITCHING_POST_RECIPE } from '../housing/_hitching-posts.ts';
import { JEWELS, SA_JEWELS } from '../items/_loot-arms.ts';
import { GEM_JEWEL_RECIPES, SAPPHIRE_LOOKS } from './_gem-jewels.ts';
import { DOOM_ARTIFACTS } from '../features/doom/_artifacts.ts';
import {
  LEATHERS,
  METALS,
  WOODS,
  armourResists,
  ingotKind,
  materialNamed,
  materialOf,
  runicOf,
  type Material,
} from './_materials.ts';

/**
 * The trades: making things from materials with a tool and a skill.
 *
 * What each trade makes, of what and with how much skill, is data: the
 * server reads it from its content folder (the craft lists as they were
 * before Age of Shadows: pre-AOS, with what later eras add marked) and has a
 * handful of its own for a server with none. Scrolls are the exception:
 * what a scroll takes is what its spell takes, so those are worked out from
 * the spells themselves. How a thing is made is here, by the pre-AOS rules:
 *
 * - Using a tool opens its trade's list. A thing can be tried once the maker
 *   has the least skill it asks; the chance runs from the trade's chance at
 *   that least skill up to certainty at the most.
 * - Failing loses half of the materials. Either way the tool is the worse
 *   for it, and after fifty uses it is worn out.
 * - Arms may come out exceptional, by the same chance less sixty points (for
 *   a smith, a carpenter, a tailor, a tinker and a cook less only forty-five
 *   at a hundred skill, three points more for each point under that, to sixty
 *   at 95; for a bowyer, by half the chance less ten): a fifth harder-hitting or
 *   eight points better armour, a fifth more lasting, and a grandmaster's
 *   marked with their maker's name. The chance it is taken from is not held
 *   to certainty first: skill past the most a thing asks goes on raising it,
 *   so a grandmaster smith's dagger is always exceptional. So may a tailor's
 *   clothes, which are then only known as exceptional and by their maker;
 *   and a craftsman's tool (made with 25 to 75 uses, twice as many where
 *   exceptional), a shovel, clippers and scissors, a carpenter's instruments
 *   (twice the uses, and easier to play) and, from Time of Legends (whose
 *   carpenters' bulk orders ask for exceptional ones), a carpenter's
 *   furniture and containers.
 * - What is learnt from making a thing is by how far the skill is between
 *   the least the thing asks and the most, rolled apart from whether it is
 *   made (whose chance a talisman's bonus raises).
 * - Only a grandmaster (by base skill in the trade) puts the maker's mark
 *   on what comes out exceptional: always, never, or asked by the game's
 *   question once it is made, as chosen in the trade's window (the smith's,
 *   bowyer's, carpenter's, scribe's, mason's, tailor's and tinker's; the
 *   other trades always mark), saved with the character. The rest of what is
 *   exceptional is known as that alone. LAST TEN lists the last ten things
 *   begun in the trade, the latest first, and MAKE LAST makes the first of
 *   them again; they are saved with the character.
 * - The trade's window is the game's own (_craft-gump.ts): CATEGORIES with
 *   LAST TEN, SELECTIONS, NOTICES, the material worked in (chosen there, and
 *   only one whose skill the maker has by base skill), and from Age of
 *   Shadows DO NOT COLOR among the materials: what is then made keeps its
 *   own colour, not its material's, saved with the character for each trade.
 * - From Stygian Abyss a thing by itself (the button beside it in its list)
 *   may be made a number of times one after another (MAKE NUMBER, one to a
 *   hundred; MAKE MAX, until something runs out), counted in the window
 *   and stopped with CANCEL MAKE, or where a thing cannot be begun or
 *   finished for want of something, or the maker dies or leaves. What is so
 *   made is marked where its maker asks to be asked.
 * - A smith needs an anvil and a forge within two paces (and within sixteen
 *   of their own height: not on the floor above or below), and can also mend
 *   what is worn: the worse its state and the less the skill, the likelier
 *   the mending costs it a point of what it can ever be. A tinker mends what
 *   a tinker makes, and from Stygian Abyss on jewels that have a condition;
 *   a tailor then clothing that has one. A tinker's tools also mend a golem,
 *   a clockwork scorpion, a leather wolf or a vollem within two paces, of
 *   iron ingots from the pack (a golem of bronze where there is no iron): up
 *   to six tenths of the tinker's skill in hit points, a sixth of that where
 *   the skill fails, an ingot for every five, and a wait after.
 * - A runebook takes a recall rune that is not marked besides its scrolls;
 *   a marked rune is never taken for anything.
 * - Dragon armour is a smith's, of a dragon's scales of one colour: the one
 *   chosen in the window's second list of materials, red until another is. It
 *   takes that colour, and what the colour is proof against (red fire, black
 *   blows, green poison, white cold, blue energy, each ten more, with three
 *   less of what it is weak to and a point of the rest; yellow three less
 *   against blows, and twenty luck). Another trade's thing that asks for red
 *   or yellow scales takes only those.
 * - While an ancient smithy hammer is held in the hand, each thing a smith
 *   makes or enhances with another tool is a use of the hammer too.
 * - A smith works iron or a coloured metal, and a tailor plain leather or,
 *   from Age of Shadows on, spined, horned or barbed: chosen from the trade's
 *   list, and kept for next time. Each takes so much skill to work (dull
 *   copper 65 up to valorite 99; spined 65, horned 80, barbed 99), and what
 *   is made of it takes its colour and what it is worth (_materials.ts).
 * - From Age of Shadows on, a runic tool (runic-tools.ts) gives what it makes
 *   of its own material magic properties. Before it, a runic hammer makes a
 *   weapon of its own metal magic, already identified: dull copper durable
 *   and accurate; shadow iron durable, of ruin; copper fortified,
 *   surpassingly accurate, of ruin; bronze the same of might; gold
 *   indestructible, eminently accurate, of force; agapite the same of power;
 *   verite exceedingly accurate; valorite supremely accurate, of
 *   vanquishing (game/items/_old-magic.ts).
 * - A smith may melt arms and armour of metal back into ingots at the anvil
 *   and forge, in every era: two thirds of the metal it
 *   took, of its own colour, for what a player made; one ingot for what was
 *   bought or found. It takes the Mining or Blacksmithy a coloured metal asks
 *   (65 for dull copper up to 99 for valorite), and is no trial of skill.
 * - From Age of Shadows on a smith may enhance arms or armour of plain iron
 *   with the coloured metal they work in: it takes the
 *   metal the thing would take to make. For each thing the metal would give
 *   (a resistance, a kind of harm, durability, luck, lower requirements, and
 *   damage the weapon has of its own) there is a roll of a hundred: below
 *   ten it fails and half the metal is lost; below twenty (a point less for
 *   every ten of skill past ninety) plus what the thing already has of that
 *   the thing breaks, and half the metal is lost with it. Past every roll it
 *   takes the metal's colour and all it gives, as if made of it. From
 *   Mondain's Legacy on tailors, carpenters and bowyers enhance too, a tailor
 *   leather armour with spined, horned or barbed leather, carpenters and
 *   bowyers arms, armour and shields of plain wood with a coloured wood.
 * - From Mondain's Legacy on carpenters and bowyers work the coloured woods
 *   (oak 65, ash 75, yew 85, heartwood, bloodwood and frostwood 95), chosen
 *   from the list as a smith's metal is: everything made of boards or logs
 *   takes that wood's, its logs as good as its boards (the iron a forge deed
 *   takes is plain iron all the same). Arms, armour, shields, containers,
 *   deeds and the fishing pole take its colour; arms and the pole what it
 *   gives (_materials.ts, `ofWood` below). A runic dovetail saw or fletcher's
 *   tools of a wood (oak, ash, yew, heartwood) gives what it makes of that
 *   wood magic properties, as a smith's runic hammer does. Another trade
 *   that takes boards (a tinker's) takes any wood.
 * - From Endless Journey (Publish 101), while the Treasures of Khaldun run,
 *   what is made all of Caddellite infused things in the camp before
 *   Khaldun is infused too (game/features/treasures-of-khaldun/index.ts), and piles only with its
 *   like. A blank scroll of wood pulp, from Stygian Abyss, is five of them.
 * - From Mondain's Legacy on, what is made may be made as quest items (the
 *   window's QUEST ITEM / NON QUEST ITEM button): each thing then counts for
 *   the first quest held that asks for it, as "Toggle Quest Item" would mark
 *   it (game/quests/ml-quests.ts), a handful made as a pile of its own; one
 *   no quest asks for is said to match none. The client's craft window had
 *   this button only from Stygian Abyss; it is here from Mondain's Legacy,
 *   whose quests ask for things made.
 * - From Mondain's Legacy on an exceptional thing is the better for its
 *   maker's Arms Lore: armour a point of resistance more for every twenty, a
 *   hat as much up to four, a weapon a point of Damage Increase. An
 *   exceptional shield is given no resistance from then on, for its make or
 *   for Arms Lore.
 * - From Mondain's Legacy on, 95 things are made only by one who has learnt
 *   how from a recipe scroll (the content folder marks each with its
 *   scroll's number, `recipe`; _recipes.ts and recipes.ts keep what is
 *   learnt, among a player's `recipes`): the elven furniture and statues,
 *   the artifact weapons, bows, staves, armour and jewels, the quivers, three
 *   potions, the hovering wisp and Scrapper's Compendium, and the smith's bone
 *   machete (45 to 95, of twenty ingots and six bones), which Jamal teaches
 *   too, at the end of "Eureka!". Every one of them is in everyone's list,
 *   one not learnt saying "You have not learned this recipe."; it is not
 *   made until it is ("You must learn that recipe from a scroll."). Staff
 *   make them all. The hovering wisp's needs no scroll from Endless Journey
 *   on (Publish 103: `recipeUntil`). The tinker's three jewels may be tried, and learnt,
 *   with 25 less skill than they show (`minSkillOffset`). The mason's
 *   two stone anvils (78 to 128 Carpentry, twenty granite) are made from
 *   their scrolls as the rest are. A stone anvil placed from its deed is an
 *   anvil to a smith.
 * - From Lord Blackthorn's Revenge's last days (Publish 16) two trades are
 *   learnt from a book by a grandmaster (game/skills/specializations.ts), and worked
 *   only while they stay one by their base skill (staff need no book):
 *   Glassblowing, an alchemist's, with a blowpipe within two paces of a forge
 *   (the list does not open away from one), of sand: bottles, flasks, vials,
 *   the spinning hourglass, and from Mondain's Legacy the hollow prism (half a
 *   chance at its least skill, `chanceAtMin`); Masonry, a carpenter's, with a
 *   mallet and chisel anywhere, of granite plain or of a metal's colour (dull
 *   copper at 65 up to valorite at 99, as a smith's metals), whose colour
 *   what is made takes: vases, the stone chair, the small statues and the
 *   pegasus statuette, the stone tables' deeds (game/housing/addons.ts), and from Samurai
 *   Empire the small urn and tower sculpture. Neither makes anything
 *   exceptional. One who has not learnt it is told so in the client's words;
 *   the gargoyle and gryphon statues and the ritual table that the data lists
 *   with them are Stygian Abyss's (its art, and no deed of it here).
 * - A trade that mends may write a repair service contract on a blank
 *   scroll, at fifty skill or more: it
 *   mends at its writer's skill, rounded down to the ten, for whoever holds it,
 *   in a town and within six paces of a shopkeeper of that trade, and is used
 *   up by the trying. Contracts are made in every era, for any trade that
 *   mends: the smith's from the start (the client's own words for
 *   them are of the days before Age of Shadows, Publish 16), the tailor's,
 *   carpenter's and bowyer's from Age of Shadows on, when those trades first
 *   mend. Mending with a contract teaches nothing.
 *
 * - From Age of Shadows on the trades make what that expansion added (the
 *   content folder marks those recipes `since: 'aos'`):
 *   the smith's bone harvester, crescent blade, bladed and double bladed
 *   staves, lance, pike, scythe and scepter, the chaos and order shields and
 *   dragon barding (game/creatures/dragon-barding.ts); the bowyer's composite bow and
 *   repeating crossbow; the carpenter's fishing pole and player bulletin
 *   boards (game/social/player-bulletin-boards.ts); the tailor's flower garland, fur cape,
 *   fur boots, gilded dress, formal shirt and fur sarong; the tinker's smithy
 *   hammer and sledge hammer (the weapons) where before it made the smith's
 *   hammer and sledge hammer (the tools); the scribe's bulk order book
 *   (game/features/bulk-orders/books.ts).
 *
 * - From Samurai Empire on the trades make what that expansion added (the
 *   content folder marks those recipes `since: 'se'`): the
 *   samurai's plate and the ninja's leather, the no-dachi and its kin, the
 *   yumi, the fukiya and its darts, shuriken, Tokuno's food and the egg bomb,
 *   the smoke bomb, lanterns, screens, chests and armoires, goza mats.
 *   A shuriken is one thing holding one, fukiya darts one holding as many as
 *   there was wood for; an exceptional one holds twice as many. Green tea is
 *   brewed at an oven. A scribe writes a necromancer's scrolls (each from
 *   its own least skill to a point more, with its own mana) and
 *   spellbooks, which one of 80 Magery or more may give properties (from
 *   Time of Legends one more while the spellbook improvement talisman is
 *   worn, game/items/talismans.ts). From Mondain's Legacy a scribe makes the
 *   necromancer's book too (50 to 100), and a cook's food may be
 *   exceptional and bear its maker's mark. In every era a tinker sets the nine
 *   gems in rings, necklaces, earrings and bracelets (_gem-jewels.ts).
 *   From Time of Legends a master craftsman talisman worn saves the
 *   materials of a failure while it has charges, and the master chef's
 *   apron adds to a cook's chance of the exceptional (game/features/bulk-orders/rewards.ts).
 *   Exceptional armour and hats are given fifteen points of resistance, not
 *   fourteen (six with a runic tool, in either era), and a smith's list opens
 *   away from the anvil and forge, though nothing is made there.
 *
 * - From Stygian Abyss on a scribe writes a mystic's scrolls (each from the
 *   least skill a mage's of its circle takes to a point more, with its
 *   circle's mana and its spell's reagents, from a mystic's book that holds
 *   it) and the mystic's book itself, from 50 to 100.
 * - From Stygian Abyss on the trades make what that expansion added (the
 *   content folder marks it `since: 'sa'`; what the data has among it of
 *   later years is of those years): the gargoyles' arms, armour, clothing and
 *   jewels, Ter Mur's furniture and add-on deeds, the soul forge deed, the
 *   aud-char, the gargoyle books, the imbuing ingredients and the rest. A
 *   tinker's baskets and softened reeds only by one who has read the book of
 *   basket weaving (game/skills/specializations.ts). What is made of plant clippings,
 *   dry or softened reeds or a plant pigment keeps their colour (a red
 *   basket of red reeds, a red pigment of red clippings, staining.ts); with
 *   more colours than one in the pack, its maker points at the one to use,
 *   and only that is spent. A cook's rotworm stew once learnt
 *   from its recipe scroll. Glassblowers and masons make fine things then
 *   (their glass and stone arms) and mend what they make, and masons enhance
 *   stone with coloured granite. A grandmaster smith, carpenter, tailor or
 *   tinker within two paces of a soul forge (soul-forges.ts) alters a plain
 *   thing of their trade in the pack into a gargoyle's (the data's `alters`):
 *   it keeps its colour, make, maker, condition, properties and material, and
 *   armour the resistances of its own it had more of. A grandmaster writes an
 *   alter service contract on a blank scroll, with which anyone alters one
 *   thing of that trade at a soul forge.
 * - From High Seas on a cook bakes the sixteen fish pies (the content folder
 *   marks them `since: 'hs'`), each of its rare fish's own steak or meat and
 *   the Sea Market tavern's seasonings (game/skills/sea-fishing.ts), and makes fish oil.
 *
 * Offered to the rest of the game under the name "crafting".
 */

interface Workshop {
  /** What the trade is called in its window. */
  name: string;
  /** The tools that open it, by graphic. */
  tools: readonly number[];
  sound: number;
  /**
   * How the chance of an exceptional thing comes of the chance of success:
   * sixty points less; sixty less at 95 skill or under and three fewer for
   * each point of skill past that, down to forty-five at a hundred (a
   * smith's, carpenter's, tailor's, tinker's and cook's); or half of it less
   * ten points (a bowyer's).
   */
  exceptional: 'less sixty' | 'less sixty to forty-five' | 'half less ten';
  /** How it was before an expansion, where it changed then: a tinker's sixty points less before Mondain's Legacy. */
  exceptionalBefore?: {
    era: EraKey;
    exceptional: 'less sixty' | 'less sixty to forty-five' | 'half less ten';
  };
  /** The expansion that brought the trade, where it was not there from the first. */
  era?: EraKey;
  /**
   * What must have been learnt from a book before anything is made, or the
   * list opened: a flag kept with the player (game/skills/specializations.ts), the skill they must
   * be a grandmaster of by its base, and the client's words when they are not.
   */
  learnt?: { flag: string; skill: string; missing: number };
  /** What must stand within two paces, each as any of some graphics, and what is said when it does not (in words, or the client's by number). */
  near?: { each: readonly (readonly number[])[]; missing: string | number };
  /** The expansion from which the list opens away from what must stand near, though nothing is made there: a smith's, from Samurai Empire. */
  opensAway?: EraKey;
  /**
   * Mends weapons and armour: a smith anything of metal or not, always; the
   * others, from Age of Shadows on, only what their own trade makes (a
   * tailor leather, a carpenter staves and shields of wood, a bowyer bows),
   * and from Stygian Abyss on a glassblower's glass arms and a mason's stone.
   * A tinker, in every era, what a tinker makes (`own`).
   */
  repairs?: 'always' | 'own' | 'aos' | 'sa';
  /** A repair service contract of the trade: who it must be used near, what is said where there is none, and what it calls its writer. */
  contract?: { near: readonly string[]; notNear: number; title: string };
  /** Melts arms and armour of metal back into ingots: the smith. */
  resmelts?: boolean;
  /** Enhances arms and armour with a coloured material: the smith from Age of Shadows on, tailors, carpenters and bowyers from Mondain's Legacy, masons (with coloured granite) from Stygian Abyss. */
  enhances?: 'aos' | 'ml' | 'sa';
  /** Alters arms, armour and clothing into a gargoyle's at a soul forge, from Stygian Abyss on (what each trade alters is the data's, `alters`). */
  alters?: boolean;
  /**
   * Makes potions, each into a bottle: one that fails gives the bottle back
   * ("You fail to create a useful potion."), one that works is poured with
   * the sound of a filling bottle.
   */
  potions?: boolean;
  /** What must stand within two paces for a group of its recipes, by the group's name, and what is said when it does not: an oven for baking, a fire for barbecue. */
  groupNeeds?: Readonly<Record<string, { any: readonly number[]; missing: number }>>;
  /** The same for one recipe, by its label: a flour mill for a sack of flour. */
  recipeNeeds?: Readonly<Record<string, { any: readonly number[]; missing: number }>>;
  /** Recipes of its own, beside those of the content folder: Cooking's dough, whose water the data cannot say. */
  extra?: readonly Recipe[];
  /** More recipes made from the data's own, as another form of one of them (the gargoyles' Kotl black rod, of the same scroll). */
  alsoFrom?(recipes: readonly Recipe[]): readonly Recipe[];
  /** The kind of tool that opens it, where its tools look like another trade's: a mapmaker's pen is a scribe's pen to look at. */
  toolKind?: string;
  /** What the data has it make that is of a later expansion, by label, and is left out. */
  leaveOut?: readonly string[];
  /** What it makes only from an expansion on, by label, where the data lists them in every era. */
  since?: Readonly<Record<string, EraKey>>;
  /** What the data's label for a recipe is called here, where the data's name reads badly. */
  renamed?: Readonly<Record<string, string>>;
  /** The skill a recipe of the data takes here, by label, where the game's notes say otherwise. */
  skills?: Readonly<Record<string, readonly [number, number]>>;
  /** How many of a thing a recipe of the data takes here, by the recipe's label and the thing's, where the game's notes say otherwise. */
  amounts?: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** What a recipe of the data takes here in place of what the data says, by its label, where the data cannot say it: a tattered wall map's treasure maps, each of a level and dug up by its maker. */
  needs?: Readonly<Record<string, readonly Need[]>>;
  /** What a recipe is called here, where several of the data's share one label and differ in what they take. */
  relabel?(recipe: Recipe): string | undefined;
  /** What it makes that is a weapon as well as a tool, where the plain tool has the same look: marked as the weapon (`asWeapon`). */
  weapons?: readonly string[];
  /** What it makes that is never exceptional, by label: a thing with no quality. */
  neverExceptional?: readonly string[];
  /** From this expansion whatever it makes may be exceptional, but for what is plain or `neverExceptional`: a cook's food. */
  fineFrom?: EraKey;
  /** Never makes anything exceptional. */
  plain?: boolean;
  /** Makes nothing exceptional before this expansion: glassblowers and masons before Stygian Abyss, whose glass and stone arms may be. */
  plainUntil?: EraKey;
  /** Works the coloured woods, from Mondain's Legacy on: a carpenter and a bowyer. */
  woods?: boolean;
  /**
   * What it makes as one thing holding so many uses rather than as a pile,
   * by label: a shuriken holds one, and fukiya darts as many as there was
   * wood for. An exceptional one holds twice as many.
   */
  withUses?: readonly string[];
  /** What else, by label, it may make exceptional, though it is neither arms nor clothing: High Seas' liquor barrel, which then holds twice the bottles (distillery.ts). */
  fineToo?: readonly string[];
  /** Done to each thing it makes: a map is drawn of where it was made. */
  made?(thing: Thing, by: Being): void;
}

/**
 * One thing a recipe takes: as the data has it, or with a test of its own
 * each piece must pass (`is`), the client's words for its lack (`lacking`),
 * and whether a failure leaves it all (`kept`).
 */
type Need = Recipe['needs'][number] & {
  aosAmount?: number;
  is?(thing: Thing, by: Being): boolean;
  lacking?: number;
  kept?: boolean;
};

/**
 * Mondain's Legacy's tattered wall maps: treasure maps of four levels, each
 * dug up by the cartographer making it, ten of the first level, five of the
 * third, three of the fourth and one of the fifth, the client's words for
 * each (1073494 to 1073503). A failure loses none of them.
 */
const WALL_MAP_NEEDS: readonly Need[] = (
  [
    [1, 10, 'Level 1 Treasure Maps', 1073495], // You need more level 1 treasure maps that have been completed by you.
    [3, 5, 'Level 3 Treasure Maps', 1073499],
    [4, 3, 'Level 4 Treasure Maps', 1073501],
    [5, 1, 'Level 5 Treasure Maps', 1073503],
  ] as const
).map(([level, amount, label, lacking]) => ({
  label,
  graphics: [0x14ec],
  amount,
  lacking,
  kept: true,
  is: (map: Thing, by: Being) =>
    map.kind === 'treasure map' &&
    Number(map.data['level'] ?? 1) === level &&
    map.data['completed'] === true &&
    // Who dug it up, by serial; a map completed before that was kept, by name.
    (map.data['completer'] !== undefined
      ? map.data['completer'] === by.serial
      : map.data['completedBy'] === by.name),
}));

/** Mondain's Legacy's academic bookcase, a bookcase to look at (and to hold things in). */
const ACADEMIC_BOOKCASE = 0x0a99;

/** Doom's artifacts' names by number, by their kinds. */
const DOOM_CLILOCS: ReadonlyMap<string, number> = new Map(
  DOOM_ARTIFACTS.map((one) => [one.key, one.cliloc]),
);

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** What a cook may cook over: ovens and fireplaces, campfires, a firepit, heating stands, a fire field, forges. */
const HEAT = [
  ...range(0x0461, 0x048e),
  ...range(0x092b, 0x096c),
  ...range(0x0de3, 0x0de9),
  0x0fac,
  ...range(0x184a, 0x184c),
  ...range(0x184e, 0x1850),
  ...range(0x398c, 0x399f),
  0x2ddb,
  0x2ddc,
  ...range(0x19aa, 0x19bb),
  ...range(0x197a, 0x19a9),
  0x0fb1,
  0x2dd8,
  // The Ultima Store's wood stove (game/features/store-items/index.ts).
  ...STORE_HEAT,
];
/** Ovens: stone ovens and fireplaces of every sort, and a heating stand. */
const OVENS = range(0x0461, 0x046f).concat(range(0x092b, 0x093f), [0x2ddb, 0x2ddc]);
/** A pitcher of water, which holds five uses. */
const WATER = [0x1f9d, 0x1f9e, 0x0ff8, 0x0ff9];
/**
 * Water to craft beside, for a recipe that needs it (Endless Journey's potash, and from it the fuse cord): troughs,
 * water tubs and barrels, the later water features, and Time of Legends' dragon turtle fountain.
 */
const WATER_SOURCES = [
  ...range(0x0b41, 0x0b44),
  0x0e7b,
  0x0ffa,
  0x154d,
  ...range(0x99ca, 0x99cb),
  ...range(0x9a14, 0x9a19),
  ...range(0xa2af, 0xa2b9),
  ...range(0x2ac0, 0x2ac5),
  ...range(40087, 40096),
  // Publish 104's veteran's water wheel, every frame of it facing east or south (game/features/veteran-rewards/addons.ts).
  ...range(0xa0ee, 0xa101),
  // The Ultima Store's wash basin and metal tub (game/features/store-items/index.ts).
  ...STORE_WATER,
];
/** Full pitchers of every drink, whose uses are what they hold: water, milk, wine, liquor, ale and cider. */
const PITCHERS = [
  ...WATER,
  0x09f0,
  0x09ad,
  0x1f9b,
  0x1f9c,
  0x1f99,
  0x1f9a,
  0x1f95,
  0x1f96,
  0x1f97,
  0x1f98,
];
/**
 * High Seas' mugs of drink (Publish 88), made by a cook beside a steam powered
 * beverage maker (features/holiday-gifts/items.ts), and what each is made holding.
 */
const BEVERAGE_MAKER = 0x9a96;
const MUGS: Readonly<Record<string, Drink>> = {
  'coffee mug': 'coffee',
  'basket of green tea mug': 'green tea',
  'hot cocoa mug': 'hot cocoa',
};
const EMPTY_PITCHER = 0x0ff6;
/** Medusa's scales, light and dark alike (her light ones are blue, her dark grey): a gorgon lens's. */
const MEDUSA_SCALES = 0x26b4;
/** Scales, a dragon's as Medusa's: one look for all. */
const SCALES = 0x26b4;
/**
 * A dragon's scales by colour: the hue they have, and what armour made of
 * them is given beside the armour's own.
 */
export const DRAGON_SCALES: Readonly<
  Record<string, { hue: number; resists: Readonly<Record<string, number>>; luck?: number }>
> = {
  red: { hue: 0x66d, resists: { physical: 1, fire: 11, cold: -3, poison: 1, energy: 1 } },
  yellow: {
    hue: 0x8a8,
    resists: { physical: -3, fire: 1, cold: 1, poison: 1, energy: 1 },
    luck: 20,
  },
  black: { hue: 0x455, resists: { physical: 11, fire: 1, cold: 1, poison: 1, energy: -3 } },
  green: { hue: 0x851, resists: { physical: 1, fire: -3, cold: 1, poison: 11, energy: 1 } },
  white: { hue: 0x8fd, resists: { physical: -3, fire: 1, cold: 11, poison: 1, energy: 1 } },
  blue: { hue: 0x8b0, resists: { physical: 1, fire: 1, cold: 1, poison: -3, energy: 11 } },
};
/** The colour a recipe's need asks for by its label ("red scales"), if it is a dragon's scales it asks for. */
const scalesAsked = (need: { label: string; graphics: readonly number[] }): string | undefined => {
  const colour = /^(\w+) scales$/.exec(need.label)?.[1];
  return colour !== undefined && colour in DRAGON_SCALES && need.graphics.includes(SCALES)
    ? colour
    : undefined;
};
/**
 * The colour of a pile of dragon's scales: by its kind ("red scales"), else
 * by its hue. Scales of no kind and no colour, as they were made before
 * scales had colours, are of any ('plain'). Nothing for what is no dragon's.
 */
const scaleColourOf = (thing: Thing): string | undefined => {
  if (thing.graphic !== SCALES) return undefined;
  const named = /^(\w+) scales$/.exec(thing.madeAs ?? '')?.[1];
  if (named !== undefined && named in DRAGON_SCALES) return named;
  if (thing.madeAs !== undefined) return undefined;
  if (thing.hue === 0) return 'plain';
  return Object.keys(DRAGON_SCALES).find((colour) => DRAGON_SCALES[colour]!.hue === thing.hue);
};
/** A recall rune's looks. */
const RUNES = [0x1f14, 0x1f15, 0x1f16, 0x1f17];
/** A smith's hammer's looks: the ancient smithy hammer's. */
const SMITH_HAMMERS = [0x13e3, 0x13e4];
/** A prospector's tool has a sledge hammer's look, and is no smith's tool (gathering.ts). */
const PROSPECTORS_TOOL = "prospector's tool";
/**
 * The magic a runic hammer of each metal gives a weapon of that metal before
 * Age of Shadows, dull copper to valorite: its durability, damage and
 * accuracy, each a level of five (game/items/_old-magic.ts).
 */
const OLD_RUNIC: readonly { durability: number; damage?: number; accuracy?: number }[] = [
  { durability: 1, accuracy: 1 },
  { durability: 1, damage: 1 },
  { durability: 4, damage: 1, accuracy: 2 },
  { durability: 4, damage: 2, accuracy: 2 },
  { durability: 5, damage: 3, accuracy: 3 },
  { durability: 5, damage: 4, accuracy: 3 },
  { durability: 5, damage: 4, accuracy: 4 },
  { durability: 5, damage: 5, accuracy: 5 },
];
/** Per cent more condition by durability level, as the magic of those days has it. */
const OLD_DURABILITY = [0, 20, 50, 70, 100, 120];
/**
 * What a tinker's tools mend that walks, by kind, and the least Tinkering it
 * asks: a golem and Stygian Abyss's clockwork pets some, Time of Legends'
 * automaton eighty.
 */
const MENDED_CREATURES: Readonly<Record<string, number>> = {
  golem: 0.1,
  clockworkscorpion: 0.1,
  leatherwolf: 0.1,
  vollem: 0.1,
  kotlautomaton: 80,
};
const LIGHT_SCALES_HUE = 1266;
const DARK_SCALES_HUE = 2223;
/** Anvils: the plain ones, and Mondain's Legacy's stone anvil (game/housing/addons.ts) either way. */
const ANVILS = [0x0faf, 0x0fb0, 0x2dd5, 0x2dd6];
/** A flour mill's pieces, at every stage (not 0x1295 and 0x129f, which are no mill's). */
const MILLS = [...range(0x1920, 0x1928), ...range(0x192c, 0x1934)];
export const FORGES = [0x0fb1, ...range(0x197a, 0x19a9)];

/**
 * The King's Collection's instruments (Publish 82, High Seas), which a carpenter makes as deeds among the
 * instruments, with Musicianship 45: the cello of boards and cloth, the wall mounted bells, trumpet and cow bell of
 * boards and iron. Each is placed in a house as an add-on that plays (game/housing/addons.ts). The data leaves them out.
 */
const KINGS_INSTRUMENT_RECIPES: readonly Recipe[] = (
  [
    ['cello deed', 75, 15, { label: 'cloth', graphics: [0x1766, 0x1768], amount: 5 }],
    [
      'wall mounted bell south deed',
      75,
      50,
      { label: 'iron ingot', graphics: [0x1bf2, 0x1bef], amount: 50 },
    ],
    [
      'wall mounted bell east deed',
      75,
      50,
      { label: 'iron ingot', graphics: [0x1bf2, 0x1bef], amount: 50 },
    ],
    ['trumpet deed', 85, 10, { label: 'iron ingot', graphics: [0x1bf2, 0x1bef], amount: 15 }],
    ['cow bell deed', 85, 10, { label: 'iron ingot', graphics: [0x1bf2, 0x1bef], amount: 15 }],
  ] as const
).map(([label, least, boards, also]): Recipe => ({
  label,
  graphic: 0x14f0,
  group: 'Instruments',
  skill: [least, 105],
  needs: [{ label: 'board', graphics: [0x1bd7], amount: boards }, also],
  alsoSkills: [{ skill: 'Musicianship', min: 45, max: 50 }],
  all: false,
  plain: true,
  since: 'hs',
}));

/** The trades this game practises, by the name the data has them under, and the tools of each. */
export const WORKSHOPS: Readonly<Record<string, Workshop>> = {
  Blacksmithy: {
    name: 'Blacksmithing',
    tools: [0x13e3, 0x13e4, 0x0fbb, 0x0fbc, 0x0fb4, 0x0fb5],
    sound: 0x2a,
    exceptional: 'less sixty to forty-five',
    near: {
      each: [ANVILS, FORGES],
      missing: 'You must be near an anvil and a forge to smith items.',
    },
    opensAway: 'se',
    repairs: 'always',
    contract: { near: ['blacksmith'], notNear: 1047013, title: 'Blacksmith' },
    resmelts: true,
    enhances: 'aos',
    alters: true,
    // (The metal keg, of High Seas, is for the distillery: distillery.ts.)
    withUses: ['shuriken'],
    // Armour of a dragon's scales, which dragons give from Age of Shadows (game/items/blade.ts).
    since: {
      'dragon gloves': 'aos',
      'dragon helm': 'aos',
      'dragon legs': 'aos',
      'dragon arms': 'aos',
      'dragon chest': 'aos',
    },
    // Endless Journey's shield orb, of its recipe, Krampus's (Publish 111, features/krampus/items.ts).
    extra: [SHIELD_ORB_RECIPE],
    // Endless Journey's cannons (Publish 104): the light and heavy ship cannons' deeds become the culverin's and the
    // carronade's, of the same metal, wood and skill (the data has the old deeds in every era; they are until Endless Journey).
    alsoFrom: (recipes) =>
      recipes.flatMap((recipe) => {
        const label =
          recipe.label === 'light ship cannon deed'
            ? 'culverin deed'
            : recipe.label === 'heavy ship cannon deed'
              ? 'carronade deed'
              : undefined;
        if (!label) return [];
        const { until: _until, ...rest } = recipe;
        return [{ ...rest, label, since: 'ej' as const }];
      }),
  },
  BowFletching: {
    name: 'Bowcraft and fletching',
    tools: [0x1022, 0x1023],
    sound: 0x55,
    exceptional: 'half less ten',
    repairs: 'aos',
    contract: { near: ['bowyer'], notNear: 1061134, title: 'Bowyer' },
    enhances: 'ml',
    woods: true,
    withUses: ['fukiya darts'],
  },
  Carpentry: {
    name: 'Carpentry',
    tools: [
      0x1034, 0x1035, 0x1028, 0x1029, 0x102a, 0x102b, 0x10e4, 0x10e5, 0x10e6, 0x10e7, 0x1030,
      0x1031, 0x102c, 0x102d, 0x1032, 0x1033,
    ],
    sound: 0x23d,
    exceptional: 'less sixty to forty-five',
    repairs: 'aos',
    contract: { near: ['carpenter'], notNear: 1061135, title: 'Carpenter' },
    enhances: 'ml',
    woods: true,
    alters: true,
    fineToo: ['liquor barrel'],
    // Endless Journey's elegant aquariums, of their recipes (Publish 106, game/features/aquariums/_data.ts), and High Seas' King's Collection instruments.
    extra: [...AQUARIUM_RECIPES, ...KINGS_INSTRUMENT_RECIPES],
    // The data lists these in every era: the small display cases are of a later day.
    // (Stygian Abyss's incubator and chicken coop breed and keep battle chickens: game/features/battle-chickens/index.ts. Its snake charmer
    // flute charms snakes to Medusa's serpents' nests: game/features/peerless/sa.ts.)
    leaveOut: ['small display case south deed', 'small display case east deed'],
    // Mondain's Legacy's academic bookcase, of boards and Bedlam's academic books (game/features/stealable-artifacts/_data.ts).
    since: { 'academic bookcase': 'ml' },
    // The player bulletin boards, of Age of Shadows (game/social/player-bulletin-boards.ts); the academic bookcase by the client's words (1071213).
    renamed: {
      'player bbeast': 'player bulletin board east',
      'player bbsouth': 'player bulletin board south',
      'academic book case': 'academic bookcase',
    },
    // A bookcase like the others to look at, known by its own name.
    made: (thing) => {
      if (thing.graphic === ACADEMIC_BOOKCASE) thing.rename('academic bookcase');
    },
    neverExceptional: ['player bulletin board east', 'player bulletin board south'],
    // Time of Legends' Kotl black rod (recipe 170, Publish 95): "Based on a Quarter Staff/Gargish Gnarled Staff" (Publish 94),
    // so the same scroll teaches the gargoyles' form too (1156994), of the same things.
    alsoFrom: (recipes) => [
      ...recipes
        .filter((recipe) => recipe.label === 'kotl black rod')
        .map((recipe) => ({
          ...recipe,
          label: 'gargish kotl black rod',
          nameCliloc: 1156994,
          graphic: 0x48b8,
          alsoGraphics: [0x48b9],
        })),
      // Endless Journey's pirate shield (Publish 110: "Pirate Shield Recipe: Requires Carpentry"), learnt from recipe 172,
      // the Black Market's (game/features/rising-tide/index.ts): twelve boards and eight iron ingots, from 70 to 90, among the wooden shields.
      ...recipes
        .filter((recipe) => recipe.label === 'wooden shield')
        .map((recipe) => ({
          ...recipe,
          label: 'pirate shield',
          nameCliloc: 1159585,
          graphic: 0xa649,
          alsoGraphics: [0xa64a],
          skill: [70, 90] as const,
          needs: [
            { ...recipe.needs[0]!, amount: 12 },
            { label: 'iron ingot', graphics: [0x1bf2, 0x1bef], amount: 8 },
          ],
          since: 'ej' as const,
          recipe: 172,
        })),
    ],
  },
  Tailoring: {
    name: 'Tailoring',
    tools: [0x0f9d, 0x0f9e],
    sound: 0x248,
    exceptional: 'less sixty to forty-five',
    repairs: 'aos',
    contract: { near: ['tailor'], notNear: 1061132, title: 'Tailor' },
    enhances: 'ml',
    alters: true,
    // Endless Journey's crimson belts (Publish 106, recipes 1104 to 1106): "4 Yards of Cloth, 5 Leather, Crimson
    // Cincture, 10 Lodestone", where the data asks five cloth.
    amounts: {
      'crimson mace belt': { cloth: 4 },
      'crimson sword belt': { cloth: 4 },
      'crimson dagger belt': { cloth: 4 },
    },
  },
  // The distillery (and the metal keg it takes) is of High Seas (distillery.ts); the data says so.
  // The bola, and the balls it is made of, came with Age of Shadows (combat/bola.ts).
  Tinkering: {
    name: 'Tinkering',
    tools: [0x1eb8, 0x1eb9, 0x1ebc],
    sound: 0x241,
    exceptional: 'less sixty to forty-five',
    exceptionalBefore: { era: 'ml', exceptional: 'less sixty' },
    repairs: 'own',
    alters: true,
    // The jewels set with a gem, which the content folder leaves out (_gem-jewels.ts); from Endless Journey the
    // Krampus encounter's whips, of their recipes (Publish 107, features/krampus/items.ts).
    // From Mondain's Legacy the house's hitching post (replica), which the content folder leaves out (game/housing/_hitching-posts.ts).
    extra: [...GEM_JEWEL_RECIPES, ...WHIP_RECIPES, HITCHING_POST_RECIPE],
    // (Its scale collar holds a newly hatched battle chicken: game/features/battle-chickens/index.ts.)
    // Stygian Abyss's three modified clockwork assemblies, which the data names alike, by what each takes: one, two or
    // three void essences for a leather wolf's, a clockwork scorpion's or a vollem's (game/features/mad-scientist/index.ts builds the pets).
    // Made only by one who has read Sutek's Mechanical Life Manual.
    relabel: (recipe) =>
      recipe.label === 'modified clockwork assembly'
        ? ASSEMBLY_BY_ESSENCES[
            recipe.needs.find((need) => need.label === 'void essence')?.amount ?? 0
          ]
        : undefined,
    // The clippers, which cut decorative plants into clippings and reeds, came with Stygian Abyss's staining (staining.ts).
    since: { bola: 'aos', 'bola ball': 'aos', clippers: 'sa' },
    // The sledge hammer, the weapon a tinker makes from Age of Shadows on in place of the tool. Two woven baskets by the
    // client's words (1022448, 1023706). Each basket is made by its look: a plain basket, never the stealable artifact of that look.
    renamed: {
      'sledge hammer weapon': 'sledge hammer',
      'basket craftable': 'basket',
      'picnic basket2': 'picnic basket',
    },
    // What a tinker makes of these from Age of Shadows on are the weapons that are tools too, not the plain tools.
    weapons: ['smithy hammer', 'sledge hammer'],
  },
  Inscription: {
    name: 'Inscription',
    tools: [0x0fbf, 0x0fc0],
    sound: 0x249,
    exceptional: 'less sixty',
  },
  Alchemy: {
    name: 'Alchemy',
    tools: [0x0e9b],
    sound: 0x242,
    exceptional: 'less sixty',
    potions: true,
  },
  Cartography: {
    name: 'Cartography',
    tools: [],
    toolKind: "mapmaker's pen",
    sound: 0x249,
    exceptional: 'less sixty',
    plain: true,
    // The tattered wall maps are of Mondain's Legacy, of treasure maps their maker dug up (WALL_MAP_NEEDS).
    since: { 'tattered wall map south': 'ml', 'tattered wall map east': 'ml' },
    needs: {
      'tattered wall map south': WALL_MAP_NEEDS,
      'tattered wall map east': WALL_MAP_NEEDS,
    },
    // Endless Journey's star chart (Publish 101) is charted from a telescope (game/features/astronomy/index.ts); a map is drawn of where it was made.
    made: (map, by) =>
      map.kind === 'star chart'
        ? by.engine
            .service<{ charted(chart: Thing, by: Being): void }>('astronomy')
            ?.charted(map, by)
        : by.engine.service<{ drawn(map: Thing, by: Being): void }>('maps')?.drawn(map, by),
  },
  Cooking: {
    name: 'Cooking',
    tools: [0x097f, 0x103e, 0x1043],
    sound: 0x225,
    exceptional: 'less sixty to forty-five',
    // Exceptional food was already made when it came to show its maker's mark ("Exceptional crafted food will now
    // display the maker's mark", Mondain's Legacy's Publish 59); a cook's bulk orders ask for it. What is not food, and
    // a plain loaf, has no quality.
    fineFrom: 'ml',
    neverExceptional: [
      'bread loaf',
      'egg bomb',
      'parrot wafer',
      'plant pigment',
      'natural dye',
      'color fixative',
      'wood pulp',
      'charcoal',
      'wheat wort',
      'food engraver',
      'khaldun tasty treat',
    ],
    // Time of Legends' chocolate nutcrackers (recipes 600 to 602, the 2015 holiday gift's, game/features/holiday-gifts/index.ts): the data
    // lists the three under one name and asks two sweet cocoa butters; "Chocolate nutcrackers require a foil sheet to
    // craft" (Publish 91), so each is a sweet cocoa butter, a gold foil sheet and cocoa liquor, under its own name.
    leaveOut: ['chocolate nutcracker'],
    alsoFrom: (recipes) =>
      recipes
        .filter((recipe) => recipe.label === 'chocolate nutcracker' && recipe.recipe !== undefined)
        .map((recipe) => ({
          ...recipe,
          label:
            recipe.recipe === 600
              ? 'dark chocolate nutcracker'
              : recipe.recipe === 601
                ? 'milk chocolate nutcracker'
                : 'white chocolate nutcracker',
          needs: [
            { ...recipe.needs[0]!, label: 'sweet cocoa butter' },
            { label: 'gold foil', graphics: [0x9c48], amount: 1 },
            ...recipe.needs.slice(2),
          ],
        })),
    // Publish 102's barbecue recipes (605 to 607, the Huntmaster's Challenge's): "Cooking recipes require a minimum of 45
    // cooking skill".
    skills: { hamburger: [45, 95], 'hot dog': [45, 95], 'cookable sausage': [45, 95] },
    // (Wheat wort, of High Seas, is for the distillery: distillery.ts.)
    groupNeeds: {
      Baking: {
        any: OVENS,
        missing: 1044493,
      },
      Barbecue: { any: HEAT, missing: 1044487 },
    },
    recipeNeeds: {
      'sack flour': { any: MILLS, missing: 1044491 }, // You must be near a flour mill to do that.
      // Samurai Empire's green tea is brewed at an oven: the miso soups are baked anyway.
      'green tea': {
        any: OVENS,
        missing: 1044493, // You must be near an oven to do that.
      },
      ...Object.fromEntries(
        Object.keys(MUGS).map((label) => [
          label,
          { any: [BEVERAGE_MAKER], missing: 1155732 }, // You must be near a steam powered beverage maker to do that.
        ]),
      ),
    },
    extra: [
      {
        label: 'dough',
        graphic: 0x103d,
        group: 'Ingredients',
        skill: [0, 100],
        needs: [
          { label: 'open sack of flour', graphics: [0x103a], amount: 1 },
          { label: 'water', graphics: WATER, amount: 1 },
        ],
        alsoSkills: [],
        all: false,
        plain: true,
      },
      // High Seas' fish oil (Publish 71: "a cooking recipe made from fish steaks"), which charges the Oracle of the Sea
      // (game/skills/sea-fishing.ts): a sack of flour and eight raw fish steaks, from 60 Cooking (half the time at 85).
      {
        label: 'fish oil flask',
        graphic: 7192,
        group: 'Preparations',
        skill: [60, 110],
        needs: [
          { label: 'open sack of flour', graphics: [0x103a], amount: 1 },
          { label: 'raw fish steak', graphics: [0x097a], amount: 8 },
        ],
        alsoSkills: [],
        all: false,
        plain: true,
        since: 'hs',
      },
      // Endless Journey's of the Huntmaster's Challenge (Publish 106; features/huntmaster/items-ej.ts): fresh seasoning, "dried
      // herbs & salt (purchasable from the sea market)" ("reduced the requirement of dried herbs in fresh seasoning from 3
      // to 1"), and the three barbecue dishes its recipe scrolls teach (608 to 610), each over a fire.
      {
        label: 'fresh seasoning',
        graphic: 0x1006,
        group: 'Ingredients',
        skill: [75, 125],
        needs: [
          { label: 'dried herbs', graphics: [0x0c42], amount: 1 },
          { label: 'salt', graphics: [0x4c09], amount: 3 },
        ],
        alsoSkills: [],
        all: false,
        plain: true,
        since: 'ej',
      },
      {
        label: 'grilled serpent steak',
        graphic: 0xa422,
        group: 'Barbecue',
        skill: [45, 95],
        needs: [
          { label: 'raw serpent steak', graphics: [0xa421], amount: 1 },
          { label: 'fresh seasoning', graphics: [0x1006], amount: 1 },
        ],
        alsoSkills: [],
        all: true,
        since: 'ej',
        plain: false,
        recipe: 608,
      },
      {
        label: 'bbq dino ribs',
        graphic: 0xa426,
        group: 'Barbecue',
        skill: [45, 95],
        needs: [
          { label: 'raw dino ribs', graphics: [0xa425], amount: 1 },
          { label: 'fresh seasoning', graphics: [0x1006], amount: 1 },
          { label: 'sack of sugar', graphics: [0x1039], amount: 1 },
          { label: 'samuels secret sauce', graphics: [0x099f], amount: 1 },
        ],
        alsoSkills: [],
        all: true,
        since: 'ej',
        plain: false,
        recipe: 609,
      },
      {
        label: 'waku chicken',
        graphic: 0x09b7,
        group: 'Barbecue',
        skill: [45, 95],
        needs: [
          { label: 'raw bird', graphics: [0x09b9], amount: 1 },
          { label: 'dried herbs', graphics: [0x0c42], amount: 1 },
          { label: 'samuels secret sauce', graphics: [0x099f], amount: 1 },
        ],
        alsoSkills: [],
        all: true,
        since: 'ej',
        plain: false,
        recipe: 610,
      },
      // Savage kin paint (creatures/tribal-items.ts), whose skill the data cannot say: at 80 and never failing before
      // Mondain's Legacy, from 55 to 105 from it on.
      ...(
        [
          { skill: [80, 80], until: 'ml' },
          { skill: [55, 105], since: 'ml' },
        ] as const
      ).map((era): Recipe => ({
        label: 'savage kin paint',
        graphic: 0x09ec,
        group: 'Preparations',
        needs: [
          { label: 'open sack of flour', graphics: [0x103a], amount: 1 },
          { label: 'tribal berry', graphics: [0x09d0], amount: 1 },
        ],
        alsoSkills: [],
        all: false,
        plain: true,
        ...era,
      })),
    ],
  },
  // Publish 16's two specializations, of Lord Blackthorn's Revenge's days: an alchemist's and a carpenter's, each learnt from a book.
  Glassblowing: {
    name: 'Glassblowing',
    tools: [],
    // A blowpipe is a quarter staff to look at.
    toolKind: 'blowpipe',
    era: 'lbr',
    sound: 0x2b,
    exceptional: 'less sixty',
    plainUntil: 'sa',
    learnt: { flag: 'glassblowing', skill: 'Alchemy', missing: 1044634 }, // You haven't learned glassblowing.  Perhaps studying a book would help!
    near: { each: [FORGES], missing: 1044628 }, // You must be near a forge to blow glass.
    // From Stygian Abyss on a glassblower mends the glass sword and staff, and writes contracts for it (by an alchemist).
    repairs: 'sa',
    contract: { near: ['alchemist', 'glassblower'], notNear: 1111838, title: 'Glassblower' },
    renamed: {
      'ani small blue flask': 'bubbling blue flask',
      'ani large violet flask': 'bubbling purple flask',
      'ani red ribbed flask': 'bubbling red flask',
      'empty vials w rack': 'empty vials',
      'full vials w rack': 'full vials',
    },
  },
  Masonry: {
    name: 'Masonry',
    tools: [0x12b3],
    era: 'lbr',
    sound: 0x23d,
    exceptional: 'less sixty',
    plainUntil: 'sa',
    learnt: { flag: 'masonry', skill: 'Carpentry', missing: 1044633 }, // You haven't learned masonry.  Perhaps you need to study a book!
    // From Stygian Abyss on a mason mends stone armour and arms, and writes contracts for it (by a carpenter), and enhances them with coloured granite.
    repairs: 'sa',
    contract: { near: ['carpenter', 'stonecrafter'], notNear: 1061135, title: 'Stonecrafter' },
    enhances: 'sa',
    renamed: { 'statue pegasus south': 'pegasus statuette' },
  },
};

/** The modified clockwork assemblies by how many void essences each takes, and all three. */
const ASSEMBLY_BY_ESSENCES: Readonly<Record<number, string>> = {
  1: 'leather wolf assembly',
  2: 'clockwork scorpion assembly',
  3: 'vollem assembly',
};
const MECHANICAL_ASSEMBLIES: readonly string[] = Object.values(ASSEMBLY_BY_ESSENCES);
const BLANK_SCROLLS = [0x0ef3, 0x0e34];
/**
 * What a scribe makes of the data's own recipes beside those of recipe
 * scrolls, from Stygian Abyss on, by label, and what each is called here: the
 * gargoyle books of a hundred and two hundred pages (game/items/books.ts), a blank
 * scroll of wood pulp, and the scroll binder of wood pulp, which binds
 * scrolls of power, stat scrolls and scrolls of transcendence
 * (crafting/scroll-binder.ts). (The mysticism book and scrolls are written
 * below.)
 */
/** How near a soul forge must stand to alter at it: two paces, as the game asks of the thing altered (its craft window asked one). */
const ALTER_RANGE = 2;
const INSCRIPTION_FROM_DATA: Readonly<Record<string, string>> = {
  'blank scroll': 'blank scroll',
  'gargoyle book100': 'gargoyle book (100 pages)',
  'gargoyle book200': 'gargoyle book (200 pages)',
  'scroll binder deed': 'scroll binder',
  // High Seas' Treasures of Doom (Publish 87), whose antique documents kit a failure keeps (KEPT_ON_FAILURE).
  'prophetic manuscript': 'prophetic manuscript',
};
/** What is made by the handful, by its recipe: a blank scroll of wood pulp is five, from Stygian Abyss (the Treasures of Khaldun's page: "5 scrolls from each woodpulp"). */
const MADE_BY_THE_HANDFUL: Readonly<Record<string, number>> = { 'blank scroll': 5 };
/** What a failed attempt never wastes: the Treasures of Doom's antique documents kit ("if the craft fails, the antique documents kit will not be consumed"), and a runebook's rune. */
const KEPT_ON_FAILURE: ReadonlySet<string> = new Set(['antique documents kit', 'unmarked runes']);
/** A necromancer's reagents. */
const [BAT_WING, GRAVE_DUST, DAEMON_BLOOD, NOX_CRYSTAL, PIG_IRON] = [
  0x0f78, 0x0f8f, 0x0f7d, 0x0f8e, 0x0f8a,
];
/** The necromancer's scrolls, in the order of the spells from 101: the spell, its mana, the least Inscription, its reagents. */
const NECRO_SCROLLS: readonly (readonly [string, number, number, readonly number[]])[] = [
  ['animate dead', 23, 39.6, [GRAVE_DUST, DAEMON_BLOOD]],
  ['blood oath', 13, 19.6, [DAEMON_BLOOD]],
  ['corpse skin', 11, 19.6, [BAT_WING, GRAVE_DUST]],
  ['curse weapon', 7, 19.6, [PIG_IRON]],
  ['evil omen', 11, 19.6, [BAT_WING, NOX_CRYSTAL]],
  ['horrific beast', 11, 39.6, [BAT_WING, DAEMON_BLOOD]],
  ['lich form', 23, 69.6, [GRAVE_DUST, DAEMON_BLOOD, NOX_CRYSTAL]],
  ['mind rot', 17, 29.6, [BAT_WING, DAEMON_BLOOD, PIG_IRON]],
  ['pain spike', 5, 19.6, [GRAVE_DUST, PIG_IRON]],
  ['poison strike', 17, 49.6, [NOX_CRYSTAL]],
  ['strangle', 29, 64.6, [DAEMON_BLOOD, NOX_CRYSTAL]],
  ['summon familiar', 17, 29.6, [BAT_WING, GRAVE_DUST, DAEMON_BLOOD]],
  ['vampiric embrace', 23, 98.6, [BAT_WING, NOX_CRYSTAL, PIG_IRON]],
  ['vengeful spirit', 41, 79.6, [BAT_WING, GRAVE_DUST, PIG_IRON]],
  ['wither', 23, 59.6, [GRAVE_DUST, NOX_CRYSTAL, PIG_IRON]],
  ['wraith form', 17, 19.6, [NOX_CRYSTAL, PIG_IRON]],
  ['exorcism', 40, 79.6, [NOX_CRYSTAL, GRAVE_DUST]],
];
/**
 * How many properties a scribe's spellbook may have, by their Magery, and how
 * strong: the property counts (each count as often as it stands in its
 * list) and intensities.
 */
const BOOK_TIERS: readonly (readonly [number, readonly number[], readonly [number, number]])[] = [
  [
    120,
    [...Array(21).fill(0), ...Array(15).fill(1), ...Array(10).fill(2), ...Array(6).fill(3)],
    [55, 75],
  ],
  [
    110,
    [...Array(15).fill(0), ...Array(10).fill(1), ...Array(6).fill(2), ...Array(3).fill(3)],
    [55, 75],
  ],
  [100, [...Array(10).fill(0), ...Array(6).fill(1), ...Array(3).fill(2), 3], [55, 75]],
  [90, [...Array(6).fill(0), 1, 1, 1, 2], [25, 45]],
  [80, [0, 0, 0, 1], [0, 15]],
];
const BOTTLE = 0x0f0e;
/** The layer a hat is worn on. */
const HELM = 6;
const CIRCLES = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
const SCROLL_MANA = [4, 6, 9, 11, 14, 20, 40, 50];
/** The least Inscription a mage's scroll of each circle takes; it never fails fifty points on. */
const SCROLL_LEAST = [-25, -10.8, 3.5, 17.8, 32.1, 46.4, 60.7, 75];
/** What may stand in for what: wood is wood whether or not it has been sawn, and so with cloth and hides. */
const AS_GOOD_AS: readonly (readonly number[])[] = [
  [0x1bd7, 0x1bda, 0x1bdd, 0x1be0],
  [0x1766, 0x1767, 0x175d, 0x175e, 0x175f, 0x1760, 0x1761, 0x1762, 0x1763, 0x1764, 0x1765, 0x1768],
  [0x1081, 0x1082, 0x1079, 0x1078],
  // Sand: its pile either way it lies, and the look it was drawn again in for Stygian Abyss's client.
  [0x11ea, 0x11eb, 0x423a],
  SAPPHIRE_LOOKS,
];

const INGOTS = 0x1bf2;
const LEATHER_GRAPHICS = [0x1081, 0x1082, 0x1079, 0x1078];
const GRANITE = 0x1779;
/** Wood, sawn or not. */
const WOOD_GRAPHICS = [0x1bd7, 0x1bda, 0x1bdd, 0x1be0];
/** The fishing pole, the one thing of wood not arms that a wood gives properties. */
const FISHING_POLES = [0x0dbf, 0x0dc0];
/** The properties that are had or not, not by so much. */
const WOOD_FLAGS = ['spellChanneling', 'mageArmour'];
/** The layer a shield is carried on. */
const SHIELD_LAYER = 2;
/** The sorts of material that come in more than one: a smith's metal, a tailor's leather, a mason's granite, a carpenter's or bowyer's wood. */
type Sort = 'metal' | 'leather' | 'stone' | 'wood';
/** The sort of one thing a recipe needs, by its graphics, if it is of a sort that comes in more than one; wood only where the coloured woods are worked (`woods`). */
const needSortOf = (graphics: readonly number[], woods: boolean): Sort | undefined =>
  graphics.includes(INGOTS)
    ? 'metal'
    : graphics.some((graphic) => LEATHER_GRAPHICS.includes(graphic))
      ? 'leather'
      : graphics.includes(GRANITE)
        ? 'stone'
        : woods && graphics.some((graphic) => WOOD_GRAPHICS.includes(graphic))
          ? 'wood'
          : undefined;
/**
 * The sort of material a recipe is worked in, if it is one that comes in
 * more than one: wood first where the coloured woods are worked (the iron of
 * a carpenter's forge deed is then plain iron), then metal by its ingots,
 * leather by its hides, stone by its granite.
 */
/** What the crafting window calls a recipe: the client's words for it where the content has them, else its label. */
const wordsOf = (recipe: Recipe): number | string => recipe.nameCliloc ?? recipe.label;
const recipeSortOf = (recipe: Recipe, woods: boolean): Sort | undefined => {
  const sorts = recipe.needs.map((need) => needSortOf(need.graphics, woods));
  if (sorts.includes('wood')) return 'wood';
  return (['metal', 'leather', 'stone'] as const).find((sort) => sorts.includes(sort));
};
/** The colours a sort comes in: granite in every metal's. */
const choicesOf = (sort: Sort): readonly Material[] =>
  sort === 'leather' ? LEATHERS : sort === 'wood' ? WOODS : METALS;
/** What is said to one without the skill to work a material: the client's words for stone and wood. */
const NO_IDEA: Readonly<Record<Sort, string>> = {
  metal: 'You have no idea how to work this metal.',
  leather: 'You have no idea how to work this leather.',
  stone: 'You have no idea how to work this stone.',
  wood: 'You cannot work this strange and unusual wood.', // 1072652
};

/** A recipe as it is offered: scrolls also say which spell they are of; some things are finished off once made. */
interface Offer extends Recipe {
  /** What is made, by graphic, where it is not what the list shows: a runebook before Age of Shadows, shown as it looks then (a spellbook's look) but made a runebook. */
  makes?: number;
  needs: readonly Need[];
  spell?: number;
  /** The mana the writing of a scroll takes, where it is not its circle's. */
  mana?: number;
  made?(thing: Thing, by: Being): void;
}

/** What this system offers under the name "crafting". */
export interface Crafting {
  /** The trade a tool opens, by the name the data has it under; nothing for what is no tool. */
  tradeOf(tool: Thing): string | undefined;
  /** Opens a trade's list to someone holding one of its tools. */
  open(by: Being, tool: Thing): void;
  /** What a trade makes, scrolls included. */
  recipes(trade: string): readonly Recipe[];
  /** How likely someone is to make a thing, from 0 to 1: nothing at all below the least skill it asks. */
  chance(by: Being, trade: string, recipe: Recipe): number;
  /**
   * How likely someone is to make a thing exceptional, as the trade works it out from the chance of making it before
   * that is held to certainty: above 1 where it is sure, 0 or below where there is no chance (and for what is never
   * exceptional). What a bulk order asking for exceptional things is offered by (game/features/bulk-orders).
   */
  exceptionalChance(by: Being, trade: string, recipe: Recipe): number;
  /** Whether someone has the skill to try a thing at all: as much of every skill it takes as it asks (staff always). */
  canTry(by: Being, trade: string, recipe: Recipe): boolean;
  /** Whether someone may make a thing that must be learnt from a recipe scroll: they have learnt it, it needs none in this era, or they are staff. */
  knows(by: Being, recipe: Recipe): boolean;
  /** Has someone try to make a thing, with a tool, as if they had chosen it from the list. */
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  /** Has a smith try to mend something. */
  repair(by: Being, tool: Thing, thing: Thing): void;
  /** Has a tinker try to mend a golem or a clockwork creature with their tools and ingots. */
  mendCreature(by: Being, tool: Thing, creature: Being): void;
  /** From Time of Legends: a tool's menu, its Toggle Repair Mode. */
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  /** Has a smith melt arms or armour of metal back into ingots. */
  resmelt(by: Being, tool: Thing, thing: Thing): void;
  /** Whether a thing is arms or armour of metal a smith melts down. */
  meltable(thing: Thing): boolean;
  /** Melts a thing down as a smith does, with no tool, place or words asked (a salvage bag's): 'unskilled' for a metal the one melting does not know, 'no' for what is not of metal. */
  meltDown(by: Being, thing: Thing): 'melted' | 'unskilled' | 'no';
  /** From Age of Shadows on: has a smith try to enhance arms or armour with the coloured metal they work in; from Mondain's Legacy on a tailor too, with coloured leather. */
  enhance(by: Being, tool: Thing, thing: Thing): void;
  /** Someone has used a repair service contract: if they may, they are asked what to mend with it. */
  useContract(contract: Thing, by: Being): void;
  /** A repair bench mends something of someone's by a trade at a skill: whether it was tried. */
  benchMend(by: Being, trade: string, thing: Thing, skill: number): boolean;
  /** From Stygian Abyss on: has someone alter a thing into a gargoyle's, with a tool of a trade that alters (a grandmaster at a soul forge), or with an alter service contract. */
  alter(by: Being, means: { tool: Thing } | { contract: Thing }, thing: Thing): void;
  /** Someone has used an alter service contract: if they may, they are asked what to alter with it. */
  useAlterContract(contract: Thing, by: Being): void;
  /** What a trade alters a thing into in this era, if it alters it. */
  alterationOf(tradeName: string, thing: Thing): Alteration | undefined;
  /**
   * Lets a shard's own script change a making of a number (MAKE NUMBER, MAKE MAX) for those it
   * chooses; nothing given, the game's own again. Only one script's at a time: the last given.
   */
  helpRuns(help: RunHelp | undefined): void;
  /** What `helpRuns` was last given: asked at each turn of a making, so one begun before a reload follows the help as it is now. */
  helpingRuns(): RunHelp | undefined;
}

/** What a shard's own script may change about a making of a number, each for one maker. */
export interface RunHelp {
  /** The most MAKE NUMBER takes from them (the game's, and anything less: 100; never more than 9999). */
  most?(by: Being): number;
  /**
   * Where the tool of their making wears out, another to go on with (nothing: it stops, as in the
   * game). Only one that FITS is taken: a tool of the same trade on them, not a craft station, not
   * waiting to recharge, not set to repair, one the shard's rules let them use, runic of the worn
   * one's material if that was runic (else not runic at all), and of a skill bonus (an ancient
   * smithy hammer) only if that was. A tool gone any other way stops it still.
   */
  nextTool?(by: Being, tradeName: string, fits: (thing: Thing) => boolean): Thing | undefined;
}

/** What the magic-items system offers, as far as a runic tool asks it. */
interface MagicItems {
  kindOf(thing: Thing): 'weapon' | 'ranged' | 'armour' | 'shield' | 'jewel' | undefined;
  enchant(
    thing: Thing,
    kind: string,
    magic: { properties: number; intensity: readonly [number, number] },
    luck?: number,
    crafted?: boolean,
  ): void;
}
/** The same before Age of Shadows: it names a thing by its magic. */
interface OldMagicItems {
  name?(thing: Thing): void;
}

// ---- the trade's windows (_craft-gump.ts) -------------------------------------------

/**
 * Whether a maker's mark goes on what a grandmaster makes exceptional, kept
 * for each trade: always, never, or asked each time (the game's MARK ITEM,
 * DO NOT MARK and PROMPT FOR MARK, its words 1044017 to 1044019 in this
 * order).
 */
const MARK_CHOICES = ['mark', 'do not mark', 'ask'] as const;
type MarkChoice = (typeof MARK_CHOICES)[number];

/**
 * Kept on a tool a making of a number went on with in place of a worn one (`helpRuns`): from then
 * on, whatever it is used for, it is held to the shard's rules on using it, through reloads too.
 */
const SWAPPED_IN = 'craftSwappedIn';

/** The trades whose window has the maker's mark to choose, as the game's do; any other's grandmaster always marks. */
const MARKING_TRADES: ReadonlySet<string> = new Set([
  'Blacksmithy',
  'BowFletching',
  'Carpentry',
  'Inscription',
  'Masonry',
  'Tailoring',
  'Tinkering',
]);

/** Each trade's window's title, in the client's words ("<CENTER>BLACKSMITHING MENU</CENTER>"); any other's is its name. */
const TRADE_TITLES: Readonly<Record<string, number>> = {
  Alchemy: 1044001,
  Blacksmithy: 1044002,
  Cooking: 1044003,
  Carpentry: 1044004,
  Tailoring: 1044005,
  BowFletching: 1044006,
  Tinkering: 1044007,
  Cartography: 1044008,
  Inscription: 1044009,
  Masonry: 1044500,
  Glassblowing: 1044622,
};

/**
 * The client's words for each material of a sort, the plain one first, as
 * the window lists them with how much is carried ("IRON (~1_AMT~)"): the
 * metals, the leathers and hides, the woods, and granite (plain, then of
 * each metal's colour).
 */
const MATERIAL_CLILOCS: Readonly<Record<Sort, readonly number[]>> = {
  metal: [1044022, 1044023, 1044024, 1044025, 1044026, 1044027, 1044028, 1044029, 1044030],
  leather: [1049150, 1049151, 1049152, 1049153],
  wood: [1072643, 1072644, 1072645, 1072646, 1072647, 1072648, 1072649],
  stone: [1044525, 1044023, 1044024, 1044025, 1044026, 1044027, 1044028, 1044029, 1044030],
};
/** What is said, in the window, to one choosing a material they have not the skill to work: the client's words. */
const CANNOT_WORK: Readonly<Record<Sort, number>> = {
  metal: 1044268, // You cannot work this strange and unusual metal.
  leather: 1049311, // You cannot work this strange and unusual leather.
  wood: 1072652, // You cannot work this strange and unusual wood.
  stone: 1044527, // You cannot work this strange and unusual stone.
};
/** A smith's second list of materials, a dragon's scales: each colour, and the client's words for how much of it is carried. */
const SCALE_CHOICES: readonly { colour: string; cliloc: number }[] = [
  { colour: 'red', cliloc: 1060875 },
  { colour: 'yellow', cliloc: 1060876 },
  { colour: 'black', cliloc: 1060877 },
  { colour: 'green', cliloc: 1060878 },
  { colour: 'white', cliloc: 1060879 },
  { colour: 'blue', cliloc: 1060880 },
];
/** The one sort of material each trade works in many colours. Of any other sort (a carpenter's ingots, the leather of a tinker's bola) it uses the plain. */
const TRADE_SORTS: Readonly<Record<string, Sort>> = {
  Blacksmithy: 'metal',
  Tinkering: 'metal',
  Tailoring: 'leather',
  Masonry: 'stone',
  Carpentry: 'wood',
  BowFletching: 'wood',
};
/** A smith's armour before Stygian Abyss, which put its three groups together as Metal Armor: each by the client's words. */
const OLD_ARMOUR_GROUPS: Readonly<Record<string, number>> = {
  Ringmail: 1011076,
  Chainmail: 1011077,
  Platemail: 1011078,
};
/** What a sort of material is, by its graphics: for counting what is carried. */
const SORT_GRAPHICS: Readonly<Record<Sort, readonly number[]>> = {
  metal: [INGOTS],
  leather: LEATHER_GRAPHICS,
  stone: [GRANITE],
  wood: WOOD_GRAPHICS,
};

/** What a trade's window shows on its right, kept for each trade while its maker is in the game: a group by its place, or the last ten. */
type Shown = number | 'last ten';

/** The groups of a carpenter's that may be exceptional though neither arms nor clothing: instruments in every era, and from Time of Legends furniture and containers. */
const INSTRUMENT_GROUP = 'Instruments';
const FURNITURE_GROUPS: readonly string[] = ['Furniture', 'Containers'];
/** A shovel: a tool of gathering, of fifty uses, which a tinker makes. */
const SHOVELS = [0x0f39, 0x0f3a];
/** The clippers, a tool of its own (staining.ts), and scissors: what else a tinker makes that may be exceptional as a tool. */
const OTHER_TOOLS = [0x0dfc, 0x0dfd, 0x0f9e, 0x0f9f];

export default system(
  'crafting',
  ({ engine, settings, provide, use }) => {
    /** How many of something a recipe needs: some need fewer from Age of Shadows on (a faction's trap, of silver). */
    const amountOf = (need: { amount: number; aosAmount?: number }): number =>
      need.aosAmount !== undefined && engine.era.atLeast('aos') ? need.aosAmount : need.amount;
    const mine = settings({
      toolUses: {
        label: 'Uses a tool has',
        help: 'A tool is the worse for each thing tried with it, and worn out after this many. One a tinker makes has from half to one and a half times this many (twice that where exceptional). Tools already in use keep what they have left.',
        type: 'number',
        default: 50,
        min: 1,
        max: 10000,
      },
      makingSeconds: {
        label: 'Time it takes to make a thing',
        type: 'number',
        default: 2.5,
        min: 0.5,
        max: 30,
        step: 0.5,
        unit: 'seconds',
      },
      wastePercent: {
        label: 'Materials lost when a thing fails',
        help: 'Of what the thing takes. Never less than one of each.',
        type: 'number',
        default: 50,
        min: 0,
        max: 100,
        unit: '%',
      },
      exceptionalArmour: {
        label: 'How much better exceptional armour is',
        help: 'Added to its rating when it is made. Armour already made keeps what it was given.',
        type: 'number',
        default: 8,
        min: 0,
        max: 50,
        unit: 'points',
      },
    });

    const between = (min: number, max: number): number =>
      min + Math.floor(Math.random() * (max - min + 1));
    /** A veteran's craft station (game/features/veteran-rewards/addons.ts) is its trade's tool, standing in a house. */
    const stationTrade = (tool: Thing): string | undefined =>
      typeof tool.data['stationTrade'] === 'string' ? tool.data['stationTrade'] : undefined;
    const tradeOf = (tool: Thing): string | undefined =>
      tool.kind === PROSPECTORS_TOOL ||
      tool.name === PROSPECTORS_TOOL ||
      tool.name === `a ${PROSPECTORS_TOOL}`
        ? undefined
        : tradeOfTool(tool);
    const tradeOfTool = (tool: Thing): string | undefined =>
      stationTrade(tool) ??
      Object.keys(WORKSHOPS).find(
        (name) => tool.kind !== undefined && WORKSHOPS[name]?.toolKind === tool.kind,
      ) ??
      Object.keys(WORKSHOPS).find((name) => WORKSHOPS[name]?.tools.includes(tool.graphic));

    /** What a scroll takes is what its spell takes, with a blank scroll to write it on: by the spell's circle, as pre-AOS inscription has it. */
    function scrolls(): Offer[] {
      return engine.spells().flatMap((spell): Offer[] => {
        const graphic = client.scrolls[spell.id - 1];
        const circle = spell.script.circle;
        if (graphic === undefined || spell.id > 64 || spell.reagents.length === 0) return [];
        const least = SCROLL_LEAST[circle - 1] ?? 75;
        return [
          {
            label: `${spell.name} scroll`,
            // The spell's name (Reactive Armor 1044381 ... Summon Water Elemental 1044444) and its circle (First Circle 1044369 ...).
            nameCliloc: 1044381 + spell.id - 1,
            graphic,
            group: `${CIRCLES[circle - 1] ?? 'Eighth'} circle`,
            groupCliloc: 1044369 + Math.min(7, Math.max(0, circle - 1)),
            skill: [least, Math.round((least + 50) * 10) / 10],
            needs: [
              { label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 1 },
              ...spell.reagents.map((reagent) => ({
                label: 'reagents',
                graphics: [reagent],
                amount: 1,
              })),
            ],
            alsoSkills: [],
            all: false,
            plain: true,
            spell: spell.id,
          },
        ];
      });
    }

    /**
     * The runebook: eight blank scrolls, a
     * recall scroll, a gate travel scroll and a recall rune that is not
     * marked (which a failure never wastes), from 45 to 95 Inscription; it
     * holds six charges (seven where it comes out exceptional), one more for
     * every thirty of its scribe's skill, at most ten (twice that from
     * Samurai Empire on), and is made empty. Before
     * Age of Shadows it is shown, and made, in a spellbook's look (game/magic/runebook.ts).
     */
    const RUNEBOOK: Offer = {
      label: 'runebook',
      nameCliloc: 1041267,
      graphic: 0x22c5,
      group: 'Other',
      groupCliloc: 1044294,
      skill: [45, 95],
      alsoSkills: [],
      all: false,
      plain: true,
      needs: [
        { label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 8 },
        { label: 'recall scrolls', graphics: [client.scrolls[31] ?? 0x1f4c], amount: 1 },
        { label: 'gate travel scrolls', graphics: [client.scrolls[51] ?? 0x1f60], amount: 1 },
        { label: 'unmarked runes', graphics: RUNES, amount: 1 },
      ],
      made(book, by) {
        // A fine one, by a scribe's chance of the exceptional (sixty points under the chance of making it, not held to
        // certainty first: half at a hundred), holds a charge more.
        const skill = by.skill('Inscription');
        const inscription = WORKSHOPS['Inscription']!;
        const fine =
          exceptionalChance(
            by,
            inscription,
            skill,
            rawChance(by, 'Inscription', RUNEBOOK),
            'Inscription',
          ) > Math.random();
        if (fine) book.set('quality', 'exceptional');
        const most = Math.min(10, 5 + (fine ? 2 : 1) + Math.floor(skill / 30));
        book.set('maxCharges', engine.era.atLeast('se') ? most * 2 : most);
        book.set('charges', 0);
        book.set('maker', by.name);
        // Blessed, and of a runebook's weight, as one made any other way (game/magic/runebook.ts).
        book.set('blessed', true);
        book.set('weight', engine.era.atLeast('se') ? 1 : 3);
        // Before Age of Shadows, in a spellbook's look, a runebook still (game/magic/runebook.ts).
        if (!engine.era.atLeast('aos')) engine.setGraphic(book, OLD_RUNEBOOK);
        // In its own colour, as every runebook is.
        if (book.hue === 0) book.setHue(0x461);
      },
    };

    /**
     * A bulk order book, from Age of Shadows on: ten blank scrolls, 65 to 115 Inscription, made
     * empty (game/features/bulk-orders/books.ts).
     */
    const BULK_ORDER_BOOK: Offer = {
      label: 'bulk order book',
      nameCliloc: 1028793,
      graphic: 0x2259,
      group: 'Other',
      groupCliloc: 1044294,
      skill: [65, 115],
      alsoSkills: [],
      all: false,
      plain: true,
      needs: [{ label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 10 }],
    };

    /**
     * A necromancer's scrolls, from Samurai Empire on: each from its least
     * skill to a point more, with its own mana and the necromancer's
     * reagents, on a blank scroll, from a necromancer's book that holds it.
     */
    function necromancerScrolls(): Offer[] {
      return NECRO_SCROLLS.flatMap(([name, mana, least, reagents], index): Offer[] => {
        const spell = 101 + index;
        // Only what the game has a spell for: a shard without Exorcism's script has no scroll of it.
        if (!engine.spell(spell)) return [];
        return [
          {
            label: `${name} scroll`,
            nameCliloc: 1060509 + index, // Animate Dead ... Exorcism
            graphic: 0x2260 + index,
            group: 'Necromancy',
            groupCliloc: 1061677, // Spells of Necromancy
            skill: [least, least + 1],
            needs: [
              ...reagents.map((reagent) => ({
                label: 'reagents',
                graphics: [reagent],
                amount: 1,
              })),
              { label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 1 },
            ],
            alsoSkills: [],
            all: false,
            plain: true,
            spell,
            mana,
          },
        ];
      });
    }

    /**
     * A mystic's scrolls, from Stygian Abyss on: each from the least skill a
     * mage's scroll of its circle takes to a point more, with its circle's
     * mana and its spell's reagents, on a blank scroll, from a mystic's book
     * that holds it.
     */
    function mysticScrolls(): Offer[] {
      return engine.spells().flatMap((spell): Offer[] => {
        if (spell.id < 678 || spell.id > 693) return [];
        const circle = spell.script.circle;
        const least = Math.max(0, Math.trunc((-25 + (100 / 7) * (circle - 1)) * 10) / 10);
        return [
          {
            label: `${spell.name.toLowerCase()} scroll`,
            nameCliloc: 1031678 + spell.id - 678, // Nether Bolt ... Rising Colossus
            graphic: 0x2d9e + spell.id - 678,
            group: 'Mysticism',
            groupCliloc: 1111671, // Spells of Mysticism
            skill: [least, least + 1],
            needs: [
              ...spell.reagents.map((reagent) => ({
                label: 'reagents',
                graphics: [reagent],
                amount: 1,
              })),
              { label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 1 },
            ],
            alsoSkills: [],
            all: false,
            plain: true,
            spell: spell.id,
            mana: SCROLL_MANA[circle - 1] ?? 50,
          },
        ];
      });
    }

    /** A necromancer's book, from Mondain's Legacy on: ten blank scrolls, 50 to 100 Inscription, made empty; Time of Legends' scribes' bulk orders ask for it. */
    const NECROMANCER_BOOK_RECIPE: Offer = {
      label: 'necromancer spellbook',
      nameCliloc: 1074909,
      graphic: 0x2253,
      group: 'Other',
      groupCliloc: 1044294,
      skill: [50, 100],
      alsoSkills: [],
      all: false,
      plain: true,
      needs: [{ label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 10 }],
      made(book, by) {
        engine.setSpells(book, []);
        blessBook(book);
        book.set('maker', by.name);
      },
    };

    /** A mystic's book, from Stygian Abyss on: ten blank scrolls, 50 to 100 Inscription, made empty. */
    const MYSTIC_BOOK_RECIPE: Offer = {
      label: 'mysticism book',
      nameCliloc: 1031677,
      graphic: 0x2d9d,
      group: 'Other',
      groupCliloc: 1044294,
      skill: [50, 100],
      alsoSkills: [],
      all: false,
      plain: true,
      needs: [{ label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 10 }],
      made(book, by) {
        engine.setSpells(book, []);
        blessBook(book);
        book.set('maker', by.name);
      },
    };

    /**
     * A spellbook, from Samurai Empire on: ten blank scrolls, 50 to 126
     * Inscription, made empty. A scribe of 80 Magery or more may give it
     * properties: how many by
     * chance and how strong by their Magery (adept, master, grandmaster,
     * elder, legendary), of what a spellbook may have (game/items/magic-items.ts).
     */
    const SPELLBOOK_RECIPE: Offer = {
      label: 'spellbook',
      nameCliloc: 1023834,
      graphic: 0x0efa,
      group: 'Other',
      groupCliloc: 1044294,
      skill: [50, 126],
      alsoSkills: [],
      all: false,
      plain: true,
      needs: [{ label: 'blank scrolls', graphics: BLANK_SCROLLS, amount: 10 }],
      made(book, by) {
        engine.setSpells(book, []);
        blessBook(book);
        book.set('maker', by.name);
        // By the scribe's own Magery, not what is worn adds to it.
        const magery = by.baseSkill('Magery');
        const tier = BOOK_TIERS.find(([least]) => magery >= least);
        if (!tier) return;
        const [, counts, intensity] = tier;
        let count = counts[Math.floor(Math.random() * counts.length)] ?? 0;
        // From Time of Legends the spellbook improvement talisman worn gives one more (game/items/talismans.ts).
        if (
          use<{ spendCraftCharge?(by: Being, trade: string, what: 'spellbook'): boolean }>(
            'talismans',
          )?.spendCraftCharge?.(by, 'Inscription', 'spellbook') === true
        )
          count += 1;
        if (count > 0)
          use<MagicItems>('magic-items')?.enchant(
            book,
            'spellbook',
            { properties: count, intensity },
            0,
            true,
          );
      },
    };

    const tradeNamed = (name: string): Trade | undefined => {
      if (name === 'Inscription')
        return {
          skill: 'Inscription',
          chanceAtMin: 0,
          recipes: [
            ...scrolls(),
            ...(engine.era.atLeast('se') ? necromancerScrolls() : []),
            engine.era.atLeast('aos')
              ? RUNEBOOK
              : { ...RUNEBOOK, graphic: OLD_RUNEBOOK, makes: RUNEBOOK.graphic },
            ...(engine.era.atLeast('aos') && engine.named(BULK_ORDER_BOOK.label)?.kind
              ? [BULK_ORDER_BOOK]
              : []),
            ...(engine.era.atLeast('se') ? [SPELLBOOK_RECIPE] : []),
            ...(engine.era.atLeast('ml') ? [NECROMANCER_BOOK_RECIPE] : []),
            ...(engine.era.atLeast('sa') ? [...mysticScrolls(), MYSTIC_BOOK_RECIPE] : []),
            // From Mondain's Legacy on, what a scribe learns from a recipe scroll: Scrapper's Compendium. From Stygian
            // Abyss on, the gargoyle books and a blank scroll of wood pulp.
            ...(engine.crafts()['Inscription']?.recipes ?? [])
              .filter(
                (recipe) =>
                  (recipe.recipe !== undefined ||
                    INSCRIPTION_FROM_DATA[recipe.label] !== undefined) &&
                  (recipe.since === undefined || engine.era.atLeast(recipe.since)) &&
                  (recipe.until === undefined || !engine.era.atLeast(recipe.until)),
              )
              .map((recipe) => {
                const label = INSCRIPTION_FROM_DATA[recipe.label];
                return label ? { ...recipe, label, plain: true } : recipe;
              }),
          ],
        };
      const trade = engine.crafts()[name];
      const workshop = WORKSHOPS[name];
      // A trade of a later day than the shard's is none here.
      if (workshop?.era && !engine.era.atLeast(workshop.era)) return undefined;
      if (!trade || !workshop) return trade;
      const extra = [...(workshop.extra ?? []), ...(workshop.alsoFrom?.(trade.recipes) ?? [])];
      const recipes = [
        ...extra.filter((one) => !trade.recipes.some((r) => r.label === one.label)),
        ...trade.recipes.map((recipe) => {
          const label = workshop.relabel?.(recipe) ?? workshop.renamed?.[recipe.label];
          const skill = workshop.skills?.[recipe.label];
          const amounts = workshop.amounts?.[recipe.label];
          const own = workshop.needs?.[recipe.label];
          const named =
            label || own
              ? { ...recipe, ...(label ? { label } : {}), ...(own ? { needs: own } : {}) }
              : recipe;
          const counted = amounts
            ? {
                ...named,
                needs: named.needs.map((need) =>
                  amounts[need.label] !== undefined
                    ? { ...need, amount: amounts[need.label]! }
                    : need,
                ),
              }
            : named;
          return skill ? { ...counted, skill: [skill[0], skill[1]] as [number, number] } : counted;
        }),
      ]
        .filter((recipe) => !workshop.leaveOut?.includes(recipe.label))
        .filter((recipe) => {
          const since = workshop.since?.[recipe.label] ?? recipe.since;
          return (
            (since === undefined || engine.era.atLeast(since)) &&
            (recipe.until === undefined || !engine.era.atLeast(recipe.until))
          );
        })
        // A deed is for something the game places (game/housing/addons.ts, game/features/factions/index.ts): one for something it does not know is no use to make.
        .filter(
          (recipe) =>
            !recipe.label.endsWith(' deed') || engine.named(recipe.label)?.kind !== undefined,
        )
        .map((recipe) =>
          (workshop.plain ||
            (workshop.plainUntil !== undefined && !engine.era.atLeast(workshop.plainUntil)) ||
            workshop.neverExceptional?.includes(recipe.label)) &&
          !recipe.plain
            ? { ...recipe, plain: true }
            : recipe,
        );
      return { ...trade, recipes };
    };

    // ---- materials ------------------------------------------------------------

    /** Whether a trade works the coloured woods: a carpenter's and a bowyer's, from Mondain's Legacy on. */
    const worksWoods = (tradeName: string): boolean =>
      WORKSHOPS[tradeName]?.woods === true && engine.era.atLeast('ml');
    /** The sort of material a recipe is worked in, in a trade (recipeSortOf). */
    const sortOf = (recipe: Recipe, tradeName: string): Sort | undefined => {
      const sort = recipeSortOf(recipe, worksWoods(tradeName));
      return sort === TRADE_SORTS[tradeName] ? sort : undefined;
    };
    /** The colour of a dragon's scales a smith works in: the one chosen, or red. */
    const scalesOf = (by: Being): string =>
      SCALE_CHOICES.find((one) => one.colour === by.data['craft scales'])?.colour ??
      SCALE_CHOICES[0]!.colour;

    /** The metal, leather, granite or wood someone works in, of a sort: their choice, or the plain one (nothing). Leathers but plain are of Age of Shadows, woods of Mondain's Legacy. */
    function workingIn(by: Being, sort: Sort | undefined): Material | undefined {
      if (!sort) return undefined;
      const chosen = materialNamed(by.data[`craft ${sort}`] as string | undefined);
      if (chosen?.sort === 'leather' && !engine.era.atLeast('aos')) return undefined;
      if (chosen?.sort === 'wood' && !engine.era.atLeast('ml')) return undefined;
      return chosen && choicesOf(sort).includes(chosen) ? chosen : undefined;
    }

    /**
     * Every pile of something in a pack, however deep, counting what is as
     * good. Of ingots, leather, granite and (for a trade that works the
     * coloured woods, `woods`) wood, only those of the material being worked
     * where it is of their sort, and otherwise the plain ones: plain iron for
     * a carpenter's forge deed of oak. Where a need has a test of its own
     * (`accept`), only what passes it.
     */
    function piles(
      by: Being,
      graphics: readonly number[],
      material?: Material,
      label?: string,
      woods = false,
      colour?: string,
      accept?: (thing: Thing) => boolean,
    ): Thing[] {
      // Where a scripted kind is named (an unbaked apple pie, not any unbaked pie), only that kind will do.
      const named = label ? engine.named(label) : undefined;
      const kind = named?.kind;
      // Where a plain thing is named (crushed glass), a thing of a kind of its own drawn alike is not it: coffee grounds.
      const plain = named !== undefined && kind === undefined;
      const otherKind = (thing: Thing): boolean =>
        thing.kind !== undefined &&
        thing.kind !== label &&
        engine.named(thing.kind)?.kind !== undefined;
      const wanted = new Set(graphics);
      for (const alike of AS_GOOD_AS)
        if (alike.some((graphic) => wanted.has(graphic)))
          for (const graphic of alike) wanted.add(graphic);
      const needSort = needSortOf(graphics, woods);
      const sorted = needSort !== undefined;
      const want =
        material && needSort && choicesOf(needSort).includes(material) ? material : undefined;
      // A dragon's scales of one colour: by the pile's colour alone, scales of no colour being of any.
      const scales = colour !== undefined && colour in DRAGON_SCALES && graphics.includes(SCALES);
      const found: Thing[] = [];
      const search = (container: Thing): void => {
        for (const thing of container.contents()) {
          if (scales) {
            const its = scaleColourOf(thing);
            if (!thing.questItem && (its === colour || its === 'plain')) found.push(thing);
            else if (thing.graphic !== SCALES) search(thing);
            continue;
          }
          // A rune that is marked is a way to somewhere, and never a material.
          if (RUNES.includes(thing.graphic) && engine.markOf(thing) !== undefined) continue;
          if (wanted.has(thing.graphic)) {
            // Of a material that comes in colours, the colour is what counts: dull copper granite is granite to a mason working dull copper.
            // What is marked for a quest is kept for it (game/quests/ml-quests.ts).
            if (
              !thing.questItem &&
              (!sorted || materialOf(thing)?.name === want?.name) &&
              (kind === undefined || sorted || thing.kind === kind || olderArtifact(thing, kind)) &&
              !(plain && !sorted && otherKind(thing)) &&
              // Of Stygian Abyss's things of plants, only those of the colour chosen (staining.ts).
              (colour === undefined || use<Staining>('staining')?.colourOf(thing) === colour) &&
              (accept === undefined || accept(thing))
            )
              found.push(thing);
          } else search(thing);
        }
      };
      if (by.pack) search(by.pack);
      return found;
    }
    /** An artifact of Doom made before it was a kind of its own, known by its name: it is that kind (Doom's rework's recipes ask for one). */
    const olderArtifact = (thing: Thing, kind: string): boolean =>
      thing.madeAs === undefined &&
      thing.data['artifact'] === true &&
      thing.data['cliloc'] !== undefined &&
      thing.data['cliloc'] === DOOM_CLILOCS.get(kind);
    /** How many uses a pile is: its amount, or a pitcher's water. */
    const usesOf = (pile: Thing): number =>
      PITCHERS.includes(pile.graphic) ? Number(pile.data['quantity'] ?? 5) : pile.amount;
    const has = (
      by: Being,
      graphics: readonly number[],
      material?: Material,
      label?: string,
      woods = false,
      colour?: string,
      accept?: (thing: Thing) => boolean,
    ): number =>
      piles(by, graphics, material, label, woods, colour, accept).reduce(
        (sum, pile) => sum + usesOf(pile),
        0,
      );
    function spend(
      by: Being,
      graphics: readonly number[],
      amount: number,
      material?: Material,
      label?: string,
      woods = false,
      colour?: string,
      infusions?: (string | undefined)[],
      accept?: (thing: Thing) => boolean,
    ): void {
      for (const pile of piles(by, graphics, material, label, woods, colour, accept)) {
        if (amount <= 0) return;
        const taken = Math.min(amount, usesOf(pile));
        amount -= taken;
        // What each pile spent was infused with, for what asks (the Treasures of Khaldun's Caddellite).
        infusions?.push(pile.infused);
        if (!PITCHERS.includes(pile.graphic)) {
          pile.consume(taken);
          continue;
        }
        // A pitcher poured out is an empty pitcher.
        const left = usesOf(pile) - taken;
        if (left > 0) pile.set('quantity', left);
        else {
          pile.remove();
          by.give(EMPTY_PITCHER, 1);
        }
      }
    }

    // ---- the chance of it -----------------------------------------------------

    /** The least skill a recipe asks, less what it allows of that (the tinker's jewels, 25). */
    const leastOf = (recipe: Recipe, least: number): number => least - (recipe.minSkillOffset ?? 0);

    /** `known` is the trade where the caller has it already (a list asks of every thing in it). */
    function canTry(by: Being, tradeName: string, recipe: Recipe, known?: Trade): boolean {
      const trade = known ?? tradeNamed(tradeName) ?? engine.crafts()[tradeName];
      if (!trade) return false;
      if (by.isStaff) return true;
      return (
        by.skill(trade.skill) >= leastOf(recipe, recipe.skill[0]) &&
        recipe.alsoSkills.every((also) => by.skill(also.skill) >= leastOf(recipe, also.min))
      );
    }

    /**
     * The chance of making a thing as it is worked out, before it is held to
     * certainty: past the most skill a thing asks it runs on above 1 (a
     * talisman's success bonus too), and the chance of an exceptional thing
     * is taken from that (`exceptionalChance`), so a grandmaster's dagger is
     * always exceptional. Nothing below the least skill it asks.
     */
    function rawChance(by: Being, tradeName: string, recipe: Recipe, known?: Trade): number {
      const trade = known ?? tradeNamed(tradeName);
      if (!trade) return 0;
      if (by.isStaff) return 1;
      const [shown, max] = recipe.skill;
      const min = leastOf(recipe, shown);
      const skill = by.skill(trade.skill);
      if (!canTry(by, tradeName, recipe, trade)) return 0;
      // At just the most skill it asks, sure and no more: past it, the chance runs on above 1.
      if (max <= min || skill === max) return 1;
      // Some things have a chance of their own at the least skill: a hollow prism half.
      const atMin = recipe.chanceAtMin ?? trade.chanceAtMin;
      return (
        atMin +
        ((skill - min) / (max - min)) * (1 - atMin) +
        talismanBonus(by, tradeName).success / 100
      );
    }

    /** The chance of making a thing, from 0 to 1: what the success roll and the window go by. */
    function chance(by: Being, tradeName: string, recipe: Recipe, known?: Trade): number {
      return Math.min(1, rawChance(by, tradeName, recipe, known));
    }

    /** How far someone's skill is between the least a thing asks and the most, from 0 to 1 (or past it): what a try teaches by, as the game rolls it apart from the success. */
    const skillShare = (skill: number, min: number, max: number): number =>
      max <= min ? 1 : (skill - min) / (max - min);

    /** What a talisman worn adds for its craft, from Mondain's Legacy on (game/items/talismans.ts), in a hundred. */
    const talismanBonus = (
      by: Being,
      tradeName: string,
    ): { success: number; exceptional: number } =>
      use<{ craftBonus(by: Being, trade: string): { success: number; exceptional: number } }>(
        'talismans',
      )?.craftBonus(by, tradeName) ?? { success: 0, exceptional: 0 };

    /** From Time of Legends, what a thing worn adds to a trade's chance of an exceptional thing, in a hundred: the master chef's apron to Cooking (game/features/bulk-orders/rewards.ts). */
    const wornBonus = (by: Being, tradeName: string): number =>
      engine.era.atLeast('tol')
        ? by
            .worn()
            .map(
              ({ thing }) =>
                thing.data['exceptionalBonus'] as { trade?: string; bonus?: number } | undefined,
            )
            .filter((one) => one?.trade === tradeName)
            .reduce((sum, one) => sum + Number(one?.bonus ?? 0), 0)
        : 0;

    function exceptionalChance(
      by: Being,
      workshop: Workshop,
      skill: number,
      success: number,
      tradeName?: string,
    ): number {
      const before = workshop.exceptionalBefore;
      const rule =
        before && !engine.era.atLeast(before.era) ? before.exceptional : workshop.exceptional;
      const chance =
        rule === 'half less ten'
          ? success * 0.5 - 0.1
          : success -
            (rule === 'less sixty'
              ? 0.6
              : Math.min(0.6, Math.max(0.45, 0.6 - (skill - 95) * 0.03)));
      // A talisman's exceptional bonus, where there was any chance of it.
      return chance > 0 && tradeName
        ? chance + talismanBonus(by, tradeName).exceptional / 100 + wornBonus(by, tradeName) / 100
        : chance;
    }

    /**
     * What a thing made that is not arms takes the quality roll as, beside
     * clothing: a craftsman's tool (one that opens a trade, its maker's mark
     * and twice the uses where it is exceptional); a shovel, clippers or
     * scissors; an instrument (a carpenter's, in every era: twice the uses and
     * easier to play where exceptional); or, from Time of Legends (whose
     * carpenters' bulk orders ask for exceptional ones), a carpenter's
     * furniture and containers. Nothing for anything else.
     */
    function qualityOf(
      thing: Thing,
      recipe: Recipe,
      tradeName: string,
    ): 'tool' | 'shovel' | 'other tool' | 'instrument' | 'furniture' | undefined {
      if (tradeOf(thing) !== undefined && stationTrade(thing) === undefined) return 'tool';
      return qualityByLook(recipe, tradeName, thing.graphic);
    }
    /** The same, for what a recipe makes, by its look and group alone (`qualityOf`). */
    function qualityByLook(
      recipe: Recipe,
      tradeName: string,
      graphic = recipe.graphic,
    ): 'tool' | 'shovel' | 'other tool' | 'instrument' | 'furniture' | undefined {
      if (
        Object.values(WORKSHOPS).some((one) => one.tools.includes(graphic)) &&
        !recipe.label.includes(PROSPECTORS_TOOL)
      )
        return 'tool';
      if (SHOVELS.includes(graphic)) return 'shovel';
      if (OTHER_TOOLS.includes(graphic)) return 'other tool';
      if (tradeName !== 'Carpentry') return undefined;
      if (recipe.group === INSTRUMENT_GROUP) return 'instrument';
      if (FURNITURE_GROUPS.includes(recipe.group) && engine.era.atLeast('tol')) return 'furniture';
      return undefined;
    }
    /** Whether a recipe makes food that may be exceptional: a cook's, from Mondain's Legacy on. */
    const makesFineFood = (recipe: Recipe, workshop: Workshop): boolean =>
      workshop.fineFrom !== undefined && engine.era.atLeast(workshop.fineFrom) && !recipe.plain;
    /**
     * Whether what a recipe makes may come out exceptional, for its window
     * (the Exceptional Chance, "This item may hold its maker's mark"): arms,
     * a tailor's clothing, a tool, an instrument or furniture as above, or
     * what the trade makes fine besides; never what is plain.
     */
    function mayBeFine(recipe: Recipe, tradeName: string): boolean {
      const workshop = WORKSHOPS[tradeName];
      if (!workshop || recipe.plain) return false;
      const arms = engine.armsGraphics();
      const graphics = [recipe.graphic, ...(recipe.alsoGraphics ?? [])];
      return (
        graphics.some(
          (graphic) =>
            arms.weapons.includes(graphic) ||
            arms.ranged.includes(graphic) ||
            arms.armour.includes(graphic) ||
            arms.shields.includes(graphic),
        ) ||
        (tradeName === 'Tailoring' && recipe.group !== 'Materials') ||
        qualityByLook(recipe, tradeName) !== undefined ||
        makesFineFood(recipe, workshop) ||
        workshop.withUses?.includes(recipe.label) === true ||
        workshop.fineToo?.includes(recipe.label) === true
      );
    }

    /** A tool is the worse for each use, and at last worn out. False if that was the end of it. */
    function wearTool(by: Being, tool: Thing): boolean {
      // A tool that recharges (the Hammer of Hephaestus) is never worn out.
      if (spendRecharging(by, tool) !== undefined) return true;
      // A station spends a charge, and stands idle once it has none (game/features/veteran-rewards/addons.ts).
      if (stationTrade(tool) !== undefined) {
        tool.set('uses', Math.max(0, Number(tool.data['uses'] ?? 0) - 1));
        return true;
      }
      const left = (typeof tool.data['uses'] === 'number' ? tool.data['uses'] : mine.toolUses) - 1;
      if (left > 0) {
        tool.set('uses', left);
        return true;
      }
      tool.remove();
      by.tell('You have worn out your tool!');
      by.refreshStatus();
      return false;
    }

    /** Why someone cannot work at a trade where they stand with what they hold, if they cannot. */
    /** Whether one of these stands within two paces. */
    const nearAny = (by: Being, graphics: readonly number[]): boolean => {
      const about = new Set(engine.fixturesNear({ map: by.map, x: by.x, y: by.y, z: by.z }, 2));
      return graphics.some((graphic) => about.has(graphic));
    };

    /** Says a problem: in words, or the client's by number. */
    const say = (by: Being, problem: string | number): void =>
      typeof problem === 'number' ? by.tellCliloc(problem) : by.tell(problem);

    /** Whether someone has learnt a trade that is learnt from a book: the book read, and still a grandmaster of its skill. Staff need no book. */
    const hasLearnt = (by: Being, workshop: Workshop): boolean =>
      !workshop.learnt ||
      by.isStaff ||
      (by.saved[workshop.learnt.flag] === true && by.baseSkill(workshop.learnt.skill) >= 100);

    function workshopProblem(
      by: Being,
      tool: Thing,
      workshop: Workshop,
    ): string | number | undefined {
      if (by.dead) return 'You cannot do that while dead.';
      if (workshop.learnt && !hasLearnt(by, workshop)) return workshop.learnt.missing;
      // A station is used where it stands, by whom its house lets; the smithing press is an anvil and forge besides.
      const station = stationTrade(tool) !== undefined;
      if (station) {
        const stations = use<{ stationProblem(tool: Thing, by: Being): number | undefined }>(
          'reward-addons',
        );
        const why = stations ? stations.stationProblem(tool, by) : 1061637; // You are not allowed to access this.
        if (!tool.exists || why !== undefined) return why ?? 1061637;
      } else if (!tool.exists || !tool.holder?.is(by))
        return 'The tool must be on your person to use.';
      if (spent(tool)) return 1072306; // You must wait a moment for it to recharge.
      // A tool a making of a number went on with in place of a worn one (`helpRuns`), whatever it is used for
      // from then on (the last of the number, a repair's cursor left open): as the shard's rules on using it say now.
      if (tool.data[SWAPPED_IN] === true) {
        const barred = engine.forbidden('use', by, tool);
        if (barred !== undefined) return barred;
      }
      if (workshop.near && !station) {
        const about = new Set(engine.fixturesNear({ map: by.map, x: by.x, y: by.y, z: by.z }, 2));
        if (!workshop.near.each.every((any) => any.some((graphic) => about.has(graphic))))
          return workshop.near.missing;
      }
      return undefined;
    }

    // ---- making ---------------------------------------------------------------

    /** Why someone cannot make a thing with a tool where they stand: as for any work, and a tool gone on with in place of a worn one (\`helpRuns\`) set to repair since makes nothing (Time of Legends on); it still mends. */
    const makingProblem = (
      by: Being,
      tool: Thing,
      workshop: Workshop,
    ): string | number | undefined =>
      workshopProblem(by, tool, workshop) ??
      (tool.data[SWAPPED_IN] === true && inRepairMode(tool)
        ? 'That tool is set to repair.'
        : undefined);

    /** Whether someone may make a recipe that must be learnt from a scroll first: they have learnt it, it needs none now, or they are staff. */
    function knows(by: Being, recipe: Recipe): boolean {
      if (recipe.recipe === undefined || by.isStaff) return true;
      if (recipe.recipeUntil !== undefined && engine.era.atLeast(recipe.recipeUntil)) return true;
      const known = by.saved['recipes'];
      // The gargoyles' form of a thing is learnt with it, of the same scroll (the Kotl black rod's, recipe 170).
      return (
        Array.isArray(known) &&
        (known.includes(recipe.label) ||
          (recipe.label.startsWith('gargish ') && known.includes(recipe.label.slice(8))))
      );
    }

    /**
     * Whether someone makes what they make as quest items, from Mondain's
     * Legacy on (the list's row says, and changes it): each thing made is then
     * marked for the first quest they hold that asks for it, as "Toggle Quest
     * Item" would (game/quests/ml-quests.ts), or they are told it matches none.
     */
    const makesQuestItems = (by: Being): boolean =>
      by.data['craftQuestItem'] === true &&
      engine.era.atLeast('ml') &&
      use<object>('ml-quests') !== undefined;

    /** Whether someone has read the Mechanical Life Manual, or is staff: it is known for good once read. */
    const buildsMechanical = (by: Being): boolean =>
      by.isStaff || use<Specializations>('specializations')?.knows(by, 'mechanicalLife') === true;

    /** Whether someone may weave baskets: they have read its book and are still a grandmaster tinker, or are staff. */
    const weavesBaskets = (by: Being): boolean =>
      by.isStaff || use<Specializations>('specializations')?.canUse(by, 'basketWeaving') === true;

    /** Medusa's light scales in a pack, where there are two for a gorgon lens; else her dark ones are used. */
    function lensScales(by: Being): { light?: Thing[] } {
      const light = piles(by, [MEDUSA_SCALES]).filter((pile) => pile.hue === LIGHT_SCALES_HUE);
      return light.reduce((sum, pile) => sum + pile.amount, 0) >= 2 ? { light } : {};
    }
    function spendLight(light: readonly Thing[], amount: number): void {
      for (const pile of light) {
        if (amount <= 0) return;
        const taken = Math.min(amount, pile.amount);
        pile.consume(taken);
        amount -= taken;
      }
    }

    /**
     * Has someone try to make a thing. Says whether the work was begun
     * (`'begun'`), or waits on them pointing at the colour of their plants
     * (`'asked'`); nothing where they were told why not. `turn`, for
     * a making of a number of things, is told once the work is over whether
     * it was done (made or failed by the skill), or stopped for want of
     * something.
     */
    function make(
      by: Being,
      tool: Thing,
      tradeName: string,
      recipe: Offer,
      chosenColour?: string,
      turn?: RunTurn,
    ): 'begun' | 'asked' | void {
      const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
      if (!workshop || !trade) return;
      const problem = makingProblem(by, tool, workshop);
      if (problem) return say(by, problem);
      const near = workshop.groupNeeds?.[recipe.group];
      if (near && !nearAny(by, near.any)) return by.tellCliloc(near.missing);
      const nearOne = workshop.recipeNeeds?.[recipe.label];
      if (nearOne && !nearAny(by, nearOne.any)) return by.tellCliloc(nearOne.missing);
      // A recipe of its own that wants a fire beside it (a cook's charcoal, Stygian Abyss's rotworm stew).
      if (recipe.needsHeat && !nearAny(by, HEAT)) return by.tellCliloc(1044487); // You must be near a fire source to cook.
      // One that wants water, from Endless Journey, whose words these are (the fuse cord of High Seas needed none before).
      if (recipe.needsWater && engine.era.atLeast('ej') && !nearAny(by, WATER_SOURCES))
        return by.tellCliloc(1158882); // You must be near a water source such as a water trough to craft this item.
      if (by.data['crafting']) return by.tell('You are already making something.');
      // A faction's traps, and the kit to take them apart, are made by its members alone (game/features/factions/index.ts).
      if (
        recipe.label.startsWith('faction ') &&
        !use<{ factionOf(who: Being): string | undefined }>('factions')?.factionOf(by)
      )
        return by.tellCliloc(1044573); // You have to be in a faction to do that.
      // The chance of making it, and as it is worked out before it is held to certainty, for the exceptional.
      const raw = rawChance(by, tradeName, recipe, trade);
      const odds = Math.min(1, raw);
      if (odds <= 0) return by.tell('You do not have the skill to make that.');
      // From Endless Journey, an Anvil of Artifacts' buff (game/features/store-items/anvil-of-artifacts.ts): a piece of armour (no shield) that may come
      // out exceptional takes ten times its materials, and if it does, the resistances its maker chose.
      const anvil = use<{
        ready(by: Being): boolean;
        takeResists(by: Being, runic: boolean): Record<string, number> | undefined;
      }>('anvil-of-artifacts');
      const anvilled =
        recipe.group !== 'Shields' &&
        engine.armourMaterial(recipe.graphic) !== undefined &&
        anvil?.ready(by) === true &&
        exceptionalChance(by, workshop, by.skill(trade.skill), raw, tradeName) > 0;
      const needed = (need: { amount: number; aosAmount?: number }): number =>
        amountOf(need) * (anvilled ? 10 : 1);
      // The skill comes first, and then whether it has been learnt.
      if (!knows(by, recipe)) return by.tellCliloc(1072847); // You must learn that recipe from a scroll.
      // Stygian Abyss's baskets, for one who has read the book of basket weaving (game/skills/specializations.ts).
      if (recipe.basketWeaving && !weavesBaskets(by)) return by.tellCliloc(1112253); // You haven't learned basket weaving. Perhaps studying a book would help!
      // Stygian Abyss's modified clockwork assemblies, for one who has read Sutek's Mechanical Life Manual (game/features/mad-scientist/index.ts).
      if (MECHANICAL_ASSEMBLIES.includes(recipe.label) && !buildsMechanical(by))
        return by.tellCliloc(1113034); // You haven't read the Mechanical Life Manual. Talking to Sutek might help!
      const sort = sortOf(recipe, tradeName);
      const woods = worksWoods(tradeName);
      const material = workingIn(by, sort);
      if (sort && material && by.skill(trade.skill) < material.craftSkill && !by.isStaff)
        return by.tell(NO_IDEA[sort]);
      // Of Stygian Abyss's things of plants (clippings, reeds, a pigment) what is made keeps the colour; where there are
      // more colours than one in the pack, the maker points at the one to use (staining.ts).
      const staining = use<Staining>('staining');
      const coloured = staining
        ? recipe.needs.find((need) => staining.carriesColour(need.label))
        : undefined;
      let colour = chosenColour;
      // A dragon's scales: a smith works the colour chosen in the window; another trade's thing takes the very colour it asks for.
      const scaled = recipe.needs.find((need) => scalesAsked(need) !== undefined);
      if (scaled) colour = tradeName === 'Blacksmithy' ? scalesOf(by) : scalesAsked(scaled);
      if (staining && coloured && colour === undefined) {
        const these = piles(by, coloured.graphics, material, coloured.label, woods);
        const colours = [...new Set(these.map((pile) => staining.colourOf(pile) ?? 'plain'))];
        if (colours.length > 1) {
          by.tell(`Which ${coloured.label} will you use?`);
          by.pickThen((picked) => {
            const one = picked?.thing;
            if (!one || !these.some((pile) => pile.serial === one.serial && pile.exists))
              return (
                by.tell(`That is not ${coloured.label} you carry.`),
                turn?.done(false, false)
              );
            if (
              make(by, tool, tradeName, recipe, staining.colourOf(one) ?? 'plain', turn) ===
              undefined
            )
              turn?.done(false, false);
          });
          return 'asked';
        }
        colour = colours[0];
      }
      const colourFor = (need: Recipe['needs'][number]): string | undefined =>
        need === coloured || need === scaled ? colour : undefined;
      /** A need's own test of each piece, for this maker (a tattered wall map's treasure maps, dug up by them). */
      const acceptFor = (need: Need): ((thing: Thing) => boolean) | undefined =>
        need.is && ((thing) => need.is!(thing, by));
      const haveOf = (need: Need): number =>
        has(by, need.graphics, material, need.label, woods, colourFor(need), acceptFor(need));
      const short = recipe.needs.find((need) => haveOf(need) < needed(need));
      if (short?.lacking !== undefined) return by.tellCliloc(short.lacking);
      if (short)
        return by.tell(
          `You do not have enough ${material && short !== scaled ? `${material.name} ` : ''}${short === scaled ? `${colour} scales` : short.label} to make that.`,
        );
      // A scroll is written from the book, and the writing takes what the casting would.
      const mana =
        recipe.spell === undefined
          ? 0
          : (recipe.mana ?? SCROLL_MANA[Math.floor((recipe.spell - 1) / 8)] ?? 50);
      if (recipe.spell !== undefined && !by.isStaff) {
        if (!engine.inSpellbook(by, recipe.spell)) return by.tell('You do not have that spell!');
        if (by.mana < mana) return by.tell('You do not have enough mana to inscribe that spell.');
      }

      // What is begun is the last thing made, for MAKE LAST, whether it comes out or not.
      lastTen.add(by, tradeName, recipe);
      by.data['crafting'] = true;
      by.sound(workshop.sound);
      by.animate(9);
      /** Whether the work was done (made, or failed by the skill), not stopped for want of something: for a making of a number of things. */
      let went = false;
      /** Whether the work wore the tool out. */
      let wornOut = false;
      /** The work done: a thing made, or for a tinker's container trap the trap laid on the chest pointed at. */
      const complete = (trapOn?: Thing): void => {
        work(trapOn);
        turn?.done(went, wornOut);
      };
      const work = (trapOn?: Thing): void => {
        delete by.data['crafting'];
        if (by.gone || by.dead) return;
        // What was there when the work began may not be there when it ends.
        const again = makingProblem(by, tool, workshop);
        if (again) return say(by, again);
        const lacking = recipe.needs.find((need) => haveOf(need) < needed(need));
        if (lacking?.lacking !== undefined) return by.tellCliloc(lacking.lacking);
        if (lacking) return by.tell(`You do not have enough ${lacking.label} to make that.`);
        if (mana > 0 && !by.isStaff && by.mana < mana)
          return by.tell('You do not have enough mana to inscribe that spell.');
        const skill = by.skill(trade.skill);
        // Each skill it takes is learnt from by how far it is between the least the thing asks and the most;
        // whether it is made is a roll of its own, on the chance of making it (a talisman's bonus and all).
        for (const also of recipe.alsoSkills)
          by.checkSkill(
            also.skill,
            skillShare(by.skill(also.skill), leastOf(recipe, also.min), also.max),
          );
        by.checkSkill(
          trade.skill,
          skillShare(skill, leastOf(recipe, recipe.skill[0]), recipe.skill[1]),
        );
        const made = by.isStaff || odds >= 1 || odds > Math.random();
        went = true;
        wornOut = !wearTool(by, tool);
        // An alchemist's potion goes into a bottle; what is made of no bottle (Samurai Empire's smoke bomb) is made as anything is.
        // (A pigment is put up in a bottle too, but is no potion.)
        const bottled =
          workshop.potions === true &&
          coloured === undefined &&
          recipe.needs.some((need) => need.graphics.includes(BOTTLE));
        if (!made) {
          // From Time of Legends a master craftsman talisman worn, of the trade, with a charge, saves the materials (game/items/talismans.ts).
          const spared =
            use<{ spendCraftCharge?(by: Being, trade: string, what: 'failure'): boolean }>(
              'talismans',
            )?.spendCraftCharge?.(by, tradeName, 'failure') === true;
          if (spared) {
            if (bottled)
              by.tellCliloc(500287); // You fail to create a useful potion.
            else by.tell('You failed to create the item, but no materials were lost.');
            return reopen(by, tool, tradeName, bottled ? 500287 : 1044157);
          }
          // Half of everything is wasted, and never less than one of it.
          for (const need of recipe.needs)
            if (!KEPT_ON_FAILURE.has(need.label) && !need.kept)
              spend(
                by,
                need.graphics,
                Math.max(1, Math.floor((needed(need) * mine.wastePercent) / 100)),
                material,
                need.label,
                woods,
                colourFor(need),
                undefined,
                acceptFor(need),
              );
          if (bottled) {
            by.give(BOTTLE, 1);
            by.tellCliloc(500287); // You fail to create a useful potion.
            return reopen(by, tool, tradeName, 500287);
          }
          by.tell('You failed to create the item, and some of your materials are lost.');
          return reopen(by, tool, tradeName, 1044043);
        }
        // As many as there is material for, of what is made that way.
        const times = recipe.all
          ? Math.min(...recipe.needs.map((need) => Math.floor(haveOf(need) / needed(need))))
          : 1;
        // A gorgon lens is as its scales: of Medusa's light ones, where there are enough, an enhanced lens; of her dark ones a regular (game/features/peerless/sa.ts).
        const lens = recipe.label === 'gorgon lense' ? lensScales(by) : undefined;
        const infusions: (string | undefined)[] = [];
        for (const need of recipe.needs)
          if (lens?.light && need.graphics.includes(MEDUSA_SCALES))
            spendLight(lens.light, needed(need));
          else
            spend(
              by,
              need.graphics,
              needed(need) * times,
              material,
              need.label,
              woods,
              colourFor(need),
              infusions,
              acceptFor(need),
            );
        // From Endless Journey, made all of Caddellite infused things in the camp before Khaldun while its event runs, it is
        // infused too (game/features/treasures-of-khaldun/index.ts): "Crafting away from the camp will result in items not being caddellite infused".
        const infused = use<{
          craftInfusion(by: Being, trade: string, allInfused: boolean): string | undefined;
        }>('treasures-of-khaldun')?.craftInfusion(
          by,
          tradeName,
          infusions.length > 0 && infusions.every((one) => one === 'caddellite'),
        );
        if (mana > 0 && !by.isStaff) by.setMana(by.mana - mana);
        // A container trap is laid, at a level of a tenth of the tinker's Tinkering, and is no thing made.
        if (recipe.trap && trapOn) {
          const locks = use<Locks>('locks');
          const problem = locks ? locks.trapProblem(trapOn, by) : 1005638;
          if (problem !== undefined || !locks) {
            by.tellCliloc(problem ?? 1005638);
            return reopen(by, tool, tradeName);
          }
          locks.layTrap(trapOn, recipe.trap, Math.floor(by.skill(trade.skill) / 10));
          by.tellCliloc(1005639); // Trap is disabled until you lock the chest.
          engine.announce('craft.made', {
            ...engine.describe(by),
            trade: tradeName,
            item: recipe.label,
            graphic: recipe.graphic,
            amount: 1,
            exceptional: false,
            trap: recipe.trap,
            on: trapOn.serial,
          });
          return reopen(by, tool, tradeName);
        }
        if (!by.pack) return by.tell('You have nowhere to put what you made.');
        // What is made by the handful goes on a pile of the same; a single thing is its own, and may be a fine one.
        // A thing of a kind a script describes (a potion, an apple pie) is made as that kind; anything else by its graphic.
        const scripted = engine.named(recipe.label)?.kind !== undefined;
        const withUses = workshop.withUses?.includes(recipe.label) === true;
        const makesAs = (recipe as Offer).makes ?? recipe.graphic;
        // A blank scroll of wood pulp is five of them (Stygian Abyss's recipe; "5 scrolls from each woodpulp").
        const handful = MADE_BY_THE_HANDFUL[recipe.label] ?? 1;
        // Food's quality is settled first: a fine handful is made apart, so as not to better a plain pile already had.
        const fineFood =
          makesFineFood(recipe, workshop) &&
          exceptionalChance(by, workshop, skill, raw, tradeName) > Math.random();
        // What keeps a colour is made apart, so as not to colour a pile already had; what is infused piles only with its like.
        const thing =
          recipe.all && !withUses
            ? undefined
            : colour !== undefined && !scaled
              ? by.pack.add(scripted ? recipe.label : makesAs, handful, { apart: true })
              : infused !== undefined && engine.stacks(recipe.graphic)
                ? by.pack.add(scripted ? recipe.label : makesAs, handful, { infused })
                : scripted
                  ? (by.give(recipe.label, handful) ?? by.give(makesAs, handful))
                  : by.give(makesAs, handful);
        if (thing && infused !== undefined && thing.infused === undefined)
          thing.setInfused(infused);
        // Its own colour, as it is made: what DO NOT COLOR keeps it in.
        let ownHue = thing?.hue ?? 0;
        if (thing && colour !== undefined && !scaled) staining?.colour(thing, colour);
        if (thing && withUses) thing.set('uses', times);
        if (thing && lens) {
          thing.set('lens', lens.light ? 'enhanced' : 'regular');
          thing.setHue(lens.light ? LIGHT_SCALES_HUE : DARK_SCALES_HUE);
          // A lens's colour is the lens's, not its scales'.
          ownHue = thing.hue;
        }
        // The weapon's recipe is Age of Shadows' (before it the sledge hammer of the same name is the tool).
        if (thing && engine.era.atLeast('aos') && workshop.weapons?.includes(recipe.label))
          thing.set('asWeapon', true);
        if (bottled) {
          by.sound(0x240);
          by.tellCliloc(500279); // You pour the potion into a bottle...
        }
        // Made as quest items, a handful is a pile of its own, not put on one already had.
        const asQuestItem = makesQuestItems(by);
        // Made by a kind's name where it is a kind of its own (Endless Journey's Khaldun tasty treat), else by its look.
        const pile =
          recipe.all && !withUses
            ? by.pack.add(scripted ? recipe.label : recipe.graphic, times, {
                ...(asQuestItem || fineFood ? { apart: true } : {}),
                ...(infused !== undefined ? { infused } : {}),
              })
            : undefined;
        const clothing =
          thing !== undefined &&
          thing.arms === undefined &&
          workshop.name === 'Tailoring' &&
          thing.wornOn !== undefined;
        // A tool, an instrument or (from Time of Legends) a piece of furniture takes the quality roll as arms do.
        const crafted =
          thing && thing.arms === undefined ? qualityOf(thing, recipe, tradeName) : undefined;
        const fine =
          fineFood ||
          (thing !== undefined &&
            !recipe.plain &&
            (thing.arms !== undefined ||
              clothing ||
              withUses ||
              crafted !== undefined ||
              workshop.fineToo?.includes(recipe.label) === true) &&
            exceptionalChance(by, workshop, skill, raw, tradeName) > Math.random());
        /** What bears the quality: the thing, or a cook's pile made all at once. */
        const finePiece = thing ?? (fineFood ? pile : undefined);
        // An exceptional shuriken or pile of darts holds twice as many.
        if (thing && fine && withUses) thing.set('uses', times * 2);
        // A craftsman's tool is made with 25 to 75 uses (as many more or fewer as the shard's tools have more or fewer
        // than fifty), an exceptional one twice as many; an exceptional shovel a hundred, twice its fifty. An
        // exceptional instrument lasts twice as long as it is first played (game/skills/barding.ts).
        if (thing && crafted === 'tool')
          thing.set(
            'uses',
            Math.max(1, Math.round((between(25, 75) * mine.toolUses) / 50)) * (fine ? 2 : 1),
          );
        if (thing && fine && crafted === 'shovel') thing.set('uses', 100);
        /**
         * Resistance an exceptional piece of armour or hat is given from Age of
         * Shadows on, each point to one of the five kinds at random: fourteen,
         * fifteen from Samurai Empire on, and six where it is made with a
         * runic tool. From Mondain's Legacy on the maker's Arms Lore adds a
         * point for every twenty, no more than four to a hat.
         */
        const exceptionalResists = (): Record<string, number> => {
          // An Anvil of Artifacts' chosen resistances, for armour (not a hat), in place of the random ones.
          const chosen =
            anvilled && !clothing ? anvil?.takeResists(by, runicOf(tool) !== undefined) : undefined;
          if (chosen) {
            const resists: Record<string, number> = {
              ...((thing?.data['resists'] as Record<string, number> | undefined) ?? {}),
            };
            for (const [kind, value] of Object.entries(chosen))
              if (value > 0) resists[kind] = (resists[kind] ?? 0) + value;
            thing?.set('naturalResists', { ...chosen });
            return resists;
          }
          let points = runicOf(tool) ? 6 : engine.era.atLeast('se') ? 15 : 14;
          if (engine.era.atLeast('ml')) {
            const lore = Math.floor(by.skill('Arms Lore') / 20);
            points += clothing ? Math.min(4, lore) : lore;
            by.checkSkill('Arms Lore', by.skill('Arms Lore') / 100);
          }
          const resists: Record<string, number> = {
            ...((thing?.data['resists'] as Record<string, number> | undefined) ?? {}),
          };
          const kinds = ['physical', 'fire', 'cold', 'poison', 'energy'];
          // What the making gives is kept apart, as Imbuing counts only what is magic (imbuing.ts).
          const natural: Record<string, number> = {
            ...((thing?.data['naturalResists'] as Record<string, number> | undefined) ?? {}),
          };
          for (let point = 0; point < points; point++) {
            const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? 'physical';
            resists[kind] = (resists[kind] ?? 0) + 1;
            natural[kind] = (natural[kind] ?? 0) + 1;
          }
          thing?.set('naturalResists', natural);
          return resists;
        };
        if (thing && fine && clothing && thing.wornOn === HELM && engine.era.atLeast('aos'))
          thing.set('resists', exceptionalResists());
        /**
         * A grandmaster's exceptional thing (by base skill) may bear their
         * maker's mark, as they have chosen for the trade: always, never, or
         * asked once it is made. A making of a number of things is not
         * stopped to ask: it is marked.
         */
        const markChoice =
          fine && by.baseSkill(trade.skill) >= 100 ? marks.of(by, tradeName) : undefined;
        const asking = markChoice === 'ask' && turn === undefined;
        const marked = markChoice === 'mark' || (markChoice === 'ask' && turn !== undefined);
        const fineName = `exceptional ${recipe.label}`;
        /** The maker's mark put on it: their name kept on it, and in its name where it is still the one it was made with. */
        const putMark = (on: Thing): void => {
          on.set('maker', by.name);
          if (on.name === fineName) on.rename(`${fineName} (crafted by ${by.name})`);
        };
        if (finePiece && fine) finePiece.set('quality', 'exceptional');
        if (thing && fine && !clothing && !withUses && thing.arms !== undefined) {
          // A fifth more lasting; a fifth harder-hitting, or eight points better armour.
          const most = Math.floor(between(31, 80) * 1.2);
          thing.set('hits', most);
          thing.set('maxHits', most);
          if (thing.arms?.armour !== undefined) {
            thing.set('armourBonus', mine.exceptionalArmour);
            // From Age of Shadows on what counts is resistance (exceptionalResists); from Mondain's Legacy on an exceptional
            // shield is given none, nor anything for its maker's Arms Lore.
            const bareShield = thing.wornOn === SHIELD_LAYER && engine.era.atLeast('ml');
            if (engine.era.atLeast('aos') && !bareShield)
              thing.set('resists', exceptionalResists());
          }
        }
        if (finePiece && fine) finePiece.rename(fineName);
        if (finePiece && marked) putMark(finePiece);
        // Arms and armour a player made are known for it: they melt down to more metal (resmelting). So is clothing: it cuts into more cloth (cloth.ts).
        // So are jewels: what Imbuing asks of a ring or a bracelet (imbuing.ts).
        if (
          thing &&
          (thing.arms ||
            workshop.name === 'Tailoring' ||
            JEWELS.includes(thing.graphic) ||
            SA_JEWELS.includes(thing.graphic))
        )
          thing.set('crafted', true);
        // A piece of an item set takes its material its own way (a Darkwood piece its wood, game/items/item-sets.ts).
        if (
          thing &&
          material &&
          !use<{ madeOf?(thing: Thing, material: string): boolean }>('item-sets')?.madeOf?.(
            thing,
            material.name,
          )
        )
          ofMaterial(thing, material, { distribute: !recipe.plain, label: recipe.label });
        // A smith's armour of a dragon's scales takes their colour and what it is proof against.
        const scaleColour = scaled && tradeName === 'Blacksmithy' ? colour : undefined;
        if (thing && scaleColour !== undefined) ofScales(thing, scaleColour);
        // DO NOT COLOR, from Age of Shadows: what is made keeps its own colour, not its metal's, leather's, wood's,
        // granite's, scales' or plants'; what else the material gives it, it has.
        if (thing && doesNotColour(by, tradeName) && thing.hue !== ownHue) thing.setHue(ownHue);
        // An ancient smithy hammer held while another tool does the work is the worse for it too.
        if (tradeName === 'Blacksmithy') wearHeldHammer(by, tool);
        // A deed for something placed in a house is blessed before Age of Shadows (game/housing/addons.ts).
        if (thing) use<{ deedMade(deed: Thing): void }>('addons')?.deedMade(thing);
        if (thing) recipe.made?.(thing, by);
        if (thing) workshop.made?.(thing, by);
        // A mug of coffee, green tea or hot cocoa is made full of it (game/items/beverages.ts).
        const mugOf = MUGS[recipe.label];
        if (thing && mugOf) use<Beverages>('beverages')?.fill(thing, mugOf, 1);
        // A chest is made lockable, with a key of its own inside, where its maker's Tinkering is up to it (game/items/locks.ts).
        if (thing) use<Locks>('locks')?.made(thing, by);
        // A runic tool gives what it makes of its own material magic properties: so many, so strong, by the material.
        const runic = runicOf(tool);
        if (thing && runic?.runic && runic.name === material?.name && engine.era.atLeast('aos')) {
          const magic = use<MagicItems>('magic-items');
          const sort = magic?.kindOf(thing);
          const [fewest, most] = runic.runic.properties;
          const before = lastingOf(thing);
          if (magic && sort)
            magic.enchant(
              thing,
              sort,
              {
                properties: between(fewest, most),
                intensity: engine.era.atLeast('ml')
                  ? runic.runic.mlIntensity
                  : runic.runic.intensity,
              },
              0,
              true,
            );
          // More lasting by the Durability Bonus it was given, where its condition is already told; a fine piece has a fifth besides.
          relast(thing, before);
        }
        // Before Age of Shadows a runic hammer makes a weapon of its own metal magic, and known for what it is.
        const oldRunic =
          runic?.sort === 'metal' && runic.name === material?.name && !engine.era.atLeast('aos')
            ? OLD_RUNIC[METALS.indexOf(runic)]
            : undefined;
        if (thing && oldRunic && thing.arms?.weapon && !recipe.plain) {
          thing.set('plainName', recipe.label);
          thing.set('oldMagic', { ...oldRunic });
          thing.set('identified', true);
          // More lasting by its durability, where its condition is already told.
          const state = conditionOf(thing);
          if (state) {
            const most = Math.floor(
              (state.most * (100 + (OLD_DURABILITY[oldRunic.durability] ?? 0))) / 100,
            );
            thing.set('hits', most);
            thing.set('maxHits', most);
          }
          use<OldMagicItems>('magic-items')?.name?.(thing);
        }
        // From Mondain's Legacy on an exceptional weapon hits a point harder for every twenty of its maker's Arms Lore.
        if (thing && fine && thing.arms?.weapon && engine.era.atLeast('ml')) {
          const lore = Math.floor(by.skill('Arms Lore') / 20);
          if (lore > 0) {
            const properties = {
              ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
            };
            properties['damageIncrease'] = (properties['damageIncrease'] ?? 0) + lore;
            thing.set('properties', properties);
          }
          by.checkSkill('Arms Lore', by.skill('Arms Lore') / 100);
        }
        // A faction's member, in a town their faction holds, may imbue it with the faction's colours for silver (game/features/factions/index.ts).
        if (thing)
          use<{ offerImbue(thing: Thing, by: Being, fine: boolean, skill: string): void }>(
            'factions',
          )?.offerImbue(thing, by, fine, trade.skill);
        // Made as a quest item: marked for the first quest held that wants it, or told it matches none (game/quests/ml-quests.ts).
        const madeThing = thing ?? pile;
        const questItem =
          asQuestItem && madeThing !== undefined && madeThing.exists
            ? use<{ toggle(who: Being, thing: Thing): boolean }>('ml-quests')?.toggle(
                by,
                madeThing,
              ) === true
            : false;
        /** What they are told, what is announced, and the list again, once whether it bears the mark is settled. */
        const finish = (withMark: boolean): void => {
          by.refreshStatus();
          if (!bottled)
            by.tell(
              fine
                ? withMark
                  ? "You create an exceptional quality item and affix your maker's mark."
                  : 'You create an exceptional quality item.'
                : times > 1
                  ? `You create ${times} of them.`
                  : 'You create the item.',
            );
          engine.announce('craft.made', {
            ...engine.describe(by),
            trade: tradeName,
            item: recipe.label,
            graphic: recipe.graphic,
            amount: times,
            exceptional: fine,
            ...(fine ? { marked: withMark } : {}),
            ...(material ? { material: material.name } : {}),
            ...(asQuestItem ? { questItem } : {}),
          });
          // The window again, saying how it went: the game's words for it (a potion's were said as it was poured).
          reopen(
            by,
            tool,
            tradeName,
            bottled ? undefined : fine ? (withMark ? 1044156 : 1044155) : 1044154,
          );
        };
        if (!finePiece || !asking) return finish(finePiece !== undefined && marked);
        // Asked: CONTINUE marks it, CANCEL or closing the window does not.
        markQuery().showThen(by, (answer) => {
          const yes = answer?.pressed === true;
          if (yes && finePiece.exists) putMark(finePiece);
          if (!by.gone) by.tellCliloc(yes ? 501808 : 501809); // You mark the item. / Cancelled mark.
          finish(yes && finePiece.exists);
        });
      };
      engine.later(mine.makingSeconds, () => {
        if (!recipe.trap) return complete();
        delete by.data['crafting'];
        if (by.gone || by.dead) return turn?.done(false, false);
        // A container trap is laid on a lockable chest the tinker points at once the work is done; nothing is spent until then.
        by.tellCliloc(502921); // What would you like to set a trap on?
        by.pickThen((picked) => {
          if (!picked) return (reopen(by, tool, tradeName), turn?.done(false, false));
          const chest = picked.thing;
          const locks = use<Locks>('locks');
          const problem = locks ? locks.trapProblem(chest, by) : 1005638;
          if (problem !== undefined || !chest) {
            by.tellCliloc(problem ?? 1005638);
            return (reopen(by, tool, tradeName), turn?.done(false, false));
          }
          complete(chest);
        });
      });
      return 'begun';
    }

    /**
     * What a thing made of a coloured metal or leather has of it: its colour
     * and its name; for armour, points of rating (which count before Age of
     * Shadows) and resistances, luck, Lower Requirements and more lasting
     * (which count from it on); for a weapon, harm of other kinds, luck, Lower
     * Requirements and more lasting.
     */
    function ofMaterial(
      thing: Thing,
      material: Material,
      made: { distribute?: boolean; label?: string } = {},
    ): void {
      if (material.sort === 'wood') return ofWood(thing, material, made);
      thing.setHue(material.hue);
      thing.set('material', material.name);
      const arms = thing.arms;
      if (!arms) return;
      const of = arms.weapon ? material.weapon : material.armour;
      if (arms.armour !== undefined) {
        thing.set('armourBonus', (Number(thing.data['armourBonus']) || 0) + material.armourRating);
        const resists: Record<string, number> = {
          ...((thing.data['resists'] as Record<string, number> | undefined) ?? {}),
        };
        // The metal's resistances are its making's, not magic, to Imbuing (imbuing.ts).
        const natural: Record<string, number> = {
          ...((thing.data['naturalResists'] as Record<string, number> | undefined) ?? {}),
        };
        for (const [kind, amount] of Object.entries(armourResists(material, engine.era))) {
          resists[kind] = (resists[kind] ?? 0) + (amount ?? 0);
          natural[kind] = (natural[kind] ?? 0) + (amount ?? 0);
        }
        thing.set('resists', resists);
        if (Object.keys(natural).length > 0) thing.set('naturalResists', natural);
      }
      if (arms.weapon && material.weapon.kinds)
        thing.set('damageKinds', { ...material.weapon.kinds });
      const properties: Record<string, number> = {
        ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
      };
      if (of.luck) properties['luck'] = (properties['luck'] ?? 0) + of.luck;
      if (of.lowerRequirements)
        properties['lowerRequirements'] = Math.min(
          100,
          (properties['lowerRequirements'] ?? 0) + of.lowerRequirements,
        );
      if (Object.keys(properties).length > 0) thing.set('properties', properties);
      // More lasting by so much: the condition it starts with, or will when it first takes a knock.
      if (of.durability) {
        const state = conditionOf(thing);
        const most = Math.floor((state?.most ?? between(31, 80)) * (1 + of.durability / 100));
        thing.set('hits', most);
        thing.set('maxHits', most);
      }
    }

    /** What armour made of a dragon's scales has of them: their colour, and what that colour is proof against (and weak to); yellow, luck. */
    function ofScales(thing: Thing, colour: string): void {
      const of = DRAGON_SCALES[colour];
      if (!of) return;
      thing.setHue(of.hue);
      thing.set('scales', colour);
      if (thing.arms?.armour === undefined) return;
      const resists: Record<string, number> = {
        ...((thing.data['resists'] as Record<string, number> | undefined) ?? {}),
      };
      // What the scales give is the armour's making, not magic, to Imbuing (imbuing.ts).
      const natural: Record<string, number> = {
        ...((thing.data['naturalResists'] as Record<string, number> | undefined) ?? {}),
      };
      for (const [kind, amount] of Object.entries(of.resists)) {
        resists[kind] = (resists[kind] ?? 0) + amount;
        natural[kind] = (natural[kind] ?? 0) + amount;
      }
      thing.set('resists', resists);
      thing.set('naturalResists', natural);
      if (of.luck) {
        const properties: Record<string, number> = {
          ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
        };
        properties['luck'] = (properties['luck'] ?? 0) + of.luck;
        thing.set('properties', properties);
      }
    }

    /**
     * An ancient smithy hammer held in the hand (a smith's hammer that adds to
     * Blacksmithy) while a smith makes or enhances with another tool: a use
     * of it is spent too, and the last is the end of it. One that recharges
     * is never worn out.
     */
    function wearHeldHammer(by: Being, tool: Thing): void {
      const hammer = by
        .worn()
        .map(({ thing }) => thing)
        .find(
          (thing) =>
            thing.serial !== tool.serial &&
            SMITH_HAMMERS.includes(thing.graphic) &&
            Number(
              (thing.data['skillBonuses'] as Record<string, number> | undefined)?.['Blacksmithy'] ??
                0,
            ) > 0,
        );
      if (!hammer || spendRecharging(by, hammer) !== undefined) return;
      if (typeof hammer.data['uses'] !== 'number') return;
      const left = hammer.data['uses'] - 1;
      if (left > 0) return void hammer.set('uses', left);
      hammer.remove();
      by.refreshStatus();
    }

    /**
     * What a thing made of a coloured wood has of it, from Mondain's Legacy
     * on. Arms, armour, shields, containers, deeds and the fishing pole take
     * its colour (other furniture keeps its own); arms and the pole are known
     * by it ("oak quarter staff"). Armour and shields take its resistances
     * (each its own), and arms its luck, Lower Requirements and harm of
     * another kind; and as it is made (`distribute`: not what can never be
     * exceptional, a recipe's artifact) what else the wood gives: Damage
     * Increase, Swing Speed Increase, Hit Chance Increase, Hit Life Leech, Hit
     * Point Regeneration, Spell Channeling; or, for heartwood, one thing of
     * its list at random and nothing else besides its resistances.
     */
    function ofWood(
      thing: Thing,
      wood: Material,
      made: { distribute?: boolean; label?: string },
    ): void {
      const arms = thing.arms;
      const pole = FISHING_POLES.includes(thing.graphic);
      const deed = /\bdeed\b/.test(made.label ?? thing.name);
      if (arms || pole || deed || thing.isContainer) thing.setHue(wood.hue);
      if (!arms && !pole) return;
      thing.set('material', wood.name);
      const resists: Record<string, number> = {
        ...((thing.data['resists'] as Record<string, number> | undefined) ?? {}),
      };
      const properties: Record<string, number> = {
        ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
      };
      const add = (more: Readonly<Record<string, number>> | undefined): void => {
        for (const [key, amount] of Object.entries(more ?? {}))
          properties[key] = WOOD_FLAGS.includes(key)
            ? 1
            : key === 'lowerRequirements'
              ? Math.min(100, (properties[key] ?? 0) + amount)
              : (properties[key] ?? 0) + amount;
      };
      const resist = (more: Readonly<Record<string, number | undefined>>): void => {
        for (const [kind, amount] of Object.entries(more))
          resists[kind] = (resists[kind] ?? 0) + (amount ?? 0);
      };
      const distribute = made.distribute !== false;
      const shield = arms?.armour !== undefined && thing.wornOn === SHIELD_LAYER;
      const of = pole
        ? { properties: wood.other }
        : shield
          ? wood.shield
          : arms?.weapon
            ? wood.weapon
            : wood.armour;
      if (of && 'resists' in of && of.resists && arms?.armour !== undefined) resist(of.resists);
      if (arms?.weapon && wood.weapon.kinds) thing.set('damageKinds', { ...wood.weapon.kinds });
      if (of && 'luck' in of && of.luck) add({ luck: of.luck });
      if (of && 'lowerRequirements' in of && of.lowerRequirements)
        add({ lowerRequirements: of.lowerRequirements });
      if (distribute && of) {
        add(of.properties);
        const list = 'oneOf' in of ? of.oneOf : undefined;
        const one = list?.[Math.floor(Math.random() * list.length)];
        if (one && 'resists' in one) resist(one.resists as Record<string, number>);
        else if (one) add(one as Readonly<Record<string, number>>);
      }
      if (Object.keys(resists).length > 0) thing.set('resists', resists);
      if (Object.keys(properties).length > 0) thing.set('properties', properties);
    }

    // ---- mending --------------------------------------------------------------

    /** Whether a trade mends at all in the shard's era. */
    const mends = (workshop: Workshop | undefined): boolean =>
      workshop?.repairs === 'always' ||
      workshop?.repairs === 'own' ||
      (workshop?.repairs !== undefined && engine.era.atLeast(workshop.repairs));

    /** Whether a recipe makes a thing of a graphic, either way it may be turned. */
    const makes = (recipe: Recipe, graphic: number): boolean =>
      recipe.graphic === graphic || (recipe.alsoGraphics?.includes(graphic) ?? false);

    function repair(by: Being, tool: Thing, thing: Thing): void {
      const tradeName = tradeOf(tool) ?? 'Blacksmithy';
      const workshop = WORKSHOPS[tradeName];
      // From Time of Legends a tinker's tools mend a fallen automaton's broken head (game/features/kotl-city/automatons.ts).
      if (
        tradeName === 'Tinkering' &&
        engine.era.atLeast('tol') &&
        use<{ repair(by: Being, head: Thing): boolean }>('kotl-automatons')?.repair(by, thing)
      )
        return;
      if (!workshop || !mends(workshop)) return by.tell('You cannot repair that.');
      const problem = workshopProblem(by, tool, workshop);
      if (problem) return say(by, problem);
      // A blank scroll is written into a repair service contract.
      if (BLANK_SCROLLS.includes(thing.graphic)) return writeContract(by, tradeName, thing);
      mend(by, tradeName, thing, { tool });
    }

    /**
     * Mends a thing, with a tool (by the mender's own skill, which they learn
     * from), with a contract (by the skill written on it, which is used up by
     * the trying), or from a repair bench (Endless Journey's veteran's reward,
     * game/features/veteran-rewards/addons.ts: by the skill of the deeds it holds, whose charge the
     * bench spends). Whether it was tried.
     */
    function mend(
      by: Being,
      tradeName: string,
      thing: Thing,
      means: { tool: Thing } | { contract: Thing } | { bench: number },
    ): boolean {
      const workshop = WORKSHOPS[tradeName];
      const trade = tradeNamed(tradeName);
      if (!workshop || !trade) return false;
      const contract = 'contract' in means ? means.contract : undefined;
      // A bench's charge is a contract's skill, nobody learning from it either.
      const deeded = contract !== undefined || 'bench' in means;
      // Arms; and from Stygian Abyss on what else is worn and has a condition to mend: a jewel, clothing.
      const jewel = JEWELS.includes(thing.graphic) || SA_JEWELS.includes(thing.graphic);
      const wearable =
        engine.era.atLeast('sa') &&
        (thing.wornOn !== undefined || jewel) &&
        conditionOf(thing) !== undefined;
      if (!thing.arms && !wearable) {
        if (deeded)
          by.tellCliloc(500426); // You can't repair that.
        else by.tell('You cannot repair that.');
        return false;
      }
      // From High Seas a thing that Cannot Be Repaired is not (a Fundamental reforging's, Publish 74).
      if (
        engine.era.atLeast('hs') &&
        (thing.data['properties'] as Record<string, unknown> | undefined)?.['noRepair']
      )
        return (by.tellCliloc(1044277), false); // That item cannot be repaired.
      // Any trade but the smith's mends only what it makes.
      if (
        workshop.repairs !== 'always' &&
        !trade.recipes.some((recipe) => makes(recipe, thing.graphic)) &&
        !(tradeName === 'Tinkering' && wearable && jewel)
      )
        return (
          deeded
            ? by.tellCliloc(1061136)
            : by.tell('You cannot repair that using this type of tool.'), // You cannot repair that item with this type of repair contract.
          false
        );
      const skillName = trade.skill;
      if (!thing.holder?.is(by))
        return (by.tell('The item must be in your backpack to repair it.'), false);
      const state = conditionOf(thing);
      if (!state || state.hits >= state.most)
        return (by.tell('That item is in full repair.'), false);
      const skill =
        'bench' in means
          ? means.bench
          : contract
            ? Number(contract.data['skill'] ?? 0)
            : by.skill(skillName);
      // What a mending may cost it of what it can ever be: a point from Age of Shadows on; before it, one for a smith of ninety, two of
      // seventy, and three below. A thing with no more than that left is not mended at all.
      const lost = engine.era.atLeast('aos') || skill >= 90 ? 1 : skill >= 70 ? 2 : 3;
      if (state.most <= lost)
        return (
          by.tell(
            'That item has been repaired many times, and will break if repairs are attempted again.',
          ),
          false
        );
      // It costs that forty times in a hundred, a time more for each point of condition lost and one less for every ten of skill.
      if (
        40 + (state.most - state.hits) - Math.floor(skill / 10) >
        Math.floor(Math.random() * 100)
      ) {
        state.most = Math.max(1, state.most - lost);
        state.hits = Math.max(0, Math.min(state.most, state.hits - lost));
      }
      by.sound(workshop.sound);
      by.animate(9);
      // The worse its state, the harder: a thing at its last is a job for a master.
      const difficulty = (((state.most - state.hits) * 1250) / Math.max(1, state.most) - 250) * 0.1;
      // A contract's skill is a fixed thing, and nobody learns from it.
      const odds = (skill - (difficulty - 25)) / 50;
      const mended = deeded
        ? odds >= 1 || (odds > 0 && odds >= Math.random())
        : by.checkSkill(skillName, odds) || by.isStaff;
      if (mended) state.hits = state.most;
      thing.set('hits', state.hits);
      thing.set('maxHits', state.most);
      if ('tool' in means) wearTool(by, means.tool);
      if (contract) {
        contract.remove();
        if (mended)
          by.tellCliloc(1044279); // You repair the item.
        else by.tellCliloc(1061137); // You fail to repair the item. [And the contract is destroyed]
      } else if ('bench' in means)
        by.tellCliloc(mended ? 1044279 : 1044280); // You repair the item. / You fail to repair the item.
      else by.tell(mended ? 'You repair the item.' : 'You fail to repair the item.');
      if (mended)
        engine.announce('craft.repaired', {
          ...engine.describe(by),
          item: thing.name,
          graphic: thing.graphic,
          ...(contract ? { contract: true } : {}),
          ...('bench' in means ? { bench: true } : {}),
        });
      return true;
    }

    /**
     * A tinker's tools taken to a thing of metal that walks: a golem, a
     * clockwork scorpion, a leather wolf, a vollem, an automaton. Within two
     * paces, and its master within ten where it is another's. What is mended
     * is what it has lost, no more than six tenths of the tinker's skill, and
     * a sixth of that where the skill fails; it takes an iron ingot for every
     * five hit points (as many as there are, if fewer; a golem bronze where
     * there is no iron), and the tinker waits ten seconds, less a second for
     * every 16.65 of skill, before the next. Nobody learns from it.
     */
    function mendCreature(by: Being, tool: Thing, creature: Being): void {
      const tradeName = tradeOf(tool);
      const workshop = tradeName === undefined ? undefined : WORKSHOPS[tradeName];
      const kind = creature.kind.replaceAll(' ', '');
      const least = MENDED_CREATURES[kind];
      if (tradeName !== 'Tinkering' || !workshop || least === undefined || creature.isPlayer)
        return by.tellCliloc(500426); // You can't repair that.
      const problem = workshopProblem(by, tool, workshop);
      if (problem) return say(by, problem);
      const name = creature.name;
      const told = (cliloc: number): void => by.tellCliloc(cliloc, undefined, { args: name });
      if (creature.map !== by.map || by.distanceTo(creature) > 2) return told(1113612); // You must move closer to attempt to repair ~1_CREATURE~.
      if (creature.dead) return by.tellCliloc(500426);
      let lost = creature.hitsMax - creature.hits;
      if (lost <= 0) return told(1113613); // ~1_CREATURE~ doesn't appear to be damaged.
      const skill = by.skill('Tinkering');
      if (skill < least && !by.isStaff) return told(least >= 80 ? 1157049 : 1113614); // You must have at least 80 tinkering skill to attempt to repair ~1_CREATURE~. / You must have some tinkering skills to attempt to repair a ~1_CREATURE~.
      if (by.data['mendingCreature']) return told(1113611); // You must wait a moment before attempting to repair ~1_CREATURE~ again.
      const master = creature.master;
      if (creature.masterSerial !== undefined && creature.masterSerial !== by.serial)
        if (!master || master.map !== by.map || master.distanceTo(by) > 10)
          return by.tellCliloc(1157045); // The pet's owner must be nearby to attempt repair.
      lost = Math.min(lost, Math.floor(skill * 0.6));
      if (Math.random() >= skill / 100 && !by.isStaff) lost = Math.trunc(lost / 6);
      const wanted = Math.floor((lost + 4) / 5);
      const bronze = METALS.find((one) => one.name === 'bronze');
      const metal = has(by, [INGOTS]) > 0 ? undefined : kind === 'golem' ? bronze : undefined;
      if (wanted <= 0 || has(by, [INGOTS], metal) <= 0)
        return kind === 'golem' ? told(1113615) : by.tellCliloc(1044037); // You need some iron or bronze ingots to repair the ~1_CREATURE~. / You do not have sufficient metal to make that.
      spend(by, [INGOTS], wanted, metal);
      creature.setHits(Math.min(creature.hitsMax, creature.hits + lost));
      by.sound(workshop.sound);
      by.animate(9);
      wearTool(by, tool);
      by.refreshStatus();
      told(lost > 1 ? 1113616 : 1157030); // You repair ~1_CREATURE~. / You repair ~1_CREATURE~, but it barely helps.
      by.data['mendingCreature'] = true;
      engine.later(Math.max(0.5, 10 - skill / 16.65), () => {
        delete by.data['mendingCreature'];
      });
      engine.announce('craft.repaired', {
        ...engine.describe(by),
        item: name,
        creature: creature.serial,
        hits: lost,
      });
    }

    /** What was pointed at with a trade's Repair: a creature a tinker mends, or a thing. */
    const repairPicked = (
      by: Being,
      tool: Thing,
      picked: { being?: Being; thing?: Thing },
    ): void => {
      if (picked.being && !picked.being.isPlayer) return mendCreature(by, tool, picked.being);
      if (picked.thing) repair(by, tool, picked.thing);
    };

    /** A repair bench's mending: what of someone's to mend by a trade at a skill, whether it was tried (the bench then spends a charge). */
    function benchMend(by: Being, tradeName: string, thing: Thing, skill: number): boolean {
      const workshop = WORKSHOPS[tradeName];
      if (!workshop || !mends(workshop)) return (by.tellCliloc(500426), false); // You can't repair that.
      return mend(by, tradeName, thing, { bench: skill });
    }

    // ---- repair service contracts ----------------------------------------------

    /** What a contract's skill makes its writer, by tens: the titles (the client's words 1061123 on, and 1062008 on past a hundred). */
    const TITLES: Readonly<Record<number, string>> = {
      5: 'an Apprentice',
      6: 'a Journeyman',
      7: 'an Expert',
      8: 'an Adept',
      9: 'a Master',
      10: 'a Grandmaster',
      11: 'an Elder',
      12: 'a Legendary',
    };
    const titleOf = (skill: number): string =>
      TITLES[Math.min(12, Math.floor(skill / 10))] ??
      (skill >= 40 ? 'a Novice' : skill >= 30 ? 'a Neophyte' : 'a Newbie');

    /** Writes a contract on a blank scroll: at fifty skill or more, at the writer's skill rounded down to the ten. */
    function writeContract(by: Being, tradeName: string, scroll: Thing): void {
      const workshop = WORKSHOPS[tradeName];
      const trade = tradeNamed(tradeName);
      if (!workshop?.contract || !trade) return by.tellCliloc(500426); // You can't repair that.
      if (!scroll.holder?.is(by) && !(scroll.spot && by.distanceTo(scroll.spot) <= 2))
        return by.tellCliloc(500446); // That is too far away.
      const skill = by.skill(trade.skill);
      if (skill < 50) return by.tellCliloc(1047005); // You must be at least apprentice level to create a repair service contract.
      const level = Math.min(120, Math.floor(skill / 10) * 10);
      scroll.consume(1);
      const contract = by.give('repair service contract', 1);
      if (!contract) return;
      contract.set('trade', tradeName);
      contract.set('skill', level);
      contract.set('maker', by.name);
      contract.rename(
        `a repair service contract from ${titleOf(level)} ${workshop.contract.title}`,
      );
      by.tellCliloc(500442); // You create the item and put it in your backpack.
      engine.announce('craft.made', {
        ...engine.describe(by),
        trade: tradeName,
        item: 'repair service contract',
        graphic: contract.graphic,
        amount: 1,
        exceptional: false,
      });
    }

    /** In the pack, in a town, within six paces of a shopkeeper of its trade: what to mend with it. */
    function useContract(contract: Thing, by: Being): void {
      const tradeName = String(contract.data['trade'] ?? 'Blacksmithy');
      const workshop = WORKSHOPS[tradeName];
      const check = (): boolean => {
        if (!contract.exists || !contract.holder?.is(by)) return (by.tellCliloc(1047012), false); // The contract must be in your backpack to use it.
        if (!workshop?.contract || !mends(workshop)) return (by.tellCliloc(500426), false); // You can't repair that.
        if (
          engine.placeAt(by)?.kind !== 'town' ||
          !by
            .nearby(6)
            .some((one) => !one.isPlayer && !one.dead && workshop.contract!.near.includes(one.kind))
        )
          return (by.tellCliloc(workshop.contract.notNear), false);
        return true;
      };
      if (!check()) return;
      by.tellCliloc(1044276); // Target an item to repair.
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing || !check()) return;
          if (!thing.holder?.is(by) && !(thing.spot && by.distanceTo(thing.spot) <= 2))
            return by.tellCliloc(500446); // That is too far away.
          mend(by, tradeName, thing, { contract });
        },
        undefined,
        { ground: false },
      );
    }

    // ---- smelting down ----------------------------------------------------------

    /**
     * The recipe a thing was made by, for what is done only to what the trade
     * itself makes (melting down, enhancing): the one that names its very
     * kind, else the plain thing's. An artifact that only has the look of a
     * thing the trade makes is none of its making.
     */
    const ownRecipeFor = (tradeName: string, thing: Thing): Recipe | undefined => {
      const made = (tradeNamed(tradeName)?.recipes ?? []).filter((recipe) =>
        makes(recipe, thing.graphic),
      );
      return (
        made.find((recipe) => recipe.label === thing.kind) ??
        (thing.data['artifact'] === true ? undefined : made[0])
      );
    };

    /** What melting a thing down by a trade's recipes is: its recipe, metal and the ingots it gives, or nothing for what is not arms or armour of metal that took more than one ingot to make. */
    const meltingOf = (tradeName: string, thing: Thing) => {
      const material = materialNamed(thing.data['material'] as string | undefined);
      const recipe = thing.arms ? ownRecipeFor(tradeName, thing) : undefined;
      const metal = recipe?.needs[0];
      if (
        !recipe ||
        !metal?.graphics.includes(INGOTS) ||
        amountOf(metal) < 2 ||
        (material && material.sort !== 'metal')
      )
        return undefined;
      const made = thing.data['crafted'] === true;
      return { recipe, material, made, amount: made ? Math.trunc(amountOf(metal) * 0.66) : 1 };
    };
    /** Whether someone knows the metal a melting is of: Mining or Blacksmithing up to what the metal takes to work (staff always). */
    const knowsMetal = (by: Being, melting: NonNullable<ReturnType<typeof meltingOf>>): boolean =>
      !melting.material ||
      Math.max(by.skill('Mining'), by.skill('Blacksmithy')) >= melting.material.craftSkill ||
      by.isStaff;

    /** Melts a thing down into ingots in someone's pack, with nothing said: whether it was. */
    function meltDown(by: Being, thing: Thing): 'melted' | 'unskilled' | 'no' {
      const melting = meltingOf('Blacksmithy', thing);
      if (!melting) return 'no';
      if (!knowsMetal(by, melting)) return 'unskilled';
      melt(by, thing, melting);
      return 'melted';
    }

    /** The melting itself: the thing gone, the ingots given, the forge heard, the API told. */
    function melt(
      by: Being,
      thing: Thing,
      melting: NonNullable<ReturnType<typeof meltingOf>>,
    ): void {
      const { recipe, material, amount } = melting;
      thing.remove();
      if (material) by.give(ingotKind(material.name), amount);
      else by.give(INGOTS, amount);
      by.sound(0x2a);
      by.sound(0x240);
      by.refreshStatus();
      engine.announce('craft.resmelted', {
        ...engine.describe(by),
        item: recipe.label,
        graphic: recipe.graphic,
        ingots: amount,
        metal: material?.name ?? 'iron',
      });
    }

    /** Melts arms or armour of metal back into ingots of its colour: two thirds of what it took for what a player made, one for anything else. */
    function resmelt(by: Being, tool: Thing, thing: Thing): void {
      const tradeName = tradeOf(tool) ?? 'Blacksmithy';
      const workshop = WORKSHOPS[tradeName];
      if (!workshop?.resmelts) return by.tellCliloc(1044272); // You can't melt that down into ingots.
      const problem = workshopProblem(by, tool, workshop);
      if (problem) return say(by, problem);
      if (!thing.holder?.is(by) && !(thing.spot && by.distanceTo(thing.spot) <= 2))
        return by.tellCliloc(500446); // That is too far away.
      // Only what is of metal, and took more than one ingot of it to make.
      const melting = meltingOf(tradeName, thing);
      if (!melting) return by.tellCliloc(1044272);
      if (!knowsMetal(by, melting)) return by.tellCliloc(1044269); // You have no idea how to work this metal.
      melt(by, thing, melting);
      by.tellCliloc(melting.made ? 1044270 : 500418); // You melt the item down into ingots. / This item is of imported material, probably bought from a store, and does not yield much metal.
    }

    // ---- enhancing ----------------------------------------------------------------

    /**
     * What a trade enhances with, in this era: the coloured sort its own
     * recipes are worked in (a smith's metal, a tailor's leather), and nothing
     * for a trade that does not enhance yet or works no coloured material.
     */
    function enhancesWith(tradeName: string): Sort | undefined {
      const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
      if (!workshop?.enhances || !trade || !engine.era.atLeast(workshop.enhances)) return undefined;
      return trade.recipes
        .map((recipe) => sortOf(recipe, tradeName))
        .find((sort) => sort !== undefined);
    }

    /** Enhances arms or armour of plain metal, leather or (from Mondain's Legacy on) wood with the coloured sort its maker works in. */
    function enhance(by: Being, tool: Thing, thing: Thing): void {
      const tradeName = tradeOf(tool) ?? 'Blacksmithy';
      const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
      const sort = enhancesWith(tradeName);
      if (!workshop || !trade || !sort) return by.tellCliloc(1061011); // You cannot enhance this type of item with the properties of the selected special material.
      const material = workingIn(by, sort);
      if (!material) return by.tellCliloc(1061010); // You must select a special material in order to enhance an item with its properties.
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1061005); // The item must be in your backpack to enhance it.
      // Nor what a transmogrification potion made, from Endless Journey (game/features/store-items/transmogrification.ts).
      if (thing.data['transmogrified'] === true) return by.tellCliloc(1061011);
      const recipe = thing.arms ? ownRecipeFor(tradeName, thing) : undefined;
      if (!recipe || recipe.plain || sortOf(recipe, tradeName) !== sort)
        return by.tellCliloc(1061011);
      const problem = workshopProblem(by, tool, workshop);
      if (problem) return say(by, problem);
      if (chance(by, tradeName, recipe) <= 0) return by.tellCliloc(1044153); // You don't have the required skills to attempt this item.
      if (by.skill(trade.skill) < material.craftSkill && !by.isStaff) return by.tell(NO_IDEA[sort]);
      const woods = worksWoods(tradeName);
      const short = recipe.needs.find(
        (need) => has(by, need.graphics, material, need.label, woods) < amountOf(need),
      );
      if (short)
        return by.tell(`You do not have enough ${material.name} ${short.label} to make that.`);
      if (thing.data['material'] !== undefined) return by.tellCliloc(1061012); // This item is already enhanced with the properties of a special material.
      const arms = thing.arms!;
      const of = arms.weapon ? material.weapon : material.armour;
      const properties = (thing.data['properties'] as Record<string, number> | undefined) ?? {};
      const state = conditionOf(thing);
      const durability = state?.most ?? between(31, 80);
      // The rolls: one for each thing the metal gives, harder for what the thing already has of it.
      let base = 20;
      const skill = Math.floor(by.skill(trade.skill));
      if (skill >= 100) base -= Math.trunc((skill - 90) / 10);
      const odds: number[] = [];
      const kinds = ['physical', 'fire', 'cold', 'energy', 'poison'] as const;
      if (arms.weapon) {
        // A weapon's other kinds of harm are rolled for as nothing it has.
        for (const kind of kinds)
          if (kind !== 'physical' && (material.weapon.kinds?.[kind] ?? 0) > 0) odds.push(base);
      } else
        for (const kind of kinds)
          if ((armourResists(material, engine.era)[kind] ?? 0) > 0)
            odds.push(base + (arms.resists?.[kind] ?? 0));
      if (of.durability) odds.push(base + Math.trunc(durability / 40));
      if (of.luck) odds.push(base + 10 + Math.trunc((properties['luck'] ?? 0) / 2));
      if (of.lowerRequirements)
        odds.push(base + Math.trunc((properties['lowerRequirements'] ?? 0) / 4));
      if (arms.weapon && (properties['damageIncrease'] ?? 0) > 0)
        odds.push(base + Math.trunc((properties['damageIncrease'] ?? 0) / 4));
      let result: 'success' | 'failure' | 'broken' = 'success';
      for (const one of odds) {
        const roll = Math.floor(Math.random() * 100);
        if (roll < 10) result = 'failure';
        else if (roll < one) result = 'broken';
        if (result !== 'success') break;
      }
      const half = (need: { amount: number; aosAmount?: number }): number =>
        Math.max(1, Math.floor(amountOf(need) / 2));
      by.sound(workshop.sound);
      if (tradeName === 'Blacksmithy') wearHeldHammer(by, tool);
      if (result === 'success') {
        for (const need of recipe.needs)
          spend(by, need.graphics, amountOf(need), material, need.label, woods);
        if (!state) {
          thing.set('hits', durability);
          thing.set('maxHits', durability);
        }
        ofMaterial(thing, material);
        by.tellCliloc(1061008); // You enhance the item with the properties of the special material.
      } else {
        for (const need of recipe.needs)
          spend(by, need.graphics, half(need), material, need.label, woods);
        if (result === 'broken') thing.remove();
        by.tellCliloc(result === 'broken' ? 1061080 : 1061082); // You attempt to enhance the item, but fail catastrophically. The item is lost. / ...but fail. Some material is lost in the process.
      }
      by.refreshStatus();
      engine.announce('craft.enhanced', {
        ...engine.describe(by),
        item: recipe.label,
        graphic: recipe.graphic,
        metal: material.name,
        result,
      });
    }

    // ---- altering into a gargoyle's ---------------------------------------------

    /** Whether a soul forge stands near enough to alter at (soul-forges.ts). */
    const byForge = (by: Being): boolean =>
      use<SoulForges>('soul-forges')?.near(by, ALTER_RANGE) === true;

    function alterationOf(tradeName: string, thing: Thing): Alteration | undefined {
      if (!engine.era.atLeast('sa') || !WORKSHOPS[tradeName]?.alters) return undefined;
      return engine
        .crafts()
        [tradeName]?.alters?.find(
          (one) =>
            one.fromGraphics.includes(thing.graphic) &&
            (one.since === undefined || engine.era.atLeast(one.since)),
        );
    }

    /** The trades that alter, from Stygian Abyss on. */
    const alteringTrades = (): string[] =>
      engine.era.atLeast('sa')
        ? Object.keys(WORKSHOPS).filter(
            (name) => WORKSHOPS[name]?.alters && (engine.crafts()[name]?.alters?.length ?? 0) > 0,
          )
        : [];

    /**
     * Whether a thing is one that may be altered: a plain one, made by its
     * look or of the very kind the alteration names (an elven quiver), never
     * an artifact or reward of a kind of its own, nor a piece of an item set,
     * nor a quest's; nor one that is Antique (High Seas' negative property),
     * a Vice vs Virtue reward (game/features/vice-vs-virtue/index.ts) or a
     * veteran's reward (game/features/veteran-rewards/index.ts).
     */
    const alterable = (thing: Thing, alteration: Alteration): boolean =>
      (thing.madeAs === undefined || thing.kind === alteration.from) &&
      !thing.questItem &&
      !(thing.data['properties'] as Record<string, unknown> | undefined)?.['antique'] &&
      use<{ isVvVItem?(thing: Thing): boolean }>('vvv')?.isVvVItem?.(thing) !== true &&
      thing.data['rewardYear'] === undefined &&
      !use<{ setOf?(thing: Thing): unknown }>('item-sets')?.setOf?.(thing);

    /** What a thing has of each resistance of its own, without what it has been given. */
    const baseResists = (thing: Thing): Record<string, number> => {
      const given = (thing.data['resists'] as Record<string, number> | undefined) ?? {};
      return Object.fromEntries(
        Object.entries(thing.arms?.resists ?? {}).map(([kind, amount]) => [
          kind,
          amount - (given[kind] ?? 0),
        ]),
      );
    };

    /** What is not carried over to what a thing is altered into: what its look alone says. */
    const NOT_CARRIED = new Set(['weight']);

    function alter(by: Being, means: { tool: Thing } | { contract: Thing }, thing: Thing): void {
      const contract = 'contract' in means ? means.contract : undefined;
      const tradeName =
        'tool' in means
          ? (tradeOf(means.tool) ?? 'Blacksmithy')
          : String(means.contract.data['trade'] ?? '');
      const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
      const done = (cliloc: number): void => {
        by.tellCliloc(cliloc);
        if ('tool' in means && means.tool.exists) reopen(by, means.tool, tradeName);
      };
      if (!workshop?.alters || !trade || !engine.era.atLeast('sa')) return done(1094728); // You may not alter that item.
      if (!by.pack || !thing.isWithin(by.pack)) return done(1094729); // The item must be in your backpack for you to alter it.
      // A blank scroll is written into an alter service contract by a grandmaster.
      if (BLANK_SCROLLS.includes(thing.graphic)) {
        if (contract) return done(1094728);
        if (by.skill(trade.skill) < 100 && !by.isStaff) return done(1111869); // You must be at least grandmaster level to create an alter service contract.
        thing.consume(1);
        const written = by.give('alter service contract', 1);
        written?.set('trade', tradeName);
        written?.set('maker', by.name);
        if (written)
          engine.announce('craft.made', {
            ...engine.describe(by),
            trade: tradeName,
            item: 'alter service contract',
            graphic: written.graphic,
            amount: 1,
            exceptional: false,
          });
        return done(1044154); // You create the item.
      }
      // An artifact with a gargoyle's make of its own (Time of Legends' Shadowguard's): altered into
      // that by its one trade, what it is carried over but what the new make is proof against.
      const artifactTo = thing.data['alterTo'];
      if (typeof artifactTo === 'string') {
        if (thing.data['alterTrade'] !== tradeName) return done(contract ? 1094793 : 1094728); // You cannot alter that item with this type of alter contract. / You may not alter that item.
        if (!byForge(by)) return done(1111867); // You must be near a soulforge to alter an item.
        if (!contract && by.skill(trade.skill) < 100 && !by.isStaff) return done(1111870); // You must be at least grandmaster level to alter an item.
        const made = by.give(artifactTo, 1);
        if (!made) return done(1094728);
        const keepResists = thing.data['randomResist'] === true;
        // Its name is the new make's own where that has one (the Cloak of Light's Wing Armor of Light).
        const ownName = made.data['cliloc'] !== undefined;
        for (const [key, value] of Object.entries(thing.data))
          if (!NOT_CARRIED.has(key) && key !== 'alterTo' && key !== 'alterTrade')
            if (key !== 'resists' || keepResists)
              if (key !== 'cliloc' || !ownName) made.set(key, value);
        made.set('alterTo', undefined);
        made.set('alterTrade', undefined);
        if (thing.hue) made.setHue(thing.hue);
        made.set('altered', true);
        const was = thing.name;
        thing.remove();
        contract?.remove();
        by.refreshStatus();
        engine.announce('craft.altered', {
          ...engine.describe(by),
          trade: tradeName,
          item: was,
          into: artifactTo,
          graphic: made.graphic,
          ...(contract ? { contract: true } : {}),
        });
        return done(1094727); // You have altered the item.
      }
      const alteration = alterationOf(tradeName, thing);
      if (!alteration || !alterable(thing, alteration)) {
        // A contract of one trade for what another alters.
        const other = alteringTrades().find((name) => alterationOf(name, thing));
        return done(contract && other ? 1094793 : 1094728); // You cannot alter that item with this type of alter contract. / You may not alter that item.
      }
      if (!byForge(by)) return done(1111867); // You must be near a soulforge to alter an item.
      if (!contract && by.skill(trade.skill) < 100 && !by.isStaff) return done(1111870); // You must be at least grandmaster level to alter an item.
      if (thing.contents().length > 0) return by.tell('Empty it first.');
      const made =
        (engine.named(alteration.to)?.kind !== undefined ? by.give(alteration.to, 1) : undefined) ??
        by.give(alteration.graphic, 1);
      if (!made) return done(1094728);
      // What it was carries over: its colour, its make and maker, its condition, its properties and the rest of what it keeps.
      const before = baseResists(thing);
      const after = baseResists(made);
      for (const [key, value] of Object.entries(thing.data))
        if (!NOT_CARRIED.has(key)) made.set(key, value);
      if (thing.hue) made.setHue(thing.hue);
      // Armour keeps what it was proof against: where the old piece had more of a resistance of its own, the new one is given the difference.
      if (made.arms?.armour !== undefined) {
        const given: Record<string, number> = {
          ...((thing.data['resists'] as Record<string, number> | undefined) ?? {}),
        };
        for (const [kind, amount] of Object.entries(before))
          if (amount > (after[kind] ?? 0))
            given[kind] = (given[kind] ?? 0) + amount - (after[kind] ?? 0);
        if (Object.keys(given).length > 0) made.set('resists', given);
      }
      // A fine thing is still known by its maker; one with a name of its own (a recipe's artifact) keeps it.
      if (thing.data['quality'] === 'exceptional' && typeof thing.data['maker'] === 'string')
        made.rename(`exceptional ${alteration.to} (crafted by ${thing.data['maker']})`);
      else if (thing.named) made.rename(thing.name);
      made.set('altered', true);
      const was = thing.name;
      thing.remove();
      contract?.remove();
      by.refreshStatus();
      engine.announce('craft.altered', {
        ...engine.describe(by),
        trade: tradeName,
        item: was,
        into: alteration.to,
        graphic: made.graphic,
        ...(contract ? { contract: true } : {}),
      });
      done(1094727); // You have altered the item.
    }

    /** In the pack: what to alter with it, near a soul forge, by whoever holds it. */
    function useAlterContract(contract: Thing, by: Being): void {
      if (!contract.exists || !by.pack || !contract.isWithin(by.pack))
        return by.tellCliloc(1047012); // The contract must be in your backpack to use it.
      by.tellCliloc(1094730); // Target the item to altar
      by.pickThen((picked) => picked?.thing && alter(by, { contract }, picked.thing), undefined, {
        ground: false,
      });
    }

    // ---- the maker's mark, making again, and making a number -------------------

    /**
     * Whether a maker's mark goes on what a grandmaster makes exceptional, for
     * each trade: saved with the character, as the game keeps it. Marked
     * unless chosen otherwise.
     */
    const marks = {
      of(by: Being, tradeName: string): MarkChoice {
        const chosen = (by.saved['craftMarks'] as Record<string, string> | undefined)?.[tradeName];
        return MARK_CHOICES.find((one) => one === chosen) ?? 'mark';
      },
      /** The next choice, as the window's button turns it: mark, do not mark, ask, mark. */
      turn(by: Being, tradeName: string): void {
        const next =
          MARK_CHOICES[(MARK_CHOICES.indexOf(marks.of(by, tradeName)) + 1) % MARK_CHOICES.length]!;
        const all = {
          ...((by.saved['craftMarks'] as Record<string, string> | undefined) ?? {}),
        };
        if (next === 'mark') delete all[tradeName];
        else all[tradeName] = next;
        by.save('craftMarks', Object.keys(all).length > 0 ? all : undefined);
      },
    };

    /**
     * The last ten things someone began to make in each trade, the latest
     * first: LAST TEN, whose first is MAKE LAST's. Saved with the character,
     * by name and group; one no longer made in the shard's era is passed over.
     */
    interface Recent {
      label: string;
      group: string;
    }
    const lastTen = {
      kept(by: Being): Record<string, readonly Recent[]> {
        return (by.saved['craftLastTen'] as Record<string, readonly Recent[]> | undefined) ?? {};
      },
      of(by: Being, tradeName: string): Offer[] {
        return (lastTen.kept(by)[tradeName] ?? []).flatMap((one) => {
          const recipe = recipeNamed(tradeName, one);
          return recipe ? [recipe] : [];
        });
      },
      add(by: Being, tradeName: string, recipe: Recipe): void {
        const was = (lastTen.kept(by)[tradeName] ?? []).filter(
          (one) => one.label !== recipe.label || one.group !== recipe.group,
        );
        by.save('craftLastTen', {
          ...lastTen.kept(by),
          [tradeName]: [{ label: recipe.label, group: recipe.group }, ...was].slice(0, 10),
        });
      },
    };

    /**
     * DO NOT COLOR, from Age of Shadows: whether what someone makes in a trade
     * keeps its own colour rather than its material's, as they have chosen it
     * in the trade's window. Saved with the character, for each trade.
     */
    const doesNotColour = (by: Being, tradeName: string): boolean =>
      engine.era.atLeast('aos') &&
      (by.saved['craftDoNotColor'] as Record<string, boolean> | undefined)?.[tradeName] === true;
    const turnColour = (by: Being, tradeName: string): void => {
      const all = {
        ...((by.saved['craftDoNotColor'] as Record<string, boolean> | undefined) ?? {}),
      };
      if (all[tradeName]) delete all[tradeName];
      else all[tradeName] = true;
      by.save('craftDoNotColor', Object.keys(all).length > 0 ? all : undefined);
    };

    /** What a trade's window shows on its right, kept for each trade while its maker is in the game: nothing until a group is chosen. */
    const shownOf = (by: Being, tradeName: string): Shown | undefined =>
      (by.data['craftShown'] as Record<string, Shown> | undefined)?.[tradeName];
    const setShown = (by: Being, tradeName: string, shown: Shown): void => {
      by.data['craftShown'] = {
        ...((by.data['craftShown'] as Record<string, Shown> | undefined) ?? {}),
        [tradeName]: shown,
      };
    };

    /** A thing of a trade's list in this era, by its name and group. */
    const recipeNamed = (
      tradeName: string,
      which: { label: string; group: string },
    ): Offer | undefined =>
      tradeNamed(tradeName)?.recipes.find(
        (recipe) => recipe.label === which.label && recipe.group === which.group,
      );

    /**
     * From Stygian Abyss, a number of the same thing being made one after
     * another (MAKE NUMBER, one to a hundred; MAKE MAX, until something
     * runs out): kept while they are in the game.
     */
    /** One making of a making of a number, told how it went. */
    interface RunTurn {
      /** Whether the work was done (made, or failed by the skill), and whether it wore the tool out. */
      done(went: boolean, wornOut: boolean): void;
    }
    interface Run extends Making {
      trade: string;
      label: string;
      group: string;
      /** The tool that wore out while it went on, by its serial. */
      worn?: number;
    }
    const runOf = (by: Being): Run | undefined => by.data['craftRun'] as Run | undefined;
    const endRun = (by: Being, run: Run): void => {
      if (runOf(by) === run) delete by.data['craftRun'];
    };
    /** How far a making has gone, for the windows: from Stygian Abyss, nothing being made 0 of 1, as the game shows it. */
    const makingOf = (by: Being): Making | undefined => {
      if (!engine.era.atLeast('sa')) return undefined;
      const run = runOf(by);
      return run ? { done: run.done, total: run.total } : { done: 0, total: 1 };
    };
    const withMaking = (by: Being): { making?: Making } => {
      const making = makingOf(by);
      return making ? { making } : {};
    };

    /** Begins making a number of a thing: the first is begun after as long as each takes, and a second more. */
    function startRun(by: Being, tool: Thing, tradeName: string, recipe: Offer, total: number) {
      const run: Run = {
        trade: tradeName,
        label: recipe.label,
        group: recipe.group,
        done: 0,
        total,
      };
      by.data['craftRun'] = run;
      engine.later(mine.makingSeconds + 1, () => runOn(by, tool, run));
    }

    /**
     * The next of a making of a number. As in the game it stops where a
     * thing cannot be begun or finished for want of something (materials,
     * a tool worn out, the anvil and forge left behind, mana), when the
     * maker dies or leaves the game, or at CANCEL MAKE; a thing that fails
     * by the skill does not stop it. The last is begun with the making over,
     * so the window it brings back counts nothing being made.
     */
    function runOn(by: Being, tool: Thing, run: Run): void {
      if (runOf(by) !== run) return;
      const recipe = recipeNamed(run.trade, run);
      if (by.gone || by.dead || !recipe) return endRun(by, run);
      // A tool worn out stops it, unless a shard's own script finds another of the trade to go on with.
      if (!tool.exists) {
        const worn = tool;
        if (run.worn !== worn.serial) return endRun(by, run);
        delete run.worn;
        const fits = (thing: Thing): boolean =>
          thing.serial !== worn.serial &&
          thing.exists &&
          thing.holder?.is(by) === true &&
          tradeOf(thing) === run.trade &&
          stationTrade(thing) === undefined &&
          !spent(thing) &&
          !inRepairMode(thing) &&
          runicOf(thing)?.name === runicOf(worn)?.name &&
          // A tool of a skill bonus (an ancient smithy hammer, a bulk order's reward) only for another such.
          (thing.data['skillBonuses'] !== undefined) ===
            (worn.data['skillBonuses'] !== undefined) &&
          engine.forbidden('use', by, thing) === undefined;
        const next = helpNow()?.nextTool?.(by, run.trade, fits);
        if (!next || !fits(next)) return endRun(by, run);
        tool = next;
        next.set(SWAPPED_IN, true);
      }
      run.done += 1;
      if (run.done >= run.total) endRun(by, run);
      const begun = make(by, tool, run.trade, recipe, undefined, {
        done(went, wornOut) {
          // Worn out by this making's own work, which a shard's own script may let it go on from (`helpRuns`).
          if (wornOut) run.worn = tool.serial;
          if (runOf(by) !== run) return;
          if (!went) return (endRun(by, run), reopenAfter(by, tool, run.trade));
          engine.later(1, () => runOn(by, tool, run));
        },
      });
      if (begun === undefined && runOf(by) === run) {
        endRun(by, run);
        reopenAfter(by, tool, run.trade);
      }
    }

    /** What a shard's own script has changed about makings of a number (`helpRuns`): nothing, as in the game. */
    let runHelp: RunHelp | undefined;
    /** The help as it is now: the crafting now loaded's (after a reload, a making begun before it asks the new one). */
    const helpNow = (): RunHelp | undefined => {
      const now = use<Partial<Pick<Crafting, 'helpingRuns'>>>('crafting');
      return typeof now?.helpingRuns === 'function' ? now.helpingRuns() : undefined;
    };
    /** The most MAKE NUMBER takes from someone: a hundred, or more where a shard's own script allows it. */
    const mostOf = (by: Being): number => {
      const most = helpNow()?.most?.(by);
      return typeof most === 'number' && Number.isFinite(most)
        ? Math.min(9999, Math.max(100, Math.floor(most)))
        : 100;
    };

    /** The trade's window again where a making of a number stops: none for a tool gone on with in place of a worn one that has been set to repair since, which is for mending alone. */
    const reopenAfter = (by: Being, tool: Thing, tradeName: string): void => {
      if (tool.data[SWAPPED_IN] === true && inRepairMode(tool)) return;
      reopen(by, tool, tradeName);
    };

    /** MAKE NUMBER: how many, typed into the speech bar, from one to a hundred (or the most a shard allows). */
    function askNumber(by: Being, tool: Thing, tradeName: string, recipe: Offer): void {
      const most = mostOf(by);
      by.tellCliloc(1112576); // Please type the amount you wish to create(1 - 100): <Escape to cancel>
      if (most > 100) by.tell(`You may make up to ${most} here.`);
      by.promptThen((typed) => {
        if (by.gone) return;
        if (typed === undefined) {
          by.tellCliloc(501806); // Request cancelled.
          return reopen(by, tool, tradeName);
        }
        const amount = /^\s*[+-]?\d+\s*$/.test(typed) ? Number.parseInt(typed, 10) : 0;
        // As many as may be made now: the help may have changed while they typed.
        if (amount < 1 || amount > mostOf(by)) {
          by.tellCliloc(1112587); // Invalid entry.
          return reopen(by, tool, tradeName);
        }
        startRun(by, tool, tradeName, recipe, amount);
      });
    }

    /** Makes a thing chosen in the trade's windows: the window again, where it could not be begun. */
    function makeChosen(by: Being, tool: Thing, tradeName: string, recipe: Offer): void {
      if (make(by, tool, tradeName, recipe) === undefined) reopen(by, tool, tradeName);
    }

    /** MAKE LAST: the last thing begun in the trade, made again; or that nothing has been yet. */
    function makeLast(by: Being, tool: Thing, tradeName: string): void {
      const recipe = lastTen.of(by, tradeName)[0];
      if (!recipe) {
        by.tellCliloc(1044165); // You haven't made anything yet.
        return reopen(by, tool, tradeName, 1044165);
      }
      makeChosen(by, tool, tradeName, recipe);
    }

    /** CANCEL MAKE: the making of a number stopped; the window again unless a thing is still being made, which brings it back. */
    function cancelMake(by: Being, tool: Thing, tradeName: string): void {
      const run = runOf(by);
      if (run) endRun(by, run);
      if (by.data['crafting'] !== true) reopen(by, tool, tradeName);
    }

    // ---- the window -----------------------------------------------------------

    /** What a trade's window calls the group of each of its recipes: the client's words where the recipe, or another of its group, has them. */
    const groupWords = (recipes: readonly Recipe[]): ((recipe: Recipe) => number | string) => {
      const known = new Map<string, number>();
      for (const { group, groupCliloc } of recipes)
        if (groupCliloc && !known.has(group)) known.set(group, groupCliloc);
      return (recipe) => {
        const words = recipe.groupCliloc ?? known.get(recipe.group) ?? recipe.group;
        const older = OLD_ARMOUR_GROUPS[recipe.group];
        return words === 1111704 && older !== undefined && !engine.era.atLeast('sa')
          ? older
          : words;
      };
    };
    /** The sorts of material a trade works in, as its window lists them. */
    const sortsOf = (tradeName: string, recipes: readonly Recipe[]): Sort[] =>
      [
        ...new Set(
          recipes
            .map((recipe) => sortOf(recipe, tradeName))
            .filter((sort): sort is Sort => sort !== undefined),
        ),
      ].filter((sort) => sort !== 'leather' || engine.era.atLeast('aos'));
    /** A material as the window shows it: the client's words for it, and how much of it someone carries. */
    const materialLine = (by: Being, sort: Sort, material: Material | undefined): MaterialLine => {
      const words = MATERIAL_CLILOCS[sort];
      const index = material ? choicesOf(sort).indexOf(material) + 1 : 0;
      return {
        cliloc: words[index] ?? words[0]!,
        count: has(by, SORT_GRAPHICS[sort], material, undefined, sort === 'wood'),
      };
    };
    /** The client's words for a skill, as the window of one thing names what it takes. */
    const skillCliloc = (name: string): number => {
      const id = client.skills.indexOf(name);
      return name === 'Evaluating Intelligence'
        ? 1002070
        : name === 'Forensic Evaluation'
          ? 1002078
          : name === 'Lockpicking'
            ? 1002097
            : 1044060 + Math.max(0, id);
    };

    /**
     * Shows a trade's window: its groups, and on its right what was last
     * chosen to be shown (a group's things, or the last ten made), or the
     * materials of one of its sorts to choose among (`picking`); under
     * NOTICES what is to be said.
     */
    function reopen(
      by: Being,
      tool: Thing,
      tradeName: string,
      notice?: number | string,
      picking?: 0 | 1,
    ): void {
      const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
      if (!workshop || !trade || by.gone || !tool.exists) return;
      const recipes = trade.recipes;
      // Each group by the client's words where it has them; groups of the same words are one.
      const named = groupWords(recipes);
      const groups = [...new Set(recipes.map(named))];
      const sorts = sortsOf(tradeName, recipes).slice(0, 1);
      // A smith's second list: a dragon's scales, by colour.
      const scaleSmith =
        tradeName === 'Blacksmithy' &&
        recipes.some((recipe) => recipe.needs.some((need) => scalesAsked(need) !== undefined));
      const scaleLines = scaleSmith
        ? SCALE_CHOICES.map(({ colour, cliloc }) => ({
            colour,
            cliloc,
            count: has(by, [SCALES], undefined, undefined, false, colour),
          }))
        : [];
      const pickScales = picking === 1 && scaleSmith;
      const recent = lastTen.of(by, tradeName);
      const shown = shownOf(by, tradeName);
      const listed =
        typeof shown === 'number'
          ? recipes.filter((recipe) => named(recipe) === groups[shown])
          : [];
      const pickSort = picking === undefined ? undefined : sorts[picking];
      // The plain one first, then each colour.
      const choices: readonly (Material | undefined)[] = pickSort
        ? [undefined, ...choicesOf(pickSort)]
        : [];
      const selections: Selections =
        pickSort !== undefined || pickScales
          ? {
              kind: 'materials',
              slot: picking!,
              choices:
                pickSort === undefined
                  ? scaleLines
                  : choices.map((one) => materialLine(by, pickSort, one)),
              ...(engine.era.atLeast('aos') ? { doNotColor: doesNotColour(by, tradeName) } : {}),
            }
          : shown === 'last ten'
            ? { kind: 'last ten', items: recent.map(wordsOf) }
            : typeof shown === 'number' && groups[shown] !== undefined
              ? { kind: 'group', items: listed.map(wordsOf) }
              : undefined;
      const view: CraftView = {
        title: TRADE_TITLES[tradeName] ?? workshop.name,
        groups,
        selections,
        materials: [
          ...sorts.map((sort) => materialLine(by, sort, workingIn(by, sort))),
          ...scaleLines.filter((one) => one.colour === scalesOf(by)),
        ],
        doNotColor: doesNotColour(by, tradeName),
        repair: mends(workshop) || mendsAutomatons(tradeName),
        smelt: workshop.resmelts === true,
        ...(MARKING_TRADES.has(tradeName)
          ? { mark: MARK_CHOICES.indexOf(marks.of(by, tradeName)) as 0 | 1 | 2 }
          : {}),
        enhance: enhancesWith(tradeName) !== undefined,
        // From Stygian Abyss on, altering into a gargoyle's at a soul forge.
        alter: alteringTrades().includes(tradeName),
        // From Mondain's Legacy on, whether what is made is made as quest items.
        ...(engine.era.atLeast('ml') && use<object>('ml-quests') !== undefined
          ? { questItems: by.data['craftQuestItem'] === true }
          : {}),
        ...withMaking(by),
        ...(notice !== undefined ? { notice } : {}),
      };
      craftSheet(view).showThen(by, (answer) => {
        if (!answer || answer.pressed === 'exit') return;
        const pressed = answer.pressed;
        // While a number of things is being made, only CANCEL MAKE does anything.
        if (pressed === 'cancel make') return cancelMake(by, tool, tradeName);
        if (runOf(by)) return;
        if (pressed === 'make last') return makeLast(by, tool, tradeName);
        if (pressed === 'last ten') {
          setShown(by, tradeName, 'last ten');
          return reopen(by, tool, tradeName);
        }
        if (pressed === 'mark') {
          if (MARKING_TRADES.has(tradeName)) marks.turn(by, tradeName);
          return reopen(by, tool, tradeName, undefined, picking);
        }
        if (pressed === 'do not color') {
          if (engine.era.atLeast('aos')) turnColour(by, tradeName);
          return reopen(by, tool, tradeName, undefined, picking);
        }
        if (pressed === 'quest item') {
          by.data['craftQuestItem'] = by.data['craftQuestItem'] !== true;
          return reopen(by, tool, tradeName, undefined, picking);
        }
        if (pressed === 'repair')
          return by.pickThen(
            (picked) => picked && repairPicked(by, tool, picked),
            'What would you mend? (A blank scroll is written into a repair service contract.)',
            { ground: false },
          );
        if (pressed === 'smelt') {
          by.tellCliloc(1044273); // Target an item to recycle.
          return by.pickThen(
            (picked) =>
              picked?.thing && (resmelt(by, tool, picked.thing), reopen(by, tool, tradeName)),
            undefined,
            { ground: false },
          );
        }
        if (pressed === 'alter') {
          if (!byForge(by)) return (by.tellCliloc(1111867), reopen(by, tool, tradeName, 1111867)); // You must be near a soulforge to alter an item.
          by.tellCliloc(1094730); // Target the item to altar
          return by.pickThen(
            (picked) =>
              picked?.thing ? alter(by, { tool }, picked.thing) : reopen(by, tool, tradeName),
            undefined,
            { ground: false },
          );
        }
        if (pressed === 'enhance') {
          const material = workingIn(by, enhancesWith(tradeName));
          if (!material) return (by.tellCliloc(1061010), reopen(by, tool, tradeName, 1061010)); // You must select a special material in order to enhance an item with its properties.
          by.tellCliloc(1061004); // Target an item to enhance with the properties of your selected material.
          return by.pickThen(
            (picked) =>
              picked?.thing && (enhance(by, tool, picked.thing), reopen(by, tool, tradeName)),
            undefined,
            { ground: false },
          );
        }
        if ('group' in pressed) {
          if (groups[pressed.group] !== undefined) setShown(by, tradeName, pressed.group);
          return reopen(by, tool, tradeName);
        }
        if ('choose' in pressed)
          return sorts[pressed.choose] !== undefined || (pressed.choose === 1 && scaleSmith)
            ? reopen(by, tool, tradeName, undefined, pressed.choose)
            : undefined;
        if ('material' in pressed) {
          if (pickScales) {
            const scales = SCALE_CHOICES[pressed.material];
            if (!scales) return;
            by.data['craft scales'] = scales.colour;
            return reopen(by, tool, tradeName);
          }
          if (pickSort === undefined || pressed.material >= choices.length) return;
          const material = choices[pressed.material];
          // A material beyond their skill is not chosen: the game's words for it, in the window.
          if (material && by.baseSkill(trade.skill) < material.craftSkill && !by.isStaff)
            return reopen(by, tool, tradeName, CANNOT_WORK[pickSort]);
          by.data[`craft ${pickSort}`] = material?.name;
          return reopen(by, tool, tradeName);
        }
        const chosen =
          'make' in pressed
            ? { recipe: listed[pressed.make], now: true }
            : 'details' in pressed
              ? { recipe: listed[pressed.details], now: false }
              : 'makeRecent' in pressed
                ? { recipe: recent[pressed.makeRecent], now: true }
                : { recipe: recent[pressed.detailsRecent], now: false };
        if (!chosen.recipe) return;
        if (chosen.now) return makeChosen(by, tool, tradeName, chosen.recipe);
        showRecipe(by, tool, tradeName, chosen.recipe);
      });
    }

    /** One thing by itself, as the game's window of it: MAKE NOW, and from Stygian Abyss MAKE NUMBER and MAKE MAX; BACK (or closing it) to the trade's window. */
    function showRecipe(by: Being, tool: Thing, tradeName: string, recipe: Offer): void {
      const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
      if (!workshop || !trade) return;
      const batches = engine.era.atLeast('sa');
      const woods = worksWoods(tradeName);
      const material = workingIn(by, sortOf(recipe, tradeName));
      const fine = mayBeFine(recipe, tradeName);
      // A scroll's blank scroll is said, not listed.
      const needs =
        recipe.spell !== undefined
          ? recipe.needs.filter((need) => !need.graphics.some((one) => BLANK_SCROLLS.includes(one)))
          : recipe.needs;
      craftItemSheet({
        title: TRADE_TITLES[tradeName] ?? workshop.name,
        label: wordsOf(recipe),
        graphic: recipe.graphic,
        skills: [
          { cliloc: skillCliloc(trade.skill), min: recipe.skill[0] },
          ...recipe.alsoSkills.map((also) => ({ cliloc: skillCliloc(also.skill), min: also.min })),
        ],
        success: chance(by, tradeName, recipe, trade),
        ...(fine
          ? {
              exceptional: exceptionalChance(
                by,
                workshop,
                by.skill(trade.skill),
                rawChance(by, tradeName, recipe, trade),
                tradeName,
              ),
            }
          : {}),
        materials: needs.map((need) => {
          const sort = needSortOf(need.graphics, woods);
          const sorted = sort !== undefined && sort === TRADE_SORTS[tradeName];
          const scales = tradeName === 'Blacksmithy' && scalesAsked(need) !== undefined;
          return {
            label: scales
              ? `${scalesOf(by)} scales`
              : sorted && material
                ? `${material.name} ${need.label}`
                : need.label,
            amount: amountOf(need),
            ...(sorted ? { colours: true } : {}),
          };
        }),
        all: recipe.all,
        markable: fine,
        scroll: recipe.spell !== undefined,
        learnt: knows(by, recipe),
        batches,
      }).showThen(by, (answer) => {
        if (runOf(by)) return;
        const pressed = answer?.pressed ?? 'back';
        if (pressed === 'back') return reopen(by, tool, tradeName);
        if (pressed === 'now') return makeChosen(by, tool, tradeName, recipe);
        if (!batches) return;
        if (pressed === 'number') return askNumber(by, tool, tradeName, recipe);
        // MAKE MAX: as many as can be made, which the game counts as 9999.
        startRun(by, tool, tradeName, recipe, 9999);
      });
    }

    /** From Time of Legends (Publish 94) a tinker's tools mend a fallen automaton's head, though tinkers mend nothing else. */
    const mendsAutomatons = (tradeName: string): boolean =>
      tradeName === 'Tinkering' && engine.era.atLeast('tol');
    /** From Time of Legends a tool set to its repair mode only mends (Publish 94: "All toolkits now have a context menu option to switch to repair mode only"). */
    const inRepairMode = (tool: Thing): boolean =>
      engine.era.atLeast('tol') && tool.data['repairMode'] === true;
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!engine.era.atLeast('tol') || tradeOf(thing) === undefined || viewer.dead) return [];
      if (!thing.holder?.is(viewer)) return [];
      return [
        {
          cliloc: 1157040, // Toggle Repair Mode
          range: 2,
          run: () => {
            if (!thing.exists || !thing.holder?.is(viewer)) return;
            const on = !inRepairMode(thing);
            thing.set('repairMode', on ? true : undefined);
            viewer.tellCliloc(on ? 1157041 : 1157042); // This tool will only repair items in this mode. / This tool is fully functional.
          },
        },
      ];
    }

    function open(by: Being, tool: Thing): void {
      const tradeName = tradeOf(tool);
      const workshop = tradeName === undefined ? undefined : WORKSHOPS[tradeName];
      if (!tradeName || !workshop) return;
      if (inRepairMode(tool)) {
        by.tellCliloc(1044276); // Target an item to repair.
        return void by.pickThen((picked) => picked && repairPicked(by, tool, picked), undefined, {
          ground: false,
        });
      }
      if (!tradeNamed(tradeName)) return by.tell('Nobody here knows that trade.');
      const problem = workshopProblem(by, tool, workshop);
      // From Samurai Empire on a smith's list opens away from an anvil and forge too; making still needs them. A glassblower's never does.
      const farFromForge =
        problem !== undefined &&
        problem === workshop.near?.missing &&
        workshop.opensAway !== undefined &&
        engine.era.atLeast(workshop.opensAway);
      if (problem && !farFromForge) return say(by, problem);
      reopen(by, tool, tradeName);
    }

    provide('crafting', {
      tradeOf,
      open,
      chance,
      canTry,
      knows,
      make,
      repair,
      mendCreature,
      thingMenu,
      resmelt,
      meltable: (thing) => meltingOf('Blacksmithy', thing) !== undefined,
      meltDown,
      enhance,
      useContract,
      benchMend,
      alter,
      useAlterContract,
      alterationOf,
      helpRuns(help) {
        runHelp = help;
      },
      helpingRuns: () => runHelp,
      recipes: (trade) => tradeNamed(trade)?.recipes ?? [],
      exceptionalChance(by, tradeName, recipe) {
        const [workshop, trade] = [WORKSHOPS[tradeName], tradeNamed(tradeName)];
        if (!workshop || !trade || recipe.plain) return 0;
        return exceptionalChance(
          by,
          workshop,
          by.skill(trade.skill),
          rawChance(by, tradeName, recipe, trade),
          tradeName,
        );
      },
    } satisfies Crafting);
  },
  'The trades: making things from materials with a tool and a skill; mending what is worn (a smith always, and from Age of Shadows on a tailor, carpenter or bowyer too), and repair service contracts; smelting arms back to ingots; and from Age of Shadows on enhancing them with coloured metal (from Mondain’s Legacy on, leather too).',
);
