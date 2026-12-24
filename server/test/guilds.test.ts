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
  test('in Age of Shadows the tooltip has the abbreviation after the name, shown or not (Publish 19)', async () => {
    const { s, founder } = await hall();
    s.world.setEra('aos', { by: 'a test', backup: null });
    const leader = s.scripts.being(await founder(1, 'Leader', 40, 'Stormhold'));
    const parts = () => s.scripts.engine.nameParts(leader);
    assert.equal(parts().after, '[none]');
    assert.equal(parts().above, 'Guildmaster, Stormhold Guild');
    leader.save('guildTitle', undefined);
    assert.equal(parts().above, 'Stormhold');
    const kept = s.world.scriptData.get('guilds')!;
    const [key, g] = [...kept].find(
      ([, one]) => (one as { name?: string } | undefined)?.name === 'Stormhold',
    )!;
    kept.set(key, { ...(g as object), type: 'order' });
    assert.equal(parts().above, 'Stormhold (Order)', 'its sort beneath one with no title too');
    kept.set(key, g);
    leader.save('guildTitle', 'Guildmaster');
    leader.save('displayGuildTitle', false);
    assert.equal(parts().after, '[none]');
    assert.equal(parts().above, '');
    s.world.setEra('lbr', { by: 'a test', backup: null });
    assert.equal(parts().after, '', 'none before it');
  });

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

  test('one chosen from a stale list who has joined another guild since is neither dismissed nor given a title', async () => {
    const { s, press, settle, guilds, founder } = await hall();
    const a = await founder(1, 'Alys', 40, 'Order of the Rose');
    const b = await founder(2, 'Benet', 60, 'Black Hand');
    const stoneOf = (name: string) =>
      [...s.world.items.all()].find(
        (item) => item.data?.kind === 'guildstone' && item.data?.name === name,
      )!;
    const recruit = s.person(3, 'Recruit', 41, 40);
    const being = s.scripts.being(recruit);
    const join = async (leader: Mobile, name: string): Promise<void> => {
      s.world.relocate(recruit, { x: leader.x + 1, y: leader.y, z: 0 });
      s.scripts.use(leader, stoneOf(name));
      press(leader, 4); // Recruit someone into the guild.
      s.pick(leader, recruit);
      await settle();
      s.scripts.use(recruit, stoneOf(name));
      assert.equal(guilds.guildOf(being)?.name, name);
    };
    const chooseSecond = (who: Mobile): void => {
      const [serial, open] = [...who.gumps.entries()].at(-1)!;
      answerGump(who, serial, open.typeId, { button: 1, switches: [1], text: new Map() });
    };
    await join(a, 'Order of the Rose');
    s.scripts.use(a, stoneOf('Order of the Rose'));
    press(a, 9); // Access guildmaster functions.
    press(a, 6); // Dismiss a member.
    // Gone to the other guild while the list is open.
    s.scripts.use(recruit, stoneOf('Order of the Rose'));
    press(recruit, 7); // Resign from the guild.
    assert.equal(guilds.guildOf(being), undefined);
    await join(b, 'Black Hand');
    chooseSecond(a);
    assert.equal(guilds.guildOf(being)?.name, 'Black Hand');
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
    // Each guild told which other, the name after the client's words.
    const told = (who: Mobile): string[] =>
      s
        .packets(who, 0xcc)
        .map((p) => `${p.readUInt32BE(14)} ${p.toString('latin1', 49, p.indexOf(0, 49)).trim()}`);
    assert.equal(told(a).at(-1), '1018019 Black Hand (none)');
    assert.equal(told(b).at(-1), '1018021 Order of the Rose (none)');
    press(a, 6); // The WAR menu again; back to the guildmaster's.
    s.scripts.use(b, stoneOf('Black Hand'));
    press(b, 9);
    press(b, 7);
    press(b, 3); // Accept war invitations.
    choose(b, 0); // Order of the Rose: Accept war invitations.
    assert.equal(guilds.relation(s.scripts.being(a), s.scripts.being(b)), 'enemy');
    assert.equal(told(b).at(-1), '1018020 Order of the Rose (none)');
    press(b, 7); // No invitation left: the guildmaster's menu once more, and its WAR menu.
    const law = s.world.services.get('law') as unknown as {
      notoriety(viewer: Being, target: Being): number;
    };
    assert.equal(law.notoriety(s.scripts.being(a), s.scripts.being(b)), 5, 'orange');
  });
});
