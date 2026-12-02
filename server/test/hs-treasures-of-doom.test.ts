import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  CAREY,
  PLAQUE,
  PLAQUE_TO,
  REWARDS,
  artifactChance,
  countGain,
  inSeason,
} from '../scripts/game/features/treasures-of-doom/_data.ts';
import type { DoomStatus } from '../scripts/game/features/treasures-of-doom/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The Treasures of Doom (High Seas, Publish 87, 21 October 2014): the event's
 * setting and season, the research camp and what it places, Artifacts of
 * Doom from Doom's creatures, Carey's turn-ins and rewards, the rewards
 * themselves, the ancient clay vases and parchment, the prophetic
 * manuscript, the plaque's word and the monastery.
 *
 * On a bare Malas the size of the real one, with no terrain.
 */

const MALAS = 3;
const IN_DOOM = { x: 400, y: 150 };
const IN_GAUNTLET = { x: 400, y: 400 };
const INSCRIPTION = 23;

interface Service {
  running(): boolean;
  status(): DoomStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  giveArtifact(to: Being, budget: number): Thing | undefined;
  isArtifact(thing: Thing): boolean;
  turnIn(carey: Being, by: Being): void;
  claim(by: Being, key: string): Thing | undefined;
  describe(saved: Readonly<Record<string, unknown>>): { points: number; count: number };
  menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
  beingTooltip(who: Being): readonly { cliloc: number }[];
  travelForbidden(how: string, spot: { map?: number; x: number; y: number }): string | undefined;
  carve(by: Being, thing: Thing): boolean;
  stolen(thing: Thing, by: Being): boolean;
  usePlaque(plaque: Thing, by: Being): void;
  useTincture(tincture: Thing, by: Being): void;
  useRing(ring: Thing, by: Being): void;
  useDeed(deed: Thing, by: Being): void;
}

const MANUSCRIPT: Record<string, CraftTrade> = {
  Inscription: {
    skill: INSCRIPTION,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'prophetic manuscript',
        graphic: 4030,
        group: 'Other',
        skill: [90, 115],
        needs: [
          { label: 'ancient parchment', graphics: [0x2269], amount: 10 },
          { label: 'antique documents kit', graphics: [0x1ebb], amount: 1 },
          { label: 'wood pulp', graphics: [0x103d], amount: 10 },
          { label: 'beeswax', graphics: [0x1422], amount: 5 },
        ],
        since: 'hs',
      },
    ],
  },
};

