import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import { checkWindowPreview } from '../src/admin/window-checks.ts';
import type { Being } from '../src/scripting/index.ts';
import { ClientArt } from '../src/world/client-art.ts';
import { loadMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { previewSets, themes } from '../scripts/game/_ui/index.ts';
import { packedMountWarning } from '../scripts/game/social/endless-accounts.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The windows of the social scripts (social/virtues.ts, titles.ts,
 * young.ts, endless-accounts.ts, guilds.ts), each shown as the game shows it
 * and answered as the client would, held to their golden: Embrace Honor's
 * question and the titles menu are the game's own, kept as they were sent.
 */

recordWindows('social-windows');

const skill = (name: string): number => SKILL_NAMES.indexOf(name);

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const layout = (m: Mobile): string => {
    const packet = s.packets(m, 0xb0).at(-1) ?? s.packets(m, 0xdd).at(-1);
    assert.ok(packet, `${m.name} has been sent no window`);
    return readGump(packet).layout;
  };
  /** Presses the button of the last window at a place, by its number to the client. */
  const pressAt = (m: Mobile, x: number, y: number, last = false): void => {
    const open = [...m.gumps].at(-1);
    assert.ok(open, 'a window is open');
    const found = [...layout(m).matchAll(/\{ button (\d+) (\d+) \d+ \d+ 1 0 (\d+) \}/g)]
      .filter((one) => Number(one[1]) === x && Number(one[2]) === y)
      .at(last ? -1 : 0);
    assert.ok(found, `a button at ${x}, ${y}`);
    answerGump(m, open[0], open[1].typeId, {
      button: Number(found[3]),
      switches: [],
      text: new Map(),
    });
  };
  /** Presses the last window's button the client numbers so. */
  const press = (m: Mobile, button: number): void => {
    const open = [...m.gumps].at(-1);
    assert.ok(open, 'a window is open');
    s.answer(m, open[0], open[1].typeId, button);
  };
  return { s, being, layout, pressAt, press };
}

/** The previews of these scripts' windows. */
const WINDOWS = [
  'titles menu',
  'virtue status',
  'protection offered',
  'resurrection by sacrifice',
  'embrace honor',
  'young player died',
  'young status renounced',
  'young dungeon warning',
  'a laden mount',
  'guildstone',
  'guildmaster functions',
  'guild war menu',
  'guildstone list',
  'guildstone pick',
  'guild type',
  'guild charter',
  'guild wars',
  'guildstone question',
];

/** The client folder the AOS shard reads, where there is one: the checks against its art. */
function clientFolder(): string | undefined {
  try {
    const config = JSON.parse(
      readFileSync(new URL('../shards/aos/config.json', import.meta.url), 'utf8'),
    ) as { uoDataDir?: unknown };
    const dir = typeof config.uoDataDir === 'string' ? config.uoDataDir : undefined;
    return dir && existsSync(join(dir, 'hues.mul')) ? dir : undefined;
  } catch {
    return undefined;
  }
}

describe('the previews', () => {
  const findings = (assets?: ClientArt, severity = 'error'): string[] =>
    previewSets()
      .filter((set) => WINDOWS.includes(set.window))
      .flatMap((set) =>
        set.previews.flatMap((one) =>
          themes()
            .filter((t) => !t.name.startsWith('ui test'))
            .flatMap((t) =>
              checkWindowPreview(set.window, one.name, {
                theme: t.name,
                ...(assets ? { assets } : {}),
              })
                .findings.filter((f) => f.severity === severity)
                .map((f) => `${set.window}: ${one.name} (${t.name}): ${f.rule}: ${f.message}`),
            ),
        ),
      );

  test('each window has its previews, and none an error in any theme', async () => {
    await world('sa');
    const declared = previewSets().map((set) => set.window);
    for (const name of WINDOWS) assert.ok(declared.includes(name), `${name} has previews`);
    assert.deepEqual(findings(), []);
  });

  const client = clientFolder();
  test(
    "nor against the client's own fonts and art; its warnings are listed",
    { skip: client ? false : 'no client folder' },
    async (t) => {
      await world('sa');
      const metrics = loadMetrics(client!, join(tmpdir(), 'uojs-test-client-metrics.json'));
      assert.ok(metrics);
      const was = useClientMetrics(metrics);
      try {
        const art = new ClientArt(client!);
        assert.deepEqual(findings(art), []);
        for (const warning of new Set(
          findings(art, 'warning').map((one) => one.replace(/ \([a-zA-Z]+\): /, ': ')),
        ))
          t.diagnostic(warning);
      } finally {
        useClientMetrics(was);
      }
    },
  );
});

