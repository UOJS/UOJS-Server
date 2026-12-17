import { system, type Being } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import type { MlQuests } from '../quests/_ml-quests.ts';
import { onTerMur } from './gargish-vendors.ts';

/**
 * The Gargoyle Queen's loyalty, from Stygian Abyss on: each player's
 * standing with the Queen of Ter Mur, in points, and the rank it gives them
 * (Publish 60's notes, the game's own account of it):
 *
 * - below 0, Enemy; 0 to 1,999, Friend; 2,000 to 9,999, Citizen; 10,000 and
 *   more, Noble. 0 is a Friend, so that a new human or elf is the Queen's
 *   friend, not her enemy.
 * - A gargoyle begins a Citizen, at 2,000 points (given as they first come
 *   into the game in a world of Stygian Abyss); anyone else at 0.
 * - At most 15,000 (no period source gives a most; one player's account of
 *   the Queen's forge speaks of 15,000). Staff may set
 *   anything from -15,000 to 15,000. Kept to a tenth of a point.
 *
 * Earned by killing Ter Mur's creatures (the Underworld, the Tomb of Kings
 * and the Abyss are all of Ter Mur), each kind for so many points (the
 * notes' table: fire ants 2 up to Navrey Night-Eyes and Niporailem 75): the
 * one who did it most harm gets them all, and every other player who earned
 * a share of its body a tenth (a pet's or a summons's harm is its
 * master's), the killer and the creature both on Ter Mur. And by doing seven
 * of Ter Mur's quests, by their keys (`QUEST_POINTS`): a quest's points are
 * given as its rewards are. Each gain is told (1115920, or 1113719 for a
 * quest's). No period source tells of points lost, and none are lost here.
 *
 * What it opens: a house may be placed (or a house of Ter Mur made a
 * customizable one) on Ter Mur only by a Noble (game/housing/houses.ts asks `buildProblem`;
 * 1113707), and the Queen's own soul forge in her palace is a Noble's alone
 * (`isNoble`, for Imbuing). A player's own menu has Loyalty Ratings
 * (1049594): a window of the Gargoyle Queen's rank and points, with their
 * fame and karma (Publish 65).
 *
 * Kept with the player (`queensLoyalty`). Told: `queens-loyalty.changed`
 * (points, rank, and why: a kill, a quest, staff, or the start a gargoyle
 * is given). Staff: `[loyalty` shows one's own; the panel and POST
 * /api/characters/loyalty set anyone's.
 */

/** The ranks, by the least points of each, highest first. */
export const RANKS = [
  { rank: 'Noble', least: 10_000, cliloc: 1095167 },
  { rank: 'Citizen', least: 2_000, cliloc: 1095165 },
  { rank: 'Friend', least: 0, cliloc: 1095166 },
  { rank: 'Enemy', least: -Infinity, cliloc: 1095164 },
] as const;
export type Rank = (typeof RANKS)[number]['rank'];
export const MOST = 15_000;
export const LEAST = -15_000;
/** What a gargoyle begins with: a Citizen. */
export const GARGOYLE_START = 2_000;
/** The Gargoyle Queen, by the client's words. */
const QUEEN = 1095163;
const LOYALTY_RATINGS = 1049594;
const WINDOW = windowKind(0x6e40, import.meta.url, 'Loyalty Ratings');

/** What each of Ter Mur's creatures is worth to the one who did it most harm, by its kind; every other with a share gets a tenth. */
export const KILL_POINTS: Readonly<Record<string, number>> = {
  fireant: 2,
  lavalizard: 2,
  lavasnake: 2,
  coralsnake: 3,
  korpre: 3,
  ortanord: 3,
  clanrc: 5, // a Clan Ribbon courtier
  daemon: 5,
  trapdoorspider: 5,
  gremlin: 5,
  wolfspider: 5,
  graygoblin: 8,
  greengoblin: 8,
  anlorzen: 10,
  anzuanord: 10,
  betballem: 10,
  lowlandboura: 10,
  kepetch: 10,
  graygoblinkeeper: 10,
  graygoblinmage: 10,
  greengoblinalchemist: 10,
  greengoblinscout: 10,
  rotworm: 10,
  skree: 15,
  slith: 15,
  bloodworm: 15,
  highplainsboura: 15,
  putridundeadgargoyle: 15,
  anlorlem: 20,
  ballem: 20,
  raptor: 20,
  relanord: 20,
  stoneslith: 20,
  lavaelemental: 20,
  ironbeetle: 20,
  kepetchambusher: 25,
  toxicslith: 30,
  anlorvaglem: 50,
  vitavirenowned: 50,
  wyvernrenowned: 50,
  navrey: 75,
  niporailem: 75,
};

