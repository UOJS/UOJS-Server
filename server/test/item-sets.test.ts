import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Creature, Thing, TooltipLine } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { MARK_SKILLS } from '../scripts/game/features/peerless/items-artifacts.ts';
import { fireRing } from '../scripts/game/creatures/named/_peerless.ts';
import type { Barding } from '../scripts/game/skills/barding.ts';
import type { ItemSets } from '../scripts/game/items/item-sets.ts';
import { ITEM_SETS, SET_OF_PIECE } from '../scripts/game/items/_item-sets.ts';
import { propertyOf } from '../scripts/game/items/_properties.ts';
import { SPECIALS } from '../scripts/game/features/peerless/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Mondain's Legacy's item sets, the peerless bosses' own artifacts, and two
 * things the peerless do: Travesty playing in a bard's shape, and the
 * Shimmering Effusion's fire ring.
 */

/** The creatures the tests call up, of the game's bestiary. */
const BEASTS = new Set(['travesty', 'shimmeringeffusion', 'orc']);
const BESTIARY = (await bestiary()).filter((kind) => BEASTS.has(kind.key));

const L = { helm: 6, gloves: 7, legs: 4, neck: 10, chest: 13, arms: 19, cloak: 20, shoes: 3 };

async function world(era: EraKey = 'ml') {
  const s = scene();
  for (const kind of BESTIARY) s.scripts.builtin(kind);
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const wear = (m: Mobile, kind: string, layer: number): Thing => {
    const made = being(m).give(kind, 1)!;
    assert.ok(made, kind);
    assert.ok(being(m).putOn(made, layer), `${kind} put on`);
    return made;
  };
  const tooltip = (thing: Thing): TooltipLine[] =>
    service<{ item(thing: Thing): TooltipLine[] }>('tooltips').item(thing);
  return { s, being, service, wear, tooltip };
}

const has = (lines: TooltipLine[], cliloc: number, args?: string): boolean =>
  lines.some((line) => line.cliloc === cliloc && (args === undefined || line.args === args));

const GRIZZLE: [string, number][] = [
  ['grizzle tunic', L.chest],
  ['grizzle greaves', L.legs],
  ['grizzle helm', L.helm],
  ['grizzle vambraces', L.arms],
  ['grizzle gauntlets', L.gloves],
];

