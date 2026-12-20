import {
  client,
  isSpellbook,
  system,
  type Being,
  type Casting,
  type EraKey,
  type Picked,
  type ResistKind,
  type SpellInfo,
  type SpellTarget,
  type Spot,
  type Stat,
  type StrikeOptions,
  type Thing,
  type Travel,
} from '@uojs/server/scripting';
import { dice, type MagicRules } from './_magic-rules.ts';
import { sparedByArea } from './_indirect.ts';
import { reflectsBack, spellHarmShare } from './_spell-wards.ts';
import { propertyOf } from '../items/_properties.ts';
import { arcaneCharges, spendArcaneCharges } from '../items/arcane.ts';
import type { Moves } from '../combat/_moves.ts';
import type { BuffIcons, BuffKind } from '../combat/_buff-icons.ts';
import type { Specials } from '../combat/_specials.ts';

/** The eras in order, for a spell's later casting times (castSecondsSince). */
const ERA_ORDER: readonly EraKey[] = [
  't2a',
  'uor',
  'td',
  'lbr',
  'aos',
  'se',
  'ml',
  'sa',
  'hs',
  'tol',
  'ej',
];

/**
 * Magery: the one path every spell is cast through.
 *
 * The path is the same in every era. Casting takes a spellbook holding the
 * spell (or a scroll of it), mana and reagents. The caster speaks the words,
 * stands still for the casting time and can be knocked out of it by a blow.
 * Then comes the target, and only then are the reagents used, the roll
 * against skill made and the mana spent: a fizzle costs reagents but not
 * mana, and a cancelled target costs nothing. The numbers along the way (how
 * long it takes, what breaks it, how harm is reckoned and resisted) are the
 * era's, asked of "magic-rules" (magic-rules-pre-aos.ts, magic-rules-aos.ts).
 *
 * What each spell does is its own script (game/spells); this is what they
 * share, handed to each as its `Casting`. The server keeps only what is so
 * (that someone is casting, and since when) and how the client is shown it.
 * It is offered to the rest of the game under the name "magic": a Being's
 * `cast` is asked of this, and so is the client when it asks for a spell.
 *
 * From Age of Shadows on there are two schools more, cast along the same
 * path with their own numbers:
 * - Necromancy (spells 101 to 116, and Exorcism, 117, from Samurai Empire
 *   on): cast with Necromancy, certain forty points above what each spell
 *   takes (Spirit Speak trained alongside); its own casting times, which
 *   Faster Casting shortens only from Samurai Empire on (as for Magery: two
 *   steps at most, none under Protection); its own reagents; a wait of a
 *   second and a half after; and karma lost for each spell, the longer the
 *   spell the more (necromancy.ts).
 * - Chivalry (spells 201 to 210): cast with Chivalry, certain fifty points
 *   above; no reagents but tithing points, spent even on a failure (Lower
 *   Reagent Cost may spare them); weapons kept in hand; Faster Casting up to
 *   four steps (two for a mage of seventy); most may be cast on the move and
 *   are broken by nothing; the words said in the client's own; a wait of a
 *   second and three quarters after (chivalry.ts).
 * A necromancer's scroll is read with Necromancy at what its spell takes.
 *
 * From Samurai Empire on, Bushido's and Ninjitsu's abilities that are cast
 * (Confidence, Evasion, Counter Attack; Animal Form, Shadowjump, Mirror
 * Image, spells 402 to 404 and 503, 507, 508) go along it too, as samurai
 * and ninja spells; the "moves" system hands them here
 * (game/combat/moves.ts). They have no words, no gesture, no reagents and keep the hands
 * full; they may be cast on the move; the skill they take is said ("You need
 * at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that ability.",
 * 1063013), and so is the mana ("You must have at least
 * ~1_MANA_REQUIREMENT~ Mana to use this ability.", 1060174); the roll runs
 * from twelve and a half points below what each takes to thirty-seven and a
 * half above (a creature never fails), and the mana is spent only when it
 * comes off. Faster Casting does nothing for Bushido and up to four steps
 * for Ninjitsu (Protection taking two back); the wait after is a second and
 * three quarters, less a quarter for each step of Faster Cast Recovery. A
 * ninja's are not seen (they do not reveal the hidden) and are broken by
 * nothing; Animal Form never fails and costs nothing in Samurai Empire. In an
 * animal form nothing else at all may be cast ("You cannot cast that spell in
 * this form.", 1061091), and from Samurai Empire on a Magery spell's harm is
 * evaded whole by someone under Evasion whose parry comes off.
 *
 * From Samurai Empire on: Recall from a runebook's charges
 * needs no Magery at all; Blade Spirits takes three times as long to cast
 * (five times in Age of Shadows, and six seconds more before it); a spell's
 * harm is three times as great on a tamed pet from a dragon that bears pets
 * ill will (a skeletal or serpentine dragon: its "bane of pets" ability, as
 * its blows are).
 *
 * From Mondain's Legacy on: a spell reaches ten tiles, not twelve (the
 * `range` setting's default; Teleport and Shadowjump eleven, Night Sight,
 * Gate Travel and Close Wounds twelve still, by their own `reach`); a Magery
 * spell from a wand takes (3 + circle) quarter seconds, with no Faster
 * Casting, where before it took none; beginning a spell lets go of a weapon's
 * special move; Animal Form costs ten mana, spent as the form is taken or
 * left, with a wait of two and a half seconds after (game/combat/moves.ts).
 *
 * From Mondain's Legacy on there is a school more, Spellweaving (spells 601
 * to 616), an arcanist's, cast along the same path: only by a player who has
 * learnt it ("You must have completed the epic arcanist quest to use this
 * ability.", 1073220; a creature needs nothing of the kind), with no
 * reagents, no gesture and the hands kept full; the mana and the skill each
 * takes are said in the client's words before anything is begun (1060174,
 * 1063013); the roll runs from twelve and a half points of Spellweaving
 * below what each takes to thirty-seven and a half above;
 * mana is spent, and a scroll used, only when it comes off. One that fails
 * makes a sound (0x1D6) and nothing more, and costs no wait; one broken by a
 * blow makes the same sound. Faster Casting takes up to four quarter seconds
 * off (Protection two back); the wait after is a second and a half, less a
 * quarter for each step of Faster Cast Recovery. The strength of the arcane
 * focus the caster carries is read as the casting begins and handed to the
 * spell (its `focus`), and a player is seen to gather the power
 * (spellweaving.ts).
 *
 * From Stygian Abyss on there is one more, Mysticism (spells 678 to 693), a
 * mystic's, cast as a mage's spell is (reagents, words with their gesture,
 * hands emptied but for Enchant, broken by a blow as Magery is, the same wait
 * after) with its own numbers: the roll runs from twenty points of
 * Mysticism below a seventh of a hundred for each circle past the first to
 * twenty above, a scroll reading as two circles lower; the better
 * of Imbuing and Focus raises the harm in place of Evaluating Intelligence
 * (and Focus, where it is the better, is trained by every attempt; Imbuing
 * is not learnt by casting); the mana is the circle's; it takes (3 +
 * circle) quarter seconds (some spells their own), less a quarter for each
 * step of Faster Casting up to two, Protection taking two back; it is
 * resisted by the caster's Mysticism and the circle, never less than the
 * fifth's. A paladin who is a mystic of seventy has Faster Casting held to
 * two, as one who is a mage of seventy has. Enchant asks first what its
 * weapon is to be given, and Spell Trigger, once cast, which spell its stone
 * is to hold (a spell's `choose`): choosing nothing costs nothing. What a
 * spell stone holds is cast at once, without words, reagents or a wait after
 * (mysticism.ts).
 *
 * From Stygian Abyss's Publish 66 (27 May 2010) there are the masteries'
 * abilities too (spells 701 on, in the Book of Masteries: the bard's six), a
 * school of their own cast along the same path: only on the mastery's path,
 * with ninety in its skill and, for a bard's, an instrument (game/skills/masteries.ts),
 * each said in the client's words before anything is begun, and then the
 * mana (1060174); its words are said with no gesture, no reagents are used
 * and the hands are kept full; it takes two and a quarter seconds, less a
 * quarter for each step of Faster Casting up to four, Protection taking two
 * back, and the caster is seen to gather the power. The roll is the
 * masteries system's: the mana is spent only when it comes off, and one that
 * fails fizzles. No ward turns one back. The wait after is a second and a
 * half, less a quarter for each step of Faster Cast Recovery.
 *
 * From High Seas' Publish 69 (16 December 2010) a caster has no more than
 * one Magic Arrow or Nether Bolt in flight: one cast while another is yet to
 * land fizzles, its mana and reagents spent. From Publish 71 (21 July 2011) a
 * toggle spell cast again only ends what it began, for nothing and at once
 * (Enemy of One: a spell's `ends`); and a mystic's harm is held between
 * players by Mysticism's own focus (the strike's `school`, _spell-focus.ts).
 * From Publish 82 (24 June 2013) a heal aggresses the creatures the healed
 * is fighting (game/law/crime.ts).
 *
 * A creature's spell never fails for want of skill, in any school: the roll
 * is made, for what it teaches, and the spell comes off whatever it shows.
 *
 * A creature's own nature may have a say in the spells cast at it
 * (_spell-wards.ts): some turn every harmful spell back on its caster, or a
 * man's (the Harrower's tentacles, a valorite elemental, Semidar), and one
 * may take only a share of a spell's harm for a while (Lord Oaks while his
 * queen lives).
 *
 * From High Seas' Publish 69 (16 December 2010) Magic Reflection turns spells
 * back again, from a pool: so much by the caster's Magery, Inscription and Resisting
 * Spells, a hundred at the most, which each spell turned back wears down by
 * ten for each of its circle (a mage's or a mystic's) or by the skill it
 * takes (a necromancer's, an arcanist's); a spell too great for what is left
 * lands, and empties it. An emptied pool is not tapped again for half a
 * minute; casting the spell again fills a pool that has run low, once half a
 * minute has passed since it was last filled, and otherwise lets the ward go.
 * While it is up the caster's most physical resistance is five less.
 *
 * From Age of Shadows on a player cursed in all three stats (Curse, Mass
 * Curse) resists sixty at the most of fire, cold, poison and energy, ten
 * less than their most, while the curse lasts.
 *
 * Where the reagents are wanting, arcane clothing worn may pay for the spell
 * from its charges instead: as many as a Magery spell's circle (one from
 * Samurai Empire on), one for a Necromancy spell (items/arcane.ts).
 *
 * The travel rules (`travelForbidden`) gain Mondain's Legacy's places in its
 * era: nothing is recalled out of Heartwood or its nine dungeons, nor
 * recalled, gated or marked to or in them; nobody teleports out of Heartwood
 * or into either, so the Teleport spell does nothing within a dungeon of
 * Mondain's Legacy; and no magic at all carries anyone into Blighted Grove's
 * depths, more than ten under the ground, or out of them. That the dungeons
 * refuse Mark, Recall, Gate Travel and Sacred Journey as they are begun is
 * the dungeons' own rule (game/features/ml-dungeons/index.ts).
 *
 * From Stygian Abyss they gain Ter Mur's dungeons: the Abyss, the Underworld
 * and the Stygian Dragon's lair may be recalled and teleported out of and
 * teleported about in, but nothing is recalled, gated or marked to or in
 * them; the Tomb of Kings may only be recalled out of; no magic at all
 * carries anyone into or out of the Underworld's Maze of Death or the hall at
 * the Abyss's way in. Ter Mur's open land is as open to magic as Britannia's.
 */

/** Mana cost by circle, first to eighth. */
const MANA = [4, 6, 9, 11, 14, 20, 40, 50] as const;
const FIZZLE_GRAPHIC = 0x3735;
const FIZZLE_SOUND = 0x5c;
const REFLECT_GRAPHIC = 0x37b9;
/** The icons of the spells that bless or curse one stat. */
const BLESS_ICONS: Readonly<Record<Stat, BuffKind>> = {
  str: 'strength',
  dex: 'agility',
  int: 'cunning',
};
const CURSE_ICONS: Readonly<Record<Stat, BuffKind>> = {
  str: 'weaken',
  dex: 'clumsy',
  int: 'feeble mind',
};
/** What Create Food makes: grapes, a ham, a wedge of cheese, muffins, a fish steak, ribs, a cooked bird, sausage, an apple or a peach. */
const FOODS = [
  0x09d1, 0x09c9, 0x097d, 0x09eb, 0x097b, 0x09f2, 0x09b7, 0x09c0, 0x09d0, 0x09d2,
] as const;

type School =
  | 'magery'
  | 'necromancy'
  | 'chivalry'
  | 'bushido'
  | 'ninjitsu'
  | 'spellweaving'
  | 'mysticism'
  | 'masteries';
/** A spell's school, by its number. */
const schoolOf = (spell: SpellInfo): School =>
  spell.id >= 701 && spell.id <= 745
    ? 'masteries'
    : spell.id >= 678 && spell.id <= 693
      ? 'mysticism'
      : spell.id >= 601 && spell.id <= 699
        ? 'spellweaving'
        : spell.id >= 501 && spell.id <= 599
          ? 'ninjitsu'
          : spell.id >= 401 && spell.id <= 499
            ? 'bushido'
            : spell.id >= 201 && spell.id <= 299
              ? 'chivalry'
              : spell.id >= 101 && spell.id <= 199
                ? 'necromancy'
                : 'magery';
/** The two schools of Samurai Empire, which are cast as abilities. */
const eastern = (school: School): school is 'bushido' | 'ninjitsu' =>
  school === 'bushido' || school === 'ninjitsu';
