import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { PacketReader, clientVersion } from '@uojs/protocol';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import { stepMs } from '../src/network/handlers/movement.ts';
import type { Connection } from '../src/network/connection.ts';
import { system, type Being } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { eraChangeProblem, eraOf, type EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  BOOK_OF_BUSHIDO,
  BOOK_OF_NINJITSU,
  NECROMANCER_SPELLBOOK,
  SPELLBOOK,
  hasSpell,
  spellList,
} from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SMOKE_BOMB = 0x2808;
/** A client late enough to read a spellbook's contents as a set of bits. */
const NEW_CLIENT = clientVersion(7, 0, 15, 1);

/**
 * A world in an era, with Felucca as large as the game's, Malas and Tokuno
 * (each of its own expansion), and a "moves" system that only notes what it
 * is asked, where a test wants one.
 */
async function world(era: EraKey, options: { moves?: boolean } = {}) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  for (const id of [3, 4]) {
    const map = DEFAULT_MAPS.find((one) => one.id === id)!;
    s.world.maps.set(id, { ...map, tiles: undefined });
  }
  const asked: [number, number][] = [];
  const virtues: [number, number | undefined, number][] = [];
  if (options.moves)
    s.scripts.builtin(
      system('test-moves', ({ provide }) =>
        provide('moves', {
          request: (who: Being, id: number) => void asked.push([who.serial, id]),
        }),
      ),
    );
  s.scripts.builtin(
    system('test-virtue-ear', ({ onVirtueRequest }) =>
      onVirtueRequest(
        (by, beheld, button) => void virtues.push([by.serial, beheld?.serial, button]),
      ),
    ),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const book = (mobile: Mobile, graphic: number): ItemRecord => {
    const pack = s.world.items.equippedOn(mobile.serial, 21);
    assert.ok(pack);
    return s.world.items.create(graphic, { kind: 'container', parent: pack.serial, x: 2, y: 2 });
  };
  /** Sends one of the client's 0x12 requests: a type, then its text or bytes. */
  const textCommand = (mobile: Mobile, type: number, body: string | Buffer): void => {
    const handle = magicHandlers.find(([id]) => id === 0x12)?.[1].handle;
    assert.ok(handle);
    const conn = {
      mobile,
      ctx: { world: s.world, magic: s.magic, skills: s.skills, scripts: s.scripts },
    } as unknown as Connection;
    const bytes = typeof body === 'string' ? Buffer.from(`${body}\u0000`, 'latin1') : body;
    void handle(conn, new PacketReader(Buffer.from([type, ...bytes])));
  };
  /** The books whose window has been opened for someone, by serial (0x24). */
  const opened = (mobile: Mobile): number[] =>
    s.packets(mobile, 0x24).map((p) => p.readUInt32BE(1));
  return { s, being, book, textCommand, opened, asked, virtues };
}

