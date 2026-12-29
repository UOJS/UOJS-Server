/**
 * What a script is written against.
 *
 * A creature or an item that only has numbers needs no script: it is data.
 * A script is for behaviour. It is one file that says what kind of thing it
 * is about and which moments it wants a say in:
 *
 *     import { creature, fireBreath } from '@uojs/server/scripting';
 *
 *     export default creature('ancient wyrm', {
 *       basedOn: 'dragon',
 *       hits: [1200, 1400],
 *       abilities: [fireBreath({ every: 12, damage: [40, 60] })],
 *       onHurt(self) {
 *         if (self.hits < self.hitsMax * 0.2) self.emote('roars in fury');
 *       },
 *     });
 *
 * Scripts never reach into the server. Everything they can see and do is
 * here, on the handles they are given: a Being is anyone alive in the world,
 * a Creature is one the server runs, a Thing is an item. That keeps scripts
 * working while the server underneath them changes, and it means a mistake
 * in a script is an error in a log and not a corrupted world.
 *
 * Scripts are trusted code: they run inside the server with its rights. This
 * is for a shard's own scripts, not a sandbox for a stranger's.
 */

import { checkSpan, type EraKey } from '../world/eras.ts';
import { DOOR_FAMILIES, doorGraphics, isDoor } from '../world/doors.ts';
import { scrollOf } from '../world/spellbook.ts';
import { SKILL_NAMES } from '../world/skills.ts';
import type { Decoration } from '../world/content.ts';
import type { CreatureDefinition } from '../world/creatures.ts';
import type { SpawnerSpec } from '../world/spawner-spec.ts';

/** Somewhere on the map. */
/** How magic carries someone, and which end of it, for the travel rules. */
export type Travel =
  'recallFrom' | 'recallTo' | 'gateFrom' | 'gateTo' | 'mark' | 'teleportFrom' | 'teleportTo';

export interface Spot {
  x: number;
  y: number;
  z?: number;
  /** Which of the game's maps, where it matters and is not the main one (0). */
  map?: number;
}

/** How an effect is blended with what lies behind it. */
export type EffectBlend =
  'normal' | 'darken' | 'lighten' | 'lighten more' | 'lighten less' | 'half transparent' | 'shadow';

/** Where an effect plays: a spot, or someone or something in the world (where they stand, or who carries it). */
export type EffectPlace = Spot | Being | Thing;

/** One effect the client draws (`engine.effect`). */
export type EffectSpec = {
  /** Its art, by item graphic (an animated one plays through its frames). */
  graphic: number;
  hue?: number;
  blend?: EffectBlend;
  /** How fast its frames turn, or how fast it flies: 1 to 10 or so (10 if not said). */
  speed?: number;
  /** How long it plays where it stands, in the client's tenths of its frames (10 if not said). */
  duration?: number;
  /** A sound with it, heard where it begins. */
  sound?: number;
  /** How much it matters when a player's share of effects a second runs short (`setEffectBudget`): `high` always sent, `low` left out first. */
  priority?: 'high' | 'normal' | 'low';
  /** Seen only by these, of those near enough to see it. */
  seenBy?: readonly Being[];
} & (
  | {
      /** Where it plays: on a spot, or on someone or something, following them as they move. */
      at: EffectPlace;
    }
  | {
      /** Flying from one to another. */
      from: EffectPlace;
      to: EffectPlace;
      /** Whether it bursts where it lands. */
      explodes?: boolean;
      /** Whether its art keeps facing as it is drawn, rather than turning to where it flies. */
      fixedDirection?: boolean;
    }
  | {
      /** A bolt of lightning, on someone or something or at a spot; its graphic is not used. */
      lightning: EffectPlace;
    }
);

/**
 * The server's own machinery, for the scripts that are the game: the few
 * things a script cannot do through a being or a thing because they are the
 * client's protocol or the world's bookkeeping underneath. Every handle
 * carries it (`by.engine`, `thing.engine`), and a system is handed it.
 *
 * A shard's own scripts may use it too. It is deliberately small: what is
 * here is what the game's scripts needed and no more.
 */
/** The five kinds of harm, and of protection against it, from Age of Shadows on. */
export type ResistKind = 'physical' | 'fire' | 'cold' | 'poison' | 'energy';

/** The era a shard is in, as a script sees it. */
export interface EraInfo {
  readonly key: EraKey;
  /** "Lord Blackthorn's Revenge". */
  readonly name: string;
  /** Whether the shard's era is this one or later: `engine.era.atLeast('aos')`. */
  atLeast(era: EraKey): boolean;
}

/** A house (or ship) as it stands: whose it is, its building and where its centre is. */
export interface HouseFacts {
  serial: number;
  name: string;
  /** The owner's serial. */
  owner: number;
  multi: number;
  map: number;
  x: number;
  y: number;
  z: number;
}

export interface Engine {
  /** What a piece of armour is made of, by its graphic, as the content has it: "Plate", "Chainmail", "Studded". */
  armourMaterial(graphic: number): string | undefined;
  /** What every thing of a graphic resists from Age of Shadows on, as the content has it: armour's and clothing's alike (a hat's). Nothing for a graphic that resists nothing. */
  resistsOf(graphic: number): Readonly<Record<ResistKind, number>> | undefined;
  /** The graphics of every weapon (ranged apart), piece of armour and shield the server knows, for what makes arms at random: magic loot. */
  armsGraphics(): { weapons: number[]; ranged: number[]; armour: number[]; shields: number[] };
  /**
   * The era the shard is in. A script written for several eras asks this
   * where they differ in a number or two; where they differ in how a thing
   * works, it is two scripts, each saying its own `since` and `until`.
   */
  readonly era: EraInfo;
  /**
   * Which Haven the world has on Trammel: the one its map files have (Haven
   * with Uzeraan's mansion in client data from before 6.0.0.0, New Haven
   * after), or where they do not tell, the one of its era. What is placed
   * for one is not placed where the map has the other.
   */
  readonly haven: 'old haven' | 'new haven';
  /**
   * Which Magincia the world's map files have, on Felucca and Trammel: the
   * town of before it fell, or New Magincia (High Seas' Publish 70 on);
   * nothing where they do not tell (the ruins' years' data, or no files).
   */
  readonly maginciaOnMap: 'old magincia' | 'new magincia' | undefined;
  /**
   * Conjures a piece of a field or a wall: a thing on the ground that is
   * never saved, knows what it is and who made it, and is gone after so many
   * seconds. With `blocks` nothing passes through it. Nothing is made, and
   * nothing returned, off the map, where nobody could stand, or where a
   * piece of a field already lies.
   */
  conjure(
    graphic: number,
    at: Spot,
    field: { kind: string; by: Being; magery: number; blocks: boolean },
    seconds: number,
  ): Thing | undefined;
  /** What a conjured piece is and who made it, if a thing is one. */
  fieldOf(thing: Thing): { kind: string; by: number; magery: number } | undefined;
  /** A sound at a spot, heard by everyone near. */
  soundAt(at: Spot, sound: number): void;
  /** Marks someone as having helped another, or done them harm, for the law and for who may fight whom. */
  helped(by: Being, whom: Being): void;
  harmed(by: Being, whom: Being): void;
  /**
   * Asks a ghost, in the client's resurrection window, whether they would be brought back to life
   * by someone. `then` is told when they say yes; what is done about it is the caller's. The window
   * says why it is offered (`message`): at a shrine of chaos, at a shrine of the Virtues, by a
   * healer (as a creature's offer is if not said), or for another reason (a player's offer, if not
   * said). With a `price`, it is the window of a healer who asks a fee, to be grudgingly paid or
   * refused: `then` is told only when they choose to pay, and the paying is the caller's.
   */
  offerResurrection(
    healer: Being,
    ghost: Being,
    then: () => void,
    options?: { message?: 'chaos shrine' | 'virtue shrine' | 'healer' | 'generic'; price?: number },
  ): void;
  /**
   * The game's clock, in seconds. It is saved with the world and runs on
   * from where it stood when the server starts again, the time the server
   * was down not counted: it is for waits in the game (a cooldown kept in
   * `data`, a creature's next move). A moment that must count the time the
   * server was down too (in a `store`, with `save`, or on a thing with
   * `set`) is kept by `wallClock`.
   */
  now(): number;
  /**
   * The time in the world outside, in seconds since the start of 1970 (with
   * its fraction): the same after a restart as before it, and running on
   * while the server is down. For a moment that is saved: "until" so long
   * from now is `wallClock() + seconds`, and it has come when `wallClock()`
   * is no less. Not for measuring a wait in the game, which `now` is for:
   * the world's clock may be put right while the server runs.
   */
  wallClock(): number;
  /**
   * This start of the shard, as a number no other start has (the wall clock
   * as it started, in milliseconds). Creatures are saved, and their serials
   * are never handed out again, so a creature's serial kept in a `store` or
   * on a thing is the same creature after a restart: `shard.creature(serial,
   * kind)` finds it while it lives. Before creatures were saved, serials
   * were handed out again at every start; `shard.creature` given the `run`
   * a serial was kept with refuses one kept from before then.
   */
  readonly run: number;
  /**
   * This reading of the scripts, by its number: a shard's own script files
   * are read afresh at each, with it as `?v=` in their `import.meta.url`. A
   * library that keeps what scripts declare as they are read tells by it
   * which reading's declaration is the one in force.
   */
  readonly reading: number;

  // ---- magic: what there is to cast, and the client's sights and sounds for it ----
  /** Every spell there is, in order of its number: those of the books have the client's numbers (Magery 1 to 64, Necromancy from 101, Chivalry from 201); one in no book has a number past those. */
  spells(): SpellInfo[];
  spell(id: number): SpellInfo | undefined;
  /** Whether a spell of the book is written in a spellbook in someone's pack. */
  inSpellbook(caster: Being, id: number): boolean;
  /** The spells written in a spellbook, by their numbers (a mage's 1 to 64, a necromancer's from 101, a paladin's from 201). */
  spellsIn(book: Thing): number[];
  /** Writes so many spells into a spellbook, by their numbers, in place of what it held. */
  setSpells(book: Thing, spells: readonly number[]): void;
  /** Which spell of the book a scroll is a scroll of, by its number. */
  scrollSpell(scroll: Thing): number | undefined;
  /** Whether a thing is a rune, which the travelling spells work on. */
  isRune(thing: Thing): boolean;
  /** Where a rune was marked, if it has been. */
  runeMark(rune: Thing): { map: number; x: number; y: number; z: number } | undefined;
  /** Marks a rune for a place, by a name it is then known by. */
  markRune(rune: Thing, at: { map: number; x: number; y: number; z: number }, name: string): void;
  /** Opens a moongate at a spot that leads to another, gone after so many seconds. */
  conjureGate(
    at: { map: number; x: number; y: number; z: number },
    leadsTo: { map: number; x: number; y: number; z: number },
    seconds: number,
  ): void;
  /** Where a moongate leads, if a thing is one. */
  gateOf(thing: Thing): { map: number; x: number; y: number; z: number } | undefined;
  /** Everyone within so many tiles of a spot, the hidden and the dead among them. */
  beingsNear(at: Spot, range: number): Being[];
  /**
   * The players within so many tiles of a spot, and the creatures that serve someone (a pet,
   * something summoned), the hidden and the dead among them. Cheap however many wild creatures
   * stand about: the way to look for whom a monster may go for.
   */
  peopleNear(at: Spot, range: number): Being[];
  /**
   * Whether a player is within so many tiles of a spot: one being played, one lingering after
   * leaving, or one dead. Cheap however many creatures stand about, where `beingsNear` is not:
   * the way to ask whether anyone is there to see.
   */
  playerNear(at: Spot, range: number): boolean;
  /** Marks a creature as at rest, or no longer so, for `restingNear` to find: one that does nothing until something comes near it. */
  rest(creature: Being, on: boolean): void;
  /** The creatures at rest (`rest`) within so many tiles of a spot, wherever they have been moved to since. */
  restingNear(at: Spot, range: number): Creature[];
  /** An effect that plays on someone, with a sound if one is given. `loose` is for one that is not tied to them, as a fizzle is not. */
  glow(
    on: Being,
    graphic: number,
    speed: number,
    duration: number,
    sound: number,
    loose?: boolean,
  ): void;
  /** An effect that flies from one to another and bursts, with a sound. */
  fly(from: Being, to: Being, graphic: number, speed: number, sound: number): void;
  /** A bolt of lightning on someone, with a sound. */
  bolt(on: Being, sound: number): void;
  /** An effect at a spot, with a sound. */
  sparkle(at: Spot, graphic: number, sound: number): void;
  /**
   * Effects the client draws, one or many at once: on a spot, on someone or
   * something (following them as they move), flying from one to another, or
   * a bolt of lightning; in a hue, blended as asked. Each is sent to whoever
   * is near enough to see where it plays. The effects library
   * (`@uojs/server/fx`) composes these into shapes and sequences; this is the
   * one effect.
   */
  effect(effects: EffectSpec | readonly EffectSpec[]): void;
  /**
   * How many effects a second each player may be sent (400 to begin with):
   * beyond it, those that matter least (`priority: 'low'`) are left out
   * first, once half their share is gone, then the rest; `high` ones are
   * always sent. A great many effects at once cannot flood a client.
   */
  setEffectBudget(perSecond: number): void;
  /** Effects sent to players and left out of their share since the server started, and the share a second. */
  effectCounts(): { sent: number; dropped: number; perSecond: number };
  /**
   * Shows someone the client's own virtue window for another (or themselves):
   * each virtue's picture where it goes, in its colour, which the client lets
   * them click; and, for their own, the buttons beneath. What they click comes
   * to the system that answers `onVirtueRequest`.
   */
  showVirtues(
    viewer: Being,
    beheld: Being,
    pictures: readonly { x: number; y: number; gump: number; hue: number }[],
    own: boolean,
  ): void;

  // ---- trade: the client's shop and bank windows ----
  /** What a name means as an item: its graphic, and if it is a scripted kind with an identity of its own, that kind, its colour and what it is called. */
  named(name: string): { graphic: number; kind?: string; hue?: number; label?: string } | undefined;
  /** Counts each reading of the scripts, so that what was worked out from names can tell when it is out of date. */
  readonly namesVersion: number;
  /** What the client itself calls an item of a graphic: a number in its own table of words. */
  clientNameOf(graphic: number): string;
  /**
   * Lays out a shopkeeper's shelves afresh: the container of wares the client
   * must be shown, the (empty) shelf of things bought back that it also
   * insists on, and one thing on display for each line, in order. What is on
   * a shelf is for looking at; the real thing is made when it is bought.
   */
  layShelves(
    vendor: Being,
    lines: readonly { graphic: number; hue?: number; amount: number }[],
  ): { wares: Thing; resale: Thing; shown: Thing[] };
  /** Opens the client's shop window on a vendor's shelves, with a price and a name for each thing shown. */
  openShop(
    buyer: Being,
    vendor: Being,
    shelves: { wares: Thing; resale: Thing },
    lines: readonly { thing: Thing; price: number; name: string }[],
  ): void;
  /** Opens the client's window for selling to a vendor, listing what it would take and for how much. */
  offerSale(
    seller: Being,
    vendor: Being,
    offers: readonly { thing: Thing; price: number; name: string }[],
  ): void;
  /** Tells a client its trade with a vendor is over. */
  endTrade(player: Being, vendor: Being): void;
  /** Shows a client the menu for something it clicked: each entry a number in the client's table of words, and whether it can be chosen from here. */
  contextMenu(
    viewer: Being,
    target: Being | Thing,
    entries: readonly { cliloc: number; enabled: boolean }[],
  ): void;
  /**
   * Opens a secure trade between two players with nothing in it yet (Time of
   * Legends' "Trade" on another player), or finds theirs. False if it could
   * not be, and the one who asked is told why.
   */
  openTrade(from: Being, to: Being): boolean;
  /** Makes sure a player's client knows their bank box exists, which it must before it is told of anything inside. */
  showBankBox(owner: Being): Thing;
  /** A player character's bank box by their serial, in the game or not, made if they have none; nothing for no such character. */
  bankBoxOf(serial: number): Thing | undefined;
  /** Opens a player's bank box to them, where they stand: it is within their reach until they take a step. */
  openBank(owner: Being): void;
  /**
   * Asks the rules a shard's systems have laid down whether something may happen: why not, or nothing if it may.
   * Putting and trading are asked about an offer: the thing, and what it would go into (`put`) or whom it is
   * offered to (`trade`; with no thing, whether a trade may be opened with nothing in it yet, as by
   * `openTrade`). Why not is words to `tell` (or to have someone `say`): a rule that answered in
   * the client's own words by number is handed back as "#" and the number (and after a tab what fills its
   * blanks), which `tell` and `say` show as those words; "#" alone is a refusal without a word.
   */
  forbidden(
    what: string,
    by: Being,
    about:
      | Being
      | Thing
      | string
      | Spot
      | { thing: Thing; into: Being | Thing }
      | { thing?: Thing | undefined; to: Being },
  ): string | undefined;
  /** A number as the shard's systems would have it: see SystemTools.adjust. `about` is left out only for harm with nobody behind it. */
  adjusted(what: string, by: Being, about: Being | string | undefined, value: number): number;
  /**
   * Lays out the body of someone who has just died, where they stand, and
   * moves the given things into it. The body is drawn as they were, dressed in
   * whatever of those things they were wearing, with their hair. A player's
   * corpse is saved, with what the law knew of them when they died. Each
   * thing taken that they wore has its kind's `onUnequip` told, as when it
   * is taken off by hand.
   */
  layCorpse(
    victim: Being,
    take: readonly Thing[],
    law: { criminal: boolean; murderer: boolean; fairGame: number[] },
    options?: { keepPlaces?: boolean },
  ): Thing;
  /** What is kept of a player's corpse, if a thing is one: whose it was, when they died (milliseconds since 1970, so that the clock runs on while the server is down), and whether it has gone to bones. */
  corpseOf(thing: Thing):
    | {
        owner: number;
        name: string;
        died: number;
        bones: boolean;
        worn: readonly { serial: number; layer: number }[];
      }
    | undefined;
  /** Whether taking from a player's corpse would be a crime for someone, by the law (an innocent's, whom they did no wrong, not their party's); false for anything that is no player's corpse. */
  lootingIsCrime(looter: Being, corpse: Thing): boolean;
  /** Every player's corpse there is. */
  corpses(): Thing[];
  /**
   * Every thing in the world made as one of these kinds, by the kind's name
   * as it was written on the thing, whether or not that kind is of this era
   * (things of an era a world has moved past keep their kind's name, though
   * nothing answers to it): the search by kind, wherever the things are (on
   * the ground, in a pack or a bank, worn, in a house). It looks through every
   * thing there is, so it is for something done now and then (a reward
   * reclaimed, a world come to the era that replaced a kind), not on a timer.
   */
  madeAs(kinds: readonly string[]): Thing[];
  /**
   * Makes a thing into one of another kind where it is: its kind, look,
   * colour and name are the new kind's (and its making is told to it, as
   * `onCreate`), and it keeps its amount, its place (in a pack, a container,
   * a house's lockdowns) and whatever else is kept on it. False if the kind
   * is none of this era.
   */
  remake(thing: Thing, kind: string): boolean;
  /** Turns a corpse to a heap of bones, of the given graphic. */
  turnToBones(corpse: Thing, graphic: number): void;
  /**
   * What is kept of a character whether or not they are in the game: for the
   * law, which counts murders against the absent too, and what scripts keep
   * of them for good. Nothing if there is no such character. Times here are
   * in milliseconds, as they are saved.
   */
  character(serial: number): CharacterBooks | undefined;
  /**
   * Whether a character's saved record could not be read as the shard started: they are left out of
   * the world, but not deleted. What tidies up after deleted characters leaves theirs alone.
   */
  characterLeftOut(serial: number): boolean;
  /** Tells whoever keeps the peace that someone has done something criminal, or that someone has done another harm. */
  reportCrime(who: Being): void;
  reportHarm(attacker: Being, target: Being): void;
  /** Sends out one of the server's own events, under its own name, as the server would. A system's own events go out with `shard.emit`. */
  announce(type: string, data: Record<string, unknown>): void;
  /** Who someone is, in the form the server's events carry. */
  describe(who: Being): Record<string, unknown>;
  /** Swings a door open or shut. Whether it is now open; nothing if the thing is not a door. */
  swingDoor(door: Thing): boolean | undefined;
  /** Whether a door stands open; nothing if the thing is not a door. */
  doorIsOpen(door: Thing): boolean | undefined;
  /** The house a door or a sign is part of, if it is a house's: its name and its owner's serial. */
  houseOf(fitting: Thing): { serial: number; name: string; owner: number } | undefined;
  /**
   * Does something so many seconds later, whatever has become of whoever
   * asked. It is not called off when the scripts are read again, and so is
   * for what must be finished whatever comes: someone held fast let go, a
   * wall taken away. What it does is still the old reading's: it must not
   * set itself going again (a round that calls `later` for the next would
   * then run twice over, the new reading's beside it). What a system does
   * over and over it does with its own `every`, which is called off.
   * Nothing waits over a restart of the shard.
   */
  later(seconds: number, then: () => void): void;
  /**
   * What the settings of a script are now, by what kind of script it is and
   * its name: `settingsOf('spell', 'Fireball').damage`. For a spell, a skill,
   * a creature or an item, which say what settings they offer in a
   * `settings` of their own; a system is handed its own by `settings()`.
   * Empty for a script that offers none.
   */
  settingsOf(
    made: 'system' | 'spell' | 'skill' | 'creature' | 'item',
    name: string,
  ): Readonly<Record<string, number | boolean | string>>;
  /** What a system offers under a name, if any does: for a spell, a skill or an item, which are not handed a system's tools. Ask each time it is wanted. */
  service<Api extends object>(name: string): Api | undefined;
  /**
   * Runs something another script wrote, so that its going wrong is reported
   * as its own (`where` says whose: "spell fireball") and stops nothing
   * else. What it returned, or nothing if it threw.
   */
  attempt<T>(where: string, call: () => T): T | undefined;

