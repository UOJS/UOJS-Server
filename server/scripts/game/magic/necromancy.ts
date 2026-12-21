import {
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import { laidOf, propertyOf } from '../items/_properties.ts';
import { focusedOn, spellDamageAgainst } from './_spell-focus.ts';
import { slays } from '../items/_slayers.ts';
import { sparedByArea } from './_indirect.ts';
import type { Shape, Transformations } from './transformations.ts';
import { hideBuffs, type BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Necromancy, from Age of Shadows on.
 * How a necromancer's spell is cast (its skill, time, mana and reagents, the
 * karma it costs) is the casting path's (magic.ts); what each spell does is
 * here, with what it leaves on people, and the spells (game/spells/necromancy)
 * ask it. Its power is the caster's Spirit Speak, against the target's
 * Resisting Spells (less what Evil Omen takes off it).
 *
 * - Curses that last: Mind Rot (spells cost a quarter more for a player,
 *   twice as much for a creature), Evil Omen (the next harm a quarter more,
 *   or the next poison a level stronger, and Resisting Spells lower
 *   meanwhile), Corpse Skin (fire and poison resistance down, and a player's
 *   most of each by as much, cold and
 *   physical up), Strangle (poison, the more the more winded they are), Blood
 *   Oath (what the target does to the caster comes back to them), Pain Spike
 *   (harm through everything, given back after ten seconds).
 * - Curse Weapon: the caster's blows with their weapon give half their harm
 *   back as life, for a while.
 * - Forms: Horrific Beast (claws, mending, no other spells), Lich Form (mana,
 *   cold and poison against fire, and a hit point lost every two seconds),
 *   Vampiric Embrace (life from all harm done, stamina and mana, poison
 *   shrugged off, garlic and fire feared), Wraith Form (mana from all harm
 *   done, physical resistance, Recall without fail). Cast again, a form is
 *   undone. A form is one of those the transformations system keeps
 *   (transformations.ts), which an arcanist's share: taking one undoes any
 *   other.
 * - The raised: Animate Dead (a body becomes a servant by what it was and how
 *   famed, the caster's three at most, wasting away), Summon Familiar,
 *   Vengeful Spirit (a revenant that hunts one enemy). A horde minion is a
 *   pack animal that gathers what lies about (game/creatures/pack-animals.ts).
 * - Exorcism (from Samurai Empire on): for one with a
 *   grandmaster's Spirit Speak, within a champion spawn and eighteen tiles of
 *   its altar (forty-eight, both, from Mondain's Legacy on), every ghost
 *   within eighteen tiles of the altar whose body lies
 *   elsewhere (in or out of a dungeon where the ghost is not, or out of the
 *   lost lands they are in) is sent to the nearest shrine of its facet: not
 *   one of the caster's party, guild or allies, nor of their faction on
 *   Felucca. It costs no karma. Where the champion spawn is is asked as the
 *   spell is begun, not after its two seconds: the caster
 *   cannot step meanwhile.
 *
 * From Samurai Empire on, Spell Damage Increase counts for no more than
 * fifteen per cent in Poison Strike and Wither from one player against
 * another (Poison Strike is held to it as Wither is: a slip that left it
 * uncapped is not kept here);
 * and their harm, as a spell's, is lessened by Feint and Block as any
 * spell's is (Pain Spike's and Strangle's, which are dealt as other harm,
 * are not).
 *
 * From Mondain's Legacy on: Poison Strike's harm rolls from 32 to 40, not 36
 * to 40, and it takes two seconds to cast, not a second and a half (and so
 * costs more karma: game/spells/necromancy/poison-strike-ml.ts); Wither reaches four tiles, not
 * five; and Remove Curse breaks a Blood Oath as well (`breakOath`).
 *
 * Offered to the rest of the game as "necromancy".
 */

const FORMS = {
  'horrific beast': {
    body: 746,
    hue: 0,
    resists: {},
    laid: { regenHitsBonus: 20, damageIncrease: 25 },
    sound: 0x165,
  },
  'lich form': {
    body: 749,
    hue: 0,
    resists: { fire: -10, cold: 10, poison: 10 },
    laid: { regenMana: 13 },
    sound: 0x19c,
  },
  'vampiric embrace': {
    body: 0,
    hue: 0x847e,
    resists: { fire: -25 },
    laid: { regenStam: 15, regenMana: 3 },
    sound: 0x4b1,
  },
  'wraith form': {
    body: 0,
    hue: 0,
    resists: { physical: 15, fire: -5, energy: -5 },
    laid: {},
    sound: 0x17f,
  },
} as const;
export type Form = keyof typeof FORMS;
/** The skill each school's spells are cast with. */
const SCHOOL_SKILLS: Readonly<Record<string, string>> = {
  magery: 'Magery',
  necromancy: 'Necromancy',
  chivalry: 'Chivalry',
  bushido: 'Bushido',
  ninjitsu: 'Ninjitsu',
  spellweaving: 'Spellweaving',
  mysticism: 'Mysticism',
};
/** The spells a Horrific Beast may still cast: the forms. */
const FORM_SPELLS = new Set(['horrific beast', 'lich form', 'vampiric embrace', 'wraith form']);

/** What Animate Dead raises from a body, by what it was and how famed the caster is. */
const RAISED_DEFAULT: readonly (readonly [number, readonly string[]])[] = [
  [18000, ['lich lord']],
  [10000, ['flesh golem']],
  [5000, ['lich']],
  [3000, ['skeletal knight', 'bone knight']],
  [2000, ['mummy']],
  [1000, ['skeletal mage', 'bone magi']],
  [0, ['patchwork skeleton']],
];
const RAISED_DRAGONS: readonly (readonly [number, readonly string[]])[] = [
  [18000, ['skeletal dragon']],
  ...RAISED_DEFAULT.slice(1),
];
const RAISED_GROUPS: readonly {
  kinds: readonly string[];
  raised: readonly (readonly [number, readonly string[]])[];
}[] = [
  {
    kinds: [
      'dreadspider',
      'frostspider',
      'giantspider',
      'giantblackwidow',
      'blacksoleninfiltratorqueen',
      'blacksoleninfiltratorwarrior',
      'blacksolenqueen',
      'blacksolenwarrior',
      'blacksolenworker',
      'redsoleninfiltratorqueen',
      'redsoleninfiltratorwarrior',
      'redsolenqueen',
      'redsolenwarrior',
      'redsolenworker',
      'terathanavenger',
      'terathandrone',
      'terathanmatriarch',
      'terathanwarrior',
    ],
    raised: [[0, ['mound of maggots']]],
  },
  {
    kinds: ['horse', 'nightmare', 'firesteed', 'kirin', 'unicorn'],
    raised: [
      [10000, ['hell steed']],
      [0, ['skeletal mount']],
    ],
  },
  {
    kinds: [
      'bloodelemental',
      'earthelemental',
      'summonedearthelemental',
      'agapiteelemental',
      'bronzeelemental',
      'copperelemental',
      'dullcopperelemental',
      'goldenelemental',
      'shadowironelemental',
      'valoriteelemental',
      'veriteelemental',
      'poisonelemental',
      'fireelemental',
      'summonedfireelemental',
      'snowelemental',
      'airelemental',
      'summonedairelemental',
      'waterelemental',
      'toxicelemental',
    ],
    raised: [
      [5000, ['wailing banshee']],
      [0, ['wraith']],
    ],
  },
  {
    kinds: [
      'ancientwyrm',
      'dragon',
      'greaterdragon',
      'serpentinedragon',
      'shadowwyrm',
      'skeletaldragon',
      'whitewyrm',
      'drake',
      'wyvern',
      'lesserhiryu',
      'hiryu',
    ],
    raised: RAISED_DRAGONS,
  },
];

/** The familiars, by what they take of Necromancy and Spirit Speak. */
export const FAMILIARS: readonly {
  readonly kind: string;
  readonly name: string;
  readonly skill: number;
}[] = [
  { kind: 'horde minion familiar', name: 'a horde minion', skill: 30 },
  { kind: 'shadow wisp familiar', name: 'a shadow wisp', skill: 50 },
  { kind: 'dark wolf familiar', name: 'a dark wolf', skill: 60 },
  { kind: 'death adder', name: 'a death adder', skill: 80 },
  { kind: 'vampire bat familiar', name: 'a vampire bat', skill: 100 },
];

interface Combat {
  damage(target: Being, amount: number, from?: Being): void;
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
  setHits(who: Being, hits: number): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
}
interface Pets {
  summon(
    caster: Being,
    kind: string,
    seconds: number,
    options?: { wild?: boolean; at?: { x: number; y: number; z?: number } },
  ): Creature | undefined;
  summonProblem(caster: Being, kind: string): string | undefined;
  petsOf(master: Being): Being[];
}
interface Magic {
  disturb(who: Being): void;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

export default system(
  'necromancy',
  ({ engine, shard, provide, use, onDeath, onLogout, every }) => {
    const combat = (): Combat | undefined => use<Combat>('combat');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const now = (): number => engine.now();
    /** The icons by the status bar, from Mondain's Legacy on (game/combat/buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');

    const mindRot = new Map<number, { scalar: number; until: number }>();
    const omens = new Map<number, { until: number; malus: number }>();
    const corpseSkin = new Map<number, number>();
    /** Corpse Skin taken off someone: what it did to their resistances, and to the most a player has of fire and poison. */
    const liftCorpseSkin = (who: Being): void => {
      delete who.data['laid corpse skin'];
      who.setResistMod('corpse skin', undefined);
    };
    const strangled = new Map<number, () => void>();
    /** Blood oaths: the one bound, by the caster's serial, and how long. */
    const oaths = new Map<number, { target: number; until: number }>();
    const cursedWeapons = new Map<number, { weapon: number; until: number }>();
    const painSpiked = new Map<number, { until: number }>();
    const transformations = (): Transformations | undefined =>
      use<Transformations>('transformations');
    /** The necromancer's form someone is in, if any: not an arcanist's. */
    const formOf = (who: Being): Form | undefined => {
      const key = transformations()?.formOf(who);
      return key !== undefined && key in FORMS ? (key as Form) : undefined;
    };
    const raised = new Map<number, Being[]>();
    const familiars = new Map<number, Being>();
    /** Each revenant's prey and its end. */
    const revenants = new Map<number, { prey: number; until: number }>();

    const spiritSpeak = (who: Being): number => who.skill('Spirit Speak');
    /** What an Evil Omen takes off someone's Resisting Spells against every school's spells, while it lasts: nothing without one. */
    function resistMalus(target: Being): number {
      const omen = omens.get(target.serial);
      return omen && omen.until > now() ? omen.malus : 0;
    }
    /** Resisting Spells, less what an Evil Omen takes off it, trained by being tested. */
    function resistOf(target: Being): number {
      target.checkSkill('Resisting Spells', target.skill('Resisting Spells') / 120);
      return target.skill('Resisting Spells') - resistMalus(target);
    }
    const disturb = (who: Being): void => use<Magic>('magic')?.disturb(who);
    /** Any harmful spell uses up an Evil Omen. */
    const harmed = (target: Being): void => {
      if (omens.delete(target.serial)) icons()?.hide(target, 'evil omen');
    };

    // ---- what the rest of the game asks ---------------------------------------

    /** What spells cost someone under Mind Rot: a quarter more for a player, twice for a creature. */
    const manaScalar = (who: Being): number =>
      (mindRot.get(who.serial)?.until ?? 0) > now() ? (mindRot.get(who.serial)?.scalar ?? 1) : 1;

    /**
     * In the form of a Horrific Beast, nothing but the forms may be cast;
     * from Time of Legends one who keeps to a single school may cast that
     * school's spells ("Focused Spec players can now cast spells in Horrific
     * Beast Form", Publish 90): a spell is freed when its caster is focused on
     * the skill it is cast with.
     */
    const castProblem = (caster: Being, spell: string, school?: string): string | undefined => {
      if (formOf(caster) !== 'horrific beast' || FORM_SPELLS.has(spell.toLowerCase()))
        return undefined;
      const skill = school ? SCHOOL_SKILLS[school] : undefined;
      if (engine.era.atLeast('tol') && skill && focusedOn(caster, skill, engine.era))
        return undefined;
      return 'You cannot cast that spell in this form.';
    };

    /**
     * Harm about to land on someone: an Evil Omen makes it a quarter worse
     * and is spent; a Blood Oath turns what the bound one does to the caster
     * back on them, a fifth worse for the caster; and a vampire or a wraith
     * drinks a share of whatever harm they do.
     */
    function dealt(target: Being, amount: number, from: Being | undefined): number {
      let harm = amount;
      if (omens.has(target.serial) && (omens.get(target.serial)?.until ?? 0) > now()) {
        harmed(target);
        harm = Math.trunc(harm * 1.25);
      }
      const oath = oaths.get(target.serial);
      if (from && oath && oath.target === from.serial && oath.until > now()) {
        const original = harm;
        harm = Math.trunc(harm * 1.2);
        // A player's turned-back harm is held to 35 until Time of Legends, which lifted the cap.
        if (from.isPlayer && !engine.era.atLeast('tol')) harm = Math.min(harm, 35);
        combat()?.damage(from, original);
      }
      if (from && !from.is(target)) {
        const form = formOf(from);
        // From High Seas a sea boss's tainted life hurts the one who would drink it (1116778).
        if (form === 'vampiric embrace' && engine.era.atLeast('hs') && target.data['taintedLife']) {
          combat()?.damage(from, Math.trunc((harm * 20) / 100), target);
          from.tellCliloc(1116778); // The tainted life force energy damages you as your body tries to absorb it.
        } else if (form === 'vampiric embrace') {
          combat()?.setHits(
            from,
            Math.min(from.hitsMax, from.hits + Math.trunc((harm * 20) / 100)),
          );
          from.sound(0x44d);
        } else if (form === 'wraith form') {
          const share = Math.min(target.mana, Math.trunc(spiritSpeak(from) / 5));
          const drunk = Math.trunc((harm * share) / 100);
          if (drunk > 0) {
            target.setMana(target.mana - drunk);
            from.setMana(Math.min(from.manaMax, from.mana + drunk));
            from.sound(0x44d);
          }
        }
      }
      return harm;
    }

    /** A blow with a cursed weapon gives half of what it did back as life. */
    function blowLanded(attacker: Being, weapon: Weapon, harm: number): void {
      if (harm <= 0) return;
      if (attacker.data['familiar']) familiarStruck(attacker, harm);
      const cursed = cursedWeapons.get(attacker.serial);
      if (!cursed || cursed.until <= now() || weapon.thing?.serial !== cursed.weapon) return;
      combat()?.setHits(
        attacker,
        Math.min(attacker.hitsMax, attacker.hits + Math.trunc((harm * 50) / 100)),
      );
      attacker.sound(0x44d);
    }

    /** A poison about to take hold: an Evil Omen makes it a level stronger, and is spent. */
    function poisonLevel(target: Being, level: number): number {
      if (!omens.has(target.serial) || (omens.get(target.serial)?.until ?? 0) <= now())
        return level;
      harmed(target);
      return Math.min(4, level + 1);
    }

    /** The raised dead are not alive, and nothing heals them. */
    const unhealable = (who: Being): boolean => who.data['animated'] === true;
    /** A lich or a wraith does not bleed. */
    const bleedImmune = (who: Being): boolean =>
      formOf(who) === 'lich form' || formOf(who) === 'wraith form';

    /** How many of a necromancer's curses are on someone: Evil Omen, Strangle, Corpse Skin, a Blood Oath they are bound by, Mind Rot (an enchanted apple's chance of failing asks). */
    function curses(target: Being): number {
      const t = now();
      return [
        (omens.get(target.serial)?.until ?? 0) > t,
        strangled.has(target.serial),
        (corpseSkin.get(target.serial) ?? 0) > t,
        [...oaths.values()].some((oath) => oath.target === target.serial && oath.until > t),
        (mindRot.get(target.serial)?.until ?? 0) > t,
      ].filter(Boolean).length;
    }

    /** What Remove Curse (and Noble Sacrifice) lifts of a necromancer's work: Evil Omen, Strangle, Corpse Skin and Mind Rot. */
    function liftCurses(target: Being): void {
      harmed(target);
      strangled.get(target.serial)?.();
      if (corpseSkin.delete(target.serial)) liftCorpseSkin(target);
      if (mindRot.delete(target.serial)) target.tellCliloc(1060872); // Your mind feels normal again.
      icons()?.hide(target, 'corpse skin', 'mind rot');
    }

    /**
     * What Noble Sacrifice lifts: an Evil Omen, Strangle and Corpse Skin, and
     * nothing else (Mind Rot stays). How many of them it lifted.
     */
    function liftSacrificed(target: Being): number {
      let lifted = 0;
      if (omens.delete(target.serial)) {
        icons()?.hide(target, 'evil omen');
        lifted++;
      }
      const strangle = strangled.get(target.serial);
      if (strangle) {
        strangle();
        lifted++;
      }
      if (corpseSkin.delete(target.serial)) {
        liftCorpseSkin(target);
        icons()?.hide(target, 'corpse skin');
        lifted++;
      }
      return lifted;
    }

    /** Breaks the Blood Oath someone is bound by, as Remove Curse does from Mondain's Legacy on: both are told. False if none held them. */
    function breakOath(target: Being): boolean {
      for (const [serial, oath] of oaths) {
        if (oath.target !== target.serial || oath.until <= now()) continue;
        oaths.delete(serial);
        const caster = shard.being(serial);
        for (const one of [caster, target]) if (one && !one.gone) one.tellCliloc(1061620); // Your Blood Oath has been broken.
        if (caster) icons()?.hide(caster, 'blood oath caster');
        icons()?.hide(target, 'blood oath curse');
        return true;
      }
      return false;
    }

    /** Ends the Blood Oath someone cast, and the one they are bound by: at their death. Both of each are told. */
    function endOathsOf(who: Being): void {
      const own = oaths.get(who.serial);
      if (own && oaths.delete(who.serial) && own.until > now()) {
        const bound = shard.being(own.target);
        for (const one of [who, bound]) if (one && !one.gone) one.tellCliloc(1061620); // Your Blood Oath has been broken.
        icons()?.hide(who, 'blood oath caster');
        if (bound) icons()?.hide(bound, 'blood oath curse');
      }
      breakOath(who);
    }

    /**
     * What a mystic's Cleansing Winds lifts of a necromancer's work, from
     * Stygian Abyss on: Evil Omen, Strangle, Corpse Skin, a Blood Oath and
     * Mind Rot. Returns how heavy the curses lifted were, each by its
     * weight (Evil Omen 1, Strangle and Mind Rot 2, Corpse Skin and the oath
     * 3), which lessens what the winds heal.
     */
    function cleanse(target: Being): number {
      let weight = 0;
      if ((omens.get(target.serial)?.until ?? 0) > now()) {
        omens.delete(target.serial);
        icons()?.hide(target, 'evil omen');
        weight += 1;
      }
      const strangling = strangled.get(target.serial);
      if (strangling) {
        strangling();
        weight += 2;
      }
      if ((corpseSkin.get(target.serial) ?? 0) > now()) {
        corpseSkin.delete(target.serial);
        liftCorpseSkin(target);
        icons()?.hide(target, 'corpse skin');
        target.tellCliloc(1061688); // Your skin returns to normal.
        weight += 3;
      }
      if (breakOath(target)) weight += 3;
      if ((mindRot.get(target.serial)?.until ?? 0) > now()) {
        mindRot.delete(target.serial);
        icons()?.hide(target, 'mind rot');
        target.tellCliloc(1060872); // Your mind feels normal again.
        weight += 2;
      }
      return weight;
    }

    // ---- the curses ---------------------------------------------------------

    /** Why a Blood Oath could not bind these two now, if it could not: before anything is spent on it. */
    function oathRefusal(caster: Being, target: Being): string | undefined {
      if (target.is(caster)) return "You can't curse that.";
      if ((oaths.get(caster.serial)?.until ?? 0) > now())
        return 'You are already bonded in a Blood Oath.';
      // Nor on one already bound by an oath, or who has sworn one of their own.
      const bound =
        (oaths.get(target.serial)?.until ?? 0) > now() ||
        [...oaths.values()].some((oath) => oath.target === target.serial && oath.until > now());
      if (bound)
        return target.isPlayer
          ? 'That player is already bonded in a Blood Oath.'
          : 'That creature is already bonded in a Blood Oath.';
      return undefined;
    }

    function bloodOath(caster: Being, target: Being): string | undefined {
      const refused = oathRefusal(caster, target);
      if (refused !== undefined) return refused;
      const seconds = (spiritSpeak(caster) - resistOf(target)) / 8 + 8;
      oaths.set(caster.serial, { target: target.serial, until: now() + seconds });
      disturb(target);
      caster.sound(0x175);
      for (const one of [caster, target]) engine.glow(one, 0x375a, 1, 17, 0);
      // Each is shown whom they are bound to.
      icons()?.show(caster, 'blood oath caster', { seconds, args: [target.name] });
      icons()?.show(target, 'blood oath curse', { seconds, args: [caster.name] });
      engine.later(Math.max(1, seconds), () => {
        const oath = oaths.get(caster.serial);
        if (!oath || oath.target !== target.serial || oath.until > now() + 0.01) return;
        oaths.delete(caster.serial);
        for (const one of [caster, target]) if (!one.gone) one.tellCliloc(1061620); // Your Blood Oath has been broken.
      });
      harmed(target);
      return undefined;
    }

    function corpseSkinOn(caster: Being, target: Being, strength = 1): void {
      target.tellCliloc(1061689); // Your skin turns dry and corpselike.
      disturb(target);
      engine.glow(target, 0x373a, 1, 15, 0x1bb);
      const seconds = ((spiritSpeak(caster) - resistOf(target)) / 2.5 + 40) * strength;
      const malus = Math.trunc(
        Math.min(15, (caster.skill('Necromancy') + spiritSpeak(caster)) * 0.075) * strength,
      );
      target.setResistMod('corpse skin', { fire: -malus, poison: -malus, cold: 10, physical: 10 });
      const until = now() + seconds;
      // Publish 94 introduced the cap penalty, and Publish 96 removed the focus requirement. Publish 96 also has it
      // scale on a 120 skill average where it had scaled on 100: the full fifteen at 120 Necromancy and Spirit Speak,
      // twelve and a half at 100.
      const capMalus = Math.trunc(
        Math.min(15, ((caster.skill('Necromancy') + spiritSpeak(caster)) * 15) / 240) * strength,
      );
      if (target.isPlayer && engine.era.atLeast('tol'))
        target.data['laid corpse skin'] = {
          fireResistCap: -capMalus,
          poisonResistCap: -capMalus,
          ends: until,
        };
      corpseSkin.set(target.serial, until);
      icons()?.show(target, 'corpse skin', { seconds });
      engine.later(seconds, () => {
        if (corpseSkin.get(target.serial) !== until) return;
        corpseSkin.delete(target.serial);
        if (target.gone) return;
        liftCorpseSkin(target);
        target.tellCliloc(1061688); // Your skin returns to normal.
      });
      harmed(target);
    }

    function curseWeapon(caster: Being): string | undefined {
      const weapon = caster.weapon.thing;
      if (!weapon) return 'You must be holding a weapon.';
      caster.sound(0x387);
      engine.glow(caster, 0x3779, 1, 15, 0);
      const seconds = spiritSpeak(caster) / 3.4 + 1;
      const until = now() + seconds;
      cursedWeapons.set(caster.serial, { weapon: weapon.serial, until });
      // From High Seas' Publish 80, its icon counts down the curse.
      icons()?.show(caster, 'curse weapon', { seconds });
      engine.later(seconds, () => {
        if (cursedWeapons.get(caster.serial)?.until !== until) return;
        cursedWeapons.delete(caster.serial);
        if (!caster.gone) caster.sound(0xfa);
      });
      return undefined;
    }

    /** Evil Omen: false if one is on them already (the spell comes to nothing, at no cost). */
    function evilOmen(caster: Being, target: Being, strength = 1): boolean {
      if ((omens.get(target.serial)?.until ?? 0) > now()) return false;
      // As any curse, it breaks a spell in the making.
      disturb(target);
      target.sound(0xfc);
      engine.glow(target, 0x3728, 1, 13, 0);
      const base = target.skill('Resisting Spells');
      const seconds = (spiritSpeak(caster) / 12 + 1) * strength;
      omens.set(target.serial, { until: now() + seconds, malus: base > 50 ? base / 2 : 0 });
      icons()?.show(target, 'evil omen', { seconds });
      return true;
    }

    function mindRotOn(caster: Being, target: Being, strength = 1): string | undefined {
      if ((mindRot.get(target.serial)?.until ?? 0) > now())
        return 'This spell is already in effect.';
      disturb(target);
      target.sound(0x1fb);
      target.sound(0x258);
      engine.glow(target, 0x373a, 1, 17, 0);
      const seconds =
        ((spiritSpeak(caster) - resistOf(target)) / 5 + 20) * (target.isPlayer ? 1 : 2) * strength;
      const until = now() + seconds;
      mindRot.set(target.serial, { scalar: target.isPlayer ? 1.25 : 2, until });
      target.tellCliloc(1074384); // Your mind is attacked by psychic force!
      icons()?.show(target, 'mind rot', { seconds });
      engine.later(seconds, () => {
        if (mindRot.get(target.serial)?.until !== until) return;
        mindRot.delete(target.serial);
        if (!target.gone) target.tellCliloc(1060872); // Your mind feels normal again.
      });
      harmed(target);
      return undefined;
    }

    function painSpike(caster: Being, target: Being, strength = 1): void {
      engine.glow(target, 0x37c4, 1, 8, 0x210);
      const spiked = painSpiked.get(target.serial);
      let harm: number;
      if (spiked && spiked.until > now()) {
        // Again on the spiked: a little more, and the giving back put off.
        harm = between(3, 7);
        spiked.until += 2;
      } else {
        harm = Math.max(
          1,
          Math.trunc(
            ((spiritSpeak(caster) - resistOf(target)) / 10 + (target.isPlayer ? 18 : 30)) *
              strength,
          ),
        );
        const entry = { until: now() + 10 };
        painSpiked.set(target.serial, entry);
        const restore = (): void => {
          if (painSpiked.get(target.serial) !== entry) return;
          if (entry.until > now() + 0.01) return void engine.later(entry.until - now(), restore);
          painSpiked.delete(target.serial);
          if (!target.gone && !target.dead)
            combat()?.setHits(target, Math.min(target.hitsMax, target.hits + harm));
        };
        engine.later(10, restore);
      }
      // Its icon counts down to the giving back, and says how much was taken.
      const left = painSpiked.get(target.serial);
      if (left) icons()?.show(target, 'pain spike', { seconds: left.until - now(), args: [harm] });
      // Through every resistance.
      combat()?.damage(target, harm, caster);
      harmed(target);
    }

    /**
     * The harm of Poison Strike and Wither, dealt as a spell's, put to whatever the game adjusts a spell's harm by
     * (`spellDamage`): Feint and Block from Samurai Empire on (game/combat/weapon-abilities.ts). Pain Spike and Strangle are dealt as other
     * harm, which Feint does not touch, and they are left so. Block, as it is played here (its later form), takes its share off
     * these two as well.
     */
    const spellHarm = (caster: Being, target: Being, harm: number): number =>
      Math.max(0, Math.floor(engine.adjusted('spellDamage', caster, target, harm)));

    /** Spell Damage Increase on one target: at most fifteen from one player against another, from Samurai Empire on (thirty for one who keeps to Necromancy, from High Seas' Publish 71). */
    const sdiOf = (caster: Being, target: Being): number =>
      spellDamageAgainst(
        engine.era,
        caster,
        target,
        'Necromancy',
        propertyOf(caster, 'spellDamage'),
      );

    /** Poison Strike: poison on the target and those near it, the farther the less. */
    function poisonStrike(caster: Being, at: Being, strength = 1): void {
      engine.glow(at, 0x36b0, 1, 14, 0x229);
      // The harm rolls from 32 from Mondain's Legacy on, from 36 before.
      const least = engine.era.atLeast('ml') ? 32 : 36;
      const base = between(least, 40) * ((300 + spiritSpeak(caster) * 9) / 1000) * strength;
      for (const other of engine.beingsNear(at, 2)) {
        if (
          other.is(caster) ||
          !caster.lineTo(other) ||
          !combat()?.canFight(caster, other) ||
          // Those about the target who are the caster's own are passed over (_indirect.ts).
          (!other.is(at) && sparedByArea(caster, other))
        )
          continue;
        const harm = base * (1 + sdiOf(caster, other) / 100);
        const distance = Math.max(Math.abs(other.x - at.x), Math.abs(other.y - at.y));
        engine.harmed(caster, other);
        combat()?.harm(
          other,
          spellHarm(caster, other, Math.trunc(harm / (distance + 1))),
          { poison: 100 },
          caster,
        );
        harmed(other);
      }
    }

    function strangle(caster: Being, target: Being, strength = 1): void {
      disturb(target);
      target.sound(0x22f);
      engine.glow(target, 0x36cb, 1, 9, 0);
      harmed(target);
      // From Stygian Abyss on, a mystic in Stone Form may shrug it off (mysticism.ts).
      if (use<{ stoneResists(who: Being): boolean }>('mysticism')?.stoneResists(target))
        return caster.tellCliloc(1095250); // Your target resists strangle.
      if (strangled.has(target.serial)) return;
      const level = spiritSpeak(caster) / 10;
      const [least, most] = [level - 2, level + 1];
      let count = Math.max(4, Math.trunc(level));
      const maxCount = count;
      let delay = 5;
      let stopped = false;
      const end = (): void => {
        stopped = true;
        strangled.delete(target.serial);
        icons()?.hide(target, 'strangle');
        if (!target.gone) target.tellCliloc(1061687); // You can breath normally again.
      };
      strangled.set(target.serial, end);
      // Its icon: the least and most a squeeze can do (the most when out of breath), counting down the squeezes to come.
      let length = 5;
      for (let left = count, wait = 5; --left > 0;) {
        if (wait > 1)
          wait = maxCount < 5 ? wait - 1 : Math.min(5, Math.ceil((1 + 5 * left) / maxCount));
        length += wait;
      }
      icons()?.show(target, 'strangle', {
        seconds: length,
        args: [Math.max(1, Math.trunc(least)), Math.max(1, Math.trunc(most * 3))],
      });
      const round = (): void => {
        if (stopped) return;
        if (target.dead || target.gone) return void strangled.delete(target.serial);
        count--;
        if (delay > 1)
          delay = maxCount < 5 ? delay - 1 : Math.min(5, Math.ceil((1 + 5 * count) / maxCount));
        if (count === 0) return end();
        let harm = least + Math.random() * (most - least);
        harm *= 3 - (target.stam / Math.max(1, target.stamMax)) * 2;
        harm = Math.max(1, harm);
        if (!target.isPlayer) harm *= 1.75;
        harm *= strength;
        combat()?.harm(target, Math.max(1, Math.trunc(harm)), { poison: 100 }, caster);
        if (Math.random() >= 0.6) target.reveal();
        engine.later(delay, round);
      };
      engine.later(5, round);
    }

    /** Wither: cold on all about the caster (within five tiles, four from Mondain's Legacy on), worse on the good. */
    function wither(caster: Being): void {
      caster.sound(0x1fb);
      caster.sound(0x10b);
      engine.glow(caster, 0x37cc, 1, 40, 0);
      for (const other of engine.beingsNear(caster, engine.era.atLeast('ml') ? 4 : 5)) {
        if (
          other.is(caster) ||
          !caster.lineTo(other) ||
          !combat()?.canFight(caster, other) ||
          // The caster's own are passed over (_indirect.ts).
          sparedByArea(caster, other)
        )
          continue;
        engine.harmed(caster, other);
        engine.glow(other, 0x374a, 1, 15, 0);
        const karma = use<{ karmaOf(who: Being): number }>('fame')?.karmaOf(other) ?? 0;
        let harm = between(30, 35);
        harm = Math.trunc(
          (harm * (300 + Math.trunc(karma / 100) + spiritSpeak(caster) * 10)) / 1000,
        );
        harm = Math.trunc((harm * (100 + sdiOf(caster, other))) / 100);
        combat()?.harm(other, spellHarm(caster, other, harm), { cold: 100 }, caster);
        harmed(other);
      }
    }

    // ---- Exorcism (from Samurai Empire on) -------------------------------------

    /** The shrines a ghost is sent to, by facet (Trammel's are Felucca's). */
    const SHRINES: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
      0: [
        [1470, 843, 0],
        [1857, 865, -1],
        [4220, 563, 36],
        [1732, 3528, 0],
        [1300, 644, 8],
        [3355, 302, 9],
        [1606, 2490, 5],
        [2500, 3931, 3],
        [4264, 3707, 0],
      ],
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
    /** How far Exorcism reaches from its altar: eighteen tiles, forty-eight from Mondain's Legacy on. */
    const exorcismRange = (): number => (engine.era.atLeast('ml') ? 48 : 18);
    /** The centre of the altar of the champion spawn the caster stands in, if it is within Exorcism's reach. */
    function altarNear(caster: Being): Thing | undefined {
      if (!use<{ within(spot: Spot): boolean }>('champion-spawns')?.within(caster))
        return undefined;
      // The altar's middle, running or not: only its spawn's region and range are asked, not that it runs.
      return engine.thingsNear(caster, exorcismRange()).find((thing) => thing.graphic === 0x0fea);
    }

    /** Why Exorcism cannot be cast now, if it cannot: Spirit Speak short of a grandmaster's, or no champion spawn about. */
    function exorcismProblem(caster: Being): string | undefined {
      if (spiritSpeak(caster) < 100) return 'You must have GM Spirit Speak to use this spell';
      if (!altarNear(caster)) return 'You are not in a valid exorcism region.';
      return undefined;
    }

    /** The lost lands of Felucca and Trammel: a "sub server" of their own. */
    const lostLands = (map: number, x: number, y: number): boolean =>
      map <= 1 && x >= 5120 && y >= 2304 && x < 6144 && y < 4096;
    const inDungeon = (map: number, x: number, y: number): boolean =>
      engine.placeAt({ map, x, y })?.kind === 'dungeon';

    /** Whether a ghost may be sent away by this caster. */
    function exorcisable(caster: Being, ghost: Being): boolean {
      if (!ghost.isPlayer || !ghost.dead) return false;
      const body = engine
        .corpses()
        .find((thing) => thing.exists && engine.corpseOf(thing)?.owner === ghost.serial);
      const lies = body?.spot;
      if (body && lies && body.map === ghost.map) {
        if (lostLands(ghost.map, lies.x, lies.y) && lostLands(ghost.map, ghost.x, ghost.y))
          return false;
        if (inDungeon(ghost.map, ghost.x, ghost.y) === inDungeon(ghost.map, lies.x, lies.y))
          return false;
      }
      const parties = use<{ together(who: Being, other: number): boolean }>('parties');
      if (parties?.together(ghost, caster.serial)) return false;
      const guilds = use<{ relation(viewer: Being, target: Being): string | undefined }>('guilds');
      if (guilds?.relation(ghost, caster) === 'ally') return false;
      const factions = use<{ factionOf(who: Being): string | undefined }>('factions');
      const theirs = factions?.factionOf(ghost);
      if (ghost.map === 0 && theirs !== undefined && theirs === factions?.factionOf(caster))
        return false;
      return true;
    }

    function exorcism(caster: Being): void {
      const altar = altarNear(caster);
      const at = altar?.spot;
      if (!altar || !at) return caster.tellCliloc(1072111); // You are not in a valid exorcism region.
      for (const ghost of engine.beingsNear({ ...at, map: altar.map }, exorcismRange())) {
        if (!exorcisable(caster, ghost)) continue;
        // Trammel has Felucca's shrines; a facet with none has Trammel's.
        const map = SHRINES[ghost.map === 1 ? 0 : ghost.map] ? ghost.map : 1;
        const shrines = SHRINES[map === 1 ? 0 : map]!;
        const far = (s: readonly [number, number, number]): number =>
          Math.hypot(s[0] - ghost.x, s[1] - ghost.y);
        const best = shrines.reduce((one, other) => (far(other) < far(one) ? other : one));
        // No sparkles: the ghost is simply moved.
        engine.teleport(ghost, { map, x: best[0], y: best[1], z: best[2] });
      }
    }

    // ---- forms ----------------------------------------------------------------

    /**
     * A form's icons by the status bar, from High Seas' Publish 80 on, with
     * what each gives: a beast's hit point regeneration and damage; a lich's
     * hit points lost, mana regeneration and resistances; a vampire's life
     * drunk, stamina and mana regeneration and fire resistance lost, and its
     * shrugging off poison; a wraith's resistances and the share of mana it
     * drinks, a fifth of its Spirit Speak.
     */
    function formIcons(caster: Being, form: Form): Shape['icons'] {
      const { laid, resists } = FORMS[form] as {
        laid: Readonly<Record<string, number>>;
        resists: Readonly<Partial<Record<ResistKind, number>>>;
      };
      const less = (kind: ResistKind): number => Math.abs(resists[kind] ?? 0);
      switch (form) {
        case 'horrific beast':
          return [
            {
              kind: 'horrific beast',
              args: [laid['regenHitsBonus'] ?? 0, laid['damageIncrease'] ?? 0],
            },
          ];
        case 'lich form':
          return [
            {
              kind: 'lich form',
              args: [5, laid['regenMana'] ?? 0, less('fire'), less('poison'), less('cold')],
            },
          ];
        case 'vampiric embrace':
          return [
            {
              kind: 'vampiric embrace',
              args: [20, laid['regenStam'] ?? 0, laid['regenMana'] ?? 0, less('fire')],
            },
            { kind: 'poison immunity' },
          ];
        case 'wraith form':
          return [
            {
              kind: 'wraith form',
              args: [
                less('physical'),
                less('energy'),
                less('fire'),
                Math.trunc(spiritSpeak(caster) / 5),
              ],
            },
          ];
      }
    }

    /** Takes on a form, or undoes it if it is the one already taken; any other form (an arcanist's too) is undone first. */
    function transform(caster: Being, form: Form): void {
      const shared = transformations();
      if (!shared) return;
      const before = shared.formOf(caster);
      if (before) shared.undo(caster);
      if (before === form) {
        caster.sound(0xfa);
        return;
      }
      const shape = FORMS[form];
      shared.take(caster, {
        key: form,
        source: 'necromancer form',
        // A vampire keeps their own body, coloured; the rest change theirs.
        body: shape.body || (form === 'wraith form' ? (caster.female ? 747 : 748) : 0),
        hue: shape.hue,
        ...(Object.keys(shape.resists).length > 0 ? { resists: shape.resists } : {}),
        laid: shape.laid,
        sound: shape.sound,
        icons: formIcons(caster, form),
      });
      if (form === 'lich form') {
        const wither = (): void => {
          if (formOf(caster) !== 'lich form' || caster.dead || caster.gone) return;
          if (caster.hits > 1) combat()?.setHits(caster, caster.hits - 1);
          engine.later(2, wither);
        };
        engine.later(2, wither);
      }
    }

    /** A vampire shrugs off any poison short of lethal. */
    function shrugsPoison(who: Being, level: number): boolean {
      if (formOf(who) !== 'vampiric embrace' || level >= 4) return false;
      who.tellCliloc(1053092); // * You feel yourself resisting the effects of the poison *
      return true;
    }

    /** Garlic in a spell burns a vampire who casts it. */
    function castWith(caster: Being, reagents: readonly number[]): void {
      if (formOf(caster) === 'vampiric embrace' && reagents.includes(0x0f84)) {
        caster.tellCliloc(1061651); // The garlic burns you!
        combat()?.harm(caster, between(17, 23), { physical: 100 });
      }
    }

    // ---- the raised -----------------------------------------------------------

    /** What a body becomes: by what it was, and by how famed it was against how able the caster is. */
    function animate(caster: Being, corpse: Thing): string | undefined {
      const kept = corpse.data['animatable'] as { kind: string; fame: number } | undefined;
      if (
        corpse.graphic !== 0x2006 ||
        !kept ||
        corpse.data['animated'] ||
        corpse.data['channeled'] ||
        kept.fame < 100
      )
        return "There's not enough life force there to animate.";
      // The kind as the lists name it, run together.
      const bare = kept.kind.replace(/[^a-z0-9]/gi, '').toLowerCase();
      // The undead (what a silver weapon slays) cannot be raised again, nor a demon knight.
      if (bare === 'demonknight') return 'You cannot animate undead remains.';
      if (slays('silver', bare, (era) => engine.era.atLeast(era)))
        return 'You cannot animate undead remains.';
      const group = RAISED_GROUPS.find((one) => one.kinds.includes(bare))?.raised ?? RAISED_DEFAULT;
      const ability = Math.max(
        0,
        Math.min(
          kept.fame,
          Math.trunc(
            (Math.trunc(caster.skill('Necromancy') * 30) + Math.trunc(spiritSpeak(caster) * 70)) /
              10,
          ) * 18,
        ),
      );
      const choices = group.find(([least]) => least <= ability)?.[1] ?? [];
      const kind = choices[random(choices.length)];
      if (!kind) return "There's not enough life force there to animate.";
      corpse.set('animated', true);
      corpse.setHue(1109);
      engine.soundAt(corpse.spot ?? caster, 0x1fb);
      const at = corpse.spot;
      engine.later(2, () => {
        if (caster.gone || !at) return;
        const made = pets()?.summon(caster, kind, 86400, { at });
        if (!made) return;
        made.data['animated'] = true;
        // A raised skeletal dragon is half the dragon it was: half its strength and its hit points.
        if (kind === 'skeletal dragon') {
          made.setRawStat('str', Math.trunc(made.rawStats.str / 2));
          made.setHitsMax(Math.trunc(made.hitsMax / 2));
        }
        made.sound(0x28);
        const list = (raised.get(caster.serial) ?? []).filter((one) => !one.gone && !one.dead);
        list.push(made);
        // Three at most: the oldest goes for the newest.
        while (list.length > 3) list.shift()?.slay();
        raised.set(caster.serial, list);
      });
      return undefined;
    }

    function summonFamiliar(caster: Being, kind: string): string | undefined {
      const familiar = FAMILIARS.find((one) => one.kind === kind);
      if (!familiar) return undefined;
      if (caster.skill('Necromancy') < familiar.skill || spiritSpeak(caster) < familiar.skill)
        return `That familiar requires ${familiar.skill} Necromancy and ${familiar.skill} Spirit Speak.`;
      const made = pets()?.summon(caster, kind, 86400);
      if (!made) return 'You have too many followers to summon that creature.';
      made.setSkill('Resisting Spells', caster.skill('Resisting Spells'));
      made.data['familiar'] = true;
      familiars.set(caster.serial, made);
      engine.glow(caster, 0x3728, 1, 10, 0);
      return undefined;
    }
    const hasFamiliar = (caster: Being): boolean => {
      const one = familiars.get(caster.serial);
      return one !== undefined && !one.gone && !one.dead;
    };

    function vengefulSpirit(caster: Being, target: Being): string | undefined {
      if (target.is(caster)) return 'You cannot exact vengeance on yourself.';
      const seconds = (spiritSpeak(caster) * 80) / 120 + 10;
      const made = pets()?.summon(caster, 'revenant', seconds + 2, {
        wild: true,
        at: { x: target.x, y: target.y, z: target.z },
      });
      if (!made) return 'You have too many followers to summon that creature.';
      // As able as its summoner speaks to spirits.
      const scale = spiritSpeak(caster) * 0.01;
      made.setSkill('Resisting Spells', 100 * scale);
      made.setSkill('Swordsmanship', 100 * scale);
      made.setSkill('Detecting Hidden', 75 * scale);
      made.sound(0x81);
      revenants.set(made.serial, { prey: target.serial, until: now() + seconds });
      made.attack(target);
      return undefined;
    }

    /** Every other second the raised waste away. */
    let wasting = false;
    // A revenant hunts its prey alone, follows it anywhere, and is gone with it.
    every(1, () => {
      for (const [serial, hunt] of revenants) {
        const revenant = shard.being(serial) as Creature | undefined;
        const prey = shard.being(hunt.prey);
        if (!revenant || revenant.dead) {
          revenants.delete(serial);
          continue;
        }
        if (!prey || prey.dead || hunt.until <= now()) {
          revenants.delete(serial);
          engine.glow(revenant, 0x37cc, 1, 50, 0x10b);
          revenant.remove();
          continue;
        }
        if (prey.map !== revenant.map || revenant.distanceTo(prey) > 15) {
          engine.teleport(revenant, { x: prey.x + between(-4, 4), y: prey.y + between(-4, 4) });
          revenant.sound(0x37d);
        }
        if (!revenant.fighting?.is(prey)) revenant.attack(prey);
      }
      // The raised waste away, two hit points every two seconds, and the familiars keep to their gifts.
      wasting = !wasting;
      if (wasting)
        for (const list of raised.values())
          for (const one of list) if (!one.dead && !one.gone) combat()?.damage(one, 2);
      for (const [master, familiar] of familiars) familiarTick(master, familiar);
    });

    /** What each familiar does for its master: a dark wolf's stamina, a shadow wisp's mana to the wicked about, a vampire bat's blows mending them. */
    function familiarTick(masterSerial: number, familiar: Being): void {
      const master = shard.being(masterSerial);
      if (!master || familiar.gone || familiar.dead) return void familiars.delete(masterSerial);
      if (familiar.kind === 'darkwolffamiliar' && Math.random() < 0.5)
        master.setStam(Math.min(master.stamMax, master.stam + 1));
      if (familiar.kind === 'shadowwispfamiliar' && Math.random() < 1 / 17) {
        engine.glow(familiar, 0x37c4, 1, 12, 0x1d3);
        const fame = use<{ karmaOf(who: Being): number }>('fame');
        for (const other of engine.beingsNear(familiar, 5)) {
          if (!other.isPlayer || other.dead) continue;
          const karma = fame?.karmaOf(other) ?? 0;
          if (karma <= 0)
            other.setMana(Math.min(other.manaMax, other.mana + 1 - Math.trunc(karma / 1000)));
        }
      }
      // A familiar does not fight of its own accord, but strikes at what its master strikes at.
      const foe = master.fighting;
      if (foe && !foe.dead && familiar.distanceTo(foe) <= 1 && !familiar.fighting?.is(foe))
        (familiar as Creature).attack(foe);
    }

    /** A vampire bat's blow mends its master, if near, or itself. */
    function familiarStruck(familiar: Being, harm: number): void {
      if (familiar.kind !== 'vampirebatfamiliar') return;
      const master =
        familiar.masterSerial !== undefined ? shard.being(familiar.masterSerial) : undefined;
      const healed =
        master && master.map === familiar.map && master.distanceTo(familiar) <= 2
          ? master
          : familiar;
      combat()?.setHits(healed, Math.min(healed.hitsMax, healed.hits + harm));
    }

    onDeath((victim) => {
      omens.delete(victim.serial);
      strangled.get(victim.serial)?.();
      if (corpseSkin.delete(victim.serial)) liftCorpseSkin(victim);
      mindRot.delete(victim.serial);
      // A Blood Oath is broken by the death of either of the two it binds.
      endOathsOf(victim);
      // A creature's body remembers what it was, for Animate Dead.
      if (!victim.isPlayer && !victim.summoned && victim.natural) {
        const body = shard
          .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
          .filter((thing) => thing.graphic === 0x2006)
          .at(-1);
        body?.set('animatable', { kind: victim.kind, fame: victim.natural.fame });
      }
    });
    onLogout(({ serial }) => {
      const familiar = familiars.get(serial);
      if (familiar && !familiar.gone) (familiar as Creature).remove();
      familiars.delete(serial);
    });

    /** The others in a necromancer's Conduit, each reached at its strength. */
    function conduit(
      caster: Being,
      target: Being,
      reach: (other: Being, strength: number) => void,
    ): void {
      const reached =
        use<{ conduit(caster: Being, target: Being): { being: Being; strength: number }[] }>(
          'mastery-abilities',
        )?.conduit(caster, target) ?? [];
      for (const { being, strength } of reached)
        engine.attempt('conduit', () => reach(being, strength));
    }

    // Read again, a Curse Weapon has been taken down with the scripts, and its icon goes.
    for (const who of shard.players()) hideBuffs(who, 'curse weapon');

    provide('necromancy', {
      manaScalar,
      castProblem,
      resistOf,
      resistMalus,
      dealt,
      blowLanded,
      poisonLevel,
      unhealable,
      bleedImmune,
      liftCurses,
      liftSacrificed,
      cleanse,
      curses,
      breakOath,
      shrugsPoison,
      castWith,
      formOf,
      bloodOath,
      // From Time of Legends a targeted spell cast at one in the necromancer's Conduit reaches the rest in it, at its strength (game/skills/mastery-abilities.ts).
      corpseSkin: (caster: Being, target: Being) => {
        corpseSkinOn(caster, target);
        conduit(caster, target, (other, strength) => corpseSkinOn(caster, other, strength));
      },
      curseWeapon,
      /** Whether Curse Weapon holds on someone's weapon now: what a shard's own system asks before casting it again. */
      weaponCursed: (who: Being) => {
        const cursed = cursedWeapons.get(who.serial);
        // Only the weapon it was cast on, as a blow's life is given back only from that one.
        return (
          cursed !== undefined && cursed.until > now() && who.weapon.thing?.serial === cursed.weapon
        );
      },
      /** Why a Blood Oath could not bind a caster and a target now, if it could not: what a shard's own system asks before casting it. */
      oathRefusal,
      /** Whether one of the curses a necromancer lays one at a time is on someone now (Blood Oath: one of `by`'s). */
      cursedWith: (
        target: Being,
        curse: 'Corpse Skin' | 'Evil Omen' | 'Mind Rot' | 'Blood Oath',
        by?: Being,
      ): boolean => {
        const t = now();
        switch (curse) {
          case 'Corpse Skin':
            return (corpseSkin.get(target.serial) ?? 0) > t;
          case 'Evil Omen':
            return (omens.get(target.serial)?.until ?? 0) > t;
          case 'Mind Rot':
            return (mindRot.get(target.serial)?.until ?? 0) > t;
          case 'Blood Oath': {
            const oath = by ? oaths.get(by.serial) : undefined;
            return oath !== undefined && oath.target === target.serial && oath.until > t;
          }
        }
      },
      evilOmen: (caster: Being, target: Being) => {
        const done = evilOmen(caster, target);
        conduit(caster, target, (other, strength) => void evilOmen(caster, other, strength));
        return done;
      },
      omened: (target: Being) => (omens.get(target.serial)?.until ?? 0) > now(),
      /** Spends an Evil Omen on someone, as a statue's shrug-off does: true if one was there. */
      spendOmen: (target: Being) => {
        const had = (omens.get(target.serial)?.until ?? 0) > now();
        harmed(target);
        return had;
      },
      mindRot: (caster: Being, target: Being) => {
        const why = mindRotOn(caster, target);
        if (!why)
          conduit(caster, target, (other, strength) => void mindRotOn(caster, other, strength));
        return why;
      },
      painSpike: (caster: Being, target: Being) => {
        painSpike(caster, target);
        conduit(caster, target, (other, strength) => painSpike(caster, other, strength));
      },
      poisonStrike: (caster: Being, at: Being) => {
        poisonStrike(caster, at);
        conduit(caster, at, (other, strength) => poisonStrike(caster, other, strength));
      },
      strangle: (caster: Being, target: Being) => {
        strangle(caster, target);
        conduit(caster, target, (other, strength) => strangle(caster, other, strength));
      },
      wither,
      exorcism,
      exorcismProblem,
      transform,
      animate,
      summonFamiliar,
      hasFamiliar,
      vengefulSpirit,
      familiarStruck,
      laidOf,
    });
  },
  {
    about:
      'Necromancy, from Age of Shadows on: the curses, the forms and the raised dead, and what they leave on people.',
    since: 'aos',
  },
);
