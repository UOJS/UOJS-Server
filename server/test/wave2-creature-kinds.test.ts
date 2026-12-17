import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { item } from '../src/scripting/index.ts';
import type { Being, Creature, CreatureKind, ItemKind } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import * as magery from '../scripts/game/creatures/summoned/magery.ts';
import { spellHarmShare } from '../scripts/game/magic/_spell-wards.ts';

const CORPSE = 0x2006;
const bare = (key: string): string => key.replaceAll(' ', '');

/** A world of the era said, with the kinds named (creatures and the things defined beside them) and nothing else of the bestiary. */
async function world(kinds: readonly string[], era: EraKey = 'ej', more: readonly ItemKind[] = []) {
  const s = scene();
  for (const kind of more) s.scripts.builtin(kind);
  const wanted = new Set(kinds.map(bare));
  for (const kind of await bestiary()) if (wanted.has(bare(kind.key))) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const hero = s.person(1, 'Hero', 30, 30);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const spawn = (kind: string, x = 31, y = 30): Creature => {
    const made = s.npcs.spawn(bare(kind), { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `${kind} is made`);
    return being(made) as Creature;
  };
  const made = (kind: string): boolean =>
    s.npcs.spawn(bare(kind), { map: 0, x: 40, y: 40, z: 0 }, 0) !== undefined;
  /** Kills a creature and gives back the kinds of what its body holds. */
  const kill = (creature: Creature): string[] => {
    const { x, y } = creature;
    creature.slay(being(hero));
    const corpse = s.world.items.inRange(0, x, y, 0).find((item) => item.itemId === CORPSE);
    assert.ok(corpse, 'it leaves a body');
    return s.world.items
      .childrenOf(corpse.serial)
      .map((item) => String(item.data?.['kind'] ?? item.itemId));
  };
  const packKinds = (): string[] => {
    return (
      being(hero)
        .pack?.contents()
        .map((thing) => thing.kind ?? '') ?? []
    );
  };
  return { s, hero, being, spawn, made, kill, packKinds };
}

/** With every draw the lowest it can be. */
function lucky<T>(run: () => T): T {
  const random = Math.random;
  Math.random = () => 0;
  try {
    return run();
  } finally {
    Math.random = random;
  }
}

const MINE = /^creatures\/(animals|mounts|summoned|named)\//;

describe('what the animals, mounts, summoned and named creatures say of themselves', () => {
  let all: Awaited<ReturnType<typeof bestiary>>;
  const kind = (key: string): CreatureKind['script'] => {
    const found = all.find((one) => one.made === 'creature' && one.key === bare(key));
    assert.ok(found && found.made === 'creature', `${key} is a kind`);
    return found.script;
  };
  before(async () => {
    // What the summoning spells call up is read with the game, not with the bestiary.
    all = [...(await bestiary()), ...Object.values(magery)];
  });

  test('every kind that can be tamed says what it eats', () => {
    const silent = all.filter(
      (one) =>
        one.made === 'creature' &&
        one.script.taming !== undefined &&
        one.script.eats === undefined &&
        MINE.test(String((one as { file?: string }).file ?? 'creatures/animals/')),
    );
    // The monsters are another folder's; of ours, none is left.
    const ours = new Set(['dog', 'horse', 'cat', 'snake', 'walrus', 'nightmare', 'cusidhe']);
    assert.deepEqual(
      silent.filter((one) => ours.has(one.key)).map((one) => one.key),
      [],
    );
    assert.deepEqual(kind('dog').eats, ['meat']);
    assert.deepEqual(kind('horse').eats, ['fruits and vegetables', 'grains and hay']);
    assert.deepEqual(kind('cat').eats, ['meat', 'fish']);
    assert.deepEqual(kind('snake').eats, ['eggs']);
    assert.deepEqual(kind('walrus').eats, ['fish']);
    assert.deepEqual(kind('cu sidhe').eats, ['fruits and vegetables']);
  });

  test('sounds that do not follow one another are each said', () => {
    assert.deepEqual(kind('crane').sounds, {
      idle: 0x4d8,
      anger: 0x4d9,
      attack: 0x4d7,
      death: 0x4d6,
    });
    assert.equal(kind('crane').sound, 1239);
    assert.deepEqual(kind('great hart').sounds, { attack: 0x82, hurt: 0x83, death: 0x84 });
    assert.deepEqual(kind('wild tiger').sounds, {
      idle: 0x673,
      anger: 0x670,
      hurt: 0x672,
      death: 0x671,
    });
    assert.deepEqual(kind('blade spirits').sounds, { anger: 0x23a, attack: 0x3b8, hurt: 0x23a });
    assert.equal(kind('animated weapon').sound, undefined);
    assert.equal(kind('harrower tentacles').sounds?.attack, 0);
  });

  test('a bird gives bird meat and a sheep lamb; scales, blood and fur where the game gives them', () => {
    for (const bird of ['bird', 'eagle', 'chicken', 'turkey', 'macaw', 'swoop'])
      assert.equal(kind(bird).carves?.meatKind, 'bird', bird);
    assert.equal(kind('crane').carves?.meatKind, undefined);
    assert.equal(kind('sheep').carves?.meatKind, 'lamb leg');
    assert.deepEqual(kind('swamp dragon').carves?.scales, { amount: 5, colour: 'green' });
    assert.deepEqual(kind('rikktor').carves?.scales, { amount: 20, colour: 'all' });
    assert.deepEqual(kind('stygian dragon').carves?.scales, {
      amount: 7,
      colour: 'red',
      byBody: { 12: 'yellow' },
    });
    assert.equal(kind('stygian dragon').carves?.dragonBlood, 48);
    assert.equal(kind('slith').carves?.dragonBlood, 8);
    assert.deepEqual(kind('lowland boura').carves?.fur, { amount: 30, hue: 58 });
    assert.deepEqual(kind('kepetch').carves?.fur, { amount: 15, hue: 343 });
  });

  test('the sea’s own swim and never come ashore; a water elemental goes over water too', () => {
    for (const key of ['dolphin', 'charydbis', 'osiredon']) {
      assert.equal(kind(key).swims, true, key);
      assert.equal(kind(key).waterOnly, true, key);
    }
    assert.equal(kind('summoned water elemental').swims, true);
    assert.equal(kind('summoned water elemental').waterOnly, undefined);
    assert.equal(kind('sea horse').swims, true);
  });

  test('those that go only for the evil say so, and a wild swamp dragon dispels', () => {
    for (const key of ['unicorn', 'kirin', 'lord oaks', 'silvani', 'arcane fey'])
      assert.equal(kind(key).goesFor, 'evil', key);
    assert.equal(kind('swamp dragon').dispels, true);
    assert.equal(kind('scaled swamp dragon').dispels, true);
  });

  test('the harrower’s tentacles turn every spell back', () => {
    assert.ok(kind('harrower tentacles').abilities?.some((one) => one.name === 'reflects spells'));
  });

  test('blue kinds that may be fought freely say so', () => {
    for (const key of ['unicorn', 'kirin', 'arcane fey', 'pixie renowned', 'ensorcled wisp']) {
      assert.equal(kind(key).notoriety, 'innocent', key);
      assert.equal(kind(key).initialInnocent, true, key);
    }
    assert.equal(kind('adrian the glorious lord').initialInnocent, true);
    assert.equal(kind('andros the dread lord').initialInnocent, undefined);
    assert.equal(kind('corrupted wisp').notoriety, 'murderer');
    // An escort is blue and protected by the law.
    assert.equal(kind('lenley').initialInnocent, undefined);
  });

  test('kinds that came with a later expansion say which', () => {
    const since: Record<string, string> = {
      beetle: 'aos',
      'hell steed': 'aos',
      'vampire bat': 'aos',
      'shadow knight': 'aos',
      'death adder': 'aos',
      serado: 'se',
      'injured wolf': 'se',
      squirrel: 'ml',
      ferret: 'ml',
      'dread warhorse': 'ml',
      'crimson dragon': 'ml',
      'plague rat': 'sa',
      'night terror': 'sa',
      turkey: 'hs',
      'juvenile umbrascale': 'ej',
    };
    for (const [key, era] of Object.entries(since)) assert.equal(kind(key).since, era, key);
  });

  test('the summoned elementals and daemon have the game’s numbers', () => {
    assert.deepEqual(kind('summoned air elemental').damage, [6, 9]);
    assert.equal(kind('summoned air elemental').wrestling, 80);
    assert.deepEqual(kind('summoned fire elemental').hits, [200, 200]);
    assert.equal(kind('summoned earth elemental').armor, 34);
    assert.deepEqual(kind('summoned daemon').damage, [14, 21]);
    assert.equal(kind('energy vortex').wrestling, 120);
    assert.equal(kind('summoned water elemental').skills?.['Resisting Spells'], 75);
  });
});

describe('what the named creatures do', () => {
  test('a title is set beside the name, not joined to it', async () => {
    const { spawn } = await world([
      'neira',
      'barracoon',
      'gregorio',
      'morg bergen',
      'serado',
      'meraktus',
      'tormented minotaur',
      'wyvern renowned',
      'adrian the glorious lord',
    ]);
    const titles: Record<string, [string, string]> = {
      neira: ['Neira', 'the necromancer'],
      barracoon: ['Barracoon', 'the piper'],
      gregorio: ['Gregorio', 'the brigand'],
      'morg bergen': ['Morg Bergen', 'the Cursed'],
      serado: ['Serado', 'the awakened'],
      meraktus: ['Meraktus', 'the Tormented'],
      'wyvern renowned': ['Wyvern', '[Renowned]'],
      'adrian the glorious lord': ['Adrian', 'the Glorious Lord'],
    };
    let x = 40;
    for (const [key, [name, title]] of Object.entries(titles)) {
      const one = spawn(key, (x += 3), 60);
      assert.equal(one.name, name, key);
      assert.equal(one.title, title, key);
    }
  });

  test('Neira steps and swings a fifth quicker below a quarter of her health, and as she was above it', async () => {
    const { hero, being, spawn } = await world(['neira']);
    const neira = spawn('neira');
    assert.equal(neira.boost?.speed, undefined);
    neira.setHits(Math.floor(neira.hitsMax / 4) - 1);
    neira.damage(1, being(hero));
    assert.equal(neira.boost?.speed, 1.2);
    neira.setHits(neira.hitsMax);
    neira.damage(1, being(hero));
    assert.equal(neira.boost?.speed, undefined);
  });

  test('Gregorio may be harmed only by one who holds the quest Guilty', async () => {
    const { hero, being, spawn } = await world(['gregorio', 'gregorio-guilty'], 'ml');
    const gregorio = spawn('gregorio');
    const engine = being(hero).engine;
    assert.equal(engine.forbidden('harm', being(hero), gregorio), '#1075456');
    assert.equal(engine.forbidden('harm', gregorio, being(hero)), undefined);
  });

  test('Lord Oaks takes a tenth of a spell’s harm while his queen lives', async () => {
    const { s, hero, being, spawn } = await world(['lord oaks', 'silvani']);
    const oaks = spawn('lord oaks');
    assert.equal(spellHarmShare(oaks), 1);
    oaks.order('got melee attack', being(hero));
    const queen = being(s.world.mobiles.get(Number(oaks.data['queen']))!) as Creature;
    assert.equal(queen.kind, 'silvani');
    assert.equal(spellHarmShare(oaks), 0.1);
    queen.slay(being(hero));
    assert.equal(spellHarmShare(oaks), 1);
  });

  test('a renowned creature’s artifact goes to one who fought it', async () => {
    const { hero, being, spawn, packKinds } = await world([
      'acid elemental renowned',
      'breastplate of the berserker',
    ]);
    const renowned = spawn('acid elemental renowned');
    renowned.damage(50, being(hero));
    lucky(() => renowned.slay(being(hero)));
    assert.ok(packKinds().includes('breastplate of the berserker'), packKinds().join(', '));
  });

  test('one who kills a renowned creature with a single blow, never having harmed it before, has fought it', async () => {
    const { hero, being, spawn, packKinds } = await world([
      'acid elemental renowned',
      'breastplate of the berserker',
    ]);
    const renowned = spawn('acid elemental renowned');
    lucky(() => renowned.damage(100_000, being(hero)));
    assert.ok(renowned.dead);
    assert.ok(packKinds().includes('breastplate of the berserker'), packKinds().join(', '));
  });

  test('nobody fought it, and no artifact is made', async () => {
    const { spawn, packKinds } = await world([
      'acid elemental renowned',
      'breastplate of the berserker',
    ]);
    const renowned = spawn('acid elemental renowned');
    lucky(() => renowned.slay());
    assert.ok(!packKinds().includes('breastplate of the berserker'));
  });

  test('Meraktus leaves a hedge of the labyrinth and the chains of the tormented', async () => {
    const { spawn, kill } = await world([
      'meraktus',
      'tormented minotaur',
      'minotaur hedge',
      'tormented chains',
      'bone pile',
    ]);
    const held = lucky(() => kill(spawn('meraktus', 34, 30)));
    assert.ok(held.includes('minotaur hedge'), held.join(', '));
    assert.ok(held.includes('tormented chains'), held.join(', '));
  });

  test('a gaman that was no one’s leaves its horns from Mondain’s Legacy on, and not before', async () => {
    // The horns are a quest's thing (game/quests/heartwood.ts): a stand-in of the same name here.
    const horns = (): ItemKind => item('gaman horns', { graphic: 0x1084 });
    const later = await world(['gaman'], 'ml', [horns()]);
    assert.ok(later.kill(later.spawn('gaman', 34, 30)).includes('gaman horns'));
    const earlier = await world(['gaman'], 'se', [horns()]);
    assert.ok(!earlier.kill(earlier.spawn('gaman', 34, 30)).includes('gaman horns'));
  });

  test('Serado’s resistances rise as it is hurt', async () => {
    const { hero, being, spawn } = await world(['serado']);
    const serado = spawn('serado');
    assert.equal(serado.resists.physical, 30);
    serado.setHits(Math.floor(serado.hitsMax / 2));
    serado.order('got melee attack', being(hero));
    assert.equal(serado.resists.physical, 62);
    assert.equal(serado.resists.poison, 92);
  });

  test('ferrets say dook to one another, and then keep quiet a while', async () => {
    const { s, spawn } = await world(['ferret'], 'ml');
    const one = spawn('ferret', 31, 30);
    const other = spawn('ferret', 32, 30);
    s.clock.advance(5_000);
    assert.ok(
      Number(one.data['ferretQuietUntil'] ?? 0) > 0 ||
        Number(other.data['ferretQuietUntil'] ?? 0) > 0,
    );
  });

  test('before Age of Shadows a beetle is not there; a summoned daemon has its plain body, and its winged one after', async () => {
    const old = await world(['beetle', 'summoned daemon', 'squirrel'], 'lbr');
    assert.equal(old.made('beetle'), false);
    assert.equal(old.made('squirrel'), false);
    assert.equal(old.spawn('summoned daemon').body, 9);
    const aos = await world(['beetle', 'summoned daemon'], 'aos');
    assert.equal(aos.made('beetle'), true);
    assert.equal(aos.spawn('summoned daemon').body, 10);
  });
});
