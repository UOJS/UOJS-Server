import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { doorOf } from '../src/world/doors.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_HOUSE, buildMultiFiles } from './support/terrain.ts';

/**
 * Samurai Empire's changes to systems other than combat, magic, skills and
 * items: factions' sigils, champions' scrolls of power, houses and their
 * design tool, ships, murder reports, faction war horses and insurance. Each
 * is tried in Samurai Empire and, where it differs, in the era before.
 */

type Era = 'aos' | 'se';
const STEALING = SKILL_NAMES.indexOf('Stealing');
const HOUR = 3_600_000,
  MINUTE = 60_000;
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const xyz = (item: ItemRecord): { x: number; y: number; z: number } =>
  item.place as { x: number; y: number; z: number };
const press = (s: ReturnType<typeof scene>, who: Mobile, button: number): void => {
  const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
  assert.ok(serial !== undefined && open, `${who.name} has no window open`);
  s.answer(who, serial, open.typeId, button);
};
const felucca = (s: ReturnType<typeof scene>): void =>
  void s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });

describe('Samurai Empire: faction sigils', () => {
  async function stolen(era: Era) {
    const s = scene();
    felucca(s);
    s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    const factions = s.world.services.get('factions') as unknown as {
      generate(): number;
      sigilOf(town: string): { serial: number; corrupting?: string; corrupted?: string };
    };
    factions.generate();
    const store = (key: string): Record<string, unknown> =>
      s.world.scriptData.get('factions')?.get(key) as Record<string, unknown>;
    const setStore = (key: string, change: Record<string, unknown>): void =>
      s.world.setScriptData('factions', key, { ...store(key), ...change });
    const built = (key: string): ItemRecord =>
      s.world.items.get((store('built') as { things: Record<string, number> }).things[key]!)!;
    const at = (who: Mobile, x: number, y: number): void =>
      s.world.relocate(who, { x, y, z: 0, map: 0 });
    const recruit = (serial: number, faction: string): Mobile => {
      const who = s.person(serial, `Thief ${serial}`, 30, 30, { [STEALING]: 100 });
      const stone = built(`join:${faction}`);
      at(who, xyz(stone).x, xyz(stone).y + 1);
      s.scripts.use(who, stone);
      press(s, who, 1);
      return who;
    };
    const thief = recruit(1, 'minax');
    // Stolen from Britain and set on Minax's monolith for it.
    const sigil = s.world.items.get(factions.sigilOf('britain').serial)!;
    at(thief, xyz(sigil).x + 1, xyz(sigil).y);
    s.skills.use(thief, STEALING);
    s.pick(thief, sigil);
    const ours = built('minax:britain');
    at(thief, xyz(ours).x + 1, xyz(ours).y);
    s.scripts.use(thief, s.world.items.get(sigil.serial)!);
    s.pick(thief, ours);
    assert.equal(factions.sigilOf('britain').corrupting, 'minax');
    return { s, factions, sigil, store, setStore, recruit, at, ours };
  }

  test('corruption takes ten hours from Samurai Empire on, twenty-four before', async () => {
    for (const era of ['aos', 'se'] as const) {
      const { s, factions, setStore } = await stolen(era);
      setStore('sigil:britain', { corruptionStart: Date.now() - 11 * HOUR });
      s.clock.advance(31_000);
      assert.equal(
        factions.sigilOf('britain').corrupted,
        era === 'se' ? 'minax' : undefined,
        `${era}: corrupted after eleven hours`,
      );
      if (era === 'aos') {
        setStore('sigil:britain', { corruptionStart: Date.now() - 25 * HOUR });
        s.clock.advance(31_000);
        assert.equal(factions.sigilOf('britain').corrupted, 'minax', 'and after a day');
      }
    }
  });

  test('stolen while being corrupted, it keeps its corruption thirty minutes from Samurai Empire on, fifteen before', async () => {
    for (const era of ['aos', 'se'] as const) {
      const { s, factions, sigil, store, setStore, recruit, at, ours } = await stolen(era);
      const began = Date.now() - 5 * HOUR;
      setStore('sigil:britain', { corruptionStart: began });
      // Stolen off Minax's monolith by a True Britannian: the grace begins.
      const thief = recruit(2, 'true');
      at(thief, xyz(ours).x - 1, xyz(ours).y);
      s.skills.use(thief, STEALING);
      s.pick(thief, s.world.items.get(sigil.serial)!);
      assert.ok(store('sigil:britain')['graceStart'] !== undefined, 'the grace has begun');
      setStore('sigil:britain', { graceStart: Date.now() - 20 * MINUTE });
      s.clock.advance(31_000);
      if (era === 'se') {
        assert.ok(
          store('sigil:britain')['graceStart'] !== undefined,
          'twenty minutes: still in grace',
        );
        assert.equal(store('sigil:britain')['corruptionStart'], began, 'its corruption kept');
        setStore('sigil:britain', { graceStart: Date.now() - 31 * MINUTE });
        s.clock.advance(31_000);
      }
      assert.equal(store('sigil:britain')['graceStart'], undefined, `${era}: the grace is over`);
      assert.notEqual(
        store('sigil:britain')['corruptionStart'],
        began,
        'and the corruption it had is gone',
      );
      assert.equal(factions.sigilOf('britain').corrupted, undefined);
    }
  });
});

