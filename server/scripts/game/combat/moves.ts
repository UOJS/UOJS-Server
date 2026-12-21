import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import {
  ANIMAL_FORMS,
  animalFormSheet,
  formsOffered,
  type AnimalFormEntry,
} from '../magic/_animal-forms.ts';
import type { CombatRules } from './_combat-rules.ts';
import { BUSHIDO, NINJITSU, type Moves } from './_moves.ts';
import { propertyOf } from '../items/_properties.ts';
import { armourLowerManaCost } from './_armour-revamp.ts';
import type { Specials } from './_specials.ts';
import type { BuffIcons, BuffKind } from './_buff-icons.ts';
import { ANTICIPATE_HIT, WHITE_TIGER_FORM } from '../skills/_masteries.ts';
import { stalkingBonus } from '../skills/_tracking.ts';
import { isStealthing, tryStealth } from '../skills/_stealth.ts';

/**
 * Bushido and Ninjitsu, from Samurai Empire on: the system the rest of the game knows as "moves" (_moves.ts says what it is asked).
 *
 * The moves, readied for the next blow by the client's ability icons, the
 * books or a macro (one at a time: readying another lets the first go,
 * readying the same again lets it go, and either lets go of a weapon's
 * special move, as choosing one of those lets go of the readied move; the
 * icon is lit while it holds):
 *
 * - Honorable Execution (Bushido 25, no mana): a blow a fifth harder at a
 *   hundred. If it kills, the samurai mends 20 + BushidoÂ² / 480 and swings
 *   faster by BushidoÂ² / 720 per cent (at least one) for twenty seconds; if
 *   not, for seven seconds they lose forty of every resistance and all their
 *   Resisting Spells, and may use no weapon special move nor ready another
 *   (1063024), until a blow they parry lifts it.
 * - Lightning Strike (50, 5 mana): fifty more to the chance to hit, held in
 *   Hit Chance Increase's 45; a BushidoÂ² / 72000 chance that the blow goes
 *   through all armour; the mana is spent only as it lands.
 * - Momentum Strike (70, 10): the blow's momentum carries into another foe
 *   within the weapon's reach (not one's own pets, party, guild or its
 *   allies), with a whole swing of its own at Bushido / 100 of the blow's
 *   weight, half as much again if the first target died; "There are no
 *   valid targets to attack!" (1063123) and no mana spent if there is none.
 * - Focus Attack (Ninjitsu 60, 20): with a hand weapon and no shield, a blow
 *   NinjitsuÂ² / 43636 harder, and the weapon's hit properties that much
 *   likelier (three times as much, and a hundredth).
 * - Death Strike (85, 30): the blow lands at half its weight; then, a chance
 *   of 30 + (Ninjitsu - 85) Ã— 2.2 per cent (63 + (Ninjitsu - 100) Ã— 1.1 above
 *   a hundred), the target is marked: five steps of theirs, or five seconds,
 *   and they take physical harm through all armour of Ninjitsu / 3 (after
 *   five steps, held at 62) or Ninjitsu / 8 (held at 22), with the tracker's
 *   stalking bonus, and Ninjitsu / 15 more if a second Death Strike lands on
 *   one still marked.
 * - Ki Attack (80, 25): to be struck within two seconds, or it fails (1063102);
 *   the blow is harder by a tenth for each tile the ninja came, to twenty.
 * - Surprise Attack (30, 20) and Backstab (20, 30): only while moving
 *   quietly (1063087), paid for as the swing begins; no Stealth for five
 *   seconds after. Surprise Attack takes Ninjitsu / 6 and the stalking bonus
 *   off the target's Defense Chance Increase for eight seconds; Backstab
 *   strikes harder by Ninjitsu / 360 and a hundredth of the stalking bonus.
 *   A miss of either: "You failed to properly use the element of surprise."
 *   (1063161).
 *
 * Each is checked as it is readied and (most of
 * them) again before each blow: not under Honorable Execution's penalty nor
 * in an animal form (1063024), the skill (1063013) and the mana (1060181); a
 * creature is held to none of that, but still pays. A move's mana has
 * Mind Rot's share on, Lower Mana Cost's (at most forty per cent)
 * off, and doubled for one below fifty in the move's skill who used one in
 * the last three seconds. Each trains its skill as it comes off, from twelve
 * and a half points below what it takes to thirty-seven and a half above
 * (Momentum Strike from what it takes to 120).
 *
 * The abilities that are cast (game/spells/bushido, game/spells/ninjitsu)
 * go along the casting path (game/magic/magic.ts); what they do is here:
 *
 * - Confidence (25, 10): for fifteen seconds a blow parried mends 1 to
 *   Bushido / 12 hit points and 1 to Bushido / 5 stamina (1063117); and over
 *   five seconds about 15 + BushidoÂ² / 5760 hit points come back (a fifth a
 *   second, and at the last what four fifths leave), until a hurt.
 * - Evasion (60, 10, a weapon or a shield in hand): for eight seconds the
 *   chance to parry is half as much again, and a Magery spell's harm is
 *   turned aside whole when a parry comes off ("*evades*"); not again for
 *   twenty seconds (501789), from Endless Journey twenty from its end
 *   (Publish 104: "Bushido Evasion cooldown not correctly starting at the
 *   end of the ability").
 * - Counter Attack (40, 5, a weapon or a shield): for thirty seconds the next
 *   blow parried from within a tile is answered at once with a blow.
 *   Casting one of these three ends the other two.
 * - Animal Form (no skill, no mana): a window of the twelve forms
 *   (game/magic/_animal-forms.ts) that the ninja's skill reaches; cast again on the move
 *   it takes the last form tried without asking, and cast in a form it ends
 *   it. Taking a form tries Ninjitsu from what the form takes to 37.5 above
 *   (and trains it from nothing to 37.5); it puts a rider on foot. In a form:
 *   no spell but these three of Ninjitsu's (1061091), no weapon special move
 *   nor Bushido or Ninjitsu move, none of Arms Lore, Begging, Discordance,
 *   Forensic Evaluation, Inscription, Item Identification, Meditation,
 *   Peacemaking, Provocation, Remove Trap, Spirit Speak, Stealing and Taste
 *   Identification (1070771), and no riding. The kirin, the unicorn, the
 *   bake-kitsune, the wolf, the llama and the ostard run as fast as a rider;
 *   the kirin gets its stamina back twenty points faster; the unicorn
 *   shrugs off any poison at its next bite; the bake-kitsune and the wolf
 *   have twenty hit points and twenty to the chance to hit more; the dog and
 *   the cat mend a tenth of a point a second faster for each three points of
 *   Ninjitsu; the bullfrog gives regular poison to whoever strikes it hand to
 *   hand, and the giant serpent lesser poison with its own blows; the rat and
 *   the rabbit are twenty points better at Stealth. The form ends when its
 *   wearer dies, takes another body or colour, or falls below the Ninjitsu
 *   it takes; it outlasts leaving the game.
 * - Mirror Image (40, 10, not mounted, a place for a follower): a clone of
 *   the ninja (creatures/summoned/mirror-image.ts) for 30 + Ninjitsu / 4
 *   seconds; while one is within four tiles, Ninjitsu / 150 of the blows that
 *   land on the ninja land on it instead (1063141, 1063140), and it is gone.
 * - Shadowjump (50, 15, moving quietly): to a spot within eleven tiles that
 *   anyone could stand on, not within five of a house or a ship, not carrying
 *   a sigil (1061632) nor overloaded (502359), where magic may take anyone
 *   from and to; still hidden, Stealth is tried again on landing.
 *
 * From Mondain's Legacy on (MOVES_ML): Focus Attack takes Ninjitsu 30 and ten
 * mana, Surprise Attack 60 and Backstab 40; Ki Attack is refused with a bow
 * ("You can only use this with melee attacks.", 1075858); Death Strike's harm
 * is Ninjitsu / 3 (after five steps, held at 60) or Ninjitsu / 9 (held at 30),
 * scaled by 0.3 + 0.7 Ã— (Hiding + Stealth) / 220 (at most one), with the
 * stalking bonus, nothing more for a second strike, and halved if it was
 * struck with a bow; Evasion takes fifty points learnt in the weapon's skill
 * ("Your skill with your equipped weapon must be 50 or higher to use
 * Evasion.", 1076206), lasts 3 + (Bushido - 60) / 20 whole seconds, and adds
 * 16 per cent and (Bushido - 60) Ã— 0.4 to the parry (a second and ten per
 * cent more above a hundred Bushido with a grandmaster's Anatomy and
 * Tactics), and turns no spell aside while its samurai is casting, lacks the
 * weapon's skill or has nothing in hand; Mirror Image takes Ninjitsu 20
 * (game/spells/ninjitsu/mirror-image-ml.ts); Animal Form costs ten mana, spent as a form is taken
 * or left, and its wait after is two and a half seconds (game/spells/ninjitsu/animal-form-ml.ts).
 *
 * From High Seas' Publish 69 (16 December 2010) a Death Strike lands three
 * seconds after it is struck, not five, and does no more than 50 to a player.
 * From Publish 71 on (MOVES_HS): Lightning Strike costs ten mana.
 *
 * From High Seas' Publish 80 the Bushido moves have buff icons: Honorable
 * Execution's swing speed or penalty for its twenty or seven seconds,
 * Confidence's for its first four, Evasion's and Counter Attack's while
 * they hold, and Lightning Strike's and Momentum Strike's while readied.
 *
 * Dropped, as later still (Stygian Abyss and after): Lightning Strike's
 * training to 120, the later forms, form talismans and
 * dismounting in a form; Mysticism's and the skill masteries' parts. Also dropped: a Mirror Image clone taking a spell's
 * harm in the ninja's place (a later addition, and a broken one), Focus
 * Attack's note on the weapon's tooltip, and onlookers' line when a unicorn
 * shrugs off poison (1114442, a later cliloc).
 *
 * For a creature that fights with these (a samurai's or a ninja's ways), see
 * game/creatures/_eastern-fighters.ts.
 */

