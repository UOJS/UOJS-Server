import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Creature, Thing } from '../src/scripting/index.ts';
import { ERAS, type EraKey } from '../src/world/eras.ts';
import { drop, equip, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The two showcase examples, the Cinder Warden (examples/creatures/cinder-warden.ts)
 * and the Emberheart Staff (examples/items/emberheart-staff.ts), each read in
 * every era and put through what it shows: the warden's phases, hounds,
 * speech, loot and death; the staff's magic by era, its window, embers,
 * cooling, binding and feeding.
 */

const EXAMPLES = join(import.meta.dirname, '..', 'scripts', 'examples');
const CORPSE = 0x2006;
const TWO_HANDED = 2;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(EXAMPLES);
  assert.deepEqual(s.scripts.errors, [], `the scripts load in ${era}`);
  const being = (mobile: Mobile): Creature => s.scripts.being(mobile);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const item = (serial: number): ItemRecord => {
    const found = s.world.items.get(serial);
    assert.ok(found, `item ${serial}`);
    return found;
  };
  /** Spawns a creature of a kind beside someone, so many tiles east. */
  const spawn = (kind: string, near: Mobile, east = 1): Mobile => {
    const made = s.npcs.spawn(kind, { map: 0, x: near.x + east, y: near.y, z: 0 }, 0);
    assert.ok(made, `a ${kind}`);
    return made;
  };
  const events = (type: string) => s.events.filter((event) => event.type === type);
  /** What has been said aloud in someone's hearing (unicode speech, 0xAE). */
  const heard = (mobile: Mobile): string[] =>
    s.packets(mobile, 0xae).map((p) =>
      Buffer.from(p.subarray(48, p.length - 2))
        .swap16()
        .toString('utf16le'),
    );
  /** Time passing, with someone kept alive through it: what is measured is the warden, not who it fights. */
  const endure = (who: Mobile, ms: number): void => {
    for (let passed = 0; passed < ms; passed += 50) {
      who.hits = who.hitsMax;
      s.clock.advance(50);
    }
    who.hits = who.hitsMax;
  };
  /** Puts something into someone's hands, as the client does. */
  const wield = (who: Mobile, record: ItemRecord): void => {
    lift(s.world, who, record.serial, 1);
    equip(s.world, who, record.serial, TWO_HANDED, who.serial);
  };
  /** The window someone has open last, as the client reads it. */
  const lastWindow = (who: Mobile) => {
    const sent = [...s.packets(who, 0xb0), ...s.packets(who, 0xdd)].at(-1);
    assert.ok(sent, 'a window');
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    return { ...readGump(sent), serial, open };
  };
  return { s, being, thing, item, spawn, events, heard, endure, wield, lastWindow };
}

