import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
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

describe("Mondain's Legacy's house hitching post", () => {
  test('locked down, it stables and claims a stall of rope at a time; rope makes it whole twice, then it is damaged', async () => {
    const { s, pat, centre, being, props, menuOf, horse } = await home('ml');
    const post = being(pat).give('hitching post', 1)!;
    assert.deepEqual([props(post)['uses'], props(post)['charges']], [15, 2]);
    assert.deepEqual(menuOf('house-hitching-posts', pat, post), [], 'nothing while carried');
    post.place({ map: 0, x: centre.x + 2, y: centre.y, z: 0 });
    post.set('lockedDown', pat.serial);
    being(pat).pack!.add('gold', 1000);
    const dobbin = horse('Dobbin');
    s.say(pat, 'stable');
    assert.ok(s.clilocs(pat).includes(1042558), 'Which animal?');
    s.pick(pat, dobbin);
    assert.equal(s.world.mobiles.has(dobbin.serial), false, 'stabled');
    assert.equal(props(post)['uses'], 14, 'a stall of rope');
    s.say(pat, 'claim');
    assert.ok(s.clilocs(pat).includes(1042559), 'Here you go');
    assert.equal(props(post)['uses'], 13);
    // Out of rope: insufficient while it may be resupplied.
    post.set('uses', 0);
    s.say(pat, 'stable');
    assert.equal(s.clilocs(pat).at(-1), 1071151);
    const rope = being(pat).give('hitching rope', 1)!;
    assert.equal(rope.hue, 2418);
    s.scripts.use(pat, s.world.items.get(rope.serial)!);
    s.pick(pat, s.world.items.get(post.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1071158, 'resupplied');
    assert.deepEqual([props(post)['uses'], props(post)['charges']], [15, 1]);
    // With nothing left to resupply, damaged.
    post.set('uses', 0);
    post.set('charges', 0);
    s.say(pat, 'stable');
    assert.equal(s.clilocs(pat).at(-1), 1071157);
    const again = being(pat).give('hitching rope', 1)!;
    s.scripts.use(pat, s.world.items.get(again.serial)!);
    s.pick(pat, s.world.items.get(post.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1071157, 'not below none');
    assert.ok(s.world.items.get(again.serial), 'the rope is kept');
  });

  test("it is Mondain's Legacy's, and a tinker's recipe", async () => {
    const aos = await home('aos');
    assert.equal(aos.being(aos.pat).give('hitching post', 1), undefined, 'not of Age of Shadows');
    const { s } = await home('ml');
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
    };
    const recipe = crafting.recipes('Tinkering').find((one) => one.label === 'hitching post');
    assert.ok(recipe, 'the recipe');
    assert.deepEqual(
      recipe.needs.map((need) => [need.label, need.amount]),
      [
        ['iron ingot', 50],
        ['animal pheromone', 1],
        ['hitching rope', 2],
        ['phillips wooden steed', 1],
      ],
    );
  });
});

describe("Endless Journey's Pet Castle", () => {
  test('placed from its deed, it stables from its menu, each pet claimed a stall, rope to thirty, and chopped is its deed with what is left', async () => {
    const { s, pat, centre, being, props, menuOf, horse, pressNth } = await home();
    const deed = being(pat).give('pet castle deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    pressNth(pat, 0); // South
    s.pick(pat, { x: centre.x - 3, y: centre.y - 3 });
    const pieces = [...s.world.items.all()].filter((one) => one.data?.kind === 'pet castle piece');
    assert.deepEqual(pieces.map((one) => one.itemId).sort(), [42812, 42813], 'both pieces');
    const piece = s.scripts.thing(pieces[0]!);
    being(pat).pack!.add('gold', 1000);
    const [one, two] = [horse('One'), horse('Two')];
    for (const pet of [one, two]) {
      menuOf('store-items', pat, piece)
        .find((entry) => entry.cliloc === 3006126)!
        .run();
      s.pick(pat, pet);
    }
    assert.ok(!s.world.mobiles.has(one.serial) && !s.world.mobiles.has(two.serial), 'two stabled');
    menuOf('store-items', pat, piece)
      .find((entry) => entry.cliloc === 3006127)!
      .run();
    const head = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'pet castle piece' && item.data.props?.['uses'] !== undefined,
    )!;
    assert.equal(props(head)['uses'], 28, 'a stall for each pet claimed');
    // Rope makes it whole.
    const rope = being(pat).give('hitching rope', 1)!;
    s.scripts.use(pat, s.world.items.get(rope.serial)!);
    s.pick(pat, head);
    assert.equal(s.clilocs(pat).at(-1), 1071158);
    assert.equal(props(head)['uses'], 30);
    const another = being(pat).give('hitching rope', 1)!;
    s.scripts.use(pat, s.world.items.get(another.serial)!);
    s.pick(pat, head);
    assert.equal(s.clilocs(pat).at(-1), 1038293, 'It looks almost new.');
    // Out of rope.
    s.scripts.thing(head).set('uses', 0);
    menuOf('store-items', pat, piece)
      .find((entry) => entry.cliloc === 3006126)!
      .run();
    assert.equal(s.clilocs(pat).at(-1), 1071151);
    // Chopped: its deed, with what is left.
    s.scripts.thing(head).set('uses', 12);
    const addons = s.world.services.get('addons') as unknown as {
      chop?(by: Being, piece: Thing): void;
    };
    void addons;
    const store = s.world.services.get('store-items') as unknown as {
      chopped(by: Being, piece: Thing): void;
    };
    store.chopped(being(pat), s.scripts.thing(head));
    const back = [...s.world.items.all()].find((item) => item.data?.kind === 'pet castle deed');
    assert.ok(back, 'its deed');
    assert.equal(props(back)['uses'], 12);
  });
});

describe("Endless Journey's transmogrification potions", () => {
  test("a robe's properties move onto a plain robe, the source and potion gone; magic, another slot and the same robe refused; never imbued again", async () => {
    const { s, pat, being, props, pressArt } = await home();
    const potion = being(pat).give('robe transmogrification potion', 1)!;
    const source = s.give(pat, 0x1f03);
    s.scripts.thing(source).set('properties', { regenHits: 2, luck: 100 });
    s.scripts.thing(source).rename('Robe of Pat');
    const plain = s.give(pat, 0x1f03);
    const magical = s.give(pat, 0x1f03);
    s.scripts.thing(magical).set('properties', { luck: 1 });
    const sword = s.give(pat, 0x0f5e);
    const use = (): void => void s.scripts.use(pat, s.world.items.get(potion.serial)!);
    // Source and destination are set from the window.
    use();
    pressArt(pat, 0x15e1); // Set Source Object
    assert.equal(s.clilocs(pat).at(-1), 1159498);
    s.pick(pat, sword);
    assert.equal(s.clilocs(pat).at(-1), 1159500, 'not a robe');
    use();
    pressArt(pat, 0x15e1);
    s.pick(pat, source);
    assert.equal(props(potion)['source'], source.serial);
    // The destination: not a magic one, not the source itself.
    const setDestination = (target: ItemRecord): void => {
      use();
      const ids = [
        ...(s.packets(pat, 0xb0).at(-1)?.toString('latin1') ?? '').matchAll(
          /\{ button (?:\S+ ){4}1 0 (\d+) \}/g,
        ),
      ].map((m) => Number(m[1]));
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      answerGump(pat, serial, open.typeId, { button: ids[1]!, switches: [], text: new Map() });
      s.pick(pat, target);
    };
    setDestination(magical);
    assert.equal(s.clilocs(pat).at(-1), 1159504, 'free of magic');
    setDestination(source);
    assert.equal(s.clilocs(pat).at(-1), 1159504, 'the magical source is no destination either');
    setDestination(plain);
    assert.equal(props(potion)['destination'], plain.serial);
    // Convert!, and yes.
    use();
    pressArt(pat, 0x47b);
    assert.ok(pat.gumps.size > 0, 'asked once more');
    pressArt(pat, 0x867);
    // The first 0x867 button is Yes.
    assert.equal(s.world.items.get(source.serial), undefined, 'the source is gone');
    assert.equal(s.world.items.get(potion.serial), undefined, 'the potion is spent');
    assert.deepEqual(props(plain)['properties'], { regenHits: 2, luck: 100 });
    assert.equal(props(plain)['transmogrified'], true);
    assert.equal(s.scripts.thing(plain).givenName, 'Robe of Pat');
    // Never imbued again: blessed or not, Imbuing will not have it.
    const imbuing = s.world.services.get('imbuing') as unknown as {
      stateOf(thing: Thing): { notImbuable: string | null };
    };
    assert.notEqual(imbuing.stateOf(s.scripts.thing(plain)).notImbuable, null);
    s.scripts.thing(plain).set('crafted', true);
    assert.notEqual(
      imbuing.stateOf(s.scripts.thing(plain)).notImbuable,
      null,
      'not even a crafted one',
    );
    // A crafted buckler Imbuing would have, until transmogrified.
    const buckler = s.scripts.thing(s.give(pat, 0x1b73));
    buckler.set('crafted', true);
    assert.equal(imbuing.stateOf(buckler).notImbuable, null, 'a crafted buckler may be imbued');
    buckler.set('transmogrified', true);
    assert.notEqual(imbuing.stateOf(buckler).notImbuable, null, 'not once transmogrified');
  });

  test('a shield only for a shield', async () => {
    const { s, pat, being, pressArt } = await home();
    const potion = being(pat).give('shield transmogrification potion', 1)!;
    const shield = being(pat).give('heater shield', 1) ?? being(pat).give(0x1b76, 1);
    assert.ok(shield);
    shield.set('properties', { defendChance: 5 });
    const torch = s.give(pat, 0x0f6b);
    s.scripts.use(pat, s.world.items.get(potion.serial)!);
    pressArt(pat, 0x15e1);
    s.pick(pat, s.world.items.get(shield.serial)!);
    s.scripts.use(pat, s.world.items.get(potion.serial)!);
    const ids = [
      ...(s.packets(pat, 0xb0).at(-1)?.toString('latin1') ?? '').matchAll(
        /\{ button (?:\S+ ){4}1 0 (\d+) \}/g,
      ),
    ].map((m) => Number(m[1]));
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    answerGump(pat, serial, open.typeId, { button: ids[1]!, switches: [], text: new Map() });
    s.pick(pat, torch);
    assert.equal(s.clilocs(pat).at(-1), 1159558, 'a light is no shield');
  });
});

describe("Endless Journey's Anvil of Artifacts", () => {
  test("its totals are held to fifteen and six and Arms Lore's, a use spent; then armour takes ten times its metal and the chosen resistances; REMOVE gives the use back", async () => {
    // A plate chest to make, of the test's content: armour of plate, twenty-five ingots.
    const { s, pat, centre, being, props, pressNth, pressArt } = await home('ej', (s) => {
      const smith = s.world.content.crafts['Blacksmithy']!;
      s.world.content = {
        ...s.world.content,
        armor: new Map([...s.world.content.armor, [0x1415, 40]]),
        materials: new Map([...s.world.content.materials, [0x1415, 'Plate']]),
        crafts: {
          ...s.world.content.crafts,
          Blacksmithy: {
            ...smith,
            recipes: [
              ...smith.recipes,
              {
                label: 'plate chest',
                graphic: 0x1415,
                group: 'Platemail',
                skill: [-25, 25],
                needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 25 }],
              },
            ],
          },
        },
      };
    });
    const deed = being(pat).give('anvil of artifacts deed', 1)!;
    assert.equal(props(deed)['uses'], 18);
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    pressNth(pat, 0); // South
    s.pick(pat, { x: centre.x + 2, y: centre.y - 2 });
    const anvil = [...s.world.items.all()].find((one) => one.data?.kind === 'anvil of artifacts')!;
    assert.equal(anvil.itemId, 0xa108);
    s.world.relocate(pat, { x: centre.x + 2, y: centre.y - 1, z: 0 });
    // Arms Lore 100: twenty and eleven.
    const entries = (exceptional: number[], runic: number[]): [number, string][] => {
      const all = [...exceptional, ...runic];
      // The window's entries are numbered in the order they come.
      return all.map((value, i) => [i + 1, String(value)]);
    };
    s.scripts.use(pat, anvil);
    pressArt(pat, 0xfb7, entries([20, 0, 0, 0, 0], [5, 0, 0, 0, 0]));
    assert.equal(props(anvil)['uses'], 18, 'a wrong total spends nothing');
    pressArt(pat, 0xfb7, entries([10, 10, 0, 0, 0], [11, 0, 0, 0, 0]));
    assert.equal(props(anvil)['uses'], 17);
    const anvils = s.world.services.get('anvil-of-artifacts') as unknown as {
      ready(by: Being): boolean;
    };
    assert.ok(anvils.ready(being(pat)), 'under the buff');
    // REMOVE, from beside it: the use back.
    s.scripts.use(pat, anvil);
    pressArt(pat, 0xfb7);
    assert.equal(props(anvil)['uses'], 18);
    assert.equal(anvils.ready(being(pat)), false);
    // Again, and a plate chest made exceptional with the chosen resistances.
    s.scripts.use(pat, anvil);
    pressArt(pat, 0xfb7, entries([20, 0, 0, 0, 0], [11, 0, 0, 0, 0]));
    assert.ok(anvils.ready(being(pat)));
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
      make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
    };
    const chest = crafting.recipes('Blacksmithy').find((one) => one.graphic === 0x1415);
    assert.ok(
      chest,
      `a plate chest recipe: ${crafting
        .recipes('Blacksmithy')
        .map((one) => `${one.label}:${one.graphic}`)
        .slice(0, 40)
        .join(', ')}`,
    );
    const ingots = chest.needs[0]!.amount;
    s.give(pat, 0x1bf2, ingots * 10);
    s.give(pat, 0x0fb1); // a forge
    const forge = s.world.items.create(0x0fb1, {
      kind: 'world',
      map: 0,
      x: pat.x + 1,
      y: pat.y,
      z: 0,
    });
    const anvilSmith = s.world.items.create(0x0faf, {
      kind: 'world',
      map: 0,
      x: pat.x - 1,
      y: pat.y,
      z: 0,
    });
    void forge;
    void anvilSmith;
    const hammer = s.give(pat, 0x13e3);
    withLuck(0, () => {
      crafting.make(being(pat), s.scripts.thing(hammer), 'Blacksmithy', chest);
      s.clock.advance(5000);
    });
    const made = [...s.world.items.all()].find(
      (one) => one.itemId === chest.graphic && one.data?.props?.['quality'] === 'exceptional',
    );
    assert.ok(
      made,
      `an exceptional chest: ${s.clilocs(pat).join(',')} ${JSON.stringify(s.told(pat).slice(-3))}`,
    );
    assert.deepEqual(made.data?.props?.['naturalResists'], {
      physical: 20,
      fire: 0,
      cold: 0,
      poison: 0,
      energy: 0,
    });
    assert.equal(
      [...s.world.items.all()]
        .filter((one) => one.itemId === 0x1bf2)
        .reduce((sum, one) => sum + one.amount, 0),
      0,
      'ten times the ingots',
    );
    assert.equal(anvils.ready(being(pat)), false, 'the buff is spent');
  });
});
