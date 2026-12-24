import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews } from '../_ui/index.ts';
import type { BuffIcons, BuffKind } from '../combat/_buff-icons.ts';
import {
  ANTICIPATE_HIT,
  BOARDING,
  BOOK_OF_MASTERIES,
  ENCHANTED_SUMMONING,
  INJECTED_STRIKE,
  INTUITION,
  KNOCKOUT,
  PASSIVES,
  POTENCY,
  PRIMER_MASTERIES,
  SWITCH_WAIT,
  WARRIORS_GIFTS,
  WHITE_TIGER_FORM,
  type MasteryArts,
  DESPAIR,
  INSPIRE,
  INVIGORATE,
  MASTERIES,
  MASTERY_SKILL,
  PERSEVERANCE,
  RESILIENCE,
  TRIBULATION,
  masteryOf,
  masteryOfAbility,
  type ActiveAbility,
  type Masteries,
} from './_masteries.ts';
import type { MlQuests } from '../quests/_ml-quests.ts';
import { slays } from '../items/_slayers.ts';
import type { Barding } from './barding.ts';

/**
 * Skill masteries, from Stygian Abyss on: who is on which mastery, and what
 * its abilities do. What they are is _masteries.ts; each ability is a spell
 * of the Book of Masteries (game/spells/masteries), cast along the casting
 * path (game/magic/magic.ts), which asks here whether it may be begun and how its roll
 * goes. A mastery is kept with the character (`masteries` in what is saved:
 * the one they are on, and how far each is learnt).
 *
 * The bard masteries, from Publish 66 (27 May 2010), as Publish 67 (4 August
 * 2010) left them:
 *
 * - One is won whole by its quest at the Conservatory of Music
 *   (quests/bard-masteries.ts), and is then the bard's: one mastery to a
 *   bard, so that mastering another forgets it, and its quest must be done
 *   again to win it back. Its abilities are used "at any time": ninety
 *   points of its skill (1115709) and being on its path (1115664) are all it
 *   takes, with the mana (16 to 26) and an instrument in the pack (the one
 *   last played, or one picked: "Try using the bard mastery again").
 * - Casting one plays the instrument: well, and a use of it worn, if the
 *   skill's roll comes off (from ninety to a hundred and fifteen points), or
 *   badly ("You play poorly, and there is no effect.", 500612); Musicianship
 *   is tried each time. Cast again while it is going, it halts (1115774).
 * - A song lasts while it is kept up: two seconds a tick, each taking its
 *   upkeep in mana (Inspire and Resilience four, Invigorate and Perseverance
 *   five, Tribulation ten, Despair twelve), a mana less for each of the
 *   bard's other two skills at a hundred or more, and one more for every
 *   five beyond the first it is on; Lower Mana Cost has its say. It ends
 *   when the mana is short (1115665), the bard leaves the game or dies, their
 *   skill falls below ninety or they leave the mastery, its foe dies or goes
 *   beyond twelve tiles (1115771), or a blow of more than forty-five
 *   (1115710); a spell cast does not end it (Publish 67). Before High Seas
 *   Spirit Speak ends Inspire (Publish 89 made it not).
 * - Provocation's and Peacemaking's songs are on the bard and their party
 *   (and their pets) within twelve tiles, each told as it reaches them; two
 *   bards' of one song do not add up (the stronger holds). A bard on either
 *   may keep both of their songs going at once; Discordance's are one at a
 *   time, the other halted.
 * - Their strength: a base of two, and one for every ten points of the
 *   bard's skill and of Musicianship above ninety (learnt points, not what
 *   is worn), and a collective bonus of one, and a tenth for every point
 *   above a hundred, for each of the bard's other two skills at a hundred
 *   or more.
 * - Inspire: hit chance and spell damage up twice the base (and the
 *   collective), weapon damage five times (and three times), and all their
 *   harm a base and one more in a hundred.
 * - Invigorate: hit points up two and a half times the base (beyond what is
 *   worn and its cap), strength, dexterity and intelligence the base, and
 *   every four seconds two of each healed, about twice the base.
 * - Resilience: hit point, stamina and mana regeneration twice the base; a
 *   chance in four that a poison does not take hold (Publish 67); and
 *   wounds of Mortal Strike, bleeding and the curse of all three stats five
 *   in a hundred shorter for each of the base (and a third of ten for each
 *   of the collective).
 * - Perseverance: defence chance three times the base, harm taken that much
 *   less in a hundred, and casting focus half the base (and a third of the
 *   collective).
 * - Tribulation, on a foe within ten tiles: their hit chance and spell
 *   damage down two and three quarters the base (and a sixth more than the
 *   collective); harm done them has a chance (seven and a half times the
 *   base, and three times the collective) of a burst of more, at most once a
 *   second, of four times the base in a hundred of it (and three times the
 *   collective), half again from an instrument that slays their kind, and
 *   less by their Resisting Spells against the bard's Musicianship. Five
 *   rounds and three quarters of the base, and half the collective.
 * - Despair, on a foe: their strength down twice the base (and the
 *   collective), and each tick four and a half times the base (and twice the
 *   collective) in physical harm, half again on a creature, three times from
 *   an instrument that slays its kind, less by their Resisting Spells against
 *   the bard's Musicianship. As many rounds as Tribulation.
 * - A bard on a mastery is five in a hundred likelier to succeed at each of
 *   the three skills, ten at its own, and waits a second less after each, two
 *   after its own (barding.ts). A Virtuoso's piece (Clean Up Britannia's set,
 *   from High Seas), used while worn with its set whole, doubles that
 *   likelihood for a minute, and may be used again fifteen minutes on
 *   ("Mastery Bonus Cooldown: 15 min.", 1151571).
 *
 * The songs' icons are 0x41F to 0x424, on those they are on, with their
 * numbers. Each song is told as `mastery.song` (began or ended) and a
 * mastery won or lost as `mastery.chosen`. Staff set one from a character's
 * page (POST /api/characters/mastery). Offered as "masteries".
 *
 * A bard on a mastery may show its title ("the Exhilarator", "the
 * Galvanizer", "the Desponder") as their overhead name, from the titles menu
 * (game/social/titles.ts).
 *
 * From Time of Legends (Publish 90, 8 October 2015) there are sixteen more
 * masteries (_masteries.ts), whose abilities are mastery-abilities.ts's:
 *
 * - Each is learnt in three volumes, one from each primer ("Primer on
 *   ~1_Skill~", "Volume ~1_Level~"): read from the pack, a volume not yet
 *   learnt is ("You have increased your proficiency in ~1_SkillMastery~!",
 *   1155885), one learnt already is not (1155884); the volumes need no
 *   order ("no cumulative requirement"), so the level is the highest read.
 *   A primer is never of a bard's mastery; at random it is volume I one time
 *   in two, II three in ten and III one in five. Primers come from every
 *   champion (six, dealt as the scrolls of power are, game/features/champion-spawns/index.ts),
 *   from Osiredon and from Charybdis (one to each who had the right to loot,
 *   a time in ten: game/creatures/sea-bosses.ts), and Hawkwind's quest gives the first
 *   volume of a mastery chosen (game/features/time-for-legends/index.ts).
 * - Every mastery learnt is kept. The one someone is on is chosen from the
 *   Book of Masteries' Switch Mastery (1151948), in their pack: a window of
 *   those they have learnt with their levels (1156052), the one they are on
 *   in red; choosing another, with ninety points of its skill learnt
 *   ("Your active skill mastery is now set to ~1_MasterySkill~!", 1155886;
 *   1156236 if not), is not to be done again for ten minutes (the menu entry
 *   greyed meanwhile); choosing their own takes them off it, at no wait
 *   (Publish 96). A bard's mastery won by its quest is among them. Leaving
 *   a mastery ends whatever of it they have going; so does their skill
 *   falling below ninety, which leaves them on none.
 * - The Book of Masteries holds every school's abilities, the passives among
 *   them; a book made before is given the rest as it is opened. Its tooltip
 *   names the mastery its holder is on, and for Spellweaving the strength of
 *   the focus it lends ("strength bonus ~1_val~", 1060485).
 * - The passives, while one is on a mastery of theirs, each with its icon:
 *   Enchanted Summoning (the four casters'): what is summoned has (the
 *   skill and forty a level) over sixteen per cent more hit points, and as
 *   much Stamina Regeneration, and is as many hundredths harder to dispel;
 *   Anticipate Hit (Bushido's): by Bushido times 0.67 per cent, a blow that
 *   would end Confidence's mending lessens it by three quarters instead, and
 *   a Confident parry mends a tenth of that more; Intuition (Bushido's,
 *   Chivalry's and Ninjitsu's): five more mana a level; Warrior's Gifts (the
 *   five weapons', Publish 96): five Hit Chance Increase, from the second
 *   level five Defense Chance Increase, from the third five strength and
 *   five Damage Increase; Potency (Poisoning's): (Poisoning, Anatomy and
 *   twenty a level) over 4.375 per cent that Infectious Strike or Injected
 *   Strike spends no charge; Knockout (Wrestling's): bare hands harder by
 *   25, 50 or 100 per cent (10, 25 or 50 at a player); Boarding (Animal
 *   Taming's): a stall more in the stables a level. And the Spellweaving
 *   mastery: a point of arcane focus more a level (to six), and Arcane
 *   Circle woven alone, each master counting their level.
 * - A mastery's title is offered in the titles menu (game/social/titles.ts), after its
 *   skill.
 * - From Endless Journey (Publish 100): a mastery's passives hold only for
 *   one with its ninety points learnt ("Mastery passives will be removed on
 *   login if a player does not have the correct skill"), so a skill
 *   soulstoned away takes them with it; and a soulstone is not used on an
 *   active mastery (game/features/veteran-rewards/reward-items.ts).
 * - From High Seas' Publish 71 (21 July 2011) the bard has an icon of the
 *   Tribulation or Despair they sing on a foe, as the foe has (0x433, 0x42C):
 *   Despair's with the foe's, Tribulation's with the foe's name, the harm of
 *   a burst and its chance.
 *
 * Staff put a character on a mastery, or give one at a level, from the panel
 * (POST /api/characters/mastery); `mastery.chosen` tells of it, and
 * `mastery.primer` of a primer read.
 *
 * Left out: Despair's choice of its harm from the book (High Seas' Publish 73
 * gives no list of the kinds); the Ethereal Burst icon, whose words no source gives; and a
 * peerless boss's primer, which emulators give and no publish names.
 */