describe("Mondain's Legacy's item sets", () => {
  test('twelve sets, every piece a kind of its own, each made with its numbers', async () => {
    const { s, being } = await world();
    // Mondain's Legacy's twelve; Clean Up Britannia's eight are High Seas' (hs-cleanup.test.ts).
    const ml = ITEM_SETS.filter((one) => one.since === undefined);
    assert.equal(ml.length, 12);
    const hero = s.person(1, 'Hero', 50, 50);
    for (const set of ml)
      for (const piece of set.pieces) {
        const made = being(hero).give(piece.key, 1);
        assert.ok(made, piece.key);
        assert.equal(made.graphic, piece.graphic, piece.key);
        assert.equal(made.data['cliloc'] ?? 1075195, piece.cliloc, piece.key);
        assert.equal(made.hue, piece.hue ?? 0, piece.key);
        assert.equal(made.data['elfOnly'] === true, piece.elfOnly === true, piece.key);
        for (const [key, value] of Object.entries(piece.properties ?? {}))
          assert.equal(
            (made.data['properties'] as Record<string, number>)[key],
            value,
            `${piece.key} ${key}`,
          );
        for (const [kind, value] of Object.entries(piece.baseResists ?? {}))
          assert.equal(made.arms?.resists?.[kind as 'fire'], value, `${piece.key} ${kind}`);
      }
    // Fifty-six pieces of Mondain's Legacy's, the Cloak of Humility (its quest's) among them; fifty-five of Clean Up Britannia's; Time of Legends' thirteen of Aloron's and Darden's (tol-eodon.test.ts); Endless Journey's ten of the Journeyman's Armor (leftout-housing-accounts-starter-pack.test.ts).
    assert.equal(ml.flatMap((one) => one.pieces).length, 56);
    assert.equal(SET_OF_PIECE.size, 56 + 55 + 13 + 10);
    assert.equal(SET_OF_PIECE.get('cloak of humility')?.set.key, 'virtue');
  });

  test("none before Mondain's Legacy", async () => {
    const { s, being } = await world('se');
    const hero = s.person(1, 'Hero', 50, 50);
    assert.equal(being(hero).give('grizzle helm', 1)?.kind, undefined);
    assert.equal(s.world.services.get('item-sets'), undefined);
  });

  test('worn whole: the bonus once, its colour, the words, and all undone as a piece comes off', async () => {
    const { s, being, service, wear, tooltip } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const who = being(hero);
    const str = who.str;
    const fire = who.resists.fire;
    const worn = GRIZZLE.slice(0, 4).map(([kind, layer]) => wear(hero, kind, layer));
    // Four of five: each piece's own, and the set's bonus only promised.
    assert.equal(propertyOf(who, 'defendChance'), 0);
    assert.equal(propertyOf(who, 'hitsBonus'), 20);
    assert.equal(worn[0]!.hue, 0);
    const before = tooltip(worn[0]!);
    assert.ok(has(before, 1072376, '5'), 'Part of an Armor Set (5 pieces)');
    assert.ok(has(before, 1072378), 'Only when full set is present:');
    assert.ok(has(before, 1060408, '10'), 'defense chance increase 10%');
    assert.ok(has(before, 1060485, '12'), 'strength bonus 12');
    assert.ok(has(before, 1072383, '5'), 'fire resist +5%');
    assert.ok(has(before, 1060450, '3'), 'self repair 3');
    assert.ok(!has(before, 1072377));
    assert.equal(service<ItemSets>('item-sets').selfRepair(worn[0]!), 0);
    assert.ok(!s.clilocs(hero).includes(1072391));

    const last = wear(hero, 'grizzle gauntlets', L.gloves);
    assert.ok(s.clilocs(hero).includes(1072391), 'The magic of your armor combines to assist you!');
    assert.ok(
      s.events.some((e) => e.type === 'item-sets.completed' && e.data['set'] === 'grizzle'),
    );
    assert.equal(propertyOf(who, 'defendChance'), 10);
    assert.equal(who.str, str + 12);
    // Each piece's ten of fire, the bone's own beneath it, and five more for the set, once.
    assert.equal(who.resists.fire, fire + 50 + 5);
    for (const piece of [...worn, last]) assert.equal(piece.hue, 0x278);
    assert.equal(service<ItemSets>('item-sets').selfRepair(last), 3);
    const whole = tooltip(last);
    assert.ok(has(whole, 1072377), 'Full Armor Set Present');
    assert.ok(has(whole, 1073493, '10'), 'defense chance increase 10% (total)');
    assert.ok(has(whole, 1072514, '12'), 'strength bonus 12 (total)');
    assert.ok(has(whole, 1080362, '55'), 'fire resist 55% (total)');
    assert.ok(has(whole, 1080361, '33'), 'physical resist 33% (total)');
    assert.ok(!has(whole, 1072378));
    const read = service<ItemSets>('item-sets').wornBy(who);
    assert.deepEqual(
      read.map((one) => [one.key, one.whole, one.worn.length]),
      [['grizzle', true, 5]],
    );

    // Taken off: the bonus, the colour and the words go.
    assert.ok(last.putIn(who.pack!));
    assert.ok(s.events.some((e) => e.type === 'item-sets.broken' && e.data['set'] === 'grizzle'));
    assert.equal(propertyOf(who, 'defendChance'), 0);
    assert.equal(who.str, str);
    assert.equal(who.resists.fire, fire + 40);
    for (const piece of [...worn, last]) assert.equal(piece.hue, 0);
    assert.equal(service<ItemSets>('item-sets').selfRepair(worn[0]!), 0);
    assert.ok(has(tooltip(worn[0]!), 1072378));
  });

  test('a skill of a whole set, and a weapon with its quiver: "Part of a Weapon/Armor Set"', async () => {
    const { s, being, wear, tooltip } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const who = being(hero);
    const bow = wear(hero, 'swiftflight', 2);
    const quiver = wear(hero, 'feathernock', L.cloak);
    assert.ok(has(tooltip(bow), 1073491, '2'));
    assert.ok(has(tooltip(bow), 1073492), 'Full Weapon/Armor Set Present');
    assert.equal(propertyOf(who, 'hitChance'), 15);
    // Swiftflight's forty, Feathernock's ten, and the set's twenty.
    assert.equal(propertyOf(who, 'damageIncrease'), 70);
    assert.ok(has(tooltip(quiver), 1060401, '70'));
    assert.equal(bow.hue, 0x594);
    assert.equal(quiver.data['quiver'], 'feathernock');
  });

  test('the Virtue Armor Set: the Cloak of Humility among it, five of each resistance for every piece', async () => {
    const { s, being, wear, tooltip } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const who = being(hero);
    const cold = who.resists.cold;
    const pieces: [string, number][] = [
      ['compassion arms', L.arms],
      ['justice breastplate', L.chest],
      ['valor gauntlets', L.gloves],
      ['honesty gorget', L.neck],
      ['spirituality helm', L.helm],
      ['honor legs', L.legs],
      ['sacrifice sollerets', L.shoes],
    ];
    const worn = pieces.map(([kind, layer]) => wear(hero, kind, layer));
    for (const piece of worn) {
      assert.equal(piece.data['blessed'], true);
      assert.equal(piece.hue, 0x226);
    }
    assert.ok(!s.clilocs(hero).includes(1072391));
    const own = who.resists.cold;
    wear(hero, 'cloak of humility', L.cloak);
    assert.ok(s.clilocs(hero).includes(1072391));
    assert.equal(who.resists.cold, own + 40);
    assert.ok(own > cold);
    // Its colours stay the shrine's.
    for (const piece of worn) assert.equal(piece.hue, 0x226);
    assert.ok(has(tooltip(worn[0]!), 1072376, '8'));
  });

  test("every piece the peerless and the named creatures give, and the bosses' own artifacts, are kinds", async () => {
    const { s, being } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    assert.equal(SPECIALS.length, 35);
    const kinds = [
      ...SPECIALS,
      'grizzle helm',
      'greymist chest',
      'myrmidon gloves',
      'melisandes corroded hatchet',
      'crystalline ring',
      'dread flute',
      'dreads revenge',
      'mark of travesty',
      'scepter of the chief',
      'human fey leggings',
      'crimson cincture',
    ];
    for (const kind of kinds) assert.equal(being(hero).give(kind, 1)?.kind, kind, kind);
    // Every set piece has somewhere it comes from: the peerless, a named creature, a carpenter, or its quest.
    for (const set of ITEM_SETS.filter(
      (one) => one.key !== 'virtue' && one.key !== 'darkwood' && one.since === undefined,
    ))
      for (const piece of set.pieces)
        assert.ok(
          SPECIALS.includes(piece.key) ||
            piece.key.startsWith('grizzle') ||
            ['greymist chest', 'myrmidon gloves'].includes(piece.key),
          piece.key,
        );
  });
});

