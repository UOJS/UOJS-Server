import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { contextMenu } from '../src/network/outgoing/trade.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Titles } from '../scripts/game/social/titles.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('titles');

/**
 * Titles: a champion's titles (points from a spawn's creatures, their three
 * steps, their fading, the Harrower's title of Evil, the toggle and the
 * paperdoll before Stygian Abyss) and Stygian Abyss's titles menu (Publish
 * 65): its window, the four places and their categories, the mastery's
 * title, what each choice shows, the Community Collections' entry giving way
 * to it, and the panel's read and actions.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const DAY = 86_400_000;

async function world(era: EraKey = 'sa') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const titles = (): Titles => s.world.services.get('titles') as unknown as Titles;
  const fame = () =>
    s.world.services.get('fame') as unknown as {
      title(who: Being, beholder?: Being): string;
      awardFame(who: Being, n: number, tell?: boolean): void;
      awardKarma(who: Being, n: number, tell?: boolean): void;
    };
  const menu = (m: Mobile) =>
    (
      s.world.services.get('titles') as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
      }
    ).menu(being(m), being(m));
  /** Presses a button of the titles window, by where it is. */
  const press = (m: Mobile, x: number, y: number): void => {
    const open = [...m.gumps].at(-1);
    assert.ok(open, 'a window is open');
    const packet = s.packets(m, 0xb0).at(-1)!;
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    const found = [...layout.matchAll(/\{ button (\d+) (\d+) \d+ \d+ 1 0 (\d+) \}/g)].find(
      (one) => Number(one[1]) === x && Number(one[2]) === y,
    );
    assert.ok(found, `a button at ${x}, ${y}`);
    answerGump(m, open[0], open[1].typeId, {
      button: Number(found[3]),
      switches: [],
      text: new Map(),
    });
  };
  const clilocsShown = (m: Mobile): number[] => {
    const packet = s.packets(m, 0xb0).at(-1)!;
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    return [...layout.matchAll(/\{ xmfhtmlgumpcolor \d+ \d+ \d+ \d+ (\d+)/g)].map((one) =>
      Number(one[1]),
    );
  };
  return { s, being, titles, fame, menu, press, clilocsShown };
}

