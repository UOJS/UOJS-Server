import { deedable } from '../scripts/game/economy/commodity-deed.ts';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Creature, Thing, Weapon } from '../src/scripting/index.ts';
import { loadContent, type Content } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { DOOM_ARTIFACTS } from '../scripts/game/features/doom/_artifacts.ts';
import {
  DOOM_STEALABLES,
  type Stealable,
} from '../scripts/game/features/stealable-artifacts/_doom.ts';
import { EQUAL_LEGACY, TOL_REWARDS } from '../scripts/game/features/doom/_rework.ts';
import { CREATURE_MOVES } from '../scripts/game/creatures/_creature-moves.ts';
import { PROPERTY, inEra } from '../scripts/game/items/_properties.ts';
import type { DoomRework } from '../scripts/game/features/doom/rework.ts';
import type { StealableArtifacts } from '../scripts/game/features/stealable-artifacts/index.ts';
import type { TolWeaponProperties } from '../scripts/game/items/tol-weapon-properties.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Dungeon Doom's rework, Time of Legends' Publish 96 (9 February 2017): the
 * Gauntlet's fifteen equal rewards, the new artifacts and their recipes, the
 * blood of the Dark Father, the bosses' new skills and moves, Bone Breaker,
 * Swarm and Sparks, Vrulkax's gargish conversions, and Doom's stealable
 * artifacts (Age of Shadows', and the six more and four moved of Publish 96);
 * and Age of Shadows' to High Seas' Doom as it was.
 *
 * On bare maps the size of the real ones, with no terrain.
 */

const MALAS = 3;
const TER_MUR = 5;
const TINKERING = SKILL_NAMES.indexOf('Tinkering');
const STEALING = SKILL_NAMES.indexOf('Stealing');
const TINKER_TOOLS = 0x1eb8;

const REAL: Content = loadContent(
  join(import.meta.dirname, '..', 'content'),
  createLogger('silent'),
);

async function world(era: EraKey = 'tol') {
  const s = scene();
  for (const [id, name, width, height] of [
    [MALAS, 'Malas', 2560, 2048],
    [TER_MUR, 'TerMur', 1280, 4096],
  ] as const)
    s.world.maps.set(id, {
      ...s.world.map(0),
      id,
      name,
      fileIndex: id,
      width,
      height,
      trammelRules: true,
      since: id === MALAS ? 'aos' : 'sa',
      tiles: undefined,
    });
  // Every creature asked for stands on a skeleton's numbers, which their scripts lay theirs over.
  const kinds = [
    'darknightcreeper',
    'fleshrenderer',
    'impaler',
    'shadowknight',
    'abysmalhorror',
    'demonknight',
    'bonedemon',
    'skeletaldragon',
    'darkguardian',
    'wandererofthevoid',
    'varietydealer',
    'vrulkax',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
    crafts: REAL.crafts,
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this part's own scripts are asked to load cleanly: others are being worked on beside it.
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /doom|vrulkax|tol-weapon|recipe|crafting|combat|potions/i.test(String(one.where)),
    ),
    [],
  );
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const at = (m: Mobile, x: number, y: number, map = MALAS): void =>
    void s.world.relocate(m, { map, x, y, z: 0 });
  const spawn = (kind: string, x: number, y: number, map = MALAS): Creature => {
    const made = engine.makeCreature(kind.replace(/ /g, ''), { map, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  return { s, engine, being, at, spawn, pack, service };
}

const props = (thing: Thing | undefined): Record<string, number> =>
  (thing?.data['properties'] as Record<string, number> | undefined) ?? {};

describe("Doom's rework: the Gauntlet's rewards", () => {
  test('fifteen equal rewards: eight old artifacts alone, the four new, a recipe, the other twenty-five, a Prized item', () => {
    assert.equal(TOL_REWARDS.length, 15);
    const alone = TOL_REWARDS.filter((one) => one.kind === 'artifact' && one.keys.length === 1);
    assert.equal(alone.length, 12);
    const condensed = TOL_REWARDS.find((one) => one.kind === 'artifact' && one.keys.length > 1);
    assert.ok(condensed && condensed.kind === 'artifact');
    assert.equal(condensed.keys.length, 25);
    // Every old artifact is in the table once.
    const all = [...EQUAL_LEGACY, ...condensed.keys];
    assert.deepEqual(new Set(all), new Set(DOOM_ARTIFACTS.map((one) => one.key)));
    assert.equal(TOL_REWARDS.filter((one) => one.kind === 'recipe').length, 1);
    assert.equal(TOL_REWARDS.filter((one) => one.kind === 'prized').length, 1);
  });

  test("a Gauntlet boss's reward in Time of Legends is of the fifteen; the new artifacts are made with their properties", async () => {
    const w = await world();
    const doom = w.service<{ generate(): number }>('doom');
    assert.ok(doom.generate() > 0);
    const hero = w.s.person(1, 'Hero', 30, 30);
    w.at(hero, 490, 456);
    w.being(hero).save('doomPoints', 1_000_000);
    const rooms = w.s.world.scriptData.get('doom')?.get('rooms') as { bosses: number[] };
    const boss = w.s.world.mobiles.get(rooms.bosses[0]!)!;
    // The first of the fifteen: the Hat of the Magi.
    withLuck(0, () => w.s.combat.kill(boss, hero));
    assert.ok(w.s.clilocs(hero).includes(1062317));
    const hat = w.pack(hero).find((one) => one.kind === 'hat of the magi');
    assert.ok(hat, 'the Hat of the Magi, a kind of its own');
    assert.equal(hat.data['cliloc'], 1061597);
    assert.equal(w.being(hero).saved['doomPoints'], 0);
    const told = w.s.events.find((one) => one.type === 'doom.artifact');
    assert.equal(told?.data['reward'], 'hat of the magi');

    const rework = w.service<DoomRework>('doom-rework');
    const glenda = rework.reward(w.being(hero), 8);
    assert.equal(glenda?.reward, 'glenda');
    const club = w.pack(hero).find((one) => one.kind === 'glenda')!;
    assert.equal(club.graphic, 0x13b4);
    assert.deepEqual(props(club), {
      boneBreaker: 1,
      hitLeechMana: 20,
      hitLowerDefend: 70,
      strBonus: 16,
      damageIncrease: 100,
    });
    assert.equal(club.data['maxHits'], 255);
    rework.reward(w.being(hero), 9);
    assert.equal(
      props(w.pack(hero).find((one) => one.kind === 'bow of the infinite swarm'))['hitSwarm'],
      20,
    );
    rework.reward(w.being(hero), 10);
    assert.equal(props(w.pack(hero).find((one) => one.kind === 'the deceiver'))['hitSparks'], 20);
    rework.reward(w.being(hero), 11);
    const halo = w.pack(hero).find((one) => one.kind === 'the scholars halo')!;
    assert.equal(halo.graphic, 0x1540);
    assert.equal(props(halo)['spellDamage'], 15);
  });

  test('the recipe reward is a scroll of one of the four; the Prized item a Lesser Artifact or better, Prized and nothing worse', async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 30, 30);
    w.at(hero, 400, 400);
    const rework = w.service<DoomRework>('doom-rework');
    for (const roll of [0, 0.3, 0.6, 0.99]) {
      const got = withLuck(roll, () => rework.reward(w.being(hero), 12));
      assert.match(got?.reward ?? '', /^recipe (355|356|456|585)$/);
    }
    const scrolls = w.pack(hero).filter((one) => one.kind === 'recipe scroll');
    assert.deepEqual(scrolls.map((one) => one.data['recipe']).sort(), [355, 356, 456, 585].sort());
    const legacy = withLuck(0.5, () => rework.reward(w.being(hero), 13));
    assert.ok(DOOM_ARTIFACTS.some((one) => one.key === legacy?.reward));
    assert.ok(!(EQUAL_LEGACY as readonly string[]).includes(legacy!.reward));
    const prized = rework.reward(w.being(hero), 14);
    assert.equal(prized?.reward, 'prized');
    const item = w.s.scripts.thing(w.s.world.items.get(prized.serial!)!);
    assert.equal(props(item)['prized'], 1, 'Prized');
    for (const worse of ['brittle', 'antique', 'massive', 'unwieldy'])
      assert.equal(props(item)[worse], undefined, worse);
    assert.notEqual(item.data['cursed'], true);
    assert.ok(Number(item.data['itemPower']) >= 5, 'a Lesser Artifact or better');
    assert.deepEqual(rework.status().given, {
      'a doom recipe scroll': 4,
      'a legacy doom artifact': 1,
      'a prized item': 1,
    });
  });

  test('before Time of Legends the Gauntlet gives the thirty-three of old, and there is no rework', async () => {
    for (const era of ['aos', 'hs'] as const) {
      const w = await world(era);
      assert.equal(w.s.world.services.get('doom-rework'), undefined, era);
      const doom = w.service<{ generate(): number }>('doom');
      doom.generate();
      const hero = w.s.person(1, 'Hero', 30, 30);
      w.at(hero, 490, 456);
      w.being(hero).save('doomPoints', 1_000_000);
      const rooms = w.s.world.scriptData.get('doom')?.get('rooms') as { bosses: number[] };
      withLuck(0, () => w.s.combat.kill(w.s.world.mobiles.get(rooms.bosses[0]!)!, hero));
      const got = w.pack(hero).find((one) => one.data['artifact'] === true);
      assert.ok(got, era);
      // The first of the thirty-three, made by its look as before.
      assert.equal(got.data['cliloc'], DOOM_ARTIFACTS[0]!.cliloc);
      assert.equal(got.kind, undefined);
    }
  });
});

describe('the blood of the Dark Father', () => {
  test('his three busiest foes (harm dealt, taken and healed) are given five, three and two; none before Time of Legends', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const w = await world(era);
      const combat = w.service<{ damage(target: Being, amount: number, from?: Being): void }>(
        'combat',
      );
      // Out of the Gauntlet, where he turns no blow back.
      const dark = w.spawn('demon knight', 400, 150);
      // (A skeleton's numbers here: as hardy as the Dark Father.)
      const body = w.s.world.mobiles.get(dark.serial)!;
      body.hitsMax = 30000;
      body.hits = 30000;
      const [a, b, c, d] = [1, 2, 3, 4].map((n) => {
        const m = w.s.person(n, `P${n}`, 30, 30);
        w.at(m, 401, 150 + n);
        return m;
      });
      combat.damage(dark, 300, w.being(b!));
      combat.damage(dark, 500, w.being(a!));
      // What he does to one counts as theirs too.
      combat.damage(w.being(c!), 40, dark);
      combat.damage(dark, 20, w.being(c!));
      combat.damage(dark, 10, w.being(d!));
      // And healing one on his list: D bandages B for seventy, which puts D above C.
      combat.damage(w.being(b!), 70, dark);
      w.being(b!).heal(70, w.being(d!));
      // Healing nobody in his fight counts for nothing.
      const e = w.s.person(5, 'P5', 30, 30);
      w.s.person(6, 'P6', 30, 30).hits = 1;
      w.being(w.s.world.mobiles.get(6)!).heal(50, w.being(e));
      w.s.combat.kill(w.s.world.mobiles.get(dark.serial)!, a!);
      const blood = (m: Mobile): number =>
        w
          .pack(m)
          .filter((one) => one.graphic === 0x9d7f)
          .reduce((sum, one) => sum + one.amount, 0);
      if (era === 'hs') {
        assert.deepEqual(
          [a, b, c, d, e].map((m) => blood(m!)),
          [0, 0, 0, 0, 0],
        );
        continue;
      }
      assert.deepEqual(
        [a, b, c, d, e].map((m) => blood(m!)),
        [5, 3, 0, 2, 0],
      );
      assert.equal(w.s.events.filter((one) => one.type === 'doom.blood').length, 3);
    }
  });

  test('one who kills him with a single blow, never having harmed him before, did the harm that blow took', async () => {
    const w = await world('tol');
    const combat = w.service<{ damage(target: Being, amount: number, from?: Being): void }>(
      'combat',
    );
    const dark = w.spawn('demon knight', 400, 150);
    const body = w.s.world.mobiles.get(dark.serial)!;
    body.hitsMax = 30000;
    body.hits = 30000;
    const [early, killer] = [1, 2].map((n) => {
      const m = w.s.person(n, `P${n}`, 30, 30);
      w.at(m, 401, 150 + n);
      return m;
    });
    combat.damage(dark, 300, w.being(early!));
    // The rest in one blow: far the most harm.
    combat.damage(dark, 1_000_000, w.being(killer!));
    assert.equal(body.dead, true);
    const blood = (m: Mobile): number =>
      w
        .pack(m)
        .filter((one) => one.graphic === 0x9d7f)
        .reduce((sum, one) => sum + one.amount, 0);
    assert.deepEqual(
      [killer, early].map((m) => blood(m!)),
      [5, 3],
    );
  });
});

