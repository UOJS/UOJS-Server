import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { canvasLayout } from '../src/scripting/runtime.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { moonPhase } from '../scripts/game/items/clocks.ts';
import { MOON_RING, gatesSheet, moonGateFrom } from '../scripts/game/world/public-moongates.ts';
import { scene } from './support/scene.ts';

/**
 * The public moongates: the game's "Pick your destination:" window from
 * Renaissance on, and the gates of the moons before it.
 */

/** The clock the moons are read by, held where a test puts it. */
const realNow = Date.now;
const setNow = (at: number): void => {
  Date.now = () => at;
};
afterEach(() => {
  Date.now = realNow;
});

async function world(era: EraKey) {
  const s = scene();
  s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const gateAt = (map: number, x: number, y: number) =>
    s.world.items.at(map, x, y).find((item) => s.scripts.thing(item).kind === 'public moongate');
  /** OKAY (1) or CANCEL (0) on the window open, with the round buttons on by their numbers. */
  const press = (m: Mobile, button: number, switches: number[] = []): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'the window is open');
    answerGump(m, serial, open.typeId, { button, switches, text: new Map() });
  };
  return { s, gateAt, press };
}

describe("the public moongate's window", () => {
  test('laid out as the game lays it: the frame, OKAY and CANCEL, the facets down the left, each page its gates as round buttons', () => {
    const sheet = gatesSheet(
      [
        { map: 1, name: 1012000, picked: 1012012, towns: [1012003, 1012004] },
        { map: 0, name: 1012001, picked: 1012013, towns: [1012003, 'Magincia'] },
      ],
      0,
    );
    const canvas = sheet.canvas();
    assert.deepEqual(canvas.at, [100, 100]);
    const { layout } = canvasLayout(canvas, undefined);
    // From Felucca: Felucca's page is the first, Trammel's the second; the rows stay in the facets' order.
    assert.equal(
      layout.toString(),
      [
        '{ resizepic 0 0 5054 380 280 }',
        '{ button 10 210 4005 4007 1 0 1 }{ xmfhtmlgump 45 210 140 25 1011036 0 0 }',
        '{ button 10 235 4005 4007 1 0 0 }{ xmfhtmlgump 45 235 140 25 1011012 0 0 }',
        '{ xmfhtmlgump 5 5 200 20 1012011 0 0 }',
        '{ button 10 35 2117 2118 0 2 0 }{ xmfhtmlgump 30 35 150 20 1012000 0 0 }',
        '{ button 10 60 2117 2118 0 1 0 }{ xmfhtmlgump 30 60 150 20 1012001 0 0 }',
        '{ page 1 }',
        '{ button 10 60 2117 2118 0 1 0 }{ xmfhtmlgump 30 60 150 20 1012013 0 0 }',
        '{ radio 200 35 210 211 0 0 }{ xmfhtmlgump 225 35 150 20 1012003 0 0 }',
        '{ radio 200 60 210 211 0 1 }{ htmlgump 225 60 150 20 0 0 0 }',
        '{ page 2 }',
        '{ button 10 35 2117 2118 0 2 0 }{ xmfhtmlgump 30 35 150 20 1012012 0 0 }',
        '{ radio 200 35 210 211 0 100 }{ xmfhtmlgump 225 35 150 20 1012003 0 0 }',
        '{ radio 200 60 210 211 0 101 }{ xmfhtmlgump 225 60 150 20 1012004 0 0 }',
      ].join(''),
    );
    assert.deepEqual([...layout.lines], ['Magincia']);
  });

  test('from Renaissance: a gate picked, then OKAY, takes the player there; CANCEL, or OKAY with none picked, does nothing', async () => {
    const { s, gateAt, press } = await world('uor');
    const gate = gateAt(0, 1336, 1997);
    assert.ok(gate, "Felucca's Britain gate stands");
    const m = s.person(1, 'M', 1336, 1998);
    s.scripts.use(m, gate);
    press(m, 0, [100]);
    assert.deepEqual([m.map, m.x, m.y], [0, 1336, 1998], 'cancelled');
    s.scripts.use(m, gate);
    press(m, 1);
    assert.deepEqual([m.map, m.x, m.y], [0, 1336, 1998], 'none picked');
    // Felucca is the first page from Felucca; Trammel's Moonglow is the second page's first, 100.
    s.scripts.use(m, gate);
    press(m, 1, [100]);
    assert.deepEqual([m.map, m.x, m.y], [1, 4467, 1283]);
  });

  test("Buccaneer's Den's gate is Renaissance's; Magincia is named in words before High Seas, by the client's words from it", async () => {
    const gates = async (era: EraKey) =>
      (
        (await world(era)).s.world.services.get('public-moongates') as unknown as {
          gates(): { map: number; towns: { name: string; cliloc?: number }[] }[];
        }
      )
        .gates()
        .find((one) => one.map === 0)!.towns;
    assert.equal(
      (await gates('t2a')).some((town) => town.name === "Buccaneer's Den"),
      false,
    );
    assert.equal(
      (await gates('uor')).find((town) => town.name === "Buccaneer's Den")?.cliloc,
      1019001,
    );
    assert.equal((await gates('aos')).find((town) => town.name === 'Magincia')?.cliloc, undefined);
    assert.equal((await gates('hs')).find((town) => town.name === 'New Magincia')?.cliloc, 1012010);
  });
});

