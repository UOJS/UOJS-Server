import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { World } from '../src/world/world.ts';
import {
  COLLECTION,
  tierFloor,
  tierFor,
  tierThreshold,
} from '../scripts/game/features/collections/_data.ts';
import { writeCheck, worthOf } from '../scripts/game/economy/bank-check.ts';
import { commodityOf, fill } from '../scripts/game/economy/commodity-deed.ts';
import { statuetteOf } from '../scripts/game/items/statuettes-items.ts';
import { propertiesOf } from '../scripts/game/items/_properties.ts';
import { bestiary } from './support/game.ts';
import { mlWorld } from './support/ml-quests.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ml-collections');

/**
 * The Community Collections (game/features/collections/index.ts, game/features/collections/_data.ts):
 * the Vesper Museum's and the Moonglow Zoo's boxes and the Britain Library's
 * sections, their tiers, donations, rewards, titles and daily loss.
 */

/** The collections' windows, as the client numbers them (a script's canvas kind is 0x5000 more). */
const WINDOW = {
  collection: 0x5000 + 0x6e10,
  confirm: 0x5000 + 0x6e11,
  pet: 0x5000 + 0x6e12,
  title: 0x5000 + 0x6e13,
};
const GOLD = 0x0eed;

interface Collections {
  pointsOf(key: string, map: number): { points: number; tier: number };
  setPoints(key: string, map: number, points: number): string | { error: string };
  playerPoints(who: Being, key: string): number;
  addPlayerPoints(who: Being, key: string, points: number): void;
  decayDue(now?: number): void;
  tooltip(thing: Thing): { cliloc: number; args?: string }[];
  beingTooltip(who: Being): { cliloc: number; args?: string }[];
  menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
  donatePet(from: Being, pet: Creature, box: Thing): boolean;
  status(): {
    collections: { key: string; map: number; points: number; tier: number; standing: boolean }[];
  };
  describe(saved: Readonly<Record<string, unknown>>): {
    points: { key: string; points: number }[];
    titles: { title: number; collection: string | null }[];
    shown: number | null;
  };
}

/** The beasts the zoo shows, and those it takes. */
const BEASTS = new Set([
  'crane',
  'direwolf',
  'whitewolf',
  'greywolf',
  'timberwolf',
  'quagmire',
  'bogthing',
  'plaguebeast',
  'polarbear',
  'yamandon',
  'changeling',
  'wyvern',
  'dragon',
  'drake',
  'reptalon',
  'silversteed',
  'horse',
  'kirin',
  'unicorn',
  'slime',
  'firesteed',
  'swampdragon',
  'firebeetle',
  'beetle',
  'runebeetle',
]);

async function world() {
  const w = await mlWorld();
  const { s } = w;
  for (const kind of await bestiary()) if (BEASTS.has(kind.key)) s.scripts.builtin(kind);
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  const collections = (): Collections =>
    s.world.services.get('collections') as unknown as Collections;
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** One of the game's kinds of item, made on the ground. */
  const ground = (kind: string, x: number, y: number, map = 0): ItemRecord => {
    const made = s.scripts.createItem(kind, { kind: 'world', map, x, y, z: 0 });
    assert.ok(made, `no "${kind}"`);
    return made;
  };
  const thing = (item: ItemRecord): Thing => s.scripts.thing(item);
  /** One of the game's creatures, made where asked. */
  const creature = (kind: string, x: number, y: number, map = 0): Mobile => {
    const made = s.scripts.engine.makeCreature(kind, { map, x, y, z: 0 }, 0);
    assert.ok(made, `no creature "${kind}"`);
    return s.world.mobiles.get(made.serial)!;
  };
  /** Types into the speech bar someone was asked to type into; nothing for Escape. */
  const type = (m: Mobile, text?: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, text !== undefined, text ?? '');
  };
  const packed = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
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
  const act = async (path: string, body: object): Promise<string> => {
    const said = await api.actions[path]!.run(body as never, 'boss');
    return typeof said === 'string' ? said : String((said as { message: string }).message);
  };
  return { ...w, collections, being, ground, thing, creature, type, packed, api, act };
}