  // ---- the fight: what the server's own parts must be told, and the client shown ----
  /** The parts of the body a blow may land on, each by the chance that it does: neck, hands, arms, head, legs, chest. */
  readonly hitLocations: readonly number[];
  /** Something seen to fly from one to another, or to a spot, without bursting: an arrow, a bolt, a thrown potion. */
  shoot(from: Being, to: Being | Spot, graphic: number): void;
  /** Leaves one of something on the ground at a spot, on a pile of the same if one lies there. */
  leaveOnGround(graphic: number, at: Spot): void;
  /** Asks a creature's own script whether it swings this time. False if it did something else in place of the blow. */
  creatureSwings(attacker: Being, target: Being): boolean;
  /** What a blow that has landed comes to once the attacker's kind, what it holds and the kind of the one struck have had their say. */
  blowLanded(attacker: Being, target: Being, weapon: Thing | undefined, damage: number): number;
  /**
   * Rolls a creature's kind's loot into a container, as its body is filled
   * when it dies: what a thief finds in a monster's pack (Mondain's Legacy's
   * stealing from monsters).
   */
  lootInto(creature: Being, into: Thing): void;
  /**
   * Lays out the body of a creature that has just died, where it lies, with
   * what is to be found on it, and names it "the remains of" whoever it was.
   * Each thing is put at a place in the body's window. The body is saved with
   * what is in it, and goes after `lastsSeconds` (seven minutes when not given)
   * on the game's clock, over a restart too.
   */
  layCarcass(
    victim: Being,
    loot: readonly { graphic: number; amount: number; x: number; y: number }[],
    lastsSeconds?: number,
  ): Thing;
  /** Gives a creature's body laid out by `layCarcass` a new time to go: so many seconds from now (a champion's spawn's bodies go in one minute). Nothing for any other thing. */
  setCarcassDecay(corpse: Thing, seconds: number): void;
  /** Tells everything that listens that someone was hurt and lives; that someone has died and their body is laid out; that a ward on someone was used up. */
  tellHurt(who: Being, amount: number, by: Being | undefined): void;
  tellDied(victim: Being, by: Being | undefined, corpse: Thing | undefined): void;
  tellWardSpent(who: Being): void;
  /** Shows a spellbook's pages to its owner in the client's own spellbook window. */
  openSpellbook(by: Being, book: Thing): void;
  /** Writes the spell on a scroll into a spellbook: "added", "present" if it was already there, or "not a scroll". */
  inscribe(book: Thing, scroll: Thing): 'added' | 'present' | 'not a scroll';
  /** Casts the spell written on a scroll, which uses the scroll up. */
  readScroll(by: Being, scroll: Thing): void;
  /** Takes someone through a moongate, after a moment, if they are still beside it. */
  enterGate(who: Being, gate: Thing): void;
  /** Where a marked rune leads, by name; nothing for one not yet marked. */
  markOf(rune: Thing): string | undefined;
  /** Has a healer offer life to any ghost standing near. */
  offerLife(healer: Being): void;
  // ---- for those who run the shard ----
  /** What a map is called. */
  mapName(map: number): string;
  /** How big a map is, in tiles. */
  mapSize(map: number): { width: number; height: number };
  /** The cities a new character may start in now, in the world's era (Haven before Mondain's Legacy, New Haven from it), which are also places staff go to by name. */
  cities(): { name: string; map: number; x: number; y: number; z: number }[];
  /**
   * The named places staff can go to on the maps the world has open, of its era: dungeons and
   * their levels, towns and their shops, shrines, moongates, landmarks, islands. `path` is the
   * groups each is listed under ("Dungeons", "Despise"); `z` is there where the height is known.
   */
  places(): readonly {
    name: string;
    path: readonly string[];
    map: number;
    x: number;
    y: number;
    z?: number;
  }[];
  /**
   * The world's maps: each by its number and name, its size, whether it has
   * Trammel's rules (no harming other players, free movement), and whether it
   * is open in the world's era.
   */
  maps(): readonly {
    id: number;
    name: string;
    width: number;
    height: number;
    trammelRules: boolean;
    open: boolean;
  }[];
  /**
   * Puts someone exactly where they are told to be: at the height given, or
   * on the surface there. Unlike `moveTo` it does not ask whether anyone
   * could stand there. To another map if the spot says one: only a map this
   * world has whose era has come. False if it is off the map, or not to be had.
   */
  teleport(who: Being, to: Spot): boolean;
  /**
   * Makes a copy of a thing, as staff's [dupe does: its graphic, colour, amount
   * and what it knows, but nothing it holds; in a container (a pack) or on
   * the ground. Undefined if it could not be made there.
   */
  duplicate(thing: Thing, to: Thing | Spot): Thing | undefined;
  /**
   * Bans an account, or lifts the ban; a banned account's player is put out of the game. False if there is no such
   * account. On a shard that shares its accounts through a login service the ban is made there, for every shard: it
   * fails if the service cannot be reached.
   */
  banAccount(
    account: string,
    banned: boolean,
    how?: {
      /** Who bans it or lifts the ban, as the account's history says. */
      by?: string;
      /** Why: told to the player, kept with the ban and in the account's history. */
      reason?: string;
      /** Until when the ban lasts, in milliseconds since 1970; none is for good. */
      until?: number;
    },
  ): Promise<boolean>;
  /**
   * What staff have done to an account and its characters on this shard, oldest first: jailings,
   * squelches, warnings, bans, notes and the rest. Undefined for no such account.
   */
  accountHistory(account: string): readonly ModerationStepDone[] | undefined;
  /** Writes a note on an account, as staff's comments are, by someone. False for no such account or no words. */
  noteAccount(account: string, by: string, text: string): Promise<boolean>;
  /**
   * Puts an address (or a block, or a pattern) in the firewall, by someone's say-so. Why not, or undefined when it was
   * put there. On a shard with a login service the firewall is the service's, as `banAccount`.
   */
  firewall(entry: string, by: string, note?: string): Promise<string | undefined>;
  /** Saves the world and stops the server, where it was started in a way that lets it. False if it was not. */
  shutdown(): boolean;
  /** The kinds of creature there are, by the names they are spawned by. */
  creatureKinds(): string[];
  /** Makes a creature of a kind exactly where someone stands, to keep within so many tiles of there (six, if not said). With `passing`, it is not saved: gone at a restart with all it wears and carries (what is called up for an event, a fight or a spell). */
  spawnAt(
    kind: string,
    where: Being,
    range?: number,
    options?: {
      passing?: boolean;
      resists?: Partial<Record<ResistKind, number>>;
      /** Placed by staff by hand ([add, [spawn): no home to keep to, it wanders where it will. */
      roams?: boolean;
    },
  ): Creature | undefined;
  /** Takes a creature out of the world: no corpse, no loot. Does nothing to a player. */
  remove(creature: Being): void;
  /** Brings a ghost back to life. False if they were not dead. */
  resurrect(who: Being): boolean;
  /** The server's short names for common items ("dagger", "gold"), with the graphic of each. */
  shortItemNames(): Readonly<Record<string, number>>;
  /** The client's skills in the client's order, and the server's short names for some of them, each with its number. */
  skillNames(): readonly string[];
  /** How someone is named, by what the systems add (`nameAs`): words before and after their name, and lines above it. */
  nameParts(who: Being, viewer?: Being): Required<NameParts>;
  shortSkillNames(): Readonly<Record<string, number>>;
  /**
   * What has lain on the ground for at least so many seconds and is nobody's
   * to keep: not scenery, not the fittings of a building, not a corpse (which
   * goes by its own clock), and not what the server made only for a moment.
   */
  lyingAbout(seconds: number): Thing[];
  /** Whether something lies inside a house. */
  inHouse(thing: Thing): boolean;
  /** Asks a thing's own script whether it may decay now (its onDecay). True if it has nothing to say. */
  mayDecay(thing: Thing): boolean;
  /** Counts a thing as put down this moment, so that its time on the ground starts again. */
  putDownAfresh(thing: Thing): void;
  /**
   * Everything lying on the ground within so many tiles of someone; or only what is of some kinds,
   * or has some looks, which costs much less for a question asked at every step.
   */
  thingsNear(
    who: Being,
    range: number,
    only?: { kinds?: ReadonlySet<string>; graphics?: ReadonlySet<number> },
  ): Thing[];
  /** Everything lying on the ground between two corners of a map, both corners included. */
  thingsWithin(map: number, x1: number, y1: number, x2: number, y2: number): Thing[];
  /** Every thing in the world: on the ground, worn, carried and inside containers. For staff tools that act on the whole world, so costly on a full shard. */
  everyThing(): Thing[];
  /** Puts an item, by its graphic, exactly where someone stands, as scenery: players cannot take it and it never decays. */
  placeScenery(graphic: number, where: Being): Thing | undefined;
  /** The names of the kinds of item that scripts describe. */
  itemKindNames(): string[];
  /**
   * Every kind of item there is by name, for a staff list to make them from:
   * the kinds scripts describe (`plain` false), each with its graphic and the
   * colour it is made in, and the names of the catalogue of plain items
   * (`plain` true), each the plain item of its graphic.
   */
  itemKinds(): { key: string; name: string; graphic: number; hue?: number; plain: boolean }[];
  /**
   * What the client's data says of the item of a graphic, for staff lists of
   * every graphic: its name ('' where it names none), whether it is a weapon or
   * armour the server knows, the layer it is worn on (0 for none), and whether
   * it is a container or piles up.
   */
  graphicInfo(graphic: number): {
    name: string;
    weapon: boolean;
    armour: boolean;
    layer: number;
    container: boolean;
    stackable: boolean;
  };
  /** How many graphics the client's data has: they run from 1 to one less than this. 0 where the server has no client data. */
  graphicCount(): number;
  /** What a kind of creature is, for staff lists to make one from: nothing for no such kind. */
  creatureInfo(kind: string): CreatureInfo | undefined;
  /** Whether items of a graphic pile up as one item with an amount. */
  stacks(graphic: number): boolean;
  /** The spawners on a map, or on every map if none is said: each keeps so many alive around a spot (of its one kind, or as its `spec` says), and is saved. */
  spawners(map?: number): {
    id: number;
    kind: string;
    count: number;
    map: number;
    x: number;
    y: number;
    z: number;
    range: number;
    respawnSeconds: number;
    spec?: SpawnerSpec;
  }[];
  /** One spawner by its number, as `spawners` lists them, without listing them all. */
  spawner(id: number): ReturnType<Engine['spawners']>[number] | undefined;
  /** Makes a creature of a kind at a spot, to keep within so many tiles of it, for a spawner if one is said. Nothing if there is no such kind. With `passing`, it is not saved: gone at a restart with all it wears and carries (what is called up for an event, a fight or a spell). With `resists`, its resistances are those given rather than rolled within its kind's range (a pet made again keeps its own). */
  makeCreature(
    kind: string,
    at: Spot,
    range: number,
    spawner?: number,
    options?: {
      passing?: boolean;
      resists?: Partial<Record<ResistKind, number>>;
      /** Placed by staff by hand: no home to keep to, it wanders where it will. */
      roams?: boolean;
    },
  ): Creature | undefined;
  /** Every creature in the world. */
  creatures(): Creature[];
  /**
   * The creatures of the kinds `matches` says yes to. It is asked once of each kind there is in
   * the world, not of each creature, so it costs little however many creatures there are: the way
   * for something that runs on a timer to find its own among tens of thousands.
   */
  creaturesOfKind(matches: (kind: string) => boolean): Creature[];
  /**
   * Every creature with something kept under this name in its `data`: those a script has marked as
   * its own. They are listed as they are marked, so asking often costs little, however many
   * creatures there are.
   */
  creaturesWith(key: string): Creature[];
  /** The trades the server knows, by name ("Blacksmithy"): each with its skill by name, the chance of success with just enough skill, and what it makes. */
  crafts(): Readonly<Record<string, Trade>>;
  /**
   * The town, dungeon or place with no housing (Tokuno's dojos) a spot is in,
   * from the content folder's regions, if it is in one the world's era has:
   * its name, its kind, whether it is guarded, and its sort where its kind
   * does not say it all ('mondain' for Mondain's Legacy's dungeons). No house
   * is built in any of them. Never an area: see `areasAt`.
   */
  placeAt(spot: Spot):
    | {
        name: string;
        kind: 'town' | 'dungeon' | 'no housing';
        guarded: boolean;
        type?: string;
      }
    | undefined;
  /**
   * The areas a spot is in, from the content folder's regions, that the
   * world's era has: the parts of a dungeon or of the land with something of
   * their own (Prism of Light's crystal field and icy river, the Palace of
   * Paroxysmus's acid river, the Huntsman's Forest), each with its sort
   * ('crystal field'), the dungeon it lies within, and the heights it
   * reaches, which the spot's height is held to where it gives one. None
   * does anything of itself: that is for a script.
   */
  areasAt(spot: Spot): readonly {
    name: string;
    type?: string;
    parent?: string;
    z?: { readonly min?: number; readonly max?: number };
  }[];
  /** Whether a spot is within the town, dungeon or area of a name that the world's era has, from the content folder's regions, on the spot's map: where an escort is bound for. False for a name no region has. */
  inPlace(name: string, spot: Spot): boolean;
  /** The world's spawn points from the content folder (its spawn files): each spot, what it keeps alive and how many, how long it waits in seconds, and the expansion it came with. */
  spawnPoints(): readonly {
    id: string;
    name: string;
    map: number;
    x: number;
    y: number;
    z: number;
    range: number;
    max: number;
    minDelay: number;
    maxDelay: number;
    entries: readonly {
      kind: string;
      max: number;
      hue?: number;
      name?: string;
      z?: number;
      subgroup?: number;
      killsNeeded?: number;
      resetMinutes?: number;
      resetTo?: number;
      restrictKills?: boolean;
      /** What the point names after its kind, for its making: an Eodon tribesman's tribe. */
      args?: readonly string[];
    }[];
    since?: EraKey;
    /** The expansion that took it away, where one did (the Haven of before's, until Mondain's Legacy). */
    until?: EraKey;
    /** Where it places, where that is not the square of its range: a shopkeeper's is the point's own tile. */
    area?: { x1: number; y1: number; x2: number; y2: number };
    /** Its creatures keep to where each appeared, not to the point. */
    homeRelative?: boolean;
    group?: boolean;
    proximity?: number;
    sequential?: number;
  }[];
  /**
   * The world's teleporters from the content folder, of every era: each
   * spot, where stepping on it leads, the expansion it came with where that
   * is later than its map's (`engine.era.atLeast(since)` says whether it is
   * open now) and the one that took it away where one did (`until`), and
   * the dungeon whose entrance it is where going in asks something of
   * whoever steps on it.
   */
  teleporters(): readonly {
    from: Required<Spot>;
    to: Required<Spot>;
    since?: EraKey;
    until?: EraKey;
    requires?: string;
  }[];
  /**
   * The world's decoration from the content folder (its decoration
   * files): each list of things of a kind (by its class name there), with its
   * graphic, settings, maps, expansion and places; the words of the books
   * among them, by class; and what each class is (the chain of classes
   * it comes of, and whether it does something of its own).
   */
  decoration(): Decoration;
  /** Where treasure lies buried in Britannia, from the content folder: where treasure maps lead. */
  treasureSpots(): readonly { x: number; y: number }[];
  /** What bulk order deeds ask for, from the content folder, by trade ("Blacksmith", "Tailoring"). */
  bulkOrderLists(trade: string):
    | {
        small: Readonly<Record<string, readonly { type: string; graphic: number }[]>>;
        large: Readonly<Record<string, readonly { type: string; graphic: number }[]>>;
      }
    | undefined;
  /** Where something is to be had from the land ("ore", "wood"): the kinds of ground, by number, and the map's fixtures, by graphic. Nothing for what is not gathered. */
  harvest(what: string): { land: readonly number[]; fixtures: readonly number[] } | undefined;
  /**
   * What stands on the tiles within so many of a spot, by graphic: the map's
   * own fixtures (a forge, an anvil, a tree) and what lies there. With a
   * height (the spot's `z`), only what stands within sixteen of it, as the
   * game asks of a craftsman's forge and anvil: not what is on the floor
   * above or below. Without one, at any height.
   */
  fixturesNear(at: Spot, range: number): number[];
  /** What a tile is: the number of its ground, and the graphics of the map's own fixtures on it. Nothing off the map, or where the map's files are not there. */
  groundAt(at: Spot): { land: number; fixtures: number[] } | undefined;
  /**
   * What someone standing at a spot's height stands on, by graphic: the land
   * if its height is that height, and each of the map's fixtures and each
   * thing lying there whose top is that height (a stair counting half its
   * own). What an arcane circle must be under an arcanist's feet.
   */
  surfacesAt(at: Required<Spot>): number[];
  /**
   * The floor under a spot: the height of the highest surface one may stand
   * on (not an impassable one) of the map's fixtures and any house's pieces
   * on its tile, at or below the spot's height; nothing where there is none,
   * or no map files. What a house's interior decorator raises a thing from.
   */
  floorBelow(at: Required<Spot>): number | undefined;
  /** Where one step in a direction (0 is north, and round by the east to 7) from a spot would lead, at the height someone would then stand; nothing if nobody could take it. */
  stepFrom(at: Spot, direction: number): Spot | undefined;
  /** Has a creature's own script do what its kind does of its own accord: its onThink and its abilities. */
  creatureThinks(creature: Being): void;
  /**
   * Places a spawner, saved with the world. A `spec` is checked for its shape
   * and bounds as the panel's are, and kept as checked; one that will not do
   * throws, saying why. A creature or item kind, or a spawn group, that does
   * not exist is not refused: the spawner says it cannot make it. To refuse
   * those too, check the spec first with `checkSpawnerSpec`.
   */
  addSpawner(spawner: {
    kind: string;
    count: number;
    map: number;
    x: number;
    y: number;
    z: number;
    range: number;
    respawnSeconds: number;
    spec?: SpawnerSpec;
  }): { id: number; range: number; respawnSeconds: number };
  /** Changes a spawner where it is, keeping its number (only what is given): a new creature, place or range makes its creatures again. A `spec` is checked as addSpawner's is. The spawner as it now is; nothing if there was none of that number. */
  changeSpawner(
    id: number,
    change: Partial<{
      kind: string;
      count: number;
      map: number;
      x: number;
      y: number;
      z: number;
      range: number;
      respawnSeconds: number;
      spec: SpawnerSpec | undefined;
    }>,
  ): { id: number; kind: string; count: number; range: number; respawnSeconds: number } | undefined;
  /** Removes a spawner and its creatures. False if there was none of that number. */
  removeSpawner(id: number): boolean;
  /** The houses on a map. */
  houses(
    map: number,
  ): { name: string; x: number; y: number; multi: number; owner: string | undefined }[];
  /**
   * What a building of a kind would cover if centred on a spot: each tile of
   * its footprint, how far its pieces reach (which may be further), and how
   * far south of its centre it comes. Nothing if there is no such building.
   * `known` is false when the client's building files are not there at all.
   */
  footprint(
    multi: number,
    centre: Spot,
  ): { tiles: Spot[]; reach: Spot[]; maxY: number } | undefined;
  readonly buildingsKnown: boolean;
  /** The house whose structure covers a spot, if any. */
  houseAt(at: Spot): { serial: number; name: string; owner: number } | undefined;
  /** The height at which someone could stand on a tile; nothing where nobody could. */
  standableZ(at: Spot): number | undefined;
  /** Whether nothing stands between two spots on one map, as a spell or an arrow asks (at the ground's height where a spot has none). */
  lineOfSight(from: Spot, to: Spot): boolean;
  /** Whether a wall stands on a tile, the map's or a house's, within a man's height of the spot's height: what a dart board hangs on. */
  wallAt(at: Spot): boolean;
  /** How many of the map's own statics lie on a tile (a built floor, a rock), not counting things placed there: none where the server has no map files. */
  staticCount(at: Spot): number;
  /** Every one of a map's own statics in an area, `[x0, y0, x1, y1]` (to short of the second corner), each told by its tile, graphic and height: read a block at a time, for looking over a whole stretch of the map. */
  eachStatic(
    map: number,
    area: readonly [number, number, number, number],
    each: (x: number, y: number, graphic: number, z: number) => void,
  ): void;
  /** Whether a body so high (sixteen, a person's, unless said) has room at the spot's height, on something to stand on, by the map alone: anywhere where the server has no map files. */
  canFit(at: Spot, height?: number): boolean;
  /** Raises a house centred on a spot, with its doors and sign, owned by someone (or, by serial, by one not yet in the world: a pirate's galleon, whose captain is put aboard after). Asks no questions: whether one may stand there is the caller's to have asked. `bare` raises the structure alone, without the fittings the client's data marks (a ship, whose script makes its own). */
  raiseHouse(
    owner: Being | number,
    multi: number,
    centre: Spot,
    name: string,
    options?: { bare?: boolean },
  ): { serial: number; name: string } | undefined;
  /** Pulls a house down, with its doors and sign. */
  razeHouse(serial: number): void;
  /**
   * Moves a building (a boat) by so many tiles, turned so many quarters
   * clockwise into another multi, with all on its deck. False if there is no
   * such building. A step of one tile said to be `smooth` (High Seas'
   * sailing: the way it moves and faces, as the client's directions, and the
   * client's speed, 2 slow to 4 fast) glides on the screens of the clients
   * that can show it so (from 7.0.9.0); the rest see it as before.
   */
  moveMulti(
    serial: number,
    by: {
      dx: number;
      dy: number;
      turns?: number;
      multi?: number;
      smooth?: { moving: number; facing: number; speed: number };
    },
  ): boolean;
  /** Gives a building a colour (a painted ship), or its own again with 0, shown at once. Not saved: say it again when the server starts. */
  setMultiHue(serial: number, hue: number): void;
  /** A building's colour, 0 for its own. */
  multiHue(serial: number): number;
  /** Gives a thing another graphic, and shows it so: a house's sign changed for a shop's. */
  setGraphic(thing: Thing, graphic: number): void;
  /** Every house there is, on any map: its serial, owner, multi and where it stands. */
  allHouses(): HouseFacts[];
  /** One house (or ship) by its serial, without listing them all; undefined if there is none. */
  house(serial: number): HouseFacts | undefined;
  /** The houses (and ships) a character owns, by the owner's serial, without listing them all. */
  housesOf(owner: number): HouseFacts[];
  /** Hands a house to another owner, or renames it. */
  setHouse(serial: number, change: { owner?: number; name?: string }): void;
  /** The characters on an account, by serial. */
  charactersOf(account: string): number[];
  /** When an account was made, in milliseconds since 1970; undefined for no such account. */
  accountCreated(account: string): number | undefined;
  /** The shard's name, as the server list shows it: "The Tale of" it, a book of lore says. */
  readonly shardName: string;
  /**
   * The gold in an account's currency account on this shard (Time of
   * Legends' account gold, which all its characters here share), in whole
   * gold; undefined for no such account, or a server that keeps no accounts.
   */
  accountGold(account: string): number | undefined;
  /** Sets it, and saves it. False, and nothing changed, for no such account or anything but a whole number from none up. */
  setAccountGold(account: string, gold: number): boolean;
  /**
   * An account's kind on this shard: "full", or "endless" for Endless
   * Journey's free account (Publish 99), each shard's own as its account
   * gold is. Undefined for no such account, or a server that keeps no
   * accounts. What the kind means is the scripts' to say.
   */
  accountKind(account: string): 'full' | 'endless' | undefined;
  /** Sets it, and saves it. False, and nothing changed, for no such account. */
  setAccountKind(account: string, kind: 'full' | 'endless'): boolean;
  /** When a character of an account was last in the game on this shard, in milliseconds since 1970: in it or leaving it; one never seen, when it was made. */
  accountLastSeen(account: string): number | undefined;
  /** The names of every account on this shard. */
  accountNames(): string[];
  /** The account a player's character is on, by its serial, in the game or not. */
  accountOfCharacter(serial: number): string | undefined;
  /** The doors and sign of a house, as things. */
  fittingsOf(house: number): Thing[];
  /** Makes a thing one of a house's fittings, which go with it when it moves or falls (a door built into its design, a sign), or no longer one (it is not removed). */
  setHouseFitting(house: number, thing: Thing, fitting: boolean): void;
  /**
   * The pieces of a multi in the client's data, by graphic, from its centre,
   * and its bounds: a house's foundation, a flight of stairs. Nothing if
   * there is no such multi (or no client data).
   */
  multiPieces(multi: number):
    | {
        pieces: { graphic: number; x: number; y: number; z: number }[];
        /** Those of the pieces the client's data marks as not of the fixed structure: a house's doors and sign, a ship's tillerman, ropes and hold. */
        fittings: { graphic: number; x: number; y: number; z: number }[];
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
      }
    | undefined;
  /** What the client's data says of an item graphic: how tall it stands, whether it is a roof, a wall, a surface or impassable, and what the client calls it ('' if nothing). */
  tileInfo(graphic: number): {
    height: number;
    roof: boolean;
    wall: boolean;
    surface: boolean;
    impassable: boolean;
    name: string;
  };
  /** What the client's data says of a kind of ground, by its number (`groundAt`'s `land`): what it calls it ("grass", "dirt"; '' if nothing) and whether it is impassable. */
  landInfo(land: number): { name: string; impassable: boolean };
  /**
   * A house's own design, for one built to its owner's (from Age of Shadows
   * on): its revision and every piece of it from its centre. Nothing for a
   * house that stands as its multi is.
   */
  houseDesign(
    house: number,
  ):
    | { revision: number; pieces: readonly { graphic: number; x: number; y: number; z: number }[] }
    | undefined;
  /** Gives a house a design of its own, which is then what is walked on and what clients are shown; nothing takes it back to its multi. */
  setHouseDesign(
    house: number,
    design:
      | {
          revision: number;
          pieces: readonly { graphic: number; x: number; y: number; z: number }[];
        }
      | undefined,
  ): void;
  /**
   * Shows a player a design for a house, whole (0xD8): the one being worked
   * on, to whoever works on it. `asked` is whether it answers their asking.
   */
  showHouseDesign(
    to: Being,
    house: number,
    design: {
      revision: number;
      pieces: readonly { graphic: number; x: number; y: number; z: number }[];
    },
    asked?: boolean,
  ): void;
  /** Tells a player which revision of its design a house is at: their client asks for it if it has another. */
  showHouseRevision(to: Being, house: number, revision: number): void;
  /**
   * Opens the client's own window for choosing the looks of a race (0xBF
   * 0x2A), for a man or a woman as they are; nothing closes it. What they
   * choose is asked of the "heritage" system's `reply(by, { looks? })`.
   */
  showRaceWindow(to: Being, race: 'human' | 'elf' | 'gargoyle' | undefined): void;
  /** Opens (or closes) a player's house design tool for a house. */
  setHouseDesigning(who: Being, house: number, on: boolean): void;
  /** Lets someone walk anywhere within bounds, at one height, through walls (a house's designer), or ends that. */
  setWalkArea(
    who: Being,
    area: { map: number; x1: number; y1: number; x2: number; y2: number; z: number } | undefined,
  ): void;
  /** Takes a thing out of one player's sight (or shows it again): a house's doors and sign, to whoever designs it. */
  hideFrom(viewer: Being, thing: Thing, hidden: boolean): void;
  /** Writes the world to its database now. Resolves with how long that took, in milliseconds. */
  save(): Promise<number>;
  /** How hard the server is working. */
  load(): {
    players: number;
    creatures: number;
    items: number;
    spawners: number;
    tickMs: number;
    worstTickMs: number;
    missedTicks: number;
    saveMs: number;
    worstSaveMs: number;
    rowsSaved: number;
  };

  /** The names of the skills this shard adds to the client's own. */
  ownSkillNames(): string[];
  /** The skills this shard adds to the client's own, as one player has them. */
  ownSkills(of: Being): { name: string; points: number; usable: boolean }[];
  /** Has a player use one of the shard's own skills, on the clock every skill shares. */
  useOwnSkill(by: Being, name: string): void;
  /** The spells that are in no spellbook, which players learn. */
  newSpells(): { key: string; words: string; circle: number; reagents: string[] }[];
}

/**
 * Numbers that are the client's, not the server's: which graphics are doors,
 * scrolls and the like. For scripts that speak for every item of a graphic.
 */