describe('the gates of the moons, before Renaissance', () => {
  test('the ring: a gate leads as many gates on clockwise as Trammel is ahead of Felucca', () => {
    assert.equal(moonGateFrom('Trinsic', 1, 0), 'Minoc');
    assert.equal(moonGateFrom('Minoc', 4, 3), 'Yew');
    assert.equal(moonGateFrom('Trinsic', 2, 0), 'Yew');
    assert.equal(moonGateFrom('Jhelom', 2, 0), 'Moonglow');
    assert.equal(moonGateFrom('Moonglow', 6, 0), 'Jhelom');
    assert.equal(moonGateFrom('Trinsic', 0, 2), 'Magincia');
    assert.equal(moonGateFrom('Magincia', 7, 1), 'Britain');
    assert.equal(moonGateFrom('Britain', 6, 0), 'Yew');
    assert.equal(moonGateFrom('Yew', 3, 3), undefined, 'level moons: nowhere');
    assert.equal(moonGateFrom("Buccaneer's Den", 1, 0), undefined);
  });

  /** A moment, from a fixed one on, at which the moons stand so many apart as seen from x. */
  const whenApart = (steps: number, x: number): number => {
    const from = Date.UTC(2026, 0, 1);
    for (let at = from; at < from + 4 * 3600_000; at += 5000) {
      setNow(at);
      if ((((moonPhase(1, x) - moonPhase(0, x)) % 8) + 8) % 8 === steps) return at;
    }
    throw new Error(`the moons never stand ${steps} apart`);
  };

  test('in The Second Age a gate offers no window: it sends one where the moons say, or nowhere when they are level', async () => {
    const { s, gateAt } = await world('t2a');
    const gate = gateAt(0, 1336, 1997);
    assert.ok(gate, "Britain's gate stands");
    const m = s.person(1, 'M', 1336, 1998);
    for (let steps = 1; steps < 8; steps++) {
      setNow(whenApart(steps, 1336));
      s.world.relocate(m, { map: 0, x: 1336, y: 1998, z: 0 });
      s.scripts.use(m, gate);
      assert.equal(m.gumps.size, 0, 'no window');
      const to = MOON_RING[(MOON_RING.indexOf('Britain') + steps) % 8];
      const town = {
        Moonglow: [4467, 1283],
        Magincia: [3563, 2139],
        'Skara Brae': [643, 2067],
        Trinsic: [1828, 2948],
        Minoc: [2701, 692],
        Yew: [771, 752],
        Jhelom: [1499, 3771],
      }[to as string];
      assert.deepEqual([m.map, m.x, m.y], [0, ...town!], `${steps} on: ${to}`);
    }
    setNow(whenApart(0, 1336));
    s.world.relocate(m, { map: 0, x: 1336, y: 1998, z: 0 });
    s.scripts.use(m, gate);
    assert.deepEqual([m.x, m.y], [1336, 1998], 'level moons: nowhere');
    assert.equal(m.gumps.size, 0);
  });

  test('a criminal is refused as at any gate', async () => {
    const { s, gateAt } = await world('t2a');
    const gate = gateAt(0, 1336, 1997)!;
    const m = s.person(1, 'M', 1336, 1998);
    s.scripts.being(m).setCriminal(true);
    assert.equal(s.scripts.being(m).criminal, true);
    setNow(whenApart(2, 1336));
    s.scripts.use(m, gate);
    assert.deepEqual([m.x, m.y], [1336, 1998]);
    assert.equal(s.clilocs(m).at(-1), 1005561);
  });
});
