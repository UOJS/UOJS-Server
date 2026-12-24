import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { Artifact } from '../scripts/game/creatures/_paragon-artifacts.ts';
import { CHAMPION_LOOT } from '../scripts/game/features/champion-spawns/_artifacts.ts';
import { dressArtifact } from '../scripts/game/items/_artifacts.ts';
import { scheduleOf } from '../scripts/game/schedule/_api.ts';
import { creature } from '../src/scripting/index.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { scene, type Scene } from './support/scene.ts';

interface State {
  active: boolean;
  type: string;
  level: number;
  startLevel?: number;
  kills: number;
  out: number[];
  champion?: number;
  red: number[];
}

const FELUCCA = { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 } as const;

/** Felucca for the spawns; with a scene begun again by a restart, as it was kept. */
async function felucca(s: Scene = scene()) {
  // Felucca at its own size, without terrain: everywhere is open ground here.
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  // Every kind of creature the spawns call for, as skeletons will do here.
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
  await s.scripts.load(null);
  const spawns = s.world.services.get('champion-spawns') as unknown as {
    generate(): number;
    status(): { id: string; active: boolean }[];
  };
  const stateOf = (id: string): State =>
    s.world.scriptData.get('champion-spawns')?.get(`spawn:${id}`) as State;
  const set = (id: string, change: Partial<State>): void =>
    s.world.setScriptData('champion-spawns', `spawn:${id}`, { ...stateOf(id), ...change });
  return { s, spawns, stateOf, set };
}