describe('the Community Collections: tiers', () => {
  test('a tier at its start, twice it, then so much more as next times one more than the tier', () => {
    const zoo = COLLECTION.get('moonglow zoo')!;
    const museum = COLLECTION.get('vesper museum')!;
    const section = COLLECTION.get('mace and blade')!;
    // The zoo: a million, then two, three and a half, five and a half, eight...
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map((tier) => tierThreshold(zoo, tier)),
      [1_000_000, 2_000_000, 3_500_000, 5_500_000, 8_000_000, 11_000_000],
    );
    assert.deepEqual(
      [1, 2, 3, 4].map((tier) => tierFloor(zoo, tier)),
      [1_000_000, 2_000_000, 3_500_000, 5_500_000],
    );
    // The museum: ten million, twenty, thirty-five, fifty-five, eighty.
    assert.deepEqual(
      [0, 1, 2, 3, 4].map((tier) => tierThreshold(museum, tier)),
      [10_000_000, 20_000_000, 35_000_000, 55_000_000, 80_000_000],
    );
    assert.equal(tierFor(zoo, 1_000_000), 0, 'above the mark, not at it');
    assert.equal(tierFor(zoo, 1_000_001), 1);
    assert.equal(tierFor(zoo, 3_500_001), 3);
    assert.equal(tierFor(zoo, 1e12), 10, 'its highest');
    // A section of the library: one tier, at ten million.
    assert.equal(tierFor(section, 10_000_000), 0);
    assert.equal(tierFor(section, 10_000_001), 1);
    assert.equal(tierFor(section, 900_000_000), 1);
  });

  test('a collection rises and falls by its points on its own facet, and what stands at each tier comes and goes', async () => {
    const w = await world();
    const c = w.collections();
    assert.equal(typeof c.setPoints('moonglow zoo', 1, 3_600_000), 'string');
    assert.deepEqual(c.pointsOf('moonglow zoo', 1), { points: 3_600_000, tier: 3 });
    assert.deepEqual(
      c.pointsOf('moonglow zoo', 0),
      { points: 0, tier: 0 },
      'Felucca keeps its own',
    );
    const beasts = (): string[] =>
      w.s.scripts.engine
        .creatures()
        .filter(
          (one) => !one.gone && one.map === 1 && one.data['collectionDisplay'] === 'moonglow zoo',
        )
        .map((one) => one.kind)
        .sort();
    assert.deepEqual(beasts(), [
      'bogthing',
      'crane',
      'direwolf',
      'direwolf',
      'greywolf',
      'plaguebeast',
      'quagmire',
      'whitewolf',
      'whitewolf',
    ]);
    const rose = w.s.events.filter((e) => e.type === 'collections.tier' && e.data['rose'] === true);
    assert.equal(rose.length, 3);
    // Blessed and untamable.
    const crane = w.s.scripts.engine.creatures().find((one) => one.kind === 'crane')!;
    assert.equal(crane.data['untamable'], true);
    const hero = w.s.person(1, 'Hero', crane.x + 1, crane.y);
    w.s.world.relocate(hero, { map: 1, x: crane.x + 1, y: crane.y, z: 0 });
    assert.ok(w.s.scripts.engine.forbidden('harm', w.being(hero), crane), 'no one harms it');
    // Fallen back to the first tier: the wolves and the bog's creatures go.
    c.setPoints('moonglow zoo', 1, 1_500_000);
    assert.deepEqual(c.pointsOf('moonglow zoo', 1), { points: 1_500_000, tier: 1 });
    assert.deepEqual(beasts(), ['crane']);
    // The museum's cellar, its first tier: a book, a longsword and a shirt named its own.
    c.setPoints('vesper museum', 0, 10_000_001);
    const shown = [...w.s.world.items.all()].filter(
      (item) => w.thing(item).data['collectionDisplay'] === 'vesper museum',
    );
    assert.deepEqual(shown.map((item) => item.itemId).sort(), [0x2252, 0x2662, 0x26cf].sort());
    assert.ok(shown.every((item) => w.thing(item).fixed));
    assert.ok(shown.some((item) => w.thing(item).givenName === 'Crisp White Shirt'));
    // A section of the library: its shelf at its one tier.
    c.setPoints('mace and blade', 1, 10_000_001);
    assert.equal(c.pointsOf('mace and blade', 1).tier, 1);
    assert.equal(
      [...w.s.world.items.all()].filter(
        (item) => w.thing(item).data['collectionDisplay'] === 'mace and blade',
      ).length,
      4,
    );
    assert.match(
      String((c.setPoints('nothing', 0, 1) as { error: string }).error),
      /no collection/,
    );
  });
});

