import { system, type Being } from '@uojs/server/scripting';
import { escapeMarkup, previews, Sheet, windowKind, type Art } from '../_ui/index.ts';
import { masteryOf, type Masteries } from '../skills/_masteries.ts';
import { SKILL_TITLES } from './fame.ts';

/**
 * Titles: a champion's titles, and Stygian Abyss's titles menu.
 *
 * Champion titles, wherever champion spawns are: each creature of a spawn
 * slain earns its killer (or a pet's master) its rank in points toward that
 * spawn's title (one for the first rank, four for the fourth), and it loses
 * ninety a day, counted from its last loss (or its first points), killing
 * or not. Before Age of Shadows none is lost, and the highest title always shows: the fading and the
 * toggle came with Publish 19 (30 July 2003). Above 300 the
 * first title ("Foe of the Abyss"), above 600 the second, above 800 the
 * third. Those who fought the Harrower to his true death are given a title
 * of Evil, one for each spawn above 900 points and one besides ("Spite of
 * Evil" to "Nullifier of Evil"), which never fades and only rises. Before
 * Stygian Abyss a player shows their highest after their name on the
 * paperdoll (a Harrower's title before any other), from Age of Shadows if
 * they have chosen to from their own menu (6210: 1062418, 1062419).
 *
 * The titles menu, from Stygian Abyss's Publish 65 (5 April 2010):
 * "Right-click on your paperdoll and choose 'Open Titles Menu'" (1115022).
 * It customizes four places, each from its own categories:
 *
 * - Paperdoll Name (Prefix): Fame/Karma, any title of fame and karma one has
 *   come to (a lesser one too), or the default, which follows them as they
 *   change (1115128).
 * - Paperdoll Name (Suffix): Skills, any skill's title at thirty or more
 *   ("Grandmaster Bard") in place of the best skill's; and Monster, a
 *   champion's title one has.
 * - Overhead Name, after the name in All Names and on the tooltip's first
 *   line: Skills, "the Bard" for a skill above ninety ("A skill title is
 *   only available in the overhead name if the skill is above 90.0"), and
 *   a mastery's title for one on it ("the Exhilarator", after its skill);
 *   and Guild, the guild's abbreviation.
 * - Subtitle, the tooltip's second line: Skills ("Grandmaster Bard"), Guild
 *   (one's guild title and the guild's name) and Rewards (the Community
 *   Collections' titles and the others like them, game/features/collections/index.ts); one at a
 *   time.
 *
 * Each choice is described in the client's words and applied with a word
 * (1115035, 1115036); the suffix, overhead and subtitle may be cleared
 * (1115038, 1115037). Until a choice is made each place is as it was before
 * the menu: the fame title, the best skill's, the guild's abbreviation and
 * its title. A title that is no longer earned (a skill fallen, a champion's
 * points faded, out of the guild) is not shown. From Stygian Abyss the
 * Community Collections' "Change Title" entry and the champion titles'
 * toggle give way to the menu.
 *
 * Kept with each character: `championTitles` (points by spawn, when each
 * last lost or first earned, the Harrower's) and `titles` (what is chosen). Told:
 * `titles.chosen`, `titles.champion`. Read in a character's `titles`; set by
 * staff with POST /api/characters/title and /api/characters/champion-title.
 * Offered as "titles".
 *
 * Left out: the overhead Rewards of a loyalty city (High Seas': its own
 * titles stay City Loyalty's, game/features/city-loyalty/index.ts), in Stygian Abyss the veterans'
 * titles (High Seas', given by game/features/veteran-rewards/index.ts as reward titles), and the third title's need of looting rights on the champion,
 * which no source dates.
 */

const MENU_ENTRY = 1115022; // Open Titles Menu
const TOGGLE_ENTRY = 6210; // Toggle Champion Titles
const DAY = 86_400_000;
const LOSS = 90;

/** A spawn's three titles, its name in them and the words that tell of them. */
const CHAMPIONS: Readonly<
  Record<
    string,
    {
      name: string;
      levels: readonly [string, string, string];
      about?: number;
      /** Where the client has no words for it: the words of the server's own. */
      aboutWords?: string;
    }
  >
> = {
  abyss: { name: 'Abyss', levels: ['Foe', 'Assassin', 'Conqueror'], about: 1115047 },
  arachnid: { name: 'Arachnid', levels: ['Bane', 'Killer', 'Vanquisher'], about: 1115046 },
  coldblood: { name: 'Cold Blood', levels: ['Blight', 'Slayer', 'Destroyer'], about: 1115044 },
  forestlord: { name: 'Forest Lord', levels: ['Enemy', 'Curse', 'Slaughterer'], about: 1115045 },
  verminhorde: {
    name: 'Vermin Horde',
    levels: ['Adversary', 'Subjugator', 'Eradicator'],
    about: 1115048,
  },
  unholyterror: {
    name: 'Unholy Terror',
    levels: ['Scourge', 'Punisher', 'Nemesis'],
    about: 1115049,
  },
  sleepingdragon: {
    name: 'Sleeping Dragon',
    levels: ['Rival', 'Challenger', 'Antagonist'],
    about: 1115050,
  },
  glade: { name: 'Glade', levels: ['Banisher', 'Enforcer', 'Eradicator'], about: 1115052 },
  corrupt: { name: 'Corrupt', levels: ['Cleanser', 'Expunger', 'Depurator'], about: 1115051 },
  terror: { name: 'Terror', levels: ['Banisher', 'Enforcer', 'Eradicator'], about: 1115054 },
  infuse: { name: 'Infuse', levels: ['Cleanser', 'Expunger', 'Depurator'], about: 1115053 },
  // Time of Legends' Dragon Turtle (Publish 90), in the Valley of Eodon.
  valley: { name: 'Valley', levels: ['Explorer', 'Huntsman', 'Msafiri'], about: 1156077 },
  // Endless Journey's Khal Ankur (Publish 101), whose titles the client's words do not tell of.
  khaldun: {
    name: 'Khaldun',
    levels: ['Banisher', 'Enforcer', 'Eradicator'],
    aboutWords: 'This title is gained from battling against the minions of Khal Ankur.',
  },
};
const HARROWER_TITLES = [
  'Spite',
  'Opponent',
  'Hunter',
  'Venom',
  'Executioner',
  'Annihilator',
  'Champion',
  'Assailant',
  'Purifier',
  'Nullifier',
] as const;
const HARROWER_ABOUT = 1115055;