async function world(running: 'off' | 'on' = 'on', era: EraKey = 'hs') {
  const s = scene();
  s.world.maps.set(MALAS, {
    ...s.world.map(0),
    id: MALAS,
    name: 'Malas',
    width: 2560,
    height: 2048,
    tiles: undefined,
  });
  // The test's content has few creatures: the camp's people stand on a skeleton's numbers, which their scripts lay theirs over.
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...Object.fromEntries(
        ['carey', 'elizabeth', 'owain'].map((kind) => [
          kind,
          s.world.content.creatures['skeleton']!,
        ]),
      ),
      ...s.world.content.creatures,
      famedbeast: { ...s.world.content.creatures['skeleton']!, fame: 24000 },
    },
    crafts: { ...s.world.content.crafts, ...MANUSCRIPT },
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this system's own scripts are asked to load cleanly: others are being worked on beside it.
  assert.deepEqual(
    s.scripts.errors.filter((one) => /doom|carey|elizabeth|owain/i.test(String(one.where))),
    [],
  );
  if (running === 'on') s.scripts.setSetting('system:treasures-of-doom', 'running', 'on');
  s.clock.advance(4000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = (): Service => s.world.services.get('treasures-of-doom') as unknown as Service;
  const at = (m: Mobile, spot: { x: number; y: number; z?: number }): void =>
    void s.world.relocate(m, { map: MALAS, x: spot.x, y: spot.y, z: spot.z ?? 0 });
  const spawn = (kind: string, spot: { x: number; y: number }): Creature => {
    const made = s.scripts.engine.makeCreature(kind, { map: MALAS, ...spot, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const find = (kind: string): Being | undefined =>
    s.scripts.engine
      .beingsNear({ map: MALAS, x: CAREY.x, y: CAREY.y }, 20)
      .find((one) => one.kind === kind);
  const thingOf = (kind: string): Thing | undefined =>
    [...s.world.items.all()].map((item) => s.scripts.thing(item)).find((one) => one.kind === kind);
  return { s, being, service, at, spawn, press, pack, find, thingOf };
}

describe('the Treasures of Doom: its sums and season', () => {
  test('the count is half the fame, more by luck, half again for one hidden; the chance grows by it', () => {
    assert.equal(countGain(24000, 0, false), 12000);
    assert.equal(countGain(24000, 400, false), 14400);
    assert.equal(countGain(24000, 400, true), 7200);
    assert.ok(artifactChance(0) < 0.001);
    assert.ok(artifactChance(720_000) >= 1);
  });

  test('in season from 21 October to 6 December, as it first ran', () => {
    assert.equal(inSeason(new Date(Date.UTC(2014, 9, 20))), false);
    assert.equal(inSeason(new Date(Date.UTC(2014, 9, 21))), true);
    assert.equal(inSeason(new Date(Date.UTC(2014, 11, 6))), true);
    assert.equal(inSeason(new Date(Date.UTC(2014, 11, 7))), false);
    assert.equal(inSeason(new Date(Date.UTC(2015, 6, 1))), false);
  });
});

describe('the Treasures of Doom: the event and the camp', () => {
  test('off by default: nothing stands, and Doom gives no artifacts', async () => {
    const { s, service, being, at, spawn, pack } = await world('off');
    assert.equal(service().running(), false);
    assert.equal(service().status().placed, false);
    assert.equal(service().status().setting, 'off');
    const hero = s.person(1, 'Hero', 10, 10);
    at(hero, IN_DOOM);
    withLuck(0, () => spawn('famedbeast', { x: IN_DOOM.x + 1, y: IN_DOOM.y }).slay(being(hero)));
    assert.equal(service().describe(being(hero).saved).count, 0);
    assert.equal(pack(hero).filter((one) => service().isArtifact(one)).length, 0);
    assert.ok('error' in (service().staff('place') as object));
  });

  test('not before High Seas', async () => {
    const { s } = await world('off', 'sa');
    assert.equal(s.world.services.get('treasures-of-doom'), undefined);
  });

  test('turned on, the camp, the monastery and three vases stand; turned off, they go', async () => {
    const { s, service, find, thingOf } = await world('on');
    const status = service().status();
    assert.equal(status.running, true);
    assert.equal(status.placed, true);
    assert.equal(status.carey, true);
    assert.equal(status.elizabeth, true);
    assert.equal(status.owain, true);
    assert.equal(status.vases.length, 3);
    for (const vase of status.vases)
      assert.ok(vase.x >= 257 && vase.x < 506 && vase.y >= 5 && vase.y < 262);
    assert.ok(thingOf('doom plaque') && thingOf('doom sign') && thingOf('doom monastery moongate'));
    assert.ok(find('carey'));
    assert.ok(s.events.some((e) => e.type === 'treasures-of-doom.placed'));
    s.scripts.setSetting('system:treasures-of-doom', 'running', 'off');
    s.clock.advance(61_000);
    const after = service().status();
    assert.equal(after.placed, false);
    assert.equal(after.carey, false);
    assert.equal(after.vases.length, 0);
    assert.ok(s.events.some((e) => e.type === 'treasures-of-doom.removed'));
  });
});

describe('Artifacts of Doom', () => {
  test('a kill in Doom or its Gauntlet adds to the count; when the chance comes, an Artifact of Doom and the count begins again', async () => {
    const { s, being, service, at, spawn, pack } = await world();
    const slayer = s.person(1, 'Slayer', 10, 10);
    at(slayer, IN_DOOM);
    const foe = spawn('famedbeast', { x: IN_DOOM.x + 1, y: IN_DOOM.y });
    const fame = foe.natural?.fame ?? 0;
    assert.ok(fame > 0);
    withLuck(0.99, () => foe.slay(being(slayer)));
    assert.equal(service().describe(being(slayer).saved).count, countGain(fame, 0, false));
    at(slayer, IN_GAUNTLET);
    withLuck(0.99, () =>
      spawn('famedbeast', { x: IN_GAUNTLET.x + 1, y: IN_GAUNTLET.y }).slay(being(slayer)),
    );
    assert.equal(service().describe(being(slayer).saved).count, 2 * countGain(fame, 0, false));
    // Outside Doom nothing is counted.
    at(slayer, { x: 1000, y: 1000 });
    withLuck(0.99, () => spawn('famedbeast', { x: 1001, y: 1000 }).slay(being(slayer)));
    assert.equal(service().describe(being(slayer).saved).count, 2 * countGain(fame, 0, false));
    // The chance comes.
    at(slayer, IN_DOOM);
    withLuck(0, () => spawn('famedbeast', { x: IN_DOOM.x + 2, y: IN_DOOM.y }).slay(being(slayer)));
    const found = pack(slayer).find((thing) => service().isArtifact(thing));
    assert.ok(found, 'an Artifact of Doom in the pack');
    assert.equal(found.hue, 2301);
    assert.deepEqual(found.data['nameLine'], { cliloc: 1155589, args: `#${found.label}` });
    assert.ok(s.clilocs(slayer).includes(1155588));
    assert.equal(service().describe(being(slayer).saved).count, 0);
    assert.ok(s.events.some((e) => e.type === 'treasures-of-doom.artifact'));
  });

  test('one hidden earns half', async () => {
    const { s, being, service, at, spawn } = await world();
    const slayer = s.person(1, 'Slayer', 10, 10);
    at(slayer, IN_DOOM);
    const foe = spawn('famedbeast', { x: IN_DOOM.x + 1, y: IN_DOOM.y });
    const fame = foe.natural?.fame ?? 0;
    slayer.hidden = true;
    withLuck(0.99, () => foe.slay(being(slayer)));
    assert.equal(service().describe(being(slayer).saved).count, countGain(fame, 0, true));
  });
});

describe('Carey the Researcher', () => {
  test('her tooltip and menu; artifacts turned in a point each', async () => {
    const { s, being, service, at, find, press, pack } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    at(hero, { x: CAREY.x + 1, y: CAREY.y });
    const carey = find('carey')!;
    assert.deepEqual(service().beingTooltip(carey), [{ cliloc: 1155594 }]);
    const menu = service().menu(being(hero), carey);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1155595, 1155593],
    );
    menu[0]!.run();
    assert.ok(s.clilocs(hero).includes(1155591), 'nothing to turn in: she says so');
    for (let i = 0; i < 2; i++) withLuck(0.5, () => service().giveArtifact(being(hero), 300));
    service().turnIn(carey, being(hero));
    press(hero, 1);
    assert.equal(service().describe(being(hero).saved).points, 1);
    assert.ok(s.clilocs(hero).includes(1155590));
    press(hero, 1);
    assert.equal(service().describe(being(hero).saved).points, 2);
    assert.equal(pack(hero).filter((one) => service().isArtifact(one)).length, 0);
    assert.ok(s.events.some((e) => e.type === 'treasures-of-doom.turned-in'));
  });

  test("rewards are paid for only once they are in the pack; a lantern bears its owner's name", async () => {
    const { s, being, service, at } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    at(hero, { x: CAREY.x + 1, y: CAREY.y });
    assert.equal(service().claim(being(hero), 'lantern of light'), undefined);
    assert.ok(s.clilocs(hero).includes(1073122));
    service().staff('points', { serial: hero.serial, points: 35 });
    const lantern = service().claim(being(hero), 'lantern of light');
    assert.ok(lantern);
    assert.deepEqual(lantern.data['nameLine'], { cliloc: 1155597, args: 'Hero' });
    assert.equal(service().describe(being(hero).saved).points, 5);
    assert.ok(s.clilocs(hero).includes(1073621));
    assert.ok(s.events.some((e) => e.type === 'treasures-of-doom.reward'));
    // A pack too full: nothing given, nothing taken.
    service().staff('points', { serial: hero.serial, points: 100 });
    const pack = being(hero).pack!;
    while (pack.fits(0x1f09, 1)) pack.add(0x0f7a, 1, { apart: true });
    assert.equal(service().claim(being(hero), 'sterling silver ring'), undefined);
    assert.ok(s.clilocs(hero).includes(1074361));
    assert.equal(service().describe(being(hero).saved).points, 100);
  });

  test('the reward window lists every reward with its cost, and claims one when confirmed', async () => {
    const { s, being, service, at, find, press, pack } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    at(hero, { x: CAREY.x + 1, y: CAREY.y });
    service().staff('points', { serial: hero.serial, points: 50 });
    const settle = (): Promise<void> => new Promise((done) => setImmediate(done));
    service().menu(being(hero), find('carey')!)[1]!.run();
    // The third reward: the antique documents kit; then yes.
    press(hero, 3);
    await settle();
    press(hero, 1);
    await settle();
    assert.ok(pack(hero).some((one) => one.kind === 'antique documents kit'));
    assert.equal(service().describe(being(hero).saved).points, 40);
    assert.equal(REWARDS[2]!.key, 'antique documents kit');
  });
});

describe("the Treasures of Doom's rewards", () => {
  test('the arms, clothes and ring have their Publish 87 properties', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    const make = (key: string): Thing => {
      service().staff('reward', { serial: hero.serial, key });
      return being(hero)
        .pack!.contents()
        .find((one) => one.kind === key)!;
    };
    const crook = make('crook of humility');
    assert.deepEqual(crook.data['properties'], {
      spellChanneling: 1,
      intBonus: 10,
      damageIncrease: 20,
    });
    assert.deepEqual(crook.data['skillBonuses'], { Veterinary: 10 });
    assert.equal(crook.data['talismanSlayer'], 'wolf');
    assert.equal(crook.data['maxHits'], 255);
    const scepter = make('scepter of pride');
    assert.equal(scepter.data['slayer'], 'exorcism');
    assert.equal(scepter.data['slayer2'], 'silver');
    assert.deepEqual(scepter.data['properties'], {
      hitLeechStam: 70,
      hitLeechMana: 70,
      hitLeechHits: 70,
      swingSpeed: 30,
    });
    assert.deepEqual(make('cloak of light').data['properties'], {
      nightSight: 1,
      regenHits: 2,
      hitChance: 5,
    });
    assert.deepEqual(make('boots of escaping').data['properties'], { dexBonus: 4, regenStam: 1 });
    const ring = make('sterling silver ring');
    assert.deepEqual(ring.data['properties'], { regenHits: 3, regenMana: 5, damageIncrease: 75 });
    assert.deepEqual(ring.data['skillBonuses'], { Meditation: 20 });
    assert.ok(ring.ownTooltip.some((line) => line.cliloc === 1155609));
  });

  test("the ring's second skill bonus is chosen once", async () => {
    const { s, being, service, press } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    service().staff('reward', { serial: hero.serial, key: 'sterling silver ring' });
    const ring = being(hero)
      .pack!.contents()
      .find((one) => one.kind === 'sterling silver ring')!;
    const settle = (): Promise<void> => new Promise((done) => setImmediate(done));
    service().useRing(ring, being(hero));
    await settle();
    // The fourth of the fighting skills: Swordsmanship; then yes.
    press(hero, 4);
    await settle();
    press(hero, 1);
    await settle();
    assert.deepEqual(ring.data['skillBonuses'], { Meditation: 20, Swordsmanship: 20 });
    assert.equal(ring.data['ringSkill'], 'Swordsmanship');
    assert.ok(!ring.ownTooltip.some((line) => line.cliloc === 1155609));
  });

  test('a title deed bestows its title once', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    for (let i = 0; i < 2; i++)
      service().staff('reward', { serial: hero.serial, key: 'title 1155603' });
    const deeds = being(hero)
      .pack!.contents()
      .filter((one) => one.kind === 'doom reward title deed');
    assert.equal(deeds.length, 2);
    assert.ok(deeds[0]!.ownTooltip.some((line) => line.cliloc === 1114057));
    service().useDeed(deeds[0]!, being(hero));
    assert.deepEqual(being(hero).saved['rewardTitles'], [1155603]);
    assert.ok(s.clilocs(hero).includes(1155605));
    assert.equal(deeds[0]!.exists, false);
    service().useDeed(deeds[1]!, being(hero));
    assert.ok(s.clilocs(hero).includes(1073626));
    assert.equal(deeds[1]!.exists, true);
  });

  test('the Tincture of Silver gives a weapon an hour of silver slaying, once, and none to a slayer of two', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    const tinctures = [0, 1, 2].map(() =>
      being(hero).pack!.add('tincture of silver', 1, { apart: true })!,
    );
    const sword = being(hero).pack!.add('longsword', 1)!;
    service().useTincture(tinctures[0]!, being(hero));
    s.pick(hero, s.world.items.get(sword.serial)!);
    assert.equal(sword.data['slayer'], 'silver');
    assert.ok(s.clilocs(hero).includes(1155616));
    assert.equal(tinctures[0]!.exists, false);
    service().useTincture(tinctures[1]!, being(hero));
    s.pick(hero, s.world.items.get(sword.serial)!);
    assert.ok(s.clilocs(hero).includes(1155614));
    const double = being(hero).pack!.add('longsword', 1, { apart: true })!;
    double.set('slayer', 'repond');
    double.set('slayer2', 'reptilian death');
    service().useTincture(tinctures[2]!, being(hero));
    s.pick(hero, s.world.items.get(double.serial)!);
    assert.ok(s.clilocs(hero).includes(1155680));
    // The hour runs out.
    sword.set('tincture', { slot: 'slayer', until: Date.now() - 1 });
    s.clock.advance(61_000);
    assert.equal(sword.data['slayer'], undefined);
    assert.equal(sword.data['tincture'], undefined);
  });
});

