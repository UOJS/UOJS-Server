import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { placeTree, searchWordsOf } from '../scripts/game/go-window.ts';
import { scene, type Scene } from './support/scene.ts';

/** The last window a mobile was sent, as the client reads it: its words, its buttons by the words beside them, its boxes to type in. */
function windowOf(s: Scene, who: Mobile) {
  const packet = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
  assert.ok(packet, `${who.name} was sent no window`);
  const g = readGump(packet);
  const parts = [...g.layout.matchAll(/\{ (\w+) ([^}]*) \}/g)].map((m) => ({
    kind: m[1]!,
    args: m[2]!.trim().split(/\s+/).map(Number),
  }));
  const words = (one: { kind: string; args: number[] } | undefined): string | undefined =>
    one?.kind === 'text'
      ? g.lines[one.args[3]!]
      : one?.kind === 'croppedtext'
        ? g.lines[one.args[5]!]
        : one?.kind === 'htmlgump'
          ? g.lines[one.args[4]!]?.replace(/<[^>]*>/g, '')
          : undefined;
  const buttons = parts.flatMap((one, i) =>
    one.kind === 'button' ? [{ id: one.args[6]!, label: words(parts[i + 1]) ?? '' }] : [],
  );
  const entries = parts
    .filter((one) => one.kind === 'textentrylimited' || one.kind === 'textentry')
    .map((one) => one.args[5]!);
  return { serial: g.serial, typeId: g.typeId, buttons, entries, text: g.lines.join('\n') };
}

/** Presses the button beside words that begin so, with words typed in the search box. */
function press(s: Scene, who: Mobile, label: string, search = ''): void {
  const w = windowOf(s, who);
  const found =
    w.buttons.find((one) => one.label === label) ??
    w.buttons.find((one) => one.label.startsWith(label));
  assert.ok(found, `no "${label}" among ${w.buttons.map((b) => b.label).join(', ')}`);
  const text = new Map<number, string>();
  if (w.entries[0] !== undefined) text.set(w.entries[0], search);
  answerGump(who, w.serial, w.typeId, { button: found.id, switches: [], text });
}

async function setUp() {
  const s = scene([
    { ...TEST_MAPS[0]!, name: 'Felucca' },
    { ...TEST_MAPS[0]!, id: 1, name: 'Trammel' },
    { ...TEST_MAPS[0]!, id: 2, name: 'Ilshenar' },
  ]);
  await s.scripts.load(null);
  // The places as content/places.json gives them, once the scripts have loaded the content.
  Object.assign(s.world.content, {
    places: [
      { name: 'Despise Level 2', path: ['Dungeons', 'Despise'], map: 0, x: 40, y: 41, z: 0 },
      { name: 'Despise Level 10', path: ['Dungeons', 'Despise'], map: 0, x: 46, y: 47, z: 0 },
      { name: 'Despise Entrance', path: ['Dungeons', 'Despise'], map: 0, x: 44, y: 45, z: 0 },
      { name: 'Valor', path: ['Shrines'], map: 0, x: 50, y: 51 },
      { name: 'Britain Bank', path: ['Towns', 'Britain'], map: 1, x: 60, y: 61, z: 0 },
      { name: 'Elf Garden', path: ['Landmarks'], map: 0, x: 52, y: 53, since: 'ml' },
    ],
  });
  const gm = s.person(1, 'GM', 30, 30);
  gm.accessLevel = 1;
  return { s, gm };
}