describe("the Gauntlet's bosses from Time of Legends", () => {
  test('they are made with Necromancy and the rest; before it, as Age of Shadows made them', async () => {
    const tol = await world();
    const impaler = withLuck(0, () => tol.spawn('impaler', 400, 400));
    assert.equal(impaler.skill('Necromancy'), 110);
    assert.equal(impaler.skill('Spirit Speak'), 100);
    const knight = tol.spawn('demon knight', 402, 400);
    assert.equal(knight.skill('Necromancy'), 120);
    const horror = withLuck(0.99, () => tol.spawn('abysmal horror', 404, 400));
    assert.ok(horror.skill('Focus') >= 19.9);
    const aos = await world('aos');
    assert.equal(aos.spawn('impaler', 400, 400).skill('Necromancy'), 0);
    // Their moves: the impaler's Armor Ignore and the horror's Block added, the Dark Father's Double Strike gone.
    assert.deepEqual(CREATURE_MOVES['demonknight']!.later, {
      since: 'tol',
      moves: ['CrushingBlow', 'WhirlwindAttack'],
    });
    assert.ok(CREATURE_MOVES['impaler']!.later!.moves.includes('ArmorIgnore'));
    assert.ok(CREATURE_MOVES['abysmalhorror']!.later!.moves.includes('Block'));
    assert.ok(CREATURE_MOVES['demonknight']!.moves.includes('DoubleStrike'), 'kept before');
  });
});