export const client = {
  /** How one being appears to another: the client's numbers for the colour of a name. */
  noto: {
    innocent: 1,
    ally: 2,
    attackable: 3,
    criminal: 4,
    enemy: 5,
    murderer: 6,
    invulnerable: 7,
  },
  /** Where on the body a thing is worn, in the client's numbers. Anything above `lastWorn` is not clothing: a mount, a shop's shelves, the bank. */
  layers: {
    oneHanded: 1,
    twoHanded: 2,
    shoes: 3,
    pants: 4,
    shirt: 5,
    hair: 11,
    facialHair: 16,
    backpack: 21,
    outerTorso: 22,
    lastWorn: 24,
    mount: 25,
    bank: 0x1d,
  },
  corpse: 0x2006,
  bandage: 0x0e21,
  spellbook: 0x0efa,
  rune: 0x1f14,
  moongate: 0x0f6c,
  /** Every graphic a door can have. */
  doors: DOOR_FAMILIES.flatMap((family) =>
    Array.from({ length: doorGraphics(family) }, (_, i) => family.base + i),
  ).filter(isDoor),
  /** The sixty-four scrolls, one for each spell of the book, in the book's order. */
  scrolls: Array.from({ length: 64 }, (_, i) => scrollOf(i + 1)),
  /** The client's own skills by name, in its order ("Alchemy" first): those a shard adds are `engine.ownSkillNames()`. */
  skills: SKILL_NAMES,
};

/** Someone a being attacked, or who attacked them: what the law remembers of a quarrel. */
export interface Quarrel {
  /** When the last blow between the two was struck, by the game's clock in seconds. */
  at: number;
  /** Whether the attack was a crime. */
  criminal: boolean;
  /** Whether the one attacked may report the attacker for murder if they die of it. */
  canReport: boolean;
  /** The other's name, kept in case they have left by the time it is wanted. */
  name: string;
  /** Whether the other is a player and not a creature. */
  player: boolean;
  /** Whether the other is a creature that serves a player: a pet, or something a player summoned. Such a fight is the heat of battle as one with the player is. */
  serves?: boolean;
}

/** What is kept of a character for the law, in or out of the game. */
export interface CharacterBooks {
  readonly name: string;
  criminal: boolean;
  /** Murders that fade slowly, and those that fade soon. */
  kills: number;
  shortMurders: number;
  /** Time spent in the game, in milliseconds, as of when they last left it. */
  readonly playedMs: number;
  /** The time played at which each count next fades by one, in milliseconds; nothing if never set. */
  shortDecayAt: number | undefined;
  longDecayAt: number | undefined;
  /**
   * What scripts have chosen to remember about them for good, as a Being's
   * `saved`, and a way to change it (`undefined` forgets), whether or not
   * they are in the game: for a change that must reach every character at
   * once, as a guild carried into a new era does.
   */
  readonly saved: Readonly<Record<string, unknown>>;
  save(key: string, value: unknown): void;
  /** Their staff rank, as a Being's `staffRank`: in the game as they play now, out of it as their account's role says; 0 for a player. */
  readonly staffRank: number;
  /** Staff of a lower rank who may see them while they are hidden, as a Being's `seenBy`, and setting it. */
  readonly seenBy: readonly number[];
  setSeenBy(serials: readonly number[]): void;
}

/** Anyone alive in the world, or lately dead: a player's character or a creature. */
export interface Being {
  /** The server's own machinery, for what cannot be done through a being or a thing. */
  readonly engine: Engine;
  readonly serial: number;
  readonly name: string;
  readonly isPlayer: boolean;
  /** Staff are not preyed upon and not harmed by what happens around them, unless a script means to. */
  readonly isStaff: boolean;
  /**
   * Whether their access level has a permission: "command:go", "change:world", "power:era.change"
   * and the rest the panel's Access levels page lists. Always false for a player and a creature.
   */
  may(permission: string): boolean;
  /** For a player in the game: the address their connection is from. */
  readonly address: string | undefined;
  /** Gives them a new name for good: a creature its own, a player's character a new one, which is saved with them. */
  setName(name: string): void;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Which of the game's maps they are on; the main one is 0. */
  readonly map: number;
  /** The regions scripts have marked out that they are standing in, by name. */
  readonly regions: readonly string[];
  /** Whether they are standing in a region a script marked out, by its name. */
  in(region: string): boolean;
  readonly hits: number;
  readonly hitsMax: number;
  /** For a creature: sets the most hit points it can have, keeping it as hurt as it was in proportion. Nothing for a player, whose come from strength. */
  setHitsMax(most: number): void;
  readonly mana: number;
  readonly manaMax: number;
  readonly stam: number;
  readonly stamMax: number;
  /** Held fast, by a spell or a field. */
  readonly paralyzed: boolean;

  // ---- a spell in the making (game/magic/magic.ts) ----
  /** Whether they are in the middle of casting: the words said, the time not yet up. Until it is they cannot step. */
  readonly casting: boolean;
  /** The circle of the spell they are casting, if they are. */
  readonly castingCircle: number | undefined;
  /** Whether they have a spell ready and are choosing what to aim it at. */
  readonly aiming: boolean;
  setAiming(on: boolean): void;
  /** Starts the casting time: `then` is run a tenth of a second before it is up, with the casting over. `walking` lets them move meanwhile. */
  beginCasting(seconds: number, circle: number, then: () => void, walking?: boolean): void;
  /** Breaks a casting off. How far through its time it was, from 0 to 1; nothing if they were not casting. */
  breakCasting(): number | undefined;
  /** Ends a spell in the making without ceremony: the casting and the aiming both. */
  stopCasting(): void;
  /** The moment, by the game's clock in seconds, before which they may not begin another spell. */
  readonly spellReadyAt: number;
  setSpellReadyAt(seconds: number): void;
  /** Takes away a cursor they were handed, and has their client put it away. */
  dismissCursor(): void;
  /** Speaks words of power, as the client shows them, and makes a gesture, by the client's number for it. */
  /** Speaks a spell's words, and makes its gesture (none, for a gesture below 0). */
  utter(words: string, gesture: number): void;
  setMana(mana: number): void;
  /** Whether they have something lifted on their cursor. */
  readonly carrying: boolean;
  /** What they have lifted on their cursor, if anything. */
  readonly held: Thing | undefined;
  /** Whether they carry more than their strength allows. */
  readonly overloaded: boolean;
  /** How many stones they carry before they are overloaded, as the systems' `adjust('carry', ...)` has it. */
  readonly carryLimit: number;
  /** Changes each time they hide or are revealed: to tell, later, whether they are still hidden by the same hiding. */
  readonly hidingMark: number;
  /** Has them fight someone. */
  attack(who: Being): void;
  /** Puts something they hold away in their pack: where it is said, or anywhere. */
  stow(thing: Thing, at?: { x: number; y: number }): void;
  /** Puts something on them, from wherever it is, at a layer that is free. False, and nothing moved, if something is already there. */
  putOn(thing: Thing, layer: number): boolean;
  /** The season a player sees: what `setSeason` last set, or else the shard's (the "seasons" system's). */
  readonly season: Season;
  /** Shows a player a season of their own, or the shard's again if none is said. It lasts until they leave the game. */
  setSeason(season: Season | undefined): void;
  /** Tells their client the season, if what the "seasons" system says for them has changed. */
  checkSeason(): void;
  /** Sets how bright the world is to them alone, from 0 (as it is) upward. */
  setLight(level: number): void;
  /** Shows them the weather (packet 0x65): rain (0), a storm (1), snow (2), a storm brewing (3) or none (0xFE); how thick, up to 70; and how warm, in degrees. */
  showWeather(type: number, density: number, temperature: number): void;
  /** Opens a page in their own web browser (packet 0xA5), as a window's "Learn More" does: an http or https address only. False if it was not sent (no client, or an address that will not do). */
  openBrowser(url: string): boolean;
  /** The level of sight in the dark a spell has given them (0 for none): what `setLight` last set. */
  readonly lightLevel: number;
  /** Has their client told how light it is for them now (the world's light and their own), if that has changed since it was last told; with `force`, whether or not. */
  checkLight(force?: boolean): void;
  /** Points the arrow at the edge of a player's screen at someone or somewhere (a tracker's quarry); with nothing, takes it away. */
  pointAt(at?: Being | Spot): void;

  // ---- a fight (game/combat/combat.ts). These change what is so and show it; when and how much is the script's. ----
  /** Sets their hit points, within what they can have, and shows it: to them the number, to onlookers the bar. It is saved with them. */
  setHits(hits: number): void;
  setStam(stam: number): void;
  /** Sets all three without telling anyone: for a body that is about to be shown afresh anyway. */
  setVitalsQuietly(vitals: { hits?: number; stam?: number; mana?: number }): void;
  /** Sets who they are fighting, or nobody, and has their client mark it. */
  setFighting(who: Being | undefined): void;
  /** What they fight with: the weapon in their hands, or their fists; for a creature, what it has by nature. */
  readonly weapon: Weapon;
  /** For a creature: what its kind says of how it fights and what it carries. Nothing for a player. */
  readonly natural:
    | {
        readonly swingSeconds: number;
        readonly gold: readonly [number, number] | undefined;
        readonly aggroRange: number;
        readonly stepSeconds: number;
        /** Seconds a step takes it when it is after someone, where its kind says so; otherwise the creatures script works it out. */
        readonly chaseSeconds: number | undefined;
        readonly taming: number | undefined;
        readonly petSlots: number;
        /** The strongest poison that does nothing to it; the share of health at which it runs; what its body yields; its first sound; its pack; whether it sends back the summoned. */
        readonly poisonImmune: number | undefined;
        readonly flees: number | undefined;
        readonly carves: CreatureScript['carves'];
        /** Its fame and karma, which its killer gains a share of. */
        readonly fame: number;
        readonly karma: number;
        /** How rich a treasure it would guard, and the sort of its hides where not plain. */
        readonly treasureLevel: number | undefined;
        readonly hideKind: 'spined' | 'horned' | 'barbed' | undefined;
        /** Whether its master may ride it, and whether it carries a pack for them. */
        readonly ridable: boolean;
        readonly packAnimal: boolean;
        readonly sound: number | undefined;
        readonly pack: string | undefined;
        readonly dispels: boolean;
        /** What its blows are made of, in percent of each kind of harm, from Age of Shadows on: all physical if not said. */
        readonly damageTypes: Readonly<Partial<Record<ResistKind, number>>> | undefined;
        /** The hit points its kind's script gives it, least and most, before any era's scaling. */
        readonly hits: readonly [number, number];
        /** The ranges its kind's resistances are drawn from, least and most in percent (a kind said as one number, both the same); a kind it has none of is left out. */
        readonly resists: Readonly<Partial<Record<ResistKind, readonly [number, number]>>>;
        /** The strength, dexterity and intelligence its kind's script gives it (strength its most hit points, the others ten, where not said). */
        readonly stats: { readonly str: number; readonly dex: number; readonly int: number };
        /** The names of its abilities ("casts spells", "fire breath"), and the strongest poison its blows carry, if any. */
        readonly abilities: readonly string[];
        readonly poisonLevel: number | undefined;
        /** Whether no bleeding harms it; whether it rummages through corpses; whether it must be beaten into submission before it is first tamed, and whether taming costs it half its stats. */
        readonly bleedImmune: boolean;
        readonly rummages: boolean;
        readonly subdueBeforeTame: boolean;
        /** Whether it runs from a fight as a fighter does, now and then, and not as an animal does (`fleesByChance`). */
        readonly fleesByChance: boolean;
        readonly statLossAfterTame: boolean;
        /** Whether its kind says it attacks young players where they would otherwise be spared (`ignoresYoungProtection`). */
        readonly ignoresYoungProtection: boolean;
        /** What its kind says of its own sounds, its food and whom it goes for, where it says anything (`CreatureScript`). */
        readonly sounds: CreatureScript['sounds'];
        readonly eats: CreatureScript['eats'];
        readonly goesFor: CreatureScript['goesFor'];
        /** Whether it is blue by kind and may be fought freely; whether it goes over water, and over nothing else. */
        readonly initialInnocent: boolean;
        readonly swims: boolean;
        readonly waterOnly: boolean;
        /** Whether its kind's death gives no awards (`noKillAwards`): what is so of this one is `Being.noKillAwards`. */
        readonly noKillAwards: boolean;
      }
    | undefined;
  /** What the shield on their arm is worth; nothing if they hold none. */
  readonly shieldRating: number | undefined;
  /** What the armour on one part of their body is worth, by its place in `engine.hitLocations`. */
  armourAt(part: number): number;
  /** What all their armour comes to, or a creature's hide. */
  readonly armourValue: number;
  /** The piece of armour that protects one part of their body, by its place in `engine.hitLocations`: the best of what they wear there. */
  armourPieceAt(part: number): Thing | undefined;
  /** The shield on their arm, if they hold one. */
  readonly shield: Thing | undefined;
  /** How many seconds their armour adds to the wait for each point of mana. */
  readonly meditationPenalty: number;
  /** Whether anything they wear on their body (a shield aside) gets in the way of meditation at all: from Age of Shadows on, any such armour cancels what Meditation does for mana. */
  readonly meditationHindered: boolean;
  /** The moment, by the game's clock in seconds, at which their last step ends. */
  readonly movingUntil: number;
  /** Whether a client is playing them now: true of a player in the game, never of a creature. A player whose connection has closed may linger in the world a while with this false (the "logout" rule says how long). */
  readonly connected: boolean;
  /** For a creature: whether it was called up by magic. */
  readonly summoned: boolean;
  /** For a creature that is someone's: its master, if they are in the world. */
  readonly master: Being | undefined;
  /** The same by serial, whether or not they are in the world; nothing for one that has no master. */
  readonly masterSerial: number | undefined;
  /** Which way they face: 0 is north, and round by the east to 7. */
  readonly facing: number;
  /** Turns them to face a direction, and shows it. */
  face(direction: number): void;
  /** Has them take one step in a direction, by the rules everything walks by. False, and nothing done, if the way is blocked or they are held fast (paralysed or frozen). */
  step(direction: number, running?: boolean): boolean;
  /** A way round what stands between them and someone, or a tile: the directions to walk, one after another, to stand beside it. Nothing if there is none near enough to find. */
  pathTo(target: Being | { x: number; y: number }): number[] | undefined;
  /** Makes one of the client's movements: a swing, a flinch. */
  animate(action: number, frames?: number): void;
  /** Has their client show them swinging at someone. */
  showSwingAt(target: Being): void;
  /** Shows a number rising from them: to themselves, and to whoever dealt it. */
  showDamage(amount: number, dealtBy?: Being): void;
  /** Shows onlookers their fall, onto their corpse if there is one. They are not shown it themselves. */
  showDeath(corpse?: Thing): void;
  /** Ends a meditative trance, telling them, as being hurt does. */
  disrupt(): void;
  /** Shows one who was hidden, without a word. */
  unhide(): void;
  /** Marks them dead, or alive again. Nothing else: what dying does is a script's. */
  setDead(on: boolean): void;
  /**
   * Gives them another body, by the client's number for it, or their own back if none is said. A
   * player's is not saved: they come back into the world in their own, so what gave it to them gives
   * it again as they enter if it still holds. For a shape taken for a while (a spell's, a curse's),
   * the "disguises" system does all of that: `use('disguises').polymorph(who, body, seconds)`.
   * With `keep`, a player's own body is that one from now on, saved, and what gives them their
   * own back gives them it ([set body does this). Onlookers are not shown it: `redraw()` after.
   */
  setBody(body?: number, options?: { keep?: boolean }): void;
  /**
   * Makes a player one of another race, for good: their body is that race's
   * (a man's or a woman's, alive or a ghost), their skin one of the race's,
   * and hair or a beard the race may not have is taken off. With `looks`
   * (the client's race window's), they take that skin, hair and beard, each
   * only as the race allows. Shown at once to all who see them. False for a
   * creature, whose race goes by its body.
   */
  setRace(
    race: 'human' | 'elf' | 'gargoyle',
    looks?: { hue: number; hair: number; hairHue: number; beard: number; beardHue: number },
  ): boolean;
  /**
   * Makes a player a woman or a man, for good: their body is their race's for
   * one (alive or a ghost), hair or a beard they may then not have is taken
   * off, and armour they may no longer wear goes into their pack. Their skin
   * stays as it is. Shown at once to all who see them. One in another shape
   * for a while keeps it until it ends. False for a creature, whose body says
   * which it is.
   */
  setFemale(female: boolean): boolean;
  /** Puts them in or out of war mode. With `tell` false their client is not told. */
  setWarMode(on: boolean, tell?: boolean): void;
  /** Whether they are in war mode: ready to fight, or, a ghost, showing itself. */
  readonly warMode: boolean;
  /** Has their client show the screen of the dead, and put its weapons away. */
  showDeathScreen(): void;
  /** Describes them afresh to themselves and everyone who can see them, when their body has changed. */
  redraw(): void;
  /** Puts back whatever they have lifted on their cursor. */
  putBack(): void;
  /** Counts their bank box as shut. */
  closeBank(): void;

  // ---- the body's state, as the client is told of it. These change what is so and tell whoever must know; ----
  // ---- the rules about when, how much and for how long are a script's (game/combat/afflictions.ts).      ----
  /** How much has been added to a stat for now ("buff"), taken from it ("curse", a negative number), or added by what they wear ("items"). */
  statMod(stat: Stat, kind: 'buff' | 'curse' | 'items'): number;
  setStatMod(stat: Stat, kind: 'buff' | 'curse' | 'items', offset: number): void;
  /** What is added by what they wear to the most hit points (a player's), stamina or mana; `recomputeStats` puts it on. */
  vitalMod(vital: 'hits' | 'stam' | 'mana'): number;
  setVitalMod(vital: 'hits' | 'stam' | 'mana', offset: number): void;
  /** Whether something they wear lets them see in the dark, as Night Sight does but for as long as it is worn. Setting it lights or darkens their view. */
  readonly nightSightWorn: boolean;
  setNightSightWorn(on: boolean): void;
  /**
   * Takes an action on the one clock a player's actions share (using, lifting, bandaging someone in
   * one go): true when it may go ahead, which makes the next wait half a second; false when it is
   * too soon, and they are told "You must wait to perform another action.". Always true for staff
   * and creatures.
   */
  takeAction(): boolean;
  /**
   * The moment, in seconds by the game's clock (`engine.now()`), before which they may not take another action
   * (`takeAction`): it moves on each time they act, so a script may watch it to see that they have used something
   * (a dig stopped by using an item). 0 for one who has not acted since the server started, staff and creatures.
   */
  readonly actionReadyAt: number;
  /** Works their stats out again from what they were born with and what has been done to them, and tells them. */
  recomputeStats(): void;
  /** Marks them poisoned at a strength, or not poisoned, and turns their health bar green or back for everyone watching. */
  setPoison(level: number | undefined, by?: Being): void;
  /** Holds them fast, or lets them go, and shows it to everyone watching. */
  setParalyzed(on: boolean): void;
  /** Turns their health bar yellow for everyone watching (mortally wounded: nothing heals them), or back. */
  setYellowBar(on: boolean): void;
  /** Lets go of the weapon special move their client shows as chosen, so its icon goes dark. */
  clearSpecialMove(): void;
  /**
   * Lights or darkens the icon their client shows for a Bushido or Ninjitsu
   * ability, by its spell number (401 to 406, 501 to 508), from Samurai
   * Empire on: lit while it is the move they have readied, or a stance they
   * hold (0xBF 0x25, the toggling of a special ability). It changes nothing else.
   */
  showMoveIcon(spell: number, lit: boolean): void;
  /**
   * How fast their client lets them move (0xBF 0x26, the client's speed control),
   * and how fast their steps are paced: "normal"; "mount", on foot as fast
   * as a rider (an animal form's speed); "walk", at a walk only; "walk fast",
   * as fast as a rider but never at a run. It lasts until it is set again or
   * they leave the game: a script that sets it sets it again as they log in.
   */
  setSpeed(mode: 'normal' | 'mount' | 'walk' | 'walk fast'): void;
  /** How fast their client has been told to let them move: see `setSpeed`. */
  readonly speed: 'normal' | 'mount' | 'walk' | 'walk fast';
  /**
   * In the air, as a gargoyle flies from Stygian Abyss on: drawn so to all
   * who see them, their steps paced as a rider's, and able to cross the
   * tiles made to be flown over (the map's "hover over"). Whether they may
   * take off or must come down is the flying system's to say; this only
   * makes it so and shows it. Not saved.
   */
  readonly flying: boolean;
  setFlying(on: boolean): void;
  /** Whether they hang over one of the tiles made to be flown over, where nobody could stand: a flight path. */
  readonly overFlightPath: boolean;
  /** Whether they could come down where they are: room for a person (sixteen high) on something to stand on, at their height. */
  readonly canLand: boolean;
  /** The body their ghost walks as: their race's, a man's or a woman's. */
  readonly ghostBody: number;
  /**
   * Plays one of the client's movements by its kind, as Stygian Abyss's
   * clients take them (0xE2): 'take off' and 'land' a gargoyle's wings, and
   * the others the client works out for the body it draws. Only clients of
   * 7.0.0.0 and later are sent it; to older ones nothing is.
   */
  animateAs(
    type:
      | 'attack'
      | 'parry'
      | 'block'
      | 'die'
      | 'impact'
      | 'fidget'
      | 'eat'
      | 'emote'
      | 'alert'
      | 'take off'
      | 'land'
      | 'spell'
      | 'start combat'
      | 'end combat'
      | 'pillage'
      | 'spawn',
    action?: number,
  ): void;
  /** The wards on them: what Reactive Armor has left to soak, what Magic Reflection has left to turn, Protection's chance, a bonus to armour, seeing in the dark, and the moment (by the game's clock) before which no new ward will take. */
  readonly wards: {
    reactiveArmour: number;
    magicReflect: number;
    protection: number;
    armourBonus: number;
    nightSight: boolean;
    lockedUntil: number;
  };
  /**
   * What they have against each kind of harm, in percent, before any cap.
   * For a creature, its own, found within its kind's range as it was made.
   * For anyone else, what they wear (armour and shields by their graphic, and
   * what a thing has of its own under `resists` in its data) and what is
   * laid on them for a while (`setResistMod`). Only the rules of Age of
   * Shadows and after read these, and the caps are theirs.
   */
  readonly resists: Readonly<Record<ResistKind, number>>;
  /** What is laid on their resistances under a name ("reactive armour"), if anything is. */
  resistMod(source: string): Readonly<Partial<Record<ResistKind, number>>> | undefined;
  /** Lays something on their resistances under a name, until it is taken off with `undefined`. Their status bar is brought up to date. */
  setResistMod(source: string, change: Partial<Record<ResistKind, number>> | undefined): void;
  /** Their strength, dexterity and intelligence as they are without anything raising or lowering them for a while. */
  readonly rawStats: { readonly str: number; readonly dex: number; readonly int: number };
  /** How each stat is locked in their status window: to rise, to fall, or held. */
  readonly statLocks: {
    readonly str: 'up' | 'down' | 'locked';
    readonly dex: 'up' | 'down' | 'locked';
    readonly int: 'up' | 'down' | 'locked';
  };
  /** Locks a player's stat as their status window does, and shows it there. It is saved with them. False for a creature. */
  setStatLock(stat: 'str' | 'dex' | 'int', lock: 'up' | 'down' | 'locked'): boolean;
  /** Sets a stat as they are born with it (what raises or lowers it for a while is on top), and tells them. */
  setRawStat(stat: 'str' | 'dex' | 'int', value: number): void;
  /** The most their three stats may come to together: 225, or more by a scroll. */
  readonly statCap: number;
  setStatCap(cap: number): void;
  /** Raises or lowers a skill for a while, under a name ("protection"), until it is taken off with `undefined`. `skill` reads it; what is learnt is not. */
  setSkillMod(source: string, skill: string, amount: number | undefined): void;
  /** How a skill is locked in their skill window: to rise, to fall, or held (a skill of the shard's own is always to rise). */
  skillLock(name: string): 'up' | 'down' | 'locked';
  /** Locks a player's skill as their skill window does, and shows it there. It is saved with them. False for a creature, or a skill of the shard's own. */
  setSkillLock(name: string, lock: 'up' | 'down' | 'locked'): boolean;
  setWard(
    ward: 'reactiveArmour' | 'magicReflect' | 'protection' | 'armourBonus' | 'lockedUntil',
    value: number,
  ): void;
  setNightSight(on: boolean): void;
  /**
   * Shows a player one of the client's buff or debuff icons by its number
   * (0xDF), in place of the same icon if it is shown: its title and
   * description in the client's words by number (the description is the
   * title's next number unless said), the seconds it counts down (none
   * unless said), and what fills the description's blanks, split by tabs
   * ("10\t5"). Only a client of 5.0.2b or later is sent it, but it is kept
   * either way, and sent again by `showBuffsAgain`. Which icons there are,
   * and from which era, is the scripts' to say. Nothing for a creature.
   */
  showBuff(
    icon: number,
    view: { title: number; secondary?: number; seconds?: number; args?: string },
  ): void;
  /** Takes a buff or debuff icon away. Nothing if it is not shown. */
  hideBuff(icon: number): void;
  /** The buff and debuff icons shown to them, with the seconds each has left (none if it does not count down). */
  readonly buffs: readonly {
    icon: number;
    title: number;
    secondary: number;
    args: string | undefined;
    seconds: number | undefined;
  }[];
  /** Sends their client every icon shown to them again, with the time each has left: as they come back into the game. */
  showBuffsAgain(): void;
  /** The players who can see them, themselves included. */
  watchers(): Being[];
  /** What they are wearing and holding, each with the layer it is on: hair and the backpack among them. */
  worn(): { thing: Thing; layer: number }[];
  /** Their backpack, if they have one. */
  readonly pack: Thing | undefined;
  /** Their bank box, made the first time it is wanted. */
  readonly bankBox: Thing;
  /** Their bank box if they have one yet, without making it: for looking, not putting. */
  readonly bankIfAny: Thing | undefined;
  /**
   * Asks a player to type a line into their own speech bar, as the game's
   * prompts do (a vendor's price, a barkeeper's rumour): `then` is told what
   * they typed, or nothing if they pressed Escape. Tell them what is wanted
   * first. A new prompt takes the place of one not yet answered, which is
   * told nothing was typed. Nothing, at once, for a creature.
   */
  promptThen(then: (text: string | undefined) => void): void;
  prompt(): Promise<string | undefined>;
  /** Opens the client's own hue picker, showing an item of a graphic: `then` is told the colour chosen, one a dye can be (2 to 1001). Nothing is told if they close it. */
  pickHue(graphic: number, then: (hue: number) => void): void;
  /**
   * Opens a book before them in the client's own book window: its title and
   * author, whether they may write in it, and its pages, each a list of up to
   * eight lines. What they write comes to the system that provides "books".
   */
  showBook(
    book: Thing,
    view: {
      title: string;
      author: string;
      writable: boolean;
      pages: readonly (readonly string[])[];
    },
  ): void;
  /** Sends them one page of a book they have open, by its number from 1. */
  showBookPage(book: Thing, page: number, lines: readonly string[]): void;
  /**
   * Opens a bulletin board before them in the client's own board window,
   * under a name: the posts are what is inside the board, which the client
   * then asks about one by one. What they do there comes to the system that
   * provides "bulletin-boards".
   */
  showBoard(board: Thing, name: string): void;
  /**
   * Tells their client of one post on a board: its line in the list (who,
   * what about, when, and the post it answers, by serial, or 0), or with
   * `whole` the post itself, with how its poster looked and its lines.
   */
  showBoardPost(
    board: Thing,
    post: Thing,
    view: {
      thread: number;
      poster: string;
      subject: string;
      time: string;
      look: { body: number; hue: number; worn: readonly { graphic: number; hue: number }[] };
      lines: readonly string[];
    },
    whole: boolean,
  ): void;
  /** Opens a container's window to them, wherever it is: whether they may is the caller's to have asked. */
  lookIn(container: Thing): void;
  /** Has them go by another name for now, or by their own again if none is said. It is not saved. */
  setAlias(name?: string): void;
  /**
   * The colour of their skin, as the client numbers it; and a way to change it for now, or back to
   * their own if none is said. It is not saved, but with `keep` a player's own skin is that colour
   * from now on ([set hue does this). Onlookers are not shown it: `redraw()` after.
   */
  readonly hue: number;
  setHue(hue?: number, options?: { keep?: boolean }): void;
  /** For a shopkeeper: what it sells and buys, as its kind says. */
  readonly shop:
    | {
        sells: readonly {
          item: string | number;
          price: number;
          buys?: number;
          stock?: number;
          hue?: number;
          since?: EraKey;
          until?: EraKey;
          shows?: number;
          map?: number;
          notOn?: number;
          area?: string;
        }[];
        alsoBuys?: Readonly<Record<string, number>>;
        alsoBuysGraphics?: readonly {
          graphic: number;
          price: number;
          since?: EraKey;
          until?: EraKey;
        }[];
      }
    | undefined;
  /** For a creature: whether it is a banker. */
  readonly banker: boolean;
  /** Sends them their own status bar afresh: what they carry, their gold, their armour. Not needed after putting things in their pack or taking them out: the weight and gold they carry are kept up to date for them. */
  refreshStatus(): void;
  /** Puts something on them, made for the purpose, by its graphic. `passing` is for what should never be saved, like a ghost's shroud. */
  dress(graphic: number, layer: number, options?: { hue?: number; passing?: boolean }): Thing;

