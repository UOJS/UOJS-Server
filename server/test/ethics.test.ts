import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';

interface Follower {
  ethic: 'hero' | 'evil';
  power: number;
  history: number;
  steed?: number;
  familiar?: number;
  shielded: boolean;
}
interface Ethics {
  enabled(): boolean;
  of(who: Being | number): Follower | undefined;
  set(
    who: Being | number,
    ethic: 'hero' | 'evil' | null,
    numbers?: { power?: number; history?: number },
  ): string | undefined;
  factionKill(killer: Being, victim: Being): boolean;
}

const ANKH = 0x1d97;

async function setUp(open = true) {
  const s = scene();
  Object.assign(s.world.maps.get(0)!, { name: 'Felucca', width: 7168, height: 4096 });
  await s.scripts.load(null);
  if (open) s.scripts.setSetting('system:ethics', 'enabled', true);
  const ethics = (): Ethics => s.world.services.get('ethics') as unknown as Ethics;
  /** Puts someone in a faction, as joining at its stone would. */
  const inFaction = (who: Mobile, faction: 'true' | 'council' | 'minax' | 'shadow'): void =>
    s.world.setScriptData('factions', `member:${who.serial}`, {
      faction,
      name: who.name,
      points: 10,
      joined: Date.now(),
    });
  const being = (m: Mobile): Being => s.scripts.being(m);
  const ankh = (x: number, y: number) =>
    s.world.items.create(ANKH, { kind: 'world', map: 0, x, y, z: 0 });
  return { s, ethics, inFaction, being, ankh };
}

