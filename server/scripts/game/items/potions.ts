import { client, system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import { propertyOf } from './_properties.ts';
import { withinReach } from './_reach.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Potions, in every era, with each era's numbers.
 *
 * A potion is drunk by double-clicking it, from the pack or from no further
 * than a step away, with a hand free (a two-handed weapon, or something in
 * both hands, leaves none; from Mondain's Legacy on a balanced bow leaves
 * one): the drinker is seen and heard to drink, comes
 * out of hiding, and has the empty bottle back.
 *
 * - Heal (lesser, plain, greater): hit points, and then no other healing
 *   potion for a while; not while poisoned or mortally wounded, and not at
 *   full health.
 * - Cure: a chance by the strength of the poison; a vampire may not drink
 *   one, for the garlic. From High Seas' Publish 75 (26 March 2012) the
 *   chances are lower against the stronger poisons: a greater cure 100%
 *   against lesser and regular, 75% greater, 45% deadly, 25% lethal; a cure
 *   100%, 95%, 45%, 25%, 15%; a lesser cure 100%, 35%, 15%, 10%, 5%.
 * - Agility and Strength: ten or twenty points for two minutes, as a
 *   blessing; not on top of as strong a one.
 * - Refresh (and Total Refresh): a quarter of stamina, or all of it.
 * - Night Sight: sight in the dark for fifteen to thirty-nine minutes.
 * - Poison: poisons whoever drinks it (its use is on a blade: Poisoning).
 *   From Mondain's Legacy on, two of the alchemist's recipe scrolls: the
 *   darkglow poison (greater, which bites a tenth harder while its poisoner
 *   is more than a pace from their victim) and the parasitic (deadly, which
 *   heals a poisoner within a pace by what it bites); each wants 95 to 100
 *   Poisoning to put on a weapon.
 * - Invisibility, from Mondain's Legacy on, of an alchemist's recipe scroll:
 *   two seconds after it is drunk its drinker is hidden, for thirty seconds
 *   unless something gives them away sooner (harm while unseen ends the
 *   thirty: "The invisibility effect is interrupted."). Not for one already
 *   hidden, nor while one is at work. From Endless Journey (Publish 99,
 *   "Invisibility items now have a 2 second casting delay") not while
 *   casting, and no special move is readied during its two seconds.
 * - Explosion: not drunk but lit and thrown. It goes off where it lies (in
 *   the pack, if it was not thrown) when its count of three is done (a
 *   second apart; from Mondain's Legacy on the count begins a second after
 *   the lighting and goes a second and a quarter apart), harming
 *   everyone within two tiles who may be harmed with fire: more for an
 *   alchemist (a tenth of Alchemy, a fifth from Age of Shadows on); before
 *   it, at most 40; from it, shared out among more than two caught in it.
 *   Thrown, it leaves the thrower's hand at once and lands a second later;
 *   a count done while it flies ends as it lands, never in the pack.
 * - Conflagration and Confusion Blast (each plain and greater), from
 *   Mondain's Legacy on: thrown, not drunk, with no hand needed free, up to
 *   twelve paces, and no other of its family for thirty seconds (a
 *   confusion blast sixty: 1072529). A second and a half on (a confusion
 *   blast one second) it bursts where it was thrown. A conflagration
 *   leaves fire on the five tiles by five about the spot for ten seconds,
 *   which burns whoever stands in it each second, other than its thrower,
 *   for 2 to 4 (greater 4 to 8) and twelve hundredths of the thrower's
 *   Alchemy more, made stronger by Enhance Potions. A confusion blast calms
 *   every creature that is nobody's within five paces (greater seven) for
 *   five seconds.
 *
 * From Age of Shadows on, Enhance Potions (what is worn, and ten points for
 * each 33 of Alchemy) makes each potion that much stronger. From Mondain's
 * Legacy on what is worn counts for a player up to 50.
 *
 * Offered to the rest of the game as "potions".
 */

export type PotionKind =
  | 'lesser heal potion'
  | 'heal potion'
  | 'greater heal potion'
  | 'lesser cure potion'
  | 'cure potion'
  | 'greater cure potion'
  | 'agility potion'
  | 'greater agility potion'
  | 'strength potion'
  | 'greater strength potion'
  | 'refresh potion'
  | 'total refresh potion'
  | 'night sight potion'
  | 'lesser poison potion'
  | 'poison potion'
  | 'greater poison potion'
  | 'deadly poison potion'
  | 'darkglow potion'
  | 'parasitic potion'
  | 'invisibility potion'
  | 'lesser explosion potion'
  | 'explosion potion'
  | 'greater explosion potion'
  | 'conflagration potion'
  | 'greater conflagration potion'
  | 'confusion blast potion'
  | 'greater confusion blast potion';

/** What each potion is and does, and its numbers before Age of Shadows and from it. */
export const POTIONS: Readonly<Record<PotionKind, Potion>> = {
  'lesser heal potion': {
    graphic: 0xf0c,
    effect: 14,
    heal: { old: [3, 10], aos: [6, 8], wait: { old: 10, aos: 3 } },
  },
  'heal potion': {
    graphic: 0xf0c,
    effect: 15,
    heal: { old: [6, 20], aos: [13, 16], wait: { old: 10, aos: 8 } },
  },
  'greater heal potion': {
    graphic: 0xf0c,
    effect: 16,
    heal: { old: [9, 30], aos: [20, 25], wait: { old: 10, aos: 10 } },
  },
  'lesser cure potion': {
    graphic: 0xf07,
    effect: 1,
    cure: { old: [0.75, 0.5, 0.15], aos: [0.75, 0.5, 0.25], hs: [1, 0.35, 0.15, 0.1, 0.05] },
  },
  'cure potion': {
    graphic: 0xf07,
    effect: 2,
    cure: {
      old: [1, 0.75, 0.5, 0.15],
      aos: [1, 0.95, 0.75, 0.5, 0.25],
      hs: [1, 0.95, 0.45, 0.25, 0.15],
    },
  },
  'greater cure potion': {
    graphic: 0xf07,
    effect: 3,
    cure: { old: [1, 1, 1, 0.75, 0.25], aos: [1, 1, 1, 0.95, 0.75], hs: [1, 1, 0.75, 0.45, 0.25] },
  },
  'agility potion': { graphic: 0xf08, effect: 4, stat: { stat: 'dex', offset: 10 } },
  'greater agility potion': { graphic: 0xf08, effect: 5, stat: { stat: 'dex', offset: 20 } },
  'strength potion': { graphic: 0xf09, effect: 6, stat: { stat: 'str', offset: 10 } },
  'greater strength potion': { graphic: 0xf09, effect: 7, stat: { stat: 'str', offset: 20 } },
  'refresh potion': { graphic: 0xf0b, effect: 12, refresh: 0.25 },
  'total refresh potion': { graphic: 0xf0b, effect: 13, refresh: 1 },
  'night sight potion': { graphic: 0xf06, effect: 0, nightSight: true },
  'lesser poison potion': { graphic: 0xf0a, effect: 8, poison: { level: 0, skill: [0, 60] } },
  'poison potion': { graphic: 0xf0a, effect: 9, poison: { level: 1, skill: [30, 70] } },
  'greater poison potion': { graphic: 0xf0a, effect: 10, poison: { level: 2, skill: [60, 100] } },
  'deadly poison potion': { graphic: 0xf0a, effect: 11, poison: { level: 3, skill: [80, 100] } },
  // Mondain's Legacy's, which alchemists make from a recipe scroll: two poisons of their own, and invisibility.
  'darkglow potion': {
    graphic: 0xf0a,
    effect: 10,
    hue: 0x96,
    cliloc: 1072849, // Darkglow Poison
    since: 'ml',
    poison: { level: 2, skill: [95, 100], sort: 'darkglow' },
  },
  'parasitic potion': {
    graphic: 0xf0a,
    effect: 11,
    hue: 0x17c,
    cliloc: 1072848, // Parasitic Poison
    since: 'ml',
    poison: { level: 3, skill: [95, 100], sort: 'parasitic' },
  },
  'invisibility potion': {
    graphic: 0xf0a,
    effect: 0,
    hue: 0x48d,
    cliloc: 1072941, // Potion of Invisibility
    since: 'ml',
    invisibility: true,
  },
  'lesser explosion potion': {
    graphic: 0xf0d,
    effect: 17,
    explosion: { old: [5, 10], aos: [5, 10] },
  },
  'explosion potion': { graphic: 0xf0d, effect: 18, explosion: { old: [10, 20], aos: [10, 20] } },
  'greater explosion potion': {
    graphic: 0xf0d,
    effect: 19,
    explosion: { old: [15, 30], aos: [20, 40] },
  },
  // Mondain's Legacy's thrown potions: fire left on the ground, and a blast that calms creatures.
  'conflagration potion': {
    graphic: 0xf06,
    effect: 0,
    hue: 0x489,
    cliloc: 1072095, // conflagration potion
    since: 'ml',
    conflagration: [2, 4],
  },
  'greater conflagration potion': {
    graphic: 0xf06,
    effect: 0,
    hue: 0x489,
    cliloc: 1072098, // greater conflagration potion
    since: 'ml',
    conflagration: [4, 8],
  },
  'confusion blast potion': {
    graphic: 0xf06,
    effect: 0,
    hue: 0x48d,
    cliloc: 1072105, // a Confusion Blast potion
    since: 'ml',
    confusionBlast: 5,
  },
  'greater confusion blast potion': {
    graphic: 0xf06,
    effect: 0,
    hue: 0x48d,
    cliloc: 1072108, // a Greater Confusion Blast potion
    since: 'ml',
    confusionBlast: 7,
  },
};

export interface Potion {
  graphic: number;
  /** The number for what it does: its name is the client's text 1041314 and this many after. */
  effect: number;
  heal?: {
    old: readonly [number, number];
    aos: readonly [number, number];
    wait: { old: number; aos: number };
  };
  /** The chance of curing each strength of poison, lesser first; none past the last. */
  /** The chance of a cure by the poison's strength, lesser first: before Age of Shadows, from it, and from High Seas' Publish 75. */
  cure?: { old: readonly number[]; aos: readonly number[]; hs: readonly number[] };
  stat?: { stat: 'str' | 'dex'; offset: number };
  refresh?: number;
  nightSight?: boolean;
  /**
   * The poison in it, and the Poisoning a weapon's poisoner needs to use it,
   * from nothing to certain; and for Mondain's Legacy's two, its sort
   * (game/combat/afflictions.ts): darkglow bites a tenth harder for a poisoner more than
   * a pace away, parasitic heals a poisoner within a pace by what it bites.
   */
  poison?: { level: number; skill: readonly [number, number]; sort?: PoisonSort };
  explosion?: { old: readonly [number, number]; aos: readonly [number, number] };
  /** Hides its drinker two seconds on, for thirty, unless something gives them away sooner. */
  invisibility?: boolean;
  /** Thrown, it leaves fire about where it lands: what each tile of it burns for a second, before the thrower's Alchemy. */
  conflagration?: readonly [number, number];
  /** Thrown, it calms the creatures that are nobody's within so many paces of where it lands. */
  confusionBlast?: number;
  /** For one of a later expansion than the rest: its colour, its name as the client's words, and its era. */
  hue?: number;
  cliloc?: number;
  since?: 'ml';
}

/** A poison with something of its own besides its strength (game/combat/afflictions.ts). */
export type PoisonSort = 'darkglow' | 'parasitic';

export interface Potions {
  /** What a thing is, as a potion, by its kind: nothing for anything else. */
  potionOf(thing: Thing): (Potion & { kind: PotionKind }) | undefined;
  /** Drinks (or, for an explosion potion, lights) a potion. */
  drink(by: Being, thing: Thing): void;
  /** Whether someone has a hand free to drink with, as drinking asks. */
  hasFreeHand(who: Being): boolean;
  /** When, by the game's clock, someone may drink another heal potion (the wait after one: from Age of Shadows 3, 8 or 10 seconds by its strength). */
  healReadyAt(who: Being): number;
  /** How much stronger someone's potions are, in per cent: Enhance Potions and Alchemy, from Age of Shadows on. */
  enhancement(who: Being): number;
  /** Whether an invisibility potion is taking hold of someone: the two seconds before they are hidden. */
  takingHold(who: Being): boolean;
}

interface Afflictions {
  bless(
    who: Being,
    stats: readonly ('str' | 'dex' | 'int')[],
    offsets: number,
    seconds: number,
  ): boolean;
  nightSight(who: Being, seconds: number, light: number): boolean;
  poison(who: Being, level: number, by: Being | undefined): boolean;
  cure(who: Being, by?: Being): boolean;
}
interface Combat {
  setHits(who: Being, hits: number): void;
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>,
    from?: Being,
  ): void;
}

