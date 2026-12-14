import { skillUpdate } from '../network/outgoing/combat.ts';
import { atLeast } from './eras.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/** Skills the client knows about (its skills.mul); the server stores a value for each. */
export const SKILL_COUNT = 58;

/** Skill numbers used by the server so far. Names for the rest live in the client. */
export const Skill = {
  alchemy: 0,
  blacksmithy: 7,
  fletching: 8,
  carpentry: 11,
  cartography: 12,
  cooking: 13,
  musicianship: 29,
  tailoring: 34,
  tinkering: 37,
  mining: 45,
  anatomy: 1,
  animalLore: 2,
  armsLore: 4,
  parrying: 5,
  detectingHidden: 14,
  evaluatingIntelligence: 16,
  healing: 17,
  hiding: 21,
  inscription: 23,
  magery: 25,
  resistingSpells: 26,
  tactics: 27,
  poisoning: 30,
  archery: 31,
  veterinary: 39,
  lumberjacking: 44,
  meditation: 46,
  stealth: 47,
  swordsmanship: 40,
  maceFighting: 41,
  fencing: 42,
  wrestling: 43,
  spiritSpeak: 32,
  necromancy: 49,
  focus: 50,
  chivalry: 51,
  bushido: 52,
  ninjitsu: 53,
} as const;

/** The standard skill names in the client's order (skills.mul), for showing skills outside the client. */
export const SKILL_NAMES: readonly string[] = [
  'Alchemy',
  'Anatomy',
  'Animal Lore',
  'Item Identification',
  'Arms Lore',
  'Parrying',
  'Begging',
  'Blacksmithy',
  'Bowcraft and Fletching',
  'Peacemaking',
  'Camping',
  'Carpentry',
  'Cartography',
  'Cooking',
  'Detecting Hidden',
  'Discordance',
  'Evaluating Intelligence',
  'Healing',
  'Fishing',
  'Forensic Evaluation',
  'Herding',
  'Hiding',
  'Provocation',
  'Inscription',
  'Lockpicking',
  'Magery',
  'Resisting Spells',
  'Tactics',
  'Snooping',
  'Musicianship',
  'Poisoning',
  'Archery',
  'Spirit Speak',
  'Stealing',
  'Tailoring',
  'Animal Taming',
  'Taste Identification',
  'Tinkering',
  'Tracking',
  'Veterinary',
  'Swordsmanship',
  'Mace Fighting',
  'Fencing',
  'Wrestling',
  'Lumberjacking',
  'Mining',
  'Meditation',
  'Stealth',
  'Remove Trap',
  'Necromancy',
  'Focus',
  'Chivalry',
  'Bushido',
  'Ninjitsu',
  'Spellweaving',
  'Mysticism',
  'Imbuing',
  'Throwing',
];

export const SkillLock = { up: 0, down: 1, locked: 2 } as const;

/** Skills are stored in tenths of a point: 1000 is 100.0. */
export const SKILL_CAP = 1000;

/** How far someone may rise in a skill, in tenths: 100.0, or more where a power scroll has raised it, or whatever a script has set (kept with the character as `skillCaps`), or for a creature where training has (its own `skillCaps`). */
export function skillCapOf(
  mobile: {
    npc?: { skillCaps?: Readonly<Record<number, number>> } | undefined;
    record?: { props?: Record<string, unknown> };
  },
  id: number,
): number {
  if (mobile.npc) return Math.max(SKILL_CAP, mobile.npc.skillCaps?.[id] ?? SKILL_CAP);
  const caps = mobile.record?.props?.['skillCaps'] as Record<string, number> | undefined;
  const own = caps?.[String(id)];
  return typeof own === 'number' && own >= 0 ? own : SKILL_CAP;
}
export const TOTAL_SKILL_CAP = 7000;

/** How many skill points in all, in tenths, a player may hold: 700.0, or more where a veteran's account has raised it, or what a script has set (kept with the character as `totalSkillCap`). */
export function totalSkillCapOf(mobile: {
  npc?: unknown;
  record?: { props?: Record<string, unknown> };
}): number {
  const own = mobile.npc ? undefined : mobile.record?.props?.['totalSkillCap'];
  return typeof own === 'number' && own > 0 ? own : TOTAL_SKILL_CAP;
}

export function skillPoints(mobile: Mobile, id: number): number {
  return (mobile.skills[id] ?? 0) / 10;
}

