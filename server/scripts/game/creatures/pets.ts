import {
  client,
  system,
  type Being,
  type Creature,
  type Spot,
  type ResistKind,
  type Thing,
} from '@uojs/server/scripting';
import {
  confirmSheet,
  confirmThen,
  escapeMarkup,
  Sheet,
  previews,
  windowKind,
  type ConfirmOptions,
} from '../_ui/index.ts';
import { sayCliloc } from '../people/_people.ts';
import { reach as tamingReach, tameAt } from '../skills/_taming.ts';

/**
 * Creatures that serve someone: pets that were tamed, and what magic calls up.
 *
 * A master speaks to them: "all follow me", "all guard me", "all kill",
 * "all stay", "all come", "all stop", or the same to one by its name
 * ("Dobbin stay"), and by name only "release" and "transfer". A pet does as
 * it is told if it is well enough disposed: the harder it was to tame and the
 * unhappier it is, the likelier it is to ignore its master. Feeding it (drop
 * food on it) keeps it happy; a pet left hungry long enough goes wild. It
 * takes what its kind eats (a creature's `eats`: a dog meat, a horse fruit,
 * vegetables, grain and hay), or any ordinary food where its kind does not
 * say. Those its master has made its friends may tell it to follow, stop and
 * stay, by the menu or by the same words. Let go, or gone wild, it leaves
 * what it carried on the ground. A master's character deleted, whatever
 * served them is let go so, what was stabled for them is gone with its pack
 * (nobody is left to claim it), and the mount they rode goes with them. It is not given away to or by the young
 * unless both are, nor within two minutes of a fight.
 *
 * Decisions that are ours and not the pre-AOS rules', and why:
 *
 * - A master has five "hands": most pets take one, the great ones more.
 *   Ultima Online did not always have this limit; with none, a tamer's zoo is
 *   the strongest thing in the world.
 * - A pet grows hungry only while its master is in the game (a setting):
 *   otherwise a week away would cost every pet not in a stable (stables.ts).
 * - What is summoned is told to guard its summoner, and is gone when its time
 *   is up. Blade spirits and energy vortices serve nobody: they go for
 *   whatever is nearest, their summoner included. They take their
 *   summoner's hands all the same, while they last.
 * - Told to kill something, a pet goes back to following once it is dead.
 *
 * Two sorts of follower serve on terms of their own (adopt's `terms`): an
 * escort (game/quests/escorts.ts) goes with whoever leads it of its own
 * will, takes no orders, is never hungry and is not saved; a hireling
 * (game/people/hirelings.ts) obeys as a pet does, but is paid in gold, not
 * fed, and never bonds.
 *
 * From Samurai Empire on: a pet fed is always made
 * wonderfully happy (before, half the time a step happier); one stabled or claimed from a
 * stable is too; and a player's pets are stabled of themselves when the
 * player leaves the game (or when the server starts, for one away), free,
 * and claimed again as they come back, as far as their hands allow: not
 * what was summoned, nor one
 * being ridden, nor an escort, nor a pack animal with something in its pack.
 *
 * From Mondain's Legacy on: Animal Taming and Animal Lore each count on their
 * own toward obedience; a master's Taming with what they wear counts toward
 * bonding, and one short of it is told so; a pet told to follow, stop or stay
 * does not fight back when attacked; and one told to stop wanders within three
 * tiles of where it was told.
 *
 * From Endless Journey: a bonded ghost comes along as magic carries its
 * master away, whatever it was told (Publish 107: "Bonded pets will now
 * always follow after death"); a bonded pet that is no pack animal never goes
 * wild, but heeds nobody once its goodwill is gone until it is fed, and a
 * ghost is lost only after a day of its master's play away from it, not a day
 * of the clock; and a pack animal or hireling stabled of itself is kept a day
 * and then is gone with its pack, if it was not claimed (all Publish 111).
 * Impossible numbers of a pet's are drawn afresh (Publish 110: pet-training.ts).
 *
 * Pets are saved with the world, as every creature is, each with where it
 * was and how happy, its stats, hit points and skills as they now are (what
 * taming took from them: skills/animal-taming.ts), how many masters it has
 * had and what it carries; one being ridden or in a stable is kept by this
 * system until it is brought back. What is summoned, and an escort, are not
 * saved: they are gone at a restart. A creature that must be beaten into
 * submission before it is tamed says so as a
 * blow takes it to a tenth of its health, while it is nobody's. The server keeps only whose a
 * creature is. A master's status bar counts their followers, and is sent
 * again whenever that changes. Offered to the rest of the game under the
 * name "pets".
 */

type Order = 'follow' | 'guard' | 'attack' | 'stay' | 'come' | 'stop';

/** What is kept for one creature that serves, on the creature itself, so that it outlasts a reading of the scripts. */
interface Service {
  order: Order;
  /** Whom it is to follow or to kill, by serial; its master, if nobody is said. */
  target?: number;
  /** How well disposed it is, from 0 (about to leave) to 100. */
  loyalty: number;
  /** Seconds of its master's company since it last grew hungrier. */
  hungry: number;
  /** For a pet: the number it is kept under, which stays its own while it is ridden or stabled and brought back. */
  id?: number;
  /** For what was summoned: when its time is up, by the game's clock in seconds. */
  until?: number;
  /** Serves nobody: goes for whatever is nearest. */
  wild?: boolean;
  /** For one summoned that serves nobody: who called it up, by serial. It takes their hands all the same. */
  summoner?: number;
  /** The places it takes, where its terms say (an undead commanded by a necromancer's mastery takes two). */
  slots?: number;
  /** Bonded to its master (from Age of Shadows on): it does not die, but stays as a ghost until it is brought back. */
  bonded?: boolean;
  /** Players its master has made its friends: they may tell it to follow, stop and stay, and reach into its pack. */
  friends?: number[];
  /** When its master first fed it, as real time in milliseconds, for bonding a week later. */
  bondingBegin?: number;
  /** From Endless Journey: how long a ghost has been left without its master near while they played, in milliseconds. A day of it, and it is gone. */
  abandonedFor?: number;
  /** A ghost left without its master near: since when, as real time in milliseconds. A day of it, and it is gone. */
  abandoned?: number;
  /** Goes with its master of its own will (an escort): it takes no orders, is never hungry, and is not saved. */
  escort?: boolean;
  /** Serves for pay (a hireling): never hungry, and never bonds. */
  hired?: boolean;
  /** Charmed by Dryad Allure (from Mondain's Legacy on): it takes three hands, never bonds, and is not stabled or given away. */
  allured?: boolean;
}

/** A pet as it is saved. */
interface Saved {
  kind: string;
  name: string;
  body: number;
  owner: number;
  map: number;
  x: number;
  y: number;
  z: number;
  hits: number;
  loyalty: number;
  order: Order;
  /** Its pack, for a pack animal: the item, which is saved with it. */
  pack?: number;
  /** Bonded to its master, when its bonding began, and whether it is a ghost now. */
  bonded?: boolean;
  bondingBegin?: number;
  dead?: boolean;
  /** A hireling, which is paid and not fed. */
  hired?: boolean;
  /** Charmed by Dryad Allure. */
  allured?: boolean;
  /** Its colour, where it has one of its own. */
  hue?: number;
  /** A paragon tamed: one still when it is made again (paragons.ts). */
  paragon?: boolean;
  /** The players its master has made its friends. */
  friends?: number[];
  /** The hands it takes by its terms, where they say. */
  serviceSlots?: number;
  /** Its stats, most hit points and skills (those it has any of), and how many masters it has had: what it is made with again. */
  numbers?: Numbers;
}

/** A pet's own numbers, which taming may have lowered and which it is made with again. */
interface Numbers {
  str: number;
  dex: number;
  int: number;
  hitsMax: number;
  skills: Record<string, number>;
  masters?: number;
  /** From Time of Legends, what animal training has made of it (pet-training.ts), kept as that system keeps it. */
  training?: unknown;
  /** Its own resistances, as it was born with them: the one creature all along, it keeps them however often it is made again. */
  resists?: Record<ResistKind, number>;
  /** Its stamina and mana as they stood: getting off it, or a stable, refills neither. */
  stam?: number;
  mana?: number;
  /** How far its skills may rise, where training has raised that past a hundred. */
  caps?: Record<string, number>;
}

/** A pet that is being ridden, kept here while it is out of the world. */
interface Ridden extends Saved {
  bonded?: boolean;
  bondingBegin?: number;
  hue: number;
  /** Who is riding it. */
  rider: number;
  /** How many of its master's hands it takes, as it did when it was got on. */
  slots: number;
  /** Stabled of itself as its master left the game, to be given back as they come in again (from Samurai Empire on). */
  auto?: boolean;
  /** From Endless Journey, a pack animal or hireling stabled of itself: when (real time, in milliseconds); a day on, it is gone. */
  autoAt?: number;
}

/** A kind of creature as the server keys it: "Energy Vortex" is "energyvortex". */
const keyOf = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
/** From Time of Legends, the slots a pet takes and the taming it takes to control, as animal training keeps them (pet-training.ts). */
const trainedSlots = (pet: Being): number | undefined => {
  const slots = (pet.data['training'] as { slots?: unknown } | undefined)?.slots;
  return typeof slots === 'number' ? slots : undefined;
};
const tamingOf = (pet: Being): number | undefined => {
  const tame = (pet.data['training'] as { tame?: unknown } | undefined)?.tame;
  return typeof tame === 'number' ? tame : pet.natural?.taming;
};
/** From Endless Journey (Publish 111): how long the auto stable keeps a pack animal or a hireling, in milliseconds. */
const AUTO_STABLE_DAY = 24 * 60 * 60 * 1000;
/** From Time of Legends (Publish 98.1): the share of a pet's harm a player is spared. */
export const PET_HARM_TO_PLAYERS = 0.5;

/** What may be summoned, by kind: how many of a summoner's hands it takes, and how hard it is to dispel (by how much Magery, and how steeply). */
const SUMMONS: Readonly<Record<string, { slots: number; difficulty: number; focus: number }>> = {
  bladespirits: { slots: 1, difficulty: 0, focus: 20 },
  energyvortex: { slots: 1, difficulty: 80, focus: 20 },
  summonedairelemental: { slots: 2, difficulty: 117.5, focus: 45 },
  summonedearthelemental: { slots: 2, difficulty: 117.5, focus: 45 },
  summonedfireelemental: { slots: 4, difficulty: 117.5, focus: 45 },
  summonedwaterelemental: { slots: 3, difficulty: 117.5, focus: 45 },
  summoneddaemon: { slots: 4, difficulty: 125, focus: 45 },
  // A necromancer's, from Age of Shadows on: familiars, the revenant, and the raised dead (a mount takes a place; the rest none).
  hordeminionfamiliar: { slots: 1, difficulty: 0, focus: 20 },
  shadowwispfamiliar: { slots: 1, difficulty: 0, focus: 20 },
  darkwolffamiliar: { slots: 1, difficulty: 0, focus: 20 },
  deathadder: { slots: 1, difficulty: 0, focus: 20 },
  vampirebatfamiliar: { slots: 1, difficulty: 0, focus: 20 },
  revenant: { slots: 3, difficulty: 80, focus: 20 },
  // An arcanist's, from Mondain's Legacy on: the fey and the fiend, and the nature's fury (which serves nobody).
  arcanefey: { slots: 1, difficulty: 70, focus: 20 },
  arcanefiend: { slots: 1, difficulty: 70, focus: 20 },
  naturefury: { slots: 1, difficulty: 125, focus: 90 },
  // A mystic's, from Stygian Abyss on: the animated weapon, sent back by anyone, and the rising colossus, whose difficulty
  // grows with its summoner's Mysticism (its `dispel difficulty`, game/magic/mysticism.ts).
  animatedweapon: { slots: 4, difficulty: 0, focus: 20 },
  risingcolossus: { slots: 5, difficulty: 91, focus: 45 },
  // A Spellweaving master's, from Time of Legends on: the summoned reaper, as hard to dispel as the colossus (game/skills/mastery-abilities.ts).
  summonedreaper: { slots: 5, difficulty: 91, focus: 45 },
  // A ninja's Mirror Image takes a place, from Samurai Empire on (game/combat/moves.ts).
  mirrorimage: { slots: 1, difficulty: 0, focus: 20 },
  hellsteed: { slots: 1, difficulty: 0, focus: 20 },
  skeletalmount: { slots: 1, difficulty: 0, focus: 20 },
  // The steeds and familiars of the ethics' powers (game/features/ethics/index.ts): a place each, and not to be dispelled (UNDISPELLABLE).
  ...Object.fromEntries(
    ['holyfamiliar', 'unholyfamiliar', 'holysteed', 'unholysteed'].map((kind) => [
      kind,
      { slots: 1, difficulty: 0, focus: 20 },
    ]),
  ),
  ...Object.fromEntries(
    [
      'lichlord',
      'fleshgolem',
      'lich',
      'skeletalknight',
      'boneknight',
      'mummy',
      'skeletalmage',
      'bonemagi',
      'patchworkskeleton',
      'skeletaldragon',
      'moundofmaggots',
      'wailingbanshee',
      'wraith',
    ].map((kind) => [kind, { slots: 0, difficulty: 0, focus: 20 }]),
  ),
};

