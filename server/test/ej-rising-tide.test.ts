import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import {
  BEACON_CANNONS,
  BEACON_PARTS,
  DOUBLOON_CAP,
  QUALITY,
  REWARDS,
  beaconLine,
  qualityOf,
} from '../scripts/game/features/rising-tide/_data.ts';
import { BOAT_TYPES } from '../scripts/game/world/_ships.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * The game's clock and the world's go on together here: what the event keeps by the world's clock (a
 * parrot's flight and rest, a beacon's next creature), so that it holds over a restart, is due with the
 * game's timers.
 */
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;
function advance(s: { clock: { advance(ms: number): void } }, ms: number): void {
  ahead += ms;
  s.clock.advance(ms);
}

/**
 * Rising Tide (EJ parts 10b and 10c, Publishes 104 and 110): maritime trade
 * cargo and what it is worth; the plunderbeacons, their gunners, cannons and
 * creatures, struck only once the gunners are slain, sunk for Mythical cargo;
 * cargo from the pirates' and merchants' ships; the Black Market Merchant's
 * doubloons, their cap and his rewards, each made and used; a City Trade
 * minister's crate; the seasonal event listing; and the API.
 *
 * On a sea of the test's own, as the cannons' tests have it.
 */

const TOKUNO = BOAT_TYPES.find((type) => type.deed === 'tokuno ship deed')!;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};
type Part = [itemId: number, x: number, y: number, z: number, flags: number];
const PILES = new Set([16932, 0xa2be, 0x1420, 0x0eed]);

function tokunoMultis(): Map<number, Part[]> {
  const multis = new Map<number, Part[]>();
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = -9; y <= 9; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579 + facing + stage * 10, 0, 0);
      fit(0x14fa, 2, -2, 7);
      fit(0x14fa, -2, -2, 7);
      fit(37650 + facing * 2 + stage * 10, 0, 7, 1);
      fit(37239 + facing * 10 + stage * 100, 0, 4);
      TOKUNO.cannons!.forEach(([x, y], i) => fit(37324 + i + facing * 10 + stage * 100, x, y));
      multis.set(0x30 + stage * 4 + facing, parts);
    }
  return multis;
}
function mulFiles(multis: Map<number, Part[]>): { index: Buffer; data: Buffer } {
  const top = Math.max(...multis.keys()) + 1;
  const index = Buffer.alloc(top * 12);
  for (let i = 0; i < top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of [...multis].sort((a, b) => a[0] - b[0])) {
    const data = Buffer.alloc(parts.length * 16);
    parts.forEach(([itemId, x, y, z, flags], i) => {
      data.writeUInt16LE(itemId, i * 16);
      data.writeInt16LE(x, i * 16 + 2);
      data.writeInt16LE(y, i * 16 + 4);
      data.writeInt16LE(z, i * 16 + 6);
      data.writeUInt32LE(flags, i * 16 + 8);
    });
    index.writeInt32LE(offset, id * 12);
    index.writeInt32LE(data.length, id * 12 + 4);
    chunks.push(data);
    offset += data.length;
  }
  return { index, data: Buffer.concat(chunks) };
}
function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

interface RisingTideApi {
  running(): boolean;
  raiseBeacon(
    zone: string,
    at?: { map: number; x: number; y: number; z: number },
  ): string | undefined;
  status(): {
    beacons: { id: string; hits: number; gunners: number; vulnerable: boolean; sinking: boolean }[];
    [key: string]: unknown;
  };
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  giveCargo(into: Thing, quality?: string): Thing | undefined;
  sellCargo(merchant: Being, by: Being): void;
  showRewards(merchant: Being, by: Being): void;
  claim(by: Being, key: string): Thing | undefined;
  make(into: Thing, key: string, by?: Being): Thing | undefined;
  doubloonsOf(saved: Readonly<Record<string, unknown>>): number;
  stockHold(hold: Thing, orc: boolean): number;
  menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
}

