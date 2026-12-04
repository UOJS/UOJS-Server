import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ANIMAL_FORMS, animalFormWindow } from '../scripts/game/magic/_animal-forms.ts';
import {
  HERITAGE_ADDONS,
  HERITAGE_CHOICES,
  TRACK,
  TRACKS,
} from '../scripts/game/features/heritage-items/_data.ts';
import { QUIVERS } from '../scripts/game/items/_quivers.ts';
import type { HeritageItems } from '../scripts/game/features/heritage-items/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { DOOR_CLOSED, FLOOR, SIGN, TEST_HOUSE, WALL, testTerrain } from './support/terrain.ts';

/**
 * The heritage items (Mondain's Legacy's years): the Heritage Token and its
 * window, the 10th and 15th anniversaries' tokens, the arms and treasures
 * with their properties and ways, the Talismans of the Fey's forms, and the
 * house decorations placed, doing what they do, and redeeded.
 */

const DAY = 86_400_000;
const NINJITSU = SKILL_NAMES.indexOf('Ninjitsu');
const HEALING = SKILL_NAMES.indexOf('Healing');
const ANATOMY = SKILL_NAMES.indexOf('Anatomy');
const STEALING = SKILL_NAMES.indexOf('Stealing');
const GOLEM = (await bestiary()).filter((kind) => kind.key === 'golem');

/** A house of floor nine tiles each way, walled round, its door on the south. */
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

async function world(era: EraKey = 'ml', withHouse = false) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = wideHouse();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of GOLEM) s.scripts.builtin(kind);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now() - 5000 * DAY,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 48, 50, {
    [NINJITSU]: 100,
    [HEALING]: 50,
    [ANATOMY]: 50,
    [STEALING]: 50,
  });
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const heritage = (): HeritageItems =>
    s.world.services.get('heritage-items') as unknown as HeritageItems;
  let centre = { x: 48, y: 50 };
  if (withHouse) {
    const deed = being(pat).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 48, y: 40 });
    const house = [...s.world.houses.values()][0];
    assert.ok(house, `the house stands: ${s.clilocs(pat).join(',')}`);
    centre = { x: house.x, y: house.y };
  }
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  const stand = (mobile: Mobile, x: number, y: number): void =>
    s.world.relocate(mobile, { x, y, z: floor(x, y) });
  stand(pat, centre.x, centre.y);
  /** Places a decoration's deed, facing its first way unless said, a tile east of the middle of the house. */
  const place = (deed: string, facing = 0, dx = 2, dy = 0): Thing[] => {
    const made = being(pat).give(deed, 1)!;
    const at = { x: centre.x + dx, y: centre.y + dy, z: floor(centre.x + dx, centre.y + dy) };
    const pieces = heritage().placeAt(made, being(pat), facing, at);
    assert.ok(pieces, `${deed} placed: ${s.clilocs(pat).slice(-3).join(',')}`);
    return pieces;
  };
  const advance = (seconds: number): void => {
    for (let left = seconds; left > 0; left -= 5) s.clock.advance(Math.min(5, left) * 1000);
  };
  return { s, pat, being, heritage, centre, place, stand, advance };
}

