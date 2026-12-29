import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing, TooltipLine } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { PROPERTY } from '../scripts/game/items/_properties.ts';
import { fortify } from '../scripts/game/items/powder-of-fortifying.ts';
import type { Alacrity } from '../scripts/game/skills/alacrity.ts';
import type { TreasureArtifacts } from '../scripts/game/features/treasure-maps/artifacts.ts';
import { mlWorld } from './support/ml-quests.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The treasure chests' things of Publish 67 (August 2010) and Brittle, from
 * Stygian Abyss on: the powder of fortifying they cannot take, the skeleton
 * key, the mana phasing orb, the surge shield, the runed sash of warding, the
 * forged pardon, the scroll of alacrity, the tasty treat and the creeping vine.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const KATANA = 0x13ff;
const RING = 0x108a;
const BOX = 0x0e7d;
const CREATE_FOOD = 2;

async function world(era: EraKey = 'sa') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const tooltip = (thing: Thing): TooltipLine[] =>
    service<{ item(thing: Thing): TooltipLine[] }>('tooltips').item(thing);
  const use = (mobile: Mobile, thing: Thing): void => {
    s.scripts.use(mobile, s.world.items.get(thing.serial)!);
  };
  const told = (mobile: Mobile, cliloc: number): boolean => s.clilocs(mobile).includes(cliloc);
  return { s, being, service, tooltip, use, told };
}

describe('Brittle', () => {
  test('a property of Stygian Abyss, said in a tooltip only from it', async () => {
    const info = PROPERTY.get('brittle');
    assert.equal(info?.since, 'sa');
    assert.equal(info?.cliloc, 1116209);
    assert.equal(info?.flag, true);
    const sa = await world('sa');
    const p = sa.being(sa.s.person(1, 'P', 30, 30));
    const blade = p.give(KATANA)!;
    blade.set('properties', { brittle: 1 });
    assert.ok(sa.tooltip(blade).some((line) => line.cliloc === 1116209));
    const aos = await world('aos');
    const q = aos.being(aos.s.person(1, 'Q', 30, 30));
    const other = q.give(KATANA)!;
    other.set('properties', { brittle: 1 });
    assert.ok(!aos.tooltip(other).some((line) => line.cliloc === 1116209));
  });
});

describe('the powder of fortifying', () => {
  test('ten uses, each adding up to ten to the most condition of arms in the pack', async () => {
    const { s, being } = await world('aos');
    const p = being(s.person(1, 'P', 30, 30));
    const powder = p.give('powder of fortifying')!;
    assert.equal(powder.data['uses'], 10);
    assert.equal(powder.data['cliloc'], 1049082);
    const blade = p.give(KATANA)!;
    blade.set('hits', 40);
    blade.set('maxHits', 50);
    assert.equal(fortify(powder, p, blade), 1049084);
    assert.deepEqual([blade.data['hits'], blade.data['maxHits']], [50, 60]);
    assert.equal(powder.data['uses'], 9);
    // Never past 255; at the most it can be, no further.
    blade.set('maxHits', 250);
    assert.equal(fortify(powder, p, blade), 1049084);
    assert.equal(blade.data['maxHits'], 255);
    assert.equal(fortify(powder, p, blade), 1049085);
    // Not jewellery, and not before Stygian Abyss is Brittle anything.
    assert.equal(fortify(powder, p, p.give(RING)!), 1049083);
    const brittle = p.give(KATANA)!;
    brittle.set('properties', { brittle: 1 });
    assert.equal(fortify(powder, p, brittle), 1049084);
    // The last use takes the powder.
    powder.set('uses', 1);
    const last = p.give(KATANA)!;
    assert.equal(fortify(powder, p, last), 1049086);
    assert.ok(!powder.exists);
    assert.ok(typeof last.data['maxHits'] === 'number', 'a new thing is given its condition');
  });

  test('from Stygian Abyss, a Brittle thing cannot take it', async () => {
    const { s, being } = await world('sa');
    const p = being(s.person(1, 'P', 30, 30));
    const powder = p.give('powder of fortifying')!;
    const blade = p.give(KATANA)!;
    blade.set('properties', { brittle: 1 });
    assert.equal(fortify(powder, p, blade), 1149799);
    assert.equal(powder.data['uses'], 10);
  });
});