  // ---- what the law keeps of them (game/law/crime.ts) ----
  /** Those who attacked them, and those they attacked, by serial. The lists themselves: what is put in is kept. */
  readonly quarrels: { aggressors: Map<number, Quarrel>; aggressed: Map<number, Quarrel> };
  /** Marks them a criminal, or no longer one. It is saved with them. */
  setCriminal(on: boolean): void;
  /**
   * Sets how many murders they are counted with. It is saved with them, and one who becomes a
   * murderer by it, or is one no longer, is shown afresh to those near.
   */
  setMurders(short: number, long: number): void;
  /** Time they have spent in the game, in milliseconds, up to this moment. */
  readonly playedMs: number;
  /** When a player's character was made, in milliseconds since 1970: nothing for a creature, or one made before it was kept. */
  readonly createdAt: number | undefined;
  /** For a creature: how its kind appears to everyone, in the client's numbers. Nothing for a player. */
  readonly kindNotoriety: number | undefined;
  /** Sets what one of their stats is before anything raises or lowers it. It is saved with them. */
  setBaseStat(stat: Stat, value: number): void;
  /** Shows them afresh to everyone who can see them, since how they look to each may have changed: where they stand, and what their tooltip says. */
  showAfresh(): void;
  /** Shows them afresh to one who is near enough to see them. */
  showTo(viewer: Being): void;
  /** The name of its kind, for a creature ("orc", "guard"); empty for a player. */
  readonly kind: string;
  /** For a creature: whether it goes for players on sight. */
  readonly hostile: boolean;
  /** Marked a criminal, for a while, for something they did. */
  readonly criminal: boolean;
  /** Known as a murderer: five murders or more to their name. */
  readonly murderer: boolean;
  /** How many murders they are counted with: those that fade soon, and those that fade slowly. */
  readonly murders: { short: number; long: number };
  /** The town they are standing in, and whether its guards keep the peace there; nothing outside any town. */
  readonly town: { name: string; guarded: boolean } | undefined;
  /**
   * Says something aloud, heard by everyone near, in the usual colour of speech or another. Words
   * that are "#" and a number are said in the client's own words by that number (`sayCliloc`). A
   * player who has left the world says nothing; a creature that has been removed is still heard
   * where it last stood, so that it may have its last words.
   */
  say(text: string, hue?: number): void;
  /**
   * Says a line in the client's own words, by its number in the client's files, over their head:
   * everyone near reads it in their own language. `args` fills the line's blanks (tabs between
   * them), `hue` colours it, and `except` is one who is not shown it (who is told otherwise).
   */
  sayCliloc(number: number, options?: { args?: string; hue?: number; except?: Being }): void;
  /** Does something, shown as *text* over their head. */
  emote(text: string): void;
  /**
   * True of a creature whose death is to give nothing to whoever killed it: no fame or karma, no
   * credit toward a title, a virtue, a quest or a spawn. Its kind's (`noKillAwards`), unless it has
   * been said of this one (`Creature.setNoKillAwards`). Never of a player. Whatever awards a kill reads it.
   */
  readonly noKillAwards: boolean;
  readonly dead: boolean;
  /** No longer in the world at all: logged out, or a creature that has been removed. */
  readonly gone: boolean;
  readonly hidden: boolean;
  readonly poisoned: boolean;
  /** How strong the poison in them is, from 0 (lesser) to 4 (lethal); nothing if they are not poisoned. */
  readonly poisonLevel: number | undefined;
  /** Whether something is theirs to handle: in their pack, or near enough on the ground and not behind a wall. */
  canReach(thing: Thing): boolean;
  /** Whether another is someone they could know is there: not hidden from them. */
  notices(other: Being): boolean;
  /** Whether there is a clear line from them to someone, something or somewhere. */
  lineTo(to: Being | Thing | Spot): boolean;
  /** Puts away a cursor they have been handed and not yet used, as if they had cancelled it. */
  cancelPick(): void;
  readonly str: number;
  readonly dex: number;
  readonly int: number;
  /** The client's number for what they look like: 400 and 401 are a man and a woman. */
  readonly body: number;
  /** What sort of body that is, as the client says: a monster, a sea monster, an animal, a person, or something worn. */
  readonly bodyType: 'monster' | 'sea monster' | 'animal' | 'human' | 'equipment';
  readonly female: boolean;
  /** What people they are: a human, an elf (from Mondain's Legacy) or a gargoyle (from Stygian Abyss). A creature goes by its body. */
  readonly race: 'human' | 'elf' | 'gargoyle';
  /** True for one that cannot be attacked or hurt: a creature of a kind that cannot, or a character who is blessed. */
  readonly invulnerable: boolean;
  /**
   * Blessed: a character nothing can harm, who can harm nothing either, named in yellow as the
   * invulnerable are. What staff put on themselves ([blessed). Saved with them. Never a creature's.
   */
  readonly blessed: boolean;
  /**
   * Blesses a character or takes it away, shown at once to all who see them, and told as `staff.blessed` or
   * `staff.unblessed` with who did it (`by`) where given. Does nothing for a creature, or if it is so already.
   */
  setBlessed(on: boolean, by?: string): void;
  /**
   * Does a command as if they had typed it ("[serial 0x4001 freeze"), held to their access level as
   * typed ones are, logged and told to listeners as typed ones are. False when it is no command of
   * theirs (none of that name, or one their rank may not use) or it failed. What a window of staff
   * tools presses.
   */
  runCommand(text: string): boolean;
  /**
   * Whether their hiding keeps `other` from them: never if `other` is not hidden, or is them; always
   * for a player; for staff, not when they are of the same rank or higher, or `other` has let them
   * (`seenBy`). Where they stand does not matter: `canSee` is for that.
   */
  seesHidden(other: Being): boolean;
  /**
   * Staff of a lower rank who may see them while they are hidden, by their characters' serials, and
   * setting that list: saved with them, and told at once to those near. Always empty for a creature.
   */
  readonly seenBy: readonly number[];
  setSeenBy(serials: readonly number[]): void;
  /**
   * 0 for a player; staff higher for each access level up (the shard's levels, in order, Owner at
   * the top), so compare one with another: `by.staffRank > who.staffRank`. What a level may do is
   * `may`.
   */
  readonly staffRank: number;
  /** Who they are fighting, if anyone. */
  readonly fighting: Being | undefined;
  /** How much armour they have on, as the status bar shows it. */
  readonly armour: number;
  /** What they have in their hands, if anything. */
  readonly inHands: readonly Thing[];
  /** Whether they are in the middle of being asked to pick something. */
  readonly busy: boolean;
  /** Whether they are in a meditative trance, which mends mana faster until something breaks it. */
  readonly meditating: boolean;
  /** Puts them in a meditative trance, or brings them out of one. */
  meditate(on?: boolean): void;
  /** Hides them from everyone who has no way of seeing the hidden. */
  hide(): void;
  /** Shows them again, with a line to tell them so if one is given. Does nothing if they were not hidden. */
  reveal(message?: string): void;
  /** Lets one who is hidden take so many steps without being seen; the one after gives them away. */
  sneak(steps: number): void;
  /** How many steps one who is hidden may still take unseen: what `sneak` gave, less those taken. 0 for anyone else. */
  readonly stealthSteps: number;
  /** Whose house they are standing in, if any, and whether a house's wall is beside them. */
  readonly house: { owner: number } | undefined;
  readonly besideHouse: boolean;
  /** Everyone within so many tiles, nearest first, themselves left out, the hidden included. */
  nearby(range: number): Being[];
  /** A line in the client's own words, by its number in the client's files: shown over someone or something, or as a line from the server if nothing is said. Only they see it. With `affix`, words of the script's own go after it (or `before` it): "Trammel : " before a moon's phase. */
  tellCliloc(
    number: number,
    over?: Being | Thing,
    options?: { hue?: number; args?: string; affix?: { text: string; before?: boolean } },
  ): void;
  /** Whether this is the same being as another handle. Handles are made afresh each time, so `===` will not do. */
  is(other: Being | undefined): boolean;
  /** Tiles to another being or a spot, counting a diagonal as one. To anyone, or any spot that says its map, on another map it is `Infinity`: nothing there is within any range. */
  distanceTo(to: Being | Spot): number;
  /** Whether there is a clear line to someone and they are not hidden from this one; or, for a thing, from their eyes to its middle (to whoever carries it). */
  canSee(other: Being | Thing): boolean;
  /** A line of text only they see. Does nothing for a creature. Words that are "#" and a number (and after a tab what fills its blanks) are shown in the client's own words by that number, as a rule's refusal may be (`engine.forbidden`); "#" alone shows nothing. */
  tell(text: string): void;
  /** Hurts them. Say who by, if anyone, so that blame, retaliation and the law follow as for any blow. */
  damage(amount: number, by?: Being): void;
  /** Mends them so much. Say who by, if anyone (a bandage's, a spell's healer), and the systems hear of it (`onHeal`). */
  heal(amount: number, by?: Being): void;
  /** Poisons them at a strength from 0 (lesser) to 4 (lethal). False if a poison as strong is already in them. */
  poison(level: number, by?: Being): boolean;
  /** Cures them of poison. Say who by, if anyone. False if there was none to cure. */
  cure(by?: Being): boolean;
  /** Kills them outright. Say who by, if anyone. */
  slay(by?: Being): void;
  /** A bolt of lightning seen to strike them: the sight only, harming nobody by itself. */
  lightning(): void;
  /** Holds them fast for a time. A blow frees them, as it does from the spell. */
  paralyze(seconds: number): void;
  /** Gives them back stamina. */
  refresh(amount: number): void;
  /** Takes mana from them; returns how much there was to take. */
  drainMana(amount: number): number;
  /** Plays one of the client's effects on them. */
  effect(graphic: number, options?: { speed?: number; duration?: number }): void;
  /** Plays one of the client's sounds where they are. */
  sound(id: number): void;
  /** Plays one of the client's sounds to them alone. */
  hear(id: number): void;
  /** Plays one of the client's pieces of music to them alone, by its number (a harpsichord's songs are 88 to 102), or stops it with none. */
  playMusic(song: number | undefined): void;
  /** Leaves an item on the ground where they stand; where they last stood, for one no longer in the world. */
  drop(what: string | number, amount?: number): Thing | undefined;
  /**
   * Puts them somewhere else at once, on the map they are on, on the lowest
   * place to stand there: the spot's map and height are not read
   * (`engine.teleport` takes both). False if nobody could stand there.
   */
  moveTo(spot: Spot): boolean;
  /** Puts an item in their pack: a kind by its name, or a bare graphic number. Undefined if they have no pack or there is no such kind. */
  give(what: string | number, amount?: number): Thing | undefined;
  /**
   * Somewhere for scripts to keep what they know about this being. A
   * creature's lasts as long as the creature; a player's lasts until they
   * leave the game. For what should outlast that, see `saved`.
   */
  readonly data: Record<string, unknown>;
  /** What scripts have chosen to remember about a player's character for good. It is saved with them. Empty for a creature. */
  readonly saved: Readonly<Record<string, unknown>>;
  /** Changes one of those and saves it; `undefined` forgets it. Does nothing for a creature. */
  save(key: string, value: unknown): void;
  /** The gold in their pack. */
  readonly gold: number;
  /** Takes gold from their pack. False, and nothing taken, if they have not that much. */
  pay(amount: number): boolean;
  /**
   * Hands a player a targeting cursor and waits for what they click:
   * someone, something, or a spot. Nothing if they cancel, or for a creature.
   * With `ground: false` the cursor is one for picking people and things,
   * not places.
   */
  pick(prompt?: string, options?: { ground?: boolean }): Promise<Picked | undefined>;
  /**
   * The same, for a script that would sooner be called back than wait: `then`
   * is run the moment they click, in the same step of the game, and not a
   * moment after as with `await`. That matters to a skill, whose roll should
   * be made when the click arrives.
   */
  pickThen(
    then: (picked: Picked | undefined) => void,
    prompt?: string,
    options?: { ground?: boolean; mood?: 'helpful' | 'harmful' },
  ): void;
  /** Asks for a spot with a house's outline on the cursor: its multi, and how far its centre is from the cursor. Nothing if they cancel. */
  pickPlacement(
    multi: number,
    offset: { x: number; y: number; z: number },
    then: (spot: Required<Spot> | undefined) => void,
  ): void;
  /** The account their character is on, for a player. */
  readonly account: string | undefined;
  /**
   * Shows a player a window of a script's own making, its parts placed by the
   * script, and waits for them to press one of its buttons. Nothing if they
   * close it, or for a creature. The window library (scripts/game/_ui) builds
   * these.
   */
  show(window: Canvas): Promise<WindowAnswer | undefined>;
  /**
   * The same, for a script that would sooner be called back than wait: `then`
   * is run the moment they answer, in the same step of the game. Returns a way
   * to take the window away again unanswered, which `then` is told as a close.
   */
  showThen(window: Canvas, then: (answer: WindowAnswer | undefined) => void): () => void;
  /**
   * For a player: closes their client's connection, as if they had quit.
   * Where their character then goes, at once or after lingering a while, is
   * the rule for leaving the game ("logout").
   */
  logOut(): void;
  /**
   * The new spells (those not in the book) they have learnt, by name. Staff
   * know every one. Empty for a creature.
   */
  readonly spells: readonly string[];
  /** Teaches a player one of the new spells, for good. False if they knew it. Then they cast it from "[spells". */
  learn(spell: string): boolean;
  /** Has them forget a new spell. False if they did not know it. */
  forget(spell: string): boolean;
  knows(spell: string): boolean;
  /**
   * Sends a player's client a packet as it stands: the bytes, whole, as the
   * client's protocol has them. For what the server has no word for. A
   * malformed packet will throw the client off, so this is for those who
   * know the protocol.
   */
  send(packet: Uint8Array): void;
  /** Opens someone's paperdoll before a player, as a double-click on them would. A creature its system lets them dress (a player vendor, a mannequin) is dressed on it. */
  showPaperdoll(of: Being): void;
  /**
   * Opens the profile scroll of someone's paperdoll before a player: the
   * title at its head, the profile, and a line at its foot. With `writable`
   * the player may write in it; what they write comes back to the
   * "profiles" system as a request (game/social/profiles.ts).
   */
  showProfile(
    of: Being,
    profile: { header: string; body: string; footer: string; writable: boolean },
  ): void;
  /**
   * Sends a player's chat window a line or an order, by the client's number
   * for it (the chat's commands: 0x3E8 a channel is listed, 0x3E9 one is
   * gone, 0x3EC the window closes, 0x3ED it opens, 0x3EE someone joins the
   * channel, 0x3EF someone leaves it, 0x3F1 you joined, 0x3F4 you left; a
   * smaller number is a line of the client's chat list, 0x25 a message), and
   * the two strings it takes. Say who it is `from` for a message.
   */
  chat(number: number, param1?: string, param2?: string, from?: Being): void;
  /**
   * Held where they stand by staff, or while they wait to be taken
   * somewhere: they cannot step or cast, and no cure
   * frees them. It is not saved: one who leaves the game so held comes back free.
   */
  readonly frozen: boolean;
  /**
   * Holds them, or lets go. Each hold has a name (`by`; the same one if none
   * is said) and they are frozen while any lasts, so that letting go of one
   * does not end another's. Staff's is 'staff', and staff letting go ends all.
   */
  setFrozen(on: boolean, by?: string): void;
  /**
   * Opens a map item before a player: the stretch of the world it shows,
   * from one corner to the other, drawn so many pixels across and down, on a
   * facet, with its pins (in the map's own pixels) and whether they may move
   * them. What they do to its pins comes back as packet 0x56 (`onPacket`).
   */
  showMap(map: Thing, view: MapView): void;
  /**
   * How good they are at a skill, in points from 0 to 100, by the skill's
   * name: one of the client's ("Magery", "Animal Taming") or one a script
   * has added to the shard ("Juggling").
   */
  skill(name: string): number;
  /** The points they have learnt in a skill, without what raises or lowers it for a while (`setSkillMod`: worn items, spells). */
  baseSkill(name: string): number;
  /**
   * Has them try something with a skill: true if it came off, given the
   * chance from 0 to 1. Trying is how skills improve, by the server's usual rule.
   * Hand the chance over as it is worked out: one below nothing is too hard
   * to try (it never comes off, and teaches nothing), and one of 1 or more
   * is no challenge (it always does, and teaches nothing either). A chance
   * held at 0 by the script would be a failure that teaches.
   *
   * `about` is what the skill was used on (a creature looked over, a lock, a
   * corpse), for the anti-macro rule where it is on (before Mondain's Legacy,
   * or as the shard's "anti-macro" system says): no more than three gains
   * running from the same one. A use on nothing in particular (Hiding,
   * Meditation, Lumberjacking a tree of the land) counts by where they stand.
   */
  checkSkill(name: string, chance: number, about?: Being | Thing): boolean;
  /** Sets a skill outright, in points: from 0 to the most they may have of it (100, or what a scroll of power has raised it to; a creature's up to 250). */
  setSkill(name: string, points: number): void;
  /** How far a player may rise in a skill, in points: 100, or more by a power scroll; a creature, or a pet whose training has raised it. */
  skillCap(name: string): number;
  /**
   * Sets how far a player may rise in a skill, in points, as a power scroll
   * raises it: 100 to start with, and anything from 0 (it cannot be learnt)
   * to 6000. A skill already past it stays as it is, and rises no more. It is
   * saved with them. The game's own scrolls go to 120 and its rules are made
   * for no more. For a creature, a pet's raised by training, from 100 to 120,
   * which is not saved (its script gives it again). Checking a skill teaches a
   * player, and a pet; never any other creature, nor what was summoned.
   */
  setSkillCap(name: string, points: number): void;
  /** How many skill points a player may hold in all: 700, unless it has been set otherwise. */
  readonly totalSkillCap: number;
  /**
   * Sets how many skill points a player may hold in all, from 1 to 6000, or
   * lets the game's rules say again (`undefined`: 700 at once, and what a
   * veteran or High Seas gives as they next come in). It is saved with them,
   * and what the game's rules give does not take its place. One with more
   * than that keeps it and gains no more; a skill they have set to fall gives
   * way as they train others, until they are within it. With `usual`, it is
   * itself what the game's rules give, and does nothing for one a script has
   * set. Does nothing for a creature.
   */
  setTotalSkillCap(points: number | undefined, options?: { usual?: boolean }): void;
  /** Makes them wait so many seconds, from now, before they may use another skill: for a skill whose wait depends on how it went. */
  waitBeforeSkill(seconds: number): void;
  /**
   * Whether they may give someone a new name, as the health bar offers it: staff one of lower standing, a master
   * their own creature (not from jail), and anyone a creature's kind lets (`mayRename`). Never themselves.
   */
  mayRename(who: Being): boolean;
  /** The moment, in seconds by the game's clock (`engine.now()`), before which they may not use another skill. */
  readonly skillReadyAt: number;
  /**
   * Has them cast a spell by its name, one of the book's or one a script
   * describes. They need no spellbook for it, but everything else is as for
   * any casting: the words, the wait, the reagents, the mana, the chance of
   * failing. With a scroll, one of it is used in place of reagents; `free`
   * is for a casting that uses no reagents at all, as from a wand. With `at`
   * it is aimed at that already, and nobody is asked to pick: which is how a
   * creature casts, having no cursor to be handed. With `wand` it is cast from
   * a wand in hand, as the game's wands cast: no words, no wait, no mana, and
   * never a fizzle, for one of the wand's `charges`. False if there is no such
   * spell or it could not be begun, in which case they have been told why.
   */
  cast(
    spell: string,
    options?: {
      scroll?: Thing;
      free?: boolean;
      at?: Being | Thing | Spot;
      charged?: Thing;
      wand?: Thing;
    },
  ): boolean;
}

/**
 * A window whose parts the script places itself, each by its x and y from
 * the window's top left corner, in pixels.
 */
export interface Canvas {
  width: number;
  height: number;
  /** The client's art for the frame, by number: 5054 (parchment) if not said; 0 for none. */
  frame?: number;
  parts: readonly CanvasPart[];
  /**
   * Which kind of window it is, by a number of the script's own from 1 to
   * 65535: a player has one window of a kind open at a time, so windows of
   * different kinds stay open together (a quest's conversation beside its
   * picture of what is wanted). One kind for every script's window, if not said.
   */
  kind?: number;
  /** Where on the screen it opens, from the top left corner, in pixels: 120 across and down if not said. */
  at?: readonly [x: number, y: number];
  /** False for a window that may only be closed by its buttons, not with a right-click. */
  closable?: boolean;
}

/** One part of a Canvas; a `page` mark has no place of its own. */
export type CanvasPart = CanvasPlaced | { page: number };

/**
 * Pages: what comes before the first `{ page }` mark is on every page; what
 * comes after one is on that page alone, and the window opens on page 1. A
 * `turn` button turns to a page without closing the window.
 */
