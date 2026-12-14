import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { system } from '../src/scripting/index.ts';
import { itemLimit } from '../src/world/weight.ts';
import { changeRace } from '../src/world/race.ts';
import { checkSkill } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const SWORDS = 40;
const FEMALE_PLATE = 0x1c04;

/** What a shard's own scripts may set: who someone is, their locks and caps, what they carry, and the season. */
describe('a shard’s own rules for its players', () => {
  test('a player is made a woman or a man for good, with the hair and armour that goes with it', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Alex', 30, 30);
    const being = s.scripts.being(who);
    const beard = s.world.items.create(0x203e, { kind: 'equipped', parent: who.serial, layer: 16 });
    assert.equal(being.setFemale(true), true);
    assert.equal(being.female, true);
    assert.equal(who.record.female, true);
    assert.equal(who.body, 401);
    assert.equal(who.record.body, 401);
    assert.equal(s.world.items.get(beard.serial), undefined, 'the beard is gone');

    // A later change of race keeps it.
    being.setRace('elf');
    assert.equal(who.body, 606);
    being.setRace('human');

    // The women's armour comes off as she is made a man, and is kept.
    const plate = s.world.items.create(FEMALE_PLATE, {
      kind: 'equipped',
      parent: who.serial,
      layer: 13,
    });
    being.setFemale(false);
    assert.equal(who.body, 400);
    assert.notEqual(s.world.items.get(plate.serial)?.place.kind, 'equipped');
    assert.ok(s.world.items.get(plate.serial), 'it is not lost');
  });

  test('a ghost changed comes back to life in the new body, and one in another shape keeps it for now', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Alex', 30, 30);
    const being = s.scripts.being(who);
    who.dead = true;
    who.body = being.ghostBody;
    being.setFemale(true);
    assert.equal(who.body, 403, 'a woman’s ghost');
    assert.equal(who.record.body, 401, 'and a living woman to come back to');
    changeRace(s.world, who, 'elf');
    assert.equal(
      who.record.body,
      606,
      'a ghost whose race is changed has a living body to come back to',
    );
    changeRace(s.world, who, 'human');
    who.dead = false;
    being.setBody();
    assert.equal(who.body, 401);

    // A man's shape, taken by a spell, is not his own body: it stays until the spell ends.
    const disguises = s.world.services.get('disguises') as unknown as {
      polymorph(who: unknown, body: number): void;
      end(who: unknown): void;
    };
    disguises.polymorph(being, 401);
    being.setFemale(false);
    assert.equal(who.body, 401);
    disguises.end(being);
    assert.equal(who.body, 400);
    being.setFemale(true);
    being.setBody(0x00d3);
    being.setFemale(false);
    assert.equal(who.body, 0x00d3, 'still in the shape taken');
    being.setBody();
    assert.equal(who.body, 400);
  });

  test('a disguise ends as a player is made a woman, and gives back no beard', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Alex', 30, 30);
    const being = s.scripts.being(who);
    s.world.items.create(0x203e, { kind: 'equipped', parent: who.serial, layer: 16 });
    const disguises = s.world.services.get('disguises') as unknown as {
      disguiseWithKit(who: unknown, change: { beard: number }): void;
      kind(who: unknown): string | undefined;
    };
    disguises.disguiseWithKit(being, { beard: 0 });
    assert.equal(disguises.kind(being), 'kit');
    being.setFemale(true);
    assert.equal(disguises.kind(being), undefined);
    s.clock.advance(3 * 60 * 60 * 1000);
    assert.equal(s.world.items.equippedOn(who.serial, 16), undefined);
  });

  test('skills and stats are locked by a script, saved, and shown to the player', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Alex', 30, 30);
    const being = s.scripts.being(who);
    assert.equal(being.setSkillLock('swordsmanship', 'locked'), true);
    assert.equal(being.skillLock('swordsmanship'), 'locked');
    const told = s.packets(who, 0x3a).at(-1);
    assert.ok(told, 'the skill window is told');
    assert.equal(being.setStatLock('dex', 'down'), true);
    assert.deepEqual(being.statLocks, { str: 'up', dex: 'down', int: 'up' });
    assert.throws(() => being.setSkillLock('swordsmanship', 'shut' as 'up'), /no lock/);
    assert.throws(() => being.setSkillLock('no such skill', 'up'), /no skill/);

    const back = s.restart();
    const again = back.scripts.being(back.enter(who.serial));
    assert.equal(again.skillLock('swordsmanship'), 'locked');
    assert.equal(again.statLocks.dex, 'down');
  });

  test('a skill’s cap and the cap on them all may be lower or higher than the game’s', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Alex', 30, 30);
    const being = s.scripts.being(who);
    assert.equal(being.skillCap('swordsmanship'), 100);

    being.setSkillCap('swordsmanship', 50);
    assert.equal(being.skillCap('swordsmanship'), 50);
    who.skills[SWORDS] = 500;
    for (let i = 0; i < 400; i++) checkSkill(s.world, who, SWORDS, 0.5, { serial: i + 1 });
    assert.equal(who.skills[SWORDS], 500, 'it rises no further');

    being.setSkillCap('swordsmanship', 0);
    who.skills[SWORDS] = 0;
    for (let i = 0; i < 100; i++) checkSkill(s.world, who, SWORDS, 0.5, { serial: i + 1 });
    assert.equal(who.skills[SWORDS], 0, 'it cannot be learnt');

    being.setSkillCap('swordsmanship', 150);
    being.setSkill('swordsmanship', 150);
    assert.equal(being.skill('swordsmanship'), 150);

    being.setTotalSkillCap(300);
    assert.equal(being.totalSkillCap, 300);
    being.setTotalSkillCap(5000);
    assert.equal(being.totalSkillCap, 5000);
    // What the game's rules give does not take its place, until the shard lets them.
    being.setTotalSkillCap(720, { usual: true });
    assert.equal(being.totalSkillCap, 5000);
    being.setTotalSkillCap(undefined);
    assert.equal(being.totalSkillCap, 700);
    being.setTotalSkillCap(720, { usual: true });
    assert.equal(being.totalSkillCap, 720);
    // The usual 700, set by a shard, is its own as well.
    being.setTotalSkillCap(700);
    being.setTotalSkillCap(720, { usual: true });
    assert.equal(being.totalSkillCap, 700);
  });

  test('how much a player carries is the shard’s to change, by a setting or a script', async () => {
    const s = scene();
    s.scripts.builtin(
      system('strong-backs', ({ adjust }) => {
        adjust('carry', (who, _nobody, stones) => (who.name === 'Porter' ? stones * 2 : undefined));
      }),
    );
    await s.scripts.load(null);
    const plain = s.scripts.being(s.person(1, 'Plain', 30, 30));
    const porter = s.scripts.being(s.person(2, 'Porter', 31, 30));
    // As everyone is sent on coming into the game.
    plain.refreshStatus();
    const usual = plain.carryLimit;
    assert.ok(usual > 0);
    assert.equal(porter.carryLimit, usual * 2);
    s.scripts.setSetting('system:character-rules', 'extraCarry', 500);
    assert.equal(plain.carryLimit, usual + 500);
    const before = s.packets(s.world.mobiles.get(plain.serial)!, 0x11).length;
    s.clock.advance(6000);
    assert.ok(
      s.packets(s.world.mobiles.get(plain.serial)!, 0x11).length > before,
      'their status bar is brought up to date',
    );
  });

  test('a container may hold more things than 125, or fewer, and keeps it through a restart', async () => {
    const s = scene();
    await s.scripts.load(null);
    const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    const thing = s.scripts.thing(box);
    assert.equal(itemLimit(s.world, box), 125);
    thing.setHoldsItems(300);
    assert.equal(itemLimit(s.world, box), 300);
    const back = s.restart();
    const kept = back.world.items.get(box.serial);
    assert.ok(kept);
    assert.equal(itemLimit(back.world, kept), 300);
    back.scripts.thing(kept).setHoldsItems(undefined);
    assert.equal(itemLimit(back.world, kept), 125);
  });

  test('the season is spring until staff choose another, apart in Felucca or for one player', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Alex', 30, 30);
    const being = s.scripts.being(who);
    const shown = (): number | undefined => s.packets(who, 0xbc).at(-1)?.readUInt8(1);
    assert.equal(being.season, 'spring');
    s.scripts.setSetting('system:seasons', 'season', 'winter');
    s.clock.advance(6000);
    assert.equal(being.season, 'winter');
    assert.equal(shown(), 3);
    const sent = s.packets(who, 0xbc).length;
    s.clock.advance(20_000);
    assert.equal(s.packets(who, 0xbc).length, sent, 'not told again while it is the same');
    s.scripts.setSetting('system:seasons', 'felucca', 'desolation');
    s.clock.advance(6000);
    assert.equal(shown(), 4);
    being.setSeason('autumn');
    assert.equal(shown(), 2);
    being.setSeason(undefined);
    assert.equal(shown(), 4);
    assert.throws(() => being.setSeason('monsoon' as 'spring'), /no season/);
  });
});