describe('the Community Collections: donating', () => {
  test('from Time of Legends a gold donation takes what the pack lacks from the account', async () => {
    const w = await world();
    const gold = new Map<string, number>([['account1', 2000]]);
    w.s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: (serial) => `account${serial}`,
        accountGold: (name) => gold.get(name) ?? 0,
        setAccountGold: (name, now) => (gold.set(name, now), true),
      },
    });
    w.s.world.setEra('tol', { by: 'a test', backup: null });
    await w.s.scripts.load(null);
    const c = w.collections();
    const box = w.ground('vesper donation box', 125, 120);
    const hero = w.s.person(1, 'Hero', 124, 120);
    w.s.give(hero, GOLD, 1000);
    w.s.scripts.use(hero, box);
    assert.match(w.layout(hero, WINDOW.collection), /3,000/, 'the pack and the account');
    w.press(hero, 300, WINDOW.collection);
    w.type(hero, '2500');
    assert.deepEqual([w.being(hero).gold, gold.get('account1')], [0, 500]);
    assert.equal(c.playerPoints(w.being(hero), 'vesper museum'), Math.round(2500 / 15));
    // More than both hold is refused, and nothing taken.
    w.s.scripts.use(hero, box);
    w.press(hero, 300, WINDOW.collection);
    w.type(hero, '900');
    assert.ok(w.s.clilocs(hero).includes(1073182));
    assert.equal(gold.get('account1'), 500);
  });

  test('a box opens within reach, and takes gold once from the pack, checks apart, and boards from the top of the pack', async () => {
    const w = await world();
    const c = w.collections();
    const box = w.ground('vesper donation box', 125, 120);
    const far = w.s.person(2, 'Far', 140, 140);
    w.s.scripts.use(far, box);
    assert.ok(!w.has(far, WINDOW.collection), 'out of reach, no window');
    const hero = w.s.person(1, 'Hero', 124, 120);
    w.s.give(hero, GOLD, 1500);
    w.s.scripts.use(hero, box);
    assert.ok(w.has(hero, WINDOW.collection));
    const status = w.layout(hero, WINDOW.collection);
    assert.match(status, /1072835/, 'Community Collection');
    assert.match(status, /1072836/, 'Current Tier:');
    assert.match(status, /1 per 15/, 'gold, a point for each fifteen');
    assert.match(status, /\| 10000001 \|/, 'the points still wanted for the next tier');
    assert.match(status, /1,500/, 'the gold carried');
    // Gold: 1,500 is a hundred points, taken once.
    w.press(hero, 300, WINDOW.collection);
    assert.ok(w.s.clilocs(hero).includes(1073178), 'Please enter how much...');
    w.type(hero, '1500');
    const who = w.being(hero);
    assert.equal(who.gold, 0, 'taken once, all of it from the pack');
    assert.equal(c.playerPoints(who, 'vesper museum'), 100);
    assert.equal(c.pointsOf('vesper museum', 0).points, 100);
    assert.ok(w.s.clilocs(hero).includes(1072816), 'Thank you for your donation!');
    assert.ok(w.s.clilocs(hero).includes(1072817));
    const donated = w.s.events.find((e) => e.type === 'collections.donated');
    assert.equal(donated?.data['points'], 100);
    assert.equal(donated?.data['collection'], 'vesper museum');
    // More than they carry, and less than a point.
    w.s.give(hero, GOLD, 7);
    w.s.scripts.use(hero, box);
    w.press(hero, 300, WINDOW.collection);
    w.type(hero, '100');
    assert.ok(w.s.clilocs(hero).includes(1073182), 'not enough of it');
    w.press(hero, 300, WINDOW.collection);
    w.type(hero, '7');
    assert.ok(w.s.clilocs(hero).includes(1073167), 'not worth a point');
    w.press(hero, 300, WINDOW.collection);
    w.type(hero, 'lots');
    assert.ok(w.s.clilocs(hero).includes(1073181), 'no number');
    w.press(hero, 300, WINDOW.collection);
    w.type(hero);
    assert.ok(w.s.clilocs(hero).includes(1073184), 'You cancel your donation.');
    assert.equal(who.gold, 7);
    // A check: what is left of it stays a check of the rest.
    const check = writeCheck(who.pack!, 30_000)!;
    w.s.scripts.use(hero, box);
    w.press(hero, 301, WINDOW.collection);
    w.type(hero, '15000');
    assert.equal(worthOf(check), 15_000);
    assert.equal(who.gold, 7, "no gold taken for a check's donation");
    assert.equal(c.playerPoints(who, 'vesper museum'), 1100);
    // Boards: plain ones a point each; oak, three, and not counted as plain.
    w.s.give(hero, 0x1bd7, 10);
    const oak = w.s.give(hero, 0x1bd7, 5);
    w.thing(oak).setHue(0x7da);
    w.s.scripts.use(hero, box);
    assert.match(
      w.layout(hero, WINDOW.collection),
      /button 35 \d+ 2103 2104 1 0 302/,
      'the plain boards',
    );
    w.press(hero, 302, WINDOW.collection);
    w.type(hero, '11');
    assert.ok(w.s.clilocs(hero).at(-1) === 1073182, 'the oak is not plain');
    w.press(hero, 302, WINDOW.collection);
    w.type(hero, '10');
    w.press(hero, 303, WINDOW.collection);
    w.type(hero, '5');
    assert.equal(c.playerPoints(who, 'vesper museum'), 1100 + 10 + 15);
    assert.equal(w.packed(hero).filter((one) => one.graphic === 0x1bd7).length, 0);
  });

  test("the library's sections are only for its friends; Bonnie takes hides as hides", async () => {
    const w = await world();
    const c = w.collections();
    const bonnie = w.creature('trades', 125, 120);
    const hero = w.s.person(1, 'Hero', 124, 120);
    w.talk(hero, bonnie);
    assert.ok(
      w.s.clilocs(hero).includes(1074273),
      'You must speak with Librarian Verity before you can donate to this collection.',
    );
    assert.ok(!w.has(hero, WINDOW.collection));
    w.being(hero).save('libraryFriend', true);
    const hides = w.being(hero).pack!.add('spined hides', 4)!;
    const leather = w.being(hero).pack!.add('spined leather', 2)!;
    w.talk(hero, bonnie);
    assert.ok(w.has(hero, WINDOW.collection));
    const def = COLLECTION.get('trades')!;
    const hidesAt = def.donations.findIndex((one) => one.label === 1074925);
    const leatherAt = def.donations.findIndex((one) => one.label === 1074930);
    assert.match(w.layout(hero, WINDOW.collection), /Bonnie|1073438|1072835/);
    const service = w.s.world.services.get('collections') as unknown as {
      donate(who: Being, keeper: Being | Thing, index: number, amount: number): boolean;
    };
    assert.ok(service.donate(w.being(hero), w.being(bonnie), hidesAt, 4));
    assert.equal(hides.exists, false, 'the spined hides taken as hides');
    assert.equal(leather.exists, true, 'the leather left');
    assert.equal(c.playerPoints(w.being(hero), 'trades'), 20);
    assert.ok(service.donate(w.being(hero), w.being(bonnie), leatherAt, 2));
    assert.equal(c.playerPoints(w.being(hero), 'trades'), 30);
    // Ingots in a commodity deed count as the ingots; what is left stays in the deed.
    const deed = w.being(hero).pack!.add('commodity deed')!;
    assert.ok(fill(deed, w.being(hero).pack!.add(0x1bf2, 20)!));
    const ironAt = def.donations.findIndex((one) => one.label === 1074904);
    assert.ok(service.donate(w.being(hero), w.being(bonnie), ironAt, 15));
    assert.equal(commodityOf(deed)?.amount, 5);
    assert.equal(c.playerPoints(w.being(hero), 'trades'), 45);
    assert.ok(service.donate(w.being(hero), w.being(bonnie), ironAt, 5));
    assert.equal(deed.exists, false, 'emptied, the deed goes');
    // Her tooltip: her tier, her points, what she still wants, and her section.
    const lines = c.beingTooltip(w.being(bonnie)).map((one) => one.cliloc);
    assert.deepEqual(lines, [1072819, 1072820, 1072821, 1073438]);
  });

  test('the zoo takes pets told to transfer to its box, by their kind and its kin; never a bonded pet or anything summoned', async () => {
    const w = await world();
    const c = w.collections();
    const box = w.ground('moonglow donation box', 125, 120);
    const hero = w.s.person(1, 'Hero', 124, 120);
    const who = w.being(hero);
    const tame = (kind: string): Mobile => {
      const pet = w.creature(kind, 123, 120);
      w.s.pets().adopt(w.s.scripts.being(pet), who);
      return pet;
    };
    // A nightmare is taken as a kirin is: told to transfer, the box picked, and confirmed.
    const nightmare = tame('nightmare');
    w.s.say(hero, `${nightmare.name} transfer`);
    w.s.pick(hero, box);
    assert.ok(w.has(hero, WINDOW.pet));
    assert.match(w.layout(hero, WINDOW.pet), /1073105/);
    w.press(hero, 1, WINDOW.pet);
    assert.equal(w.s.world.mobiles.has(nightmare.serial), false, 'taken');
    assert.equal(c.playerPoints(who, 'moonglow zoo'), 250);
    assert.equal(c.pointsOf('moonglow zoo', 0).points, 250);
    // A dragon as a drake.
    const dragon = tame('dragon');
    assert.ok(c.donatePet(who, w.s.scripts.being(dragon) as Creature, w.thing(box)));
    w.press(hero, 1, WINDOW.pet);
    assert.equal(c.playerPoints(who, 'moonglow zoo'), 650);
    // A kind it does not take.
    const horse = tame('horse');
    assert.ok(c.donatePet(who, w.s.scripts.being(horse) as Creature, w.thing(box)));
    w.press(hero, 1, WINDOW.pet);
    assert.ok(w.s.clilocs(hero).includes(1073113));
    assert.ok(w.s.world.mobiles.has(horse.serial), 'kept');
    // Bonded: not asked at all.
    const wolf = tame('direwolf');
    (w.s.world.services.get('pets') as unknown as { bond(pet: Being): void }).bond(
      w.s.scripts.being(wolf),
    );
    const windows = w.s.packets(hero, 0xb0).length;
    assert.ok(c.donatePet(who, w.s.scripts.being(wolf) as Creature, w.thing(box)));
    assert.equal(w.s.packets(hero, 0xb0).length, windows, 'no window asks');
    assert.ok(w.s.told(hero).some((line) => line.includes('bonded')));
    assert.equal(c.playerPoints(who, 'moonglow zoo'), 650);
    // The museum's box takes no pets: the pet stays its master's.
    const museum = w.ground('vesper donation box', 126, 121);
    assert.equal(c.donatePet(who, w.s.scripts.being(horse) as Creature, w.thing(museum)), false);
  });
});

