import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Being, Creature, EraKey } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  EVIL_MAGE_LORD_NAMES,
  EVIL_MAGE_NAMES,
  MEN,
  WOMEN,
  named,
} from '../scripts/game/people/_people.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

/**
 * The people of the world, looked over a second time: that everyone the
 * world's spawn points name is somebody, how the townsfolk look, the guards,
 * the hirelings' packs, an elf at the hair stylist's, and the town healer's
 * care of the young.
 */

type Scene = ReturnType<typeof scene>;

async function world(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}
const spawn = (s: Scene, kind: string, x: number, y: number): Creature => {
  const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
  assert.ok(made, `a ${kind}`);
  return made;
};
const being = (s: Scene, mobile: Mobile): Being => s.scripts.being(mobile);
const worn = (who: Being, layer: number) =>
  who.worn().find((piece) => piece.layer === layer)?.thing;
const bare = (key: string): string => key.toLowerCase().replaceAll(' ', '');
/** The last window someone was shown, answered with a button (counted from 1) and the boxes ticked. */
function press(who: Mobile, button: number, switches: number[] = []): void {
  const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
  assert.ok(serial !== undefined && open, 'a window to answer');
  answerGump(who, serial, open.typeId, { button, switches, text: new Map() });
}

/** The people the spawn points name: each by its kind, the expansion it came with, and the bodies it may have. */
const PEOPLE: Readonly<Record<string, readonly [since: EraKey, bodies: readonly number[]]>> = {
  abbein: ['ml', [606]],
  alelle: ['ml', [606]],
  alethanian: ['ml', [606]],
  aluniol: ['ml', [605]],
  aneen: ['ml', [605]],
  athialon: ['ml', [605]],
  bolaevin: ['ml', [605]],
  daelas: ['ml', [605]],
  jothan: ['ml', [605]],
  mallew: ['ml', [605]],
  nythalia: ['ml', [606]],
  olaeni: ['ml', [606]],
  rebinil: ['ml', [606]],
  taellia: ['ml', [606]],
  tyleelor: ['ml', [605]],
  vicaie: ['ml', [606]],
  yellienir: ['ml', [606]],
  jedahentille: ['aos', [401]],
  ansellagryen: ['se', [401]],
  gargishrefugee: ['sa', [666, 667]],
  gargishwarrior: ['sa', [666, 667]],
  gargishwanderinghealer: ['sa', [666, 667]],
  queenzhah: ['sa', [667]],
  xeninlor: ['sa', [666]],
  prassel: ['sa', [400]],
  xmlquestnpc: ['tol', [400]],
};

/**
 * What the world's spawn points name that is nobody and no creature: things
 * other systems keep or make (crops, camps, treasure chests, quest things).
 */
const THINGS = new Set([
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
  'bankercamp',
  'brigandcamp',
  'elfbrigandcamp',
  'healercamp',
  'lizardmencamp',
  'magecamp',
  'orccamp',
  'ratcamp',
]);

