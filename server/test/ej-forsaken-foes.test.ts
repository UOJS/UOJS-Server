import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import type { Being, Creature, Thing, TooltipLine } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import {
  FELLOWSHIP_REWARDS,
  FORSAKEN_FOES_SEASON,
  SAND_DEED,
  SAND_PER_ACCOUNT,
  SAND_PRICE,
  silverFor,
  soulOf,
  tierOf,
} from '../scripts/game/features/forsaken-foes/_data.ts';
import { PUMPKIN_CANNON, cannonType } from '../scripts/game/world/_cannons.ts';
import { BOAT_TYPES } from '../scripts/game/world/boats.ts';
import type { ForsakenFoes } from '../scripts/game/features/forsaken-foes/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Endless Journey's part 12, Forsaken Foes (Publish 106): the event and its
 * season, the Soulbound, the ethereal soulbinder and its souls, the
 * Fellowship's soulcleanser and shop, the Tincture of Silver, the Mining
 * Cooperative's sand, the sea bosses' drops, the tailoring recipes 1100 to
 * 1111 and their named results, the Halloween rewards, and the Fellowship
 * medallion Jolly Roger asks for.
 */

const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
];
const KINDS = new Set(['hungrycoconutcrab', 'orc', 'ettin']);
const CRAFTS = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
).crafts;
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));
const at = (x: number, y: number, map = 1) => ({ map, x, y, z: 0 });

async function world(era: EraKey = 'ej', running = true) {
  const s = scene(MAPS);
  s.world.content = { ...s.world.content, crafts: CRAFTS };
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /forsaken|aquarium|luna/i.test(String(one.where))),
    [],
  );
  if (running && era === 'ej') s.scripts.setSetting('system:forsaken-foes', 'running', 'on');
  s.clock.advance(1100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ff = (): ForsakenFoes => service<ForsakenFoes>('forsaken-foes');
  const person = (serial: number, spot = at(1000, 1000)): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, spot);
    return m;
  };
  const make = (kind: string, spot = at(1002, 1000)): Creature =>
    engine.makeCreature(kind, spot, 0)!;
  const kill = (victim: Creature, by: Mobile): void => {
    s.combat.kill(s.world.mobiles.get(victim.serial)!, by);
    s.clock.advance(200);
  };
  const tooltip = (who: Being): readonly TooltipLine[] =>
    service<{ being(who: Being): readonly TooltipLine[] }>('tooltips').being(who);
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one) => one.kind === kind && one.exists);
  return { s, engine, being, service, ff, person, make, kill, tooltip, things };
}

describe('Forsaken Foes: the event', () => {
  test('a seasonal event of Publish 106, off by default, in season from 17 September for 189 days; none before Endless Journey', async () => {
    assert.deepEqual(FORSAKEN_FOES_SEASON, { from: [9, 17], days: 189 });
    const off = await world('ej', false);
    const event = off
      .service<SeasonalEvents>('seasonal-events')
      .list()
      .find((one) => one.key === 'forsaken-foes')!;
    assert.ok(event);
    assert.equal(event.publish, 'Publish 106');
    assert.equal(event.mode, 'off');
    assert.equal(off.ff().running(), false);
    const before = await world('tol', false);
    assert.equal(before.service<ForsakenFoes | undefined>('forsaken-foes'), undefined);
  });

  test('while it runs the Fellowship stands in East Britain on both facets, and goes when it stops', async () => {
    const w = await world();
    const status = w.ff().status();
    assert.equal(status.fellowship.length, 2);
    assert.deepEqual(status.fellowship.map((one) => one.map).sort(), [0, 1]);
    assert.equal(w.things('ethereal soulcleanser').length, 2);
    w.s.scripts.setSetting('system:forsaken-foes', 'running', 'off');
    w.s.clock.advance(61_000);
    assert.equal(w.ff().status().fellowship.length, 0);
    assert.equal(w.things('ethereal soulcleanser').length, 0);
    // The Mining Cooperative stays: Publish 106's, never reverted.
    assert.equal(w.ff().status().cooperative.length, 2);
  });
});