type SkillName = 'Bushido' | 'Ninjitsu';
interface MoveInfo {
  readonly skill: SkillName;
  readonly required: number;
  readonly mana: number;
  /** What the client says as it is readied. */
  readonly message: number;
  /** Lightning Strike's: the three seconds of dearer moves begin as it lands, not as it is paid for. */
  readonly delayedContext?: true;
  /** Checked again before every blow (all but Lightning Strike, Surprise Attack and Backstab, which check themselves as the swing begins). */
  readonly validatesDuringHit: boolean;
  /** The span its skill is trained over as it comes off. */
  readonly gain: readonly [number, number];
}

/** The seconds before Evasion may be taken up again: from its beginning, and from Endless Journey from its end. */
const EVASION_WAIT = 20;

const move = (
  skill: SkillName,
  required: number,
  mana: number,
  message: number,
  extra: { delayed?: boolean; checksItself?: boolean; gain?: readonly [number, number] } = {},
): MoveInfo => ({
  skill,
  required,
  mana,
  message,
  ...(extra.delayed ? { delayedContext: true as const } : {}),
  validatesDuringHit: extra.checksItself !== true,
  gain: extra.gain ?? [required - 12.5, required + 37.5],
});

const MOVES: Readonly<Record<number, MoveInfo>> = {
  [BUSHIDO.honorableExecution]: move('Bushido', 25, 0, 1063122), // You better kill your enemy with your next hit or you'll be rather sorry...
  [BUSHIDO.lightningStrike]: move('Bushido', 50, 5, 1063167, { delayed: true, checksItself: true }), // You prepare to strike quickly.
  [BUSHIDO.momentumStrike]: move('Bushido', 70, 10, 1070757, { gain: [70, 120] }), // You prepare to strike two enemies with one blow.
  [NINJITSU.focusAttack]: move('Ninjitsu', 60, 20, 1063095), // You prepare to focus all of your abilities into your next strike.
  [NINJITSU.deathStrike]: move('Ninjitsu', 85, 30, 1063091), // You prepare to hit your opponent with a Death Strike.
  [NINJITSU.kiAttack]: move('Ninjitsu', 80, 25, 1063099), // Your Ki Attack must be complete within 2 seconds for the damage bonus!
  [NINJITSU.surpriseAttack]: move('Ninjitsu', 30, 20, 1063128, { checksItself: true }), // You prepare to surprise your prey.
  [NINJITSU.backstab]: move('Ninjitsu', 20, 30, 1063089, { checksItself: true }), // You prepare to Backstab your opponent.
};
/** The moves from Mondain's Legacy on: Focus Attack for thirty and ten mana, Surprise Attack for sixty, Backstab for forty. */
const MOVES_ML: Readonly<Record<number, MoveInfo>> = {
  ...MOVES,
  [NINJITSU.focusAttack]: move('Ninjitsu', 30, 10, 1063095),
  [NINJITSU.surpriseAttack]: move('Ninjitsu', 60, 20, 1063128, { checksItself: true }),
  [NINJITSU.backstab]: move('Ninjitsu', 40, 30, 1063089, { checksItself: true }),
};
/** The moves from High Seas' Publish 71 (21 July 2011) on: Lightning Strike costs ten mana where it cost five. */
const MOVES_HS: Readonly<Record<number, MoveInfo>> = {
  ...MOVES_ML,
  [BUSHIDO.lightningStrike]: move('Bushido', 50, 10, 1063167, {
    delayed: true,
    checksItself: true,
  }),
};
/** The moves' numbers, for their icons. */
const MOVE_IDS = Object.keys(MOVES).map(Number);

/** The skills that may not be used in an animal form. */
const FORM_BARS_SKILLS = new Set([
  'Arms Lore',
  'Begging',
  'Discordance',
  'Forensic Evaluation',
  'Inscription',
  'Item Identification',
  'Meditation',
  'Peacemaking',
  'Provocation',
  'Remove Trap',
  'Spirit Speak',
  'Stealing',
  'Taste Identification',
]);
/** What may still be cast in an animal form. */
const CAST_IN_FORM = new Set<number>([
  NINJITSU.animalForm,
  NINJITSU.shadowjump,
  NINJITSU.mirrorImage,
]);
/** The bodies a player is born with, which are no body taken on: a human's, an elf's (from Mondain's Legacy) and a gargoyle's (from Stygian Abyss), a man's and a woman's. */
const OWN_BODIES = new Set([400, 401, 605, 606, 666, 667]);

const FIZZLE = { effect: 0x3735, sound: 0x5c } as const;

interface Combat {
  setHits(who: Being, hits: number): void;
  damage(target: Being, amount: number, from?: Being): void;
  harm?(target: Being, amount: number, kinds: Partial<Record<string, number>>, from?: Being): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
  counter(defender: Being, attacker: Being): void;
  swingAt(attacker: Being, target: Being, share: number): void;
  recover(who: Being): void;
}
interface Magic {
  cast(caster: Being, id: number): void;
  manaCost?(caster: Being, id: number): number;
}
interface Pets {
  summon(
    caster: Being,
    kind: string,
    seconds: number,
    options?: { at?: { x: number; y: number; z?: number } },
  ): Creature | undefined;
  order(pet: Creature, what: 'follow', target?: Being): void;
  summonProblem(caster: Being, kind: string): string | undefined;
}

/** One who is under Honorable Execution's effects: a swing bonus after a kill, or the penalty after none. */
interface Execution {
  penalty: boolean;
  cancel: () => void;
}
/** One marked by a Death Strike. */
interface DeathMark {
  attacker: Being;
  steps: number;
  bonus: number;
  /** Struck with a bow: from Mondain's Legacy on, the harm is halved. */
  ranged: boolean;
  cancel: () => void;
}
/** A form taken: which, and the body and colour it gave. */
interface FormState {
  index: number;
  body: number;
  hue: number;
}