describe("the Darkwood set, a carpenter's", () => {
  test("each of the trade's Darkwood recipes makes its piece by name", async () => {
    const { s, being } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const crafts = JSON.parse(
      readFileSync(new URL('../content/crafts.json', import.meta.url), 'utf8'),
    ) as Record<string, { recipes?: { item: string }[] }>;
    const labels = Object.values(crafts)
      .flatMap((trade) => trade.recipes ?? [])
      .filter((recipe) => recipe.item.startsWith('Darkwood'))
      .map((recipe) => recipe.item.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
    assert.equal(labels.length, 6);
    for (const label of labels) assert.equal(being(hero).give(label, 1)?.kind, label, label);
  });
});

describe("the peerless bosses' artifacts", () => {
  test('each made with its numbers', async () => {
    const { s, being } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const made = (kind: string): Thing => being(hero).give(kind, 1)!;
    const hatchet = made('melisandes corroded hatchet');
    assert.equal(hatchet.data['cliloc'], 1072115);
    assert.equal(hatchet.hue, 0x494);
    assert.deepEqual(hatchet.data['skillBonuses'], { Lumberjacking: 5 });
    assert.equal((hatchet.data['properties'] as Record<string, number>)['damageIncrease'], -50);
    const ring = made('crystalline ring');
    assert.deepEqual(ring.data['skillBonuses'], { Magery: 20, Focus: 20 });
    const revenge = made('dreads revenge');
    assert.deepEqual(revenge.data['damageKinds'], { poison: 100 });
    assert.equal(revenge.data['maxHits'], 255);
    const scepter = made('scepter of the chief');
    assert.equal(scepter.data['slayer'], 'exorcism');
    const fey = made('human fey leggings');
    assert.equal(fey.data['elfOnly'], undefined);
    assert.equal(fey.arms?.resists?.energy, 19);
    const cincture = made('crimson cincture');
    assert.equal(cincture.hue, 0x485);
    // The Mark: two skills of a pair, by the draw.
    for (const skill of MARK_SKILLS.flat()) assert.ok(SKILL_NAMES.includes(skill), skill);
    const mark = withLuck(0.99, () => made('mark of travesty'));
    assert.deepEqual(mark.data['skillBonuses'], { Provocation: 10, Musicianship: 10 });
    assert.equal(mark.arms?.resists?.poison ?? 0, 0);
  });

  test('the Dread Flute is played, has 700 uses and gets one back every fifteen minutes', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const flute = being(hero).give('dread flute', 1)!;
    const barding = service<Barding>('barding');
    assert.equal(barding.isInstrument(flute), true);
    assert.equal(flute.data['uses'], 700);
    // The horn of the Dread Horn, a trophy of the same look, is no instrument.
    assert.equal(barding.isInstrument(being(hero).give('horn of the dreadhorn', 1)!), false);
    // Thirty-one minutes since it last got one back: two come back as it is played, and one is spent.
    flute.set('uses', 600);
    flute.set('replenishedAt', Date.now() - 31 * 60_000);
    being(hero).data['instrument'] = flute.serial;
    barding.peacemaking(being(hero));
    s.pick(hero, hero);
    assert.equal(flute.data['uses'], 601);
  });
});

