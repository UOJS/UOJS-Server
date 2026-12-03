import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { join } from 'node:path';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Despise } from '../scripts/game/features/despise/index.ts';
import type { ExodusEncounter } from '../scripts/game/features/exodus/index.ts';
import type { GoingGumshoe } from '../scripts/game/features/going-gumshoe/index.ts';
import { TRAILS } from '../scripts/game/features/going-gumshoe/_data.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

const STEALING = SKILL_NAMES.indexOf('Stealing');
const DETECTING = SKILL_NAMES.indexOf('Detecting Hidden');
const xyz = (item: ItemRecord): { x: number; y: number } => item.place as { x: number; y: number };

async function factionsIn(era: EraKey, from?: Scene) {
  const s = from ?? scene();
  if (!from) {
    s.world.maps.set(0, {
      id: 0,
      name: 'Felucca',
      fileIndex: 0,
      width: 7168,
      height: 4096,
      tiles: undefined,
    });
    s.world.maps.set(1, {
      id: 1,
      name: 'Trammel',
      fileIndex: 1,
      width: 7168,
      height: 4096,
      tiles: undefined,
    });
    s.world.setEra(era, { by: 'a test', backup: null });
  }
  await s.scripts.load(null);
  const factions = s.world.services.get('factions') as unknown as {
    generate(): number;
    factionOf(who: number): string | undefined;
    sigilOf(town: string): { serial: number } | undefined;
  };
  factions.generate();
  const built = (key: string): ItemRecord =>
    s.world.items.get(
      (s.world.scriptData.get('factions')?.get('built') as { things: Record<string, number> })
        .things[key]!,
    )!;
  const at = (who: Mobile, x: number, y: number, map = 0): void =>
    s.world.relocate(who, { x, y, z: 0, map });
  const join = (who: Mobile, faction: string): void => {
    const stone = built(`join:${faction}`);
    at(who, xyz(stone).x, xyz(stone).y + 1);
    s.scripts.use(who, stone);
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, 1);
    assert.equal(factions.factionOf(who.serial), faction);
  };
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, factions, at, join, being };
}

describe('Factions: skill loss stops skill gain', () => {
  for (const [era, learns] of [
    ['lbr', true],
    ['aos', false],
  ] as const)
    test(`in skill loss one ${learns ? 'still learns before' : 'learns nothing from'} Age of Shadows (${era})`, async () => {
      const { s, join, at } = await factionsIn(era);
      const [k, v] = [
        s.person(1, 'Killer', 30, 30),
        s.person(2, 'Victim', 30, 30, { [STEALING]: 90 }),
      ];
      join(k, 'minax');
      join(v, 'council');
      at(k, 200, 200);
      at(v, 201, 200);
      assert.equal(s.world.adjusted?.('skillGain', v, 'Stealing', 0.5), 0.5, 'before');
      s.combat.kill(v, k);
      assert.equal(s.world.adjusted?.('skillGain', v, 'Stealing', 0.5), learns ? 0.5 : 0);
      s.clock.advance(21 * 60_000);
      assert.equal(s.world.adjusted?.('skillGain', v, 'Stealing', 0.5), 0.5, 'after');
    });

  test('it holds over a restart: still lost and learning nothing as they come back, and over when its time is up', async () => {
    const { s, join, at, being } = await factionsIn('aos');
    const [k, v] = [
      s.person(1, 'Killer', 30, 30),
      s.person(2, 'Victim', 30, 30, { [STEALING]: 90 }),
    ];
    join(k, 'minax');
    join(v, 'council');
    at(k, 200, 200);
    at(v, 201, 200);
    s.combat.kill(v, k);
    assert.equal(Math.round(being(v).skill('Stealing') * 10), 600);
    s.clock.advance(60_000);
    const again = s.restart();
    await factionsIn('aos', again);
    const back = again.enter(v.serial);
    const them = again.scripts.being(back);
    assert.equal(Math.round(them.skill('Stealing') * 10), 600, 'still lost');
    assert.equal(again.world.adjusted?.('skillGain', back, 'Stealing', 0.5), 0);
    again.clock.advance(20 * 60_000);
    assert.equal(Math.round(them.skill('Stealing') * 10), 900, 'back');
    assert.equal(again.world.adjusted?.('skillGain', back, 'Stealing', 0.5), 0.5);
  });
});