const BOTTLE = 0x0f0e;
const DRINK_SOUND = 0x2d6;
const between = (least: number, most: number): number =>
  least + Math.floor(Math.random() * (most - least + 1));

export default system(
  'potions',
  ({ engine, shard, use, provide, onHurt, onLogout, forbid }) => {
    const aos = (): boolean => engine.era.atLeast('aos');
    const ml = (): boolean => engine.era.atLeast('ml');
    /** Who may not drink another healing potion until when, in the game's seconds. */
    const healLock = new Map<number, number>();
    /** Who may not drink another potion of a kind until when: half a second between any two. */
    const busy = new Map<string, number>();
    /** Explosion potions alight, by serial, with who lit them. */
    const alight = new Map<number, { by: Being; kind: PotionKind }>();
    /** Explosion potions thrown and not yet landed, by serial: with what lit them, once their count is done in the air. */
    const flying = new Map<number, { by: Being; kind: PotionKind } | undefined>();
    /** Who has drunk an invisibility potion that is still at work, by serial. */
    const unseen = new Map<number, object>();
    /** Those an invisibility potion is taking hold of, for its two seconds. */
    const holding = new Set<number>();
    /** Who may not throw another conflagration, or another confusion blast, until when, in the game's seconds. */
    const thrown = { conflagration: new Map<number, number>(), blast: new Map<number, number>() };
    /** The creatures a confusion blast has calmed, until when. */
    const confused = new Map<number, number>();

    // What is kept of a player goes when they leave.
    onLogout(({ serial }) => {
      healLock.delete(serial);
      thrown.conflagration.delete(serial);
      thrown.blast.delete(serial);
      for (const key of busy.keys()) if (key.startsWith(`${serial} `)) busy.delete(key);
    });

    // A creature a confusion blast has calmed does not fight until it wears off.
    forbid('harm', (by) => {
      const until = confused.get(by.serial);
      if (until === undefined) return undefined;
      if (until > engine.now()) return { quiet: true };
      confused.delete(by.serial);
      return undefined;
    });

    // Harm while unseen ends an invisibility potion's thirty seconds: they are told so, and stay as the harm leaves them.
    onHurt((who) => {
      if (!unseen.has(who.serial) || !who.hidden) return;
      unseen.delete(who.serial);
      who.tellCliloc(1073187); // The invisibility effect is interrupted.
    });

    function potionOf(thing: Thing): (Potion & { kind: PotionKind }) | undefined {
      // A thing of a kind of its own may be a potion all the same, as its data says (Melisande's fermented wine).
      const own = thing.data['potion'];
      const kind = (typeof own === 'string' && own in POTIONS ? own : thing.kind) as
        PotionKind | undefined;
      const potion = kind ? POTIONS[kind] : undefined;
      return potion && kind ? { ...potion, kind } : undefined;
    }

    function enhancement(who: Being): number {
      if (!aos()) return 0;
      let worn = propertyOf(who, 'enhancePotions');
      if (ml() && who.isPlayer && worn > 50) worn = 50;
      return worn + Math.floor((who.skill('Alchemy') * 10) / 330) * 10;
    }
    /** A number made stronger by someone's Enhance Potions, from Age of Shadows on. */
    const scaled = (who: Being, value: number): number =>
      aos() ? Math.trunc((value * (100 + enhancement(who))) / 100) : value;

    function hasFreeHand(who: Being): boolean {
      const worn = who.worn();
      const one = worn.find(({ layer }) => layer === client.layers.oneHanded)?.thing;
      const two = worn.find(({ layer }) => layer === client.layers.twoHanded)?.thing;
      // From Mondain's Legacy on a balanced bow leaves a hand free.
      const balanced =
        ml() &&
        Number((two?.data['properties'] as Record<string, unknown> | undefined)?.['balanced']) > 0;
      if (two?.arms?.weapon) return balanced;
      return !one || !two;
    }

    /** What every drink is: a sound, a gulp, the empty bottle back, and no more hiding. */
    function drank(who: Being, thing: Thing): void {
      who.reveal();
      who.sound(DRINK_SOUND);
      if (who.body >= 400 && !who.worn().some(({ layer }) => layer === client.layers.mount))
        who.animate(34, 5);
      thing.consume(1);
      who.give(BOTTLE, 1);
    }

    function drink(by: Being, thing: Thing): void {
      const potion = potionOf(thing);
      if (!potion || by.dead) return;
      const key = `${by.serial} ${potion.kind}`;
      if ((busy.get(key) ?? 0) > engine.now()) return by.tellCliloc(500119); // You must wait to perform another action.
      busy.set(key, engine.now() + 0.5);
      // Within a step: what they carry, or what lies near, in a chest beside them as well as on the ground.
      if (!withinReach(by, thing, 1)) return by.tellCliloc(502138); // That is too far away for you to use
      if (potion.explosion) return light(by, thing, potion.kind);
      if (potion.conflagration || potion.confusionBlast !== undefined)
        return hurl(by, thing, potion);
      if (!hasFreeHand(by)) return by.tellCliloc(502172); // You must have a free hand to drink a potion.
      const afflictions = use<Afflictions>('afflictions');

      if (potion.heal) {
        if (by.hits >= by.hitsMax) return by.tellCliloc(1049547); // You decide against drinking this potion, as you are already at full health.
        const wounded =
          use<{ wounded(who: Being): boolean }>('weapon-abilities')?.wounded(by) === true;
        if (by.poisonLevel !== undefined || wounded) return by.tellCliloc(1005000); // You can not heal yourself in your current state.
        if ((healLock.get(by.serial) ?? 0) > engine.now()) return by.tellCliloc(500235); // You must wait 10 seconds before using another healing potion.
        const [least, most] = aos() ? potion.heal.aos : potion.heal.old;
        const amount = between(scaled(by, least), scaled(by, most));
        use<Combat>('combat')?.setHits(by, by.hits + amount);
        healLock.set(
          by.serial,
          engine.now() + (aos() ? potion.heal.wait.aos : potion.heal.wait.old),
        );
        return drank(by, thing);
      }

      if (potion.cure) {
        if (
          use<{ formOf(who: Being): string | undefined }>('necromancy')?.formOf(by) ===
          'vampiric embrace'
        )
          return by.tellCliloc(1061652); // The garlic in the potion would surely kill you.
        const level = by.poisonLevel;
        if (level === undefined) return by.tellCliloc(1042000); // You are not poisoned.
        const chance =
          (engine.era.atLeast('hs') ? potion.cure.hs : aos() ? potion.cure.aos : potion.cure.old)[
            level
          ] ?? 0;
        const cured = (aos() ? chance * (1 + enhancement(by) / 100) : chance) > Math.random();
        if (cured && afflictions?.cure(by, by))
          by.tellCliloc(500231); // You feel cured of poison!
        else if (!cured) by.tellCliloc(500232); // That potion was not strong enough to cure your ailment!
        engine.glow(by, 0x373a, 10, 15, 0x1e0);
        return drank(by, thing);
      }

      if (potion.stat) {
        const offset = scaled(by, potion.stat.offset);
        if (!afflictions?.bless(by, [potion.stat.stat], offset, 120)) return by.tellCliloc(502173); // You are already under a similar effect.
        use<BuffIcons>('buff-icons')?.show(
          by,
          potion.stat.stat === 'dex' ? 'agility' : 'strength',
          {
            seconds: 120,
            args: [offset],
          },
        );
        engine.glow(by, 0x375a, 10, 15, 0x1e7);
        return drank(by, thing);
      }

      if (potion.refresh !== undefined) {
        if (by.stam >= by.stamMax)
          return by.tell(
            'You decide against drinking this potion, as you are already at full stamina.',
          );
        // From Time of Legends no refresh potion is drunk while Bone Breaker drains the stamina (tol-weapon-properties.ts).
        if (use<{ boneBroken(who: Being): boolean }>('tol-weapon-properties')?.boneBroken(by))
          return by.tell('Your broken bones will not let you drink that now.');
        by.setStam(
          Math.min(by.stamMax, by.stam + scaled(by, Math.trunc(potion.refresh * by.stamMax))),
        );
        return drank(by, thing);
      }

      if (potion.nightSight) {
        // Fifteen minutes and up to twenty-four more, at half a dungeon's light (26): 13.
        if (!afflictions?.nightSight(by, between(15, 39) * 60, 13)) return by.tellCliloc(502178); // You are already affected by this type of potion.
        engine.glow(by, 0x376a, 9, 32, 0x1e3);
        return drank(by, thing);
      }

      if (potion.invisibility) {
        if (by.hidden) return by.tellCliloc(1073185); // You are already unseen.
        const forbidden = engine.forbidden('hide', by, 'potion');
        if (forbidden) return by.tell(forbidden);
        if (unseen.has(by.serial)) return by.tellCliloc(1073186); // An invisibility potion is already taking effect on your person.
        // From Endless Journey (Publish 99): "These items can no longer be used while casting spells".
        if (engine.era.atLeast('ej') && by.casting) return by.tellCliloc(502642); // You are already casting a spell.
        drank(by, thing);
        holding.add(by.serial);
        engine.later(2, () => holding.delete(by.serial));
        // Two seconds on they are hidden, for thirty, unless something gives them away sooner.
        const mark = {};
        unseen.set(by.serial, mark);
        engine.later(2, () => {
          if (unseen.get(by.serial) !== mark) return;
          if (by.gone || by.dead) return void unseen.delete(by.serial);
          engine.sparkle({ map: by.map, x: by.x, y: by.y, z: by.z + 16 }, 0x376a, 0x3c4);
          by.hide();
          const hiding = by.hidingMark;
          use<BuffIcons>('buff-icons')?.show(by, 'invisibility', { seconds: 30 });
          engine.later(30, () => {
            if (unseen.get(by.serial) !== mark) return;
            unseen.delete(by.serial);
            if (!by.gone && by.hidingMark === hiding) by.reveal();
          });
        });
        return;
      }

      if (potion.poison) {
        afflictions?.poison(by, potion.poison.level, by);
        return drank(by, thing);
      }
    }

    // ---- explosion potions -------------------------------------------------

    /** Lights an explosion potion and asks where to throw it; it goes off where it is when its count is done. */
    function light(by: Being, thing: Thing, kind: PotionKind): void {
      if (aos() && (by.paralyzed || by.casting)) return by.tellCliloc(1062725); // You can not use a purple potion while paralyzed.
      // One of a pile is lit, and the rest stay as they are.
      let potion = thing;
      if (thing.amount > 1) {
        const one = by.give(kind, 1);
        if (!one) return;
        thing.consume(1);
        potion = one;
      }
      by.reveal();
      if (!alight.has(potion.serial)) {
        alight.set(potion.serial, { by, kind });
        by.tellCliloc(500236); // You should throw it now!
        // Three, two, one, a second apart (a second and a quarter from Mondain's Legacy on), and then it goes off wherever it is.
        engine.later(ml() ? 1 : 0.75, () => count(potion.serial, 3));
      }
      by.pickThen(
        (picked) => {
          if (!picked || !potion.exists || by.dead) return;
          const at = picked.being ?? picked.spot;
          if (!at) return;
          const spot = picked.being
            ? { map: picked.being.map, x: picked.being.x, y: picked.being.y, z: picked.being.z }
            : { map: by.map, x: at.x, y: at.y, z: at.z ?? by.z };
          if (by.distanceTo(spot) > 12) return by.tellCliloc(500643); // Target is too far away.
          if (flying.has(potion.serial)) return;
          by.reveal();
          engine.shoot(by, picked.being ?? spot, potion.graphic);
          // It leaves the hand at once, unseen where it will land, and lands a second later: a count done meanwhile ends there.
          potion.setHidden(true);
          potion.place(spot);
          flying.set(potion.serial, undefined);
          engine.later(1, () => {
            const done = flying.get(potion.serial);
            flying.delete(potion.serial);
            if (!potion.exists) return;
            potion.setHidden(false);
            if (done) explode(done.by, potion, done.kind);
          });
        },
        undefined,
        { ground: true, mood: 'harmful' },
      );
    }

    function count(serial: number, left: number): void {
      const lit = alight.get(serial);
      const potion = shard.thing(serial);
      if (!lit || !potion?.exists) return void alight.delete(serial);
      if (left > 0) {
        // Nothing says it while it flies.
        if (!flying.has(serial)) potion.say(String(left));
        return void engine.later(ml() ? 1.25 : 1, () => count(serial, left - 1));
      }
      alight.delete(serial);
      // Still in the air: it goes off as it lands.
      if (flying.has(serial)) return void flying.set(serial, lit);
      explode(lit.by, potion, lit.kind);
    }

    function explode(by: Being, potion: Thing, kind: PotionKind): void {
      const carrier = potion.holder;
      // Where it lies, or where the chest it was left in lies, on the facet it is on; or where whoever carries it stands.
      let outer = potion;
      for (let depth = 0; depth < 16 && outer.container; depth++) outer = outer.container;
      const where = outer.spot
        ? { map: outer.map ?? by.map, ...outer.spot }
        : carrier
          ? { map: carrier.map, x: carrier.x, y: carrier.y, z: carrier.z }
          : undefined;
      // In the thrower's own pack, it catches the thrower too.
      const thrower = carrier?.is(by) === true;
      potion.remove();
      if (!where) return;
      engine.sparkle(where, 0x36b0, 0x307);
      const numbers = POTIONS[kind].explosion;
      if (!numbers) return;
      const [least, most] = aos() ? numbers.aos : numbers.old;
      const [low, high] = [scaled(by, least), scaled(by, most)];
      const bonus = Math.trunc(by.skill('Alchemy') / (aos() ? 5 : 10));
      const caught = engine
        .beingsNear(where, 2)
        .filter(
          (who) =>
            !who.dead &&
            !who.invulnerable &&
            !who.is(by) &&
            engine.forbidden('harm', by, who) === undefined,
        );
      if (thrower && !by.dead) caught.push(by);
      const combat = use<Combat>('combat');
      for (const who of caught) {
        let damage = between(low, high) + bonus;
        if (!aos() && damage > 40) damage = 40;
        else if (aos() && caught.length > 2) damage = Math.trunc(damage / (caught.length - 1));
        combat?.harm(who, damage, { fire: 100 }, by);
      }
    }

    // ---- conflagration and confusion blast ------------------------------------

    const FIRE = 0x398c;
    const FIRE_SECONDS = 10;
    /** How long before another of its family may be thrown, and how long it flies before it bursts: a conflagration's, then a confusion blast's. */
    const THROW = {
      conflagration: { wait: 30, flight: 1.5 },
      blast: { wait: 60, flight: 1 },
    } as const;

    /** Throws a conflagration or confusion blast potion: it bursts where it was thrown, a second and a half on (a confusion blast one second). */
    function hurl(by: Being, thing: Thing, potion: Potion): void {
      const family = potion.conflagration ? THROW.conflagration : THROW.blast;
      if (aos() && (by.paralyzed || by.casting)) return by.tellCliloc(1062725); // You can not use a purple potion while paralyzed.
      const waits = potion.conflagration ? thrown.conflagration : thrown.blast;
      const wait = Math.ceil((waits.get(by.serial) ?? 0) - engine.now());
      // You cannot use that for another ~1_NUM~ ~2_TIMEUNITS~
      if (wait > 0)
        return by.tellCliloc(1072529, undefined, {
          args: `${wait}\t${wait > 1 ? 'seconds.' : 'second.'}`,
        });
      by.reveal();
      by.pickThen(
        (picked) => {
          if (!picked || !thing.exists || by.dead) return;
          const at = picked.being ?? picked.spot;
          if (!at) return;
          const spot = picked.being
            ? { map: picked.being.map, x: picked.being.x, y: picked.being.y, z: picked.being.z }
            : { map: by.map, x: at.x, y: at.y, z: at.z ?? by.z };
          if (by.distanceTo(spot) > 12) return by.tellCliloc(500643); // Target is too far away.
          if (!by.isStaff) waits.set(by.serial, engine.now() + family.wait);
          by.reveal();
          engine.shoot(by, picked.being ?? spot, 0xf0d);
          engine.later(family.flight, () => {
            if (!thing.exists) return;
            thing.consume(1);
            if (potion.conflagration) burn(by, spot, potion.conflagration);
            else if (potion.confusionBlast !== undefined) confuse(spot, potion.confusionBlast);
          });
        },
        undefined,
        { ground: true },
      );
    }

    /** Fire on the five tiles by five about a spot for ten seconds, burning whoever stands in it each second but its thrower. */
    function burn(
      by: Being,
      centre: { map: number; x: number; y: number; z: number },
      [least, most]: readonly [number, number],
    ): void {
      const alchemy = Math.trunc(by.skill('Alchemy') * 10);
      const bonus = Math.trunc(alchemy / 125) + Math.trunc(alchemy / 250);
      const [low, high] = [scaled(by, least + bonus), scaled(by, most + bonus)];
      engine.soundAt(centre, 0x20c);
      const fires = new Map<string, Thing>();
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++) {
          const at = { map: centre.map, x: centre.x + dx, y: centre.y + dy, z: centre.z };
          const z = engine.standableZ(at);
          if (z === undefined || Math.abs(z - centre.z) > 16) continue;
          const fire = shard.create(FIRE, { ...at, z }, 1, { passing: true });
          if (!fire) continue;
          fire.setFixed(true);
          fires.set(`${at.x},${at.y}`, fire);
        }
      const combat = use<Combat>('combat');
      const tick = (left: number): void => {
        if (left <= 0) {
          for (const fire of fires.values()) if (fire.exists) fire.remove();
          return;
        }
        // The fire burns its ten seconds whatever becomes of its thrower; one gone from the world (logged out) harms nobody with it.
        for (const who of by.gone ? [] : engine.beingsNear(centre, 2)) {
          const fire = fires.get(`${who.x},${who.y}`);
          const lies = fire?.exists ? fire.spot : undefined;
          if (!lies || who.dead || who.invulnerable || (aos() && who.is(by))) continue;
          const z = lies.z ?? centre.z;
          if (who.z + 16 <= z || z + 12 <= who.z) continue;
          if (engine.forbidden('harm', by, who) !== undefined) continue;
          combat?.harm(who, between(low, high), { fire: 100 }, by);
          who.sound(0x208);
        }
        engine.later(1, () => tick(left - 1));
      };
      tick(FIRE_SECONDS);
    }

    /** Calms every creature that is nobody's within so many paces of a spot, for five seconds. */
    function confuse(
      centre: { map: number; x: number; y: number; z: number },
      radius: number,
    ): void {
      engine.soundAt(centre, 0x207);
      // A ring of sparkles at the blast's edge.
      const ring = new Set<string>();
      for (let step = 0; step < 32; step++) {
        const angle = (step / 32) * 2 * Math.PI;
        const [x, y] = [
          centre.x + Math.round(Math.cos(angle) * radius),
          centre.y + Math.round(Math.sin(angle) * radius),
        ];
        if (ring.has(`${x},${y}`)) continue;
        ring.add(`${x},${y}`);
        engine.sparkle({ map: centre.map, x, y, z: centre.z }, 0x376a, 0);
      }
      for (const [serial, until] of confused) if (until <= engine.now()) confused.delete(serial);
      for (const who of engine.beingsNear(centre, radius)) {
        if (who.isPlayer || who.dead || who.master || who.summoned) continue;
        confused.set(who.serial, engine.now() + 5);
        (who as Creature).stopFighting?.();
        who.setWarMode(false);
      }
    }

    provide('potions', {
      potionOf,
      drink,
      hasFreeHand,
      healReadyAt: (who) => healLock.get(who.serial) ?? 0,
      enhancement,
      takingHold: (who) => holding.has(who.serial),
    } satisfies Potions);
  },
  "Potions: drunk for health, cures, strength, agility, stamina and sight in the dark, or lit and thrown; stronger from Age of Shadows on with Enhance Potions; from Mondain's Legacy on, invisibility, the darkglow and parasitic poisons, and the thrown conflagration and confusion blast potions.",
);