async function seas(era: 'tol' | 'ej' = 'ej') {
  const s = scene();
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    PILES.has(graphic) ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const { index, data } = mulFiles(tokunoMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  // The beacons' sea creatures and the Triton.
  const wanted = new Set(['triton', 'waterelemental', 'seaserpent', 'deepseaserpent']);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const tide = () => s.world.services.get('rising-tide') as unknown as RisingTideApi;
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(m, serial, open.typeId, button);
  };
  const launch = (m: Mobile, at: { x: number; y: number }) => {
    const made = being(m).give('tokuno ship deed', 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, 2);
    s.pick(m, at);
    return [...s.world.houses.values()].at(-1)!;
  };
  const aboard = (m: Mobile, x: number, y: number) => s.world.relocate(m, { x, y, z: -5 });
  const boats = () =>
    s.world.services.get('boats') as unknown as {
      describe(ship: number): Record<string, unknown>;
      staff(serial: number, action: Record<string, unknown>): string | { error: string };
    };
  const cannons = () =>
    s.world.services.get('cannons') as unknown as {
      arm(ship: number, size: string): number;
      of(ship: number): number[];
      ready(cannon: number, sort?: string): boolean;
      fire(cannon: number, by?: Being): boolean;
      targets(cannon: number): { things: Thing[] };
    };
  return { s, being, thing, tide, press, launch, aboard, boats, cannons };
}

describe('Rising Tide: the reckonings', () => {
  test('cargo’s worth and quality; the beacon’s cannons and their line; the rewards and their prices', () => {
    assert.deepEqual(QUALITY.mythical.doubloons, [10000, 10100]);
    assert.deepEqual(
      [qualityOf(0.04), qualityOf(0.2), qualityOf(0.5)],
      ['legendary', 'exalted', 'grandmaster'],
    );
    assert.equal(BEACON_CANNONS.filter((one) => one.massive).length, 8);
    assert.equal(BEACON_CANNONS.filter((one) => !one.massive).length, 6);
    assert.equal(BEACON_PARTS.length, 150);
    const line = beaconLine({ x: 10, y: 10 }, 2, 12);
    assert.equal(line.length, 13);
    assert.ok(
      line.every((rank) => rank.tiles.length === 3),
      'three wide all the way',
    );
    const cost = (key: string) => REWARDS.find((one) => one.key === key)?.cost;
    assert.deepEqual(
      [
        cost('powder monkey title'),
        cost('blundercannon'),
        cost('dragon cannon'),
        cost('triton'),
        cost('pirate chest'),
        cost('hooks shield'),
        cost('pirate lord title'),
      ],
      [10000, 25000, 120000, 140000, 180000, 200000, 300000],
    );
    assert.equal(DOUBLOON_CAP, 300000);
  });
});