export type CanvasPlaced = { x: number; y: number } &
  /**
   * One line of words in a colour of the client's; with `crop`, cut off by
   * the client where it runs past a box of that width and height (the
   * client's cropped label): none of it past the box's edge is drawn. The
   * line is sent whole, however long (its line breaks and runs of spaces as
   * one space each): without `crop` the client draws it as far as it runs.
   */
  (
    | { text: string; hue?: number; crop?: readonly [width: number, height: number] }
    /** Words wrapped into a box, with a scrollbar if `scroll` and they run past it, on a backing if `back` (always, with a scrollbar). */
    | { words: string; width: number; height: number; scroll?: boolean; back?: boolean }
    /** A button, which closes the window; `button` is what the answer calls it. `art` is the client's pictures for it, up and pressed. */
    | {
        button: string;
        art?: readonly [up: number, pressed: number];
        /**
         * The number the client is told it by (1 to 2^31 - 1), where it matters (a window whose buttons players' macros
         * press): if not said, the lowest from 1 that no button of the window says and none has been given. Two buttons
         * that say one number both answer as the later. 0 is the client's number for closing the window: a button that
         * says it closes the window, and is answered as a close.
         */
        id?: number;
        /** Words of the client's own, by number, shown when the pointer rests on it. */
        tooltip?: number;
      }
    /** A box to type in; `entry` is what the answer calls it. What is typed is drawn in `hue`; `limit` is the most letters the client takes. Its `value`, what it holds as it opens, is sent whole. */
    | {
        entry: string;
        width: number;
        /** How tall its box is: 20 if not said. */
        height?: number;
        value?: string;
        hue?: number;
        limit?: number;
      }
    /**
     * A box to tick; `check` is what the answer calls it. `art` is the
     * client's pictures for it, off and on (210, 211 if not said). `id` is
     * the number the client is told it by (its switch), where it matters: if
     * not said, the lowest from 1 that no tick or round button of the window
     * says and none has been given.
     */
    | { check: string; on?: boolean; art?: readonly [off: number, on: number]; id?: number }
    /**
     * A round button: of those of one `group` (0 if not said) only one may be
     * on, and the one that is comes back among the answer's `checked` by its
     * name. `art` is the client's pictures for it, off and on; `id` its
     * number, as a tick's.
     */
    | {
        radio: string;
        group?: number;
        on?: boolean;
        art?: readonly [off: number, on: number];
        id?: number;
      }
    /**
     * Words of the client's own, by their number in its table of words (a
     * cliloc), wrapped into a box: in a colour (a 15-bit one, as the
     * client's windows take it), with a scrollbar if `scroll` and they run past it, on a
     * backing if `back`, and with what fills their blanks if `args` (separated by tabs).
     */
    | {
        cliloc: number;
        width: number;
        height: number;
        color?: number;
        scroll?: boolean;
        back?: boolean;
        args?: string;
      }
    /** The picture of an item, by its graphic; with `properties`, a thing (or a thing's serial) whose tooltip shows as the pointer rests on it (from Age of Shadows on), wherever the thing is. */
    | { item: number; hue?: number; properties?: Thing | number }
    /** One of the client's own pictures for windows, by number. */
    | { picture: number; hue?: number }
    /** One of the client's own pictures for windows, repeated to fill a box. */
    | { tiled: number; width: number; height: number }
    /** A see-through patch over what lies under it, of a size. */
    | { alpha: readonly [width: number, height: number] }
    /** A button that turns to a page of the window without closing it. `art` is its pictures, up and pressed. */
    | { turn: number; art?: readonly [up: number, pressed: number] }
    /** A framed panel, stretched to a size, in one of the client's frame arts (3000, a plain inset, if not said). */
    | { panel: readonly [width: number, height: number]; art?: number }
  );

/** What a player did with a window: the button they pressed, what they typed, and what they ticked. */
export interface WindowAnswer {
  button: string;
  text: Readonly<Record<string, string>>;
  checked: readonly string[];
}

/** What a player clicked on when asked to pick. */
export interface Picked {
  being?: Being;
  thing?: Thing;
  /** Where it is, or the spot of ground that was clicked. */
  spot?: Spot;
}

/** What a kind of creature is, as a staff list shows it (`engine.creatureInfo`). */
export interface CreatureInfo {
  /** Its name as players see it. */
  name: string;
  /** Its first body, and the colour it is made in (0 for its own). */
  body: number;
  hue: number;
  hits: readonly [min: number, max: number];
  /** How the client colours its name: 1 innocent (blue), 3 may be attacked (grey), 6 hostile (red), 7 invulnerable (yellow). */
  notoriety: number;
  /** It attacks those who come near. */
  hostile: boolean;
  /** The least Animal Taming it takes, where it may be tamed. */
  taming?: number;
  ridable: boolean;
  /** It sells, heals, keeps a bank, or cannot be hurt: the townsfolk's trades. */
  vendor: boolean;
  healer: boolean;
  banker: boolean;
  invulnerable: boolean;
  /** The expansion that brought it, where that is known: a world of an earlier era makes none. */
  since?: EraKey;
  /** A script describes it (its own file), rather than the content alone. */
  scripted: boolean;
}

/** A creature the server runs. */
export interface Creature extends Being {
  /** Who it is fighting, if anyone. */
  readonly target: Being | undefined;
  /** Where it was spawned, which it stays near. */
  readonly home: Spot;
  /** How many tiles from home it may wander. */
  readonly range: number;
  /** Placed by staff by hand ([add, [spawn, the Add window, the API), it has no home to keep to: it wanders where it will and follows a fight as far as it goes, as one added in the game does. Given a home (`setHome`), it keeps to it again. */
  readonly roams: boolean;
  /** The spawner that made it, by its number, if one did. */
  readonly spawner: number | undefined;
  /** Gives it a master, or none: whose it is, and nothing more. What a master may ask of it is a script's (game/creatures/pets.ts). One with a master is no longer its spawner's. */
  setMaster(master: Being | number | undefined): void;
  /** Says it was called up by magic, or not: what is summoned is not saved (`passing`). */
  setSummoned(on: boolean): void;
  /** Whether it is not saved: gone at a restart, with all it wears and carries. */
  readonly passing: boolean;
  /** Makes it one that is not saved, or one that is. */
  setPassing(on: boolean): void;
  /**
   * What makes this one stronger than its kind, or nothing: so much more harm
   * to every blow, so many times quicker to step and swing, its fame and
   * karma so many times its kind's. A paragon's (game/creatures/paragons.ts).
   */
  readonly boost:
    | {
        readonly damage?: number;
        readonly speed?: number;
        readonly fame?: number;
        readonly karma?: number;
      }
    | undefined;
  setBoost(
    boost: { damage?: number; speed?: number; fame?: number; karma?: number } | undefined,
  ): void;
  /** Has it fight from afar, so far, with what is seen to fly (or as its kind does, given nothing): one of its kind with a bow in hand where others fight hand to hand. */
  setRanged(ranged: { range: number; effect: number } | undefined): void;
  /** Gives its blows harm of their own, least and most, in place of its kind's (or its kind's again, given nothing): a trained pet's base damage. Not saved. */
  setDamage(damage: readonly [min: number, max: number] | undefined): void;
  /** Gives its blows kinds of harm of their own, in percent, in place of its kind's (or its kind's again, given nothing): a drake of one element. Not saved. */
  setDamageTypes(kinds: Partial<Record<ResistKind, number>> | undefined): void;
  /** What it does beyond swinging: its own, where it has been given them, or else its kind's. */
  readonly abilities: readonly Ability[];
  /**
   * Gives it abilities of its own in place of its kind's (or its kind's again,
   * given nothing): a trained pet's, its kind's that it keeps and what it was
   * taught. They have their say as its kind's would, and are what its
   * `natural.abilities` names. Not saved.
   */
  setAbilities(abilities: readonly Ability[] | undefined): void;
  /** Makes where it stands (or a spot) its home, to wander so many tiles from: one that roamed keeps to it from now on. */
  setHome(at?: Spot, range?: number): void;
  /**
   * Gives it a name of its own: its name alone ("Bertram"), with what it is known as given apart
   * (`setTitle`). Shown whole over its head and in its tooltip; the client's status bar, and its
   * journal's "who said it", have room for thirty letters and show so many.
   */
  rename(name: string): void;
  /** What it is known as, after its name: "the seeker of adventure". Nothing for a player, whose titles are a system's. */
  readonly title: string | undefined;
  /**
   * Gives it a title, or with nothing takes it away: shown after its name where it is clicked and
   * in its tooltip, before what the systems add (`nameAs`), and no part of its name: it speaks as
   * "Bertram", and its status bar says "Bertram". Not saved.
   */
  setTitle(title: string | undefined): void;
  /** Says of this one that its death gives no awards (`noKillAwards`), or that it does; with nothing, as its kind says. A change of form that is laid out as a death. */
  setNoKillAwards(on: boolean | undefined): void;
  attack(who: Being): void;
  stopFighting(): void;
  /** Players within so many tiles that it could go for: alive, not hidden, not staff, in its sight. */
  prey(range: number): Being[];
  /** Makes more creatures beside it, or at a spot. They are not tied to any spawner. With `passing`, it is not saved: gone at a restart with all it wears and carries (what is called up for an event, a fight or a spell). */
  spawn(kind: string, options?: { at?: Spot; count?: number; passing?: boolean }): Creature[];
  /** Something seen to fly from it to someone: an effect only, harming nobody by itself. */
  shoot(at: Being, graphic: number, options?: { speed?: number; explodes?: boolean }): void;
  /**
   * Tells this creature to do something, by a word its script knows: how the
   * server, or one script, asks something of another. True if its script has
   * an onOrder to hear it.
   */
  order(what: string, about?: Being): boolean;
  /** Does something later, if the creature is still in the world then. */
  after(seconds: number, then: () => void): void;
  /**
   * For things done every so often. True if the named thing has not been
   * done for that many seconds, in which case its clock starts again now.
   */
  ready(name: string, seconds: number): boolean;
  /** Takes it out of the world: no corpse, no loot. */
  remove(): void;
}

/** An item. */
export interface Thing {
  /** The server's own machinery, for what cannot be done through a being or a thing. */
  readonly engine: Engine;
  /** Whether it is still in the world: not used up, removed or decayed. */
  readonly exists: boolean;
  /** Which of the game's maps it is on, wherever it is: on the ground or on someone. */
  readonly map: number | undefined;
  /** What is directly inside it, if it holds things. */
  contents(): Thing[];
  /** The scripted kind it was made as, if it was made as one. (`kind` also names the kind that speaks for every item of its graphic.) */
  readonly madeAs: string | undefined;
  /** Whether it is something that holds things. */
  readonly isContainer: boolean;
  /** Whether things like it pile up as one item with an amount. */
  readonly stacks: boolean;
  /** What the client is told it is called: its own name or its kind's if it has one, or the client's number for its words (`label`). */
  readonly clientName: string;
  /** Whether it is inside something, however deep. */
  isWithin(container: Thing): boolean;
  /** Its graphic's own name as the client knows it, as a cliloc number: what a tooltip calls it when nothing else names it. */
  readonly label: number;
  /** The name it has been given, or its kind's where its kind is more than every item of a graphic; nothing for a thing known by its graphic alone. */
  readonly givenName: string | undefined;
  /** The layer it is worn or held on, by what the client says of its graphic (1 one hand, 2 both or a shield, 8 a ring...); nothing for what is not worn, or is a pack. */
  readonly wornOn: number | undefined;
  /** The lines its kind's script adds to its tooltip, if any. */
  readonly ownTooltip: readonly TooltipLine[];
  /**
   * Who may wear it, as its kind says or else its graphic does (the
   * catalogue's `race` and `gargoyles`): the one people it is only for, and
   * whether a gargoyle may put it on. Which era each holds in is the
   * equipping rule's to say.
   */
  readonly wearers: { readonly race: 'elf' | 'gargoyle' | undefined; readonly gargoyles: boolean };
  /** What it is directly inside, if it is inside something. */
  readonly container: Thing | undefined;
  /**
   * For a weapon or a piece of armour: what it is as one. A weapon's damage
   * and the skill it takes, by name, with its speed, the strength it needs,
   * how far it reaches, whether it takes both hands, and its numbers from Age
   * of Shadows on where they differ. A piece of armour's (or a shield's)
   * rating, and what it gives against each kind of harm from Age of Shadows on,
   * its own and what it has been given (`resists` in its data), and how much of
   * its rating gets in the way of meditating by its kind (0 for leather, 0.5
   * for studded, 1 for what hinders in full; Mage Armor aside). Nothing for
   * anything else.
   */
  readonly arms:
    | {
        weapon?: {
          damage: readonly [number, number];
          skill: string;
          ranged: boolean;
          speed: number;
          strength: number | undefined;
          range: number;
          twoHanded: boolean;
          /** An axe, for the hand or for both: what a lumberjack hits harder with, and no blade or point to a poisoner. */
          axe: boolean;
          aos:
            | {
                damage: readonly [number, number];
                speed: number;
                strength?: number;
                abilities?: readonly [primary: string, secondary: string];
                /** From Mondain's Legacy on, where it changed again: damage, the strength it needs, and its swing in seconds. */
                ml?: { damage: readonly [number, number]; seconds: number; strength?: number };
              }
            | undefined;
        };
        armour?: number;
        resists?: Readonly<Record<ResistKind, number>>;
        meditation?: number;
      }
    | undefined;
  /** Sets how many there are in a pile, without telling anyone: for what is on a shop's shelf. */
  setAmount(amount: number): void;
  /** Takes so many off a pile into a pile of their own, where it lies, with all it knows. Nothing, and nothing done, unless that leaves some of each. */
  split(amount: number): Thing | undefined;
  /** The gold in it, however deep. */
  readonly gold: number;
  /** Takes gold from it, from as many piles as it takes. False, and nothing taken, if there is not that much. */
  takeGold(amount: number): boolean;
  /** Whether it has room for so many of something, by the limits on what containers hold. */
  fits(graphic: number, amount: number): boolean;
  /** Whether it has room for a thing as it is, with all that thing holds, by the same limits (its own and those of every container it is in); never for itself or what it is in. With `by`, as `stow` for them would put it: onto a pile it joins, only the weight the pile grows by, and no more things. */
  canHold(thing: Thing, by?: Being): boolean;
  /** Puts something in it: a kind by name, or a graphic. A pile of plain things tops up a pile already there before starting another (never a pile of quest items, nor an exceptional one), unless it is to lie `apart`. What was made (or the pile it went on last); nothing if there is no such thing. */
  add(
    what: string | number,
    amount?: number,
    options?: { apart?: boolean; infused?: string },
  ): Thing | undefined;
  readonly serial: number;
  /** The name of its kind, if it is of a scripted kind. */
  readonly kind: string | undefined;
  readonly graphic: number;
  readonly amount: number;
  /** Whether things of its graphic pile up, as the client's data says: gold, reagents, arrows. */
  readonly stackable: boolean;
  /** What it is called: its kind's name, or its own if it has been given one. */
  readonly name: string;
  /** Who carries or wears it, however deep in their pack, if anyone does. */
  readonly holder: Being | undefined;
  /** Where it lies, if it lies on the ground. */
  readonly spot: Spot | undefined;
  /** Where it lies in the container it is in, if it is in one. */
  readonly inside: { x: number; y: number } | undefined;
  /** Uses up some of a pile; the last one takes the item with it. Returns false if there were not that many. */
  consume(amount?: number): boolean;
  remove(): void;
  /** Gives this one item a name of its own. */
  rename(name: string): void;
  /** Whether it has a name of its own, given it (an artifact's, a renamed thing's), and not only its kind's or its graphic's. */
  readonly named: boolean;
  /** Its colour, as a hue number; 0 for its own. */
  readonly hue: number;
  /** Colours it, and shows it so to whoever sees it. */
  setHue(hue: number): void;
  /** The hue the client is shown it in, in place of its own, while a script wants it so (a quest item's 0x04EA); nothing for its own. */
  readonly shownHue: number | undefined;
  /** Shows it in a hue other than its own, without changing its own; nothing shows it in its own again. */
  setShownHue(hue: number | undefined): void;
  /**
   * Whether it is a quest item, from Mondain's Legacy on: one a quest counts
   * or gave (game/quests/ml-quests.ts). It piles with nothing, and a pile of
   * them is lifted whole or not at all; the rest of what that means is the
   * quest engine's.
   */
  readonly questItem: boolean;
  setQuestItem(on: boolean): void;
  /**
   * What it is infused with, if anything (Endless Journey's Caddellite:
   * 'caddellite'): an infused pile piles only with one infused alike (and
   * `add` with `infused` tops up only such a pile). Its tooltip and what it
   * does are the scripts'.
   */
  readonly infused: string | undefined;
  setInfused(what: string | undefined): void;
  /** Somewhere for scripts to keep what they know about this one item: charges, who made it. It is saved with the item. */
  readonly data: Readonly<Record<string, unknown>>;
  /** Changes one of those and saves it; `undefined` forgets it. */
  set(key: string, value: unknown): void;
  /** Words seen over it, by those near enough: over whoever carries it, if anyone does. In red if no hue is said. */
  say(text: string, hue?: number): void;
  /** The same in the client's own words, by number, with what fills its blanks (separated by tabs): grey if no hue is said. */
  sayCliloc(number: number, args?: string, hue?: number): void;
  /** Whether it is part of the scenery: players cannot pick it up, and it never decays. */
  readonly fixed: boolean;
  /** Makes it part of the scenery (players cannot pick it up and it never decays), or loose again. */
  setFixed(fixed: boolean): void;
  /** Puts it on the ground at a spot: false if it is gone. */
  place(at: Spot): boolean;
  /** Moves it into a container, where it is said in the container's window or anywhere: false if either is gone. */
  putIn(container: Thing, at?: { x: number; y: number }): boolean;
  /**
   * Moves it into a container as `by` dropping it there would: onto the pile it joins of itself
   * (gold onto their gold, alike in all a pile keeps), the pile then holding both and this thing
   * gone; else laid in the container as `putIn` does. False if either is gone. What the container
   * can hold is the script's to ask.
   */
  stow(container: Thing, by: Being): boolean;
  /** Saves it although a creature carries it (or, given false, no longer): a pet's pack, which the pets system puts back on the pet. */
  keep(kept?: boolean): void;
  /** For a container: how much it holds, in stones, where it is more or less than the 400 most hold. */
  setHolds(stones: number): void;
  /**
   * For a container: how many things it holds, counting what is in the
   * containers inside it, from 1 to 1000, or the usual number again if none
   * is said (125; a bank box 150 from High Seas). What is in it already stays.
   * A container inside another is held to the other's number too. Not for the
   * bank box of an account the shard limits (Endless Journey's free ones).
   */
  setHoldsItems(count: number | undefined): void;
  /** What it weighs, in stones, with all it holds. A script may give it a weight of its own with `set('weight', stones)`, in place of what its graphic weighs. */
  readonly weight: number;
  /** Whether it is hidden: lying on the ground, seen by staff alone (a faction's trap). Stepping on it still counts. */
  readonly hidden: boolean;
  setHidden(on: boolean): void;
  /**
   * Who sees it inside its container or on the ground, if not everyone: only
   * the characters it names (and staff), until a moment in real time
   * (milliseconds since 1970) if one is said, as a creature's corpse shares
   * out its loot for a while from Samurai Empire on (corpses.ts), or as a
   * quest's find is seen only by those on the quest. Nothing says everyone does.
   */
  readonly seenBy: readonly number[] | undefined;
  setSeenBy(serials: readonly number[] | undefined, untilMs?: number): void;
  /** Whether a player could pick it up: not scenery, not the fittings of a building, not a body. */
  readonly movable: boolean;
}

/** What a system adds to someone's name: see `nameAs`. */
export interface NameParts {
  before?: string;
  after?: string;
  above?: string;
}

/** What a map item shows: see `Being.showMap`. */
export interface MapView {
  bounds: readonly [x1: number, y1: number, x2: number, y2: number];
  width: number;
  height: number;
  /** The facet's number: 0 Felucca, 1 Trammel, 2 Ilshenar, 3 Malas, 4 Tokuno. */
  facet: number;
  pins?: readonly { x: number; y: number }[];
  editable?: boolean;
}

/** One thing a trade makes. */
export interface Recipe {
  /** What it is called where the client has no name for its graphic. */
  label: string;
  graphic: number;
  /** The other graphics what is made may have: the same thing turned the other way. */
  alsoGraphics?: readonly number[];
  /** What it is listed under: "Bladed", "Shields". */
  group: string;
  /** The client's own words for its name and for its group, by number, where the content has them: what the crafting window shows. */
  nameCliloc?: number;
  groupCliloc?: number;
  /** The skill at which it can first be tried, and at which it never fails, in points. */
  skill: readonly [min: number, max: number];
  /** What it is made of: so many of something, which may have more than one graphic. */
  needs: readonly { label: string; graphics: readonly number[]; amount: number }[];
  /** Other skills it takes, by name, and how much of each. */
  alsoSkills: readonly { skill: string; min: number; max: number }[];
  /** Made as many at a time as there is material for. */
  all: boolean;
  /** Never of exceptional quality. */
  plain: boolean;
  /** The eras it is made in (Samurai Empire's recipes are since 'se'); every era, if neither. */
  since?: EraKey;
  until?: EraKey;
  /** The number of the recipe scroll it must be learnt from before it is made (Mondain's Legacy's), if it must. */
  recipe?: number;
  /** The expansion from which it needs no scroll any more, where it stopped needing one. */
  recipeUntil?: EraKey;
  /** So much less skill than the least it shows is enough to try it, and to learn it from a scroll. */
  minSkillOffset?: number;
  /** Its own chance of success at the least skill, where it is not its trade's (Trade.chanceAtMin): a hollow prism's half. */
  chanceAtMin?: number;
  /** Made only by one who has read the book of basket weaving (Stygian Abyss's baskets). */
  basketWeaving?: boolean;
  /** Made only within two paces of a fire, or of water (a trough, a pond, a pitcher of water and the like). */
  needsHeat?: boolean;
  needsWater?: boolean;
  /** A tinker's container trap: nothing is made, but a trap of this sort is laid on a lockable chest the maker points at. */
  trap?: 'dart' | 'poison' | 'explosion';
}

/** Something a trade alters into a gargoyle's, from Stygian Abyss on: what it is, by its graphics, and what it becomes. */
export interface Alteration {
  /** What is altered, in words, and its graphics. */
  from: string;
  fromGraphics: readonly number[];
  /** What it becomes, in words, and its graphic (and the other ways it may be turned). */
  to: string;
  graphic: number;
  alsoGraphics?: readonly number[];
  /** The expansion it is done from, if later than Stygian Abyss's own. */
  since?: EraKey;
}

/** A trade: the skill it is practised with, and what it makes. */
export interface Trade {
  skill: string;
  /** The chance of making a thing with just enough skill to try, from 0 to 1. */
  chanceAtMin: number;
  recipes: readonly Recipe[];
  /** What it alters into a gargoyle's, if anything (Stygian Abyss's). */
  alters?: readonly Alteration[];
}

/** What someone fights with. */
export interface Weapon {
  /** The skill it is used with, by name. */
  skill: string;
  damage: readonly [number, number];
  /** How quick it is: the higher, the sooner the next blow. Nothing for a creature, which swings at its kind's own pace. */
  speed: number;
  /** The client's number for the movement of a blow with it. */
  action?: number;
  hitSound?: number;
  missSound?: number;
  /** An axe: a lumberjack hits harder with one. */
  axe?: boolean;
  /** For a bow: how far it reaches, what it shoots and what that looks like in flight, by graphic. */
  ranged?: { range: number; ammo: number; effect: number };
  /** The thing itself, where it is one: not fists, nor a creature's teeth. */
  thing?: Thing;
  /** Its numbers from Age of Shadows on, where they differ and are known: damage, speed and the strength it needs. The rules of that era read these. */
  aos?: {
    damage: readonly [number, number];
    speed: number;
    strength?: number;
    abilities?: readonly [primary: string, secondary: string];
    /** From Mondain's Legacy on, where it changed again: its damage, the strength it needs, and its swing in seconds. */
    ml?: { damage: readonly [number, number]; seconds: number; strength?: number };
  };
}

/** One line of what a creature may leave on its body. */
/** Dice as the game writes them: so many of so many sides, and so much more ("5d10+25", "1d25"). */
export type Dice = `${number}d${number}` | `${number}d${number}+${number}`;