describe('the Cinder Warden', () => {
  test('both examples load in every era, and the hounds are of their era', async () => {
    for (const { key } of ERAS) {
      const { s, being, spawn } = await world(key);
      assert.ok(s.world.content.creatures['cinderwarden'], `the warden in ${key}`);
      const p = s.person(1, 'Pat', 30, 30);
      const aos = s.scripts.engine.era.atLeast('aos');
      // Two scripts of one name, each for its eras: from Age of Shadows on a tamer may take one; before it, it bursts.
      const hound = being(spawn('cinderhound', p, 2));
      assert.deepEqual(
        [hound.natural?.taming, hound.natural?.abilities],
        aos ? [85.1, []] : [undefined, ['death burst']],
        `a hound in ${key}`,
      );
      const staff = being(p).give('emberheart staff');
      assert.ok(staff, `a staff in ${key}`);
      assert.equal(staff.data['embers'], 5);
      assert.ok(aos ? staff.data['properties'] : staff.data['oldMagic'], `magic in ${key}`);
    }
  });

  test('what it is: its numbers, abilities, resistances and weapon moves, and the herald says it has risen', async () => {
    const { s, being, spawn, events } = await world('se');
    const p = s.person(1, 'Pat', 30, 30);
    const warden = being(spawn('cinderwarden', p));
    assert.deepEqual(
      [warden.name, warden.body, warden.hue, warden.natural?.fame, warden.natural?.karma],
      ['the Cinder Warden', 9, 0x489, 18000, -18000],
    );
    assert.deepEqual(warden.natural?.abilities, [
      'casts spells',
      'fire breath',
      'summons cinder hound',
      'enrages',
      'regenerates',
      'death burst',
      'angry fire',
      'heat aura',
      'cinder nova',
    ]);
    assert.ok(warden.resists.fire >= 80 && warden.resists.fire <= 90, 'its fire resistance');
    assert.deepEqual(warden.natural?.damageTypes, { physical: 50, fire: 50 });
    assert.deepEqual(
      [warden.skill('Magery'), warden.natural?.bleedImmune, warden.natural?.dispels],
      [100, true, true],
    );
    assert.deepEqual(warden.data['weaponMoves'], ['MortalStrike', 'CrushingBlow']);
    assert.deepEqual(
      events('cinder-warden.risen').map((event) => event.data['warden']),
      [warden.serial],
    );
  });

  test('it greets, answers and can be looked at; what it says on seeing someone is a setting', async () => {
    const { s, being, spawn, heard } = await world('lbr');
    s.scripts.setSetting('creature:cinderwarden', 'greeting', 'Welcome to the fire, {name}.');
    const p = s.person(1, 'Pat', 30, 30);
    const warden = spawn('cinderwarden', p, 3);
    // Its first thought comes a moment after it is made, at most a second and a half.
    withLuck(0.99, () => s.clock.advance(1600));
    assert.ok(heard(p).includes('Welcome to the fire, Pat.'), 'its greeting');
    s.say(p, 'Who are you?');
    assert.ok(heard(p).at(-1)?.startsWith('I was the hearth of a city.'), 'its answer');
    s.say(p, 'Mercy!');
    assert.ok(['Fire knows no mercy.', 'Then walk away while you can.'].includes(heard(p).at(-1)!));
    // Told by the server that it runs from a fight (or by another script, with `order`), it says so.
    being(warden).order('fleeing', being(p));
    assert.equal(heard(p).at(-1), 'The embers will remember you, Pat.');
    s.scripts.usedCreature(p, warden);
    assert.equal(s.told(p).at(-1), 'It burns steadily, at its ease.');
    assert.equal(being(warden).data['phase'], 1);
  });

  test('its three phases: from the air with hounds, then down and burning hotter, calling more as its temper says', async () => {
    const { s, being, spawn, events, heard, endure } = await world('aos');
    s.scripts.setSetting('creature:cinderwarden', 'broodSize', 3);
    const p = s.person(1, 'Pat', 30, 30);
    const w = spawn('cinderwarden', p, 2);
    const warden = being(w);
    const hounds = () =>
      s.world.mobilesInRange(0, 30, 30, 20).filter((m) => m.npc && being(m).kind === 'cinderhound');
    withLuck(0.99, () => {
      // Down to three fifths: the second phase. It shoots from afar, and the summons calls two hounds.
      warden.damage(Math.ceil(warden.hitsMax * 0.4), being(p));
      assert.equal(warden.data['phase'], 2);
      assert.deepEqual(warden.weapon.ranged, { range: 7, effect: 0x36d4, ammo: 0 });
      assert.ok(heard(p).includes('You only fan the flames!'));
      assert.ok(heard(p).includes('Rise, my embers!'));
      assert.equal(hounds().length, 2);
      // Below a third: the last. Hand to hand again, all fire, a quarter quicker.
      warden.damage(warden.hits - Math.floor(warden.hitsMax * 0.3), being(p));
      assert.equal(warden.data['phase'], 3);
      assert.equal(warden.weapon.ranged, undefined);
      assert.deepEqual(warden.boost, { speed: 1.25 });
      assert.ok(heard(p).includes('Burn with me!'));
    });
    assert.deepEqual(
      events('cinder-warden.phase').map((event) => event.data['phase']),
      [2, 3],
    );
    // Fighting, it calls a hound every twelve seconds (wrathful) up to the three the setting allows.
    warden.attack(being(p));
    withLuck(0.99, () => endure(p, 30_000));
    assert.equal(hounds().length, 3, 'no more than the setting allows');
  });

  test('its own ability: in the last phase it draws the fire in, holds its blows, and bursts', async () => {
    const { s, being, spawn, endure } = await world('lbr');
    const p = s.person(1, 'Pat', 30, 30);
    const w = spawn('cinderwarden', p, 1);
    const warden = being(w);
    withLuck(0.99, () => {
      // It sees whoever is beside it and goes for them; then it is beaten down to its last phase.
      endure(p, 1600);
      warden.damage(warden.hits - Math.floor(warden.hitsMax * 0.3), being(p));
      // The next thought of the fight draws the fire in.
      for (let i = 0; i < 20 && warden.data['inhaling'] !== true; i++) endure(p, 50);
    });
    assert.equal(warden.data['inhaling'], true);
    assert.equal(s.scripts.engine.creatureSwings(warden, being(p)), false, 'it holds its blow');
    const before = p.hitsMax;
    p.hits = p.hitsMax;
    withLuck(0.99, () => s.clock.advance(2100));
    assert.equal(warden.data['inhaling'], false);
    assert.ok(p.hits < before, 'the burst burns whoever is near');
  });

  test('a blow that lands may set its target alight, burning three times a second apart', async () => {
    const { s, being, spawn } = await world('lbr');
    // Nobody about to wake it: what is seen is the blow and the burning, and nothing it thinks of doing.
    const warden = being(s.npcs.spawn('cinderwarden', { map: 0, x: 60, y: 60, z: 0 }, 0)!);
    const hound = spawn('cinderhound', s.world.mobiles.get(warden.serial)!, 2);
    const full = hound.hits;
    assert.equal(
      withLuck(0, () => s.scripts.engine.blowLanded(warden, being(hound), undefined, 20)),
      20,
    );
    withLuck(0.99, () => s.clock.advance(3100));
    assert.equal(full - hound.hits, 12, 'three burns of four');
  });

  test('dying: its loot, the staff as a setting allows it, its untamed hounds gone with it, and the herald', async () => {
    const { s, being, thing, spawn, events } = await world('aos');
    s.scripts.setSetting('creature:cinderwarden', 'staffChance', 100);
    const p = s.person(1, 'Pat', 30, 30);
    const w = spawn('cinderwarden', p, 2);
    const warden = being(w);
    withLuck(0.99, () => warden.damage(Math.ceil(warden.hitsMax * 0.4), being(p)));
    const hounds = s.world
      .mobilesInRange(0, 30, 30, 20)
      .filter((m) => m.npc && being(m).kind === 'cinderhound');
    assert.equal(hounds.length, 2);
    // One tamed: it stays when the warden goes.
    s.pets().adopt(being(hounds[0]!), being(p));
    withLuck(0.99, () => warden.slay(being(p)));
    const corpse = [...s.world.items.all()].find(
      (one) => one.itemId === CORPSE && one.place.kind === 'world',
    );
    assert.ok(corpse, 'its body');
    const held = thing(corpse).contents();
    const staff = held.find((one) => one.kind === 'emberheart staff');
    assert.ok(staff, 'the staff');
    assert.equal(staff.data['wonBy'], 'Pat');
    assert.ok(staff.ownTooltip.some((line) => line.args === 'Taken from the Cinder Warden by Pat'));
    const shards = held.find((one) => one.kind === 'ember shard');
    assert.ok(shards && shards.amount >= 3 && shards.amount <= 6, 'three to six ember shards');
    assert.ok(
      held.some(
        (one) => one.name.includes('sulfurous ash') || (one.graphic === 0x0f8c && one.hue === 0),
      ),
    );
    assert.ok(!held.some((one) => one.kind === 'greater heal potion'), 'not the pre-AOS line');
    // Its hounds gutter out with it, all but the tamed one.
    assert.deepEqual(
      [
        s.world.mobiles.get(hounds[0]!.serial) !== undefined,
        s.world.mobiles.get(hounds[1]!.serial),
      ],
      [true, undefined],
    );
    assert.deepEqual(
      events('cinder-warden.slain').map((event) => (event.data['killer'] as { name: string }).name),
      ['Pat'],
    );
    assert.ok(s.told(p).includes('The Cinder Warden has been put out by Pat!'));
  });
});