describe('Samurai Empire: the era and Tokuno', () => {
  test('Samurai Empire is built: a world may move to it, and is told what it brings; every era after it is built and may be moved to', () => {
    assert.equal(eraOf('se').state, 'built');
    assert.match(eraOf('se').about, /Bushido and Ninjitsu/);
    assert.match(eraOf('se').about, /Tokuno/);
    assert.equal(eraChangeProblem('aos', 'se', true), undefined);
    assert.equal(eraChangeProblem('lbr', 'se', true), undefined);
    // Mondain's Legacy, Stygian Abyss, High Seas, Time of Legends and Endless Journey are built: all may be moved to.
    assert.equal(eraChangeProblem('se', 'ml', true), undefined);
    assert.equal(eraChangeProblem('se', 'sa', true), undefined);
    assert.equal(eraChangeProblem('se', 'hs', true), undefined);
    assert.equal(eraChangeProblem('se', 'tol', true), undefined);
    assert.equal(eraChangeProblem('se', 'ej', true), undefined);
    assert.match(eraChangeProblem('se', 'aos', true) ?? '', /forward only/);
  });

  test("Tokuno is the fifth map: 1448 tiles square, Trammel's rules, open from Samurai Empire", async () => {
    assert.deepEqual(
      DEFAULT_MAPS.map((map) => [map.id, map.name, map.since]),
      [
        [0, 'Felucca', undefined],
        [1, 'Trammel', 'uor'],
        [2, 'Ilshenar', 'td'],
        [3, 'Malas', 'aos'],
        [4, 'Tokuno', 'se'],
        [5, 'Ter Mur', 'sa'],
      ],
    );
    const tokuno = DEFAULT_MAPS.find((map) => map.id === 4);
    assert.deepEqual(
      [tokuno?.fileIndex, tokuno?.width, tokuno?.height, tokuno?.trammelRules],
      [4, 1448, 1448, true],
    );

    const aos = await world('aos');
    const a = aos.s.person(1, 'A', 30, 30);
    assert.equal(aos.s.world.mapOpen(4), false, 'not in Age of Shadows');
    assert.equal(
      aos.s.scripts.engine.teleport(aos.being(a), { map: 4, x: 700, y: 1250, z: 0 }),
      false,
    );

    const se = await world('se');
    const [b, c] = [se.s.person(1, 'B', 30, 30), se.s.person(2, 'C', 31, 30)];
    assert.equal(se.s.world.mapOpen(4), true);
    for (const m of [b, c]) se.s.world.relocate(m, { map: 4, x: 700 + m.serial, y: 1250, z: 0 });
    assert.equal(
      se.s.scripts.engine.forbidden('harm', se.being(b), se.being(c)),
      'You can not perform negative acts on your target.',
      "Trammel's rules",
    );
  });

  test("Tokuno's regions: Zento a guarded town, the dojos places where no house is built", async () => {
    const { s } = await world('se');
    s.world.content = {
      ...s.world.content,
      regions: [
        { name: 'Zento', map: 4, kind: 'town', guarded: true, rects: [[656, 1192, 160, 128]] },
        {
          name: 'Bushido Dojo',
          map: 4,
          kind: 'no housing',
          guarded: false,
          rects: [[283, 361, 68, 102]],
        },
      ],
    };
    const place = (x: number, y: number) => s.scripts.engine.placeAt({ map: 4, x, y });
    assert.deepEqual(place(700, 1250), { name: 'Zento', kind: 'town', guarded: true });
    assert.deepEqual(place(300, 400), { name: 'Bushido Dojo', kind: 'no housing', guarded: false });
    // Nobody standing in a dojo is in a town.
    const m = s.person(1, 'M', 30, 30);
    s.world.relocate(m, { map: 4, x: 300, y: 400, z: 0 });
    assert.equal(s.scripts.being(m).town, undefined);
  });

  test("public moongates: Tokuno's three from Samurai Empire on, as ServUO lists them; none before", async () => {
    type Gates = { gates(): { map: number; facet: string; towns: { name: string }[] }[] };
    const aos = await world('aos');
    const gatesOf = (s: typeof aos.s) =>
      (s.world.services.get('public-moongates') as unknown as Gates).gates();
    assert.ok(!gatesOf(aos.s).some((gates) => gates.map === 4), 'no Tokuno in Age of Shadows');

    const { s } = await world('se');
    assert.deepEqual(
      gatesOf(s)
        .find((gates) => gates.map === 4)
        ?.towns.map((town) => town.name),
      ['Isamu-Jima', 'Makoto-Jima', 'Homare-Jima'],
    );
    // Placed where ServUO's [MoonGen puts them.
    assert.ok(
      s.world.items
        .at(4, 1169, 998)
        .some((item) => s.scripts.thing(item).kind === 'public moongate'),
    );
    // From Felucca's Britain gate: a page for each facet (Felucca 0, Malas 1, Tokuno 2), a town's radio its page's
    // hundred and its place; Isamu-Jima is Tokuno's first, 200, chosen with OKAY (1).
    const m = s.person(1, 'M', 1336, 1998);
    const gate = s.world.items.create(0x0f6c, { kind: 'world', map: 0, x: 1336, y: 1997, z: 0 });
    s.world.items.setData(gate, { kind: 'public moongate' });
    s.scripts.use(m, gate);
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    answerGump(m, serial, open.typeId, { button: 1, switches: [200], text: new Map() });
    assert.deepEqual([m.map, m.x, m.y], [4, 1169, 998]);
  });
});