describe('the skeleton key', () => {
  test('ten more Lockpicking for each try, a use spent on each that opens the lock, never broken', async () => {
    const { s, being, service, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30, { [skill('Lockpicking')]: 60 });
    const p = being(m);
    const locks = service<{
      lock(chest: Thing, strength: number): void;
      isLocked(chest: Thing): boolean;
      pick(chest: Thing, by: Being, tool: Thing): boolean;
    }>('locks');
    const box = p.give(BOX)!;
    locks.lock(box, 55);
    const pick = p.give('lockpick')!;
    // 60 is short of the 65 the lock asks to try at all; the key's ten make 70.
    assert.equal(locks.pick(box, p, pick), false);
    assert.ok(told(m, 502072));
    const key = p.give('skeleton key')!;
    assert.deepEqual(
      [key.data['uses'], key.data['pickBonus'], key.data['cliloc']],
      [10, 10, 1095522],
    );
    withLuck(0.99, () => locks.pick(box, p, key));
    assert.equal(key.data['uses'], 10, 'a failed try spends no use');
    assert.ok(key.exists, 'and never breaks it');
    withLuck(0, () => assert.equal(locks.pick(box, p, key), true));
    assert.equal(key.data['uses'], 9, 'one that opens the lock spends one');
    // The last use takes it.
    locks.lock(box, 55);
    key.set('uses', 1);
    withLuck(0, () => locks.pick(box, p, key));
    assert.ok(!key.exists);
  });

  test('of Stygian Abyss', async () => {
    const { s, being } = await world('ml');
    const p = being(s.person(1, 'P', 30, 30));
    assert.equal(p.give('skeleton key'), undefined);
  });
});

describe('the mana phasing orb', () => {
  test('a Brittle talisman of fifty charges: its next two uses of mana are free, then over', async () => {
    const { s, being, service, tooltip, use, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30, { [skill('Magery')]: 100 });
    const p = being(m);
    const orb = p.give('mana phasing orb')!;
    assert.equal(orb.data['cliloc'], 1116230);
    const properties = orb.data['properties'] as Record<string, number>;
    assert.equal(properties['brittle'], 1);
    assert.equal(properties['lowerManaCost'], 6);
    // Not worn, it does nothing.
    use(m, orb);
    assert.ok(told(m, 502641));
    assert.ok(p.putOn(orb, 9));
    use(m, orb);
    assert.ok(told(m, 1116164));
    const phases = service<TreasureArtifacts>('treasure-artifacts');
    assert.ok(phases.phased(p));
    assert.ok(tooltip(orb).some((line) => line.cliloc === 1060741 && line.args === '49'));
    const cast = (): void => {
      s.clock.advance(3000);
      withLuck(0, () => {
        s.magic.cast(m, CREATE_FOOD);
        s.clock.advance(3000);
      });
    };
    m.mana = 50;
    cast();
    assert.equal(m.mana, 50, 'the first spell is free');
    cast();
    assert.equal(m.mana, 50, 'and the second');
    assert.ok(!phases.phased(p));
    assert.ok(told(m, 1116165));
    cast();
    assert.ok(m.mana < 50, 'the third is paid for');
    // Thirty seconds to recharge.
    use(m, orb);
    assert.ok(told(m, 1074882));
  });

  test('doing harm ends it, as does taking it off', async () => {
    const { s, being, service, use } = await world('sa');
    const m = s.person(1, 'P', 30, 30);
    const p = being(m);
    const foe = being(s.person(2, 'Q', 31, 30));
    const orb = p.give('mana phasing orb')!;
    p.putOn(orb, 9);
    use(m, orb);
    const phases = service<TreasureArtifacts>('treasure-artifacts');
    assert.ok(phases.phased(p));
    service<{ harm(t: Being, n: number, k: object, f?: Being): void }>('combat').harm(
      foe,
      5,
      { physical: 100 },
      p,
    );
    assert.ok(!phases.phased(p));
    s.clock.advance(31_000);
    phases.beginPhase(p);
    assert.ok(phases.phased(p));
    orb.putIn(p.pack!);
    assert.ok(!phases.phased(p));
  });
});