export interface Loot {
  /** An item by name (a scripted kind, or a plain item the server knows by that name), or a bare graphic number. Given several, one of them, by chance. Not needed for `magic`. */
  item?: string | number | readonly (string | number)[];
  /**
   * A magic weapon, piece of armour, shield or jewel, made by the era's
   * "magic-items" system: from Age of Shadows on, up to so many properties,
   * each between the least and most of its range, in per cent, the killer's
   * luck helping; before it, a weapon of ruin to vanquishing, accuracy and
   * durability, or armour of defense to invulnerability, each level drawn
   * from the intensity. Where the era has no such system, nothing.
   */
  magic?: {
    readonly properties: number;
    readonly intensity: readonly [min: number, max: number];
    /** How likely each sort of thing is, by weight: weapons for the hand, bows and crossbows, armour (and hats), shields and jewels. If not said, any one thing of the era's loot lists alike, as the game's chests choose. */
    readonly kinds?: {
      readonly weapon: number;
      readonly ranged: number;
      readonly armour: number;
      readonly shield: number;
      readonly jewel: number;
    };
  };
  /**
   * A musical instrument that slays, as the game's loot packs give one: made by the era's
   * "magic-items" system (its `instrument`), of the slayer the creature's body calls for before Age
   * of Shadows and any slayer from it on; nothing if it would slay nothing.
   */
  instrument?: true;
  /** How many: a number, anywhere from one number to another, or the game's dice ("5d10+25"). One if not said. */
  amount?: number | readonly [min: number, max: number] | Dice;
  /** How likely, from 0 to 1. Always, if not said. */
  chance?: number;
  /**
   * Lines given together so many times over, the number drawn once for them all when the body is
   * filled: what `lootPack(pack, [min, max])` makes ("six to sixty high scrolls"). Each line of them
   * is drawn afresh each time. A line with `of` needs no `item`; its own `chance` and eras hold for the lot.
   */
  of?: readonly Loot[];
  /** How many times the lines of `of` are given: a number, or anywhere from one number to another. Once if not said. */
  times?: number | readonly [min: number, max: number];
  /** The eras the line is for, where not every one: the packs differ before Age of Shadows. */
  since?: EraKey;
  until?: EraKey;
}

/**
 * Something a creature can do beyond swinging: breathe fire, call for help.
 * Written once and given to any creature by name; see abilities.ts for the
 * ones that come with the server.
 */
export interface Ability {
  name: string;
  /** The poison its blows carry, by level (1 lesser to 5 lethal), where it carries one. */
  poisonLevel?: number;
  /** Each time the creature thinks while it has someone to fight. */
  think?(self: Creature, target: Being): void;
  /** When one of its blows lands. Return a number to change how hard. */
  hit?(self: Creature, target: Being, damage: number): number | void;
  /** When it is hurt and lives. */
  hurt?(self: Creature, by: Being | undefined, amount: number): void;
  /** When it dies. */
  death?(self: Creature, killer: Being | undefined): void;
}

/** The moments a creature's script may have a say in. Each is optional. */
export interface CreatureHooks {
  /** It has just come into the world: made, not put back after a restart (that is `onRestore`). */
  onSpawn?(self: Creature): void;
  /**
   * It has been put back after a restart, as it was saved: its numbers, what it wore and carried,
   * and what its scripts keep about it (`data`) are as they were, but no timer it had is running.
   * For what `onSpawn` set up that is not saved.
   */
  onRestore?(self: Creature): void;
  /** Each time it thinks, which is a few times a second while a player is near and never when none is. */
  onThink?(self: Creature): void;
  /** A player has come within eight tiles of it, in its sight. Not told of the same player again for half a minute. */
  onNotice?(self: Creature, who: Being): void;
  /** Someone has spoken within earshot. */
  onSpeech?(self: Creature, speaker: Being, text: string): void;
  /** Someone has double-clicked it from close by. */
  onUse?(self: Creature, by: Being): void;
  /** It is about to swing at its target. Return false and it does not, this time. */
  onSwing?(self: Creature, target: Being): boolean | void;
  /** One of its blows has landed. Return a number to change how hard. */
  onHit?(self: Creature, target: Being, damage: number): number | void;
  /** It has been hurt and lives. */
  onHurt?(self: Creature, by: Being | undefined, amount: number): void;
  /** It has died. The corpse is there to put things in. */
  onDeath?(self: Creature, killer: Being | undefined, corpse: Thing | undefined): void;
  /** It has been told to do something, by the server or by another script (see Creature.order). */
  onOrder?(self: Creature, what: string, about: Being | undefined): void;
  /**
   * Whether someone who is not its master may give it a new name from its health bar: true to let them (a perched
   * parrot, by a co-owner of the house it sits in). Staff above them, and its master out of jail, always may.
   */
  mayRename?(self: Creature, by: Being): boolean | void;
}

/** A creature's script: its numbers, where they differ from the data, and its behaviour. */
export interface CreatureScript extends CreatureHooks {
  /** Another kind to take every number from that is not given here. */
  basedOn?: string;
  /** What it is called in the game: "an ancient wyrm". */
  name?: string;
  /** The client's body numbers it may appear as. */
  bodies?: readonly number[];
  hue?: number;
  hits?: readonly [min: number, max: number];
  damage?: readonly [min: number, max: number];
  /** Seconds between its blows. */
  swingSeconds?: number;
  /** Seconds a step takes it when it is not chasing anything. */
  stepSeconds?: number;
  /** Seconds a step takes it when it is after someone, or running from them. If not said, or 0, it goes by its dexterity, or before Age of Shadows by its kind; 0.1 is the least that may be said. One made quicker for a while (a spell, `setBoost`) goes quicker than this. A player on foot walks a step in 0.4 and runs one in 0.2. */
  chaseSeconds?: number;
  wrestling?: number;
  tactics?: number;
  anatomy?: number;
  /** How strong, how nimble and how clever it is. Strength scales its blows; dexterity is its stamina; intelligence is its mana. */
  str?: number;
  dex?: number;
  int?: number;
  /** What it is skilled at beyond fighting, in points, by the skill's name: `{ Magery: 80, 'Resisting Spells': 90 }`. */
  skills?: Readonly<Record<string, number>>;
  armor?: number;
  /** The strongest poison that does nothing to it, from 0 (lesser) to 4 (lethal). */
  poisonImmune?: number;
  /** The share of its health, from 0 to 1, at or below which it runs from a fight, as an animal does. */
  flees?: number;
  /**
   * With `flees`: it runs as a fighter does, not an animal. Once hurt to that share, each time it thinks it runs one time
   * in ten, or more by as many hits as its foe has above its own; once running it keeps on until above half its health
   * (one that casts, until it has some mana again too), and casts nothing meanwhile.
   */
  fleesByChance?: boolean;
  /** True for one no bleeding harms: the undead, elementals, constructs. */
  bleedImmune?: boolean;
  /** True for one that rummages through the corpses about it for something to carry off. */
  rummages?: boolean;
  /**
   * For one that can be tamed: true if it must first be beaten down to a
   * tenth of its health, the first time it is tamed
   * (`subdueBeforeTame`); and whether taming it costs it half its stats and hit
   * points (`statLossAfterTame`), which is so of any that must be subdued
   * unless it is said otherwise.
   */
  subdueBeforeTame?: boolean;
  statLossAfterTame?: boolean;
  /** For one that fights from a distance: how far it reaches, and the graphic of what is seen to fly. */
  ranged?: { range: number; effect: number };
  /**
   * What is to be had from its body with a blade, by how many: meat (ribs, unless `meatKind` says
   * a bird's or a leg of lamb), hides, feathers; a dragon's `scales`, so many of a colour (or of
   * one of several, or of the colour its body has: `byBody`; "all" is so many of each); dragon's
   * blood, from Stygian Abyss on; and fur, with its colour's hue. A dragon's scales are
   * `{ amount: 7, colour: 'red', byBody: { 12: 'yellow' } }`.
   */
  carves?: CreatureDefinition['carves'];
  /** The first of its five sounds, by the client's numbers: idle, roused, attacking, hurt and dying follow one another. */
  sound?: number;
  /**
   * Its sounds one by one, where they do not follow one another from `sound`, or it has only some:
   * each said here is played in place of the one counted from `sound`, and 0 is silence. A crane's
   * are idle 0x4D8, anger 0x4D9, attack 0x4D7, hurt 0x4DA, death 0x4D6. Read as `natural.sounds`.
   * Where a sound differs by era, say it by era (`byEra`): a kind is made for the world's era.
   */
  sounds?: CreatureDefinition['sounds'];
  /**
   * For one that can be tamed: what it will take from its master's hand, of the game's sorts of
   * food ("meat", "fruits and vegetables", "grains and hay", "fish", "eggs", "gold", "metal"). A
   * dog eats meat; a horse fruits and vegetables, and grains and hay. Read as `natural.eats`;
   * one that says nothing takes whatever is offered.
   */
  eats?: CreatureDefinition['eats'];
  /**
   * With `aggroRange`: whom it goes for, where that is not everyone. "evil" goes only for those
   * whose karma is below nothing (a pixie, a unicorn) and is named grey, not red, unless
   * `notoriety` says otherwise; "good" only for those whose karma is above it (the void's
   * creatures). A pet is judged by its master's karma. Either still fights back whoever strikes
   * it. Read as `natural.goesFor`.
   */
  goesFor?: 'evil' | 'good';
  /**
   * With `notoriety: 'innocent'`: true for one that is blue by kind and nobody's, and may be
   * fought freely with no crime in it. A blue kind without it is someone the law protects: a
   * wandering healer, an escort.
   */
  initialInnocent?: boolean;
  /** It goes over water as over ground (a water elemental); and with `waterOnly`, over nothing else (a sea serpent, a dolphin). */
  swims?: boolean;
  waterOnly?: boolean;
  /**
   * True for a kind whose death gives nothing to whoever killed it: no fame or karma and no credit
   * toward anything. What rises from another's body, and what is only a form that will be shed.
   * One of a kind may be said otherwise (`Creature.setNoKillAwards`). Read as `Being.noKillAwards`.
   */
  noKillAwards?: boolean;
  /** The pack it hunts with, by name: when one of a pack is hurt, those near it join in. */
  pack?: string;
  /** True for one that sends back whatever was summoned to fight it. */
  dispels?: boolean;
  /**
   * True for one that attacks young players where they would otherwise be
   * spared, from Mondain's Legacy on: the
   * shadow knight, the abysmal horror, the butcher. Before it, the young are
   * spared by it as by any other (game/social/young.ts).
   */
  ignoresYoungProtection?: boolean;
  /**
   * What it shrugs off of each kind of harm, in percent, from Age of Shadows
   * on: `{ physical: [55, 65], fire: [60, 70] }`. A range gives each one
   * made its own; a number gives them all the same. A kind not said is none.
   */
  resists?: Partial<Record<ResistKind, number | readonly [number, number]>>;
  /** What its blows are made of, in percent of each, from Age of Shadows on: `{ physical: 50, fire: 50 }`. All physical if not said. */
  damageTypes?: Partial<Record<ResistKind, number>>;
  /** How close a player must come before it attacks; 0 for one that only fights back. */
  aggroRange?: number;
  gold?: readonly [min: number, max: number];
  /** The fame and karma it has, which its killer gains a share of: karma below nothing for an evil thing. */
  fame?: number;
  karma?: number;
  /** How rich a treasure it would guard, from 0 to 6: what chest a paragon of its kind carries. */
  treasureLevel?: number;
  /** Its hides, where they are not plain: spined, horned or barbed, from Age of Shadows on. */
  hideKind?: 'spined' | 'horned' | 'barbed';
  /** Its master may ride it: a horse, an ostard, a nightmare. */
  ridable?: boolean;
  /** It carries a pack its master may open and fill: a pack horse, a pack llama. */
  packAnimal?: boolean;
  /** True for one that cannot be attacked or hurt: townspeople. */
  invulnerable?: boolean;
  /**
   * How it is named to everyone, where that is not what its aggression says
   * (red if it goes for people, grey if it only fights back): "innocent"
   * (blue) for one of good standing who may be hurt, such as a wandering
   * healer or an escort; "murderer" (red) for one that is always reckoned a
   * murderer although it fights only when attacked.
   */
  notoriety?: 'innocent' | 'attackable' | 'murderer';
  /** True for one that opens a player's bank box when asked. */
  banker?: boolean;
  /** True for one that is known as a healer, wherever the kinds of creature are listed. What a healer does is in its script. */
  healer?: boolean;
  /** For people: given names, one of which is put before its name ("Alys the crier"). */
  givenNames?: readonly string[];
  /** For people: what it wears, each as the item's graphic, the layer it is worn on, and its hue. */
  wears?: readonly (readonly [graphic: number, layer: number, hue: number])[];
  /** What it may leave on its body, besides its gold. */
  loot?: readonly Loot[];
  /** For a shopkeeper: what it sells, each by name (or by graphic and hue, as the game's shop lists have it) with its price, what it pays for one if it buys them, and how many it stocks. */
  sells?: readonly {
    item: string | number;
    price: number;
    buys?: number;
    stock?: number;
    hue?: number;
    since?: EraKey;
    until?: EraKey;
    shows?: number;
    /** Only on the shelves of a shopkeeper standing on this map: Tokuno's wares (map 4), which only Tokuno's shopkeepers have. */
    map?: number;
    /** Not on the shelves of a shopkeeper standing on this map: a Ter Mur shopkeeper's own wares (map 5), which it sells the gargoyles' in place of. */
    notOn?: number;
    /** Only on the shelves of a shopkeeper standing in a region a script marked out, by its name: High Seas' galleons, sold at the Sea Market and the Tokuno Docks (any of several names, between bars). */
    area?: string;
  }[];
  /** For a shopkeeper: things it buys but does not sell, by name, with what it pays for one. */
  alsoBuys?: Readonly<Record<string, number>>;
  /** For a shopkeeper: things it buys but does not sell, by graphic. */
  alsoBuysGraphics?: readonly { graphic: number; price: number; since?: EraKey; until?: EraKey }[];
  /** For one that can be tamed: the least Animal Taming, in points, that it takes. */
  taming?: number;
  /** How much of a master's hands it takes up, of the five they have. One, if not said. */
  petSlots?: number;
  abilities?: readonly Ability[];
  /**
   * The eras it is for: since the expansion that brought it, until the one
   * that replaced it (not including that one), by key: 't2a', 'uor', 'td',
   * 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'. Neither, and it is for
   * every era. Outside its eras it is not read, unless staff mix it in.
   */
  since?: EraKey;
  until?: EraKey;
  /** Settings it offers those who run the shard: read with `self.engine.settingsOf('creature', name)`. */
  settings?: SettingSpecs;
}

/** A weapon's numbers, as a script gives them. */
export interface WeaponNumbers {
  /** "Swordsmanship", "Mace Fighting", "Fencing", "Archery" or "Wrestling". */
  skill: string;
  damage: readonly [min: number, max: number];
  /** Higher is faster: a katana is 58, a halberd 25. */
  speed: number;
  /** Strength needed to hold it. */
  strength?: number;
  /** The client's animation a person swings it with: 9 a one-handed slash (the default), 10 a thrust, 11 a bash, 12 to 14 the two-handed ones, 18 a bow, 19 a crossbow. */
  action?: number;
  hitSound?: number;
  missSound?: number;
  /** An axe: Lumberjacking adds to its damage. */
  axe?: boolean;
  /** A bow or crossbow: how far it shoots, the graphic that flies, and the arrow or bolt it uses up. */
  ranged?: { range: number; effect: number; ammo: number };
  /** Its numbers from Age of Shadows on, where they changed, and its two special moves then. */
  aos?: {
    damage: readonly [min: number, max: number];
    speed: number;
    strength?: number;
    abilities?: readonly [string, string];
    /** From Mondain's Legacy on, where it changed again: its damage, the strength it needs, and its swing in seconds (2.5 for a katana). */
    ml?: { damage: readonly [number, number]; seconds: number; strength?: number };
    /**
     * From High Seas on, what Publish 81 (April 2013) set it to, where that
     * changed it: its damage and swing in seconds, and the strength it needs
     * and its two moves where those changed. A world of High Seas or later
     * has these in place of the numbers above.
     */
    hs?: {
      damage: readonly [number, number];
      seconds: number;
      strength?: number;
      abilities?: readonly [string, string];
    };
  };
  /** For a plain item (`plain`): the era it is a weapon from, where it is not one before. */
  since?: EraKey;
  /** For a plain item: a weapon only in a thing marked as one, a graphic that is a tool as well (the smithy hammer). */
  onlyMarked?: boolean;
}

/** What armour, a shield or clothing resists from Age of Shadows on, in percent. */
export interface ResistNumbers {
  physical: number;
  fire: number;
  cold: number;
  poison: number;
  energy: number;
}

/** The moments an item's script may have a say in. Each is optional. */
export interface ItemHooks {
  /** It has just been made by this kind's name (not told of one that is merely of its graphic, as what a vendor sells by its look is): a check is blessed, a chessboard set out. */
  onCreate?(thing: Thing): void;
  /** Someone within reach has double-clicked it. */
  onUse?(thing: Thing, by: Being): void;
  /** Someone has put it on or taken it in hand. */
  onEquip?(thing: Thing, by: Being): void;
  /** Someone has taken it off or put it away. */
  onUnequip?(thing: Thing, by: Being): void;
  /** As a weapon, it has landed a blow. Return a number to change how hard. */
  onHit?(thing: Thing, wielder: Being, target: Being, damage: number): number | void;
  /** Lying on the ground, it has been stepped onto. */
  onStep?(thing: Thing, who: Being): void;
  /**
   * Something has been dropped onto it. Return true if it has taken one of
   * what was dropped (which is then used up), false if it will not have it
   * (which then goes back where it was), and nothing to have the drop treated
   * as it would be on any item. One that has put the whole of it somewhere
   * itself (`putIn`) and returns true has it moved, not used up.
   */
  onReceive?(thing: Thing, given: Thing, by: Being): boolean | void;
  /**
   * Someone has looked at it (a single click). Return what it is called (in
   * words, or as the client's own words by number with their blanks filled),
   * or several such labels, shown over it one above the next in their order
   * (a pre-AOS house sign's condition and then its name), or nothing to leave
   * that to its name. A label may be a piece of equipment's name and
   * properties as the game showed them before Age of Shadows (`EquipmentLabel`:
   * a slayer instrument's slayer). `viewer` is who looked, where it is known.
   */
  onLook?(thing: Thing, viewer?: Being): LookLabel | readonly LookLabel[] | void;
  /** Worn as armour or held as a shield, and its wearer has been struck. Return a number to change how hard the blow lands. */
  onStruck?(thing: Thing, wearer: Being, attacker: Being, damage: number): number | void;
  /** Someone has put it down on the ground. */
  onDrop?(thing: Thing, by: Being): void;
  /** Its hour on the ground is up and it is about to go. Return false and it stays another hour. */
  onDecay?(thing: Thing): boolean | void;
  /**
   * From Age of Shadows on: lines of its own for its tooltip, after its name
   * and what every item of its sort says (a spellbook's count of spells, a
   * rune's destination). Asked again whenever the thing changes.
   */
  tooltip?(thing: Thing): readonly TooltipLine[] | void;
}

/** One line of a tooltip: a cliloc number from the client's own text, and what fills its blanks, separated by tabs ("#1044060" is itself a cliloc). */
export interface TooltipLine {
  readonly cliloc: number;
  readonly args?: string;
}

/**
 * A piece of equipment's name and properties, shown over it as it is clicked, as the game showed them before Age
 * of Shadows (the client's equipment info): its name by number (1041000, nothing, where a label in words before it
 * gave the name), "crafted by" its maker, "Unidentified", and each property by number (a slayer's title, 1038021
 * blessed), with charges where it counts any. The client puts them together in brackets.
 */
export interface EquipmentLabel {
  readonly equipment: {
    readonly name: number;
    readonly crafter?: string;
    readonly unidentified?: boolean;
    readonly attributes?: readonly { readonly cliloc: number; readonly charges?: number }[];
  };
}

/** One label shown over a thing as it is clicked: words, the client's words by number, or equipment info. */
export type LookLabel = string | TooltipLine | EquipmentLabel;

/** What describes things for their tooltips, from Age of Shadows on: the game's "tooltips" system, or a shard's in its place. */
export interface Tooltips {
  item(thing: Thing): readonly TooltipLine[];
  being(being: Being): readonly TooltipLine[];
}

/** A kind of item: what it is, and its behaviour. */
export interface ItemScript extends ItemHooks {
  /** What it is called: "longsword of fire". */
  name?: string;
  /** The client's graphic for it. */
  graphic: number;
  hue?: number;
  /**
   * If it is a weapon, its numbers. Without them it fights as the plain item
   * with its graphic does; `false` for a thing that is no weapon though its
   * look is one's (a blowpipe, a quarter staff to look at): held, it is bare
   * hands.
   */
  weapon?: WeaponNumbers | false;
  /** If it is armour or a shield, its rating. */
  armour?: number;
  /** If it is armour or a shield: the strength it asks of whoever would wear it, where it asks any. */
  armourStrength?: number;
  /** What it resists from Age of Shadows on: armour, shields and some clothing. */
  resists?: ResistNumbers;
  /** What armour or a shield is made of: Plate, Chainmail, Ringmail, Studded, Leather, Bone and so on. */
  material?: string;
  /** How much of its rating gets in the way of meditating: 0 for what allows it (leather), 0.5 for studded. Armour that says nothing hinders in full. */
  meditation?: number;
  /** How far off, lying on the ground, it may be used from, where that is more than the two paces of anything: an archery butte is shot at from six. */
  reach?: number;
  /**
   * False for what may be used from within its `reach` with no clear line to it, its script saying
   * who is near enough: Khaldun's lever, which the stone before it hides. Seen, by default.
   */
  needsSight?: boolean;
  /** Other graphics that are this kind too: a door open and shut, each scroll of a set. They matter only with everyOne. */
  alsoGraphics?: readonly number[];
  /**
   * True if every item with this graphic is one of these, however it came to
   * be. That is how something the game has always had, a bandage, gets its
   * behaviour from a script. Without it only items made as this kind are.
   */
  everyOne?: boolean;
  /**
   * With everyOne: the graphic of the plain thing this is in another look,
   * whose data it shares: its armour and what that resists, its material and
   * how far it hinders meditation, and its numbers as a weapon. An arcane
   * pair of gloves is a pair of leather gloves (0x13c6) in the arcane look.
   */
  sameAs?: number;
  /**
   * True if it is only a name for a plain item: made by it, the item is the
   * plain one of its graphic (and hue), with nothing of the kind written on
   * it, so it is whatever every item of that graphic is. Its hooks are never
   * run. A kind of the same name that is not plain is that one instead, in
   * whichever file it is. The game's catalogue of plain items
   * (game/items/catalogue) is these.
   */
  plain?: boolean;
  /**
   * The one people who may wear it, if it is only for one: the elves' own
   * (from Mondain's Legacy), the gargoyles' (from Stygian Abyss). Every item
   * of its graphic is, as for its numbers; a kind described by hand says
   * its own where it differs.
   */
  race?: 'elf' | 'gargoyle';
  /** False for what a gargoyle may not put on (most weapons, armour and clothing made for others); true for one of those a kind lets them. */
  gargoyles?: boolean;
  /** True if the dead may use it too, as a ghost uses a shrine's ankh. Nothing else answers a ghost's double-click. */
  ghosts?: boolean;
  /** True if what is made of this kind is never saved, and so gone at a restart: a campfire. */
  passing?: boolean;
  /**
   * The eras it is for: since the expansion that brought it, until the one
   * that replaced it (not including that one), by key: 't2a', 'uor', 'td',
   * 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'. Neither, and it is for
   * every era. Outside its eras it is not read, unless staff mix it in.
   */
  since?: EraKey;
  until?: EraKey;
  /** Settings it offers those who run the shard: read with `thing.engine.settingsOf('item', name)`. */
  settings?: SettingSpecs;
}

export interface CreatureKind {
  readonly made: 'creature';
  readonly key: string;
  readonly script: CreatureScript;
}

export interface ItemKind {
  readonly made: 'item';
  readonly key: string;
  readonly script: ItemScript;
}

/** Who may do something: anyone, or staff of at least this rank. */
export type Access = 'player' | 'gm' | 'admin';

/** A command a system adds: typed in the game as "[name ...". */
export interface CommandScript {
  /** What it does, in a few words, for the list "[help" shows. */
  help: string;
  /** How it is typed, if it takes anything after its name: "guild invite". The name alone if not said. */
  usage?: string;
  /** Who may use it. Anyone, if not said. */
  access?: Access;
  /** Whoever typed it, and the words after its name. It may take its time: it can wait on a question it asks. */
  run(by: Being, args: string[]): void | Promise<void>;
}

/**
 * A piece of ground: a rectangle as [x, y, width, height], a circle as its
 * centre and radius in tiles, or any outline as the corners of a polygon in
 * order.
 */
export type Shape =
  | readonly [x: number, y: number, width: number, height: number]
  | { circle: readonly [x: number, y: number, radius: number] }
  | { polygon: readonly (readonly [x: number, y: number])[] };

/** What happens at the edges of a region a system marks out. */
export interface RegionScript {
  /** Which of the game's maps it is on; the main one (0) if not said. */
  map?: number;
  /** How high it reaches, as the lowest and highest height that is in it: one floor of a building, a cellar. Every height, if not said. */
  heights?: readonly [lowest: number, highest: number];
  /**
   * A player has come into it. Told also, with `already` true, of every player standing in it as
   * the system starts: the scripts have been read again, and what the system kept in memory of who
   * is in it is gone with the old reading, so it is told afresh. What is given on entering and
   * taken on leaving is not given twice for that: give it where `already` is not true.
   */
  onEnter?(who: Being, already?: boolean): void;
  /**
   * A player has gone out of it: by a step, by magic, or by leaving the world while in it, when
   * `gone` is true (they are no longer in the world, so nothing can be shown them or done to them;
   * who they were is known). One whose connection has closed and who lingers is still in it until
   * they are taken from the world. Not told when the scripts are read again.
   */
  onLeave?(who: Being, gone?: boolean): void;
}