/**
 * A skill as the skill window shows it beside the base, in tenths: the base and what raises or
 * lowers it for now (a spell, what they wear), but not the least a race is held to.
 */
export function modifiedSkillTenths(mobile: Mobile, id: number): number {
  let tenths = mobile.skills[id] ?? 0;
  for (const mod of mobile.skillMods.values())
    if (mod.skill === id) tenths += Math.round(mod.points * 10);
  return Math.max(0, Math.min(0xffff, tenths));
}

/** What the "guaranteed-gains" system says: whether they are on, and the wait after a rise to `points` with `total` in all. */
interface GuaranteedGains {
  on(): boolean;
  seconds(points: number, total: number): number;
}

/** Guaranteed gains, where they are on and the one using the skill is a player. */
function guaranteedGains(world: World, mobile: Mobile): GuaranteedGains | undefined {
  if (mobile.npc) return undefined;
  const gains = world.services.get('guaranteed-gains') as Partial<GuaranteedGains> | undefined;
  return gains?.on?.() === true && gains.seconds ? (gains as GuaranteedGains) : undefined;
}

/** No wait is longer than about two days: a time further ahead than this was not kept as seconds since 1970. */
const LONGEST_WAIT = 7 * 24 * 3600;

/**
 * When a player's skill is next certain to rise, in seconds since 1970, as kept with the character
 * (`guaranteedGains`, by skill number); nothing where none is kept, or it was kept some other way:
 * then the next use that could teach is certain to.
 */
export function guaranteedGainAt(mobile: Mobile, id: number): number | undefined {
  const kept = mobile.record.props?.['guaranteedGains'];
  const at =
    kept && typeof kept === 'object' ? (kept as Record<string, unknown>)[String(id)] : undefined;
  if (typeof at !== 'number' || !Number.isFinite(at)) return undefined;
  return at - Date.now() / 1000 > LONGEST_WAIT ? undefined : at;
}

/**
 * The skills the anti-macro rule watches, by number: those a player could train standing in one place on one
 * thing (Hiding, Tracking, Lumberjacking, Anatomy on one target…). Not the trades, the weapons, Parrying, Tactics,
 * Archery, Focus nor Throwing, which are trained on many things, or by fighting.
 */
const ANTI_MACRO_SKILLS: ReadonlySet<number> = new Set([
  1, 2, 3, 4, 6, 9, 10, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 28, 29, 30, 32, 33, 35, 36,
  38, 39, 44, 45, 46, 47, 48, 49, 51, 52, 53, 54, 55, 56,
]);
/** How many gains the same target or spot gives in a row before it gives no more; how long it is remembered (ms); how many tiles across a spot is. */
const ANTI_MACRO_ALLOWANCE = 3;
const ANTI_MACRO_MS = 5 * 60 * 1000;
const ANTI_MACRO_SPOT = 5;
/** Each player's uses toward a gain, by skill and then by target or spot: how many in a row, and the last. Not saved. */
const antiMacroTables = new WeakMap<
  Mobile,
  Map<number, Map<string, { count: number; at: number }>>
>();

/** What the "anti-macro" system says, where a shard has it: whether the rule is on (the era's default otherwise). */
interface AntiMacro {
  on(): boolean;
}

/**
 * Whether the anti-macro rule is on: as the shard's "anti-macro" system says, where it has one; otherwise, as the
 * game had it, before Mondain's Legacy and not from it.
 */
export function antiMacroOn(world: World): boolean {
  const rule = world.services.get('anti-macro') as Partial<AntiMacro> | undefined;
  return typeof rule?.on === 'function' ? rule.on() === true : !atLeast(world.era, 'ml');
}

/**
 * The anti-macro rule, asked as a gain is about to be made: false if the player has had their gains from this
 * target (a creature, a thing, by serial) or, with none, from this spot (where they stand, by blocks of five tiles
 * across) already. Each use toward a gain counts, and keeps the count alive for five minutes from it: the first
 * three in a row teach, the rest do not, until five minutes pass with none. Only players, not staff, and only the
 * skills it watches.
 */