describe("Doom's rework's recipes", () => {
  test('a tinker who has learnt 456 makes the bracelet of primal consumption of a Ring of the Elements, of its own kind or one made before', async () => {
    const w = await world();
    const tinker = w.s.person(1, 'Tinker', 30, 30, { [TINKERING]: 120 });
    const crafting = w.service<{
      recipes(trade: string): readonly {
        label: string;
        recipe?: number;
        needs: readonly { label: string; amount: number }[];
      }[];
      make(by: Being, tool: Thing, trade: string, recipe: unknown): void;
    }>('crafting');
    const recipe = crafting.recipes('Tinkering').find((one) => one.recipe === 456)!;
    assert.equal(recipe.label, 'bracelet of primal consumption');
    // Unlearnt, it is not made.
    const tools = w.s.scripts.thing(w.s.give(tinker, TINKER_TOOLS));
    w.being(tinker).give('ring of the elements', 1);
    const blood = w.being(tinker).give('blood of the dark father', 5)!;
    // Named by the game's words for it: the client has none for its graphic (a stack: "5 Blood of the Dark Father").
    const [line] = (
      w.s.world.services.get('tooltips') as unknown as {
        item(thing: unknown): { cliloc: number; args?: string }[];
      }
    ).item(blood);
    // A commodity, as the blood players already hold (saved by graphic and hue) is.
    assert.equal(deedable(blood), true, 'deedable');
    assert.ok(
      line?.cliloc === 1157343 || line?.args?.endsWith('#1157343') === true,
      JSON.stringify(line),
    );
    w.s.give(tinker, 0x3196, 4); // white pearls
    w.s.give(tinker, 0x1bf2, 3); // iron ingots
    withLuck(0, () => crafting.make(w.being(tinker), tools, 'Tinkering', recipe));
    assert.ok(w.s.clilocs(tinker).includes(1072847), 'learn it from a scroll');
    const scroll = w.being(tinker).give('recipe scroll', 1)!;
    scroll.set('recipe', 456);
    w.s.scripts.use(tinker, w.s.world.items.get(scroll.serial)!);
    assert.ok(w.s.clilocs(tinker).includes(1073451), 'learnt');
    // A plain gold bracelet is no Ring of the Elements: take the ring away and it will not do.
    const ring = w.pack(tinker).find((one) => one.kind === 'ring of the elements')!;
    ring.remove();
    w.s.give(tinker, 0x108a, 1); // a plain ring
    withLuck(0, () => {
      crafting.make(w.being(tinker), tools, 'Tinkering', recipe);
      w.s.clock.advance(3000);
    });
    assert.equal(
      w.pack(tinker).filter((one) => one.kind === 'bracelet of primal consumption').length,
      0,
    );
    // One made before it was a kind of its own (by its look, and dressed) will do.
    const older = w.s.scripts.thing(w.s.give(tinker, 0x108a, 1));
    older.set('cliloc', 1061104);
    older.set('artifact', true);
    withLuck(0, () => {
      crafting.make(w.being(tinker), tools, 'Tinkering', recipe);
      w.s.clock.advance(3000);
    });
    const made = w.pack(tinker).find((one) => one.kind === 'bracelet of primal consumption');
    assert.ok(made, 'made');
    assert.deepEqual(props(made), { eaterDamage: 6, luck: 200 });
    assert.deepEqual(made.data['resists'], {
      physical: 20,
      fire: 20,
      cold: 20,
      poison: 20,
      energy: 20,
    });
    assert.equal(older.exists, false, 'the old ring is used up');
  });

  test("the gloves and the cuffs take what the publish's notes say: 16 scales, 4 dark sapphires; the four need the blood", () => {
    const need = (trade: string, label: string, of: string): number | undefined =>
      REAL.crafts[trade]?.recipes
        .find((one) => one.label === label)
        ?.needs.find((one) => one.label === of)?.amount;
    assert.equal(need('Blacksmithy', 'gloves of feudal grip', 'red scales'), 16);
    assert.equal(need('Tailoring', 'cuffs of the archmage', 'dark sapphire'), 4);
    for (const [trade, label] of [
      ['Blacksmithy', 'britches of warding'],
      ['Blacksmithy', 'gloves of feudal grip'],
      ['Tailoring', 'cuffs of the archmage'],
      ['Tinkering', 'bracelet of primal consumption'],
    ] as const)
      assert.equal(need(trade, label, 'blood of the dark father'), 5, label);
  });
});