/** What is summoned and cannot be sent back by magic: the ethics' steeds and familiars. */
const UNDISPELLABLE = new Set([
  'holyfamiliar',
  'unholyfamiliar',
  'holysteed',
  'unholysteed',
  // A ninja's Mirror Image (game/combat/moves.ts), which heeds no orders either.
  'mirrorimage',
]);

/**
 * Kinds that never bond with their master, being made and not born, and mended rather than raised: golems, Stygian
 * Abyss's clockwork scorpion and vollem (game/features/mad-scientist/index.ts), the leather wolf, and a veteran's
 * gadgetry table golem. The kotl automaton is held as bonded only so that its fall goes the way a bonded pet's does,
 * where it leaves no ghost but its broken head (game/features/kotl-city/automatons.ts): it is never raised.
 */
const NEVER_BONDS = new Set([
  'golem',
  'clockworkscorpion',
  'vollem',
  'leatherwolf',
  'gadgetrytablegolem',
]);

const MAX_LOYALTY = 100;
/** Gold, which some eat. */
const GOLD = 0x0eed;
/** The wolves a dark wolf familiar holds to heel for its necromancer: dire, grey, timber and white wolves, and the bake kitsune. */
const WOLVES = new Set(['direwolf', 'greywolf', 'timberwolf', 'whitewolf', 'bakekitsune']);
/** Where a pet keeps its own resistances, as it came into service (its `data`). */
const OWN_RESISTS = 'own resists';
/** What a pet whose kind does not say what it eats will take, by graphic: meat, fish, fruit, vegetables, bread, cheese, hay. */
const FOODS = new Set([
  0x09f1, 0x09f2, 0x09b7, 0x09b8, 0x09c0, 0x09c1, 0x09d0, 0x09d1, 0x09d2, 0x09d3, 0x097b, 0x097c,
  0x097d, 0x097e, 0x09c9, 0x09e9, 0x103b, 0x103c, 0x0c77, 0x0c78, 0x0c7b, 0x0c7c, 0x0f36, 0x1608,
  0x1609, 0x160a, 0x171f, 0x1720, 0x1721, 0x1722, 0x1727, 0x1728, 0x172a, 0x09ec, 0x0976, 0x0977,
  0x0978, 0x0979,
]);
/** The sorts of food a kind may say it eats (a creature's `eats`). */
type Food = NonNullable<NonNullable<Being['natural']>['eats']>[number];
/**
 * The game's foods by their sort, by graphic: what a pet whose kind says what it eats is fed by. A dog eats
 * meat, and so ribs but no apple; a horse fruits and vegetables and grains and hay, and so no ribs.
 */
const FOOD_SORTS: ReadonlyMap<number, Food> = new Map<number, Food>([
  // Eggs, and fried eggs.
  ...[0x09b5, 0x09b6].map((graphic): [number, Food] => [graphic, 'eggs']),
  // A fish steak, raw and cooked.
  ...[0x097a, 0x097b].map((graphic): [number, Food] => [graphic, 'fish']),
  // Bread, french bread, a sheaf of hay.
  ...[0x103b, 0x103c, 0x098c, 0x0f36].map((graphic): [number, Food] => [graphic, 'grains and hay']),
  // Bacon, a bird, sausage, ham, ribs, a leg of lamb, a chicken leg, cooked and raw; and the parts of a body.
  ...[
    0x0976, 0x0977, 0x0978, 0x0979, 0x09b7, 0x09b8, 0x09b9, 0x09c0, 0x09c1, 0x09c9, 0x09f1, 0x09f2,
    0x1607, 0x1608, 0x1609, 0x160a, 0x1d9f, 0x1da0, 0x1da1, 0x1da2, 0x1da3, 0x1da4,
  ].map((graphic): [number, Food] => [graphic, 'meat']),
  // Melons, gourds, bananas, lemon, lime, dates, grapes, peach, pear, apple, squash, carrot, cabbage, onion, lettuce, pumpkin.
  ...[
    0x0c74, 0x0c64, 0x0c66, 0x171f, 0x1720, 0x1721, 0x1722, 0x1728, 0x172a, 0x1727, 0x09d1, 0x09d2,
    0x0994, 0x09d0, 0x0c5c, 0x0c72, 0x0c79, 0x0c77, 0x0c78, 0x0c7b, 0x0c7c, 0x0c6d, 0x0c70, 0x0c6a,
  ].map((graphic): [number, Food] => [graphic, 'fruits and vegetables']),
  // Gold coins; and ingots of any metal.
  ...[0x0eed, 0x0eee, 0x0eef].map((graphic): [number, Food] => [graphic, 'gold']),
  ...[0x1bef, 0x1bf2].map((graphic): [number, Food] => [graphic, 'metal']),
]);
/** Whether a creature will take something from the hand: what its kind eats, or any ordinary food where its kind does not say. */
const eats = (pet: Being, thing: Thing): boolean => {
  const sorts = pet.natural?.eats;
  if (sorts === undefined) return FOODS.has(thing.graphic);
  const sort = FOOD_SORTS.get(thing.graphic);
  return sort !== undefined && sorts.includes(sort);
};
const MOODS = [
  'confused',
  'extremely unhappy',
  'rather unhappy',
  'unhappy',
  'somewhat content',
  'content',
  'happy',
  'rather happy',
  'very happy',
  'extremely happy',
  'wonderfully happy',
];

interface Creatures {
  approach(self: Creature, target: Being, running?: boolean): boolean;
}

/** What this system offers under the name "pets". */
export interface Pets {
  /** Thinks for a creature that serves: how many milliseconds until its next thought, or nothing if it serves nobody. */
  think(self: Creature): number | undefined;
  /** Animal Taming of the animal picked, as the skill's cursor answered with it does (game/skills/_taming.ts): whether the taming was begun. For a shard's own system. */
  tame(by: Being, animal: Being | undefined): boolean;
  /** How near a tamer must be to begin a taming, and to keep on with it, in this era. */
  tamingReach(by: Being): { begin: number; keep: number };
  /** Makes a creature someone's pet; or, by `terms`, their escort (not saved, deaf to orders) or their hireling (paid, not fed). */
  adopt(
    pet: Creature,
    master: Being | number,
    loyalty?: number,
    id?: number,
    terms?: { escort?: boolean; hired?: boolean; allured?: boolean; slots?: number },
  ): void;
  /** The number a pet is kept under, which stays its own while it is ridden or stabled and brought back, as its serial does not. */
  idOf(pet: Being): number | undefined;
  /** A pet is its own again; what was summoned is gone. */
  release(pet: Creature, why: 'released' | 'wild' | 'master deleted'): void;
  order(
    pet: Creature,
    what: 'follow' | 'guard' | 'attack' | 'stay' | 'come' | 'stop',
    target?: Being,
  ): void;
  /**
   * A master tells a pet to do something, as their spoken order does: it heeds them or not, by its
   * obedience (a shard's assist orders pets so). True if it heeded and was so ordered.
   */
  command(
    pet: Creature,
    master: Being,
    what: 'follow' | 'guard' | 'attack' | 'stay' | 'come' | 'stop',
    target?: Being,
  ): boolean;
  transfer(pet: Creature, from: Being, to: Being): void;
  /** A new name typed on a creature's paperdoll (packet 0x75): its master's, or staff's. */
  renameRequest(by: Being, request: { of: number; name: string }): void;
  /** Calls up a creature for so many seconds, to guard its summoner; `wild` is for one that serves nobody. */
  summon(
    caster: Being,
    kind: string,
    seconds: number,
    options?: { wild?: boolean; at?: Spot },
  ): Creature | undefined;
  /** Why someone cannot summon a kind of creature now, if they cannot. */
  summonProblem(caster: Being, kind: string): string | undefined;
  /** How hard something summoned is to send back, and over how wide a span of skill. */
  dispelNumbers(creature: Being): { difficulty: number; focus: number };
  /** Sends something summoned back where it came from. */
  dismiss(summoned: Being): void;
  /** How likely a Dispel is to work on something, from 0 to 1; nothing for what was not summoned. */
  dispelChance(caster: Being, creature: Being): number | undefined;
  /** Takes the pets standing by their master along when magic carries the master away from a spot. */
  bringAlong(master: Being, from: Spot): void;
  petsOf(master: Being): Being[];
  /** Every pet in the world, whoever's: tamed, not summoned. Kept by the system, so it is no look at every creature. */
  all(): Creature[];
  /** How many of their hands someone has full, and how many anyone has. */
  handsFull(master: Being): number;
  readonly hands: number;
  /** How many hands a creature takes. */
  slotsOf(creature: Being): number;
  /** Whether a creature is a pet: tamed, not summoned. */
  isPet(creature: Being): boolean;
  /** What a creature that serves was last told: follow, guard, attack, stay, come or stop. */
  orderOf?(creature: Being): string | undefined;
  /** From Mondain's Legacy on: whether a creature that serves is kept out of a fight by its orders (follow, stop or stay), and so does not fight back. */
  holdsBack(creature: Being): boolean;
  /**
   * Takes a creature out of the world to be ridden, keeping it (by the number
   * returned) until it is brought back: its master's it stays, and it keeps
   * its place among their hands.
   */
  stable(creature: Creature, rider: Being, holder?: Thing): number;
  /** Brings back a creature that was being ridden, where it is said, as it was. */
  unstable(id: number, at: Spot): Creature | undefined;
  /** Puts a pet in a stable, off its master's hands, until it is claimed: its master's, in the game or not. */
  board(pet: Creature, master: { readonly serial: number }): number;
  /** Takes a pet out of the stable, to stand where it is said. */
  claim(id: number, at: Spot): Creature | undefined;
  /** What someone has in the stables: each by its number, name, kind and how many hands it takes. */
  stalled(master: Being): { id: number; name: string; kind: string; slots: number }[];
  /**
   * Puts a pet in a chicken coop (game/features/battle-chickens/index.ts): out of the world, and
   * off its master's hands and stalls, until it is claimed from it. The number
   * it is kept under.
   */
  coop(pet: Creature, master: Being): number;
  /** Takes a pet out of a coop, to stand where it is said, its master's again. */
  uncoop(id: number, at: Spot): Creature | undefined;
  /** A pet kept in a coop that is gone: it is gone with it. */
  forgetCooped(id: number): void;
  /** Lets go a kept pet whose master's character was deleted: gone, and told as a `pet.released` (`master deleted`). */
  letGoCooped(id: number): void;
  /** Passes a kept pet to another master. */
  passCooped(id: number, owner: number): void;
  /** Lets another system hear of a pet fed by its master: whether it bonded with that mouthful. */
  onFed(hook: (pet: Creature, master: Being, bondedNow: boolean) => void): void;
  /**
   * Lets another system hear of a pet made again from what was kept of it (claimed from a stable or a coop, got off,
   * or one kept from before pets were saved with the world): its numbers are back. A pet in the world as the server
   * starts is no pet made again: it comes back as it was, and what a system gave it that is not saved, that system
   * gives again as it starts.
   */
  onRestored(hook: (pet: Creature) => void): void;
  /** Whether a pet is bonded to its master (from Age of Shadows on). */
  isBonded(creature: Being): boolean;
  /** Bonds a pet to its master at once, as a week's feeding would (from Age of Shadows on): what a creature freed from a crystal is. False for one that is no pet, or cannot bond. */
  bond(pet: Being): boolean;
  /** What a pet's menu offers someone: its master every order, a friend the movement ones. */
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  /** Whether someone is a friend of a pet: they may tell it to follow, stop and stay, and reach into its pack. */
  isFriend(pet: Being, who: Being): boolean;
  /** A bonded pet's death: it stays as a ghost. True if it was one; the fight's death goes no further then. */
  bondedDeath(pet: Being): boolean;
  /** Brings a bonded pet's ghost back to life. */
  resurrectPet(pet: Being, by: Being): boolean;
  /** How well disposed a pet is, from 0 to 100, and in a word; nothing for what is not a pet. */
  loyalty(creature: Being): number | undefined;
  mood(creature: Being): string | undefined;
  isFood(thing: Thing): boolean;
  /** Whether a creature will take something from the hand: what its kind eats (`eats`), or any ordinary food where its kind does not say. */
  eats(pet: Being, thing: Thing): boolean;
  /** Whether a creature being made this moment is one kept and made again (got down from, claimed from a stable) or one called up by magic: not a creature newly born. */
  readonly restoring: boolean;
}
interface Combat {
  canFight(attacker: Being, target: Being | undefined): boolean;
}

