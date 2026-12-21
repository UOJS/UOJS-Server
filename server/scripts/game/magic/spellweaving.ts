import {
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import { FIZZLES, transformationProblem } from './_guises.ts';
import { propertyOf } from '../items/_properties.ts';
import { spellDamageAgainst } from './_spell-focus.ts';
import { sparedByArea } from './_indirect.ts';
import { slays } from '../items/_slayers.ts';
import { sanctifySheet } from '../skills/bandaging.ts';
import type { Shape, Transformations } from './transformations.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Spellweaving, an arcanist's art, from Mondain's Legacy on.
 *
 * Only a player who has learnt it may cast it: the arcanists' quests teach it
 * (the quest engine calls `grant`), or staff give it. Without it every spell
 * of the art is refused (1073220). A creature casts it without. How a spell
 * of it is cast (Spellweaving's roll, its mana, no reagents, the hands kept
 * full) is the casting path's (magic.ts); what each does is here, and the
 * spells (game/spells/spellweaving) ask it.
 *
 * An arcanist's power is their Spellweaving and the strength of the arcane
 * focus they carry (on the cursor, or anywhere in the pack): read as the
 * casting begins, and for Arcane Empowerment, Dryad Allure and Wildfire again
 * as they take effect. A focus is made by Arcane Circle: two arcanists or
 * more standing on and beside the centre of a circle (an arcane circle, a
 * pentagram, an abbatoir, a bloody pentagram) weave one for each of them, as
 * strong as there are of them (five at most; six at the two places on the
 * lost lands where the arcanists gather), for an hour or more for each of
 * them and for the caster's skill. It is blessed, cannot be given away (put
 * anywhere but its owner's pack, it is gone) and fades when its time is up.
 * A spell is resisted by Resisting Spells against Spellweaving: half the time
 * when they are equal, two points of chance for each point between.
 *
 * - Gift of Renewal heals so much every two seconds (or cures poison),
 *   Immolating Weapon adds fire to each blow, Attune Weapon soaks up blows.
 * - Thunderstorm, Essence of Wind, Wildfire and Word of Death do harm;
 *   Thunderstorm and Essence of Wind slow those they catch.
 * - Nature's Fury, Summon Fey and Summon Fiend call creatures up; Dryad
 *   Allure charms a humanoid into service.
 * - Reaper Form and Ethereal Voyage are forms, shared with a necromancer's
 *   (transformations.ts): taking one undoes another.
 * - Gift of Life offers life again to the protected when they die; Arcane
 *   Empowerment makes the arcanist's spells, healing and summons stronger.
 *
 * Arcanists' scrolls are found on the peerless and the named of Mondain's
 * Legacy and a few creatures of its lands, sixteen of them (but none of the
 * two summonings), one in each of them alike.
 *
 * Offered to the rest of the game as "spellweaving".
 */

const SECOND = 1;
const FOCUS = 0x3155;
const CORPSE = 0x2006;
/** The centres of what an arcane circle may be cast on: a pentagram's, an abbatoir's, an arcane circle's, a bloody pentagram's four. */
export const CIRCLE_CENTRES: readonly number[] = [
  0x0fea, 0x1216, 0x307f, 0x1d10, 0x1d0f, 0x1d1f, 0x1d12,
];
/** Where the arcanists gather, on either Britannia: a circle there makes a focus one stronger. */
const GATHERINGS: readonly (readonly [number, number])[] = [
  [6267, 131],
  [6589, 178],
];
/** The arcanists' scrolls that are found: every spell's but the two summonings', by graphic. */
export const FOUND_SCROLLS: readonly number[] = Array.from(
  { length: 16 },
  (_, i) => 0x2d51 + i,
).filter((graphic) => graphic !== 0x2d57 && graphic !== 0x2d58);
/** Who carries arcanists' scrolls, by kind, and how many: the peerless, the named, and a few of Mondain's Legacy's creatures. */
export const SCROLL_CARRIERS: Readonly<Record<string, readonly [number, number]>> = {
  dreadhorn: [1, 3],
  ladymelisande: [0, 1],
  monstrousinterredgrizzle: [1, 6],
  shimmeringeffusion: [1, 6],
  travesty: [1, 6],
  abscess: [1, 2],
  ilhenir: [1, 3],
  tangle: [1, 3],
  putrefier: [0, 2],
  crystallatticeseeker: [0, 2],
  crystalvortex: [0, 2],
  unfrozenmummy: [0, 2],
  ...Object.fromEntries(
    [
      'coil',
      'flurry',
      'gnaw',
      'grim',
      'grobu',
      'guile',
      'irk',
      'ladyjennifyr',
      'ladylissith',
      'ladymarai',
      'ladysabrix',
      'lurg',
      'malefic',
      'masterjonath',
      'mastermikael',
      'mastertheophilus',
      'meraktus',
      'miasma',
      'mistral',
      'mougguur',
      'pyre',
      'reddeath',
      'saliva',
      'silk',
      'sirpatrick',
      'spite',
      'swoop',
      'szavetra',
      'thrasher',
      'changeling',
      'crystaldaemon',
      'crystalhydra',
      'crystalwisp',
      'fetidessence',
      'hydra',
      'mldryad',
      'insanedryad',
      'interredgrizzle',
      'minotaur',
      'minotaurcaptain',
      'minotaurgeneral',
      'minotaurscout',
      'satyr',
      'troglodyte',
      'virulent',
    ].map((kind) => [kind, [0, 1] as const]),
  ),
};
/** Humanoids no Dryad Allure can charm, by kind. */
const ALLURE_IMMUNE = new Set([
  'barracoon',
  'graygoblinmagerenowned',
  'greengoblinalchemistrenowned',
  'lurg',
  'mastertheophilus',
  'rakktavirenowned',
  'tikitavirenowned',
  'vitavirenowned',
]);
const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];