describe('Bone Breaker, Swarm and Sparks', () => {
  async function fight(weaponKind: string) {
    const w = await world();
    const hitter = w.s.person(1, 'Hitter', 30, 30);
    const victim = w.s.person(2, 'Victim', 31, 30);
    // Hardy enough to live through what is done to them.
    w.being(victim).setRawStat('str', 3900);
    victim.hits = victim.hitsMax;
    const props = w.service<TolWeaponProperties>('tol-weapon-properties');
    const weapon = w.being(hitter).give(weaponKind, 1)!;
    const blow: Weapon = { skill: 'Mace Fighting', damage: [10, 14], speed: 40, thing: weapon };
    return { ...w, hitter, victim, props, blow };
  }

  test('Bone Breaker: thirty mana, less by Lower Mana Cost, for fifty more harm; two in ten the stamina drains four seconds, no refresh potion, then a minute spared', async () => {
    const f = await fight('glenda');
    const hitter = f.being(f.hitter);
    const victim = f.being(f.victim);
    hitter.setMana(29);
    const hits = victim.hits;
    withLuck(0.99, () => f.props.landed(hitter, victim, f.blow));
    assert.equal(victim.hits, hits, 'under thirty mana, no more harm');
    hitter.setMana(60);
    withLuck(0.99, () => f.props.landed(hitter, victim, f.blow));
    assert.equal(hitter.mana, 30, 'thirty mana');
    assert.ok(victim.hits < hits, 'the more harm');
    assert.ok(f.s.clilocs(f.victim).includes(1157317));
    assert.equal(f.props.boneBroken(victim), false);
    // Two times in ten: broken.
    victim.setStam(victim.stamMax);
    withLuck(0.1, () => f.props.landed(hitter, victim, f.blow));
    assert.ok(f.s.clilocs(f.victim).includes(1157363));
    assert.equal(f.props.boneBroken(victim), true);
    const full = victim.stam;
    f.s.clock.advance(1100);
    assert.ok(victim.stam < full, 'it drains');
    // No refresh potion meanwhile.
    victim.setStam(5);
    const potion = f.being(f.victim).give('refresh potion', 1)!;
    f.s.scripts.use(f.victim, f.s.world.items.get(potion.serial)!);
    assert.ok(potion.exists, 'not drunk');
    f.s.clock.advance(4000);
    assert.equal(f.props.boneBroken(victim), false);
    withLuck(0.1, () => f.props.landed(hitter, victim, f.blow));
    assert.ok(f.s.clilocs(f.hitter).includes(1157316), 'spared a minute');
    // Not with a special move.
    hitter.setMana(60);
    const specials = f.s.world.services.get('weapon-abilities') as unknown as {
      chosen(who: Being): string | undefined;
    };
    const real = specials.chosen;
    specials.chosen = () => 'ArmorIgnore';
    try {
      withLuck(0.99, () => f.props.landed(hitter, victim, f.blow));
    } finally {
      specials.chosen = real;
    }
    assert.equal(hitter.mana, 60);
  });

  test('Lower Mana Cost lowers what Bone Breaker takes', async () => {
    const f = await fight('glenda');
    const hitter = f.being(f.hitter);
    const lmc = hitter.give(0x108a, 1)!;
    lmc.set('properties', { lowerManaCost: 20 });
    assert.ok(hitter.putOn(lmc, 8));
    hitter.setMana(60);
    withLuck(0.99, () => f.props.landed(hitter, f.being(f.victim), f.blow));
    assert.equal(hitter.mana, 60 - 24);
  });

  test('Swarm: ten physical harm now and every five seconds for fifteen, ended by fire harm or a torch', async () => {
    const f = await fight('bow of the infinite swarm');
    const hitter = f.being(f.hitter);
    const victim = f.being(f.victim);
    const start = victim.hits;
    withLuck(0, () => f.props.landed(hitter, victim, f.blow));
    assert.equal(f.props.on(victim).swarm, true);
    assert.equal(victim.hits, start - 10);
    f.s.clock.advance(5100);
    // (Less a point or two they mend meanwhile.)
    assert.ok(victim.hits <= start - 18 && victim.hits > start - 30);
    // Fire harm drives it off.
    const combat = f.service<{
      harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
    }>('combat');
    combat.harm(victim, 1, { fire: 100 }, hitter);
    assert.equal(f.props.on(victim).swarm, false);
    // And a torch in hand scatters it.
    withLuck(0, () => f.props.landed(hitter, victim, f.blow));
    const torch = victim.give(0x0f6b, 1)!;
    assert.ok(victim.putOn(torch, 2));
    f.s.clock.advance(1100);
    assert.ok(f.s.clilocs(f.victim).includes(1071925));
    assert.equal(f.props.on(victim).swarm, false);
  });

  test('Sparks: energy harm each second for five, twice on a creature, what gets through back as mana; a player spared half a minute after', async () => {
    const f = await fight('the deceiver');
    const hitter = f.being(f.hitter);
    const beast = f.spawn('skeleton', 32, 30, 0);
    const before = beast.hits;
    hitter.setMana(0);
    withLuck(0, () => f.props.landed(hitter, beast, f.blow));
    assert.equal(f.props.on(beast).sparks, 1);
    withLuck(0, () => f.s.clock.advance(1100));
    const taken = before - beast.hits;
    assert.ok(taken >= 20 && taken <= 80, `doubled on a creature: ${taken}`);
    // (What it mends meanwhile aside.)
    assert.ok(Math.abs(hitter.mana - Math.min(hitter.manaMax, taken)) <= 2, 'given back as mana');
    // A player: once it ends, spared thirty seconds.
    const victim = f.being(f.victim);
    withLuck(0, () => f.props.landed(hitter, victim, f.blow));
    for (let second = 0; second < 7; second++) {
      f.victim.hits = f.victim.hitsMax;
      f.s.clock.advance(1000);
    }
    assert.equal(victim.dead, false);
    assert.equal(f.props.on(victim).sparks, 0);
    withLuck(0, () => f.props.landed(hitter, victim, f.blow));
    assert.ok(f.s.clilocs(f.hitter).includes(1157324));
    f.s.clock.advance(31_000);
    withLuck(0, () => f.props.landed(hitter, victim, f.blow));
    assert.equal(f.props.on(victim).sparks, 1);
  });

  test('the three are properties of Time of Legends only', () => {
    for (const key of ['boneBreaker', 'hitSwarm', 'hitSparks']) {
      const info = PROPERTY.get(key)!;
      assert.equal(
        inEra(info, (era) => era !== 'tol'),
        false,
        key,
      );
      assert.equal(
        inEra(info, () => true),
        true,
        key,
      );
    }
  });
});