describe('the Community Collections: rewards and titles', () => {
  test('a reward for its points, in the colour chosen; a title granted once and its points taken once', async () => {
    const w = await world();
    const c = w.collections();
    const box = w.ground('vesper donation box', 125, 120);
    const hero = w.s.person(1, 'Hero', 124, 120);
    const who = w.being(hero);
    c.addPlayerPoints(who, 'vesper museum', 150_000);
    w.s.scripts.use(hero, box);
    w.press(hero, 1, WINDOW.collection); // Rewards
    const rewards = w.layout(hero, WINDOW.collection);
    assert.match(rewards, /1072843/, 'Your Reward Points:');
    const def = COLLECTION.get('vesper museum')!;
    const robe = def.rewards.findIndex((one) => one.item === 'odrics robe');
    const ring = def.rewards.findIndex((one) => one.item === 'vesper collection ring');
    const crook = def.rewards.findIndex((one) => one.item === 'shepherds crook of humility');
    assert.match(rewards, new RegExp(` 1 0 ${200 + robe} }`), 'the robe, within their points');
    assert.doesNotMatch(rewards, new RegExp(` 1 0 ${200 + ring} }`), 'the ring, beyond them');
    assert.doesNotMatch(
      rewards,
      new RegExp(`tooltip 1075791| 1 0 ${200 + crook} }`),
      "the quest's replica, for one on it only",
    );
    // The robe: its colours, then are you sure?
    w.press(hero, 200 + robe, WINDOW.collection);
    const hues = w.layout(hero, WINDOW.collection);
    assert.match(hues, /1074255/, 'Please select a hue for your Reward:');
    assert.match(hues, /tilepichue 55 \d+ 7939 792/, 'its third colour, 0x318');
    w.press(hero, 102, WINDOW.collection);
    assert.match(w.layout(hero, WINDOW.confirm), /1074975/);
    w.press(hero, 2, WINDOW.confirm, [1]);
    const made = w.packed(hero).find((one) => one.kind === 'odrics robe');
    assert.ok(made, 'in the pack');
    assert.equal(made.hue, 0x318);
    assert.equal(made.label, 1073250, "Odric's Robe - Museum of Vesper Replica");
    assert.equal(c.playerPoints(who, 'vesper museum'), 50_000);
    assert.ok(w.s.clilocs(hero).includes(1073621), 'Your reward has been placed in your backpack.');
    const given = w.s.events.find((e) => e.type === 'collections.rewarded');
    assert.equal(given?.data['item'], 'odrics robe');
    assert.equal(given?.data['hue'], 0x318);
    // Not enough points: refused even if asked.
    w.press(hero, 200 + ring, WINDOW.collection);
    assert.equal(c.playerPoints(who, 'vesper museum'), 50_000);

    // A title: granted, its points taken once; asked again, "You already have that title!"
    c.addPlayerPoints(who, 'vesper museum', 150_000);
    const title = def.rewards.findIndex((one) => one.title === 1073235);
    w.s.scripts.use(hero, box);
    w.press(hero, 1, WINDOW.collection);
    w.press(hero, 200 + title, WINDOW.collection);
    w.press(hero, 2, WINDOW.confirm, [1]);
    assert.deepEqual(who.saved['rewardTitles'], [1073235]);
    assert.equal(c.playerPoints(who, 'vesper museum'), 100_000, 'taken once');
    assert.ok(
      w.s.clilocs(hero).includes(1073625),
      'The title "~1_TITLE~" has been bestowed upon you.',
    );
    w.press(hero, 200 + title, WINDOW.collection);
    w.press(hero, 2, WINDOW.confirm, [1]);
    assert.ok(w.s.clilocs(hero).includes(1073626), 'You already have that title!');
    assert.equal(c.playerPoints(who, 'vesper museum'), 100_000);
    // "No" on the confirmation gives nothing.
    w.press(hero, 200 + robe, WINDOW.collection);
    w.press(hero, 100, WINDOW.collection);
    w.press(hero, 2, WINDOW.confirm, [2]);
    assert.equal(c.playerPoints(who, 'vesper museum'), 100_000);

    // The title is chosen from their own menu, and shown in their tooltip.
    const tooltip = (): number[] =>
      (w.s.world.services.get('tooltips') as unknown as { being(b: Being): { cliloc: number }[] })
        .being(who)
        .map((one) => one.cliloc);
    assert.ok(!tooltip().includes(1073235), 'not shown until chosen');
    const entry = c.menu(who, who).find((one) => one.cliloc === 6229);
    assert.ok(entry, 'Change Title');
    entry.run();
    assert.match(w.layout(hero, WINDOW.title), /1073994/, 'Your title will be:');
    assert.match(w.layout(hero, WINDOW.title), /1073995/, 'none, as it is');
    w.press(hero, 1, WINDOW.title); // Next
    assert.match(w.layout(hero, WINDOW.title), /1073235/);
    w.press(hero, 2, WINDOW.title); // Accept
    assert.ok(w.s.clilocs(hero).includes(1074008), 'You change your Reward Title to "~1_TITLE~".');
    assert.equal(who.saved['rewardTitle'], 1073235);
    assert.ok(tooltip().includes(1073235), 'a line of their tooltip');
    assert.ok(
      w.s.events.some((e) => e.type === 'collections.title' && e.data['title'] === 1073235),
    );
    c.menu(who, who)[0]!.run();
    w.press(hero, 2, WINDOW.title);
    assert.ok(w.s.clilocs(hero).includes(1074009), 'You decide to leave your title as it is.');
    c.menu(who, who)[0]!.run();
    w.press(hero, 1, WINDOW.title);
    w.press(hero, 2, WINDOW.title);
    assert.ok(w.s.clilocs(hero).includes(1074010), 'You elect to hide your Reward Title.');
    assert.equal(who.saved['rewardTitle'], undefined);
    assert.ok(!tooltip().includes(1073235));
    // Without a title, no menu entry.
    const other = w.s.person(2, 'Other', 126, 120);
    assert.deepEqual(c.menu(w.being(other), w.being(other)), []);
  });

  test("the rewards are made with their properties: the museum's armour, a slayer, a section's glasses, a talisman, a statuette that speaks, the throne's deed", async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 124, 120);
    const pack = w.being(hero).pack!;
    const minax = pack.add('minaxs armor')!;
    assert.deepEqual(propertiesOf(minax), { regenMana: 2, mageArmour: 1 });
    assert.equal(minax.hue, 0x453);
    assert.deepEqual(minax.arms?.resists, {
      physical: 15,
      fire: 5,
      cold: 10,
      poison: 15,
      energy: 25,
    });
    assert.equal(minax.data['maxHits'], 150);
    const kryss = pack.add('blackthorns kryss')!;
    assert.deepEqual(propertiesOf(kryss), {
      swingSpeed: 25,
      damageIncrease: 50,
      useBestSkill: 1,
      hitLeechHits: 22,
    });
    assert.ok(
      ['repond', 'silver', 'elemental ban', 'exorcism', 'arachnid doom'].includes(
        String(kryss.data['slayer']),
      ),
    );
    const axe = pack.add('geoffreys axe')!;
    assert.deepEqual(axe.data['resists'], { fire: 10 });
    const glasses = pack.add('mace and shield glasses')!;
    assert.deepEqual(propertiesOf(glasses), { strBonus: 10, dexBonus: 5, hitLowerDefend: 30 });
    assert.equal(glasses.arms?.resists?.physical, 25);
    const plate = pack.add('royal zoo plate helm')!;
    assert.deepEqual(propertiesOf(plate), { luck: 100, defendChance: 10, mageArmour: 1 });
    assert.equal(plate.hue, 0x109);
    const hat = pack.add('jester hat of chuckles')!;
    assert.deepEqual(propertiesOf(hat), { luck: 150 });
    // Worn, it resists what the hat of chuckles does, whatever a plain jester's hat does.
    assert.ok(w.being(hero).putOn(hat, 6));
    assert.equal(w.being(hero).resists.energy, 12);
    assert.equal(w.being(hero).resists.cold, 12);
    const book = pack.add('clainins spellbook')!;
    assert.deepEqual(propertiesOf(book), {
      spellChanneling: 1,
      regenMana: 3,
      luck: 80,
      lowerReagentCost: 15,
    });
    const talisman = pack.add('grammar of orchish talisman')!;
    assert.deepEqual(talisman.data['skillBonuses'], { 'Resisting Spells': 5, Anatomy: 7 });
    assert.equal(talisman.label, 1073358);
    const statuette = pack.add('vesper golem statuette')!;
    assert.equal(statuette.data['blessed'], true);
    assert.equal(statuette.data['figure'], 'vesper golem statuette');
    assert.ok(statuetteOf(statuette)?.says?.includes(1073266), "it speaks the museum's lines");
    assert.ok(!statuetteOf(statuette)?.says?.includes(1073282));
    const quotes = pack.add('sherry the mouse quotes')!;
    assert.equal(quotes.weight, 5);
    const deed = pack.add('lord british throne deed')!;
    assert.equal(deed.label, 1073243);
    assert.equal(deed.data['blessed'], true);
    const crook = pack.add('shepherds crook of humility')!;
    assert.equal(crook.label, 1075856);
    const lantern = pack.add('library friend lantern')!;
    w.s.scripts.use(hero, w.s.world.items.get(lantern.serial)!);
    assert.equal(lantern.graphic, 0x0a22, 'lit');
  });
});