describe('the collection', () => {
  test("sixty-seven choices, every kind of them made from Mondain's Legacy on, none before", async () => {
    assert.equal(HERITAGE_CHOICES.length, 67);
    const { s, pat, being } = await world('ml');
    const kinds = new Set(s.scripts.engine.itemKindNames());
    for (const choice of HERITAGE_CHOICES)
      for (const kind of choice.kinds) assert.ok(kinds.has(kind), `${kind} is a kind`);
    for (const addon of HERITAGE_ADDONS) {
      assert.ok(kinds.has(addon.deed), addon.deed);
      for (const facing of addon.facings) assert.ok(facing.parts.length > 0, addon.deed);
    }
    assert.ok(being(pat).give('heritage token', 1));
    const before = await world('se');
    assert.equal(before.being(before.pat).give('heritage token', 1), undefined);
  });

  test("the token's window, its confirmation, and the choice made: the token goes", async () => {
    const { s, pat, being, heritage } = await world('ml');
    const token = being(pat).give('heritage token', 1)!;
    assert.equal(token.data['cliloc'], 1076596);
    assert.equal(token.data['blessed'], true);
    s.scripts.use(pat, s.world.items.get(token.serial)!);
    const layout = (): string =>
      s.packets(pat, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
    assert.match(layout(), /1075576/); // Choose your item from the following pages
    assert.match(layout(), /1062913/); // the Rose of Trinsic
    // Pressing the rose's button (its place in the list, after Cancel), then OKAY.
    const press = (button: number): void => {
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      s.answer(pat, serial, open.typeId, button);
    };
    const buttons = (): number[] =>
      [...layout().matchAll(/\{ button (?:\S+ ){4}1 0 (\d+) \}/g)].map((m) => Number(m[1]));
    press(buttons()[2]!);
    assert.match(layout(), /1070972/); // Click "OKAY" to redeem...
    press(buttons()[0]!);
    const rose = s.scripts
      .being(pat)
      .pack!.contents()
      .find((one) => one.kind === 'rose of trinsic');
    assert.ok(rose, 'the rose is in the pack');
    assert.equal(token.exists, false);
    assert.ok(s.events.some((e) => e.type === 'heritage-items.redeemed' && e.data['choice'] === 1));
    // A choice of three gives all three.
    const second = being(pat).give('heritage token', 1)!;
    const made = heritage().redeem(second, being(pat), 18)!;
    assert.deepEqual(
      made.map((one) => one.kind),
      ['bone throne deed', 'bone couch deed', 'bone table deed'],
    );
  });

  test('the 10th anniversary gives two tokens and a fireworks wand; the 15th a token', async () => {
    const { s, pat, being } = await world('ml');
    const gifts = s.world.services.get('anniversary-gifts') as unknown as {
      give(who: Being, year: number): boolean;
    };
    assert.equal(gifts.give(being(pat), 10), true);
    const box = being(pat)
      .pack!.contents()
      .find((one) => one.name === 'Happy 10th Anniversary!');
    assert.ok(box, 'the box');
    const inside = box.contents().map((one) => one.kind);
    assert.deepEqual(inside.sort(), ['fireworks wand', 'heritage token', 'heritage token']);
    assert.ok(s.clilocs(pat).includes(1073621));
    const later = await world('hs');
    const g = later.s.world.services.get('anniversary-gifts') as unknown as {
      give(who: Being, year: number): boolean;
    };
    assert.equal(g.give(later.being(later.pat), 15), true);
    const bag = later
      .being(later.pat)
      .pack!.contents()
      .find((one) => one.data['cliloc'] === 1153146);
    assert.ok(bag?.contents().some((one) => one.kind === 'heritage token'));
  });
});

describe('the arms, armour and treasures', () => {
  test('their properties, colours, names and blessing', async () => {
    const { pat, being } = await world('ml');
    const make = (kind: string): Thing => being(pat).give(kind, 1)!;
    const legs = make('leggings of embers');
    assert.equal(legs.data['cliloc'], 1062911);
    assert.equal(legs.hue, 0x2c);
    assert.equal(legs.data['blessed'], true);
    assert.deepEqual(legs.data['properties'], {
      selfRepair: 10,
      lowerRequirements: 100,
      mageArmour: 1,
    });
    assert.equal(legs.data['maxHits'], 255);
    const sword = make('holy sword');
    assert.equal(sword.data['slayer'], 'silver');
    assert.equal((sword.data['properties'] as Record<string, number>)['useBestSkill'], 1);
    const bow = make('shamino crossbow');
    assert.equal((bow.data['properties'] as Record<string, number>)['hitChance'], 15);
    assert.equal(bow.hue, 0x504);
    const shield = make('dupres shield');
    assert.deepEqual(shield.data['skillBonuses'], { Parrying: 5 });
    const book = make('ossian grimoire');
    assert.equal((book.data['properties'] as Record<string, number>)['increasedKarmaLoss'], 5);
    assert.deepEqual(book.data['skillBonuses'], { Necromancy: 10 });
    const helm = make('samurai helm');
    assert.equal((helm.data['properties'] as Record<string, number>)['defendChance'], 15);
  });

  test('Increased Karma Loss: a karma loss other than a spell is not the greater for it', async () => {
    const { s, pat, being } = await world('ml');
    const fame = s.world.services.get('fame') as unknown as {
      awardKarma(who: Being, offset: number, tell?: boolean): void;
    };
    const book = being(pat).give('ossian grimoire', 1)!;
    assert.ok(being(pat).putOn(book, 1));
    being(pat).save('karma', 0);
    fame.awardKarma(being(pat), -100, false);
    // Publish 36: only the karma lost for casting Necromancy (leftout-combat-magic.test.ts).
    assert.equal(being(pat).saved['karma'], -100);
  });

  test('the Quiver of Infinity spares one shot in five', async () => {
    assert.equal(QUIVERS.get('quiver of infinity')?.lowerAmmoCost, 20);
    const { s, pat, being } = await world('ml');
    const quiver = being(pat).give('quiver of infinity', 1)!;
    assert.ok(being(pat).putOn(quiver, 20), 'worn on the cloak');
    const record = s.world.items.create(
      0x0f3f,
      { kind: 'container', parent: quiver.serial, x: 1, y: 1 },
      10,
    );
    const arrows = s.scripts.thing(record);
    const quivers = s.world.services.get('quivers') as unknown as {
      takeAmmo(archer: Being, ammo: number): boolean;
    };
    withLuck(0.1, () => assert.equal(quivers.takeAmmo(being(pat), 0x0f3f), true));
    assert.equal(arrows.amount, 10, 'spared');
    withLuck(0.5, () => assert.equal(quivers.takeAmmo(being(pat), 0x0f3f), true));
    assert.equal(arrows.amount, 9);
  });

  test('the Rose of Trinsic grows petals; a petal eaten gives five strength for five minutes', async () => {
    const { s, pat, being, heritage, advance } = await world('ml');
    const rose = being(pat).give('rose of trinsic', 1)!;
    assert.equal(rose.data['petals'], 0);
    advance(65);
    assert.equal(rose.data['petals'], 1);
    advance(4 * 3600);
    assert.equal(rose.data['petals'], 2);
    heritage().pickPetals(rose, being(pat));
    assert.equal(rose.data['petals'], 0);
    const petals = being(pat)
      .pack!.contents()
      .filter((one) => one.kind === 'rose of trinsic petal');
    assert.equal(
      petals.reduce((sum, one) => sum + one.amount, 0),
      2,
    );
    const str = being(pat).str;
    heritage().eatPetal(petals[0]!, being(pat));
    assert.equal(being(pat).str, str + 5);
    heritage().eatPetal(petals.at(-1)!, being(pat));
    assert.ok(s.clilocs(pat).includes(1062927));
    advance(5 * 60 + 5);
    assert.equal(being(pat).str, str);
    assert.equal(being(pat).saved['rosePetalUntil'], undefined);
  });

  test("a petal's strength lasts its five minutes through leaving the game and coming back", async () => {
    const { s, pat, being, heritage, advance } = await world('ml');
    const petal = being(pat).give('rose of trinsic petal', 1)!;
    const str = being(pat).str;
    heritage().eatPetal(petal, being(pat));
    assert.equal(being(pat).str, str + 5);
    advance(60);
    // Gone from the game, what scripts lay on a player is gone with them; back, it is laid again.
    delete being(pat).data['laid rose of trinsic petal'];
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    assert.deepEqual(being(pat).data['laid rose of trinsic petal'], { strBonus: 5 });
    const more = being(pat).give('rose of trinsic petal', 1)!;
    heritage().eatPetal(more, being(pat));
    assert.ok(s.clilocs(pat).includes(1062927), 'and another gives nothing meanwhile');
    assert.equal(more.exists, true);
    advance(4 * 60 + 5);
    assert.equal(being(pat).data['laid rose of trinsic petal'], undefined);
    assert.equal(being(pat).str, str);
    // Back after its time: nothing is laid.
    being(pat).save('rosePetalUntil', 1);
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    assert.equal(being(pat).data['laid rose of trinsic petal'], undefined);
    assert.equal(being(pat).saved['rosePetalUntil'], undefined);
  });

  test("Dawn's Music Box: four common songs, played; a gear adds one; golems leave gears", async () => {
    const { s, pat, being, heritage } = await world('ml');
    const box = being(pat).give('dawns music box', 1)!;
    const tracks = box.data['tracks'] as number[];
    assert.equal(new Set(tracks).size, 4);
    assert.ok(tracks.every((one) => TRACK.get(one)?.[2] === 'common'));
    assert.deepEqual(heritage().musicBoxTooltip(box), [{ cliloc: 1075234, args: '4' }]);
    heritage().play(box, being(pat), tracks[0]);
    const played = s.packets(pat, 0x6d).at(-1)!;
    assert.equal(played.readUInt16BE(1), tracks[0]);
    const gear = being(pat).give('dawns music gear', 1)!;
    gear.set('track', TRACKS.find((one) => one[2] === 'rare')![0]);
    assert.equal(heritage().addSong(gear, box, being(pat)), true);
    assert.equal((box.data['tracks'] as number[]).length, 5);
    assert.equal(gear.exists, false);
    assert.deepEqual(heritage().musicBoxTooltip(box).at(-1), { cliloc: 1075236, args: '1' });
    if (GOLEM.length > 0) {
      const golem = withLuck(0.99, () =>
        s.scripts.engine.makeCreature('golem', { map: 0, x: 60, y: 60, z: 0 }, 0),
      )!;
      withLuck(0.01, () => golem.slay());
      const body = [...s.world.items.at(0, 60, 60)].find((item) => item.itemId === 0x2006);
      const inside = body ? s.scripts.thing(body).contents() : [];
      assert.ok(
        inside.some((one) => one.kind === 'dawns music gear'),
        'a gear in its body',
      );
    }
  });

  test('the fireworks wand spends a charge a firework', async () => {
    const { s, pat, being, heritage } = await world('ml');
    const wand = being(pat).give('fireworks wand', 1)!;
    assert.equal(wand.data['charges'], 100);
    heritage().launch(wand, being(pat));
    assert.equal(wand.data['charges'], 99);
    assert.ok(s.clilocs(pat).includes(502615));
    wand.set('charges', 0);
    heritage().launch(wand, being(pat));
    assert.ok(s.clilocs(pat).includes(502412));
  });

  test('an enhanced bandage heals as ten points more Healing', async () => {
    const heal = async (kind: string): Promise<number> => {
      const { s, pat, being } = await world('ml');
      const p = being(pat);
      p.setHits(10);
      const bandage = p.give(kind, 1)!;
      s.scripts.use(pat, s.world.items.get(bandage.serial)!);
      s.pick(pat, pat);
      withLuck(0, () => s.clock.advance(20_000));
      return p.hits - 10;
    };
    const plain = await heal('bandage');
    const enhanced = await heal('enhanced bandage');
    assert.ok(plain > 0, `a plain bandage heals: ${plain}`);
    assert.equal(enhanced - plain, 2);
  });
});

describe('the Talismans of the Fey', () => {
  test("the four forms are in Animal Form's window only with their talisman worn, and end as it comes off", async () => {
    const ferret = ANIMAL_FORMS.findIndex((form) => form.key === 'ferret');
    assert.ok(ferret > ANIMAL_FORMS.findIndex((form) => form.key === 'white tiger'));
    const has = (window: ReturnType<typeof animalFormWindow>, index: number): boolean =>
      window.parts.some((part) => 'button' in part && part.button === String(index));
    assert.equal(has(animalFormWindow(100), ferret), false);
    assert.equal(
      has(
        animalFormWindow(100, (form) => form.talisman === undefined || form.key === 'ferret'),
        ferret,
      ),
      true,
    );
    const { s, pat, being } = await world('ml');
    const talisman = being(pat).give('ferret form talisman', 1)!;
    assert.equal(talisman.data['blessed'], true);
    assert.ok(being(pat).putOn(talisman, 0x18));
    const moves = s.world.services.get('moves') as unknown as {
      takeForm(who: Being, key: string): boolean;
    };
    const stealing = being(pat).skill('Stealing');
    assert.equal(moves.takeForm(being(pat), 'ferret'), true);
    assert.equal(being(pat).body, 0x117);
    assert.equal(being(pat).skill('Stealing'), stealing + 10);
    // Taken off, the form ends within a second.
    talisman.place({ map: 0, x: pat.x + 1, y: pat.y, z: pat.z });
    s.clock.advance(1100);
    assert.equal(being(pat).body, 400);
    assert.equal(being(pat).skill('Stealing'), stealing);
  });
});

describe('the house decorations', () => {
  test('placed in a house, they are named and redeeded to their deed', async () => {
    const { s, pat, being, place } = await world('ml', true);
    const [throne] = place('bone throne deed');
    assert.equal(throne!.graphic, 0x2a58);
    assert.equal(throne!.data['cliloc'], 1074476);
    // Facing east, its other look.
    const [east] = place('bone throne deed', 1, -2, 0);
    assert.equal(east!.graphic, 0x2a59);
    const rug = place('blue fancy rug deed', 0, 0, 4);
    assert.equal(rug.length, 9);
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
    };
    assert.equal(addons.chop(being(pat), rug[3]!), true);
    assert.ok(rug.every((one) => !one.exists));
    assert.ok(
      being(pat)
        .pack!.contents()
        .some((one) => one.kind === 'blue fancy rug deed'),
    );
  });

  test('the creepy portrait watches who comes near; the haunted mirror shows its face', async () => {
    const { s, pat, place, stand, centre } = await world('ml', true);
    stand(pat, centre.x - 5, centre.y);
    const [portrait] = place('creepy portrait deed');
    const [mirror] = place('haunted mirror deed', 0, 2, 2);
    s.clock.advance(1000);
    assert.equal(portrait!.graphic, 0x2a69);
    stand(pat, centre.x + 1, centre.y + 1);
    s.clock.advance(2000);
    assert.equal(portrait!.graphic, 0x2a6c);
    assert.equal(mirror!.graphic, 0x2a7c);
    stand(pat, centre.x - 5, centre.y);
    s.clock.advance(2000);
    assert.equal(portrait!.graphic, 0x2a69);
    assert.equal(mirror!.graphic, 0x2a7b);
  });

  test('the guillotine takes one in one time in two', async () => {
    const { s, pat, being, heritage, place, stand, centre } = await world('ml', true);
    const [guillotine] = place('guillotine deed');
    stand(pat, centre.x + 1, centre.y);
    withLuck(0.9, () => heritage().usePiece(guillotine!, being(pat)));
    assert.ok(s.clilocs(pat).includes(501777));
    const hits = being(pat).hits;
    withLuck(0, () => {
      heritage().usePiece(guillotine!, being(pat));
      s.clock.advance(600);
    });
    assert.equal(being(pat).hits, hits - 7);
    assert.equal(pat.x, guillotine!.spot!.x);
  });

  test('an apple tree bears fruit five minutes after it is placed', async () => {
    const { s, pat, being, heritage, place, stand, centre, advance } = await world('ml', true);
    const [tree] = place('apple tree deed');
    stand(pat, centre.x + 1, centre.y);
    heritage().usePiece(tree!, being(pat));
    assert.ok(s.clilocs(pat).includes(501017));
    advance(5 * 60 + 5);
    const fruits = Number(tree!.data['fruits']);
    assert.ok(fruits >= 1 && fruits <= 4);
    heritage().usePiece(tree!, being(pat));
    assert.ok(s.clilocs(pat).includes(501016));
    assert.ok(
      being(pat)
        .pack!.contents()
        .some((one) => one.graphic === 0x09d0),
    );
  });

  test('the Fountain of Life enhances bandages; the altar empties three minutes after', async () => {
    const { s, pat, place, stand, centre, advance } = await world('ml', true);
    const [fountain] = place('fountain of life deed');
    assert.equal(fountain!.data['charges'], 10);
    stand(pat, centre.x + 1, centre.y);
    /** Something lifted from the pack and dropped into a container, as a player's hand does it. */
    const dropInto = (graphic: number, amount: number, into: Thing): void => {
      const made = s.give(pat, graphic, amount);
      lift(s.world, pat, made.serial, amount);
      drop(s.world, pat, made.serial, 0, 0, 0, into.serial);
      s.clock.advance(100);
    };
    dropInto(0x0e21, 15, fountain!);
    const enhanced = fountain!.contents().find((one) => one.kind === 'enhanced bandage');
    assert.equal(enhanced?.amount, 10);
    assert.equal(fountain!.data['charges'], 0);
    const [altar] = place('sacrificial altar deed', 0, -2, -2);
    stand(pat, centre.x - 1, centre.y - 1);
    dropInto(0x0eed, 5, altar!);
    assert.equal(altar!.contents().length, 1);
    assert.ok(s.clilocs(pat).includes(1010442));
    advance(3 * 60 + 5);
    assert.equal(altar!.contents().length, 0);
  });

  test('the castle ladder rests its top above the floor', async () => {
    const { place } = await world('ml', true);
    const ladder = place('house ladder deed', 0, 0, -3);
    assert.equal(ladder.length, 3);
    assert.equal(ladder[1]!.data['cliloc'], 1076791);
  });
});