describe('Rising Tide: the plunderbeacons', () => {
  test('a beacon stands with its gunners; its cannons fire on a player’s galleon; it is struck only once its gunners are slain; sunk, its strikers have Mythical cargo', async () => {
    const h = await seas();
    const { s, being, tide, launch, aboard, boats, cannons } = h;
    const captain = s.person(1, 'Captain', 39, 70);
    const ours = launch(captain, { x: 39, y: 60 });
    aboard(captain, 39, 58);
    const id = tide().raiseBeacon('staff', { map: 0, x: 40, y: 40, z: -5 })!;
    assert.ok(id);
    const [beacon] = tide().status().beacons;
    assert.ok(beacon);
    assert.equal(beacon.gunners, 8);
    assert.equal(beacon.vulnerable, false);
    assert.equal(beacon.hits, 70000);
    const gunners = [...s.world.mobiles.values()].filter(
      (m) => m.npc && s.scripts.being(m).data['plunderbeacon'] === id,
    );
    assert.equal(gunners.length, 8);
    assert.ok(
      gunners.every((m) => s.scripts.being(m).data['cantWalk'] === true),
      'they never move',
    );
    // Its south guns find our galleon within twelve tiles: a seventh of 5,000 a shot.
    const hits = boats().describe(ours.serial)['hits'] as number;
    advance(s, 1100);
    advance(s, 2000);
    assert.ok((boats().describe(ours.serial)['hits'] as number) < hits, 'struck by the beacon');
    assert.equal((hits - (boats().describe(ours.serial)['hits'] as number)) % 714, 0);
    // Its creatures come about it, five at most, thirty to sixty seconds apart.
    assert.ok(
      (tide().status().beacons[0] as unknown as { spawn: number }).spawn >= 1,
      'a sea creature',
    );
    advance(s, 61000);
    assert.ok((tide().status().beacons[0] as unknown as { spawn: number }).spawn >= 2);
    // Our bow cannon at it: nothing while its gunners live.
    cannons().arm(ours.serial, 'light');
    const bow = cannons()
      .of(ours.serial)
      .map((serial) => s.world.items.get(serial)!)
      .find((one) => one.place.kind === 'world' && one.place.x === 39 && one.place.y === 51)!;
    assert.ok(bow, 'the bow cannon');
    assert.equal(cannons().targets(bow.serial).things.length, 1, 'it finds the beacon');
    cannons().ready(bow.serial);
    withLuck(0, () => {
      cannons().fire(bow.serial, being(captain));
      advance(s, 3000);
    });
    assert.equal(tide().status().beacons[0]!.hits, 70000, 'unharmed while its gunners live');
    // Its gunners slain (a slayer may find cargo on one, one time in ten).
    withLuck(0.05, () => {
      for (const gunner of gunners) s.combat.kill(gunner, captain);
    });
    assert.ok(
      being(captain)
        .pack!.contents()
        .some((one) => one.kind === 'maritime trade cargo'),
      'cargo from a gunner',
    );
    assert.equal(tide().status().beacons[0]!.vulnerable, true);
    for (let i = 0; i < 14; i++) {
      cannons().ready(bow.serial);
      withLuck(0, () => {
        cannons().fire(bow.serial, being(captain));
        advance(s, 2600);
      });
    }
    const after = tide().status().beacons[0];
    assert.equal(after?.sinking, true, 'sunk at fourteen shots');
    const mythical = being(captain)
      .pack!.contents()
      .filter(
        (one) =>
          one.kind === 'maritime trade cargo' &&
          (one.data['cargo'] as { quality: string }).quality === 'mythical',
      );
    assert.equal(mythical.length, 1, 'a Mythical cargo to its striker');
    assert.equal(mythical[0]!.hue, 1177);
    advance(s, 12500);
    assert.equal(tide().status().beacons.length, 0, 'gone once sunk');
  });

  test('a pirate’s hold has its cargo; the beacons are kept at their numbers; nothing before Endless Journey', async () => {
    const h = await seas();
    const { s, tide, thing } = h;
    const hold = thing(s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 20, y: 20, z: 0 }));
    assert.equal(
      withLuck(0.6, () => tide().stockHold(hold, true)),
      3,
      'an Orc ship’s three',
    );
    assert.equal(
      withLuck(0.4, () => tide().stockHold(hold, true)),
      4,
      'or, half the time, four',
    );
    assert.equal(
      withLuck(0.6, () => tide().stockHold(hold, false)),
      2,
    );
    // Its zones need open seas: the test's map has Felucca alone, too small for the zones.
    assert.equal(tide().status().beacons.length, 0);
    const old = await seas('tol');
    assert.equal(old.s.world.services.get('rising-tide'), undefined);
    assert.equal(old.s.scripts.engine.named('maritime trade cargo')?.kind, undefined);
  });
});

