import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { before, describe, test } from 'node:test';
import { LOOT_PACKS, castsSpells, creature, lootPack } from '../src/scripting/index.ts';
import { graphicNamed } from '../src/world/item-names.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { GAME_DIR, bestiary, inBestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

const MAGERY = SKILL_NAMES.indexOf('Magery');
const RESIST = SKILL_NAMES.indexOf('Resisting Spells');
const CORPSE = 0x2006,
  DAGGER = 0x0f52,
  RAW_RIBS = 0x09f1,
  HIDES = 0x1079,
  FEATHERS = 0x1bd1,
  SOUND = 0x54;
const BASE = { bodies: [50], hits: [80, 80], damage: [2, 4], wrestling: 40 } as const;

/** A scene with a few creatures in it that each do one thing, so that the one thing can be watched. */
async function menagerie() {
  const s = scene();
  s.scripts.builtin(
    creature('test mage', {
      ...BASE,
      name: 'a test mage',
      int: 200,
      aggroRange: 8,
      skills: { Magery: 100, 'Evaluating Intelligence': 100, 'Resisting Spells': 80 },
      abilities: [castsSpells({ every: [1, 1] })],
    }),
  );
  s.scripts.builtin(
    creature('test doe', { ...BASE, name: 'a test doe', flees: 0.5, stepSeconds: 0.3 }),
  );
  s.scripts.builtin(
    creature('test archer', {
      ...BASE,
      name: 'a test archer',
      aggroRange: 10,
      ranged: { range: 6, effect: 0x0f42 },
      // A sure shot: the test is that it shoots from its range, not how often it hits.
      skills: { Archery: 100 },
    }),
  );
  s.scripts.builtin(creature('test wolf', { ...BASE, name: 'a test wolf', pack: 'canine' }));
  s.scripts.builtin(creature('test hound', { ...BASE, name: 'a test hound', pack: 'canine' }));
  s.scripts.builtin(creature('test cat', { ...BASE, name: 'a test cat', pack: 'feline' }));
  s.scripts.builtin(
    creature('test lich', {
      ...BASE,
      name: 'a test lich',
      poisonImmune: 3,
      dispels: true,
      sound: 1001,
      carves: { meat: 2, hides: 3, feathers: 4 },
    }),
  );
  await s.scripts.load(null);
  // These are about what creatures do, so they have their scripts' own hit points, not the pre-AOS five thirds.
  s.scripts.setSetting('system:creatures', 'preAosHitPoints', false);
  const sounds = (to: Mobile): number[] => s.packets(to, SOUND).map((p) => p.readUInt16BE(2));
  return { s, sounds };
}