describe('the Soulbound and the soulbinder', () => {
  test("Rising Tide's crews and the sea bosses are Soulbound only while it runs, and say so in orange", async () => {
    const w = await world();
    const captain = w.make('piratecaptain');
    assert.equal(w.ff().isSoulbound(captain), true);
    assert.ok(w.tooltip(captain).some((one) => one.cliloc === 1159188));
    const orc = w.make('orc');
    assert.equal(w.ff().isSoulbound(orc), false);
    // A chest's guardian is made so as it comes (game/features/treasure-maps/forgotten-treasures.ts asks).
    w.ff().soulbind(orc);
    assert.equal(w.ff().isSoulbound(orc), true);
    w.s.scripts.setSetting('system:forsaken-foes', 'running', 'off');
    assert.equal(w.ff().isSoulbound(captain), false);
    assert.equal(w.ff().isSoulbound(orc), false);
  });

  test('a soul is a twentieth of the hits, given to a soulbinder at the top of the pack; one deeper takes nothing', async () => {
    assert.equal(soulOf(2000), 100);
    assert.equal(tierOf(0), undefined);
    assert.equal(tierOf(0.5)?.cliloc, 1159176, 'Meager');
    assert.equal(tierOf(1)?.cliloc, 1159175, 'Grand from 1%');
    assert.equal(tierOf(25)?.cliloc, 1159174, 'Exalted from 25%');
    assert.equal(tierOf(50)?.cliloc, 1159173, 'Legendary from 50%');
    assert.equal(tierOf(90)?.cliloc, 1159172, 'Mythical from 90%');
    const w = await world();
    const p = w.person(1);
    const bag = w.being(p).pack!.add(0x0e76, 1, { apart: true })!;
    const deep = bag.add('ethereal soulbinder', 1, { apart: true })!;
    const binder = w.being(p).pack!.add('ethereal soulbinder', 1, { apart: true })!;
    const crew = w.make('merchantcrew');
    const soul = soulOf(crew.hitsMax);
    w.kill(crew, p);
    assert.equal(Number(binder.data['soul']), soul);
    assert.equal(deep.data['soul'], undefined, 'not at the top of the pack');
    assert.equal(binder.hue, tierOf(soul)!.hue);
    assert.ok(binder.ownTooltip.some((one) => one.cliloc === 1159178));
    assert.ok(w.s.events.some((one) => one.type === 'forsaken-foes.soul'));
  });

  test("a soul too great for any binder fills one, the rest lost; a pet's kill is its master's", async () => {
    const w = await world();
    const p = w.person(1);
    const a = w.being(p).pack!.add('ethereal soulbinder', 1, { apart: true })!;
    const b = w.being(p).pack!.add('ethereal soulbinder', 1, { apart: true })!;
    const captain = w.make('piratecaptain');
    w.kill(captain, p);
    const souls = [Number(a.data['soul'] ?? 0), Number(b.data['soul'] ?? 0)].sort();
    assert.deepEqual(souls, [0, 100]);
    assert.ok(w.s.clilocs(p).includes(1159187), 'some of it was lost');
    // A pet's kill.
    const q = w.person(2);
    const binder = w.being(q).pack!.add('ethereal soulbinder', 1, { apart: true })!;
    const pet = w.make('hungrycoconutcrab', at(1001, 1001));
    w.s.pets().adopt(pet, w.being(q));
    const crew = w.make('merchantcrew');
    w.s.combat.kill(w.s.world.mobiles.get(crew.serial)!, w.s.world.mobiles.get(pet.serial)!);
    w.s.clock.advance(200);
    assert.equal(Number(binder.data['soul']), soulOf(crew.hitsMax));
  });

  test('none is taken while the event does not run', async () => {
    const w = await world('ej', false);
    const p = w.person(1);
    const binder = w.being(p).pack!.add('ethereal soulbinder', 1, { apart: true })!;
    w.kill(w.make('piratecaptain'), p);
    assert.equal(binder.data['soul'], undefined);
  });
});

