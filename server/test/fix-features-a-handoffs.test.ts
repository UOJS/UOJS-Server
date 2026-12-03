import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, type Scene } from './support/scene.ts';

/** The second pass of the features-a fixes: hand-offs from other areas' logs. */

const CORPSE = 0x2006;
const BLACKSMITHY = SKILL_NAMES.indexOf('Blacksmithy');

interface State {
  active: boolean;
  out: number[];
}

/** Felucca at its own size, every spawn kind a skeleton, in an era, the scripts read. */
async function felucca(era: string, s: Scene = scene()) {
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  const kinds = [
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
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  s.world.setEra(era as never, { by: 'a test', backup: null });
  await s.scripts.load(null);
  return s;
}

type Spawns = { generate(): number; status(): { id: string; active: boolean }[] };

describe('champion spawns are of Lord Blackthorn’s Revenge', () => {
  test('none before it: no spawns, no Harrower, no skull or star-room gate; from it they are there', async () => {
    const before = await felucca('uor');
    assert.equal(before.world.services.get('champion-spawns'), undefined, 'no spawns in UOR');
    assert.equal(before.world.services.get('harrower'), undefined, 'no Harrower in UOR');
    const hero = before.person(1, 'Hero', 30, 30);
    assert.equal(
      before.scripts.being(hero).give('champion skull', 1),
      undefined,
      'no champion skull',
    );
    assert.equal(
      before.scripts.being(hero).give('stat cap scroll', 1),
      undefined,
      'no stat cap scroll',
    );
    assert.ok(
      before.scripts.being(hero).give('power scroll', 1),
      'a scroll of power still (bulk orders give them)',
    );

    const from = await felucca('lbr');
    const spawns = from.world.services.get('champion-spawns') as unknown as Spawns;
    assert.ok(spawns, 'spawns in LBR');
    assert.ok(from.world.services.get('harrower'), 'the Harrower in LBR');
    assert.ok(spawns.generate() > 0, 'raised on Felucca');
    const other = from.person(1, 'Hero', 30, 30);
    assert.ok(from.scripts.being(other).give('champion skull', 1), 'a champion skull');
  });
});

describe("a champion spawn's creatures' bodies", () => {
  /** A running spawn's creature, killed: its body, and the scene's clock then. */
  async function killOne(era: string) {
    const s = await felucca(era);
    const spawns = s.world.services.get('champion-spawns') as unknown as Spawns;
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    s.clock.advance(1_000);
    const state = s.world.scriptData.get('champion-spawns')?.get(`spawn:${id}`) as State;
    const victim = s.world.mobiles.get(state.out[0]!) as Mobile;
    assert.ok(victim, 'a creature of the spawn');
    const where = { map: victim.map, x: victim.x, y: victim.y };
    s.combat.kill(victim);
    const body = [...s.world.items.all()].find(
      (item) =>
        item.itemId === CORPSE &&
        item.place.kind === 'world' &&
        item.place.map === where.map &&
        item.place.x === where.x &&
        item.place.y === where.y,
    );
    assert.ok(body, 'its body lies where it fell');
    return { s, body: body.serial };
  }

  test('from High Seas: it goes in a minute, over a restart too', async () => {
    const { s, body } = await killOne('hs');
    const at = s.world.items.get(body)!.data!['decaysAt'] as number;
    assert.ok(at - s.scripts.engine.now() * 1000 <= 60_000, 'a minute to lie');
    s.clock.advance(30_000);
    assert.ok(s.world.items.get(body), 'still there after half a minute');
    const again = s.restart();
    assert.ok(again.world.items.get(body), 'kept by the restart');
    again.clock.advance(31_000);
    assert.equal(again.world.items.get(body), undefined, 'gone at its minute');
  });

  test('before High Seas: it lies the usual time', async () => {
    const { s, body } = await killOne('ml');
    const at = s.world.items.get(body)!.data!['decaysAt'] as number;
    assert.ok(at - s.scripts.engine.now() * 1000 > 60_000, 'more than a minute');
    s.clock.advance(61_000);
    assert.ok(s.world.items.get(body), 'still there');
  });
});

describe('bulk orders and murderers', () => {
  test('a murderer in a guarded town sees the bulk order entries greyed out; the innocent do not', async () => {
    const s = scene();
    s.world.setEra('tol', { by: 'a test', backup: null });
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Lawful', guarded: true, rects: [[0, 0, 60, 60]] }],
    };
    await s.scripts.load(null);
    const killer = s.person(1, 'Killer', 30, 30, { [BLACKSMITHY]: 80 });
    killer.kills = 5;
    const honest = s.person(2, 'Honest', 30, 31, { [BLACKSMITHY]: 80 });
    const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const service = s.world.services.get('bulk-orders') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean }[];
    };
    const menu = (who: Mobile) => service.menu(s.scripts.being(who), s.scripts.being(vendor));
    const shut = menu(killer);
    assert.deepEqual(
      shut.map((one) => one.cliloc),
      [3006152, 1152294, 1155593],
      'Bulk Order Info, Bribe and Claim Rewards',
    );
    assert.ok(
      shut.every((one) => one.enabled === false),
      'all greyed out for the murderer',
    );
    assert.ok(
      menu(honest).every((one) => one.enabled !== false),
      'open to the innocent',
    );
    // Out of guarded ground, the murderer is dealt with.
    s.world.relocate(killer, { map: 0, x: 80, y: 80, z: 0 });
    s.world.relocate(vendor, { map: 0, x: 81, y: 80, z: 0 });
    assert.ok(
      menu(killer).every((one) => one.enabled !== false),
      'served outside the town',
    );
  });
});