const PARTY_RANGE = 12;
/** The icon on a bard of a song they sing on a foe, from High Seas' Publish 71. */
const CASTER_ICONS: Partial<Record<BuffKind, BuffKind>> = {
  tribulation: 'tribulation caster',
  despair: 'despair caster',
};
const TICK = 2;
/** More harm than this at once ends a bard's songs. */
const DISRUPT = 45;
const BARD_SKILLS = ['Provocation', 'Peacemaking', 'Discordance'] as const;
type BardSkill = (typeof BARD_SKILLS)[number];
const isBardSkill = (skill: string): skill is BardSkill =>
  (BARD_SKILLS as readonly string[]).includes(skill);

/** What is kept with a character: the mastery they are on and how far each is learnt. */
interface Kept {
  current?: string;
  learned?: Record<string, number>;
}

/** One ability's numbers for a bard of a base and collective bonus. */
type Numbers = Record<string, number>;

interface Ability {
  name: string;
  /** Its icon, and the name of what it lays on someone. */
  icon: BuffKind;
  skill: BardSkill;
  upkeep: number;
  /** On the bard's party, or on a foe. */
  party: boolean;
  /** Said to each it reaches. */
  told?: number;
  numbers(base: number, collective: number): Numbers;
  /** What it lays on whom it is on, as properties are. */
  laid(n: Numbers): Record<string, number>;
  /** What fills its icon's blanks. */
  args(n: Numbers): (string | number)[];
  /** Which of its numbers says which of two is the stronger. */
  strength: string;
}

const f = Math.floor;
const ABILITIES: ReadonlyMap<number, Ability> = new Map<number, Ability>([
  [
    INSPIRE,
    {
      name: 'Inspire',
      icon: 'inspire',
      skill: 'Provocation',
      upkeep: 4,
      party: true,
      told: 1115736, // You feel inspired by the bard's spellsong.
      numbers: (b, c) => ({ chance: f(b * 2 + c), damage: f(b * 5 + c * 3), more: f(b + 1 + c) }),
      laid: (n) => ({
        hitChance: n['chance']!,
        spellDamage: n['chance']!,
        damageIncrease: n['damage']!,
      }),
      args: (n) => [n['chance']!, n['chance']!, n['damage']!, n['more']!],
      strength: 'damage',
    },
  ],
  [
    INVIGORATE,
    {
      name: 'Invigorate',
      icon: 'invigorate',
      skill: 'Provocation',
      upkeep: 5,
      party: true,
      told: 1115737, // You feel invigorated by the bard's spellsong.
      numbers: (b, c) => ({ stats: f(b + c), hits: f(2.5 * b + c), heal: f(b * 2 + c) }),
      laid: (n) => ({
        strBonus: n['stats']!,
        dexBonus: n['stats']!,
        intBonus: n['stats']!,
        masteryHits: n['hits']!,
      }),
      args: (n) => [n['hits']!, n['stats']!, n['stats']!, n['stats']!],
      strength: 'hits',
    },
  ],
  [
    RESILIENCE,
    {
      name: 'Resilience',
      icon: 'resilience',
      skill: 'Peacemaking',
      upkeep: 4,
      party: true,
      told: 1115738, // The bard's spellsong fills you with a feeling of resilience.
      numbers: (b, c) => ({ regen: f(b * 2 + c), shorter: Math.min(90, f(b * 5 + (c * 10) / 3)) }),
      laid: (n) => ({ regenHits: n['regen']!, regenStam: n['regen']!, regenMana: n['regen']! }),
      args: (n) => [n['regen']!, n['regen']!, n['regen']!],
      strength: 'regen',
    },
  ],
  [
    PERSEVERANCE,
    {
      name: 'Perseverance',
      icon: 'perseverance',
      skill: 'Peacemaking',
      upkeep: 5,
      party: true,
      told: 1115739, // The bard's spellsong fills you with a feeling of invincibility.
      numbers: (b, c) => ({ defence: f(b * 3 + c), absorb: f(b * 3 + c), focus: f(b / 2 + c / 3) }),
      laid: (n) => ({ defendChance: n['defence']!, castingFocus: n['focus']! }),
      args: (n) => [n['defence']!, `-${n['absorb']!}`, n['focus']!],
      strength: 'defence',
    },
  ],
  [
    TRIBULATION,
    {
      name: 'Tribulation',
      icon: 'tribulation',
      skill: 'Discordance',
      upkeep: 10,
      party: false,
      numbers: (b, c) => ({
        lower: f(b * 2.75 + c * 1.667),
        chance: f(b * 7.5 + c * 3),
        factor: f(b * 4 + c * 3),
        rounds: 5 + f(b * 0.75 + c / 2),
      }),
      laid: (n) => ({ hitChance: -n['lower']!, spellDamage: -n['lower']! }),
      args: (n) => [n['lower']!, n['lower']!, n['chance']!],
      strength: 'lower',
    },
  ],
  [
    DESPAIR,
    {
      name: 'Despair',
      icon: 'despair',
      skill: 'Discordance',
      upkeep: 12,
      party: false,
      numbers: (b, c) => ({
        strength: f(b * 2 + c),
        harm: f(b * 4.5 + c * 2),
        rounds: 5 + f(b * 0.75 + c / 2),
      }),
      laid: (n) => ({ strBonus: -n['strength']! }),
      args: (n) => [n['strength']!, n['harm']!],
      strength: 'strength',
    },
  ],
]);