describe('the Fellowship', () => {
  test('the soulcleanser pays a hundred silver to the point; it takes only a filled soulbinder', async () => {
    const w = await world();
    const p = w.person(1);
    const cleanser = w.things('ethereal soulcleanser')[0]!;
    const empty = w.being(p).pack!.add('ethereal soulbinder', 1, { apart: true })!;
    assert.equal(w.ff().cleanse(cleanser, empty, w.being(p)), false);
    assert.ok(w.s.clilocs(p).includes(1159170));
    assert.equal(
      w.ff().staff('soul', { serial: 1, points: 42 }),
      "P1's soulbinder holds 42 of 100.",
    );
    assert.equal(w.ff().cleanse(cleanser, empty, w.being(p)), true);
    assert.equal(empty.exists, false);
    assert.equal(w.ff().silverOf(w.being(p)), silverFor(42));
    assert.equal(silverFor(42), 4200);
    assert.ok(w.s.clilocs(p).includes(1159189));
  });

  test("the shop's rewards at the page's prices: silver spent, too little refused; the recipe scrolls and title deeds", async () => {
    assert.deepEqual(
      FELLOWSHIP_REWARDS.map((one) => [one.key, one.cost]),
      [
        ['tincture', 10000],
        ['pumpkin cannon', 50000],
        ['pumpkin rowboat', 250000],
        ['jack o lantern helm', 150000],
        ['pumpkin spice ale', 50000],
        ['exploding jack o lantern', 40000],
        ['captain', 80000],
        ['commander', 40000],
        ['ensign', 20000],
        ['cowl of the mace and shield recipe', 150000],
        ['mages hood of scholarly insight recipe', 150000],
        ['elegant collar of fortune recipe', 200000],
        ['crimson dagger belt recipe', 75000],
        ['crimson sword belt recipe', 75000],
        ['crimson mace belt recipe', 75000],
      ],
    );
    const w = await world();
    const p = w.person(1);
    assert.equal(w.ff().buy(w.being(p), 'ensign'), undefined);
    assert.ok(w.s.clilocs(p).includes(1159186));
    w.ff().staff('silver', { serial: 1, amount: 400000 });
    const deed = w.ff().buy(w.being(p), 'ensign')!;
    assert.equal(deed.data['title'], 1159214);
    w.ff().useTitleDeed(deed, w.being(p));
    assert.ok((w.being(p).saved['rewardTitles'] as number[]).includes(1159214));
    const scroll = w.ff().buy(w.being(p), 'elegant collar of fortune recipe')!;
    assert.equal(scroll.data['recipe'], 1107);
    const helm = w.ff().buy(w.being(p), 'jack o lantern helm')!;
    assert.equal(helm.data['maxHits'], 255);
    assert.equal(w.ff().silverOf(w.being(p)), 400000 - 20000 - 200000 - 150000);
    assert.equal(w.ff().buy(w.being(p), 'pumpkin rowboat'), undefined, 'too little left');
  });

  test('the Tincture of Silver: 200% more on the Soulbound for an hour, and the reponds answer its bearer', async () => {
    const w = await world();
    const p = w.person(1);
    const sword = w.being(p).pack!.add(0x0f61, 1, { apart: true })!;
    const tincture = w.being(p).pack!.add('soulbound tincture of silver', 1)!;
    w.ff().useTincture(tincture, w.being(p));
    w.s.pick(p, w.s.world.items.get(sword.serial)!);
    assert.ok(w.s.clilocs(p).includes(1155616));
    assert.equal(tincture.exists, false);
    // When it fades is written on the sword by the world's time, which a stopped server does not begin again.
    assert.ok(Number(sword.data['soulTincture']) > Date.now());
    const captain = w.make('piratecaptain');
    assert.equal(w.ff().slays(sword, captain), true);
    assert.equal(w.ff().slayerBonus(w.being(p), captain, sword), 200);
    assert.equal(w.ff().slays(sword, w.make('orc')), false);
    w.being(p).putOn(sword, 1);
    const ettin = w.make('ettin');
    assert.equal(w.ff().answered(sword, ettin), true, 'an ettin is a repond');
    assert.equal(w.ff().slayerBonus(ettin, w.being(p), ettin.weapon.thing), 100);
    w.s.clock.advance(3_601_000);
    assert.equal(w.ff().slays(sword, captain), false, 'faded after the hour');
  });
});

describe('the sand, the Cooperative and the bosses', () => {
  test('a deed of 500 sand at 112 each, 5,000 to an account until Corgul falls', async () => {
    const w = await world();
    const p = w.person(1);
    w.being(p).pack!.add('gold', 60000);
    const deed = w.ff().buySand(w.being(p))!;
    assert.equal(deed.kind, 'commodity deed');
    assert.deepEqual((deed.data['commodity'] as { amount: number }).amount, SAND_DEED);
    assert.equal(w.being(p).gold, 60000 - SAND_DEED * SAND_PRICE, 'from the pack');
    for (let i = 0; i < 10; i++) w.being(p).bankBox.add('gold', 60000, { apart: true });
    for (let i = 1; i < SAND_PER_ACCOUNT / SAND_DEED; i++) {
      assert.ok(w.ff().buySand(w.being(p)), `deed ${i + 1}`);
      for (const one of w.being(p).pack!.contents())
        if (one.kind === 'commodity deed') one.remove();
    }
    assert.equal(w.ff().buySand(w.being(p)), undefined);
    assert.ok(w.s.clilocs(p).includes(1159195));
    const corpse = w.being(p).pack!.add(0x0e76, 1, { apart: true })!;
    withLuck(0.5, () => w.ff().bossBody('corgulthesoulbinder', corpse, at(1010, 1010)));
    assert.ok(w.ff().buySand(w.being(p)), 'a new shipment');
    assert.equal(w.things('ethereal sand').length, 0, 'the sand is plain: not a kind of its own');
    assert.ok(
      w.s.events.some((one) => one.type === 'forsaken-foes.shipment'),
      'the shower and the shipment',
    );
  });

  test("Scalis, Corgul and Charybdis drop the new recipes and Charybdis's three, a time in ten", async () => {
    const w = await world('ej', false);
    const p = w.person(1);
    const corpse = w.being(p).pack!.add(0x0e76, 1, { apart: true })!;
    withLuck(0.05, () => w.ff().bossBody('osiredon', corpse, at(1010, 1010)));
    assert.equal(
      corpse.contents().find((one) => one.kind === 'recipe scroll')?.data['recipe'],
      1100,
    );
    withLuck(0.99, () => w.ff().bossBody('charydbis', corpse, at(1010, 1010)));
    assert.equal(corpse.contents().length, 1, 'nothing at a high roll');
    const real = Math.random;
    const rolls = [0.05, 0.99];
    Math.random = () => rolls.shift() ?? 0.5;
    try {
      w.ff().bossBody('charydbis', corpse, at(1010, 1010));
    } finally {
      Math.random = real;
    }
    assert.ok(corpse.contents().some((one) => one.kind === 'captains hearty rum'));
  });
});

