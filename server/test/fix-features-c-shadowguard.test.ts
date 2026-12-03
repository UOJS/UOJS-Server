import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  BALL,
  LOBBY,
  TOWERS,
  type EncounterType,
} from '../scripts/game/features/shadowguard/_data.ts';
import type { ShadowguardStatus } from '../scripts/game/features/shadowguard/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** Time of Legends' Shadowguard: the lobby, the queue, the six encounters, Minax's lieutenants and the artifacts. */

const KINDS = [
  'shadowguard pirate',
  'shanty the pirate',
  'ensorcelled armor',
  'lady minax',
  'anon',
  'ozymandias',
  'juonar',
  'virtuebane',
  'shadowguard greater dragon',
  'vile drake',
  'vile water elemental',
  'hurricane elemental',
  'vile treefellow',
  'elder gazer',
  'evil mage',
  'wisp',
  'minotaur captain',
  'daemon',
  'titan',
  'lesser hiryu',
  'elite ninja',
  'tsuki wolf',
  'skeletal dragon',
  'lich lord',
  'wailing banshee',
  'flesh golem',
].map((key) => key.replaceAll(' ', ''));

type Service = Record<string, (...args: never[]) => unknown> & {
  generate(): number;
  remove(): number;
  status(): ShadowguardStatus;
  reset(instance: number): boolean;
  progressOf(who: Being): EncounterType[];
  setProgress(who: Being, towers: readonly EncounterType[]): void;
  inUse(spot: { map?: number; x: number; y: number }): boolean;
};

const SMITH = SKILL_NAMES.indexOf('Blacksmithy');

async function world(era: EraKey = 'tol') {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Blacksmithy: { skill: SMITH, chanceAtMin: 0, recipes: [] } as unknown as CraftTrade,
    },
  } as typeof s.world.content;
  const wanted = new Set(KINDS);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const sg = () => s.world.services.get('shadowguard') as unknown as Service;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  let serial = 1;
  const player = (name: string, x = LOBBY[0] + 5, y = LOBBY[1] + 30, z = 25): Mobile => {
    const m = s.person(serial++, name, 60, 60, { [SMITH]: 100 });
    s.world.relocate(m, { map: 5, x, y, z });
    // Hardy enough to see an encounter through without dying of it, and still so when the most
    // hit points are worked out again (a curse cast on them works them out from strength).
    m.vitalMods.hits = 100_000 - (50 + Math.floor(m.str / 2));
    m.hitsMax = 100_000;
    m.hits = 100_000;
    return m;
  };
  const press = (m: Mobile, button: number): void => {
    const [id, open] = [...m.gumps.entries()].at(-1)!;
    answerGump(m, id, open.typeId, { button, switches: [], text: new Map() });
  };
  const ball = (): Thing => {
    const built = s.world.scriptData.get('shadowguard')?.get('built') as { ball: number };
    return thing(s.world.items.get(built.ball)!);
  };
  /** Uses the crystal ball from beside it and picks an encounter, as the client would. */
  const choose = (m: Mobile, type: EncounterType): void => {
    const at = { x: m.x, y: m.y, z: m.z };
    s.world.relocate(m, { map: 5, x: BALL[0] + 1, y: BALL[1], z: 25 });
    (sg()['useBall'] as (b: Thing, by: Being) => void)(ball(), being(m));
    s.world.relocate(m, { map: 5, ...at });
    press(m, ['bar', 'orchard', 'armory', 'fountain', 'belfry', 'roof'].indexOf(type) + 1);
  };
  const instance = (index: number) => sg().status().instances[index]!;
  const mobiles = (kind: string): Mobile[] =>
    [...s.world.mobiles.values()].filter(
      (m) => s.scripts.being(m).kind === kind.replaceAll(' ', ''),
    );
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one): one is Thing => one?.kind === kind);
  const kill = (m: Mobile, by: Mobile): void => {
    s.combat.kill(m, by);
    s.clock.advance(100);
  };
  const call = <T>(name: string, ...args: unknown[]): T =>
    (sg()[name] as unknown as (...a: unknown[]) => T)(...args);
  return {
    s,
    sg,
    being,
    thing,
    player,
    press,
    ball,
    choose,
    instance,
    mobiles,
    things,
    kill,
    call,
  };
}

/** Fixes to the Roof: the artifact for those with a right to the loot; each lieutenant's own helpers counted. */

const LIEUTENANTS = ['anon', 'virtuebane', 'ozymandias', 'juonar'];

test("the last lieutenant's artifact is rolled for those with a right to its loot, not one who struck it once", async () => {
  const { s, sg, player, choose, mobiles, being, kill } = await world();
  sg().generate();
  const m = player('Hero');
  sg().setProgress(being(m), TOWERS);
  choose(m, 'roof');
  s.clock.advance(41_000);
  const tagger = player('Tagger');
  for (let i = 0; i < 4; i++) {
    const boss = LIEUTENANTS.flatMap((kind) => mobiles(kind))[0]!;
    if (i < 3) {
      kill(boss, m);
      continue;
    }
    s.world.relocate(boss, { map: 5, x: boss.x, y: boss.y, z: 0 });
    s.world.relocate(tagger, { map: 5, x: m.x, y: m.y, z: m.z });
    being(boss).damage(1, being(tagger));
    being(boss).damage(5000, being(m));
    withLuck(0, () => kill(boss, m));
  }
  assert.ok(s.clilocs(m).includes(1062317), 'the hero has one');
  assert.equal(s.clilocs(tagger).includes(1062317), false, 'one blow earns no right');
  assert.equal(sg().status().artifacts, 1);
});

test("a lieutenant's call for help counts only its own helpers, not those of one before it", async () => {
  const { s, sg, player, choose, mobiles, being, call, kill } = await world();
  sg().generate();
  const m = player('Provoker');
  sg().setProgress(being(m), TOWERS);
  choose(m, 'roof');
  s.clock.advance(41_000);
  const lieutenant = () =>
    s.scripts.being(LIEUTENANTS.flatMap((kind) => mobiles(kind))[0]!) as Creature;
  const first = lieutenant();
  first.setHits(Math.floor(first.hitsMax / 2));
  const before = s.world.mobiles.size;
  withLuck(0.99, () => call('summonFor', first, being(m)));
  s.clock.advance(41_000);
  withLuck(0.99, () => call('summonFor', first, being(m)));
  assert.equal(s.world.mobiles.size - before, 10, 'twice five');
  // Its helpers stand on: more than it may have, so it calls no more.
  s.clock.advance(41_000);
  withLuck(0.99, () => call('summonFor', first, being(m)));
  assert.equal(s.world.mobiles.size - before, 10, 'enough of its own');
  kill(s.world.mobiles.get(first.serial)!, m);
  s.clock.advance(11_000);
  const second = lieutenant();
  assert.notEqual(second.serial, first.serial);
  second.setHits(Math.floor(second.hitsMax / 2));
  const now = s.world.mobiles.size;
  withLuck(0.99, () => call('summonFor', second, being(m)));
  assert.equal(s.world.mobiles.size - now, 5, 'the next calls its own');
});