/** A song going: whose, which, on whom, with its numbers. */
interface Song {
  readonly id: number;
  readonly spell: number;
  readonly ability: Ability;
  readonly caster: number;
  readonly target?: number;
  readonly numbers: Numbers;
  /** Those it is on now, for a party's. */
  affected: Set<number>;
  rounds: number | undefined;
  ticks: number;
  stop?: () => void;
  /** When its foe may next burst, for Tribulation. */
  burstAt: number;
}

interface Parties {
  membersOf(who: Being): Being[];
}
interface Pets {
  petsOf(master: Being): Being[];
}
interface Combat {
  damage(target: Being, amount: number, from?: Being, kinds?: Record<string, number>): void;
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
}
interface ItemProperties {
  refresh(who: Being): void;
}
interface ItemSets {
  wornBy(who: Being): { key: string; whole: boolean; worn: { serial: number }[] }[];
}
interface MagicRules {
  manaCost(caster: Being, mana: number, scalar?: number): number;
}

/** What Switch Mastery shows: each mastery learnt (its skill, the client's words for it, its level), and the one in force. */
export interface SwitchView {
  learnt: readonly { skill: string; cliloc: number; level: number }[];
  on?: string;
}

/** How many masteries the Switch Mastery window has room for, 24 apart below its title; past that, how many to a page, above the arrows that turn them. */
const SWITCH_ROOM = 20;
const SWITCH_PAGE = 19;

/**
 * The Switch Mastery window, as the game sends it: a button for each mastery
 * learnt, its level beside it, the one in force in red. As many as it has
 * room for are on it as the game has them; more (which the game's own window
 * would draw past its foot) are on pages the client turns, nineteen to a
 * page, with the arrows at the foot.
 */
export function switchSheet(view: SwitchView): Sheet<string> {
  const sheet = new Sheet<string>({ width: 404, height: 550, frame: 9380, at: [75, 25] });
  sheet.cliloc(0, 40, 404, 16, 1151948, { args: '' }); // Switch Mastery
  const paged = view.learnt.length > SWITCH_ROOM;
  const per = paged ? SWITCH_PAGE : SWITCH_ROOM;
  const pages = Math.max(1, Math.ceil(view.learnt.length / per));
  view.learnt.forEach((one, i) => {
    const [page, row] = [Math.floor(i / per), i % per];
    if (paged && row === 0) {
      sheet.page(page + 1);
      if (page > 0) sheet.turn(310, 515, page, [0x15e3, 0x15e7]);
      if (page < pages - 1) sheet.turn(340, 515, page + 2, [0x15e1, 0x15e5]);
      sheet.cliloc(100, 513, 200, 16, 1153561, { args: `${page + 1}	${pages}` }); // Page ~1_CUR~ of ~2_MAX~
    }
    const y = 58 + row * 24;
    sheet
      .button(30, y, one.skill, [4005, 4007])
      .cliloc(72, y, 200, 16, one.cliloc, one.skill === view.on ? 0x4800 : 0x000f)
      .cliloc(265, y, 100, 16, 1156052, { args: String(one.level) }); // Level: ~1_VAL~
  });
  return sheet;
}

const sampleLearnt = (count: number): SwitchView['learnt'] =>
  MASTERIES.slice(0, count).map((one, i) => ({
    skill: one.skill,
    cliloc: one.cliloc,
    level: (i % 3) + 1,
  }));

previews(
  'switch mastery',
  {
    'three learnt, the second in force': () =>
      switchSheet({ learnt: sampleLearnt(3), on: MASTERIES[1]!.skill }),
    'twenty learnt, as many as it has room for': () => switchSheet({ learnt: sampleLearnt(20) }),
    // More than it has room for (the era's nineteen, and more a shard may add): over pages.
    'twenty-five learnt, over two pages': () =>
      switchSheet({
        learnt: Array.from({ length: 25 }, (_, i) => {
          const one = MASTERIES[i % MASTERIES.length]!;
          return { skill: `${one.skill} ${i + 1}`, cliloc: one.cliloc, level: (i % 3) + 1 };
        }),
        on: `${MASTERIES[0]!.skill} 21`,
      }),
  },
  {
    description:
      "The Book of Masteries' Switch Mastery, from Time of Legends: the mastery to be on, of those learnt.",
    file: import.meta.url,
  },
);