describe('the recipes and the rewards', () => {
  test('recipes 1100 to 1111 are Endless Journey tailoring, the crimson belts of four cloth; the named results carry their artifacts', async () => {
    for (let id = 1100; id <= 1111; id++) assert.equal(RECIPE_SCROLLS.get(id)?.since, 'ej');
    const w = await world();
    const crafting = w.service<{
      recipes(trade: string): readonly {
        label: string;
        recipe?: number;
        needs: readonly { label: string; amount: number }[];
      }[];
    }>('crafting');
    const tailoring = crafting.recipes('Tailoring');
    const crimson = tailoring.find((one) => one.label === 'crimson mace belt')!;
    assert.equal(crimson.recipe, 1104);
    assert.equal(crimson.needs.find((one) => one.label === 'cloth')?.amount, 4);
    assert.equal(tailoring.find((one) => one.label === 'mace belt')?.recipe, 1100);
    assert.ok(crafting.recipes('Glassblowing').some((one) => one.label === 'ethereal soulbinder'));
    const p = w.person(1);
    const belt = w.being(p).pack!.add('crimson mace belt', 1)!;
    assert.deepEqual(belt.data['properties'], { dexBonus: 5, hitsBonus: 10, regenHits: 2 });
    const hood = w.being(p).pack!.add('mages hood of scholarly insight', 1)!;
    assert.equal((hood.data['properties'] as Record<string, number>)['spellDamage'], 15);
    const collar = w.being(p).pack!.add('elegant collar of fortune', 1)!;
    assert.equal((collar.data['properties'] as Record<string, number>)['luck'], 300);
  });

  test('the pumpkin cannon is a blundercannon of its own looks; the pumpkin rowboat a rowboat of multi 0x50', () => {
    assert.equal(cannonType('pumpkin cannon'), PUMPKIN_CANNON);
    assert.equal(PUMPKIN_CANNON.range, 12);
    const boat = BOAT_TYPES.find((one) => one.deed === 'pumpkin rowboat deed')!;
    assert.equal(boat.multi, 0x50);
    assert.equal(boat.sort, 'rowboat');
    assert.equal(boat.since, 'ej');
    assert.equal(BOAT_TYPES.at(-1), boat, 'kept last');
  });

  test('the coconut crab statuette becomes a tame crab; the exploding jack o lantern hits another player', async () => {
    const w = await world();
    const p = w.person(1);
    const statue = w.being(p).pack!.add('hungry coconut crab statuette', 1)!;
    w.ff().redeemCrab(statue, w.being(p));
    const [serial, open] = [...p.gumps.entries()].at(-1)!;
    w.s.answer(p, serial, open.typeId, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(statue.exists, false);
    assert.equal(w.s.pets().petsOf(w.being(p)).length, 1);
    const q = w.person(2, at(1003, 1000));
    const lantern = w.being(p).pack!.add('exploding jack o lantern', 1)!;
    w.ff().throwLantern(lantern, w.being(p));
    w.s.pick(p, q);
    assert.ok(w.s.clilocs(q).includes(1159218));
  });

  test('a worn Fellowship medallion is known to Jolly Roger', async () => {
    const w = await world();
    const p = w.person(1);
    const medallion = w.being(p).pack!.add('fellowship medallion', 1)!;
    assert.equal(medallion.kind, 'fellowship medallion');
    assert.ok(w.being(p).putOn(medallion, 10));
    const jr = w.service<{ medallion(who: Being): { worn: boolean } } | undefined>('jolly-roger');
    assert.ok(jr, 'the jolly-roger service');
    assert.equal(jr.medallion(w.being(p)).worn, true);
  });
});