describe('Travesty and the Shimmering Effusion', () => {
  test('a creature plays as a bard: discord and calm a player, set a creature upon them', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    const travesty = s.npcs.spawn('travesty', { map: 0, x: 53, y: 50, z: 0 }, 0)!;
    const barding = service<Barding>('barding');
    const bard = being(travesty);
    const fire = being(hero).resists.fire;
    assert.ok(withLuck(0, () => barding.perform(bard, 'discordance', being(hero))));
    assert.ok(s.clilocs(hero).includes(1072061), 'You hear jarring music');
    assert.ok(barding.inDiscord(being(hero)));
    assert.ok(being(hero).resists.fire < fire);
    // Already in discord: not again.
    assert.equal(barding.perform(bard, 'discordance', being(hero)), false);
    assert.ok(withLuck(0, () => barding.perform(bard, 'peacemaking', being(hero))));
    assert.ok(s.clilocs(hero).includes(500616), 'You hear lovely music');
    // A player is not provoked; a creature is, upon someone near it.
    assert.equal(barding.perform(bard, 'provocation', being(hero)), false);
    const orc = s.npcs.spawn('orc', { map: 0, x: 51, y: 51, z: 0 }, 0)!;
    assert.ok(orc);
    assert.ok(withLuck(0, () => barding.perform(bard, 'provocation', being(orc))));
    assert.ok((being(orc) as Creature).target?.is(being(hero)));
    // Far off, nothing.
    const far = s.person(2, 'Far', 120, 120);
    assert.equal(barding.perform(bard, 'discordance', being(far)), false);
  });

  test("in a bard's shape Travesty knows the bard's playing", async () => {
    const { s, being } = await world();
    const bard = s.person(1, 'Bard', 50, 50);
    being(bard).setSkill('Discordance', 80);
    being(bard).setSkill('Provocation', 30);
    const travesty = s.npcs.spawn('travesty', { map: 0, x: 52, y: 50, z: 0 }, 0)!;
    const self = being(travesty) as Creature;
    // Hurt, and the draw falls for a shape: a quarter of the time.
    withLuck(0.2, () => self.damage(10, being(bard)));
    assert.equal(self.data['disguised'], true);
    assert.deepEqual(self.data['plays'], ['Discordance']);
  });

  test('the fire ring rises about the Effusion and burns those in it, sparing it', async () => {
    const { s, being } = await world();
    const hero = s.person(1, 'Hero', 49, 49);
    const effusion = s.npcs.spawn('shimmeringeffusion', { map: 0, x: 50, y: 50, z: 0 }, 0)!;
    const self = being(effusion) as Creature;
    self.attack(being(hero));
    const hits = being(hero).hits;
    // The first ten seconds: none.
    withLuck(0, () => fireRing(self));
    assert.equal(being(hero).hits, hits);
    // Ten seconds on (as if: it does not fight meanwhile).
    self.data['next fire ring'] = 0;
    const effusionHits = self.hits;
    withLuck(0, () => fireRing(self));
    assert.ok(being(hero).hits < hits, 'burnt where a flame rose under them');
    const ring = [
      [-1, -1],
      [1, -1],
      [-1, 2],
      [1, 2],
      [-1, 0],
      [2, 0],
    ];
    const flamesNow = (): number =>
      ring.filter(([dx, dy]) =>
        s.world.items
          .at(0, 50 + dx!, 50 + dy!)
          .some((item) => item.itemId === 0x398c || item.itemId === 0x3996),
      ).length;
    const flames = { length: flamesNow() };
    assert.equal(flames.length, 6);
    assert.equal(self.hits, effusionHits);
    // Not again for ten seconds.
    withLuck(0, () => fireRing(self));
    assert.equal(flamesNow(), 6);
    // Five seconds, and they are gone.
    s.clock.advance(6_000);
    assert.equal(flamesNow(), 0);
    // Below four fifths of its health, none.
    self.data['next fire ring'] = 0;
    self.setHits(Math.floor(self.hitsMax * 0.7));
    const before = being(hero).hits;
    withLuck(0, () => fireRing(self));
    assert.equal(being(hero).hits, before);
  });
});