describe('champion titles', () => {
  test("a spawn's creatures slain earn their rank in points; three steps above 300, 600 and 800", async () => {
    const { s, being, titles } = await world('aos');
    const m = s.person(1, 'Hunter', 30, 30);
    for (let i = 0; i < 75; i++) titles().championKill(being(m), 'abyss', 3); // four points each
    assert.deepEqual(titles().championTitles(being(m)), []);
    titles().championKill(being(m), 'abyss', 0);
    assert.deepEqual(titles().championTitles(being(m)), [
      { type: 'abyss', title: ': Foe of the Abyss' },
    ]);
    titles().setChampion(being(m), 'abyss', 601);
    assert.equal(titles().championTitles(being(m))[0]?.title, ': Assassin of the Abyss');
    titles().setChampion(being(m), 'abyss', 801);
    assert.equal(titles().championTitles(being(m))[0]?.title, ': Conqueror of the Abyss');
    assert.ok(s.events.some((e) => e.type === 'titles.champion'));
  });

  test('a day after they last changed, ninety are lost a day; the Harrower title of Evil does not fade', async () => {
    const { s, being, titles } = await world('aos');
    const m = s.person(1, 'Hunter', 30, 30);
    titles().setChampion(being(m), 'arachnid', 950);
    titles().setChampion(being(m), 'abyss', 901);
    titles().harrowerSlain(being(m));
    assert.equal(
      titles().championTitles(being(m))[0]?.title,
      ': Hunter of Evil',
      'two above 900, and one',
    );
    being(m).save('championTitles', {
      ...(being(m).saved['championTitles'] as object),
      changed: { arachnid: Date.now() - 2 * DAY - 1000, abyss: Date.now() },
    });
    s.clock.advance(3_601_000);
    const kept = being(m).saved['championTitles'] as {
      points: Record<string, number>;
      harrower: number;
    };
    assert.equal(kept.points['arachnid'], 950 - 180);
    assert.equal(kept.points['abyss'], 901);
    assert.equal(kept.harrower, 3);
  });

  test("before Stygian Abyss one's own menu toggles the highest title on the paperdoll", async () => {
    const { s, being, titles, fame, menu } = await world('aos');
    const m = s.person(1, 'Hunter', 30, 30, { [skill('Swordsmanship')]: 100 });
    titles().setChampion(being(m), 'coldblood', 400);
    assert.doesNotMatch(fame().title(being(m)), /Blight/);
    const [entry] = menu(m);
    assert.equal(entry?.cliloc, 6210);
    entry!.run();
    assert.ok(
      s.clilocs(m).includes(1062418),
      'You have chosen to display your monster kill title.',
    );
    assert.equal(fame().title(being(m)), 'Hunter: Blight of the Cold Blood, Grandmaster Swordsman');
  });

  test('before Age of Shadows the title always shows, without a toggle, and nothing fades (Publish 19)', async () => {
    const { s, being, titles, fame, menu } = await world('lbr');
    const m = s.person(1, 'Hunter', 30, 30, { [skill('Swordsmanship')]: 100 });
    titles().setChampion(being(m), 'coldblood', 400);
    being(m).save('championTitles', {
      ...(being(m).saved['championTitles'] as object),
      changed: { coldblood: Date.now() - 3 * DAY - 1000 },
    });
    s.clock.advance(3_601_000);
    const points = (): number | undefined =>
      (being(m).saved['championTitles'] as { points: Record<string, number> }).points['coldblood'];
    assert.equal(points(), 400);
    assert.equal(fame().title(being(m)), 'Hunter: Blight of the Cold Blood, Grandmaster Swordsman');
    assert.deepEqual(menu(m), []);
    // The world come to it, though the server stopped before saying so: the days past are not owed.
    s.world.setEra('aos', { by: 'a test', backup: null });
    s.clock.advance(3_601_000);
    assert.equal(points(), 400);
  });

  test('one away while the world comes to Age of Shadows owes nothing for the days before it', async () => {
    const { s, being, titles } = await world('lbr');
    const m = s.person(1, 'Away', 30, 30);
    const read = () =>
      (
        s.world.services.get('titles') as unknown as {
          describe(who: Being, saved: object): { champion: { shown: boolean } };
        }
      ).describe(being(m), being(m).saved).champion.shown;
    assert.equal(read(), true, 'the API says it shows, as the paperdoll does');
    titles().setChampion(being(m), 'coldblood', 400);
    being(m).save('championTitles', {
      ...(being(m).saved['championTitles'] as object),
      changed: { coldblood: Date.now() - 30 * DAY },
    });
    s.world.setEra('aos', { by: 'a test', backup: null });
    s.world.events.emit('era.changed', { from: 'lbr', to: 'aos', by: 'a test', backup: '' });
    s.clock.advance(3_601_000);
    const points = (): number | undefined =>
      (being(m).saved['championTitles'] as { points: Record<string, number> }).points['coldblood'];
    assert.equal(points(), 400);
    assert.equal(read(), false, 'and from then on it is theirs to show');
  });
});

