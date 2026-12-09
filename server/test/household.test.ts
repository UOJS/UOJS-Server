import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerHue } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';

const TUB = 0x0fab,
  DYES = 0x0fa9,
  ROBE = 0x1f03,
  BAG = 0x0e76,
  CLOTH = 0x1766,
  PLATE = 0x1415;
const CHESS = 0x0fa6,
  BACKGAMMON = 0x0e1c,
  WHITE_PAWN = 0x3589;
const CLOCK = 0x104b,
  SPYGLASS = 0x14f5,
  BOLA = 0x26ac,
  ANKH = 0x0003;

async function home(era?: 'aos') {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // A robe is worn over the body, cloth piles up, and a bag holds things, as the client's own files have them.
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === ROBE
      ? { layer: 22, container: false, stackable: false }
      : graphic === CLOTH || graphic === BOLA
        ? { layer: 0, container: false, stackable: true }
        : [BAG, CHESS, BACKGAMMON].includes(graphic)
          ? { layer: 0, container: true, stackable: false }
          : traits(graphic);
  const packOf = (mobile: Mobile): ItemRecord => s.world.items.equippedOn(mobile.serial, 21)!;
  const thing = (item: ItemRecord) => s.scripts.thing(item);
  return { s, packOf, thing };
}

describe('dyes and dye tubs', () => {
  test('dyes colour a tub by the hue picker; the tub dyes clothing and bags, not what is worn, nor armour', async () => {
    const { s, thing } = await home();
    const pat = s.person(1, 'Pat', 30, 30);
    const tub = s.give(pat, TUB);
    s.scripts.use(pat, s.give(pat, DYES));
    assert.equal(s.clilocs(pat).at(-1), 500856, 'Select the dye tub to use the dyes on.');
    s.pick(pat, tub);
    const picker = s.packets(pat, 0x95).at(-1)!;
    assert.equal(picker.readUInt16BE(7), TUB, 'the picker shows the tub');
    answerHue(pat, pat.hueRequest!.id, 500);
    assert.equal(tub.hue, 500);
    // The client's hue is kept within the dyes' range.
    s.scripts.use(
      pat,
      s.world.items.create(DYES, {
        kind: 'container',
        parent: s.world.items.equippedOn(pat.serial, 21)!.serial,
        x: 1,
        y: 1,
      }),
    );
    s.pick(pat, tub);
    answerHue(pat, pat.hueRequest!.id, 0x4abc);
    assert.equal(tub.hue, 1001);
    thing(tub).setHue(0x0021);

    const robe = s.give(pat, ROBE);
    s.scripts.use(pat, tub);
    assert.equal(s.clilocs(pat).at(-1), 500859, 'Select the clothing to dye.');
    s.pick(pat, robe);
    assert.equal(robe.hue, 0x0021);
    const bag = s.give(pat, BAG);
    s.scripts.use(pat, tub);
    s.pick(pat, bag);
    assert.equal(bag.hue, 0x0021);
    // Worn, it will not take the dye.
    const worn = s.world.items.create(ROBE, { kind: 'equipped', parent: pat.serial, layer: 22 });
    s.scripts.use(pat, tub);
    s.pick(pat, worn);
    assert.equal(s.clilocs(pat).at(-1), 500861, "Can't Dye clothing that is being worn.");
    s.scripts.use(pat, tub);
    s.pick(pat, s.give(pat, PLATE));
    assert.equal(s.clilocs(pat).at(-1), 1042083, 'You can not dye that.');
  });

  test('a black dye tub may not be dyed; the special tubs have colours of their own', async () => {
    const { s, packOf } = await home('aos');
    const pat = s.person(1, 'Pat', 30, 30);
    const black = s.scripts.createItem('black dye tub', {
      kind: 'container',
      parent: packOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    assert.equal(black.hue, 1);
    s.scripts.use(pat, s.give(pat, DYES));
    s.pick(pat, black);
    assert.equal(s.clilocs(pat).at(-1), 1010092, 'You can not use this on a black dye tub.');
    const special = s.scripts.createItem('special dye tub', {
      kind: 'container',
      parent: packOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.use(pat, s.give(pat, DYES));
    s.pick(pat, special);
    // Its own colours, in a window: the first is Violet 1230.
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    s.answer(pat, serial, open.typeId, 1);
    assert.equal(special.hue, 1230);
  });
});

describe('game boards', () => {
  test('a chessboard is set out with its pieces, which stay on it; its owner sets it out afresh from its menu', async () => {
    const { s, packOf } = await home();
    const pat = s.person(1, 'Pat', 30, 30);
    const board = s.scripts.createItem('chessboard', {
      kind: 'container',
      parent: packOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    const pieces = (): readonly ItemRecord[] => s.world.items.childrenOf(board.serial);
    assert.equal(pieces().length, 32);
    assert.equal(pieces().filter((piece) => piece.itemId === WHITE_PAWN).length, 8);
    s.scripts.use(pat, board);
    assert.equal(
      s.packets(pat, 0x24).at(-1)!.readUInt16BE(5),
      0x91a,
      'the board is its own window',
    );
    // A piece moves about on its board...
    const pawn = pieces().find((piece) => piece.itemId === WHITE_PAWN)!;
    assert.equal(lift(s.world, pat, pawn.serial, 1), undefined);
    drop(s.world, pat, pawn.serial, 150, 60, 0, board.serial);
    assert.deepEqual(
      [pawn.place.kind, pawn.place.kind === 'container' && pawn.place.parent],
      ['container', board.serial],
    );
    // ...and nowhere else: not into the pack, not on the ground.
    assert.equal(lift(s.world, pat, pawn.serial, 1), undefined);
    drop(s.world, pat, pawn.serial, 0, 0, 0, pat.serial);
    assert.equal(
      pawn.place.kind === 'container' && pawn.place.parent,
      board.serial,
      'back on its board',
    );
    assert.equal(lift(s.world, pat, pawn.serial, 1), undefined);
    drop(s.world, pat, pawn.serial, 31, 30, 0, 0xffffffff);
    assert.equal(pawn.place.kind === 'container' && pawn.place.parent, board.serial);
    // Reset Board, from its menu.
    s.world.items.delete(pawn);
    const games = s.world.services.get('game-boards') as unknown as {
      thingMenu(viewer: unknown, thing: unknown): { cliloc: number; run(): void }[];
    };
    const menu = games.thingMenu(s.scripts.being(pat), s.scripts.thing(board));
    assert.deepEqual(
      menu.map((entry) => entry.cliloc),
      [3006162],
    );
    menu[0]!.run();
    assert.equal(pieces().length, 32);
  });

  test('a checker board and backgammon have their own pieces; backgammon bought by its look sets itself out when opened', async () => {
    const { s, packOf } = await home();
    const pat = s.person(1, 'Pat', 30, 30);
    const checkers = s.scripts.createItem('checkerboard', {
      kind: 'container',
      parent: packOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    assert.equal(s.world.items.childrenOf(checkers.serial).length, 24);
    const backgammon = s.give(pat, BACKGAMMON);
    assert.equal(s.world.items.childrenOf(backgammon.serial).length, 0);
    s.scripts.use(pat, backgammon);
    assert.equal(s.world.items.childrenOf(backgammon.serial).length, 30);
  });
});

describe('clocks and the spyglass', () => {
  test("a clock tells the game's time, twelve times the world's; a spyglass the phases of both moons", async () => {
    const { s } = await home();
    const pat = s.person(1, 'Pat', 0, 30);
    const clock = s.give(pat, CLOCK);
    const real = Date.now;
    // Twenty past nine in the morning, game time, at the west edge of Felucca: 1997-09-01 plus so many game minutes.
    const at = Date.UTC(1997, 8, 1) + (24 * 60 * 100 + 9 * 60 + 20) * 5000;
    Date.now = () => at;
    try {
      s.scripts.use(pat, clock);
      const said = s.packets(pat, 0xc1).slice(-2);
      assert.equal(said[0]!.readUInt32BE(14), 1042953, "It's late in the morning");
      assert.equal(said[1]!.readUInt32BE(14), 1042958);
      assert.match(said[1]!.subarray(48).toString('utf16le'), /9:20/);
      s.scripts.use(pat, s.give(pat, SPYGLASS));
    } finally {
      Date.now = real;
    }
    assert.equal(s.clilocs(pat).at(-1), 1008155, 'You peer into the heavens, seeking the moons...');
    const [trammel, felucca] = s.packets(pat, 0xcc).slice(-2);
    // Felucca's phase changes every ten game minutes, Trammel's every thirty.
    const total = 24 * 60 * 100 + 9 * 60 + 20;
    assert.equal(felucca!.readUInt32BE(14), 1008146 + (Math.floor(total / 10) % 8));
    assert.equal(trammel!.readUInt32BE(14), 1008146 + (Math.floor((total + 320) / 30) % 8));
    assert.match(trammel!.toString('latin1'), /Trammel : /);
  });
});

describe('magic wands', () => {
  test('a wand in hand casts its spell for a charge, without mana, words or reagents, and must recharge', async () => {
    const { s, packOf, thing } = await home();
    const mage = s.person(1, 'Mage', 30, 30, { 25: 0 });
    const target = s.person(2, 'Target', 32, 30);
    const wand = s.scripts.createItem('clumsy wand', {
      kind: 'container',
      parent: packOf(mage).serial,
      x: 1,
      y: 1,
    })!;
    const charges = Number(thing(wand).data['charges']);
    assert.ok(charges >= 5 && charges <= 30);
    assert.ok([0x0df2, 0x0df3, 0x0df4, 0x0df5].includes(wand.itemId));
    s.scripts.use(mage, wand);
    assert.equal(s.clilocs(mage).at(-1), 502641, 'You must equip this item to use it.');
    s.world.items.move(wand, { kind: 'equipped', parent: mage.serial, layer: 1 });
    mage.mana = 0;
    const dex = target.dex;
    s.scripts.use(mage, wand);
    s.clock.advance(100);
    s.pick(mage, target);
    assert.ok(target.dex < dex, 'clumsier');
    assert.equal(Number(thing(wand).data['charges']), charges - 1);
    assert.equal(mage.mana, 0, 'no mana spent');
    s.scripts.use(mage, wand);
    assert.equal(
      s.clilocs(mage).at(-1),
      1070860,
      'You must wait a moment for the wand to recharge.',
    );
    // Pre-AOS a found wand is unknown until identified.
    assert.equal(s.scripts.looks(wand), 'a magic wand (unidentified)');
    thing(wand).set('identified', true);
    assert.equal(s.scripts.looks(wand), `a magic wand of clumsiness (${charges - 1} charges)`);
    // Empty, it says so.
    thing(wand).set('charges', 0);
    s.clock.advance(5000);
    s.scripts.use(mage, wand);
    assert.equal(s.clilocs(mage).at(-1), 1019073, 'This item is out of charges.');
  });

  test("ServUO's random wand: identification only before Age of Shadows; from it, wands channel spells and their tooltips count charges", async () => {
    const { lootPack } = await import('../src/scripting/loot.ts');
    const [before, after] = lootPack('wands');
    assert.ok(
      Array.isArray(before?.item) &&
        (before.item as string[]).includes('identification wand') &&
        before.until === 'aos',
    );
    assert.ok(
      Array.isArray(after?.item) &&
        !(after.item as string[]).includes('identification wand') &&
        after.since === 'aos',
    );
    const { s, packOf, thing } = await home('aos');
    const pat = s.person(1, 'Pat', 30, 30);
    const wand = s.scripts.createItem('fireball wand', {
      kind: 'container',
      parent: packOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    const props = thing(wand).data['properties'] as Record<string, number>;
    assert.equal(props['spellChanneling'], 1);
    assert.equal(props['castSpeed'], -1);
    assert.ok(props['mageWeapon']! >= 20 && props['mageWeapon']! <= 29);
    assert.deepEqual(thing(wand).ownTooltip, [
      { cliloc: 1060487, args: String(thing(wand).data['charges']) },
    ]);
  });

  test('a wand of identification makes arms known, for a charge', async () => {
    const { s, packOf, thing } = await home();
    const pat = s.person(1, 'Pat', 30, 30);
    const wand = s.scripts.createItem('identification wand', {
      kind: 'equipped',
      parent: pat.serial,
      layer: 1,
    })!;
    const charges = Number(thing(wand).data['charges']);
    const other = s.scripts.createItem('clumsy wand', {
      kind: 'container',
      parent: packOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.use(pat, wand);
    s.pick(pat, other);
    assert.equal(thing(other).data['identified'], true);
    assert.equal(Number(thing(wand).data['charges']), charges - 1);
  });
});

describe('the bola', () => {
  test('of Age of Shadows: thrown at a rider, it knocks them off and hurts them; not at one on foot, nor from a mount', async () => {
    const { s, thing } = await home('aos');
    const thrower = s.person(1, 'Thrower', 30, 30);
    const rider = s.person(2, 'Rider', 34, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 35, y: 30, z: 0 })!;
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(rider));
    assert.ok(s.scripts.usedBeing(rider, horse), 'the rider gets on');
    const mounts = s.world.services.get('mounts') as unknown as {
      isMounted(who: unknown): boolean;
    };
    assert.ok(mounts.isMounted(s.scripts.being(rider)));
    const bolas = s.give(thrower, BOLA, 2);
    s.scripts.use(thrower, bolas);
    assert.equal(s.clilocs(thrower).at(-1), 1049632, '* You begin to swing the bola...*');
    s.pick(thrower, thrower);
    assert.equal(s.clilocs(thrower).at(-1), 1005576, "You can't throw this at yourself.");
    s.scripts.use(thrower, bolas);
    const hits = rider.hits;
    s.pick(thrower, rider);
    s.clock.advance(3100);
    assert.equal(mounts.isMounted(s.scripts.being(rider)), false, 'knocked off');
    assert.ok(rider.hits <= hits - 10 && rider.hits >= hits - 20, 'hurt by 10 to 20');
    assert.equal(
      s.clilocs(rider).at(-1),
      1049623,
      'You have been knocked off of your mount by ~1_NAME~!',
    );
    assert.equal(bolas.amount, 1, 'spent');
    assert.ok(
      [...s.world.items.all()].some((one) => one.itemId === BOLA && one.place.kind === 'world'),
      'it lands at their feet',
    );
    // Not another for ten seconds; and not at one on foot.
    s.scripts.use(thrower, bolas);
    assert.equal(s.clilocs(thrower).at(-1), 1049624);
    s.clock.advance(10_000);
    s.scripts.use(thrower, bolas);
    s.pick(thrower, rider);
    assert.equal(s.clilocs(thrower).at(-1), 1049628, 'You have no reason to throw a bola at that.');
    void thing;
  });

  test('before Age of Shadows there is no bola to throw, nor to make', async () => {
    const { s } = await home();
    const pat = s.person(1, 'Pat', 30, 30);
    const bola = s.give(pat, BOLA);
    assert.equal(s.scripts.use(pat, bola), false, 'nothing to say about it');
  });
});

describe('shrine ankhs', () => {
  test('a ghost who comes near an ankh, or uses it, is offered life; the living lock their karma from its menu', async () => {
    const { s } = await home();
    const ghost = s.person(1, 'Ghost', 30, 30);
    const ankh = s.world.items.create(ANKH, { kind: 'world', map: 0, x: 33, y: 30, z: 0 });
    s.combat.kill(ghost);
    assert.equal(ghost.dead, true);
    // Coming within a pace of it.
    s.world.relocate(ghost, { x: 32, y: 30, z: 0 });
    s.scripts.stepped(ghost);
    const [serial, open] = [...ghost.gumps.entries()].at(-1)!;
    s.answer(ghost, serial, open.typeId, 1); // CONTINUE
    assert.equal(ghost.dead, false, 'alive again');
    // Dead again, double-clicking it.
    s.combat.kill(ghost);
    s.scripts.use(ghost, ankh);
    const [again, window] = [...ghost.gumps.entries()].at(-1)!;
    s.answer(ghost, again, window.typeId, 1);
    assert.equal(ghost.dead, false);
    // Its menu: for the living, karma; for a ghost, only Resurrect.
    const shrines = s.world.services.get('shrines') as unknown as {
      thingMenu(viewer: unknown, thing: unknown): { cliloc: number; enabled?: boolean }[];
    };
    assert.deepEqual(
      shrines
        .thingMenu(s.scripts.being(ghost), s.scripts.thing(ankh))
        .map((entry) => [entry.cliloc, entry.enabled]),
      [
        [3006196, true],
        [3006195, false],
      ],
    );
  });

  test("in Renaissance's years, before context menus, karma is locked by \"bal\" at the Chaos Shrine and unlocked by a virtue shrine's word (Publish 10); in The Second Age's years there is no lock", async () => {
    const { s } = await home();
    s.world.maps.set(0, { ...DEFAULT_MAPS[0]!, tiles: undefined });
    const fame = s.world.services.get('fame') as unknown as {
      karmaLocked(who: unknown): boolean;
    };
    const pat = s.person(1, 'Pat', 1458, 843);
    const locked = (): boolean => fame.karmaLocked(s.scripts.being(pat));
    s.world.setEra('t2a', { by: 'a test', backup: null });
    s.say(pat, 'bal');
    assert.equal(locked(), false, 'no karma lock before Publish 10');
    s.world.setEra('uor', { by: 'a test', backup: null });
    s.say(pat, 'ra');
    assert.equal(locked(), false, "Valor's word means nothing at Chaos");
    s.say(pat, 'bal');
    assert.equal(locked(), true);
    assert.equal(s.clilocs(pat).at(-1), 1060192, 'Your karma has been locked.');
    assert.equal(s.clilocs(pat).filter((one) => one === 1060192).length, 1, 'told once');
    // Far from any shrine, a word does nothing; at Justice's, its word unlocks.
    s.world.relocate(pat, { x: 1700, y: 1700, z: 0 });
    s.say(pat, 'beh');
    assert.equal(locked(), true);
    s.world.relocate(pat, { x: 1302, y: 630, z: 0 });
    s.say(pat, 'beh');
    assert.equal(locked(), false);
    assert.equal(s.clilocs(pat).at(-1), 1060191, 'Your karma has been unlocked.');
    // From Third Dawn's years, the ankh's menu does it, and the words are only words.
    s.world.setEra('td', { by: 'a test', backup: null });
    s.world.relocate(pat, { x: 1458, y: 843, z: 0 });
    s.say(pat, 'bal');
    assert.equal(locked(), false);
  });
});

describe('scissors', () => {
  test('clothing in the pack is cut into what it was made of: half for what a player made, one for what was not', async () => {
    const { s, thing } = await home();
    s.world.content = {
      ...s.world.content,
      crafts: {
        ...s.world.content.crafts,
        Tailoring: {
          skill: 34,
          chanceAtMin: 0.5,
          recipes: [
            {
              label: 'robe',
              graphic: ROBE,
              group: 'Outer',
              skill: [53.9, 78.9],
              needs: [{ label: 'cloth', graphics: [CLOTH], amount: 16 }],
            },
          ],
        },
      },
    };
    const pat = s.person(1, 'Pat', 30, 30);
    const scissors = s.give(pat, 0x0f9f);
    const robe = s.give(pat, ROBE);
    s.world.items.setHue(robe, 0x0021);
    thing(robe).set('crafted', true);
    s.scripts.use(pat, scissors);
    s.pick(pat, robe);
    assert.equal(s.world.items.get(robe.serial), undefined, 'cut up');
    const cloth = s.world.items
      .childrenOf(s.world.items.equippedOn(pat.serial, 21)!.serial)
      .filter((one) => one.itemId === CLOTH);
    assert.deepEqual(
      cloth.map((pile) => [pile.amount, pile.hue]),
      [[8, 0x0021]],
    );
    // One found, not made: a single piece. Worn on the ground, not at all.
    const found = s.give(pat, ROBE);
    s.scripts.use(pat, scissors);
    s.pick(pat, found);
    assert.equal(
      cloth[0]!.amount +
        s.world.items
          .childrenOf(s.world.items.equippedOn(pat.serial, 21)!.serial)
          .filter((one) => one.itemId === CLOTH && one.serial !== cloth[0]!.serial)
          .reduce((sum, one) => sum + one.amount, 0),
      9,
    );
    const lying = s.world.items.create(ROBE, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.scripts.use(pat, scissors);
    s.pick(pat, lying);
    assert.equal(s.clilocs(pat).at(-1), 502437, 'Items you wish to cut must be in your backpack.');
    void withLuck;
  });
});
