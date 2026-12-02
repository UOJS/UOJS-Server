import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  creature,
  item,
  type Being,
  type Thing,
  type TooltipLine,
} from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ARMOUR_STRENGTH } from '../scripts/game/items/_armour-strength.ts';
import { SLAYERS, lootSlayer } from '../scripts/game/items/_slayers.ts';
import { TALISMAN_SLAYERS } from '../scripts/game/items/_talismans.ts';
import type { ArmourStrength } from '../scripts/game/items/armour-strength.ts';
import { scaleColours } from '../scripts/game/items/blade.ts';
import type { Locks } from '../scripts/game/items/locks.ts';
import { STATUETTES } from '../scripts/game/items/statuettes-items.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Items that belong to no one system, a second time over: what a blade has
 * from a body, the things creatures carry, armour's strength, the thrown
 * potions of Mondain's Legacy, a Magic Trap's reach, scales, and the rest.
 */

const [DAGGER, CORPSE, SCALES, FIRE, CHEST] = [0x0f52, 0x2006, 0x26b4, 0x398c, 0x0e43];
const ALCHEMY = SKILL_NAMES.indexOf('Alchemy');

async function world(era?: EraKey, before?: (scripts: Scene['scripts']) => void) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  before?.(s.scripts);
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const record = (made: Thing | undefined): ItemRecord => {
    assert.ok(made, 'the thing was made');
    return s.world.items.get(made.serial)!;
  };
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const inside = (container: ItemRecord): readonly ItemRecord[] =>
    s.world.items.childrenOf(container.serial);
  const tooltip = (of: Thing): [number, string | undefined][] =>
    service<{ item(thing: Thing): TooltipLine[] }>('tooltips')
      .item(of)
      .map((line) => [line.cliloc, line.args]);
  return { s, being, thing, record, service, ground, inside, tooltip };
}

