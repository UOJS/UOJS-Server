import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { DecorationList } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MINOR_DROPS } from '../scripts/game/features/treasures-of-tokuno/_artifacts.ts';
import { scene, withLuck } from './support/scene.ts';

interface Treasures {
  generate(): number;
  remove(): number;
  status(): {
    drops: boolean;
    which: number;
    placed: boolean;
    blockers: number;
    ihara: boolean;
    players: { serial: number; name: string; points: number; turnIns: number }[];
  };
  make(into: Thing | Being, key: string): Thing | undefined;
  pointsOf(who: Being): number;
  turnInsOf(who: Being): number;
  usePigments(pigments: Thing, by: Being): void;
}

const LISTS: DecorationList[] = [
  {
    file: 'Tokuno/treasures of tokuno.cfg',
    maps: [4],
    since: 'se',
    type: 'Blocker',
    graphic: 0x21a4,
    spots: [
      [677, 1277, 47],
      [679, 1277, 47],
      [678, 1276, 47],
      [678, 1278, 47],
      [677, 1276, 47],
      [677, 1278, 47],
      [679, 1276, 47],
      [679, 1278, 47],
    ],
  },
];
/** The client's numbers for the system's windows (a script's canvas kind is 0x5000 more). */
const TURN_IN = 0x5071,
  REDEEM = 0x5072;
const IHARA = { x: 678, y: 1277, z: 47 };

/** Tokuno open in Samurai Empire, a beast of 25,000 fame there, Ihara Soko in Zento, and a player. */
async function tokuno(drops = true, era: 'se' | 'ml' = 'se') {
  const s = scene();
  const map = DEFAULT_MAPS.find((one) => one.id === 4)!;
  s.world.maps.set(4, { ...map, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      famedbeast: { ...s.world.content.creatures['skeleton']!, fame: 25000 },
    },
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  if (drops) s.scripts.setSetting('system:treasures-of-tokuno', 'drops', true);
  const tot = s.world.services.get('treasures-of-tokuno') as unknown as Treasures;
  const hero = s.person(1, 'Hero', 700, 1250);
  const at = (m: Mobile, x: number, y: number, z = 0, mapId = 4): void => {
    s.world.relocate(m, { map: mapId, x, y, z });
    s.world.arrived?.(m);
  };
  at(hero, 700, 1250);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const beast = (x = 701, y = 1250, mapId = 4) =>
    s.npcs.spawn('famedbeast', { map: mapId, x, y, z: 0 }, 0)!;
  const pack = (m: Mobile): Thing[] => {
    const all: Thing[] = [];
    const look = (inside: Thing): void => {
      for (const thing of inside.contents()) {
        all.push(thing);
        look(thing);
      }
    };
    look(being(m).pack!);
    return all;
  };
  const treasures = (m: Mobile): Thing[] => pack(m).filter((t) => t.data['tokuno'] !== undefined);
  const press = (m: Mobile, kind: number, button: number): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
  };
  const has = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  return { s, tot, hero, at, being, beast, pack, treasures, press, has };
}