describe("the game's own windows, kept as they were sent", () => {
  test('Embrace Honor: the question, and OKAY embraces it', async () => {
    const { s, being, press } = await world('se');
    const who = s.person(1, 'Honoured', 30, 30);
    (
      s.world.services.get('virtues') as unknown as {
        award(who: Being, virtue: string, amount: number): boolean;
      }
    ).award(being(who), 'honor', 5000);
    s.world.virtueRequest?.(who, who.serial, 107, []);
    s.pick(who, who);
    assert.ok([...who.gumps].length > 0, 'the question is asked');
    press(who, 1); // OKAY
    assert.ok(s.clilocs(who).includes(1063235), 'You embrace your honor');
  });

  test('the titles menu: the prefix (the default and titles of fame), a champion title, a reward title in words, a title cleared', async () => {
    const { s, being, pressAt } = await world('sa');
    const m = s.person(1, 'Bard', 30, 30, { [skill('Musicianship')]: 100 });
    const fame = s.world.services.get('fame') as unknown as {
      awardFame(who: Being, n: number, tell?: boolean): void;
      awardKarma(who: Being, n: number, tell?: boolean): void;
    };
    fame.awardFame(being(m), 3000, false);
    fame.awardKarma(being(m), 3000, false);
    const titles = s.world.services.get('titles') as unknown as {
      open(who: Being): void;
      setChampion(who: Being, type: string, points: number): string | undefined;
    };
    titles.setChampion(being(m), 'khaldun', 400);
    titles.setChampion(being(m), 'abyss', 700);
    being(m).save('rewardTitles', ['Keeper of the Deed']);
    titles.open(being(m));
    pressAt(m, 20, 70); // Paperdoll Name (Prefix)
    pressAt(m, 20, 190); // Fame/Karma
    pressAt(m, 225, 92); // a title of fame
    pressAt(m, 445, 275); // APPLY
    pressAt(m, 20, 92); // Paperdoll Name (Suffix)
    pressAt(m, 20, 212); // Monster
    pressAt(m, 225, 92); // the Khaldun's, in the server's own words
    pressAt(m, 20, 92); // the suffix again
    pressAt(m, 20, 315); // CLEAR
    pressAt(m, 445, 275); // clear it
    pressAt(m, 20, 136); // Subtitle
    pressAt(m, 20, 212); // Rewards
    pressAt(m, 225, 70); // the reward title in words
  });

  test("the titles menu's selections are paged by the client, nine to a page: one on the last page is chosen and applied", async () => {
    const { s, being, layout, pressAt } = await world('sa');
    const m = s.person(1, 'Bard', 30, 30);
    const fame = s.world.services.get('fame') as unknown as {
      awardFame(who: Being, n: number, tell?: boolean): void;
      awardKarma(who: Being, n: number, tell?: boolean): void;
      title(who: Being): string;
    };
    fame.awardFame(being(m), 3000, false);
    fame.awardKarma(being(m), 3000, false);
    const titles = s.world.services.get('titles') as unknown as { open(who: Being): void };
    titles.open(being(m));
    pressAt(m, 20, 70); // Paperdoll Name (Prefix)
    pressAt(m, 20, 190); // Fame/Karma
    assert.match(layout(m), /\{ page 2 \}/, 'more than nine: a second page');
    pressAt(m, 225, 70, true); // the first of the second page: the tenth
    pressAt(m, 445, 275); // APPLY
    assert.equal(fame.title(being(m)), 'The Prominent Bard');
  });
});

/** What a mobile's last window says, line by line. */
const linesOf = (s: ReturnType<typeof scene>, m: Mobile): readonly string[] =>
  readGump(s.packets(m, 0xb0).at(-1) ?? assert.fail(`${m.name} has been sent no window`)).lines;

