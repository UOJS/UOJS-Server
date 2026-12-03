import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import CENTAUR from '../scripts/game/creatures/monsters/fey/centaur.ts';
import CHANGELING from '../scripts/game/creatures/monsters/fey/changeling.ts';
import SATYR from '../scripts/game/creatures/monsters/fey/satyr.ts';
import TROGLODYTE from '../scripts/game/creatures/monsters/humanoids/troglodyte.ts';
import {
  CENTAUR_NAMES,
  LIZARDMAN_NAMES,
  ORC_NAMES,
  RATMAN_NAMES,
} from '../scripts/game/creatures/monsters/humanoids/_tribal-names.ts';
import { arcanistScrolls } from '../scripts/game/creatures/named/_arcanist-scrolls.ts';
import {
  giveBack,
  noteHurt,
} from '../scripts/game/creatures/monsters/elementals/_ore-elementals.ts';
import CRYSTAL_SERPENT from '../scripts/game/creatures/monsters/sea/crystal-sea-serpent.ts';
import HP_KRAKEN from '../scripts/game/creatures/monsters/sea/hpkraken.ts';
import {
  giveLeviathanArtifact,
  LEVIATHAN_ARTIFACTS,
  waterBall,
} from '../scripts/game/creatures/monsters/sea/_sea-creatures.ts';
import ETHEREAL from '../scripts/game/creatures/monsters/undead/ethereal-warrior.ts';
import {
  hunted,
  raiseRevenant,
} from '../scripts/game/creatures/monsters/undead/khaldun-revenant.ts';
import GOLEM from '../scripts/game/creatures/monsters/constructs/golem.ts';
import GADGETRY from '../scripts/game/creatures/monsters/constructs/gadgetry-table-golem.ts';
import RAPTOR from '../scripts/game/creatures/animals/reptiles/raptor.ts';
import BARRACOON from '../scripts/game/creatures/named/barracoon.ts';
import CORRUPTED_WISP from '../scripts/game/creatures/named/corrupted-wisp.ts';
import DREAD_HORN from '../scripts/game/creatures/named/dread-horn.ts';
import ENSORCELED_WISP from '../scripts/game/creatures/named/ensorcled-wisp.ts';
import NAVREY from '../scripts/game/creatures/named/navrey.ts';
import {
  airElemental,
  daemon,
  earthElemental,
  fireElemental,
  waterElemental,
} from '../scripts/game/creatures/summoned/magery.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/** The fixes of the 3 December audit to the creature kinds (animals, monsters, mounts, named, summoned). */

const bare = (key: string): string => key.replaceAll(' ', '');

