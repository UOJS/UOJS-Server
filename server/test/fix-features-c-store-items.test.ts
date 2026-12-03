import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';
import { bestiary } from './support/game.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { DOOR_CLOSED, FLOOR, SIGN, TEST_HOUSE, WALL, testTerrain } from './support/terrain.ts';

const DAY = 86_400_000;
const SMITHING = SKILL_NAMES.indexOf('Blacksmithy');
const ARMS_LORE = SKILL_NAMES.indexOf('Arms Lore');

/** The test house made wide: floor nine tiles each way from its centre, walled round, its door on the south. */
function wideHouse(radius = 9): { index: Buffer; data: Buffer } {
  const parts: [number, number, number, number, number][] = [[1, 0, 0, 0, 0]];
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++) {
      parts.push([FLOOR, x, y, 0, 1]);
      const edge = Math.abs(x) === radius || Math.abs(y) === radius;
      if (edge && !(x === 0 && y === radius)) parts.push([WALL, x, y, 0, 1]);
    }
  parts.push([DOOR_CLOSED, 0, radius, 0, 0], [SIGN, radius, radius + 1, 0, 0]);
  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([id, x, y, z, flags], i) => {
    data.writeUInt16LE(id, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  const index = Buffer.alloc((TEST_HOUSE + 1) * 12);
  for (let i = 0; i <= TEST_HOUSE; i++) index.writeInt32LE(-1, i * 12);
  index.writeInt32LE(0, TEST_HOUSE * 12);
  index.writeInt32LE(data.length, TEST_HOUSE * 12 + 4);
  return { index, data };
}

async function home(era: EraKey = 'ej', tweak?: (s: ReturnType<typeof scene>) => void) {
  const s = scene();
  tweak?.(s);
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = wideHouse();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now() - 900 * DAY,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 48, 50, { [SMITHING]: 100, [ARMS_LORE]: 100 });
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 48, y: 40 });
  const house = [...s.world.houses.values()][0]!;
  const centre = { x: house.x, y: house.y };
  s.world.relocate(pat, { x: centre.x, y: centre.y, z: 0 });
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const props = (item: ItemRecord | Thing | undefined): Record<string, unknown> =>
    item ? (s.world.items.get(item.serial)?.data?.props ?? {}) : {};
  const layout = (mobile: Mobile): string =>
    s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
  /** The reply button whose art is a number, on the last window. */
  const buttonOf = (mobile: Mobile, art: number): number => {
    const found = new RegExp(`\\{ button \\d+ \\d+ ${art} \\d+ 1 0 (\\d+) \\}`).exec(
      layout(mobile),
    );
    return found ? Number(found[1]) : -1;
  };
  /** Presses the nth reply button of the last window. */
  const pressNth = (mobile: Mobile, nth: number, text: [number, string][] = []): void => {
    const ids = [...layout(mobile).matchAll(/\{ button (?:\S+ ){4}1 0 (\d+) \}/g)].map((m) =>
      Number(m[1]),
    );
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    answerGump(mobile, serial, open.typeId, {
      button: ids[nth]!,
      switches: [],
      text: new Map(text),
    });
  };
  const pressArt = (mobile: Mobile, art: number, text: [number, string][] = []): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    answerGump(mobile, serial, open.typeId, {
      button: buttonOf(mobile, art),
      switches: [],
      text: new Map(text),
    });
  };
  const menuOf = (service: string, viewer: Mobile, thing: Thing) =>
    (
      s.world.services.get(service) as unknown as {
        thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
      }
    ).thingMenu(being(viewer), thing);
  const horse = (name: string): Mobile => {
    const one = s.npcs.spawn('horse', { map: 0, x: centre.x + 1, y: centre.y + 1, z: 0 }, 0)!;
    s.scripts.being(one).rename(name);
    s.pets().adopt(s.scripts.being(one), being(pat));
    return one;
  };
  return { s, pat, house, centre, being, props, layout, pressNth, pressArt, menuOf, horse };
}

/** Fixes to the Ultima Store items: the well, transmogrification, the vessel, the anvil and the capybara. */

const CAPYBARA = (await bestiary()).filter((kind) => kind.key === 'capybara');

