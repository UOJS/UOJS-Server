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

/** How far someone may rise in a skill, in tenths: 100.0, or more where a power scroll has raised it (kept with the character as `skillCaps`), or for a creature where training has (its own `skillCaps`). */
export function skillCapOf(
  mobile: {
    npc?: { skillCaps?: Readonly<Record<number, number>> } | undefined;
    record?: { props?: Record<string, unknown> };
  },
  id: number,
): number {
  if (mobile.npc) return Math.max(SKILL_CAP, mobile.npc.skillCaps?.[id] ?? SKILL_CAP);
  const caps = mobile.record?.props?.['skillCaps'] as Record<string, number> | undefined;
  return Math.max(SKILL_CAP, caps?.[String(id)] ?? SKILL_CAP);
}
export const TOTAL_SKILL_CAP = 7000;

/** How many skill points in all, in tenths, a player may hold: 700.0, or more where a veteran's account has raised it (kept with the character as `totalSkillCap`). */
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
 */
export function checkSkill(world: World, mobile: Mobile, id: number, chance: number): boolean {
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

  let gainChance = ((totalCap - total) / totalCap + Math.max(0, cap - base) / cap) / 2;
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