/**
 * What a rule says of something about to happen: words to forbid it (said to
 * whoever tried), true to forbid it with the server's own words, and nothing
 * to let it be. Or it forbids in the client's own words, by their number in
 * the client's files, so that each player reads them in their own language
 * (`{ cliloc: 1010631 }`, with `args` for a line that has blanks, tabs
 * between them); or without a word (`{ quiet: true }`), where the rule has
 * told them itself.
 */
/** A step of moderation on an account's history: what, by whom, when (an ISO time), why, and to which character. */
export interface ModerationStepDone {
  what: string;
  by: string;
  at: string;
  reason?: string;
  character?: { serial: number; name: string };
  until?: string;
  entry?: string;
}

export type Verdict = string | boolean | void | { cliloc: number; args?: string } | { quiet: true };

/** What a system may forbid, and what each rule is told. */
export interface Rules {
  /** Someone would harm someone: a blow, a spell, anything that hurts with a name to it. */
  harm(by: Being, target: Being): Verdict;
  /** Someone would help someone: heal, cure, bless, bandage, raise. */
  help(by: Being, target: Being): Verdict;
  /** Someone would begin a spell, by its name. */
  cast(caster: Being, spell: string): Verdict;
  /** Someone would use (double-click) an item within their reach. */
  use(by: Being, thing: Thing): Verdict;
  /** Someone would pick an item up. */
  lift(by: Being, thing: Thing): Verdict;
  /** Someone would put an item down on the ground. */
  drop(by: Being, thing: Thing): Verdict;
  /**
   * A player would step onto a tile. Staff are not held to this one. Barred
   * in the client's own words by number (`{ cliloc: 1063163 }`) or without
   * a word (`{ quiet: true }`), as a quest's region or a barrier bars it; a
   * line with blanks to fill is not for this rule.
   */
  step(who: Being, to: Spot): Verdict;
  /**
   * A creature would take a step of its own (`step`): a pet following its
   * master, something summoned, one wandering or giving chase. Not asked of
   * what puts it somewhere at once. A pet kept out of a quest's gate.
   */
  creatureStep(who: Being, to: Spot): Verdict;
  /** A player would say something aloud. */
  speak(speaker: Being, text: string): Verdict;
  /** A player would use a skill from their list, by its name. */
  skill(by: Being, skill: string): Verdict;
  /** Someone would put an item on, or take it in hand. */
  equip(by: Being, thing: Thing): Verdict;
  /**
   * Someone would offer something to another player in a secure trade, or open
   * one with nothing in it yet (Time of Legends' "Trade" on another player):
   * there is no `thing` then, and each is asked about as it is put in.
   */
  trade(by: Being, offer: { to: Being; thing?: Thing | undefined }): Verdict;
  /** Someone would put something they hold into a container, onto a pile, or onto a creature or another player (for the ground, see `drop`). A game's piece stays on its board. `joins` is the pile already in the container that it will become part of, when dropped at no place of its own: the thing itself is then gone. */
  put(by: Being, offer: { thing: Thing; into: Being | Thing; joins?: Thing }): Verdict;
  /** A player would see a vendor's wares, or buy from them. The vendor says the rule's words. */
  buy(buyer: Being, vendor: Being): Verdict;
  /** A player would sell to a vendor. The vendor says the rule's words. */
  sell(seller: Being, vendor: Being): Verdict;
  /** A gargoyle would take to the air where they stand (Stygian Abyss's flight): `about` is that spot. */
  fly(who: Being, at: Spot): Verdict;
  /**
   * Someone would hide, or be hidden: by the Hiding skill (`how` "skill"), a
   * spell ("spell"), a potion ("potion") or a thing used ("item"). Asked by
   * what hides them, which says the rule's words. A Humility Hunt forbids it.
   */
  hide(who: Being, how: 'skill' | 'spell' | 'potion' | 'item'): Verdict;
}

/**
 * Numbers the server works out that a system may change. Each is handed the
 * number as it stands (after any other system has had its say) and returns
 * the number it should be, or nothing to leave it.
 */
export interface Adjustments {
  /** The chance, from 0 to 1, that a blow lands. */
  hitChance(attacker: Being, target: Being, chance: number): number | void;
  /** How hard a blow that landed hurts, after armour. */
  damage(attacker: Being, target: Being, damage: number): number | void;
  /** How hard a spell's damage lands, after resistance and skill. */
  spellDamage(caster: Being, target: Being, damage: number): number | void;
  /**
   * Any harm about to be done to someone, however it comes: a blow, a spell,
   * poison, a field, a trap. Asked last, after what a blow's or a spell's own
   * adjustments made of it, and only for harm that will be done. `from` is
   * whoever did it, and nobody for harm with no one behind it.
   */
  harm(target: Being, from: Being | undefined, damage: number): number | void;
  /** Hit points about to be given back to someone by `heal` (bandages, spells, potions): `by` is always nothing. */
  heal(target: Being, by: undefined, amount: number): number | void;
  /** The chance, from 0 to 1, that someone using a skill improves at it. 0 is never; 1 is always. */
  skillGain(who: Being, skill: string, chance: number): number | void;
  /** How many tenths of a point a skill that improves goes up by: 1, before any system changes it. At least 1; never past the skill's cap or the total cap. */
  skillGainAmount(who: Being, skill: string, tenths: number): number | void;
  /** What a vendor asks a player for one of something. */
  buyPrice(buyer: Being, vendor: Being, price: number): number | void;
  /** What a vendor pays a player for one of something. */
  sellPrice(seller: Being, vendor: Being, price: number): number | void;
  /**
   * How many stones someone carries before they are overloaded. Asked with
   * every step they take and every status bar they are sent, so keep it
   * quick. A change is shown to them within a few seconds, or at once with
   * `refreshStatus()`.
   */
  carry(who: Being, nobody: undefined, stones: number): number | void;
}

/** The seasons the client draws. */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter' | 'desolation';

/** A character about to be made, as its player asked for it: see `onNewCharacter`. */
export interface CharacterMade {
  readonly name: string;
  readonly account: string;
  readonly race: 'human' | 'elf' | 'gargoyle';
  readonly female: boolean;
  /** The client's number for the profession chosen: 0 for one who chose their own skills. */
  readonly profession: number;
  readonly stats: { readonly str: number; readonly dex: number; readonly int: number };
  /** The skills they start with, in points, by name, in the order chosen. */
  readonly skills: Readonly<Record<string, number>>;
  /** Where they begin. */
  readonly at: Spot;
}

/**
 * How a character is to start instead: what is left out stays as it was.
 * `skills` are all they start with, in points up to 100. One with an `at` of
 * its own is not sent on to the era's own starting place (Haven).
 */
export interface CharacterStart {
  stats?: { str?: number; dex?: number; int?: number };
  skills?: Readonly<Record<string, number | undefined>>;
  at?: Spot;
}

/** What a system keeps between restarts: anything that can be written as JSON, by key. It is saved with the world. */
export interface Store {
  get<T = unknown>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  delete(key: string): void;
  keys(): string[];
}

/** The world at large, as a system sees it. */
export interface Shard {
  /** Everyone in the game now. */
  players(): Being[];
  /** Everyone in the world: players and creatures alike. */
  everyone(): Being[];
  /** A player in the game now, by their character's name. */
  find(name: string): Being | undefined;
  /** Anyone in the world by their serial, which is how to keep hold of someone across a wait. */
  being(serial: number): Being | undefined;
  /**
   * A creature by a serial that was kept, if it is still that creature: in the world, no player,
   * and of the kind said (a kind's key, or any of several), where one is said. Creatures are
   * saved, so a serial kept over a restart (in a `store`, on a thing) is still its creature while
   * it lives, and is never given to another. `run`, where one was kept beside the serial, is only
   * for serials kept before creatures were saved, which were handed out again: from such a start,
   * a serial is nobody's.
   */
  creature(
    serial: number | undefined,
    kind?: string | readonly string[],
    run?: number,
  ): Creature | undefined;
  /** An item by its serial. */
  thing(serial: number): Thing | undefined;
  /** Everyone standing on a tile. */
  at(spot: Spot): Being[];
  /** Everything lying on a tile. */
  thingsAt(spot: Spot): Thing[];
  /** A character's name by their serial, whether or not they are in the game. */
  nameOf(serial: number): string | undefined;
  /** A line of text everyone in the game sees. */
  broadcast(text: string, hue?: number): void;
  /** Makes a creature at a spot, on the lowest place to stand there whatever height is said; nothing where nobody could stand, or for no such kind. With `passing`, it is not saved: gone at a restart with all it wears and carries (what is called up for an event, a fight or a spell). */
  spawn(
    kind: string,
    at: Spot,
    options?: {
      passing?: boolean;
      /** Placed by staff by hand: no home to keep to, it wanders where it will. */
      roams?: boolean;
    },
  ): Creature | undefined;
  /**
   * Makes an item on the ground at a spot: at the spot's height where the
   * map has somewhere to stand at just that height (the upper floor of a
   * building, a house's too), otherwise on the lowest place to stand there,
   * whatever height is said; and where nobody could stand at all (water, a
   * wall), at the height said. To lay a thing at a height nobody could stand
   * at (hung on a wall, in the air), `place` it there once it is made.
   * With `passing`, what is made is never saved, whatever its kind says: it
   * is gone at a restart, as a web, a pool of slime or the wreck of a barrel
   * should be that a timer was to take away.
   */
  create(
    what: string | number,
    at: Spot,
    amount?: number,
    options?: { passing?: boolean },
  ): Thing | undefined;
  /** Announces something of the system's own on the server's event stream, as "<system>.<type>", for webhooks and the API. */
  emit(type: string, data?: Record<string, unknown>): void;
  /** A line in the server log. */
  log(text: string): void;
  /** A line in the server log that someone should look at. */
  warn(text: string): void;
}

/** What a system is handed to set itself up with. */
/** A system's share of the server's time: see `SystemTools.work`. */
export interface SystemWork {
  owner: string;
  minute: { calls: number; selfMs: number };
  tenMinutes: { calls: number; selfMs: number };
  top: { label: string; calls: number; selfMs: number; totalMs: number; maxMs: number }[];
}

export interface SystemTools {
  /** The server's own machinery, for what cannot be done through a being or a thing. */
  engine: Engine;
  shard: Shard;
  store: Store;
  /** Listens to the server's events by type: "mobile.death", "player.*", "*". The list is in GET /v1. */
  on(type: string, handler: (data: Record<string, unknown>, type: string) => void): void;
  /** A player's character has entered the game. */
  onLogin(handler: (player: Being) => void): void;
  /** A player's character has left the game. They are gone, so only who they were is known. */
  onLogout(handler: (who: { serial: number; name: string }) => void): void;
  /**
   * Someone has died: a player or a creature. `corpse` is the body they left, laid out with what it holds, where
   * one was laid (nothing for one that leaves none: what was summoned, a ghost's second death).
   */
  onDeath(
    handler: (victim: Being, killer: Being | undefined, corpse: Thing | undefined) => void,
  ): void;
  /**
   * Someone has said something aloud. `keywords` are the client's own
   * numbers for phrases it recognised in what was said (its speech file):
   * 7 is a call for the guards.
   */
  onSpeech(handler: (speaker: Being, text: string, keywords: readonly number[]) => void): void;
  /** Someone has done something criminal: struck the innocent, helped a criminal, looted. Told every time, not only the first. */
  onCrime(handler: (who: Being) => void): void;
  /** Someone has done, or tried to do, another harm: told for every swing and every harmful spell. */
  onHarm(handler: (attacker: Being, target: Being) => void): void;
  /** A creature has just been put into the world, after its own script's onSpawn. */
  onSpawn(handler: (creature: Creature) => void): void;
  /**
   * A creature that was saved has been put back in the world as the shard started, after its own
   * script's onRestore: for what a system gave it at its spawn that is not saved (abilities), to
   * give again. Nothing it was made with is told again (no onSpawn).
   */
  onCreatureRestored(handler: (creature: Creature) => void): void;
  /**
   * Someone, a player or a creature, has arrived on a tile by a step. One moved by magic, a gate or
   * staff is not told of here: onPlaced is, for players.
   */
  onArrive(handler: (who: Being) => void): void;
  /**
   * A player has come to be somewhere, however they came: into the world, by a step, by magic, a
   * gate, a boat or staff. Told for every step of every player, so what it does must be little:
   * it is how what sleeps near a player is woken.
   */
  onPlaced(handler: (player: Being) => void): void;
  /**
   * A player has double-clicked someone: a creature, another player, or
   * themselves (not by the paperdoll shortcut). Return true if the system has
   * done what that means, and nothing else is done: no paperdoll, and the
   * creature's own onUse is not asked. That is how a pet is ridden, a rider
   * gets down, and a pack animal's pack is opened.
   */
  onUseBeing(handler: (by: Being, target: Being) => boolean | void): void;
  /**
   * A player has picked something up ("lift"), or used (double-clicked)
   * something within their reach ("use"): `from` is the container it was
   * directly in, if it was in one. Told as it happens. How a
   * corpse knows who disturbed it.
   */
  onHandle(
    handler: (by: Being, thing: Thing, how: 'lift' | 'use', from: Thing | undefined) => void,
  ): void;
  /**
   * A player has put something into a container, by hand: dropped it in, or
   * onto a pile in it that it joined (then `thing` is the pile). Told after
   * it is done, with the container it went straight into. How gold put in
   * the bank becomes account gold from Time of Legends on.
   */
  onStore(handler: (by: Being, thing: Thing, container: Thing) => void): void;
  /** A player has dropped something on a creature or on another player. Return true to take it: one of it is then used up, unless the handler has itself put it somewhere (a player vendor's pack) or used it all, which then stands. */
  onGive(handler: (giver: Being, receiver: Being, thing: Thing) => boolean | void): void;
  /** A ward on someone has been used up by what it warded against. */
  onWardSpent(handler: (who: Being) => void): void;
  /**
   * Someone's use of a skill, by its name, has passed its roll for a gain with the skill set to
   * rise: told after any gain was made, and also when none could be (the skill at its cap, or no
   * room under the cap on them all). It is when the stats a skill trains may rise.
   */
  onSkillExercised(handler: (who: Being, skill: string) => void): void;
  /**
   * A player has lifted part of a pile and left the rest. `taken` is the part lifted, which keeps
   * the pile's serial; `rest` is what stays where the pile was, a new thing with a new serial.
   * Whoever keeps a record of a pile by its serial moves it to `rest` here.
   */
  onSplit(handler: (by: Being, taken: Thing, rest: Thing) => void): void;
  /**
   * A player has asked for a new character, which is about to be made. Return
   * how it is to start instead, or nothing to leave it as asked. What it is
   * given to start with goes by the skills it then has. It is not in the
   * world yet: for what needs it there, use `onLogin`.
   *
   *     onNewCharacter(({ stats }) => ({ stats: { str: stats.str + 10 }, at: { x: 1475, y: 1645 } }));
   */
  onNewCharacter(handler: (made: CharacterMade) => CharacterStart | void): void;
  /** Someone has asked for a virtue window (from a paperdoll: `button` is 1 and `beheld` whose), or chosen a virtue in it (`button` is its picture's number). */
  onVirtueRequest(handler: (by: Being, beheld: Being | undefined, button: number) => void): void;
  /**
   * What someone wears has changed: something put on or taken off, altered
   * while worn (its data), or gone. Not told for what is in their pack. A
   * player's own gear is already on them as they enter the game, so read it
   * with `onLogin` too.
   */
  onGearChange(handler: (who: Being) => void): void;
  /**
   * Offers something to the rest of the game under a name: a set of things
   * that can be asked of this system. Other scripts ask with `use`, and so
   * do the handles (a Being's `poison` is asked of whoever provides
   * "afflictions"). A shard's system that provides the same name is asked
   * in place of the game's.
   */
  provide<Api extends object>(name: string, api: Api): void;
  /** What another system offers under a name, if any does. Ask each time it is wanted: what is offered may be replaced. */
  use<Api extends object>(name: string): Api | undefined;
  /** Someone has been hurt and lives. */
  onHurt(handler: (who: Being, by: Being | undefined, amount: number) => void): void;
  /** Someone has been mended, by whom if anyone said (a bandage, a spell), and by how much in truth. */
  onHeal(handler: (who: Being, by: Being | undefined, amount: number) => void): void;
  /**
   * Offers settings to those who run the shard, and gives back what each is
   * now. They are changed from the panel, saved with the world, and take
   * effect at once: read `mine.hands` where it is used, not once at the top.
   *
   *     const mine = settings({ hands: { label: 'Hands a master has', type: 'number', default: 5, min: 1, max: 20 } });
   */
  settings<S extends SettingSpecs>(specs: S): SettingValues<S>;
  /** Adds a command, typed in the game as "[name ...". */
  command(name: string, script: CommandScript): void;
  /** Adds lines to what "[help" shows someone, after the commands they may use. */
  help(more: (by: Being) => readonly string[] | void): void;
  /**
   * Does something every so many seconds, for as long as the system runs. Each is begun at a moment
   * of its own, so the first time may come up to one round later (10 seconds at most): what must be
   * done as the system starts is done there, and not left to it. What is done every 5 seconds or
   * more may come a moment late when the server is busy.
   */
  every(seconds: number, run: () => void): void;
  /** Does something once, later (with `canWait`, later still when the server is busy: after about a quarter of a second it shares a small part of each tick with all else that has waited as long, so the more there is waiting, the longer it takes; for what no player would miss). Returns a way to call it off. Called off, like `every`, when the scripts are read again: what must be finished whatever comes (someone held fast let go) is `engine.later`'s. */
  after(seconds: number, run: () => void, options?: { canWait?: boolean }): () => void;
  /**
   * Counts more work as this system's on the Performance page, and in `work()`: each label
   * (`creature <kind>, onThink`, `item <kind>, onStep`) `match` says, whatever its first word.
   * A game counts its own creatures and things this way. Let go when the scripts are read again.
   */
  countWork(match: (label: string) => boolean): void;
  /** The server's time this system took (its own, and what it counts with `countWork`): over the last minute and ten minutes, and its labels that took most. Nothing where the server is not measuring. */
  work(): SystemWork | undefined;
  /** Marks out a region, as one or more shapes (rectangles of [x, y, width, height], circles, polygons), and says what happens when a player crosses its edge. */
  region(name: string, shapes: readonly Shape[], script?: RegionScript): void;
  /**
   * Changes a number the server works out: the chance of a hit, the damage of
   * a blow or a spell, how fast skills improve.
   *
   *     adjust('skillGain', (who, skill, chance) => (who.in('the academy') ? chance * 2 : chance));
   */
  adjust<K extends keyof Adjustments>(what: K, change: Adjustments[K]): void;
  /**
   * Adds to how a player or creature is named where it is clicked or its
   * tooltip shows: words before its name, after it ("(Young)"), and a line
   * above it (a guild's "[ABC]"). The viewer is whoever looks, where there is one.
   *
   *     nameAs((who) => (who.saved['young'] ? { after: '(Young)' } : undefined));
   */
  nameAs(handler: (who: Being, viewer: Being | undefined) => NameParts | void): void;
  /**
   * Asks to see a packet the client sends, by its number, whole and as it
   * arrived. Return true to take it, and the server then does nothing with
   * it. For a packet the server does not know, say how long it is: its
   * length in bytes, or 0 if the packet carries its own length as the
   * client's variable packets do.
   */
  onPacket(
    id: number,
    handler: (player: Being, packet: Uint8Array) => boolean | void,
    options?: { length?: number },
  ): void;
  /**
   * Lays down a rule: the server asks it before the thing happens, and it may
   * say no. A rule that throws forbids nothing.
   *
   *     forbid('harm', (by, target) => target.in('the sanctuary') && 'There is no fighting here.');
   */
  forbid<K extends keyof Rules>(what: K, rule: Rules[K]): void;
  /**
   * Offers the panel and the API reads and actions of the system's own, and
   * says what its events are, so that a system kept and shipped on its own
   * (a shard's script, an uploaded package) has its staff controls without
   * a change to the server. Its reads are `GET /v1/scripts/read?system=&read=`,
   * its actions `POST /v1/scripts/act` with `system` and `action`, each
   * listed with its parameters in `GET /v1/scripts/apis`; the panel draws a
   * form for each on the system's page under Scripts, on a character's page
   * (`character`) and on the In game page (`person`). Called again, it takes
   * the place of what was offered before; taken down with the system.
   *
   *     api({ actions: { place: { summary: 'Places the gate.', run: () => placeGate() } } });
   */
  api(offered: SystemApi): void;
}

/** One thing a script's read or action is given: shown as a field of its form on the panel, and checked before the script is asked. */
export interface ApiParam {
  /** What the panel calls it. */
  label: string;
  help?: string;
  /**
   * `number` (whole unless `step` says finer, within `min` and `max`), `text` (up to `maxLength`, 200
   * if not said), `boolean`, `choice` (one of `options`), or `serial` (a character's or a creature's
   * serial: a whole number above nothing).
   */
  type: 'number' | 'text' | 'boolean' | 'choice' | 'serial';
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  options?: readonly string[];
  /** May be left out; the script is then given nothing for it. */
  optional?: boolean;
}

/** What a script's read or action is given, by its parameters' names, each checked to be of its kind. */
export type ApiValues = Readonly<Record<string, number | string | boolean | undefined>>;

/** A script's answer to an action: words saying what was done, or what was wrong: answered 409 unless `status` says (404 for something asked for that is not there, 400 for what was sent that will not do). */
export type ApiAnswer = string | { error: string; status?: 400 | 404 | 409 };

export interface ApiRead {
  /** A line saying what it gives, for the API's list and the panel. */
  summary: string;
  params?: Readonly<Record<string, ApiParam>>;
  /**
   * Shown on a character's page: given `serial`, the character's, whether or not they are in the
   * game. What it gives is shown under the system's name; nothing (undefined or null) shows nothing.
   */
  character?: boolean;
  /** What it gives: anything that can be written as JSON. */
  read(values: ApiValues): unknown;
}

export interface ApiAction {
  summary: string;
  /** The button's words on the panel: the action's name if not said. */
  label?: string;
  params?: Readonly<Record<string, ApiParam>>;
  /** Asked of staff before it is done, on the panel: a line saying what will happen. */
  confirm?: string;
  /** Offered on a character's page, given `serial`, the character's. */
  character?: boolean;
  /** Offered on the panel's In game page: staff click someone in the game, and it is given their `serial`. */
  person?: boolean;
  /** Who may: 'gm' (the default) or 'admin'. */
  access?: 'gm' | 'admin';
  run(values: ApiValues): ApiAnswer;
}

/** The groups a character's page lists the shard's systems under. */
export const CHARACTER_GROUPS = [
  'Character',
  'Skills and arts',
  'Quests',
  'Points and rewards',
  'Factions and cities',
  'Crafting and trade',
  'Items',
  'Game modes',
] as const;
export type CharacterGroup = (typeof CHARACTER_GROUPS)[number];

/**
 * How a system stands on a character's page, among the shard's other systems: one line each, listed
 * only for those who have something in it unless staff ask for every system. Its reads and actions
 * marked `character` are what it shows when opened.
 */
export interface ApiCharacter {
  /** Its name there: the system's own if not said. */
  title?: string;
  /** The group it is listed under: 'Game modes' if not said. */
  group?: CharacterGroup;
  /**
   * One line saying where the character stands with it ("38 soul shards, best run 348"). Nothing
   * (undefined, null or '') when they have nothing in it.
   */
  summary(serial: number): string | null | undefined;
  /** Opened on a page of its own, rather than in place on theirs: for a system with much to show. */
  page?: boolean;
  /**
   * How that page lays out where they stand: headline figures, then sections of facts, a table or
   * words, each with the system's own actions on them by name. Without it, or for nothing, the page
   * shows what its reads give as they give it.
   */
  view?(serial: number): CharacterView | null | undefined;
}

/** A system's page of a character (`character.view`): headline figures, then its sections. */
export interface CharacterView {
  /** A strip of figures across the top, eight at the most: "Soul shards 38", "Runs 4". */
  stats?: readonly { label: string; value: string | number; note?: string }[];
  sections?: readonly CharacterViewSection[];
}

/** One section of a system's page of a character: a card with a title and what it holds. */
export interface CharacterViewSection {
  title: string;
  /** A line or two of words under the title. */
  text?: string;
  /** Label and value pairs, in columns. */
  facts?: readonly { label: string; value: string | number }[];
  /** A table: its columns' names, and its rows, each a value for each column. */
  table?: { columns: readonly string[]; rows: readonly (readonly (string | number)[])[] };
  /** Actions of the system's own (by name, those marked `character`) offered in this section. */
  actions?: readonly string[];
}

/** What a system offers the panel and the API (`api`). Names are lowercase words joined by hyphens. */
export interface SystemApi {
  reads?: Readonly<Record<string, ApiRead>>;
  actions?: Readonly<Record<string, ApiAction>>;
  /** How it stands on a character's page: its group and its line there. */
  character?: ApiCharacter;
  /** Its events, by type after the system's name (`'run-ended'` for `<system>.run-ended`), each with a line saying what it is and carries. */
  events?: Readonly<Record<string, string>>;
}