describe('the Community Collections: the daily loss, and a restart', () => {
  test('a day of points lost once a day, by whole days from when it was last lost; the tier falls back', async () => {
    const w = await world();
    const c = w.collections();
    c.setPoints('moonglow zoo', 0, 1_050_000);
    assert.equal(c.pointsOf('moonglow zoo', 0).tier, 1);
    const crane = (): number =>
      w.s.scripts.engine.creatures().filter((one) => !one.gone && one.kind === 'crane').length;
    assert.equal(crane(), 1);
    const now = Date.now();
    c.decayDue(now + 60_000);
    assert.equal(c.pointsOf('moonglow zoo', 0).points, 1_050_000, 'not yet a day');
    c.decayDue(now + 86_400_000 + 60_000);
    assert.deepEqual(c.pointsOf('moonglow zoo', 0), { points: 950_000, tier: 0 });
    assert.equal(crane(), 0, 'its pen empty again');
    c.decayDue(now + 86_400_000 + 120_000);
    assert.equal(
      c.pointsOf('moonglow zoo', 0).points,
      950_000,
      'once a day, not each time it is asked',
    );
    // Three days on: two more days' points.
    c.decayDue(now + 3 * 86_400_000 + 120_000);
    assert.equal(c.pointsOf('moonglow zoo', 0).points, 750_000);
    // Never below nothing.
    c.decayDue(now + 30 * 86_400_000);
    assert.equal(c.pointsOf('moonglow zoo', 0).points, 0);
  });

  test("the collections, a player's points and titles, and what stands at each tier outlast a restart", async () => {
    const w = await world();
    const c = w.collections();
    c.setPoints('moonglow zoo', 0, 2_100_000);
    c.setPoints('vesper museum', 0, 20_000_001);
    const hero = w.s.person(1, 'Hero', 124, 120);
    c.addPlayerPoints(w.being(hero), 'moonglow zoo', 12_345);
    w.being(hero).save('rewardTitles', [1073201]);
    const beasts = (): string[] =>
      w.s.scripts.engine
        .creatures()
        .filter((one) => !one.gone && one.data['collectionDisplay'] === 'moonglow zoo')
        .map((one) => one.kind)
        .sort();
    const before = beasts();
    assert.equal(before.length, 6, "the crane and the wolves' pen");
    const museumThings = (): number =>
      [...w.s.world.items.all()].filter(
        (item) => w.thing(item).data['collectionDisplay'] === 'vesper museum',
      ).length;
    assert.equal(museumThings(), 3 + 9);
    // What the world keeps, written to the database and read back.
    const dir = await mkdtemp(join(tmpdir(), 'uojs-collections-'));
    try {
      const path = join(dir, 'world.db');
      let store = SqliteStore.open(path);
      store.flush(w.s.world);
      store.close();
      const again = new World(TEST_MAPS);
      store = SqliteStore.open(path);
      store.load(again);
      store.close();
      const states = again.scriptData.get('collections')?.get('states') as Record<
        string,
        { points: number; tier: number }
      >;
      assert.equal(states['moonglow zoo@0']?.points, 2_100_000);
      assert.equal(states['vesper museum@0']?.tier, 2);
      assert.deepEqual(
        (again.characters.get(1)?.props?.['collectionPoints'] as Record<string, number>)[
          'moonglow zoo'
        ],
        12_345,
      );
      assert.deepEqual(again.characters.get(1)?.props?.['rewardTitles'], [1073201]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    // Creatures are not saved: after a restart the zoo's beasts are raised again, the museum's things stand still.
    for (const one of w.s.scripts.engine.creatures())
      if (one.data['collectionDisplay'] !== undefined) w.s.scripts.engine.remove(one);
    assert.deepEqual(beasts(), []);
    await w.s.scripts.load(null);
    w.s.clock.advance(100);
    assert.deepEqual(beasts(), before);
    assert.equal(museumThings(), 12, 'nothing raised twice');
    assert.equal(c.playerPoints(w.being(hero), 'moonglow zoo'), 12_345);
  });
});

describe('the Community Collections: for staff', () => {
  test("the panel's reads and actions: a collection's points, a player's points and titles, Sam placed", async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 124, 120);
    assert.match(
      await w.act('/api/world/collections', {
        collection: 'moonglow zoo',
        map: 1,
        points: 2_500_000,
      }),
      /tier 2 of 10/,
    );
    const status = (await w.api.reads['/api/world']!('boss', new URLSearchParams())) as {
      collections: {
        collections: { key: string; map: number; tier: number; toNextTier: number }[];
      };
    };
    const zoo = status.collections.collections.find(
      (one) => one.key === 'moonglow zoo' && one.map === 1,
    );
    assert.equal(zoo?.tier, 2);
    assert.equal(zoo?.toNextTier, 1_000_001);
    assert.match(
      await w.act('/api/characters/collection-points', {
        serial: hero.serial,
        collection: 'trades',
        points: 5000,
      }),
      /5,000 points/,
    );
    assert.match(
      await w.act('/api/characters/collection-title', { serial: hero.serial, title: 1073341 }),
      /given the title/,
    );
    assert.match(
      await w.act('/api/characters/collection-title', {
        serial: hero.serial,
        title: 1073341,
        show: true,
      }),
      /shows the title/,
    );
    const sheet = w.api.reads['/api/character']!('boss', new URLSearchParams({ serial: '1' })) as {
      collections: {
        points: { key: string; points: number }[];
        titles: { title: number; collection: string }[];
        shown: number;
      };
    };
    assert.equal(sheet.collections.points.find((one) => one.key === 'trades')?.points, 5000);
    assert.deepEqual(sheet.collections.titles, [{ title: 1073341, collection: 'britain library' }]);
    assert.equal(sheet.collections.shown, 1073341);
    assert.match(
      await w.act('/api/characters/collection-title', {
        serial: hero.serial,
        title: 1073341,
        remove: true,
      }),
      /no longer/,
    );
    assert.equal(w.being(hero).saved['rewardTitle'], undefined);
    await assert.rejects(
      Promise.resolve().then(() =>
        w.act('/api/characters/collection-title', { serial: hero.serial, title: 1 }),
      ),
      /Say the title/,
    );
    // Sam, on each facet, once.
    assert.match(await w.act('/api/world/collections/place', {}), /Placed 2/);
    assert.match(await w.act('/api/world/collections/place', {}), /already/);
    assert.equal(
      w.s.scripts.engine.spawners().filter((one) => one.kind === 'britanniawaters').length,
      2,
    );
    assert.match(await w.act('/api/world/collections/place', { remove: true }), /2/);
  });
});

