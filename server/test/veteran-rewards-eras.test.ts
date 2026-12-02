import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const DAY = 86_400_000;

interface Status {
  rewards: {
    id: number;
    year: number;
    kind: string;
    since: string;
    cliloc: number;
    ofEra: boolean;
  }[];
  years: number[];
}
interface Rewards {
  rewardsOf(who: Being): { level: number; chosen: number; most: number };
  status(): Status;
  describe(who: Being): Record<string, unknown>;
  staff(action: string, who: Being, body?: Record<string, unknown>): string | { error: string };
}

/** A world of an era, every character on an account of its own whose age the test sets, in days. */
async function vets(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  const ages = new Map<string, number>();
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: (name) => (ages.has(name) ? Date.now() - ages.get(name)! * DAY : undefined),
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const aged = (mobile: Mobile, days: number): void =>
    void ages.set(`account${mobile.serial}`, days);
  const enter = (mobile: Mobile): void =>
    s.world.events.emit('player.enter', { serial: mobile.serial, name: mobile.name });
  /** The last window's layout, and its reply buttons with the client's words beside each. */
  const shown = (mobile: Mobile) => {
    const layout =
      s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ??
      '';
    const commands = layout.match(/\{[^}]*\}/g) ?? [];
    const buttons = commands.flatMap((command, i) => {
      const button = /^\{ button (?:\S+ ){4}1 0 (\d+) \}$/.exec(command);
      if (!button) return [];
      const words = commands
        .slice(i + 1)
        .find((next) => next.startsWith('{ xmfhtmlgump') || next.startsWith('{ xmfhtmltok'));
      return [{ id: Number(button[1]), cliloc: words ? Number(words.split(' ')[6]) : undefined }];
    });
    return { layout, buttons };
  };
  const press = (mobile: Mobile, button: number): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    s.answer(mobile, serial, open.typeId, button);
  };
  const choose = (mobile: Mobile, cliloc: number): void => {
    const found = shown(mobile).buttons.find((button) => button.cliloc === cliloc);
    assert.ok(found, `a button for ${cliloc}`);
    press(mobile, found.id);
  };
  /** What the reward list offers someone just now. */
  const offered = (mobile: Mobile): number[] => {
    enter(mobile);
    choose(mobile, 1006044); // Ok
    return shown(mobile).buttons.flatMap((button) => (button.cliloc ? [button.cliloc] : []));
  };
  const carried = (mobile: Mobile, kind: string): ItemRecord | undefined => {
    const pack = s.world.items.equippedOn(mobile.serial, 21)!;
    return [...s.world.items.all()].find(
      (item) => item.data?.kind === kind && s.world.items.isWithin(item, pack),
    );
  };
  const rewards = (): Rewards => s.world.services.get('veteran-rewards') as unknown as Rewards;
  return { s, aged, enter, shown, press, choose, offered, carried, rewards };
}