describe('champion spawns', () => {
  test("ServUO's spawns are raised; one of each group runs, filling with its first rank; kills light red skulls", async () => {
    const { s, spawns, stateOf, set } = await felucca();
    assert.equal(
      spawns.generate(),
      17,
      'the dungeons and the lost lands of Felucca (Ilshenar has none before Age of Shadows)',
    );
    const running = spawns.status().filter((one) => one.active);
    assert.equal(running.length, 2, 'one of each group');
    const id = running[0]!.id;
    s.clock.advance(1_000);
    const state = stateOf(id);
    assert.ok(state.out.length >= 3, 'creatures about it');
    // Nine tenths of a level's kills light a red skull.
    const before = state.level;
    set(id, { kills: Math.ceil(256 * 0.9) });
    s.clock.advance(1_000);
    assert.equal(stateOf(id).level, before + 1);
    assert.equal(stateOf(id).red.length, before + 1, 'a skull for each');
  });

  test('at sixteen red skulls the champion comes; its death deals six scrolls of power on Felucca, its skull, and gold', async () => {
    const { s, spawns, stateOf, set } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    s.clock.advance(1_000);
    set(id, { level: 15, kills: 40 });
    s.clock.advance(1_000);
    const champion = s.world.mobiles.get(stateOf(id).champion ?? 0);
    assert.ok(champion, 'the champion has come');
    const hero = s.person(1, 'Hero', champion.x + 1, champion.y);
    s.world.relocate(hero, { x: champion.x + 1, y: champion.y, z: champion.z, map: 0 });
    s.combat.kill(champion, hero);
    const pack = s.world.items.childrenOf(s.world.items.equippedOn(hero.serial, 21)!.serial);
    assert.equal(pack.filter((item) => item.data?.kind === 'power scroll').length, 6);
    assert.equal(pack.filter((item) => item.data?.kind === 'champion skull').length, 1);
    s.clock.advance(13_000);
    assert.ok(
      [...s.world.items.all()].filter(
        (item) => item.itemId === 0x0eed && item.place.kind === 'world',
      ).length >= 50,
      'a shower of gold',
    );
    assert.equal(stateOf(id).active, false, 'it rests');
    // A scroll of power read raises the cap.
    const scroll = pack.find((item) => item.data?.kind === 'power scroll')!;
    const skill = String(scroll.data?.props?.['skill']);
    s.scripts.use(hero, scroll);
    assert.ok(s.scripts.being(hero).skillCap(skill) > 100);
  });

  test("the first six champions' own artifacts: their hues, words, properties, resistances and durability", async () => {
    const { s } = await felucca();
    const hero = s.person(1, 'Hero', 1000, 1000);
    const being = s.scripts.being(hero);
    const expected: Record<
      string,
      {
        cliloc: number;
        graphic: number;
        hue: number;
        properties: Record<string, number>;
        total?: Record<string, number>;
        resists?: Record<string, number>;
        skills?: Record<string, number>;
      }
    > = {
      semidar: {
        cliloc: 1094917,
        graphic: 0x1413,
        hue: 0x26d,
        properties: { hitsBonus: 10, hitChance: 10, mageArmour: 1 },
        total: { physical: 18, fire: 18, cold: 17, poison: 18, energy: 16 },
      },
      mephitis: {
        cliloc: 1094915,
        graphic: 0x143e,
        hue: 0x2cb,
        properties: {
          spellChanneling: 1,
          swingSpeed: 20,
          damageIncrease: 50,
          hitLeechMana: 100,
          useBestSkill: 1,
        },
      },
      rikktor: {
        cliloc: 1094903,
        graphic: 0x1540,
        hue: 0x4f2,
        properties: { intBonus: 8, regenMana: 4, spellDamage: 10 },
        total: { physical: 0, fire: 5, cold: 9, poison: 20, energy: 20 },
      },
      barracoon: {
        cliloc: 1094892,
        graphic: 0x1401,
        hue: 0x117,
        properties: {
          spellChanneling: 1,
          hitChance: 5,
          defendChance: 5,
          damageIncrease: 35,
          hitPoisonArea: 20,
        },
        resists: { poison: 15 },
      },
      neira: {
        cliloc: 1094914,
        graphic: 0x144f,
        hue: 0x38f,
        properties: { regenHits: 3, mageArmour: 1 },
        total: { physical: 11, fire: 6, cold: 18, poison: 15, energy: 13 },
        skills: { 'Resisting Spells': 10 },
      },
    };
    const dress = (artifact: Artifact) => {
      const made = being.give(artifact.graphic, 1)!;
      dressArtifact(made, artifact);
      return made;
    };
    const totalOf = (made: Thing) => {
      const own = s.scripts.engine.resistsOf(made.graphic);
      const added = (made.data['resists'] as Record<string, number> | undefined) ?? {};
      return Object.fromEntries(
        ['physical', 'fire', 'cold', 'poison', 'energy'].map((kind) => [
          kind,
          (own?.[kind as 'physical'] ?? 0) + (added[kind] ?? 0),
        ]),
      );
    };
    for (const [champion, want] of Object.entries(expected)) {
      const unique = CHAMPION_LOOT[champion]!.unique!;
      assert.equal(unique.length, 1, champion);
      const made = dress(unique[0]!);
      assert.equal(made.graphic, want.graphic, champion);
      assert.equal(made.hue, want.hue, `${champion}'s hue`);
      assert.equal(made.data['cliloc'], want.cliloc, champion);
      assert.deepEqual(made.data['properties'], want.properties, champion);
      if (want.total) assert.deepEqual(totalOf(made), want.total, `${champion}'s resistances`);
      if (want.resists) assert.deepEqual(made.data['resists'], want.resists, champion);
      assert.deepEqual(made.data['skillBonuses'], want.skills, champion);
      assert.equal(made.data['maxHits'], 150, `${champion}'s durability`);
      assert.equal(made.data['artifact'], true);
    }
    // Lord Oaks' Orc Chieftain Helm: 30 hit points or 30% hit chance, never both.
    const helms = CHAMPION_LOOT['lord oaks']!.unique!;
    assert.equal(helms.length, 2);
    const bonuses: string[] = [];
    for (const helm of helms) {
      const made = dress(helm);
      assert.equal(made.graphic, 0x1f0b);
      assert.equal(made.hue, 0x2a3);
      assert.equal(made.data['cliloc'], 1094924);
      const props = made.data['properties'] as Record<string, number>;
      assert.equal(props['luck'], 100);
      assert.equal(props['regenHits'], 3);
      assert.equal((props['hitsBonus'] ?? 0) + (props['hitChance'] ?? 0), 30, 'one bonus of 30');
      bonuses.push(props['hitsBonus'] ? 'hits' : 'chance');
      assert.deepEqual(totalOf(made), { physical: 23, fire: 1, cold: 23, poison: 3, energy: 5 });
      assert.equal(made.data['maxHits'], 150);
    }
    assert.deepEqual(bonuses.sort(), ['chance', 'hits']);
  });

  test("the six skulls in the star room's braziers call up the Harrower; its first death is its true form, its second deals stat scrolls", async () => {
    const { s, spawns } = await felucca();
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        harrower: s.world.content.creatures['skeleton']!,
        trueharrower: s.world.content.creatures['skeleton']!,
        harrowertentacles: s.world.content.creatures['skeleton']!,
      },
    };
    spawns.generate();
    const state = (): {
      braziers: { serial: number; skull: string }[];
      harrower?: number;
      tentacles: number[];
      gate?: number;
    } => s.world.scriptData.get('harrower')?.get('state') as never;
    assert.equal(state().braziers.length, 6);
    const hero = s.person(1, 'Hero', 30, 30);
    for (const { serial, skull } of state().braziers) {
      const brazier = s.world.items.get(serial)!;
      const place = brazier.place as { x: number; y: number };
      s.world.relocate(hero, { x: place.x + 1, y: place.y, z: 1, map: 0 });
      const held = s.scripts.being(hero).give('champion skull', 1)!;
      held.set('skull', skull);
      s.scripts.use(hero, brazier);
      s.pick(hero, s.world.items.get(held.serial)!);
    }
    const first = s.world.mobiles.get(state().harrower!)!;
    assert.ok(first, 'the Harrower has risen');
    assert.ok(state().gate && s.world.items.get(state().gate!), 'its gate stands on the platform');
    // Hurt to the last, it rises again in its true form, with its tentacles.
    const harrower = s.scripts.being(first);
    harrower.damage(first.hits + 10, s.scripts.being(hero));
    const risen = s.world.mobiles.get(state().harrower!)!;
    assert.notEqual(risen.serial, first.serial, 'a new form');
    assert.ok(state().tentacles.length > 0, 'tentacles about it');
    s.combat.kill(risen, hero);
    const pack = s.world.items.equippedOn(hero.serial, 21)!;
    const scrolls = s.world.items
      .childrenOf(pack.serial)
      .filter(
        (item) =>
          item.data?.props?.['value'] !== undefined &&
          item.itemId === 0x14f0 &&
          Number(item.data.props['value']) >= 230,
      );
    assert.equal(scrolls.length, 16, 'sixteen stat scrolls to the only one who fought it');
    assert.equal(state().gate, undefined, 'its gate is gone');
  });

  test('a crash in the middle of a spawn: its creatures, its dead and its progress are as they were, only where they stood may lag', async () => {
    const { s, spawns, stateOf } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    s.clock.advance(3_000);
    const store = SqliteStore.open(':memory:');
    store.flush(s.world);
    const [first, second] = stateOf(id).out.map((serial) => s.world.mobiles.get(serial)!);
    assert.ok(first && second);
    s.world.relocate(second, { map: 0, x: second.x + 1, y: second.y, z: second.z }, true);
    const hero = s.person(1, 'Hero', first.x + 1, first.y);
    s.world.relocate(hero, { map: 0, x: first.x + 1, y: first.y, z: first.z });
    s.combat.kill(first, hero);
    s.clock.advance(1_000);
    // The save of every second, and then the crash.
    store.flush(s.world);
    const after = new World([FELUCCA]);
    store.load(after);
    const kept = after.scriptData.get('champion-spawns')?.get(`spawn:${id}`) as State;
    assert.deepEqual(kept, stateOf(id), 'the spawn as it was at the crash');
    const creatures = new Set(after.savedCreatures?.map((one) => one.serial));
    assert.equal(creatures.has(first.serial), false, 'the dead stay dead');
    assert.deepEqual(
      kept.out.filter((serial) => !creatures.has(serial)),
      [],
      'and every one it counts is there',
    );
    store.close();
  });

  test('over a restart the Harrower in his true form and his tentacles are kept: none made again, the fight goes on', async () => {
    // Its kinds the scene's own, there again as it starts, as the server's kinds are.
    const fresh = scene([FELUCCA]);
    for (const key of ['harrower', 'trueharrower', 'harrowertentacles'])
      fresh.scripts.builtin(
        creature(key, { name: key, bodies: [50], hits: [100, 100], damage: [1, 2] }),
      );
    const { s, spawns } = await felucca(fresh);
    spawns.generate();
    const state = (
      of = s,
    ): { braziers: { serial: number; skull: string }[]; harrower?: number; tentacles: number[] } =>
      of.world.scriptData.get('harrower')?.get('state') as never;
    const hero = s.person(1, 'Hero', 30, 30);
    for (const { serial, skull } of state().braziers) {
      const brazier = s.world.items.get(serial)!;
      const place = brazier.place as { x: number; y: number };
      s.world.relocate(hero, { x: place.x + 1, y: place.y, z: 1, map: 0 });
      const held = s.scripts.being(hero).give('champion skull', 1)!;
      held.set('skull', skull);
      s.scripts.use(hero, brazier);
      s.pick(hero, s.world.items.get(held.serial)!);
    }
    const first = s.world.mobiles.get(state().harrower!)!;
    s.scripts.being(first).damage(first.hits + 10, s.scripts.being(hero));
    const risen = state().harrower!;
    const tentacles = [...state().tentacles];
    assert.ok(tentacles.length > 0);

    const again = s.restart();
    const after = await felucca(again);
    after.s.clock.advance(6_000);
    assert.equal(state(again).harrower, risen, 'the same Harrower');
    assert.deepEqual(state(again).tentacles, tentacles, 'the same tentacles');
    const of = (kind: string): number =>
      [...again.world.mobiles.values()].filter((m) => m.npc?.kind === kind && !m.dead).length;
    assert.equal(of('trueharrower'), 1, 'in his true form, and one only');
    assert.equal(of('harrower'), 0, 'not risen again in his first');
    assert.equal(of('harrowertentacles'), tentacles.length, 'no tentacle orphaned or doubled');
    // His death is his true one still: the tentacles die with him.
    const hero2 = again.person(2, 'Hero', 30, 30);
    again.combat.kill(again.world.mobiles.get(risen)!, hero2);
    assert.equal(of('harrowertentacles'), 0);
    assert.equal(state(again).harrower, undefined);
  });

  test("the Harrower's stat scrolls and title go to the fallen who fought him too; the artifact to the living", async () => {
    const { s, spawns } = await felucca();
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        harrower: s.world.content.creatures['skeleton']!,
        trueharrower: s.world.content.creatures['skeleton']!,
        harrowertentacles: s.world.content.creatures['skeleton']!,
      },
    };
    spawns.generate();
    const state = (): { braziers: { serial: number; skull: string }[]; harrower?: number } =>
      s.world.scriptData.get('harrower')?.get('state') as never;
    const hero = s.person(1, 'Hero', 30, 30);
    for (const { serial, skull } of state().braziers) {
      const brazier = s.world.items.get(serial)!;
      const place = brazier.place as { x: number; y: number };
      s.world.relocate(hero, { x: place.x + 1, y: place.y, z: 1, map: 0 });
      const held = s.scripts.being(hero).give('champion skull', 1)!;
      held.set('skull', skull);
      s.scripts.use(hero, brazier);
      s.pick(hero, s.world.items.get(held.serial)!);
    }
    const first = s.world.mobiles.get(state().harrower!)!;
    s.scripts.being(first).damage(first.hits + 10, s.scripts.being(hero));
    const risen = s.world.mobiles.get(state().harrower!)!;
    // Another fought him and fell.
    const fallen = s.person(2, 'Fallen', risen.x + 1, risen.y);
    s.world.relocate(fallen, { x: risen.x + 1, y: risen.y, z: risen.z, map: 0 });
    // He struck first: what counts is the harm done him, not whose quarrel it is.
    s.scripts.being(fallen).damage(1, s.scripts.being(risen));
    s.scripts.being(risen).damage(Math.trunc(risen.hits * 0.6), s.scripts.being(fallen));
    s.combat.kill(fallen);
    s.combat.kill(risen, hero);
    const scrollsOf = (m: typeof hero): number =>
      s.scripts
        .being(m)
        .pack!.contents()
        .filter((one) => one.kind === 'stat cap scroll').length;
    assert.equal(scrollsOf(hero) + scrollsOf(fallen), 16, 'sixteen between them');
    assert.ok(scrollsOf(fallen) > 0, 'the fallen are dealt theirs, into their pack');
  });

  test('a spawn: no recall, gate, mark or Sacred Journey out of it; no recall or gate into it; teleporting is free', async () => {
    const { s, spawns } = await felucca();
    spawns.generate();
    const champions = s.world.services.get('champion-spawns') as unknown as {
      travelForbidden(
        how: string,
        spot: { map: number; x: number; y: number; z: number },
      ): string | undefined;
    };
    const inside = { map: 0, x: 5814, y: 1350, z: 2 }; // the Fire spawn
    const outside = { map: 0, x: 5814 + 200, y: 1350, z: 2 };
    for (const how of ['recallTo', 'gateTo'])
      assert.equal(champions.travelForbidden(how, inside), 'You are not allowed to travel there.');
    for (const how of ['recallFrom', 'gateFrom', 'mark'])
      assert.equal(champions.travelForbidden(how, inside), 'Thy spell doth not appear to work...');
    assert.equal(champions.travelForbidden('teleportTo', inside), undefined);
    assert.equal(champions.travelForbidden('recallTo', outside), undefined);
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { ...inside });
    assert.ok(s.world.forbidden?.('cast', hero, 'Sacred Journey'), 'no Sacred Journey from inside');
    s.world.relocate(hero, { ...outside });
    assert.equal(s.world.forbidden?.('cast', hero, 'Sacred Journey'), undefined);
  });

  test('on Felucca from High Seas: one who comes back into the game inside a spawn is sent to a shrine; a ghost with no body cannot walk in', async () => {
    for (const era of ['hs', 'ml'] as const) {
      const { s, spawns } = await felucca();
      s.world.setEra(era, { by: 'a test', backup: null });
      spawns.generate();
      const inside = { map: 0, x: 5814, y: 1350, z: 2 };
      const hero = s.person(1, 'Hero', 30, 30);
      s.world.relocate(hero, { ...inside });
      // Back into the game where they left it.
      s.world.events.emit('player.enter', { serial: hero.serial, name: hero.name, account: '' });
      const moved = hero.x !== inside.x || hero.y !== inside.y;
      assert.equal(moved, era === 'hs', `${era}: sent away`);
      // A ghost whose body is gone, at the edge, is kept out; staff are not asked.
      const ghost = s.person(3, 'Ghost', 30, 30);
      s.world.relocate(ghost, { map: 0, x: 5814 + 51, y: 1350, z: 2 });
      s.combat.kill(ghost);
      for (const thing of s.scripts.engine.corpses()) thing.remove();
      const barred = s.world.forbidden?.('step', ghost, { map: 0, x: 5814 + 50, y: 1350, z: 2 });
      assert.equal(barred !== undefined, era === 'hs', `${era}: a ghost kept out`);
    }
  });

  test("Valor used on a running spawn's idol moves it on a level, once; killing its creatures earns Valor", async () => {
    const { s, spawns, stateOf, set } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    const virtues = s.world.services.get('virtues') as unknown as {
      award(who: unknown, virtue: string, amount: number): boolean;
      points(who: unknown, virtue: string): number;
    };
    const hero = s.person(1, 'Hero', 30, 30);
    const being = s.scripts.being(hero);
    virtues.award(being, 'valor', 3000);
    const before = stateOf(id).level;
    const idol = (stateOf(id) as unknown as { fixtures: number[] }).fixtures
      .map((serial) => s.world.items.get(serial)!)
      .find((item) => item.itemId === 0x1f18)!;
    // Within the reach of Valor's cursor.
    const near = idol.place as { x: number; y: number; z: number };
    s.world.relocate(hero, { map: 0, x: near.x + 2, y: near.y, z: near.z });
    s.world.virtueRequest?.(hero, hero.serial, 112, []);
    s.pick(hero, idol);
    assert.equal(stateOf(id).level, before + 1, 'a level on');
    assert.equal(virtues.points(being, 'valor'), 500, 'Valor spent');
    s.world.virtueRequest?.(hero, hero.serial, 112, []);
    s.pick(hero, idol);
    assert.equal(s.clilocs(hero).at(-1), 1054038, 'already challenged');
    // At rest, the last run's challenge is behind it: a Knight may start it.
    set(id, { active: false });
    s.world.virtueRequest?.(hero, hero.serial, 112, []);
    s.pick(hero, idol);
    assert.equal(s.clilocs(hero).at(-1), 1054036, 'only a Knight');
    assert.equal(stateOf(id).active, false);
    virtues.award(being, 'valor', 25_000);
    const had = virtues.points(being, 'valor');
    s.world.virtueRequest?.(hero, hero.serial, 112, []);
    s.pick(hero, idol);
    assert.equal(stateOf(id).active, true, 'started again');
    assert.equal(had - virtues.points(being, 'valor'), 11_000);
  });
});