describe('Samurai Empire: the books', () => {
  test('a Book of Bushido holds its six abilities from the start, a Book of Ninjitsu its eight; a set given to one is kept', async () => {
    const { s, book } = await world('se');
    const m = s.person(1, 'M', 30, 30);
    const bushido = book(m, BOOK_OF_BUSHIDO);
    const ninjitsu = book(m, BOOK_OF_NINJITSU);
    assert.deepEqual(spellList(bushido), [401, 402, 403, 404, 405, 406]);
    assert.deepEqual(spellList(ninjitsu), [501, 502, 503, 504, 505, 506, 507, 508]);
    assert.deepEqual(
      [hasSpell(bushido, 407), hasSpell(bushido, 501), hasSpell(ninjitsu, 508)],
      [false, false, true],
    );
    // A necromancer's book still starts empty.
    assert.deepEqual(spellList(book(m, NECROMANCER_SPELLBOOK)), []);
    s.scripts.engine.setSpells(s.scripts.thing(bushido), [401, 405]);
    assert.deepEqual(spellList(bushido), [401, 405]);
    // It is a spellbook to the scripts: its tooltip counts what it holds.
    assert.equal(s.scripts.thing(ninjitsu).kind, 'spellbook');
  });

  test('its contents go to a client as a set of bits where tooltips are on and the client reads them, as an item for each spell otherwise', async () => {
    const { s, being, book } = await world('se');
    const m = s.person(1, 'M', 30, 30);
    Object.assign(m.client!, { version: NEW_CLIENT });
    const bushido = book(m, BOOK_OF_BUSHIDO);
    s.scripts.engine.openSpellbook(being(m), s.scripts.thing(bushido));
    const bits = s.packets(m, 0xbf).find((p) => p.readUInt16BE(3) === 0x1b);
    assert.ok(bits, 'ServUO’s NewSpellbookContent');
    assert.deepEqual(
      [
        bits.readUInt16BE(5),
        bits.readUInt32BE(7),
        bits.readUInt16BE(11),
        bits.readUInt16BE(13),
        bits.readUInt8(15),
        bits.readUInt8(16),
      ],
      [1, bushido.serial, BOOK_OF_BUSHIDO, 401, 0x3f, 0],
    );
    assert.equal(s.packets(m, 0x3c).length, 0);

    // Before Age of Shadows, or to an older client, the book is sent as it always was.
    const old = await world('lbr');
    const n = old.s.person(1, 'N', 30, 30);
    Object.assign(n.client!, { version: NEW_CLIENT });
    const mage = old.s.world.items
      .childrenOf(old.s.world.items.equippedOn(n.serial, 21)!.serial)
      .find((item) => item.itemId === SPELLBOOK)!;
    old.s.scripts.engine.openSpellbook(old.being(n), old.s.scripts.thing(mage));
    assert.equal(old.s.packets(n, 0x3c).length, 1);
    assert.ok(!old.s.packets(n, 0xbf).some((p) => p.readUInt16BE(3) === 0x1b));
  });

  test("the book macro opens a school's book: as text by ServUO's numbers (4 a ninja's, 5 a samurai's), as a byte by the client's (4 Bushido, 5 Ninjitsu)", async () => {
    const { s, book, textCommand, opened } = await world('se');
    const m = s.person(1, 'M', 30, 30);
    const bushido = book(m, BOOK_OF_BUSHIDO);
    const ninjitsu = book(m, BOOK_OF_NINJITSU);
    const mage = s.world.items
      .childrenOf(s.world.items.equippedOn(m.serial, 21)!.serial)
      .find((item) => item.itemId === SPELLBOOK)!;
    textCommand(m, 0x43, '5');
    textCommand(m, 0x43, '4');
    textCommand(m, 0x43, Buffer.from([4]));
    textCommand(m, 0x43, Buffer.from([5]));
    textCommand(m, 0x43, Buffer.from([0]));
    textCommand(m, 0x43, '1');
    assert.deepEqual(opened(m), [
      bushido.serial,
      ninjitsu.serial,
      bushido.serial,
      ninjitsu.serial,
      mage.serial,
      mage.serial,
    ]);
    // A necromancer's, which they do not carry: nothing.
    textCommand(m, 0x43, Buffer.from([1]));
    assert.equal(opened(m).length, 6);
  });
});