describe('Vrulkax, the Exalted Artificer', () => {
  test("he stands in the Royal City's crafting plaza and makes the new artifacts handed him whole into the gargoyles' forms", async () => {
    const w = await w8();
    const rework = w.service<DoomRework>('doom-rework');
    assert.equal(rework.placeVrulkax(), true);
    const status = rework.status();
    assert.equal(status.vrulkax.standing, true);
    const vrulkax = w.s.world.mobiles.get(status.vrulkax.serial!)!;
    assert.equal(vrulkax.map, TER_MUR);
    const garg = w.s.person(1, 'Garg', 30, 30);
    w.at(garg, vrulkax.x + 1, vrulkax.y, TER_MUR);
    const hand = (thing: Thing): void => {
      lift(w.s.world, garg, thing.serial, thing.amount);
      drop(w.s.world, garg, thing.serial, 0, 0, 0, vrulkax.serial);
    };
    const britches = withLuck(0, () => w.being(garg).give('britches of warding', 1)!);
    assert.equal(props(britches)['eaterKinetic'], 9, 'one eater of six, at nine');
    hand(britches);
    const made = w.pack(garg).find((one) => one.kind === 'gargish britches of warding');
    assert.ok(made, 'converted');
    assert.equal(made.graphic, 0x030e);
    assert.equal(props(made)['eaterKinetic'], 9, 'it keeps what it had');
    assert.equal(britches.exists, false);
    // A worn one will not do; nor anything else.
    const bow = w.being(garg).give('bow of the infinite swarm', 1)!;
    bow.set('hits', 200);
    hand(bow);
    assert.ok(w.s.clilocs(garg).includes(1157368));
    assert.ok(bow.exists);
    const hat = w.being(garg).give('hat of the magi', 1)!;
    hand(hat);
    assert.ok(w.s.clilocs(garg).includes(1157365));
    assert.ok(w.s.events.some((one) => one.type === 'doom.converted'));
  });
});