describe('Samurai Empire: champions', () => {
  const KINDS = [
    'greatermongbat',
    'imp',
    'gargoyle',
    'harpy',
    'firegargoyle',
    'stonegargoyle',
    'daemon',
    'succubus',
    'scorpion',
    'giantspider',
    'terathandrone',
    'terathanwarrior',
    'dreadspider',
    'terathanmatriarch',
    'poisonelemental',
    'terathanavenger',
    'lizardman',
    'snake',
    'lavalizard',
    'ophidianwarrior',
    'drake',
    'ophidianarchmage',
    'dragon',
    'ophidianknight',
    'pixie',
    'shadowwisp',
    'kirin',
    'wisp',
    'centaur',
    'unicorn',
    'etherealwarrior',
    'serpentinedragon',
    'giantrat',
    'slime',
    'direwolf',
    'ratman',
    'hellhound',
    'ratmanmage',
    'ratmanarcher',
    'silverserpent',
    'ghoul',
    'shade',
    'spectre',
    'wraith',
    'bonemagi',
    'mummy',
    'skeletalmage',
    'boneknight',
    'lich',
    'skeletalknight',
    'lichlord',
    'rottingcorpse',
    'semidar',
    'mephitis',
    'rikktor',
    'lordoaks',
    'barracoon',
    'neira',
  ];

  test('a champion slain: a dead fighter is dealt scrolls of power, into their pack, and from Samurai Empire on into their corpse', async () => {
    for (const era of ['aos', 'se'] as const) {
      const s = scene();
      felucca(s);
      s.world.setEra(era, { by: 'a test', backup: null });
      s.world.content = {
        ...s.world.content,
        creatures: {
          ...s.world.content.creatures,
          ...Object.fromEntries(
            KINDS.map((kind) => [kind, s.world.content.creatures['skeleton']!]),
          ),
        },
      };
      await s.scripts.load(null);
      const spawns = s.world.services.get('champion-spawns') as unknown as {
        generate(): number;
        status(): { id: string; active: boolean }[];
      };
      spawns.generate();
      const id = spawns.status().find((one) => one.active)!.id;
      const stateOf = (): { champion?: number } =>
        s.world.scriptData.get('champion-spawns')?.get(`spawn:${id}`) as { champion?: number };
      s.clock.advance(1_000);
      s.world.setScriptData('champion-spawns', `spawn:${id}`, {
        ...stateOf(),
        level: 15,
        kills: 40,
      });
      s.clock.advance(1_000);
      const champion = s.world.mobiles.get(stateOf().champion ?? 0)!;
      assert.ok(champion, 'the champion has come');
      const hero = s.person(1, 'Hero', champion.x + 1, champion.y);
      s.world.relocate(hero, { x: champion.x + 1, y: champion.y, z: champion.z, map: 0 });
      // The hero falls, leaving a corpse, before the champion does.
      s.combat.kill(hero, champion);
      assert.equal(hero.dead, true);
      const corpse = [...s.world.items.all()].find(
        (item) =>
          item.itemId === 0x2006 &&
          s.scripts.engine.corpseOf(s.scripts.thing(item))?.owner === hero.serial,
      );
      assert.ok(corpse, 'the hero lies there');
      s.combat.kill(champion, hero);
      const scrolls = (parent: number): number =>
        s.world.items.childrenOf(parent).filter((item) => item.data?.kind === 'power scroll')
          .length;
      const pack = s.world.items.equippedOn(hero.serial, 21)!;
      if (era === 'se') {
        assert.equal(scrolls(corpse.serial), 6, 'six scrolls, into the corpse');
        assert.equal(scrolls(pack.serial), 0);
        assert.equal(s.clilocs(hero).filter((n) => n === 1049524).length, 6);
      } else {
        // Before it, the dead are dealt them as ServUO deals them in every era, but into their pack.
        assert.equal(scrolls(pack.serial), 6, 'six scrolls, into the pack');
        assert.equal(scrolls(corpse.serial), 0);
      }
    }
  });
});