const OFFER_WINDOW = windowKind(0x7dc2, import.meta.url, 'a pet offered');
const RELEASE_WINDOW = windowKind(0x7dc3, import.meta.url, 'a pet released');

/** The question to one a pet is given to: OKAY takes it. */
const offerOf = (from: string, pet: string): ConfirmOptions => ({
  title: 'A pet is offered',
  text: `${escapeMarkup(from)} would give you ${escapeMarkup(pet)}. Will you take it?`,
  kind: OFFER_WINDOW,
});

/**
 * The game's question before a pet is released, as the client draws it: CONTINUE lets it go. A ghost's says that
 * releasing it destroys it.
 */
const releaseSheet = (ghost: boolean): Sheet<'continue' | 'cancel'> =>
  ghost
    ? new Sheet<'continue' | 'cancel'>({
        width: 270,
        height: 120,
        frame: 0,
        kind: RELEASE_WINDOW,
        at: [50, 50],
      })
        .panel(0, 0, 270, 120, 0x13be)
        // <div align=center>Releasing a ghost pet will destroy it, with no chance of recovery.  Do you wish to continue?</div>
        .cliloc(10, 10, 250, 75, 1049669, { back: true })
        .cliloc(55, 90, 75, 20, 1011011) // CONTINUE
        .button(20, 90, 'continue', [0xfa5, 0xfa7])
        .cliloc(170, 90, 75, 20, 1011012) // CANCEL
        .button(135, 90, 'cancel', [0xfa5, 0xfa7])
    : new Sheet<'continue' | 'cancel'>({
        width: 270,
        height: 120,
        frame: 0,
        kind: RELEASE_WINDOW,
        at: [50, 50],
      })
        .panel(0, 0, 270, 120, 5054)
        .panel(10, 10, 250, 100, 3000)
        // Are you sure you want to release your pet? Summoned Pets will vanish permanently!
        .cliloc(20, 15, 230, 60, 1046257, { back: true, scroll: true })
        .button(20, 80, 'continue', [4005, 4007])
        .cliloc(55, 80, 75, 20, 1011011) // CONTINUE
        .button(135, 80, 'cancel', [4005, 4007])
        .cliloc(170, 80, 75, 20, 1011012); // CANCEL

previews(
  'pets',
  {
    'a pet offered': () => confirmSheet(offerOf('Lord Blackthorn', 'Shadowmane')),
    'a pet released': () => releaseSheet(false),
    'a ghost pet released': () => releaseSheet(true),
    'a long name': () => confirmSheet(offerOf('Abernathy Quillfeather', 'a great hart of Yew')),
  },
  {
    description: 'Pets: the question to one a pet is given to, and before a pet is let go.',
    file: import.meta.url,
  },
);