describe('Samurai Empire: the client hooks', () => {
  test("the virtue macro asks the virtues as if the virtue were chosen in one's own window: Honor, Sacrifice, Valor", async () => {
    const { s, textCommand, virtues } = await world('se');
    const m = s.person(1, 'M', 30, 30);
    textCommand(m, 0xf4, '1');
    textCommand(m, 0xf4, '2');
    textCommand(m, 0xf4, '3');
    textCommand(m, 0xf4, '9');
    assert.deepEqual(virtues, [
      [1, 1, 107],
      [1, 1, 110],
      [1, 1, 112],
      [1, 1, 0],
    ]);
    // Honor is the virtues system's to answer: not yet active there.
    assert.ok(s.clilocs(m).includes(1052066), 'That virtue is not active yet.');
  });

  test('Bushido and Ninjitsu abilities go to the "moves" system, from a book that holds them; without one, to magic', async () => {
    const { s, book, asked } = await world('se', { moves: true });
    const m = s.person(1, 'M', 30, 30);
    s.magic.cast(m, 401);
    assert.deepEqual(asked, [], 'no book, no move');
    assert.equal(s.clilocs(m).at(-1), 500015, 'You do not have that spell!');
    book(m, BOOK_OF_BUSHIDO);
    s.magic.cast(m, 401);
    s.magic.cast(m, 406);
    s.magic.cast(m, 505);
    book(m, BOOK_OF_NINJITSU);
    s.magic.cast(m, 505);
    assert.deepEqual(asked, [
      [1, 401],
      [1, 406],
      [1, 505],
    ]);
    // As the client asks from a book or an icon (0xBF 0x1C).
    const extended = magicHandlers.find(([id]) => id === 0xbf)?.[1].handle;
    assert.ok(extended);
    const conn = { mobile: m, ctx: { world: s.world, magic: s.magic } } as unknown as Connection;
    void extended(conn, new PacketReader(Buffer.from([0x00, 0x1c, 0x00, 0x02, 0x01, 0xf8])));
    assert.deepEqual(asked.at(-1), [1, 504]);
    // A Magery spell is magic's still.
    s.magic.cast(m, 4);
    assert.equal(asked.length, 4);

    // With no "moves" system (the game's own, game/combat/moves.ts, taken away), the number is magic's, which has no such spell.
    const plain = await world('se');
    plain.s.world.services.delete('moves');
    const n = plain.s.person(1, 'N', 30, 30);
    plain.book(n, BOOK_OF_BUSHIDO);
    assert.ok(plain.s.cast(n, 401).includes('That spell is not available yet.'));
  });

  test("a move's icon lit and darkened (0xBF 0x25); how fast the client lets them move (0xBF 0x26), and their steps paced to it", async () => {
    const { s, being } = await world('se');
    const m = s.person(1, 'M', 30, 30);
    being(m).showMoveIcon(405, true);
    being(m).showMoveIcon(405, false);
    const icons = s.packets(m, 0xbf).filter((p) => p.readUInt16BE(3) === 0x25);
    assert.deepEqual(
      icons.map((p) => [p.readUInt16BE(5), p.readUInt8(7)]),
      [
        [405, 1],
        [405, 0],
      ],
    );
    const speeds = (): number[] =>
      s
        .packets(m, 0xbf)
        .filter((p) => p.readUInt16BE(3) === 0x26)
        .map((p) => p.readUInt8(5));
    assert.deepEqual([stepMs(s.world, m, false), stepMs(s.world, m, true)], [400, 200]);
    being(m).setSpeed('mount');
    assert.deepEqual(
      [being(m).speed, stepMs(s.world, m, false), stepMs(s.world, m, true)],
      ['mount', 200, 100],
    );
    being(m).setSpeed('walk');
    assert.equal(stepMs(s.world, m, true), 400, 'a run is paced as a walk');
    being(m).setSpeed('walk fast');
    assert.equal(stepMs(s.world, m, true), 200);
    being(m).setSpeed('normal');
    assert.deepEqual([being(m).speed, stepMs(s.world, m, true)], ['normal', 200]);
    assert.deepEqual(speeds(), [1, 2, 3, 0]);
  });
});