describe('the virtues', () => {
  test('the status, from the virtue window: each virtue, its points and its path', async () => {
    const { s, being, press } = await world('se');
    const who = s.person(1, 'Who', 30, 30);
    const virtues = s.world.services.get('virtues') as unknown as {
      award(who: Being, virtue: string, amount: number): boolean;
    };
    virtues.award(being(who), 'valor', 12000);
    s.world.virtueRequest?.(who, who.serial, 2, []);
    const said = linesOf(s, who).join(' ');
    assert.match(said, /Valor 12,000 Follower/);
    press(who, 1); // Close
    assert.equal([...who.gumps].length, 0);
  });

  test('protection offered, and declined', async () => {
    const { s, being, press } = await world('se');
    const [knight, ward] = [s.person(1, 'Knight', 30, 30), s.person(2, 'Ward', 31, 30)];
    (
      s.world.services.get('virtues') as unknown as {
        award(who: Being, virtue: string, amount: number): boolean;
      }
    ).award(being(knight), 'justice', 21000);
    s.world.virtueRequest?.(knight, knight.serial, 109, []);
    s.pick(knight, ward);
    press(ward, 2); // No thanks
    assert.ok(s.clilocs(ward).includes(1049453), 'You have declined protection');
    assert.ok(s.clilocs(knight).includes(1049454), 'has declined your protection');
  });

  test('Sacrifice used by a ghost with a resurrection: asked, and raised', async () => {
    const { s, being, press } = await world('se');
    const ghost = s.person(1, 'Ghost', 30, 30);
    (
      s.world.services.get('virtues') as unknown as {
        award(who: Being, virtue: string, amount: number): boolean;
      }
    ).award(being(ghost), 'sacrifice', 5000);
    s.combat.kill(ghost);
    being(ghost).save('resurrections', 1);
    assert.equal(being(ghost).dead, true);
    s.world.virtueRequest?.(ghost, ghost.serial, 110, []);
    press(ghost, 1); // YES
    assert.equal(being(ghost).dead, false, 'raised');
    assert.equal(being(ghost).saved['resurrections'], 0);
  });
});

describe('young players and Endless Journey accounts', () => {
  test('one who renounces is asked first, and may say no; a young player who dies is carried to a healer, and told so', async () => {
    const { s, being, press } = await world('aos');
    s.world.maps.set(1, {
      id: 1,
      name: 'Trammel',
      fileIndex: 1,
      width: 7168,
      height: 4096,
      trammelRules: true,
      since: 'uor',
      tiles: undefined,
    });
    await s.scripts.load(null);
    const fresh = s.person(1, 'Fresh', 30, 30);
    s.world.events.emit('character.created', {
      serial: 1,
      name: 'Fresh',
      account: 'new',
      profession: 0,
    });
    const young = s.world.services.get('young') as unknown as { isYoung(who: Being): boolean };
    s.scripts.heard(fresh, 'I renounce my young player status');
    press(fresh, 2); // CANCEL
    assert.equal(s.clilocs(fresh).at(-1), 502086, 'not renounced');
    assert.equal(young.isYoung(being(fresh)), true);
    s.world.relocate(fresh, { x: 1490, y: 1612, z: 0, map: 1 });
    s.combat.kill(fresh);
    s.clock.advance(3000);
    const notice = readGump(s.packets(fresh, 0xb0).at(-1)!).layout;
    assert.ok(notice.includes(' 1046287 '), 'told so, in the game’s own words: You have died.');
    assert.ok(
      notice.includes('resizepic 25 10 5054 425 444') || notice.includes(' 425 444'),
      notice,
    );
    press(fresh, 1); // OKAY
  });

  test('the warning of a laden mount', async () => {
    const { s, being, press } = await world('ej');
    const rider = s.person(1, 'Rider', 30, 30);
    packedMountWarning().showThen(being(rider), () => undefined);
    press(rider, 1); // OKAY
    assert.equal([...rider.gumps].length, 0);
  });
});

/** A world with houses, where guild deeds found guilds before Samurai Empire. */
async function hall() {
  const { s, being, press } = await world('aos');
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const type = async (who: Mobile, text: string): Promise<void> => {
    await settle();
    const [serial, open] = [...who.gumps].at(-1)!;
    answerGump(who, serial, open.typeId, { button: 1, switches: [], text: new Map([[1, text]]) });
    await settle();
  };
  const founder = async (serial: number, name: string, x: number, guildName: string) => {
    const who = s.person(serial, name, x, 46);
    const deed = being(who).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(who, s.world.items.get(deed.serial)!);
    s.pick(who, { x, y: 44 });
    s.world.relocate(who, { x, y: 40, z: 0 });
    const guildDeed = being(who).give('guild deed', 1)!;
    s.scripts.use(who, s.world.items.get(guildDeed.serial)!);
    await type(who, guildName);
    return who;
  };
  return { s, being, press, type, founder };
}

/** The client's words someone was told with a name after them (0xCC): their number and the name. */
const namedIn = (s: ReturnType<typeof scene>, who: Mobile): string[] =>
  s
    .packets(who, 0xcc)
    .map((p) => `${p.readUInt32BE(14)} ${p.toString('latin1', 49, p.indexOf(0, 49)).trim()}`);

