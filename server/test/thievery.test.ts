import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

const DAGGER = 0x0f52;
const GOLD = 0x0eed;
const SNOOPING = SKILL_NAMES.indexOf('Snooping');
const STEALING = SKILL_NAMES.indexOf('Stealing');

async function thieves() {
  const s = scene();
  await s.scripts.load(null);
  const thief = s.person(1, 'Thief', 30, 30, { [SNOOPING]: 100, [STEALING]: 100 });
  const mark = s.person(2, 'Mark', 31, 30);
  const pack = s.world.items.equippedOn(mark.serial, 21)!;
  return { s, thief, mark, pack };
}

describe('thievery', () => {
  test("a skilled snoop peeks into another's pack from beside them, and not from afar", async () => {
    const { s, thief, mark, pack } = await thieves();
    const before = s.packets(thief, 0x24).length;
    s.world.snoop!(thief, pack);
    assert.equal(s.packets(thief, 0x24).length, before + 1, 'the pack is shown');
    s.world.relocate(mark, { x: 40, y: 30, z: 0, map: 0 });
    s.world.snoop!(thief, pack);
    assert.equal(s.clilocs(thief).at(-1), 500446, 'That is too far away.');
  });

  test("only the thieves' guild steals from players; a member does, a light thing", async () => {
    const { s, thief, mark } = await thieves();
    const dagger = s.give(mark, DAGGER);
    s.skills.use(thief, STEALING);
    s.pick(thief, dagger);
    assert.equal(
      s.clilocs(thief).at(-1),
      1005596,
      'You must be in the thieves guild to steal from other players.',
    );
    s.scripts.being(thief).save('npcGuild', 'thief guildmaster');
    s.clock.advance(11_000);
    s.skills.use(thief, STEALING);
    s.pick(thief, dagger);
    assert.equal(s.clilocs(thief).at(-1), 502724, 'You succesfully steal the item.');
    const theirs = s.world.items.equippedOn(thief.serial, 21)!;
    assert.ok(s.world.items.isWithin(s.world.items.get(dagger.serial)!, theirs));
  });

  test('a pile is stolen in part, and nothing is taken from shopkeepers or what is worn', async () => {
    const { s, thief } = await thieves();
    s.scripts.being(thief).save('npcGuild', 'thief guildmaster');
    const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
    s.skills.use(thief, STEALING);
    s.pick(thief, vendor);
    assert.ok([1005598, 502710].includes(s.clilocs(thief).at(-1)!), 'nothing from a shopkeeper');
    const other = s.person(3, 'Rich', 29, 30);
    const gold = s.give(other, GOLD, 5000);
    s.clock.advance(11_000);
    s.skills.use(thief, STEALING);
    s.pick(thief, gold);
    const left = s.world.items.get(gold.serial)?.amount ?? 0;
    if (s.clilocs(thief).at(-1) === 502724)
      assert.ok(left > 0 && left < 5000, `some of the pile is left: ${left}`);
    else assert.equal(left, 5000);
  });
  test('a thing stolen from a player is theirs again if the thief dies with it within two minutes', async () => {
    const { s, thief, mark, pack } = await thieves();
    s.scripts.being(thief).save('npcGuild', 'thief guildmaster');
    const first = s.give(mark, DAGGER);
    s.skills.use(thief, STEALING);
    s.pick(thief, first);
    assert.equal(s.clilocs(thief).at(-1), 502724, 'You succesfully steal the item.');
    assert.ok(
      !s.world.items.isWithin(s.world.items.get(first.serial)!, pack),
      'gone from the mark',
    );
    s.combat.kill(thief);
    assert.ok(s.world.items.isWithin(s.world.items.get(first.serial)!, pack), 'back with the mark');
    assert.equal(s.clilocs(mark).at(-1), 1010464, 'the item that was stolen is returned to you.');
  });

  test('a thief who dies with it later than two minutes on keeps it on their body', async () => {
    const { s, thief, mark, pack } = await thieves();
    s.scripts.being(thief).save('npcGuild', 'thief guildmaster');
    const dagger = s.give(mark, DAGGER);
    s.skills.use(thief, STEALING);
    s.pick(thief, dagger);
    assert.equal(s.clilocs(thief).at(-1), 502724);
    s.clock.advance(121_000);
    s.combat.kill(thief);
    assert.ok(!s.world.items.isWithin(s.world.items.get(dagger.serial)!, pack), 'not given back');
    assert.ok(!s.clilocs(mark).includes(1010464));
  });
});