/** The Community Collections' titles and the others like them, and the words that tell of each. */
function rewardAbout(title: number): number | undefined {
  if (title >= 1073235 && title <= 1073239) return 1115115; // the Vesper Museum
  if (title >= 1073201 && title <= 1073206) return 1115116; // the Britannia Royal Zoo
  if (title >= 1073341 && title <= 1073345) return 1115117; // the Britain Public Library
  if (title >= 1152068 && title <= 1152073) return 1152075; // the arenas
  if ((title >= 1151739 && title <= 1151747) || title === 1154505) return title + 1;
  if (title === 1156318) return 1156319; // Destroyer of the Time Rift: a reward title given for completing Shadowguard.
  if (title === 1157594) return 1157595; // Ethologist: the "Discovering Animal Training" quest (Time of Legends).
  // Endless Journey's: Astronomer, "obtained by discovering a constellation using the telescope" (game/features/astronomy/index.ts);
  // Punisher, Naughty and Nice, "obtained by defeating Krampus" (game/features/krampus/index.ts).
  if (title === 1158523) return 1158537;
  if (title === 1158795 || title === 1158797 || title === 1158798) return 1158796;
  // The Town Cryer's quests, from Endless Journey: each title's words of the quest it is had by.
  const townCryer: Record<number, number> = {
    1158140: 1158141, // Hunter: the Huntmaster's Challenge Quest
    1158090: 1158087, // Paladin of Trinsic
    1158161: 1158162, // Warden of Wrong: the Righting Wrong Quest
    1158389: 1158248, // Treasure Hunter: the Treasure Chase Quest
    1158278: 1158279, // Hero of Minoc: the "A Forced Sacrifice" quest
    1158303: 1158324, // the "Whispering with Wisps" quest
  };
  return townCryer[title];
}

interface ChampionKept {
  points?: Record<string, number>;
  changed?: Record<string, number>;
  harrower?: number;
  shown?: boolean;
}
/** What is chosen: each place's choice, where one was made. */
interface Chosen {
  prefix?: string;
  skill?: string;
  champion?: string;
  overhead?: string;
  subtitle?: string;
}
type Place = 'prefix' | 'suffix' | 'overhead' | 'subtitle';
const PLACE_WORDS: Record<Place, number> = {
  prefix: 1115026,
  suffix: 1115027,
  overhead: 1115028,
  subtitle: 1115029,
};

// ---- the titles menu's window ---------------------------------------------------------------

/** A title that may be chosen: what it is known by, its words (the script's or the client's), and the words that tell of it. */
interface Entry {
  id: string;
  words?: string;
  cliloc?: number;
  about?: number;
  aboutWords?: string;
}

/** What the titles menu shows at a step of it, as plain values. */
export interface TitlesMenuView {
  /** The place chosen, and its categories. */
  place?: Place;
  categories?: readonly { id: string; cliloc: number }[];
  /** Whether the place chosen has a title to clear (the prefix never has). */
  clearable: boolean;
  /** Asking whether to clear it. */
  clearing: boolean;
  /** What was last done: TITLE APPLIED (1115036), TITLE CLEARED (1115037). */
  said?: number;
  /** A category's titles to choose from. */
  selections?: readonly Entry[];
  /** The one chosen, described, to apply. */
  picked?: Entry;
}

/** What the titles menu's buttons stand for. */
export type TitlesPress =
  | 'close'
  | 'clear'
  | 'confirm clear'
  | 'apply'
  | { place: Place }
  | { category: string }
  | { pick: string };

/** The titles menu's own kind, as it has always been. */
const TITLES_WINDOW = windowKind(0x5c10, import.meta.url, 'the titles menu');
const WHITE = 0xffff;
const ARROW: Art = [4005, 4007];
const CROSS: Art = [4017, 4019];
/**
 * The server's own words, white as the client's are on the dark window: the
 * game's menu draws them so, where words of no colour would be near black on
 * it, and unreadable.
 */
const white = (words: string): string =>
  `<BASEFONT COLOR=#FFFFFF>${escapeMarkup(words)}</BASEFONT>`;
/** Selections to a page, as the game's menu has them: the next pages turned by the client. */
const PER_PAGE = 9;

/**
 * The titles menu (560 by 350 on 9270, white words), as the game sends it:
 * the four places down the left, the place's categories below them, and at
 * the right a category's selections, nine to a page the client turns (NEXT
 * PAGE, PREV PAGE), or the one chosen described with APPLY; CLEAR for a
 * place with a title, and what was last done at the foot.
 */