/** Doom's region of the stealable artifacts. */
function doomStealables(service: StealableArtifacts) {
  const items = () => service.status().find((one) => one.key === 'doom')?.items ?? [];
  return {
    lay: (now?: boolean) => service.lay(now, 'doom'),
    remove: () => service.remove('doom'),
    stolen: service.stolen,
    status: items,
  };
}

describe("Doom's stealable artifacts", () => {
  const count = (era: 'aos' | 'tol'): number =>
    DOOM_STEALABLES.filter((one: Stealable) => era === 'tol' || one.since === 'aos').length;

  test("they are laid with Doom: Age of Shadows' twenty-eight, and from Time of Legends six more, four of them elsewhere", async () => {
    const aos = await world('aos');
    aos.service<{ generate(): number }>('doom').generate();
    const steal = doomStealables(aos.service<StealableArtifacts>('stealable-artifacts'));
    assert.equal(steal.lay(true), count('aos'));
    assert.equal(count('aos'), 28);
    const brazier = steal.status().find((one) => one.kind === 'brazier artifact')!;
    assert.deepEqual(brazier.at, { x: 489, y: 9, z: 0 });
    assert.equal(
      steal.status().some((one) => one.kind === 'incense burner'),
      false,
    );

    const tol = await world('tol');
    tol.service<{ generate(): number }>('doom').generate();
    const later = doomStealables(tol.service<StealableArtifacts>('stealable-artifacts'));
    assert.equal(later.lay(true), 34);
    const moved = later.status().find((one) => one.kind === 'brazier artifact')!;
    assert.deepEqual(moved.at, { x: 462, y: 17, z: -1 });
    const things = [...tol.s.world.items.all()].map((item) => tol.s.scripts.thing(item));
    const claw = things.find((one) => one.kind === 'zyronic claw')!;
    assert.deepEqual([claw.spot?.x, claw.spot?.y], [396, 8]);
    assert.equal(props(claw)['hitLeechMana'], 81);
    assert.equal(claw.data['slayer'], 'elemental ban');
    const burner = things.find((one) => one.kind === 'incense burner')!;
    assert.equal(burner.fixed, true);
  });

  test('a thief of 100 Stealing takes one into their pack; it is back after its while', async () => {
    const w = await world('tol');
    w.service<{ generate(): number }>('doom').generate();
    const steal = doomStealables(w.service<StealableArtifacts>('stealable-artifacts'));
    steal.lay(true);
    const thief = w.s.person(1, 'Thief', 30, 30, { [STEALING]: 100 });
    const rock = [...w.s.world.items.all()]
      .map((item) => w.s.scripts.thing(item))
      .find((one) => one.kind === 'rock artifact')!;
    w.at(thief, 318, 56);
    assert.equal(steal.stolen(rock, w.being(thief)), true);
    assert.ok(w.pack(thief).some((one) => one.serial === rock.serial));
    assert.equal(rock.fixed, false);
    const status = steal.status().find((one) => one.kind === 'rock artifact')!;
    assert.equal(status.standing, false);
    assert.ok((status.backInHours ?? 0) >= 1.1 && (status.backInHours ?? 0) <= 1.8);
    assert.equal(steal.lay(), 0, 'not back yet');
    assert.ok(w.s.events.some((one) => one.type === 'doom.stolen'));
    // Doom taken away takes them too.
    w.service<{ remove(): number }>('doom').remove();
    assert.ok(steal.remove() > 0);
  });

  test('the incense burner, once its own, is lit and put out', async () => {
    const w = await world('tol');
    const owner = w.s.person(1, 'Owner', 30, 30);
    const burner = w.being(owner).give('incense burner', 1)!;
    assert.equal(burner.data['cliloc'], 1124709);
    w.s.scripts.use(owner, w.s.world.items.get(burner.serial)!);
    assert.equal(burner.graphic, 0x9edb);
    assert.equal(burner.data['cliloc'], 1124691);
    w.s.scripts.use(owner, w.s.world.items.get(burner.serial)!);
    assert.equal(burner.graphic, 0x9eed);
  });
});

