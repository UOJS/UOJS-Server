import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

/**
 * Creatures of the game that the extracted data could not make (a body set
 * by a condition, or a person's body) and that have a script of their own;
 * and the kinds the world's spawn points ask for.
 */

const bare = (key: string): string => key.toLowerCase().replaceAll(' ', '');

/** Each of them, with the expansion it came with ('always' for one of every era) and the bodies it may have. */
const ADDED: Readonly<
  Record<string, readonly [since: EraKey | 'always', bodies: readonly number[]]>
> = {
  nightmare: ['always', [116, 177, 178, 179]],
  neira: ['lbr', [401]],
  barracoon: ['lbr', [400]],
  'morg bergen': ['always', [400]],
  'tavara sewel': ['always', [401]],
  'grimmoch drummel': ['always', [400]],
  'lysander gathenwale': ['always', [400]],
  'chaos dragoon': ['always', [400]],
  'chaos dragoon elite': ['always', [400]],
  'ice snake': ['always', [52]],
  jwilson: ['always', [51]],
  parrot: ['always', [831]],
  'enraged rabbit': ['always', [0xcd]],
  'enraged hart': ['always', [0xea]],
  'enraged hind': ['always', [0xed]],
  'enraged black bear': ['always', [0xd3]],
  'enraged eagle': ['always', [5]],
  protector: ['ml', [401]],
  'elf brigand': ['ml', [605, 606]],
  gregorio: ['ml', [400]],
  'gargish outcast': ['sa', [666, 667]],
  'gargish rouser': ['sa', [666, 667]],
  'enraged colossus': ['sa', [829]],
  'soulbound pirate captain': ['hs', [400]],
  'soulbound pirate raider': ['hs', [400]],
  'soulbound swashbuckler': ['hs', [400]],
  'soulbound apprentice mage': ['hs', [124]],
  'pumpkin head': ['tol', [1246, 1247]],
  'cursed metallic knight': ['ej', [147]],
  'cursed metallic mage': ['ej', [148]],
  'wildfire ostard': ['ej', [0xda]],
};
/** Those that are people to look at, who come into the world dressed. */
const DRESSED = [
  'neira',
  'barracoon',
  'morg bergen',
  'tavara sewel',
  'grimmoch drummel',
  'lysander gathenwale',
  'chaos dragoon',
  'chaos dragoon elite',
  'protector',
  'elf brigand',
  'gregorio',
  'gargish outcast',
  'gargish rouser',
  'soulbound pirate captain',
  'soulbound pirate raider',
  'soulbound swashbuckler',
];

/**
 * What the world's spawn points name that is no creature of the bestiary:
 * things other systems keep or make (crops, camps, treasure chests, quest
 * things), and people of the towns and the quests, who are the people's
 * (game/people) and the quests' to describe.
 */
const NOT_CREATURES = new Set([
  // Things.
  'ariellesbauble',
  'automatonstatue',
  'barrelofbarley',
  'blightedcotton',
  'bookofcircles',
  'citadeltele',
  'creepyweeds',
  'crystalfieldtele',
  'cubenclosure',
  'denthesjournal',
  'eggs',
  'exoduschest',
  'farmablecotton',
  'farmableflax',
  'flintslogbook',
  'magickey',
  'miniaturemushroom',
  'minotaurartifact',
  'mushroomtrap',
  'nestwithegg',
  'netherboltscroll',
  'powergenerator',
  'prismaticcrystal',
  'pumpkin',
  'roseoftrinsic',
  'samplesofcorruptedwater',
  'serpentnest',
  'set',
  'shrinemantra',
  'sosariasap',
  'thornybriar',
  'treasurelevel1',
  'treasurelevel2',
  'treasurelevel3',
  'treasurelevel4',
  'tribalberry',
  // Camps.
  'bankercamp',
  'brigandcamp',
  'elfbrigandcamp',
  'healercamp',
  'lizardmencamp',
  'magecamp',
  'orccamp',
  'ratcamp',
  // People: the elves of Heartwood, the gargoyles of Ter Mur, and quest givers.
  'abbein',
  'alelle',
  'alethanian',
  'aluniol',
  'aneen',
  'athialon',
  'bolaevin',
  'daelas',
  'jothan',
  'mallew',
  'nythalia',
  'olaeni',
  'rebinil',
  'taellia',
  'tyleelor',
  'vicaie',
  'yellienir',
  'ansellagryen',
  'jedahentille',
  'gargishrefugee',
  'gargishwanderinghealer',
  'gargishwarrior',
  'queenzhah',
  'xeninlor',
  'prassel',
  'xmlquestnpc',
]);