describe("Stygian Abyss's titles menu", () => {
  test("one's own menu opens it; the Community Collections' entry gives way to it", async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { s, being, menu } = await world(era);
      const m = s.person(1, 'P', 30, 30);
      being(m).save('rewardTitles', [1073235]);
      const collections = s.world.services.get('collections') as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number }[];
      };
      assert.deepEqual(
        collections.menu(being(m), being(m)).map((one) => one.cliloc),
        era === 'ml' ? [6229] : [],
        era,
      );
      const mine = menu(m);
      assert.equal(mine[0]?.cliloc, era === 'sa' ? 1115022 : 6210, era);
    }
  });

  test('the window: a place, a category, a selection described, applied', async () => {
    const { s, being, menu, press, clilocsShown } = await world();
    const m = s.person(1, 'Bard', 30, 30, { [skill('Musicianship')]: 100 });
    menu(m)[0]!.run();
    assert.ok(clilocsShown(m).includes(1115023), 'TITLES MENU');
    press(m, 20, 114); // Overhead Name
    assert.ok(clilocsShown(m).includes(1115030), 'Skills');
    press(m, 20, 190); // Skills
    press(m, 225, 70); // the Bard
    assert.ok(clilocsShown(m).includes(1115056 + skill('Musicianship')), 'its description');
    assert.ok(clilocsShown(m).includes(1115035), 'Do you wish to apply this title?');
    press(m, 445, 275); // APPLY
    assert.ok(clilocsShown(m).includes(1115036), 'TITLE APPLIED');
    assert.equal(s.scripts.engine.nameParts(being(m)).after, 'the Bard');
    assert.ok(s.events.some((e) => e.type === 'titles.chosen' && e.data['place'] === 'overhead'));
    // Cleared.
    press(m, 20, 315);
    assert.ok(clilocsShown(m).includes(1115038), 'Do you wish to clear your title?');
    press(m, 445, 275);
    assert.ok(clilocsShown(m).includes(1115037), 'TITLE CLEARED');
    assert.equal(s.scripts.engine.nameParts(being(m)).after, '');
  });

  test('the overhead name: a skill above ninety only, and a mastery title after its skill', async () => {
    const { s, being, titles } = await world();
    const m = s.person(1, 'Bard', 30, 30, { [skill('Provocation')]: 95, [skill('Tailoring')]: 89 });
    assert.match(String(titles().choose(being(m), 'overhead', 'skill:Tailoring')), /above 90/);
    assert.match(String(titles().choose(being(m), 'overhead', 'mastery')), /no mastery/);
    (
      s.world.services.get('masteries') as unknown as { learn(who: Being, skill: string): boolean }
    ).learn(being(m), 'Provocation');
    assert.equal(titles().choose(being(m), 'overhead', 'mastery'), undefined);
    assert.equal(s.scripts.engine.nameParts(being(m)).after, 'the Exhilarator');
    // Clicked, All Names: the overhead name too.
    assert.equal(s.scripts.engine.nameParts(being(m), being(m)).after, 'the Exhilarator');
  });

  test("the paperdoll: a lesser title of fame and karma, a skill's title or none, a champion's", async () => {
    const { s, being, titles, fame } = await world();
    const m = s.person(1, 'Bob', 30, 30, {
      [skill('Magery')]: 100,
      [skill('Tailoring')]: 60,
    });
    fame().awardFame(being(m), 3000, false);
    fame().awardKarma(being(m), 3000, false);
    const full = fame().title(being(m));
    assert.match(full, /^The Admirable Bob, Grandmaster Mage$/);
    assert.equal(titles().choose(being(m), 'prefix', 'The Fair {0}'), undefined);
    assert.match(String(titles().choose(being(m), 'prefix', 'The Glorious {1} {0}')), /not come/);
    assert.equal(titles().choose(being(m), 'suffix', 'skill:Tailoring'), undefined);
    assert.equal(fame().title(being(m)), 'The Fair Bob, Journeyman Tailor');
    titles().setChampion(being(m), 'abyss', 400);
    assert.equal(titles().choose(being(m), 'champion', 'abyss'), undefined);
    assert.equal(fame().title(being(m)), 'The Fair Bob: Foe of the Abyss, Journeyman Tailor');
    titles().choose(being(m), 'suffix', null);
    assert.equal(fame().title(being(m)), 'The Fair Bob');
    titles().choose(being(m), 'prefix', null);
    assert.equal(fame().title(being(m)), 'The Admirable Bob');
  });

  test('the subtitle: one at a time, a skill title or a reward title; the guild title gives way', async () => {
    const { s, being, titles, menu, press } = await world();
    const m = s.person(1, 'P', 30, 30, { [skill('Fishing')]: 100 });
    being(m).save('rewardTitles', [1073235]);
    assert.equal(titles().guildSubtitle(being(m)), true, 'as before, until chosen');
    assert.equal(titles().choose(being(m), 'subtitle', 'skill:Fishing'), undefined);
    assert.equal(s.scripts.engine.nameParts(being(m)).above, 'Grandmaster Fisherman');
    assert.equal(titles().guildSubtitle(being(m)), false);
    assert.equal(titles().guildOverhead(being(m)), true);
    // A reward title, from the window: the skill's goes.
    menu(m)[0]!.run();
    press(m, 20, 136); // Subtitle
    press(m, 20, 212); // Rewards (after Skills, with no guild)
    press(m, 225, 70); // the first reward title
    press(m, 445, 275);
    assert.equal(being(m).saved['rewardTitle'], 1073235);
    assert.equal(s.scripts.engine.nameParts(being(m)).above, '');
  });
});