/**
 * A setting a script offers those who run the shard: something they may
 * change from the panel without touching the script. It has a name there
 * (`label`), a line saying what it does (`help`), and the value it has until
 * someone changes it (`default`).
 */
export type SettingSpec = {
  label: string;
  help?: string;
  /**
   * A different default from an era on, where eras differ in the number:
   * `{ default: 11, byEra: { aos: 6 } }` is 11 before Age of Shadows and 6
   * from it on. What staff have set stays as they set it, whatever the era.
   */
  byEra?: Partial<Record<EraKey, number | boolean | string>>;
} &
  /** A number, kept within `min` and `max` where those are said; `unit` is what it counts ("seconds", "%"). Whole, unless `step` says finer. */
  (
    | { type: 'number'; default: number; min?: number; max?: number; step?: number; unit?: string }
    | { type: 'boolean'; default: boolean }
    | { type: 'text'; default: string; maxLength?: number }
    /** One of a few named choices. */
    | { type: 'choice'; default: string; options: readonly string[] }
  );

/** The settings a script offers, by the names the script knows them by. */
export type SettingSpecs = Readonly<Record<string, SettingSpec>>;

/** What a script's settings are now: read each time it is wanted, since it may have been changed since. */
export type SettingValues<S extends SettingSpecs> = {
  readonly [K in keyof S]: S[K] extends { type: 'number' }
    ? number
    : S[K] extends { type: 'boolean' }
      ? boolean
      : string;
};

/** One of the three things magic raises and lowers. */
export type Stat = 'str' | 'dex' | 'int';

/**
 * What a spell's script is handed: the casting it is for, and the magic
 * engine's verbs. The engine does the things every spell shares (resisting,
 * reflecting, blame, the look and sound of it); the spell's script says
 * which of them, on whom, and how much.
 */
/** How a spell's damage lands: see `Casting.strike`. */
export interface StrikeOptions {
  /** Seen to fly: it lands a moment later, as long as the era says. */
  delayed?: boolean;
  /** Before Age of Shadows: what is left of it if the target resists, three quarters if not said. */
  resisted?: number;
  /** Before Age of Shadows: scaled by skill first, then held to this much. */
  cap?: number;
  /** From Age of Shadows on: what it is made of, in percent of each kind of harm, which the target's resistances reduce. All physical, if not said. */
  kinds?: Partial<Record<ResistKind, number>>;
  /** From Age of Shadows on: false for damage that is already what it is, which the caster's Evaluating Intelligence and the like do not raise. */
  scaled?: boolean;
  /**
   * From Age of Shadows on: the skill that raises it in place of Evaluating
   * Intelligence. A mystic's spell (Stygian Abyss on) is raised by the
   * better of their Focus and Imbuing, which the casting path says itself.
   */
  skill?: string;
  /** From Samurai Empire on: the school's own skill, by which Spell Damage Increase is held between players (Magery, if not said); the casting path says it for a mystic's spell. */
  school?: string;
}

export interface Casting {
  /** The spell's name. */
  readonly name: string;
  /** The caster's Magery, in points. */
  readonly magery: number;
  /**
   * For an arcanist's spell (Spellweaving, from Mondain's Legacy on): the
   * strength of the arcane focus the caster carried as the casting began,
   * from 0 (none) up. Nothing for the other schools.
   */
  readonly focus: number;
  /**
   * For a spell that asks a choice of its caster (its `choose`): what they
   * chose, by the name of the choice. Nothing for the rest.
   */
  readonly chosen: string | undefined;
  /**
   * For a mystic's spell (Mysticism, from Stygian Abyss on): true when it is
   * cast from a spell stone, as Spell Trigger makes one. Nothing for the rest.
   */
  readonly fromStone: boolean;

  // ---- harm ----
  /**
   * Deals the spell's damage to someone, as the book's spells do: less if
   * they resist (three quarters, or `resisted`), more or less by the
   * caster's skill against theirs, with the blame on the caster. `delayed`
   * is for a spell seen to fly: it lands half a second later. With `cap` the
   * damage is scaled by skill first and then held to that much.
   */
  strike(target: Being, damage: number, options?: StrikeOptions): void;
  /** Whether someone shrugs the spell off, by their Resisting Spells against the caster's Magery (a mystic's spell, their Mysticism). They learn from trying. */
  resisted(target: Being): boolean;
  /**
   * Who a harmful spell lands on once Magic Reflection has had its say: the
   * target, or the caster if a ward turned it. For spells that strike
   * several; one aimed at a single being has had this done already.
   */
  reflected(target: Being): Being;
  /** Marks the caster as having done someone harm, for the law and for who may fight back. `strike` does this itself. */
  blame(target: Being): void;
  /** Lowers stats for a time, by the caster's Magery, and breaks their concentration. */
  curse(target: Being, stats: readonly Stat[], look: { effect: number; sound: number }): void;
  /** Poisons them, as strongly as the caster's Magery and Poisoning allow, unless they resist. */
  poison(target: Being): void;
  /** Takes mana from them unless they resist, which they do `resistChance` of the time; `toCaster` gives it to the caster. */
  drain(target: Being, resistChance: number, toCaster: boolean): void;

  // ---- help ----
  /** Mends someone by an amount, with a glow and a sound. */
  heal(target: Being, amount: number, sound: number): void;
  /** Raises stats for a time, by the caster's Magery. */
  bless(target: Being, stats: readonly Stat[], look: { effect: number; sound: number }): void;
  /** Tries to cure each of them: the stronger the poison, the likelier it fails. `penalty` is points off the chance. */
  cure(targets: readonly Being[], penalty: number): void;
  /** Lets them see in the dark for a while. */
  nightSight(target: Being): void;
  /** Puts something to eat in the caster's pack. */
  createFood(): void;
  /** Brings a ghost back to life. */
  raise(ghost: Being): void;
  /** Hides someone by magic for so many seconds, unless something gives them away sooner. */
  veil(target: Being, seconds: number): void;
  /** Whether someone is hidden by magic (Invisibility), and not by their own skill. */
  veiled(target: Being): boolean;

  // ---- wards on the caster ----
  /** Why the caster cannot take on a ward now (they have one already), if they cannot. */
  wardProblem(): string | undefined;
  /** Reactive Armor: soaks up so much of the blows to come. */
  reactiveArmour(amount: number): void;
  /** Protection: a chance, in percent, that a blow will not break a spell, for so many seconds. */
  protect(chance: number, seconds: number): void;
  /** Magic Reflection: turns back spells until so many circles' worth have been turned. */
  reflect(circles: number): void;
  /**
   * A ward that is on until it is cast again (as the wards are from Age of
   * Shadows on): lays a change on the caster's resistances under the ward's
   * name, or takes it off if it is there. True if it is now on.
   */
  toggleWard(name: string, change: Partial<Record<ResistKind, number>>): boolean;
  /** Arch Protection: adds to someone's armour for a time. False if they have it already. */
  armour(target: Being, amount: number, seconds: number): boolean;

  // ---- travel ----
  /** Why the caster may not travel by magic now (a criminal, in a fight, or with `alsoWeight` overloaded), if they may not. */
  travelProblem(alsoWeight: boolean): string | undefined;
  /** Why a thing will not do as a rune to mark, or to travel by, if it will not. */
  runeProblem(rune: Thing, purpose: 'mark' | 'travel' | 'recall' | 'gate'): string | undefined;
  /** Why magic may not carry someone from a spot, or to one, by the game's rules of travel (closed dungeons and the like); nothing if it may. */
  travelForbidden(how: Travel, spot: Spot): string | undefined;
  /** Moves the caster to a spot in a blink, with a sparkle at each end. */
  blink(to: Spot): void;
  /** Marks a rune for where the caster stands. */
  mark(rune: Thing): void;
  /** Takes the caster to where a rune was marked. */
  recall(rune: Thing): void;
  /** Opens a pair of moongates, here and where a rune was marked, for half a minute. */
  gate(rune: Thing): void;
  /** Whether a thing is a field or a gate that magic made, and so can be dispelled. */
  conjured(thing: Thing): boolean;
  /** Dispels a field or a gate. False if it was not one. */
  dispel(thing: Thing): boolean;

  // ---- who is caught ----
  /** Everyone alive within so many tiles of a spot. */
  near(at: Spot, range: number): Being[];
  /** Everyone the spell would harm around a spot: not the caster, not those who cannot be harmed or whom a rule protects. */
  around(at: Spot, range: number): Being[];
  /** Everyone hidden within so many tiles of a spot whom the caster's rank lets them reveal. */
  hiddenNear(at: Spot, range: number): Being[];

  // ---- the look and sound of it ----
  /** A glow on someone, with a sound. */
  glow(on: Being, effect: number, speed: number, duration: number, sound: number): void;
  /** Something seen to fly from one to another, with a sound. */
  fly(from: Being, to: Being, effect: number, speed: number, sound: number): void;
  /** A bolt of lightning on someone, with a sound. */
  lightning(on: Being, sound: number): void;
  /** A sound at a spot. */
  soundAt(at: Spot, sound: number): void;
  /** A sparkle at a spot, with a sound. */
  sparkleAt(at: Spot, effect: number, sound: number): void;

  /** Does something so many seconds later. */
  after(seconds: number, then: () => void): void;
}

/** A spell as the game knows it, once the scripts have been read. */
export interface SpellInfo {
  /** Its number: its place in the client's book, or past 64 for one in no book. */
  readonly id: number;
  readonly key: string;
  readonly name: string;
  /** What is used up casting it, by graphic. */
  readonly reagents: readonly number[];
  readonly script: SpellScript;
}

/** What a spell was aimed at, according to its `target`. */
export interface SpellTarget {
  /** For a harmful or helpful spell. A harmful one turned back by Magic Reflection is aimed at its caster. */
  being?: Being;
  /** For a harmful spell that a ward turned back: whose ward it was, so that what flies can be seen to come from them. */
  reflectedBy?: Being;
  spot?: Spot;
  thing?: Thing;
}

/** A spell, as a script. */
export interface SpellScript {
  /** The words of power, said aloud as it is begun. */
  words: string;
  /** Its circle, from 1 to 8: how long it takes, how hard it is, and what it costs unless `mana` says. */
  circle: number;
  mana?: number;
  /**
   * What it costs this caster, where the era changes it (Hail Storm's 50
   * from Time of Legends): nothing, and `mana` or the circle's holds.
   */
  manaFor?(caster: Being): number | undefined;
  /** What is used up casting it, each by name ("black pearl") or graphic. */
  reagents?: readonly (string | number)[];
  /**
   * What it is aimed at. At nothing ("self"), if not said. "being" is
   * someone, neither to harm nor to help (Dryad Allure's charm): no rule of
   * harm or help is asked, and nothing turns it back.
   */
  target?: 'self' | 'harmful' | 'helpful' | 'spot' | 'item' | 'being';
  /**
   * Its place in the client's spellbook, from 1 to 64: Clumsy is 1, Fireball
   * 18. That is how the client asks for it, which scroll is its scroll, and
   * which page it is on. The game's own spells say theirs. From Age of
   * Shadows on there are two books more: a necromancer's, from 101 (Animate
   * Dead) to 116, and a paladin's, from 201 (Cleanse by Fire) to 210; and
   * from Samurai Empire on the Book of Bushido's (401 to 406) and the Book
   * of Ninjitsu's (501 to 508), whose abilities that are cast are spells;
   * and from Mondain's Legacy on an arcanist's spellweaving book (601,
   * Arcane Circle, to 616); and from Stygian Abyss on a mystic's book (678,
   * Nether Bolt, to 693) and the Book of Masteries (701, Inspire, to 745:
   * the masteries' abilities, each of its mastery's skill). A spell's place
   * says its school: what skill casts it, and how.
   */
  book?: number;
  /** A necromancer's, a paladin's, a samurai's or a ninja's: the skill it takes. A necromancer's always comes off forty points above that (fifty, for a paladin's; thirty-seven and a half for Bushido's and Ninjitsu's, which may come off from twelve and a half below). */
  skill?: number;
  /** A necromancer's or a paladin's spell: how long it takes to cast, in seconds. (Magery's goes by its circle, and so does Mysticism's unless it says.) */
  castSeconds?: number;
  /** How long it takes from a later era on, where that changed: Remove Curse's two seconds from Endless Journey (Publish 108). The latest of the world's era and before holds. */
  castSecondsSince?: Readonly<Partial<Record<EraKey, number>>>;
  /**
   * The wait after it before another spell, in seconds before Faster Cast
   * Recovery, where it is not its school's own (a second and a half for
   * Necromancy, a second and three quarters for Chivalry, Bushido and
   * Ninjitsu, the shard's setting for Magery).
   */
  recoverySeconds?: number;
  /**
   * How far it reaches for this caster, in tiles, where that is not the
   * shard's reach for spells (magic's `range` setting): Teleport's eleven
   * from Mondain's Legacy on. Nothing, and the setting holds.
   */
  reach?(caster: Being): number | undefined;
  /** A paladin's spell: the tithing points it takes. */
  tithing?: number;
  /** True if the caster may walk while casting it, as with most of Chivalry. */
  walking?: boolean;
  /** A paladin's spell: true if a blow breaks it. Most are not broken by anything. */
  disturbable?: boolean;
  /**
   * The name of one of the book's spells that this one takes the place of:
   * "Fireball". It is then cast from the spellbook as that spell was. A
   * spell with neither this nor `book` is new: learnt, and cast from
   * "[spells", or by whatever a script has cast it.
   */
  replaces?: string;
  /** The client's number for the gesture the caster makes. */
  gesture?: number;
  /** Said to the caster as the targeting cursor comes up. */
  prompt?: string;
  /** True if it may be cast on the dead; the spell then says for itself who will do, in `canTarget`. */
  ghosts?: boolean;
  /**
   * For a spell aimed at a spot that someone must be able to stand on,
   * however far away: what is said when nobody could. Teleport's.
   */
  standable?: string;
  /**
   * Asked once a target is picked, before anything is spent. Return why it
   * will not do, or nothing.
   */
  canTarget?(caster: Being, target: SpellTarget, magic: Casting): string | void;
  /** True if it may not be cast in a guarded town. */
  notInTown?: boolean;
  /**
   * The eras it is for: since the expansion that brought it, until the one
   * that replaced it (not including that one), by key: 't2a', 'uor', 'td',
   * 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'. Neither, and it is for
   * every era. Outside its eras it is not read, unless staff mix it in.
   */
  since?: EraKey;
  until?: EraKey;
  /** Settings it offers those who run the shard: read with `caster.engine.settingsOf('spell', name)`. */
  settings?: SettingSpecs;
  /** Asked before the words are spoken. Return why it cannot be begun, or nothing. */
  canCast?(caster: Being, magic: Casting): string | void;
  /**
   * For a spell that is a toggle (Enemy of One, from High Seas' Publish 71):
   * asked first, before its mana, skill or anything else, whether casting it
   * now only ends what an earlier casting began. If so it has ended it, and
   * true: nothing more is cast, spent or waited for.
   */
  ends?(caster: Being): boolean;
  /**
   * For a spell that asks its caster to choose (Mysticism's Enchant and
   * Spell Trigger): asks, and answers `then` with the name of what they
   * chose, or nothing if they chose nothing. Asked once `canCast` has let
   * it be begun: before the words (or, with `chooseAfterCasting`, once the
   * casting time is up, before anything is spent). Choosing nothing costs
   * nothing. The choice is handed to the spell as its casting's `chosen`,
   * and `canCast` is asked again with it.
   */
  choose?(caster: Being, then: (choice: string | undefined) => void): void;
  /** True for a spell whose choice is asked once its casting time is up (Spell Trigger), not before it is begun. */
  chooseAfterCasting?: boolean;
  /** The spell has been cast and paid for. Do what it does. */
  cast(caster: Being, target: SpellTarget, casting: Casting): void;
}

/**
 * A skill, as a script. For one of the client's skills it says what using it
 * from the skill list does. Any other name is a skill the shard adds: its
 * points are kept with each character, scripts read and train it by name as
 * they do the client's, and players see theirs with "[skills".
 */
export interface SkillScript {
  /** Seconds before they may use another skill. Ten, if not said. */
  delay?: number;
  /**
   * The eras it is for: since the expansion that brought it, until the one
   * that replaced it (not including that one), by key: 't2a', 'uor', 'td',
   * 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'. Neither, and it is for
   * every era. Outside its eras it is not read, unless staff mix it in.
   */
  since?: EraKey;
  until?: EraKey;
  /** Settings it offers those who run the shard: read with `by.engine.settingsOf('skill', name)`. */
  settings?: SettingSpecs;
  /** For a skill the shard adds: the most points anyone may have in it. A hundred, if not said. */
  cap?: number;
  /**
   * Someone has chosen to use the skill: from their list for one of the
   * client's, from "[skills" for one the shard adds. It may take its time:
   * it can wait on a question it asks. It may return how many seconds they
   * must wait before another skill, where that is not always `delay`. A
   * skill of the shard's own may go without, if it is only ever tested by
   * other scripts.
   */
  use?(by: Being): number | void | Promise<void>;
}

export interface SpellKind {
  readonly made: 'spell';
  readonly key: string;
  /** Its name as its script wrote it: "Magic Arrow". */
  readonly name: string;
  readonly script: SpellScript;
}

export interface SkillKind {
  readonly made: 'skill';
  /** The skill's name as the client lists it. */
  readonly key: string;
  readonly script: SkillScript;
}

export interface SystemKind {
  readonly made: 'system';
  readonly key: string;
  readonly setup: (tools: SystemTools) => void;
  /** What it is for, in a line, for those who run the shard: shown where the scripts are managed. */
  readonly about?: string;
  /** The eras it is for, as a script of any other kind says them. */
  readonly since?: EraKey;
  readonly until?: EraKey;
  /** The systems it is set up before, by name, where the order of what they add matters. */
  readonly before?: readonly string[];
  /** The systems it is set up after, by name. */
  readonly after?: readonly string[];
}

/** What may be said of a system beyond its name and its setup. */
export interface SystemOptions {
  /** What it is for, in a line, for those who run the shard. */
  about?: string;
  /** The eras it is for: since the expansion that brought it, until the one that replaced it. Neither, and it is for every era. */
  since?: EraKey;
  until?: EraKey;
  /**
   * Systems are set up in the order of their names, and what each adds (its
   * rules, handlers, regions, adjustments) is asked in that order. Where it
   * matters which of two goes first (whose rule speaks when both would forbid
   * the same thing), say so: the names of the systems this one goes before,
   * or after. A name that is not there (switched off, of another era) is
   * passed over.
   */
  before?: readonly string[];
  after?: readonly string[];
}

const KEY = /^[a-z][a-z0-9 '-]{0,39}$/;
function keyed(what: string, key: string): string {
  const clean = key.trim().toLowerCase();
  if (!KEY.test(clean))
    throw new Error(
      `"${key}" will not do as the name of ${what}: use letters, digits, spaces, hyphens and apostrophes, starting with a letter`,
    );
  return clean;
}

/** Says what a kind of creature is and does. The name is what spawners and staff call it by. */
export function creature(key: string, script: CreatureScript): CreatureKind {
  checkSpan(`the creature "${key}"`, script);
  return { made: 'creature', key: keyed('a creature', key).replaceAll(' ', ''), script };
}

/**
 * Says what a whole feature of the shard is and does: one that is not about
 * a kind of creature or item, but listens, keeps records, adds commands and
 * marks out regions. Its name is how its records are kept and how it is
 * listed; `setup` is run once each time the scripts are read.
 */
export function system(
  key: string,
  setup: (tools: SystemTools) => void,
  options?: string | SystemOptions,
): SystemKind {
  const clean = key.trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(clean))
    throw new Error(
      `"${key}" will not do as the name of a system: use letters, digits and hyphens, starting with a letter`,
    );
  const { about, since, until, before, after } =
    typeof options === 'string' ? { about: options } : (options ?? {});
  const names = (said: readonly string[] | undefined, how: string): string[] | undefined => {
    if (said === undefined) return undefined;
    if (!Array.isArray(said))
      throw new Error(
        `the system "${clean}" says what it goes ${how} as something that is not a list of names`,
      );
    return said.map((name) => {
      const other = typeof name === 'string' ? name.trim().toLowerCase() : '';
      if (!/^[a-z][a-z0-9-]{0,39}$/.test(other))
        throw new Error(
          `the system "${clean}" goes ${how} "${String(name)}", which is not a system's name`,
        );
      if (other === clean) throw new Error(`the system "${clean}" cannot go ${how} itself`);
      return other;
    });
  };
  const goesBefore = names(before, 'before');
  const goesAfter = names(after, 'after');
  return {
    made: 'system',
    key: clean,
    setup,
    ...(about ? { about: about.trim() } : {}),
    ...checkSpan(`the system "${clean}"`, { since, until }),
    ...(goesBefore?.length ? { before: goesBefore } : {}),
    ...(goesAfter?.length ? { after: goesAfter } : {}),
  };
}

/** How many systems are being set up just now. */
let settingUp = 0;
/** What systems set up outside the server, to be undone the next time the scripts are read. */
let undoAtReading: (() => void)[] = [];

/**
 * For what a system sets up that the server does not take down itself (its
 * boxes in a slot of another script's window, say): called while the system
 * is being set up, `undo` is run the next time the scripts are read, by any
 * server, before the systems are set up afresh, and it is true. A system
 * that is not set up again then (out of era, switched off) leaves nothing
 * behind. Called at any other time, it does nothing and is false.
 */
export function untilScriptsRead(undo: () => void): boolean {
  if (settingUp === 0) return false;
  undoAtReading.push(undo);
  return true;
}

/** Runs a system's setup, so that what it asks with `untilScriptsRead` is undone at the next reading. */
export function settingUpSystem<T>(setup: () => T): T {
  settingUp++;
  try {
    return setup();
  } finally {
    settingUp--;
  }
}

/**
 * A wait a script asks for, as the game's clock counts it: in milliseconds,
 * to the thousandth, and never less than `least` seconds. One that is no
 * number is the script's mistake and is thrown back at it: a timer set for
 * no time would never come due, and would hold up every timer behind it.
 */
export function waitMs(seconds: number, least = 0): number {
  if (typeof seconds !== 'number' || Number.isNaN(seconds))
    throw new TypeError(`a wait is a number of seconds, not ${String(seconds)}`);
  return Math.round(Math.max(least, seconds) * 1e6) / 1e3;
}

/** What is to be undone now that the scripts are read again, taken from the list. */
export function takeUndoAtReading(): (() => void)[] {
  const taken = undoAtReading;
  undoAtReading = [];
  return taken;
}

/**
 * Says what a spell is and does. The name is what scripts cast it by. With
 * `replaces` it takes the place of one of the spells in the book; without, it
 * is a new spell that scripts hand out.
 */
export function spell(key: string, script: SpellScript): SpellKind {
  if (!Number.isInteger(script.circle) || script.circle < 1 || script.circle > 8)
    throw new Error(`the spell "${key}" needs a circle from 1 to 8`);
  if (typeof script.cast !== 'function')
    throw new Error(`the spell "${key}" needs a cast() that says what it does`);
  const inABook = (book: number): boolean =>
    (book >= 1 && book <= 64) ||
    (book >= 101 && book <= 117) ||
    (book >= 201 && book <= 210) ||
    (book >= 401 && book <= 406) ||
    (book >= 501 && book <= 508) ||
    (book >= 601 && book <= 616) ||
    (book >= 678 && book <= 693) ||
    (book >= 701 && book <= 745);
  if (script.book !== undefined && (!Number.isInteger(script.book) || !inABook(script.book)))
    throw new Error(
      `the spell "${key}" has a place in a book that is not 1 to 64 (Magery), 101 to 117 (Necromancy), 201 to 210 (Chivalry), 401 to 406 (Bushido), 501 to 508 (Ninjitsu), 601 to 616 (Spellweaving), 678 to 693 (Mysticism) or 701 to 745 (the masteries)`,
    );
  checkSpan(`the spell "${key}"`, script);
  return { made: 'spell', key: keyed('a spell', key), name: key.trim(), script };
}

/**
 * Says what a skill is. With the name of one in the client's list ("Begging",
 * "Animal Taming") it says what using that skill does. With any other name it
 * adds a skill to the shard: the client's own list cannot show it, so players
 * see and use it with "[skills".
 */
export function skill(name: string, script: SkillScript = {}): SkillKind {
  const clean = name.trim();
  if (!/^[A-Za-z][A-Za-z '-]{1,29}$/.test(clean))
    throw new Error(
      `"${name}" will not do as the name of a skill: two to thirty letters, spaces, hyphens and apostrophes`,
    );
  if (script.use !== undefined && typeof script.use !== 'function')
    throw new Error(`the skill "${name}" has a use that is not a function`);
  checkSpan(`the skill "${name}"`, script);
  return { made: 'skill', key: clean, script };
}

/** Says what a kind of item is and does. The name is what scripts, loot and staff call it by. */
export function item(key: string, script: ItemScript): ItemKind {
  if (!Number.isInteger(script.graphic) || script.graphic < 1 || script.graphic > 0xffff)
    throw new Error(`the item "${key}" needs a graphic from 1 to 65535`);
  checkSpan(`the item "${key}"`, script);
  return { made: 'item', key: keyed('an item', key), script };
}