describe('the people the spawn points name', () => {
  test('every kind a spawn point names is a creature or a person of the server, or a thing another system keeps', async () => {
    const s = scene();
    for (const kind of await bestiary()) s.scripts.builtin(kind);
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const known = new Set(Object.keys(s.world.content.creatures));
    const points = JSON.parse(
      readFileSync(join(import.meta.dirname, '..', 'content', 'spawns.json'), 'utf8'),
    ) as { entries: { kind: string }[] }[];
    assert.ok(points.length > 1000, `${points.length} spawn points`);
    const nobody = new Set<string>();
    for (const point of points)
      for (const entry of point.entries) {
        const key = bare(entry.kind);
        if (!known.has(key) && !THINGS.has(key)) nobody.add(key);
      }
    assert.deepEqual([...nobody].sort(), []);
    for (const key of Object.keys(PEOPLE)) assert.ok(known.has(key), key);
  });

  test('each of them comes into the world of its era in its own body, named and dressed, and none before its time', async () => {
    const s = await world('ej');
    let x = 20;
    for (const [key, [, bodies]] of Object.entries(PEOPLE)) {
      const made = spawn(s, key, x++, 30);
      assert.ok(bodies.includes(made.body), `${key} of body ${made.body}`);
      assert.ok(made.name.length > 0 && !made.name.includes('undefined'), `${key}: ${made.name}`);
      assert.ok(made.worn().length >= 1, `${key} came undressed`);
      assert.deepEqual(s.scripts.errors, [], key);
    }
    const old = await world('uor');
    for (const key of Object.keys(PEOPLE))
      assert.equal(old.world.content.creatures[key], undefined, `${key} before its time`);
    const aos = await world('aos');
    assert.ok(aos.world.content.creatures['jedahentille']);
    assert.equal(aos.world.content.creatures['abbein'], undefined);
  });

  test('the elves of Heartwood are who they are; two of them greet whoever comes near, once a minute', async () => {
    const s = await world('ml');
    const aneen = spawn(s, 'aneen', 30, 30);
    assert.equal(aneen.name, 'Lorekeeper Aneen the keeper of tradition');
    assert.equal(aneen.invulnerable, true);
    assert.equal(worn(aneen, 22)?.graphic, 0x2fb9, 'a male elven robe');
    assert.equal(aneen.shop, undefined, 'no shop');
    const taellia = spawn(s, 'taellia', 60, 60);
    const seeker = s.person(1, 'Seeker', 80, 60);
    s.scripts.engine.creatureThinks(taellia);
    assert.ok(!s.clilocs(seeker).includes(1072800), 'nobody near');
    s.world.relocate(seeker, { map: 0, x: 62, y: 60, z: 0 });
    s.scripts.engine.creatureThinks(taellia);
    assert.equal(s.clilocs(seeker).filter((line) => line === 1072800).length, 1);
    // Standing there, they are not greeted again.
    s.scripts.engine.creatureThinks(taellia);
    assert.equal(s.clilocs(seeker).filter((line) => line === 1072800).length, 1);
  });

  test('a gargish refugee and warrior are dressed for their sex, may be hurt, and the gargish healer is a gargoyle', async () => {
    const s = await world('sa');
    for (let i = 0; i < 12; i++) {
      const refugee = spawn(s, 'gargishrefugee', 30 + i, 30);
      const woman = refugee.body === 667;
      assert.equal(refugee.name, 'Refugee');
      assert.equal(worn(refugee, 13)?.graphic, woman ? 0x405 : 0x406);
      assert.equal(worn(refugee, 11)?.graphic, woman ? 0x42ab : 0x425b);
      assert.equal(worn(refugee, 4) === undefined, woman, 'legs for a man only');
      assert.notEqual(refugee.invulnerable, true);
      const warrior = spawn(s, 'gargishwarrior', 30 + i, 32);
      assert.equal(worn(warrior, 13)?.graphic, warrior.body === 667 ? 0x309 : 0x30a);
      assert.equal(worn(warrior, 1)?.graphic, 0x90c, 'a glass sword');
    }
    const healer = spawn(s, 'gargishwanderinghealer', 30, 34);
    assert.ok([666, 667].includes(healer.body));
    assert.match(healer.name, / the wandering healer$/);
    assert.equal(worn(healer, 2)?.graphic, 0x13f8, 'its staff kept');
    const zhah = spawn(s, 'queenzhah', 30, 36);
    assert.equal(zhah.name, 'Zhah the Gargoyle Queen');
    assert.equal(worn(zhah, 13)?.hue, 0x4f2);
  });
});