describe('the Community Collections: in the world', () => {
  test("the boxes are placed with the world's decoration, on each facet, and say their tier; the representatives stand", async () => {
    const w = await world();
    const { s } = w;
    s.world.content = {
      ...s.world.content,
      decoration: {
        lists: [
          {
            file: "Mondain's Legacy/Trammel/Vesper.cfg",
            maps: [1],
            since: 'ml',
            type: 'VesperDonationBox',
            graphic: 0xe7d,
            spots: [[2925, 975, -16]],
          },
          {
            file: "Mondain's Legacy/Felucca/Moonglow.cfg",
            maps: [0],
            since: 'ml',
            type: 'MoonglowDonationBox',
            graphic: 0x9aa,
            spots: [[4538, 1375, 31]],
          },
        ],
        books: {},
        classes: {
          VesperDonationBox: { chain: ['VesperDonationBox', 'BaseCollectionItem', 'Item'] },
          MoonglowDonationBox: { chain: ['MoonglowDonationBox', 'BaseCollectionItem', 'Item'] },
        },
      },
    };
    await s.scripts.load(null);
    const deco = s.world.services.get('decoration') as unknown as {
      generate(): { placed: number; leftOut: { type: string }[] };
    };
    const done = deco.generate();
    assert.equal(done.placed, 2);
    assert.ok(!done.leftOut.some((one) => one.type.endsWith('DonationBox')), 'none left out');
    const vesper = s.world.items
      .at(1, 2925, 975)
      .map(w.thing)
      .find((one) => one.kind === 'vesper donation box');
    assert.ok(vesper, 'in the museum on Trammel');
    assert.equal(vesper.hue, 0x48d);
    assert.equal(vesper.label, 1073407, 'Please Contribute to the public Museum of Vesper.');
    assert.ok(vesper.fixed);
    assert.equal(deco.generate().placed, 0, 'not twice');
    w.collections().setPoints('vesper museum', 1, 12_000_000);
    assert.deepEqual(w.collections().tooltip(vesper), [
      { cliloc: 1072819, args: '1' },
      { cliloc: 1072820, args: '12000000' },
      { cliloc: 1072821, args: '8000001' },
    ]);
    const moonglow = s.world.items
      .at(0, 4538, 1375)
      .map(w.thing)
      .find((one) => one.kind === 'moonglow donation box');
    assert.ok(moonglow);
    assert.deepEqual(w.collections().tooltip(moonglow)[0], { cliloc: 1072819, args: '0' });
    // Every section's representative is a person that stands, of its kind.
    for (const def of [...COLLECTION.values()].filter((one) => one.rep)) {
      const rep = w.creature(def.rep!, 150, 150);
      assert.ok(w.being(rep).invulnerable, `${def.rep} cannot be harmed`);
      assert.equal(w.being(rep).kind, def.rep);
    }
    const status = w.collections().status();
    assert.ok(
      status.collections.some(
        (one) => one.key === 'vesper museum' && one.map === 1 && one.standing,
      ),
      'the box is seen standing',
    );
    assert.ok(status.collections.some((one) => one.key === 'trades' && one.standing));
  });
});