describe('the vases, the parchment and the manuscript', () => {
  test('a vase stolen is the thief’s, and replaced a minute to three later; cut open, it shatters, half the time leaving parchment', async () => {
    const { s, being, service, at, pack } = await world();
    const thief = s.person(1, 'Thief', 10, 10);
    const [first] = service().status().vases;
    assert.ok(first);
    at(thief, { x: first.x + 1, y: first.y });
    const vase = s.scripts.thing(s.world.items.get(first.serial)!);
    assert.equal(vase.data['stealAtAnySkill'], true);
    assert.equal(service().stolen(vase, being(thief)), true);
    assert.ok(vase.isWithin(being(thief).pack!));
    assert.ok(s.clilocs(thief).includes(1155626));
    assert.equal(service().status().vases.length, 2);
    assert.ok(service().status().nextVase);
    // Staff lay what is missing at once.
    service().staff('vases');
    assert.equal(service().status().vases.length, 3);
    // Cut open: half the time parchment.
    withLuck(0.4, () => assert.equal(service().carve(being(thief), vase), true));
    assert.equal(vase.exists, false);
    assert.ok(s.clilocs(thief).includes(1155629));
    assert.ok(pack(thief).some((one) => one.kind === 'ancient parchment'));
  });

  test('a prophetic manuscript of ten parchment, ten pulp, five wax and the kit; a failure keeps the kit', async () => {
    const { s, being } = await world();
    const scribe = s.person(1, 'Scribe', 10, 10, { [INSCRIPTION]: 100 });
    const me = being(scribe);
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly { label: string }[];
      make(by: Being, tool: Thing, trade: string, recipe: unknown): void;
    };
    const recipe = crafting
      .recipes('Inscription')
      .find((one) => one.label === 'prophetic manuscript');
    assert.ok(recipe, 'a scribe knows the manuscript');
    const pen = me.pack!.add(0x0fbf, 1)!;
    pen.set('uses', 50);
    const stock = (): void => {
      me.pack!.add('ancient parchment', 10);
      me.pack!.add('wood pulp', 10);
      me.pack!.add('beeswax', 5);
    };
    stock();
    me.pack!.add('antique documents kit', 1);
    const count = (kind: string): number =>
      me
        .pack!.contents()
        .filter((one) => one.kind === kind)
        .reduce((n, one) => n + one.amount, 0);
    // Failing: some of the rest is lost, the kit never.
    withLuck(0.999, () => {
      crafting.make(me, pen, 'Inscription', recipe);
      s.clock.advance(3000);
    });
    assert.equal(count('antique documents kit'), 1);
    assert.ok(count('ancient parchment') < 10);
    // Stocked again, it comes off.
    stock();
    withLuck(0, () => {
      crafting.make(me, pen, 'Inscription', recipe);
      s.clock.advance(3000);
    });
    const made = me.pack!.contents().find((one) => one.kind === 'prophetic manuscript');
    assert.ok(made, 'a manuscript');
    assert.equal(made.data['index'], 0);
    assert.ok(made.ownTooltip.some((line) => line.cliloc === 1155638));
    assert.equal(count('antique documents kit'), 0);
  });
});

