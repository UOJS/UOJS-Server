import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import '../src/scripting/own-packages.ts';
import { ClientMetrics, loadMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import type { Being } from '../src/scripting/index.ts';
import {
  button,
  checkPreview,
  column,
  divider,
  grid,
  item,
  itemBox,
  previewSets,
  progress,
  row,
  spacer,
  text,
  themes,
  type Laid,
} from '../scripts/game/_ui/index.ts';
import type { Achievements, GoalRow, TitleStanding } from '../scripts/game/games/_achievements.ts';
import type { Progression, UpgradeRow, WareRow } from '../scripts/game/games/_progression.ts';
import type { Seasons } from '../scripts/game/games/_seasons.ts';
import {
  PRESSES,
  choices,
  championsLine,
  figuresTable,
  fittedPicture,
  gateFrame,
  goalsMet,
  goalsPage,
  goalsPiece,
  hallLines,
  hallRows,
  hudFrame,
  pageAnswers,
  platePicture,
  rankTable,
  refundPiece,
  resultFrame,
  rewardsEarned,
  rewardsPiece,
  seasonHead,
  seasonStanding,
  seasonWords,
  shopPage,
  standingLine,
  titlesPiece,
  upgradesPiece,
  waresPiece,
  type GatePage,
  type PagesGame,
  type Presses,
  type SeasonStanding,
} from '../scripts/game/games/_pages.ts';
import { testMetrics } from './support/test-metrics.ts';
import { clientFolder } from './support/ui-checks.ts';
import { checkWindowPreview } from '../src/admin/window-checks.ts';
import { ClientArt } from '../src/world/client-art.ts';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as gem from '../../hosting/sample-scripts/gem-rush/_windows.ts';
import {
  DUST,
  GEMS,
  REWARDS as GEM_REWARDS,
  SHRINE,
} from '../../hosting/sample-scripts/gem-rush/_data.ts';
import * as surv from '../../hosting/sample-scripts/britannian-survivors/_windows.ts';
import { WARES as SURV_WARES } from '../../hosting/sample-scripts/britannian-survivors/_data.ts';
import { clock } from '../scripts/game/games/_words.ts';
import * as siege from '../../hosting/sample-scripts/siege-of-the-keep/_windows.ts';
import {
  DEFENCES,
  KEEPS,
  LAST_WAVE,
  MODES as SIEGE_MODES,
  REWARDS as SIEGE_REWARDS,
  UPGRADES as SIEGE_UPGRADES,
} from '../../hosting/sample-scripts/siege-of-the-keep/_data.ts';

/**
 * Pages (games/_pages.ts): the parts of a game's windows the library draws. Each game's windows are
 * drawn again here from the pages, with the options that game would give them, and must be the very
 * same windows as the game's own: the same parts at the same places (`canvas`), and the same
 * buttons standing for the same values. That is the map the games' move onto the pages follows.
 * The pages' own previews are laid out without a fault in every theme.
 */

let was: ClientMetrics | undefined;
before(() => void (was = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(was));

/** Two windows the same: every part the client is sent, and what each button stands for. */
function same(theirs: Laid<unknown>, ours: Laid<unknown>, what: string): void {
  assert.deepEqual(ours.canvas(), theirs.canvas(), `${what}: the parts`);
  assert.deepEqual(
    [...ours.buttonValues()],
    [...theirs.buttonValues()],
    `${what}: what the buttons stand for`,
  );
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const gemClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// ---- Gem Rush -----------------------------------------------------------------------------------

describe('Gem Rush, from the pages', () => {
  type Press = gem.GatePress;
  const pages = (page: gem.GatePage): GatePage<Press>[] =>
    (
      [
        ['rush', 'The rush'],
        ['shop', 'Shop'],
        ['goals', 'Goals'],
      ] as const
    ).map(([key, label]) => ({ value: { page: key }, label, chosen: key === page }));
  const frame = (
    page: gem.GatePage,
    dust: number,
    ...content: Parameters<typeof column<Press>>[1][]
  ) =>
    gateFrame<Press>(
      {
        title: 'Gem Rush',
        width: 560,
        gap: 'm',
        kind: gem.KIND_GATE,
        theme: gem.RUSH,
        pages: {
          at: 'foot',
          items: pages(page),
          lead: [
            item(DUST.graphic, { box: [30, 24], hue: DUST.hue }),
            text(`Gem dust: ${dust}`, { tone: 'lit', width: 'grow' }),
          ],
        },
      },
      ...content,
    );

  const upgrades: UpgradeRow[] = [
    {
      key: 'sands',
      name: 'Slow Sands',
      about: 'Ten seconds more a rank.',
      graphic: 0x1810,
      rank: 1,
      most: 3,
      cost: 400,
    },
    {
      key: 'reach',
      name: 'Long Arms',
      about: 'Take up gems a step further off.',
      graphic: 0x13c6,
      rank: 0,
      most: 1,
      cost: 300,
    },
    {
      key: 'fortune',
      name: 'Fortune',
      about: 'More gems.',
      graphic: 0x0eed,
      hue: 0x0501,
      rank: 1,
      most: 1,
      cost: null,
    },
    { key: 'plain', name: 'No Picture', about: 'None.', rank: 0, most: 2, cost: 2000 },
  ];
  const wares: WareRow[] = [
    {
      key: 'cloak',
      name: 'A Cloak',
      describe: 'Worn for its looks.',
      graphic: 0x1515,
      hue: 0x0482,
      price: 150,
      count: 2,
    },
    { key: 'lamp', name: 'A Lamp', describe: 'Carried.', graphic: 0x0a25, price: 900, count: 0 },
    { key: 'bare', name: 'A Bare Thing', price: 10, count: 1 },
  ];
  const shop = (dust: number) =>
    frame(
      'shop',
      dust,
      shopPage<Press>(
        { balance: dust, upgrades, wares },
        {
          words: {
            intro: 'Every rush brings gem dust, as much as its season points. Spend it here.',
            upgrades: 'Bought a rank at a time, and kept for every rush after.',
            wares: 'Worn or carried for their looks alone. Buy as many as you like.',
          },
          cost: { look: 'small', label: (cost) => `${cost} dust` },
        },
      ),
    );

  test('the shop', () => {
    for (const dust of [0, 350, 5000])
      same(
        gem.gateWindow({ page: 'shop', dust, shop: { upgrades, wares } }),
        shop(dust),
        `the shop with ${dust}`,
      );
  });

  const goals: GoalRow[] = [
    {
      key: 'a',
      name: 'Prospector',
      needs: 'Find 500 in all.',
      graphic: 0x0e76,
      hue: 0x0489,
      done: 214,
      of: 500,
      open: false,
    },
    { key: 'b', name: 'Quick Hands', needs: 'Find 60 in one rush.', done: 63, of: 60, open: true },
  ];
  const titles: TitleStanding[] = [
    { key: 'a', title: 'the Prospector', needs: 'Find 500 in all.', earned: false },
    { key: 'b', title: 'the Quick', needs: 'Find 60 in one rush.', earned: true },
    { key: 'c', title: 'the Shrinekeeper', needs: 'Hold a shrine.', earned: true },
  ];
  test('the goals and titles', () => {
    for (const wearing of [null, 'b', 'c'])
      same(
        gem.gateWindow({ page: 'goals', dust: 240, goals: { goals, titles, wearing } }),
        frame(
          'goals',
          240,
          goalsPage<Press>(
            { goals, titles, wearing },
            { words: { goals: 'Met over every rush, not in one.' } },
          ),
        ),
        `the goals, wearing ${wearing}`,
      );
  });

  /** The rush's page as the game lays it, the Halls, the season and the rewards the pages'. */
  const rushPage = (view: gem.RushView) =>
    column<Press>(
      { gap: 'm', width: 'grow' },
      text(
        `Gems lie about a field, and more come as they are found. Walk over one to pick it up. You have ${gemClock(view.seconds)} to find all you can, alone or with a party of up to four.`,
        { wrap: true },
      ),
      row(
        { gap: 's', align: 'center' },
        GEMS.map((one) => item(one.graphic, { box: [36, 30] })),
      ),
      text(
        GEMS.map((one) => `${one.name.replace(/^(an?|a piece of) /, '')} ${one.worth}`).join(', '),
        { tone: 'muted', size: 'small', wrap: true },
      ),
      view.events.map((line) => text(line, { tone: 'lit', size: 'small', wrap: true })),
      divider(),
      text(
        [
          view.record.runs === 0
            ? 'You have not rushed yet.'
            : `${plural(view.record.runs, 'rush', 'rushes')}, gems worth ${view.record.found} in all, ${view.record.best} at best.`,
          view.matches.wins + view.matches.losses + view.matches.draws > 0 &&
            `Versus: ${view.matches.wins} won, ${view.matches.losses} lost, ${view.matches.draws} drawn.`,
        ]
          .filter(Boolean)
          .join(' '),
        { wrap: true },
      ),
      row(
        { gap: 'l', width: 'grow', align: 'start' },
        hallLines(
          'The Hall',
          view.hall,
          (entry) =>
            `${entry.place}. ${entry.names.join(', ')}: ${entry.score}${entry.level ? ` (${entry.level})` : ''}`,
        ),
        hallLines(
          'Versus',
          view.matchHall,
          (entry) =>
            `${entry.place}. ${entry.sides.map((side) => `${side.name} ${side.score}`).join(' to ')}: ${entry.sides[0]!.names.join(', ')}`,
          { empty: 'No match won yet.' },
        ),
      ),
      text(
        view.week
          ? `This week's best: ${view.week.names.join(', ')}, ${view.week.score}.`
          : 'Nobody has rushed this week yet.',
        { tone: 'muted', size: 'small', crop: true, width: 'grow' },
      ),
      text(`The season of ${view.season.name}`, { tone: 'heading' }),
      seasonWords(view.season, { empty: 'Nobody has found anything yet.' }),
      text('Rewards', { tone: 'heading' }),
      rewardsPiece<Press>(
        GEM_REWARDS.map((reward) => {
          const mine = view.rewards.find((r) => r.key === reward.key);
          return {
            key: reward.key,
            name: reward.name,
            needs: reward.needs,
            graphic: reward.graphic,
            hue: reward.hue,
            earned: mine?.earned === true,
            again: mine?.again === true,
          };
        }),
      ),
      view.underWay.length > 0 && text('Under way', { tone: 'heading' }),
      view.underWay.length > 0 &&
        column(
          { gap: 'xs', width: 'grow' },
          view.underWay.map((one) =>
            row(
              { gap: 's', align: 'center', width: 'grow' },
              text(`Field ${one.field}: ${one.names.join(', ')}, ${gemClock(one.seconds)} left`, {
                size: 'small',
                crop: true,
                width: 'grow',
              }),
              button<Press>({ watch: one.field }, { look: 'small', label: 'Watch' }),
            ),
          ),
        ),
      divider(),
      !view.barred &&
        text(
          [
            view.levels.length > 1 && view.level.words,
            view.goal,
            view.shrine &&
              `The Shrine: find gems, then hold the shrine in the field's middle ${SHRINE.hold} seconds for twice the points.`,
          ]
            .filter(Boolean)
            .join(' '),
          { tone: 'muted', size: 'small', wrap: true },
        ),
      view.barred !== undefined && text(view.barred, { tone: 'muted', wrap: true }),
      row(
        { gap: 's', width: 'grow', align: 'center' },
        !view.barred && view.party.length > 0
          ? text(
              `Called along: ${view.party.join(', ')}.${view.versus ? ' Versus: two sides race, at the plain rush.' : ''}`,
              { tone: 'muted', size: 'small', wrap: true, width: 'grow' },
            )
          : spacer({ width: 'grow' }),
        !view.barred &&
          button<Press>('begin', {
            look: 'okay',
            label: view.level.level > 0 ? `Begin ${view.level.name}` : 'Begin',
          }),
        !view.barred && view.versus && button<Press>('versus', { look: 'small', label: 'Versus' }),
      ),
    );
  test('the rush page: its Halls, season and rewards', () => {
    // A rush page of the plain rush only, no line and no Shrine: the parts of it the game draws
    // itself for those are left out of the views here.
    const view: gem.RushView = {
      name: 'Iolo',
      seconds: 120,
      record: { runs: 6, found: 214, best: 63 },
      matches: { wins: 2, losses: 1, draws: 0 },
      level: { level: 0, name: 'The plain rush', words: 'Every gem.' },
      levels: [{ level: 0, name: 'The plain rush' }],
      shrine: false,
      versus: true,
      party: ['Shamino'],
      hall: [
        { place: 1, names: ['Iolo', 'Shamino'], score: 147, level: 'Level 1' },
        { place: 2, names: ['Dupre'], score: 71, level: '' },
      ],
      matchHall: [
        {
          place: 1,
          sides: [
            { name: 'Ruby', names: ['Iolo', 'Dupre'], score: 41 },
            { name: 'Sapphire', names: ['Shamino'], score: 33 },
          ],
        },
      ],
      rewards: [
        { key: 'prospector', earned: true, again: false },
        { key: 'gemcutter', earned: true, again: true },
      ],
      underWay: [{ field: 2, names: ['Dupre', 'Katrina'], seconds: 74 }],
      week: { names: ['Dupre'], score: 71 },
      season: {
        name: 'December 2026',
        days: 1,
        left: 86400,
        top: [
          { place: 1, name: 'Dupre', points: 412, runs: 9, mine: false, bests: {} },
          { place: 2, name: 'Iolo', points: 380, runs: 8, mine: false, bests: {} },
        ],
        mine: { place: 7, points: 58, runs: 3 },
        last: {
          name: 'November 2026',
          champions: [
            { place: 1, name: 'Shamino', points: 530 },
            { place: 2, name: 'Iolo', points: 471 },
          ],
        },
      },
      events: ['Double season points until Friday.'],
    };
    const empty: gem.RushView = {
      ...view,
      record: { runs: 0, found: 0, best: 0 },
      matches: { wins: 0, losses: 0, draws: 0 },
      versus: false,
      party: [],
      hall: [],
      matchHall: [],
      rewards: [],
      underWay: [],
      season: { name: 'December 2026', days: 12, left: 12 * 86400, top: [] },
      events: [],
    };
    for (const one of [view, empty, { ...view, barred: 'Every field is taken: try again soon.' }])
      same(
        gem.gateWindow({ page: 'rush', dust: 30, rush: one }),
        frame('rush', 30, rushPage(one)),
        `the rush page, ${one.hall.length}`,
      );
  });

  test('the rush, while it runs', () => {
    const views: gem.HudView[] = [
      {
        phase: { line: 'Find all you can: 1:27', bar: { value: 87, max: 120 } },
        found: 23,
        score: 23,
        party: [],
        blessing: 'Long Arms',
      },
      { level: 'Level 2', found: 3, score: 3, party: [], bonus: 'Season points ×2' },
      {
        phase: { line: 'x', bar: null },
        sides: [
          { name: 'Ruby', score: 31, mine: true },
          { name: 'Sapphire', score: 24, mine: false },
        ],
        found: 18,
        score: 55,
        party: [{ name: 'Shamino', found: 13 }],
      },
      { shrine: 'holding', found: 27, score: 52, party: [{ name: 'Shamino', found: 25 }] },
    ];
    for (const view of views)
      same(
        gem.hudWindow(view),
        hudFrame<'give up'>(
          {
            width: 260,
            kind: gem.KIND_HUD,
            theme: gem.RUSH,
            title: view.sides ? 'Versus' : view.shrine ? 'The Shrine' : (view.level ?? 'Gem Rush'),
            right: text(`${view.found} found`, { tone: 'lit' }),
            giveUp: 'give up',
            ...(view.phase ? { phase: view.phase } : {}),
          },
          view.sides &&
            text(view.sides.map((side) => `${side.name} ${side.score}`).join(' to '), {
              tone: 'lit',
            }),
          view.sides &&
            text(`You are ${view.sides.find((side) => side.mine)?.name ?? 'on no side'}.`, {
              tone: 'muted',
              size: 'small',
            }),
          view.party.length > 0 &&
            column(
              { gap: 'xs' },
              !view.sides && text(`The party: ${view.score}`, { size: 'small' }),
              view.party.map((one) =>
                text(`${one.name}: ${one.found}`, { tone: 'muted', size: 'small', crop: true }),
              ),
            ),
          view.bonus !== undefined && text(view.bonus, { tone: 'lit', size: 'small' }),
          view.blessing !== undefined &&
            text(`Blessed: ${view.blessing}`, { tone: 'muted', size: 'small' }),
          text(
            view.shrine === 'holding'
              ? "Stand at the shrine in the field's middle."
              : view.shrine === 'finding'
                ? 'Walk over a gem to pick it up. The shrine comes after.'
                : 'Walk over a gem to pick it up.',
            { tone: 'muted', size: 'small', wrap: true },
          ),
        ),
        `the rush: ${view.found}`,
      );
  });

  test('the reckoning', () => {
    const views: gem.ResultView[] = [
      {
        headline: 'finished',
        found: 31,
        score: 98,
        party: 3,
        place: 1,
        best: false,
        rewards: [],
        points: 62,
        dust: 62,
        bonus: 'Season points ×2',
      },
      {
        headline: 'finished',
        found: 63,
        score: 63,
        party: 1,
        best: true,
        rewards: ['gemcutter'],
        points: 63,
        dust: 63,
      },
      {
        headline: 'finished',
        found: 38,
        score: 38,
        party: 1,
        best: false,
        rewards: [],
        shrine: 'held',
        goals: ['Keeper of the Shrine'],
        titles: ['Shrinekeeper'],
      },
      { headline: 'gave up', found: 4, score: 4, party: 1, best: false, rewards: [] },
    ];
    for (const view of views)
      same(
        gem.resultWindow(view),
        resultFrame<'okay'>(
          {
            title: 'Gem Rush',
            width: 320,
            kind: gem.KIND_RESULT,
            theme: gem.RUSH,
            headline:
              view.headline === 'finished'
                ? 'Time is up.'
                : view.headline === 'gave up'
                  ? 'You gave up the rush.'
                  : 'The rush was ended.',
            done: 'okay',
          },
          view.level !== undefined && text(view.level, { tone: 'muted', size: 'small' }),
          text(
            view.versus
              ? `You found gems worth ${view.found}.`
              : view.party > 1
                ? `You found gems worth ${view.found}; the party ${view.score}.`
                : `You found gems worth ${view.found}.`,
            { wrap: true },
          ),
          view.shrine !== undefined &&
            text(
              view.shrine === 'held'
                ? "The shrine was held: the rush's points are doubled."
                : 'The shrine was not held in time.',
              { tone: view.shrine === 'held' ? 'lit' : 'muted', wrap: true },
            ),
          view.place !== undefined && text(`Place ${view.place} in the Hall.`, { tone: 'lit' }),
          view.best && text('Your best rush yet.', { tone: 'lit' }),
          view.points !== undefined &&
            text(
              `${plural(view.points, 'season point')}${view.bonus ? ` (${view.bonus})` : ''}${view.dust !== undefined ? `, and ${view.dust} gem dust` : ''}.`,
              { tone: 'muted', size: 'small', wrap: true },
            ),
          goalsMet(view.goals ?? [], view.titles ?? []),
          rewardsEarned(
            view.rewards.map((key) => {
              const reward = GEM_REWARDS.find((r) => r.key === key)!;
              return { name: reward.name, graphic: reward.graphic, hue: reward.hue };
            }),
          ),
        ),
        `the reckoning: ${view.found}`,
      );
    assert.ok(SHRINE.hold > 0);
  });
});

// ---- Britannian Survivors -----------------------------------------------------------------------

describe('Britannian Survivors, from the pages', () => {
  type Press = surv.GatePress;
  const GOLD = { color: '#c89a2a' } as const;
  const RED = { color: '#b01c1c' } as const;
  const BLUE = { color: '#2a62c8' } as const;
  const TRACK = { color: '#4a3a34' } as const;
  const PLATE = { color: '#a89a84' } as const;
  const shown = fittedPicture(PLATE);
  const plate = platePicture(PLATE, 10);
  const presses: Partial<Presses<Press>> = {
    buy: (key) => ({ buy: key }) as Press,
    ware: (key) => ({ ware: key }),
    unlock: (key) => ({ unlock: key }),
    take: (key) => ({ take: key }) as Press,
    wear: (key) => ({ title: key ?? '' }),
    turn: (page) => ({ page }),
  };
  const PAGES: readonly (readonly [surv.Page, string])[] = [
    ['gate', 'The Gate'],
    ['upgrades', 'Upgrades'],
    ['unlocks', 'Unlocks'],
    ['wares', 'Wares'],
    ['grimoire', 'Grimoire'],
    ['mastery', 'Mastery & titles'],
    ['rewards', 'Rewards'],
    ['hall', 'Hall of Survivors'],
    ['help', 'How to survive'],
  ];
  const badges = { rewards: 1, unlocks: 2 } as const;
  const frame = (
    page: surv.Page,
    shards: number,
    ...content: Parameters<typeof column<Press>>[1][]
  ) =>
    gateFrame<Press>(
      {
        title: 'Britannian Survivors',
        width: 680,
        height: 690,
        gap: 'm',
        kind: surv.KIND_MENU,
        theme: surv.SURVIVORS,
        header: row(
          { gap: 's', align: 'center', width: 'grow' },
          item(0x0e79, { box: [32, 28], hue: 0x0501 }),
          text('Soul shards', { tone: 'muted' }),
          text(shards.toLocaleString('en-US'), { tone: 'gold', size: 'big' }),
        ),
        pages: {
          at: 'rail',
          width: 150,
          items: PAGES.map(([key, label]) => ({
            value: { tab: key },
            label: (badges as Partial<Record<surv.Page, number>>)[key]
              ? `${label} (${(badges as Partial<Record<surv.Page, number>>)[key]})`
              : label,
            chosen: key === page,
          })),
        },
      },
      ...content,
    );

  test('upgrades, over pages, and the refund', () => {
    const rows = [
      {
        key: 'might',
        name: 'Might',
        about: 'Weapons harm 5% more a rank.',
        graphic: 0x1f0b,
        rank: 2,
        most: 5,
        cost: 300,
      },
      {
        key: 'armour',
        name: 'Armour',
        about: 'Less harm taken.',
        graphic: 0x13bb,
        rank: 3,
        most: 3,
        cost: 900,
      },
      {
        key: 'greed',
        name: 'Greed',
        about: 'More soul shards.',
        graphic: 0x0eed,
        rank: 0,
        most: 5,
        cost: 2000,
      },
    ] as const;
    for (const [shards, spent, page] of [
      [640, 1200, 0],
      [0, 0, 0],
      [5000, 300, 1],
    ] as const)
      same(
        surv.upgradesWindow({
          shards,
          page,
          spent,
          badges,
          rows: rows as unknown as surv.UpgradesView['rows'],
        }),
        frame(
          'upgrades',
          shards,
          text('Bought once, kept for every run after.', { tone: 'muted', wrap: true }),
          upgradesPiece<Press>(
            rows.map((one) => ({ ...one, cost: one.rank >= one.most ? null : one.cost })),
            {
              look: 'list',
              balance: shards,
              presses,
              picture: shown,
              paging: { page, rowHeight: 52 },
              fill: GOLD,
              lit: 'gold',
              top: () => text('Done', { tone: 'good' }),
              cost: { tones: ['gold', 'muted'] },
            },
          ),
          refundPiece<Press>(spent, {
            presses,
            words: (n) =>
              `Give back every upgrade, and have the ${n.toLocaleString('en-US')} soul shards back.`,
          }),
        ),
        `upgrades with ${shards}`,
      );
  });

  test('unlocks, over pages', () => {
    const rows = [
      {
        key: 'u1',
        name: 'Slayer',
        needs: 'Slay 1,000.',
        unlocks: 'the Ninja',
        graphic: 0x1401,
        done: 420,
        of: 1000,
        open: false,
        price: 500,
      },
      {
        key: 'u2',
        name: 'Dawn',
        needs: 'See dawn.',
        unlocks: 'the Graveyard',
        graphic: 0x1f14,
        hue: 0x0485,
        done: 1,
        of: 1,
        open: true,
      },
      {
        key: 'u3',
        name: 'Secret',
        needs: 'Find it.',
        unlocks: 'a gift',
        graphic: 0x0e3b,
        done: 0,
        of: 1,
        open: false,
      },
    ];
    for (const shards of [100, 900])
      same(
        surv.unlocksWindow({ shards, page: 0, badges, rows }),
        frame(
          'unlocks',
          shards,
          text('What the fields hold back until you have earned it, or paid for it.', {
            tone: 'muted',
            wrap: true,
          }),
          goalsPiece<Press>(
            rows.map(({ unlocks, ...one }) => ({ ...one, about: unlocks })),
            {
              look: 'list',
              presses,
              picture: shown,
              lit: 'gold',
              balance: shards,
              cost: { tones: ['gold', 'muted'] },
              open: { words: 'Unlocked', tone: 'good' },
              paging: { page: 0, rowHeight: 64 },
              fills: { open: GOLD, not: RED },
            },
          ),
        ),
        `unlocks with ${shards}`,
      );
  });

  test('wares, as cards', () => {
    for (const shards of [0, 700, 99999])
      same(
        surv.waresWindow({ shards, badges }),
        frame(
          'wares',
          shards,
          text('Worn or kept for their looks alone. Buy as many as you like.', {
            tone: 'muted',
            wrap: true,
          }),
          waresPiece<Press>(
            SURV_WARES.map((ware) => ({
              key: ware.key,
              name: ware.name,
              graphic: ware.graphic,
              hue: ware.hue,
              price: ware.price,
              count: 0,
            })),
            {
              look: 'cards',
              balance: shards,
              presses,
              picture: shown,
              cost: { tones: ['gold', 'muted'] },
            },
          ),
        ),
        `wares with ${shards}`,
      );
  });

  test('rewards, as cards over pages', () => {
    const rows = Array.from({ length: 9 }, (_, i) => ({
      key: `r${i}` as surv.RewardsView['rows'][number]['key'],
      name: `Reward ${i}`,
      needs: `Do the ${i}th thing.`,
      graphic: [0x1515, 0x1f03, 0x0e76][i % 3]!,
      hue: 0x0480 + i,
      done: i < 3 ? 10 : i,
      of: 10,
      taken: i === 0,
      worn: true,
    }));
    for (const page of [0, 1, 5])
      same(
        surv.rewardsWindow({ shards: 640, badges, page, rows }),
        frame(
          'rewards',
          640,
          text(
            'Worn or set out, for looks alone, and counted over every run. Blessed, and marked with who earned them. One of each to an account; Reclaim brings yours back from wherever it is.',
            { tone: 'muted', wrap: true },
          ),
          rewardsPiece<Press>(
            rows.map((one) => ({ ...one, earned: one.done >= one.of })),
            {
              look: 'progress',
              presses,
              picture: plate,
              lit: 'gold',
              page,
              box: (graphics) => itemBox(graphics, { least: 44, most: 72 }),
              surfaces: { card: { color: '#1c1414' }, ready: { color: '#4a1c1c' } },
              fill: GOLD,
              track: TRACK,
            },
          ),
        ),
        `rewards, page ${page}`,
      );
  });

  test('the titles on the mastery page', () => {
    const titles: TitleStanding[] = Array.from({ length: 30 }, (_, i) => ({
      key: `t${i}`,
      title: `the ${i}th`,
      needs: '',
      earned: i % 3 !== 2,
    }));
    for (const wearing of [null, 't4', 't0']) {
      const earned = titles.filter((one) => one.earned);
      same(
        surv.masteryWindow({
          shards: 10,
          badges,
          callings: [],
          titles: earned.map((one) => ({
            key: one.key,
            title: one.title,
            worn: one.key === wearing,
          })),
          locked: 4,
        }),
        frame(
          'mastery',
          10,
          text(
            'Every minute survived as a calling grows its mastery. At five, it begins with its weapon a level higher.',
            { wrap: true, tone: 'muted' },
          ),
          grid({
            columns: [{ share: 1 }, { share: 1 }, { share: 1 }],
            gaps: ['s', 's'],
            width: 'grow',
          }),
          divider(),
          row(
            { gap: 's', align: 'center', width: 'grow' },
            text('Titles, worn after your name', { tone: 'heading', grow: 1 }),
            text('4 still to earn', { tone: 'muted', size: 'small' }),
          ),
          titlesPiece<Press>(titles, wearing, {
            look: 'choices',
            presses,
            most: 26,
            none: { label: 'No title', at: 'first', tone: 'muted' },
          }),
        ),
        `titles, wearing ${wearing}`,
      );
    }
  });

  test('the Hall, by tab', () => {
    const tabs = (mode: surv.HallTab) =>
      choices<Press>(
        (
          [
            ['dawn', 'Until Dawn'],
            ['endless', 'Endless'],
            ['weekly', 'Weekly'],
            ['rush', 'Gauntlet'],
            ['season', 'Season'],
          ] as const
        ).map(([key, label]) => ({ value: { hall: key }, label, chosen: key === mode })),
        { row: { gap: 'm' } },
      );
    const rows: surv.HallView['rows'] = [
      {
        place: 1,
        name: 'Iolo',
        calling: 'Mage',
        stage: 'The Graveyard',
        seconds: 1200,
        kills: 2140,
        level: 31,
        party: 2,
        dawn: true,
        heat: 2,
      },
      {
        place: 2,
        name: 'Dupre',
        calling: 'Paladin',
        seconds: 802,
        kills: 912,
        level: 22,
        party: 1,
        dawn: false,
        bosses: 3,
      },
    ];
    for (const mode of ['dawn', 'rush', 'endless'] as const)
      for (const shown of [rows, []])
        same(
          surv.hallWindow({ shards: 5, badges, mode, rows: shown }),
          frame(
            'hall',
            5,
            tabs(mode),
            rankTable<(typeof rows)[number], Press>(shown, {
              columns: [
                {
                  track: 24,
                  head: '',
                  cell: (_one, i) => text(`${i + 1}.`, { tone: i < 3 ? 'gold' : 'muted' }),
                },
                {
                  track: { share: 1 },
                  head: 'Survivor',
                  cell: (one) =>
                    text(
                      `${one.name} the ${one.calling}${one.party > 1 ? ` and ${one.party - 1}` : ''}`,
                      {
                        crop: true,
                        width: 'grow',
                        tone: one.dawn ? 'gold' : 'body',
                      },
                    ),
                },
                {
                  track: 'fit',
                  head: mode === 'rush' ? 'Bosses' : 'Field',
                  cell: (one) =>
                    mode === 'rush'
                      ? text(`${one.bosses ?? 0}`, { tone: one.dawn ? 'gold' : 'muted' })
                      : text(one.stage ?? 'The Meadow', { tone: 'muted' }),
                },
                {
                  track: 'fit',
                  head: mode === 'rush' ? 'Time' : 'Lasted',
                  cell: (one) =>
                    text(`${clock(one.seconds)}${(one.heat ?? 0) > 0 ? `, heat ${one.heat}` : ''}`),
                },
                {
                  track: 'fit',
                  head: 'Slain',
                  cell: (one) => text(one.kills.toLocaleString('en-US')),
                },
                { track: 'fit', head: 'Level', cell: (one) => text(String(one.level)) },
              ],
              gaps: ['m', 's'],
              empty: text('Nobody has a run here yet.', { tone: 'muted' }),
            }),
            mode === 'rush'
              ? text('The most bosses first; as many, the quickest. Gold: run to its end.', {
                  tone: 'muted',
                  wrap: true,
                  width: 'grow',
                })
              : mode !== 'endless' && text('Gold: survived until dawn.', { tone: 'muted' }),
          ),
          `the Hall, ${mode}, ${shown.length}`,
        );
  });

  test('the run, while it runs', () => {
    const loadout: surv.Loadout = {
      weapons: [{ name: 'Magic Arrow', graphic: 0x1f32, level: 8, most: 8, ready: true }],
      gifts: [{ name: 'Haste', graphic: 0x1f35, level: 2, most: 5 }],
      arcana: [],
      mostWeapons: 4,
      mostGifts: 4,
      mostArcana: 0,
    };
    const base: surv.HudView = {
      stage: 'The Graveyard',
      seconds: 452,
      lasts: 1200,
      level: 14,
      experience: 61,
      need: 135,
      health: 128,
      healthMax: 160,
      kills: 523,
      foes: 88,
      held: 0,
      loadout,
      combo: 12,
      downed: false,
      choosing: [],
      companions: [{ name: 'Dupre', health: 30, healthMax: 100, downed: false }],
    };
    for (const view of [
      base,
      { ...base, heat: 2, bonus: 'Soul shards ×2', first: true, downed: true },
    ])
      same(
        surv.hudWindow(view),
        hudFrame<'give up'>(
          {
            width: 360,
            kind: surv.KIND_HUD,
            theme: surv.SURVIVORS,
            title: `${clock(view.seconds)} / ${clock(view.lasts!)}`,
            right: [
              (view.heat ?? 0) > 0 && text(`Heat ${view.heat}`, { tone: 'gold' }),
              text(`Level ${view.level}`, { tone: 'gold' }),
            ],
            foot: [
              text(view.first ? `${view.stage}: a first night` : view.stage, {
                tone: 'muted',
                size: 'small',
                crop: true,
                width: 'grow',
              }),
              view.bonus !== undefined && text(view.bonus, { tone: 'gold', size: 'small' }),
            ],
            giveUp: 'give up',
          },
          progress(view.experience, view.need, { label: 'percent', width: 'grow', fill: BLUE }),
          progress(Math.ceil(view.health), view.healthMax, {
            label: view.downed ? 'Fallen' : `${Math.ceil(view.health)} / ${view.healthMax}`,
            width: 'grow',
            fill: RED,
          }),
          row(
            { gap: 'm', align: 'center', width: 'grow' },
            item(0x1ae0, { box: [20, 18] }),
            text(view.kills.toLocaleString('en-US'), { tone: 'muted' }),
            view.combo >= 10 && text(`${view.combo} in a row`, { tone: 'gold' }),
            spacer({ width: 'grow' }),
            text(`The horde ${view.foes}`, { tone: 'muted' }),
          ),
          surv.loadoutPanel(view.loadout),
          view.companions.map((one) =>
            row(
              { gap: 's', align: 'center', width: 'grow' },
              text(one.name, { crop: true, width: 90, size: 'small' }),
              progress(Math.ceil(one.health), one.healthMax, {
                label: one.downed ? 'Fallen' : 'percent',
                width: 'grow',
                fill: RED,
              }),
            ),
          ),
          view.downed &&
            text('You have fallen. A companion beside you for three seconds raises you.', {
              wrap: true,
              tone: 'heading',
            }),
        ),
        `the run, heat ${view.heat ?? 0}`,
      );
  });

  test('the reckoning', () => {
    const base: surv.ResultView = {
      outcome: 'dawn',
      mode: 'dawn',
      stage: 'The Meadow',
      seconds: 1200,
      level: 31,
      kills: 2140,
      teamKills: 5602,
      bestCombo: 212,
      weapons: [],
      mastery: { calling: 'Mage', graphic: 0x0e3b, level: 3, rose: true, minutes: 80, next: 120 },
      tally: [
        ['Dawn', 300],
        ['Kills', 214],
      ],
      shards: 514,
      totalShards: 4210,
      earned: ["The Survivor's Sash"],
      unlocked: [],
      best: true,
    };
    for (const view of [
      base,
      { ...base, outcome: 'fallen' as const, earned: [], best: false, first: true },
    ])
      same(
        surv.resultWindow(view),
        resultFrame<'okay'>(
          {
            title: `The reckoning: ${view.stage}${view.first ? ', a first night' : ''}`,
            width: 760,
            kind: surv.KIND_RESULT,
            theme: surv.SURVIVORS,
            headline:
              view.outcome === 'dawn'
                ? 'Dawn breaks over the field. You have survived!'
                : 'The horde has overrun you.',
            headlineTone: view.outcome === 'dawn' ? 'gold' : 'heading',
            wrap: true,
            at: 'header',
            more:
              view.first &&
              text(
                `That was a short night and a gentle horde. The full night awaits: ${view.fullMinutes ?? 20} minutes to dawn, and its dawn opens the fields beyond.`,
                { wrap: true, width: 'grow', tone: 'muted' },
              ),
            done: 'okay',
            doneLabel: 'Done',
            doneAt: 'footer',
            ...(view.earned.length > 0
              ? {
                  earned: text(`Earned: ${view.earned.join(', ')}. Take it at the gate.`, {
                    wrap: true,
                    tone: 'gold',
                    width: 'grow',
                  }),
                }
              : {}),
          },
          row(
            { gap: 'm', width: 'grow', align: 'start' },
            column(
              { gap: 'm', width: 'grow' },
              figuresTable(
                [
                  {
                    label: 'Survived',
                    value: clock(view.seconds) + (view.best ? ' (best!)' : ''),
                    valueProps: { tone: view.best ? 'gold' : 'body' },
                  },
                  { label: 'Level', value: String(view.level) },
                  { label: 'Slain by you', value: view.kills.toLocaleString('en-US') },
                  { label: 'Slain by all', value: view.teamKills.toLocaleString('en-US') },
                  { label: 'Kills in a row', value: view.bestCombo.toLocaleString('en-US') },
                  {
                    label: 'Mastery',
                    value: `${view.mastery.calling} ${view.mastery.level}${view.mastery.rose ? ', risen!' : ''}`,
                    valueProps: { tone: view.mastery.rose ? 'gold' : 'body' },
                  },
                ],
                { pairs: 2, label: { tone: 'muted' } },
              ),
            ),
            column(
              { gap: 'm', width: 290 },
              column(
                { gap: 'xs', width: 'grow', pad: 's', surface: 'inset' },
                figuresTable([
                  ...view.tally.map(([what, amount]) => ({
                    label: what,
                    value: `+${amount}`,
                    labelProps: { tone: 'muted' as const },
                  })),
                  {
                    label: 'Soul shards earned',
                    value: String(view.shards),
                    labelProps: { tone: 'heading' },
                    valueProps: { tone: 'gold' },
                  },
                  {
                    label: 'Soul shards held',
                    value: view.totalShards.toLocaleString('en-US'),
                    labelProps: { tone: 'muted' },
                  },
                ]),
              ),
            ),
          ),
        ),
        `the reckoning, ${view.outcome}`,
      );
  });

  test('the season: its head', () => {
    const head = seasonHead(
      { name: 'December 2026', days: 13, left: 12 * 86400 + 4 * 3600 },
      { gap: 's', crop: true, left: (view) => `${surv.leftWords(view.left)} left` },
    );
    const theirs = row(
      { gap: 's', align: 'center', width: 'grow' },
      text('The season of December 2026', { tone: 'heading', grow: 1, crop: true }),
      text('12 days, 4 hours left', { tone: 'muted', size: 'small' }),
    );
    same(frame('hall', 1, theirs), frame('hall', 1, head), 'the season head');
  });
});

// ---- Siege of the Keep --------------------------------------------------------------------------

describe('Siege of the Keep, from the pages', () => {
  type Press = siege.GatePress;
  const GOLD = { color: '#c89a2a' } as const;
  const PLATE = { color: '#a8a292' } as const;
  const plate = platePicture(PLATE);
  const PAGES: readonly (readonly [siege.Page, string])[] = [
    ['keeps', 'The keeps'],
    ['upgrades', 'Upgrades'],
    ['hall', 'The Hall'],
    ['season', 'The season'],
    ['rewards', 'Rewards'],
    ['how', 'How to hold'],
    ['watch', 'Watch a siege'],
  ];
  const sieges = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'siege' : 'sieges'}`;
  const keeps = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'keep' : 'keeps'}`;
  const frame = (view: siege.GateView, ...content: Parameters<typeof column<Press>>[1][]) =>
    gateFrame<Press>(
      {
        title: 'Siege of the Keep',
        width: 640,
        height: 520,
        gap: 'm',
        kind: siege.KIND_GATE,
        theme: siege.SIEGE,
        header: row(
          { gap: 'm', align: 'center', width: 'grow' },
          item(0x0221, { box: [24, 30] }),
          text(view.name, { tone: 'heading', crop: true, width: 'grow' }),
          text(`${sieges(view.record.runs)} · ${keeps(view.record.held)} held`, { tone: 'muted' }),
          text(`${view.renown.toLocaleString('en-US')} renown`, { tone: 'gold' }),
        ),
        pages: {
          at: 'rail',
          width: 130,
          items: PAGES.map(([key, label]) => ({
            value: { page: key },
            label,
            chosen: key === view.page,
          })),
        },
      },
      ...content,
    );
  const season: SeasonStanding = {
    name: 'December 2026',
    days: 12,
    left: 12 * 86400,
    top: [
      { place: 1, name: 'Dupre', points: 1240, runs: 9, mine: false, bests: {} },
      { place: 2, name: 'Iolo', points: 980, runs: 7, mine: true, bests: {} },
      { place: 4, name: 'Shamino', points: 402, runs: 4, mine: false, bests: {} },
    ],
    mine: { place: 14, points: 1001, runs: 1 },
    last: {
      name: 'November 2026',
      champions: [
        { place: 1, name: 'Shamino', points: 1 },
        { place: 2, name: 'Dupre', points: 1 },
      ],
    },
  };
  const view = (more: Partial<siege.GateView>): siege.GateView => ({
    underWay: [],
    name: 'Iolo of Britain',
    page: 'keeps',
    renown: 135,
    chosen: 'crossroads',
    record: { runs: 7, held: 1, mostWaves: 20, endlessBest: 0, kills: 1843 },
    keeps: [],
    endless: true,
    party: [],
    hallTab: 'crossroads',
    hall: [],
    rewards: SIEGE_REWARDS.map((r, i) => ({ key: r.key, earned: i < 2, again: i === 1 })),
    wearing: SIEGE_REWARDS[0]!.key,
    upgrades: SIEGE_UPGRADES.map((u, i) => ({
      key: u.key,
      rank: i === 0 ? 2 : i === 1 ? u.costs.length : 0,
    })),
    defences: DEFENCES.filter((d) => d.unlock !== undefined).map((d, i) => ({
      key: d.key,
      open: i === 0,
    })),
    week: 'The Twin Bridges',
    season,
    events: [],
    ...more,
  });

  test('upgrades and the defences to open', () => {
    for (const renown of [0, 135, 100000]) {
      const v = view({ page: 'upgrades', renown });
      const short = (cost: number) => text(`${cost} renown`, { tone: 'muted', size: 'small' });
      same(
        siege.gateWindow(v),
        frame(
          v,
          text(
            `Renown comes of every siege, whatever its end: more for more waves, more on the harder keeps, and most for a keep held. ${renown.toLocaleString('en-US')} to spend. In a party, the leader's upgrades and defences hold.`,
            { tone: 'muted', size: 'small', wrap: true },
          ),
          upgradesPiece<Press>(
            SIEGE_UPGRADES.map((up) => {
              const rank = v.upgrades.find((u) => u.key === up.key)?.rank ?? 0;
              return {
                key: up.key,
                name: up.name,
                about: up.about,
                rank,
                most: up.costs.length,
                cost: up.costs[rank] ?? null,
              };
            }),
            {
              look: 'table',
              balance: renown,
              lit: 'gold',
              top: () => text('At its height', { tone: 'gold', size: 'small' }),
              cost: { look: 'small', label: (cost) => `Buy, ${cost}`, tones: null, short },
            },
          ),
          divider(),
          text('Defences to open', { tone: 'heading' }),
          goalsPiece<Press>(
            v.defences.map((one) => {
              const defence = DEFENCES.find((d) => d.key === one.key)!;
              return {
                key: one.key,
                name: defence.name,
                needs: defence.brief,
                done: 0,
                of: 1,
                open: one.open,
                price: defence.unlock ?? 0,
              };
            }),
            {
              look: 'plain',
              balance: renown,
              open: { words: 'Open', tone: 'gold', size: 'small' },
              cost: { label: (cost) => `Open, ${cost}`, tones: null, short },
            },
          ),
        ),
        `upgrades with ${renown}`,
      );
    }
  });

  test('the Hall, by tab', () => {
    const hall: siege.HallLine[] = [
      { place: 1, names: ['Iolo', 'Shamino'], waves: 20, lives: 20, seconds: 1312, held: true },
      { place: 4, names: ['Gwenno'], waves: 9, lives: 0, seconds: 640, held: false },
    ];
    const TABS: readonly (readonly [siege.HallTab, string])[] = [
      ...KEEPS.map((keep) => [keep.key, keep.name.replace(/^The /, '')] as const),
      ['endless', 'Endless'],
      ['week', 'This week'],
    ];
    const time = (seconds: number) =>
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    for (const hallTab of ['crossroads', 'endless', 'week'] as siege.HallTab[])
      for (const lines of [hall, []]) {
        const v = view({ page: 'hall', hallTab, hall: lines });
        const endless = hallTab === 'endless';
        same(
          siege.gateWindow(v),
          frame(
            v,
            choices<Press>(
              TABS.map(([key, label]) => ({
                value: { hall: key },
                label,
                chosen: key === hallTab,
              })),
              {
                grid: {
                  columns: [{ share: 1 }, { share: 1 }, { share: 1 }],
                  gaps: ['s', 'xs'],
                  width: 'grow',
                },
              },
            ),
            text(
              endless
                ? 'The endless siege: the most waves held, on any keep.'
                : hallTab === 'week'
                  ? `This week's keep, ${v.week}: its sieges since the week began, held first.`
                  : 'Held first, then the most waves, then the most lives left, then the quickest.',
              { tone: 'muted', size: 'small', wrap: true },
            ),
            rankTable<siege.HallLine, Press>(lines, {
              columns: [
                {
                  track: 28,
                  head: text('', { size: 'small' }),
                  cell: (line) =>
                    text(`${line.place}`, {
                      tone: line.place <= 3 ? 'gold' : 'muted',
                      size: 'small',
                    }),
                },
                {
                  track: { share: 1 },
                  head: 'Party',
                  cell: (line) => text(line.names.join(', '), { crop: true, size: 'small' }),
                },
                {
                  track: 64,
                  head: 'Waves',
                  cell: (line) =>
                    text(line.held && !endless ? 'Held' : `${line.waves}`, {
                      tone: line.held && !endless ? 'gold' : 'body',
                      size: 'small',
                    }),
                },
                {
                  track: 54,
                  head: 'Lives',
                  cell: (line) => text(`${line.lives}`, { size: 'small' }),
                },
                {
                  track: 50,
                  head: 'Time',
                  cell: (line) => text(time(line.seconds), { tone: 'muted', size: 'small' }),
                },
              ],
              head: { tone: 'heading', size: 'small' },
            }),
          ),
          `the Hall, ${hallTab}, ${lines.length}`,
        );
      }
  });

  test('the season', () => {
    for (const standing of [season, { ...season, top: [], last: undefined, mine: undefined }]) {
      const v = view({
        page: 'season',
        season: standing,
      });
      same(
        siege.gateWindow(v),
        frame(
          v,
          seasonHead(standing),
          text(
            'Points are the renown each earns from sieges this month. As it turns, the top three are named its champions to all.',
            { tone: 'muted', size: 'small', wrap: true },
          ),
          rankTable<SeasonStanding['top'][number], Press>(standing.top, {
            columns: [
              {
                track: 28,
                head: text('', { size: 'small' }),
                cell: (one) =>
                  text(`${one.place}`, { tone: one.place <= 3 ? 'gold' : 'muted', size: 'small' }),
              },
              {
                track: { share: 1 },
                head: 'Name',
                cell: (one) => text(one.name, { crop: true, size: 'small' }),
              },
              {
                track: 70,
                head: 'Points',
                cell: (one) => text(one.points.toLocaleString('en-US'), { size: 'small' }),
              },
              {
                track: 60,
                head: 'Sieges',
                cell: (one) => text(`${one.runs}`, { tone: 'muted', size: 'small' }),
              },
            ],
            head: { tone: 'heading', size: 'small' },
            empty: text('Nobody has earned renown this season yet.', { tone: 'muted' }),
          }),
          standingLine(standing, { tone: 'gold' }),
          spacer({ height: 'grow' }),
          championsLine(standing),
        ),
        `the season, ${standing.top.length}`,
      );
    }
  });

  test('rewards and the title worn', () => {
    for (const wearing of [null, SIEGE_REWARDS[0]!.key, SIEGE_REWARDS[1]!.key]) {
      const v = view({ page: 'rewards', wearing });
      const titles: TitleStanding[] = v.rewards.map((one) => {
        const reward = SIEGE_REWARDS.find((r) => r.key === one.key)!;
        return { key: one.key, title: reward.title, needs: reward.needs, earned: one.earned };
      });
      same(
        siege.gateWindow(v),
        frame(
          v,
          text('Rewards are worn or set out for their looks alone; each brings a title.', {
            tone: 'muted',
            size: 'small',
            wrap: true,
          }),
          rewardsPiece<Press>(
            v.rewards.map((one) => {
              const reward = SIEGE_REWARDS.find((r) => r.key === one.key)!;
              return { ...reward, earned: one.earned, again: one.again };
            }),
            {
              look: 'cards',
              picture: plate,
              box: itemBox(
                SIEGE_REWARDS.map((r) => r.graphic),
                { least: 36 },
              ),
              lit: 'gold',
            },
          ),
          titles.some((one) => one.earned) &&
            column(
              { gap: 's', width: 'grow' },
              text('The title worn after your name', { tone: 'heading' }),
              titlesPiece<Press>(titles, wearing, { look: 'choices', gaps: ['s', 'xs'] }),
            ),
        ),
        `rewards, wearing ${wearing}`,
      );
    }
  });

  test('the siege, while it runs', () => {
    const base: siege.HudView = {
      keep: 'The Twin Gates',
      mode: 'siege',
      wave: 4,
      lives: 14,
      livesMax: 20,
      gold: 640,
      building: { seconds: 12, bonus: 30 },
      coming: '12 giant rats',
      party: ['Dupre'],
      powers: [],
      rallied: 0,
      snared: 0,
    };
    const fighting: siege.HudView = {
      ...base,
      mode: 'endless',
      wave: 31,
      lives: 3,
      building: undefined,
      fighting: { onField: 12, toCome: 4 },
      party: [],
      rallied: 4,
      snared: 0,
    };
    const time = (seconds: number) =>
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    for (const hud of [base, fighting])
      same(
        siege.hudWindow(hud),
        hudFrame<siege.HudPress>(
          {
            width: 300,
            kind: siege.KIND_HUD,
            theme: siege.SIEGE,
            title:
              hud.mode === 'endless' || hud.wave > LAST_WAVE
                ? `Wave ${hud.wave}`
                : `Wave ${hud.wave} of ${LAST_WAVE}`,
            right: text(`${hud.gold.toLocaleString('en-US')} gold`, { tone: 'gold' }),
            foot: text(hud.keep, { tone: 'muted', size: 'small', crop: true, width: 'grow' }),
            giveUp: 'give up',
          },
          progress(hud.lives, hud.livesMax, {
            label: `${plural(hud.lives, 'life', 'lives')} left`,
            width: 'grow',
            fill: hud.lives <= hud.livesMax / 4 ? { color: '#a82424' } : GOLD,
          }),
          hud.building
            ? text(
                hud.wave === 0
                  ? `The first wave comes in ${time(hud.building.seconds)}`
                  : `The next wave comes in ${time(hud.building.seconds)}`,
                { tone: 'heading' },
              )
            : hud.fighting &&
                text(
                  hud.fighting.toCome > 0
                    ? `The horde: ${hud.fighting.onField} on the field, ${hud.fighting.toCome} to come`
                    : `The horde: ${hud.fighting.onField} left`,
                  { tone: 'heading' },
                ),
          text(`${hud.building ? 'Next' : 'Now'}: ${hud.coming}`, {
            tone: 'muted',
            size: 'small',
            wrap: true,
          }),
          hud.party.length > 0 &&
            text(`With you: ${hud.party.join(', ')}`, { tone: 'muted', size: 'small', wrap: true }),
          row(
            { gap: 'm', align: 'center', width: 'grow' },
            button<siege.HudPress>('build', { look: 'okay', label: 'Build' }),
            spacer({ width: 'grow' }),
            hud.building &&
              button<siege.HudPress>('call', { label: `Call it now (+${hud.building.bonus})` }),
          ),
          hud.fighting && row({ gap: 's', align: 'center', width: 'grow', justify: 'between' }),
          (hud.rallied > 0 || hud.snared > 0) &&
            text(
              [
                hud.rallied > 0 ? `Rallied ${hud.rallied}s` : '',
                hud.snared > 0 ? `Snared ${hud.snared}s` : '',
              ]
                .filter(Boolean)
                .join(' · '),
              { tone: 'gold', size: 'small' },
            ),
        ),
        `the siege, wave ${hud.wave}`,
      );
  });

  test('the reckoning', () => {
    const base: siege.ResultView = {
      headline: 'held',
      keep: 'The Crossroads Keep',
      mode: 'siege',
      waves: 20,
      lives: 14,
      kills: 1204,
      breaches: 6,
      built: 11,
      seconds: 1082,
      place: 2,
      best: true,
      rewards: [SIEGE_REWARDS[0]!.key],
      renown: 140,
      bonus: 'Renown ×2',
    };
    const time = (seconds: number) =>
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    for (const v of [
      base,
      {
        ...base,
        headline: 'fell' as const,
        rewards: [],
        place: undefined,
        best: false,
        bonus: undefined,
      },
    ])
      same(
        siege.resultWindow(v),
        resultFrame<'okay'>(
          {
            title: 'The reckoning',
            width: 380,
            gap: 's',
            kind: siege.KIND_RESULT,
            theme: siege.SIEGE,
            headline: v.headline === 'held' ? 'The keep is held!' : 'The keep has fallen.',
            at: 'header',
            more: text(`${v.keep}: ${SIEGE_MODES[v.mode].name.toLowerCase()}`, {
              tone: 'muted',
              size: 'small',
            }),
            done: 'okay',
            doneLabel: 'Okay',
            doneAt: 'end',
          },
          figuresTable([
            { label: 'Waves held', value: `${v.waves}`, valueProps: { tone: 'gold' } },
            { label: 'Lives left', value: `${v.lives}` },
            { label: 'Of the horde slain', value: v.kills.toLocaleString('en-US') },
            { label: 'Got into the keep', value: `${v.breaches}` },
            { label: 'Defences built', value: `${v.built}` },
            { label: 'Time', value: time(v.seconds), valueProps: { tone: 'muted' } },
            {
              label: v.bonus ? `Renown earned (${v.bonus})` : 'Renown earned',
              value: `+${v.renown.toLocaleString('en-US')}`,
              valueProps: { tone: 'gold' },
            },
          ]),
          (v.place !== undefined || v.best) &&
            text(
              [
                v.place !== undefined ? `Place ${v.place} in the Hall.` : '',
                v.best ? 'Your best there yet.' : '',
              ]
                .filter(Boolean)
                .join(' '),
              { tone: 'gold', wrap: true },
            ),
          rewardsEarned(
            v.rewards.map((key) => {
              const reward = SIEGE_REWARDS.find((r) => r.key === key)!;
              return {
                name: reward.name,
                graphic: reward.graphic,
                hue: reward.hue,
                words: `Yours, in your pack, with the title ${reward.title}.`,
              };
            }),
            {
              look: 'card',
              picture: plate,
              box: itemBox(
                SIEGE_REWARDS.map((r) => r.graphic),
                { least: 36 },
              ),
            },
          ),
        ),
        `the reckoning, ${v.headline}`,
      );
  });
});

// ---- the pages' own previews, answers and season ------------------------------------------------

describe("the pages' previews", () => {
  test('are laid out without a fault, in every theme', () => {
    const sets = previewSets().filter((one) => one.window.startsWith('games pages'));
    assert.equal(sets.length, 2);
    let laid = 0;
    const faults = sets.flatMap((set) =>
      set.previews.flatMap((one) =>
        [undefined, ...themes().map((t) => t.name)].flatMap((theme) => {
          laid++;
          const check = checkPreview(set.window, one.name, theme !== undefined ? { theme } : {});
          return check.findings
            .filter((f) => f.severity === 'error')
            .map((f) => `${set.window} / ${one.name} (${theme ?? 'its own'}): ${f.message}`);
        }),
      ),
    );
    assert.deepEqual(faults, []);
    assert.ok(laid >= 15 * 2, `${laid} laid out`);
  });
});

describe("the pages' previews, against the client's own fonts and art", () => {
  const CLIENT = clientFolder();
  test(
    'are laid out without a fault, in every theme',
    { skip: CLIENT ? false : 'no client folder' },
    () => {
      const before = useClientMetrics(
        loadMetrics(CLIENT!, join(tmpdir(), 'uojs-test-client-metrics.json')),
      );
      try {
        const assets = new ClientArt(CLIENT!);
        const faults = previewSets()
          .filter((one) => one.window.startsWith('games pages'))
          .flatMap((set) =>
            set.previews.flatMap((one) =>
              [undefined, ...themes().map((t) => t.name)].flatMap((theme) =>
                checkWindowPreview(set.window, one.name, {
                  assets,
                  ...(theme !== undefined ? { theme } : {}),
                })
                  .findings.filter((f) => f.severity === 'error')
                  .map((f) => `${set.window} / ${one.name} (${theme ?? 'its own'}): ${f.message}`),
              ),
            ),
          );
        assert.deepEqual(faults, []);
      } finally {
        useClientMetrics(before);
      }
    },
  );
});

describe("answering the pages' buttons", () => {
  const who = { serial: 7, name: 'Iolo', account: 'anna' } as unknown as Being;
  const did: string[] = [];
  const rows = {
    upgrades: [{ key: 'sands', name: 'Slow Sands', about: '', rank: 0, most: 3, cost: 10 }],
    unlocks: [{ key: 'gate', name: 'The Far Gate', done: 0, of: 1, open: false, price: 5 }],
    wares: [{ key: 'cloak', name: 'A Cloak', price: 3, count: 0 }],
    rewards: [{ key: 'pouch', name: 'A Pouch', needs: '', met: true, taken: false }],
  };
  let refundBack: number | string = 120;
  const shop = {
    rows: () => rows,
    buy: (_w: Being, key: string) => (
      did.push(`buy ${key}`),
      key === 'cloak' ? 'Too dear.' : undefined
    ),
    unlock: (_w: Being, key: string) => void did.push(`unlock ${key}`),
    takeReward: (_w: Being, key: string) => void did.push(`take ${key}`),
    refund: () => (did.push('refund'), refundBack),
  } as unknown as Progression;
  const deeds = {
    progress: () => [
      { key: 'slayer', name: 'Slayer', needs: '', done: 1, of: 9, open: false, price: 50 },
    ],
    buy: (_w: Being, key: string) => void did.push(`goal ${key}`),
    titlesOf: (): TitleStanding[] => [
      { key: 'quick', title: 'the Quick', needs: '', earned: true },
    ],
    wear: (_w: Being, key: string | null) => (did.push(`wear ${key}`), undefined),
  } as unknown as Achievements<object>;
  const g: PagesGame = {
    ownerOf: (one) => one.account ?? '',
    takeAgain: (_w, key) => (did.push(`again ${key}`), `Back: ${key}.`),
    spec: { rewards: { all: [{ key: 'crown' }] } },
  };

  test('through the blocks, in the library’s words', () => {
    const pages = pageAnswers(g, { progression: shop, achievements: deeds });
    did.length = 0;
    assert.deepEqual(pages.answer(who, { buy: 'sands' }), { said: 'Bought: Slow Sands.' });
    assert.deepEqual(pages.answer(who, { buy: 'cloak' }), { said: 'Too dear.' });
    assert.deepEqual(pages.answer(who, { unlock: 'gate' }), { said: 'Unlocked: The Far Gate.' });
    assert.deepEqual(pages.answer(who, { unlock: 'slayer' }), { said: 'Unlocked: Slayer.' });
    assert.deepEqual(pages.answer(who, { take: 'pouch' }), { said: '' });
    assert.deepEqual(pages.answer(who, { take: 'crown' }), { said: 'Back: crown.' });
    assert.deepEqual(pages.answer(who, { wear: 'quick' }), { said: '' });
    assert.deepEqual(pages.answer(who, { wear: 'none' }), { said: '' });
    assert.deepEqual(pages.answer(who, 'refund'), {
      said: 'Every upgrade is given back: 120 are yours again.',
    });
    refundBack = 0;
    assert.deepEqual(pages.answer(who, 'refund'), { said: 'You have no upgrades to give back.' });
    refundBack = 'The shard keeps no currencies.';
    assert.deepEqual(pages.answer(who, 'refund'), { said: 'The shard keeps no currencies.' });
    assert.deepEqual(pages.answer(who, { page: 2 }), { turn: 2 });
    assert.equal(pages.answer(who, { buy: 'nothing' }), undefined);
    assert.equal(pages.answer(who, { wear: 'unearned' }), undefined);
    assert.equal(pages.answer(who, { level: 2 } as never), undefined);
    assert.deepEqual(did, [
      'buy sands',
      'buy cloak',
      'unlock gate',
      'goal slayer',
      'take pouch',
      'again crown',
      'wear quick',
      'wear null',
      'refund',
      'refund',
      'refund',
    ]);
  });

  test('with the game’s own presses and its own doings', () => {
    type Press = { ware: string } | { title: string } | { buy: string } | { page: number };
    const pages = pageAnswers<Press>(g, {
      progression: shop,
      achievements: deeds,
      presses: { ware: (key) => ({ ware: key }), wear: (key) => ({ title: key ?? '' }) },
      on: { buy: (_w, key) => `Risen: ${key}.` },
      words: { bought: (name) => `You buy ${name}.`, worn: (key) => (key ? 'Worn.' : 'None.') },
    });
    did.length = 0;
    assert.deepEqual(pages.answer(who, { buy: 'sands' }), { said: 'Risen: sands.' });
    assert.deepEqual(pages.answer(who, { ware: 'cloak' }), { said: 'Too dear.' });
    assert.equal(pages.answer(who, { buy: 'cloak' }), undefined, 'a ware is { ware } here');
    assert.deepEqual(pages.answer(who, { title: 'quick' }), { said: 'Worn.' });
    assert.deepEqual(pages.answer(who, { title: '' }), { said: 'None.' });
    assert.deepEqual(did, ['buy cloak', 'wear quick', 'wear null']);
  });

  test('the presses the pages draw are the library’s unless said', () => {
    assert.deepEqual(PRESSES.ware('x'), { buy: 'x' });
    assert.deepEqual(PRESSES.wear(null), { wear: 'none' });
    const drawn = (window: Laid<unknown>) => [...window.buttonValues().values()];
    const sample = gateFrame<unknown>(
      { title: 'x', width: 400, pages: { at: 'foot', items: [] } },
      titlesPiece([{ key: 'a', title: 'the A', needs: '', earned: true }], 'a'),
    );
    assert.deepEqual(drawn(sample), [{ wear: 'none' }]);
  });
});

describe('the season, as a gate shows it', () => {
  const ranked = [
    { serial: 1, name: 'Dupre', points: 400, runs: 9, owner: 'd', heat: 3 },
    { serial: 2, name: 'Iolo', points: 380, runs: 7, owner: 'i', heat: 0 },
    { serial: 3, name: 'Gwenno', points: 0, runs: 1, owner: 'g', heat: 0 },
  ];
  const seasons = {
    now: () => ({ year: 2026, month: 12 }),
    ranked: () => ranked,
    endsAt: () => 1000 + 3 * 86400 + 5,
    settled: () => [
      { season: '2026-11', name: 'November 2026', settled: 1, top: [{ ...ranked[1]!, place: 1 }] },
    ],
  } as unknown as Seasons;

  test('its first few, the viewer below them, and the last champions', () => {
    const standing = seasonStanding(seasons, 'i', {
      top: 1,
      at: 1000,
      name: () => 'December 2026',
    });
    assert.deepEqual(standing, {
      name: 'December 2026',
      left: 3 * 86400 + 5,
      days: 4,
      top: [{ place: 1, name: 'Dupre', points: 400, runs: 9, mine: false, bests: { heat: 3 } }],
      mine: { place: 2, points: 380, runs: 7 },
      last: { name: 'November 2026', champions: [{ place: 1, name: 'Iolo', points: 380 }] },
    });
    // Among the first few: marked, and no place of its own below.
    const among = seasonStanding(seasons, 'i', { top: 3, at: 1000, scored: true, name: () => 'D' });
    assert.equal(among.top.length, 2, 'only those with points');
    assert.equal(among.top[1]!.mine, true);
    assert.equal(among.mine, undefined);
    // Nobody scored, below: not counted.
    assert.equal(
      seasonStanding(seasons, 'g', { top: 3, at: 1000, scored: true, name: () => 'D' }).mine,
      undefined,
    );
    // Counted among all: one who played and scored nothing still sees their place below the first few.
    assert.deepEqual(
      seasonStanding(seasons, 'g', {
        top: 2,
        at: 1000,
        scored: true,
        mineAmong: 'all',
        name: () => 'D',
      }).mine,
      { place: 3, points: 0, runs: 1 },
    );
    // Among the first few listed: no place of its own below, either way.
    assert.equal(
      seasonStanding(seasons, 'i', {
        top: 2,
        at: 1000,
        scored: true,
        mineAmong: 'all',
        name: () => 'D',
      }).mine,
      undefined,
    );
  });

  test('in words', () => {
    const view = seasonStanding(seasons, 'g', { top: 2, at: 1000, name: () => 'December 2026' });
    const words = (node: ReturnType<typeof seasonWords>) =>
      gateFrame<never>(
        { title: 'x', width: 400, pages: { at: 'rail', width: 10, items: [] } },
        node,
      )
        .canvas()
        .parts.flatMap((one) =>
          'words' in one
            ? [String(one.words).replace(/<[^>]*>/g, '')]
            : 'text' in one
              ? [String(one.text)]
              : [],
        )
        .join(' ');
    assert.match(
      words(seasonWords(view)),
      /1\. Dupre 400, 2\. Iolo 380\. You are third, with 0\. 4 days left\. Champions of November 2026: Iolo\./,
    );
    assert.match(words(standingLine(view) || text('')), /You are third, with 0\./);
    assert.match(words(championsLine(view) || text('')), /Champions of November 2026: Iolo\./);
  });
});

describe('a Hall, with places', () => {
  test('its first so many, each with its place', () => {
    const g = {
      hallOf: () => [
        { names: ['a'], owners: ['a'] },
        { names: ['b'], owners: ['b'] },
        { names: ['c'], owners: ['c'] },
      ],
    };
    assert.deepEqual(
      hallRows<{ names: string[] }>(g as never, 'x', 2).map((one) => [one.place, one.names[0]]),
      [
        [1, 'a'],
        [2, 'b'],
      ],
    );
  });
});
