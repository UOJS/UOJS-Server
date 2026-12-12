import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import { ingotKind } from '../crafting/_materials.ts';
import { isNamed } from '../items/_item-match.ts';
import type { MlQuests } from './_ml-quests.ts';
import type { Mounts } from '../creatures/mounts.ts';
import type { Beverages } from '../items/beverages.ts';
import {
  ARMOR_ESSENCE,
  ELIXIRS,
  INSPECTED_KEGS,
  INSPECTED_PILES,
  TREATS,
} from './sa-quest-items.ts';

/**
 * What Stygian Abyss's quests give and ask for does, from Stygian Abyss on
 * (the things are game/quests/sa-quest-items.ts, the quests game/quests/sa):
 *
 * - Barreraak's ring and Xenrr's fishing pole: put on, their wearer takes a
 *   gray goblin's shape (334) or a green goblin's (723), and their own back
 *   as it comes off; not while riding (1010097) or flying (1113414), nor in
 *   another shape already (1111896).
 * - The candlewood torch, used from the pack, is lit or put out; worn lit, a
 *   rotworm that comes within two tiles of its bearer runs from them for a
 *   while (five seconds).
 * - An elixir of conversion turns exactly five hundred ingots of its metal
 *   in the pack into its other (1113048); any other number, 1113046; none,
 *   1078618.
 * - A treat or the vial of armor essence is fed to one's own pet (picked, or
 *   the thing dropped on it): a treat raises its strength, dexterity and
 *   intelligence by its share for its time (an irresistibly tasty one its
 *   blows a tenth harder too), the vial takes a tenth off the harm it takes
 *   for ten minutes; either makes it content (1113050). Another may not be
 *   given until the time and the wait after are up (1113051 or 1113049 for a
 *   treat, 1113075 or 1113076 for the vial). Kept through a restart, as the
 *   pets themselves are.
 * - The infused alchemist's gem: a point of Alchemy, never past its cap.
 * - The exploding tar potion, thrown up to twelve tiles: a second later every
 *   other one within twenty tiles of where it lands may only walk for a
 *   minute (1095151). Not while paralysed or casting (1062725), and a minute
 *   between throws (1072529).
 * - The acid popper, used on a spider's web within a tile, burns it away
 *   (1113240): Navrey's webs (game/features/underworld/index.ts).
 * - The goblin floor trap kit: a tinker of 80 (1113318), on foot (1113319),
 *   outside a guarded town, sets a hidden trap within two tiles (1113294,
 *   1113297). Any other player who steps on it takes
 *   50 to 75 physical a moment later (1095157) and the trap shows itself for
 *   ten seconds. Remove Trap (from three tiles) takes any goblin trap apart
 *   (502377); one nobody set, the Underworld's own, gives its floor trap
 *   components.
 * - Quartermaster Flint's brew: a bottle of five drinks of ale, kept when
 *   empty, filled again from the keg.
 * - Thepem and Zosilem inspect twenty ingots of a coloured metal handed to
 *   them (1113036, 1113037 too few or too many) and Zosilem a full keg of
 *   total refresh or greater poison potions (1113038 not full, 1113039 the
 *   wrong sort), giving back a pile or keg of inspected ones (1113040,
 *   1113041) for their tiered quests; anything else, 1113035. The inspected
 *   copper ingots, which the game's Metal Head asks for, are among them.
 * - The quests' things come where the game has them: Britannian wool shorn
 *   in Britannia by one on "Shearing Knowledge", a red herring or a mud puppy
 *   fished up in the Underworld one time in ten by one on "Something Fishy"
 *   or "Scraping the Bottom" (1095047, 1095064), an Ariel Haven writ of
 *   membership from a rotworm slain, one time in five, by one on "Missing"
 *   (1095146). The rest the creatures carry (their scripts' loot).
 *
 * Offered as "sa-quests".
 */