describe('Rising Tide: what a beacon and a parrot keep', () => {
  test('a beacon first woken has its five sea creatures at once, each keeping near where it came', async () => {
    const h = await seas();
    const { s, tide } = h;
    s.person(1, 'Watcher', 40, 60);
    const id = tide().raiseBeacon('staff', { map: 0, x: 40, y: 40, z: -5 })!;
    advance(s, 1100);
    const spawn = [...s.world.mobiles.values()]
      .filter((m) => m.npc && s.scripts.being(m).data['plunderbeacon'] === id)
      .map((m) => s.scripts.being(m))
      .filter((one) => one.data['cantWalk'] !== true);
    assert.equal(spawn.length, 5);
    assert.equal((tide().status().beacons[0] as unknown as { spawn: number }).spawn, 5);
    advance(s, 61000);
    assert.equal(
      (tide().status().beacons[0] as unknown as { spawn: number }).spawn,
      5,
      'five at most',
    );
  });

  test('when the server starts again a beacon is manned as it was, by the same gunners, a gunner slain staying slain', async () => {
    const h = await seas();
    const { s, tide } = h;
    s.person(1, 'Watcher', 40, 60);
    const id = tide().raiseBeacon('staff', { map: 0, x: 40, y: 40, z: -5 })!;
    advance(s, 1100);
    type Shown = { gunners: number; spawn: number; vulnerable: boolean };
    const shown = (of: typeof tide): Shown => of().status().beacons[0] as unknown as Shown;
    const manned = shown(tide).gunners;
    assert.ok(manned > 1, 'gunners at its great cannons');
    const gunner = [...s.world.mobiles.values()]
      .filter((m) => m.npc)
      .map((m) => s.scripts.being(m))
      .find((one) => one.data['plunderbeacon'] === id && one.data['cantWalk'] === true)!;
    gunner.slay();
    assert.equal(shown(tide).gunners, manned - 1);
    const ofIt = (of: typeof s): number[] =>
      [...of.world.mobiles.values()]
        .filter((m) => m.npc && !m.dead && of.scripts.being(m).data['plunderbeacon'] === id)
        .map((m) => m.serial)
        .sort();
    const before = ofIt(s);
    const spawned = shown(tide).spawn;

    const again = s.restart();
    await again.scripts.load(null);
    const after = () =>
      again.world.services.get('rising-tide') as unknown as ReturnType<typeof tide>;
    assert.equal(shown(after).gunners, manned - 1, 'those who stood are kept; the slain are not');
    advance(again, 1100);
    assert.equal(shown(after).gunners, manned - 1, 'none made again beside them');
    assert.deepEqual(
      ofIt(again).filter((serial) => before.includes(serial)),
      before,
      'the same gunners and creatures',
    );
    assert.equal(shown(after).vulnerable, false, 'so the beacon is defended still');
    assert.ok(shown(after).spawn >= spawned, 'its creatures of before are counted still');
  });

  test('a beacon whose lighthouse is gone is taken away with its gunners', async () => {
    const h = await seas();
    const { s, tide } = h;
    const id = tide().raiseBeacon('staff', { map: 0, x: 40, y: 40, z: -5 })!;
    const light = [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .find((one) => one.name === 'a plunderbeacon')!;
    light.remove();
    advance(s, 61000);
    assert.equal(tide().status().beacons.length, 0);
    assert.equal(
      [...s.world.mobiles.values()].filter(
        (m) => m.npc && s.scripts.being(m).data['plunderbeacon'] === id,
      ).length,
      0,
    );
  });

  test('a pirate chest taken up shuts', async () => {
    const h = await seas();
    const { s, being, tide } = h;
    const trader = s.person(1, 'Trader', 3, 20);
    const chest = tide().make(being(trader).pack!, 'pirate chest', being(trader))!;
    s.scripts.use(trader, s.world.items.get(chest.serial)!);
    assert.equal(s.world.items.get(chest.serial)!.itemId, 0xa63b, 'open');
    s.world.itemHandled?.(trader, s.world.items.get(chest.serial)!, 'lift', undefined);
    assert.equal(s.world.items.get(chest.serial)!.itemId, 0xa639, 'shut as it is taken up');
  });
});

describe('Rising Tide: the Black Market and the ministers', () => {
  test('the merchant buys cargo for doubloons, to his cap; his rewards are paid for and made', async () => {
    const h = await seas();
    const { s, being, tide, press } = h;
    const trader = s.person(1, 'Trader', 3, 20, {
      [skill('Carpentry')]: 100,
      [skill('Animal Taming')]: 100,
    });
    const me = being(trader);
    const merchant = s.npcs.spawn('blackmarketmerchant', { map: 0, x: 4, y: 20, z: 0 }, 0)!;
    const him = being(merchant);
    const menu = tide().menu(me, him);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1158912, 1158913],
    );
    tide().sellCargo(him, me);
    assert.equal(s.clilocs(trader).at(-1), 1158911, 'Bring me maritime trade cargo');
    const cargo = withLuck(0.9, () => tide().giveCargo(me.pack!, 'exalted'))!;
    assert.equal((cargo.data['cargo'] as { quality: string }).quality, 'exalted');
    withLuck(0, () => {
      tide().sellCargo(him, me);
      press(trader, 1);
    });
    assert.equal(tide().doubloonsOf(me.saved), 500, 'an Exalted cargo at its least');
    assert.equal(s.clilocs(trader).at(-1), 1158910);
    // At the cap he buys no more.
    tide().staff('doubloons', { serial: trader.serial, doubloons: DOUBLOON_CAP });
    tide().giveCargo(me.pack!, 'mythical');
    tide().sellCargo(him, me);
    assert.match(s.told(trader).at(-1)!, /buy something before you sell me more/);
    // Rewards: each paid for, made, and of use.
    const deed = tide().claim(me, 'pirate lord title')!;
    assert.equal(tide().doubloonsOf(me.saved), 0);
    assert.equal(deed.data['title'], 1159579);
    s.scripts.use(trader, s.world.items.get(deed.serial)!);
    assert.equal(s.clilocs(trader).at(-1), 1155605, 'the title bestowed');
    assert.equal(tide().claim(me, 'botswain title'), undefined, 'too few doubloons');
    assert.equal(s.clilocs(trader).at(-1), 1073122);
    const make = (key: string) => tide().make(me.pack!, key, me)!;
    const carving = make('wood carving');
    assert.equal(typeof carving.data['shipName'], 'string');
    const parrot = make('shoulder parrot');
    assert.equal(parrot.data['master'], "Trader's");
    const whip = make('barbed whip of plundering');
    assert.deepEqual(whip.data['properties'], {
      hitExplosion: 15,
      hitLeechMana: 81,
      spellChanneling: 1,
      luck: 100,
      damageIncrease: 70,
    });
    const recipe = make('pirate shield recipe');
    assert.equal(recipe.data['recipe'], 172);
    const shield = make('hooks shield');
    assert.deepEqual(shield.data['properties'], {
      spellChanneling: 1,
      defendChance: 15,
      spellDamage: 10,
      castSpeed: 1,
    });
    assert.equal(shield.data['hits'], 255);
    // It, and the carpenter's pirate shield, ask twenty strength of whoever takes them up.
    assert.equal(s.world.armourStrengthOf(s.world.items.get(shield.serial)!), 20);
    const pirateShield = me.give('pirate shield', 1)!;
    assert.equal(s.world.armourStrengthOf(s.world.items.get(pirateShield.serial)!), 20);
    // The Triton, redeemed by a grandmaster tamer.
    const triton = make('triton');
    s.scripts.use(trader, s.world.items.get(triton.serial)!);
    press(trader, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(
      [...s.world.mobiles.values()].some(
        (m) => m.npc?.kind === 'triton' && s.scripts.being(m).masterSerial === trader.serial,
      ),
      'a Triton serves the tamer',
    );
    // The statue, read by a grandmaster carpenter.
    const statue = make('mysterious statue');
    s.scripts.use(trader, s.world.items.get(statue.serial)!);
    assert.ok(trader.gumps.size > 0, 'its story');
    // The parrot, worn, flies off and comes back, and rests two minutes.
    const worn = s.world.items.get(parrot.serial)!;
    assert.ok(me.putOn(h.thing(worn), 22));
    s.scripts.use(trader, s.world.items.get(parrot.serial)!);
    assert.equal(s.world.items.get(parrot.serial)!.itemId, 0xa2cc, 'in flight');
    advance(s, 5100);
    assert.deepEqual(
      s.world.items.get(parrot.serial)!.place,
      { kind: 'equipped', parent: trader.serial, layer: 22 },
      'back on the shoulder',
    );
    s.scripts.use(trader, s.world.items.get(parrot.serial)!);
    assert.equal(s.clilocs(trader).at(-1), 1158956, 'too tired to fly');
    // The pirate chest opens and shuts.
    const chest = make('pirate chest');
    s.scripts.use(trader, s.world.items.get(chest.serial)!);
    assert.equal(s.world.items.get(chest.serial)!.itemId, 0xa63b, 'open');
    s.scripts.use(trader, s.world.items.get(chest.serial)!);
    assert.equal(s.world.items.get(chest.serial)!.itemId, 0xa639, 'shut');
    // The coconut grows only locked down.
    const coconut = make('peculiar coconut');
    s.scripts.use(trader, s.world.items.get(coconut.serial)!);
    assert.equal(s.clilocs(trader).at(-1), 1112573);
    const orchid = withLuck(0, () => make('orchid'));
    assert.equal(orchid.hue, 1100, 'a rare colour, by luck');
    assert.equal(make('dragon cannon').kind, 'decorative dragon cannon deed');
  });

  test('a City Trade minister’s crate takes cargo for the treasury: a thousand times its worth to its own city, five hundred to another', async () => {
    const h = await seas();
    const { s, being, tide, thing } = h;
    const giver = s.person(1, 'Giver', 20, 20);
    const me = being(giver);
    const crate = thing(
      s.world.items.create(0x0e3c, { kind: 'world', map: 0, x: 21, y: 20, z: 0 }),
    );
    s.world.items.setData(s.world.items.get(crate.serial)!, {
      kind: 'city donation crate',
      props: { city: 'britain' },
    });
    const loyalty = s.world.services.get('city-loyalty') as unknown as {
      status(): { cities: { key: string; treasury: number }[] };
    };
    const treasury = () => loyalty.status().cities.find((one) => one.key === 'britain')!.treasury;
    const before = treasury();
    const own = withLuck(0, () => tide().giveCargo(me.pack!, 'grandmaster'))!;
    own.set('cargo', { ...(own.data['cargo'] as object), city: 'britain' });
    withLuck(0, () => {
      lift(s.world, giver, own.serial, 1);
      drop(s.world, giver, own.serial, 0xffff, 0xffff, 0, crate.serial);
    });
    assert.equal(treasury(), before + 100 * 1000, 'its own city: a thousand times 100');
    const other = tide().giveCargo(me.pack!, 'grandmaster')!;
    other.set('cargo', { ...(other.data['cargo'] as object), city: 'yew' });
    withLuck(0, () => {
      lift(s.world, giver, other.serial, 1);
      drop(s.world, giver, other.serial, 0xffff, 0xffff, 0, crate.serial);
    });
    assert.equal(treasury(), before + 100 * 1000 + 100 * 500, 'another city: half');
    assert.ok(s.events.some((e) => e.type === 'rising-tide.donated'));
  });

  test('the seasonal event listing; the API places, gives and reads', async () => {
    const h = await seas();
    const { s } = h;
    const events = s.world.services.get('seasonal-events') as unknown as {
      list(): { key: string; running: boolean; mode: string; season: unknown }[];
    };
    const listed = events.list().find((one) => one.key === 'rising-tide');
    assert.ok(listed);
    assert.equal(listed.mode, 'on');
    assert.equal(listed.running, true);
    assert.equal(listed.season, null);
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
    const act = async (body: object): Promise<string> => {
      const said = await api.actions['/api/world/rising-tide']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    const player = s.person(1, 'Player', 20, 20);
    assert.match(await act({ action: 'beacon', map: 0, x: 40, y: 40 }), /plunderbeacon stands/);
    assert.match(
      await act({ action: 'cargo', serial: player.serial, quality: 'legendary' }),
      /Gave Player/,
    );
    assert.match(
      await act({ action: 'doubloons', serial: player.serial, doubloons: 1234 }),
      /1234 doubloons/,
    );
    assert.match(
      await act({ action: 'reward', serial: player.serial, key: 'orchid' }),
      /Gave Player/,
    );
    await assert.rejects(
      act({ action: 'reward', serial: player.serial, key: 'nothing' }),
      /The reward is one of/,
    );
    const world = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      risingTide: { beacons: { id: string }[]; players: { doubloons: number }[] };
    };
    assert.equal(world.risingTide.beacons.length, 1);
    assert.equal(world.risingTide.players[0]?.doubloons, 1234);
    assert.match(await act({ action: 'sink', id: world.risingTide.beacons[0]!.id }), /Took away/);
  });
});