describe('the panel and the API', () => {
  test("a character's sets read, and a set or a piece given", async () => {
    const { s, wear } = await world();
    const hero = s.person(1, 'Hero', 50, 50);
    wear(hero, 'grizzle helm', L.helm);
    const api = panel(s);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: '1' }),
    )) as { itemSets: { key: string; whole: boolean; worn: unknown[] }[] };
    assert.deepEqual(
      read.itemSets.map((one) => [one.key, one.whole, one.worn.length]),
      [['grizzle', false, 1]],
    );
    const world_ = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      itemSets: { sets: { key: string }[] };
    };
    assert.equal(world_.itemSets.sets.length, 12);
    const act = async (body: object): Promise<string> =>
      String(await api.actions['/api/characters/item-set']!.run({ serial: 1, ...body }, 'boss'));
    assert.match(await act({ set: 'acolyte' }), /whole acolyte set \(4 pieces\)/);
    assert.match(await act({ set: 'grizzle', piece: 'grizzle tunic' }), /grizzle tunic/);
    await assert.rejects(act({ set: 'nothing' }), /no item set/);
    await assert.rejects(act({ set: 'grizzle', piece: 'greymist arms' }), /no piece/);
  });
});

function panel(s: ReturnType<typeof scene>) {
  return buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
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
}