describe('Treasures of Tokuno', () => {
  test("off until staff turn it on: Tokuno's creatures give no points nor treasures", async () => {
    const { s, tot, hero, being, beast, treasures } = await tokuno(false);
    assert.equal(tot.status().drops, false);
    withLuck(0, () => s.combat.kill(beast(), hero));
    assert.equal(tot.pointsOf(being(hero)), 0);
    assert.deepEqual(treasures(hero), []);
  });

  test('a kill on Tokuno earns its fame in points; the chance grows with them, and a treasure resets them', async () => {
    const { s, tot, hero, being, beast, treasures } = await tokuno();
    // 25,000 points: 0.000863316841 x 10^(0.106) is about 0.0011, which 0.5 does not beat.
    withLuck(0.5, () => s.combat.kill(beast(), hero));
    assert.equal(tot.pointsOf(being(hero)), 25000);
    assert.deepEqual(treasures(hero), []);
    // A second kill: 50,000 points, and a roll under the chance gives the first of ToT One's list.
    withLuck(0, () => s.combat.kill(beast(), hero));
    assert.equal(tot.pointsOf(being(hero)), 0, 'the points go back to nothing');
    const [kasa] = treasures(hero);
    assert.ok(kasa, 'a treasure in the pack');
    assert.equal(kasa.graphic, 0x2798);
    assert.equal(kasa.data['cliloc'], 1070922); // Ancient Farmer's Kasa
    assert.equal(kasa.data['tokuno'], 'minor');
    assert.deepEqual(kasa.data['properties'], { strBonus: 5, stamBonus: 5, regenStam: 5 });
    assert.deepEqual(kasa.data['skillBonuses'], { 'Animal Lore': 5 });
    assert.equal(kasa.data['maxHits'], 255);
    assert.ok(s.clilocs(hero).includes(1062317), 'For your valor...');
    assert.ok(s.events.some((e) => e.type === 'treasures-of-tokuno.artifact'));
  });

  test('luck adds a hundredth of its square root to the points; Felucca counts for nothing', async () => {
    const { s, tot, hero, at, being, beast } = await tokuno();
    at(hero, 100, 100, 0, 0);
    withLuck(0.5, () => s.combat.kill(beast(101, 100, 0), hero));
    assert.equal(tot.pointsOf(being(hero)), 0, 'not on Tokuno');
    at(hero, 700, 1250);
    // A ring of 400 luck: a fifth more (the square root of 400 is 20).
    const ring = s.world.items.create(0x108a, { kind: 'equipped', parent: hero.serial, layer: 8 });
    s.world.items.setData(ring, { props: { properties: { luck: 400 } } });
    withLuck(0.5, () => s.combat.kill(beast(), hero));
    assert.equal(tot.pointsOf(being(hero)), 30000);
  });

  test('of those who fought it, the most harmful is asked first, and only one is given a treasure', async () => {
    const { s, tot, hero, at, being, beast, treasures } = await tokuno();
    const other = s.person(2, 'Other', 702, 1250);
    at(other, 702, 1250);
    const victim = beast();
    const handle = s.scripts.being(victim) as unknown as {
      setHitsMax(n: number): void;
      setHits(n: number): void;
      damage(n: number, by: Being): void;
    };
    handle.setHitsMax(100);
    handle.setHits(100);
    // The hero strikes first (a quarter more) and last (the 15 left), the other the most.
    handle.damage(5, being(hero));
    handle.damage(80, being(other));
    withLuck(0, () => s.combat.kill(victim, hero));
    assert.equal(treasures(other).length, 1, 'the more harmful has it');
    assert.equal(treasures(hero).length, 0);
    assert.equal(tot.pointsOf(being(hero)), 0, 'and nobody after them is asked');
  });

  test('Ihara Soko counts ten minor treasures handed in, then gives the greater one chosen', async () => {
    const { s, tot, hero, at, being, press, has, pack } = await tokuno();
    const ihara = s.npcs.spawn('iharasoko', { map: 4, ...IHARA }, 0)!;
    assert.ok(ihara, 'Ihara Soko is a kind');
    assert.equal(tot.status().ihara, true);
    for (let i = 0; i < 10; i++) tot.make(being(hero), 'exiler');
    // Not yet near him: nothing said.
    at(hero, 678, 1290, 47);
    assert.ok(!has(hero, TURN_IN));
    at(hero, 678, 1279, 47);
    assert.ok(s.clilocs(hero).includes(1071013), 'Bring me 10 of the lost treasures...');
    assert.ok(has(hero, TURN_IN), 'the minor treasures shown');
    for (let i = 0; i < 9; i++) press(hero, TURN_IN, 2); // the first tile (the cancel button is the first)
    assert.equal(tot.turnInsOf(being(hero)), 9);
    assert.ok(s.clilocs(hero).includes(1070981), 'You have turned in ~1_COUNT~...');
    press(hero, TURN_IN, 2);
    assert.equal(tot.turnInsOf(being(hero)), 10);
    assert.ok(s.clilocs(hero).includes(1070980), 'Congratulations!...');
    assert.ok(has(hero, REDEEM), 'the greater rewards shown');
    assert.equal(pack(hero).filter((t) => t.data['tokuno'] === 'minor').length, 0);
    // The second greater reward: the Sword of the Stampede.
    press(hero, REDEEM, 3);
    const sword = pack(hero).find((t) => t.data['tokuno'] === 'greater');
    assert.ok(sword);
    assert.equal(sword.data['cliloc'], 1070964);
    assert.deepEqual(sword.data['damageKinds'], { cold: 100 });
    assert.equal(tot.turnInsOf(being(hero)), 0);
    assert.ok(s.clilocs(hero).includes(1070984), 'You have earned the gratitude of the Empire...');
  });

  test('the second and third Treasures: metal and lesser pigments, the mempo, and what Ihara Soko offers', async () => {
    // What Tokuno's creatures give in each.
    assert.equal(MINOR_DROPS[1].length, 20);
    assert.equal(MINOR_DROPS[2].length, 25);
    assert.equal(MINOR_DROPS[2].filter((key) => key === 'metal pigments of tokuno').length, 6);
    assert.equal(MINOR_DROPS[3].length, 26);
    assert.equal(MINOR_DROPS[3].filter((key) => key === 'lesser pigments of tokuno').length, 6);
    assert.ok(MINOR_DROPS[3].includes('leurocians mempo of fortune'));
    assert.ok(![...MINOR_DROPS[2], ...MINOR_DROPS[3]].includes('pigments of tokuno'));

    // Before Mondain's Legacy the first is held whatever the setting says.
    const early = await tokuno();
    early.s.scripts.setSetting('system:treasures-of-tokuno', 'which', 'third');
    assert.equal(early.tot.status().which, 1);

    const { s, tot, hero, at, being, press, has, pack } = await tokuno(true, 'ml');
    assert.equal(tot.status().which, 1);
    s.scripts.setSetting('system:treasures-of-tokuno', 'which', 'third');
    assert.equal(tot.status().which, 3);
    const mempo = tot.make(being(hero), 'leurocians mempo of fortune')!;
    assert.equal(mempo.graphic, 0x277a);
    assert.equal(mempo.hue, 0x501);
    assert.equal(mempo.data['cliloc'], 1071460);
    assert.deepEqual(mempo.data['properties'], { luck: 300, regenMana: 1 });
    assert.equal(mempo.data['tokuno'], 'minor');
    const lesser = withLuck(0.5, () => tot.make(being(hero), 'lesser pigments of tokuno')!);
    assert.equal(lesser.kind, 'pigments of tokuno');
    assert.equal(lesser.data['uses'], 1);
    assert.equal(lesser.hue, 0x227);
    assert.equal(lesser.data['colour'], 1071457); // Noble Gold
    const metal = withLuck(0.5, () => tot.make(being(hero), 'metal pigments of tokuno')!);
    assert.equal(metal.data['uses'], 1);
    assert.equal(metal.hue, 0x96f);
    assert.equal(metal.data['colour'], undefined);

    // Ihara Soko takes all three, the coloured lesser pigments among them; in the third he offers nine, no pigments.
    s.npcs.spawn('iharasoko', { map: 4, ...IHARA }, 0);
    being(hero).save('tokunoTurnIns', 7);
    at(hero, 678, 1279, 47);
    assert.ok(has(hero, TURN_IN));
    for (let i = 0; i < 3; i++) press(hero, TURN_IN, 2);
    assert.equal(tot.turnInsOf(being(hero)), 10);
    assert.equal(pack(hero).filter((t) => t.data['tokuno'] === 'minor').length, 0);
    assert.ok(has(hero, REDEEM));
    press(hero, REDEEM, 11); // a tenth tile there is not
    assert.equal(tot.turnInsOf(being(hero)), 10, 'nothing given for it');

    // In the second, the tenth is the pigments, of the nine metal colours, ten uses each.
    s.scripts.setSetting('system:treasures-of-tokuno', 'which', 'second');
    at(hero, 678, 1290, 47);
    at(hero, 678, 1279, 47);
    assert.ok(has(hero, REDEEM));
    press(hero, REDEEM, 11);
    assert.ok(has(hero, REDEEM), 'the colours shown');
    press(hero, REDEEM, 2); // Faded Coal
    const pigments = pack(hero).find((t) => t.kind === 'pigments of tokuno');
    assert.ok(pigments);
    assert.equal(pigments.hue, 0x96a);
    assert.equal(pigments.data['uses'], 10);
    assert.equal(pigments.data['colour'], 1079579);
    assert.equal(tot.turnInsOf(being(hero)), 0);
  });

  test('the Pigments of Tokuno reward is a choice of ten colours, of fifty uses, which dye an artifact', async () => {
    const { s, tot, hero, at, being, press, has, pack } = await tokuno();
    s.npcs.spawn('iharasoko', { map: 4, ...IHARA }, 0);
    being(hero).save('tokunoTurnIns', 10);
    at(hero, 678, 1279, 47);
    assert.ok(has(hero, REDEEM));
    press(hero, REDEEM, 11); // the tenth: Pigments of Tokuno
    assert.ok(has(hero, REDEEM), 'the colours shown');
    press(hero, REDEEM, 2); // Paragon Gold
    const pigments = pack(hero).find((t) => t.kind === 'pigments of tokuno');
    assert.ok(pigments);
    assert.equal(pigments.hue, 0x501);
    assert.equal(pigments.data['uses'], 50);
    assert.equal(pigments.data['colour'], 1070987);
    assert.equal(tot.turnInsOf(being(hero)), 0);
    // Dyeing: an artifact takes the colour; a plain thing does not.
    const artifact = tot.make(being(hero), 'demon forks')!;
    tot.usePigments(pigments, being(hero));
    s.pick(hero, s.world.items.get(artifact.serial)!);
    assert.equal(artifact.hue, 0x501);
    assert.equal(pigments.data['uses'], 49);
    const plain = s.give(hero, 0x13b9);
    tot.usePigments(pigments, being(hero));
    s.pick(hero, plain);
    assert.ok(s.clilocs(hero).includes(1070931), 'only artifacts');
    assert.equal(s.world.items.get(plain.serial)?.hue ?? 0, 0);
  });

  test('the Chest of Heirlooms comes locked, trapped and full, and is taken only so', async () => {
    const { s, tot, hero, at, being, press, has } = await tokuno();
    s.npcs.spawn('iharasoko', { map: 4, ...IHARA }, 0);
    const chest = tot.make(being(hero), 'chest of heirlooms')!;
    assert.equal(chest.contents().length, 10);
    assert.equal(chest.data['locked'] !== undefined || chest.data['lock'] !== undefined, true);
    assert.equal(typeof chest.data['trap'], 'number');
    const opened = tot.make(being(hero), 'chest of heirlooms')!;
    opened.set('trap', undefined);
    at(hero, 678, 1279, 47);
    assert.ok(has(hero, TURN_IN));
    press(hero, TURN_IN, 2);
    assert.equal(chest.exists, false, 'the untouched chest is taken');
    assert.equal(opened.exists, true, 'the disarmed one is not offered');
    assert.ok(!has(hero, TURN_IN), 'nothing left to hand in');
  });

  test('a chest disarmed after his window was shown is not taken, nor counted', async () => {
    const { s, tot, hero, at, being, press, has } = await tokuno();
    s.npcs.spawn('iharasoko', { map: 4, ...IHARA }, 0);
    const chest = tot.make(being(hero), 'chest of heirlooms')!;
    at(hero, 678, 1279, 47);
    assert.ok(has(hero, TURN_IN));
    chest.set('trap', undefined);
    press(hero, TURN_IN, 2);
    assert.equal(chest.exists, true);
    assert.equal(tot.turnInsOf(being(hero)), 0);
    assert.ok(!has(hero, TURN_IN), 'and nothing is left to hand in');
  });

  test('the urn and swords are of a name; the flute slays and gets its uses back', async () => {
    const { s, tot, hero, being } = await tokuno();
    const urn = withLuck(0, () => tot.make(being(hero), 'ancient urn')!);
    assert.equal(urn.name, 'Ancient Urn of Akira');
    const flute = tot.make(being(hero), 'flute of renewal')!;
    assert.equal(flute.data['uses'], 300);
    assert.ok(
      [
        'repond',
        'silver',
        'elemental ban',
        'exorcism',
        'arachnid doom',
        'reptilian death',
      ].includes(String(flute.data['slayer'])),
    );
    // Ten minutes since it last got one back, and two come back as it is played.
    flute.set('uses', 200);
    flute.set('replenishedAt', Date.now() - 10 * 60_000);
    const barding = s.world.services.get('barding') as unknown as { peacemaking(by: Being): void };
    being(hero).data['instrument'] = flute.serial;
    const target = s.npcs.spawn('skeleton', { map: 4, x: 701, y: 1250, z: 0 }, 0)!;
    barding.peacemaking(being(hero));
    s.pick(hero, target);
    assert.equal(flute.data['uses'], 201);
  });

  test("[tokunotreasures places Ihara Soko's eight blockers, hidden, and takes them away", async () => {
    const { s, tot } = await tokuno();
    assert.equal(tot.generate(), 8);
    assert.equal(tot.generate(), 0, 'not twice');
    const blockers = LISTS[0]!.spots.flatMap(([x, y]) =>
      s.world.items.at(4, x, y).filter((item) => item.itemId === 0x21a4),
    );
    assert.equal(blockers.length, 8);
    assert.ok(blockers.every((item) => item.data?.props?.['hidden'] === true));
    assert.equal(tot.status().blockers, 8);
    assert.equal(tot.remove(), 8);
    assert.equal(tot.status().placed, false);
  });
});