/** A Time of Legends world for Vrulkax. */
const w8 = () => world('tol');

describe("Doom's rework and stealables in the API", () => {
  async function api(era: EraKey) {
    const w = await world(era);
    const built = buildApi({
      ctx: {
        world: w.s.world,
        scripts: w.s.scripts,
        npcs: w.s.npcs,
        combat: w.s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (body: object): Promise<string> => {
      const said = await built.actions['/api/world/doom']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    const read = async () =>
      (await built.reads['/api/world']!('boss' as never, new URLSearchParams())) as Record<
        string,
        unknown
      >;
    return { ...w, act, read };
  }

  test('GET /api/world says how they stand; the actions lay the stealables, give a reward and place Vrulkax; refused before their eras', async () => {
    const a = await api('tol');
    await a.act({});
    assert.match(await a.act({ action: 'stealables' }), /Laid 34/);
    const hero = a.s.person(1, 'Hero', 30, 30);
    assert.match(await a.act({ action: 'reward', serial: hero.serial, pick: 8 }), /glenda/);
    await assert.rejects(a.act({ action: 'reward', serial: 999, pick: 8 }), /no such player/);
    await assert.rejects(a.act({ action: 'reward', serial: hero.serial, pick: 15 }), /0 to 14/);
    assert.match(await a.act({ action: 'vrulkax' }), /crafting plaza/);
    const world = await a.read();
    const rework = world['doomRework'] as {
      active: boolean;
      given: Record<string, number>;
      vrulkax: { standing: boolean };
    };
    assert.equal(rework.active, true);
    assert.equal(rework.given['glenda'], 1);
    assert.equal(rework.vrulkax.standing, true);
    const regions = world['stealableArtifacts'] as { key: string; total: number }[];
    assert.equal(regions.find((one) => one.key === 'doom')?.total, 34);
    assert.match(await a.act({ action: 'remove stealables' }), /Took away 34/);

    const old = await api('hs');
    const before = await old.read();
    assert.equal(before['doomRework'], null);
    await assert.rejects(old.act({ action: 'vrulkax' }), /Time of Legends/);
    await assert.rejects(old.act({ action: 'stealables' }), /Raise Doom first/);
  });
});