/** The quests of Ter Mur that give loyalty as their rewards are given, by the keys their scripts give them. */
export const QUEST_POINTS: Readonly<Record<string, number>> = {
  'a broken vase': 5, // Axem's
  'putting the pieces together': 15, // Axem's
  'a little something': 25, // Ansikart's
  'the exchange': 35, // Aliabeth the Tinker's
  'ye olde gargish': 50, // Axem's
  'a worthy proposition': 50, // Aliabeth the Tinker's
  'unusual goods': 75, // Sliem the Fence's
};

/** The rank of so many points. */
export function rankOf(points: number): (typeof RANKS)[number] {
  return RANKS.find((one) => points >= one.least) ?? RANKS[RANKS.length - 1]!;
}

/** What a player's points are, from what is kept of them: a gargoyle given none yet has a Citizen's. */
export function pointsOf(saved: Readonly<Record<string, unknown>>, race?: string): number {
  const kept = saved['queensLoyalty'];
  if (typeof kept === 'number' && Number.isFinite(kept)) return kept;
  return race === 'gargoyle' ? GARGOYLE_START : 0;
}

/** What the Loyalty Ratings show: the points and the rank's words, fame and karma where they are kept, and whether City Loyalty may be opened from it. */
export interface LoyaltyView {
  points: number;
  rank: number;
  fame?: number;
  karma?: number;
  cities: boolean;
}

/**
 * The Loyalty Ratings, as the game sends them: the Gargoyle Queen's rank and
 * points, fame and karma, and from High Seas a gem to City Loyalty
 * (game/features/city-loyalty/index.ts).
 */
export function loyaltySheet(view: LoyaltyView): Sheet<'city loyalty'> {
  const sheet = new Sheet<'city loyalty'>({
    kind: WINDOW,
    width: 345,
    height: 330,
    at: [50, 50],
    frame: 0,
  });
  sheet
    .panel(0, 0, 345, 330, 9270)
    .cliloc(0, 12, 345, 20, LOYALTY_RATINGS, 0x7fff)
    .picture(30, 50, 0x2716)
    .cliloc(50, 48, 220, 20, QUEEN, 0x7fff)
    .cliloc(68, 70, 120, 20, view.rank, 0x7fff)
    .cliloc(175, 70, 140, 20, 1095171, { args: String(Math.floor(view.points)), color: 0x7fff }); // (~1_AMT~ points)
  if (view.fame !== undefined && view.karma !== undefined)
    sheet
      .cliloc(50, 255, 200, 20, 1115129, { args: String(view.fame), color: 0x7fff }) // Fame: ~1_AMT~
      .cliloc(50, 275, 200, 20, 1115130, { args: String(view.karma), color: 0x7fff }); // Karma: ~1_AMT~
  if (view.cities)
    sheet.button(50, 300, 'city loyalty', [2103, 2104]).cliloc(65, 295, 200, 20, 1152190, 0x7fff); // City Loyalty
  return sheet;
}

previews(
  'loyalty ratings',
  {
    'a citizen, with City Loyalty': () =>
      loyaltySheet({
        points: GARGOYLE_START,
        rank: rankOf(GARGOYLE_START).cliloc,
        fame: 1200,
        karma: -40,
        cities: true,
      }),
    'a noble, before High Seas': () =>
      loyaltySheet({
        points: 12_000.5,
        rank: rankOf(12_000).cliloc,
        fame: 0,
        karma: 0,
        cities: false,
      }),
  },
  {
    description: "The Gargoyle Queen's Loyalty Ratings, from Stygian Abyss.",
    file: import.meta.url,
  },
);