// ---- houses ------------------------------------------------------------------

const FOUNDATION = 0x13ec;
const GOLD = 0x0eed;
const DARK_WALL = 10;
/** Samurai Empire's pieces: a wall of its own, a tile roof's north piece, and its first sliding doors (south-west, south-east). */
const SE_WALL = 9150;
const TILE_ROOF = 11314;
const SLIDING_SW = 0x2a0d,
  SLIDING_SE = 0x2a0f;
const ROOF_FLAG = 0x10000000;

function foundationMultis(): MultiData {
  const parts: [number, number, number, number, number][] = [];
  for (let x = -3; x <= 3; x++)
    for (let y = -3; y <= 3; y++)
      if (Math.abs(x) === 3 || Math.abs(y) === 3) parts.push([0x63, x, y, 0, 1]);
  const index = Buffer.alloc((FOUNDATION + 1) * 12);
  for (let i = 0; i <= FOUNDATION; i++) index.writeInt32LE(-1, i * 12);
  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([itemId, x, y, z, flags], i) => {
    data.writeUInt16LE(itemId, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  index.writeInt32LE(0, FOUNDATION * 12);
  index.writeInt32LE(data.length, FOUNDATION * 12 + 4);
  return MultiData.parse(index, data);
}

function withPieces(base: TileData | undefined): TileData {
  const walls = new Set([DARK_WALL, SE_WALL, 0x63, SLIDING_SW, SLIDING_SE]);
  const over = Object.create(base ?? null) as TileData;
  over.itemHeight = (id: number) => (walls.has(id) ? 20 : (base?.itemHeight(id) ?? 0));
  over.itemCalcHeight = (id: number) => (walls.has(id) ? 20 : (base?.itemCalcHeight(id) ?? 0));
  over.itemFlag = (id: number) =>
    id === TILE_ROOF ? ROOF_FLAG : walls.has(id) ? 0x10 | 0x40 : (base?.itemFlag(id) ?? 0);
  // The rest of what the client's data says of a graphic, read by whatever else asks (a buyer's burden, a worn thing's layer, a name).
  over.itemWeight = (id: number) => base?.itemWeight(id) ?? 0;
  over.itemQuality = (id: number) => base?.itemQuality(id) ?? 0;
  over.itemName = (id: number) => base?.itemName(id) ?? '';
  return over;
}

async function plot(era: Era) {
  const s = scene();
  s.world.multis = foundationMultis();
  s.world.tileData = withPieces(s.world.tileData);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const being = (who: Mobile): Being => s.scripts.being(who);
  const owner = s.person(1, 'Owner', 40, 46);
  being(owner).bankBox.add(GOLD, 60000);
  const tool = being(owner).give('house placement tool', 1)!;
  s.scripts.use(owner, s.world.items.get(tool.serial)!);
  press(s, owner, 2); // 2-Story Customizable Houses
  press(s, owner, 1); // 7x7
  s.pick(owner, { x: 40, y: 44 });
  await settle();
  press(s, owner, 1); // Okay
  await settle();
  const house = [...s.world.houses.values()].find((one) => one.multiId === FOUNDATION);
  assert.ok(house, 'the foundation stands');
  const design = s.world.services.get('house-design') as unknown as {
    command(who: Being, code: number, numbers: readonly number[]): void;
    signButtons(by: Being, house: number): { label: string; run: () => void }[];
  };
  const pieces = (): { graphic: number; x: number; y: number; z: number }[] =>
    (
      s.world.scriptData.get('house-design')?.get(`foundation:${house.serial}`) as {
        design: { pieces: { graphic: number; x: number; y: number; z: number }[] };
      }
    ).design.pieces;
  return { s, being, owner, house: house.serial, design, pieces };
}

describe('Samurai Empire: houses', () => {
  test('whoever may not come in is stopped at the edge with words before Samurai Empire, silently from it on', async () => {
    for (const era of ['aos', 'se'] as const) {
      const { s, being } = await plot(era);
      const stranger = s.person(2, 'Stranger', 40, 48);
      const before = s.clilocs(stranger).length;
      const refused = s.scripts.engine.forbidden('step', being(stranger), {
        map: 0,
        x: 40,
        y: 42,
        z: 7,
      });
      assert.notEqual(refused, undefined, `${era}: a private house keeps strangers out`);
      assert.deepEqual(
        s.clilocs(stranger).slice(before),
        era === 'se' ? [] : [501284],
        `${era}: You may not enter.`,
      );
    }
  });

  test("the design tool: Samurai Empire's pieces and roofs only from it on, and only roof pieces as roofs", async () => {
    for (const era of ['aos', 'se'] as const) {
      const { being, owner, house, design, pieces } = await plot(era);
      design.signButtons(being(owner), house)[0]!.run();
      const has = (graphic: number): boolean => pieces().some((one) => one.graphic === graphic);
      design.command(being(owner), 0x06, [SE_WALL, 0, -2]);
      assert.equal(has(SE_WALL), era === 'se', `${era}: a wall of Samurai Empire's`);
      design.command(being(owner), 0x13, [TILE_ROOF, 0, 0, 0]);
      assert.equal(has(TILE_ROOF), era === 'se', `${era}: a roof`);
      // A roof piece is not built as a wall, nor a wall as a roof.
      design.command(being(owner), 0x06, [TILE_ROOF, 1, 1]);
      assert.equal(
        pieces().some((one) => one.graphic === TILE_ROOF && one.x === 1),
        false,
      );
      design.command(being(owner), 0x13, [DARK_WALL, -1, -1, 0]);
      assert.equal(
        pieces().some((one) => one.graphic === DARK_WALL && one.x === -1 && one.y === -1),
        false,
      );
      if (era === 'se') {
        const roof = pieces().find((one) => one.graphic === TILE_ROOF)!;
        assert.equal(roof.z, 7, 'on the first floor');
        design.command(being(owner), 0x14, [TILE_ROOF, roof.x, roof.y, roof.z]);
        assert.equal(has(TILE_ROOF), false, 'and is taken away again');
      }
    }
  });

  test("Samurai Empire's sliding doors, built into a design, become doors: a linked pair that slide where they stand", async () => {
    const { s, being, owner, house, design } = await plot('se');
    design.signButtons(being(owner), house)[0]!.run();
    design.command(being(owner), 0x06, [SLIDING_SW, -1, 3]);
    design.command(being(owner), 0x06, [SLIDING_SE, 0, 3]);
    design.command(being(owner), 0x04, []);
    press(s, owner, 1); // OKAY
    await settle();
    const doors = s.scripts.engine
      .fittingsOf(house)
      .filter((thing) => thing.graphic === SLIDING_SW || thing.graphic === SLIDING_SE);
    assert.equal(doors.length, 2, 'two doors');
    const [left, right] = [
      doors.find((one) => one.graphic === SLIDING_SW)!,
      doors.find((one) => one.graphic === SLIDING_SE)!,
    ];
    assert.equal(left.data['link'], right.serial, 'linked');
    const spots = [left.spot, right.spot];
    s.world.relocate(owner, { x: 39, y: 44, z: 0 });
    s.scripts.use(owner, s.world.items.get(left.serial)!);
    assert.deepEqual(
      [s.world.items.get(left.serial)!.itemId, s.world.items.get(right.serial)!.itemId],
      [SLIDING_SW + 1, SLIDING_SE + 1],
      'both open',
    );
    assert.deepEqual([left.spot, right.spot], spots, 'where they stand');
    assert.ok(
      s.packets(owner, 0x54).some((p) => p.readUInt16BE(2) === 0x539),
      'with the sound of the first sliding doors',
    );
  });

  test("the server knows Samurai Empire's doors: their facings, and which way they open", () => {
    assert.deepEqual(doorOf(0x241f), { family: doorOf(0x241f)!.family, facing: 5, open: false });
    assert.equal(doorOf(0x2424)?.open, true);
    assert.equal(doorOf(0x2424)?.facing, 0);
    assert.deepEqual(
      [0x2a05, 0x2a07, 0x2a09, 0x2a0b, 0x2a15, 0x2a1b].map((id) => doorOf(id)?.facing),
      [8, 9, 10, 11, 8, 11],
    );
    assert.equal(doorOf(0x2a1d), undefined);
    assert.equal(doorOf(0x2421), undefined);
  });
});

describe('Samurai Empire: ships', () => {
  test('"Where do you wish to place the ship?" over its user\'s head before Samurai Empire, a line from the server from it on', async () => {
    for (const era of ['aos', 'se'] as const) {
      const s = scene();
      const { index, data } = buildMultiFiles();
      const real = MultiData.parse(index, data);
      s.world.multis = {
        get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
      } as unknown as MultiData;
      s.world.setEra(era, { by: 'a test', backup: null });
      s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
      await s.scripts.load(null);
      const captain = s.person(1, 'Captain', 40, 50);
      const deed = s.scripts.being(captain).give('small ship deed', 1)!;
      s.scripts.use(captain, s.world.items.get(deed.serial)!);
      const told = s.packets(captain, 0xc1).find((p) => p.readUInt32BE(14) === 502482);
      assert.ok(told, `${era}: asked`);
      assert.equal(
        told.readUInt32BE(3) === captain.serial,
        era === 'aos',
        `${era}: over their head`,
      );
    }
  });
});

describe('Samurai Empire: murder reports', () => {
  test('a killer reported is not offered again to the same victim for ten minutes from Samurai Empire on', async () => {
    for (const era of ['aos', 'se'] as const) {
      const s = scene();
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const killer = s.person(1, 'Killer', 100, 100);
      const victim = s.person(2, 'Victim', 101, 100);
      const murder = (): boolean => {
        s.world.law.harmful(killer, victim);
        s.combat.kill(victim, killer);
        s.clock.advance(4_100);
        const asked = victim.gumps.size > 0;
        if (asked) press(s, victim, 1); // Report the murder
        s.combat.resurrect(victim);
        return asked;
      };
      assert.equal(murder(), true, `${era}: asked the first time`);
      assert.equal(killer.kills, 1);
      assert.equal(murder(), era === 'aos', `${era}: asked again at once`);
      s.clock.advance(10 * MINUTE);
      assert.equal(murder(), true, `${era}: asked again ten minutes on`);
      assert.equal(killer.kills, era === 'se' ? 2 : 3);
    }
  });
});

describe('Samurai Empire: faction war horses', () => {
  test('from Samurai Empire on its own master always raises a dead faction war horse with a bandage', async () => {
    for (const era of ['aos', 'se'] as const) {
      const s = scene();
      s.world.setEra(era, { by: 'a test', backup: null });
      s.world.content = {
        ...s.world.content,
        creatures: {
          ...s.world.content.creatures,
          minaxwarhorse: s.world.content.creatures['horse']!,
        },
      };
      await s.scripts.load(null);
      const master = s.person(1, 'Master', 30, 30);
      const horse = s.npcs.spawn('minaxwarhorse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      assert.ok(horse);
      s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
      (s.scripts.being(horse).data['service'] as { bonded?: boolean }).bonded = true;
      s.combat.kill(horse, master);
      assert.equal(horse.dead, true);
      const roll = s.give(master, 0x0e21, 5);
      s.scripts.use(master, roll);
      s.pick(master, horse);
      withLuck(0, () => s.clock.advance(15_000));
      assert.equal(horse.dead, era === 'aos', `${era}: raised by a master with no skill`);
    }
  });
});

describe('Samurai Empire: insurance', () => {
  test('cancelling auto-renewal is asked about first from Samurai Empire on', async () => {
    for (const era of ['aos', 'se'] as const) {
      const s = scene();
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const p = s.person(1, 'Insured', 30, 30);
      const being = s.scripts.being(p);
      const insurance = s.world.services.get('insurance') as unknown as {
        selfMenu(who: Being): { cliloc: number; run: () => void }[];
      };
      insurance
        .selfMenu(being)
        .find((entry) => entry.cliloc === 3006200)!
        .run();
      const cancel = (): void =>
        insurance
          .selfMenu(being)
          .find((entry) => entry.cliloc === 3006202)!
          .run();
      cancel();
      if (era === 'aos') {
        assert.equal(s.clilocs(p).at(-1), 1061075);
        assert.equal(being.saved['autoRenewInsurance'], undefined);
        continue;
      }
      assert.equal(being.saved['autoRenewInsurance'], true, 'not yet');
      // The game's button ids: CANCEL 0, DISABLE IT! 1.
      press(s, p, 0); // CANCEL
      assert.equal(s.clilocs(p).at(-1), 1042021, 'Cancelled.');
      assert.equal(being.saved['autoRenewInsurance'], true);
      cancel();
      press(s, p, 1); // DISABLE IT!
      assert.equal(s.clilocs(p).at(-1), 1061075);
      assert.equal(being.saved['autoRenewInsurance'], undefined);
    }
  });
});