export default system(
  'pets',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    every,
    onSpeech,
    onGive,
    onDeath,
    onLogin,
    onLogout,
    onHurt,
    adjust,
    on,
  }) => {
    const mine = settings({
      hands: {
        label: 'Hands a master has',
        help: 'How many pets and summoned creatures one master may have at a time. Most take one hand; the great ones take more.',
        type: 'number',
        default: 5,
        min: 1,
        max: 50,
      },
      hearing: {
        label: 'How far a pet hears its master',
        help: 'A pet further than this from its master does not hear what it is told.',
        type: 'number',
        default: 12,
        min: 1,
        max: 18,
        unit: 'tiles',
      },
      hungerMinutes: {
        label: 'Time between pangs of hunger',
        help: 'After this long without food a pet loses some of its goodwill; with none left it goes wild.',
        type: 'number',
        default: 60,
        min: 1,
        max: 1440,
        unit: 'minutes',
      },
      hungerCost: {
        label: 'Goodwill each pang costs',
        help: 'Out of a hundred. At ten, a pet goes wild after ten pangs with nothing to eat.',
        type: 'number',
        default: 10,
        min: 0,
        max: 100,
      },
      hungerOnlyOnline: {
        label: 'Pets grow hungry only while their master is in the game',
        help: 'With this off, a pet whose master stays away long enough is lost, unless it is in a stable.',
        type: 'boolean',
        default: true,
      },
    });

    /** How many hands something summoned takes: from Samurai Empire on two for blade spirits and an energy vortex; a summoned daemon five before it, four from it. */
    const summonSlots = (kind: string): number | undefined => {
      const se = engine.era.atLeast('se');
      if (se && (kind === 'bladespirits' || kind === 'energyvortex')) return 2;
      if (!se && kind === 'summoneddaemon') return 5;
      return SUMMONS[kind]?.slots;
    };
    const serviceOf = (creature: Being): Service | undefined =>
      creature.data['service'] as Service | undefined;
    /** The creature behind a being, if it is one in the world. */
    const creatureOf = (being: Being): Creature | undefined => {
      const found = being.isPlayer ? undefined : shard.being(being.serial);
      return found && !found.isPlayer ? (found as Creature) : undefined;
    };
    /** How many creatures are being made again, or called up, this moment (see `restoring`). */
    let making = 0;
    /** A tamed paragon made again is one still (paragons.ts). */
    const paragonAgain = (made: Creature): void =>
      use<{ restore(creature: Creature): void }>('paragons')?.restore(made);
    /**
     * Makes a creature that is kept and made again, or called up: what is born with a creature of the wild (a paragon's
     * gold) is not for it. What is called up is `passing`: gone at a restart, with all it carries.
     */
    function remake(
      kind: string,
      at: Spot,
      passing = false,
      resists?: Record<ResistKind, number>,
    ): Creature | undefined {
      making++;
      try {
        // Made with the resistances it had, where it had its own (engines/npcs.ts), rather than rolled afresh.
        const options: { passing: boolean; resists?: Record<ResistKind, number> } = {
          passing,
          ...(resists ? { resists } : {}),
        };
        return engine.makeCreature(kind, at, 0, undefined, options);
      } finally {
        making--;
      }
    }
    /**
     * Those that serve, or were summoned, by serial: noted as each is taken into service, so that finding them is not a
     * look at every creature in the world. Whatever served when the scripts were last read is found once, here.
     */
    const inService = new Set<number>();
    for (const creature of engine.creatures())
      if (serviceOf(creature) !== undefined) inService.add(creature.serial);
    const enlist = (creature: Being, service: Service): void => {
      creature.data['service'] = service;
      inService.add(creature.serial);
      // Its own resistances, as it comes into service: what it is made with again, should it be.
      if (!creature.summoned && creature.data[OWN_RESISTS] === undefined)
        creature.data[OWN_RESISTS] = ownResists(creature);
    };
    /**
     * A pet's own resistances: as it came into service, or else what it has less what its training and barding lay on
     * it (the lasting changes a pet carries).
     */
    function ownResists(pet: Being): Record<ResistKind, number> {
      const kept = pet.data[OWN_RESISTS] as Record<ResistKind, number> | undefined;
      if (kept) return { ...kept };
      const own = { ...pet.resists };
      for (const source of ['pet training', 'barding']) {
        const change = pet.resistMod(source);
        for (const kind of Object.keys(own) as ResistKind[]) own[kind] -= change?.[kind] ?? 0;
      }
      return own;
    }
    /** Every creature in the world that serves, or was summoned. */
    const serving = (): Creature[] => {
      const found: Creature[] = [];
      for (const serial of inService) {
        const creature = shard.being(serial);
        // One that is gone, or serves no more, is forgotten.
        if (creature && !creature.isPlayer && serviceOf(creature) !== undefined)
          found.push(creature as Creature);
        else inService.delete(serial);
      }
      return found;
    };
    const petsOf = (master: Being): Creature[] =>
      serving().filter((creature) => creature.masterSerial === master.serial);
    /** How many hands a creature takes: what it was summoned as, or its kind's; a charmed humanoid three. */
    const slotsOf = (creature: Being): number =>
      serviceOf(creature)?.slots ??
      // From Time of Legends a pet's own, as it was tamed and trained (pet-training.ts).
      trainedSlots(creature) ??
      (serviceOf(creature)?.allured
        ? 3
        : (summonSlots(creature.kind) ??
          (creature.summoned ? 2 : (creature.natural?.petSlots ?? 1))));
    /** How many of their five hands someone has full: by what serves them, and by what they called up that serves nobody. */
    const handsFull = (master: Being): number =>
      serving().reduce(
        (sum, one) =>
          one.masterSerial === master.serial || serviceOf(one)?.summoner === master.serial
            ? sum + slotsOf(one)
            : sum,
        0,
      ) +
      Object.values(ridden()).reduce(
        (sum, mount) => sum + (mount.owner === master.serial ? mount.slots : 0),
        0,
      ) +
      // An ethereal mount being ridden takes a hand.
      (master
        .worn()
        .some(
          ({ layer, thing }) => layer === client.layers.mount && thing.data['ethereal'] === true,
        )
        ? 1
        : 0);
    /** Someone's hands have changed (a follower more or fewer): their status bar, which counts them, is sent again. */
    const handsChanged = (master: Being | number | undefined): void => {
      const who = typeof master === 'number' ? shard.being(master) : master;
      if (who?.isPlayer && !who.gone) who.refreshStatus();
    };
    const mood = (loyalty: number): string =>
      MOODS[Math.max(0, Math.min(MOODS.length - 1, Math.floor(loyalty / 10)))] ?? 'content';

    // ---- keeping pets between restarts ----------------------------------------

    /**
     * Pets in the world are saved with the world, as every creature is: their master, what they were
     * told, how happy and hungry (`service`), their numbers and their pack, all as they stood. What
     * this system keeps itself is only for those out of the world: being ridden, in a stable or a
     * coop (below). Pets were once kept here too, under 'pets', when creatures were not saved: what
     * is left there is brought back into the world once, as the server starts (see the end).
     */
    const formerlySaved = (): Record<string, Saved> =>
      store.get<Record<string, Saved>>('pets') ?? {};
    /** What a pet's numbers are now, to be made with again. */
    function numbersOf(pet: Creature): Numbers {
      const skills: Record<string, number> = {};
      for (const name of client.skills) {
        const points = pet.skill(name);
        if (points > 0) skills[name] = points;
      }
      const masters = pet.data['masters'];
      const training = pet.data['training'];
      const caps: Record<string, number> = {};
      for (const name of Object.keys(skills)) {
        const cap = pet.skillCap(name);
        if (cap > 100) caps[name] = cap;
      }
      return {
        ...pet.rawStats,
        hitsMax: pet.hitsMax,
        skills,
        ...(typeof masters === 'number' ? { masters } : {}),
        ...(training !== undefined ? { training } : {}),
        resists: ownResists(pet),
        stam: pet.stam,
        mana: pet.mana,
        ...(Object.keys(caps).length > 0 ? { caps } : {}),
      };
    }
    /** Gives a pet made again the numbers it had: its stats, most hit points and skills. */
    function giveNumbers(pet: Creature, numbers: Numbers | undefined): void {
      if (!numbers) return;
      for (const stat of ['str', 'dex', 'int'] as const) pet.setRawStat(stat, numbers[stat]);
      pet.setHitsMax(numbers.hitsMax);
      for (const [name, cap] of Object.entries(numbers.caps ?? {})) pet.setSkillCap(name, cap);
      for (const name of client.skills)
        if (pet.skill(name) > 0 || numbers.skills[name] !== undefined)
          pet.setSkill(name, numbers.skills[name] ?? 0);
      if (numbers.masters !== undefined) pet.data['masters'] = numbers.masters;
      if (numbers.training !== undefined) pet.data['training'] = numbers.training;
      if (numbers.resists) pet.data[OWN_RESISTS] = { ...numbers.resists };
      // What else is made of it again (its training's abilities, resistances and the rest: pet-training.ts).
      for (const hook of restoredHooks) engine.attempt('pets, a pet made again', () => hook(pet));
      // As spent as it was: what it had, no more than it may have now.
      if (numbers.stam !== undefined || numbers.mana !== undefined)
        pet.setVitalsQuietly({
          ...(numbers.stam !== undefined ? { stam: Math.min(pet.stamMax, numbers.stam) } : {}),
          ...(numbers.mana !== undefined ? { mana: Math.min(pet.manaMax, numbers.mana) } : {}),
        });
    }
    const restoredHooks: ((pet: Creature) => void)[] = [];
    /** Where a pet out of the world is kept: being ridden, or in a stable. */
    type Away = 'ridden' | 'stalls' | 'coops';
    const away = (where: Away): Record<string, Ridden> =>
      store.get<Record<string, Ridden>>(where) ?? {};
    const ridden = (): Record<string, Ridden> => away('ridden');

    /** Takes a pet out of the world, to be kept as it is (with its pack, held by `holder` if one is said) until it is brought back. */
    function keepAway(
      where: Away,
      creature: Creature,
      by: { readonly serial: number },
      holder?: Thing,
    ): number {
      const service = serviceOf(creature);
      const id = service?.id ?? nextId();
      const kept: Ridden = {
        kind: creature.kind,
        name: creature.name,
        body: creature.body,
        hue: creature.hue,
        owner: creature.masterSerial ?? 0,
        map: creature.map,
        x: creature.x,
        y: creature.y,
        z: creature.z,
        hits: creature.hits,
        loyalty: service?.loyalty ?? MAX_LOYALTY,
        order: 'follow',
        rider: by.serial,
        slots: slotsOf(creature),
        numbers: numbersOf(creature),
        ...(service?.bonded ? { bonded: true } : {}),
        ...(service?.bondingBegin ? { bondingBegin: service.bondingBegin } : {}),
        // A ghost is kept a ghost, a hireling a hireling, and its friends its friends.
        ...(creature.dead ? { dead: true } : {}),
        ...(service?.hired ? { hired: true } : {}),
        ...(service?.friends?.length ? { friends: [...service.friends] } : {}),
        ...(service?.slots !== undefined ? { serviceSlots: service.slots } : {}),
        ...(creature.data['paragon'] === true ? { paragon: true } : {}),
      };
      // A pack goes with it, held by what stands for it (it would go with the creature otherwise).
      const pack = creature.pack;
      if (pack && holder && pack.putIn(holder)) kept.pack = pack.serial;
      store.set(where, { ...away(where), [id]: kept });
      engine.remove(creature);
      handsChanged(kept.owner);
      return id;
    }

    function bringBack(where: Away, id: number, at: Spot): Creature | undefined {
      const kept = away(where)[id];
      if (!kept) return undefined;
      const rest = { ...away(where) };
      delete rest[id];
      store.set(where, rest);
      const made = remake(kept.kind, at, false, kept.numbers?.resists);
      if (!made) {
        shard.warn(`a kept creature of the kind "${kept.kind}" has no such kind now; it is gone`);
        return undefined;
      }
      made.rename(kept.name);
      made.setBody(kept.body);
      if (kept.hue) made.setHue(kept.hue);
      giveNumbers(made, kept.numbers);
      if (kept.paragon) paragonAgain(made);
      if (kept.hits < made.hits) made.setHits(Math.max(1, kept.hits));
      givePack(made, kept.pack);
      // A wild creature that staff rode goes back to being wild.
      if (kept.owner) {
        made.setMaster(kept.owner);
        enlist(made, {
          order: 'follow',
          loyalty: kept.loyalty,
          hungry: 0,
          id,
          ...(kept.bonded ? { bonded: true } : {}),
          ...(kept.bondingBegin ? { bondingBegin: kept.bondingBegin } : {}),
          ...(kept.hired ? { hired: true } : {}),
          ...(kept.friends?.length ? { friends: [...kept.friends] } : {}),
          ...(kept.serviceSlots !== undefined ? { slots: kept.serviceSlots } : {}),
        } satisfies Service);
        // A bonded pet that was a ghost is one still.
        if (kept.dead && kept.bonded) layDead(made);
        handsChanged(kept.owner);
      }
      made.showAfresh();
      return made;
    }

    /** Makes a pet made again the ghost it was. */
    function layDead(pet: Creature): void {
      pet.setHits(0);
      pet.setDead(true);
      pet.data['diedAt'] ??= engine.now();
    }

    const stable = (creature: Creature, rider: Being, holder?: Thing): number =>
      keepAway('ridden', creature, rider, holder);
    const unstable = (id: number, at: Spot): Creature | undefined => bringBack('ridden', id, at);

    /** Puts a pet in a stable: out of the world, and off its master's hands, until it is claimed. From Samurai Empire on it is made wonderfully happy. */
    function board(pet: Creature, master: { readonly serial: number }, auto = false): number {
      const service = serviceOf(pet);
      if (service && engine.era.atLeast('se')) service.loyalty = MAX_LOYALTY;
      // From Endless Journey a pack animal or a hireling is kept by the auto stable for a day only (Publish 111).
      const lapses = auto && lapsesFromAutoStable(pet);
      const id = keepAway('stalls', pet, master);
      if (auto) {
        const kept = away('stalls')[id];
        if (kept)
          store.set('stalls', {
            ...away('stalls'),
            [id]: { ...kept, auto: true, ...(lapses ? { autoAt: Date.now() } : {}) },
          });
      }
      return id;
    }

    /** From Endless Journey (Publish 111): whether a pet stabled of itself is kept a day only, a pack animal's or a hireling's. */
    const lapsesFromAutoStable = (pet: Creature): boolean =>
      engine.era.atLeast('ej') &&
      (serviceOf(pet)?.hired === true ||
        use<{ isPackAnimal(who: Being): boolean }>('pack-animals')?.isPackAnimal(pet) === true);
    /**
     * Pack animals and hirelings stabled of themselves a day ago or more and not claimed: "they will be removed from the
     * world if not retrieved" (Publish 111). Their packs go with them.
     */
    function lapseAutoStabled(): void {
      const stalls = away('stalls');
      const rest = { ...stalls };
      let gone = false;
      for (const [id, kept] of Object.entries(stalls)) {
        if (!kept.auto || kept.autoAt === undefined || kept.autoAt + AUTO_STABLE_DAY > Date.now())
          continue;
        delete rest[id];
        gone = true;
        if (kept.pack !== undefined) shard.thing(kept.pack)?.remove();
        engine.announce('pet.lapsed', {
          id: Number(id),
          name: kept.name,
          kind: kept.kind,
          owner: kept.owner,
        });
      }
      if (gone) store.set('stalls', rest);
    }
    every(60 * 60, lapseAutoStabled);
    /** Takes a pet out of the stable, to stand where it is said. From Samurai Empire on it comes out wonderfully happy. */
    function claim(id: number, at: Spot): Creature | undefined {
      const made = bringBack('stalls', id, at);
      const service = made && serviceOf(made);
      if (made && service && engine.era.atLeast('se')) {
        service.loyalty = MAX_LOYALTY;
      }
      return made;
    }

    /** A chicken coop's keeping: as a stable's, but apart from the stalls. */
    function coop(pet: Creature, master: Being): number {
      const service = serviceOf(pet);
      if (service && engine.era.atLeast('se')) service.loyalty = MAX_LOYALTY;
      return keepAway('coops', pet, master);
    }
    function uncoop(id: number, at: Spot): Creature | undefined {
      const made = bringBack('coops', id, at);
      const service = made && serviceOf(made);
      if (made && service && engine.era.atLeast('se')) {
        service.loyalty = MAX_LOYALTY;
      }
      return made;
    }
    function forgetCooped(id: number): void {
      const rest = { ...away('coops') };
      delete rest[id];
      store.set('coops', rest);
    }
    /** A kept pet whose master's character was deleted: gone, as one stabled for them is, and told as a release. */
    function letGoCooped(id: number): void {
      const kept = away('coops')[id];
      if (!kept) return;
      forgetCooped(id);
      if (kept.pack !== undefined) shard.thing(kept.pack)?.remove();
      engine.announce('pet.released', {
        pet: { id, name: kept.name, kind: kept.kind, stabled: true },
        master: null,
        why: 'master deleted',
      });
    }
    /** A kept pet passed to another master (a broker's stock, with the lease, to another character of the account). */
    function passCooped(id: number, owner: number): void {
      const kept = away('coops')[id];
      if (kept) store.set('coops', { ...away('coops'), [id]: { ...kept, owner } });
    }

    // ---- stabled of themselves, from Samurai Empire on --------------------------

    /** Whether a pet would be stabled of itself when its master leaves. */
    const autoStables = (pet: Creature): boolean => {
      const service = serviceOf(pet);
      return (
        service !== undefined &&
        !pet.summoned &&
        !service.escort &&
        !service.allured &&
        (pet.pack?.contents().length ?? 0) === 0
      );
    };
    /** Stables a player's pets, free, to be given back as they come into the game again. */
    function autoStable(master: number): void {
      for (const pet of serving().filter((one) => one.masterSerial === master && autoStables(one)))
        board(pet, { serial: master }, true);
    }
    function claimAutoStabled(player: Being): void {
      lapseAutoStabled();
      for (const [id, kept] of Object.entries(away('stalls'))) {
        if (kept.owner !== player.serial || !kept.auto) continue;
        if (handsFull(player) + kept.slots > mine.hands) {
          player.tellCliloc(1049612, undefined, { args: kept.name }); // ~1_NAME~ remained in the stables because you have too many followers.
          continue;
        }
        claim(Number(id), { map: player.map, x: player.x, y: player.y, z: player.z });
      }
    }
    /** What someone has in the stables: each by its number, name, kind and how many hands it takes. */
    const stalled = (master: Being): { id: number; name: string; kind: string; slots: number }[] =>
      Object.entries(away('stalls'))
        .filter(([, kept]) => kept.owner === master.serial)
        .map(([id, kept]) => ({
          id: Number(id),
          name: kept.name,
          kind: kept.kind,
          slots: kept.slots,
        }));

    /** Puts a pet's own pack back on it, in place of the empty one it was born with. */
    function givePack(pet: Creature, serial: number | undefined): void {
      const pack = serial === undefined ? undefined : shard.thing(serial);
      if (!pack?.exists) return;
      const fresh = pet.pack;
      if (fresh && fresh.serial !== pack.serial) fresh.remove();
      pet.putOn(pack, client.layers.backpack);
    }

    function nextId(): number {
      const id = (store.get<number>('next') ?? 1) + 0;
      store.set('next', id + 1);
      return id;
    }

    // ---- whose a creature is --------------------------------------------------

    /** Makes a creature someone's pet, or their escort or hireling by `terms`. Its spawner, if it had one, makes another in its place. */
    function adopt(
      pet: Creature,
      master: Being | number,
      loyalty = MAX_LOYALTY,
      id?: number,
      terms: { escort?: boolean; hired?: boolean; allured?: boolean; slots?: number } = {},
    ): void {
      pet.stopFighting();
      pet.setMaster(master);
      // An escort is not saved: it has no number, and is gone at a restart. A pet is saved, though it was
      // called up for a moment (a creature of an event, tamed); what is summoned stays as it is.
      if (terms.escort) pet.setPassing(true);
      else if (pet.passing && !pet.summoned) pet.setPassing(false);
      const number = terms.escort ? undefined : (id ?? nextId());
      enlist(pet, {
        order: 'follow',
        loyalty,
        hungry: 0,
        ...(number !== undefined ? { id: number } : {}),
        ...(terms.escort ? { escort: true } : {}),
        ...(terms.hired ? { hired: true } : {}),
        ...(terms.allured ? { allured: true } : {}),
        ...(terms.slots !== undefined ? { slots: terms.slots } : {}),
      } satisfies Service);
      if (terms.allured) pet.data['allured'] = true;
      pet.showAfresh();
      handsChanged(master);
    }

    /** A pet is its own again: let go, or gone wild. It stays where it is and behaves as its kind does. What was summoned is gone. */
    function release(pet: Creature, why: 'released' | 'wild' | 'master deleted'): void {
      const service = serviceOf(pet);
      if (!service) return;
      if (pet.summoned) return dismiss(pet);
      // A charmed humanoid let go is gone two seconds later; an automaton (game/features/kotl-city/automatons.ts) at once.
      if (service.allured) engine.later(2, () => !pet.gone && engine.remove(pet));
      const automaton = /(kotl|blackrock)automaton$/.test(pet.kind);
      const master = pet.master;
      engine.announce('pet.released', {
        pet: engine.describe(pet),
        master: master ? engine.describe(master) : null,
        why,
      });
      // What it carried is left where it stands (a hireling keeps its own). Its pack is any creature's
      // again: a mark that kept it apart, from when creatures were not saved, is taken off.
      if (!service.hired && !service.escort) dropPack(pet);
      pet.pack?.keep(false);
      delete pet.data['service'];
      pet.stopFighting();
      pet.setMaster(undefined);
      handsChanged(master);
      // A ghost has no master to wait for: it is gone.
      if (automaton || pet.dead) return void engine.remove(pet);
      pet.setHome(pet, 6);
      pet.showAfresh();
    }

    /** Something summoned goes back where it came from, with a puff and no body. */
    function dismiss(summoned: Being): void {
      if (summoned.gone) return;
      const whose = summoned.masterSerial ?? serviceOf(summoned)?.summoner;
      engine.sparkle(
        { map: summoned.map, x: summoned.x, y: summoned.y, z: summoned.z },
        0x3728,
        0x1fe,
      );
      engine.remove(summoned);
      handsChanged(whose);
    }

    // ---- what a master asks ---------------------------------------------------

    /**
     * How likely a pet is to do as it is told, from 0 to 1: certain for
     * something summoned and for the easiest animals, and otherwise by its
     * master's Animal Taming (four parts) and Animal Lore (one) against how hard
     * it was to tame, less a hundredth for every point it is short of happy.
     */
    /** Whether someone has a dark wolf familiar out (game/magic/necromancy.ts). */
    const hasDarkWolf = (master: Being): boolean =>
      serving().some(
        (one) =>
          one.kind === 'darkwolffamiliar' &&
          one.data['familiar'] === true &&
          !one.dead &&
          (one.masterSerial === master.serial || serviceOf(one)?.summoner === master.serial),
      );
    function obedience(pet: Creature, master: Being): number {
      const service = serviceOf(pet);
      let least = tamingOf(pet);
      if (pet.summoned || !service || least === undefined || least <= 29.1 || master.isStaff)
        return 1;
      // A necromancer's dark wolf familiar holds their wolves to heel: obeyed as one that takes no taming at all.
      if (least > -24.9 && WOLVES.has(keyOf(pet.kind)) && hasDarkWolf(master)) least = -24.9;
      if (engine.era.atLeast('ml')) {
        // From Mondain's Legacy on Taming and Lore each count on their own against what the pet
        // takes: six for each tenth over, 28 (Taming) or 14 (Lore) for each tenth short, and
        // the two averaged. A chance below nothing stays there.
        const difficulty = Math.trunc(least * 10);
        const skillOver = Math.trunc(master.skill('Animal Taming') * 10) - difficulty;
        const loreOver = Math.trunc(master.skill('Animal Lore') * 10) - difficulty;
        const bonus = Math.trunc(
          (skillOver * (skillOver < 0 ? 28 : 6) + loreOver * (loreOver < 0 ? 14 : 6)) / 2,
        );
        let chance = 700 + bonus;
        if (chance >= 0 && chance < 200) chance = 200;
        else if (chance > 990) chance = 990;
        chance -= (MAX_LOYALTY - service.loyalty) * 10;
        return Math.max(0, chance) / 1000;
      }
      const weighted = (master.skill('Animal Taming') * 4 + master.skill('Animal Lore')) / 5;
      const over = (weighted - least) * 10;
      // A chance below nothing stays there: one far too unskilled is never heeded.
      let chance = 700 + Math.trunc(over) * (over <= 0 ? 14 : 6);
      if (chance >= 0 && chance < 200) chance = 200;
      else if (chance > 990) chance = 990;
      chance -= (MAX_LOYALTY - service.loyalty) * 10;
      return Math.max(0, chance) / 1000;
    }

    /**
     * From Endless Journey (Publish 111: "Bonded pets (Non-pack animal) can no longer go wild and will no longer
     * respond to commands from their owner until the pet owner feeds the pet"): a bonded pet that is no pack animal.
     */
    const keptByBond = (pet: Creature): boolean =>
      engine.era.atLeast('ej') &&
      serviceOf(pet)?.bonded === true &&
      use<{ isPackAnimal(who: Being): boolean }>('pack-animals')?.isPackAnimal(pet) !== true;

    /** Whether a pet heeds its master this time. Heeding makes it a little happier, and refusing a little less. */
    function heeds(pet: Creature, master: Being): boolean {
      const service = serviceOf(pet);
      if (!service || pet.kind === 'mirrorimage') return false;
      // A bonded pet starved of all goodwill, from Endless Journey: nothing until it is fed.
      if (service.loyalty <= 0 && keptByBond(pet)) {
        pet.emote('ignores the command');
        return false;
      }
      // An automaton heeds only a grandmaster tinker (game/features/kotl-city/automatons.ts).
      if (
        use<{ obeys(pet: Being, master: Being): boolean }>('kotl-automatons')?.obeys(
          pet,
          master,
        ) === false
      )
        return false;
      if (obedience(pet, master) > Math.random()) {
        service.loyalty = Math.min(MAX_LOYALTY, service.loyalty + 1);
        return true;
      }
      service.loyalty = Math.max(0, service.loyalty - 3);
      pet.emote('ignores the command');
      return false;
    }

    function order(pet: Creature, what: Order, target?: Being): void {
      const service = serviceOf(pet);
      if (!service) return;
      service.order = what;
      if (target) service.target = target.serial;
      else delete service.target;
      if (what !== 'attack' && what !== 'guard') pet.stopFighting();
      // Where it is told to stay is where it lives now; from Mondain's Legacy on one told to stop
      // wanders about there, within three tiles.
      if (what === 'stay' || what === 'stop')
        pet.setHome(pet, what === 'stop' && engine.era.atLeast('ml') ? 3 : 0);
    }

    /**
     * A pet told to transfer to what its master picked: someone, or, from
     * Mondain's Legacy on, the Moonglow Zoo's donation box, which takes it for
     * its collection (game/features/collections/index.ts).
     */
    function transferTo(
      pet: Creature,
      from: Being,
      picked: { being?: Being; thing?: Thing } | undefined,
    ): void {
      if (picked?.being) return transfer(pet, from, picked.being);
      const box = picked?.thing;
      if (!box) return;
      const taken = use<{ donatePet?(from: Being, pet: Creature, box: Thing): boolean }>(
        'collections',
      )?.donatePet?.(from, pet, box);
      if (!taken) from.tell('You cannot give your pet to that.');
    }

    /**
     * Whether a creature has lately been in a fight: anyone it struck, or who struck it, within the
     * two minutes a quarrel is remembered, or a foe it is fighting now. A pet's own blows are
     * recorded as its master's (game/law/crime.ts), so its fight is asked after too.
     */
    const inCombat = (pet: Being): boolean => {
      if (pet.fighting && !pet.fighting.dead) return true;
      const at = engine.now();
      const { aggressors, aggressed } = pet.quarrels;
      for (const quarrel of [...aggressors.values(), ...aggressed.values()])
        if (at - quarrel.at < 120) return true;
      return false;
    };

    /** Gives a pet to someone else, if they will have it and have a hand free. */
    function transfer(pet: Creature, from: Being, to: Being): void {
      if (pet.summoned || serviceOf(pet)?.allured) return from.tell('That cannot be given away.');
      // A steed of Vice vs Virtue's is its buyer's alone, from High Seas (game/features/vice-vs-virtue/index.ts).
      if (pet.kind === 'vvvwarhorse' || pet.kind === 'vvvwarostard')
        return from.tellCliloc(1155547); // Pets obtained from VvV are non-transferable.
      // Nor is an automaton, from Time of Legends (game/features/kotl-city/automatons.ts).
      if (/(kotl|blackrock)automaton$/.test(pet.kind))
        return from.tell('That cannot be given away.');
      // Nor a veteran's gadgetry table's golem (game/features/veteran-rewards/addons.ts).
      if (/^gadgetry ?table ?golem$/.test(pet.kind)) return from.tellCliloc(502036, pet); // I cannot be transferred
      if (!to.isPlayer || !to.connected || to.dead || to.is(from))
        return from.tell('You cannot give your pet to that.');
      if (from.distanceTo(to) > 3 || from.distanceTo(pet) > 3)
        return from.tell('You must be closer to do that.');
      if (handsFull(to) + slotsOf(pet) > mine.hands) {
        from.tell('The recipient of the transfer has too many followers to accept this pet.');
        return to.tell('You have too many followers to accept a pet.');
      }
      // A ghost is not given away.
      if (pet.dead) return from.tellCliloc(502039); // You can't do that.
      // The young and the old give each other no pets.
      const young = (who: Being): boolean => who.saved['young'] === true;
      if (young(from) && !young(to)) return from.tellCliloc(502051); // As a young player, you may not transfer pets to older players.
      if (!young(from) && young(to)) return from.tellCliloc(502052); // As an older player, you may not transfer pets to young players.
      // It goes only to one it would obey at all, and from one it obeys at all.
      const names = `${to.name}\t${from.name}\t `;
      if (obedience(pet, to) <= 0) {
        from.tellCliloc(1043248, undefined, { args: names }); // The pet refuses to be transferred because it will not obey ~1_NAME~.
        return to.tellCliloc(1043249, undefined, { args: names }); // The pet will not accept you as a master because it does not trust you.
      }
      if (obedience(pet, from) <= 0) {
        from.tellCliloc(1043250, undefined, { args: names }); // The pet refuses to be transferred because it will not obey you sufficiently.
        return to.tellCliloc(1043251, undefined, { args: names }); // The pet will not accept you as a master because it does not trust ~2_NAME~.
      }
      // Nor one that has lately been in a fight.
      if (inCombat(pet)) {
        from.tell('You may not transfer a pet that has recently been in combat.');
        return to.tell(
          'The pet may not be transfered to you because it has recently been in combat.',
        );
      }
      confirmThen(to, offerOf(from.name, pet.name), (agreed) => {
        const service = serviceOf(pet);
        if (
          !agreed ||
          !service ||
          pet.gone ||
          from.gone ||
          to.gone ||
          pet.masterSerial !== from.serial
        )
          return;
        if (from.distanceTo(to) > 3 || handsFull(to) + slotsOf(pet) > mine.hands) return;
        if (pet.dead || inCombat(pet)) return;
        pet.setMaster(to);
        service.order = 'follow';
        delete service.target;
        // Its old master's friends are not its new one's.
        delete service.friends;
        pet.showAfresh();
        const names = `${from.name}	${pet.name}	${to.name}`;
        from.tellCliloc(1043253, undefined, { args: names }); // You have transferred your pet to ~3_GETTER~.
        to.tellCliloc(1043252, undefined, { args: names }); // ~1_NAME~ has transferred the allegiance of ~2_PET_NAME~ to you.
        handsChanged(from);
        handsChanged(to);
        engine.announce('pet.transferred', {
          pet: engine.describe(pet),
          from: engine.describe(from),
          to: engine.describe(to),
        });
      });
    }

    /**
     * A new name typed on a creature's paperdoll (packet 0x75), taken from
     * the master of a creature that serves them (tamed, summoned or hired),
     * not in jail, staff of a higher rank than whoever it is, or whoever the
     * creature's kind lets (a perched parrot, a co-owner of its house), if they
     * can see it within 12 tiles. The name is 1 to 16 letters, with up to five spaces
     * between them (none for a person, whom only staff rename), and may not
     * begin "seer", "counselor", "gm", "admin", "lady" or "lord". A list of
     * rude words, and a word on what the pet is now called, come only with
     * Mondain's Legacy; before then it is renamed without a word.
     */
    function renameRequest(by: Being, request: { of: number; name: string }): void {
      const target = shard.being(request.of);
      if (!target || !by.canSee(target) || by.distanceTo(target) > 12) return;
      // Staff one of lower standing, a master their own creature (not from jail), or whoever the creature's kind lets.
      if (!by.mayRename(target)) return;
      const staff = by.isStaff && by.staffRank > target.staffRank;
      const name = request.name.trim();
      if (!acceptableName(name, !target.isPlayer)) return by.tell('That name is unacceptable.');
      const was = target.name;
      target.setName(name);
      engine.announce('pet.renamed', {
        pet: engine.describe(target),
        from: was,
        by: engine.describe(by),
        staff,
      });
    }

    /** What renames are refused when they begin with them. */
    const NAME_STARTS = ['seer', 'counselor', 'gm', 'admin', 'lady', 'lord'];
    /** Whether a new name will do: letters only, with spaces between them for a creature. */
    function acceptableName(name: string, creature: boolean): boolean {
      if (name.length < 1 || name.length > 16) return false;
      const lower = name.toLowerCase();
      let spaces = 0;
      for (let i = 0; i < lower.length; i++) {
        const c = lower[i]!;
        if (c >= 'a' && c <= 'z') {
          spaces = 0;
          continue;
        }
        // A space, for a creature, but not first, and five at most in a row, as they are counted.
        if (!creature || c !== ' ' || i === 0 || spaces++ === 5) return false;
      }
      return !NAME_STARTS.some((start) => lower.startsWith(start));
    }

    /** What a master's words mean for the pets in earshot. */
    onSpeech((speaker, text) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const words = text.trim().toLowerCase().replace(/\s+/g, ' ');
      // An escort takes no orders. A pet hears its master, and whoever its master has made its friend.
      const hears = (pet: Being): boolean =>
        pet.masterSerial === speaker.serial || isFriend(pet, speaker);
      const inEarshot = serving().filter(
        (pet) =>
          hears(pet) &&
          !serviceOf(pet)?.escort &&
          pet.map === speaker.map &&
          speaker.distanceTo(pet) <= mine.hearing,
      );
      if (inEarshot.length === 0) return;
      // To all of them, or to one by its name.
      const named = inEarshot.filter((pet) => words.startsWith(`${pet.name.toLowerCase()} `));
      const all = words.startsWith('all ');
      if (!all && named.length === 0) return;
      const heard = all ? inEarshot : named;
      const said = all ? words.slice(4) : words.slice((named[0]?.name.length ?? 0) + 1);
      // A friend is heeded only in where it goes: follow, stop and stay. Everything else is its master's to say.
      const told = heard.filter((pet) => pet.masterSerial === speaker.serial);
      const willing = (those: Creature[] = told): Creature[] =>
        those.filter((pet) => !pet.gone && hears(pet) && heeds(pet, speaker));
      /** Whom a pet follows when told to follow the speaker: its master is whom it follows unless told otherwise. */
      const leader = (pet: Creature, whom: Being): Being | undefined =>
        whom.serial === pet.masterSerial ? undefined : whom;

      if (said === 'come') for (const pet of willing()) order(pet, 'come');
      else if (said === 'follow me')
        for (const pet of willing(heard)) order(pet, 'follow', leader(pet, speaker));
      else if (said === 'guard me' || said === 'guard')
        for (const pet of willing()) order(pet, 'guard');
      else if (said === 'stay') for (const pet of willing(heard)) order(pet, 'stay');
      else if (said === 'stop') for (const pet of willing(heard)) order(pet, 'stop');
      else if (said === 'follow') {
        speaker.pickThen(
          (picked) => {
            const whom = picked?.being;
            if (!whom) return;
            for (const pet of willing(heard)) order(pet, 'follow', leader(pet, whom));
          },
          'Whom should they follow?',
          { ground: false },
        );
      } else if (said === 'kill' || said === 'attack') {
        speaker.pickThen(
          (picked) => {
            const foe = picked?.being;
            if (!foe || foe.dead) return;
            if (foe.is(speaker) || foe.invulnerable || told.some((pet) => pet.is(foe)))
              return speaker.tell('They will not attack that.');
            const forbidden = engine.forbidden('harm', speaker, foe);
            if (forbidden !== undefined) return speaker.tell(forbidden);
            for (const pet of willing()) if (!pet.is(foe)) order(pet, 'attack', foe);
          },
          'Whom should they attack?',
          { ground: false, mood: 'harmful' },
        );
      } else if (!all && said === 'release') {
        // Only a pet that heeds its master this time takes the word.
        for (const pet of willing()) releaseAsked(speaker, pet);
      } else if (!all && said === 'friend') {
        // "Name friend", as the game had it from the first (Publish 3, 1998's "pet friend" command); the menu's
        // Add Friend came with context menus (Publish 14).
        const [pet] = willing();
        if (!pet) return;
        if (pet.summoned) return speaker.tellCliloc(1005481); // Summoned creatures are loyal only to their summoners.
        befriend(speaker, pet);
      } else if (!all && said === 'transfer') {
        const [pet] = told;
        if (!pet) return;
        speaker.pickThen(
          (picked) => !pet.gone && transferTo(pet, speaker, picked),
          'To whom would you give it?',
          { ground: false },
        );
      }
    });

    // ---- the menu: a pet's orders, by its master and its friends ----

    const isFriend = (pet: Being, who: Being): boolean =>
      serviceOf(pet)?.friends?.includes(who.serial) === true;

    /** Asks whom a pet is to attack, and sends it. */
    function pickFoe(master: Being, pet: Creature): void {
      master.pickThen(
        (picked) => {
          const foe = picked?.being;
          if (!foe || foe.dead || pet.gone) return;
          if (foe.is(master) || foe.invulnerable || foe.is(pet))
            return master.tell('They will not attack that.');
          const forbidden = engine.forbidden('harm', master, foe);
          if (forbidden !== undefined) return master.tell(forbidden);
          if (heeds(pet, master)) order(pet, 'attack', foe);
        },
        'Whom should it attack?',
        { ground: false, mood: 'harmful' },
      );
    }

    function befriend(master: Being, pet: Creature): void {
      master.tellCliloc(502020); // Whom do you wish to make a friend?
      master.pickThen(
        (picked) => {
          const friend = picked?.being;
          const service = serviceOf(pet);
          if (!friend || !service || pet.gone) return;
          if (!friend.isPlayer || friend.is(master) || friend.dead)
            return master.tellCliloc(502039); // You can't do that.
          if ((service.friends ?? []).includes(friend.serial)) return master.tellCliloc(1049691); // That person is already a friend.
          if ((service.friends ?? []).length >= 5) return master.tellCliloc(1005482); // Your pet does not seem to be interested in making new friends right now.
          service.friends = [...(service.friends ?? []), friend.serial];
          master.tellCliloc(1049676, undefined, { args: `${pet.name}\t${friend.name}` }); // ~1_NAME~ will now accept movement commands from ~2_NAME~.
          friend.tellCliloc(1043246, undefined, { args: `${master.name}\t${pet.name}` }); // ~1_NAME~ has granted you the ability to give orders to their pet ~2_PET_NAME~.
        },
        undefined,
        { ground: false },
      );
    }

    function unfriend(master: Being, pet: Creature): void {
      master.tellCliloc(1070948); // Who do you wish to remove from your pet's friends list?
      master.pickThen(
        (picked) => {
          const friend = picked?.being;
          const service = serviceOf(pet);
          if (!friend || !service) return;
          if (!(service.friends ?? []).includes(friend.serial)) return master.tellCliloc(1070953); // That person is not a friend of your pet.
          service.friends = (service.friends ?? []).filter((one) => one !== friend.serial);
          master.tellCliloc(1070951, undefined, { args: `${pet.name}\t${friend.name}` }); // ~1_PETNAME~ will no longer accept movement commands from ~2_NAME~.
          friend.tellCliloc(1070952, undefined, { args: `${master.name}\t${pet.name}` }); // ~1_NAME~ has no longer granted you the ability to give orders to their pet ~2_PET_NAME~.
        },
        undefined,
        { ground: false },
      );
    }

    /** What a pet's menu offers someone: its master everything, a friend the movement orders. */
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      const service = serviceOf(target);
      const pet = creatureOf(target);
      if (!service || !pet || viewer.dead || target.masterSerial === undefined || service.escort)
        return [];
      const RANGE = 14;
      const told = (what: Order) => () => void (heeds(pet, viewer) && order(pet, what));
      if (target.masterSerial === viewer.serial) {
        const entries = [
          { cliloc: 3006111, range: RANGE, run: () => pickFoe(viewer, pet) }, // Command: Kill
          { cliloc: 3006108, range: RANGE, run: told('follow') }, // Command: Follow
          { cliloc: 3006107, range: RANGE, run: told('guard') }, // Command: Guard
        ];
        // A ghost drops nothing.
        if (service.bonded && !pet.dead)
          entries.push({ cliloc: 3006109, range: RANGE, run: () => dropPack(pet) }); // Command: Drop
        entries.push(
          { cliloc: 3006112, range: RANGE, run: told('stop') },
          { cliloc: 3006114, range: RANGE, run: told('stay') },
        ); // Command: Stop, Stay
        if (!pet.summoned) {
          entries.push(
            { cliloc: 3006110, range: RANGE, run: () => befriend(viewer, pet) }, // Add Friend
            { cliloc: 3006099, range: RANGE, run: () => unfriend(viewer, pet) }, // Remove Friend
            {
              cliloc: 3006113,
              range: RANGE,
              run: () =>
                viewer.pickThen(
                  (picked) => !pet.gone && transferTo(pet, viewer, picked),
                  'To whom would you give it?',
                  { ground: false },
                ),
            }, // Transfer
          );
        }
        entries.push({ cliloc: 3006118, range: RANGE, run: () => releaseAsked(viewer, pet) }); // Release
        return entries;
      }
      if (isFriend(target, viewer)) {
        return [
          // A friend is heeded no more surely than by the spoken word.
          {
            cliloc: 3006108,
            range: RANGE,
            run: () => void (heeds(pet, viewer) && order(pet, 'follow', viewer)),
          }, // Command: Follow
          { cliloc: 3006112, range: RANGE, run: told('stop') }, // Command: Stop
          { cliloc: 3006114, range: RANGE, run: told('stay') }, // Command: Stay
        ];
      }
      return [];
    }

    /** A bonded pet told to drop what it carries: its pack's contents to the ground at its feet. */
    function dropPack(pet: Creature): void {
      for (const thing of pet.pack?.contents() ?? [])
        thing.place({ map: pet.map, x: pet.x, y: pet.y, z: pet.z });
    }

    /**
     * Release, spoken or from the menu: what was summoned goes at once; any other pet only once its master says so again
     * (CONTINUE), still its master, alive, and within fourteen tiles of it.
     */
    function releaseAsked(master: Being, pet: Creature): void {
      const go = (): void => {
        master.tell(
          pet.summoned
            ? `${pet.name} is dismissed.`
            : `${pet.name} is released, and is its own again.`,
        );
        release(pet, 'released');
      };
      if (pet.summoned) return go();
      releaseSheet(pet.dead).showThen(master, (answer) => {
        if (answer?.pressed !== 'continue' || pet.gone || master.dead) return;
        if (pet.masterSerial !== master.serial || pet.map !== master.map) return;
        if (pet.distanceTo(master) > 14) return;
        go();
      });
    }

    // ---- feeding and going wild -----------------------------------------------

    const fedHooks: ((pet: Creature, master: Being, bondedNow: boolean) => void)[] = [];

    onGive((giver, receiver, thing) => {
      const service = serviceOf(receiver);
      if (
        !service ||
        receiver.summoned ||
        service.escort ||
        service.hired ||
        !eats(receiver, thing)
      )
        return false;
      // From its master's hand, or a friend's.
      if (receiver.masterSerial !== giver.serial && !isFriend(receiver, giver)) {
        giver.tell("It will not eat from a stranger's hand.");
        return false;
      }
      if (receiver.dead) return false;
      receiver.emote('eats');
      receiver.sound(0x3a + Math.floor(Math.random() * 3));
      const wasBonded = service.bonded === true;
      bondByFeeding(receiver as Creature, giver, service);
      for (const hook of fedHooks)
        hook(receiver as Creature, giver, !wasBonded && service.bonded === true);
      // It eats all it is given. Half the time each mouthful makes it a step happier; from Samurai Empire on, the meal
      // makes it wonderfully happy.
      const amount = Math.max(1, thing.amount);
      let happier = false;
      if (engine.era.atLeast('se')) {
        happier = service.loyalty < MAX_LOYALTY;
        service.loyalty = MAX_LOYALTY;
      } else
        for (let mouthful = 0; mouthful < amount; mouthful++)
          if (service.loyalty < MAX_LOYALTY && Math.random() < 0.5) {
            service.loyalty = Math.min(MAX_LOYALTY, service.loyalty + 10);
            happier = true;
          }
      if (happier) {
        service.hungry = 0;
        giver.tellCliloc(502060, receiver); // Your pet looks happier.
      }
      // A meal of more than three mouthfuls puts wind back in it: fifteen for each, less fifty (gold, one for each).
      const wind = (thing.graphic === GOLD ? amount : amount * 15) - 50;
      if (wind > 0) receiver.setStam(Math.min(receiver.stamMax, receiver.stam + wind));
      thing.remove();
      return true;
    });

    /** Each minute of a master's company, their pets are a minute hungrier; each hour of it costs a tenth of their goodwill. */
    every(60, () => {
      for (const pet of serving()) {
        const service = serviceOf(pet);
        const master = pet.master;
        // A ghost does not hunger.
        if (
          !service ||
          pet.summoned ||
          pet.dead ||
          service.escort ||
          service.hired ||
          (mine.hungerOnlyOnline && !master?.connected)
        )
          continue;
        if ((service.hungry += 60) < mine.hungerMinutes * 60) continue;
        service.hungry = 0;
        service.loyalty = Math.max(0, service.loyalty - mine.hungerCost);
        // From Endless Journey (Publish 111) a bonded pet that is no pack animal never goes wild: it heeds nobody until fed.
        if (service.loyalty <= 0 && keptByBond(pet)) {
          sayCliloc(pet, 1043270, pet.name); // * ~1_NAME~ looks around desperately *
        } else if (service.loyalty <= 0) {
          sayCliloc(pet, 1043255, pet.name); // ~1_NAME~ appears to have decided that it is better off without a master!
          release(pet, 'wild');
        } else if (service.loyalty <= 10) sayCliloc(pet, 1043270, pet.name); // * ~1_NAME~ looks around desperately *
      }
    });

    // What is summoned lasts only so long.
    every(1, () => {
      const at = engine.now();
      for (const creature of serving()) {
        const until = serviceOf(creature)?.until;
        if (until !== undefined && at >= until) dismiss(creature);
      }
    });

    // ---- bonding, from Age of Shadows on ----------------------------------------

    const DAY = 24 * 60 * 60 * 1000;
    /**
     * Fed by its master, a pet begins to bond (a master with the Animal Taming
     * it took to tame it, or any master of an easy one); fed again a week or
     * more later, it is bonded: from then on it does not die but stays as a
     * ghost until it is brought back. The Taming that counts is what the master
     * has learnt; from Mondain's Legacy on what they wear counts too, and a
     * master short of it is told so (1075268).
     */
    function bondByFeeding(pet: Creature, master: Being, service: Service): void {
      if (
        !engine.era.atLeast('aos') ||
        service.bonded ||
        service.allured ||
        pet.summoned ||
        pet.masterSerial !== master.serial ||
        NEVER_BONDS.has(keyOf(pet.kind))
      )
        return;
      const taming = tamingOf(pet) ?? 0;
      const ml = engine.era.atLeast('ml');
      if (
        taming > 29.1 &&
        master.baseSkill('Animal Taming') < taming &&
        !(ml && master.skill('Animal Taming') >= taming)
      ) {
        // "Your pet cannot form a bond with you until your animal taming ability has risen."
        if (ml) master.tellCliloc(1075268);
        return;
      }
      if (!service.bondingBegin) service.bondingBegin = Date.now();
      else if (service.bondingBegin + 7 * DAY <= Date.now()) {
        service.bonded = true;
        delete service.bondingBegin;
        master.tellCliloc(1049666); // Your pet has bonded with you!
      }
    }

    /** A bonded pet's death: it stays, a ghost at its master's heel, until it is brought back. True if it was one. */
    function bondedDeath(pet: Being): boolean {
      const service = serviceOf(pet);
      if (!service?.bonded || pet.summoned || pet.masterSerial === undefined) return false;
      const creature = creatureOf(pet);
      if (!creature) return false;
      // From Time of Legends an automaton leaves no ghost: its broken head goes to its master (game/features/kotl-city/automatons.ts).
      if (use<{ broken(pet: Creature): boolean }>('kotl-automatons')?.broken(creature)) return true;
      creature.stopFighting();
      creature.setHits(0);
      creature.setStam(0);
      creature.setMana(0);
      creature.setDead(true);
      // When it fell: a veterinarian raises it only some minutes on (veterinarians.ts).
      creature.data['diedAt'] = engine.now();
      service.order = 'follow';
      delete service.target;
      const master = creature.master;
      master?.tell(`${creature.name} has died, and waits for you to bring it back.`);
      engine.announce('pet.died', {
        pet: engine.describe(creature),
        master: master ? engine.describe(master) : null,
        bonded: true,
      });
      return true;
    }

    /** Brings a bonded pet's ghost back to life: ten hit points, full stamina, and a little of each skill lost (twice as much if its master was not the one). */
    function resurrectPet(pet: Being, by: Being): boolean {
      const creature = creatureOf(pet);
      if (!creature?.dead) return false;
      creature.setDead(false);
      creature.setHits(10);
      creature.setStam(creature.stamMax);
      creature.setMana(0);
      engine.glow(creature, 0x376a, 10, 16, 0x214);
      const loss = by.serial === creature.masterSerial ? 0.1 : 0.2;
      for (const name of engine.skillNames())
        if (creature.skill(name) > 0)
          creature.setSkill(name, Math.max(0, creature.skill(name) - loss));
      use<{ recover(who: Being): void }>('combat')?.recover(creature);
      const service = serviceOf(creature);
      if (service) delete service.abandoned;
      return true;
    }

    // A ghost left a day without its master near is gone. From Endless Journey (Publish 111: "Dead bonded pets no
    // longer decay until after 24 hours of in-game time have passed") the day is counted only while its master plays.
    every(60, () => {
      for (const pet of serving()) {
        const service = serviceOf(pet);
        if (!service || !pet.dead) continue;
        const master = pet.master;
        const near =
          master !== undefined &&
          master.connected &&
          master.map === pet.map &&
          master.distanceTo(pet) <= 12;
        if (near) {
          delete service.abandoned;
          delete service.abandonedFor;
        } else if (engine.era.atLeast('ej')) {
          delete service.abandoned;
          if (!master?.connected) continue;
          service.abandonedFor = (service.abandonedFor ?? 0) + 60_000;
          if (service.abandonedFor >= DAY) {
            engine.remove(pet);
            handsChanged(master);
          }
        } else if (!service.abandoned) service.abandoned = Date.now();
        else if (service.abandoned + DAY <= Date.now()) {
          engine.remove(pet);
          handsChanged(master);
        }
      }
    });

    onDeath((victim) => {
      const service = serviceOf(victim);
      if (!service) return;
      if (!victim.summoned && victim.masterSerial !== undefined) {
        const master = victim.master;
        master?.tell(`${victim.name} has died.`);
        engine.announce('pet.died', {
          pet: engine.describe(victim),
          master: master ? engine.describe(master) : null,
        });
      }
      delete victim.data['service'];
      handsChanged(victim.masterSerial ?? service.summoner);
    });

    // ---- how one that serves thinks -------------------------------------------

    /** The nearest thing a creature that serves nobody could go for: alive, in sight, and not another of its kind. */
    function nearestPrey(self: Creature): Being | undefined {
      const far = (other: Being): number => Math.abs(other.x - self.x) + Math.abs(other.y - self.y);
      return engine
        .beingsNear(self, 10)
        .filter(
          (other) =>
            !other.is(self) &&
            !other.dead &&
            !other.hidden &&
            !other.invulnerable &&
            !other.isStaff &&
            !serviceOf(other)?.wild &&
            self.lineTo(other),
        )
        .sort((a, b) => far(a) - far(b))[0];
    }

    /**
     * From Mondain's Legacy on, a pet told to follow, stop or stay keeps out
     * of a fight: attacked, it does not fight back.
     */
    function holdsBack(creature: Being): boolean {
      const service = serviceOf(creature);
      if (!service || service.wild || service.escort || !engine.era.atLeast('ml')) return false;
      return service.order === 'follow' || service.order === 'stop' || service.order === 'stay';
    }

    /** The facing that leads by so much east and south: 0 is north, and round by the east to 7. */
    const towards = (dx: number, dy: number): number =>
      [7, 0, 1, 6, 0, 2, 5, 4, 3][(Math.sign(dy) + 1) * 3 + Math.sign(dx) + 1] ?? 0;

    /** How far a step goes east and south, by facing: 0 is north, and round by the east to 7. */
    const STEPS: readonly (readonly [number, number])[] = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ];

    /** A pet told to stop, from Mondain's Legacy on: it stands about, or takes a step, within three tiles of where it was told. */
    function wander(self: Creature): number {
      const step = Math.round((self.natural?.stepSeconds ?? 0.4) * 1000);
      if (Math.random() < 0.35) return 1500 + Math.floor(Math.random() * 3500);
      const dx = self.home.x - self.x;
      const dy = self.home.y - self.y;
      let facing = self.facing;
      const strayed = Math.abs(dx) > self.range || Math.abs(dy) > self.range;
      // With no range to wander it stays on its spot.
      if (self.range === 0 && !strayed) return 1500 + Math.floor(Math.random() * 3500);
      if (strayed) facing = towards(dx, dy);
      else if (Math.random() < 0.4) facing = Math.floor(Math.random() * 8);
      // A step that would take it past its range is not taken: it turns about instead.
      const [sx, sy] = STEPS[facing & 7] ?? [0, 0];
      const past =
        !strayed &&
        (Math.abs(self.x + sx - self.home.x) > self.range ||
          Math.abs(self.y + sy - self.home.y) > self.range);
      if (past || !self.step(facing)) self.face(Math.floor(Math.random() * 8));
      return step + Math.floor(Math.random() * 200);
    }

    /** Thinks for a creature that serves: how many milliseconds until its next thought, or nothing if it serves nobody. */
    function think(self: Creature): number | undefined {
      const service = serviceOf(self);
      const creatures = use<Creatures>('creatures');
      if (!service || !creatures) return undefined;
      // Kept out of a fight by its orders: whatever drew it in (a spell at it), it lets go.
      if (holdsBack(self) && self.fighting) self.stopFighting();
      const quick = Math.round((self.natural?.stepSeconds ?? 0.4) * 600);
      const idle = 500;
      const combat = use<Combat>('combat');

      if (service.wild) {
        let foe = self.fighting;
        if (!foe || !combat?.canFight(self, foe)) {
          foe = nearestPrey(self);
          if (foe) self.attack(foe);
          else self.stopFighting();
        }
        if (!foe) return idle;
        creatures.approach(self, foe);
        return quick;
      }

      const master = self.master;
      // With its master away it waits where it is.
      if (!master || master.map !== self.map) return idle;

      // A ghost only follows.
      if (self.dead) {
        const apart = self.distanceTo(master);
        if (apart <= 1) return idle;
        creatures.approach(self, master, apart > 3);
        return quick;
      }

      if (service.order === 'attack') {
        const foe = service.target === undefined ? undefined : shard.being(service.target);
        if (foe && combat?.canFight(self, foe)) {
          if (!self.fighting?.is(foe)) self.attack(foe);
          creatures.approach(self, foe);
          return quick;
        }
        // Done, or out of reach: back to its master's heel.
        order(self, 'follow');
      }

      if (service.order === 'guard') {
        // Whoever is fighting its master, or itself, is its to deal with.
        const threat =
          self.fighting && combat?.canFight(self, self.fighting)
            ? self.fighting
            : engine
                .beingsNear(master, 10)
                .find(
                  (other) =>
                    !other.is(self) && other.fighting?.is(master) && combat?.canFight(self, other),
                );
        if (threat) {
          if (!self.fighting?.is(threat)) self.attack(threat);
          creatures.approach(self, threat);
          return quick;
        }
      }

      if (service.order === 'stop' && engine.era.atLeast('ml')) return wander(self);
      if (service.order === 'stay' || service.order === 'stop') return idle;

      const leader =
        (service.order === 'follow' && service.target !== undefined
          ? shard.being(service.target)
          : undefined) ?? master;
      if (leader.gone || leader.map !== self.map) return idle;
      const apart = self.distanceTo(leader);
      if (apart <= 1) {
        if (service.order === 'come') order(self, 'stay');
        return idle;
      }
      // At its master's heel it walks; left behind, it runs.
      if (service.order !== 'come' && apart <= 2) return idle;
      creatures.approach(self, leader, apart > 3);
      return apart > 3 ? quick : Math.round((self.natural?.stepSeconds ?? 0.4) * 1000);
    }

    // ---- magic ----------------------------------------------------------------

    /** A spot beside someone where a creature could stand: theirs, if nowhere else will do. */
    function beside(who: Being): Spot {
      for (const direction of [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5)) {
        const spot = engine.stepFrom({ map: who.map, x: who.x, y: who.y, z: who.z }, direction);
        if (spot) return spot;
      }
      return { map: who.map, x: who.x, y: who.y, z: who.z };
    }

    /** Why someone cannot summon a kind of creature now, if they cannot. */
    function summonProblem(caster: Being, kind: string): string | undefined {
      if (!engine.creatureKinds().includes(keyOf(kind))) return 'Nothing answers the call.';
      const slots = summonSlots(keyOf(kind)) ?? 2;
      return caster.isPlayer && handsFull(caster) + slots > mine.hands
        ? 'You have too many followers to summon that creature.'
        : undefined;
    }

    /**
     * Calls up a creature for so many seconds. It serves whoever summoned it,
     * guarding them, unless it is `wild`: then it serves nobody. `at` is where
     * it appears, where that is not beside its summoner.
     */
    function summon(
      caster: Being,
      kind: string,
      seconds: number,
      options: { wild?: boolean; at?: Spot } = {},
    ): Creature | undefined {
      const at = options.at ? { map: caster.map, ...options.at } : beside(caster);
      // What is called up is not saved: gone at a restart, its time with it.
      const made = remake(keyOf(kind), at, true);
      if (!made) return undefined;
      made.setSummoned(true);
      enlist(made, {
        order: 'guard',
        loyalty: MAX_LOYALTY,
        hungry: 0,
        until: engine.now() + seconds,
        // One that serves nobody is its summoner's to answer for all the same: it takes their hands while it lasts.
        ...(options.wild ? { wild: true, summoner: caster.serial } : {}),
      } satisfies Service);
      if (!options.wild) made.setMaster(caster);
      // Under Arcane Empowerment what an arcanist summons is the hardier (game/magic/spellweaving.ts).
      const hardier =
        use<{ summonScalar(caster: Being): number }>('spellweaving')?.summonScalar(caster) ?? 1;
      if (hardier !== 1) {
        made.setHitsMax(Math.floor(made.hitsMax * hardier));
        made.setHits(made.hitsMax);
      }
      // From Time of Legends a caster on a caster's mastery summons the hardier: Enchanted Summoning (game/skills/masteries.ts).
      const enchanted =
        use<{ passive(who: Being, spell: number): number }>('masteries')?.passive(caster, 715) ?? 0;
      if (enchanted > 0) {
        made.setHitsMax(Math.floor(made.hitsMax * (1 + enchanted / 100)));
        made.setHits(made.hitsMax);
        made.data['laid enchanted summoning'] = { regenStam: enchanted };
        made.data['enchanted summoning'] = enchanted;
      }
      made.showAfresh();
      handsChanged(caster);
      return made;
    }

    /** How likely a spell of Dispel is to send something summoned back, by the caster's Magery, from 0 to 1. Nothing for what was not summoned. */
    function dispelChance(caster: Being, creature: Being): number | undefined {
      // The raised dead are not called up by magic, and cannot be sent back by it.
      if (!creature.summoned || creature.data['animated'] || UNDISPELLABLE.has(creature.kind))
        return undefined;
      const { difficulty: kindOf, focus } = SUMMONS[creature.kind] ?? { difficulty: 40, focus: 30 };
      const difficulty = ownDifficulty(creature, kindOf) + empowered(creature);
      // Enchanted Summoning makes it a hundredth harder to dispel for each point of its bonus (Time of Legends).
      const enchanted = Number(creature.data['enchanted summoning'] ?? 0) / 100;
      return Math.min(
        1,
        Math.max(
          0,
          (50 + (100 * (caster.skill('Magery') - difficulty)) / (focus * 2)) / 100 - enchanted,
        ),
      );
    }

    /** How hard something summoned is to send back, and over how wide a span of skill: what Dispel Evil weighs too. */
    const dispelNumbers = (creature: Being): { difficulty: number; focus: number } => {
      const numbers = SUMMONS[creature.kind] ?? { difficulty: 0, focus: 20 };
      return {
        difficulty: ownDifficulty(creature, numbers.difficulty) + empowered(creature),
        focus: numbers.focus,
      };
    };
    /** What is summoned may be harder to dispel than its kind, by what its summoner put into it (a rising colossus). */
    const ownDifficulty = (creature: Being, ofKind: number): number => {
      const own = creature.data['dispel difficulty'];
      return typeof own === 'number' ? own : ofKind;
    };
    /** How much harder to dispel something is for its summoner's Arcane Empowerment (game/magic/spellweaving.ts). */
    const empowered = (creature: Being): number =>
      use<{ dispelBonus(master: Being | undefined): number }>('spellweaving')?.dispelBonus(
        creature.master,
      ) ?? 0;

    /** Takes the pets standing by their master along when magic carries the master away. */
    function bringAlong(master: Being, from: Spot): void {
      for (const pet of petsOf(master)) {
        const service = serviceOf(pet);
        // From Endless Journey (Publish 107: "Bonded pets will now always follow after death") a bonded ghost comes,
        // whatever it was told, as it follows whatever it was told; before, one told to stay was left behind.
        const ghost = pet.dead && service?.bonded === true && engine.era.atLeast('ej');
        // Those following, guarding or coming come along; one told to stay or stop, or sent at a foe, is left.
        const comes =
          service?.order === 'follow' || service?.order === 'guard' || service?.order === 'come';
        if (!service || (!ghost && !comes) || pet.map !== (from.map ?? master.map)) continue;
        if (Math.max(Math.abs(pet.x - from.x), Math.abs(pet.y - from.y)) > 3) continue;
        engine.teleport(pet, { map: master.map, x: master.x, y: master.y, z: master.z });
      }
    }

    // ---- when the server starts, and when the scripts are read again ----------

    // Pets in the world come back with it, as every creature does, knowing what they knew (`service`); what they were
    // taught that is no creature's own to keep (a trained pet's abilities and the like) is given again by the systems
    // that gave it, as they start (pet-training.ts). Only what is of the moment is set right here: one sent at a foe
    // follows again, as whom it fought is not kept; and a charmed humanoid let go, which was to be gone two seconds
    // later, is gone.
    for (const creature of engine.creatures()) {
      const service = serviceOf(creature);
      if (service?.order === 'attack') {
        service.order = 'follow';
        delete service.target;
      } else if (!service && creature.data['allured'] === true) engine.remove(creature);
    }
    // Pets that were kept by this system when creatures were not saved are put back where they were, once: from then on
    // they are saved with the world. One already in the world (by its number) is not made twice.
    const former = formerlySaved();
    if (Object.keys(former).length > 0) {
      const alive = new Set(serving().map((pet) => serviceOf(pet)?.id));
      for (const [key, pet] of Object.entries(former)) {
        const id = Number(key);
        if (alive.has(id)) continue;
        const made = remake(
          pet.kind,
          { map: pet.map, x: pet.x, y: pet.y, z: pet.z },
          false,
          pet.numbers?.resists,
        );
        if (!made) {
          shard.warn(
            `a pet of the kind "${pet.kind}" is saved, and there is no such kind of creature now; it is left out`,
          );
          continue;
        }
        made.rename(pet.name);
        made.setBody(pet.body);
        if (pet.hue) made.setHue(pet.hue);
        made.setMaster(pet.owner);
        enlist(made, {
          order: pet.order === 'attack' ? 'follow' : pet.order,
          loyalty: pet.loyalty,
          hungry: 0,
          id,
          ...(pet.bonded ? { bonded: true } : {}),
          ...(pet.bondingBegin ? { bondingBegin: pet.bondingBegin } : {}),
          ...(pet.hired ? { hired: true } : {}),
          ...(pet.allured ? { allured: true } : {}),
          ...(pet.friends?.length ? { friends: [...pet.friends] } : {}),
          ...(pet.serviceSlots !== undefined ? { slots: pet.serviceSlots } : {}),
        } satisfies Service);
        if (pet.allured) made.data['allured'] = true;
        giveNumbers(made, pet.numbers);
        if (pet.paragon) paragonAgain(made);
        if (pet.hits < made.hits) made.setHits(Math.max(1, pet.hits));
        givePack(made, pet.pack);
        // Its pack was marked to be saved apart from it; it is saved with it now.
        made.pack?.keep(false);
        // A bonded pet that was a ghost is one still.
        if (pet.dead) layDead(made);
        made.showAfresh();
      }
      store.delete('pets');
    }

    // One that must be subdued before it is tamed says so as a blow takes it to a tenth of its health.
    // From Time of Legends a pet does a player half the harm: "All pet damage is now reduced by 30% when targeting players" (Publish
    // 97), and "Increased Pet damage reduction vs Players from 30% to 50%" (Publish 98.1). What is summoned is not a pet.
    // Apply it here once, after resistances for typed damage and at the same point for direct damage.
    adjust('harm', (target, from, damage) => {
      if (!engine.era.atLeast('tol') || !from || !target.isPlayer) return undefined;
      if (serviceOf(from) === undefined || from.masterSerial === undefined || from.summoned)
        return undefined;
      return Math.trunc(damage * (1 - PET_HARM_TO_PLAYERS));
    });

    onHurt((who, _by, amount) => {
      const numbers = who.natural;
      if (!numbers?.subdueBeforeTame || who.masterSerial !== undefined || who.isPlayer) return;
      const tenth = who.hitsMax / 10;
      if (who.hits + amount > tenth && who.hits <= tenth)
        who.say('* The creature has been beaten into subjugation! *');
    });

    // A master who comes back sees their pets as theirs, and from Samurai Empire on has back those stabled as they left.
    onLogin((player) => {
      if (engine.era.atLeast('se')) claimAutoStabled(player);
      for (const pet of petsOf(player)) pet.showAfresh();
    });
    onLogout(({ serial }) => {
      if (engine.era.atLeast('se')) autoStable(serial);
    });
    // As the server starts, the pets of those away are stabled.
    if (engine.era.atLeast('se'))
      for (const master of new Set(serving().map((pet) => pet.masterSerial)))
        if (master !== undefined && !shard.being(master)?.isPlayer) autoStable(master);

    // ---- a master deleted -------------------------------------------------------

    /** Whether a serial is of a player's character that is no more: none kept, and nobody in the world by it. */
    const deletedCharacter = (serial: number): boolean =>
      engine.character(serial) === undefined &&
      shard.being(serial) === undefined &&
      // One whose record could not be read as the shard started is left out, not deleted.
      !engine.characterLeftOut(serial);

    /**
     * A master's character deleted: whatever served them in the world is let go, as releasing it would (a ghost is
     * gone, what was summoned goes back, what a pet carried is left where it stands); what was stabled for them is
     * gone with its pack, nobody being left to claim it; the mount they were riding is gone with them, as their
     * other things are; and they are nobody's friend of a pet any more.
     */
    function masterGone(serial: number): void {
      for (const pet of serving()) {
        if (pet.masterSerial === serial) release(pet, 'master deleted');
        else if (serviceOf(pet)?.summoner === serial) dismiss(pet);
        else {
          const service = serviceOf(pet);
          if (service?.friends?.includes(serial))
            service.friends = service.friends.filter((one) => one !== serial);
        }
      }
      // What was stabled for them. (What a chicken coop or a broker keeps, the system that keeps it lets go: see letGoCooped.)
      const stalls = away('stalls');
      const left = { ...stalls };
      for (const [id, kept] of Object.entries(stalls)) {
        if (kept.owner !== serial) continue;
        delete left[id];
        if (kept.pack !== undefined) shard.thing(kept.pack)?.remove();
        engine.announce('pet.released', {
          pet: { id: Number(id), name: kept.name, kind: kept.kind, stabled: true },
          master: null,
          why: 'master deleted',
        });
      }
      if (Object.keys(left).length !== Object.keys(stalls).length) store.set('stalls', left);
      const mounts = ridden();
      const still: Record<string, Ridden> = {};
      let changed = false;
      for (const [id, kept] of Object.entries(mounts)) {
        if (kept.rider === serial) {
          // The mount goes with its rider, as what they wore does.
          if (kept.pack !== undefined) shard.thing(kept.pack)?.remove();
          changed = true;
          continue;
        }
        // Theirs, ridden by another (staff): it is nobody's when it is got down from.
        if (kept.owner === serial) {
          still[id] = { ...kept, owner: 0 };
          changed = true;
        } else still[id] = kept;
      }
      if (changed) store.set('ridden', still);
    }
    on('character.deleted', (event) => {
      const serial = Number(event['serial']);
      if (Number.isInteger(serial) && serial > 0) masterGone(serial);
    });
    // As the server starts: those whose master's character was deleted while this was not there to hear it.
    {
      const masters = new Set<number>();
      for (const pet of serving())
        if (!pet.summoned && pet.masterSerial !== undefined) masters.add(pet.masterSerial);
      for (const kept of Object.values(away('stalls'))) if (kept.owner) masters.add(kept.owner);
      for (const kept of Object.values(ridden())) {
        if (kept.owner) masters.add(kept.owner);
        if (kept.rider) masters.add(kept.rider);
      }
      for (const master of masters) if (deletedCharacter(master)) masterGone(master);
    }

    provide('pets', {
      think,
      tame: tameAt,
      tamingReach,
      adopt,
      release,
      order,
      command: (pet: Creature, master: Being, what: Order, target?: Being): boolean => {
        // As a spoken order: only within earshot.
        if (
          !serviceOf(pet) ||
          // An escort takes no orders.
          serviceOf(pet)?.escort ||
          // Nor will a pet be set on its own master, nor on a fellow of theirs.
          (target && (target.is(master) || target.master?.is(master))) ||
          // Nor at one the master may not harm (a pacified master), as their spoken order would be refused.
          (what === 'attack' && target && engine.forbidden('harm', master, target) !== undefined) ||
          !pet.master?.is(master) ||
          pet.map !== master.map ||
          master.distanceTo(pet) > mine.hearing ||
          !heeds(pet, master)
        )
          return false;
        order(pet, what, target);
        return true;
      },
      transfer,
      renameRequest,
      summon,
      summonProblem,
      dismiss,
      dispelChance,
      dispelNumbers,
      bringAlong,
      idOf: (pet: Being) => serviceOf(pet)?.id,
      petsOf: (master: Being) => petsOf(master) as Being[],
      all: () => serving().filter((one) => one.masterSerial !== undefined && !one.summoned),
      handsFull,
      holdsBack,
      get hands() {
        return mine.hands;
      },
      get restoring() {
        return making > 0;
      },
      slotsOf,
      isPet: (creature: Being) =>
        serviceOf(creature) !== undefined &&
        creature.masterSerial !== undefined &&
        !creature.summoned,
      loyalty: (creature: Being) => serviceOf(creature)?.loyalty,
      mood: (creature: Being) => {
        const service = serviceOf(creature);
        return service && !creature.summoned ? mood(service.loyalty) : undefined;
      },
      isFood: (thing: Thing) => FOODS.has(thing.graphic),
      eats,
      menu,
      isFriend,
      isBonded: (creature: Being) => serviceOf(creature)?.bonded === true,
      orderOf: (creature: Being) => serviceOf(creature)?.order,
      bond: (pet: Being) => {
        const service = serviceOf(pet);
        const creature = creatureOf(pet);
        if (
          !service ||
          !creature ||
          !engine.era.atLeast('aos') ||
          pet.summoned ||
          pet.masterSerial === undefined ||
          service.allured ||
          service.hired ||
          service.escort ||
          NEVER_BONDS.has(keyOf(pet.kind))
        )
          return false;
        service.bonded = true;
        delete service.bondingBegin;
        return true;
      },
      bondedDeath,
      resurrectPet,
      stable,
      unstable,
      board,
      claim,
      stalled,
      coop,
      uncoop,
      forgetCooped,
      letGoCooped,
      passCooped,
      onFed: (hook) => void fedHooks.push(hook),
      onRestored: (hook) => void restoredHooks.push(hook),
    } satisfies Pets);
  },
  'Creatures that serve someone: pets and the orders they obey, their loyalty and hunger, and what magic summons.',
);