function antiMacroAllows(
  world: World,
  mobile: Mobile,
  id: number,
  about: { serial: number } | undefined,
): boolean {
  if (mobile.npc || mobile.accessLevel > 0 || !ANTI_MACRO_SKILLS.has(id) || !antiMacroOn(world))
    return true;
  const key = about
    ? `#${about.serial}`
    : `${Math.floor(mobile.x / ANTI_MACRO_SPOT)},${Math.floor(mobile.y / ANTI_MACRO_SPOT)}`;
  const now = world.gameClockMs?.() ?? Date.now();
  let skills = antiMacroTables.get(mobile);
  if (!skills) antiMacroTables.set(mobile, (skills = new Map()));
  let uses = skills.get(id);
  if (!uses) skills.set(id, (uses = new Map()));
  const kept = uses.get(key);
  if (!kept || kept.at + ANTI_MACRO_MS <= now) {
    // What has been let be for five minutes is forgotten, so the table holds only what is being used.
    if (!kept && uses.size >= 16)
      for (const [other, use] of uses) if (use.at + ANTI_MACRO_MS <= now) uses.delete(other);
    uses.set(key, { count: 1, at: now });
    return true;
  }
  kept.count += 1;
  kept.at = now;
  return kept.count <= ANTI_MACRO_ALLOWANCE;
}

/**
 * Uses a skill with a given chance of success, and perhaps improves it.
 *
 * The gain rule is the one free shards have always used, kept on purpose so
 * characters progress at the pace players expect: gains are likelier the
 * lower the skill is, the further all the skills together are from their
 * cap, and the harder the attempt was, slightly likelier on a success, never
 * below 1%, and certain below 10.0; a pet learns twice as readily. From Age
 * of Shadows on, a failure teaches nothing beyond that floor: only a success
 * does. A gain is a tenth, or one to four tenths while the skill is at 10.0
 * or under.
 *
 * Where guaranteed gains are on (the "guaranteed-gains" system: from Age of
 * Shadows by default), a player's skill that has waited long enough since it
 * last rose rises whatever the roll, if it has room to; each rise sets the
 * next wait, kept with the character in seconds since 1970 so that it
 * outlasts a restart.
 *
 * Whenever the roll for a gain comes off, with the skill set to rise, the
 * world is told the skill was exercised (`world.skillExercised`), whether or
 * not the skill itself could rise: that is when the stats it trains may, for
 * a grandmaster or one with all their points spent as for anyone.
 *
 * Nothing is learnt from what is no challenge at all (a chance of 1 or
 * more, which always comes off) nor from what is too hard to try (a chance
 * below nothing, which never does).
 *
 * Where the anti-macro rule is on (before Mondain's Legacy, or as the shard's
 * "anti-macro" system says), a player gains in the skills it watches no more
 * than three times running from the same target (`about`) or, with none,
 * from the same spot, until five minutes pass without a use toward a gain
 * there: a roll for a gain that comes off then teaches nothing, the skill
 * nor its stats. Below 10.0 a skill rises whatever the rule.
 */
export function checkSkill(
  world: World,
  mobile: Mobile,
  id: number,
  chance: number,
  about?: { serial: number },
): boolean {
  if (chance < 0) return false;
  if (chance >= 1) return true;
  const success = Math.random() < chance;
  // A creature learns nothing, unless it is someone's pet (what was summoned learns nothing either).
  if (mobile.dead || (mobile.npc && (mobile.npc.master === undefined || mobile.npc.summoned)))
    return success;

  const base = mobile.skills[id] ?? 0;
  const cap = skillCapOf(mobile, id);
  // A skill not set to rise is not being trained. One at its cap still is: the roll is made, and though the
  // skill has nowhere to go, the stats it trains may yet rise by it (`world.skillExercised`).
  if ((mobile.skillLocks[id] ?? 0) !== SkillLock.up) return success;
  let total = 0;
  for (const value of mobile.skills) total += value;
  // A pet's skills are weighed against the usual total, though they have none to keep under: each its own cap.
  const totalCap = mobile.npc ? TOTAL_SKILL_CAP : totalSkillCapOf(mobile);

  // One that may not be learnt at all (a cap of nought) has no room in it.
  const room = cap > 0 ? Math.max(0, cap - base) / cap : 0;
  let gainChance = ((totalCap - total) / totalCap + room) / 2;
  gainChance += (1 - chance) * (success ? 0.5 : atLeast(world.era, 'aos') ? 0 : 0.2);
  gainChance = Math.max(0.01, gainChance / 2);
  if (mobile.npc) gainChance *= 2;
  gainChance = Math.min(1, gainChance);
  // A shard may have skills come quicker or slower, or not at all somewhere.
  const usual = base < 100 ? 1 : gainChance;
  const now = world.adjusted?.('skillGain', mobile, SKILL_NAMES[id] ?? '', usual) ?? usual;
  // A player's skill that has waited long enough rises now, if it has room to: where the shard lets it rise at all.
  const gains = guaranteedGains(world, mobile);
  const certain =
    gains !== undefined &&
    base < cap &&
    (total < totalCap ||
      mobile.skills.some(
        (value, other) => other !== id && value > 0 && mobile.skillLocks[other] === SkillLock.down,
      )) &&
    !((guaranteedGainAt(mobile, id) ?? -Infinity) > Date.now() / 1000);
  if (!(now >= 1 || (now > 0 && (certain || now >= Math.random())))) return success;
  // The same target or spot again and again teaches no more, but a beginner learns whatever they use.
  if (base >= 100 && !antiMacroAllows(world, mobile, id, about)) return success;
  raise(world, mobile, id, base, cap, total, totalCap, gains);
  world.skillExercised?.(mobile, id);
  return success;
}