describe('a shard’s own rules for new characters', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];
  const connect = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    return client;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-shard-rules-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      adminPort: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    server.ctx.scripts.builtin(
      system('head-start', ({ onNewCharacter }) => {
        onNewCharacter(({ name, stats, skills }) => {
          if (name === 'Usual') return undefined;
          if (name === 'High') return { at: { x: 40, y: 41, z: 128 } };
          if (name === 'Wrong')
            return { stats: { str: Number.NaN }, skills: { juggling: 50 }, at: { x: -5, y: 2 } };
          return {
            stats: { str: stats.str + 25 },
            skills: { ...skills, Swordsmanship: 75.5, magery: 500 },
            at: { x: 40, y: 41, z: 0 },
          };
        });
      }),
    );
    await server.ctx.scripts.load(null);
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  const made = (account: string) =>
    server.ctx.world.characters.get(server.ctx.accounts.get(account)?.characters[0] ?? 0);

  test('a script has them start with other stats, skills and somewhere else; what makes no sense is left out', async () => {
    await (await connect('usual')).createCharacter({ name: 'Usual', cityIndex: 1 });
    await (await connect('better')).createCharacter({ name: 'Better', cityIndex: 1 });
    await (await connect('wrong')).createCharacter({ name: 'Wrong', cityIndex: 1 });
    await (await connect('high')).createCharacter({ name: 'High', cityIndex: 1 });
    assert.deepEqual([made('high')?.x, made('high')?.y], [made('usual')?.x, made('usual')?.y]);
    const [usual, better, wrong] = [made('usual'), made('better'), made('wrong')];
    assert.ok(usual && better && wrong);
    assert.equal(better.str, usual.str + 25);
    assert.equal(better.dex, usual.dex);
    assert.equal(better.skills?.[String(SWORDS)], 755);
    assert.equal(better.skills?.['25'], 1000, 'none starts past 100');
    assert.deepEqual([better.x, better.y], [40, 41]);
    assert.equal(wrong.str, usual.str);
    assert.deepEqual([wrong.x, wrong.y], [usual.x, usual.y]);
  });

  test('one a script places is not sent on to New Haven', async () => {
    await server.ctx.changeEra('ml', 'a test');
    await (await connect('placed')).createCharacter({ name: 'Placed', cityIndex: 1 });
    const mobile = server.ctx.world.mobiles.get(made('placed')?.serial ?? 0);
    assert.deepEqual([mobile?.x, mobile?.y], [40, 41]);
  });

  test('how old a character must be before it can be deleted is a setting', async () => {
    const first = await connect('hasty');
    await first.createCharacter({ name: 'Hasty', cityIndex: 1 });
    first.disconnect();
    const back = await connect('hasty');
    await assert.rejects(back.deleteCharacter(0), /reason 3/);
    server.ctx.scripts.setSetting('system:character-rules', 'deleteAfterDays', 0);
    await back.deleteCharacter(0);
    assert.equal(back.characters[0], null);
  });
});