describe('Factions: a sigil looked at', () => {
  test('before Age of Shadows a single click tells its state under its name; from it, its name alone (the tooltip says the rest)', async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s, factions } = await factionsIn(era);
      const viewer = s.person(1, 'Viewer', 30, 30);
      const sigil = s.world.items.get(factions.sigilOf('britain')!.serial)!;
      const looks = s.scripts.looks(sigil, viewer);
      if (era === 'lbr') {
        assert.ok(Array.isArray(looks), JSON.stringify(looks));
        assert.deepEqual((looks as unknown[]).slice(1), [{ cliloc: 1042256 }, { cliloc: 1042259 }]);
        assert.equal(typeof (looks as unknown[])[0], 'string');
      } else assert.equal(typeof looks, 'string');
    }
  });
});

describe('Despise: points', () => {
  test('addPoints gives and takes, never below none, and is what the wisp counts', async () => {
    const s = scene();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const despise = s.world.services.get('despise') as unknown as Despise;
    const who = s.scripts.being(s.person(1, 'Ann', 30, 30));
    assert.equal(despise.addPoints(who, 1000), 1000);
    assert.equal(despise.points(who), 1000);
    assert.equal(despise.addPoints(who, -300), 700);
    assert.equal(despise.addPoints(who, -5000), 0);
    assert.equal(who.saved['despiseCrystals'], 0);
  });

  test('the Despicable Quiver has Lower Ammo Cost 30', async () => {
    const s = scene();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const who = s.scripts.being(s.person(1, 'Ann', 30, 30));
    const quiver = who.pack!.add('despicable quiver')!;
    assert.equal((quiver.data['properties'] as Record<string, number>)['lowerAmmoCost'], 30);
  });
});

describe('Passive Detecting Hidden: what a feature lets be sensed', () => {
  test("Exodus's supply caches: sensed within four tiles by one of 80 or more, by a chance of the skill in 300, and not found by it", async () => {
    const s = scene();
    for (const [id, name, width, height] of [
      [0, 'Felucca', 7168, 4096],
      [2, 'Ilshenar', 2304, 1600],
    ] as const)
      s.world.maps.set(id, {
        ...s.world.map(0),
        id,
        name,
        fileIndex: id,
        width,
        height,
        tiles: undefined,
      });
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const exodus = s.world.services.get('exodus-encounter') as unknown as ExodusEncounter & {
      generate(): number;
      sense(by: Being, range: number): boolean;
    };
    exodus.generate();
    s.clock.advance(30_100);
    const place = (serial: number, skill: number, x: number, y: number): Being => {
      const m = s.person(serial, `P${serial}`, x, y, { [DETECTING]: skill });
      s.scripts.engine.teleport(s.scripts.being(m), { map: 2, x, y, z: 0 });
      return s.scripts.being(m);
    };
    const look = place(9, 0, 1985, 116);
    const chest: Thing = s.scripts.engine
      .thingsNear(look, 60)
      .find((thing) => thing.kind === 'exodus chest')!;
    assert.ok(chest?.hidden);
    const keen = place(1, 90, chest.spot!.x + 3, chest.spot!.y);
    assert.equal(
      withLuck(0.29, () => exodus.sense(keen, 8)),
      true,
      '87 < 90',
    );
    assert.equal(
      withLuck(0.31, () => exodus.sense(keen, 8)),
      false,
      '93 is not below 90',
    );
    assert.equal(chest.hidden, true, 'not found by it');
    const dull = place(2, 79, chest.spot!.x + 3, chest.spot!.y);
    assert.equal(
      withLuck(0, () => exodus.sense(dull, 8)),
      false,
      'below 80',
    );
    const far = place(3, 100, chest.spot!.x + 6, chest.spot!.y);
    const nearer = s.scripts.engine
      .thingsNear(far, 4)
      .some((thing) => thing.kind === 'exodus chest' && thing.hidden);
    if (!nearer)
      assert.equal(
        withLuck(0, () => exodus.sense(far, 8)),
        false,
        'six tiles off',
      );
  });
});

