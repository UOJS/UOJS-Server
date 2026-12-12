import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const LAP_HARP = 0x0eb2;

async function world() {
  const s = scene();
  // The test map's terrain: grass, with water at 20, 10.
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const kinds = ['seaserpent', 'deepseaserpent', 'waterelemental', 'kraken'];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  await s.scripts.load(null);
  return s;
}

describe('fishing', () => {
  test('a pole cast into water within four tiles brings up a fish eight seconds later', async () => {
    const s = await world();
    const fisher = s.person(1, 'Fisher', 18, 10, { [skill('Fishing')]: 100 });
    const pole = s.give(fisher, 0x0dc0);
    s.scripts.use(fisher, pole);
    withLuck(0.5, () => {
      s.pick(fisher, { x: 20, y: 10 });
      s.clock.advance(8_100);
    });
    const pack = s.world.items.equippedOn(fisher.serial, 21)!;
    assert.ok(
      s.world.items
        .childrenOf(pack.serial)
        .some((item) => item.itemId >= 0x09cc && item.itemId <= 0x09cf),
      'a fish in the pack',
    );
  });

  test('a lucky cast in deep water brings up a sea serpent carrying the catch; dry land has no fish', async () => {
    const s = await world();
    const fisher = s.person(1, 'Fisher', 18, 10, { [skill('Fishing')]: 100 });
    const pole = s.give(fisher, 0x0dc0);
    s.scripts.use(fisher, pole);
    withLuck(0.001, () => {
      s.pick(fisher, { x: 20, y: 10 });
      s.clock.advance(8_100);
    });
    assert.ok(s.clilocs(fisher).includes(503170), "Uh oh! That doesn't look like a fish!");
    const serpent = [...s.npcs.npcs].find((one) => one.npc?.kind.endsWith('serpent'))!;
    const carried = s.scripts.being(serpent).pack?.contents() ?? [];
    assert.deepEqual(
      carried.map((one) => one.kind),
      ['special fishing net'],
      'in its pack',
    );
    s.scripts.being(serpent).slay(s.scripts.being(fisher));
    const body = s.world.items.get(carried[0]!.serial)!;
    const holder =
      body.place.kind === 'container' ? s.world.items.get(body.place.parent) : undefined;
    assert.equal(holder?.itemId, 0x2006, 'and then in its body');
    s.clock.advance(1_000);
    s.scripts.use(fisher, s.world.items.get(pole.serial)!);
    s.pick(fisher, { x: 19, y: 10 });
    assert.equal(s.clilocs(fisher).at(-1), 500978, 'You need water to fish in!');
  });

  test('the sextant and an SOS give co-ordinates as the client does', async () => {
    const s = await world();
    const fishing = s.world.services.get('fishing') as unknown as {
      coordinates(at: { map: number; x: number; y: number }): string | undefined;
    };
    assert.equal(fishing.coordinates({ map: 0, x: 1323, y: 1624 }), "0o 0'S, 0o 0'E");
    assert.equal(fishing.coordinates({ map: 0, x: 1495, y: 1544 }), "7o 1'N, 12o 5'E");
  });
});

describe('the bard skills', () => {
  test('Peacemaking calms a creature, which then may not fight; it asks for an instrument the first time', async () => {
    const s = await world();
    const bard = s.person(1, 'Bard', 30, 30, {
      [skill('Peacemaking')]: 100,
      [skill('Musicianship')]: 100,
    });
    const harp = s.give(bard, LAP_HARP);
    const beast = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    withLuck(0, () => {
      s.skills.use(bard, skill('Peacemaking'));
      s.pick(bard, harp);
      s.pick(bard, beast);
    });
    assert.ok(s.clilocs(bard).includes(1049532), 'You play hypnotic music, calming your target.');
    const barding = s.world.services.get('barding') as unknown as { pacified(who: Being): boolean };
    assert.equal(barding.pacified(s.scripts.being(beast)), true);
    assert.notEqual(
      s.scripts.engine.forbidden('harm', s.scripts.being(beast), s.scripts.being(bard)),
      undefined,
      'it does not fight',
    );
  });

  test('Provocation sets one creature upon another; Discordance weakens one', async () => {
    const s = await world();
    const bard = s.person(1, 'Bard', 30, 30, {
      [skill('Provocation')]: 100,
      [skill('Discordance')]: 100,
      [skill('Musicianship')]: 100,
    });
    const harp = s.give(bard, LAP_HARP);
    const [one, two] = [
      s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!,
      s.npcs.spawn('skeleton', { map: 0, x: 33, y: 31, z: 0 }, 0)!,
    ];
    withLuck(0, () => {
      s.skills.use(bard, skill('Provocation'));
      s.pick(bard, harp);
      s.pick(bard, one);
      s.pick(bard, two);
    });
    assert.ok(s.clilocs(bard).includes(501602), 'Your music succeeds, as you start a fight.');
    assert.equal(one.combatant?.serial, two.serial);
    s.clock.advance(11_000);
    const str = two.str;
    withLuck(0, () => {
      s.skills.use(bard, skill('Discordance'));
      s.pick(bard, two);
    });
    assert.ok(
      s.clilocs(bard).includes(1049539),
      'You play the song surpressing your targets strength',
    );
    assert.ok(two.str < str, `strength down from ${str} to ${two.str}`);
  });
});