describe('the Go window', () => {
  test('groups first, then places, each by name with numbers in order; a group says how many it holds', () => {
    const nodes = placeTree([
      { id: 'a', name: 'Despise Level 10', path: ['Dungeons', 'Despise'], map: 0 },
      { id: 'b', name: 'Despise Level 2', path: ['Dungeons', 'Despise'], map: 0 },
      { id: 'c', name: 'Covetous', path: ['Dungeons'], map: 0 },
      { id: 'd', name: 'Valor', path: ['Shrines'], map: 0 },
    ]);
    assert.deepEqual(
      nodes.map((one) => one.label),
      ['Dungeons (3)', 'Shrines (1)'],
    );
    const dungeons = nodes[0]!.children!;
    assert.deepEqual(
      dungeons.map((one) => [one.key, one.label]),
      [
        ['g:/Dungeons/Despise', 'Despise (2)'],
        ['p:c', 'Covetous'],
      ],
    );
    assert.deepEqual(
      dungeons[0]!.children!.map((one) => one.label),
      ['Despise Level 2', 'Despise Level 10'],
    );
    assert.deepEqual(searchWordsOf('Shrine of  Valor'), ['shrine', 'valor']);
  });

  test('[go alone opens it on this map; a group opened and a place chosen goes there, the window kept open', async () => {
    const { s, gm } = await setUp();
    s.scripts.command(gm, '[go');
    let w = windowOf(s, gm);
    assert.match(w.text, /Go: Felucca/);
    // Felucca's groups, closed; the map of another era's place is not counted, nor its place shown.
    assert.ok(w.buttons.some((b) => b.label === 'Dungeons (3)'));
    assert.ok(!w.buttons.some((b) => b.label.startsWith('Landmarks')));
    assert.ok(!w.text.includes('Despise Entrance'));
    press(s, gm, 'Dungeons (3)');
    press(s, gm, 'Despise (3)');
    w = windowOf(s, gm);
    assert.deepEqual(
      w.buttons.filter((b) => b.label.startsWith('Despise ')).map((b) => b.label),
      ['Despise (3)', 'Despise Entrance', 'Despise Level 2', 'Despise Level 10'],
    );
    press(s, gm, 'Despise Level 10');
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 46, 47]);
    assert.match(windowOf(s, gm).text, /You go to Despise Level 10\./);
    // Closing a group closes those inside it.
    press(s, gm, 'Dungeons (3)');
    press(s, gm, 'Dungeons (3)');
    assert.ok(!windowOf(s, gm).text.includes('Despise Entrance'));
  });

  test('another map, and a search that opens every group holding a place found', async () => {
    const { s, gm } = await setUp();
    s.scripts.command(gm, '[go');
    press(s, gm, 'Trammel');
    let w = windowOf(s, gm);
    assert.match(w.text, /Go: Trammel/);
    press(s, gm, 'Find', 'bank');
    w = windowOf(s, gm);
    assert.ok(w.buttons.some((b) => b.label === 'Britain Bank'));
    press(s, gm, 'Britain Bank', 'bank');
    assert.deepEqual([gm.map, gm.x, gm.y], [1, 60, 61]);
    press(s, gm, 'Find', 'zebulon');
    assert.match(windowOf(s, gm).text, /No place on Trammel answers to that\./);
    // [go with a map alone opens it there, even one with no places in this era.
    s.scripts.command(gm, '[go felucca');
    assert.match(windowOf(s, gm).text, /Go: Felucca/);
    s.scripts.command(gm, '[go ilshenar');
    assert.match(windowOf(s, gm).text, /Ilshenar has no named places in this era\./);
    // A player called by a map's name is gone to, as before.
    const named = s.person(3, 'Trammel', 55, 56);
    s.scripts.command(gm, '[go trammel');
    assert.deepEqual([gm.x, gm.y], [named.x, named.y]);
  });

  test('in what a search found, a group may be closed and opened again', async () => {
    const { s, gm } = await setUp();
    s.scripts.command(gm, '[go');
    press(s, gm, 'Find', 'despise');
    assert.ok(windowOf(s, gm).text.includes('Despise Entrance'));
    press(s, gm, 'Despise (3)', 'despise');
    assert.ok(!windowOf(s, gm).text.includes('Despise Entrance'));
    press(s, gm, 'Despise (3)', 'despise');
    assert.ok(windowOf(s, gm).text.includes('Despise Entrance'));
  });
});