describe('champion spawns over a restart, and with nobody left standing', () => {
  interface Timed {
    expires: number;
    restartAt?: number;
    restarts: boolean;
  }

  test("a spawn's times are the wall clock's; one kept by a clock that began again at a restart costs nothing and holds nothing up", async () => {
    const { s, spawns, stateOf, set } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    const timed = (): Timed => stateOf(id) as unknown as Timed;
    s.clock.advance(1_000);
    assert.ok(timed().expires > Date.now() / 1000, 'ten minutes on, by the wall clock');
    // A time of the clock that began again: the count is kept, and the ten minutes begin now.
    set(id, { level: 3, kills: 10, expires: 700, startLevel: 0 } as Partial<State>);
    s.clock.advance(1_000);
    assert.equal(stateOf(id).level, 3);
    assert.equal(stateOf(id).kills, 10, 'nothing lost');
    assert.ok(timed().expires > Date.now() / 1000);
    // Ten minutes gone by the wall clock: the count is lost, and a level with it.
    set(id, { expires: Date.now() / 1000 - 1 } as Partial<State>);
    s.clock.advance(1_000);
    assert.equal(stateOf(id).kills, 0);
    assert.equal(stateOf(id).level, 2);
    // The red skulls it started with are never lost so.
    set(id, { startLevel: 2, expires: Date.now() / 1000 - 1 } as Partial<State>);
    s.clock.advance(1_000);
    assert.equal(stateOf(id).level, 2, 'not below where it started');
    // At rest with such a time to start again by: it starts.
    set(id, { active: false, restartAt: 900, restarts: true } as Partial<State>);
    s.clock.advance(1_000);
    assert.equal(stateOf(id).active, true, 'it runs again');
    assert.equal(timed().restartAt, undefined);
  });

  test('a champion gone from the world without dying is called up again', async () => {
    const { s, spawns, stateOf, set } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    s.clock.advance(1_000);
    set(id, { level: 15, kills: 40 });
    s.clock.advance(1_000);
    const first = stateOf(id).champion!;
    s.world.remove(s.world.mobiles.get(first)!);
    s.clock.advance(1_000);
    const again = stateOf(id).champion;
    assert.ok(again !== undefined && again !== first, 'another');
    assert.ok(s.world.mobiles.get(again), 'it stands');
    assert.equal(stateOf(id).active, true);
  });

  test('a champion that falls with its only foe dead gives that ghost its skull, and the spawn rests', async () => {
    const { s, spawns, stateOf, set } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    s.clock.advance(1_000);
    set(id, { level: 15, kills: 40 });
    s.clock.advance(1_000);
    const champion = s.world.mobiles.get(stateOf(id).champion ?? 0)!;
    const hero = s.person(1, 'Hero', champion.x + 1, champion.y);
    s.world.relocate(hero, { x: champion.x + 1, y: champion.y, z: champion.z, map: 0 });
    // It struck first, and they fought back.
    s.scripts.being(hero).damage(1, s.scripts.being(champion));
    s.scripts.being(champion).damage(5, s.scripts.being(hero));
    s.combat.kill(hero);
    s.combat.kill(champion);
    assert.equal(stateOf(id).active, false, 'it rests');
    assert.equal(stateOf(id).champion, undefined);
    assert.ok(
      s.scripts
        .being(hero)
        .pack!.contents()
        .some((one) => one.kind === 'champion skull'),
      "its skull in the fallen fighter's pack",
    );
  });

  test('a champion that falls with nobody having fought it leaves its skull where it fell', async () => {
    const { s, spawns, stateOf, set } = await felucca();
    spawns.generate();
    const id = spawns.status().find((one) => one.active)!.id;
    s.clock.advance(1_000);
    set(id, { level: 15, kills: 40 });
    s.clock.advance(1_000);
    const champion = s.world.mobiles.get(stateOf(id).champion ?? 0)!;
    s.combat.kill(champion);
    assert.ok(
      [...s.world.items.all()].some(
        (item) => item.data?.kind === 'champion skull' && item.place.kind === 'world',
      ),
      'its skull lies there',
    );
  });

  test("the day's choice is made as the shard's day turns, once, in its time zone; and as the server comes back", async () => {
    const real = Date.now;
    const HOUR = 3_600_000;
    const DAY = 86_400_000;
    const DEC_1 = Date.UTC(2026, 11, 1);
    const today = Math.floor(DEC_1 / DAY);
    try {
      Date.now = () => DEC_1 + 12 * HOUR;
      const { s, spawns } = await felucca();
      spawns.generate();
      const chosen = (sc = s) =>
        sc.world.scriptData.get('champion-spawns')?.get('chosen') as { day: number; ids: string[] };
      const tick = (at: number, sc = s): void => {
        Date.now = () => at;
        sc.clock.advance(1_000);
      };
      assert.equal(chosen().day, today, "the day's number, as it was before the calendar");
      // In New York, the day turns five hours after UTC's.
      s.scripts.setSetting('system:schedule', 'timeZone', 'America/New_York');
      tick(DEC_1 + 12 * HOUR + 1_000);
      const job = scheduleOf(s.scripts.engine)!
        .jobs()
        .find((one) => one.name === 'champion spawns daily choice')!;
      assert.equal(job.next, (DEC_1 + DAY + 5 * HOUR) / 1000, "next at New York's midnight");
      tick(DEC_1 + DAY + 1_000);
      assert.equal(chosen().day, today, "UTC's midnight: still the 1st in New York");
      tick(DEC_1 + DAY + 5 * HOUR + 1_000);
      assert.equal(chosen().day, today + 1, "New York's midnight: the 2nd's choice");
      // Made once: marked, it is not made again that day.
      s.world.setScriptData('champion-spawns', 'chosen', { day: today + 1, ids: ['marked'] });
      tick(DEC_1 + DAY + 5 * HOUR + 60_000);
      tick(DEC_1 + 2 * DAY + 4 * HOUR);
      assert.deepEqual(chosen().ids, ['marked']);
      // Down over two midnights: made once as it comes back, for the day it is.
      Date.now = () => DEC_1 + 3 * DAY + 10 * HOUR;
      const again = s.restart();
      await again.scripts.load(null);
      tick(DEC_1 + 3 * DAY + 10 * HOUR, again);
      assert.equal(chosen(again).day, today + 3);
      assert.equal(chosen(again).ids.length, 2, 'one of each group');
    } finally {
      Date.now = real;
    }
  });
});