describe('the API', () => {
  test("GET /api/character gives the titles; POST sets a place's title and a champion's points", async () => {
    const { s, being } = await world();
    const m = s.person(1, 'P', 30, 30, { [skill('Fishing')]: 100 });
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    await api.actions['/api/characters/champion-title']!.run(
      { serial: m.serial, type: 'infuse', points: 850 },
      'boss',
    );
    await api.actions['/api/characters/title']!.run(
      { serial: m.serial, place: 'champion', title: 'infuse' },
      'boss',
    );
    await api.actions['/api/characters/title']!.run(
      { serial: m.serial, place: 'overhead', title: 'skill:Fishing' },
      'boss',
    );
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(m.serial) }),
    )) as {
      titles: {
        champion: { points: Record<string, number>; titles: { title: string }[] };
        chosen: Record<string, string | null>;
        paperdoll: string;
        menu: boolean;
      };
    };
    assert.equal(read.titles.champion.points['infuse'], 850);
    assert.equal(read.titles.champion.titles[0]?.title, ': Depurator of the Infuse');
    assert.equal(read.titles.chosen['overhead'], 'skill:Fishing');
    assert.equal(read.titles.menu, true);
    assert.match(read.titles.paperdoll, /Depurator of the Infuse/);
    await assert.rejects(
      async () =>
        api.actions['/api/characters/title']!.run(
          { serial: m.serial, place: 'overhead', title: 'mastery' },
          'boss',
        ),
      /no mastery/,
    );
    assert.equal(s.events.filter((e) => e.type === 'titles.chosen').at(-1)?.data['by'], 'boss');
    void being;
  });
});

describe('the context menu packet', () => {
  test("the older layout for the old short numbers; the newer, with the whole number, for a later expansion's", () => {
    const old = contextMenu(7, [{ index: 0, cliloc: 6229, enabled: true }]);
    assert.equal(old.readUInt16BE(5), 1, 'layout 1');
    assert.equal(old.readUInt16BE(14), 6229, 'its number less 3,000,000');
    const newer = contextMenu(7, [
      { index: 0, cliloc: 1115022, enabled: true },
      { index: 1, cliloc: 3006103, enabled: false },
    ]);
    assert.equal(newer.readUInt16BE(5), 2, 'layout 2');
    assert.equal(newer.readUInt32BE(12), 1115022);
    assert.equal(newer.readUInt16BE(16), 0);
    assert.equal(newer.readUInt32BE(20), 3006103);
    assert.equal(newer.readUInt16BE(26), 1, 'greyed out');
  });
});

describe('Lord and Lady', () => {
  test('a famed player is named Lord or Lady when clicked, before Age of Shadows as after it', async () => {
    for (const era of ['t2a', 'lbr', 'aos'] as const) {
      const { s, being } = await world(era);
      const lord = s.person(1, 'Hero', 30, 30);
      const lady = s.person(2, 'Heroine', 31, 30);
      lady.female = true;
      const plain = s.person(3, 'Plain', 32, 30);
      being(lord).save('fame', 12000);
      being(lady).save('fame', 10000);
      being(plain).save('fame', 9999);
      const before = (m: Mobile): string => s.scripts.engine.nameParts(being(m)).before;
      assert.deepEqual([before(lord), before(lady), before(plain)], ['Lord', 'Lady', ''], era);
    }
  });
});