test('the wishing well fills only an empty vessel dropped on it, not a drink', async () => {
  const { s, pat, centre, being } = await home();
  const farm = being(pat).give('decorative farm set', 1)!;
  const well = farm.contents().find((one) => one.kind === 'decorative wishing well')!;
  well.place({ map: 0, x: centre.x, y: centre.y + 1, z: 0 });
  well.set('lockedDown', pat.serial);
  const beverages = s.world.services.get('beverages') as unknown as {
    stateOf(thing: Thing): { drink?: string; quantity: number } | undefined;
    fill(thing: Thing, drink: string, quantity: number): void;
  };
  const pitcher = (being(pat).give('empty pitcher', 1) ?? being(pat).give(0x0ff6, 1))!;
  beverages.fill(pitcher, 'wine', 5);
  lift(s.world, pat, pitcher.serial, 1);
  drop(s.world, pat, pitcher.serial, 0, 0, 0, well.serial);
  assert.equal(
    beverages.stateOf(s.scripts.thing(s.world.items.get(pitcher.serial)!))?.drink,
    'wine',
    'the wine stays wine',
  );
  beverages.fill(pitcher, 'wine', 0);
  lift(s.world, pat, pitcher.serial, 1);
  drop(s.world, pat, pitcher.serial, 0, 0, 0, well.serial);
  assert.equal(s.clilocs(pat).at(-1), 1010089, 'You fill the container with water.');
});

test("transmogrified, the destination takes all that made the source what it was: an artifact's own powers, durability and name", async () => {
  const { s, pat, being, props, pressArt } = await home();
  const potion = being(pat).give('robe transmogrification potion', 1)!;
  const source = s.give(pat, 0x1f03);
  const from = s.scripts.thing(source);
  from.set('properties', { regenHits: 2 });
  from.set('protection', 60);
  from.set('maxHits', 255);
  from.set('hits', 255);
  from.set('nameLine', 1159637);
  from.set('artifact', true);
  const plain = s.give(pat, 0x1f03);
  s.scripts.thing(plain).set('insured', true);
  const use = (): void => void s.scripts.use(pat, s.world.items.get(potion.serial)!);
  use();
  pressArt(pat, 0x15e1); // Set Source Object
  s.pick(pat, source);
  assert.equal(
    props(potion)['source'],
    source.serial,
    `source set: ${s.clilocs(pat).slice(-3).join(',')}`,
  );
  use();
  const ids = [
    ...(s.packets(pat, 0xb0).at(-1)?.toString('latin1') ?? '').matchAll(
      /\{ button (?:\S+ ){4}1 0 (\d+) \}/g,
    ),
  ].map((m) => Number(m[1]));
  const [serial, open] = [...pat.gumps.entries()].at(-1)!;
  answerGump(pat, serial, open.typeId, { button: ids[1]!, switches: [], text: new Map() });
  s.pick(pat, plain);
  use();
  pressArt(pat, 0x47b); // Convert!
  pressArt(pat, 0x867); // Yes
  assert.equal(s.world.items.get(source.serial), undefined, 'the source is gone');
  const after = props(plain);
  assert.equal(after['protection'], 60);
  assert.equal(after['maxHits'], 255);
  assert.equal(after['nameLine'], 1159637);
  assert.deepEqual(after['properties'], { regenHits: 2 });
  assert.equal(after['insured'], true, 'its own insurance kept');
  assert.equal(after['transmogrified'], true);
});