async function world(kinds: readonly string[], era: EraKey = 'ej') {
  const s = scene();
  const wanted = new Set(kinds.map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return helpers(s);
}

function helpers(s: Scene) {
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const spawn = (kind: string, x = 34, y = 30): Creature => {
    const made = s.npcs.spawn(bare(kind), { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `${kind} is made`);
    return being(made) as Creature;
  };
  /** Restarts the shard, as the server does, and waits for its scripts. */
  const restarted = async () => {
    const again = s.restart();
    await again.scripts.load(null);
    return helpers(again);
  };
  const creature = (serial: number): Creature => {
    const mobile = s.world.mobiles.get(serial);
    assert.ok(mobile, `0x${serial.toString(16)} is in the world`);
    return being(mobile) as Creature;
  };
  return { s, being, spawn, restarted, creature };
}

describe('creature kinds: the 3 December audit', () => {
  test('a skelemental keeps its weakness over a restart', async () => {
    const { spawn, restarted } = await world(['skelemental knight', 'skelemental mage']);
    const knight = spawn('skelemental knight');
    const mage = spawn('skelemental mage', 36);
    const weakOf = (element: unknown): string =>
      ({ energy: 'poison', poison: 'energy', fire: 'cold', cold: 'fire' })[String(element)]!;
    const weak = [knight, mage].map((one) => weakOf(one.data['element']));
    assert.equal(knight.resistMod('weakness')?.[weak[0] as 'poison'], -95);
    const again = await restarted();
    for (const [i, one] of [knight, mage].entries()) {
      const back = again.creature(one.serial);
      assert.equal(
        back.resistMod('weakness')?.[weak[i] as 'fire'],
        -95,
        `${one.kind} is weak again`,
      );
      assert.ok(
        back.resists[weak[i] as 'fire'] <= 5,
        `${one.kind} resists its weakness hardly at all`,
      );
    }
  });
});

describe('creature kinds: eras', () => {
  test('the later kinds are made only from their expansion on', async () => {
    const cases: [kind: string, before: EraKey, from: EraKey][] = [
      ['greater dragon', 'se', 'ml'],
      ['arcane daemon', 'lbr', 'aos'],
      ['cold drake', 'sa', 'hs'],
      ['juka warrior', 'td', 'lbr'],
      ['meer mage', 'td', 'lbr'],
      ['exodus minion', 'uor', 'td'],
      ['ant lion', 'td', 'lbr'],
      ['enslaved satyr', 'se', 'ml'],
    ];
    for (const [kind, before, from] of cases) {
      const early = await world([kind], before);
      assert.equal(
        early.s.scripts.engine.makeCreature(bare(kind), { map: 0, x: 34, y: 30, z: 0 }, 0),
        undefined,
        `no ${kind} in ${before}`,
      );
      const later = await world([kind], from);
      assert.ok(later.spawn(kind), `a ${kind} in ${from}`);
    }
  });

  test('a dread spider is of every era', async () => {
    const { spawn } = await world(['dread spider'], 't2a');
    assert.ok(spawn('dread spider'));
  });
});

describe('creature kinds: what they do', () => {
  test('a centaur shoots, and has a name of its own', async () => {
    const { spawn } = await world(['centaur'], 'td');
    const centaur = spawn('centaur');
    assert.deepEqual(CENTAUR.script.ranged, { range: 10, effect: 0x0f42 });
    assert.notEqual(centaur.name, 'a centaur');
    assert.ok(CENTAUR_NAMES.includes(centaur.name), `${centaur.name} is a centaur's name`);
  });

  test('the summoned air, fire and water elementals and daemon cast spells; the earth elemental does not', () => {
    const casts = (kind: { script: { abilities?: readonly { name: string }[] } }) =>
      (kind.script.abilities ?? []).some((one) => one.name === 'casts spells');
    for (const kind of [airElemental, fireElemental, waterElemental, daemon])
      assert.ok(casts(kind));
    assert.equal(casts(earthElemental), false);
  });

  test('an ethereal warrior saps one blow in four, and takes what it saps', async () => {
    const { s, being, spawn } = await world(['ethereal warrior'], 'td');
    const warrior = spawn('ethereal warrior');
    const foe = being(s.person(0x7001, 'Foe', 35, 30));
    warrior.setHits(warrior.hitsMax - 50);
    const [hits, mine] = [foe.hits, warrior.hits];
    withLuck(0.99, () => ETHEREAL.script.onHit!(warrior, foe, 0));
    assert.equal(foe.hits, hits, 'three blows in four take nothing');
    withLuck(0, () => ETHEREAL.script.onHit!(warrior, foe, 0));
    assert.equal(foe.hits, hits - 20);
    assert.equal(warrior.hits, mine + 20);
  });

  test('Navrey may leave a lucky coin', () => {
    assert.ok(
      (NAVREY.script.loot ?? []).some(
        (line) => 'item' in line && line.item === 'lucky coin' && line.chance === 0.1,
      ),
    );
  });

  test('a revenant hunts its murderer and is gone when the murderer dies; one at a time', async () => {
    const { s, being } = await world(['khaldun revenant'], 'uor');
    const murderer = being(s.person(0x7002, 'Murderer', 36, 30));
    const revenant = raiseRevenant({ map: 0, x: 34, y: 30, z: 0 }, murderer);
    assert.ok(revenant, 'one rises');
    assert.equal(revenant.target?.serial, murderer.serial);
    assert.equal(
      raiseRevenant({ map: 0, x: 34, y: 30, z: 0 }, murderer),
      undefined,
      'not a second',
    );
    s.combat.kill(s.world.mobiles.get(murderer.serial)!, undefined);
    s.clock.advance(3000);
    assert.ok(revenant.gone, 'gone with the murderer');
    assert.equal(hunted(murderer), false);
  });

  test('a revenant made by staff, with nobody to hunt, does not stay', async () => {
    const { s, spawn } = await world(['khaldun revenant'], 'uor');
    const revenant = spawn('khaldun revenant');
    s.person(0x7008, 'Passer-by', 37, 30);
    s.clock.advance(3000);
    assert.ok(revenant.gone);
  });

  test("a kraken's water ball: three tenths of the foe's health, ten at least, forty at most, once a minute", async () => {
    const { s, being, spawn } = await world(['kraken'], 'uor');
    const kraken = spawn('kraken');
    const foe = being(s.person(0x7003, 'Foe', 36, 30));
    foe.setHits(foe.hitsMax);
    const before = foe.hits;
    kraken.attack(foe);
    waterBall(kraken);
    assert.ok(foe.hits < before, 'it is struck');
    assert.ok(before - foe.hits <= Math.max(10, before * 0.3) + 0.5);
    const after = foe.hits;
    waterBall(kraken);
    assert.equal(foe.hits, after, 'not again within the minute');
  });

  test("the leviathan's artifacts: twenty-two, and one goes to the pack", async () => {
    const { s, being } = await world(['leviathan'], 'ej');
    assert.equal(LEVIATHAN_ARTIFACTS.length, 22);
    const killer = being(s.person(0x7004, 'Killer', 36, 30));
    const pack = () => killer.pack?.contents().length ?? 0;
    const had = pack();
    assert.ok(giveLeviathanArtifact(killer));
    assert.equal(pack(), had + 1);
  });

  test('one a salvage hook pulls up is of High Seas, and is gone at a restart', async () => {
    assert.equal(HP_KRAKEN.script.since, 'hs');
    const { spawn, restarted } = await world(['hpkraken', 'kraken'], 'ej');
    const pulled = spawn('hpkraken');
    const plain = spawn('kraken', 40);
    const again = await restarted();
    assert.equal(again.s.world.mobiles.has(pulled.serial), false, 'the salvaged one is gone');
    assert.ok(again.s.world.mobiles.has(plain.serial), 'a plain kraken stays');
  });

  test('the crystal sea serpent breathes fire; deep sea serpents are coloured', async () => {
    assert.ok((CRYSTAL_SERPENT.script.abilities ?? []).some((one) => one.name === 'fire breath'));
    const { spawn } = await world(['deep sea serpent'], 'uor');
    const serpent = spawn('deep sea serpent');
    assert.ok(serpent.hue >= 0x8a0 && serpent.hue <= 0x8a4, `hue 0x${serpent.hue.toString(16)}`);
  });

  test('a changeling takes its foe’s shape, and is itself again after a restart', async () => {
    const { s, being, spawn, restarted } = await world(['changeling'], 'ml');
    const changeling = spawn('changeling');
    const [body, name] = [changeling.body, changeling.name];
    const foe = being(s.person(0x7005, 'Mirrored', 35, 30));
    changeling.attack(foe);
    withLuck(0, () => CHANGELING.script.onThink!(changeling));
    assert.equal(changeling.name, 'Mirrored');
    assert.equal(changeling.body, 400);
    const again = await restarted();
    const back = again.creature(changeling.serial);
    assert.equal(back.name, name);
    assert.equal(back.body, body);
  });

  test('Barracoon, turned to a ratman, is himself again three minutes on, over a restart too', async () => {
    const { s, being, spawn, restarted } = await world(['barracoon'], 'aos');
    const barracoon = spawn('barracoon');
    const foe = being(s.person(0x7006, 'Foe', 35, 30));
    for (let i = 0; i < 50 && barracoon.body === 400; i++)
      withLuck(0.01 + i / 1000, () => BARRACOON.script.onHit!(barracoon, foe, 0));
    assert.equal(barracoon.body, 42, 'a ratman');
    const again = await restarted();
    const back = again.creature(barracoon.serial);
    again.s.clock.advance(60_000);
    BARRACOON.script.onThink!(back);
    assert.equal(back.body, 42, 'still a ratman within his three minutes');
    again.s.clock.advance(121_000);
    BARRACOON.script.onThink!(back);
    assert.equal(back.body, 400, 'himself again after them');
  });

  test('copper and valorite elementals give back harm no resistance lessens', async () => {
    const { s, being, spawn } = await world(['copper elemental'], 'aos');
    const elemental = spawn('copper elemental');
    const striker = being(s.person(0x7007, 'Striker', 35, 30));
    striker.setResistMod('suit', { energy: 70 });
    striker.setHits(striker.hitsMax);
    const before = striker.hits;
    noteHurt(elemental, striker, 40);
    giveBack(elemental, striker, false);
    assert.equal(before - striker.hits, 20);
  });

  test("Mondain's Legacy kinds drop arcanist scrolls from Mondain's Legacy on", () => {
    const line = arcanistScrolls(0, 2);
    assert.equal(line.since, 'ml');
    for (const kind of [SATYR, TROGLODYTE, DREAD_HORN])
      assert.ok(
        (kind.script.loot ?? []).some((one) => 'since' in one && one.since === 'ml' && 'of' in one),
      );
  });

  test("Despise's overlords and wisps carry fame and karma", () => {
    assert.equal(CORRUPTED_WISP.script.fame, 8000);
    assert.equal(CORRUPTED_WISP.script.karma, -8000);
    assert.equal(ENSORCELED_WISP.script.karma, 8000);
  });

  test('orcs, ratmen and lizardmen have names of their own; ophidians one of their two', async () => {
    const { spawn } = await world(['orc', 'ratman', 'lizardman', 'ophidian warrior'], 'uor');
    assert.ok(ORC_NAMES.includes(spawn('orc').name));
    assert.ok(RATMAN_NAMES.includes(spawn('ratman', 36).name));
    assert.ok(LIZARDMAN_NAMES.includes(spawn('lizardman', 38).name));
    assert.ok(
      ['an ophidian warrior', 'an ophidian enforcer'].includes(spawn('ophidian warrior', 40).name),
    );
  });

  test('a raptor may be tamed, for two hands, and eats meat', () => {
    assert.equal(RAPTOR.script.taming, 107.1);
    assert.equal(RAPTOR.script.petSlots, 2);
    assert.deepEqual(RAPTOR.script.eats, ['meat']);
  });

  test('a made thing takes no food', () => {
    for (const kind of [GOLEM, GADGETRY]) assert.deepEqual(kind.script.eats, []);
  });
});