/** The skill each of those is cast with. */
const EASTERN_SKILL = { bushido: 'Bushido', ninjitsu: 'Ninjitsu' } as const;
/** The wait after a spell of each school, before Faster Cast Recovery, from Age of Shadows on: (6 - FCR) / 4 and (7 - FCR) / 4. */
const RECOVERY: Readonly<Record<Exclude<School, 'magery' | 'mysticism'>, number>> = {
  necromancy: 1.5,
  chivalry: 1.75,
  bushido: 1.75,
  ninjitsu: 1.75,
  spellweaving: 1.5,
  masteries: 1.5,
};
/** The sound of a paladin's spell that comes to nothing. */
const CHIVALRY_FIZZLE = 0x1d6;
/** Mondain's Legacy's nine dungeons, by their regions' names, where its travel rules hold. */
const ML_DUNGEONS: ReadonlySet<string> = new Set([
  'Twisted Weald',
  'Sanctuary',
  'Prism of Light',
  'TheCitadel',
  'Bedlam',
  'Blighted Grove',
  'Painted Caves',
  'Palace of Paroxysmus',
  'Labyrinth',
]);
/** Ter Mur's dungeons, by their regions' names, where Stygian Abyss's travel rules hold (the Tomb of Kings has its own). */
const TER_MUR_DUNGEONS: ReadonlySet<string> = new Set(['Abyss', 'Underworld', 'StygianDragonLair']);
const TER_MUR = 5;
/** High Seas' revamped dungeons that say for themselves where magic may not carry anyone (each a service's `travelForbidden`). */
const DUNGEON_TRAVEL = [
  // Endless Journey's fallen houses, fenced off while their barrels are packed (game/housing/house-collapse.ts).
  'house-collapse',
  'void-pool',
  'despise',
  'exodus-encounter',
  'exploring-the-deep',
  'blackthorn-dungeon',
  // The Treasures of Doom's monastery, reached and left only by its plaque and moongate.
  'treasures-of-doom',
  // Time of Legends' Great Volcano in the Valley of Eodon, where only teleporting carries anyone (features/valley-of-one/index.ts).
  'valley-of-one',
  // Time of Legends' Shadowguard: no magic into or out of an instance in use, but teleporting.
  'shadowguard',
  // Endless Journey's camp before Khaldun: no magic into it, out of it or about it (game/features/treasures-of-khaldun/index.ts).
  'treasures-of-khaldun',
  // A raised champion spawn: no recall or gate into it, none out of it, and no rune marked in it (game/features/champion-spawns/index.ts).
  'champion-spawns',
] as const;

/** What the necromancy and chivalry systems offer, as far as casting asks them. */
const RECALL = 32;
const ANIMAL_FORM = 503;

interface ManaPhase {
  phased(who: Being): boolean;
  spendPhase(who: Being): void;
}
interface Necromancy {
  manaScalar(who: Being): number;
  castProblem(caster: Being, spell: string, school?: string): string | undefined;
  castWith(caster: Being, reagents: readonly number[]): void;
  formOf(who: Being): string | undefined;
  resistMalus(who: Being): number;
}
interface Chivalry {
  tithingOf(who: Being): number;
  spendTithing(who: Being, points: number): void;
}
interface Fame {
  awardKarma(who: Being, offset: number, tell?: boolean): void;
}
/** What the spellweaving system offers, as far as casting asks it. */
interface Spellweaving {
  learned(who: Being): boolean;
  focusOf(who: Being): number;
  healBonus(healer: Being, amount: number): number;
}
/** The sound an arcanist's spell makes when it fails or is broken. */
const ARCANIST_FIZZLE = 0x1d6;
/** What the masteries system offers, as far as casting asks it. */
interface MasteryCasting {
  castProblem(caster: Being, spell: number): string | undefined;
  roll(caster: Being, spell: number): boolean;
}
/** What the mysticism system offers, as far as casting asks it. */
interface Mysticism {
  /** A spell stone has been cast from: it is used up, and its caster waits before using another. */
  stoneUsed(caster: Being, stone: Thing): void;
  /** Whether a weapon in hand channels spells for now, by Enchant. */
  channels(thing: Thing): boolean;
}
/** The skill a mystic's spells are raised by, besides Mysticism: the better of Imbuing and Focus (Imbuing, if they are equal). */
export const mysticBoost = (who: Being): 'Imbuing' | 'Focus' =>
  who.skill('Imbuing') >= who.skill('Focus') ? 'Imbuing' : 'Focus';

/**
 * What a shard's own system offers as "spell-aim" to aim spells in place of the cursor (the
 * assist shard's, which aims at the caster's foe): asked once a spell is cast and wants a
 * target, with its key, its name and what it is aimed at. What it gives is checked as a pick
 * would be; nothing gives the cursor; null lets the spell go, nothing spent, as a cursor
 * cancelled would (a spell the system began itself, whose foe will no longer do).
 */
export interface SpellAim {
  aimFor(
    caster: Being,
    spell: { key: string; name: string; target: NonNullable<SpellInfo['script']['target']> },
  ): Picked | null | undefined;
}

/** One casting: who, what, and the scroll it is read from if it is. */
interface Cast {
  caster: Being;
  spell: SpellInfo;
  scroll: Thing | undefined;
  /** Cast without reagents: from a wand, or by something else that has the spell in it. */
  free: boolean;
  /** For an arcanist's spell: the strength of the arcane focus carried as it was begun. */
  focus: number;
  /** What it is to be aimed at, where that is already chosen: nobody is then asked to pick. */
  at: Picked | undefined;
  /** For a spell that asks its caster to choose (its `choose`): what they chose. */
  chosen?: string;
  /** A mystic's spell cast from a spell stone (its `scroll`): no words, no time, no wait after. */
  stone?: boolean;
  /**
   * Cast from a thing's charges (a runebook's Recall): no reagents, read as
   * from a scroll, and a charge (its `charges`) spent when it works.
   */
  charged?: Thing;
  /**
   * Cast from a wand held in hand: no words, no
   * wait (until Mondain's Legacy: see wandTime), no mana, no reagents and never a fizzle, nor does it keep the
   * caster from their next spell; the wand's charge (its `charges`) is spent.
   */
  wand?: Thing;
  /**
   * Cast from a thing worn that holds the spell (Endless Journey's Mask and
   * Pendant of Khal Ankur, their Meteor Breath): no spellbook, no mana, no
   * reagents and never a fizzle by skill, but its casting time and its
   * words, and it may be disturbed; it comes off only if the thing is still
   * worn, and its one charge (`charges`) is spent.
   */
  worn?: Thing;
}

/** What the afflictions script offers, as far as magic asks it. */
interface Afflictions {
  bless(
    who: Being,
    stats: readonly Stat[],
    offsets: Readonly<Partial<Record<Stat, number>>>,
    seconds: number,
  ): boolean;
  curse(
    who: Being,
    stats: readonly Stat[],
    offsets: Readonly<Partial<Record<Stat, number>>>,
    seconds: number,
  ): boolean;
  free(who: Being): void;
  poison(who: Being, level: number, by: Being | undefined): boolean;
  cure(who: Being, by?: Being): boolean;
  wardProblem(who: Being): string | undefined;
  wardEnded(who: Being): void;
  protect(who: Being, chance: number, seconds: number): void;
  armour(who: Being, bonus: number, seconds: number): boolean;
  nightSight(who: Being, seconds: number, light: number): boolean;
}