/** What a passed gain roll does to the skill itself: nothing at its cap, or with no room under the cap on them all. */
function raise(
  world: World,
  mobile: Mobile,
  id: number,
  base: number,
  cap: number,
  total: number,
  totalCap: number,
  gains: GuaranteedGains | undefined,
): void {
  if (base >= cap) return;
  // A tenth, or one to four of them for a beginner, unless a system makes it more (an apprentice in their trainer's area): never past the skill's cap.
  const few = base <= 100 ? 1 + Math.floor(Math.random() * 4) : 1;
  const asked = world.adjusted?.('skillGainAmount', mobile, SKILL_NAMES[id] ?? '', few) ?? few;
  let tenths = Math.max(1, Math.min(Math.round(Number.isFinite(asked) ? asked : few), cap - base));
  if (!mobile.npc) {
    // At the cap on them all, a skill set to fall gives up as much for this one; with none that can, there is no room.
    if (total + tenths > totalCap) {
      const lower = mobile.skills.findIndex(
        (value, other) =>
          other !== id && value >= tenths && mobile.skillLocks[other] === SkillLock.down,
      );
      if (lower >= 0) {
        mobile.skills[lower] = (mobile.skills[lower] ?? 0) - tenths;
        total -= tenths;
        world.changes.character(mobile.serial);
        mobile.client?.send(skillUpdate(mobile, lower));
      }
    }
    tenths = Math.min(tenths, totalCap - total);
    if (tenths < 1) return;
  }
  mobile.skills[id] = base + tenths;
  // Each rise sets the wait before the next certain one, by the skill and the total as they now are.
  if (gains) {
    const wait = gains.seconds((base + tenths) / 10, (total + tenths) / 10);
    if (typeof wait === 'number' && Number.isFinite(wait)) {
      const kept = mobile.record.props?.['guaranteedGains'];
      mobile.record.props = {
        ...mobile.record.props,
        guaranteedGains: {
          ...(kept && typeof kept === 'object' ? kept : {}),
          [String(id)]: Math.round(Date.now() / 1000 + Math.max(0, wait)),
        },
      };
    }
  }
  world.changes.character(mobile.serial);
  mobile.client?.send(skillUpdate(mobile, id));
  world.events.emit('skill.gain', {
    serial: mobile.serial,
    name: mobile.name,
    skill: id,
    skillName: SKILL_NAMES[id] ?? '',
    points: (base + tenths) / 10,
    was: base / 10,
    gained: tenths / 10,
  });
}

/** Sets a skill outright (character creation, staff commands). `points` is in whole points. */
export function setSkill(world: World, mobile: Mobile, id: number, points: number): void {
  if (id < 0 || id >= SKILL_COUNT) return;
  // A creature may know more than a player can: a paragon, a dragon.
  mobile.skills[id] = Math.round(
    Math.min(mobile.npc ? 250 : skillCapOf(mobile, id) / 10, Math.max(0, points)) * 10,
  );
  world.changes.character(mobile.serial);
  // A creature's skills are saved with it.
  mobile.changed?.(mobile);
  mobile.client?.send(skillUpdate(mobile, id));
}
