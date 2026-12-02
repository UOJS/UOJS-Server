import type { Being, ResistKind, Stat, StrikeOptions, Thing } from '@uojs/server/scripting';

/**
 * What the rules of Magery are asked, by the system every spell is cast
 * through (magic.ts). The path is the same in every era: words, casting
 * time, a target, reagents and mana, a roll against skill. The numbers along
 * it, and how a spell's harm is reckoned, are the era's: each era's rules are
 * a system named "magic-rules", magic-rules-pre-aos.ts before Age of Shadows
 * and magic-rules-aos.ts from it.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface MagicRules {
  /** How long a spell of a circle takes to cast, in seconds. */
  castSeconds(caster: Being, circle: number): number;
  /** How long after a spell another may be begun, from the shard's setting for it. */
  recoverySeconds(caster: Being, setting: number): number;
  /** What a spell that costs so much mana costs this caster; `scalar` is what makes it dearer (Mind Rot), 1 if not said. */
  manaCost(caster: Being, mana: number, scalar?: number): number;
  /** Whether this casting is spared its reagents. */
  reagentsSpared(caster: Being): boolean;
  /** Whether something held stays in hand while a spell is cast (everything else goes to the pack, but a spellbook). */
  staysInHand(thing: Thing): boolean;
  /** Whether a blow breaks someone's concentration on a spell of this circle. */
  disturbed(who: Being, circle: number): boolean;
  /** How long after a broken spell another may be begun, by how far along it was (0 to 1). */
  afterDisturbSeconds(progress: number): number;
  /** How long a spell seen to fly takes to land, in seconds. */
  delaySeconds(): number;
  /** Whether someone held fast when it comes to aiming loses the spell. */
  heldFizzles(): boolean;
  /** Whether beginning a spell while aiming another lets the other go (rather than being refused). */
  newCastCancelsAim(): boolean;
  /**
   * What a spell's damage comes to on one target, and what it is made of.
   * \`resisted\` tries the target's Resisting Spells, where the era has a spell's
   * harm resisted that way.
   */
  strike(
    caster: Being,
    target: Being,
    base: number,
    options: StrikeOptions,
    resisted: () => boolean,
  ): { amount: number; kinds?: Partial<Record<ResistKind, number>> };
  /** How much a blessing raises, or a curse lowers, one stat, and for how many seconds; from Age of Shadows on, as a share of the stat in per cent, which its icon shows. */
  statChange(
    curse: boolean,
    caster: Being,
    target: Being,
    stat: Stat,
  ): { offset: number; seconds: number; percent?: number };
  /** How strong the Poison spell's poison is, from 0 (lesser) up; below 0 for none. */
  poisonLevel(caster: Being, target: Being): number;
  /**
   * Mana Drain (\`toCaster\` false) or Mana Vampire (true): takes what the era
   * says from the target, and does what the era does with it.
   */
  drain(
    caster: Being,
    target: Being,
    toCaster: boolean,
    resistChance: number,
    resisted: () => boolean,
  ): void;
  /** What each level of poison takes off the chance of a cure, in hundredths of a per cent: Arch Cure's own, or Cure's. */
  cureFactor(level: number, arch: boolean): number;
  /** How well Night Sight lets someone see, from 0 to 26. */
  nightSightLevel(caster: Being, target: Being): number;
}

/** A whole number from \`from\`, one of \`count\` in a row: the dice the game's spells are written in. */
export const dice = (from: number, count: number): number =>
  from + Math.floor(Math.random() * count);