export function titlesMenu(view: TitlesMenuView): Sheet<TitlesPress> {
  const sheet = new Sheet<TitlesPress>({
    kind: TITLES_WINDOW,
    width: 560,
    height: 350,
    frame: 0,
    at: [50, 50],
  })
    .panel(0, 0, 560, 350, 9270)
    .cliloc(0, 15, 540, 16, 1115023, WHITE) // <CENTER>TITLES MENU</CENTER>
    .cliloc(10, 50, 220, 16, 1115024, WHITE) // <CENTER>TYPES</CENTER>
    .cliloc(10, 170, 220, 16, 1044010, WHITE) // <CENTER>CATEGORIES</CENTER>
    .cliloc(480, 315, 80, 16, 1060675, WHITE) // CLOSE
    .button(445, 315, 'close', CROSS);
  (['prefix', 'suffix', 'overhead', 'subtitle'] as const).forEach((place, i) =>
    sheet
      .cliloc(55, 70 + i * 22, 160, 16, PLACE_WORDS[place], WHITE)
      .button(20, 70 + i * 22, { place }, ARROW),
  );
  const place = view.place;
  if (place) {
    (view.categories ?? []).forEach((one, i) =>
      sheet
        .cliloc(55, 190 + i * 22, 160, 16, one.cliloc, WHITE)
        .button(20, 190 + i * 22, { category: one.id }, ARROW),
    );
    if (view.clearable) {
      sheet.cliloc(55, 315, 80, 16, 1062141, WHITE).button(20, 315, 'clear', CROSS); // CLEAR
      if (view.clearing)
        sheet
          .cliloc(225, 275, 200, 16, 1115038, WHITE) // Do you wish to clear your title?
          .cliloc(480, 275, 80, 16, 1062141, WHITE)
          .button(445, 275, 'confirm clear', ARROW);
    }
  }
  if (view.said) sheet.cliloc(225, 315, 200, 16, view.said, WHITE);
  const titleAt = (x: number, y: number, one: Entry): void =>
    void (one.cliloc !== undefined
      ? sheet.cliloc(x, y, 245, 16, one.cliloc, WHITE)
      : sheet.html(x, y, 245, 16, white(one.words ?? '')));
  if (place && view.selections) {
    const selections = view.selections;
    sheet.cliloc(215, 50, 315, 16, 1044011, WHITE); // <CENTER>SELECTIONS</CENTER>
    if (selections.length > PER_PAGE) sheet.page(1);
    selections.forEach((one, i) => {
      const at = i % PER_PAGE;
      if (at === 0 && i > 0) {
        const page = i / PER_PAGE + 1;
        sheet
          .cliloc(415, 275, 100, 16, 1044045, WHITE) // NEXT PAGE
          .turn(380, 275, page, ARROW)
          .page(page)
          .cliloc(265, 275, 100, 16, 1044044, WHITE) // PREV PAGE
          .turn(225, 275, page - 1, [4014, 4016]);
      }
      titleAt(260, 70 + at * 22, one);
      sheet.button(225, 70 + at * 22, { pick: one.id }, ARROW);
    });
  } else if (place && view.picked) {
    const picked = view.picked;
    sheet.cliloc(215, 50, 315, 16, 1115025, WHITE); // <CENTER>DESCRIPTION</CENTER>
    if (picked.about !== undefined) sheet.cliloc(225, 70, 270, 140, picked.about, WHITE);
    else sheet.html(225, 70, 270, 140, white(picked.aboutWords ?? ''));
    sheet.cliloc(225, 220, 160, 16, PLACE_WORDS[place], WHITE);
    titleAt(275, 240, picked);
    sheet
      .cliloc(225, 275, 200, 16, 1115035, WHITE) // Do you wish to apply this title?
      .cliloc(480, 275, 80, 16, 1011046, WHITE) // APPLY
      .button(445, 275, 'apply', ARROW);
  }
  return sheet;
}

const SKILLS: readonly Entry[] = [
  'Grandmaster Bard',
  'Elder Healer',
  'Master Mage',
  'Adept Scribe',
  'Journeyman Tailor',
  'Expert Fisherman',
  'Apprentice Cook',
  'Novice Lumberjack',
  'Neophyte Miner',
  'Grandmaster Swordsman',
  'Master Tactician',
  'Expert Archer',
  'Adept Alchemist',
].map((words, i) => ({ id: `skill:${i}`, words, about: 1115056 + i }));
const AT_A_PLACE: TitlesMenuView = {
  place: 'suffix',
  categories: [
    { id: 'skills', cliloc: 1115030 }, // Skills
    { id: 'monster', cliloc: 1115032 }, // Monster
  ],
  clearable: true,
  clearing: false,
};
const DESCRIBED: TitlesMenuView = {
  ...AT_A_PLACE,
  picked: { id: 'champion:abyss', words: ': Foe of the Abyss', about: 1115047 },
};