test('the soulstone vessel: used only once secured, bound to the account of whoever secured it, no other', async () => {
  const { s, pat, centre, being } = await home();
  const vessel = being(pat).give('enchanted soulstone vessel', 1)!;
  const tooltip = (): { cliloc: number }[] =>
    (
      s.world.services.get('store-items') as unknown as { tooltip(t: Thing): { cliloc: number }[] }
    ).tooltip(vessel);
  assert.ok(
    tooltip().some((one) => one.cliloc === 1159626),
    'Account Bound Once Secured',
  );
  // Double-clicked, as the client asks: the rules on using it are asked first.
  const openVessel = (who: Mobile): string | undefined =>
    s.world.forbidden?.('use', who, s.world.items.get(vessel.serial)!);
  openVessel(pat);
  assert.equal(s.clilocs(pat).at(-1), 1159625, 'not yet secured');
  vessel.place({ map: 0, x: centre.x + 1, y: centre.y, z: 0 });
  // Pat secures it, at the level anyone, the house's way.
  s.say(pat, 'I wish to secure this');
  s.pick(pat, s.world.items.get(vessel.serial)!);
  await new Promise<void>((resolve) => setImmediate(resolve));
  const [serial, open] = [...pat.gumps.entries()].at(-1)!;
  s.answer(pat, serial, open.typeId, 4);
  assert.equal(vessel.data['secure'], 'anyone', 'secured, open to anyone');
  // Kim, another account, is the first to open it: it is bound to Pat's, who secured it, not Kim's.
  const kim = s.person(2, 'Kim', centre.x + 1, centre.y + 1);
  openVessel(kim);
  assert.equal(s.clilocs(kim).at(-1), 1159624, 'not this account');
  assert.equal(vessel.data['account'], 'account1');
  assert.equal(vessel.data['ownerName'], 'Pat');
  assert.ok(
    tooltip().some((one) => one.cliloc === 1072304),
    'Owned by Pat',
  );
  const before = s.clilocs(pat).length;
  openVessel(pat);
  assert.ok(
    !s
      .clilocs(pat)
      .slice(before)
      .some((n) => n === 1159624 || n === 1159625),
    'Pat may',
  );
  openVessel(kim);
  assert.equal(s.clilocs(kim).at(-1), 1159624, 'not this account');
  // Nor may Kim drop anything in.
  const stone = s.give(kim, 0x0f7a);
  lift(s.world, kim, stone.serial, 1);
  drop(s.world, kim, stone.serial, 10, 10, 0, vessel.serial);
  assert.equal(s.clilocs(kim).at(-1), 1159624);
});

test('the capybara statuette warns first; let go, the capybara is gone', async () => {
  const { s, pat, being } = await home('ej', (scene) => {
    for (const kind of CAPYBARA) scene.scripts.builtin(kind);
  });
  const statuette = being(pat).give('capybara statuette', 1)!;
  s.scripts.use(pat, s.world.items.get(statuette.serial)!);
  const capybara = () => [...s.world.mobiles.values()].find((one) => one.npc && one.body === 1527);
  assert.equal(capybara(), undefined, 'asked first');
  const press = (switches: number[]): void => {
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    answerGump(pat, serial, open.typeId, { button: 2, switches, text: new Map() });
  };
  press([2]); // left as it is
  assert.equal(capybara(), undefined, 'kept');
  s.scripts.use(pat, s.world.items.get(statuette.serial)!);
  press([1]); // broken
  const pet = capybara();
  assert.ok(pet, 'a capybara');
  assert.equal(being(pet).masterSerial, pat.serial);
  assert.equal(s.world.items.get(statuette.serial), undefined, 'the statuette is spent');
  s.clock.advance(1100);
  assert.ok(s.clilocs(pat).includes(1049666), 'bonded');
  const pets = s.world.services.get('pets') as unknown as {
    release(pet: Being, why: string): void;
  };
  pets.release(being(pet), 'released');
  s.clock.advance(200);
  assert.equal(s.world.mobiles.get(pet.serial), undefined, 'gone when let go');
});

test('the Anvil of Artifacts says when its aura is on and when a charge is refunded', async () => {
  const { s, pat, centre, being, props, pressNth, pressArt } = await home();
  const deed = being(pat).give('anvil of artifacts deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  pressNth(pat, 0); // South
  s.pick(pat, { x: centre.x + 2, y: centre.y - 2 });
  const anvil = [...s.world.items.all()].find((one) => one.data?.kind === 'anvil of artifacts')!;
  s.world.relocate(pat, { x: centre.x + 2, y: centre.y - 1, z: 0 });
  const entries = (values: number[]): [number, string][] =>
    values.map((value, i) => [i + 1, String(value)]);
  s.scripts.use(pat, anvil);
  pressArt(pat, 0xfb7, entries([10, 10, 0, 0, 0, 11, 0, 0, 0, 0]));
  assert.equal(props(anvil)['uses'], 17);
  assert.equal(s.clilocs(pat).at(-1), 1159449, 'A magical aura surrounds you');
  s.scripts.use(pat, anvil);
  pressArt(pat, 0xfb7); // REMOVE
  assert.equal(props(anvil)['uses'], 18);
  assert.deepEqual(s.clilocs(pat).slice(-2), [1159440, 1159448]);
});
