import type { Being, ResistKind, Thing, Weapon } from '@uojs/server/scripting';

/**
 * What the rules of a fight are asked, by the system that runs the fight
 * (combat.ts). The fight itself (whom someone is fighting, the timer for the
 * next blow, death, ghosts, corpses, arrows) is the same in every era; the
 * numbers are not. Each era's rules are a system of their own, named
 * "combat-rules", and only the one for the shard's era is in use:
 * combat-rules-pre-aos.ts before Age of Shadows, combat-rules-aos.ts from it.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface CombatRules {
  /** The chance, from 0 to 1, that a blow lands, before a shard's own adjustments. */
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
  /**
   * How hard a blow that has landed is, before the target's defences. Tactics, Anatomy and the like are trained as it is reckoned.
   * `more` is what a special move, a readied move or a share of the blow adds or takes, in per cent: from Age of Shadows on it is
   * added to the blow's other bonuses (a slayer's, Enemy of One's), not multiplied with them.
   */
  blow(attacker: Being, target: Being, weapon: Weapon, more?: number): number;
  /** What is left of a blow once a shield or armour has had its say, and what met it, so that it can wear. */
  defend(target: Being, dealt: number, weapon: Weapon, struck: Struck): number;
  /**
   * Harm reduced as the target's protection against its kinds allows: in
   * percent of each kind (all physical, if not said). Unchanged before Age of
   * Shadows, when there was no such thing.
   */
  resisted(
    target: Being,
    amount: number,
    types?: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): number;
  /** Milliseconds between one blow and the next. */
  swingMs(who: Being, weapon: Weapon): number;
  /**
   * Milliseconds until the next point of each comes back. Waiting for them is what trains the skills
   * that hasten them: `starting` is said as one that was full begins to come back, which trains nothing.
   */
  hitsMs(who: Being, starting?: boolean): number;
  stamMs(who: Being, starting?: boolean): number;
  manaMs(who: Being, starting?: boolean): number;
  /** How long an archer must have stood still before loosing, in milliseconds. (A function, as everything a system offers is.) */
  aimMs(): number;
  /** Whether someone can swing at all just now. */
  canSwing(who: Being): boolean;
  /** What a player's status bar shows of their armour and their blows, of their resistances where there are any, and of their luck. */
  status(who: Being): {
    armour: number;
    damage: readonly [number, number];
    resists?: readonly [number, number, number, number];
    luck?: number;
    /** What a newer client's longer status window shows besides, each as it counts in a fight or a cast. */
    extended?: {
      resistCaps: readonly [number, number, number, number, number];
      defendChance: number;
      defendCap: number;
      hitChance: number;
      swingSpeed: number;
      damageIncrease: number;
      lowerReagentCost: number;
      spellDamage: number;
      castRecovery: number;
      castSpeed: number;
      lowerManaCost: number;
    };
  };
  /** The skill a blow is struck and trained with: the weapon's, or another where the era lets something else stand in for it. */
  attackSkill(attacker: Being, weapon: Weapon): string;
  /** A blow has landed and done its harm: whatever else the era has follow from it (item properties' leeches and hit spells, from Age of Shadows on). */
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number): void;
  /** Whether someone's parry comes off now, as a blow's would, training Parrying: for Evasion turning a spell aside, from Samurai Empire on. Nothing where the era has no such check. */
  parries?(who: Being): boolean;
}

/** What met a blow: the shield that turned it, if one did, and the piece of armour it landed on with how much that took off. */
export interface Struck {
  shield?: Thing | undefined;
  piece?: Thing | undefined;
  turned?: number;
  /** Turned aside whole, from Age of Shadows on: nothing of the blow lands at all. */
  parried?: boolean;
}

export const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

/**
 * The skill someone's guard is judged by: that of the weapon in their hands.
 * Bare hands are Wrestling, or for someone who knows where to strike and
 * reads an opponent well, half of Anatomy and Evaluating Intelligence
 * together, if that is better.
 */
export function defence(who: Being): number {
  const weapon = who.weapon;
  const own = who.skill(weapon.skill);
  if (weapon.thing || !who.isPlayer) return own;
  const insight = (who.skill('Anatomy') + who.skill('Evaluating Intelligence') + 20) / 2;
  return Math.max(own, Math.min(120, insight));
}

/** Trains a skill that hastens something by waiting for it, the closer to full the likelier: Meditation for mana, Focus for stamina. */
export function trainByWaiting(who: Being, skill: string, current: number, most: number): void {
  if (!who.isPlayer || who.dead || most <= 0 || current >= most) return;
  const talent = Math.sqrt(who.skill(skill) * 0.005);
  who.checkSkill(skill, (current / most) * (1 - talent) + talent);
}

/** A creature's kind as the slayer lists name it: run together, without spaces, in lower case ("bone knight" is "boneknight"). */
export const bareKind = (who: Being): string => who.kind.replace(/[^a-z0-9]/gi, '').toLowerCase();