export default system(
  'moves',
  ({
    engine,
    shard,
    provide,
    use,
    after,
    every,
    forbid,
    onDeath,
    onHurt,
    onArrive,
    onLogin,
    onLogout,
  }) => {
    const now = (): number => engine.now();
    const ml = (): boolean => engine.era.atLeast('ml');
    const ej = (): boolean => engine.era.atLeast('ej');
    /** A move's numbers, as the era has them. */
    const moveInfo = (id: number): MoveInfo | undefined =>
      (engine.era.atLeast('hs') ? MOVES_HS : ml() ? MOVES_ML : MOVES)[id];
    const combat = (): Combat | undefined => use<Combat>('combat');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const rules = (): CombatRules | undefined => use<CombatRules>('combat-rules');
    const random = (least: number, most: number): number =>
      least + Math.floor(Math.random() * (most - least + 1));
    const glow = (who: Being, effect: number, speed: number, duration: number, sound = 0): void =>
      engine.glow(who, effect, speed, duration, sound);

    /** The move each has readied, by serial. */
    const readied = new Map<number, number>();
    /** Until when each who used a move costs double, if below fifty in its skill. */
    const contexts = new Map<number, number>();
    const executions = new Map<number, Execution>();
    const kiAttacks = new Map<number, { x: number; y: number; cancel: () => void }>();
    const deathMarks = new Map<number, DeathMark>();
    const surprised = new Map<number, { malus: number; cancel: () => void }>();
    /** Who may not try Stealth until when, after a Surprise Attack or a Backstab. */
    const stealthBarred = new Map<number, number>();
    const confident = new Map<number, () => void>();
    const regenerating = new Map<number, () => void>();
    /** What is left of Confidence's mending, where Anticipate Hit has lessened it. */
    const lessened = new Map<number, number>();
    /** Anticipate Hit's chance for someone, from Time of Legends (game/skills/masteries.ts). */
    const anticipation = (who: Being): number =>
      use<{ passive(who: Being, spell: number): number }>('masteries')?.passive(
        who,
        ANTICIPATE_HIT,
      ) ?? 0;
    const evading = new Map<number, () => void>();
    /** Until when each may not take up Evasion again. */
    const evasionLocked = new Map<number, number>();
    const countering = new Map<number, () => void>();
    const forms = new Map<number, { who: Being; state: FormState }>();
    /** The last form each tried, by its place in the list (the last attempted, not the last taken). */
    const lastForm = new Map<number, number>();
    /** Whether each was on the move as they began Animal Form. */
    const movingAtCast = new Map<number, boolean>();
    /** Each one's Mirror Image clones, by serial. */
    const clones = new Map<number, Set<number>>();

    // ---- what a move costs, and whether it holds ---------------------------------

    const phasing = (): { phased(who: Being): boolean; spendPhase(who: Being): void } | undefined =>
      use('treasure-artifacts');

    /** A move's mana: Mind Rot's share and Purge Magic's curse on, Lower Mana Cost's off, doubled within three seconds of the last for one below fifty. */
    function manaFor(who: Being, id: number): number {
      const info = moveInfo(id);
      if (!info) return 0;
      let scalar = use<{ manaScalar(who: Being): number }>('necromancy')?.manaScalar(who) ?? 1;
      // Purge Magic's curse makes it half again as dear.
      if (use<{ purgeCursed?(who: Being): boolean }>('mysticism')?.purgeCursed?.(who))
        scalar += 0.5;
      scalar -= (Math.min(40, propertyOf(who, 'lowerManaCost')) + armourLowerManaCost(who)) / 100;
      let total = Math.trunc(info.mana * scalar);
      if (who.skill(info.skill) < 50 && (contexts.get(who.serial) ?? 0) > now()) total *= 2;
      return total;
    }

    /** The three seconds of dearer moves begin, for one below fifty in the move's skill (or as Lightning Strike lands). */
    function setContext(who: Being, id: number): void {
      const info = moveInfo(id);
      if (!info || (contexts.get(who.serial) ?? 0) > now()) return;
      if (info.delayedContext || who.skill(info.skill) < 50) contexts.set(who.serial, now() + 3);
    }

    /** Whether someone has the mana for a move; with `consume`, it is spent. */
    function checkMana(who: Being, id: number, consume: boolean): boolean {
      // From Stygian Abyss on, in a mana phasing orb's phase it costs none, and spends one of the phase's uses (game/features/treasure-maps/artifacts.ts).
      const phase = phasing();
      if (phase?.phased(who)) {
        if (consume) {
          if (!moveInfo(id)?.delayedContext) setContext(who, id);
          phase.spendPhase(who);
        }
        return true;
      }
      const mana = manaFor(who, id);
      if (who.mana < mana) {
        who.tellCliloc(1060181, undefined, { args: String(mana) }); // You need ~1_MANA_REQUIREMENT~ mana to perform that attack
        return false;
      }
      if (consume) {
        if (!moveInfo(id)?.delayedContext) setContext(who, id);
        who.setMana(who.mana - mana);
        combat()?.recover(who);
      }
      return true;
    }

    const underPenalty = (who: Being): boolean => executions.get(who.serial)?.penalty === true;
    const formEntry = (who: Being): AnimalFormEntry | undefined => {
      const state = forms.get(who.serial)?.state;
      return state ? ANIMAL_FORMS[state.index] : undefined;
    };

    /** Whether a move may be used, as each move has it. */
    function validate(who: Being, id: number): boolean {
      switch (id) {
        case NINJITSU.focusAttack: {
          if (who.shield) {
            who.tellCliloc(1063096); // You cannot use this ability while holding a shield.
            return false;
          }
          if (!who.weapon.thing || who.weapon.ranged) {
            who.tellCliloc(1063097); // You must be wielding a melee weapon without a shield to use this ability.
            return false;
          }
          break;
        }
        case NINJITSU.kiAttack:
          if (who.hidden && who.stealthSteps > 0) {
            who.tellCliloc(1063127); // You cannot use this ability while in stealth mode.
            return false;
          }
          // From Mondain's Legacy on, not with a bow.
          if (ml() && who.weapon.ranged) {
            who.tellCliloc(1075858); // You can only use this with melee attacks.
            return false;
          }
          break;
        case NINJITSU.surpriseAttack:
        case NINJITSU.backstab:
          if (!who.hidden || who.stealthSteps <= 0) {
            who.tellCliloc(1063087); // You must be in stealth mode to use this ability.
            return false;
          }
          break;
      }
      if (!who.isPlayer) return true;
      if (underPenalty(who) || forms.has(who.serial)) {
        who.tellCliloc(1063024); // You cannot perform this special move right now.
        return false;
      }
      const info = moveInfo(id);
      if (!info) return false;
      if (who.skill(info.skill) < info.required) {
        who.tellCliloc(1063013, undefined, {
          args: `${info.required.toFixed(1)}\t${info.skill}\t `,
        }); // You need at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that ability.
        return false;
      }
      return checkMana(who, id, false);
    }

    /** Trains a skill between a least and a most: nothing below the least. */
    function gain(who: Being, skill: string, least: number, most: number): void {
      const points = who.skill(skill);
      if (points < least) return;
      who.checkSkill(skill, points >= most ? 1 : (points - least) / (most - least));
    }
    const trained = (who: Being, id: number): void => {
      const info = moveInfo(id);
      if (info) gain(who, info.skill, info.gain[0], info.gain[1]);
    };

    // ---- readying and letting go -----------------------------------------------------

    /** The move someone has readied; checked first, for the moves that are. */
    function current(who: Being, checking = true): number | undefined {
      const id = readied.get(who.serial);
      if (id === undefined) return undefined;
      if (!engine.era.atLeast('se')) {
        clear(who);
        return undefined;
      }
      if (checking && moveInfo(id)?.validatesDuringHit && !validate(who, id)) {
        clear(who);
        return undefined;
      }
      return id;
    }

    /** The readied move cleared: it lets go of what it held, and its icon goes dark. */
    function clear(who: Being): void {
      const id = readied.get(who.serial);
      if (id === undefined) return;
      readied.delete(who.serial);
      if (id === NINJITSU.kiAttack) {
        kiAttacks.get(who.serial)?.cancel();
        kiAttacks.delete(who.serial);
      }
      // From High Seas' Publish 80, Lightning Strike and Momentum Strike have an icon while they are readied.
      if (id === BUSHIDO.lightningStrike) icons()?.hide(who, 'lightning strike');
      else if (id === BUSHIDO.momentumStrike) icons()?.hide(who, 'momentum strike');
      who.showMoveIcon(id, false);
    }

    /** The icon of a readied Lightning Strike or Momentum Strike: the chance to hit more and the chance of a blow through all armour, or none. */
    function showReadiedIcon(who: Being, id: number): void {
      if (id === BUSHIDO.lightningStrike) {
        const bushido = who.skill('Bushido');
        icons()?.show(who, 'lightning strike', {
          args: [50, Math.trunc((bushido * bushido) / 720)],
        });
      } else if (id === BUSHIDO.momentumStrike) icons()?.show(who, 'momentum strike');
    }

    /** A move readied: checked, then readied (or, the same again, let go), letting go of a weapon's move. */
    function ready(who: Being, id: number): boolean {
      if (!engine.era.atLeast('se') || !moveInfo(id)) return false;
      if (!validate(who, id)) {
        clear(who);
        return false;
      }
      const same = current(who) === id;
      clear(who);
      if (same) return true;
      use<Specials>('weapon-abilities')?.choose(who, 0);
      // A mastery's readied move lets go too (game/skills/mastery-abilities.ts).
      use<{ moveChosen(who: Being): void }>('mastery-abilities')?.moveChosen(who);
      readied.set(who.serial, id);
      // Ki Attack: from here, within two seconds.
      if (id === NINJITSU.kiAttack && validate(who, id)) {
        const cancel = after(2, () => {
          kiAttacks.delete(who.serial);
          if (readied.get(who.serial) !== NINJITSU.kiAttack) return;
          clear(who);
          who.tellCliloc(1063102); // You failed to complete your Ki Attack in time.
        });
        kiAttacks.set(who.serial, { x: who.x, y: who.y, cancel });
      }
      who.showMoveIcon(id, true);
      showReadiedIcon(who, id);
      who.tellCliloc(moveInfo(id)?.message ?? 0);
      return true;
    }

    // ---- what the moves do in a fight -----------------------------------------------

    /** Ki Attack's bonus: the tiles come since it was readied, to twenty. */
    function kiBonus(who: Being): number {
      const from = kiAttacks.get(who.serial);
      return from ? Math.min(20, Math.hypot(from.x - who.x, from.y - who.y)) : 0;
    }

    /** What the readied move makes of a blow (GetDamageScalar). */
    function damageScalar(attacker: Being, target: Being, id: number): number {
      switch (id) {
        case BUSHIDO.honorableExecution:
          return 1 + (attacker.skill('Bushido') * 20) / 10000;
        case NINJITSU.focusAttack:
          return 1 + attacker.skill('Ninjitsu') ** 2 / 43636;
        case NINJITSU.deathStrike:
          return 0.5;
        case NINJITSU.kiAttack:
          return attacker.hidden ? 1 : 1 + kiBonus(attacker) / 10;
        case NINJITSU.backstab:
          return 1 + attacker.skill('Ninjitsu') / 360 + stalkingBonus(attacker, target) / 100;
        default:
          return 1;
      }
    }

    /** Honorable Execution has struck home (OnHit). */
    function execution(attacker: Being, target: Being): void {
      if (!validate(attacker, BUSHIDO.honorableExecution)) return;
      if (!checkMana(attacker, BUSHIDO.honorableExecution, true)) return;
      clear(attacker);
      endExecution(attacker);
      const bushido = attacker.skill('Bushido');
      if (target.dead) {
        glow(attacker, 0x373a, 1, 17);
        const fight = combat();
        fight?.setHits(
          attacker,
          Math.min(attacker.hitsMax, attacker.hits + 20 + Math.trunc((bushido * bushido) / 480)),
        );
        const swingSpeed = Math.max(1, Math.trunc((bushido * bushido) / 720));
        attacker.data['laid honorable execution'] = { swingSpeed };
        executions.set(attacker.serial, {
          penalty: false,
          cancel: after(20, () => endExecution(attacker)),
        });
        icons()?.show(attacker, 'honorable execution', {
          seconds: 20,
          secondary: 1153807,
          args: [swingSpeed],
        });
      } else {
        attacker.setResistMod('honorable execution', {
          physical: -40,
          fire: -40,
          cold: -40,
          poison: -40,
          energy: -40,
        });
        const resisting = attacker.skill('Resisting Spells');
        if (resisting > 0)
          attacker.setSkillMod('honorable execution', 'Resisting Spells', -resisting);
        executions.set(attacker.serial, {
          penalty: true,
          cancel: after(7, () => endExecution(attacker)),
        });
        // Resisting Spells lost, then the forty off each of the five resistances.
        icons()?.show(attacker, 'honorable execution', {
          seconds: 7,
          secondary: 1153808,
          args: [Math.round(resisting * 10) / 10, 40, 40, 40, 40, 40],
        });
      }
      attacker.refreshStatus();
      trained(attacker, BUSHIDO.honorableExecution);
    }

    /** Honorable Execution's effects end: its time is up, a blow was parried, or another took its place. */
    function endExecution(who: Being): void {
      const held = executions.get(who.serial);
      if (!held) return;
      executions.delete(who.serial);
      held.cancel();
      delete who.data['laid honorable execution'];
      who.setResistMod('honorable execution', undefined);
      who.setSkillMod('honorable execution', 'Resisting Spells', undefined);
      icons()?.hide(who, 'honorable execution');
      if (!who.gone) who.refreshStatus();
    }

    /** Those Momentum Strike may carry into: within the weapon's reach, not oneself nor the first target, and none an indirect blow spares (one's pets, one's party, one's guild and its allies). */
    function momentumTargets(attacker: Being, target: Being, weapon: Weapon): Being[] {
      const fight = combat();
      return engine
        .beingsNear(attacker, weapon.ranged?.range ?? 1)
        .filter(
          (other) =>
            !other.is(attacker) &&
            !other.is(target) &&
            !other.dead &&
            other.masterSerial !== attacker.serial &&
            !(
              other.isPlayer &&
              use<{ together(who: Being, other: number): boolean }>('parties')?.together(
                attacker,
                other.serial,
              )
            ) &&
            !(
              other.isPlayer &&
              use<{ relation(viewer: Being, target: Being): string | undefined }>(
                'guilds',
              )?.relation(attacker, other) === 'ally'
            ) &&
            attacker.lineTo(other) &&
            (fight?.canFight(attacker, other) ?? false),
        );
    }

    function momentumStrike(attacker: Being, target: Being, weapon: Weapon): void {
      if (!validate(attacker, BUSHIDO.momentumStrike)) return;
      if (!checkMana(attacker, BUSHIDO.momentumStrike, false)) return;
      clear(attacker);
      const others = momentumTargets(attacker, target, weapon);
      if (others.length === 0) return attacker.tellCliloc(1063123); // There are no valid targets to attack!
      if (!checkMana(attacker, BUSHIDO.momentumStrike, true)) return;
      const other = others[Math.floor(Math.random() * others.length)];
      if (!other) return;
      let share = attacker.skill('Bushido') / 100;
      if (target.dead) share *= 1.5;
      attacker.tellCliloc(1063171); // You transfer the momentum of your weapon into another enemy!
      other.tellCliloc(1063172); // You were hit by the momentum of a Samurai's weapon!
      glow(other, 0x37b9, 1, 4);
      attacker.sound(0x510);
      combat()?.swingAt(attacker, other, share);
      // The samurai keeps after the first, if it lives.
      if (!target.dead && !attacker.dead && attacker.fighting && !attacker.fighting.is(target))
        attacker.attack(target);
      trained(attacker, BUSHIDO.momentumStrike);
    }

    function deathStrike(attacker: Being, target: Being): void {
      if (!validate(attacker, NINJITSU.deathStrike)) return;
      if (!checkMana(attacker, NINJITSU.deathStrike, true)) return;
      clear(attacker);
      const ninjitsu = attacker.skill('Ninjitsu');
      const chance = ninjitsu < 100 ? 30 + (ninjitsu - 85) * 2.2 : 63 + (ninjitsu - 100) * 1.1;
      if (chance / 100 < Math.random()) return attacker.tellCliloc(1070779); // You missed your opponent with a Death Strike.
      let bonus = 0;
      const earlier = deathMarks.get(target.serial);
      if (earlier) {
        target.tellCliloc(1063092); // Your opponent lands another Death Strike!
        if (earlier.steps > 0) bonus = Math.trunc(Math.trunc(ninjitsu * 10) / 150);
        earlier.cancel();
        deathMarks.delete(target.serial);
      } else target.tellCliloc(1063093); // You have been hit by a Death Strike!  Move with caution!
      attacker.tellCliloc(1063094); // You inflict a Death Strike upon your opponent!
      glow(target, 0x374a, 1, 17);
      attacker.sound(attacker.female ? 0x50d : 0x50e);
      const mark: DeathMark = {
        attacker,
        steps: 0,
        bonus,
        ranged: attacker.weapon.ranged !== undefined,
        cancel: after(deathSeconds(), () => deathStrikeLands(target)),
      };
      deathMarks.set(target.serial, mark);
      // The one struck is shown it, counting down to its landing, with the bonus a second strike gave.
      use<BuffIcons>('buff-icons')?.show(target, 'death strike', {
        seconds: deathSeconds(),
        args: [bonus],
      });
      trained(attacker, NINJITSU.deathStrike);
    }

    /** How long a Death Strike's mark holds before it lands: five seconds, three from High Seas' Publish 69. */
    const deathSeconds = (): number => (engine.era.atLeast('hs') ? 3 : 5);

    /** The Death Strike's harm: after five steps (harder), or five seconds (three from High Seas). */
    function deathStrikeLands(target: Being): void {
      const mark = deathMarks.get(target.serial);
      if (!mark) return;
      deathMarks.delete(target.serial);
      mark.cancel();
      use<BuffIcons>('buff-icons')?.hide(target, 'death strike');
      if (target.dead || target.gone) return;
      const { attacker } = mark;
      const ninjitsu = attacker.skill('Ninjitsu');
      const far = mark.steps >= 5;
      const stalking = attacker.gone ? 0 : stalkingBonus(attacker, target);
      let harm: number;
      if (ml()) {
        // From Mondain's Legacy on: by Hiding and Stealth as well, held at sixty (after five steps) or thirty,
        // nothing more for a second strike, and halved from a bow.
        const scalar = Math.min(1, (attacker.skill('Hiding') + attacker.skill('Stealth')) / 220);
        harm = Math.floor(
          Math.min(far ? 60 : 30, (ninjitsu / (far ? 3 : 9)) * (0.3 + 0.7 * scalar) + stalking),
        );
        if (mark.ranged) harm = Math.trunc(harm / 2);
      } else {
        const base = (ninjitsu / (far ? 30 : 80)) * 10;
        const most = far ? 62 : 22;
        harm = Math.max(0, Math.min(most, Math.trunc(base + stalking))) + mark.bonus;
      }
      // From High Seas' Publish 69 no more than 50 on a player.
      if (engine.era.atLeast('hs') && target.isPlayer) harm = Math.min(50, harm);
      // Through all armour: physical harm before Mondain's Legacy and direct harm from it on, which land alike here.
      combat()?.damage(target, harm, attacker.gone ? undefined : attacker);
    }

    function surpriseAttack(attacker: Being, target: Being): void {
      clear(attacker);
      attacker.tellCliloc(1063129); // You catch your opponent off guard with your Surprise Attack!
      target.tellCliloc(1063130); // Your defenses are lowered as your opponent surprises you!
      glow(target, 0x37b9, 1, 5);
      attacker.reveal();
      surprised.get(target.serial)?.cancel();
      const malus =
        Math.trunc(Math.trunc(attacker.skill('Ninjitsu') * 10) / 60) +
        Math.trunc(stalkingBonus(attacker, target));
      surprised.set(target.serial, {
        malus,
        cancel: after(8, () => {
          surprised.delete(target.serial);
          if (!target.gone) target.tellCliloc(1063131); // Your defenses have returned to normal.
        }),
      });
      trained(attacker, NINJITSU.surpriseAttack);
    }

    // ---- the stances ---------------------------------------------------------------------

    /** A stance cast: the other stances end, and this one's icon is lit. */
    function stanceTaken(who: Being, id: number): void {
      endEvasion(who);
      endConfidence(who);
      endCounter(who);
      who.showMoveIcon(id, true);
    }

    function confidence(who: Being): void {
      who.tellCliloc(1063115); // You exude confidence.
      glow(who, 0x375a, 1, 17, 0x51a);
      stanceTaken(who, BUSHIDO.confidence);
      confident.set(
        who.serial,
        after(15, () => {
          endConfidence(who);
          if (!who.gone) who.tellCliloc(1063116); // Your confidence wanes.
        }),
      );
      // Its icon: what a parry mends and refreshes at most, and the mending of the first seconds.
      const bushidoNow = who.skill('Bushido');
      icons()?.show(who, 'confidence', {
        seconds: 4,
        args: [Math.trunc(bushidoNow / 12), Math.trunc(bushidoNow / 5), 100],
      });
      // Mending over five seconds: a fifth each second, and what is left over at the last.
      regenerating.get(who.serial)?.();
      lessened.delete(who.serial);
      // From Time of Legends, Anticipate Hit's chance shows with it (game/skills/masteries.ts).
      const anticipate = anticipation(who);
      if (anticipate > 0)
        use<BuffIcons>('buff-icons')?.show(who, 'anticipate hit', {
          seconds: 4,
          args: [anticipate, 75],
        });
      const fixed = Math.trunc(who.skill('Bushido') * 10);
      const total = 15 + Math.trunc((fixed * fixed) / 57600);
      let ticks = 0;
      let cancel = (): void => undefined;
      const tick = (): void => {
        if (who.gone || who.dead) return void regenerating.delete(who.serial);
        ticks++;
        const fight = combat();
        const share = lessened.get(who.serial) ?? 1;
        if (ticks >= 5) {
          fight?.setHits(
            who,
            Math.min(
              who.hitsMax,
              who.hits + Math.trunc((total - Math.trunc((total * 4) / 5)) * share),
            ),
          );
          regenerating.delete(who.serial);
          return;
        }
        fight?.setHits(who, Math.min(who.hitsMax, who.hits + Math.trunc((total / 5) * share)));
        cancel = after(1, tick);
      };
      cancel = after(1, tick);
      regenerating.set(who.serial, () => cancel());
    }

    function endConfidence(who: Being): void {
      const cancel = confident.get(who.serial);
      if (!cancel) return;
      confident.delete(who.serial);
      cancel();
      icons()?.hide(who, 'confidence');
      if (!who.gone) who.showMoveIcon(BUSHIDO.confidence, false);
    }

    /** Evasion and Counter Attack need a weapon or a shield in hand. */
    const armed = (who: Being): boolean =>
      who.weapon.thing !== undefined || who.shield !== undefined;

    /** From Mondain's Legacy on, Evasion is for one with fifty points (learnt, not lent) in the skill of the weapon in hand. */
    const weaponSkilled = (who: Being): boolean =>
      who.weapon.thing === undefined || who.baseSkill(who.weapon.skill) >= 50;

    function evasionProblem(who: Being): string | undefined {
      if (!armed(who)) return 'You must have a weapon or a shield equipped to use this ability!'; // 1062944
      if (ml() && !weaponSkilled(who))
        return 'Your skill with your equipped weapon must be 50 or higher to use Evasion.'; // 1076206
      if ((evasionLocked.get(who.serial) ?? 0) > now()) return 'You must wait before trying again.'; // 501789
      return undefined;
    }

    /**
     * How long Evasion lasts: eight seconds; from Mondain's Legacy on, three, a second more for each
     * twenty points of Bushido above sixty, and one more for one above a hundred with a grandmaster's
     * Anatomy and Tactics (in whole seconds).
     */
    function evasionSeconds(who: Being): number {
      if (!ml()) return 8;
      const bushido = who.skill('Bushido');
      let seconds = 3;
      if (bushido > 60) seconds += (bushido - 60) / 20;
      if (who.skill('Anatomy') >= 100 && who.skill('Tactics') >= 100 && bushido > 100) seconds++;
      return Math.trunc(seconds);
    }

    /**
     * What Evasion makes of the chance to parry: half as much again; from Mondain's Legacy on, sixteen
     * per cent more at sixty Bushido and four tenths of a point more for each point above, and ten more
     * for one above a hundred with a grandmaster's Anatomy and Tactics.
     */
    function evasionParry(who: Being): number {
      if (!ml()) return 1.5;
      const bushido = who.skill('Bushido');
      let bonus = 0;
      if (bushido >= 60) bonus += (bushido - 60) * 0.004 + 0.16;
      if (who.skill('Anatomy') >= 100 && who.skill('Tactics') >= 100 && bushido > 100) bonus += 0.1;
      return 1 + bonus;
    }

    function evasion(who: Being): void {
      who.tellCliloc(1063120); // You feel that you might be able to deflect any attack!
      glow(who, 0x376a, 1, 20, 0x51b);
      stanceTaken(who, BUSHIDO.evasion);
      const seconds = evasionSeconds(who);
      evading.set(
        who.serial,
        after(seconds, () => {
          endEvasion(who);
          if (!who.gone) who.tellCliloc(1063121); // You no longer feel that you could deflect any attack.
        }),
      );
      icons()?.show(who, 'evasion', { seconds });
      // From Endless Journey (Publish 104) the twenty seconds are counted from its end, not its beginning.
      evasionLocked.set(who.serial, now() + EVASION_WAIT + (ej() ? seconds : 0));
    }

    function endEvasion(who: Being): void {
      const cancel = evading.get(who.serial);
      if (!cancel) return;
      evading.delete(who.serial);
      if (ej()) evasionLocked.set(who.serial, now() + EVASION_WAIT);
      cancel();
      icons()?.hide(who, 'evasion');
      if (!who.gone) who.showMoveIcon(BUSHIDO.evasion, false);
    }

    const counterProblem = (who: Being): string | undefined =>
      armed(who) ? undefined : 'You must have a weapon or a shield equipped to use this ability!'; // 1062944

    function counterAttack(who: Being): void {
      who.tellCliloc(1063118); // You prepare to respond immediately to the next blocked blow.
      stanceTaken(who, BUSHIDO.counterAttack);
      countering.set(
        who.serial,
        after(30, () => {
          endCounter(who);
          if (!who.gone) who.tellCliloc(1063119); // You return to your normal stance.
        }),
      );
      icons()?.show(who, 'counter attack', { seconds: 30 });
    }

    function endCounter(who: Being): void {
      const cancel = countering.get(who.serial);
      if (!cancel) return;
      countering.delete(who.serial);
      cancel();
      icons()?.hide(who, 'counter attack');
      if (!who.gone) who.showMoveIcon(BUSHIDO.counterAttack, false);
    }

    // ---- Animal Form ----------------------------------------------------------------------

    type Disguise = 'incognito' | 'polymorph' | 'kit' | undefined;
    const disguise = (who: Being): Disguise =>
      use<{ kind(who: Being): Disguise }>('disguises')?.kind(who);
    const necroForm = (who: Being): string | undefined =>
      use<{ formOf(who: Being): string | undefined }>('necromancy')?.formOf(who);
    const moving = (who: Being): boolean => now() <= who.movingUntil + 0.05;

    /** Why someone may not begin Animal Form, said; nothing if they may. */
    function animalFormProblem(who: Being): string | undefined {
      if (disguise(who) === 'polymorph') return "You can't do that while polymorphed."; // 1061628
      if (necroForm(who)) return 'You cannot mimic an animal while in that form.'; // 1063219
      if (disguise(who) === 'kit') return "You can't do that while disguised."; // 1061631
      movingAtCast.set(who.serial, moving(who));
      return undefined;
    }

    /** The puff of a form that did not come off, said over the ninja. */
    function fizzle(who: Being, said: boolean): void {
      if (said) who.tellCliloc(502632, who); // The spell fizzles.
      glow(who, FIZZLE.effect, 1, 30, FIZZLE.sound);
    }

    /** Animal Form has been cast (its OnCast). */
    function animalForm(who: Being): void {
      const wasMoving = movingAtCast.get(who.serial) ?? false;
      movingAtCast.delete(who.serial);
      if (disguise(who) === 'polymorph') return who.tellCliloc(1061628); // You can't do that while polymorphed.
      if (necroForm(who)) return who.tellCliloc(1063219); // You cannot mimic an animal while in that form.
      if (
        disguise(who) === 'incognito' ||
        (who.isPlayer && !forms.has(who.serial) && !OWN_BODIES.has(who.body))
      )
        return fizzle(who, true);
      if (!formMana(who, false)) return;
      if (forms.has(who.serial)) {
        endForm(who, true);
        return void formMana(who, true);
      }
      const last = lastForm.get(who.serial);
      if (who.isPlayer) {
        const skip = wasMoving || moving(who);
        if (last === undefined || !skip) return chooseForm(who);
      }
      // The last form taken without asking is never a mastery's (the white tiger is its ability's).
      if (last !== undefined && ANIMAL_FORMS[last]?.mastery) return chooseForm(who);
      if (morph(who, last ?? -1) === 'fail') fizzle(who, true);
      else {
        glow(who, 0x3728, 10, 13);
        formMana(who, true);
      }
    }

    /**
     * Animal Form's mana, from Mondain's Legacy on (it costs none before): whether there is enough
     * ("You must have at least ~1_MANA_REQUIREMENT~ Mana to use this ability.", 1060174), and with
     * `spend`, it is spent, as a form is taken or left.
     */
    function formMana(who: Being, spend: boolean): boolean {
      const phase = phasing();
      if (ml() && phase?.phased(who)) {
        if (spend) phase.spendPhase(who);
        return true;
      }
      const mana = ml() ? (use<Magic>('magic')?.manaCost?.(who, NINJITSU.animalForm) ?? 0) : 0;
      if (mana <= 0) return true;
      if (who.mana < mana) {
        who.tellCliloc(1060174, undefined, { args: String(mana) });
        return false;
      }
      if (spend) who.setMana(who.mana - mana);
      return true;
    }

    /** Whether a form may be taken: Mondain's Legacy's only from it on, and only by one wearing its Talisman of the Fey. */
    const formAllowed = (who: Being, form: AnimalFormEntry): boolean =>
      form.since === undefined ||
      (engine.era.atLeast(form.since) &&
        (form.talisman === undefined ||
          who.worn().some(({ thing }) => thing.kind === form.talisman)));

    /** The window of forms. */
    function chooseForm(who: Being): void {
      animalFormSheet(
        formsOffered(who.skill('Ninjitsu'), (form) => formAllowed(who, form)),
      ).showThen(who, (answer) => {
        const index = answer?.pressed;
        if (typeof index !== 'number' || !ANIMAL_FORMS[index] || who.gone || who.dead) return;
        if (ANIMAL_FORMS[index]!.mastery) return;
        if (!formMana(who, false)) return;
        if (morph(who, index) === 'fail') fizzle(who, true);
        else {
          glow(who, 0x3728, 10, 13);
          formMana(who, true);
        }
      });
    }

    /** A change of form: the form is tried, and taken. */
    function morph(who: Being, index: number): 'done' | 'fail' | 'no skill' {
      const form = ANIMAL_FORMS[index];
      if (!form) return 'fail';
      lastForm.set(who.serial, index);
      const ninjitsu = who.skill('Ninjitsu');
      if (ninjitsu < form.skill) {
        who.tellCliloc(1063013, undefined, {
          args: `${form.skill.toFixed(1)}\tNinjitsu\t `,
        }); // You need at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that ability.
        return 'no skill';
      }
      if (ninjitsu < form.skill + 37.5 && (ninjitsu - form.skill) / 37.5 < Math.random())
        return 'fail';
      gain(who, 'Ninjitsu', 0, 37.5);
      // Without its talisman the mana is spent and nothing comes of it, as the game had it.
      if (!formAllowed(who, form)) return 'done';
      use<{ dismount(rider: Being): unknown }>('mounts')?.dismount(who);
      const hue = random(form.hues[0], form.hues[1]);
      who.setBody(form.body);
      who.setHue(hue);
      takeOn(who, { index, body: form.body, hue });
      who.redraw();
      return 'done';
    }

    /** What a form gives, put on (as it is taken, and again as its wearer comes back into the game). */
    function takeOn(who: Being, state: FormState): void {
      const form = ANIMAL_FORMS[state.index];
      if (!form) return;
      forms.set(who.serial, { who, state });
      if (form.speed) who.setSpeed('mount');
      if (form.stealth) {
        // Twenty points of Stealth, as far as the cap allows (ObeyCap).
        const room = Math.max(0, who.skillCap('Stealth') - who.skill('Stealth'));
        who.setSkillMod('animal form: Stealth', 'Stealth', Math.min(20, room));
      }
      if (form.stealing) {
        // The ferret's ten points of Stealing, as far as the cap allows.
        const room = Math.max(0, who.skillCap('Stealing') - who.skill('Stealing'));
        who.setSkillMod('animal form: Stealing', 'Stealing', Math.min(10, room));
      }
      layOn(who, form);
      who.save('animalForm', state);
      // Its icon says what they are.
      use<BuffIcons>('buff-icons')?.show(who, 'animal form', {
        args: [/^[aeiouy]/i.test(form.key) ? 'an' : 'a', form.key],
      });
      // Taking a form ends a readied move, which may not be used in one.
      clear(who);
    }

    /** The form's share of the body's numbers, as properties are laid (game/items/_properties.ts). */
    function layOn(who: Being, form: AnimalFormEntry): void {
      const laid: Record<string, number> = {};
      if (form.key === 'bake kitsune' || form.key === 'grey wolf') laid['hitsBonus'] = 20;
      if (form.key === 'dog' || form.key === 'cat')
        laid['regenHitsBonus'] = Math.trunc(Math.trunc(who.skill('Ninjitsu') * 10) / 30);
      if (form.key === 'kirin') laid['regenStam'] = 20;
      // The white tiger's twenty Defense Chance Increase (Time of Legends).
      if (form.key === 'white tiger') laid['defendChance'] = 20;
      const before = JSON.stringify(who.data['laid animal form'] ?? {});
      who.data['laid animal form'] = laid;
      if (JSON.stringify(laid) !== before)
        use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);
      combat()?.recover(who);
    }

    /** The form ends: its gifts are taken back, and (unless it was taken from them already) the body and colour given back. */
    function endForm(who: Being, reset: boolean): void {
      const held = forms.get(who.serial);
      if (!held) return;
      forms.delete(who.serial);
      const form = ANIMAL_FORMS[held.state.index];
      who.save('animalForm', undefined);
      use<BuffIcons>('buff-icons')?.hide(who, 'animal form');
      if (who.gone) return;
      if (form?.speed) who.setSpeed('normal');
      who.setSkillMod('animal form: Stealth', 'Stealth', undefined);
      who.setSkillMod('animal form: Stealing', 'Stealing', undefined);
      formTicks.delete(who.serial);
      delete who.data['laid animal form'];
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);
      if (reset) {
        who.setBody();
        who.setHue();
      }
      glow(who, 0x3728, 10, 13);
      who.redraw();
    }

    // Each second: a form ends with its wearer's death, another body or colour, or too little Ninjitsu.
    every(1, () => {
      for (const [serial, { who, state }] of forms) {
        if (who.gone) {
          forms.delete(serial);
          continue;
        }
        const form = ANIMAL_FORMS[state.index];
        if (
          !form ||
          who.dead ||
          who.body !== state.body ||
          who.hue !== state.hue ||
          who.skill('Ninjitsu') < form.skill ||
          // The white tiger is only for one on Ninjitsu's mastery (Publish 91).
          (form.mastery !== undefined &&
            who.isPlayer &&
            use<{ current(who: Being): string | undefined }>('masteries')?.current(who) !==
              'Ninjitsu') ||
          // Mondain's Legacy's end as their talisman comes off.
          !formAllowed(who, form)
        )
          endForm(who, true);
        else {
          layOn(who, form);
          if (form.key === 'cu sidhe') cuSidheTick(who);
          if (form.key === 'reptalon') reptalonTick(who);
        }
      }
    });

    /** What the cu sidhe and the reptalon count between their doings, by serial: seconds, and the reptalon's last foe. */
    const formTicks = new Map<number, { count: number; foe?: number }>();
    const ticksOf = (who: Being): { count: number; foe?: number } => {
      const found = formTicks.get(who.serial) ?? { count: 0 };
      formTicks.set(who.serial, found);
      return found;
    };
    /** The cu sidhe, every nine seconds: hurt, it mends 20 to 50 with a bandage from the pack. */
    function cuSidheTick(who: Being): void {
      const ticks = ticksOf(who);
      if (ticks.count++ < 8) return;
      ticks.count = 0;
      if (who.hits >= who.hitsMax || !who.pack) return;
      const bandage = carried(who.pack, (thing) => thing.graphic === 0x0e21);
      if (!bandage) return;
      who.setHits(Math.min(who.hitsMax, who.hits + random(20, 50)));
      bandage.consume(1);
    }
    /**
     * The reptalon, at war with a foe in its sight within twelve tiles: it turns
     * to them, stands a second (0x16A), and breathes fire, twenty of fire's harm
     * (0x227, 0x36D4), again after a second for every tile between them (ten at
     * most), and at once for a new foe.
     */
    function reptalonTick(who: Being): void {
      const ticks = ticksOf(who);
      const foe = who.fighting;
      if (foe && foe.serial !== ticks.foe) {
        ticks.count = 1;
        ticks.foe = foe.serial;
      }
      if (!who.warMode || !foe || foe.dead || foe.gone || ticks.count-- > 0) return;
      ticks.count = Math.min(Math.trunc(who.distanceTo(foe)), 10);
      if (
        foe.map !== who.map ||
        who.distanceTo(foe) > 12 ||
        !who.lineTo(foe) ||
        engine.forbidden('harm', who, foe) !== undefined
      )
        return;
      who.paralyze(1);
      who.sound(0x16a);
      after(1.3, () => {
        if (who.gone || who.dead || foe.gone || foe.dead) return;
        if (engine.forbidden('harm', who, foe) !== undefined) return;
        if (who.hidden) who.reveal();
        engine.fly(who, foe, 0x36d4, 5, 0x227);
        after(1, () => {
          if (who.gone || foe.gone || foe.dead) return;
          if (engine.forbidden('harm', who, foe) !== undefined) return;
          engine.harmed(who, foe);
          const fight = combat();
          if (fight?.harm) fight.harm(foe, 20, { fire: 100 }, who);
          else foe.damage(20, who);
        });
      });
    }
    /** Something in a container or anything in it. */
    function carried(container: Thing, match: (thing: Thing) => boolean): Thing | undefined {
      for (const child of container.contents()) {
        if (match(child)) return child;
        const deeper = carried(child, match);
        if (deeper) return deeper;
      }
      return undefined;
    }

    // ---- Mirror Image -----------------------------------------------------------------------

    const pets = (): Pets | undefined => use<Pets>('pets');
    const horrificBeast = (who: Being): boolean => necroForm(who) === 'horrific beast';
    const mounted = (who: Being): boolean =>
      use<{ isMounted(who: Being): boolean }>('mounts')?.isMounted(who) ?? false;

    /** Why someone may not call up a mirror image, said; nothing if they may. */
    function mirrorImageProblem(who: Being, beginning: boolean): string | undefined {
      if (mounted(who)) return 'You cannot use this ability while mounted.'; // 1063132
      const kept = pets();
      // (Asked of pets as a summoning: a mirror image takes one place of the master's, and is refused if there is none.)
      if (who.isPlayer && kept?.summonProblem(who, 'mirror image') !== undefined)
        return 'You cannot summon a mirror image because you have too many followers.'; // 1063133
      if (horrificBeast(who)) return 'You cannot cast that spell in this form.'; // 1061091
      if (beginning) who.tellCliloc(1063134); // You begin to summon a mirror image of yourself.
      return undefined;
    }

    /** The living clones of someone's. */
    function clonesOf(who: Being): Being[] {
      const kept = clones.get(who.serial);
      if (!kept) return [];
      const alive: Being[] = [];
      for (const serial of kept) {
        const one = shard.being(serial);
        if (one && !one.gone && !one.dead) alive.push(one);
        else kept.delete(serial);
      }
      if (kept.size === 0) clones.delete(who.serial);
      return alive;
    }

    function mirrorImage(who: Being): void {
      const problem = mirrorImageProblem(who, false);
      if (problem !== undefined) return who.tell(problem);
      glow(who, 0x376a, 1, 14, 0x511);
      const seconds = 30 + Math.trunc(Math.trunc(who.skill('Ninjitsu') * 10) / 40);
      const clone = pets()?.summon(who, 'mirror image', seconds, {
        at: { x: who.x, y: who.y, z: who.z },
      });
      if (!clone) return;
      clone.setBody(who.body);
      clone.setHue(who.hue);
      clone.rename(who.name);
      for (const skill of engine.skillNames()) clone.setSkill(skill, who.skill(skill));
      // What they wear and hold, as it looks: copies that are nothing in themselves (not the pack, the bank or a mount).
      for (const { thing, layer } of who.worn())
        if (layer !== 21 && layer !== 25 && layer !== 29)
          clone.dress(thing.graphic, layer, { hue: thing.hue, passing: true });
      pets()?.order(clone, 'follow');
      clone.redraw();
      let kept = clones.get(who.serial);
      if (!kept) clones.set(who.serial, (kept = new Set()));
      kept.add(clone.serial);
    }

    // ---- Shadowjump -------------------------------------------------------------------------

    /** Why someone may not Shadowjump now, said; nothing if they may. */
    const shadowjumpProblem = (who: Being): string | undefined =>
      isStealthing(who) ? undefined : 'You must be in stealth mode to use this ability.'; // 1063087

    /** Why a spot will not do for a Shadowjump, said; nothing if it will. (Magic's travel rules are the spell's to ask.) */
    function jumpProblem(who: Being, to: Spot): string | undefined {
      const stealthing = shadowjumpProblem(who);
      if (stealthing) return stealthing;
      if (who.distanceTo(to) > 11) return 'That is too far away.';
      if (
        use<{ carriesSigil(who: Being): boolean }>('factions')?.carriesSigil(who) ||
        use<{ carriesSigil(who: Being): boolean }>('vvv')?.carriesSigil(who)
      )
        return "You can't do that while carrying the sigil."; // 1061632
      if (who.overloaded) return 'Thou art too encumbered to move.'; // 502359
      // Not within five tiles of a house, nor onto a ship.
      for (let dx = -5; dx <= 5; dx++)
        for (let dy = -5; dy <= 5; dy++)
          if (engine.houseAt({ map: who.map, x: to.x + dx, y: to.y + dy, z: to.z ?? who.z }))
            return 'Cannot teleport to that spot.'; // 502831
      return undefined;
    }

    function shadowjump(who: Being, to: Spot): void {
      const problem = jumpProblem(who, to);
      if (problem !== undefined) return who.tell(problem);
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      const dx = Math.sign(to.x - who.x);
      const dy = Math.sign(to.y - who.y);
      const facing = [7, 0, 1, 6, -1, 2, 5, 4, 3][(dy + 1) * 3 + (dx + 1)] ?? -1;
      if (facing >= 0) who.face(facing);
      if (!engine.teleport(who, { map: who.map, x: to.x, y: to.y, z: to.z ?? who.z })) return;
      engine.sparkle(from, 0x3728, 0);
      who.sound(0x512);
      // A stealth check after the jump.
      tryStealth(who);
    }

    // ---- the creatures' side --------------------------------------------------------------

    /** For a creature that fights as a samurai or a ninja: whether it may try Stealth now. */
    const stealthAllowed = (who: Being): boolean => (stealthBarred.get(who.serial) ?? 0) <= now();

    // ---- what is offered ---------------------------------------------------------------------

    const moves: Moves & Record<string, unknown> = {
      request(who, id) {
        if (!engine.era.atLeast('se')) return;
        if (moveInfo(id)) return void ready(who, id);
        use<Magic>('magic')?.cast(who, id);
      },
      current: (who) => current(who),
      stance: (who) =>
        confident.has(who.serial)
          ? BUSHIDO.confidence
          : evading.has(who.serial)
            ? BUSHIDO.evasion
            : countering.has(who.serial)
              ? BUSHIDO.counterAttack
              : undefined,
      clear,

      beforeSwing(attacker, _target) {
        const id = current(attacker);
        if (id === undefined) return;
        let holds = true;
        if (id === BUSHIDO.lightningStrike) holds = validate(attacker, id);
        else if (id === NINJITSU.surpriseAttack || id === NINJITSU.backstab) {
          holds = validate(attacker, id) && checkMana(attacker, id, true);
          if (holds) stealthBarred.set(attacker.serial, now() + 5);
        }
        if (!holds) clear(attacker);
      },

      accuracy(attacker) {
        return (current(attacker) === BUSHIDO.lightningStrike ? 50 : 0) + formAccuracy(attacker);
      },

      forBlow(attacker, target) {
        const id = current(attacker);
        if (id === undefined) return undefined;
        const bushido = attacker.skill('Bushido');
        return {
          scalar: damageScalar(attacker, target, id),
          ignoreArmour:
            id === BUSHIDO.lightningStrike && (bushido * bushido) / 72000 >= Math.random(),
        };
      },

      beforeDamage(attacker, target) {
        const id = current(attacker);
        if (id === BUSHIDO.lightningStrike) {
          clear(attacker);
          if (checkMana(attacker, id, true)) {
            attacker.tellCliloc(1063168); // You attack with lightning precision!
            target.tellCliloc(1063169); // Your opponent's quick strike causes extra damage!
            glow(target, 0x3818, 1, 11, 0x51d);
            trained(attacker, id);
            setContext(attacker, id);
          }
        } else if (id === NINJITSU.focusAttack) {
          if (!validate(attacker, id) || !checkMana(attacker, id, true)) clear(attacker);
        }
      },

      landed(attacker, target, weapon, _dealt) {
        const id = current(attacker);
        switch (id) {
          case BUSHIDO.honorableExecution:
            return execution(attacker, target);
          case BUSHIDO.momentumStrike:
            return momentumStrike(attacker, target, weapon);
          case NINJITSU.focusAttack:
            clear(attacker);
            attacker.tellCliloc(1063098); // You focus all of your abilities and strike with deadly force!
            attacker.sound(0x510);
            return trained(attacker, id);
          case NINJITSU.deathStrike:
            return deathStrike(attacker, target);
          case NINJITSU.kiAttack: {
            if (!validate(attacker, id) || !checkMana(attacker, id, true)) return;
            if (kiBonus(attacker) === 0)
              attacker.tellCliloc(1063101); // You were too close to your target to cause any additional damage.
            else {
              glow(attacker, 0x37be, 1, 5, 0x510);
              attacker.tellCliloc(1063100); // Your quick flight to your target causes extra damage as you strike!
              glow(target, 0x37be, 1, 5);
              trained(attacker, id);
            }
            return clear(attacker);
          }
          case NINJITSU.surpriseAttack:
            return surpriseAttack(attacker, target);
          case NINJITSU.backstab:
            clear(attacker);
            attacker.tellCliloc(1063090); // You quickly stab your opponent as you come out of hiding!
            glow(target, 0x37b9, 1, 5);
            attacker.reveal();
            return trained(attacker, id);
          default:
            return;
        }
      },

      missed(attacker, _target) {
        const id = current(attacker, false);
        if (id !== NINJITSU.surpriseAttack && id !== NINJITSU.backstab) return;
        clear(attacker);
        attacker.tellCliloc(1063161); // You failed to properly use the element of surprise.
        attacker.reveal();
      },

      parryScalar: (defender) => (evading.has(defender.serial) ? evasionParry(defender) : 1),

      parriedBy(defender, attacker) {
        if (underPenalty(defender)) endExecution(defender);
        if (countering.has(defender.serial) && defender.distanceTo(attacker) <= 1) {
          if (defender.weapon.thing) {
            glow(defender, 0x3779, 1, 15);
            combat()?.counter(defender, attacker);
          }
          endCounter(defender);
        }
        if (confident.has(defender.serial)) {
          defender.tellCliloc(1063117); // Your confidence reassures you as you successfully block your opponent's blow.
          const bushido = defender.skill('Bushido');
          // From Time of Legends, Anticipate Hit mends a tenth of its chance more.
          const more = Math.trunc(anticipation(defender) / 10);
          combat()?.setHits(
            defender,
            Math.min(
              defender.hitsMax,
              defender.hits + random(1, Math.max(1, Math.trunc(bushido / 12))) + more,
            ),
          );
          defender.setStam(
            Math.min(
              defender.stamMax,
              defender.stam + random(1, Math.max(1, Math.trunc(bushido / 5))) + more,
            ),
          );
          combat()?.recover(defender);
        }
      },

      barsWeaponMoves: (who) => underPenalty(who) || forms.has(who.serial),

      propertyBonus(attacker) {
        if (current(attacker, false) !== NINJITSU.focusAttack) return 1;
        const bonus = attacker.skill('Ninjitsu') ** 2 / 43636;
        return 1 + (bonus * 3 + 0.01);
      },

      deflect(attacker, target) {
        const mine = clonesOf(target);
        if (mine.length === 0 || target.skill('Ninjitsu') / 150 <= Math.random()) return undefined;
        const near = mine.find((one) => one.map === target.map && one.distanceTo(target) <= 4);
        if (!near) return undefined;
        attacker.tellCliloc(1063141); // Your attack has been diverted to a nearby mirror image of your target!
        target.tellCliloc(1063140); // You manage to divert the attack onto one of your nearby mirror images.
        return near;
      },

      struck(attacker, target, weapon) {
        if (weapon.ranged) return;
        if (formEntry(attacker)?.key === 'giant serpent') target.poison(0, attacker);
        if (formEntry(target)?.key === 'bullfrog') attacker.poison(1, target);
      },

      defendMalus: (who) => surprised.get(who.serial)?.malus ?? 0,

      // The white tiger's own ability may be cast in a form, to leave it (Time of Legends).
      barsSpell: (caster, spell) =>
        forms.has(caster.serial) && !CAST_IN_FORM.has(spell) && spell !== WHITE_TIGER_FORM,
      /** A form taken outright, as a mastery's ability takes the white tiger's (its own chance asked already). */
      takeForm(who: Being, key: string): boolean {
        const index = ANIMAL_FORMS.findIndex((form) => form.key === key);
        const form = ANIMAL_FORMS[index];
        if (!form || forms.has(who.serial)) return false;
        gain(who, 'Ninjitsu', 0, 90);
        use<{ dismount(rider: Being): unknown }>('mounts')?.dismount(who);
        const body = who.female && form.femaleBody ? form.femaleBody : form.body;
        who.setBody(body);
        who.setHue(form.hues[0]);
        takeOn(who, { index, body, hue: form.hues[0] });
        glow(who, 0x3728, 10, 13);
        who.redraw();
        return true;
      },
      /** Leaves the form someone is in. Whether they were in one. */
      endForm(who: Being): boolean {
        if (!forms.has(who.serial)) return false;
        endForm(who, true);
        return true;
      },

      evadesSpell(target) {
        // From Mondain's Legacy on, not while casting, nor without the weapon's skill, nor with nothing in hand.
        if (ml() && (target.casting || !weaponSkilled(target) || !armed(target))) return false;
        if (!evading.has(target.serial) || !(rules()?.parries?.(target) ?? false)) return false;
        target.emote('evades');
        glow(target, 0x37b9, 10, 16);
        return true;
      },

      shrugsPoison(who) {
        if (formEntry(who)?.key !== 'unicorn') return false;
        who.tellCliloc(1053092); // * You feel yourself resisting the effects of the poison *
        return true;
      },

      formAccuracy,

      // ---- what the abilities that are cast ask (game/spells/bushido, game/spells/ninjitsu) ----
      confidence,
      evasionProblem,
      evasion,
      counterProblem,
      counterAttack,
      animalFormProblem,
      animalForm,
      mirrorImageProblem: (who: Being) => mirrorImageProblem(who, true),
      mirrorImage,
      shadowjumpProblem,
      jumpProblem,
      shadowjump,

      // ---- for the panel, the tests and the creatures that fight with these ----
      /** The form someone is in, by its key ("grey wolf"); nothing if none. */
      formOf: (who: Being) => formEntry(who)?.key,
      /** Whether someone is Evading, Confident or Countering. */
      stances: (who: Being) => ({
        confident: confident.has(who.serial),
        evading: evading.has(who.serial),
        countering: countering.has(who.serial),
      }),
      /** Whether someone is under Honorable Execution's penalty. */
      underPenalty,
      stealthAllowed,
      /** How many mirror images of someone's are about. */
      clonesOf: (who: Being) => clonesOf(who).length,
      /** Whether a Death Strike's mark is on someone. */
      marked: (who: Being) => deathMarks.has(who.serial),
    };

    function formAccuracy(who: Being): number {
      const key = formEntry(who)?.key;
      return key === 'grey wolf' || key === 'bake kitsune' ? 20 : 0;
    }

    // Lightning Strike lets go the moment there is no longer the mana for it.
    every(0.25, () => {
      for (const [serial, id] of readied) {
        if (id !== BUSHIDO.lightningStrike) continue;
        const who = shard.being(serial);
        if (who && !who.gone && who.mana < manaFor(who, id)) clear(who);
      }
    });

    // A Death Strike's mark counts its target's steps; the fifth sets it off.
    onArrive((who) => {
      const mark = deathMarks.get(who.serial);
      if (mark && ++mark.steps >= 5) deathStrikeLands(who);
    });

    // Confidence's mending stops at the first hurt; from Time of Legends, by Anticipate Hit's chance it is only lessened.
    onHurt((who) => {
      const stop = regenerating.get(who.serial);
      if (!stop) return;
      const anticipate = anticipation(who);
      if (anticipate > 0 && anticipate >= random(0, 99)) {
        lessened.set(who.serial, (lessened.get(who.serial) ?? 1) * 0.25);
        return;
      }
      regenerating.delete(who.serial);
      stop();
    });

    // A Surprise Attack or a Backstab keeps the ninja from Stealth for five seconds; and a form forbids some skills.
    forbid('skill', (by, skill) => {
      if (skill === 'Stealth' && !stealthAllowed(by))
        return 'You must wait to perform another action.';
      // The ferret may steal in its form (Mondain's Legacy).
      if (
        forms.has(by.serial) &&
        FORM_BARS_SKILLS.has(skill) &&
        !(skill === 'Stealing' && formEntry(by)?.stealing === true)
      )
        return 'You cannot use that skill in this form.'; // 1070771
      return undefined;
    });

    onDeath((victim) => {
      clear(victim);
      endForm(victim, true);
      endExecution(victim);
      deathMarks.get(victim.serial)?.cancel();
      deathMarks.delete(victim.serial);
    });

    // As they come into the game every move's icon is dark, and a form they left in is theirs again.
    onLogin((who) => {
      for (const id of MOVE_IDS) who.showMoveIcon(id, false);
      // A move no longer readied, or a stance no longer held, loses its icon (back in a character that stayed in the world, they may be).
      const gone: BuffKind[] = [];
      const move = readied.get(who.serial);
      if (move !== BUSHIDO.lightningStrike) gone.push('lightning strike');
      if (move !== BUSHIDO.momentumStrike) gone.push('momentum strike');
      if (!confident.has(who.serial)) gone.push('confidence');
      if (!evading.has(who.serial)) gone.push('evasion');
      if (!countering.has(who.serial)) gone.push('counter attack');
      icons()?.hide(who, ...gone);
      const kept = who.saved['animalForm'] as FormState | undefined;
      if (!kept || !ANIMAL_FORMS[kept.index]) return;
      if (who.dead) return void who.save('animalForm', undefined);
      // Back from out of the world they come in their own body, which is all a character keeps: the form's is put on again.
      // Some other body (one taken in another way meanwhile) ends it.
      if (who.body !== kept.body) {
        if (!OWN_BODIES.has(who.body)) return void who.save('animalForm', undefined);
        who.setBody(kept.body);
      }
      who.setHue(kept.hue);
      takeOn(who, kept);
      who.redraw();
    });

    onLogout(({ serial }) => {
      readied.delete(serial);
      contexts.delete(serial);
      kiAttacks.get(serial)?.cancel();
      kiAttacks.delete(serial);
      forms.delete(serial);
      for (const map of [confident, regenerating, evading, countering]) {
        map.get(serial)?.();
        map.delete(serial);
      }
    });

    provide('moves', moves);
  },
  {
    about:
      "Bushido and Ninjitsu, from Samurai Empire on: the moves readied for the next blow, the samurai's stances, the ninja's animal forms, mirror images and Shadowjump.",
    since: 'se',
  },
);