describe('what a blade has from a body', () => {
  const carve = async (era: EraKey, carves: Record<string, unknown>, bodyNumber = 0) => {
    const w = await world(era);
    const hunter = w.s.person(1, 'Hunter', 30, 30);
    const body = w.s.world.items.create(
      CORPSE,
      { kind: 'world', map: 0, x: 31, y: 30, z: 0 },
      bodyNumber,
    );
    w.thing(body).set('carves', carves);
    const before = w.s.clilocs(hunter).length;
    w.s.scripts.use(hunter, w.s.give(hunter, DAGGER));
    w.s.pick(hunter, body);
    return { ...w, hunter, body, said: w.s.clilocs(hunter).slice(before) };
  };

  test("a dragon's body gives seven scales of the colour of the body it showed, from Age of Shadows on", async () => {
    const scales = { amount: 7, colour: 'red', byBody: { 12: 'yellow' } };
    for (const [bodyNumber, hue] of [
      [59, 0x66d],
      [12, 0x8a8],
    ] as const) {
      const { inside, body, said } = await carve('aos', { scales }, bodyNumber);
      const got = inside(body).filter((item) => item.itemId === SCALES);
      // Nothing piles in a world without the client's files: seven of one colour, however they lie.
      assert.equal(
        got.reduce((sum, item) => sum + item.amount, 0),
        7,
      );
      assert.deepEqual([...new Set(got.map((item) => item.hue))], [hue]);
      assert.equal(said.at(-1), 1079284); // You cut away some scales, but they remain on the corpse.
    }
    const before = await carve('lbr', { meat: 1, scales });
    assert.equal(
      before.inside(before.body).some((item) => item.itemId === SCALES),
      false,
      'none before Age of Shadows',
    );
  });

  test('every colour for one that gives all, and one of a few for an ancient wyrm', () => {
    assert.equal(scaleColours({ amount: 20, colour: 'all' }, 0).length, 6);
    const few = ['red', 'blue', 'black', 'yellow'] as const;
    withLuck(0.99, () =>
      assert.deepEqual(scaleColours({ amount: 12, colour: few }, 0), ['yellow']),
    );
    withLuck(0, () => assert.deepEqual(scaleColours({ amount: 12, colour: few }, 0), ['red']));
  });

  test("a bird's meat is a raw bird and a sheep's a raw leg of lamb", async () => {
    for (const [meatKind, graphic] of [
      ['bird', 0x09b9],
      ['lamb leg', 0x1609],
      [undefined, 0x09f1],
    ] as const) {
      const { inside, body } = await carve('lbr', { meat: 1, ...(meatKind ? { meatKind } : {}) });
      assert.deepEqual(
        inside(body).map((item) => item.itemId),
        [graphic],
      );
    }
  });

  test("from Stygian Abyss on a body gives its dragon's blood and its fur, of the beast's colour", async () => {
    const carves = { meat: 10, dragonBlood: 8, fur: { amount: 30, hue: 153 } };
    const { inside, body, said } = await carve('sa', carves);
    // Nothing piles in a world without the client's files, so what was made is known by its look and colour.
    const got = new Set(inside(body).map((item) => `${item.itemId} ${item.hue}`));
    for (const key of [`${0x09f1} 0`, `${0x4077} 0`, `${0x1875} 153`]) assert.ok(got.has(key), key);
    assert.deepEqual(said.slice(-3), [500467, 1094946, 1112765]);
    const earlier = await carve('ml', carves);
    assert.deepEqual(
      [...new Set(earlier.inside(earlier.body).map((item) => item.itemId))],
      [0x09f1],
      'neither before Stygian Abyss',
    );
  });

  test("a blade on Doom's unholy bones hacks at them, and three times in ten destroys them", async () => {
    const w = await world('aos');
    const hunter = w.s.person(1, 'Hunter', 30, 30);
    // Left where the hunter stands, as Neira leaves them.
    const bones = w.record(w.being(hunter).drop('unholy bone'));
    w.s.scripts.use(hunter, w.s.give(hunter, DAGGER));
    withLuck(0.5, () => w.s.pick(hunter, bones));
    assert.equal(w.s.clilocs(hunter).at(-1), 1114323); // You damage the bone pile.
    w.s.scripts.use(hunter, w.s.give(hunter, DAGGER));
    withLuck(0, () => w.s.pick(hunter, bones));
    assert.equal(w.s.clilocs(hunter).at(-1), 1114322); // You destroy the bone pile.
    assert.equal(w.s.world.items.get(bones.serial), undefined);
  });

  test('a living boura is shorn of its fur once, into the pack', async () => {
    const { s, being } = await world('sa', (scripts) =>
      scripts.builtin(
        creature('test boura', {
          name: 'a test boura',
          bodies: [715],
          hits: [10, 10],
          damage: [1, 2],
          carves: { fur: { amount: 30, hue: 153 } },
        }),
      ),
    );
    const hunter = s.person(1, 'Hunter', 30, 30);
    const boura = s.npcs.spawn('testboura', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(boura);
    const dagger = s.give(hunter, DAGGER);
    const shear = (): number | undefined => {
      s.scripts.use(hunter, dagger);
      s.pick(hunter, boura);
      return s.clilocs(hunter).at(-1);
    };
    assert.equal(shear(), 1112353); // You place the gathered boura fur into your backpack.
    const furs = (): Thing[] =>
      being(hunter)
        .pack!.contents()
        .filter((thing) => thing.graphic === 0x1875);
    const shorn = furs().length;
    assert.ok(
      furs().some((fur) => fur.hue === 153),
      'fur of its colour',
    );
    assert.equal(shear(), 1112354); // The boura glares at you and will not let you shear its fur.
    assert.equal(furs().length, shorn, 'no more the second time');
  });
});

describe('what creatures carry', () => {
  test('each is made by its name in its era, with what is its own', async () => {
    const { s, being, tooltip } = await world('sa');
    const p = being(s.person(1, 'P', 30, 30));
    const made = (kind: string): Thing => {
      const one = p.give(kind);
      assert.ok(one, kind);
      return one;
    };
    for (const [kind, graphic, hue] of [
      ['rope', 0x14f8, 0],
      ['executioners cap', 0x0f83, 0],
      ['fur', 0x1875, 0],
      ['lucky coin', 0x0f87, 1174],
      ['kepetch wax', 0x5745, 0],
      ['tainted seeds', 0x0dfa, 0x48],
      ['thorvalds medallion', 0x2aaa, 0x47f],
      ['plague beast gland', 0x1cef, 0x6],
      ['vanilla', 0x0e2a, 1122],
      ['raptor claw', 0x08ff, 53],
      ['stone slith claw', 0x0901, 1150],
      ['boura tail shield', 0x1b78, 554],
      ['evil orc helm', 0x1f0b, 0x96e],
      ['glacial staff', 0x0df0, 0x480],
    ] as const) {
      const one = made(kind);
      assert.deepEqual([one.graphic, one.hue], [graphic, hue], kind);
    }
    // The client's own words name a thing that carries their number.
    assert.deepEqual(tooltip(made('lucky coin'))[0], [1113366, undefined]);
    assert.deepEqual(tooltip(made('raptor claw'))[0], [1112394, undefined]);
    // A coil of rope weighs a stone.
    assert.equal(made('rope').data['weight'], 1);
    const staff = made('glacial staff').data;
    const properties = staff['properties'] as Record<string, number>;
    const kinds = staff['damageKinds'] as Record<string, number>;
    assert.ok(properties['hitHarm']! >= 5 && properties['hitHarm']! <= 25);
    assert.ok(properties['mageWeapon']! >= 20 && properties['mageWeapon']! <= 25);
    assert.ok(kinds['cold']! >= 20 && kinds['cold']! <= 50);
    assert.equal(kinds['cold']! + kinds['physical']!, 100);
    assert.deepEqual(made('evil orc helm').data['properties'], {
      strBonus: 10,
      intBonus: -10,
      dexBonus: -10,
    });
    assert.equal(made('stone slith claw').data['slayer'], 'exorcism');
  });

  test('the monster statuettes the game has besides: each is a kind', async () => {
    const { s, being } = await world('ej');
    const p = being(s.person(1, 'P', 30, 30));
    for (const name of [
      'phillips wooden steed',
      'seahorse',
      'plague beast',
      'red death',
      'ophidian knight',
      'ophidian mage',
      'dread horn',
      'minotaur',
      'slasher of veils',
      'stygian dragon',
      'medusa',
      'primeval lich',
      'grey goblin',
      'green goblin',
    ]) {
      const type = STATUETTES.find((one) => one.key === `${name} statuette`);
      assert.ok(type, name);
      const one = p.give(type.key);
      assert.deepEqual([one?.graphic, one?.data['cliloc']], [type.graphic, type.cliloc], name);
    }
  });

  test('the Talisman of Goblin Slaying slays goblins; the master skeleton key is of High Seas', async () => {
    assert.ok(TALISMAN_SLAYERS.get('goblin')?.kinds.includes('greengoblin'));
    const { s, being, service } = await world('hs');
    const p = being(s.person(1, 'P', 30, 30));
    const talisman = p.give('talisman of goblin slaying');
    assert.ok(talisman);
    const lines = service<{ slayerLines(thing: Thing): TooltipLine[] }>('talismans').slayerLines(
      talisman,
    );
    assert.deepEqual(
      lines.map((line) => line.cliloc),
      [1095010],
    );
    assert.equal(talisman.data['cliloc'], 1095011);
    assert.equal(p.give('master skeleton key')?.data['pickBonus'], 100);
    // The Conjurer's Trinket slays the undead, as a weapon's silver does.
    const trinket = p.give('conjurers trinket');
    assert.ok(trinket);
    assert.deepEqual(
      service<{ slayerLines(thing: Thing): TooltipLine[] }>('talismans')
        .slayerLines(trinket)
        .map((line) => line.cliloc),
      [1060479],
    );
    assert.equal(trinket.hue, 1157);
  });
});

describe("armour's strength", () => {
  test('a platemail tunic asks sixty before Age of Shadows and ninety-five from it, less its Lower Requirements', async () => {
    assert.deepEqual(ARMOUR_STRENGTH.get(0x1415), [60, 95]);
    for (const [era, needs] of [
      ['lbr', 60],
      ['aos', 95],
    ] as const) {
      const { s, being, thing, service } = await world(era);
      const weak = s.person(1, 'Weak', 30, 30);
      weak.str = needs - 1;
      const tunic = thing(s.give(weak, 0x1415));
      assert.equal(service<ArmourStrength>('armour-strength').of(tunic), needs);
      assert.equal(s.scripts.engine.forbidden('equip', being(weak), tunic), '#500213');
      weak.str = needs;
      assert.equal(s.scripts.engine.forbidden('equip', being(weak), tunic), undefined);
      // A dagger asks nothing here: a weapon's strength is the fight's.
      assert.equal(
        s.scripts.engine.forbidden('equip', being(weak), thing(s.give(weak, DAGGER))),
        undefined,
      );
      if (era === 'aos') {
        tunic.set('properties', { lowerRequirements: 40 });
        assert.equal(service<ArmourStrength>('armour-strength').of(tunic), 57);
      }
    }
  });

  test('one who may not wear a piece at all is told that, not that it is too heavy', async () => {
    const { s, being, thing } = await world('sa');
    const gargoyle = s.person(1, 'Garg', 30, 30);
    gargoyle.record.race = gargoyle.race = 'gargoyle';
    gargoyle.str = 10;
    const tunic = thing(s.give(gargoyle, 0x1415));
    assert.equal(
      s.scripts.engine.forbidden('equip', being(gargoyle), tunic),
      "Gargoyles can't wear this.",
    );
  });
});

describe("Mondain's Legacy's thrown potions", () => {
  test('a conflagration leaves fire about where it lands for ten seconds, which burns whoever stands in it', async () => {
    const { s, being, record } = await world('ml');
    const thrower = s.person(1, 'Thrower', 30, 30, { [ALCHEMY]: 100 });
    const victim = s.npcs.spawn('orc', { map: 0, x: 36, y: 30, z: 0 }, 0);
    assert.ok(victim);
    // Held where it stands, so that it is in the fire when it comes.
    being(victim).setFrozen(true);
    const potion = record(being(thrower).give('conflagration potion'));
    const another = record(being(thrower).give('conflagration potion'));
    s.scripts.use(thrower, potion);
    s.pick(thrower, { x: 36, y: 30 });
    s.clock.advance(1600);
    const fires = (): number =>
      [...s.world.items.all()].filter((item) => item.itemId === FIRE && item.place.kind === 'world')
        .length;
    assert.equal(fires(), 25, 'five tiles by five');
    assert.equal(s.world.items.get(potion.serial), undefined, 'the potion is spent');
    assert.ok(victim.hits < victim.hitsMax || !s.world.mobiles.has(victim.serial), 'it burns');
    // No other for thirty seconds.
    s.scripts.use(thrower, another);
    assert.equal(s.clilocs(thrower).at(-1), 1072529);
    assert.equal(thrower.targetRequest, undefined);
    s.clock.advance(11_000);
    assert.equal(fires(), 0, 'the fire burns out');
  });

  test('a confusion blast calms the creatures that are nobody’s within its reach, for five seconds', async () => {
    const { s, being, record } = await world('ml');
    const thrower = s.person(1, 'Thrower', 30, 30);
    const near = s.npcs.spawn('orc', { map: 0, x: 38, y: 30, z: 0 }, 0);
    const far = s.npcs.spawn('orc', { map: 0, x: 48, y: 30, z: 0 }, 0);
    assert.ok(near && far);
    s.scripts.use(thrower, record(being(thrower).give('confusion blast potion')));
    s.pick(thrower, { x: 36, y: 30 });
    // It bursts a second on.
    s.clock.advance(1100);
    const mayHarm = (who: Mobile): boolean =>
      s.scripts.engine.forbidden('harm', being(who), being(thrower)) === undefined;
    assert.equal(mayHarm(near), false, 'calmed');
    assert.equal(mayHarm(far), true, 'out of reach');
    s.clock.advance(5100);
    assert.equal(mayHarm(near), true, 'it wears off');
    // No other for sixty seconds: still not at forty. (The orcs are sent away, so as not to fight meanwhile.)
    for (const orc of [near, far]) s.scripts.engine.remove(being(orc));
    const another = record(being(thrower).give('confusion blast potion'));
    s.clock.advance(34_000);
    s.scripts.use(thrower, another);
    assert.equal(s.clilocs(thrower).at(-1), 1072529);
    s.clock.advance(21_000);
    s.scripts.use(thrower, another);
    assert.ok(thrower.targetRequest, 'asks where to throw it once the minute is up');
  });
});

describe('traps', () => {
  test("a Magic Trap reaches one pace, any other three; and only the spell's trap is a magic one", async () => {
    const { s, thing, service, ground } = await world('aos');
    const locks = service<Locks>('locks');
    const opener = s.person(1, 'Opener', 30, 30);
    const open = (x: number, magic: boolean): number => {
      const chest = thing(ground(CHEST, x, 30));
      locks.trap(chest, 10, undefined, magic);
      assert.equal(locks.isMagicTrap(chest), magic);
      const before = opener.hits;
      locks.open(chest, s.scripts.being(opener));
      assert.equal(locks.isTrapped(chest), false, 'sprung once');
      assert.equal(locks.isMagicTrap(chest), false);
      return before - opener.hits;
    };
    assert.ok(open(31, true) > 0, 'a magic trap beside them');
    opener.hits = opener.hitsMax;
    assert.equal(open(32, true), 0, 'a magic trap two paces off');
    assert.ok(open(33, false) > 0, 'another trap three paces off');
  });
});

describe('scales', () => {
  test('used, they say what one of a thing weighs', async () => {
    const { s } = await world();
    const weigher = s.person(1, 'Weigher', 30, 30);
    const scales = s.give(weigher, 0x1852);
    s.scripts.use(weigher, scales);
    assert.equal(s.clilocs(weigher).at(-1), 502431); // What would you like to weigh?
    s.pick(weigher, s.give(weigher, DAGGER));
    assert.match(s.told(weigher).at(-1) ?? '', /^You place that item on the scale\. It /);
    s.scripts.use(weigher, scales);
    s.pick(weigher, scales);
    assert.equal(s.told(weigher).at(-1), 'It cannot weight itself.');
  });
});

describe('slayers in loot before Age of Shadows', () => {
  test('a weapon with no other magic is a slayer by the creature that carried it; silver from any other', () => {
    assert.equal(lootSlayer('orc'), 'silver');
    assert.equal(lootSlayer(undefined), 'silver');
    withLuck(0, () => assert.equal(lootSlayer('lich lord'), 'repond'));
    withLuck(0.99, () => assert.equal(lootSlayer('bone knight'), 'troll slaughter'));
    for (let i = 0; i < 20; i++) {
      const found = SLAYERS.get(lootSlayer('dragon'));
      assert.equal(found?.group.group, 'arachnid');
    }
  });
});

describe('what a thing is called', () => {
  test("the client's own words come before its kind's name, and a name given it before both", async () => {
    const { s, being, tooltip } = await world('aos', (scripts) =>
      scripts.builtin(
        item('test keepsake', {
          name: 'a keepsake of the test',
          graphic: 0x0f87,
          onCreate(thing) {
            thing.set('cliloc', 1113366);
          },
        }),
      ),
    );
    const made = being(s.person(1, 'P', 30, 30)).give('test keepsake');
    assert.ok(made);
    assert.deepEqual(tooltip(made)[0], [1113366, undefined]);
    made.rename('Lucky');
    assert.deepEqual(tooltip(made)[0], [1042971, 'Lucky']);
  });

  test("the heritage quest's bauble is called by the client's words, not its key", async () => {
    const { s, being, tooltip } = await world('ml');
    const bauble = being(s.person(1, 'P', 30, 30)).give('arielles bauble');
    assert.ok(bauble);
    assert.deepEqual(tooltip(bauble)[0], [1073137, undefined]); // A bauble
  });
});
