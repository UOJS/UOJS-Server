import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

interface Guilds {
  guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
}

async function hall() {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const lastWindow = (who: Mobile): [number, number] => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window`);
    return [serial, open.typeId];
  };
  const press = (who: Mobile, button: number): void => s.answer(who, ...lastWindow(who), button);
  const type = async (who: Mobile, text: string): Promise<void> => {
    await settle();
    const [serial, typeId] = lastWindow(who);
    answerGump(who, serial, typeId, { button: 1, switches: [], text: new Map([[1, text]]) });
    await settle();
  };
  const guilds = s.world.services.get('guilds') as unknown as Guilds;
  /** Someone owning a house at a spot, standing in it, with a guild founded there. */
  const founder = async (
    serial: number,
    name: string,
    x: number,
    guildName: string,
  ): Promise<Mobile> => {
    const who = s.person(serial, name, x, 46);
    const deed = s.scripts.being(who).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(who, s.world.items.get(deed.serial)!);
    s.pick(who, { x, y: 44 });
    s.world.relocate(who, { x, y: 40, z: 0 });
    const guildDeed = s.scripts.being(who).give('guild deed', 1)!;
    s.scripts.use(who, s.world.items.get(guildDeed.serial)!);
    await type(who, guildName);
    return who;
  };
  return { s, press, settle, guilds, founder };
}

describe('guilds', () => {
  test('a guild deed used in one’s own house founds a guild; the stone recruits, and guildmates are green to each other', async () => {
    const { s, press, settle, guilds, founder } = await hall();
    const leader = await founder(1, 'Leader', 40, 'Stormhold');
    assert.equal(guilds.guildOf(s.scripts.being(leader))?.name, 'Stormhold');
    const stone = [...s.world.items.all()].find((item) => item.data?.kind === 'guildstone');
    assert.ok(stone, 'the stone stands');
    // Recruit: the leader's recruit is accepted, and joins at the stone.
    const recruit = s.person(2, 'Recruit', 41, 40);
    s.scripts.use(leader, stone);
    press(leader, 4); // Recruit someone into the guild.
    s.pick(leader, recruit);
    await settle();
    s.scripts.use(recruit, stone);
    assert.equal(guilds.guildOf(s.scripts.being(recruit))?.name, 'Stormhold');
    assert.equal(guilds.relation(s.scripts.being(leader), s.scripts.being(recruit)), 'ally');
    const law = s.world.services.get('law') as unknown as {
      notoriety(viewer: Being, target: Being): number;
    };
    assert.equal(law.notoriety(s.scripts.being(leader), s.scripts.being(recruit)), 2, 'green');
    assert.deepEqual(s.scripts.engine.nameParts(s.scripts.being(leader)), {
      before: '',
      after: '',
      above: '[Guildmaster, none]',
    });
  });

  test('a guild deed outside a house is refused; at war, two guilds are orange to each other', async () => {
    const { s, settle, guilds, founder, press } = await hall();
    const outside = s.person(9, 'Outside', 10, 10);
    const deed = s.scripts.being(outside).give('guild deed', 1)!;
    s.scripts.use(outside, s.world.items.get(deed.serial)!);
    assert.equal(s.clilocs(outside).at(-1), 501138, 'You can only place a guildstone in a house.');
    const a = await founder(1, 'Alys', 40, 'Order of the Rose');
    const b = await founder(2, 'Benet', 60, 'Black Hand');
    assert.equal(guilds.relation(s.scripts.being(a), s.scripts.being(b)), undefined);
    // Alys declares war; Benet accepts.
    const stoneOf = (name: string) =>
      [...s.world.items.all()].find(
        (item) => item.data?.kind === 'guildstone' && item.data?.name === name,
      )!;
    s.scripts.use(a, stoneOf('Order of the Rose'));
    // The game's own windows, their buttons numbered as the game numbers them.
    const choose = (who: Mobile, place: number): void => {
      const [serial, open] = [...who.gumps.entries()].at(-1)!;
      answerGump(who, serial, open.typeId, { button: 1, switches: [place], text: new Map() });
    };
    press(a, 9); // Access guildmaster functions.
    press(a, 7); // Go to the WAR menu.
    press(a, 1); // Declare war through guild name search.
    await settle();
    const [serial, open] = [...a.gumps.entries()].at(-1)!;
    answerGump(a, serial, open.typeId, { button: 1, switches: [], text: new Map([[1, 'black']]) });
    await settle();
    choose(a, 0); // Black Hand: Send the challenge!
    s.scripts.use(b, stoneOf('Black Hand'));
    press(b, 9);
    press(b, 7);
    press(b, 3); // Accept war invitations.
    choose(b, 0); // Order of the Rose: Accept war invitations.
    assert.equal(guilds.relation(s.scripts.being(a), s.scripts.being(b)), 'enemy');
    const law = s.world.services.get('law') as unknown as {
      notoriety(viewer: Being, target: Being): number;
    };
    assert.equal(law.notoriety(s.scripts.being(a), s.scripts.being(b)), 5, 'orange');
  });
});