describe('the creatures the extracted data could not make', () => {
  let all: Awaited<ReturnType<typeof bestiary>>;
  before(async () => {
    all = await bestiary();
  });
  const world = async (era: EraKey | undefined, keys?: readonly string[]) => {
    const s = scene();
    const wanted = keys ? new Set(keys.map(bare)) : undefined;
    for (const kind of all) if (!wanted || wanted.has(kind.key)) s.scripts.builtin(kind);
    if (era) s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    return s;
  };
  /** What the added creatures call to their side or leave behind, which must be there with them. */
  const COMPANY = [
    'ratman',
    'ratman archer',
    'ratman mage',
    'swamp dragon',
    'animated weapon',
    'rising colossus',
    'void manifestation',
  ];

  test('each has a script, of the era it came with', () => {
    for (const [key, [since]] of Object.entries(ADDED)) {
      const found = all.filter((kind) => kind.made === 'creature' && kind.key === bare(key));
      assert.equal(found.length, 1, `${key}: ${found.length} scripts`);
      const script = (found[0] as unknown as { script: { since?: string; name?: string } }).script;
      assert.equal(script.since ?? 'always', since, key);
      assert.ok(script.name, `${key} has no name`);
    }
  });

  test('before Age of Shadows the older ones can be spawned, and the later ones are not there', async () => {
    const s = await world('lbr', [...Object.keys(ADDED), ...COMPANY]);
    let x = 20;
    for (const [key, [since, bodies]] of Object.entries(ADDED)) {
      const kind = s.world.content.creatures[bare(key)];
      // The scene is of Lord Blackthorn's Revenge, before Age of Shadows: its champions are there.
      if (since !== 'always' && since !== 'lbr') {
        assert.equal(kind, undefined, `${key} is of ${since}`);
        continue;
      }
      assert.ok(kind, `no ${key}`);
      const made = s.npcs.spawn(bare(key), { map: 0, x: x++, y: 30, z: 0 }, 0);
      assert.ok(made, `${key} was not spawned`);
      assert.ok(bodies.includes(made.body), `${key} of body ${made.body}`);
      assert.ok(made.hits > 0 && made.name.length > 0, key);
    }
  });

  test('in Endless Journey every one can be spawned, the people among them dressed, and dies without complaint', async () => {
    const s = await world('ej', [...Object.keys(ADDED), ...COMPANY]);
    const hunter = s.person(1, 'Hunter', 30, 40);
    let x = 20;
    for (const [key, [, bodies]] of Object.entries(ADDED)) {
      assert.ok(s.world.content.creatures[bare(key)], `no ${key}`);
      const made = s.npcs.spawn(bare(key), { map: 0, x: x++, y: 30, z: 0 }, 0);
      assert.ok(made, `${key} was not spawned`);
      assert.ok(bodies.includes(made.body), `${key} of body ${made.body}`);
      assert.ok(made.name.length > 0 && !made.name.startsWith('undefined'), `${key}: ${made.name}`);
      if (DRESSED.includes(key))
        assert.ok(s.scripts.being(made).worn().length >= 2, `${key} came undressed`);
      s.combat.kill(made, hunter);
      assert.deepEqual(s.scripts.errors, [], key);
    }
  });

  test('a nightmare is a mount a tamer of 95.1 may take, in any of its four shapes', async () => {
    const s = await world(undefined, ['nightmare']);
    const kind = s.world.content.creatures['nightmare'];
    assert.deepEqual(
      [kind?.taming, kind?.petSlots, kind?.ridable, kind?.hits, kind?.hideKind, kind?.fame],
      [95.1, 2, true, [298, 315], 'barbed', 14000],
    );
    const shapes = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const made = s.npcs.spawn('nightmare', { map: 0, x: 20 + (i % 10), y: 32, z: 0 }, 0);
      assert.ok(made);
      shapes.add(made.body);
      s.npcs.remove(made);
    }
    assert.deepEqual([...shapes].sort(), [116, 177, 178, 179]);
  });

  test('a chaos dragoon struck down leaves its swamp dragon standing, and Barracoon pipes for his rats', async () => {
    const s = await world(undefined, [...Object.keys(ADDED), ...COMPANY]);
    const hunter = s.person(1, 'Hunter', 30, 40);
    const kinds = (): string[] => [...s.world.mobiles.values()].map((one) => one.npc?.kind ?? '');
    const dragoon = s.npcs.spawn('chaosdragoon', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(dragoon);
    assert.ok(!kinds().includes('swampdragon'));
    s.combat.kill(dragoon, hunter);
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(kinds().filter((kind) => kind === 'swampdragon').length, 1);

    const barracoon = s.npcs.spawn('barracoon', { map: 0, x: 40, y: 40, z: 0 }, 0);
    assert.ok(barracoon);
    const random = Math.random;
    Math.random = () => 0;
    try {
      // He pipes as he is struck by a blow or a spell, not at any harm.
      s.scripts.being(barracoon).order('got melee attack', s.scripts.being(hunter));
    } finally {
      Math.random = random;
    }
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(kinds().filter((kind) => kind === 'ratman').length, 3);
  });

  test('the champions Neira and Barracoon are there for their spawns to raise', async () => {
    const s = await world(undefined, [
      'neira',
      'barracoon',
      'ratman',
      'ratman archer',
      'ratman mage',
    ]);
    const neira = s.world.content.creatures['neira'];
    const barracoon = s.world.content.creatures['barracoon'];
    assert.deepEqual([neira?.hits, neira?.fame, neira?.karma], [[4800, 4800], 22500, -22500]);
    assert.deepEqual([barracoon?.hits, barracoon?.dispels], [[12000, 12000], true]);
    const made = s.npcs.spawn('neira', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(made);
    // Her steed is on her mount layer, and her shroud on her back.
    const layers = s.scripts
      .being(made)
      .worn()
      .map(({ layer }) => layer);
    assert.ok(layers.includes(25) && layers.includes(22), `${layers.join(',')}`);
  });
});

describe('what the spawn points of the world ask for', () => {
  test('every kind of creature they name is one the server has', async () => {
    const s = scene();
    for (const kind of await bestiary()) s.scripts.builtin(kind);
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const known = new Set(Object.keys(s.world.content.creatures));
    // What the extracted data makes with no script is there too.
    const data = JSON.parse(
      readFileSync(join(import.meta.dirname, '..', 'content', 'creatures.json'), 'utf8'),
    ) as Record<string, { bodyIds?: number[]; hits?: unknown; damage?: unknown }>;
    const people = [400, 401, 402, 403, 605, 606, 666, 667];
    for (const [name, entry] of Object.entries(data))
      if (
        entry.bodyIds?.length &&
        entry.hits &&
        entry.damage &&
        !entry.bodyIds.some((body) => people.includes(body))
      )
        known.add(name.toLowerCase());
    const points = JSON.parse(
      readFileSync(join(import.meta.dirname, '..', 'content', 'spawns.json'), 'utf8'),
    ) as { name: string; entries: { kind: string }[] }[];
    assert.ok(points.length > 1000, `${points.length} spawn points`);
    const missing = new Set<string>();
    for (const point of points)
      for (const entry of point.entries) {
        const key = bare(entry.kind);
        if (!known.has(key) && !NOT_CREATURES.has(key)) missing.add(key);
      }
    assert.deepEqual([...missing].sort(), []);
    // And those found wanting once are there now.
    for (const key of [
      'nightmare',
      'protector',
      'icesnake',
      'jwilson',
      'gregorio',
      'elfbrigand',
      'chaosdragoon',
      'chaosdragoonelite',
      'gargishoutcast',
      'gargishrouser',
      'morgbergen',
      'tavarasewel',
      'grimmochdrummel',
      'lysandergathenwale',
    ])
      assert.ok(known.has(key), key);
  });
});