previews(
  'titles menu',
  {
    opened: {
      draw: () => titlesMenu({ clearable: false, clearing: false }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'place' in pressed
          ? 'a place'
          : undefined,
    },
    'a place': {
      draw: () => titlesMenu(AT_A_PLACE),
      leads: (pressed) =>
        pressed === 'clear'
          ? 'clearing'
          : typeof pressed === 'object' && pressed !== null && 'category' in pressed
            ? 'selections'
            : undefined,
    },
    selections: {
      draw: () => titlesMenu({ ...AT_A_PLACE, selections: SKILLS.slice(0, 6) }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'pick' in pressed
          ? 'described'
          : undefined,
    },
    'two pages of selections': () => titlesMenu({ ...AT_A_PLACE, selections: SKILLS }),
    'words of both kinds': () =>
      titlesMenu({
        place: 'subtitle',
        categories: [
          { id: 'skills', cliloc: 1115030 },
          { id: 'rewards', cliloc: 1115034 }, // Rewards
        ],
        clearable: true,
        clearing: false,
        selections: [
          { id: 'reward:0', cliloc: 1073235, about: 1115115 },
          { id: 'reward:1', words: 'Keeper of the Deed', aboutWords: 'Words of its own.' },
        ],
      }),
    described: { draw: () => titlesMenu(DESCRIBED), leads: { apply: 'applied' } },
    'described in its own words': () =>
      titlesMenu({
        ...AT_A_PLACE,
        picked: {
          id: 'champion:khaldun',
          words: ': Banisher of the Khaldun',
          aboutWords: 'This title is gained from battling against the minions of Khal Ankur.',
        },
      }),
    applied: () => titlesMenu({ ...DESCRIBED, said: 1115036 }),
    clearing: {
      draw: () => titlesMenu({ ...AT_A_PLACE, clearing: true }),
      leads: { 'confirm clear': 'cleared' },
    },
    cleared: () => titlesMenu({ ...AT_A_PLACE, clearable: false, said: 1115037 }),
  },
  {
    description:
      "Stygian Abyss's titles menu, from one's own paperdoll's menu: the four places, their categories, and a title chosen, described and applied.",
    file: import.meta.url,
  },
);

interface Fame {
  fameKarmaTitles(who: Being): string[];
  skillTitle(who: Being, skill: string): string | undefined;
  fill(who: Being, words: string): string;
}
interface Guilds {
  guildOf(
    who: Being,
  ): { id: string; name: string; abbreviation: string; title?: string } | undefined;
}
interface Collections {
  selectTitle(who: Being, page: number, quiet?: boolean): void;
}

/** What the titles system offers, as "titles". */
export interface Titles {
  /** A champion spawn's creature slain by someone: its rank (from 0) in points toward the spawn's title. */
  championKill(by: Being, type: string, rank: number): void;
  /** Someone fought the Harrower to his true death. */
  harrowerSlain(who: Being): void;
  /** Someone's champion titles they have, best first: by spawn (or "harrower"), each with its words. */
  championTitles(who: Being | Readonly<Record<string, unknown>>): { type: string; title: string }[];
  /** What the paperdoll calls someone, where their titles have a say: nothing where they have none. */
  paperdoll(
    who: Being,
    beholder: Being | undefined,
    parts: { fame: string; skill?: string },
  ): string | undefined;
  /** Whether a guild's abbreviation follows someone's name, and its title is their subtitle (guilds-se.ts). */
  guildOverhead(who: Being): boolean;
  guildSubtitle(who: Being): boolean;
  /** Opens the titles menu. */
  open(who: Being): void;
  /** Sets a place's title for someone, as the menu does: a problem in words, or nothing. */
  choose(
    who: Being,
    place: Place | 'champion',
    value: string | null,
    by?: string,
  ): string | undefined;
  /** Sets someone's points toward a champion title (or the Harrower's title, 0 to 10). */
  setChampion(who: Being, type: string, points: number, by?: string): string | undefined;
  describe(
    who: Being | undefined,
    saved: Readonly<Record<string, unknown>>,
  ): Record<string, unknown>;
}

/** The eras in which champion titles always showed and never faded. */
const BEFORE_AOS: ReadonlySet<string> = new Set(['t2a', 'uor', 'td', 'lbr']);

export default system(
  'titles',
  ({ engine, shard, store, provide, use, nameAs, on, onLogin, every }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const fame = (): Fame | undefined => use<Fame>('fame');
    const savedOf = (
      who: Being | Readonly<Record<string, unknown>>,
    ): Readonly<Record<string, unknown>> =>
      'saved' in who && 'serial' in who
        ? (who as Being).saved
        : (who as Readonly<Record<string, unknown>>);
    const kept = (who: Being | Readonly<Record<string, unknown>>): ChampionKept => {
      const value = savedOf(who)['championTitles'];
      return value && typeof value === 'object' ? (value as ChampionKept) : {};
    };
    const chosenOf = (who: Being): Chosen => {
      const value = who.saved['titles'];
      return value && typeof value === 'object' ? (value as Chosen) : {};
    };
    const setChosen = (
      who: Being,
      change: Partial<Record<keyof Chosen, string | undefined>>,
    ): void => {
      const next: Chosen = { ...chosenOf(who) };
      for (const [key, value] of Object.entries(change) as [keyof Chosen, string | undefined][])
        if (value === undefined) delete next[key];
        else next[key] = value;
      who.save('titles', Object.keys(next).length > 0 ? next : undefined);
      who.showAfresh();
    };

    // ---- champion titles ------------------------------------------------------------

    /** The title of so many points of a spawn: none to 300, then its three. */
    const levelOf = (points: number): number =>
      points > 800 ? 3 : points > 300 ? Math.floor(points / 300) : 0;
    const titleOfType = (type: string, points: number): string | undefined => {
      const info = CHAMPIONS[type];
      const level = levelOf(points);
      return info && level > 0 ? `: ${info.levels[level - 1]} of the ${info.name}` : undefined;
    };
    const harrowerTitle = (count: number): string | undefined =>
      count > 0
        ? `: ${HARROWER_TITLES[Math.min(HARROWER_TITLES.length, count) - 1]} of Evil`
        : undefined;

    function championTitles(
      who: Being | Readonly<Record<string, unknown>>,
    ): { type: string; title: string }[] {
      const k = kept(who);
      const found: { type: string; title: string; points: number }[] = [];
      const harrower = harrowerTitle(k.harrower ?? 0);
      if (harrower) found.push({ type: 'harrower', title: harrower, points: Infinity });
      for (const [type, points] of Object.entries(k.points ?? {})) {
        const title = titleOfType(type, points);
        if (title) found.push({ type, title, points });
      }
      return found.sort((a, b) => b.points - a.points).map(({ type, title }) => ({ type, title }));
    }

    function saveChampion(who: Being, k: ChampionKept): void {
      who.save('championTitles', k);
      who.showAfresh();
    }

    function championKill(by: Being, type: string, rank: number): void {
      if (!by.isPlayer || !CHAMPIONS[type]) return;
      const k = kept(by);
      const before = titleOfType(type, k.points?.[type] ?? 0);
      const had = k.points?.[type] ?? 0;
      const points = { ...k.points, [type]: had + rank + 1 };
      // Kills do not hold the decay off: the day is counted from the last loss,
      // and starts afresh only for a spawn with nothing yet.
      const changed =
        had > 0 && k.changed?.[type] !== undefined
          ? k.changed
          : { ...k.changed, [type]: Date.now() };
      saveChampion(by, { ...k, points, changed });
      const now = titleOfType(type, points[type]!);
      if (now !== before)
        engine.announce('titles.champion', { ...engine.describe(by), type, title: now ?? null });
    }

    function harrowerSlain(who: Being): void {
      if (!who.isPlayer) return;
      const k = kept(who);
      const count = 1 + Object.values(k.points ?? {}).filter((points) => points > 900).length;
      if (count <= (k.harrower ?? 0)) return;
      saveChampion(who, { ...k, harrower: count });
      engine.announce('titles.champion', {
        ...engine.describe(who),
        type: 'harrower',
        title: harrowerTitle(count) ?? null,
      });
    }

    /** When this world came to Age of Shadows, if it began before it: nothing is lost for the days until then, by those away at the time either. */
    const FADES_FROM = 'fadesFrom';
    on('era.changed', ({ from }) => {
      if (BEFORE_AOS.has(String(from)) && engine.era.atLeast('aos'))
        store.set(FADES_FROM, Date.now());
    });
    /** Whether their champion's title shows before Stygian Abyss: always before Age of Shadows, and from it for one who chose to show it. */
    const showsTitle = (k: ReturnType<typeof kept>): boolean =>
      k.shown === true || !engine.era.atLeast('aos');

    /** A day after a spawn's points were last lost (or first earned), ninety are lost, and a day on again. */
    function fade(who: Being): void {
      // Before Age of Shadows nothing fades.
      if (!engine.era.atLeast('aos')) return;
      const k = kept(who);
      if (!k.points) return;
      const points = { ...k.points };
      const changed = { ...k.changed };
      const from = store.get<number>(FADES_FROM) ?? 0;
      let any = false;
      for (const [type, value] of Object.entries(points)) {
        if (value <= 0) continue;
        const at = Math.max(changed[type] ?? 0, from);
        const days = Math.floor((Date.now() - at) / DAY);
        if (days < 1) continue;
        points[type] = Math.max(0, value - LOSS * days);
        changed[type] = at + days * DAY;
        any = true;
      }
      if (any) saveChampion(who, { ...k, points, changed });
    }
    onLogin(fade);
    every(3600, () => {
      // Noted each hour until then as well, so that it is known however the server stops as the era changes.
      if (!engine.era.atLeast('aos')) store.set(FADES_FROM, Date.now());
      for (const who of shard.players()) fade(who);
    });

    // ---- what is shown ----------------------------------------------------------------

    /** A skill's overhead title, "the Bard", for a skill above ninety. */
    const overheadSkill = (who: Being, skill: string): string | undefined =>
      who.baseSkill(skill) >= 90 && SKILL_TITLES[skill] ? `the ${SKILL_TITLES[skill]}` : undefined;
    const masteryTitle = (who: Being): string | undefined => {
      const on = use<Masteries>('masteries')?.current(who);
      return on ? masteryOf(on)?.title : undefined;
    };

    function paperdoll(
      who: Being,
      beholder: Being | undefined,
      parts: { fame: string; skill?: string },
    ): string | undefined {
      if (!who.isPlayer) return undefined;
      const champions = championTitles(who);
      if (!sa()) {
        // Before Stygian Abyss: the highest champion's title, from Age of Shadows for one who shows it.
        const best = showsTitle(kept(who)) ? champions[0]?.title : undefined;
        if (!best) return undefined;
        return `${parts.fame}${best}${parts.skill ? `, ${parts.skill}` : ''}`;
      }
      const chosen = chosenOf(who);
      if (Object.keys(chosen).length === 0) return undefined;
      let text = chosen.prefix ? (fame()?.fill(who, chosen.prefix) ?? parts.fame) : parts.fame;
      const champion = chosen.champion
        ? champions.find((one) => one.type === chosen.champion)?.title
        : undefined;
      if (champion) text += champion;
      // A chosen skill's title, shown to all; none, if cleared; or the best skill's, as before.
      const skill =
        chosen.skill === 'none'
          ? undefined
          : chosen.skill
            ? (fame()?.skillTitle(who, chosen.skill) ?? parts.skill)
            : parts.skill;
      return skill ? `${text}, ${skill}` : text;
    }

    const guildOf = (who: Being) => use<Guilds>('guilds')?.guildOf(who);
    /** Their title in their guild, as its leader gave it (the new guild system's, or the old one's). */
    const guildTitleOf = (who: Being): string =>
      guildOf(who)?.title ??
      (typeof who.saved['guildTitle'] === 'string' ? who.saved['guildTitle'] : '');
    const guildOverhead = (who: Being): boolean => {
      const on = chosenOf(who).overhead;
      return on === undefined || on === 'guild';
    };
    const guildSubtitle = (who: Being): boolean => {
      const on = chosenOf(who).subtitle;
      return on === undefined || on === 'guild';
    };

    // The overhead name and the subtitle, from Stygian Abyss.
    nameAs((who, viewer) => {
      if (!sa() || !who.isPlayer) return undefined;
      const chosen = chosenOf(who);
      const overhead =
        chosen.overhead === 'mastery'
          ? masteryTitle(who)
          : chosen.overhead?.startsWith('skill:')
            ? overheadSkill(who, chosen.overhead.slice(6))
            : undefined;
      const subtitle = chosen.subtitle?.startsWith('skill:')
        ? fame()?.skillTitle(who, chosen.subtitle.slice(6))
        : undefined;
      // A click on them (All Names) shows the overhead name; the tooltip the subtitle beneath too.
      const shown = viewer ? undefined : subtitle;
      if (!overhead && !shown) return undefined;
      return { ...(overhead ? { after: overhead } : {}), ...(shown ? { above: shown } : {}) };
    });

    // ---- the menu -------------------------------------------------------------------

    interface View {
      place?: Place;
      category?: string;
      selected?: string;
      clearing?: boolean;
      said?: number;
    }

    const skillsAt = (who: Being, least: number): string[] =>
      engine.skillNames().filter((name) => who.baseSkill(name) >= least && SKILL_TITLES[name]);
    const skillAbout = (skill: string): number => 1115056 + engine.skillNames().indexOf(skill);

    /** The categories of a place, by name, with their words. */
    function categories(who: Being, place: Place): { id: string; cliloc: number }[] {
      const guild = guildOf(who);
      const title = guildTitleOf(who);
      const rewards = (who.saved['rewardTitles'] as number[] | undefined) ?? [];
      switch (place) {
        case 'prefix':
          return [{ id: 'fame', cliloc: 1115031 }]; // Fame/Karma
        case 'suffix':
          return [
            { id: 'skills', cliloc: 1115030 }, // Skills
            ...(championTitles(who).length > 0 ? [{ id: 'monster', cliloc: 1115032 }] : []), // Monster
          ];
        case 'overhead':
          return [
            { id: 'skills', cliloc: 1115030 },
            ...(guild ? [{ id: 'guild', cliloc: 1115033 }] : []), // GUILD
          ];
        case 'subtitle':
          return [
            { id: 'skills', cliloc: 1115030 },
            ...(guild && title ? [{ id: 'guild', cliloc: 1115033 }] : []),
            ...(rewards.length > 0 ? [{ id: 'rewards', cliloc: 1115034 }] : []), // Rewards
          ];
      }
    }

    /** What may be chosen in a place's category. */
    function entries(who: Being, place: Place, category: string): Entry[] {
      const guild = guildOf(who);
      if (place === 'prefix')
        return [
          { id: 'default', cliloc: 1154764, about: 1115128 }, // (DEFAULT)
          ...(fame()?.fameKarmaTitles(who) ?? []).map((one) => ({
            id: `fame:${one}`,
            words: fame()?.fill(who, one) ?? one,
            about: 1115128,
          })),
        ];
      if (category === 'monster')
        return championTitles(who).map((one): Entry => {
          const about = one.type === 'harrower' ? HARROWER_ABOUT : CHAMPIONS[one.type]!.about;
          const aboutWords = one.type === 'harrower' ? undefined : CHAMPIONS[one.type]!.aboutWords;
          return {
            id: `champion:${one.type}`,
            words: one.title,
            ...(about !== undefined ? { about } : {}),
            ...(aboutWords !== undefined ? { aboutWords } : {}),
          };
        });
      if (category === 'guild' && guild) {
        if (place === 'overhead')
          return [{ id: 'guild', words: `[${guild.abbreviation}]`, about: 1115040 }];
        return [
          {
            id: 'guild',
            words: `${guildTitleOf(who)}, ${guild.name}`,
            about: 1115039,
          },
        ];
      }
      if (category === 'rewards')
        return ((who.saved['rewardTitles'] as (number | string)[] | undefined) ?? []).map(
          (title, i) => {
            // A title in words (a title deed's of Time of Legends) is shown as its words.
            const about = typeof title === 'number' ? rewardAbout(title) : undefined;
            return {
              id: `reward:${i}`,
              ...(typeof title === 'number' ? { cliloc: title } : { words: title }),
              ...(about ? { about } : { aboutWords: 'This reward title has no description.' }),
            };
          },
        );
      // Skills.
      if (place === 'overhead') {
        const found: Entry[] = [];
        const on = use<Masteries>('masteries')?.current(who);
        for (const skill of skillsAt(who, 90)) {
          found.push({
            id: `skill:${skill}`,
            words: `the ${SKILL_TITLES[skill]}`,
            about: skillAbout(skill),
          });
          // A mastery's title, after its skill.
          const mastery = on === skill ? masteryOf(skill) : undefined;
          if (mastery)
            found.push({ id: 'mastery', words: mastery.title, about: mastery.description });
        }
        return found;
      }
      return skillsAt(who, 30).map((skill) => ({
        id: `skill:${skill}`,
        words: fame()?.skillTitle(who, skill) ?? skill,
        about: skillAbout(skill),
      }));
    }

    /** Every title someone may choose now, by place, as choose takes each: for staff to pick from. */
    function offeredTo(who: Being): Record<Place | 'champion', { value: string; words: string }[]> {
      const guild = guildOf(who);
      const skills = (least: number) =>
        skillsAt(who, least).map((skill) => ({
          value: `skill:${skill}`,
          words: fame()?.skillTitle(who, skill) ?? skill,
        }));
      const mastery = masteryTitle(who);
      const guildTitle = guildTitleOf(who);
      return {
        prefix: (fame()?.fameKarmaTitles(who) ?? []).map((one) => ({
          value: one,
          words: fame()?.fill(who, one) ?? one,
        })),
        suffix: skills(30),
        champion: championTitles(who).map((one) => ({
          value: one.type,
          words: one.title.replace(/^: /, ''),
        })),
        overhead: [
          ...skillsAt(who, 90).map((skill) => ({
            value: `skill:${skill}`,
            words: `the ${SKILL_TITLES[skill]}`,
          })),
          ...(mastery ? [{ value: 'mastery', words: mastery }] : []),
          ...(guild ? [{ value: 'guild', words: `[${guild.abbreviation}]` }] : []),
        ],
        subtitle: [
          ...skills(30),
          ...(guild && guildTitle
            ? [{ value: 'guild', words: `${guildTitle}, ${guild.name}` }]
            : []),
        ],
      };
    }

    const hasTitle = (who: Being, place: Place): boolean => {
      const chosen = chosenOf(who);
      if (place === 'suffix') return chosen.skill !== 'none' || chosen.champion !== undefined;
      if (place === 'overhead') return chosen.overhead !== 'none';
      if (place === 'subtitle') return chosen.subtitle !== 'none';
      return false;
    };

    /** Applies what was picked in the menu. */
    function apply(who: Being, place: Place, id: string): void {
      if (place === 'prefix')
        return void choose(who, 'prefix', id === 'default' ? null : id.slice(5));
      if (id.startsWith('champion:')) return void choose(who, 'champion', id.slice(9));
      if (id.startsWith('reward:')) {
        const page = Number(id.slice(7));
        setChosen(who, { subtitle: 'reward' });
        use<Collections>('collections')?.selectTitle(who, page, true);
        return announce(who, 'subtitle', id);
      }
      void choose(who, place, id);
    }

    function announce(who: Being, place: string, value: string | null, by?: string): void {
      engine.announce('titles.chosen', {
        ...engine.describe(who),
        place,
        title: value,
        by: by ?? null,
      });
    }

    /** Sets a place's title: a problem in words, or nothing. */
    function choose(
      who: Being,
      place: Place | 'champion',
      value: string | null,
      by?: string,
    ): string | undefined {
      if (!who.isPlayer) return 'Only a player has titles.';
      if (!sa()) return 'The titles menu is from Stygian Abyss on.';
      switch (place) {
        case 'prefix': {
          if (value !== null && !(fame()?.fameKarmaTitles(who) ?? []).includes(value))
            return `${who.name} has not come to that title of fame and karma.`;
          setChosen(who, { prefix: value ?? undefined });
          break;
        }
        case 'champion': {
          if (value !== null && !championTitles(who).some((one) => one.type === value))
            return `${who.name} has no champion title of "${value}".`;
          setChosen(who, { champion: value ?? undefined });
          break;
        }
        case 'suffix': {
          // A skill's title, or none (null clears both the skill's and a champion's).
          if (value === null) setChosen(who, { skill: 'none', champion: undefined });
          else {
            const skill = value.replace(/^skill:/, '');
            if (!fame()?.skillTitle(who, skill)) return `${who.name} has no title of ${skill}.`;
            setChosen(who, { skill });
          }
          break;
        }
        case 'overhead': {
          if (value === null) setChosen(who, { overhead: 'none' });
          else if (value === 'guild') {
            if (!guildOf(who)) return `${who.name} is in no guild.`;
            setChosen(who, { overhead: 'guild' });
          } else if (value === 'mastery') {
            if (!masteryTitle(who)) return `${who.name} is on no mastery.`;
            setChosen(who, { overhead: 'mastery' });
          } else {
            const skill = value.replace(/^skill:/, '');
            if (!overheadSkill(who, skill))
              return `A skill's overhead title is for one above 90 in it.`;
            setChosen(who, { overhead: `skill:${skill}` });
          }
          break;
        }
        case 'subtitle': {
          // One at a time: a reward title goes, and the guild's title, for another.
          if (value === null) setChosen(who, { subtitle: 'none' });
          else if (value === 'guild') {
            if (!guildTitleOf(who)) return `${who.name} has no guild title.`;
            setChosen(who, { subtitle: 'guild' });
            who.save('displayGuildTitle', true);
          } else {
            const skill = value.replace(/^skill:/, '');
            if (!fame()?.skillTitle(who, skill)) return `${who.name} has no title of ${skill}.`;
            setChosen(who, { subtitle: `skill:${skill}` });
          }
          use<Collections>('collections')?.selectTitle(who, -1, true);
          break;
        }
      }
      announce(who, place, value, by);
      return undefined;
    }

    /** What the menu shows for someone at a step of it: plain values, read from them here. */
    function menuView(who: Being, view: View): TitlesMenuView {
      const place = view.place;
      const list =
        place && view.category && !view.clearing ? entries(who, place, view.category) : undefined;
      const picked = view.selected ? list?.find((one) => one.id === view.selected) : undefined;
      return {
        ...(place ? { place, categories: categories(who, place) } : {}),
        clearable: place !== undefined && place !== 'prefix' && hasTitle(who, place),
        clearing: view.clearing === true,
        ...(view.said ? { said: view.said } : {}),
        ...(list && !picked ? { selections: list } : {}),
        ...(picked ? { picked } : {}),
      };
    }

    function open(who: Being, view: View = {}): void {
      if (!sa() || !who.isPlayer) return;
      const place = view.place;
      titlesMenu(menuView(who, view)).showThen(who, (answer) => {
        const pressed = answer?.pressed;
        if (pressed === undefined || pressed === 'close') return;
        if (typeof pressed === 'object') {
          if ('place' in pressed) return open(who, { place: pressed.place });
          if ('category' in pressed)
            return open(who, { ...(place ? { place } : {}), category: pressed.category });
          return open(who, { ...view, selected: pressed.pick, clearing: false });
        }
        if (pressed === 'clear') return open(who, { ...(place ? { place } : {}), clearing: true });
        if (pressed === 'confirm clear' && place) {
          void choose(who, place, null);
          return open(who, { place, said: 1115037 }); // TITLE CLEARED
        }
        if (pressed === 'apply' && place && view.selected) {
          apply(who, place, view.selected);
          return open(who, { ...view, said: 1115036 }); // TITLE APPLIED
        }
      });
    }

    // One's own menu: the titles menu from Stygian Abyss; before it, from Age of Shadows (Publish 19), the champion
    // titles' toggle.
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!viewer.is(target) || !viewer.isPlayer) return [];
      if (sa()) return [{ cliloc: MENU_ENTRY, range: 0, run: () => open(viewer) }];
      if (viewer.dead || !engine.era.atLeast('aos')) return [];
      return [
        {
          cliloc: TOGGLE_ENTRY,
          range: 0,
          run: () => {
            const k = kept(viewer);
            viewer.tellCliloc(k.shown ? 1062419 : 1062418, undefined, { hue: 0x23 }); // You have chosen to hide / display your monster kill title.
            saveChampion(viewer, { ...k, shown: !k.shown });
          },
        },
      ];
    }

    function setChampion(
      who: Being,
      type: string,
      points: number,
      by?: string,
    ): string | undefined {
      if (!Number.isFinite(points) || points < 0) return 'Say the points: a number from 0.';
      const k = kept(who);
      if (type === 'harrower') {
        saveChampion(who, { ...k, harrower: Math.min(HARROWER_TITLES.length, Math.floor(points)) });
      } else {
        if (!CHAMPIONS[type])
          return `There is no champion spawn "${type}". They are: ${Object.keys(CHAMPIONS).join(', ')}, or harrower.`;
        saveChampion(who, {
          ...k,
          points: { ...k.points, [type]: Math.floor(points) },
          changed: { ...k.changed, [type]: Date.now() },
        });
      }
      engine.announce('titles.champion', { ...engine.describe(who), type, by: by ?? null });
      return undefined;
    }

    provide('titles', {
      championKill,
      harrowerSlain,
      championTitles,
      paperdoll,
      guildOverhead,
      guildSubtitle,
      open: (who: Being) => open(who),
      choose,
      setChampion,
      menu,
      describe(who: Being | undefined, saved: Readonly<Record<string, unknown>>) {
        const k = kept(saved);
        const chosen = (saved['titles'] as Chosen | undefined) ?? {};
        return {
          champion: {
            points: { ...(k.points ?? {}) },
            harrower: k.harrower ?? 0,
            shown: showsTitle(k),
            titles: championTitles(saved),
          },
          menu: sa(),
          chosen: {
            prefix: chosen.prefix ?? null,
            skill: chosen.skill ?? null,
            champion: chosen.champion ?? null,
            overhead: chosen.overhead ?? null,
            subtitle: chosen.subtitle ?? null,
          },
          paperdoll: who ? (use<{ title(who: Being): string }>('fame')?.title(who) ?? null) : null,
          spawns: Object.keys(CHAMPIONS),
          // What may be chosen in each place now, as the menu offers it: each `value` as choose takes
          // it, with its `words`. Null when they are not in the game or before Stygian Abyss.
          offered: who && sa() ? offeredTo(who) : null,
        };
      },
    } satisfies Titles & Record<string, unknown>);
  },
  "Titles: a champion's titles, and from Stygian Abyss the titles menu, which chooses the paperdoll's prefix and suffix, the overhead name and the subtitle.",
);