describe('ethics', () => {
  test('switched off by default, as ServUO ships it: nobody joins', async () => {
    const { s, ethics, inFaction, ankh } = await setUp(false);
    assert.equal(ethics().enabled(), false);
    const pat = s.person(1, 'Pat', 100, 100);
    inFaction(pat, 'true');
    ankh(101, 100);
    s.say(pat, 'I will defend the virtues');
    assert.equal(ethics().of(1), undefined);
  });

  test("a faction member joins by the ethic's words at an ankh; only the right factions, and no murderer for a Hero", async () => {
    const { s, ethics, inFaction, being, ankh } = await setUp();
    ankh(101, 100);
    const pat = s.person(1, 'Pat', 100, 100);
    s.say(pat, 'I will defend the virtues');
    assert.equal(ethics().of(1), undefined, 'not in a faction');
    inFaction(pat, 'minax');
    s.say(pat, 'I will defend the virtues');
    assert.equal(ethics().of(1), undefined, 'Minax follows the Evil');
    s.say(pat, 'I am evil incarnate');
    assert.deepEqual(
      [ethics().of(1)?.ethic, ethics().of(1)?.power, ethics().of(1)?.history],
      ['evil', 5, 5],
    );
    assert.ok(s.events.some((e) => e.type === 'ethics.joined'));
    const far = s.person(2, 'Far', 200, 200);
    inFaction(far, 'true');
    s.say(far, 'I will defend the virtues');
    assert.equal(ethics().of(2), undefined, 'not near an ankh');
    const killer = s.person(3, 'Killer', 100, 101);
    inFaction(killer, 'council');
    being(killer).setMurders(5, 5);
    s.say(killer, 'I will defend the virtues');
    assert.equal(ethics().of(3), undefined, 'a murderer is no Hero');
    // The name says it.
    assert.equal(s.world.nameParts?.(pat, undefined).after.includes('(Evil)'), true);
  });

  test('powers cost life force; Sense finds the other ethic; a power beyond one is refused', async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const hero = s.person(1, 'Hero', 100, 100);
    const evil = s.person(2, 'Evil', 110, 100);
    inFaction(hero, 'true');
    inFaction(evil, 'shadow');
    ethics().set(being(hero), 'hero', { power: 20 });
    ethics().set(being(evil), 'evil', { power: 5 });
    s.say(hero, 'Drewrok Erstok');
    assert.ok(
      s.told(hero).includes('You sense 1 enemy, and a strong presense to the east.'),
      s.told(hero).join(' | '),
    );
    s.say(evil, "Velgo K'blac");
    assert.ok(s.told(evil).includes('You lack the power to invoke this ability.'));
    s.say(hero, "Erstok K'blac");
    assert.ok(s.told(hero).includes('You are now under the protection of a holy shield.'));
    assert.deepEqual([ethics().of(1)?.power, ethics().of(1)?.shielded], [0, true]);
  });

  test('a holy shield keeps creatures of no ethic off until one is struck', async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const hero = s.person(1, 'Hero', 100, 100);
    inFaction(hero, 'true');
    ethics().set(being(hero), 'hero', { power: 20 });
    s.say(hero, "Erstok K'blac");
    const rat = s.npcs.spawn('rabbit', { map: 0, x: 101, y: 100, z: 0 }, 0)!;
    assert.match(s.world.forbidden?.('harm', rat, hero) ?? '', /shielded/);
    s.world.onHarm.forEach((tell) => tell(hero, rat));
    assert.equal(ethics().of(1)?.shielded, false, 'striking it ends the shield');
    assert.equal(s.world.forbidden?.('harm', rat, hero), undefined);
  });

  test('Holy Item colours a worn piece, which only Heroes may wear; the familiar is summoned once', async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const hero = s.person(1, 'Hero', 100, 100);
    inFaction(hero, 'true');
    ethics().set(being(hero), 'hero', { power: 50 });
    // The test content has few creatures: the silver wolf stands in as a skeleton.
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        holyfamiliar: s.world.content.creatures['skeleton']!,
      },
    };
    const robe = s.world.items.create(0x1f03, { kind: 'equipped', parent: hero.serial, layer: 22 });
    s.say(hero, "Vidda K'balc");
    s.pick(hero, robe);
    assert.equal(robe.hue, 0x482);
    assert.equal(ethics().of(1)?.power, 45);
    const other = s.person(2, 'Other', 101, 100);
    assert.equal(s.world.forbidden?.('equip', other, robe), 'Only heros may wear this item.');
    assert.equal(s.world.forbidden?.('equip', hero, robe), undefined);
    s.say(hero, 'Trubechs Vingir');
    const wolf = [...s.world.mobiles.values()].find((m) => m.npc?.kind === 'holyfamiliar');
    assert.ok(wolf, 'a silver wolf');
    assert.equal(ethics().of(1)?.familiar, wolf.serial);
    s.say(hero, 'Trubechs Vingir');
    assert.ok(s.told(hero).includes('You already have a holy familiar.'));
    assert.equal(s.world.nameParts?.(wolf, undefined).after.includes('(Hero)'), true);
  });

  test("a faction kill takes a fifth of the victim's life force; a creature of the other side may give one", async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const hero = s.person(1, 'Hero', 100, 100);
    const evil = s.person(2, 'Evil', 101, 100);
    inFaction(hero, 'true');
    inFaction(evil, 'minax');
    ethics().set(being(hero), 'hero', { power: 10 });
    ethics().set(being(evil), 'evil', { power: 50 });
    s.combat.kill(evil, hero);
    assert.deepEqual(
      [ethics().of(1)?.power, ethics().of(1)?.history, ethics().of(2)?.power],
      [20, 15, 45],
    );
    assert.ok(s.events.some((e) => e.type === 'ethics.power' && e.data['change'] === 10));
    s.world.content = {
      ...s.world.content,
      creatures: { ...s.world.content.creatures, daemon: s.world.content.creatures['skeleton']! },
    };
    const daemon = s.npcs.spawn('daemon', { map: 0, x: 102, y: 100, z: 0 }, 0)!;
    withLuck(0, () => s.combat.kill(daemon, hero));
    assert.equal(ethics().of(1)?.power, 21);
  });

  test('staff give and take an ethic; one no longer eligible loses it', async () => {
    const { s, ethics, inFaction, being } = await setUp();
    const pat = s.person(1, 'Pat', 100, 100);
    assert.match(ethics().set(being(pat), 'hero') ?? '', /Only a member/);
    inFaction(pat, 'council');
    assert.equal(ethics().set(being(pat), 'hero', { power: 150 }), undefined);
    assert.equal(ethics().of(1)?.power, 100, 'a hundred at most');
    s.world.setScriptData('factions', 'member:1', undefined);
    assert.equal(ethics().of(being(pat)), undefined, 'out of the faction, out of the ethic');
    assert.ok(s.events.some((e) => e.type === 'ethics.left'));
  });
});