export interface SaQuests {
  takeShape(thing: Thing, by: Being): void;
  loseShape(thing: Thing, by: Being): void;
  lightTorch(thing: Thing, by: Being): void;
  convert(thing: Thing, by: Being): void;
  feed(thing: Thing, by: Being, pet?: Being): void;
  useGem(thing: Thing, by: Being): void;
  throwTar(thing: Thing, by: Being): void;
  usePopper(thing: Thing, by: Being): void;
  setTrap(thing: Thing, by: Being): void;
  stepTrap(thing: Thing, who: Being): void;
  drinkBrew(thing: Thing, by: Being): void;
  refillBrew(thing: Thing, by: Being): void;
  /** Fished up in place of a fish: true if a quest's thing was. */
  fished(by: Being, at: Spot): boolean;
  /** A sheep shorn: Britannian wool for one on Laifem's first quest. */
  sheared(by: Being): void;
  /** Remove Trap aimed at something: true if it was a goblin trap, now taken apart. */
  disarmTrap(by: Being, thing: Thing): boolean;
  /** The pets fed now, for the panel. */
  status(): unknown;
}

/** The webs the acid popper burns: the Underworld's to say. */
interface Webs {
  burnWeb(web: Thing, by: Being): boolean;
}

const TER_MUR = 5;
const FELUCCA = 0;
const TRAMMEL = 1;
/** The shapes the two goblin things give, by kind. */
const SHAPES: Readonly<Record<string, number>> = {
  'barreraaks ring': 334,
  'xenrr fishing pole': 723,
};
/** The bodies a player has of their own: a human's, an elf's, a gargoyle's, alive or a ghost. */
const OWN_BODIES = new Set([400, 401, 402, 403, 605, 606, 607, 608, 666, 667, 694, 695]);
const TORCH_UNLIT = 0x0f6b;
const TORCH_LIT = 0x0a12;
const TAR_RADIUS = 20;
const TAR_RANGE = 12;
const TAR_WAIT = 60;
const TAR_SLOWED = 60;
const NEEDED_INGOTS = 20;
const FULL_KEG = 100;
const BREW_DRINKS = 5;
/** How drunk and how quenched one may be: as game/items/beverages.ts has them. */
const MOST_DRUNK = 60;
const MOST_QUENCHED = 20;

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const here = (who: Being): Spot => ({ map: who.map, x: who.x, y: who.y, z: who.z });