export default system(
  'masteries',
  ({
    engine,
    shard,
    provide,
    use,
    after,
    every,
    adjust,
    onHurt,
    onDeath,
    onLogin,
    onLogout,
    forbid,
  }) => {
    const arts = (): MasteryArts | undefined => use<MasteryArts>('mastery-abilities');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const barding = (): Barding | undefined => use<Barding>('barding');
    const combat = (): Combat | undefined => use<Combat>('combat');
    const inEra = (since: Parameters<typeof engine.era.atLeast>[0]): boolean =>
      engine.era.atLeast(since);
    const now = (): number => engine.now();

    // ---- who is on which ----------------------------------------------------------

    const keptOf = (who: Being | Readonly<Record<string, unknown>>): Kept => {
      const saved = 'saved' in who && 'serial' in who ? (who as Being).saved : who;
      const kept = (saved as Record<string, unknown>)['masteries'];
      return kept && typeof kept === 'object' ? (kept as Kept) : {};
    };
    const current = (who: Being | Readonly<Record<string, unknown>>): string | undefined => {
      const skill = keptOf(who).current;
      const mastery = skill ? masteryOf(skill) : undefined;
      return mastery && inEra(mastery.since) ? mastery.skill : undefined;
    };
    const level = (who: Being | Readonly<Record<string, unknown>>, skill: string): number => {
      const mastery = masteryOf(skill);
      if (!mastery || !inEra(mastery.since)) return 0;
      return Number(keptOf(who).learned?.[mastery.skill] ?? 0);
    };

    function learn(who: Being, skill: string, upTo = 3, by?: string, keep = false): boolean {
      const mastery = masteryOf(skill);
      if (!mastery || !inEra(mastery.since) || !who.isPlayer) return false;
      const kept = keptOf(who);
      // Before Time of Legends a bard has one mastery: mastering another forgets it.
      const learned = inEra('tol') ? { ...kept.learned } : {};
      learned[mastery.skill] = Math.max(
        learned[mastery.skill] ?? 0,
        Math.min(3, Math.max(1, upTo)),
      );
      // A primer read keeps the mastery they are on; a quest, or staff, puts them on this one.
      const current = keep && inEra('tol') ? kept.current : mastery.skill;
      const changed =
        kept.current !== current || kept.learned?.[mastery.skill] !== learned[mastery.skill];
      const before = kept.current;
      if (before && before !== current) leaving(who, before);
      who.save('masteries', { ...(current ? { current } : {}), learned });
      if (changed) {
        passivesChanged(who);
        engine.announce('mastery.chosen', {
          ...engine.describe(who),
          mastery: current ?? null,
          learnt: mastery.skill,
          level: learned[mastery.skill],
          by: by ?? null,
        });
      }
      return changed;
    }

    function forget(who: Being, by?: string): boolean {
      if (!keptOf(who).current) return false;
      leaving(who, keptOf(who).current!);
      // From Time of Legends what is learnt is kept: only the mastery they are on is taken.
      const learned = inEra('tol') ? keptOf(who).learned : undefined;
      who.save('masteries', learned && Object.keys(learned).length > 0 ? { learned } : undefined);
      passivesChanged(who);
      engine.announce('mastery.chosen', { ...engine.describe(who), mastery: null, by: by ?? null });
      return true;
    }

    /** Someone leaves a mastery: what they have going of it ends (songs and abilities alike). */
    function leaving(who: Being, _skill: string): void {
      endAllOf(who);
      arts()?.endAll(who);
    }

    // ---- switching, from Time of Legends ----------------------------------------------

    /**
     * A wait kept for a player: by the game's clock while this run knows of it, and with the
     * character by the world's clock, so that it holds over a restart, a reading of the scripts and
     * a visit away.
     */
    function keptWait(key: string): {
      set(who: Being, seconds: number): void;
      left(who: Being): number;
      forget(serial: number): void;
    } {
      const until = new Map<number, number>();
      return {
        set(who, seconds) {
          until.set(who.serial, now() + seconds);
          if (who.isPlayer) who.save(key, engine.wallClock() + seconds);
        },
        left(who) {
          const mine = until.get(who.serial);
          if (mine !== undefined) return Math.max(0, mine - now());
          const kept = who.isPlayer ? Number(who.saved[key] ?? 0) : 0;
          return Number.isFinite(kept) ? Math.max(0, kept - engine.wallClock()) : 0;
        },
        forget: (serial) => void until.delete(serial),
      };
    }

    /** Until when each player may not switch their mastery again. */
    const switched = keptWait('mastery switched');
    const switchWait = (who: Being): number => Math.ceil(switched.left(who));

    function choose(who: Being, skill: string | undefined, by?: string): string | undefined {
      if (!inEra('tol')) return 'Masteries are switched from Time of Legends on.';
      const kept = keptOf(who);
      const on = current(who);
      // Their own, chosen again: they are on none, at no wait (Publish 96).
      if (skill === undefined || masteryOf(skill)?.skill === on) {
        if (!on) return undefined;
        forget(who, by);
        return undefined;
      }
      const mastery = masteryOf(skill);
      if (!mastery || !inEra(mastery.since))
        return `There is no mastery of "${skill}" in this era.`;
      if (level(who, mastery.skill) <= 0)
        return `${who.name} has not learnt the ${mastery.skill} mastery.`;
      if (!by && switchWait(who) > 0 && who.staffRank === 0)
        return `You must wait ${Math.ceil(switchWait(who) / 60)} minutes before you can switch masteries again.`;
      if (who.baseSkill(mastery.skill) < MASTERY_SKILL) {
        who.tellCliloc(1156236, undefined, { args: `${MASTERY_SKILL}\t${mastery.skill}` }); // You need at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that mastery.
        return ' ';
      }
      if (kept.current) leaving(who, kept.current);
      who.save('masteries', { current: mastery.skill, learned: { ...kept.learned } });
      who.tellCliloc(1155886, undefined, { args: mastery.skill }); // Your active skill mastery is now set to ~1_MasterySkill~!
      if (!by) switched.set(who, SWITCH_WAIT);
      passivesChanged(who);
      engine.announce('mastery.chosen', {
        ...engine.describe(who),
        mastery: mastery.skill,
        level: level(who, mastery.skill),
        by: by ?? null,
      });
      return undefined;
    }

    /** The Switch Mastery window: those learnt, each with its level, the one they are on in red. */
    function switchWindow(who: Being): void {
      const on = current(who);
      const learnt = MASTERIES.filter((one) => inEra(one.since) && level(who, one.skill) > 0);
      const view: SwitchView = {
        learnt: learnt.map((one) => ({
          skill: one.skill,
          cliloc: one.cliloc,
          level: level(who, one.skill),
        })),
        ...(on !== undefined ? { on } : {}),
      };
      switchSheet(view).showThen(who, (answer) => {
        const picked = learnt.find((one) => one.skill === answer?.pressed);
        if (!picked || booksOf(who).length === 0) return;
        const why = choose(who, picked.skill);
        if (why?.trim()) who.tell(why);
      });
    }
    /**
     * A Book of Masteries' tooltip says its holder's mastery and the focus it lends, so the book
     * notes whose it last said: as that changes, those who see it are told its tooltip is new.
     */
    function markBooks(who: Being): void {
      const on = current(who);
      const says = on ? `${on} ${level(who, on)}` : undefined;
      for (const book of booksOf(who)) if (book.data['says'] !== says) book.set('says', says);
    }
    /** The Books of Masteries someone has on them: worn, in their pack, or in a bag in it. */
    function booksOf(who: Being): Thing[] {
      const books = who
        .worn()
        .flatMap(({ thing }) => (thing.graphic === BOOK_OF_MASTERIES ? thing : []));
      const bags = who.pack ? [who.pack] : [];
      for (const bag of bags)
        for (const thing of bag.contents())
          if (thing.graphic === BOOK_OF_MASTERIES) books.push(thing);
          else if (thing.isContainer) bags.push(thing);
      return books;
    }

    // ---- primers, from Time of Legends ---------------------------------------------

    function givePrimer(to: Being, skill?: string, volume?: number): Thing | undefined {
      return makePrimer(
        () => to.give('mastery primer') ?? to.bankBox.add('mastery primer', 1),
        skill,
        volume,
      );
    }

    /** A primer of a random skill and volume made in a container: a peerless boss's body when nobody earned its primer. */
    function primerInto(container: Thing): Thing | undefined {
      return makePrimer(() => container.add('mastery primer', 1));
    }

    /** A primer made where `make` puts it: of the skill and volume given, else of a random skill and volume (one in five the third, three in ten the second). */
    function makePrimer(
      make: () => Thing | undefined,
      skill?: string,
      volume?: number,
    ): Thing | undefined {
      if (!inEra('tol')) return undefined;
      const mastery = skill
        ? PRIMER_MASTERIES.find((one) => one.skill.toLowerCase() === skill.toLowerCase())
        : PRIMER_MASTERIES[Math.floor(Math.random() * PRIMER_MASTERIES.length)];
      if (!mastery) return undefined;
      let level = volume;
      if (level === undefined) {
        const roll = Math.random();
        level = roll <= 0.2 ? 3 : roll <= 0.5 ? 2 : 1;
      }
      level = Math.min(3, Math.max(1, Math.trunc(level)));
      const primer = make();
      if (!primer) return undefined;
      primer.set('mastery', mastery.skill);
      primer.set('volume', level);
      primer.set('cursed', true);
      primer.rename(`Primer on ${mastery.skill}`); // Primer on ~1_Skill~ (1155882)
      return primer;
    }

    function readPrimer(who: Being, primer: Thing): boolean {
      const mastery = masteryOf(String(primer.data['mastery'] ?? ''));
      const volume = Number(primer.data['volume'] ?? 1);
      if (!mastery || mastery.bard || !inEra(mastery.since)) return false;
      if (!primer.holder?.is(who)) return false;
      if (level(who, mastery.skill) >= volume) {
        who.tellCliloc(1155884, undefined, { args: `#${mastery.cliloc}` }); // You are already proficient in this level of ~1_MasterySkill~
        return false;
      }
      learn(who, mastery.skill, volume, undefined, true);
      who.tellCliloc(1155885, undefined, { args: `#${mastery.cliloc}` }); // You have increased your proficiency in ~1_SkillMastery~!
      engine.glow(who, 0x375a, 35, 90, 0x243);
      primer.consume(1);
      engine.announce('mastery.primer', {
        ...engine.describe(who),
        mastery: mastery.skill,
        volume,
      });
      return true;
    }

    // ---- the passives -------------------------------------------------------------

    /** A passive's strength for someone: 0 unless they are on a mastery it is of. */
    function passive(who: Being, spell: number, pvp = false): number {
      if (!inEra('tol') || !who.isPlayer) return 0;
      const on = current(who);
      const mastery = on ? masteryOf(on) : undefined;
      if (!mastery?.passives?.includes(spell)) return 0;
      const lv = level(who, mastery.skill);
      if (lv <= 0) return 0;
      // From Endless Journey (Publish 100): "Mastery passives will be removed on login if a player does not have the
      // correct skill", the ninety points a mastery is switched to with: one who soulstoned the skill away has none.
      if (inEra('ej') && who.baseSkill(mastery.skill) < MASTERY_SKILL) return 0;
      switch (spell) {
        case ENCHANTED_SUMMONING:
          return Math.trunc((who.skill(mastery.skill) + lv * 40) / 16);
        case ANTICIPATE_HIT:
          return Math.trunc(who.skill('Bushido') * 0.67);
        case INTUITION:
          return Math.trunc((lv * 40) / 8);
        case WARRIORS_GIFTS:
          return lv;
        case POTENCY:
          return Math.trunc((who.skill('Poisoning') + who.skill('Anatomy') + lv * 20) / 4.375);
        case KNOCKOUT:
          return pvp ? [0, 10, 25, 50][lv]! : [0, 25, 50, 100][lv]!;
        case BOARDING:
          return lv;
        default:
          return 0;
      }
    }

    /** What the passives of someone's mastery lay on them, and their icons: put on again as it changes, and as they come in. */
    function passivesChanged(who: Being): void {
      if (!who.isPlayer || who.gone) return;
      markBooks(who);
      const had = who.data['laid mastery passives'];
      const laid: Record<string, number> = {};
      const gifts = passive(who, WARRIORS_GIFTS);
      if (gifts > 0) {
        laid['hitChance'] = 5;
        if (gifts >= 2) laid['defendChance'] = 5;
        if (gifts >= 3) {
          laid['strBonus'] = 5;
          laid['damageIncrease'] = 5;
        }
      }
      const intuition = passive(who, INTUITION);
      if (intuition > 0) laid['manaBonus'] = intuition;
      if (Object.keys(laid).length > 0) who.data['laid mastery passives'] = laid;
      else delete who.data['laid mastery passives'];
      if (JSON.stringify(had ?? {}) !== JSON.stringify(laid)) {
        use<ItemProperties>('item-properties')?.refresh(who);
        if (who.mana > who.manaMax) who.setMana(who.manaMax);
      }
      const shown = icons();
      if (!shown) return;
      shown.hide(
        who,
        'enchanted summoning',
        'anticipate hit',
        'intuition',
        'warriors gifts',
        'potency',
        'knockout',
        'boarding',
      );
      const summoning = passive(who, ENCHANTED_SUMMONING);
      if (summoning > 0) shown.show(who, 'enchanted summoning', { args: [summoning, summoning] });
      if (intuition > 0) shown.show(who, 'intuition', { args: [intuition] });
      if (gifts > 0)
        shown.show(who, 'warriors gifts', {
          args: [5, gifts >= 2 ? 5 : 0, gifts >= 3 ? 5 : 0, gifts >= 3 ? 5 : 0],
        });
      const potency = passive(who, POTENCY);
      if (potency > 0) shown.show(who, 'potency', { args: [potency] });
      if (passive(who, KNOCKOUT) > 0)
        shown.show(who, 'knockout', {
          args: [passive(who, KNOCKOUT), passive(who, KNOCKOUT, true)],
        });
      const boarding = passive(who, BOARDING);
      if (boarding > 0) shown.show(who, 'boarding', { args: [boarding] });
    }

    onLogin((who) => {
      if (inEra('tol')) passivesChanged(who);
    });
    // From Time of Legends a mastery is left as its skill falls below ninety.
    every(10, () => {
      if (!inEra('tol')) return;
      for (const who of shard.players()) {
        const on = current(who);
        if (on && who.baseSkill(on) < MASTERY_SKILL) forget(who);
      }
    });

    // ---- a bard's numbers ---------------------------------------------------------

    /** The base: two, and one for every ten points above ninety of the skill and of Musicianship, as learnt. */
    const baseOf = (caster: Being, skill: string): number =>
      Math.max(
        0,
        Math.floor(
          2 + (caster.baseSkill(skill) - 90) / 10 + (caster.baseSkill('Musicianship') - 90) / 10,
        ),
      );
    /** The collective bonus: one, and a tenth a point above a hundred, for each other bard skill at a hundred or more. */
    const collectiveOf = (caster: Being, skill: string): number =>
      BARD_SKILLS.filter((other) => other !== skill).reduce((sum, other) => {
        const points = caster.baseSkill(other);
        return points >= 100 ? sum + 1 + (points - 100) / 10 : sum;
      }, 0);
    /** The other bard skills at a hundred or more, each a mana off the upkeep. */
    const masterlyOthers = (caster: Being, skill: string): number =>
      BARD_SKILLS.filter((other) => other !== skill && caster.baseSkill(other) >= 100).length;

    // ---- the songs going ----------------------------------------------------------

    const songs = new Map<number, Song>();
    let nextId = 1;
    const songsOf = (caster: Being): Song[] =>
      [...songs.values()].filter((song) => song.caster === caster.serial);
    const songOf = (caster: Being, spell: number): Song | undefined =>
      songsOf(caster).find((song) => song.spell === spell);

    /** What each party song lays is on whom, by the one that laid it: so that two of one song do not add up. */
    const applied = new Map<number, Map<number, number>>();

    function upkeepOf(song: Song, caster: Being): number {
      let mana = song.ability.upkeep - masterlyOthers(caster, song.ability.skill);
      // One more for every five beyond the first it is on.
      mana += Math.floor(Math.max(0, song.affected.size - 1) / 5);
      mana = Math.max(1, mana);
      return use<MagicRules>('magic-rules')?.manaCost(caster, mana) ?? mana;
    }

    /** Those a party song reaches: the bard, their party and the pets of each, alive and within twelve tiles. */
    function reached(caster: Being): Set<number> {
      const found = new Set<number>();
      const near = (who: Being): boolean =>
        !who.dead && !who.gone && who.map === caster.map && who.distanceTo(caster) <= PARTY_RANGE;
      const members = use<Parties>('parties')?.membersOf(caster) ?? [caster];
      for (const member of members.some((one) => one.is(caster)) ? members : [caster, ...members]) {
        if (!near(member)) continue;
        found.add(member.serial);
        for (const pet of use<Pets>('pets')?.petsOf(member) ?? [])
          if (near(pet)) found.add(pet.serial);
      }
      return found;
    }

    const laidKey = (ability: Ability): string => `laid ${ability.icon}`;
    /** Stats and hit points are put on again where a song changes them. */
    const refreshBody = (who: Being): void => use<ItemProperties>('item-properties')?.refresh(who);

    /** Works out again what every party song lays on whom, the stronger of two of one song holding. */
    function settleParty(): void {
      const want = new Map<number, Map<number, Song>>();
      for (const song of songs.values()) {
        if (!song.ability.party) continue;
        for (const serial of song.affected) {
          const mine = want.get(serial) ?? new Map<number, Song>();
          const held = mine.get(song.spell);
          if (
            !held ||
            (song.numbers[song.ability.strength] ?? 0) > (held.numbers[held.ability.strength] ?? 0)
          )
            mine.set(song.spell, song);
          want.set(serial, mine);
        }
      }
      for (const serial of new Set([...applied.keys(), ...want.keys()])) {
        const who = shard.being(serial);
        const had = applied.get(serial) ?? new Map<number, number>();
        const now = want.get(serial) ?? new Map<number, Song>();
        let body = false;
        for (const [spell, ability] of ABILITIES) {
          if (!ability.party) continue;
          const before = had.get(spell);
          const song = now.get(spell);
          if (before === song?.id) continue;
          if (ability.icon === 'invigorate') body = true;
          if (!who) continue;
          if (song) {
            who.data[laidKey(ability)] = ability.laid(song.numbers);
            icons()?.show(who, ability.icon, { args: ability.args(song.numbers) });
            if (before === undefined) {
              engine.glow(who, 0x373a, 10, 15, 0);
              if (ability.told) who.tellCliloc(ability.told);
            }
          } else {
            delete who.data[laidKey(ability)];
            icons()?.hide(who, ability.icon);
          }
        }
        if (now.size > 0)
          applied.set(serial, new Map([...now].map(([spell, song]) => [spell, song.id])));
        else applied.delete(serial);
        if (body && who) refreshBody(who);
      }
    }

    /** Ends a song: what it laid comes off, and the bard is told why, if there is a why. */
    function end(song: Song, why?: number): void {
      if (!songs.delete(song.id)) return;
      song.stop?.();
      const caster = shard.being(song.caster);
      if (why !== undefined) caster?.tellCliloc(why);
      if (song.ability.party) settleParty();
      else {
        const target = song.target !== undefined ? shard.being(song.target) : undefined;
        const casterIcon = CASTER_ICONS[song.ability.icon];
        if (caster && casterIcon) icons()?.hide(caster, casterIcon);
        if (target) {
          delete target.data[laidKey(song.ability)];
          icons()?.hide(target, song.ability.icon);
          if (song.ability.icon === 'despair') refreshBody(target);
        }
      }
      engine.announce('mastery.song', {
        ...(caster ? engine.describe(caster) : { serial: song.caster }),
        ability: song.ability.name,
        ended: true,
      });
    }
    function endAllOf(who: Being, why?: number): void {
      for (const song of songsOf(who)) end(song, why);
    }

    /** Whom a foe's song may be on: not oneself, not the dead, not one another bard's same song is on. */
    function targetProblem(caster: Being, spell: number, target: Being): string | undefined {
      if (target.is(caster)) return 'You cannot target yourself!';
      if (target.dead) {
        caster.tellCliloc(1115773); // Your target is dead.
        return ' ';
      }
      if (
        [...songs.values()].some((song) => song.spell === spell && song.target === target.serial)
      ) {
        caster.tellCliloc(1115772); // Your target is already under the effect of this spellsong.
        return ' ';
      }
      return undefined;
    }

    function begin(caster: Being, spell: number, target?: Being): void {
      if (!ABILITIES.has(spell))
        return arts()?.begin(caster, spell, target ? { being: target } : {});
      const ability = ABILITIES.get(spell);
      if (!ability || caster.dead || caster.gone) return;
      if (!ability.party && (!target || targetProblem(caster, spell, target))) return;
      // Discordance's are one at a time.
      if (ability.skill === 'Discordance')
        for (const song of songsOf(caster))
          if (song.ability.skill === 'Discordance') end(song, 1115774); // You halt your spellsong.
      const going = songOf(caster, spell);
      if (going) end(going);
      const base = baseOf(caster, ability.skill);
      const collective = collectiveOf(caster, ability.skill);
      const numbers = ability.numbers(base, collective);
      const song: Song = {
        id: nextId++,
        spell,
        ability,
        caster: caster.serial,
        ...(target ? { target: target.serial } : {}),
        numbers,
        affected: new Set(),
        rounds: numbers['rounds'],
        ticks: 0,
        burstAt: 0,
      };
      songs.set(song.id, song);
      caster.reveal();
      if (ability.party) {
        song.affected = reached(caster);
        settleParty();
      } else if (target) {
        engine.harmed(caster, target);
        engine.glow(target, 0x374a, 10, 15, 0);
        target.data[laidKey(ability)] = ability.laid(numbers);
        icons()?.show(target, ability.icon, { args: ability.args(numbers) });
        if (ability.icon === 'despair') refreshBody(target);
        // From High Seas' Publish 71 the bard has an icon of it too.
        const casterIcon = CASTER_ICONS[ability.icon];
        if (casterIcon && engine.era.atLeast('hs'))
          icons()?.show(caster, casterIcon, {
            args:
              casterIcon === 'despair caster'
                ? ability.args(numbers)
                : [target.name, numbers['factor'] ?? 0, numbers['chance'] ?? 0],
          });
      }
      engine.announce('mastery.song', {
        ...engine.describe(caster),
        ability: ability.name,
        ended: false,
        on: target ? engine.describe(target) : null,
      });
      schedule(song);
    }

    function schedule(song: Song): void {
      song.stop = after(TICK, () => tick(song));
    }

    /** Every two seconds: the song's conditions, its upkeep, and what it does each time. */
    function tick(song: Song): void {
      if (!songs.has(song.id)) return;
      const caster = shard.being(song.caster);
      if (!caster || caster.gone || caster.dead) return end(song);
      const { ability } = song;
      if (ability.party) {
        song.affected = reached(caster);
        settleParty();
      }
      caster.reveal();
      const target = song.target !== undefined ? shard.being(song.target) : undefined;
      if (!ability.party) {
        if (!target || target.gone || target.dead) return end(song);
        if (target.map !== caster.map || caster.distanceTo(target) > PARTY_RANGE)
          return end(song, 1115771); // Your target is no longer in range of your spellsong.
      }
      const upkeep = upkeepOf(song, caster);
      if (caster.mana < upkeep) return end(song, 1115665); // You do not have enough mana to continue infusing your song with magic.
      if (caster.isPlayer && caster.skill(ability.skill) < MASTERY_SKILL) return end(song);
      if (caster.isPlayer && current(caster) !== ability.skill) return end(song);
      song.ticks++;
      if (ability.icon === 'invigorate' && song.ticks % 2 === 0) invigorate(song);
      if (ability.icon === 'despair' && target) despair(song, caster, target);
      if (ability.icon === 'tribulation' && target) engine.glow(target, 0x376a, 1, 32, 0);
      caster.setMana(caster.mana - upkeep);
      if (song.rounds !== undefined && --song.rounds <= 0) return end(song);
      schedule(song);
    }

    /** Every four seconds those it is on who are hurt are healed, about twice its base. */
    function invigorate(song: Song): void {
      const heal = song.numbers['heal'] ?? 0;
      for (const serial of song.affected) {
        if (applied.get(serial)?.get(INVIGORATE) !== song.id) continue;
        const who = shard.being(serial);
        if (!who || who.dead || who.hits >= who.hitsMax) continue;
        who.heal(Math.max(1, heal - 2 + Math.floor(Math.random() * 5)), shard.being(song.caster));
        engine.glow(who, 0x376a, 9, 32, 0x1f2);
      }
    }

    /** Less of a song's harm gets through the foe's Resisting Spells, against the bard's Musicianship. */
    const resistedShare = (caster: Being, target: Being): number => {
      const music = caster.skill('Musicianship');
      if (music <= 0) return 1;
      return Math.min(1, Math.max(0, target.skill('Resisting Spells') / music));
    };
    /** Whether the instrument a bard plays slays a creature's kind. */
    const slayerFor = (caster: Being, target: Being): boolean => {
      const instrument = barding()?.instrumentOf(caster);
      if (!instrument || target.isPlayer) return false;
      const kind = (target.kind ?? '').replace(/ /g, '');
      return (
        ['slayer', 'slayer2'].some((key) => {
          const name = instrument.data[key];
          return typeof name === 'string' && slays(name, kind, (era) => engine.era.atLeast(era));
        }) ||
        // From Endless Journey, Forsaken Foes' Tincture of Silver on the Soulbound (game/features/forsaken-foes/index.ts).
        use<{ slays(thing: Thing | undefined, target: Being): boolean }>('forsaken-foes')?.slays(
          instrument,
          target,
        ) === true
      );
    };

    function despair(song: Song, caster: Being, target: Being): void {
      let harm = song.numbers['harm'] ?? 0;
      if (!target.isPlayer) harm += Math.floor(harm / 2);
      if (slayerFor(caster, target)) harm *= 3;
      harm -= Math.floor(harm * resistedShare(caster, target));
      engine.glow(target, 0x376a, 1, 32, 0);
      if (harm > 0) combat()?.harm(target, harm, { physical: 100 }, caster);
    }

    /** A Tribulation's foe, hurt: a chance of a burst of more, once a second at most. */
    let bursting = false;
    function tribulation(target: Being, amount: number): void {
      if (bursting) return;
      for (const song of songs.values()) {
        if (song.spell !== TRIBULATION || song.target !== target.serial) continue;
        if (now() < song.burstAt) continue;
        if ((song.numbers['chance'] ?? 0) / 100 <= Math.random()) continue;
        const caster = shard.being(song.caster);
        if (!caster || caster.dead) continue;
        song.burstAt = now() + 1;
        let harm = Math.floor((amount * (song.numbers['factor'] ?? 0)) / 100);
        if (slayerFor(caster, target)) harm = Math.floor(harm * 1.5);
        harm -= Math.floor(harm * resistedShare(caster, target));
        if (harm <= 0) continue;
        engine.glow(target, 0x374a, 10, 15, 0);
        bursting = true;
        try {
          combat()?.damage(target, harm, caster);
        } finally {
          bursting = false;
        }
      }
    }

    // ---- what the songs do beside their properties --------------------------------

    /** The song of an ability that is on someone, if one is. */
    const onThem = (who: Being, spell: number): Song | undefined => {
      const id = applied.get(who.serial)?.get(spell);
      return id === undefined ? undefined : songs.get(id);
    };

    adjust('harm', (target, from, damage) => {
      let harm = damage;
      // Inspire: all of its party's harm a little more.
      const inspired = from ? onThem(from, INSPIRE) : undefined;
      if (inspired) harm += Math.floor((harm * (inspired.numbers['more'] ?? 0)) / 100);
      // Perseverance: less harm taken.
      const persevering = onThem(target, PERSEVERANCE);
      if (persevering) harm -= Math.floor((harm * (persevering.numbers['absorb'] ?? 0)) / 100);
      return harm;
    });

    onHurt((who, _by, amount) => {
      // A blow of more than forty-five ends a bard's songs.
      if (amount > DISRUPT && songsOf(who).length > 0) endAllOf(who, 1115710); // Your spell song has been interrupted.
      if (amount > 0 && !who.dead) tribulation(who, amount);
    });
    onDeath((victim) => endAllOf(victim));
    onLogout(({ serial }) => {
      for (const song of [...songs.values()]) if (song.caster === serial) end(song);
      switched.forget(serial);
      virtuosoWait.forget(serial);
      virtuosoUntil.delete(serial);
    });
    // Before High Seas' Publish 89 Spirit Speak broke a bard's Inspire.
    forbid('skill', (by, skill) => {
      if (skill === 'Spirit Speak' && !inEra('hs')) {
        const song = songOf(by, INSPIRE);
        if (song) end(song, 1115710);
      }
      return undefined;
    });

    // ---- casting --------------------------------------------------------------------

    function castProblem(caster: Being, spell: number): string | undefined {
      const mastery = masteryOfAbility(spell);
      if (!mastery || !inEra(mastery.since) || (mastery.bard ? !ABILITIES.has(spell) : !arts()))
        return 'That ability is not available.';
      if (caster.isPlayer && caster.staffRank === 0) {
        if (caster.skill(mastery.skill) < MASTERY_SKILL) {
          caster.tellCliloc(1115709); // Your skills are not high enough to invoke this mastery ability.
          return ' ';
        }
        if (current(caster) !== mastery.skill || level(caster, mastery.skill) <= 0) {
          caster.tellCliloc(1115664); // You are not on the correct path for using this mastery ability.
          return ' ';
        }
      }
      // Time of Legends' have their own needs: a weapon, a shield, a wait (mastery-abilities.ts).
      if (!mastery.bard) return arts()?.castProblem(caster, spell);
      // A bard's is played on an instrument: the one last played, or one picked now.
      if (mastery.bard && caster.isPlayer) {
        const bard = barding();
        if (!bard) return 'You cannot play music now.';
        if (!bard.instrumentOf(caster)) {
          bard.pickInstrument(caster, () =>
            caster.tell('You choose a musical instrument. Try using the bard mastery again.'),
          );
          return ' ';
        }
      }
      return undefined;
    }

    /** The roll: Musicianship tried, then the skill from ninety to a hundred and fifteen; the instrument played well or badly. */
    function roll(caster: Being, spell: number): boolean {
      const mastery = masteryOfAbility(spell);
      if (!mastery) return false;
      if (mastery.bard)
        caster.checkSkill(
          'Musicianship',
          caster.skill('Musicianship') / Math.max(1, caster.skillCap('Musicianship')),
        );
      // White Tiger Form has its own chance as the form is taken; Injected Strike's runs to a hundred.
      if (spell === WHITE_TIGER_FORM) return true;
      const span = spell === INJECTED_STRIKE ? 10 : 25;
      const chance = (caster.skill(mastery.skill) - MASTERY_SKILL) / span;
      const ok = caster.checkSkill(mastery.skill, chance) || !caster.isPlayer;
      if (!mastery.bard) return ok;
      const bard = barding();
      const instrument = bard?.instrumentOf(caster);
      if (ok) {
        if (instrument) {
          bard?.playWell(instrument, caster);
          bard?.consumeUse(instrument, caster);
        }
      } else {
        caster.tellCliloc(500612); // You play poorly, and there is no effect.
        if (instrument) bard?.playBadly(instrument, caster);
      }
      return ok;
    }

    function halt(caster: Being, spell: number): boolean {
      if (!ABILITIES.has(spell)) return arts()?.halt(caster, spell) ?? false;
      const song = songOf(caster, spell);
      if (!song) return false;
      end(song, 1115774); // You halt your spellsong.
      return true;
    }

    // ---- the bard's skills and the Virtuoso's bonus ---------------------------------

    const VIRTUOSO_SECONDS = 60;
    const VIRTUOSO_WAIT = 15 * 60;
    /** Until when each player's Virtuoso bonus holds, and until when they wait to use it again. */
    const virtuosoUntil = new Map<number, number>();
    const virtuosoWait = keptWait('virtuoso wait');

    function bardBonus(who: Being, skill: string): { chance: number; seconds: number } {
      const on = who.isPlayer ? current(who) : undefined;
      if (!on || !isBardSkill(on) || !isBardSkill(skill)) return { chance: 0, seconds: 0 };
      const own = skill === on;
      const doubled = (virtuosoUntil.get(who.serial) ?? 0) > now() ? 2 : 1;
      return { chance: ((own ? 10 : 5) * doubled) / 100, seconds: own ? 2 : 1 };
    }

    function virtuoso(by: Being, piece: Thing): void {
      const sets = use<ItemSets>('item-sets')?.wornBy(by) ?? [];
      const set = sets.find((one) => one.key === 'virtuoso');
      if (!set?.worn.some((one) => one.serial === piece.serial)) return by.tellCliloc(1075758); // That must be equipped to use it.
      if (!set.whole) return by.tell('Your Virtuoso set must be whole for its bonus.');
      const on = current(by);
      if (!on || !isBardSkill(on)) return by.tellCliloc(1115664); // You are not on the correct path for using this mastery ability.
      const waiting = virtuosoWait.left(by);
      if (waiting > 0)
        return by.tell(`You must wait ${Math.ceil(waiting / 60)} minutes before using that again.`);
      virtuosoUntil.set(by.serial, now() + VIRTUOSO_SECONDS);
      virtuosoWait.set(by, VIRTUOSO_WAIT);
      engine.glow(by, 0x373a, 10, 15, 0x1f7);
      by.tell('Your bard mastery bonus is doubled for a minute.');
    }

    // ---- the quests -----------------------------------------------------------------

    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const QUEST_OF: Record<BardSkill, { key: string; left: number }> = {
      Discordance: { key: 'wielding the sonic blade', left: 1115749 }, // Creatures remaining to be discorded: ~1_val~.
      Peacemaking: { key: 'the beacon of harmony', left: 1115747 }, // Creatures remaining to be calmed: ~1_val~.
      Provocation: { key: 'indoctrination of a battle rouser', left: 1115748 }, // Conflicts remaining to be incited: ~1_val~.
    };
    const kindOf = (who: Being): string => (who.kind ?? '').toLowerCase().replace(/ /g, '');
    const HEALERS = new Set(['wanderinghealer', 'evilwanderinghealer']);
    const RABBITS = new Set(['rabbit', 'jackrabbit']);
    const questProvoke = (by: Being, creature: Being, upon: Being): boolean =>
      by.isPlayer &&
      quests()?.holds(by, QUEST_OF.Provocation.key) === true &&
      RABBITS.has(kindOf(creature)) &&
      !creature.master &&
      HEALERS.has(kindOf(upon));

    function played(by: Being, skill: BardSkill, target: Being, upon?: Being): void {
      if (!by.isPlayer) return;
      const ml = quests();
      const { key, left } = QUEST_OF[skill];
      if (!ml?.holds(by, key)) return;
      const counts =
        skill === 'Discordance'
          ? kindOf(target) === 'goat'
          : skill === 'Peacemaking'
            ? kindOf(target) === 'mongbat'
            : upon !== undefined && questProvoke(by, target, upon);
      if (!counts) return;
      const held = ml.held(by).find((one) => one.key === key)?.objectives[0];
      if (!held || held.completed) return;
      ml.progress(by, key, 0, held.progress + 1);
      const remaining = held.max - held.progress - 1;
      if (remaining > 0) by.tellCliloc(left, undefined, { args: String(remaining) });
    }

    // ---- read again ---------------------------------------------------------------

    // What songs laid was taken down with the scripts: take it off, and its icons: on players, and on creatures
    // (a foe's Tribulation or Despair, a pet's Inspire and the rest).
    for (const who of [...shard.players(), ...engine.creatures()]) {
      let body = false;
      for (const ability of ABILITIES.values()) {
        if (laidKey(ability) in who.data) {
          delete who.data[laidKey(ability)];
          if (ability.icon === 'invigorate' || ability.icon === 'despair') body = true;
        }
        if (who.buffs.length > 0) icons()?.hide(who, ability.icon);
      }
      if (body) refreshBody(who);
    }

    provide('masteries', {
      current,
      level,
      learn,
      forget,
      castProblem,
      roll,
      halt,
      targetProblem,
      begin,
      choose,
      switchWait,
      markBooks,
      readPrimer,
      givePrimer,
      primerInto,
      passive,
      tolerate: (who: Being, poison: number) => arts()?.tolerate(who, poison) ?? poison,
      /** The Book of Masteries' menu, from Time of Legends: Switch Mastery, while it is in the pack and the wait is over. */
      thingMenu(viewer: Being, thing: Thing) {
        if (!inEra('tol') || thing.graphic !== BOOK_OF_MASTERIES || !viewer.isPlayer) return [];
        const held = thing.holder?.is(viewer) === true;
        return [
          {
            cliloc: 1151948, // Switch Mastery
            range: 18,
            enabled: held && !viewer.dead && (switchWait(viewer) === 0 || viewer.staffRank > 0),
            run: () => {
              if (held && (switchWait(viewer) === 0 || viewer.staffRank > 0)) switchWindow(viewer);
            },
          },
        ];
      },
      /** The strength the Spellweaving mastery lends an arcanist's focus: its level, while they are on it. */
      focusBonus: (who: Being): number =>
        inEra('tol') && current(who) === 'Spellweaving' ? level(who, 'Spellweaving') : 0,
      resilience: (who: Being) => (onThem(who, RESILIENCE)?.numbers['shorter'] ?? 0) / 100,
      shrugsPoison: (who: Being) => onThem(who, RESILIENCE) !== undefined && Math.random() < 0.25,
      active: (who: Being): ActiveAbility[] =>
        songsOf(who).map((song) => ({
          spell: song.spell,
          name: song.ability.name,
          caster: song.caster,
          ...(song.target !== undefined ? { target: song.target } : {}),
          affected: [...song.affected],
          upkeep: upkeepOf(song, who),
          ...(song.rounds !== undefined ? { rounds: song.rounds } : {}),
        })),
      on: (who: Being) => {
        const found: { spell: number; name: string; caster: number }[] = [];
        for (const [spell, id] of applied.get(who.serial) ?? []) {
          const song = songs.get(id);
          if (song) found.push({ spell, name: song.ability.name, caster: song.caster });
        }
        for (const song of songs.values())
          if (song.target === who.serial)
            found.push({ spell: song.spell, name: song.ability.name, caster: song.caster });
        return found;
      },
      bardBonus,
      played,
      questProvoke,
      virtuoso,
      /** The bits a new Book of Masteries holds: the abilities of the world's era. */
      bookSpells: () =>
        MASTERIES.filter((one) => inEra(one.since)).flatMap((one) => [
          ...one.abilities,
          ...(one.passives ?? []),
        ]),
      describe(who: Being | undefined, saved: Readonly<Record<string, unknown>>) {
        const on = current(saved);
        const mastery = on ? masteryOf(on) : undefined;
        const until = who ? (virtuosoUntil.get(who.serial) ?? 0) - now() : 0;
        const wait = who ? virtuosoWait.left(who) : 0;
        return {
          current: on ?? null,
          title: mastery?.title ?? null,
          learned: Object.fromEntries(
            MASTERIES.filter((one) => inEra(one.since) && level(saved, one.skill) > 0).map(
              (one) => [one.skill, level(saved, one.skill)],
            ),
          ),
          songs: who
            ? songsOf(who).map((song) => ({
                ability: song.ability.name,
                target: song.target ?? null,
                affected: song.affected.size,
                upkeep: upkeepOf(song, who),
                rounds: song.rounds ?? null,
              }))
            : [],
          on: who
            ? [...(applied.get(who.serial) ?? [])].flatMap(([, id]) => {
                const song = songs.get(id);
                return song ? [{ ability: song.ability.name, caster: song.caster }] : [];
              })
            : [],
          virtuoso: {
            seconds: until > 0 ? Math.ceil(until) : 0,
            waitSeconds: wait > 0 ? Math.ceil(wait) : 0,
          },
          available: MASTERIES.filter((one) => inEra(one.since)).map((one) => one.skill),
          // From Time of Legends: the wait before switching again, the passives held with their strength, and the abilities going.
          switchWaitSeconds: who ? switchWait(who) : 0,
          passives:
            who && inEra('tol')
              ? [...PASSIVES]
                  .map(([spell, name]) => ({ passive: name, value: passive(who, spell) }))
                  .filter((one) => one.value > 0)
              : [],
          abilities: who ? (arts()?.describe(who) ?? null) : null,
        };
      },
    } satisfies Masteries & Record<string, unknown>);
  },
  {
    about:
      "Skill masteries, from Stygian Abyss on: the bard's three, won by their quests, and their songs: Inspire, Invigorate, Resilience, Perseverance, Tribulation and Despair, their upkeep, their party and their foes.",
    since: 'sa',
  },
);