describe('Samurai Empire: the samurai and the ninja', () => {
  type Kit = { s: Awaited<ReturnType<typeof world>>['s']; m: Mobile };
  /** A character just made with a profession, come into the world. */
  async function made(era: EraKey, profession: number): Promise<Kit> {
    const { s } = await world(era);
    const m = s.person(1, 'New', 30, 30);
    // Bandages stack, as the client's data says (the test world has none).
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic) =>
      graphic === 0x0e21 ? { ...traits(graphic), stackable: true } : traits(graphic);
    s.world.events.emit('character.created', {
      serial: m.serial,
      name: m.name,
      account: 'new',
      profession,
    });
    withLuck(0, () => s.world.events.emit('player.enter', { serial: m.serial, name: m.name }));
    return { s, m };
  }
  const worn = ({ s, m }: Kit): [number, number, number][] =>
    s.world.items
      .childrenOf(m.serial)
      .filter((item) => item.place.kind === 'equipped' && item.place.layer !== 21)
      .map(
        (item) =>
          [item.place.kind === 'equipped' ? item.place.layer : 0, item.itemId, item.hue] as [
            number,
            number,
            number,
          ],
      )
      .sort((a, b) => a[0] - b[0]);
  const carried = ({ s, m }: Kit): number[] =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(m.serial, 21)!.serial)
      .map((item) => item.itemId);

  test("a samurai is dressed as ServUO dresses one, with a bokuto, scissors, fifty bandages and a Book of Bushido, and starts at Haochi's grounds on Malas", async () => {
    const kit = await made('se', 6);
    assert.deepEqual(worn(kit), [
      [1, 0x27a8, 0],
      [3, 0x2796, 0x2c3],
      [4, 0x279b, 0x22d],
      [6, 0x2776, 0],
      [22, 0x279c, 0x2c3],
      // The hakama is worn over the legs (23).
      [23, 0x279a, 0x2c3],
    ]);
    const pack = carried(kit);
    for (const graphic of [0x0f9f, 0x0e21, BOOK_OF_BUSHIDO])
      assert.ok(pack.includes(graphic), graphic.toString(16));
    const bandages = kit.s.world.items
      .childrenOf(kit.s.world.items.equippedOn(kit.m.serial, 21)!.serial)
      .find((item) => item.itemId === 0x0e21);
    assert.equal(bandages?.amount, 50);
    assert.deepEqual([kit.m.map, kit.m.x, kit.m.y], [3, 368, 780]);
    assert.equal(kit.s.scripts.being(kit.m).saved['profession'], 6);
  });

  test("a ninja wears a kasa and a tattsuke hakama of one of ServUO's hues, holds a tekagi, carries a smoke bomb and a Book of Ninjitsu, and starts at Emino's", async () => {
    const kit = await made('se', 7);
    assert.deepEqual(worn(kit), [
      [2, 0x27ab, 0],
      [3, 0x2797, 0x2c3],
      [4, 0x279b, 0x1a8],
      [6, 0x2798, 0],
      [22, 0x279c, 0x2c3],
    ]);
    const pack = carried(kit);
    for (const graphic of [SMOKE_BOMB, BOOK_OF_NINJITSU])
      assert.ok(pack.includes(graphic), graphic.toString(16));
    assert.deepEqual([kit.m.map, kit.m.x, kit.m.y], [3, 414, 823]);
  });

  test('before Samurai Empire a samurai is nobody special: no kit, no start of their own', async () => {
    const kit = await made('aos', 6);
    // Dressed as anyone is: shoes, trousers and a shirt (or a doublet).
    const layers = worn(kit).map(([layer]) => layer);
    assert.deepEqual(
      layers.filter((layer) => layer !== 17 && layer !== 5),
      [3, 4],
    );
    assert.equal(layers.filter((layer) => layer === 5 || layer === 17).length, 1);
    assert.ok(!carried(kit).includes(BOOK_OF_BUSHIDO));
    assert.deepEqual([kit.m.map, kit.m.x, kit.m.y], [0, 30, 30]);
  });

  test('a smoke bomb hides a ninja of fifty Ninjitsu even in a fight, for ten mana and the bomb', async () => {
    const { s } = await world('se');
    const m = s.person(1, 'M', 30, 30, { [skill('Ninjitsu')]: 60, [skill('Hiding')]: 100 });
    const novice = s.person(2, 'Novice', 32, 30, { [skill('Ninjitsu')]: 40 });
    const foe = s.person(3, 'Foe', 31, 30);
    s.combat.attack(foe, m);
    const bomb = s.give(m, SMOKE_BOMB);
    m.mana = 50;
    withLuck(0, () => s.scripts.use(m, bomb));
    assert.deepEqual([m.hidden, m.mana, s.world.items.get(bomb.serial)], [true, 40, undefined]);
    // Not again until the skill's ten seconds have passed.
    const another = s.give(m, SMOKE_BOMB);
    s.scripts.use(m, another);
    assert.equal(s.clilocs(m).at(-1), 1070772);
    s.scripts.use(novice, s.give(novice, SMOKE_BOMB));
    assert.equal(s.clilocs(novice).at(-1), 1063013);
  });
});