describe('how the townsfolk look', () => {
  const SKIN = (hue: number): boolean =>
    (hue & 0x8000) !== 0 && (hue & 0x7fff) >= 1002 && (hue & 0x7fff) <= 1058;

  test('a shopkeeper has a skin, hair, a beard if a man, a name for its sex, and the common clothes with its trade over them', async () => {
    const s = await world();
    const skins = new Set<number>();
    const tops = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const mage = spawn(s, 'mage', 20 + (i % 20), 30 + Math.floor(i / 20));
      assert.ok(SKIN(mage.hue), `skin ${mage.hue.toString(16)}`);
      skins.add(mage.hue);
      const hair = worn(mage, 11);
      assert.ok(hair && hair.hue >= 1102 && hair.hue <= 1149, 'hair of a hair colour');
      const woman = mage.body === 401;
      assert.equal(worn(mage, 16) !== undefined, !woman, 'a beard on a man only');
      if (!woman) assert.equal(worn(mage, 16)?.hue, hair.hue, 'of the hair’s colour');
      const [given, ...title] = mage.name.split(' ');
      assert.equal(title.join(' '), 'the mage');
      assert.ok(
        (woman ? WOMEN : MEN).includes(given as never),
        `${given} for a ${woman ? 'woman' : 'man'}`,
      );
      const top = worn(mage, 5) ?? worn(mage, 17);
      assert.ok(
        top && [0x1efd, 0x1f7b, 0x1517].includes(top.graphic),
        'a shirt, fancy shirt or doublet',
      );
      tops.add(top.graphic);
      assert.ok([0x170f, 0x170d].includes(worn(mage, 3)?.graphic ?? 0), 'shoes or sandals');
      const legs = worn(mage, 4) ?? worn(mage, 24);
      assert.ok(legs, 'something on the legs');
      if (!woman) assert.ok([0x1539, 0x152e].includes(legs.graphic), 'pants for a man');
      const robe = worn(mage, 22);
      assert.ok(robe && robe.graphic === 0x1f03, 'a robe');
      assert.ok(robe.hue >= 1301 && robe.hue <= 1354, 'of a blue');
    }
    assert.ok(skins.size > 5, 'of many skins');
    assert.ok(tops.size > 1, 'and not all in one shirt');
    assert.deepEqual(s.scripts.errors, []);
  });

  test('a smith goes barefoot with hammer and bascinet, in ringmail or a full apron; a tailor wears no robe', async () => {
    const s = await world();
    for (let i = 0; i < 12; i++) {
      const smith = spawn(s, 'blacksmith', 20 + i, 30);
      assert.equal(worn(smith, 3), undefined, 'nothing on its feet');
      assert.equal(worn(smith, 1)?.graphic, 0x13e3);
      assert.equal(worn(smith, 6)?.graphic, 0x140c);
      assert.notEqual(worn(smith, 13)?.graphic === 0x13ec, worn(smith, 17)?.graphic === 0x153d);
      const tailor = spawn(s, 'tailor', 20 + i, 32);
      assert.equal(worn(tailor, 22), undefined, 'no robe');
    }
  });

  test('one who says what it wears is dressed in that alone, and one of its own looks keeps them', async () => {
    const s = await world('ml');
    const neil = spawn(s, 'neil', 30, 30);
    assert.equal(neil.name, 'Neil the iron worker');
    assert.equal(neil.hue, 0x83f5);
    assert.deepEqual(
      neil
        .worn()
        .map((piece) => piece.thing.graphic)
        .sort(),
      [0x13e3, 0x13ec, 0x152e, 0x1540, 0x1f7b, 0x203c, 0x203f].sort(),
    );
    assert.equal(spawn(s, 'frazer', 31, 30).name, 'Frazer the vagabond');
    const victoria = spawn(s, 'victoria', 32, 30);
    assert.equal(victoria.name, 'Victoria the Sorceress');
    assert.equal(worn(victoria, 22)?.graphic, 0x1f01);
    const hs = await world('hs');
    const huntmaster = spawn(hs, 'huntmaster', 30, 30);
    // A shirt, long pants and boots, with hair (and a beard) given it.
    assert.equal(worn(huntmaster, 5)?.hue, 0x59c);
    assert.ok(worn(huntmaster, 11), 'hair');
    assert.equal(
      huntmaster.worn().filter((piece) => piece.layer !== 11 && piece.layer !== 16).length,
      3,
    );
  });

  test('a guard is in plate if a man, and in leather with a woman’s chest if a woman, each with a halberd', async () => {
    const s = await world();
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      const guard = spawn(s, 'guard', 20 + (i % 15), 34 + Math.floor(i / 15));
      seen.add(guard.body);
      assert.equal(worn(guard, 2)?.graphic, 0x143e);
      assert.equal(worn(guard, 3), undefined, 'no boots');
      assert.ok(worn(guard, 11), 'hair');
      if (guard.body === 401) {
        assert.ok(
          [0x1c06, 0x1c02, 0x1c0a, 0x1c0c, 0x1c04].includes(worn(guard, 13)?.graphic ?? 0),
          'a woman’s chest',
        );
        assert.ok(
          worn(guard, 24)?.graphic === 0x1c08 || worn(guard, 4)?.graphic === 0x1c00,
          'a leather skirt or shorts',
        );
        assert.equal(worn(guard, 16), undefined);
      } else {
        assert.equal(worn(guard, 13)?.graphic, 0x1415);
        assert.equal(worn(guard, 4)?.graphic, 0x1411);
        assert.ok([0x1f7b, 0x1fa1, 0x1541].includes(worn(guard, 17)?.graphic ?? 0));
      }
    }
    assert.equal(seen.size, 2, 'men and women both');
  });
});