describe('bulk orders that must be exceptional', () => {
  test("a smith's order goes by the trade's own exceptional chance: the offset falls from 0.60 at 95 skill to 0.45 at 100", async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      bulkOrders: {
        Blacksmith: {
          small: { armor: [{ type: 'Buckler', graphic: 0x1b73 }], weapons: [] },
          large: {},
        },
      },
    };
    await s.scripts.load(null);
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): { label: string; skill: [number, number] }[];
      chance(by: Being, trade: string, recipe: unknown): number;
      exceptionalChance(by: Being, trade: string, recipe: unknown): number;
    };
    const orders = s.world.services.get('bulk-orders') as unknown as {
      orderFor(
        who: Being,
        trade: string,
      ): { exceptional: boolean; entries: { type: string }[] } | undefined;
    };
    // A buckler asked of 60 to 130 skill here: at 100, a chance of 4 in 7, below the old flat 0.60.
    const buckler = crafting.recipes('Blacksmithy').find((one) => one.label === 'buckler')!;
    buckler.skill = [60, 130];
    const smith = (serial: number, skill: number): Being =>
      s.scripts.being(s.person(serial, 'Smith', 30, 30, { [BLACKSMITHY]: skill }));
    const [at95, at100] = [smith(1, 95), smith(2, 100)];
    assert.ok(
      crafting.chance(at100, 'Blacksmithy', buckler) - 0.6 < 0,
      'the old rule would refuse it',
    );
    assert.ok(
      crafting.exceptionalChance(at100, 'Blacksmithy', buckler) > 0,
      'the trade gives a chance',
    );
    assert.ok(crafting.exceptionalChance(at95, 'Blacksmithy', buckler) <= 0, 'none at 95');
    // A small armour order that must be exceptional (every roll 0.3: not large, armour, exceptional).
    const random = Math.random;
    Math.random = () => 0.3;
    try {
      const order = orders.orderFor(at100, 'Blacksmith');
      assert.equal(order?.exceptional, true, 'an exceptional order at 100');
      assert.equal(order?.entries[0]?.type, 'Buckler');
      assert.equal(
        orders.orderFor(at95, 'Blacksmith'),
        undefined,
        'nothing the smith at 95 could make well',
      );
    } finally {
      Math.random = random;
    }
  });
});