describe('Passive Detecting Hidden: Going Gumshoe', () => {
  test('a hidden trap door within four tiles is sensed one time in ten, and stays hidden; walking by no longer finds it', async () => {
    const s = scene();
    for (const map of [
      { id: 0, name: 'Felucca', width: 7168, height: 4096 },
      { id: 1, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
    ])
      s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
    const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
    s.world.content = {
      ...s.world.content,
      regions: real.regions,
      decoration: real.decoration,
    } as typeof s.world.content;
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(2000);
    const gg = s.world.services.get('going-gumshoe') as unknown as GoingGumshoe;
    const trail = TRAILS[0]!;
    const door = [...s.world.items.at(1, trail.door.x, trail.door.y)]
      .map((one) => s.scripts.thing(one))
      .find((one) => one.kind === 'gumshoe trap door')!;
    assert.equal(door.hidden, true);
    const hero = s.person(1, 'Hero', 10, 10, { [DETECTING]: 100 });
    s.world.relocate(hero, { map: 1, x: trail.door.x + 3, y: trail.door.y, z: 0 });
    const me = s.scripts.being(hero);
    assert.equal(
      withLuck(0.09, () => gg.sense(me, 8)),
      true,
    );
    assert.equal(
      withLuck(0.11, () => gg.sense(me, 8)),
      false,
    );
    withLuck(0, () => {
      s.world.relocate(hero, { map: 1, x: trail.door.x + 2, y: trail.door.y, z: 0 });
      s.scripts.stepped(hero);
    });
    assert.equal(door.hidden, true, 'not found by walking');
    assert.ok(
      s.clilocs(hero).includes(1153493),
      'Your keen senses detect something hidden in the area...',
    );
    s.world.relocate(hero, { map: 1, x: trail.door.x + 5, y: trail.door.y, z: 0 });
    assert.equal(
      withLuck(0, () => gg.sense(me, 8)),
      false,
      'five tiles off',
    );
  });
});

describe("The Gauntlet's healer", () => {
  test('asks his five thousand in the window of a healer who asks a fee, and takes it from the bank only if paid', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic: number) =>
      graphic === 0x0eed ? { layer: 0, container: false, stackable: true } : traits(graphic);
    const doom = s.world.services.get('doom') as unknown as { healerThinks(healer: Being): void };
    const healer = s.scripts.being(s.npcs.spawn('skeleton', { map: 0, x: 50, y: 50, z: 0 }, 0)!);
    const rich = s.person(1, 'Rich', 52, 50);
    const poor = s.person(2, 'Poor', 51, 51);
    s.scripts.being(rich).bankBox.add(0x0eed, 6000);
    for (const m of [rich, poor]) s.combat.kill(m);
    doom.healerThinks(healer);
    const answer = (m: Mobile, switches: number[]): void => {
      const [serial, open] = [...m.gumps.entries()].at(-1)!;
      answerGump(m, serial, open.typeId, { button: 2, switches, text: new Map() });
    };
    answer(rich, [1]);
    assert.equal(s.scripts.being(rich).dead, false, 'raised');
    assert.ok(s.clilocs(rich).includes(1060398), 'withdrawn');
    assert.ok(s.clilocs(rich).includes(1060022), 'what is left');
    answer(poor, [1]);
    assert.equal(s.scripts.being(poor).dead, true);
    assert.ok(s.clilocs(poor).includes(1060020), 'not enough in the bank');
  });
});