describe('the surge shield and the runed sash of warding', () => {
  test('the shield: held and used, ten more of its regeneration for twenty seconds, a charge each time', async () => {
    const { s, being, use, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30);
    const p = being(m);
    const shield = p.give('surge shield')!;
    assert.equal(shield.data['cliloc'], 1116232);
    assert.equal(shield.data['charges'], 50);
    assert.equal((shield.data['properties'] as Record<string, number>)['brittle'], 1);
    assert.equal(shield.data['imbuable'], true);
    shield.set('surge', 'mana');
    use(m, shield);
    assert.ok(told(m, 1116250), 'it must be held');
    p.putOn(shield, 2);
    use(m, shield);
    assert.deepEqual(p.data['laid surge'], { regenMana: 10 });
    assert.equal(shield.data['charges'], 49);
    use(m, shield);
    assert.ok(told(m, 1116174), 'not again while it lasts');
    s.clock.advance(20_500);
    assert.equal(p.data['laid surge'], undefined);
  });

  test('the sash: worn and used, a tenth off blows or spells for ten seconds', async () => {
    const { s, being, service, use, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30);
    const p = being(m);
    const foe = being(s.person(2, 'Q', 31, 30));
    const sash = p.give('runed sash of warding')!;
    assert.equal(sash.data['cliloc'], 1116231);
    assert.equal(sash.data['maxHits'], 255);
    sash.set('ward', 'weapon');
    use(m, sash);
    assert.ok(told(m, 1112886), 'it must be worn');
    p.putOn(sash, 17);
    use(m, sash);
    assert.ok(told(m, 1116243));
    assert.equal(sash.data['charges'], 49);
    const engine = s.scripts.engine;
    assert.equal(engine.adjusted('damage', foe, p, 100), 90);
    assert.equal(engine.adjusted('spellDamage', foe, p, 100), 100, 'a ward against blows only');
    use(m, sash);
    assert.ok(told(m, 502173));
    s.clock.advance(10_500);
    assert.ok(told(m, 1116244));
    assert.equal(engine.adjusted('damage', foe, p, 100), 100);
    // Out of charges, nothing.
    sash.set('charges', 0);
    use(m, sash);
    assert.ok(told(m, 501259));
    assert.equal(service<TreasureArtifacts>('treasure-artifacts').on(p).ward, undefined);
  });
});

describe('the forged pardon', () => {
  test('a murder off the count, once a day, never in a fight', async () => {
    const { s, being, use, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30);
    const p = being(m);
    const first = p.give('forged pardon')!;
    use(m, first);
    assert.ok(s.told(m).includes('You have no use for this item.'));
    p.setMurders(2, 6);
    use(m, first);
    assert.ok(told(m, 1116208));
    assert.deepEqual(p.murders, { short: 2, long: 5 });
    assert.ok(!first.exists);
    assert.ok(s.events.some((e) => e.type === 'treasure-artifacts.pardon'));
    const second = p.give('forged pardon')!;
    use(m, second);
    assert.ok(told(m, 1116587));
    assert.ok(second.exists);
    p.save('pardonedUntil', undefined);
    const foe = being(s.person(2, 'Q', 31, 30));
    p.quarrels.aggressed.set(foe.serial, { at: s.scripts.engine.now() } as never);
    use(m, second);
    assert.ok(told(m, 1116588));
    assert.deepEqual(p.murders, { short: 2, long: 5 });
  });
});

describe('murder counts changed by anything', () => {
  test('those near see the name turn red at five, and blue again as a pardon takes the fifth', async () => {
    const { s, being, use } = await world('sa');
    const m = s.person(1, 'P', 30, 30);
    const p = being(m);
    const onlooker = s.person(2, 'Q', 31, 30);
    /** How the onlooker's client was last shown them (0x77: the last byte is the notoriety). */
    const shown = (): number | undefined =>
      s
        .packets(onlooker, 0x77)
        .filter((one) => one.readUInt32BE(1) === m.serial)
        .at(-1)
        ?.at(-1);
    p.setMurders(0, 5);
    assert.equal(shown(), 6, 'red');
    use(m, p.give('forged pardon')!);
    assert.deepEqual(p.murders, { short: 0, long: 4 });
    assert.equal(shown(), 1, 'blue again');
  });
});

describe('the scroll of alacrity', () => {
  test('fifteen minutes of two to five tenths a gain in its skill', async () => {
    const { s, being, service, use, told, tooltip } = await world('sa');
    const m = s.person(1, 'P', 30, 30, { [skill('Tactics')]: 50 });
    const p = being(m);
    const alacrity = service<Alacrity>('alacrity');
    const scroll = alacrity.make(p.pack!, 'Tactics')!;
    assert.equal(scroll.data['cliloc'], 1078604);
    assert.ok(tooltip(scroll).some((l) => l.cliloc === 1071345 && l.args === 'Tactics 15 Minutes'));
    use(m, scroll);
    assert.ok(told(m, 1077956));
    assert.equal(alacrity.active(p)?.skill, 'Tactics');
    assert.ok(!scroll.exists);
    const engine = s.scripts.engine;
    for (let i = 0; i < 20; i++) {
      const tenths = engine.adjusted('skillGainAmount', p, 'Tactics', 1);
      assert.ok(tenths >= 2 && tenths <= 5);
    }
    assert.equal(engine.adjusted('skillGainAmount', p, 'Anatomy', 1), 1);
    // One at a time.
    const another = alacrity.make(p.pack!, 'Anatomy')!;
    use(m, another);
    assert.ok(told(m, 1077951));
    assert.ok(another.exists);
    // Nor a scroll of transcendence while it runs: the two never stacked (Publish 58's fix).
    const sot = p.pack!.add('scroll of transcendence', 1, { apart: true })!;
    sot.set('skill', 'Tactics');
    sot.set('value', 0.5);
    const before = p.baseSkill('Tactics');
    use(m, sot);
    assert.equal(p.baseSkill('Tactics'), before);
    assert.ok(sot.exists);
    // Its time up, it ends.
    p.save('alacrity', { skill: 'Tactics', until: Date.now() - 1 });
    s.clock.advance(6000);
    assert.ok(told(m, 1077957));
    assert.equal(alacrity.active(p), undefined);
  });

  test('refused at the cap or not set to rise; none before Stygian Abyss', async () => {
    const { s, being, service, use, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30, { [skill('Tactics')]: 100 });
    const p = being(m);
    const scroll = service<Alacrity>('alacrity').make(p.pack!, 'Tactics')!;
    use(m, scroll);
    assert.ok(told(m, 1094935));
    assert.ok(scroll.exists);
    const ml = await world('ml');
    const q = ml.being(ml.s.person(1, 'Q', 30, 30));
    assert.equal(q.give('scroll of alacrity'), undefined);
  });
});