export default system(
  'sa-quests',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    forbid,
    adjust,
    onDeath,
    onGive,
    onArrive,
    onLogin,
    every,
  }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const ml = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const holds = (who: Being, key: string): boolean => ml()?.holds(who, key) === true;

    // ---- the goblin shapes -----------------------------------------------------------

    const mounted = (who: Being): boolean => use<Mounts>('mounts')?.isMounted(who) === true;
    forbid('equip', (by, thing) => {
      if (!thing.kind || !(thing.kind in SHAPES) || !by.isPlayer) return undefined;
      if (by.flying) return "You can't use this while flying!"; // 1113414
      if (mounted(by)) return 'You cannot use this while mounted.'; // 1010097
      if (!OWN_BODIES.has(by.body)) return 'You may only change forms while in your original body.'; // 1111896
      return undefined;
    });
    function takeShape(thing: Thing, by: Being): void {
      const body = thing.kind ? SHAPES[thing.kind] : undefined;
      if (body === undefined || !by.isPlayer || !OWN_BODIES.has(by.body)) return;
      by.setBody(body);
      by.redraw();
      engine.sparkle(here(by), 0x3728, 0x1fe);
    }
    function loseShape(thing: Thing, by: Being): void {
      const body = thing.kind ? SHAPES[thing.kind] : undefined;
      if (body === undefined || by.body !== body) return;
      by.setBody(undefined);
      by.redraw();
      engine.sparkle(here(by), 0x3728, 0x1fe);
    }

    // ---- the candlewood torch ---------------------------------------------------------------

    function lightTorch(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      engine.setGraphic(thing, thing.graphic === TORCH_LIT ? TORCH_UNLIT : TORCH_LIT);
      by.sound(thing.graphic === TORCH_LIT ? 0x47 : 0x3be);
    }
    const carriesLitTorch = (who: Being): boolean =>
      who
        .worn()
        .some(({ thing }) => thing.kind === 'candlewood torch' && thing.graphic === TORCH_LIT);
    onArrive((who) => {
      if (!sa() || !who.isPlayer || who.dead || !carriesLitTorch(who)) return;
      for (const near of who.nearby(2)) {
        if (near.isPlayer || near.kind !== 'rotworm' || near.dead) continue;
        // Put to flight for five seconds, as Dispel Evil puts the evil (game/creatures/creatures.ts runs it off).
        (near as Creature).data['fleeUntil'] = engine.now() + 5;
      }
    });

    // ---- the elixirs ----------------------------------------------------------------

    /** The ingots of a metal at the top of a pack: by their kind, or a plain one by its look and metal (game/items/_item-match.ts). */
    const ingotsOf = (who: Being, metal: string): Thing[] =>
      (who.pack?.contents() ?? []).filter((one) => isNamed(engine, ingotKind(metal), one));
    function convert(thing: Thing, by: Being): void {
      const elixir = thing.kind ? ELIXIRS[thing.kind] : undefined;
      if (!elixir || !by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const piles = ingotsOf(by, elixir.from);
      if (piles.length === 0) return by.tellCliloc(1078618); // The item must be in your backpack to be exchanged.
      const pile = piles.find((one) => one.amount === 500);
      if (!pile) return by.tellCliloc(1113046); // You can only convert five hundred ingots at a time.
      const to = elixir.to[Math.floor(Math.random() * elixir.to.length)]!;
      pile.remove();
      by.give(ingotKind(to), 500);
      thing.consume(1);
      by.tellCliloc(1113048); // You've successfully converted the metal.
    }

    // ---- treats and the vial of armor essence ------------------------------------------------

    /**
     * Each pet fed, by serial: what, until when it lasts, and until when no other may be given (by
     * the real clock). A treat and the vial are two things apart, each with a time and a wait of
     * its own: a pet may be under both at once, the vial's kept under its serial and ":essence".
     */
    interface Fed {
      what: string;
      until: number;
      wait: number;
      added?: { str: number; dex: number; int: number };
      /** The start of the shard it was fed in, kept before creatures were saved, when serials were handed out again at a restart. */
      run?: number;
    }
    const fed = (): Record<string, Fed> => store.get<Record<string, Fed>>('fed') ?? {};
    // Pets are saved, and what they were fed holds over a restart. What was fed before they were saved is
    // nobody's, unless it is of a pet still here (the scripts were only read again).
    {
      const all = fed();
      let changed = false;
      for (const [key, one] of Object.entries(all)) {
        if (one.run === undefined) continue;
        if (shard.creature(Number.parseInt(key, 10), undefined, one.run)) delete one.run;
        else delete all[key];
        changed = true;
      }
      if (changed) store.set('fed', all);
    }
    const ESSENCE = 'vial of armor essence';
    const fedKey = (pet: Being, essence: boolean): string =>
      essence ? `${pet.serial}:essence` : String(pet.serial);
    const fedOf = (pet: Being, essence: boolean): Fed | undefined => {
      const one = fed()[fedKey(pet, essence)];
      return one && one.wait > Date.now() ? one : undefined;
    };
    /** How long after its wait a treat's record is kept for a pet that is not in the world (stabled, say), so that its stats are put right when it is back. */
    const KEPT_FOR_ABSENT = 30 * 86_400_000;
    function feed(thing: Thing, by: Being, pet?: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (!pet)
        return by.pickThen(
          (picked) => {
            if (picked?.being && thing.exists) feed(thing, by, picked.being);
          },
          undefined,
          { mood: 'helpful' },
        );
      if (pet.isPlayer || pet.dead || by.distanceTo(here(pet)) > 2) return;
      const kind = thing.kind ?? '';
      const treat = TREATS[kind];
      const essence = kind === ESSENCE;
      if (!treat && !essence) return;
      const already = fedOf(pet, !treat);
      if (already) {
        const lasting = already.until > Date.now();
        if (treat)
          by.tellCliloc(lasting ? 1113051 : 1113049); // Your pet is still enjoying the last tasty treat! / still recovering
        else by.tellCliloc(lasting ? 1113075 : 1113076); // still under the effect / still recovering
        return;
      }
      if (pet.masterSerial !== by.serial) return;
      const minutes = treat ? treat.minutes : ARMOR_ESSENCE.minutes;
      const cooldown = treat ? treat.cooldown : ARMOR_ESSENCE.cooldown;
      const one: Fed = {
        what: kind,
        until: Date.now() + minutes * 60_000,
        wait: Date.now() + (minutes + cooldown) * 60_000,
      };
      if (treat) {
        one.added = {
          str: Math.floor(pet.str * treat.share),
          dex: Math.floor(pet.dex * treat.share),
          int: Math.floor(pet.int * treat.share),
        };
        applyTreat(pet, one);
      }
      store.set('fed', { ...fed(), [fedKey(pet, !treat)]: one });
      pet.sound(0x1ea);
      engine.sparkle(here(pet), 0x373a, 0x1ea);
      by.tellCliloc(1113050); // Your pet looks much happier.
      thing.consume(1);
    }
    function applyTreat(pet: Being, one: Fed): void {
      const added = one.added;
      if (!added) return;
      pet.setStatMod('str', 'items', added.str);
      pet.setStatMod('dex', 'items', added.dex);
      pet.setStatMod('int', 'items', added.int);
      pet.recomputeStats();
    }
    // What a treat adds to a pet's stats is not saved with it: a pet back after a restart has it again while it lasts,
    // once what it wears has been reckoned (which sets the same share of its stats afresh).
    engine.later(0, () => {
      for (const [key, one] of Object.entries(fed())) {
        if (key.endsWith(':essence') || !one.added || one.until <= Date.now()) continue;
        const pet = shard.creature(Number.parseInt(key, 10));
        if (pet) applyTreat(pet, one);
      }
    });
    // A treat's time up, its stats go; a pet's record goes once its wait is over too.
    every(10, () => {
      const all = fed();
      let changed = false;
      for (const [key, one] of Object.entries(all)) {
        if (one.added && one.until <= Date.now()) {
          // A pet that is away keeps what it gained until it is back to lose it.
          const pet = shard.being(Number.parseInt(key, 10));
          if (pet) {
            pet.setStatMod('str', 'items', 0);
            pet.setStatMod('dex', 'items', 0);
            pet.setStatMod('int', 'items', 0);
            pet.recomputeStats();
            delete one.added;
            changed = true;
          }
        }
        if (one.wait + (one.added ? KEPT_FOR_ABSENT : 0) <= Date.now()) {
          delete all[key];
          changed = true;
        }
      }
      if (changed) store.set('fed', all);
    });
    const lasting = (who: Being, essence: boolean): Fed | undefined => {
      const one = fed()[fedKey(who, essence)];
      return one && one.until > Date.now() ? one : undefined;
    };
    // An irresistibly tasty treat: the pet's blows a tenth harder.
    adjust('damage', (attacker, _target, damage) => {
      const one = attacker.isPlayer ? undefined : lasting(attacker, false);
      const bonus = one ? (TREATS[one.what]?.damage ?? 0) : 0;
      return bonus > 0 ? Math.round(damage * (1 + bonus / 100)) : undefined;
    });
    // Armor essence: a tenth less harm.
    adjust('harm', (target, _from, damage) => {
      return !target.isPlayer && lasting(target, true)
        ? Math.round(damage * (1 - ARMOR_ESSENCE.share))
        : undefined;
    });
    // Something dropped on one's pet feeds it.
    onGive((giver, receiver, thing) => {
      if (!sa() || receiver.isPlayer) return undefined;
      const kind = thing.kind ?? '';
      if (TREATS[kind] || kind === ESSENCE) {
        feed(thing, giver, receiver);
        return true;
      }
      return inspect(giver, receiver, thing);
    });

    // ---- the gem ----------------------------------------------------------------------

    function useGem(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const now = by.baseSkill('Alchemy');
      if (now >= by.skillCap('Alchemy')) return by.tell('Your Alchemy is as high as it may go.');
      by.setSkill('Alchemy', Math.min(by.skillCap('Alchemy'), now + 1));
      by.tell('You have increased your Alchemy Skill by 1 Point !');
      thing.consume(1);
    }

    // ---- the exploding tar potion ------------------------------------------------------

    const tarWaits = new Map<number, number>();
    function throwTar(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (by.frozen || by.paralyzed || by.casting) return by.tellCliloc(1062725); // You can not use that potion while paralyzed.
      const left = Math.ceil((tarWaits.get(by.serial) ?? 0) - engine.now());
      if (left > 0)
        return by.tellCliloc(1072529, undefined, {
          args: `${left}\t${left > 1 ? 'seconds.' : 'second.'}`,
        }); // You cannot use that for another ~1_NUM~ ~2_TIMEUNITS~
      by.pickThen(
        (picked) => {
          const spot = picked?.being ? here(picked.being) : picked?.spot;
          if (!spot || !thing.exists || (spot.map ?? by.map) !== by.map) return;
          const at: Spot = { ...spot, map: by.map };
          if (by.distanceTo(at) > TAR_RANGE) return by.tellCliloc(500446); // That is too far away.
          // Waits that are over are forgotten, so that nobody's is kept once they have left.
          for (const [serial, until] of tarWaits)
            if (until <= engine.now()) tarWaits.delete(serial);
          tarWaits.set(by.serial, engine.now() + TAR_WAIT);
          by.unhide();
          thing.consume(1);
          engine.later(1, () => explode(by, at));
        },
        undefined,
        { ground: true },
      );
    }
    const slowed = new Map<number, number>();
    function explode(by: Being, at: Spot): void {
      engine.soundAt(at, 0x207);
      engine.sparkle(at, 0x376a, 0x207);
      for (const who of shard.everyone()) {
        if (who.is(by) || who.dead || who.map !== at.map) continue;
        if (Math.max(Math.abs(who.x - at.x), Math.abs(who.y - at.y)) > TAR_RADIUS) continue;
        if (!who.isPlayer) continue;
        if (!who.isStaff) {
          who.tellCliloc(1095151); // Movement slowed.
          const until = engine.now() + TAR_SLOWED;
          slowed.set(who.serial, until);
          if (who.speed !== 'walk') who.setSpeed('walk');
          engine.later(TAR_SLOWED, () => {
            if (slowed.get(who.serial) !== until) return;
            slowed.delete(who.serial);
            if (!who.gone && who.speed === 'walk') who.setSpeed('normal');
          });
        }
      }
    }

    // ---- the acid popper ----------------------------------------------------------------

    function usePopper(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042664); // You must have the object in your backpack to use it.
      by.pickThen((picked) => {
        const web = picked?.thing;
        if (!web || !thing.exists) return;
        const at = web.spot;
        if (!at || by.distanceTo(at) > 1) return by.tellCliloc(500446); // That is too far away.
        if (!use<Webs>('underworld')?.burnWeb(web, by)) return;
        by.tellCliloc(1113240); // The acid popper bursts and burns away the webbing.
        by.sound(0x3e);
        by.sound(0x22f);
        thing.consume(1);
      });
    }

    // ---- goblin floor traps -------------------------------------------------------------

    function mayNotSet(by: Being, at: Spot): string | number | undefined {
      if (by.skill('Tinkering') < 80) return 1113318; // You do not have enough skill to set the trap.
      if (mounted(by) || by.flying) return 1113319; // You cannot set the trap while riding or flying.
      if (engine.placeAt(at)?.guarded) return 'You cannot place a trap in a guard region.';
      return undefined;
    }
    const tell = (who: Being, what: string | number): void =>
      typeof what === 'number' ? who.tellCliloc(what) : who.tell(what);
    function setTrap(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1054107); // This item must be in your backpack.
      const first = mayNotSet(by, here(by));
      if (first !== undefined) return tell(by, first);
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !thing.exists || (spot.map ?? by.map) !== by.map) return;
          const at: Spot = { ...spot, map: by.map };
          const why = mayNotSet(by, at);
          if (why !== undefined) return tell(by, why);
          if (by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
          const trap = shard.create('goblin floor trap', at);
          if (!trap) return;
          trap.place(at);
          trap.setFixed(true);
          trap.setHidden(true);
          trap.set('owner', by.serial);
          by.tellCliloc(1113294); // You carefully arm the goblin trap.
          by.tellCliloc(1113297); // You hide the trap to the best of your ability.
          thing.consume(1);
        },
        undefined,
        { ground: true },
      );
    }
    function stepTrap(trap: Thing, who: Being): void {
      if (!sa() || who.dead || who.isStaff || !who.isPlayer) return;
      const owner = shard.being(Number(trap.data['owner']));
      if (owner?.is(who)) return;
      who.sound(0x22b);
      who.tellCliloc(1095157); // You stepped onto a goblin trap!
      engine.later(0.3, () => {
        if (who.gone || who.dead) return;
        who.damage(roll(50, 75), owner);
        shard.create(0x122a, here(who))?.place(here(who));
      });
      trap.setHidden(false);
      trap.sayCliloc(500813, undefined, 0x65); // [Trapped]
      engine.later(10, () => {
        if (trap.exists) trap.setHidden(true);
      });
    }
    function disarmTrap(by: Being, thing: Thing): boolean {
      if (thing.kind !== 'goblin floor trap') return false;
      const at = thing.spot;
      if (!at || by.distanceTo(at) > 3) {
        by.tellCliloc(500446); // That is too far away.
        return true;
      }
      if (thing.data['owner'] === undefined)
        by.give('floor trap component', 1) ?? by.drop('floor trap component', 1);
      shard.emit('trap', { ...engine.describe(by), at, own: thing.data['owner'] !== undefined });
      thing.remove();
      by.tellCliloc(502377); // You successfully render the trap harmless
      return true;
    }

    // ---- Flint's brew ---------------------------------------------------------------------

    const drinksIn = (bottle: Thing): number =>
      typeof bottle.data['quantity'] === 'number'
        ? (bottle.data['quantity'] as number)
        : BREW_DRINKS;
    function drinkBrew(bottle: Thing, by: Being): void {
      if (!by.pack || !bottle.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const left = drinksIn(bottle);
      if (left <= 0) return by.tellCliloc(1113607); // an empty bottle of Flint's Pungent Brew
      const drinks = use<Beverages>('beverages');
      if (drinks) {
        by.save('thirst', Math.min(MOST_QUENCHED, drinks.thirstOf(by) + 1));
        by.save('bac', Math.min(MOST_DRUNK, drinks.bacOf(by) + 1));
      }
      by.sound(Math.random() < 0.5 ? 0x30 : 0x2d6);
      bottle.set('quantity', left - 1);
    }
    function refillBrew(keg: Thing, by: Being): void {
      const at = keg.holder ? here(keg.holder) : keg.spot;
      if (!at || by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
      const bottle = (by.pack?.contents() ?? []).find(
        (one) => one.kind === 'bottle of flints pungnent brew' && drinksIn(one) < BREW_DRINKS,
      );
      if (!bottle) return by.tell("You have no bottle of Flint's brew to fill.");
      bottle.set('quantity', BREW_DRINKS);
      by.sound(0x240);
    }

    // ---- Thepem's and Zosilem's inspections --------------------------------------------------

    function inspect(giver: Being, receiver: Being, thing: Thing): boolean | undefined {
      const kind = receiver.kind;
      if (kind !== 'thepem' && kind !== 'zosilem') return undefined;
      const sayTo = (cliloc: number): void =>
        giver.tellCliloc(1042971, receiver, { args: `#${cliloc}` });
      const metal = Object.keys(INSPECTED_PILES).find((one) => thing.kind === ingotKind(one));
      let made: string | undefined;
      if (metal) {
        if (thing.amount > NEEDED_INGOTS) return (sayTo(1113037), false); // That's too many.
        if (thing.amount < NEEDED_INGOTS) return (sayTo(1113036), false); // That's not enough.
        made = INSPECTED_PILES[metal];
      } else if (kind === 'zosilem' && thing.kind === 'potion keg') {
        const held = Number(thing.data['held'] ?? 0);
        made = INSPECTED_KEGS[String(thing.data['potion'] ?? '')];
        if (!made) return (sayTo(1113039), false); // It is the wrong type.
        if (held < FULL_KEG) return (sayTo(1113038), false); // It is not full.
      } else return (sayTo(1113035), false); // Oooh, shiney. I have no use for this, though.
      sayTo(1113040); // Good. I can use this.
      thing.remove();
      giver.give(made!, 1) ?? giver.drop(made!, 1);
      giver.tellCliloc(1113041); // Now mark the inspected item as a quest item to turn it in.
      return true;
    }

    // ---- what the quests' things come from ---------------------------------------------------

    function fished(by: Being, at: Spot): boolean {
      if (!sa() || at.map !== TER_MUR || engine.placeAt(at)?.name !== 'Underworld') return false;
      if (holds(by, 'something fishy') && Math.random() < 0.1) {
        by.give('red herring', 1) ?? by.drop('red herring', 1);
        by.tellCliloc(1095047, undefined, { hue: 0x23 }); // You take the Red Herring and put it into your pack. ...
        return true;
      }
      if (holds(by, 'scraping the bottom') && Math.random() < 0.1) {
        by.give('mud puppy', 1) ?? by.drop('mud puppy', 1);
        by.tellCliloc(1095064, undefined, { hue: 0x23 }); // You take the Mud Puppy and put it into your pack. ...
        return true;
      }
      return false;
    }
    function sheared(by: Being): void {
      if (!sa() || (by.map !== FELUCCA && by.map !== TRAMMEL)) return;
      const held = ml()
        ?.held(by)
        .find((q) => q.key === 'shearing knowledge');
      if (!held || held.completed) return;
      by.give('britannian wool', 1) ?? by.drop('britannian wool', 1);
    }
    onDeath((victim, killer) => {
      if (!sa() || victim.isPlayer || victim.kind !== 'rotworm') return;
      if (!killer?.isPlayer || !holds(killer, 'missing') || Math.random() >= 0.2) return;
      killer.tellCliloc(1095146); // As the rotworm dies, you find and pickup a scroll case. Inside the scroll case is parchment. The scroll case crumbles to dust.
      killer.give('ariel haven writ of membership', 1) ??
        killer.drop('ariel haven writ of membership', 1);
    });

    // A shape kept by a wearer who left wearing it; one who left in it without it has their own again.
    onLogin((who) => {
      const shape = Object.entries(SHAPES).find(([kind]) =>
        who.worn().some(({ thing }) => thing.kind === kind),
      );
      if (shape) {
        if (OWN_BODIES.has(who.body)) who.setBody(shape[1]);
      } else if (Object.values(SHAPES).includes(who.body)) who.setBody(undefined);
      const one = lasting(who, false);
      if (one) applyTreat(who, one);
    });

    function status(): unknown {
      return Object.entries(fed()).map(([key, one]) => ({
        serial: Number.parseInt(key, 10),
        name: shard.being(Number.parseInt(key, 10))?.name ?? null,
        what: one.what,
        until: new Date(one.until).toISOString(),
        wait: new Date(one.wait).toISOString(),
      }));
    }

    provide('sa-quests', {
      takeShape,
      loseShape,
      lightTorch,
      convert,
      feed,
      useGem,
      throwTar,
      usePopper,
      setTrap,
      stepTrap,
      drinkBrew,
      refillBrew,
      fished,
      sheared,
      disarmTrap,
      status,
    } satisfies SaQuests);
  },
  {
    since: 'sa',
    about:
      "What Stygian Abyss's quests give does: the goblin ring and fishing pole, the candlewood torch, elixirs of conversion, pet treats and armor essence, the exploding tar potion, the acid popper, goblin floor traps, Flint's brew; Thepem's and Zosilem's inspections, and where the quests' things come from.",
  },
);
