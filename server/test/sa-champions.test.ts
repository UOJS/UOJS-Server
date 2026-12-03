import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { CHAMPION_LOOT } from '../scripts/game/features/champion-spawns/_artifacts.ts';
import {
  LAVA_PITS,
  abyssalInfernal,
  condemnation,
  creepingDeath,
  fiendishCalling,
  howlOfTheLich,
  lichStruck,
  markOfOne,
  meteors,
  primevalLich,
  teleportTaunt,
  unholyTouch,
} from '../scripts/game/creatures/_sa-champions.ts';
import { spawnPixies } from '../scripts/game/creatures/named/_champions.ts';
import { PUZZLE_REWARDS } from '../scripts/game/features/champion-spawns/primeval-lich-puzzle.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Stygian Abyss's champion spawns of Felucca (the Abyssal Infernal's and the
 * Primeval Lich's), the expansion's scrolls of power, and Mondain's Legacy's
 * scrolls of transcendence and levelling rewards.
 */

const KINDS = [
  'horde minion',
  'chaos daemon',
  'stone harpy',
  'arcane daemon',
  'pit fiend',
  'moloch',
  'arch daemon',
  'abyssal abomination',
  'gore fiend',
  'vampire bat',
  'flesh golem',
  'dark wisp',
  'undead gargoyle',
  'wight',
  'skeletal drake',
  'dream wraith',
  'primeval lich',
  'abyssal infernal',
  'shadow dweller',
  'summoned air elemental',
  'summoned earth elemental',
  'summoned fire elemental',
  'summoned water elemental',
  'pixie',
];

interface TypeInfo {
  key: string;
  name: string;
  champion: string;
  since: string | null;
  levels: string[][];
  skull: string | null;
  artifacts: { unique: string[]; shared: string[]; decorative: string[] };
}
interface Spawns {
  generate(): number;
  status(): { id: string; type: string; active: boolean }[];
  types(): TypeInfo[];
  scrollSkills(): string[];
}
interface State {
  active: boolean;
  type: string;
  level: number;
  kills: number;
  out: number[];
  champion?: number;
}

const skillId = (name: string): number => SKILL_NAMES.indexOf(name);

async function world(era: EraKey) {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  const wanted = new Set(KINDS.map((key) => key.replaceAll(' ', '')));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const spawns = s.world.services.get('champion-spawns') as unknown as Spawns;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const stateOf = (id: string): State =>
    s.world.scriptData.get('champion-spawns')?.get(`spawn:${id}`) as State;
  const set = (id: string, change: Partial<State>): void =>
    s.world.setScriptData('champion-spawns', `spawn:${id}`, { ...stateOf(id), ...change });
  const person = (serial: number, x: number, y: number, map = 0, skills = {}): Mobile => {
    const m = s.person(serial, `P${serial}`, x, y, skills);
    s.world.relocate(m, { x, y, z: 0, map });
    return m;
  };
  const make = (kind: string, x: number, y: number, map = 0): Creature => {
    const made = engine.makeCreature(kind.replaceAll(' ', ''), { map, x, y, z: 0 }, 2);
    assert.ok(made, kind);
    return made;
  };
  const pack = (m: Mobile) =>
    s.world.items.childrenOf(s.world.items.equippedOn(m.serial, 21)!.serial);
  return { s, engine, spawns, being, stateOf, set, person, make, pack };
}

describe("Stygian Abyss's champion spawns of Felucca", () => {
  test('the Abyss and the Lich are raised only from Stygian Abyss, of Terror and Infuse', async () => {
    const ml = await world('ml');
    ml.spawns.generate();
    const ids = ml.spawns.status().map((one) => one.id);
    assert.ok(!ids.includes('abyss') && !ids.includes('lich'), 'none in ML');
    assert.ok(!ml.spawns.types().some((one) => one.key === 'terror' || one.key === 'infuse'));

    const sa = await world('sa');
    sa.spawns.generate();
    const status = sa.spawns.status();
    assert.equal(status.find((one) => one.id === 'abyss')?.type, 'Terror');
    assert.equal(status.find((one) => one.id === 'lich')?.type, 'Infuse');
    // Both among Felucca's dungeons: one of the seven runs today.
    const dungeons = ['deceit', 'despise', 'destard', 'fire', 'terathan keep', 'abyss', 'lich'];
    assert.equal(status.filter((one) => dungeons.includes(one.id) && one.active).length, 1);
  });

  test('their creatures by rank, all made in Stygian Abyss; their champions; no skull', async () => {
    const { s, spawns } = await world('sa');
    const types = spawns.types();
    const terror = types.find((one) => one.key === 'terror')!;
    const infuse = types.find((one) => one.key === 'infuse')!;
    assert.deepEqual(terror.levels, [
      ['horde minion', 'chaos daemon'],
      ['stone harpy', 'arcane daemon'],
      ['pit fiend', 'moloch'],
      ['arch daemon', 'abyssal abomination'],
    ]);
    assert.deepEqual(infuse.levels, [
      ['gore fiend', 'vampire bat'],
      ['flesh golem', 'dark wisp'],
      ['undead gargoyle', 'wight'],
      ['skeletal drake', 'dream wraith'],
    ]);
    assert.equal(terror.champion, 'abyssal infernal');
    assert.equal(infuse.champion, 'primeval lich');
    assert.equal(terror.since, 'sa');
    assert.equal(terror.skull, null);
    for (const kind of [...terror.levels.flat(), ...infuse.levels.flat()])
      assert.ok(s.world.content.creatures[kind.replaceAll(' ', '')], kind);
    // The champions are Stygian Abyss's (not High Seas').
    const all = await bestiary();
    for (const key of ['primevallich', 'abyssalinfernal'])
      assert.equal(
        (all.find((kind) => kind.key === key) as { script?: { since?: string } }).script?.since,
        'sa',
      );
  });

  test("only Stygian Abyss's artifacts: their own, shared and decorative; Light's Rampart left out", () => {
    const keys = (champion: string) => {
      const loot = CHAMPION_LOOT[champion]!;
      return {
        unique: (loot.unique ?? []).map((one) => one.key),
        shared: loot.shared.map((one) => one.key),
        decorative: loot.decorative.map((one) => one.key),
        clilocs: [...(loot.unique ?? []), ...loot.shared, ...loot.decorative].map(
          (one) => one.cliloc,
        ),
      };
    };
    const infernal = keys('abyssal infernal');
    const lich = keys('primeval lich');
    assert.deepEqual(infernal.unique, [
      'tongue of the beast',
      'deaths head',
      'wall of hungry mouths',
      'abyssal blade',
    ]);
    assert.deepEqual(lich.unique, ['banshees call', 'cast off zombie skin', 'channelers defender']);
    assert.ok(lich.shared.includes('token of holy favor'));
    assert.ok(!lich.unique.includes('lights rampart'));
    // Every one's words are of Stygian Abyss or before: none of High Seas' (from 1114000) or later.
    for (const cliloc of [...infernal.clilocs, ...lich.clilocs])
      assert.ok(cliloc < 1114000, `${cliloc}`);
  });

  test("the Primeval Lich's howl, creeping death, unholy touch and teleport taunt", async () => {
    const { s, engine, being, person, make } = await world('sa');
    const lich = make('primeval lich', 6000, 1000);
    const hero = person(1, 6003, 1000, 0, { [skillId('Magery')]: 100 });
    hero.hits = hero.hitsMax = 1000;
    assert.equal(howlOfTheLich(lich), 1, 'the hero within sixteen tiles');
    assert.equal(hero.hits, 800, 'three fifths of their health in cold, at most 200');
    hero.hits = 1000;
    assert.equal(creepingDeath(lich), 1);
    const dwellersNear = (): Creature[] =>
      lich.nearby(4).filter((one) => one.kind === 'shadowdweller') as Creature[];
    assert.equal(dwellersNear().length, 0, 'its lightning calls none');
    // Struck by a blow or a spell, one time in twenty: two or three about it, after the one who struck.
    withLuck(0.5, () => lichStruck(lich, 'got melee attack', being(hero)));
    assert.equal(dwellersNear().length, 0, 'not every time');
    withLuck(0, () => lichStruck(lich, 'damaged by spell', being(hero)));
    const dwellers = dwellersNear();
    assert.ok(dwellers.length >= 2 && dwellers.length <= 3, `${dwellers.length} dwellers`);
    assert.ok(
      dwellers.every((one) => one.passing),
      'of the fight: gone at a restart',
    );
    for (const one of dwellers) engine.remove(one);
    // Its touch is tried as it thinks, though it lands no blow: within eight tiles.
    const mage = person(2, 6009, 1000, 0, { [skillId('Magery')]: 100 });
    const magery = (): number => being(mage).skill('Magery');
    withLuck(0, () => primevalLich().think!(lich, being(mage)));
    assert.equal(magery(), 100, 'not from nine tiles');
    s.world.relocate(mage, { x: 6008, y: 1000, z: 0, map: 0 });
    withLuck(0, () => primevalLich().think!(lich, being(mage)));
    assert.ok(magery() < 100, 'drained as it thinks');
    s.world.relocate(mage, { x: 6008, y: 1030, z: 0, map: 0 });
    // Struck from afar, it pulls them to its side.
    s.world.relocate(hero, { x: 6008, y: 1000, z: 0, map: 0 });
    assert.equal(teleportTaunt(lich, being(hero)), true);
    assert.ok(being(hero).distanceTo(lich) <= 1);
    // Through its ability, one time in four (the luck stubbed): hurt from afar.
    s.world.relocate(hero, { x: 6010, y: 1000, z: 0, map: 0 });
    withLuck(0, () => primevalLich().hurt!(lich, being(hero), 10));
    assert.ok(being(hero).distanceTo(lich) <= 1, 'taunted by its own ability');
    // Its touch: a fifth of Magery, less a hundredth for each ten points of Resisting Spells, for thirty seconds.
    const resist = being(hero).skill('Resisting Spells');
    assert.equal(unholyTouch(lich, being(hero)), true);
    assert.equal(being(hero).skill('Magery'), 100 - Math.round((20 - resist / 10) * 10) / 10);
    assert.ok(being(hero).skill('Magery') <= 82);
    assert.equal(unholyTouch(lich, being(hero)), false, 'not again while it lasts');
    lich.remove();
    s.clock.advance(31_000);
    assert.equal(being(hero).skill('Magery'), 100);
  });

  test('the pixies a champion calls are of the fight: gone at a restart', async () => {
    const { being, person, make } = await world('sa');
    const caller = make('wight', 6000, 1000);
    const hero = person(1, 6002, 1000);
    spawnPixies(caller, being(hero));
    const pixies = caller.nearby(3).filter((one) => one.kind === 'pixie') as Creature[];
    assert.ok(pixies.length >= 3);
    assert.ok(pixies.every((one) => one.passing));
  });

  test("the Abyssal Infernal's meteors, condemnation, mark of one and fiendish calling", async () => {
    const { s, being, person, make } = await world('sa');
    const infernal = make('abyssal infernal', 6995, 733);
    const hero = person(1, 6997, 733);
    // Each at once, before it has a moment to think (when it would choose one of its own).
    hero.hits = hero.hitsMax;
    const half = Math.floor(hero.hitsMax / 2);
    assert.equal(markOfOne(infernal, being(hero)), half);
    assert.equal(hero.hits, hero.hitsMax - half, 'half their health gone');
    hero.hits = hero.hitsMax;
    const before = hero.hits;
    // Beside it again, wherever its fighting has taken it.
    s.world.relocate(hero, { x: infernal.x + 1, y: infernal.y, z: infernal.z, map: 0 });
    const condemned = condemnation(infernal);
    assert.ok(condemned?.is(being(hero)));
    assert.ok(
      LAVA_PITS.some((pit) => pit.x === hero.x && pit.y === hero.y),
      'sent to one of the five lava pits',
    );
    s.clock.advance(16_000);
    assert.ok(hero.hits < before, 'it burned while held');
    s.world.relocate(hero, { x: 6997, y: 733, z: 0, map: 0 });
    const called = fiendishCalling(infernal, being(hero));
    assert.equal(called.length, 3, 'a small group');
    assert.ok(called.every((one) => one.kind?.startsWith('summoned')));
    assert.ok(
      called.every((one) => one.passing),
      'of the fight: gone at a restart',
    );
    assert.deepEqual(fiendishCalling(infernal, being(hero)), [], 'none while its last stand');
    // Its ability, one time in twenty as a blow lands (the luck stubbed): another group once those are gone.
    for (const one of called) one.remove();
    withLuck(0, () => abyssalInfernal().hit!(infernal, being(hero), 10));
    assert.ok(
      being(hero)
        .nearby(5)
        .some((one) => one.kind?.startsWith('summoned')),
    );
    // Its meteors, called down far from it by a stand-in that has no powers of its own to choose.
    const bat = make('vampire bat', 6000, 1500);
    s.world.relocate(hero, { x: 6003, y: 1500, z: 0, map: 0 });
    hero.hits = hero.hitsMax;
    const full = hero.hits;
    meteors(bat);
    s.clock.advance(2_000);
    assert.ok(hero.hits <= full - 40, 'burned by the meteors');
  });

  test("the Primeval Lich's death deals scrolls of power on Felucca and, now and then, one of its own artifacts", async () => {
    const { s, spawns, stateOf, set, person, pack } = await world('sa');
    spawns.generate();
    set('lich', { active: true, level: 15, kills: 40, out: [] });
    s.clock.advance(1_000);
    const champion = s.world.mobiles.get(stateOf('lich').champion ?? 0);
    assert.ok(champion, 'the Primeval Lich has come');
    const hero = person(1, champion.x + 1, champion.y);
    withLuck(0.01, () => s.combat.kill(champion, hero));
    const held = pack(hero);
    assert.equal(held.filter((item) => item.data?.kind === 'power scroll').length, 6);
    assert.ok(
      held.some((item) => item.data?.props?.['cliloc'] === 1113529),
      "Banshee's Call, its own",
    );
    assert.equal(held.filter((item) => item.data?.kind === 'champion skull').length, 0, 'no skull');
  });
});

describe("The Primeval Lich's lever puzzle", () => {
  test('eight levers while its spawn runs; six pulled in their order give one of six rewards; a snare sends one into the spawn', async () => {
    const { s, spawns, set, person, pack } = await world('sa');
    spawns.generate();
    set('lich', { active: true });
    s.clock.advance(3_000);
    const state = () =>
      s.world.scriptData.get('primeval-lich-puzzle')?.get('puzzle') as
        { levers: number[]; codes: number[] } | undefined;
    assert.equal(state()?.levers.length, 8);
    const hero = person(1, 6999, 978);
    // Pulled from beside it.
    const pull = (code: number) => {
      const lever = s.world.items.get(state()!.levers[state()!.codes.indexOf(code)]!)!;
      const at = lever.place as { x: number; y: number };
      s.world.relocate(hero, { x: at.x, y: at.y + 1, z: -15, map: 0 });
      s.scripts.use(hero, lever);
    };
    // A snare first: into the spawn.
    pull(0);
    assert.ok(Math.abs(hero.x - 7000) <= 20 && Math.abs(hero.y - 1004) <= 20 && hero.y !== 978);
    // One wrong try: four right of six.
    for (const code of [2, 1, 3, 4, 5, 6]) pull(code);
    assert.equal(s.clilocs(hero).at(-1), 1112378 + 4);
    // Solved: the reward drawn first (the luck stubbed), a scroll of transcendence of a whole point.
    for (const code of [1, 2, 3, 4, 5]) pull(code);
    withLuck(0, () => pull(6));
    assert.equal(s.clilocs(hero).at(-1), 1112384);
    const scroll = pack(hero).find((item) => item.data?.kind === 'scroll of transcendence');
    assert.equal(Number(scroll?.data?.props?.['value']), 1);
    pull(1);
    assert.equal(s.clilocs(hero).at(-1), 1112374, 'already done');
    // Each of the other five, solved again (as on another run), each as likely as the scroll.
    const solveFor = (which: number) => {
      const kept = s.world.scriptData.get('primeval-lich-puzzle')?.get('puzzle') as object;
      s.world.setScriptData('primeval-lich-puzzle', 'puzzle', { ...kept, solvedBy: undefined });
      for (const code of [1, 2, 3, 4, 5]) pull(code);
      withLuck((which + 0.5) / PUZZLE_REWARDS.length, () => pull(6));
      return pack(hero).at(-1)!;
    };
    const black = solveFor(1);
    assert.equal(black.itemId, 0x0eca);
    assert.equal(black.data?.name, 'a black bone container');
    assert.ok(s.scripts.thing(black).isContainer, 'it holds things');
    assert.equal(solveFor(2).data?.name, 'a red bone container');
    assert.equal(solveFor(3).itemId, 0x0428, 'a gruesome standard');
    const gems = solveFor(4);
    assert.equal(gems.data?.name, 'a bag of gems');
    const inside = s.world.items.childrenOf(gems.serial);
    assert.equal(new Set(inside.map((one) => one.itemId)).size, 9, 'each of the nine gems');
    assert.equal(
      inside.reduce((sum, one) => sum + (one.amount ?? 1), 0),
      45,
      'five of each',
    );
    assert.equal(solveFor(5).data?.props?.['cliloc'], 1112400, 'a mummified corpse');
    // The spawn at rest, the levers are gone.
    set('lich', { active: false });
    s.clock.advance(3_000);
    assert.equal(state(), undefined);
  });
});

describe("Stygian Abyss's scrolls of power", () => {
  test('Throwing and Mysticism from Stygian Abyss, not before; never Imbuing, a trade', async () => {
    const sa = (await world('sa')).spawns.scrollSkills();
    assert.ok(sa.includes('Throwing') && sa.includes('Mysticism'));
    assert.ok(!sa.includes('Imbuing'));
    const ml = (await world('ml')).spawns.scrollSkills();
    assert.ok(!ml.includes('Throwing') && !ml.includes('Mysticism'));
    assert.ok(ml.includes('Spellweaving'));
  });
});

describe("Scrolls of transcendence (Mondain's Legacy)", () => {
  async function reader(skills: Record<string, number>) {
    const w = await world('ml');
    const hero = w.person(
      1,
      30,
      30,
      0,
      Object.fromEntries(Object.entries(skills).map(([name, points]) => [skillId(name), points])),
    );
    const read = (skill: string, value: number) => {
      const scroll = w.being(hero).give('scroll of transcendence', 1)!;
      scroll.set('skill', skill);
      scroll.set('value', value);
      w.s.scripts.use(hero, w.s.world.items.get(scroll.serial)!);
      return scroll;
    };
    return { ...w, hero, read };
  }

  test('named from its data; read, it raises the skill within its cap, and is used up', async () => {
    const { s, hero, being, read } = await reader({ Magery: 50 });
    const scroll = being(hero).give('scroll of transcendence', 1)!;
    scroll.set('skill', 'Magery');
    scroll.set('value', 3);
    assert.deepEqual(scroll.ownTooltip, [{ cliloc: 1076759, args: 'magery\t3.0 Skill Points' }]);
    const used = read('Magery', 0.7);
    assert.equal(being(hero).baseSkill('Magery'), 50.7);
    assert.equal(used.exists, false, 'used up');
    assert.equal(s.clilocs(hero).at(-1), 1049513);
    // Near the cap, what is over is lost.
    hero.skills[skillId('Magery')] = 998;
    read('Magery', 1);
    assert.equal(being(hero).baseSkill('Magery'), 100);
  });

  test('refused for a skill held or set to fall, or at its cap', async () => {
    const { s, hero, being, read } = await reader({ Magery: 50, Fencing: 100 });
    hero.skillLocks[skillId('Magery')] = 2;
    const kept = read('Magery', 0.5);
    assert.equal(being(hero).baseSkill('Magery'), 50);
    assert.equal(s.clilocs(hero).at(-1), 1094935);
    assert.equal(kept.exists, true, 'not used up');
    read('Fencing', 0.5);
    assert.equal(being(hero).baseSkill('Fencing'), 100);
    assert.equal(s.clilocs(hero).at(-1), 1094935);
  });

  test('at the total cap it takes what is over from a skill set to fall, or is refused', async () => {
    const skills = {
      Magery: 50,
      Swordsmanship: 100,
      Tactics: 100,
      Anatomy: 100,
      Healing: 100,
      Parrying: 100,
      Meditation: 100,
      Fencing: 50,
    };
    const { s, hero, being, read } = await reader(skills);
    read('Magery', 0.5);
    assert.equal(being(hero).baseSkill('Magery'), 50, 'no skill set to fall');
    assert.equal(s.clilocs(hero).at(-1), 1094935);
    hero.skillLocks[skillId('Fencing')] = 1;
    read('Magery', 0.5);
    assert.equal(being(hero).baseSkill('Magery'), 50.5);
    assert.equal(being(hero).baseSkill('Fencing'), 49.5);
  });
});

describe("A champion spawn's levelling rewards (Mondain's Legacy)", () => {
  /** Kills one of a spawn's creatures, the rolls of the reward's own choosing given. */
  async function kill(
    era: EraKey,
    id: string,
    map: number,
    rolls: { first: number; kind?: number },
  ) {
    const w = await world(era);
    w.spawns.generate();
    w.set(id, { active: true, level: 0, kills: 0 });
    const victim = w.make('gore fiend', 100, 100, map);
    (victim.data as Record<string, unknown>)['championSpawn'] = id;
    (victim.data as Record<string, unknown>)['championRank'] = 0;
    const hero = w.person(1, 101, 100, map);
    const real = Math.random;
    let mine = 0;
    Math.random = () => {
      const fromReward = /levellingReward/.test(new Error().stack?.split('\n')[2] ?? '');
      if (!fromReward) return 0.5;
      mine++;
      return mine === 1 ? rolls.first : (rolls.kind ?? 0);
    };
    try {
      w.s.combat.kill(w.s.world.mobiles.get(victim.serial)!, hero);
    } finally {
      Math.random = real;
    }
    const scrolls = w
      .pack(hero)
      .filter(
        (item) =>
          item.data?.kind === 'scroll of transcendence' || item.data?.kind === 'power scroll',
      );
    return { ...w, hero, scrolls };
  }

  test('on Felucca one kill in a thousand: a scroll of transcendence of 0.6 to 1.0, or a wondrous scroll of power', async () => {
    const sot = await kill('ml', 'deceit', 0, { first: 0.0005, kind: 0.1 });
    assert.equal(sot.scrolls.length, 1);
    assert.equal(sot.scrolls[0]!.data?.kind, 'scroll of transcendence');
    const value = Number(sot.scrolls[0]!.data?.props?.['value']);
    assert.ok(value >= 0.6 && value <= 1.0, `${value}`);
    assert.ok(sot.s.clilocs(sot.hero).includes(1094936));

    const ps = await kill('ml', 'deceit', 0, { first: 0.0005, kind: 0.9 });
    assert.equal(ps.scrolls[0]!.data?.kind, 'power scroll');
    assert.equal(Number(ps.scrolls[0]!.data?.props?.['value']), 105);
    assert.match(
      String(ps.scrolls[0]!.data?.name ?? ''),
      /^a wondrous scroll of .* \(105 Skill\)$/,
    );
    assert.ok(ps.s.clilocs(ps.hero).includes(1049524));

    const none = await kill('ml', 'deceit', 0, { first: 0.002 });
    assert.equal(none.scrolls.length, 0, 'not this time');
  });

  test('on Ilshenar fifteen in ten thousand: a scroll of transcendence of 0.1 to 0.5; none before ML', async () => {
    const ilshenar = await kill('ml', 'valor', 2, { first: 0.001 });
    assert.equal(ilshenar.scrolls.length, 1);
    const value = Number(ilshenar.scrolls[0]!.data?.props?.['value']);
    assert.ok(value >= 0.1 && value <= 0.5, `${value}`);
    const se = await kill('se', 'deceit', 0, { first: 0 });
    assert.equal(se.scrolls.length, 0, 'none before Mondain’s Legacy');
  });
});