describe('what creatures do beyond swinging', () => {
  test('one held fast, frozen by staff or paralysed, takes no step until it is let go', async () => {
    const { s } = await menagerie();
    const archer = s.npcs.spawn('testarcher', { map: 0, x: 39, y: 30, z: 0 }, 0);
    assert.ok(archer);
    const being = s.scripts.being(archer);
    for (const hold of ['frozen', 'paralysed'] as const) {
      if (hold === 'frozen') being.setFrozen(true);
      else archer.paralyzed = true;
      assert.equal(being.step(2), false, `${hold}: no step`);
      assert.deepEqual([archer.x, archer.y], [39, 30]);
      if (hold === 'frozen') being.setFrozen(false);
      else archer.paralyzed = false;
    }
    assert.equal(being.step(2), true, 'let go, it walks');
    assert.equal(archer.x, 40);
  });

  test('one that casts picks spells its Magery reaches, spends mana on them, and heals itself when badly hurt', async () => {
    const { s } = await menagerie();
    const victim = s.person(1, 'Victim', 30, 30, { [RESIST]: 0 });
    const mage = s.npcs.spawn('testmage', { map: 0, x: 34, y: 30, z: 0 }, 0);
    assert.ok(mage);
    // It has the mind and the mana its script says.
    assert.deepEqual([mage.int, mage.mana, mage.skills[MAGERY]], [200, 200, 1000]);
    // Its choice of spell and whether to cast at all are rolls: held, so it casts.
    withLuck(0, () => {
      for (let second = 0; second < 8; second++) {
        if (victim.hits < 40) s.combat.setHits(victim, victim.hitsMax - 1);
        s.clock.advance(1000);
      }
    });
    assert.ok(mage.mana < 200, 'it cast nothing');
    assert.ok(
      victim.hits < victim.hitsMax ||
        victim.statMods.str.curse < 0 ||
        victim.poison !== undefined ||
        victim.paralyzed,
      'nothing it cast did anything',
    );
    assert.deepEqual(s.scripts.errors, []);

    // Badly hurt, the next thing it casts is on itself. (Its victim is kept on their feet meanwhile: with nobody to fight it casts nothing.)
    s.combat.setHits(mage, 10);
    mage.mana = 200;
    // (And their fists are kept still: a blow would knock it out of the casting, as it would anyone.)
    for (let second = 0; second < 12 && mage.hits <= 10; second++) {
      s.combat.setHits(victim, victim.hitsMax);
      s.combat.stop(victim);
      s.clock.advance(1000);
    }
    assert.ok(mage.hits > 10, 'it did not heal itself');
    // With no mana it has only its fists.
    s.combat.setHits(victim, victim.hitsMax);
    mage.mana = 0;
    const before = mage.mana;
    s.clock.advance(3000);
    assert.ok(mage.mana - before <= 3, 'it found mana from nowhere');
  });

  test('an animal runs when badly hurt, and an archer stands off and shoots', async () => {
    const { s } = await menagerie();
    const hunter = s.person(1, 'Hunter', 30, 30);
    const doe = s.npcs.spawn('testdoe', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(doe);
    // It fights back, as anything does, until it is hurt enough to think better of it.
    s.combat.attack(doe, hunter);
    s.combat.damage(doe, 50, hunter);
    // Driven off, it roams where it stopped for a while, so it is judged by how far it ran. It runs no
    // faster than a person walks.
    let away = 0;
    for (let t = 0; t < 12_000; t += 250) {
      s.clock.advance(250);
      away = Math.max(away, Math.abs(doe.x - hunter.x), Math.abs(doe.y - hunter.y));
    }
    assert.ok(away > 8, `it stood its ground, ${away} away`);
    assert.equal(doe.combatant, undefined, 'out of reach, it is out of the fight');
    s.npcs.remove(doe);

    const archer = s.npcs.spawn('testarcher', { map: 0, x: 39, y: 30, z: 0 }, 0);
    assert.ok(archer);
    s.clock.advance(6000);
    const apart = Math.max(Math.abs(archer.x - hunter.x), Math.abs(archer.y - hunter.y));
    assert.ok(
      apart >= 4 && apart <= 6,
      `it should stand within its range and no nearer than it must: ${apart}`,
    );
    assert.ok(hunter.hits < hunter.hitsMax, 'its arrows did nothing');
  });

  test('a pack turns on whoever hurts one of it; and some creatures send back what is summoned against them', async () => {
    const { s } = await menagerie();
    const hunter = s.person(1, 'Hunter', 30, 30, { [MAGERY]: 120 });
    const [wolf, hound, cat] = [
      s.npcs.spawn('testwolf', { map: 0, x: 32, y: 30, z: 0 }, 0),
      s.npcs.spawn('testhound', { map: 0, x: 33, y: 31, z: 0 }, 0),
      s.npcs.spawn('testcat', { map: 0, x: 33, y: 29, z: 0 }, 0),
    ];
    assert.ok(wolf && hound && cat);
    s.combat.damage(wolf, 5, hunter);
    assert.deepEqual(
      [hound.combatant, cat.combatant],
      [hunter, undefined],
      "the hound is of the wolf's pack, and the cat is not",
    );
    for (const beast of [wolf, hound, cat]) s.npcs.remove(beast);

    const lich = s.npcs.spawn('testlich', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(lich);
    s.cast(hunter, 62);
    const elemental = [...s.npcs.npcs].find((npc) => npc.npc?.summoned);
    assert.ok(elemental);
    // Harm that is no blow sends nothing back; a blow landing between the two does, whichever struck it.
    s.combat.damage(lich, 5, elemental);
    s.clock.advance(100);
    assert.equal(s.world.mobiles.has(elemental.serial), true, 'only a blow sends it back');
    s.scripts.engine.adjusted('damage', s.scripts.being(lich), s.scripts.being(elemental), 5);
    s.clock.advance(100);
    assert.equal(
      s.world.mobiles.has(elemental.serial),
      false,
      'what was summoned against it should be gone',
    );
  });

  test('poison no stronger than a creature is proof against does nothing to it; and it has a voice', async () => {
    const { s, sounds } = await menagerie();
    const hunter = s.person(1, 'Hunter', 30, 30);
    const lich = s.npcs.spawn('testlich', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(lich);
    const being = s.scripts.being(lich);
    assert.deepEqual([being.poison(3, s.scripts.being(hunter)), lich.poison], [false, undefined]);
    assert.deepEqual([being.poison(4, s.scripts.being(hunter)), lich.poison?.level], [true, 4]);
    // Hurt, and then dying: the fourth and the fifth of its five sounds.
    const heard = sounds(hunter).length;
    s.combat.damage(lich, 5, hunter);
    assert.ok(sounds(hunter).slice(heard).includes(1004));
    s.combat.kill(lich, hunter);
    assert.ok(sounds(hunter).slice(heard).includes(1005));
  });

  test('a body is carved once, with a blade, for what such a creature yields', async () => {
    const { s } = await menagerie();
    const hunter = s.person(1, 'Hunter', 30, 30);
    const lich = s.npcs.spawn('testlich', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(lich);
    s.combat.kill(lich, hunter);
    const body = s.world.items.at(0, 31, 30).find((item) => item.itemId === CORPSE);
    assert.ok(body);
    const dagger = s.give(hunter, DAGGER);
    const carve = (): number[] => {
      const before = s.clilocs(hunter).length;
      s.scripts.use(hunter, dagger);
      s.pick(hunter, body);
      return s.clilocs(hunter).slice(before);
    };
    const held = (graphic: number): number =>
      s.world.items
        .childrenOf(body.serial)
        .filter((item) => item.itemId === graphic)
        .reduce((sum, item) => sum + item.amount, 0);
    // What do you want to use this item on? Then the feathers plucked, the meat carved, the hides skinned.
    assert.deepEqual(carve(), [1010018, 500479, 500467, 500471]);
    assert.deepEqual([held(RAW_RIBS), held(HIDES), held(FEATHERS)], [2, 3, 4]);
    assert.deepEqual(carve(), [1010018, 500485]); // You see nothing useful to carve from the corpse.
    assert.deepEqual([held(RAW_RIBS), held(HIDES)], [2, 3]);
    s.scripts.use(hunter, dagger);
    s.pick(hunter, dagger);
    assert.equal(s.clilocs(hunter).at(-1), 500494); // You can't use a bladed item on that.
  });

  test('loot by the pack: every pack names things the server knows, and holds more the richer it is', async () => {
    assert.deepEqual(LOOT_PACKS, [
      'poor',
      'meager',
      'average',
      'rich',
      'filthy rich',
      'ultra rich',
      'super boss',
      'gems',
      'potions',
      'low scrolls',
      'medium scrolls',
      'high scrolls',
      'wands',
    ]);
    // The wands are the game's scripted kinds (magic/wands.ts), named below once the scripts are read; the rest are plain things.
    for (const pack of LOOT_PACKS.filter((one) => one !== 'wands')) {
      for (const line of lootPack(pack)) {
        for (const name of line.item === undefined
          ? []
          : typeof line.item === 'object'
            ? line.item
            : [line.item])
          assert.ok(
            typeof name === 'number' || graphicNamed(name) !== undefined,
            `the ${pack} pack names "${String(name)}", which is nothing`,
          );
      }
    }
    assert.equal(lootPack('gems', 3).length, 3);
    assert.throws(() => lootPack('legendary' as never), /there is no loot pack called "legendary"/);

    // On a body: gold always, and with the dice kind, the rest of what a rich creature carries.
    const s = scene();
    s.scripts.builtin(
      creature('test hoarder', {
        ...BASE,
        name: 'a test hoarder',
        loot: [...lootPack('ultra rich'), ...lootPack('gems', 2)],
      }),
    );
    await s.scripts.load(null);
    for (const line of lootPack('wands'))
      for (const name of line.item as string[])
        assert.ok(
          s.scripts.engine.named(name)?.kind,
          `the wands pack names "${name}", which is nothing`,
        );
    const hunter = s.person(1, 'Hunter', 30, 30);
    const hoarder = s.npcs.spawn('testhoarder', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(hoarder);
    withLuck(0, () => s.combat.kill(hoarder, hunter));
    const body = s.world.items.at(0, 31, 30).find((item) => item.itemId === CORPSE);
    assert.ok(body);
    const inside = s.world.items.childrenOf(body.serial);
    // The game's ultra rich gold before Age of Shadows is 5d100+500: at its least, 505.
    assert.equal(inside.find((item) => item.itemId === 0x0eed)?.amount, 505);
    // The gold, the two gems asked for besides (the pack holds none of its own), before Age of Shadows the six magic arms of the old ultra rich pack, and its instrument that slays (2%, so at the luckiest throw).
    assert.equal(inside.length, 10);
    assert.ok(
      inside.some((item) => item.itemId === 0x0e9c && item.data?.props?.['slayer'] !== undefined),
      'a slaying drum',
    );
    assert.equal(
      inside.filter(
        (item) =>
          item.data?.props?.['plainName'] !== undefined ||
          item.data?.props?.['oldMagic'] !== undefined,
      ).length > 0,
      true,
    );
    assert.deepEqual(s.scripts.errors, []);
  });
});

describe("the game's animals and monsters", () => {
  type Listed = {
    key: string;
    file: string;
    traits: string[];
    abilities: string[];
    settings: unknown[];
    settingCount: number;
    changedCount: number;
  };
  type Setting = { key: string; value: unknown; default: unknown; changed: boolean };
  let all: Awaited<ReturnType<typeof bestiary>>;
  before(async () => {
    all = await bestiary();
  });
  const withAll = (): ReturnType<typeof scene> => {
    const s = scene();
    for (const kind of all) s.scripts.builtin(kind);
    return s;
  };

  test('they are filed by what they are, a folder for each family, and none is left loose', async () => {
    const files = readdirSync(join(GAME_DIR, 'creatures'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map(
        (entry) =>
          `${entry.parentPath.slice(GAME_DIR.length + 1).replaceAll('\\', '/')}/${entry.name}`,
      );
    const folders = [
      ...new Set(
        files
          .filter(inBestiary)
          .map((file) => file.slice('creatures/'.length, file.lastIndexOf('/'))),
      ),
    ].sort();
    assert.deepEqual(folders, [
      'animals/birds',
      'animals/farm',
      'animals/reptiles',
      'animals/wild',
      'monsters/beasts',
      'monsters/constructs',
      'monsters/daemons',
      'monsters/dragons',
      'monsters/elementals',
      'monsters/fey',
      'monsters/giants',
      'monsters/humanoids',
      'monsters/plants',
      'monsters/sea',
      'monsters/slimes-and-worms',
      'monsters/spiders-and-insects',
      'monsters/undead',
      'monsters/void',
      'mounts',
      'named',
      'summoned',
    ]);
    // Outside a family's folder there is only what magery summons, written by hand, and the creature systems and their
    // helpers loose at the top of game/creatures, which describe no creature.
    const loose = files.filter(
      (file) => !inBestiary(file) && file !== 'creatures/summoned/magery.ts',
    );
    assert.ok(loose.length > 0);
    for (const file of loose) {
      assert.match(file, /^creatures\/[^/]+\.ts$/, `${file} is outside a family's folder`);
      const module = (await import(pathToFileURL(join(GAME_DIR, file)).href)) as Record<
        string,
        unknown
      >;
      assert.ok(
        !Object.values(module)
          .flat()
          .some((value) => (value as { made?: unknown } | null)?.made === 'creature'),
        `${file} describes a creature outside a family's folder`,
      );
    }
    // The townsfolk are the people's (game/people), not the bestiary's.
    assert.ok(
      existsSync(join(GAME_DIR, 'people', '_townsperson.ts')) &&
        existsSync(join(GAME_DIR, 'people', 'shopkeepers', 'blacksmith.ts')) &&
        files.includes('creatures/monsters/dragons/dragon.ts'),
    );
  });

  test('every one of them is read without complaint, and says what it does', async () => {
    const s = withAll();
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const listed = s.scripts.summary().creatures as Listed[];
    // Those of later expansions than the world's are read and listed apart, as from another era.
    const outOfEra = all.filter((kind) =>
      ['aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'].includes(
        String((kind as { script?: { since?: string } }).script?.since),
      ),
    ).length;
    assert.ok(
      all.length > 600 && listed.length + outOfEra >= all.length && outOfEra > 0,
      `${all.length} read, ${listed.length} listed, ${outOfEra} of other eras`,
    );
    const dragon = listed.find((c) => c.key === 'dragon');
    assert.deepEqual(
      [
        dragon?.abilities,
        dragon?.traits.includes('goes for people on sight'),
        dragon?.traits.includes('can be carved'),
      ],
      [['casts spells', 'fire breath'], true, true],
    );
    const made = s.world.content.creatures['dragon'];
    assert.deepEqual(
      [made?.hits, made?.str, made?.taming, made?.petSlots],
      [[478, 495], 811, 93.9, 3],
    );
    assert.ok(s.npcs.spawn('dragon', { map: 0, x: 30, y: 30, z: 0 }, 0));
  });

  test("a creature's numbers are settings, listed by how many and had one creature at a time", async () => {
    const s = withAll();
    await s.scripts.load(null);
    const listed = (): Listed | undefined =>
      (s.scripts.summary().creatures as Listed[]).find((c) => c.key === 'dragon');
    assert.deepEqual(
      [listed()?.settings, listed()?.changedCount, (listed()?.settingCount ?? 0) > 15],
      [[], 0, true],
    );
    const settings = (): Setting[] =>
      (s.scripts.settingsFor('creature:dragon')?.settings ?? []) as Setting[];
    const now = (key: string): unknown => settings().find((setting) => setting.key === key)?.value;
    assert.deepEqual(
      [
        now('hitsMin'),
        now('hitsMax'),
        now('str'),
        now('taming'),
        now('aggroRange'),
        now('swingSeconds'),
        now('poisonImmune'),
      ],
      [478, 495, 811, 93.9, 10, 2, 'none'],
    );
    assert.ok(
      settings().some((setting) => setting.key.startsWith('skill') && setting.value === 35.1),
      'its Magery is a setting',
    );
    assert.equal(s.scripts.settingsFor('creature:nosuchthing'), undefined);

    // One alive when its kind is changed is brought into line; the next is made to the new numbers.
    const alive = s.npcs.spawn('dragon', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(alive);
    s.scripts.setSetting('creature:dragon', 'hitsMax', 100);
    s.scripts.setSetting('creature:dragon', 'hitsMin', 300);
    s.scripts.setSetting('creature:dragon', 'wrestling', 20);
    s.scripts.setSetting('creature:dragon', 'goldMax', 900);
    s.scripts.setSetting('creature:dragon', 'aggroRange', 0);
    s.scripts.setSetting('creature:dragon', 'flees', 25);
    s.scripts.setSetting('creature:dragon', 'poisonImmune', 'deadly');
    const made = s.world.content.creatures['dragon'];
    // A least above the most is put in order and not refused.
    assert.deepEqual(
      [
        made?.hits,
        made?.wrestling,
        made?.gold,
        made?.aggroRange,
        made?.notoriety,
        made?.flees,
        made?.poisonImmune,
        made?.str,
      ],
      [[100, 300], 20, [0, 900], 0, 3, 0.25, 3, 811],
    );
    // Brought into the range its kind is now made with: before Age of Shadows that is five thirds of 100 to 300.
    assert.deepEqual(
      [
        alive.hitsMax,
        alive.hits,
        alive.skills[43],
        alive.notoriety,
        alive.npc?.definition === made,
      ],
      [500, 500, 200, 3, true],
    );
    assert.equal(listed()?.changedCount, 7);
    assert.throws(
      () => s.scripts.setSetting('creature:dragon', 'hitsMax', 0),
      /cannot be less than 1/,
    );

    // Put back, it is as its script has it again; and what was changed is kept through the scripts being read again.
    s.scripts.setSetting('creature:dragon', 'wrestling', undefined);
    assert.equal(s.world.content.creatures['dragon']?.wrestling, 91);
    await s.scripts.load(null);
    assert.deepEqual(
      [
        s.world.content.creatures['dragon']?.hits,
        now('hitsMax'),
        settings().find((setting) => setting.key === 'hitsMax')?.default,
      ],
      [[100, 300], 100, 495],
    );
    assert.deepEqual(s.scripts.errors, []);
  });

  test("a creature that cannot be harmed offers only its pace, and a script's own settings stand beside the numbers", async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test idol', {
        name: 'an idol',
        bodies: [51],
        hits: [5, 5],
        damage: [1, 1],
        invulnerable: true,
      }),
    );
    s.scripts.builtin(
      creature('test crier', {
        name: 'a crier',
        bodies: [51],
        hits: [5, 5],
        damage: [1, 1],
        settings: { cry: { label: 'What it cries', type: 'text', default: 'Hear ye' } },
      }),
    );
    await s.scripts.load(null);
    const keys = (script: string): string[] =>
      ((s.scripts.settingsFor(script)?.settings ?? []) as Setting[]).map((setting) => setting.key);
    assert.deepEqual(keys('creature:testidol'), ['stepSeconds']);
    assert.ok(
      keys('creature:testcrier').includes('cry') &&
        keys('creature:testcrier').includes('hitsMin') &&
        !keys('creature:testcrier').includes('taming'),
    );
  });
});

describe('hit points before Age of Shadows', () => {
  test('five thirds of what a script says, below a thousand; a setting turns it off; those alive follow, and Age of Shadows does without', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test hound', { name: 'a hound', bodies: [225], hits: [100, 100], damage: [1, 1] }),
    );
    s.scripts.builtin(
      creature('test colossus', {
        name: 'a colossus',
        bodies: [76],
        hits: [1200, 1200],
        damage: [1, 1],
      }),
    );
    await s.scripts.load(null);
    const hound = s.npcs.spawn('testhound', { map: 0, x: 30, y: 30, z: 0 }, 0);
    const colossus = s.npcs.spawn('testcolossus', { map: 0, x: 34, y: 30, z: 0 }, 0);
    assert.ok(hound && colossus);
    // 100 x 100 / 60, rounded down; a thousand and more is as the script says.
    assert.deepEqual([hound.hitsMax, hound.hits, colossus.hitsMax], [166, 166, 1200]);

    s.scripts.setSetting('system:creatures', 'preAosHitPoints', false);
    assert.deepEqual(
      [hound.hitsMax, s.npcs.spawn('testhound', { map: 0, x: 31, y: 30, z: 0 }, 0)?.hitsMax],
      [100, 100],
    );
    s.scripts.setSetting('system:creatures', 'preAosHitPoints', undefined);
    assert.equal(hound.hitsMax, 166);

    // Moved to Age of Shadows, the setting is off by default there, and those alive are brought into line as the scripts are read again.
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(
      [hound.hitsMax, s.npcs.spawn('testhound', { map: 0, x: 32, y: 30, z: 0 }, 0)?.hitsMax],
      [100, 100],
    );
    assert.deepEqual(s.scripts.errors, []);
  });
});