describe('the tasty treat and the creeping vine', () => {
  test("a treat (the pets' treat the chests hold): a twentieth on a pet's stats for twenty minutes", async () => {
    const { s, being, service } = await world('sa');
    const m = s.person(1, 'P', 30, 30);
    const p = being(m);
    const pile = p.give('tasty treat')!;
    const pet = s.scripts.being(s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 })!);
    s.pets().adopt(pet as never, p);
    const str = pet.str;
    const treats = service<{ feed(t: Thing, by: Being, pet: Being): void }>('sa-quests');
    treats.feed(pile, p, pet);
    assert.ok(s.clilocs(m).includes(1113050));
    assert.equal(pet.str, str + Math.floor(str * 0.05));
    assert.ok(!pile.exists, 'eaten');
    treats.feed(p.give('tasty treat')!, p, pet);
    assert.ok(s.clilocs(m).includes(1113051), 'still enjoying the last');
  });

  test('the vine: a decoration of four looks', async () => {
    const { s, being } = await world('sa');
    const p = being(s.person(1, 'P', 30, 30));
    const vine = p.give('creeping vine')!;
    assert.equal(vine.data['cliloc'], 1112401);
    assert.ok(vine.graphic >= 0x4792 && vine.graphic <= 0x4795);
  });
});

describe('imbuing a Brittle thing', () => {
  test('never with Durability', async () => {
    const { s, being, service, told } = await world('sa');
    const m = s.person(1, 'P', 30, 30, { [skill('Imbuing')]: 120 });
    const p = being(m);
    const shield = p.give('surge shield')!;
    const imbuing = service<{
      imbue(by: Being, thing: Thing, key: string, value: number): boolean;
    }>('imbuing');
    // A soul forge within reach.
    s.world.items.create(0x4263, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    assert.equal(imbuing.imbue(p, shield, 'durabilityBonus', 50), false);
    assert.ok(told(m, 1149799));
  });
});

describe("the scroll of alacrity and New Haven's apprentice quests", () => {
  test('neither while the other runs', async () => {
    const w = await mlWorld('sa');
    w.s.world.content = {
      ...w.s.world.content,
      regions: [
        ...w.s.world.content.regions,
        {
          name: 'Old Haven Training',
          map: 0,
          kind: 'area',
          guarded: false,
          rects: [[300, 300, 20, 20]],
          since: 'ml',
          type: 'apprentice',
          place: 'new haven',
        },
      ],
    };
    const aelorn = w.giver('aelorn', 121, 120);
    const hero = w.s.person(1, 'Squire', 120, 120, { [skill('Chivalry')]: 5 });
    const p = w.being(hero);
    const alacrity = w.s.world.services.get('alacrity') as unknown as Alacrity;
    p.save('alacrity', { skill: 'Chivalry', until: Date.now() + 60_000 });
    w.talk(hero, aelorn);
    assert.deepEqual(w.keys(hero), [], 'not offered under a scroll');
    assert.ok(w.s.clilocs(hero).includes(1077951));
    p.save('alacrity', undefined);
    w.take(hero, aelorn);
    assert.deepEqual(w.keys(hero), ['cleansing old haven']);
    const scroll = alacrity.make(p.pack!, 'Chivalry')!;
    w.s.scripts.use(hero, w.s.world.items.get(scroll.serial)!);
    assert.ok(
      w.s.told(hero).includes('You are already under the effect of an enhanced skillgain quest.'),
    );
    assert.equal(alacrity.active(p), undefined);
  });
});