describe('hirelings, healers and hair', () => {
  test('a hired bard carries an instrument, arrows and the weapon it does not hold; a ranger twenty arrows', async () => {
    const s = await world();
    const kinds = s.world.content.creatures;
    assert.deepEqual(kinds['hirebard']?.gold, [10, 50]);
    const hunter = s.person(1, 'Hunter', 30, 40);
    /** What lies on the body of one of a kind: how many of each graphic (a test's world has no client files to say arrows pile, so each is its own thing, twenty at most). */
    const leaves = (kind: string, x: number): Map<number, number> => {
      const made = spawn(s, kind, x, 30);
      s.combat.kill(s.world.mobiles.get(made.serial)!, hunter);
      const corpse = s.world.items.inRange(0, x, 30, 0).find((item) => item.itemId === 0x2006);
      assert.ok(corpse, `the body of a ${kind}`);
      const found = new Map<number, number>();
      for (const item of s.world.items.childrenOf(corpse.serial))
        found.set(item.itemId, (found.get(item.itemId) ?? 0) + item.amount);
      return found;
    };
    const bard = leaves('hirebard', 30);
    assert.ok((bard.get(0x0f3f) ?? 0) >= 20, 'arrows');
    assert.ok(bard.has(0x13b2), 'a bow');
    assert.ok(
      [0x0eb1, 0x0eb3, 0x0e9c, 0x0e9d].some((graphic) => bard.has(graphic)),
      'an instrument',
    );
    assert.equal(leaves('hirerangerarcher', 34).get(0x0f3f), 20, 'twenty arrows');
    assert.deepEqual(kinds['hirefighter']?.gold, [25, 100]);
    assert.deepEqual(kinds['hirethief']?.gold, [0, 25]);
  });

  test('the evil mages’ names are the game’s list, and one is chosen to fit before a title', () => {
    assert.ok(EVIL_MAGE_NAMES.length > 140, `${EVIL_MAGE_NAMES.length} names`);
    assert.equal(new Set(EVIL_MAGE_NAMES).size, EVIL_MAGE_NAMES.length, 'none twice');
    assert.equal(EVIL_MAGE_LORD_NAMES.length, 4);
    for (let i = 0; i < 200; i++)
      assert.ok(`${named(EVIL_MAGE_NAMES, 'the evil mage')} the evil mage`.length <= 30);
    assert.equal(
      named(['A very long name indeed, far too long'], 'the title'),
      'A very long name indeed, far too long',
    );
  });

  test('an elf is offered the elves’ hairstyles and no beard, by the stylist and by the restyling deed', async () => {
    const s = await world('ml');
    spawn(s, 'customhairstylist', 30, 30);
    const elf = s.person(1, 'Elf', 31, 30);
    elf.record.race = elf.race = 'elf';
    being(s, elf).dress(0x2fc1, 11, { hue: 0x35 });
    being(s, elf).bankBox.add(0x0eed, 600_000);
    s.say(elf, 'vendor buy');
    // New Hair is the first service, and the long feather the first picture.
    press(elf, 1);
    press(elf, 1, [1]);
    assert.equal(worn(being(s, elf), 11)?.graphic, 0x2fc0);
    assert.equal(worn(being(s, elf), 11)?.hue, 0x35, 'its colour kept');
    assert.equal(being(s, elf).bankBox.gold, 550_000);
    // The second service an elf is offered is the dye of all its hair, not a new beard.
    s.say(elf, 'vendor buy');
    press(elf, 2);
    assert.equal(worn(being(s, elf), 16), undefined, 'no beard');
    assert.equal(elf.gumps.size, 1, 'the colours');
    press(elf, 0);
    // The deed: the eighth of its styles is the elves' mid-long, for a man (the first button is CANCEL).
    const deed = being(s, elf).give('hair restyling deed', 1)!;
    s.scripts.use(elf, s.world.items.get(deed.serial)!);
    press(elf, 9);
    assert.equal(worn(being(s, elf), 11)?.graphic, 0x2fbf);
    // A human at the same stylist still has the humans' styles.
    const human = s.person(2, 'Human', 30, 31);
    being(s, human).dress(0x203b, 11, { hue: 1102 });
    being(s, human).bankBox.add(0x0eed, 60_000);
    s.say(human, 'vendor buy');
    press(human, 1);
    press(human, 1, [4]);
    assert.equal(worn(being(s, human), 11)?.graphic, 0x203c);
    assert.deepEqual(s.scripts.errors, []);
  });

  test('special hair dye dyes the hair alone a bright colour, is blessed, and the hair stylist sells it', async () => {
    const s = await world();
    const stylist = spawn(s, 'hairstylist', 30, 30);
    const sells = stylist.shop?.sells.map((ware) => [ware.item, ware.price, ware.buys]);
    assert.deepEqual(sells?.slice(0, 2), [
      ['special beard dye', 500000, 250000],
      ['special hair dye', 500000, 250000],
    ]);
    const man = s.person(1, 'Man', 31, 30);
    being(s, man).dress(0x203b, 11, { hue: 1102 });
    being(s, man).dress(0x2040, 16, { hue: 1102 });
    const dye = being(s, man).give('special hair dye', 1)!;
    assert.equal(dye.data['blessed'], true);
    s.scripts.use(man, s.world.items.get(dye.serial)!);
    // One window: the first of the bright ranges' page, its third shade.
    press(man, 1, [3]);
    assert.equal(worn(being(s, man), 11)?.hue, 14);
    assert.equal(worn(being(s, man), 16)?.hue, 1102, 'the beard as it was');
    assert.equal(dye.exists, false, 'used up');
  });

  test('a town healer makes a hurt young player whole as they come near, once in five minutes', async () => {
    const s = await world();
    const healer = spawn(s, 'healer', 30, 30);
    const child = s.person(1, 'Child', 40, 30);
    const old = s.person(2, 'Old', 40, 31);
    being(s, child).save('young', true);
    child.hits = old.hits = 10;
    s.scripts.engine.creatureThinks(healer);
    s.world.relocate(child, { map: 0, x: 31, y: 30, z: 0 });
    s.world.relocate(old, { map: 0, x: 30, y: 31, z: 0 });
    s.scripts.engine.creatureThinks(healer);
    assert.equal(child.hits, being(s, child).hitsMax, 'made whole');
    assert.equal(old.hits, 10, 'one who is not young is not');
    assert.ok(s.clilocs(child).includes(501229));
    // Gone and come again at once, hurt: no more for now.
    s.world.relocate(child, { map: 0, x: 40, y: 30, z: 0 });
    s.scripts.engine.creatureThinks(healer);
    child.hits = 10;
    s.world.relocate(child, { map: 0, x: 31, y: 30, z: 0 });
    s.scripts.engine.creatureThinks(healer);
    assert.equal(child.hits, 10);
    assert.ok(s.clilocs(child).includes(501228));
    // Nothing else mends them meanwhile: the young are healed by healers this one way only.
    s.clock.advance(10_000);
    assert.equal(child.hits, 10, 'not healed a second time within the five minutes');
    assert.deepEqual(s.scripts.errors, []);
  });
});
