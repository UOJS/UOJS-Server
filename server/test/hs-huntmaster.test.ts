import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { HuntStatus, Huntmaster } from '../scripts/game/features/huntmaster/index.ts';
import { SPECIES, wildsAt } from '../scripts/game/features/huntmaster/_data.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The Huntmaster's Challenge, from High Seas' Publish 88: the permit bought
 * from the bank, a kill documented and measured, handed in for the month's
 * record, the month's end and its points, the rewards, the taxidermist's
 * trophy, and the Horn of Plenty's gifts.
 */

const GOLD = 0x0eed;
const BOARD = 0x1bd7;
/** The system's windows, as the client numbers them (a script's canvas kind is 0x5000 more). */
const REWARD = 0x5000 + 0x7c41,
  CONFIRM = 0x5000 + 0x7c42;

const press = (m: Mobile, kind: number, button: number): void => {
  const open = [...m.gumps].find(([, g]) => g.typeId === kind);
  assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
  answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
};
const has = (m: Mobile, kind: number): boolean =>
  [...m.gumps.values()].some((g) => g.typeId === kind);

async function world(era: EraKey = 'hs') {
  const s = scene();
  const kinds = [...SPECIES.map((one) => one.key), 'huntmaster'];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this part's scripts: others are being written alongside.
  assert.deepEqual(
    s.scripts.errors.filter((e) => /hunt|taxidermy|food|trade/.test(e.where)),
    [],
  );
  const hunt = s.world.services.get('huntmaster') as unknown as Huntmaster | undefined;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const mobileOf = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const has = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const giveTo = (m: Mobile, to: Being, thing: Thing): boolean =>
    (
      s.scripts as unknown as {
        systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
      }
    ).systems.given(m, mobileOf(to), s.world.items.get(thing.serial));
  const pickThing = (m: Mobile, thing: Thing): void => s.pick(m, s.world.items.get(thing.serial)!);
  const trade = s.world.services.get('trade') as unknown as {
    chooseMenu(viewer: Being, serial: number, index: number): void;
  };
  const hero = s.person(1, 'Hero', 760, 2150);
  const master = s.npcs.spawn('huntmaster', { map: 0, x: 761, y: 2150, z: 0 }, 0)!;
  const beast = (kind: string, x = 762, y = 2150) => s.npcs.spawn(kind, { map: 0, x, y, z: 0 }, 0)!;
  const corpseOf = (kind: string): Thing | undefined =>
    [...s.world.items.all()]
      .map((record) => s.scripts.thing(record))
      .filter((one) => one.graphic === 0x2006 && one.data['creature'] === kind)
      .at(-1);
  /** Buys a permit through the Huntmaster's menu, with the gold in the bank. */
  const buy = (m: Mobile): void => {
    being(m).bankBox.add(GOLD, 5000);
    trade.chooseMenu(being(m), master.serial, 0);
  };
  const status = (): HuntStatus => hunt!.status();
  return {
    s,
    hunt: hunt!,
    being,
    pack,
    has,
    use,
    giveTo,
    pickThing,
    trade,
    hero,
    master,
    beast,
    corpseOf,
    buy,
    status,
  };
}

/** A permit documenting a bear killed by the hero, measured by the roll given. */
async function documented(roll = 0) {
  const w = await world();
  w.buy(w.hero);
  const permit = w.has(w.hero, 'hunting permit')!;
  w.s.combat.kill(w.beast('grizzlybear'), w.hero);
  w.use(w.hero, permit);
  withLuck(roll, () => w.pickThing(w.hero, w.corpseOf('grizzlybear')!));
  return { ...w, permit };
}