export interface QueensLoyalty {
  points(who: Being): number;
  rank(who: Being): Rank;
  isNoble(who: Being): boolean;
  /** Sets someone's points (kept within -15,000 and 15,000): what they are now. */
  setPoints(who: Being, points: number, why?: string): number;
  /** Adds to someone's points, as a kill or quest does, and tells them. */
  award(who: Being, points: number, why: 'kill' | 'quest'): number;
  /** Why someone may not build on a spot, or nothing: on Ter Mur, one not a Noble. */
  buildProblem(who: Being, at: { map: number; x: number; y: number }): string | undefined;
  /** Opens the Loyalty Ratings window. */
  show(who: Being): void;
  /** What is kept of someone (their saved values and race) as the panel shows it. */
  of(saved: Readonly<Record<string, unknown>>, race?: string): { points: number; rank: Rank };
}

export default system(
  'queens-loyalty',
  ({ engine, shard, provide, use, onDeath, onHurt, onLogin, command, after, every }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const clamp = (n: number): number => Math.max(LEAST, Math.min(MOST, Math.round(n * 10) / 10));

    const points = (who: Being): number => pointsOf(who.saved, who.race);
    function setPoints(who: Being, to: number, why = 'staff'): number {
      const was = points(who);
      const now = clamp(to);
      who.save('queensLoyalty', now);
      if (now !== was)
        shard.emit('changed', {
          ...engine.describe(who),
          points: now,
          was,
          rank: rankOf(now).rank,
          why,
        });
      return now;
    }
    function award(who: Being, amount: number, why: 'kill' | 'quest'): number {
      if (!who.isPlayer || amount <= 0) return points(who);
      const was = points(who);
      const now = setPoints(who, Math.min(MOST, was + amount), why);
      const gained = now - was;
      if (gained > 0) {
        // A lesser share comes in tenths of a point, and is told so.
        const told = String(Math.round(gained * 10) / 10);
        if (why === 'quest')
          who.tellCliloc(1113719, undefined, { args: told, hue: 0x26 }); // You have received ~1_val~ loyalty points as a reward for completing the quest.
        else who.tellCliloc(1115920, undefined, { args: `#${QUEEN}\t${told}` }); // Your loyalty to ~1_GROUP~ has increased by ~2_AMOUNT~
      }
      return now;
    }

    // A gargoyle is a Citizen from the first.
    onLogin((who) => {
      if (!sa() || who.race !== 'gargoyle' || typeof who.saved['queensLoyalty'] === 'number')
        return;
      setPoints(who, GARGOYLE_START, 'start');
    });

    // ---- kills -------------------------------------------------------------------

    /** The harm each player has done each of Ter Mur's creatures worth loyalty (a pet's counted as its master's). */
    const harm = new Map<number, Map<number, number>>();
    const responsible = (by: Being | undefined): Being | undefined =>
      by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
    const worth = (victim: Being): number | undefined =>
      victim.isPlayer || victim.master !== undefined || victim.summoned
        ? undefined
        : KILL_POINTS[victim.kind];
    /** Their hit points when last hurt: what the blow that kills one takes. */
    const lastHits = new Map<number, number>();
    function harmedOne(who: Being, by: Being | undefined, amount: number): void {
      if (!sa() || worth(who) === undefined || !onTerMur(who)) return;
      const player = responsible(by);
      if (!player || amount <= 0) return;
      const done = harm.get(who.serial) ?? new Map<number, number>();
      done.set(player.serial, (done.get(player.serial) ?? 0) + amount);
      harm.set(who.serial, done);
    }
    onHurt((who, by, amount) => {
      harmedOne(who, by, amount);
      if (sa() && worth(who) !== undefined && onTerMur(who)) lastHits.set(who.serial, who.hits);
    });
    every(60, () => {
      for (const serial of harm.keys()) if (!shard.being(serial)) harm.delete(serial);
      for (const serial of lastHits.keys()) if (!shard.being(serial)) lastHits.delete(serial);
    });
    onDeath((victim, killer) => {
      const value = worth(victim);
      // The blow that killed it is harm done too: what it had left when last hurt.
      harmedOne(
        victim,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(victim) ??
          lastHits.get(victim.serial) ??
          victim.hitsMax,
      );
      lastHits.delete(victim.serial);
      const done = harm.get(victim.serial);
      harm.delete(victim.serial);
      if (!sa() || value === undefined || !onTerMur(victim)) return;
      const tally = done ?? new Map<number, number>();
      // Who had earned a share of its body, as the corpses system reckons it (asked once it has).
      after(0, () => {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        const sharers = new Set([...rights, ...(rights.length === 0 ? tally.keys() : [])]);
        if (sharers.size === 0) return;
        let top: number | undefined;
        for (const serial of sharers)
          if (top === undefined || (tally.get(serial) ?? 0) > (tally.get(top) ?? 0)) top = serial;
        for (const serial of sharers) {
          const who = shard.being(serial);
          if (!who?.isPlayer || !onTerMur(who)) continue;
          award(who, serial === top ? value : value / 10, 'kill');
        }
      });
    });

    // ---- quests ------------------------------------------------------------------

    after(0, () =>
      use<MlQuests>('ml-quests')?.onRewarded('queens-loyalty', (who, key) => {
        const value = QUEST_POINTS[key];
        if (value !== undefined && sa()) award(who, value, 'quest');
      }),
    );

    // ---- what it opens -------------------------------------------------------------

    const isNoble = (who: Being): boolean => points(who) >= 10_000;
    function buildProblem(
      who: Being,
      at: { map: number; x: number; y: number },
    ): string | undefined {
      if (who.isStaff || !sa() || !onTerMur(at) || isNoble(who)) return undefined;
      return 'You must have at least 10000 loyalty to the Gargoyle Queen to place a house in Ter Mur.'; // 1113707
    }

    // ---- the Loyalty Ratings window ---------------------------------------------------

    function show(who: Being): void {
      const mine = points(who);
      const fame = use<{ fameOf(who: Being): number; karmaOf(who: Being): number }>('fame');
      const cities = use<{ showLoyalty(who: Being): void }>('city-loyalty');
      loyaltySheet({
        points: mine,
        rank: rankOf(mine).cliloc,
        ...(fame ? { fame: fame.fameOf(who), karma: fame.karmaOf(who) } : {}),
        cities: cities !== undefined,
      }).showThen(who, (answer) => {
        if (answer?.pressed === 'city loyalty') cities?.showLoyalty(who);
      });
    }

    /** A player's own menu: Loyalty Ratings. */
    const menu = (
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] =>
      sa() && viewer.isPlayer && viewer.is(target)
        ? [{ cliloc: LOYALTY_RATINGS, range: 0, run: () => show(viewer) }]
        : [];

    command('loyalty', {
      usage: 'loyalty',
      help: 'shows your loyalty to the Gargoyle Queen, from Stygian Abyss on',
      run(by: Being) {
        show(by);
      },
    });

    provide('queens-loyalty', {
      points,
      rank: (who: Being) => rankOf(points(who)).rank,
      isNoble,
      setPoints,
      award,
      buildProblem,
      show,
      menu,
      of: (saved: Readonly<Record<string, unknown>>, race?: string) => {
        const n = pointsOf(saved, race);
        return { points: n, rank: rankOf(n).rank };
      },
    } satisfies QueensLoyalty & Record<string, unknown>);
  },
  {
    since: 'sa',
    about:
      "The Gargoyle Queen's loyalty, from Stygian Abyss on: points from Ter Mur's creatures and quests, the ranks Enemy to Noble, a Noble's right to build on Ter Mur and use the Queen's forge, and the Loyalty Ratings window.",
  },
);

/** Before Stygian Abyss, [loyalty says when it comes, not spoken aloud as if it were nothing. */
export const loyaltyBeforeSa = system(
  'queens-loyalty-before-sa',
  ({ command }) => {
    command('loyalty', {
      usage: 'loyalty',
      help: 'shows your loyalty to the Gargoyle Queen, from Stygian Abyss on',
      run(by: Being) {
        by.tell("The Gargoyle Queen's loyalty comes with Stygian Abyss.");
      },
    });
  },
  {
    until: 'sa',
    about: 'Before Stygian Abyss, the [loyalty command says that loyalty comes with it.',
  },
);