describe('the guildstone before Samurai Empire', () => {
  test('its menus, the game’s own: the roster over pages, whom to be loyal to, the type chosen, a candidate accepted, a title granted', async () => {
    const { s, being, press, type, founder } = await hall();
    const leader = await founder(1, 'Leader', 40, 'Stormhold');
    const stone = [...s.world.items.all()].find((item) => item.data?.kind === 'guildstone')!;
    const guilds = s.world.services.get('guilds') as unknown as {
      details(id: string): { members: number[] } | undefined;
      guildOf(who: Being): { id: string } | undefined;
    };
    /** One of a list chosen by its round button (its place in the list), and the window's first button pressed. */
    const choose = (who: Mobile, place: number, button = 1): void => {
      const [serial, open] = [...who.gumps].at(-1)!;
      answerGump(who, serial, open.typeId, { button, switches: [place], text: new Map() });
    };
    // Fourteen recruited by the leader, each joining at the stone.
    const recruits: Mobile[] = [];
    for (let i = 0; i < 14; i++) {
      const recruit = s.person(10 + i, `Recruit ${String.fromCharCode(65 + i)}`, 41, 40);
      s.scripts.use(leader, stone);
      press(leader, 4); // Recruit someone into the guild.
      s.pick(leader, recruit);
      s.scripts.use(recruit, stone);
      press(recruit, 0); // EXIT
      recruits.push(recruit);
    }
    const id = guilds.guildOf(being(leader))!.id;
    assert.equal(guilds.details(id)?.members.length, 15);
    // The roster, over two pages the client turns.
    s.scripts.use(leader, stone);
    press(leader, 3); // View the current roster.
    const roster = readGump(s.packets(leader, 0xb0).at(-1)!).layout;
    assert.ok(linesOf(s, leader).includes('Recruit K') && linesOf(s, leader).includes('Recruit N'));
    assert.ok(roster.includes('{ page 2 }'), 'a second page');
    press(leader, 1); // Return to the main menu.
    // Loyal to the eleventh member.
    press(leader, 1); // Loyal to
    choose(leader, 10); // I have selected my new lord.
    assert.ok(linesOf(s, leader).includes('Recruit J'), 'loyal to them');
    // The guild's type: Chaos.
    press(leader, 9); // Access guildmaster functions.
    press(leader, 4); // Change guild type
    press(leader, 3); // Chaos guild
    assert.ok(namedIn(s, leader).includes('1018022 Chaos'), 'Your guild type has changed');
    // A second change within the week is refused, and each choice leads back to the guildmaster's menu.
    press(leader, 4);
    press(leader, 2); // Order guild
    assert.equal(
      s.clilocs(leader).at(-1),
      1011142,
      'You have already changed your guild type recently.',
    );
    press(leader, 1); // Return to the main menu.
    // A member's recruit is a candidate, accepted by the guildmaster.
    const candidate = s.person(40, 'Candidate', 41, 41);
    s.scripts.use(recruits[0]!, stone);
    press(recruits[0]!, 4);
    s.pick(recruits[0]!, candidate);
    press(recruits[0]!, 0); // EXIT
    s.scripts.use(leader, stone);
    press(leader, 9); // Access guildmaster functions
    press(leader, 8); // Administer the list of candidates (a choice now there are some)
    choose(leader, 0); // Candidate: Accept
    press(leader, 1); // None left: the guildmaster's menu, and back to the main menu.
    press(leader, 0); // EXIT
    s.scripts.use(candidate, stone);
    assert.equal(guilds.guildOf(being(candidate))?.id, id, 'accepted, and joined at the stone');
    press(candidate, 0); // EXIT
    // A title granted.
    s.scripts.use(leader, stone);
    press(leader, 9);
    press(leader, 10); // Grant a title to another member.
    choose(leader, 1); // the second member: I dub thee...
    await type(leader, 'Squire');
    assert.ok(namedIn(s, recruits[0]!).includes('1018026 Squire'), 'Your guild title has changed');
    // Back at the guildmaster's menu: a member dismissed, and back there once more.
    press(leader, 6); // Dismiss a member.
    choose(leader, 2);
    assert.equal(guilds.details(id)?.members.length, 15, 'sixteen with the candidate, less one');
    press(leader, 6);
    choose(leader, 0, 2); // Cancel
    press(leader, 10);
  });
});