describe('the plaque and the monastery', () => {
  test("the plaque's word takes one into the monastery, anything else nothing; magic carries no one in or out", async () => {
    const { s, being, service, at, thingOf } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    at(hero, { x: PLAQUE.x + 1, y: PLAQUE.y });
    const plaque = thingOf('doom plaque');
    assert.ok(plaque, 'the plaque stands');
    const type = (text: string): void => {
      const asked = hero.promptRequest;
      assert.ok(asked);
      answerPrompt(hero, hero.serial, asked.id, true, text);
    };
    service().usePlaque(plaque, being(hero));
    type('mondain');
    assert.ok(s.clilocs(hero).includes(1155663));
    service().usePlaque(plaque, being(hero));
    type('Wolfgang');
    assert.deepEqual([hero.x, hero.y], [PLAQUE_TO.x, PLAQUE_TO.y]);
    const rule = service();
    assert.ok(rule.travelForbidden('recallFrom', { map: MALAS, x: 80, y: 220 }));
    assert.ok(rule.travelForbidden('gateTo', { map: MALAS, x: 80, y: 220 }));
    assert.equal(rule.travelForbidden('teleportTo', { map: MALAS, x: 80, y: 220 }), undefined);
    assert.equal(rule.travelForbidden('recallFrom', { map: MALAS, x: 400, y: 150 }), undefined);
  });

  test('Elizabeth and Owain tell their stories; Detect Hidden reveals what is on the sign', async () => {
    const { s, being, at, find, thingOf } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    const elizabeth = find('elizabeth')!;
    at(hero, { x: elizabeth.x + 1, y: elizabeth.y });
    s.scripts.usedCreature(hero, s.world.mobiles.get(elizabeth.serial)!);
    assert.ok(
      [...hero.gumps.values()].some((g) => g.typeId === 0x507a),
      'her story is open',
    );
    const sign = thingOf('doom sign')!;
    at(hero, { x: sign.spot!.x + 1, y: sign.spot!.y });
    const service2 = s.world.services.get('treasures-of-doom') as unknown as {
      useSign(sign: Thing, by: Being): void;
      reveal(by: Being, at: { x: number; y: number }, range: number): number;
    };
    service2.useSign(sign, being(hero));
    assert.ok(
      [...hero.gumps.values()].some((g) => g.typeId === 0x507c),
      'the sign shows',
    );
    assert.equal(
      withLuck(0, () => service2.reveal(being(hero), sign.spot!, 3)),
      1,
    );
    assert.ok(s.clilocs(hero).includes(1155658));
    assert.deepEqual(sign.data['revealedTo'], [hero.serial]);
  });
});