describe("veterans' rewards of every era", () => {
  test('every reward of every era is a thing that may be made, of its era or before it', async () => {
    const { s, rewards } = await vets('tol');
    const kim = s.person(2, 'Kim', 30, 30);
    const being = s.scripts.being(kim);
    const status = rewards().status();
    assert.ok(status.rewards.length > 150, 'the lists are whole');
    assert.deepEqual(status.years, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 20]);
    // Endless Journey's are of a later era (ej-veteran-rewards.test.ts).
    for (const one of status.rewards.filter((reward) => reward.since !== 'ej')) {
      assert.ok(one.ofEra, `${one.kind} is of Time of Legends`);
      const made = being.give(one.kind, 1) ?? being.drop(one.kind, 1);
      assert.ok(made, `${one.kind} is made`);
      made.remove();
    }
  });

  test("each era offers its own: the sixth year from Mondain's Legacy, the gargoyles' robes from Stygian Abyss, the twentieth from Time of Legends", async () => {
    const aos = await vets('aos');
    const a = aos.s.person(2, 'Ann', 30, 30);
    aos.aged(a, 800);
    const inAos = aos.offered(a);
    assert.ok(inAos.includes(1049745), 'the unicorn');
    assert.ok(!inAos.includes(1076188), "no statue maker before Mondain's Legacy");
    assert.ok(!inAos.includes(1080366), 'nor the dress');

    const ml = await vets('ml');
    const m = ml.s.person(2, 'Mel', 30, 30);
    ml.aged(m, 800);
    const inMl = ml.offered(m);
    for (const cliloc of [1076188, 1080366, 1080386, 1076155, 1080548, 1080520])
      assert.ok(inMl.includes(cliloc), `${cliloc} in Mondain's Legacy`);
    for (const cliloc of [1113874, 1113908, 1113945, 1150006, 1157995])
      assert.ok(!inMl.includes(cliloc), `not ${cliloc}`);

    const sa = await vets('sa');
    const g = sa.s.person(2, 'Gil', 30, 30);
    sa.aged(g, 800);
    const inSa = sa.offered(g);
    for (const cliloc of [1113874, 1113908, 1113945, 1113902, 1113801])
      assert.ok(inSa.includes(cliloc), `${cliloc} in Stygian Abyss`);
    assert.ok(!inSa.includes(1150074), 'not the corrupted portal of High Seas');

    const tol = await vets('tol');
    const t = tol.s.person(2, 'Tal', 30, 30);
    // Nineteen stretches: the fifteenth's tiger, not the twentieth's dragon.
    tol.aged(t, 19 * 30 + 1);
    const at19 = tol.offered(t);
    assert.ok(at19.includes(1154589) && at19.includes(1157081), 'the tiger and tarantula');
    assert.ok(!at19.includes(1157995), 'not yet the serpentine dragon');
    tol.aged(t, 20 * 30 + 1);
    assert.ok(tol.offered(t).includes(1157995), 'at twenty, the serpentine dragon');
  });

  test("a dress is of its year's colour and name; a soulstone is of the account that chose it", async () => {
    const { s, aged, enter, choose, carried } = await vets('ml');
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 45);
    enter(kim);
    choose(kim, 1006044);
    choose(kim, 1080366); // Bronze Dress
    choose(kim, 1006044);
    const dress = carried(kim, 'reward dress')!;
    assert.deepEqual([dress.hue, dress.data?.props?.['cliloc']], [0x972, 1080366]);
    choose(kim, 1006044);
    choose(kim, 1076155); // Red Soulstone
    choose(kim, 1006044);
    const stone = carried(kim, 'red soulstone')!;
    assert.equal(stone.data?.props?.['account'], 'account2');
    assert.equal(stone.data?.props?.['rewardYear'], 1);
  });

  test('from High Seas a reward of a later year may be used by any account (Publish 83)', async () => {
    for (const [era, refused] of [
      ['ml', true],
      ['hs', false],
    ] as const) {
      const { s, aged, rewards } = await vets(era);
      const kim = s.person(2, 'Kim', 30, 30);
      aged(kim, 10);
      const unicorn = s.scripts.being(kim).give('ethereal unicorn', 1)!;
      unicorn.set('rewardYear', 4);
      const forbidden = s.scripts.engine.forbidden('use', s.scripts.being(kim), unicorn);
      assert.equal(forbidden !== undefined, refused, era);
      assert.ok(rewards());
    }
  });

  test("Mondain's Legacy's half-year stat reward: offered once, five more points", async () => {
    const lbr = await vets('aos');
    const a = lbr.s.person(2, 'Ann', 30, 30);
    lbr.aged(a, 20);
    lbr.enter(a);
    assert.equal(lbr.s.packets(a, 0xb0).length, 0, "none before Mondain's Legacy");

    const { s, aged, enter, shown, choose, rewards } = await vets('ml');
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 10);
    enter(kim);
    assert.equal(s.packets(kim, 0xb0).length, 0, 'not at ten days');
    aged(kim, 16);
    enter(kim);
    assert.ok(shown(kim).layout.includes('1076664'), 'offered at half a stretch');
    const before = s.scripts.being(kim).statCap;
    choose(kim, 1006044); // OK
    assert.equal(s.scripts.being(kim).statCap, before + 5);
    assert.equal(rewards().describe(s.scripts.being(kim))['statReward'], true);
    const count = s.packets(kim, 0xb0).length;
    enter(kim);
    assert.equal(s.packets(kim, 0xb0).length, count, 'not offered again');
    assert.equal(s.scripts.being(kim).statCap, before + 5);
  });

  test("the veterans' titles from High Seas, every second stretch, the twentieth's from Time of Legends", async () => {
    const sa = await vets('sa');
    const a = sa.s.person(2, 'Ann', 30, 30);
    sa.aged(a, 100);
    sa.enter(a);
    assert.equal(sa.s.scripts.being(a).saved['rewardTitles'], undefined, 'none in Stygian Abyss');

    for (const [era, expected] of [
      ['hs', [1154341, 1154342, 1154343, 1154344, 1154345, 1154346, 1154347, 1154348, 1154349]],
      [
        'tol',
        [1154341, 1154342, 1154343, 1154344, 1154345, 1154346, 1154347, 1154348, 1154349, 1157676],
      ],
    ] as const) {
      const { s, aged, enter } = await vets(era);
      const kim = s.person(2, 'Kim', 30, 30);
      aged(kim, 65);
      enter(kim);
      assert.deepEqual(s.scripts.being(kim).saved['rewardTitles'], [1154341], 'two stretches: one');
      aged(kim, 21 * 30);
      enter(kim);
      assert.deepEqual(s.scripts.being(kim).saved['rewardTitles'], [...expected], era);
    }
  });

  test("High Seas' metallic dye tub dyes chain, ring and plate, not cloth; its colours are the metallic ones", async () => {
    const { s } = await vets('hs');
    const kim = s.person(2, 'Kim', 30, 30);
    const being = s.scripts.being(kim);
    const tub = being.give('metallic dye tub', 1)!;
    assert.equal(tub.data['cliloc'], 1150067);
    tub.setHue(2501);
    const plate = being.give('platemail chest', 1) ?? being.give('plate chest', 1);
    assert.ok(plate, 'a plate chest');
    s.scripts.use(kim, s.world.items.get(tub.serial)!);
    assert.equal(s.clilocs(kim).at(-1), 1080393, 'Select the metal item to dye.');
    s.pick(kim, s.world.items.get(plate.serial)!);
    assert.equal(s.world.items.get(plate.serial)!.hue, 2501);
    s.scripts.use(kim, s.world.items.get(tub.serial)!);
    s.pick(kim, s.give(kim, 0x1515));
    assert.equal(s.clilocs(kim).at(-1), 1080394, 'You can only dye metal with this tub.');
  });

  test('the later statuettes are statuettes of their eras, with their sounds', async () => {
    const hs = await vets('hs');
    const being = hs.s.scripts.being(hs.s.person(2, 'Kim', 30, 30));
    const exodus = being.give('exodus statuette', 1)!;
    assert.deepEqual(
      [exodus.data['statuette'], exodus.data['cliloc']],
      ['exodus statuette', 1153594],
    );
    assert.equal(
      being.give('pyros statuette', 1),
      undefined,
      'not the Primeval elementals in High Seas',
    );
    const tol = await vets('tol');
    const pyros = tol.s.scripts.being(tol.s.person(2, 'Tal', 30, 30)).give('pyros statuette', 1);
    assert.equal(pyros?.graphic, 0x9f4d);
  });

  test('staff give a reward by its id, set the count chosen, and read an account', async () => {
    const { s, aged, rewards, carried } = await vets('tol');
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 400);
    const being = s.scripts.being(kim);
    const koi = rewards()
      .status()
      .rewards.find((one) => one.kind === 'koi pond deed')!;
    assert.equal(rewards().staff('give', being, { reward: koi.id }), 'Gave Kim the koi pond deed.');
    assert.equal(carried(kim, 'koi pond deed')?.data?.props?.['rewardYear'], 10);
    assert.deepEqual(rewards().staff('give', being, { reward: 99999 }), {
      error: 'Say the reward by its id, as GET /api/world lists them.',
    });
    rewards().staff('chosen', being, { chosen: 4 });
    const read = rewards().describe(being);
    assert.equal(read['chosen'], 4);
    assert.equal(read['level'], 13);
    assert.equal(read['left'], 19);
    assert.ok((read['mayChoose'] as { id: number }[]).some((one) => one.id === koi.id));
  });
});