interface Combat {
  damage(target: Being, amount: number, from?: Being): void;
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
}
interface Pets {
  summon(
    caster: Being,
    kind: string,
    seconds: number,
    options?: { wild?: boolean; at?: Spot },
  ): Creature | undefined;
  adopt(
    pet: Creature,
    master: Being | number,
    loyalty?: number,
    id?: number,
    terms?: { allured?: boolean },
  ): void;
  handsFull(master: Being): number;
  readonly hands: number;
  isBonded(creature: Being): boolean;
  isFriend(pet: Being, who: Being): boolean;
  resurrectPet(pet: Being, by: Being): boolean;
}
interface Houses {
  befriends(by: Being, house: number): boolean;
}

/** What is on someone for now, by the art: for staff to see. */
export interface Woven {
  name: string;
  /** Seconds left, where it runs out. */
  seconds?: number;
  /** How much: the heal of a round, the fire of a blow, the shielding left, the bonus. */
  amount?: number;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);
/** Spellweaving divided by twenty-four, whole: the steps most of the art grows by. */
const steps = (who: Being): number => Math.trunc(who.skill('Spellweaving') / 24);

export default system(
  'spellweaving',
  ({
    engine,
    shard,
    provide,
    use,
    every,
    forbid,
    adjust,
    on,
    onDeath,
    onLogin,
    onLogout,
    onHarm,
    onGearChange,
  }) => {
    const now = (): number => engine.now();
    /** The icons by the status bar (game/combat/buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const combat = (): Combat | undefined => use<Combat>('combat');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const transformations = (): Transformations | undefined =>
      use<Transformations>('transformations');

    // ---- learning -------------------------------------------------------------

    const learned = (who: Being): boolean => who.saved['spellweaving'] === true;

    /**
     * Teaches someone the art, by their Being or (out of the game) their
     * serial: the quest engine's at the end of the arcanists' quests, and
     * staff's. False if there is no such character or they knew it already.
     */
    function grant(who: Being | number, by?: string): boolean {
      return setLearned(who, true, by);
    }
    /** Takes the art from someone: staff's. False if they did not know it. */
    function revoke(who: Being | number, by?: string): boolean {
      return setLearned(who, false, by);
    }
    function setLearned(who: Being | number, on: boolean, by: string | undefined): boolean {
      const online = typeof who === 'number' ? shard.being(who) : who;
      const serial = typeof who === 'number' ? who : who.serial;
      const books = online?.isPlayer ? undefined : engine.character(serial);
      const was = online?.isPlayer ? learned(online) : books?.saved['spellweaving'] === true;
      if (!online?.isPlayer && !books) return false;
      if (was === on) return false;
      if (online?.isPlayer) online.save('spellweaving', on ? true : undefined);
      else books?.save('spellweaving', on ? true : undefined);
      shard.emit(on ? 'learned' : 'forgotten', {
        serial,
        name: online?.name ?? books?.name ?? '',
        ...(by ? { by } : {}),
      });
      return true;
    }

    // ---- the arcane focus -----------------------------------------------------

    /** Someone's focus: the one on their cursor, else the first in their pack, however deep. */
    function focusThing(who: Being): Thing | undefined {
      const held = who.held;
      if (held?.exists && held.graphic === FOCUS) return held;
      const pack = who.pack;
      if (!pack) return undefined;
      const search = (container: Thing): Thing | undefined => {
        for (const thing of container.contents()) {
          if (thing.graphic === FOCUS) return thing;
          if (thing.isContainer) {
            const found = search(thing);
            if (found) return found;
          }
        }
        return undefined;
      };
      return search(pack);
    }
    /** The strength of someone's focus: nothing without one. */
    const focusOf = (who: Being): number => {
      const focus = focusThing(who);
      const own = focus ? Math.max(0, Number(focus.data['strength'] ?? 0)) : 0;
      // From Time of Legends the Spellweaving mastery lends a point more for each level, to six (game/skills/masteries.ts).
      const lent = masteryFocus(who);
      return lent > 0 ? Math.min(6, own + lent) : own;
    };
    const masteryFocus = (who: Being): number =>
      use<{ focusBonus?(who: Being): number }>('masteries')?.focusBonus?.(who) ?? 0;
    const secondsLeft = (focus: Thing): number =>
      Math.max(0, Math.trunc((Number(focus.data['expires'] ?? 0) - Date.now()) / 1000));
    /** "Arcane Focus will expire in ~2_val~ seconds!" */
    const tellLeft = (who: Being, focus: Thing): void =>
      who.tellCliloc(1072516, undefined, { args: `#1032629\t${secondsLeft(focus)}` });

    /** Gives someone a new focus, or renews theirs (the new always takes the place of the old). */
    function giveFocus(to: Being, seconds: number, strength: number): void {
      const kept = focusThing(to);
      const expires = Date.now() + seconds * 1000;
      if (kept) {
        to.tellCliloc(1072828); // Your arcane focus is renewed.
        kept.set('strength', strength);
        kept.set('expires', expires);
        tellLeft(to, kept);
        return;
      }
      const made = to.pack?.add('arcane focus');
      if (!made) return;
      made.set('blessed', true);
      made.set('strength', strength);
      made.set('expires', expires);
      tellLeft(to, made);
      to.tellCliloc(1072740); // An arcane focus appears in your backpack.
    }

    /** Checks each player's focus: gone once its time is up, its tooltip's lifespan kept fresh otherwise. */
    function checkFocus(who: Being): void {
      const focus = focusThing(who);
      if (!focus) return;
      if (Number(focus.data['expires'] ?? 0) <= Date.now()) {
        who.tellCliloc(1072515, undefined, { args: '#1032629' }); // The ~1_name~ expired...
        engine.soundAt({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x201);
        focus.remove();
      } else focus.set('shown', secondsLeft(focus));
    }
    every(5, () => {
      for (const who of shard.players()) checkFocus(who);
    });
    onLogin((who) => checkFocus(who));

    /** A focus is not to be passed on: put anywhere but its owner's pack, it is gone. */
    const DISAPPEARS = 'Your arcane focus disappears.'; // 1073480
    const vanish = (by: Being, thing: Thing): string | undefined => {
      if (thing.graphic !== FOCUS || !by.isPlayer || by.isStaff) return undefined;
      engine.later(0, () => thing.exists && thing.remove());
      return DISAPPEARS;
    };
    forbid('drop', (by, thing) => vanish(by, thing));
    forbid('put', (by, { thing, into }) =>
      'graphic' in into && by.pack && into.serial === by.pack.serial
        ? undefined
        : vanish(by, thing),
    );
    forbid('trade', (by, { thing }) => thing && vanish(by, thing));

    // ---- shared rules ---------------------------------------------------------

    /** Whether a target shrugs an arcanist's spell off: half the time at equal skill, two points of chance for each point between. */
    function resisted(caster: Being, target: Being): boolean {
      const chance =
        (50 + 2 * (target.skill('Resisting Spells') - caster.skill('Spellweaving'))) / 100;
      if (chance <= 0) return false;
      if (chance >= 1) return true;
      return chance >= Math.random();
    }

    /** Everyone a spell about a spot catches: alive, not the caster, in the caster's sight, and someone they may fight. */
    function caught(caster: Being, at: Spot, range: number): Being[] {
      return engine.beingsNear({ map: caster.map, ...at }, range).filter(
        (who) =>
          !who.dead &&
          !who.is(caster) &&
          !who.invulnerable &&
          !(who.hidden && who.staffRank > caster.staffRank) &&
          engine.forbidden('harm', caster, who) === undefined &&
          // The caster's own are passed over (_indirect.ts).
          !sparedByArea(caster, who) &&
          caster.lineTo(who) &&
          (combat()?.canFight(caster, who) ?? true),
      );
    }

    /** A spell's harm on someone, at once: the blame, what lessens a spell's harm, then their resistances to its kinds. */
    function spellHarm(
      caster: Being,
      target: Being,
      amount: number,
      kinds: Partial<Record<ResistKind, number>>,
    ): void {
      engine.harmed(caster, target);
      const harm = Math.max(0, Math.floor(engine.adjusted('spellDamage', caster, target, amount)));
      if (harm > 0) combat()?.harm(target, harm, kinds, caster);
      if (!target.dead && !target.gone && !target.fighting) target.attack(caster);
    }

    /** Spell Damage Increase, held to fifteen from one player against another (thirty for an arcanist who keeps to Spellweaving, from High Seas' Publish 71). */
    const sdiOn = (caster: Being, target: Being): number =>
      spellDamageAgainst(
        engine.era,
        caster,
        target,
        'Spellweaving',
        propertyOf(caster, 'spellDamage'),
      );

    /** Lays properties on someone under a name, or takes them away. */
    const lay = (who: Being, name: string, laid: Record<string, number> | undefined): void => {
      if (laid) who.data[`laid ${name}`] = laid;
      else delete who.data[`laid ${name}`];
      who.recomputeStats();
    };

    /** Why a form cannot be taken now, if it cannot: a sigil, Polymorph, a disguise kit, Animal Form (_guises.ts). */
    function formProblem(caster: Being): string | undefined {
      const problem = transformationProblem(caster);
      if (problem !== FIZZLES) return problem;
      // Under Incognito the weaving comes to nothing.
      caster.sound(0x1d6);
      return ' ';
    }

    // ---- Arcane Circle --------------------------------------------------------

    /** Whether someone stands on the centre of a circle, at the height of its top. */
    const onCircle = (who: Being): boolean =>
      engine
        .surfacesAt({ map: who.map, x: who.x, y: who.y, z: who.z })
        .some((graphic) => CIRCLE_CENTRES.includes(graphic));
    /** The arcanists who would weave: the caster, and each player beside them who has learnt the art, whom they may help, within twenty points of their skill. */
    function arcanists(caster: Being): Being[] {
      const skill = caster.skill('Spellweaving');
      return [
        caster,
        ...engine
          .beingsNear({ map: caster.map, x: caster.x, y: caster.y, z: caster.z }, 1)
          .filter(
            (other) =>
              !other.is(caster) &&
              other.isPlayer &&
              !other.dead &&
              learned(other) &&
              engine.forbidden('help', caster, other) === undefined &&
              Math.abs(skill - other.skill('Spellweaving')) <= 20,
          ),
      ];
    }
    function circleProblem(caster: Being): string | undefined {
      if (!onCircle(caster))
        return 'You must be standing on an arcane circle, pentagram or abbatoir to use this spell.'; // 1072705
      // From Time of Legends a Spellweaving master may weave alone.
      if (arcanists(caster).length < 2 && masteryFocus(caster) <= 0)
        return 'There are not enough spellweavers present to create an Arcane Focus.'; // 1080452
      return undefined;
    }
    function arcaneCircle(caster: Being): void {
      engine.glow(caster, 0x3779, 10, 20, 0x5c0);
      const weavers = arcanists(caster);
      const hours = Math.max(1, steps(caster)) + Math.min(6, weavers.length);
      const gathering =
        caster.map <= 1 && GATHERINGS.some(([x, y]) => caster.x === x && caster.y === y);
      // Each weaver counts one, a Spellweaving master their level (Time of Legends).
      const strength = Math.min(
        gathering ? 6 : 5,
        weavers.reduce((total, one) => total + Math.max(1, masteryFocus(one)), 0),
      );
      for (const one of weavers) giveFocus(one, hours * 3600, strength);
    }

    // ---- Gift of Renewal ------------------------------------------------------

    const renewals = new Map<number, { caster: number; hits: number; stop: () => void }>();
    /** Each caster's own: running, or not to be cast again until when. */
    const renewing = new Map<number, number>();

    function renewalProblem(caster: Being, target: Being): string | undefined {
      if (renewals.has(target.serial)) return 'This spell is already in effect.'; // 501775
      if ((renewing.get(caster.serial) ?? 0) > now()) return 'You must wait before trying again.'; // 501789
      return undefined;
    }
    function giftOfRenewal(caster: Being, target: Being, focus: number): void {
      engine.glow(caster, 0x374a, 10, 20, 0x5c9);
      if (target.poisoned) return void target.cure(caster);
      const hits = 5 + steps(caster) + focus;
      const seconds = 30 + focus * 10;
      let stopped = false;
      const stop = (): boolean => {
        if (stopped) return false;
        stopped = true;
        renewals.delete(target.serial);
        icons()?.hide(target, 'gift of renewal');
        // The caster may weave another a minute after this one ends.
        renewing.set(caster.serial, now() + 60);
        return true;
      };
      renewals.set(target.serial, { caster: caster.serial, hits, stop: () => void stop() });
      renewing.set(caster.serial, Number.POSITIVE_INFINITY);
      icons()?.show(target, 'gift of renewal', { seconds, args: [hits] });
      const round = (): void => {
        if (stopped) return;
        if (target.gone || target.dead) return void stop();
        if (target.hits < target.hitsMax) {
          const before = target.hits;
          target.heal(healBonus(caster, hits));
          // From High Seas' Publish 82, aggression against the creatures the healed is fighting (game/law/crime.ts).
          use<{ healed(healer: Being, patient: Being, amount: number): void }>('law')?.healed(
            caster,
            target,
            target.hits - before,
          );
          engine.glow(target, 0x376a, 9, 32, 0);
        }
        engine.later(2, round);
      };
      engine.later(2, round);
      engine.later(seconds, () => {
        if (!stop() || target.gone) return;
        target.sound(0x455);
        target.tellCliloc(1075071); // The Gift of Renewal has faded.
      });
    }

    // ---- Immolating Weapon ----------------------------------------------------

    const immolating = new Map<number, { weapon: number; damage: number; until: number }>();
    function stopImmolating(who: Being): void {
      const entry = immolating.get(who.serial);
      if (!entry) return;
      immolating.delete(who.serial);
      icons()?.hide(who, 'immolating weapon');
      if (!who.gone) who.sound(0x27);
      shard.thing(entry.weapon)?.set('immolated', undefined);
    }
    /** A melee weapon in hand, for a player: what Immolating Weapon needs. */
    const meleeWeapon = (who: Being): Thing | undefined =>
      who.weapon.thing && !who.weapon.ranged ? who.weapon.thing : undefined;
    const immolateProblem = (caster: Being): string | undefined =>
      caster.isPlayer && !meleeWeapon(caster)
        ? 'You must be wielding a weapon to use this ability!' // 1060179
        : undefined;
    function immolatingWeapon(caster: Being, focus: number): void {
      const weapon = caster.weapon.thing;
      if (caster.isPlayer && !meleeWeapon(caster)) return caster.tellCliloc(1060179);
      caster.sound(0x5ca);
      engine.glow(caster, 0x36bd, 20, 10, 0);
      if (!weapon) return;
      const entry = immolating.get(caster.serial);
      // Cast again on the same weapon, it is neither stronger nor longer.
      if (entry?.weapon === weapon.serial) return;
      if (entry) stopImmolating(caster);
      const seconds = 10 + steps(caster) + focus;
      const until = now() + seconds;
      const damage = 5 + steps(caster) + focus;
      immolating.set(caster.serial, { weapon: weapon.serial, damage, until });
      weapon.set('immolated', true);
      // From High Seas' Publish 80, its icon says the fire each blow adds, until it ends.
      icons()?.show(caster, 'immolating weapon', { args: [damage] });
      engine.later(seconds, () => {
        if (immolating.get(caster.serial)?.until === until) stopImmolating(caster);
      });
    }
    /** A blow of an immolated weapon: its fire, once. */
    function blowLanded(attacker: Being, target: Being, weapon: Weapon): void {
      const entry = immolating.get(attacker.serial);
      if (!entry || weapon.thing?.serial !== entry.weapon || target.dead) return;
      combat()?.harm(target, entry.damage, { fire: 100 }, attacker);
    }
    onGearChange((who) => {
      const entry = immolating.get(who.serial);
      if (entry && !who.inHands.some((thing) => thing.serial === entry.weapon)) stopImmolating(who);
    });
    const immolated = (thing: Thing): boolean =>
      [...immolating.values()].some((entry) => entry.weapon === thing.serial);

    // ---- Attune Weapon --------------------------------------------------------

    const attuned = new Map<number, { left: number; until: number }>();
    const attuneWait = new Map<number, number>();
    function attuneProblem(caster: Being): string | undefined {
      if (attuned.has(caster.serial)) return 'This spell is already in effect.'; // 501775
      // From Time of Legends, not while embraced by Spirituality.
      if (use<{ shieldOf(who: Being): unknown }>('virtues')?.shieldOf(caster))
        return 'You may not cast Attunement whilst a Spirituality Shield is active!'; // 1156040
      if ((attuneWait.get(caster.serial) ?? 0) > now())
        return 'You must wait before casting that spell again.'; // 1075124
      return undefined;
    }
    function stopAttuned(who: Being, tell: boolean): void {
      if (!attuned.delete(who.serial)) return;
      icons()?.hide(who, 'attune weapon');
      if (tell && !who.gone) {
        who.tellCliloc(1075126); // Your attunement fades.
        who.sound(0x1f8);
      }
      attuneWait.set(who.serial, now() + 120);
    }
    function attuneWeapon(caster: Being, focus: number): void {
      caster.sound(0x5c3);
      engine.glow(caster, 0x3728, 1, 13, 0);
      engine.glow(caster, 0x3779, 1, 15, 0);
      const skill = caster.skill('Spellweaving');
      const left = Math.trunc(18 + ((skill - 10) / 10) * 3 + focus * 6);
      const seconds = 60 + focus * 12;
      const until = now() + seconds;
      attuned.set(caster.serial, { left, until });
      attuneWait.set(caster.serial, Number.POSITIVE_INFINITY);
      icons()?.show(caster, 'attune weapon', { seconds, args: [left] });
      engine.later(seconds, () => {
        if (attuned.get(caster.serial)?.until === until) stopAttuned(caster, true);
      });
    }
    /**
     * The harm of a blow, as it is about to land, is soaked up by an attunement: marked when the blow is reckoned (after
     * resistances), taken off as it is dealt.
     */
    const pendingBlow = new Map<number, number>();
    adjust('damage', (attacker, target, damage) => {
      if (attuned.has(target.serial)) pendingBlow.set(target.serial, attacker.serial);
      return damage;
    });
    adjust('harm', (target, from, damage) => {
      const blow = pendingBlow.get(target.serial);
      if (blow === undefined) return damage;
      pendingBlow.delete(target.serial);
      const shield = attuned.get(target.serial);
      if (!shield || !from || from.serial !== blow || damage <= 0) return damage;
      const absorbed = Math.min(damage, shield.left);
      shield.left -= absorbed;
      target.tellCliloc(1075127, undefined, { args: `${absorbed}\t${shield.left}` }); // ~1_damage~ point(s) of damage have been absorbed. A total of ~2_remaining~ point(s) of shielding remain.
      if (shield.left <= 0) stopAttuned(target, true);
      // What shielding is left, on its icon.
      else
        icons()?.show(target, 'attune weapon', {
          seconds: shield.until - now(),
          args: [shield.left],
        });
      return damage - absorbed;
    });

    // ---- Thunderstorm and Essence of Wind -------------------------------------

    const slowed = new Map<number, number>();
    const winded = new Map<number, number>();
    function thunderstorm(caster: Being, focus: number): void {
      caster.sound(0x5ce);
      const damage = Math.max(11, 10 + steps(caster)) + focus;
      const seconds = 5 + focus;
      for (const target of caught(caster, caster, 3 + focus)) {
        const wasCasting = target.casting || target.aiming;
        spellHarm(caster, target, Math.trunc((damage * (100 + sdiOn(caster, target))) / 100), {
          energy: 100,
        });
        engine.glow(target, 0x1b6c, 10, 10, 0);
        // A spell the storm broke leaves its caster slower to recover, unless they resist.
        if (wasCasting && !target.casting && !target.aiming && !resisted(caster, target)) {
          const until = now() + seconds;
          slowed.set(target.serial, until);
          lay(target, 'thunderstorm', { castRecovery: -6 });
          icons()?.show(target, 'thunderstorm', { seconds, args: [6] });
          engine.later(seconds, () => {
            if (slowed.get(target.serial) !== until) return;
            slowed.delete(target.serial);
            if (!target.gone) lay(target, 'thunderstorm', undefined);
          });
        }
      }
    }
    function essenceOfWind(caster: Being, focus: number): void {
      caster.sound(0x5c6);
      const damage = 10 + focus + Math.max(steps(caster), 1);
      const seconds = steps(caster) + focus;
      for (const target of caught(caster, caster, 5 + focus)) {
        spellHarm(caster, target, damage, { cold: 100 });
        // Unless they resist (and nothing is said if they do), slower to cast and to swing.
        if (resisted(caster, target) || seconds <= 0) continue;
        const until = now() + seconds;
        winded.set(target.serial, until);
        lay(target, 'essence of wind', {
          castSpeed: -(focus + 1),
          swingSpeed: -2 * (focus + 1),
        });
        icons()?.show(target, 'essence of wind', { seconds, args: [focus + 1, 2 * (focus + 1)] });
        engine.later(seconds, () => {
          if (winded.get(target.serial) !== until) return;
          winded.delete(target.serial);
          if (!target.gone) lay(target, 'essence of wind', undefined);
        });
      }
    }

    // ---- Nature's Fury, Summon Fey, Summon Fiend ------------------------------

    const freeHands = (caster: Being): number =>
      (pets()?.hands ?? 5) - (pets()?.handsFull(caster) ?? 0);
    function furyProblem(caster: Being, at: Spot): string | undefined {
      const spot = { map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z };
      const house = engine.houseAt(spot);
      // In a house of which the caster is no friend, nothing comes of it, and nothing is said.
      if (house && !use<Houses>('houses')?.befriends(caster, house.serial)) return ' ';
      if (engine.standableZ(spot) === undefined) return 'That location is blocked.'; // 501942
      if (engine.placeAt(spot)?.guarded) return 'You cannot cast this in town!'; // 500946
      return undefined;
    }
    function naturesFury(caster: Being, at: Spot, focus: number): void {
      const spot = { map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z };
      const z = engine.standableZ(spot);
      if (z === undefined) return;
      const seconds = caster.skill('Spellweaving') / 24 + 25 + focus * 2;
      const fury = pets()?.summon(caster, 'nature fury', seconds, {
        wild: true,
        at: { x: spot.x, y: spot.y, z },
      });
      if (!fury) return;
      fury.sound(0x5cb);
      // Its sting grows by a point every five seconds, until its least is past twenty.
      let more = 0;
      const grow = (): void => {
        if (fury.gone || fury.dead || 6 + more > 20) return;
        more++;
        fury.setBoost({ ...(fury.boost ?? {}), damage: more });
        engine.later(5, grow);
      };
      engine.later(5, grow);
    }
    function summonArcane(caster: Being, kind: string, sound: number, focus: number): void {
      const seconds = (caster.skill('Spellweaving') / 24 + focus * 2) * 60;
      const count = Math.min(1 + focus, freeHands(caster));
      for (let i = 0; i < count; i++) {
        const made = pets()?.summon(caster, kind, seconds);
        if (!made) break;
        made.sound(sound);
      }
    }

    // ---- the forms: Reaper Form and Ethereal Voyage ---------------------------

    const voyageWait = new Map<number, number>();
    /** Each Ethereal Voyage's own mark, so that its timer ends it and nothing after it. */
    const voyages = new Map<number, number>();
    let voyageMarks = 0;
    function voyageProblem(caster: Being): string | undefined {
      if (transformations()?.formOf(caster) === 'ethereal voyage')
        return 'This spell is already in effect.'; // 501775
      if ((voyageWait.get(caster.serial) ?? 0) > now())
        return 'You must wait before casting that spell again.'; // 1075124
      if (caster.fighting) return 'You cannot cast Ethereal Voyage while you are in combat.'; // 1072586
      return formProblem(caster);
    }
    /** Takes a form or, if it is the one already taken, undoes it. True if it was taken. */
    function toggle(caster: Being, shape: Shape): boolean {
      const shared = transformations();
      if (!shared) return false;
      if (shared.formOf(caster) === shape.key) {
        shared.undo(caster);
        engine.glow(caster, 0x3728, 1, 13, 0xfa);
        return false;
      }
      shared.take(caster, shape);
      return true;
    }
    function reaperForm(caster: Being, focus: number): void {
      const more = 5 + focus;
      const taken = toggle(caster, {
        key: 'reaper form',
        source: 'arcane form',
        body: 0x11d,
        resists: { fire: -25, physical: more, cold: more, poison: more, energy: more },
        laid: { swingSpeed: 10 + focus, spellDamage: 10 + focus },
        unseats: true,
        sound: 0x1ba,
        // From High Seas' Publish 80, its icon: swing speed and spell damage more, the four resistances more, fire less.
        icons: [
          { kind: 'reaper form', args: [10 + focus, 10 + focus, more, more, more, more, 25] },
        ],
        // A reaper walks until Stygian Abyss (whose publish of April 2010 let it run): told to the client as the form is taken, and again as it ends.
        ended: (_serial, who) => who?.setSpeed('normal'),
      });
      if (taken && !engine.era.atLeast('sa')) caster.setSpeed('walk');
    }
    function etherealVoyage(caster: Being, focus: number): void {
      const mark = ++voyageMarks;
      const taken = toggle(caster, {
        key: 'ethereal voyage',
        source: 'arcane form',
        body: 0x302,
        hue: 0x48f,
        unseats: true,
        sound: 0x5c8,
        ended: (serial, who) => {
          if (voyages.get(serial) === mark) voyages.delete(serial);
          if (who) icons()?.hide(who, 'ethereal voyage');
          who?.tellCliloc(1074771); // You are no longer under the effects of Ethereal Voyage.
          // Not to be cast again for five minutes after it ends.
          voyageWait.set(serial, now() + 300);
        },
      });
      if (!taken) return;
      voyages.set(caster.serial, mark);
      voyageWait.set(caster.serial, Number.POSITIVE_INFINITY);
      caster.tellCliloc(1074770); // You are now under the effects of Ethereal Voyage.
      const seconds = 12 + steps(caster) + focus * 2;
      icons()?.show(caster, 'ethereal voyage', { seconds });
      engine.later(seconds, () => {
        // Its own timer ends this voyage only, never a later form.
        if (voyages.get(caster.serial) === mark) transformations()?.undo(caster);
      });
    }
    const voyaging = (who: Being): boolean => transformations()?.formOf(who) === 'ethereal voyage';
    // A creature does not set upon a voyager it is not fighting already.
    forbid('harm', (by, target) =>
      !by.isPlayer && voyaging(target) && !by.fighting?.is(target) ? ' ' : undefined,
    );
    // Any aggressive act ends the voyage.
    onHarm((attacker) => {
      if (voyaging(attacker)) transformations()?.undo(attacker);
    });
    // A reaper walks (until Stygian Abyss), told again as they come back into the game.
    onLogin((who) => {
      if (transformations()?.formOf(who) === 'reaper form' && !engine.era.atLeast('sa'))
        who.setSpeed('walk');
    });

    // ---- Wildfire -------------------------------------------------------------

    /** Who Wildfire has burnt in the last second, by serial, and until when. */
    const burnt = new Map<number, number>();
    function wildfire(caster: Being, at: Spot): void {
      const level = focusOf(caster);
      const skill = caster.skill('Spellweaving');
      const tiles = 5 + level;
      const damage = 10 + Math.trunc(Math.max(1, skill / 24)) + level;
      const seconds = Math.trunc(Math.max(1, skill / 24)) + level;
      const map = caster.map;
      const burnsAt = (spot: Spot): boolean =>
        engine.houseAt({ map, ...spot }) === undefined &&
        !engine.placeAt({ map, ...spot })?.guarded;
      const fireAt = (x: number, y: number, lasting: number): void => {
        if (lasting <= 0) return;
        const z = engine.standableZ({ map, x, y });
        if (z === undefined || !burnsAt({ x, y, z })) return;
        engine.conjure(
          Math.random() < 0.5 ? 0x398c : 0x3996,
          { map, x, y, z },
          { kind: 'wildfire', by: caster, magery: 0, blocks: false },
          lasting,
        );
      };
      for (const dx of [-tiles, 0, tiles])
        for (const dy of [-tiles, 0, tiles])
          if (dx !== 0 || dy !== 0) fireAt(at.x + dx, at.y + dy, seconds);
      engine.soundAt({ map, ...at }, 0x5cf);
      let left = seconds;
      const burn = (): void => {
        if (caster.gone || left <= 0) return;
        left--;
        const t = now();
        for (const [serial, until] of burnt) if (until <= t) burnt.delete(serial);
        const targets = caught(caster, at, tiles).filter(
          (who) =>
            !burnt.has(who.serial) &&
            engine.houseAt({ map: who.map, x: who.x, y: who.y, z: who.z }) === undefined,
        );
        for (const target of targets) {
          engine.harmed(caster, target);
          fireAt(target.x, target.y, left);
          engine.soundAt({ map: target.map, x: target.x, y: target.y, z: target.z }, 0x5cf);
          let sdi = propertyOf(caster, 'spellDamage') / 100;
          if (target.isPlayer) sdi = Math.min(sdi, 0.15);
          let harm = damage + Math.trunc(damage * sdi);
          if (targets.length > 1) harm = Math.trunc(harm / Math.min(3, targets.length));
          combat()?.harm(target, harm, { fire: 100 }, caster);
          burnt.set(target.serial, t + SECOND);
        }
        if (left > 0) engine.later(1, burn);
      };
      engine.later(1, burn);
    }

    // ---- Dryad Allure ---------------------------------------------------------

    /** Whether a creature may be charmed: a humanoid, no paragon, nobody's pet, not summoned, not one that cannot be. */
    const charmable = (target: Being): boolean =>
      !target.isPlayer &&
      target.data['paragon'] !== true &&
      !(target.masterSerial !== undefined && target.data['allured'] !== true) &&
      !target.summoned &&
      !ALLURE_IMMUNE.has(target.kind) &&
      slays('repond', target.kind.replace(/[^a-z0-9]/gi, '').toLowerCase(), (era) =>
        engine.era.atLeast(era),
      );
    function allureProblem(caster: Being, target: Being): string | undefined {
      if (!charmable(target)) return 'You cannot charm that!'; // 1074379
      if ((pets()?.handsFull(caster) ?? 0) + 3 > (pets()?.hands ?? 5))
        return 'You have too many followers to control that creature.'; // 1049607
      if (target.data['allured'] === true)
        return 'This humanoid is already controlled by someone else.'; // 1074380
      return undefined;
    }
    function dryadAllure(caster: Being, target: Being): void {
      const creature = engine.creatures().find((one) => one.serial === target.serial);
      if (!creature) return;
      const chance = caster.skill('Spellweaving') / 150 + focusOf(caster) / 50;
      if (chance > Math.random()) {
        creature.stopFighting();
        if (caster.fighting?.is(creature)) {
          caster.setFighting(undefined);
          caster.setWarMode(false);
        }
        pets()?.adopt(creature, caster, undefined, undefined, { allured: true });
        creature.sound(0x5c4);
        for (const thing of creature.pack?.contents() ?? []) thing.remove();
        caster.tellCliloc(1074377); // You allure the humanoid to follow and protect you.
      } else {
        creature.sound(0x5c5);
        creature.attack(caster);
        caster.tellCliloc(1074378); // The humanoid becomes enraged by your charming attempt and attacks you.
      }
    }

    // ---- Word of Death --------------------------------------------------------

    function wordOfDeath(caster: Being, target: Being, focus: number): void {
      target.sound(0x211);
      engine.glow(target, 0x3779, 1, 30, 0);
      const weak = !target.isPlayer && target.hits / Math.max(1, target.hitsMax) < 0.05 * focus;
      const skill = Math.trunc(caster.skill('Spellweaving'));
      let damage = weak ? 300 : between(Math.trunc(skill / 5), Math.trunc(skill / 3));
      damage = Math.trunc((damage * (100 + sdiOn(caster, target))) / 100);
      engine.harmed(caster, target);
      const harm = Math.max(0, Math.floor(engine.adjusted('spellDamage', caster, target, damage)));
      // Below the threshold, through every resistance; otherwise chaos, as one resistance at random.
      if (weak) combat()?.damage(target, harm, caster);
      else combat()?.harm(target, harm, { [KINDS[random(KINDS.length)]!]: 100 }, caster);
      if (!target.dead && !target.gone && !target.fighting) target.attack(caster);
    }

    // ---- Gift of Life ---------------------------------------------------------

    const gifts = new Map<number, { caster: number; scalar: number; until: number }>();
    function lifeProblem(caster: Being, target: Being): string | undefined {
      // Cast on the dead, nothing comes of it.
      if (target.dead) return ' ';
      if (
        !target.is(caster) &&
        !(target.masterSerial === caster.serial && pets()?.isBonded(target))
      )
        return 'You may only cast this spell on yourself or a bonded pet.'; // 1072077
      if (gifts.has(target.serial)) return 'This spell is already in effect.'; // 501775
      return undefined;
    }
    function endGift(who: Being | undefined, serial: number): void {
      if (!gifts.delete(serial)) return;
      if (who) icons()?.hide(who, 'gift of life');
      who?.tellCliloc(1074776); // You are no longer protected with Gift of Life.
    }
    function giftOfLife(caster: Being, target: Being, focus: number): void {
      caster.tellCliloc(target.is(caster) ? 1074774 : 1074775); // You weave powerful magic, protecting yourself (your pet) from death.
      target.sound(0x244);
      engine.glow(target, 0x3709, 1, 30, 0);
      engine.glow(target, 0x376a, 1, 30, 0);
      const seconds = (steps(caster) * 2 + focus) * 60;
      const until = now() + seconds;
      const scalar = (caster.skill('Spellweaving') / 2.4 + focus) / 100;
      gifts.set(target.serial, { caster: caster.serial, scalar, until });
      // Its icon stays through death, which is what it is for.
      icons()?.show(target, 'gift of life', { seconds });
      engine.later(seconds, () => {
        if (gifts.get(target.serial)?.until === until)
          endGift(shard.being(target.serial), target.serial);
      });
    }
    /** Within a player's view: what a protected pet's master or friend must be. */
    const inView = (a: Being, b: Being): boolean =>
      a.map === b.map && a.distanceTo(b) <= 18 && a.connected;
    /** The protected have died: two to four seconds later, life is offered them, and the gift is spent. */
    function protectedDied(victim: Being): void {
      const gift = gifts.get(victim.serial);
      if (!gift) return;
      engine.later(between(2, 4), () => {
        const kept = gifts.get(victim.serial);
        if (!kept || kept.until !== gift.until) return;
        const who = shard.being(victim.serial);
        // Spent once it is offered, whether or not anyone takes it up.
        endGift(who, victim.serial);
        if (!who?.dead) return;
        if (who.isPlayer) {
          const healer = shard.being(kept.caster) ?? who;
          engine.offerResurrection(
            healer,
            who,
            () => {
              if (!engine.resurrect(who)) return;
              if (kept.scalar > 0) who.setHits(Math.max(1, Math.trunc(who.hitsMax * kept.scalar)));
            },
            { message: 'generic' },
          );
          return;
        }
        const master = who.master;
        const asked =
          master && inView(master, who)
            ? master
            : shard.players().find((one) => pets()?.isFriend(who, one) && inView(one, who));
        if (!asked) return;
        sanctifySheet(who.name).showThen(asked, (answer) => {
          if (answer?.pressed !== true || who.gone || !who.dead) return;
          if (!pets()?.resurrectPet(who, asked)) return;
          if (kept.scalar > 0) who.setHits(Math.max(1, Math.trunc(who.hitsMax * kept.scalar)));
        });
      });
    }
    // A bonded pet does not die as others do: it is told as a pet's death.
    on('pet.died', (data) => {
      const pet = data['pet'] as { serial?: number } | undefined;
      const who = pet?.serial !== undefined ? shard.being(pet.serial) : undefined;
      if (who) protectedDied(who);
    });

    // ---- Arcane Empowerment ---------------------------------------------------

    const empowered = new Map<number, { bonus: number; focus: number; until: number }>();
    const empowerProblem = (caster: Being): string | undefined =>
      empowered.has(caster.serial) ? 'This spell is already in effect.' : undefined; // 501775
    function arcaneEmpowerment(caster: Being): void {
      if (empowered.has(caster.serial)) return caster.tellCliloc(501775);
      caster.sound(0x5c1);
      const level = focusOf(caster);
      const seconds = 15 + steps(caster) + level * 2;
      const bonus = Math.floor(caster.skill('Spellweaving') / 12) + level * 5;
      const until = now() + seconds;
      empowered.set(caster.serial, { bonus, focus: level, until });
      lay(caster, 'arcane empowerment', { spellDamage: bonus + level });
      // Its icon: the bonus to spells and summons, and the ten more to healing.
      icons()?.show(caster, 'arcane empowerment', { seconds, args: [bonus, 10] });
      engine.later(seconds, () => {
        if (empowered.get(caster.serial)?.until !== until) return;
        empowered.delete(caster.serial);
        if (caster.gone) return;
        caster.sound(0x5c2);
        lay(caster, 'arcane empowerment', undefined);
      });
    }
    /** What a heal by someone comes to: under Arcane Empowerment, (10 + its bonus) per cent more. */
    function healBonus(healer: Being, amount: number): number {
      const on = empowered.get(healer.serial);
      return on ? Math.floor((1 + (10 + on.bonus) / 100) * amount) : amount;
    }
    /** What the hit points of what someone summons are multiplied by: under Arcane Empowerment, one and its bonus per cent. */
    const summonScalar = (caster: Being): number =>
      1 + (empowered.get(caster.serial)?.bonus ?? 0) / 100;
    /** How much harder what someone summoned is to dispel: ten for each point of the focus of their Empowerment. */
    const dispelBonus = (master: Being | undefined): number =>
      master ? 10 * (empowered.get(master.serial)?.focus ?? 0) : 0;

    // ---- death, leaving, and the scrolls ---------------------------------------

    onDeath((victim) => {
      renewals.get(victim.serial)?.stop();
      stopImmolating(victim);
      stopAttuned(victim, false);
      if (victim.isPlayer) protectedDied(victim);
      const corpseAt = (): Thing | undefined =>
        shard
          .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
          .filter((thing) => thing.graphic === CORPSE && engine.corpseOf(thing) === undefined)
          .at(-1);
      // A charmed humanoid leaves nothing on its body.
      if (victim.data['allured'] === true) {
        engine.later(0, () => {
          for (const thing of corpseAt()?.contents() ?? []) thing.remove();
        });
        return;
      }
      const carries = SCROLL_CARRIERS[victim.kind];
      if (!carries || victim.isPlayer || victim.summoned || victim.masterSerial !== undefined)
        return;
      const corpse = corpseAt();
      if (!corpse) return;
      const count = between(carries[0], carries[1]);
      for (let i = 0; i < count; i++) corpse.add(FOUND_SCROLLS[random(FOUND_SCROLLS.length)]!);
    });
    onLogout(({ serial }) => {
      // The weapon is no longer marked as burning, and an attunement cut short leaves its two minutes' wait, as one that ends does.
      const burning = immolating.get(serial);
      if (burning) shard.thing(burning.weapon)?.set('immolated', undefined);
      if (immolating.delete(serial)) {
        const who = shard.being(serial);
        if (who) icons()?.hide(who, 'immolating weapon');
      }
      if (attuned.delete(serial)) attuneWait.set(serial, now() + 120);
      renewals.get(serial)?.stop();
      empowered.delete(serial);
      slowed.delete(serial);
      winded.delete(serial);
    });

    /** What the art has on someone now, for staff: each effect by name, with what is left of it. */
    function woven(who: Being): Woven[] {
      const t = now();
      const left = (until: number): number => Math.max(0, Math.ceil(until - t));
      const list: Woven[] = [];
      const form = transformations()?.formOf(who);
      if (form === 'reaper form' || form === 'ethereal voyage')
        list.push({ name: form === 'reaper form' ? 'Reaper Form' : 'Ethereal Voyage' });
      const renewal = renewals.get(who.serial);
      if (renewal) list.push({ name: 'Gift of Renewal', amount: renewal.hits });
      const fire = immolating.get(who.serial);
      if (fire)
        list.push({ name: 'Immolating Weapon', seconds: left(fire.until), amount: fire.damage });
      const shield = attuned.get(who.serial);
      if (shield)
        list.push({ name: 'Attune Weapon', seconds: left(shield.until), amount: shield.left });
      const storm = slowed.get(who.serial);
      if (storm) list.push({ name: 'Thunderstorm', seconds: left(storm) });
      const wind = winded.get(who.serial);
      if (wind) list.push({ name: 'Essence of Wind', seconds: left(wind) });
      const gift = gifts.get(who.serial);
      if (gift) list.push({ name: 'Gift of Life', seconds: left(gift.until) });
      const power = empowered.get(who.serial);
      if (power)
        list.push({ name: 'Arcane Empowerment', seconds: left(power.until), amount: power.bonus });
      return list;
    }

    provide('spellweaving', {
      /** Whether Attune Weapon holds on someone (Spirituality is not embraced on them meanwhile, game/social/virtues.ts). */
      attuned: (who: Being) => attuned.has(who.serial),
      learned,
      grant,
      revoke,
      focusOf,
      focusThing,
      focusSeconds: (who: Being) => {
        const focus = focusThing(who);
        return focus ? secondsLeft(focus) : 0;
      },
      woven,
      resisted,
      healBonus,
      summonScalar,
      dispelBonus,
      blowLanded,
      immolated,
      formProblem,
      circleProblem,
      arcaneCircle,
      renewalProblem,
      giftOfRenewal,
      immolateProblem,
      immolatingWeapon,
      attuneProblem,
      attuneWeapon,
      thunderstorm,
      freeHands,
      furyProblem,
      naturesFury,
      summonArcane,
      reaperForm,
      voyageProblem,
      etherealVoyage,
      wildfire,
      essenceOfWind,
      allureProblem,
      dryadAllure,
      wordOfDeath,
      lifeProblem,
      giftOfLife,
      empowerProblem,
      arcaneEmpowerment,
    });
  },
  {
    about:
      "Spellweaving, an arcanist's art, from Mondain's Legacy on: who has learnt it, the arcane focus, and what its sixteen spells leave on people.",
    since: 'ml',
  },
);