export default system(
  'magic',
  ({ engine, shard, settings, provide, use, onHurt, onDeath, onLogout }) => {
    const mine = settings({
      range: {
        label: 'How far a spell reaches',
        help: "Twelve tiles before Mondain's Legacy; ten from it on. A few spells keep a reach of their own (Teleport, Night Sight, Gate Travel, Close Wounds, Shadowjump).",
        type: 'number',
        default: 12,
        byEra: { ml: 10 },
        min: 1,
        max: 18,
        unit: 'tiles',
      },
      recoverySeconds: {
        label: 'Wait between one spell and the next',
        help: 'Three quarters of a second before Age of Shadows; a second and a half from it on.',
        type: 'number',
        default: 0.75,
        byEra: { aos: 1.5 },
        min: 0,
        max: 30,
        step: 0.05,
        unit: 'seconds',
      },
      gateSeconds: {
        label: 'How long a moongate stays open',
        type: 'number',
        default: 30,
        min: 5,
        max: 600,
        unit: 'seconds',
      },
    });

    const afflictions = (): Afflictions | undefined => use<Afflictions>('afflictions');
    /** The era's numbers. Magic cannot be cast without them, so their absence is a mistake that is said at once. */
    const rules = (): MagicRules => {
      const found = use<MagicRules>('magic-rules');
      if (!found)
        throw new Error(
          'no system provides "magic-rules": spells need the numbers of an era (magic-rules-pre-aos.ts or magic-rules-aos.ts)',
        );
      return found;
    };
    /** Runs a spell's harm as that spell's (game/combat/combat.ts); as it is, where there is no fight to say so. */
    const asSpell = <T>(run: () => T, name?: string): T => {
      const fight = use<{ asSpell<R>(run: () => R, name?: string): R }>('combat');
      return fight ? fight.asSpell(run, name) : run();
    };
    const combat = ():
      | {
          harm(
            target: Being,
            amount: number,
            kinds: Partial<Record<ResistKind, number>>,
            from?: Being,
          ): void;
        }
      | undefined => use('combat');
    const manaFor = (spell: SpellInfo, caster?: Being): number => {
      const own = caster ? spell.script.manaFor?.(caster) : undefined;
      if (own !== undefined) return Math.max(0, Math.round(own));
      return spell.script.mana === undefined
        ? (MANA[spell.script.circle - 1] ?? 50)
        : Math.max(0, Math.round(spell.script.mana));
    };
    /** From Stygian Abyss on, a mana phasing orb's phase: the caster's next uses of mana are free (game/features/treasure-maps/artifacts.ts). */
    const phasing = (): ManaPhase | undefined => use<ManaPhase>('treasure-artifacts');
    /** What a spell costs this caster: its mana, made dearer by Mind Rot and Purge Magic's curse and cheaper by Lower Mana Cost, as the era has it; none in a mana phase. */
    const costOf = (caster: Being, spell: SpellInfo): number =>
      phasing()?.phased(caster)
        ? 0
        : rules().manaCost(
            caster,
            manaFor(spell, caster),
            (use<Necromancy>('necromancy')?.manaScalar(caster) ?? 1) +
              (use<{ purgeCursed?(who: Being): boolean }>('mysticism')?.purgeCursed?.(caster)
                ? 0.5
                : 0),
          );
    /** A spell's mana spent: or, in a mana phase, one of its free uses. */
    const pay = (caster: Being, mana: number): void => {
      const phase = phasing();
      if (phase?.phased(caster)) phase.spendPhase(caster);
      else caster.setMana(caster.mana - mana);
    };
    /** Who is in the middle of casting what, so that a blow knows what it might break. */
    const castingNow = new Map<number, Cast>();
    const magery = (caster: Being): number => caster.skill('Magery');
    const here = (who: Being): Required<Spot> => ({ map: who.map, x: who.x, y: who.y, z: who.z });

    /** The pets standing by someone go where magic takes them. */
    const bringPets = (master: Being, from: Spot): void =>
      void use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(master, from);

    /** The puff and pop of a spell that came to nothing, without saying so. */
    /** The bolts of which a caster may have only one in flight, from High Seas. */
    const ONE_IN_FLIGHT: ReadonlySet<string> = new Set(['magic arrow', 'nether bolt']);
    /** The spells that restart the caster's swing as they come off, from Time of Legends' Publish 92 ("reset swing timer on use"). */
    const RESET_SWING: ReadonlySet<string> = new Set([
      'animal form',
      'cleanse by fire',
      'confidence',
      'evasion',
    ]);
    const fizzleQuietly = (caster: Being): void =>
      engine.glow(caster, FIZZLE_GRAPHIC, 6, 30, FIZZLE_SOUND, true);
    const fizzle = (caster: Being): void => {
      fizzleQuietly(caster);
      caster.tell('The spell fizzles.');
      // From Time of Legends a spell that fails ends a wrestler's Rampage (game/skills/mastery-abilities.ts).
      use<{ castFailed(caster: Being): void }>('mastery-abilities')?.castFailed(caster);
    };

    // ---- casting --------------------------------------------------------------

    /**
     * Begins casting: checks, words of power and gesture, then the casting time.
     * `scroll` is the scroll being read, if any. `granted` is for a casting a
     * script has given leave for, which needs no spellbook; `free` is for one
     * that uses no reagents either.
     */
    function cast(
      caster: Being,
      id: number,
      scroll?: Thing,
      {
        granted = false,
        free = false,
        at,
        charged,
        wand,
        worn,
        chosen,
        stone = false,
      }: {
        granted?: boolean;
        free?: boolean;
        at?: Picked;
        charged?: Thing;
        wand?: Thing;
        worn?: Thing;
        chosen?: string;
        stone?: boolean;
      } = {},
    ): void {
      // Cast from a thing worn: no spellbook asked.
      if (worn) granted = true;
      const spell = engine.spell(id);
      if (!spell) return caster.tell('That spell is not available yet.');
      const { script } = spell;
      if (caster.dead) return caster.tell('You cannot cast spells while dead.');
      if (caster.casting) return caster.tell('You are already casting a spell.');
      if (caster.aiming) {
        // In some eras a new spell lets the one being aimed go; in others it waits.
        if (!rules().newCastCancelsAim()) return caster.tell('You are already casting a spell.');
        caster.setAiming(false);
        caster.dismissCursor();
      }
      if (caster.paralyzed) return caster.tell('You can not cast a spell while frozen.');
      if (!wand && engine.now() < caster.spellReadyAt)
        return caster.tell('You have not yet recovered from casting a spell.');
      // Staff cast from memory, so they can test without a library.
      if (
        !scroll &&
        !granted &&
        caster.staffRank === 0 &&
        caster.isPlayer &&
        !engine.inSpellbook(caster, id)
      )
        return caster.tell('You do not have that spell!');
      const forbidden = engine.forbidden('cast', caster, spell.name);
      if (forbidden !== undefined) return caster.tell(forbidden);
      // A toggle cast again only ends what it began, at no cost and in no time (Enemy of One, from High Seas' Publish 71).
      const ends = script.ends;
      if (ends && !wand && engine.attempt(`spell ${spell.key}, ends`, () => ends(caster))) return;
      const school = schoolOf(spell);
      // In an animal form nothing may be cast but the three of Ninjitsu's that say so.
      if (use<Moves>('moves')?.barsSpell?.(caster, spell.id)) return caster.tellCliloc(1061091); // You cannot cast that spell in this form.
      // Bushido's and Ninjitsu's say the skill they take, and the mana, in their own words.
      if (eastern(school)) {
        const named = EASTERN_SKILL[school];
        const least = script.skill ?? 0;
        if (caster.skill(named) < least)
          return caster.tellCliloc(1063013, undefined, {
            args: `${least.toFixed(1)}\t${named}\t `,
          }); // You need at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that ability.
        const mana = costOf(caster, spell);
        if (caster.mana < mana)
          return caster.tellCliloc(1060174, undefined, { args: String(mana) }); // You must have at least ~1_MANA_REQUIREMENT~ Mana to use this ability.
      }
      // An arcanist's: only for one who has learnt the art; then the mana, then the skill, each in the client's words.
      if (school === 'spellweaving') {
        if (caster.isPlayer && !use<Spellweaving>('spellweaving')?.learned(caster))
          return caster.tellCliloc(1073220); // You must have completed the epic arcanist quest to use this ability.
        const mana = costOf(caster, spell);
        if (caster.mana < mana)
          return caster.tellCliloc(1060174, undefined, { args: String(mana) }); // You must have at least ~1_MANA_REQUIREMENT~ Mana to use this ability.
        const least = script.skill ?? 0;
        if (caster.skill('Spellweaving') < least)
          return caster.tellCliloc(1063013, undefined, { args: `${least.toFixed(1)}	#1044114` }); // You need at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that ability.
      }
      // A mastery's ability: the skill, the path and, for a bard's, an instrument (game/skills/masteries.ts); then the mana in the client's words.
      if (school === 'masteries') {
        const art = use<MasteryCasting>('masteries');
        const why = art ? art.castProblem(caster, spell.id) : 'That ability is not available.';
        if (why) return why.trim() ? caster.tell(why) : undefined;
      }
      // A paladin's spell takes tithing points as well as mana: "You must have at least ~1_TITHE_REQUIREMENT~ Tithing Points to use this ability,"
      if (
        school === 'chivalry' &&
        caster.isPlayer &&
        (use<Chivalry>('chivalry')?.tithingOf(caster) ?? 0) < (script.tithing ?? 0)
      )
        return caster.tellCliloc(1060173, undefined, { args: String(script.tithing ?? 0) });
      const mana = wand || worn ? 0 : costOf(caster, spell);
      if (caster.mana < mana)
        return school === 'chivalry' || school === 'masteries'
          ? caster.tellCliloc(1060174, undefined, { args: String(mana) })
          : caster.tell('Insufficient mana for this spell.');
      // Some forms a necromancer takes allow no other spells (Horrific Beast).
      const blocked = use<Necromancy>('necromancy')?.castProblem(caster, spell.name, school);
      if (blocked) return caster.tell(blocked);
      if (
        script.notInTown &&
        caster.town?.guarded &&
        // A city of Vice vs Virtue's battle has no guards while it lasts (game/features/vice-vs-virtue/index.ts).
        use<{ unguarded(who: Being): boolean }>('vvv')?.unguarded(caster) !== true
      )
        return caster.tell('You cannot cast this in town!');
      const casting: Cast = {
        caster,
        spell,
        scroll,
        free: free || charged !== undefined || wand !== undefined || worn !== undefined,
        // The focus is read as the casting begins.
        focus:
          school === 'spellweaving' ? (use<Spellweaving>('spellweaving')?.focusOf(caster) ?? 0) : 0,
        at,
        ...(charged ? { charged } : {}),
        ...(wand ? { wand } : {}),
        ...(worn ? { worn } : {}),
        ...(chosen !== undefined ? { chosen } : {}),
        ...(stone && school === 'mysticism' && scroll ? { stone: true } : {}),
      };
      // Asked before there is a casting to speak of: the verbs that are about the caster alone still answer.
      const problem = canCast({ ...casting, scroll: undefined });
      // Words of nothing but space are a refusal said in no words: the spell's own script has said what it would.
      if (problem) return problem.trim() ? caster.tell(problem) : undefined;
      // A spell that asks a choice first (Enchant) is begun only once one is made, with it; choosing nothing costs nothing.
      if (script.choose && !script.chooseAfterCasting && chosen === undefined) {
        const ask = script.choose;
        engine.attempt(`spell ${spell.key}, choose`, () =>
          ask(caster, (choice) => {
            if (choice !== undefined && !caster.dead && !caster.gone)
              cast(caster, id, scroll, {
                granted,
                free,
                ...(at ? { at } : {}),
                ...(charged ? { charged } : {}),
                stone,
                chosen: choice,
              });
          }),
        );
        return;
      }

      // A ninja's abilities are not seen, nor the Shadow mastery (721), which is used hidden.
      if (school !== 'ninjitsu' && spell.id !== 721) caster.reveal();
      if (caster.isPlayer)
        engine.announce('spell.cast', {
          ...engine.describe(caster),
          spell: spell.name,
          school: schoolOf(spell),
        });
      // A wand says nothing, and stays in hand; nor are Bushido's and Ninjitsu's said, nor what a spell stone casts.
      // (A mastery's ability may have no words at all: Warcry, Thrust and the like.)
      if (!wand && !eastern(school) && !casting.stone && script.words) {
        // A paladin's words are said with no gesture; a necromancer's with their own; a mystic's with theirs.
        caster.utter(
          script.words,
          script.gesture ??
            (school === 'chivalry' || school === 'spellweaving' || school === 'masteries'
              ? -1
              : school === 'necromancy'
                ? 203
                : school === 'mysticism'
                  ? 230
                  : script.target === 'harmful'
                    ? 212
                    : 224),
        );
      }
      // A mage empties their hands, and a mystic (but for Enchant, which is cast on the weapon in hand).
      if (!wand && (school === 'magery' || (school === 'mysticism' && spell.key !== 'enchant')))
        clearHands(caster);
      castingNow.set(caster.serial, casting);
      // From Mondain's Legacy on, beginning any spell lets go of a weapon's special move.
      if (engine.era.atLeast('ml')) use<Specials>('weapon-abilities')?.choose(caster, 0);
      // A spell stone casts at once.
      const seconds = casting.stone ? 0 : wand ? wandTime(spell) : castTime(caster, spell);
      // An arcanist, or a mystic, is seen to gather the power for as long as it takes (a player; a creature is not).
      if (
        (school === 'spellweaving' || school === 'mysticism' || school === 'masteries') &&
        caster.isPlayer &&
        seconds > 0
      )
        engine.glow(caster, 0x37c4, 87, Math.trunc(seconds * 28), 0);
      // As long as the era says for the circle, or the school for the spell. Until it is up the caster cannot step, unless the spell lets them.
      caster.beginCasting(
        seconds,
        script.circle,
        () => {
          castingNow.delete(caster.serial);
          aim(casting);
        },
        script.walking === true,
      );
    }

    /**
     * How long a spell takes: Magery's by the era's rules for its circle (Blade Spirits six seconds more before Age of Shadows,
     * five times that in it, three times from Samurai Empire on);
     * Necromancy's as the spell says, less a quarter second for each step of Faster Casting from Samurai Empire on, up to two,
     * Protection taking two back (none in Age of Shadows); Chivalry's less a quarter second for each step of Faster Casting, up to
     * four (two for a mage of seventy), Protection taking two back.
     */
    /** Casting as under Protection: the spell itself, or from Time of Legends an Urali Trance Tonic (game/features/valley-of-eodon/eodonian-potions.ts). */
    const castsAsProtected = (caster: Being): boolean =>
      caster.resistMod('protection') !== undefined || propertyOf(caster, 'protectedCasting') > 0;
    function castTime(caster: Being, spell: SpellInfo): number {
      const school = schoolOf(spell);
      if (school === 'magery') {
        const seconds = rules().castSeconds(caster, spell.script.circle);
        // Blade Spirits: from Age of Shadows on five times what any spell of its circle takes (three
        // from Samurai Empire), the tenth of a second the casting begins early by taken off once; before it, six seconds more.
        if (spell.key !== 'blade spirits') return seconds;
        if (!engine.era.atLeast('aos')) return seconds + 6;
        return (seconds + 0.1) * (engine.era.atLeast('se') ? 3 : 5) - 0.1;
      }
      const base = ownSeconds(spell) ?? 1;
      // Faster Casting does nothing for Bushido, and up to four steps for Ninjitsu.
      if (school === 'bushido') return Math.max(0.25, base);
      if (school === 'ninjitsu') {
        let faster = Math.min(4, propertyOf(caster, 'castSpeed'));
        if (castsAsProtected(caster)) faster = Math.min(2, faster - 2);
        return Math.max(0.25, base - faster * 0.25);
      }
      if (school === 'necromancy') {
        if (!engine.era.atLeast('se')) return base;
        let faster = Math.min(2, propertyOf(caster, 'castSpeed'));
        if (castsAsProtected(caster)) faster = Math.min(0, faster - 2);
        return Math.max(0.25, base - faster * 0.25);
      }
      // A mystic's: (3 + circle) quarter seconds, or its own, less a quarter second for each step of Faster Casting, up to two,
      // Protection taking two back.
      if (school === 'mysticism') {
        const own = ownSeconds(spell) ?? (3 + spell.script.circle) * 0.25;
        let faster = Math.min(2, propertyOf(caster, 'castSpeed'));
        if (castsAsProtected(caster)) faster = Math.min(0, faster - 2);
        return Math.max(0.25, own - faster * 0.25);
      }
      // An arcanist's Faster Casting goes to four steps, whatever their Magery; a paladin's to two for a mage of seventy
      // (or, from Stygian Abyss on, a mystic of seventy).
      const most =
        school === 'chivalry' &&
        (caster.skill('Magery') >= 70 ||
          (engine.era.atLeast('sa') && caster.skill('Mysticism') >= 70))
          ? 2
          : 4;
      let faster = Math.min(most, propertyOf(caster, 'castSpeed'));
      if (castsAsProtected(caster)) faster = Math.min(most - 2, faster - 2);
      return Math.max(0.25, base - faster * 0.25);
    }

    /**
     * How long a spell takes from a wand: no time at all before Mondain's Legacy; from it on, a Magery spell's
     * (3 + circle) quarter seconds (the tenth of a second the casting begins early by taken off), another's own,
     * with no Faster Casting either way.
     */
    function wandTime(spell: SpellInfo): number {
      if (!engine.era.atLeast('ml')) return 0;
      if (schoolOf(spell) === 'magery') return (3 + spell.script.circle) * 0.25 - 0.1;
      if (schoolOf(spell) === 'mysticism')
        return ownSeconds(spell) ?? (3 + spell.script.circle) * 0.25;
      return ownSeconds(spell) ?? 1;
    }

    /** A spell's own casting time in the world's era: the latest of its later times that holds (castSecondsSince), or its own. */
    function ownSeconds(spell: SpellInfo): number | undefined {
      const later = spell.script.castSecondsSince;
      if (later) {
        let found: number | undefined;
        for (const era of ERA_ORDER)
          if (later[era] !== undefined && engine.era.atLeast(era)) found = later[era];
        if (found !== undefined) return found;
      }
      return spell.script.castSeconds;
    }

    /** How far a spell reaches for its caster: its own reach, where it has one, or the shard's. */
    const reachOf = (casting: Cast): number => {
      const { caster, spell } = casting;
      const ask = spell.script.reach;
      return (ask && engine.attempt(`spell ${spell.key}, reach`, () => ask(caster))) ?? mine.range;
    };

    /** Whether the spell's own script lets it be begun: why not, if not. */
    const canCast = (casting: Cast): string | undefined => {
      const { caster, spell } = casting;
      const ask = spell.script.canCast;
      return (
        (ask && engine.attempt(`spell ${spell.key}, canCast`, () => ask(caster, verbs(casting)))) ||
        undefined
      );
    };

    /** Whether the spell's own script will have what was picked: why not, if not. Asked before anything is spent, and before any ward on the target is tried. */
    const canTarget = (casting: Cast, picked: Picked): string | undefined => {
      const { caster, spell } = casting;
      const ask = spell.script.canTarget;
      return (
        (ask &&
          engine.attempt(`spell ${spell.key}, canTarget`, () =>
            ask(caster, picked, verbs(casting)),
          )) ||
        undefined
      );
    };

    /** Until when each caster's Magic Arrow or Nether Bolt is in flight, by serial (from High Seas). */
    const inFlight = new Map<number, number>();

    /** Commits the spell and, if it comes off, lets it do what it does. */
    function loose(casting: Cast, picked: Picked): void {
      const { caster, spell } = casting;
      if (!commit(casting)) return;
      // From High Seas' Publish 69 (16 December 2010) no more than one Magic Arrow or Nether Bolt of a caster's is in flight: another cast meanwhile fizzles.
      if (ONE_IN_FLIGHT.has(spell.key) && picked.being && engine.era.atLeast('hs')) {
        if ((inFlight.get(caster.serial) ?? 0) > engine.now()) return fizzle(caster);
        inFlight.set(caster.serial, engine.now() + rules().delaySeconds());
      }
      const aimed: SpellTarget = {};
      // A harmful spell may be turned back on its caster, as any is.
      // A mastery's ability is no spell a ward turns back.
      const struck =
        picked.being &&
        (spell.script.target === 'harmful' && schoolOf(spell) !== 'masteries'
          ? reflected(casting, picked.being)
          : picked.being);
      if (struck) aimed.being = struck;
      if (struck && picked.being && !struck.is(picked.being)) aimed.reflectedBy = picked.being;
      if (picked.spot) aimed.spot = { ...picked.spot };
      if (picked.thing) aimed.thing = picked.thing;
      // Where it went: told once it is spent and comes off, as spell.cast is told when it is begun.
      if (caster.isPlayer)
        engine.announce('spell.loosed', {
          ...engine.describe(caster),
          spell: spell.name,
          school: schoolOf(spell),
          target: aimed.being ? engine.describe(aimed.being) : null,
          thing: aimed.thing ? { serial: aimed.thing.serial, name: aimed.thing.name } : null,
          spot: aimed.spot ? { x: aimed.spot.x, y: aimed.spot.y, z: aimed.spot.z } : null,
          reflectedBy: aimed.reflectedBy ? engine.describe(aimed.reflectedBy) : null,
        });
      // What the spell does is a spell's harm, for what asks (the hidden it may reveal, from Mondain's Legacy: game/combat/combat.ts).
      engine.attempt(`spell ${spell.key}`, () =>
        asSpell(() => spell.script.cast(caster, aimed, verbs(casting)), spell.name),
      );
      // From Time of Legends' Publish 92 Animal Form, Cleanse by Fire, Confidence and Evasion restart the swing.
      if (RESET_SWING.has(spell.key) && engine.era.atLeast('tol'))
        use<{ resetSwing(who: Being): void }>('combat')?.resetSwing(caster);
      // From Time of Legends a harmful spell that comes off feeds a wrestler's Rampage (game/skills/mastery-abilities.ts).
      if (spell.script.target === 'harmful' && schoolOf(spell) !== 'masteries')
        use<{ harmfulCast(caster: Being): void }>('mastery-abilities')?.harmfulCast(caster);
    }

    /** Spells are cast with empty hands: what is held goes to the pack, except a spellbook of any school and, where the era has it, what channels spells. */
    function clearHands(caster: Being): void {
      if (!caster.isPlayer || !caster.pack) return;
      const held = caster.inHands.filter(
        (thing) =>
          !isSpellbook(thing.graphic) &&
          !rules().staysInHand(thing) &&
          // A weapon Enchant has made to channel spells, for as long as it lasts.
          !use<Mysticism>('mysticism')?.channels(thing),
      );
      for (const thing of held) caster.stow(thing);
      if (held.length > 0) caster.refreshStatus();
    }

    /** The casting time is up: the caster may move again and, unless the spell is for themselves, picks a target. */
    function aim(casting: Cast): void {
      const { caster, spell } = casting;
      const target = spell.script.target ?? 'self';
      if (caster.dead || caster.gone) return;
      const school = schoolOf(spell);
      // What a spell stone casts leaves no wait after it.
      if (casting.stone) caster.setSpellReadyAt(engine.now());
      else if (!casting.wand)
        caster.setSpellReadyAt(
          engine.now() +
            rules().recoverySeconds(
              caster,
              spell.script.recoverySeconds ??
                (school === 'magery' || school === 'mysticism'
                  ? mine.recoverySeconds
                  : RECOVERY[school]),
            ),
        );

      // A spell that asks its choice once it is cast (Spell Trigger): nothing is spent until one is made.
      const ask = spell.script.choose;
      if (ask && spell.script.chooseAfterCasting && casting.chosen === undefined) {
        engine.attempt(`spell ${spell.key}, choose`, () =>
          ask(caster, (choice) => {
            if (choice === undefined || caster.dead || caster.gone) return;
            loose({ ...casting, chosen: choice }, {});
          }),
        );
        return;
      }

      if (target === 'self') return loose(casting, {});
      // Aimed already: by a creature, which has no cursor to be handed, or by whatever cast it for them.
      if (casting.at) return release(casting, casting.at);
      // A shard's own system may aim it in place of the cursor (`spell-aim`): where none does, or it has nothing to give, the cursor comes as ever.
      const aimed = engine.attempt(`spell ${spell.key}, spell-aim`, () =>
        use<SpellAim>('spell-aim')?.aimFor(caster, { key: spell.key, name: spell.name, target }),
      );
      if (aimed === null) return;
      if (aimed) return release(casting, aimed);
      if (spell.script.prompt) caster.tell(spell.script.prompt);
      caster.setAiming(true);
      const mood = target === 'harmful' ? 'harmful' : target === 'helpful' ? 'helpful' : undefined;
      caster.pickThen(
        (picked) => {
          caster.setAiming(false);
          if (picked) release(casting, picked);
        },
        undefined,
        { ground: target === 'spot', ...(mood ? { mood } : {}) },
      );
    }

    /**
     * The moment a spell is committed: reagents are used, the roll against
     * skill is made, and the mana is spent. Returns false if it comes to nothing.
     */
    /** From `skill`: nothing below `from`, sure at `to`, and the share between. */
    const band = (skill: number, from: number, to: number): number =>
      skill >= to ? 1 : skill < from ? 0 : (skill - from) / Math.max(1, to - from);

    /**
     * The share of casts of a spell a caster gets off for their skill, as each school's roll has it:
     * Magery and Mysticism across a forty-point band centred on the circle (a scroll or a charge
     * reads two circles lower); Necromancy from what the spell takes to forty above (from a scroll,
     * at it; Vampiric Embrace from eighty to a hundred and twenty for one with the ninety-nine);
     * Chivalry from what it takes to fifty above; Bushido, Ninjitsu and Spellweaving from twelve and a
     * half below what it takes to thirty-seven and a half above. 1 for any spell with no such roll.
     * Magery's and Mysticism's are as the roll takes them, below 0 or above 1 where the skill is
     * far off: the service's `chance` holds them to 0 to 1.
     */
    function chanceOf(caster: Being, spell: SpellInfo, lower = false): number {
      const least = spell.script.skill ?? 0;
      switch (schoolOf(spell)) {
        case 'magery':
        case 'mysticism': {
          if (spell.script.circle === undefined) return 1;
          const centre = (100 / 7) * (spell.script.circle - 1 - (lower ? 2 : 0));
          const skill = schoolOf(spell) === 'magery' ? magery(caster) : caster.skill('Mysticism');
          // As the roll takes it, below 0 and above 1 too: odds below 0 train nothing (checkSkill).
          return (skill - (centre - 20)) / 40;
        }
        case 'necromancy': {
          const skill = caster.skill('Necromancy');
          if (spell.id === 113 && skill >= 99 && !lower) return band(skill, 80, 120);
          return band(skill, least, lower ? least : least + 40);
        }
        case 'chivalry':
          return band(caster.skill('Chivalry'), least, least + 50);
        case 'bushido':
        case 'ninjitsu':
          if (spell.id === ANIMAL_FORM) return 1;
          return band(
            caster.skill(EASTERN_SKILL[schoolOf(spell) as 'bushido' | 'ninjitsu']),
            least - 12.5,
            least + 37.5,
          );
        case 'spellweaving':
          return band(caster.skill('Spellweaving'), least - 12.5, least + 37.5);
        default:
          return 1;
      }
    }

    function commit(casting: Cast): boolean {
      const { caster, spell, scroll } = casting;
      if (caster.dead) return false;
      // From a wand: it comes off, for a charge, if the wand is still in hand and has one.
      if (casting.wand) {
        const charges = Number(casting.wand.data['charges'] ?? 0);
        if (
          !casting.wand.exists ||
          charges <= 0 ||
          !caster.inHands.some((held) => held.serial === casting.wand?.serial)
        ) {
          fizzle(caster);
          return false;
        }
        casting.wand.set('charges', charges - 1);
        if (charges === 1) caster.tellCliloc(1019073); // This item is out of charges.
        return true;
      }
      // From a thing worn (the Mask of Khal Ankur's Meteor Breath): it comes off, for its charge, if it is still worn and charged.
      if (casting.worn) {
        const worn = casting.worn;
        const charges = Number(worn.data['charges'] ?? 1);
        if (
          !worn.exists ||
          charges <= 0 ||
          !caster.worn().some(({ thing }) => thing.serial === worn.serial)
        ) {
          fizzle(caster);
          return false;
        }
        worn.set('charges', charges - 1);
        return true;
      }
      const school = schoolOf(spell);
      if (school === 'chivalry') return commitChivalry(casting);
      if (school === 'spellweaving') return commitSpellweaving(casting);
      if (school === 'mysticism') return commitMysticism(casting);
      if (school === 'masteries') return commitMastery(casting);
      if (eastern(school)) return commitEastern(casting, school);
      // From a thing's charges: it must still be there, with a charge left.
      if (
        casting.charged &&
        (!casting.charged.exists || Number(casting.charged.data['charges'] ?? 0) <= 0)
      ) {
        caster.tellCliloc(502412); // There are no charges left on that item.
        return false;
      }
      if (scroll) {
        if (!scroll.exists || scroll.amount < 1 || !scroll.holder?.is(caster)) {
          fizzle(caster);
          return false;
        }
      } else if (!payReagents(casting, school)) return false;
      const mana = costOf(caster, spell);
      if (caster.mana < mana) {
        caster.tell('Insufficient mana for this spell.');
        return false;
      }
      if (school === 'necromancy') {
        // Spirit Speak is trained by every attempt; then Necromancy, certain forty points above what the spell takes (from a scroll, at it).
        caster.checkSkill('Spirit Speak', caster.skill('Spirit Speak') / 120);
        // Vampiric Embrace comes off from eighty to a hundred and twenty, for one with the ninety-nine it takes (chanceOf).
        if (
          caster.isPlayer &&
          !caster.checkSkill('Necromancy', chanceOf(caster, spell, !!scroll))
        ) {
          fizzle(caster);
          return false;
        }
        pay(caster, mana);
        if (scroll) scroll.consume(1);
        // The darker the art, the more karma it costs: forty, and ten for every quarter second of the spell. Exorcism costs none.
        if (spell.key !== 'exorcism') {
          let cost = 40 + Math.trunc(10 * ((ownSeconds(spell) ?? 1) / 0.25));
          // From Mondain's Legacy (Publish 36) Increased Karma Loss worn makes it the greater by its share: this loss alone.
          if (engine.era.atLeast('ml')) {
            const more = propertyOf(caster, 'increasedKarmaLoss');
            if (more > 0) cost += Math.trunc((cost * more) / 100);
          }
          use<Fame>('fame')?.awardKarma(caster, -cost);
        }
        return true;
      }
      // Success runs from 0 to 100% across a 40-point band of skill centred on the circle; a scroll reads as two circles lower (chanceOf).
      caster.checkSkill('Evaluating Intelligence', caster.skill('Evaluating Intelligence') / 120);
      // A wraith recalls without fail, whatever its Magery; and from Samurai Empire on so does
      // anyone from a runebook's charges.
      const sure =
        spell.id === RECALL &&
        (use<Necromancy>('necromancy')?.formOf(caster) === 'wraith form' ||
          (casting.charged !== undefined && engine.era.atLeast('se')));
      // A creature's spell never fails for want of skill.
      if (
        !sure &&
        !caster.checkSkill(
          'Magery',
          chanceOf(caster, spell, scroll !== undefined || casting.charged !== undefined),
        ) &&
        caster.isPlayer
      ) {
        fizzle(caster);
        return false;
      }
      pay(caster, mana);
      if (scroll) scroll.consume(1);
      // A charge of what it was cast from is spent.
      const charges = Number(casting.charged?.data['charges'] ?? 0);
      if (casting.charged && charges > 0) casting.charged.set('charges', charges - 1);
      // Garlic burns a vampire who casts with it.
      use<Necromancy>('necromancy')?.castWith(caster, spell.reagents);
      return true;
    }

    /**
     * A paladin's spell: the tithing points are spent first (Lower Reagent Cost
     * may spare them), and lost if the spell fails; the roll is fifty points
     * wide from what the spell takes; mana is spent only on success. A creature
     * never fails.
     */
    function commitChivalry(casting: Cast): boolean {
      const { caster, spell } = casting;
      const chivalry = use<Chivalry>('chivalry');
      const tithing =
        caster.isPlayer && caster.staffRank === 0 && !rules().reagentsSpared(caster)
          ? (spell.script.tithing ?? 0)
          : 0;
      const mana = costOf(caster, spell);
      if ((chivalry?.tithingOf(caster) ?? 0) < tithing) {
        caster.tellCliloc(1060173, undefined, { args: String(spell.script.tithing ?? 0) });
        return false;
      }
      if (caster.mana < mana) {
        caster.tellCliloc(1060174, undefined, { args: String(mana) });
        return false;
      }
      if (tithing > 0) chivalry?.spendTithing(caster, tithing);
      if (caster.isPlayer && !caster.checkSkill('Chivalry', chanceOf(caster, spell))) {
        caster.sound(CHIVALRY_FIZZLE);
        // A failed prayer costs no wait.
        caster.setSpellReadyAt(engine.now());
        return false;
      }
      pay(caster, mana);
      return true;
    }

    /**
     * One of Bushido's or Ninjitsu's, whether it fizzles: the skill it takes ("You need ~1_SKILL_REQUIREMENT~
     * Bushido skill to perform that attack!", 1070768, or Ninjitsu's,
     * 1063352) and the mana are looked at again; then the roll, from twelve
     * and a half points below what it takes to thirty-seven and a half above
     * (a creature never fails), and the mana is spent. Animal Form never
     * fails, trains nothing here, and pays for itself (game/combat/moves.ts).
     */
    function commitEastern(casting: Cast, school: 'bushido' | 'ninjitsu'): boolean {
      const { caster, spell } = casting;
      if (spell.id === ANIMAL_FORM) return true;
      const named = EASTERN_SKILL[school];
      const least = spell.script.skill ?? 0;
      const mana = costOf(caster, spell);
      if (caster.skill(named) < least) {
        caster.tellCliloc(school === 'bushido' ? 1070768 : 1063352, undefined, {
          args: least.toFixed(1),
        });
        return false;
      }
      if (caster.mana < mana) {
        caster.tellCliloc(1060174, undefined, { args: String(mana) }); // You must have at least ~1_MANA_REQUIREMENT~ Mana to use this ability.
        return false;
      }
      if (!caster.checkSkill(named, chanceOf(caster, spell)) && caster.isPlayer) {
        fizzle(caster);
        return false;
      }
      pay(caster, mana);
      return true;
    }

    /**
     * An arcanist's spell, whether it comes off: the scroll it is read from
     * must still be there; then the mana; then the roll, from twelve and a
     * half points of Spellweaving below what it takes to thirty-seven and a
     * half above (a creature never fails). A failure makes only its
     * sound and costs no wait; mana is spent, and the scroll used, only on
     * success.
     */
    function commitSpellweaving(casting: Cast): boolean {
      const { caster, spell, scroll } = casting;
      if (scroll && (!scroll.exists || scroll.amount < 1 || !scroll.holder?.is(caster))) {
        caster.sound(ARCANIST_FIZZLE);
        caster.setSpellReadyAt(engine.now());
        return false;
      }
      const mana = costOf(caster, spell);
      if (caster.mana < mana) {
        caster.tell('Insufficient mana for this spell.');
        return false;
      }
      if (!caster.checkSkill('Spellweaving', chanceOf(caster, spell)) && caster.isPlayer) {
        caster.sound(ARCANIST_FIZZLE);
        caster.setSpellReadyAt(engine.now());
        return false;
      }
      pay(caster, mana);
      if (scroll) scroll.consume(1);
      return true;
    }

    /**
     * A mystic's spell, whether it comes off: the scroll (or spell stone) it
     * is read from must still be there; the reagents are used, as a mage's
     * are, unless it is read; then the mana; then the roll, from twenty points
     * of Mysticism below a seventh of a hundred for each circle past the first
     * to twenty above (a creature never fails), a scroll or a stone reading as
     * two circles lower. Focus is trained by every attempt, if it is the
     * better of Imbuing and Focus. Mana is spent, and the scroll used, only on success; a spell
     * stone is used and its caster waits five minutes before another.
     */
    function commitMysticism(casting: Cast): boolean {
      const { caster, spell, scroll } = casting;
      if (scroll && (!scroll.exists || scroll.amount < 1 || !scroll.holder?.is(caster))) {
        fizzle(caster);
        return false;
      }
      if (!scroll && !payReagents(casting, 'mysticism')) return false;
      const mana = costOf(caster, spell);
      if (caster.mana < mana) {
        caster.tell('Insufficient mana for this spell.');
        return false;
      }
      // Focus is trained by every attempt, where it is the better of the two; Imbuing, a craft, is not learnt by casting.
      const boost = mysticBoost(caster);
      if (boost === 'Focus') caster.checkSkill(boost, caster.skill(boost) / 120);
      if (
        !caster.checkSkill('Mysticism', chanceOf(caster, spell, scroll !== undefined)) &&
        caster.isPlayer
      ) {
        fizzle(caster);
        return false;
      }
      pay(caster, mana);
      if (scroll && casting.stone) use<Mysticism>('mysticism')?.stoneUsed(caster, scroll);
      else if (scroll) scroll.consume(1);
      use<Necromancy>('necromancy')?.castWith(caster, spell.reagents);
      return true;
    }

    /**
     * A mastery's ability, whether it comes off: the mana is looked at again;
     * then the masteries system's roll (a bard's instrument is played, well
     * or badly, and Musicianship tried with the skill: game/skills/masteries.ts). The
     * mana is spent only when it comes off; one that fails fizzles.
     */
    function commitMastery(casting: Cast): boolean {
      const { caster, spell } = casting;
      const mana = costOf(caster, spell);
      if (caster.mana < mana) {
        caster.tellCliloc(1060174, undefined, { args: String(mana) }); // You must have at least ~1_MANA_REQUIREMENT~ Mana to use this ability.
        return false;
      }
      if (!use<MasteryCasting>('masteries')?.roll(caster, spell.id)) {
        fizzle(caster);
        return false;
      }
      pay(caster, mana);
      return true;
    }

    /**
     * The reagents of a spell, used whether or not it works, from the pack or
     * from any bag within it: not for one cast
     * free, by staff or by a creature, or when Lower Reagent Cost spares them;
     * where they are wanting, arcane clothing's charges may pay. False, with
     * the words for it, if they cannot be had.
     */
    /** The stacks a spell's reagents would come from, wherever in the pack they are kept (a pouch of reagents within it serves as well): none where one is wanting. */
    function reagentStacks(caster: Being, spell: SpellInfo): (Thing | undefined)[] {
      const carried: Thing[] = [];
      const gather = (container: Thing): void => {
        for (const thing of container.contents()) {
          carried.push(thing);
          if (thing.isContainer) gather(thing);
        }
      };
      if (caster.pack) gather(caster.pack);
      return spell.reagents.map((reagent) =>
        carried.find((thing) => thing.graphic === reagent && thing.amount >= 1),
      );
    }

    /**
     * Whether a caster could pay a spell's reagents (a paladin's, its tithing points) now, using none: they carry them, worn arcane
     * clothing holds charges enough, or they are spared for certain (staff, a creature, Lower
     * Reagent Cost of a hundred). For what begins a spell on someone's behalf (a shard's own
     * system), so that it does not begin one that will want for them.
     */
    const hasReagents = (caster: Being, id: number): boolean => {
      const spell = engine.spell(id);
      if (!spell) return false;
      // A paladin's spell takes tithing points in place of reagents, whatever spares them, from every player.
      if (schoolOf(spell) === 'chivalry')
        return (
          !caster.isPlayer ||
          (use<Chivalry>('chivalry')?.tithingOf(caster) ?? 0) >= (spell.script.tithing ?? 0)
        );
      if (caster.staffRank > 0 || !caster.isPlayer) return true;
      if (engine.era.atLeast('aos') && propertyOf(caster, 'lowerReagentCost') >= 100) return true;
      if (reagentStacks(caster, spell).every((stack) => stack !== undefined)) return true;
      const school = schoolOf(spell);
      const owed = school === 'magery' && !engine.era.atLeast('se') ? spell.script.circle : 1;
      const charges = caster
        .worn()
        .reduce((sum, { thing }) => sum + arcaneCharges(thing).charges, 0);
      return charges >= owed;
    };

    function payReagents(casting: Cast, school: School): boolean {
      const { caster, spell } = casting;
      if (
        casting.free ||
        caster.staffRank > 0 ||
        !caster.isPlayer ||
        rules().reagentsSpared(caster)
      )
        return true;
      const stacks = reagentStacks(caster, spell);
      if (stacks.every((stack): stack is Thing => stack !== undefined)) {
        for (const stack of stacks) stack.consume(1);
        return true;
      }
      // Without them, the charges of arcane clothing worn may pay instead.
      if (
        spendArcaneCharges(
          caster,
          school === 'magery' && !engine.era.atLeast('se') ? spell.script.circle : 1,
        )
      )
        return true;
      caster.tell('More reagents are needed for this spell.');
      return false;
    }

    /**
     * A blow, or a spell meant to rattle, breaks a caster's concentration unless a ward holds;
     * harm (`hurt`), from Stygian Abyss on, not if Casting Focus or Resonance keeps it (game/items/sa-properties.ts).
     */
    function disturb(who: Being, hurt = false): void {
      // Only players are rattled: a creature's spell, a pet's among them, and a staff member's, go on through blows and curses.
      if (!who.isPlayer || who.staffRank > 0) return;
      if (who.casting) {
        // Most of a paladin's spells are broken by nothing, nor are a ninja's.
        const now = castingNow.get(who.serial);
        if (now && schoolOf(now.spell) === 'chivalry' && !now.spell.script.disturbable) return;
        if (now && schoolOf(now.spell) === 'ninjitsu') return;
        // Whether this blow breaks it is the era's to say: the circle, and any ward.
        if (!rules().disturbed(who, who.castingCircle ?? 1)) return;
        if (hurt && use<{ keepsFocus(who: Being): boolean }>('sa-properties')?.keepsFocus(who))
          return;
        castingNow.delete(who.serial);
        const progress = who.breakCasting() ?? 0;
        who.setSpellReadyAt(engine.now() + rules().afterDisturbSeconds(progress));
        // An arcanist's makes its own sound, and no puff.
        if (now && schoolOf(now.spell) === 'spellweaving') who.sound(ARCANIST_FIZZLE);
        else fizzleQuietly(who);
        who.tell('Your concentration is disturbed, thus ruining thy spell.');
      } else if (who.aiming) {
        who.setAiming(false);
        who.dismissCursor();
      }
    }

    /** Death, or leaving, ends a spell in the making without ceremony. */
    const abandon = (who: Being): void => {
      castingNow.delete(who.serial);
      who.stopCasting();
    };

    /** Says why a spell will not do, unless the words are only space: a refusal in no words, the script having said what it would. */
    const quietly = (caster: Being, why: string): void => void (why.trim() && caster.tell(why));

    /** The caster has chosen a target: check it, commit the spell, and let it do what it does. */
    function release(casting: Cast, picked: Picked): void {
      const { caster, spell } = casting;
      const { script } = spell;
      if (caster.dead || caster.gone) return;
      // In some eras a caster held fast by the time they aim loses the spell.
      if (caster.paralyzed && rules().heldFizzles()) {
        caster.tell('You can not cast a spell while frozen.');
        return fizzleQuietly(caster);
      }

      if (script.target === 'spot') {
        const struck = picked.being;
        const clicked = struck ? here(struck) : picked.spot;
        if (!clicked) return caster.tell('That is too far away.');
        const spot = { x: clicked.x, y: clicked.y, z: clicked.z ?? caster.z };
        const reach = reachOf(casting);
        const far = Math.abs(spot.x - caster.x) > reach || Math.abs(spot.y - caster.y) > reach;
        if (far && script.standable === undefined) return caster.tell('That is too far away.');
        // A spell that needs somewhere to stand says why a spot will not do before anything is spent.
        if (script.standable !== undefined) {
          const z = far ? undefined : engine.standableZ({ map: caster.map, x: spot.x, y: spot.y });
          if (z === undefined) return caster.tell(script.standable);
          spot.z = z;
        }
        if (!caster.lineTo(struck ?? spot)) return caster.tell('Target can not be seen.');
        const unfit = canTarget(casting, { spot });
        if (unfit) return quietly(caster, unfit);
        return loose(casting, { spot });
      }

      if (script.target === 'item') {
        const thing = picked.thing;
        if (!thing?.exists) return caster.tell('That is not there.');
        const lies = thing.spot;
        const reachable = thing.holder
          ? thing.holder.is(caster)
          : lies !== undefined &&
            thing.map === caster.map &&
            caster.distanceTo(lies) <= reachOf(casting);
        if (!reachable) return caster.tell('That is too far away.');
        if (!caster.lineTo(thing)) return caster.tell('Target can not be seen.');
        // Whether the thing will do is checked before the spell is spent.
        const unfit = canTarget(casting, { thing });
        if (unfit) return quietly(caster, unfit);
        return loose(casting, { thing });
      }

      const target = picked.being;
      if (
        !target ||
        target.gone ||
        target.map !== caster.map ||
        caster.distanceTo(target) > reachOf(casting)
      )
        return caster.tell('That is too far away.');
      if (!caster.notices(target) || !caster.lineTo(target))
        return caster.tell('Target can not be seen.');
      if (target.dead && !script.ghosts) return caster.tell('That is not alive.');
      if (script.target === 'harmful' && !target.dead) {
        if (target.is(caster) || target.invulnerable) return caster.tell('You cannot harm that.');
        const forbidden = engine.forbidden('harm', caster, target);
        if (forbidden !== undefined) return caster.tell(forbidden);
      }
      if (script.target === 'helpful' && !target.is(caster)) {
        const forbidden = engine.forbidden('help', caster, target);
        if (forbidden !== undefined) return caster.tell(forbidden);
      }
      const unfit = canTarget(casting, { being: target });
      if (unfit) return quietly(caster, unfit);
      loose(casting, { being: target });
    }

    // ---- harm -----------------------------------------------------------------

    /**
     * A ward of Magic Reflection turns a harmful spell back on whoever cast it.
     * Each spell wears the ward down by its circle; from High Seas the ward
     * is a pool, worn down as `poolTurnsBack` says. Where no ward turns
     * it, a creature's own nature may (_spell-wards.ts). Returns who ends up
     * struck.
     */
    function reflected(casting: Cast, target: Being): Being {
      const { caster } = casting;
      if (target.is(caster)) return target;
      const turned = (): Being => {
        engine.glow(target, REFLECT_GRAPHIC, 10, 5, 0);
        // The quarrel is still the caster's doing.
        engine.harmed(caster, target);
        return caster;
      };
      if (pooled(target)) {
        if (poolTurnsBack(casting, target)) return turned();
      } else {
        const ward = target.wards.magicReflect;
        if (ward > 0) {
          const left = ward - casting.spell.script.circle;
          if (left <= 0) afflictions()?.wardEnded(target);
          else target.setWard('magicReflect', left);
          if (left >= 0) return turned();
        }
      }
      return reflectsBack(target, caster) ? turned() : target;
    }

    // ---- Magic Reflection's pool, from High Seas' Publish 69 ----------------------

    /** How long an emptied pool is not tapped, and how long after a filling before the next, in seconds. */
    const POOL_WAIT = 30;
    /** Each one's pool while their Magic Reflection is up: what is left of it, and when it may next be filled. */
    const pools = new Map<number, { left: number; fillAt: number }>();
    /** Until when each one's pool may not be tapped, having been emptied or let go too soon. */
    const poolWaits = new Map<number, number>();
    /** Whether someone's Magic Reflection is the later one, which turns spells back from a pool. */
    const pooled = (who: Being): boolean =>
      engine.era.atLeast('hs') && who.resistMod('magic reflection') !== undefined;
    /** A full pool: a twentieth of Magery, and of Inscription from fifty, for each seven and a half hundredths of Resisting Spells and once more; a hundred at the most. */
    const fullPool = (who: Being): number => {
      const scribe = who.skill('Inscription');
      return Math.min(
        100,
        Math.trunc(
          (who.skill('Magery') / 20 + (scribe >= 50 ? scribe / 20 : 0)) *
            (1 + Math.floor(who.skill('Resisting Spells') * 0.075)),
        ),
      );
    };
    /** The ward's icon: what it does to each resistance, to the most physical resistance, and what is left of the pool. */
    const poolIcon = (who: Being): void => {
      const physical = who.resistMod('magic reflection')?.physical ?? 0;
      use<BuffIcons>('buff-icons')?.show(who, 'magic reflection', {
        secondary: 1149979,
        args: [physical, '+10', '+10', '+10', '+10', '-5', pools.get(who.serial)?.left ?? 0],
      });
    };
    /** What a spell takes from a pool that turns it back: ten for each circle of a mage's or a mystic's, the skill a necromancer's or an arcanist's takes, nothing for another's. */
    const poolCost = (spell: SpellInfo): number => {
      const school = schoolOf(spell);
      if (school === 'magery' || school === 'mysticism') return spell.script.circle * 10;
      if (school === 'necromancy' || school === 'spellweaving')
        return Math.trunc(spell.script.skill ?? 0);
      return 0;
    };
    /** Whether a pool turns a spell back: it does while it holds what the spell takes; a spell too great for it lands, and empties it. */
    function poolTurnsBack(casting: Cast, target: Being): boolean {
      const pool = pools.get(target.serial) ?? { left: 0, fillAt: 0 };
      pools.set(target.serial, pool);
      const cost = poolCost(casting.spell);
      if (cost > pool.left) {
        target.tellCliloc(1149981); // Your magic is not great enough to reflect the incoming spell.
        pool.left = 0;
        poolWaits.set(target.serial, engine.now() + POOL_WAIT);
        poolIcon(target);
        return false;
      }
      target.tellCliloc(1149980); // You reflect the incoming spell.
      pool.left -= cost;
      if (pool.left === 0) {
        target.tellCliloc(1150066); // Your magic reflection pool has been depleted.
        poolWaits.set(target.serial, engine.now() + POOL_WAIT);
      }
      poolIcon(target);
      return true;
    }
    /** Lets a pooled Magic Reflection go, however it ends (cast again, or purged). */
    function endPool(who: Being): void {
      who.setResistMod('magic reflection', undefined);
      delete who.data['laid magic reflection'];
      pools.delete(who.serial);
      use<BuffIcons>('buff-icons')?.hide(who, 'magic reflection');
      who.refreshStatus();
    }
    /**
     * Magic Reflection cast, from High Seas' Publish 69: it goes up, with a full
     * pool unless one was emptied (or let go) within the last half minute;
     * cast again, it fills a pool that has run low, if half a minute has
     * passed since it was last filled, and otherwise comes down.
     */
    function poolReflection(caster: Being): void {
      const wait = Math.ceil((poolWaits.get(caster.serial) ?? 0) - engine.now());
      const waiting = (): void =>
        caster.tellCliloc(1150073, undefined, { args: String(Math.max(1, wait)) }); // You must wait ~1_seconds~ seconds to tap into your magic reflection pool.
      engine.glow(caster, 0x375a, 10, 15, 0x1e9);
      if (caster.resistMod('magic reflection') === undefined) {
        caster.setResistMod('magic reflection', {
          physical: -(20 - Math.trunc(caster.skill('Inscription') / 20)),
          fire: 10,
          cold: 10,
          poison: 10,
          energy: 10,
        });
        caster.data['laid magic reflection'] = { physicalResistCap: -5 };
        const left = wait > 0 ? 0 : fullPool(caster);
        pools.set(caster.serial, { left, fillAt: left > 0 ? engine.now() + POOL_WAIT : 0 });
        if (wait > 0) waiting();
        poolIcon(caster);
        return caster.refreshStatus();
      }
      if (wait > 0) return waiting();
      const pool = pools.get(caster.serial) ?? { left: 0, fillAt: 0 };
      pools.set(caster.serial, pool);
      const full = fullPool(caster);
      if (pool.fillAt <= engine.now() && full > pool.left) {
        pool.left = full;
        pool.fillAt = engine.now() + POOL_WAIT;
        caster.tellCliloc(1150072); // Your magic reflection pool has been replenished.
        return poolIcon(caster);
      }
      // Let go before it could be filled again: it is not tapped until then.
      if (pool.fillAt > engine.now()) poolWaits.set(caster.serial, pool.fillAt);
      caster.sound(0x1ed);
      endPool(caster);
    }

    /** What an Evil Omen takes off the target's Resisting Spells against any spell. */
    const omenMalus = (target: Being): number =>
      use<Necromancy>('necromancy')?.resistMalus(target) ?? 0;

    /**
     * Whether the target shrugs the spell off, by Resisting Spells (less an
     * Evil Omen's malus) against the caster's Magery and the spell's circle,
     * or at a `fixed` percentage where the spell has one of its own (pre-AOS
     * Mana Drain and Mana Vampire). Being tested trains it either way. Tells
     * them if so.
     */
    function resisted(casting: Cast, target: Being, fixed?: number): boolean {
      if (schoolOf(casting.spell) === 'mysticism') return mysticResisted(casting, target);
      const trained = target.skill('Resisting Spells');
      const resist = trained - omenMalus(target);
      const circle = casting.spell.script.circle - 1;
      const percent =
        fixed ??
        Math.max(resist / 5, resist - ((magery(casting.caster) - 20) / 5 + (1 + circle) * 5)) / 2;
      // Being tested is what trains it, up to what a spell of this circle can teach.
      if (percent > 0 && trained < (1 + circle) * 10 + (1 + Math.floor(circle / 6)) * 25)
        target.checkSkill('Resisting Spells', trained / 120);
      if (percent <= 0 || percent / 100 < Math.random()) return false;
      target.tell('You feel yourself resisting magical energy.');
      return true;
    }

    /**
     * Whether the target shrugs a mystic's spell off: as a mage's, by the
     * caster's Mysticism and the circle (no lower than the fifth), and
     * nothing said of it here; each spell says what it says.
     */
    function mysticResisted(casting: Cast, target: Being): boolean {
      const trained = target.skill('Resisting Spells');
      const resist = trained - omenMalus(target);
      const circle = Math.max(5, casting.spell.script.circle);
      const percent =
        Math.max(resist / 5, resist - ((casting.caster.skill('Mysticism') - 20) / 5 + circle * 5)) /
        2;
      if (percent <= 0) return false;
      if (percent >= 100) return true;
      if (trained < circle * 10 + Math.trunc(circle / 6) * 25)
        target.checkSkill('Resisting Spells', trained / 120);
      return percent / 100 >= Math.random();
    }

    /** Deals a spell's damage to one target, as the era reckons it, and a moment late if the spell travels. */
    function strike(casting: Cast, target: Being, base: number, given: StrikeOptions): void {
      const { caster } = casting;
      // A mystic's harm is raised by the better of their Imbuing and Focus.
      const options =
        schoolOf(casting.spell) === 'mysticism'
          ? { ...given, skill: given.skill ?? mysticBoost(caster), school: 'Mysticism' }
          : given;
      const reckoned = rules().strike(caster, target, base, options, () =>
        resisted(casting, target),
      );
      // Evasion turns a Magery spell's harm aside whole, when the parry comes off (from Samurai Empire on).
      if (
        schoolOf(casting.spell) === 'magery' &&
        options.scaled !== false &&
        !target.is(caster) &&
        use<Moves>('moves')?.evadesSpell?.(target)
      )
        reckoned.amount = 0;
      const amount = Math.max(
        0,
        Math.floor(
          engine.adjusted(
            'spellDamage',
            caster,
            target,
            reckoned.amount * petBane(caster, target) * spellHarmShare(target),
          ),
        ),
      );
      const land = (): void => {
        if (target.dead || target.gone) return;
        // Where the era has kinds of harm, the target's resistances to them have their say as it lands.
        const fight = combat();
        asSpell(() => {
          if (amount > 0 && reckoned.kinds && fight)
            fight.harm(target, amount, reckoned.kinds, caster);
          else if (amount > 0) target.damage(amount, caster);
          else engine.harmed(caster, target);
        }, casting.spell.name);
        // Being struck by a spell is being attacked.
        if (!target.is(caster) && !target.dead && !target.fighting) target.attack(caster);
      };
      // Marked at once, so the caster is answerable from the moment the spell leaves their hands.
      if (!target.is(caster)) engine.harmed(caster, target);
      if (options.delayed) engine.later(rules().delaySeconds(), land);
      else land();
    }

    /** Three times the harm on a tamed pet, from Samurai Empire on, from a wild dragon that bears pets ill will (its "bane of pets"). */
    const petBane = (caster: Being, target: Being): number =>
      engine.era.atLeast('se') &&
      !caster.isPlayer &&
      caster.masterSerial === undefined &&
      !caster.summoned &&
      caster.natural?.abilities.includes('bane of pets') === true &&
      !target.isPlayer &&
      target.masterSerial !== undefined &&
      !target.summoned
        ? 3
        : 1;

    /** How much a blessing or a curse changes each of the stats it touches, and for how long, as the era has it. */
    function statChanges(
      curse: boolean,
      caster: Being,
      target: Being,
      stats: readonly Stat[],
    ): { offsets: Partial<Record<Stat, number>>; seconds: number; percent: number | undefined } {
      const offsets: Partial<Record<Stat, number>> = {};
      let seconds = 0;
      let percent: number | undefined;
      for (const stat of stats) {
        const change = rules().statChange(curse, caster, target, stat);
        offsets[stat] = change.offset;
        seconds = change.seconds;
        percent = change.percent;
      }
      return { offsets, seconds, percent };
    }

    /**
     * The icon a blessing or a curse shows, from Mondain's Legacy on: one
     * stat's own (Strength, Clumsy...), or all three's, with the share of
     * each stat it changes, in per cent.
     */
    function statIcon(
      casting: Cast,
      target: Being,
      curse: boolean,
      stats: readonly Stat[],
      change: {
        offsets: Partial<Record<Stat, number>>;
        seconds: number;
        percent: number | undefined;
      },
    ): void {
      const [only] = stats;
      const kind: BuffKind | undefined =
        stats.length === 3
          ? curse
            ? casting.spell.name === 'Mass Curse'
              ? 'mass curse'
              : 'curse'
            : 'bless'
          : stats.length === 1 && only
            ? (curse ? CURSE_ICONS : BLESS_ICONS)[only]
            : undefined;
      if (!kind) return;
      const shares = stats.map((stat) => change.percent ?? change.offsets[stat] ?? 0);
      use<BuffIcons>('buff-icons')?.show(target, kind, { seconds: change.seconds, args: shares });
    }

    /**
     * From Age of Shadows on a player under a curse of all three stats (Curse, Mass Curse) resists ten less at
     * the most of fire, cold, poison and energy, for as long as it lasts: laid on them as properties are
     * (game/items/_properties.ts), and taken away with the curse, however it ends.
     */
    function curbResists(target: Being, seconds: number): void {
      if (!engine.era.atLeast('aos') || !target.isPlayer) return;
      const laid = {
        fireResistCap: -10,
        coldResistCap: -10,
        poisonResistCap: -10,
        energyResistCap: -10,
      };
      target.data['laid curse'] = laid;
      target.refreshStatus();
      const until = engine.now() + seconds;
      const watch = (): void => {
        if (target.gone || target.data['laid curse'] !== laid) return;
        const cursed = (['str', 'dex', 'int'] as const).some(
          (stat) => target.statMod(stat, 'curse') !== 0,
        );
        if (cursed && !target.dead && engine.now() < until) return void engine.later(1, watch);
        delete target.data['laid curse'];
        target.refreshStatus();
      };
      engine.later(1, watch);
    }

    /** Lowers stats; a spell that rattles as well as weakens. */
    function curse(
      casting: Cast,
      target: Being,
      stats: readonly Stat[],
      graphic: number,
      sound: number,
    ): void {
      engine.harmed(casting.caster, target);
      // From Stygian Abyss on, a mystic in Stone Form may shrug a curse off (mysticism.ts).
      if (use<{ stoneResists(who: Being): boolean }>('mysticism')?.stoneResists(target))
        return casting.caster.tellCliloc(1080192); // Your target resists your ability reduction magic.
      const change = statChanges(true, casting.caster, target, stats);
      // A curse of all three stats is shorter on one under a bard's Resilience (game/skills/masteries.ts).
      if (stats.length === 3)
        change.seconds *=
          1 - (use<{ resilience(who: Being): number }>('masteries')?.resilience(target) ?? 0);
      if (!afflictions()?.curse(target, stats, change.offsets, change.seconds))
        return fizzleQuietly(casting.caster);
      statIcon(casting, target, true, stats, change);
      if (stats.length === 3) curbResists(target, change.seconds);
      disturb(target);
      afflictions()?.free(target);
      engine.glow(target, graphic, 10, 15, sound);
    }

    function poison(casting: Cast, target: Being): void {
      const { caster } = casting;
      engine.harmed(caster, target);
      disturb(target);
      afflictions()?.free(target);
      engine.glow(target, 0x374a, 10, 15, 0x205);
      if (resisted(casting, target)) return;
      // A mystic in Stone Form may shrug it off too, as if resisting (mysticism.ts).
      if (use<{ stoneResists(who: Being): boolean }>('mysticism')?.stoneResists(target))
        return target.tell('You feel yourself resisting magical energy.');
      // Magery and Poisoning together decide how strong, as the era reckons it.
      const level = rules().poisonLevel(caster, target);
      if (level >= 0) afflictions()?.poison(target, level, caster);
    }

    /** Mana Drain and Mana Vampire: how much is taken, and what becomes of it, is the era's. */
    function drain(casting: Cast, target: Being, resistChance: number, toCaster: boolean): void {
      const { caster } = casting;
      engine.harmed(caster, target);
      disturb(target);
      afflictions()?.free(target);
      engine.glow(target, 0x374a, 10, 15, toCaster ? 0x1f9 : 0x1f8);
      rules().drain(caster, target, toCaster, resistChance, () =>
        resisted(casting, target, resistChance * 100),
      );
    }

    // ---- help -----------------------------------------------------------------

    /** Mends someone by an amount, with the look and sound of it. */
    function heal(casting: Cast, target: Being, amount: number, sound: number): void {
      engine.glow(target, 0x376a, 9, 32, sound);
      // Arcane Empowerment makes a caster's healing stronger (spellweaving.ts).
      const healing =
        use<Spellweaving>('spellweaving')?.healBonus(casting.caster, Math.floor(amount)) ??
        Math.floor(amount);
      const before = target.hits;
      target.heal(healing, casting.caster);
      engine.helped(casting.caster, target);
      // From High Seas' Publish 82, aggression against the creatures the healed is fighting (game/law/crime.ts).
      use<{ healed(healer: Being, patient: Being, amount: number): void }>('law')?.healed(
        casting.caster,
        target,
        target.hits - before,
      );
    }

    /** Raises stats for a time, as the era reckons it. A blessing as strong already on them makes the spell come to nothing. */
    function bless(
      casting: Cast,
      target: Being,
      stats: readonly Stat[],
      graphic: number,
      sound: number,
    ): void {
      const change = statChanges(false, casting.caster, target, stats);
      if (!afflictions()?.bless(target, stats, change.offsets, change.seconds))
        return fizzleQuietly(casting.caster);
      statIcon(casting, target, false, stats, change);
      engine.glow(target, graphic, 10, 15, sound);
      engine.helped(casting.caster, target);
    }

    /** Who is hidden by magic, by the mark their hiding was given: a hiding of their own since has another. */
    const veils = new Map<number, unknown>();

    /** Hides someone by magic for a time, unless something gives them away sooner. */
    function veil(target: Being, seconds: number): void {
      // What forbids hiding says why (a Humility Hunt, from Time of Legends).
      const forbidden = engine.forbidden('hide', target, 'spell');
      if (forbidden) return target.tell(forbidden);
      target.hide();
      const mark = target.hidingMark;
      veils.set(target.serial, mark);
      // Its icon in place of hiding's, counting down, from Mondain's Legacy on.
      const icons = use<BuffIcons>('buff-icons');
      icons?.hide(target, 'hiding');
      icons?.show(target, 'invisibility', { seconds });
      engine.later(seconds, () => {
        if (veils.get(target.serial) === mark) veils.delete(target.serial);
        if (target.hidingMark === mark) target.reveal();
      });
    }

    /**
     * Whether someone is in the heat of battle, and so not to be carried off by magic: at odds with another
     * player (what serves a player quarrels as its master does) whom they struck at; before Age of Shadows, one
     * who struck at them as well. A fight with a creature that is nobody's holds no one back.
     */
    const inBattle = (who: Being): boolean => {
      const law = use<{ heatOfBattle(who: Being, aggressedOnly?: boolean): boolean }>('law');
      if (law) return law.heatOfBattle(who, engine.era.atLeast('aos'));
      const withPlayer = (
        quarrels: ReadonlyMap<number, { player: boolean; serves?: boolean }>,
      ): boolean =>
        [...quarrels.values()].some((quarrel) => quarrel.player || quarrel.serves === true);
      return (
        withPlayer(who.quarrels.aggressed) ||
        (!engine.era.atLeast('aos') && withPlayer(who.quarrels.aggressors))
      );
    };

    /** The travelling spells are not for escaping justice or a fight, and Recall not for the overloaded. */
    function travelProblem(caster: Being, alsoWeight: boolean): string | undefined {
      if (caster.criminal) return "Thou'rt a criminal and cannot escape so easily.";
      if (inBattle(caster)) return 'Wouldst thou flee during the heat of battle??';
      if (alsoWeight && caster.overloaded) return 'Thou art too encumbered to move.';
      return undefined;
    }

    /** Cure and Arch Cure: the stronger the poison, the likelier the cure fails. `penalty` is Arch Cure's point off the chance. */
    function cure(casting: Cast, targets: readonly Being[], penalty: number): void {
      const { caster } = casting;
      let cured = 0;
      for (const target of targets) {
        engine.glow(target, 0x373a, 10, 15, 0x1e0);
        const level = target.poisonLevel;
        if (level === undefined) continue;
        engine.helped(caster, target);
        const chance =
          (10000 +
            Math.floor(magery(caster) * 75) -
            (level + 1) * rules().cureFactor(level, penalty > 0)) /
            100 -
          penalty;
        if (chance > Math.random() * 100) {
          afflictions()?.cure(target, caster);
          target.tell('You have been cured of all poisons.');
          cured++;
        } else {
          target.tell('You have failed to cure your target!');
        }
      }
      const [only] = targets;
      if (cured > 0 && !(targets.length === 1 && only?.is(caster)))
        caster.tell('You have cured the target of all poisons.');
    }

    function nightSight(casting: Cast, target: Being): void {
      const level = rules().nightSightLevel(casting.caster, target);
      const minutes = dice(15, 25);
      if (!afflictions()?.nightSight(target, minutes * 60, level))
        return casting.caster.tell('That target already has night sight.');
      engine.glow(target, 0x376a, 9, 32, 0x1e3);
    }

    function createFood(caster: Being): void {
      if (!caster.pack) return;
      caster.give(FOODS[Math.floor(Math.random() * FOODS.length)] ?? FOODS[0]);
      engine.glow(caster, 0, 10, 5, 0x1e2);
      caster.tell('You magically create food in your backpack.');
      caster.refreshStatus();
    }

    /** Offers a ghost life again: they are asked, and rise only if they will. */
    function raise(casting: Cast, ghost: Being): void {
      const { caster } = casting;
      engine.glow(ghost, 0x376a, 10, 16, 0x214);
      // The window gives no reason, whoever casts it (a creature's offer would otherwise read as a healer's).
      engine.offerResurrection(
        caster,
        ghost,
        () => {
          if (ghost.gone || !ghost.dead || !engine.resurrect(ghost)) return;
          engine.helped(caster, ghost);
          // From Time of Legends, raising another player is Spirituality (game/social/virtues.ts).
          use<{ raised(healer: Being, ghost: Being): void }>('virtues')?.raised(caster, ghost);
          // Raised by a player, a murderer pays for it.
          if (use<{ murdererPenalty(who: Being): boolean }>('law')?.murdererPenalty(ghost))
            ghost.recomputeStats();
        },
        { message: 'generic' },
      );
    }

    // ---- travel ---------------------------------------------------------------

    function blink(casting: Cast, to: Spot): void {
      const { caster } = casting;
      if (caster.overloaded) return caster.tell('Thou art too encumbered to move.');
      engine.sparkle(here(caster), 0x3728, 0x1fe);
      engine.teleport(caster, to);
      engine.sparkle({ ...to, map: caster.map }, 0x3728, 0x1fe);
    }

    /** The books that hold runes, by kind: aimed at, one stands for its default rune. */
    const RUNE_BOOKS: ReadonlySet<string> = new Set(['runebook', 'runic atlas']);
    /** The rune a travelling spell is aimed at: the thing itself, or for a book of runes its default rune (none, if none is set). */
    function runeAimedAt(thing: Thing): Thing | undefined {
      if (!RUNE_BOOKS.has(thing.kind ?? '')) return thing;
      const chosen = Number(thing.data['default'] ?? 0);
      return thing.contents().find((one) => engine.isRune(one) && one.serial === chosen);
    }

    /** Whether a ship lies over a spot (a house's is no ship's). */
    const shipAt = (spot: Spot): boolean => {
      const multi = engine.houseAt(spot);
      return (
        multi !== undefined &&
        use<{ find(serial: number): number | undefined }>('boats')?.find(multi.serial) !== undefined
      );
    };

    /**
     * Where a marked place takes someone: the place itself; or, where a house stands over it, from Age of
     * Shadows on the spot before the house's door, as a rune marked in a house leads to. Nowhere before Age of
     * Shadows, when no magic carries anyone into a house, nor ever onto a ship that lies over it.
     */
    function landingOf(mark: {
      map: number;
      x: number;
      y: number;
      z: number;
    }): { map: number; x: number; y: number; z: number } | undefined {
      const house = engine.houseAt(mark);
      if (!house) return mark;
      if (shipAt(mark) || !engine.era.atLeast('aos')) return undefined;
      const door = use<{ banSpotOf(house: number): Required<Spot> | undefined }>(
        'houses',
      )?.banSpotOf(house.serial);
      return door ? { map: door.map, x: door.x, y: door.y, z: door.z } : undefined;
    }

    /** Why a rune will not do for the spell being cast on it, if it will not. Checked before the spell is spent. */
    function runeProblem(
      casting: Cast,
      aimed: Thing,
      purpose: 'mark' | 'travel' | 'recall' | 'gate',
    ): string | undefined {
      const { caster } = casting;
      const rune = purpose === 'mark' ? aimed : runeAimedAt(aimed);
      if (!rune) return 'Target is not marked.'; // 502354
      if (purpose === 'mark') {
        if (!engine.isRune(rune)) return 'I cannot mark that object.';
        if (!rune.holder?.is(caster))
          return 'You must have this rune in your backpack in order to mark it.';
        // Before Age of Shadows nothing is marked within a house.
        if (
          !engine.era.atLeast('aos') &&
          engine.houseAt(here(caster)) !== undefined &&
          !shipAt(here(caster))
        )
          return 'That location is blocked.'; // 501942
        return travelForbidden('mark', here(caster), caster);
      }
      // A ship's rune or key leads to the ship, wherever it is now (game/world/boats.ts).
      const ship = leadsTo(rune, caster);
      if (ship === undefined && !engine.isRune(rune) && !writMark(rune))
        return 'I can not recall from that object.';
      if (typeof ship === 'number') {
        caster.tellCliloc(ship);
        return ' ';
      }
      const mark = ship ?? markOf(rune);
      if (!mark) return 'That rune is not yet marked.';
      const gate = purpose === 'gate';
      // To another facet only from Age of Shadows on, and only to one this world has in its era.
      if (mark.map !== caster.map && !engine.era.atLeast('aos'))
        return gate ? 'You can not gate to another facet.' : 'You can not recall to another facet.';
      if (mark.map !== caster.map && !engine.maps().some((map) => map.id === mark.map && map.open))
        return 'You are not allowed to travel there.';
      const closed =
        travelForbidden(gate ? 'gateFrom' : 'recallFrom', here(caster), caster) ??
        travelForbidden(gate ? 'gateTo' : 'recallTo', mark, caster);
      if (closed) return closed;
      // The young do not go to Felucca (game/social/young.ts).
      if (mark.map === 0 && use<{ isYoung(who: Being): boolean }>('young')?.isYoung(caster))
        return 'You decide against traveling to Felucca while you are still young.';
      // A ship's rune leads to its deck; any other place a house or a ship lies over is come at from outside, or not at all.
      const to = ship ? mark : landingOf(mark);
      if (!to || engine.standableZ(to) === undefined) return 'That location is blocked.'; // 501942
      // From Samurai Empire on a gate is not opened where one stands already, here or there.
      if (gate && engine.era.atLeast('se') && (gateAt(to) || gateAt(here(caster))))
        return 'There is already a gate there.'; // 1071242
      return canCast(casting);
    }

    /** Whether a moongate (a conjured one or a public one) stands on a spot. */
    const gateAt = (at: { map: number; x: number; y: number; z: number }): boolean =>
      shard
        .thingsAt(at)
        .some((thing) => engine.gateOf(thing) !== undefined || thing.graphic === client.moongate);

    /**
     * The travel rules: places magic may not carry
     * anyone into, and some it may not carry them out of. For each, whether
     * recalling out of it is allowed, and whether teleporting out of it and into
     * it is; nothing may be recalled or gated to, gated from, or marked in any.
     */
    const CLOSED: readonly {
      name: string;
      recallFrom: boolean;
      teleportFrom: boolean;
      teleportTo: boolean;
      covers: (map: number, x: number, y: number, z: number) => boolean;
    }[] = [
      {
        name: 'the lost lands of Felucca',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 0 && x >= 5120 && y >= 2304 && x < 6144 && y < 4096,
      },
      {
        name: 'Khaldun',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => engine.placeAt({ map, x, y })?.name === 'Khaldun',
      },
      {
        name: 'Ilshenar',
        recallFrom: true,
        teleportFrom: true,
        teleportTo: true,
        covers: (map) => map === 2,
      },
      {
        name: 'Wind, on Trammel',
        recallFrom: true,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 1 && x >= 5120 && y >= 0 && x < 5376 && y < 256,
      },
      {
        name: 'Wind, on Felucca',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 0 && x >= 5120 && y >= 0 && x < 5376 && y < 256,
      },
      {
        name: 'a dungeon of Felucca',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 0 && engine.placeAt({ map, x, y })?.kind === 'dungeon',
      },
      {
        name: 'the Solen hives, on Trammel',
        recallFrom: true,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 1 && engine.placeAt({ map, x, y })?.name === 'Solen Hives',
      },
      {
        name: 'the Solen hives, on Felucca',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 0 && engine.placeAt({ map, x, y })?.name === 'Solen Hives',
      },
      {
        name: 'the Crystal Cave',
        recallFrom: false,
        teleportFrom: false,
        teleportTo: false,
        covers: (map, x, y, z) =>
          map === 3 &&
          z < -80 &&
          ((x >= 1182 && y >= 437 && x < 1211 && y < 470) ||
            (x >= 1156 && y >= 470 && x < 1211 && y < 503) ||
            (x >= 1176 && y >= 503 && x < 1208 && y < 509) ||
            (x >= 1188 && y >= 509 && x < 1201 && y < 513)),
      },
      {
        name: 'the Doom Gauntlet',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 3 && x >= 256 && y >= 304 && x < 512 && y < 560,
      },
      {
        name: 'the Doom ferry',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: false,
        covers: (map, x, y) =>
          map === 3 &&
          ((x >= 426 && y >= 314 && x <= 430 && y <= 331) ||
            (x >= 406 && y >= 247 && x <= 410 && y <= 264)),
      },
      {
        name: 'a dungeon of Tokuno',
        recallFrom: true,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) =>
          map === 3 &&
          ((x >= 0 && y >= 0 && x <= 128 && y <= 128) ||
            (x >= 45 && y >= 320 && x < 195 && y < 710)),
      },
      {
        name: 'the lamp room of Doom',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 3 && x >= 465 && y >= 92 && x < 474 && y < 102,
      },
      {
        name: 'the guardian room of Doom',
        recallFrom: false,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) => map === 3 && x >= 356 && y >= 5 && x < 375 && y < 25,
      },
      // From Mondain's Legacy on, its places (their regions say where, and only in its era).
      {
        name: 'Heartwood',
        recallFrom: false,
        teleportFrom: false,
        teleportTo: false,
        covers: (map, x, y) =>
          (map === 0 || map === 1) &&
          engine.era.atLeast('ml') &&
          engine.placeAt({ map, x, y })?.name === 'Heartwood',
      },
      {
        // Teleporting out is allowed, but nowhere within is a place to teleport to, so the spell does nothing inside.
        name: "a dungeon of Mondain's Legacy",
        recallFrom: false,
        teleportFrom: true,
        teleportTo: false,
        covers: (map, x, y) =>
          engine.era.atLeast('ml') && ML_DUNGEONS.has(engine.placeAt({ map, x, y })?.name ?? ''),
      },
      {
        // Blighted Grove's depths, below ten under the ground: no magic carries anyone there, or out.
        name: 'the depths of Blighted Grove',
        recallFrom: false,
        teleportFrom: false,
        teleportTo: false,
        covers: (map, x, y, z) =>
          z < -10 &&
          engine.era.atLeast('ml') &&
          engine.placeAt({ map, x, y })?.name === 'Blighted Grove',
      },
      // From Stygian Abyss on, Ter Mur's. Its open land is open to all magic: only its dungeons are closed.
      {
        // Recalled out of and teleported about in, but nothing carries anyone in.
        name: 'a dungeon of Ter Mur',
        recallFrom: true,
        teleportFrom: true,
        teleportTo: true,
        covers: (map, x, y) =>
          map === TER_MUR &&
          engine.era.atLeast('sa') &&
          TER_MUR_DUNGEONS.has(engine.placeAt({ map, x, y })?.name ?? ''),
      },
      {
        name: 'the Tomb of Kings',
        recallFrom: true,
        teleportFrom: false,
        teleportTo: false,
        covers: (map, x, y) =>
          map === TER_MUR &&
          engine.era.atLeast('sa') &&
          engine.placeAt({ map, x, y })?.name === 'Tomb of Kings',
      },
      {
        // The Underworld's maze: no magic carries anyone in, out or about.
        name: 'the Maze of Death',
        recallFrom: false,
        teleportFrom: false,
        teleportTo: false,
        covers: (map, x, y) =>
          map === TER_MUR &&
          engine.era.atLeast('sa') &&
          x >= 1057 &&
          y >= 990 &&
          x < 1073 &&
          y < 1068,
      },
      {
        // The hall at the Abyss's way in: no magic either.
        name: 'the way into the Abyss',
        recallFrom: false,
        teleportFrom: false,
        teleportTo: false,
        covers: (map, x, y) =>
          map === TER_MUR &&
          engine.era.atLeast('sa') &&
          x >= 1122 &&
          y >= 1067 &&
          x <= 1144 &&
          y <= 1086,
      },
    ];

    /** Where a ship's rune or key leads now, or why nowhere (in the client's words); nothing for anything else. */
    function leadsTo(
      thing: Thing,
      caster: Being,
    ): { map: number; x: number; y: number; z: number } | number | undefined {
      const to = use<{ travelMark(thing: Thing, who: Being): Spot | number | undefined }>(
        'boats',
      )?.travelMark(thing, caster);
      if (to === undefined || typeof to === 'number') return to;
      return { map: to.map ?? caster.map, x: to.x, y: to.y, z: to.z ?? 0 };
    }

    /** Where a New Magincia writ of lease leads, as a rune to its plot does (game/features/new-magincia/index.ts). */
    const writMark = (thing: Thing): Spot | undefined =>
      use<{ travelMark(thing: Thing): Spot | undefined }>('new-magincia')?.travelMark(thing);
    /** Where a rune, or a writ of lease, was marked. */
    function markOf(thing: Thing): { map: number; x: number; y: number; z: number } | undefined {
      const writ = writMark(thing);
      if (writ) return { map: writ.map ?? 0, x: writ.x, y: writ.y, z: writ.z ?? 0 };
      return engine.runeMark(thing);
    }

    /** Where magic may not carry someone (`who`, where it is known: staff go where they will in the revamped dungeons). */
    function travelForbidden(how: Travel, spot: Spot, who?: Being): string | undefined {
      // High Seas' Sea Market: nothing marked there, and magic takes one there only onto a ship (game/features/sea-market/index.ts).
      if (how === 'mark' || how === 'recallTo' || how === 'gateTo') {
        const house = engine.houseAt(spot);
        const onShip =
          house !== undefined &&
          use<{ find(serial: number): number | undefined }>('boats')?.find(house.serial) !==
            undefined;
        const market = use<{
          travelForbidden(how: string, spot: Spot, ship: boolean): string | undefined;
        }>('sea-market')?.travelForbidden(how, spot, onShip);
        if (market) return market;
      }
      // High Seas' Corgul's island: no magic to it or from it (game/creatures/sea-bosses.ts).
      const island = use<{ travelForbidden(how: string, spot: Spot): string | undefined }>(
        'sea-bosses',
      )?.travelForbidden(how, spot);
      if (island) return island;
      // High Seas' revamped dungeons, each its own (game/features/void-pool/index.ts, game/features/despise/index.ts, game/features/exodus/index.ts, game/features/exploring-the-deep/index.ts, game/features/blackthorn/index.ts).
      for (const name of who?.isStaff ? [] : DUNGEON_TRAVEL) {
        const said = use<{
          travelForbidden(how: string, spot: Spot, who?: Being): string | undefined;
        }>(name)?.travelForbidden(how, spot, who);
        if (said) return said;
      }
      const [map, x, y, z] = [spot.map ?? 0, spot.x, spot.y, spot.z ?? 0];
      for (const place of CLOSED) {
        if (!place.covers(map, x, y, z)) continue;
        const allowed =
          how === 'recallFrom'
            ? place.recallFrom
            : how === 'teleportFrom'
              ? place.teleportFrom
              : how === 'teleportTo'
                ? place.teleportTo
                : false;
        if (allowed) continue;
        if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
        if (how === 'teleportTo') return 'You cannot teleport from here to the destination.';
        return 'Thy spell doth not appear to work...';
      }
      return undefined;
    }

    function mark(casting: Cast, rune: Thing): void {
      const { caster } = casting;
      const town = caster.town?.name;
      engine.markRune(rune, here(caster), town ?? `${caster.x}, ${caster.y}`);
      engine.sparkle(here(caster), 0x3779, 0x1fa);
      caster.tell(`The rune is marked for ${town ?? 'this place'}.`);
    }

    function recall(casting: Cast, aimed: Thing): void {
      const { caster } = casting;
      const rune = runeAimedAt(aimed);
      if (!rune) return;
      const ship = leadsTo(rune, caster);
      const marked = typeof ship === 'number' ? undefined : (ship ?? markOf(rune));
      const mark = marked && (ship ? marked : landingOf(marked));
      if (!mark) return;
      const from = here(caster);
      engine.soundAt(from, 0x1fc);
      engine.teleport(caster, {
        map: mark.map,
        x: mark.x,
        y: mark.y,
        z: engine.standableZ(mark) ?? mark.z,
      });
      engine.soundAt(here(caster), 0x1fc);
      bringPets(caster, from);
    }

    /** Opens a pair of moongates, one here and one where the rune was marked, for half a minute. */
    function gate(casting: Cast, aimed: Thing): void {
      const { caster } = casting;
      const rune = runeAimedAt(aimed);
      if (!rune) return;
      const ship = leadsTo(rune, caster);
      const marked = typeof ship === 'number' ? undefined : (ship ?? markOf(rune));
      const mark = marked && (ship ? marked : landingOf(marked));
      if (!mark) return;
      const near = here(caster);
      const far = { map: mark.map, x: mark.x, y: mark.y, z: engine.standableZ(mark) ?? mark.z };
      engine.later(1, () => {
        caster.tell('You open a magical gate to another location');
        for (const [at, leadsTo] of [
          [near, far],
          [far, near],
        ] as const) {
          engine.soundAt({ ...at, map: caster.map }, 0x20e);
          engine.conjureGate(at, leadsTo, mine.gateSeconds);
        }
      });
    }

    /** Someone has stepped into a moongate, or used one from beside it: after a moment it takes them, if they are still there. */
    function enterGate(who: Being, through: Thing): void {
      if (!who.isPlayer || who.dead || !engine.gateOf(through)) return;
      const beside = (): boolean => {
        const lies = through.spot;
        return lies !== undefined && through.map === who.map && who.distanceTo(lies) <= 1;
      };
      if (!beside()) return who.tell('That is too far away.');
      // From Endless Journey (Publish 104: "Resolved issue which allowed players to use gates while in the heat of battle").
      if (engine.era.atLeast('ej') && inBattle(who)) return who.tellCliloc(1005564); // Wouldst thou flee during the heat of battle??
      // A Gate Travel's moongate takes nobody carrying a trade order (game/features/city-loyalty/city-trades.ts).
      if (use<{ carrying(who: Being): boolean }>('city-trades')?.carrying(who))
        return who.tellCliloc(1151733); // You cannot do that while carrying a Trade Order.
      // A moment's pause, and only if they are still beside it when it ends.
      engine.later(1, () => {
        const leadsTo = engine.gateOf(through);
        if (!leadsTo || who.dead || who.gone || !beside()) return;
        // Nobody carries a town's sigil through, and the young do not go to Felucca (game/social/young.ts).
        if (
          ['factions', 'vvv'].some(
            (name) => use<{ carriesSigil(who: Being): boolean }>(name)?.carriesSigil(who) === true,
          )
        )
          return who.tellCliloc(1061632); // You can't do that while carrying the sigil.
        if (
          leadsTo.map === 0 &&
          who.map !== 0 &&
          use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who)
        )
          return who.tellCliloc(1049543); // You decide against traveling to Felucca while you are still young.
        if (who.casting || who.aiming) return who.tellCliloc(1049616); // You are too busy to do that at the moment.
        if (who.carrying) return who.tellCliloc(1071955); // You cannot teleport while dragging an object.
        const from = here(who);
        engine.teleport(who, leadsTo);
        engine.soundAt(here(who), 0x1fe);
        bringPets(who, from);
      });
    }

    /** Reads a scroll: casts the spell written on it, which uses it up. */
    function readScroll(by: Being, scroll: Thing): void {
      const id = engine.scrollSpell(scroll);
      if (id === undefined) return;
      if (!scroll.holder?.is(by)) by.tell('That must be in your pack for you to use it.');
      else cast(by, id, scroll);
    }

    // ---- what a spell's script is handed --------------------------------------

    function verbs(casting: Cast): Casting {
      const { caster, spell } = casting;
      const on = (at: Spot): Spot => ({ x: at.x, y: at.y, z: at.z ?? caster.z, map: caster.map });
      const conjured = (thing: Thing): boolean =>
        engine.fieldOf(thing) !== undefined || engine.gateOf(thing) !== undefined;
      return {
        name: spell.key,
        magery: magery(caster),
        focus: casting.focus,
        chosen: casting.chosen,
        fromStone: casting.stone === true,
        strike: (who, damage, options = {}) =>
          void (!who.gone && Number.isFinite(damage) && strike(casting, who, damage, options)),
        resisted: (who) => !who.gone && resisted(casting, who),
        reflected: (who) => (who.gone ? who : reflected(casting, who)),
        blame: (who) => engine.harmed(caster, who),
        curse: (who, stats, look) =>
          void (!who.gone && curse(casting, who, stats, look.effect, look.sound)),
        poison: (who) => void (!who.gone && poison(casting, who)),
        drain: (who, resistChance, toCaster) =>
          void (!who.gone && drain(casting, who, resistChance, toCaster)),
        heal: (who, amount, sound) => void (!who.gone && heal(casting, who, amount, sound)),
        bless: (who, stats, look) =>
          void (!who.gone && bless(casting, who, stats, look.effect, look.sound)),
        cure: (targets, penalty) =>
          cure(
            casting,
            targets.filter((who) => !who.gone),
            penalty,
          ),
        nightSight: (who) => void (!who.gone && nightSight(casting, who)),
        createFood: () => createFood(caster),
        raise: (who) => void (!who.gone && raise(casting, who)),
        veil: (who, seconds) => void (!who.gone && veil(who, seconds)),
        veiled: (who) => who.hidden && veils.get(who.serial) === who.hidingMark,
        wardProblem: () => afflictions()?.wardProblem(caster),
        reactiveArmour: (amount) =>
          caster.setWard('reactiveArmour', Math.max(0, Math.floor(amount))),
        protect: (chance, seconds) => void afflictions()?.protect(caster, chance, seconds),
        reflect: (circles) => caster.setWard('magicReflect', Math.max(0, Math.floor(circles))),
        toggleWard(name, change) {
          if (caster.resistMod(name)) {
            caster.setResistMod(name, undefined);
            return false;
          }
          caster.setResistMod(name, change);
          return true;
        },
        armour: (who, amount, seconds) =>
          !who.gone && afflictions()?.armour(who, amount, seconds) === true,
        travelProblem: (alsoWeight) => travelProblem(caster, alsoWeight),
        runeProblem: (rune, purpose) =>
          rune.exists ? runeProblem(casting, rune, purpose) : 'That is not there.',
        travelForbidden: (how, spot) => travelForbidden(how, spot, caster),
        blink: (at) => blink(casting, { x: at.x, y: at.y, z: at.z ?? caster.z }),
        mark: (rune) => void (rune.exists && mark(casting, rune)),
        recall: (rune) => void (rune.exists && recall(casting, rune)),
        gate: (rune) => void (rune.exists && gate(casting, rune)),
        conjured,
        dispel: (thing) => {
          // One piece of a field or a wall, or a moongate.
          if (!thing.exists || !conjured(thing)) return false;
          thing.remove();
          return true;
        },
        near: (at, range) => engine.beingsNear(on(at), range).filter((who) => !who.dead),
        // Those a spell that strikes all about a spot catches: not the caster's own (_indirect.ts), and from Age of Shadows on only those in the caster's sight.
        around: (at, range) =>
          engine
            .beingsNear(on(at), range)
            .filter(
              (who) =>
                !who.dead &&
                !who.is(caster) &&
                !who.invulnerable &&
                engine.forbidden('harm', caster, who) === undefined &&
                !sparedByArea(caster, who) &&
                (!engine.era.atLeast('aos') || caster.lineTo(who)),
            ),
        hiddenNear: (at, range) =>
          engine
            .beingsNear(on(at), range)
            .filter((who) => who.hidden && who.staffRank <= caster.staffRank),
        glow: (who, effect, speed, duration, sound) =>
          engine.glow(who, effect, speed, duration, sound),
        fly: (from, to, effect, speed, sound) => engine.fly(from, to, effect, speed, sound),
        lightning: (who, sound) => engine.bolt(who, sound),
        soundAt: (at, sound) => engine.soundAt(on(at), sound),
        sparkleAt: (at, effect, sound) => engine.sparkle(on(at), effect, sound),
        after: (seconds, then) =>
          engine.later(seconds, () => void engine.attempt(`spell ${spell.key}, later`, then)),
      };
    }

    // A blow may knock a caster out of their spell; death ends one in the making.
    onHurt((who) => disturb(who, true));
    onDeath((victim) => abandon(victim));
    // What is kept of a player goes when they leave the game.
    onLogout(({ serial }) => {
      castingNow.delete(serial);
      inFlight.delete(serial);
      veils.delete(serial);
      pools.delete(serial);
    });

    /** What a spell, by its number, costs this caster in mana, as costOf has it (Animal Form, which pays for itself, asks). */
    const manaCost = (caster: Being, id: number): number => {
      const spell = engine.spell(id);
      return spell ? costOf(caster, spell) : 0;
    };

    provide('magic', {
      cast,
      disturb,
      abandon,
      enterGate,
      readScroll,
      manaCost,
      hasReagents,
      // How far a spell, by its number, reaches for this caster (its own reach, or the shard's).
      reach: (caster: Being, id: number): number => {
        const spell = engine.spell(id);
        return spell ? reachOf({ caster, spell } as Cast) : mine.range;
      },
      // The share of casts of a spell, by its number, this caster gets off from a book (0 to 1), as the school's roll has it.
      chance: (caster: Being, id: number): number => {
        const spell = engine.spell(id);
        if (!spell) return 1;
        // Below the least skill Bushido's, Ninjitsu's or Spellweaving's spell takes, it is not begun at all.
        const school = schoolOf(spell);
        const least = spell.script.skill ?? 0;
        if (eastern(school) && caster.skill(EASTERN_SKILL[school]) < least) return 0;
        if (school === 'spellweaving' && caster.skill('Spellweaving') < least) return 0;
        return Math.min(1, Math.max(0, chanceOf(caster, spell)));
      },
      // Magic Reflection's later form, cast or purged (spells/magery/circle-5/magic-reflection-aos.ts, mysticism.ts).
      poolReflection,
      endPool: (who: Being) => void (pooled(who) && endPool(who)),
      // Where magic may not carry anyone, for what carries people as it does (a vendor search map, game/economy/vendor-search.ts).
      travelForbidden,
    });
  },
  {
    about:
      'The path every spell is cast through: words and casting time, being disturbed, reagents and mana, resisting and reflecting.',
    // The era's numbers are set up first, as the fight's are (game/combat/combat.ts).
    after: ['magic-rules'],
  },
);