describe('Samurai Empire: making a samurai or a ninja', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];
  const make = async (account: string, profession: number): Promise<Mobile> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    // Asking for other stats and skills, which a profession sets aside.
    await client.createCharacter({
      name: account[0]?.toUpperCase() + account.slice(1),
      cityIndex: 0,
      profession,
      str: 20,
      dex: 10,
      int: 60,
      skills: [
        [skill('Magery'), 50],
        [skill('Meditation'), 50],
        [skill('Wrestling'), 20],
      ],
    });
    const mobile = [...server.ctx.world.mobiles.values()].find(
      (one) => one.serial === client.player?.serial,
    );
    assert.ok(mobile);
    return mobile;
  };
  const skills = (m: Mobile): Record<string, number> =>
    Object.fromEntries(
      Object.entries(m.record.skills ?? {}).map(([id, points]) => [
        SKILL_NAMES[Number(id)],
        points / 10,
      ]),
    );

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-se-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test("the samurai's and the ninja's stats and skills are ServUO's, from Samurai Empire on; before it, what the player chose", async () => {
    server.ctx.world.setEra('aos', { by: 'a test', backup: null });
    await server.ctx.scripts.load();
    const early = await make('early', 6);
    assert.deepEqual(
      [early.str, early.dex, early.int, skills(early)],
      [20, 10, 60, { Magery: 50, Meditation: 50, Wrestling: 20 }],
    );

    server.ctx.world.setEra('se', { by: 'a test', backup: null });
    await server.ctx.scripts.load();
    const samurai = await make('samurai', 6);
    assert.deepEqual(
      [samurai.str, samurai.dex, samurai.int, skills(samurai)],
      [40, 30, 20, { Anatomy: 30, Healing: 30, Swordsmanship: 30, Bushido: 30 }],
    );
    const ninja = await make('ninja', 7);
    assert.deepEqual(
      [ninja.str, ninja.dex, ninja.int, skills(ninja)],
      [40, 30, 20, { Hiding: 30, Fencing: 30, Stealth: 30, Ninjitsu: 30 }],
    );
    // And the kit, given as they come into the world.
    await clients.at(-1)?.ping();
    const pack = server.ctx.world.items.equippedOn(ninja.serial, 21);
    assert.ok(
      server.ctx.world.items
        .childrenOf(pack?.serial ?? 0)
        .some((item) => item.itemId === BOOK_OF_NINJITSU),
    );
  });
});