describe("The Huntmaster's Challenge (High Seas, Publish 88)", () => {
  test('is not offered before High Seas', async () => {
    const w = await world('sa');
    assert.equal(w.s.world.services.get('huntmaster'), undefined);
  });

  test('a permit costs 5,000 gold from the bank, one at a time', async () => {
    const w = await world();
    w.trade.chooseMenu(w.being(w.hero), w.master.serial, 0);
    assert.ok(w.s.clilocs(w.hero).includes(500382), 'nothing in the bank');
    assert.equal(w.has(w.hero, 'hunting permit'), undefined);
    w.buy(w.hero);
    const permit = w.has(w.hero, 'hunting permit');
    assert.ok(permit);
    assert.equal(w.being(w.hero).bankBox.gold, 0);
    assert.equal(permit.data['owner'], w.hero.serial);
    w.buy(w.hero);
    assert.ok(w.s.clilocs(w.hero).includes(1155702), 'you already have a hunting permit');
    assert.equal(w.being(w.hero).bankBox.gold, 5000, 'the second is not paid for');
    assert.equal(w.status().permits, 1);
    assert.ok(w.s.events.some((e) => e.type === 'huntmaster.permit'));
  });

  test('a kill made alone is documented: the hunter, date, place, species and measurement', async () => {
    const w = await documented(0);
    const kill = w.permit.data['kill'] as Record<string, unknown>;
    // A roll of nothing is the root of 0: the most a grizzly can be.
    assert.equal(kill['species'], 'grizzlybear');
    assert.equal(kill['measurement'], 790);
    assert.equal(kill['location'], 'a forest outside of Skara Brae');
    assert.ok(w.s.clilocs(w.hero).includes(1155713));
    const lines = w.hunt.lines(w.permit, 'permit');
    assert.deepEqual(
      lines.map((line) => line.cliloc),
      [1155708, 1155709, 1061114, 1155718, 1072789],
    );
    assert.equal(lines[0]!.args, 'Hero');
    assert.equal(lines[3]!.args, '#1015242');
    // Used once only.
    w.use(w.hero, w.permit);
    assert.ok(w.s.clilocs(w.hero).includes(1155712));
  });

  test('most kills measure near the least: a hundred less the root of the roll', async () => {
    // A roll of 0.99 is 9,900 of 10,000: its root 99, so one hundredth of the way, 400 + 3.
    const w = await documented(0.99);
    assert.equal((w.permit.data['kill'] as { measurement: number }).measurement, 403);
  });

  test('an alligator is measured by length and an eagle by wingspan', async () => {
    const w = await world();
    w.buy(w.hero);
    const permit = w.has(w.hero, 'hunting permit')!;
    w.s.combat.kill(w.beast('eagle'), w.hero);
    w.use(w.hero, permit);
    withLuck(0, () => w.pickThing(w.hero, w.corpseOf('eagle')!));
    assert.equal(w.hunt.lines(permit, 'permit').at(-1)!.cliloc, 1155710);
    assert.equal(SPECIES.find((one) => one.key === 'alligator')!.measuredBy, 'length');
  });

  test("another's kill, a living beast and other creatures are refused", async () => {
    const w = await world();
    const other = w.s.person(2, 'Other', 760, 2151);
    w.buy(w.hero);
    const permit = w.has(w.hero, 'hunting permit')!;
    w.s.combat.kill(w.beast('grizzlybear'), other);
    w.use(w.hero, permit);
    w.pickThing(w.hero, w.corpseOf('grizzlybear')!);
    assert.ok(w.s.clilocs(w.hero).includes(1155707), "you cannot document someone else's kill");
    // One the hero only helped with: the other did the most harm.
    const shared = w.beast('cougar');
    w.s.scripts.being(shared).damage(5, w.being(w.hero));
    w.s.combat.kill(shared, other);
    w.use(w.hero, permit);
    w.pickThing(w.hero, w.corpseOf('cougar')!);
    assert.equal(w.s.clilocs(w.hero).filter((n) => n === 1155707).length, 2);
    // A living beast is no kill.
    const living = w.beast('boar');
    w.use(w.hero, permit);
    w.s.pick(w.hero, living);
    assert.ok(w.s.clilocs(w.hero).includes(1155706));
    // Nor is a skeleton's corpse.
    w.s.combat.kill(w.beast('skeleton'), w.hero);
    w.use(w.hero, permit);
    w.pickThing(w.hero, w.corpseOf('skeleton')!);
    assert.equal(permit.data['kill'], undefined, 'nothing documented');
  });

  test('handed in, a kill takes the record; a tie shares it; a short one is told so', async () => {
    const w = await documented(0);
    assert.equal(w.giveTo(w.hero, w.being(w.master), w.permit), false, 'the permit comes back');
    assert.equal(w.permit.data['submitted'], true);
    let lead = w.status().leaders.find((one) => one.species === 'grizzlybear')!;
    assert.deepEqual(
      lead.entries.map((e) => [e.name, e.measurement]),
      [['Hero', 790]],
    );
    // The display shows it.
    w.hunt.staff('place');
    const display = [...w.s.world.items.all()]
      .map((record) => w.s.scripts.thing(record))
      .find(
        (one) => one.kind === 'hunting display trophy' && one.data['species'] === 'grizzlybear',
      );
    assert.ok(display);
    assert.equal(w.hunt.lines(display, 'display')[0]!.args, 'Hero');
    // Again: handed in once only.
    w.giveTo(w.hero, w.being(w.master), w.permit);
    assert.ok(w.s.clilocs(w.hero).includes(1155719));
    // A second hunter ties it.
    const second = w.s.person(3, 'Second', 760, 2152);
    w.buy(second);
    const theirs = w.has(second, 'hunting permit')!;
    w.s.combat.kill(w.beast('grizzlybear', 762, 2152), second);
    w.use(second, theirs);
    withLuck(0, () => w.pickThing(second, w.corpseOf('grizzlybear')!));
    w.giveTo(second, w.being(w.master), theirs);
    lead = w.status().leaders.find((one) => one.species === 'grizzlybear')!;
    assert.deepEqual(
      lead.entries.map((e) => e.name),
      ['Hero', 'Second'],
    );
    assert.equal(w.hunt.lines(display, 'display')[0]!.args, 'Hero', 'a tie leaves the display');
    // A third falls short.
    const third = w.s.person(4, 'Third', 760, 2153);
    w.buy(third);
    const short = w.has(third, 'hunting permit')!;
    w.s.combat.kill(w.beast('grizzlybear', 762, 2153), third);
    w.use(third, short);
    withLuck(0.99, () => w.pickThing(third, w.corpseOf('grizzlybear')!));
    w.giveTo(third, w.being(w.master), short);
    assert.ok(w.s.clilocs(third).includes(1155721));
    assert.equal(
      w.status().leaders.find((one) => one.species === 'grizzlybear')!.entries.length,
      2,
    );
    assert.ok(
      w.s.events.some((e) => e.type === 'huntmaster.submitted' && e.data['record'] === 'tie'),
    );
  });

  test('a kill of another month is not taken', async () => {
    const w = await documented(0);
    const kill = w.permit.data['kill'] as Record<string, unknown>;
    w.permit.set('kill', { ...kill, killed: Date.UTC(2014, 10, 20) });
    w.giveTo(w.hero, w.being(w.master), w.permit);
    assert.ok(w.s.clilocs(w.hero).includes(1155720));
    assert.notEqual(w.permit.data['submitted'], true);
  });

  test("the month's end makes each lead a point, ties and all, spent on a reward", async () => {
    const w = await documented(0);
    w.giveTo(w.hero, w.being(w.master), w.permit);
    assert.match(String(w.hunt.staff('end-month')), /1 leading kills/);
    assert.deepEqual(
      w.status().unclaimed.map((one) => [one.name, one.points]),
      [['Hero', 1]],
    );
    assert.equal(
      w.status().leaders.every((one) => one.entries.length === 0),
      true,
    );
    assert.ok(w.s.events.some((e) => e.type === 'huntmaster.month-ended'));
    // The rewards window from his menu: the Horn of Plenty (the second button), then OK.
    w.trade.chooseMenu(w.being(w.hero), w.master.serial, 1);
    press(w.hero, REWARD, 2);
    press(w.hero, CONFIRM, 1);
    assert.ok(w.has(w.hero, 'horn of plenty'), 'the horn is in the pack');
    assert.ok(w.s.clilocs(w.hero).includes(1073621));
    assert.deepEqual(w.status().unclaimed, [], 'the point is spent');
    assert.ok(w.s.events.some((e) => e.type === 'huntmaster.reward'));
    // With no points the window has no reward to press: its first button would be nothing.
    w.trade.chooseMenu(w.being(w.hero), w.master.serial, 1);
    press(w.hero, REWARD, 1);
    assert.equal(has(w.hero, CONFIRM), false);
  });

  test('the sash and the blade, as rewards', async () => {
    const w = await world();
    const sash = w.being(w.hero).give("ranger's guild sash", 1)!;
    assert.equal(sash.data['blessed'], true);
    assert.equal(sash.data['cliloc'], 1155744);
    const blade = w.being(w.hero).give("harvester's blade", 1)!;
    assert.equal(blade.hue, 1191);
    assert.deepEqual(blade.data['properties'], { spellChanneling: 1 });
  });

  test('a taxidermist makes a trophy of a documented permit, which is kept', async () => {
    const w = await documented(0);
    w.s.give(w.hero, BOARD, 10);
    w.hero.skills[SKILL_NAMES.indexOf('Carpentry')] = 900;
    const kit = w.being(w.hero).give('taxidermy kit', 1)!;
    w.use(w.hero, kit);
    w.pickThing(w.hero, w.permit);
    const trophy = w.has(w.hero, 'hunt trophy');
    assert.ok(trophy, 'a trophy');
    assert.equal(trophy.graphic, 0x9a26);
    assert.equal(trophy.data['cliloc'], 1123486);
    assert.equal(w.hunt.lines(trophy, 'trophy')[0]!.args, 'Hero');
    assert.equal(w.hunt.lines(trophy, 'trophy').at(-1)!.cliloc, 1072225);
    assert.ok(w.permit.exists, 'the permit is kept');
    assert.equal(w.permit.data['trophyMade'], true);
    assert.equal(kit.exists, false, 'the kit is used up');
  });

  test("the title deed gives Huntmaster's Champion once", async () => {
    const w = await world();
    const deed = w.being(w.hero).give("huntmaster's title deed", 1)!;
    w.use(w.hero, deed);
    assert.ok(w.s.clilocs(w.hero).includes(1155605));
    assert.deepEqual(w.being(w.hero).saved['rewardTitles'], [1155727]);
    assert.equal(deed.exists, false);
    const again = w.being(w.hero).give("huntmaster's title deed", 1)!;
    w.use(w.hero, again);
    assert.ok(w.s.clilocs(w.hero).includes(1073626));
  });

  test('the Horn of Plenty: ten charges, each a gift of the season', async () => {
    const w = await world();
    const horn = w.being(w.hero).give('horn of plenty', 1)!;
    assert.equal(horn.data['uses'], 10);
    // Its November charge a day is not due (the test may run in November).
    horn.set('nextRecharge', Number.MAX_SAFE_INTEGER);
    // 0.0 is the first of the ten: a sweet potato pie, of six slices.
    withLuck(0, () => w.use(w.hero, horn));
    const pie = w.has(w.hero, 'sweet potato pie');
    assert.ok(pie);
    assert.equal(horn.data['uses'], 9);
    w.use(w.hero, pie);
    assert.ok(w.has(w.hero, 'slice of pie'));
    assert.equal(pie.data['pieces'], 5);
    assert.equal(pie.graphic, 0x4c02, 'cut, it shows so');
    // 0.4 is a live turkey: no charge is spent.
    withLuck(0.45, () => w.use(w.hero, horn));
    assert.ok(w.s.clilocs(w.hero).includes(1153512));
    assert.equal(horn.data['uses'], 9);
    // 0.6 a potted coffee plant; 0.7 the roasting pig's deed.
    withLuck(0.65, () => w.use(w.hero, horn));
    assert.ok(w.has(w.hero, 'potted coffee plant'));
    withLuck(0.75, () => w.use(w.hero, horn));
    assert.ok(w.has(w.hero, 'roasting pig on a spit deed'));
    // 0.5 a nap of ten seconds.
    withLuck(0.55, () => w.use(w.hero, horn));
    assert.equal(w.being(w.hero).frozen, true);
    w.s.clock.advance(10_500);
    assert.equal(w.being(w.hero).frozen, false);
    // The dishes are eaten as food of their own filling.
    const slice = w.has(w.hero, 'slice of pie')!;
    assert.equal(slice.data['fill'], 1);
    w.being(w.hero).save('hunger', 10);
    w.use(w.hero, slice);
    assert.equal(w.being(w.hero).saved['hunger'], 11);
  });

  test('the coffee plant grows only locked down, and is picked at its fourth stage', async () => {
    const w = await world();
    const gm = w.s.person(9, 'Staff', 760, 2149);
    gm.accessLevel = 2 as never;
    const plant = w.being(w.hero).give('potted coffee plant', 1)!;
    // Set down between them.
    plant.place({ map: 0, x: 761, y: 2149, z: 0 });
    plant.set('grownAt', Date.now() - 4 * 24 * 3_600_000);
    w.use(gm, plant);
    assert.equal(plant.graphic, 0x9a20, 'not locked down, it does not grow');
    assert.ok(w.s.clilocs(gm).includes(1155695), 'not ready');
    // Locked down three days and more: three stages, to its fourth, and picked.
    plant.set('lockedDown', gm.serial);
    plant.set('grownAt', Date.now() - 3 * 23 * 3_600_000 - 1000);
    w.use(gm, plant);
    assert.ok(w.s.clilocs(gm).includes(1155694));
    assert.ok(w.has(gm, 'coffee pod'), 'a pod');
    assert.equal(plant.graphic, 0x9a22, 'back a stage');
    // A player not of its house may not pick it.
    w.use(w.hero, plant);
    assert.equal(w.has(w.hero, 'coffee pod'), undefined);
  });

  test('the roasting pig is placed only in a house', async () => {
    const w = await world();
    const deed = w.being(w.hero).give('roasting pig on a spit deed', 1)!;
    w.use(w.hero, deed);
    // South, then a spot outside any house.
    const choice = [...w.hero.gumps].at(-1)!;
    w.s.answer(w.hero, choice[0], choice[1].typeId, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(w.hero.targetRequest, 'asked where');
    w.s.pick(w.hero, { x: 760, y: 2150 });
    assert.ok(deed.exists, 'the deed is kept');
    assert.ok(
      w.s.clilocs(w.hero).includes(500274),
      'you can only place this in a house that you own',
    );
    assert.equal(
      [...w.s.world.items.all()].some(
        (one) => w.s.scripts.thing(one).kind === 'roasting pig on a spit',
      ),
      false,
    );
  });

  test('staff place the Huntmaster and the display, and take them away', async () => {
    const w = await world();
    const said = w.hunt.staff('place');
    assert.match(String(said), /Placed/);
    // A huntmaster spawner and 18 tables and 9 trophies, on Felucca (Trammel is not open in the test's world, or is).
    assert.ok(w.status().placed.things >= 27);
    assert.match(String(w.hunt.staff('place')), /stand already/);
    assert.match(String(w.hunt.staff('remove')), /Took away/);
    assert.equal(w.status().placed.things, 0);
  });

  test('a permit names the wilds by the facet', () => {
    assert.equal(wildsAt(0, 3500, 2500), 'a forest near Ocllo');
    assert.equal(wildsAt(1, 3500, 2500), 'a forest near New Haven');
    assert.equal(wildsAt(3, 10, 10), 'somewhere in Malas');
    assert.equal(wildsAt(0, 5000, 100), 'an unknown location');
  });

  test("the month ends as the shard's month turns: once, however many months the server was down over", async () => {
    const real = Date.now;
    try {
      Date.now = () => Date.UTC(2026, 10, 20, 12);
      const w = await documented(0);
      w.giveTo(w.hero, w.being(w.master), w.permit);
      assert.equal(w.status().month, '2026-11');
      w.s.clock.advance(1_000);
      // Down from November into February: the month is ended once as it comes back, a point for the lead.
      Date.now = () => Date.UTC(2027, 1, 10, 12);
      const again = w.s.restart();
      await again.scripts.load(null);
      again.clock.advance(1_000);
      const hunt = again.world.services.get('huntmaster') as unknown as Huntmaster;
      const ended = again.events.filter((e) => e.type === 'huntmaster.month-ended');
      assert.equal(ended.length, 1, 'ended once');
      assert.equal(ended[0]!.data['month'], '2026-11');
      assert.equal(hunt.status().month, '2027-02');
      assert.deepEqual(
        hunt.status().unclaimed.map((one) => one.points),
        [1],
      );
      again.clock.advance(61_000);
      assert.equal(again.events.filter((e) => e.type === 'huntmaster.month-ended').length, 1);
    } finally {
      Date.now = real;
    }
  });

  test("in the shard's time zone: the month turns at its midnight, and the horn's November is its own", async () => {
    const real = Date.now;
    try {
      Date.now = () => Date.UTC(2026, 10, 20, 12);
      const w = await documented(0);
      w.giveTo(w.hero, w.being(w.master), w.permit);
      w.s.scripts.setSetting('system:schedule', 'timeZone', 'America/New_York');
      const ended = () => w.s.events.filter((e) => e.type === 'huntmaster.month-ended').length;
      // Midnight UTC on the 1st of December is still November in New York.
      Date.now = () => Date.UTC(2026, 11, 1, 3);
      w.s.clock.advance(61_000);
      assert.equal(ended(), 0);
      assert.equal(w.status().month, '2026-11');
      // In New York's November, the horn gets back its charge a day.
      const horn = w.being(w.hero).give('horn of plenty', 1)!;
      horn.set('uses', 9);
      horn.set('nextRecharge', 0);
      withLuck(0.45, () => w.use(w.hero, horn));
      assert.equal(horn.data['uses'], 10, 'November in New York');
      // New York's midnight: the month ends, at once.
      Date.now = () => Date.UTC(2026, 11, 1, 5, 0, 1);
      w.s.clock.advance(1_000);
      assert.equal(ended(), 1);
      assert.equal(w.status().month, '2026-12');
      // In New York's December, none.
      horn.set('uses', 9);
      horn.set('nextRecharge', 0);
      withLuck(0.45, () => w.use(w.hero, horn));
      assert.equal(horn.data['uses'], 9, 'December: no charge back');
    } finally {
      Date.now = real;
    }
  });
});