describe('the Emberheart Staff', () => {
  test('from Age of Shadows on: its properties work as it is worn, its tooltip says its embers, and it binds', async () => {
    const { s, being, thing, wield, events } = await world('aos');
    const p = s.person(1, 'Pat', 30, 30);
    const staff = being(p).give('emberheart staff')!;
    assert.deepEqual(
      [
        staff.data['properties'],
        staff.data['skillBonuses'],
        staff.data['damageKinds'],
        staff.weight,
      ],
      [
        {
          spellChanneling: 1,
          castSpeed: 1,
          spellDamage: 10,
          hitFireball: 25,
          intBonus: 5,
          nightSight: 1,
          luck: 100,
        },
        { Magery: 5, 'Evaluating Intelligence': 5 },
        { fire: 50 },
        6,
      ],
    );
    const magery = being(p).skill('Magery');
    wield(p, s.world.items.get(staff.serial)!);
    assert.equal(being(p).inHands[0]?.serial, staff.serial);
    assert.equal(being(p).skill('Magery'), magery + 5, 'its skill bonus');
    assert.equal(being(p).int, 105, 'its intelligence bonus');
    assert.deepEqual(thing(s.world.items.get(staff.serial)!).ownTooltip, [
      { cliloc: 1060584, args: '5' },
      { cliloc: 1042971, args: 'Bound to Pat' },
    ]);
    assert.deepEqual(staff.data['bound'], { serial: 1, name: 'Pat' });
    assert.equal(events('cinder-warden.bound').length, 1);
    // Bound, it does not rot away if left on the ground.
    assert.equal(s.scripts.engine.mayDecay(staff), false);
    // Taken off, what it gave goes with it.
    being(p).stow(staff);
    assert.equal(being(p).skill('Magery'), magery);
    // Bound: another cannot take it in hand.
    const other = s.person(2, 'Lee', 31, 30);
    staff.putIn(being(other).pack!);
    wield(other, s.world.items.get(staff.serial)!);
    assert.equal(being(other).inHands.length, 0, 'put away again');
    assert.ok(s.told(other).at(-1)?.startsWith('The staff knows Pat, and sears your hands.'));
  });

  test('before Age of Shadows: pre-AOS magic, and the staff itself lends Magery and fire', async () => {
    const { s, being, wield } = await world('lbr');
    const p = s.person(1, 'Pat', 30, 30);
    const staff = being(p).give('emberheart staff')!;
    assert.deepEqual(
      [staff.data['oldMagic'], staff.data['properties']],
      [{ damage: 3, accuracy: 2 }, undefined],
    );
    // There are no tooltips before it: its name, when looked at, says how many embers it has.
    assert.equal(
      s.scripts.looks(s.world.items.get(staff.serial)!),
      'the Emberheart Staff (5 embers)',
    );
    const magery = being(p).skill('Magery');
    wield(p, s.world.items.get(staff.serial)!);
    assert.equal(being(p).skill('Magery'), magery + 5);
    assert.equal(being(p).nightSightWorn, true);
    const rabbit = being(s.npcs.spawn('rabbit', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    assert.equal(
      withLuck(0.99, () => s.scripts.engine.blowLanded(being(p), rabbit, staff, 10)) >= 14,
      true,
      'four points of fire on the blow',
    );
    being(p).stow(staff);
    assert.deepEqual([being(p).skill('Magery'), being(p).nightSightWorn], [magery, false]);
  });

  test('its window: a cinder hurled at whoever is picked, its embers spent, its cooling, warmth, and shards to feed it', async () => {
    const { s, being, item, wield, lastWindow, events } = await world('lbr');
    const p = s.person(1, 'Pat', 30, 30);
    const staff = being(p).give('emberheart staff')!;
    const record = item(staff.serial);
    // Not in hand, it will not open.
    s.scripts.use(p, record);
    assert.equal(s.told(p).at(-1), 'You must hold the staff to use it.');
    wield(p, record);
    s.scripts.use(p, record);
    let shown = lastWindow(p);
    assert.ok(shown.lines.includes('Embers: 5 of 5'));
    assert.ok(shown.lines.includes('Ready to burn'));
    assert.ok(shown.lines.includes('Bound to Pat'));
    const press = (button: number): void => {
      const now = lastWindow(p);
      s.answer(p, now.serial!, now.open!.typeId, button);
    };
    const lee = s.person(2, 'Lee', 33, 30);
    const full = lee.hits;
    // Hurl a cinder: a cursor, and the window again after with what came of it.
    press(1);
    s.pick(p, lee);
    assert.equal(full - lee.hits, 18, 'the harm a setting gives');
    assert.equal(staff.data['embers'], 4);
    shown = lastWindow(p);
    assert.ok(shown.lines.includes('Embers: 4 of 5'));
    assert.ok(shown.lines.includes('Cooling: 10 seconds'));
    assert.ok(shown.lines.includes('The cinder strikes Lee.'));
    assert.deepEqual(
      events('cinder-warden.cinder').map((e) => e.data['harm']),
      [18],
    );
    // Again at once: it is cooling, and nothing is spent.
    press(1);
    s.pick(p, lee);
    assert.equal(staff.data['embers'], 4);
    assert.ok(s.told(p).at(-1)?.startsWith('The staff is still cooling'));
    // The game's clock, not the wall's: ten seconds on it is ready again, and warms its wielder.
    s.clock.advance(10_000);
    p.hits = 10;
    press(2);
    assert.deepEqual([staff.data['embers'], p.hits], [3, 20]);
    assert.ok(lastWindow(p).lines.includes('Warmth spreads through you.'));
    // Put away.
    press(3);
    assert.equal(p.gumps.size, 0);
    // Spent to nothing, it is cold.
    staff.set('embers', 0);
    s.clock.advance(10_000);
    s.scripts.use(p, record);
    press(2);
    assert.equal(s.told(p).at(-1), 'The staff is cold. Feed it an ember shard.');
    press(3);
    // An ember shard dropped on it feeds it one; the rest of the pile goes back.
    being(p).stow(staff);
    const shards = item(being(p).give('ember shard', 3)!.serial);
    lift(s.world, p, shards.serial, shards.amount);
    drop(s.world, p, shards.serial, 0, 0, 0, record.serial);
    assert.equal(staff.data['embers'], 1);
    assert.equal(s.world.items.get(shards.serial)?.amount, 2);
    // Full, it will have no more.
    staff.set('embers', 5);
    lift(s.world, p, shards.serial, shards.amount);
    drop(s.world, p, shards.serial, 0, 0, 0, record.serial);
    assert.deepEqual([staff.data['embers'], s.told(p).at(-1)], [5, 'The staff is full.']);
  });
});

describe("the Emberheart Staff's previews", () => {
  test('its window is previewed, and the flow from a staff ready to burn leads to what warming and hurling show', async () => {
    await world('aos');
    // The scripts' previews, reached as the server reaches them (scripts/game/_ui/previews.ts).
    const bridge = (
      globalThis as {
        [key: symbol]:
          | {
              render(
                window: string,
                preview: string,
              ): {
                stands: Record<string, string>;
                leads: Record<string, { preview: string; missing?: true }>;
              };
              check?(drawn: unknown): { findings: { rule: string; severity: string }[] };
            }
          | undefined;
      }
    )[Symbol.for('uojs.windows')];
    assert.ok(bridge, 'the previews are known');
    const ready = bridge.render('emberheart staff', 'ready');
    const leadOf = (stands: string) =>
      ready.leads[Object.entries(ready.stands).find(([, words]) => words === stands)?.[0] ?? '']
        ?.preview;
    assert.equal(leadOf('"warm"'), 'warmed');
    assert.equal(leadOf('"hurl"'), 'a cinder hurled');
    assert.equal(leadOf('"close"'), undefined, 'putting it away leads nowhere');
    assert.ok(bridge.check, 'the checker is known');
    for (const preview of ['ready', 'warmed', 'a cinder hurled', 'cold, not yet bound']) {
      const found: { rule: string; severity: string }[] =
        bridge.check?.(bridge.render('emberheart staff', preview)).findings ?? [];
      assert.deepEqual(
        found.filter((f) => f.severity === 'error'),
        [],
        `${preview}: nothing the client draws wrongly`,
      );
    }
  });
});
