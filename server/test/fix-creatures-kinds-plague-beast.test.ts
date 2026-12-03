import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  HEALTHY_GLAND,
  INNARD,
  INNARDS_PACK,
  MUTATION_CORE,
  bandage,
  carveWith,
  innardsOf,
  scissor,
} from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts';
import { join } from 'node:path';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import LORD_KIND from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast-lord.ts';
import {
  hunted,
  raiseRevenant,
} from '../scripts/game/creatures/monsters/undead/khaldun-revenant.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/** The plague beast lord's dissection (second pass of the 3 December audit, creatures-kinds). */

const KEYS = new Set([
  'plaguebeastlord',
  'plaguebeast',
  INNARD,
  INNARDS_PACK,
  MUTATION_CORE,
  'plague-beast-dissection',
]);
const KINDS = (await bestiary()).filter((kind) => KEYS.has(kind.key));

interface Organ {
  type: string;
  x: number;
  y: number;
  brainHue: number;
  opened: boolean;
  serial?: number;
  hue?: number;
  veins?: number;
  brains?: number;
  gland?: number;
}

let nextSerial = 0x7400;

async function world(era: EraKey = 'lbr') {
  const s = scene();
  for (const kind of KINDS) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /plague/i.test(String(one.where))),
    [],
  );
  return helpers(s);
}

function helpers(s: Scene) {
  const engine = s.scripts.engine;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const lordAt = (x = 34, y = 30): Creature => {
    const made = s.npcs.spawn('plaguebeastlord', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, 'a plague beast lord is made');
    return being(made) as Creature;
  };
  const player = (x = 35, y = 30): { mobile: Mobile; who: Being } => {
    const mobile = s.person((nextSerial += 1), `Cutter${nextSerial}`, x, y);
    return { mobile, who: being(mobile) };
  };
  const thing = (serial: number): Thing => {
    const item = s.world.items.get(serial);
    assert.ok(item, `item 0x${serial.toString(16)} is there`);
    return s.scripts.thing(item);
  };
  const organs = (pack: Thing): Organ[] => pack.data['organs'] as Organ[];
  const pieces = (pack: Thing): Thing[] => pack.contents();
  /** Runs the game on so many seconds, half a second at a time. */
  const wait = (seconds: number): void => {
    for (let i = 0; i < seconds * 2; i++) s.clock.advance(500);
  };
  /** Picks something up, as the client's lift does: the systems are told what it was taken from. */
  const pickUp = (mobile: Mobile, piece: Thing): number | undefined => {
    const from = s.world.items.get(piece.serial)?.place;
    const refused = lift(s.world, mobile, piece.serial, 1);
    const item = s.world.items.get(piece.serial);
    if (refused === undefined && item)
      s.world.itemHandled?.(
        mobile,
        item,
        'lift',
        from?.kind === 'container' ? s.world.items.get(from.parent) : undefined,
      );
    return refused;
  };
  /** Picks something up and puts it down on a piece, or in the window at a place, as a client does. */
  const move = (
    mobile: Mobile,
    piece: Thing,
    onto: Thing | { pack: Thing; x: number; y: number },
  ): void => {
    assert.equal(pickUp(mobile, piece), undefined, 'lifted');
    if ('pack' in onto) drop(s.world, mobile, piece.serial, onto.x, onto.y, 0, onto.pack.serial);
    else drop(s.world, mobile, piece.serial, 0xffff, 0xffff, 0, onto.serial);
  };
  const restarted = async () => {
    const again = s.restart();
    for (const kind of KINDS) again.scripts.builtin(kind);
    await again.scripts.load(null);
    return helpers(again);
  };
  return { s, engine, being, lordAt, player, thing, organs, pieces, wait, pickUp, move, restarted };
}

/** A lord held and cut open by someone beside it, its brains laid out by `luck`. */
async function opened(era: EraKey = 'lbr', luck = 0) {
  const w = await world(era);
  const lord = w.lordAt();
  const { mobile, who } = w.player();
  lord.order('paralyzed', who);
  withLuck(luck, () => lord.order('carve', who));
  const pack = innardsOf(lord);
  assert.ok(pack, 'its innards are laid out');
  return { ...w, lord, mobile, who, pack };
}

describe("the plague beast lord's dissection: eras", () => {
  test("the lord and its dissection are of Lord Blackthorn's Revenge", async () => {
    const before = await world('td');
    assert.equal(
      before.s.npcs.spawn('plaguebeastlord', { map: 0, x: 34, y: 30, z: 0 }, 0),
      undefined,
      'no lord in Third Dawn',
    );
    assert.equal(
      before.engine.service('plague-beast-dissection'),
      undefined,
      'no dissection in Third Dawn',
    );
    const from = await world('lbr');
    assert.ok(from.lordAt(), 'a lord in LBR');
    assert.ok(from.engine.service('plague-beast-dissection'), 'its dissection in LBR');
  });
});

describe("the plague beast lord's dissection", () => {
  test('Paralyze holds it two minutes: tinted, harmed by nobody, swinging at nobody; then free again', async () => {
    const w = await world();
    const lord = w.lordAt();
    const { mobile, who } = w.player();
    lord.order('paralyzed', who);
    assert.ok(lord.frozen, 'held fast');
    assert.equal(lord.hue, 0x480);
    assert.ok(w.engine.forbidden('harm', who, lord) !== undefined, 'nothing harms it');
    assert.equal(LORD_KIND.script.onSwing!(lord, who), false, 'it swings at nobody');
    // Double-clicked before it is cut open, it resists.
    w.s.scripts.usedCreature(mobile, w.s.world.mobiles.get(lord.serial)!);
    assert.ok(w.s.clilocs(mobile).includes(1071917));
    w.wait(119);
    assert.ok(lord.frozen, 'still held within its two minutes');
    w.wait(2);
    assert.ok(!lord.frozen, 'free after them');
    assert.ok(!lord.dead, 'alive: nobody cut it open');
    assert.equal(w.engine.forbidden('harm', who, lord), undefined, 'it may be harmed again');
  });

  test('a blade opens it to the cutter alone, who has a minute; anyone else is turned away', async () => {
    const w = await world();
    const lord = w.lordAt();
    const cutter = w.player();
    const other = w.player(33, 30);
    // Not held, a blade does nothing.
    assert.equal(carveWith(cutter.who, cutter.who.pack!, { being: lord }), true);
    assert.equal(innardsOf(lord), undefined, 'not opened while it fights');
    lord.order('paralyzed', cutter.who);
    // From too far, too far.
    const far = w.player(40, 30);
    lord.order('carve', far.who);
    assert.ok(w.s.clilocs(far.mobile).includes(500446));
    lord.order('carve', cutter.who);
    const pack = innardsOf(lord);
    assert.ok(pack);
    assert.ok(w.s.clilocs(cutter.mobile).includes(1071904), 'the cutter is told');
    assert.ok(w.s.clilocs(other.mobile).includes(1071919), 'one near sees who');
    assert.deepEqual(pack.seenBy, [cutter.who.serial], 'only the cutter sees the innards');
    w.s.scripts.usedCreature(other.mobile, w.s.world.mobiles.get(lord.serial)!);
    assert.ok(w.s.clilocs(other.mobile).includes(500365), 'someone else is using it');
    // A minute from the cut it bubbles, then dissolves with nothing on it.
    w.wait(46);
    assert.ok(!lord.dead);
    assert.ok(w.s.clilocs(cutter.mobile).includes(1071921), 'it bubbles');
    w.wait(15);
    assert.ok(lord.dead, 'dissolved');
    assert.ok(!pack.exists, 'its innards with it');
  });

  test("its innards are laid out: heart, organs, the core and four brains of the receptacles' hues", async () => {
    const { pack, organs, pieces } = await opened();
    const laid = organs(pack);
    assert.equal(laid.length, 8, "six organs, the backup organ and the core's");
    assert.equal(laid.filter((one) => one.brainHue > 0).length, 4);
    assert.deepEqual(
      laid
        .map((one) => one.brainHue)
        .filter(Boolean)
        .sort(),
      [0x2b, 0x42, 0x54, 0x60],
    );
    assert.equal(laid[5]!.type, 'rock', 'the sixth is always a rock organ');
    const receptacles = pieces(pack)
      .filter((one) => one.graphic === 0x9df)
      .map((one) => one.hue)
      .sort();
    assert.deepEqual(receptacles, [0x2b, 0x42, 0x54, 0x60]);
    assert.ok(
      pieces(pack).every((one) => one.fixed),
      'nothing loose before an organ is opened',
    );
  });

  test('scissors open a rock organ in three seconds; its brain ripped out leaves a wound that bleeds it to death', async () => {
    // Luck 0: every organ is a rock organ; the brains go to the first four.
    const w = await opened('lbr', 0);
    const laid = w.organs(w.pack);
    const rock = w.thing(laid[0]!.serial!);
    const scissors = w.who.pack!;
    assert.equal(scissor(w.who, scissors, { thing: rock }), true);
    assert.equal(w.organs(w.pack)[0]!.opened, false, 'not yet');
    w.wait(3.5);
    assert.equal(w.organs(w.pack)[0]!.opened, true, 'open');
    // A blade is too crude.
    carveWith(w.who, scissors, { thing: rock });
    const brain = w.pieces(w.pack).find((one) => one.graphic === 0x1cf0 && one.data['organ'] === 0);
    assert.ok(brain && !brain.fixed, 'a brain to lift');
    assert.equal(w.pickUp(w.mobile, brain), undefined);
    assert.ok(w.s.clilocs(w.mobile).includes(1071914), 'ripped out');
    const blood = w.pieces(w.pack).find((one) => one.data['part'] === 'blood');
    assert.ok(blood, 'a wound');
    // Not put down anywhere but the window.
    drop(w.s.world, w.mobile, brain.serial, 36, 30, 0, 0xffffffff);
    assert.ok(brain.isWithin(w.pack), 'back in the window, not on the ground');
    w.wait(5);
    assert.ok(w.lord.dead, 'bled to death');
  });

  test('a bandage patches the wound; a brain in its receptacle is counted, and over a restart', async () => {
    const w = await opened('lbr', 0);
    const rock = w.thing(w.organs(w.pack)[0]!.serial!);
    scissor(w.who, w.who.pack!, { thing: rock });
    w.wait(3.5);
    const brain = w
      .pieces(w.pack)
      .find((one) => one.graphic === 0x1cf0 && one.data['organ'] === 0)!;
    assert.equal(w.pickUp(w.mobile, brain), undefined);
    const blood = w.pieces(w.pack).find((one) => one.data['part'] === 'blood')!;
    assert.equal(bandage(w.who, blood), true, 'a bandage is used');
    assert.equal(blood.graphic, 0x1765, 'patched');
    w.wait(5);
    assert.ok(!w.lord.dead, 'it bleeds no more');
    const receptacle = w
      .pieces(w.pack)
      .find((one) => one.graphic === 0x9df && one.hue === brain.hue)!;
    drop(w.s.world, w.mobile, brain.serial, 0xffff, 0xffff, 0, receptacle.serial);
    assert.ok(w.s.clilocs(w.mobile).includes(1071913), 'placed');
    const main = (): Organ => w.organs(w.pack).find((one) => one.type === 'main')!;
    assert.equal(main().brains, 1);
    // Over a restart the count and the clock hold.
    const again = await w.restarted();
    const lord = again.being(again.s.world.mobiles.get(w.lord.serial)!) as Creature;
    assert.ok(lord.frozen, 'still held');
    assert.equal(lord.hue, 0x480);
    const pack = innardsOf(lord)!;
    assert.equal(again.organs(pack).find((one) => one.type === 'main')!.brains, 1);
    again.wait(60);
    assert.ok(lord.dead, 'dissolved on time after the restart');
  });

  test('a brain dropped in the window lands on the receptacle under it', async () => {
    const w = await opened('lbr', 0);
    const maiden = w.organs(w.pack).find((one) => one.type === 'maiden');
    assert.equal(maiden, undefined);
    const rock = w.thing(w.organs(w.pack)[1]!.serial!);
    scissor(w.who, w.who.pack!, { thing: rock });
    w.wait(3.5);
    const brain = w
      .pieces(w.pack)
      .find((one) => one.graphic === 0x1cf0 && one.data['organ'] === 1)!;
    const receptacle = w
      .pieces(w.pack)
      .find((one) => one.graphic === 0x9df && one.hue === brain.hue)!;
    const blood = () =>
      w.pieces(w.pack).find((one) => one.data['part'] === 'blood' && one.graphic !== 0x1765);
    // The test map has no client data to call the window a container, so the drop into it is done as the core does it.
    assert.equal(w.pickUp(w.mobile, brain), undefined);
    w.mobile.holding = undefined;
    brain.putIn(w.pack, { x: receptacle.inside!.x, y: receptacle.inside!.y });
    w.s.world.itemStored?.(
      w.mobile,
      w.s.world.items.get(brain.serial)!,
      w.s.world.items.get(w.pack.serial)!,
    );
    assert.ok(w.s.clilocs(w.mobile).includes(1071913), 'placed');
    assert.ok(w.s.clilocs(w.mobile).includes(1071922), 'but the wound still bleeds');
    bandage(w.who, blood()!);
    assert.equal(w.organs(w.pack).find((one) => one.type === 'main')!.brains, 1);
  });

  test('the rubble of an organ: three veins of other hues open it; the vein of its own poisons and dissolves', async () => {
    // Luck 0.7: the organs are the rubble of ones (the sixth a rock organ).
    const w = await opened('lbr', 0.7);
    const index = w.organs(w.pack).findIndex((one) => one.type === 'rubble');
    assert.ok(index >= 0);
    const organ = w.organs(w.pack)[index]!;
    const veins = w
      .pieces(w.pack)
      .filter((one) => one.data['organ'] === index && one.data['part'] === 'vein');
    assert.equal(veins.length, 4);
    const own = veins.filter((one) => one.hue === organ.hue);
    assert.equal(own.length, 1, 'one vein of its own hue');
    for (const vein of veins.filter((one) => one.hue !== organ.hue)) {
      scissor(w.who, w.who.pack!, { thing: vein });
      w.wait(3.5);
    }
    assert.equal(w.organs(w.pack)[index]!.opened, true, 'open');
    scissor(w.who, w.who.pack!, { thing: veins[0]! });
    assert.ok(w.s.clilocs(w.mobile).includes(1071900) || veins[0]!.hue === organ.hue);
    scissor(w.who, w.who.pack!, { thing: own[0]! });
    w.wait(3.5);
    assert.ok(w.s.clilocs(w.mobile).includes(1071901), 'a cloud of poison');
    assert.ok(w.who.poisoned, 'poisoned');
    assert.ok(w.lord.dead, 'dissolved');
  });

  test('the backup organ takes a healthy gland for its diseased one, heals and opens', async () => {
    const w = await opened('ml', 0);
    const index = w.organs(w.pack).findIndex((one) => one.type === 'backup');
    const backup = w.thing(w.organs(w.pack)[index]!.serial!);
    scissor(w.who, w.who.pack!, { thing: backup });
    w.wait(3.5);
    const diseased = w.thing(w.organs(w.pack)[index]!.gland!);
    assert.equal(diseased.hue, 0x3f);
    assert.equal(w.pickUp(w.mobile, diseased), undefined);
    assert.ok(w.s.clilocs(w.mobile).includes(1071895), 'the gland ripped out');
    drop(w.s.world, w.mobile, diseased.serial, 10, 10, 0, w.pack.serial);
    const sac = w.pieces(w.pack).find((one) => one.data['organ'] === index && one.hue === 0x1)!;
    const gland = w.who.pack!.add(HEALTHY_GLAND);
    assert.ok(gland, 'a healthy gland');
    w.move(w.mobile, gland, sac);
    assert.equal(w.organs(w.pack)[index]!.gland, gland.serial, 'in the sac');
    assert.ok(gland.fixed);
    w.wait(5.5);
    const sacs = w
      .pieces(w.pack)
      .filter((one) => one.data['organ'] === index && one.data['part'] === 'sac');
    assert.ok(
      sacs.every((one) => one.hue === 0x6),
      'healed',
    );
    assert.ok(
      w.pieces(w.pack).some((one) => one.graphic === 0x1366),
      'and open',
    );
  });

  test('all four brains placed open the core; scissors cut the mutation core free and the beast dissolves', async () => {
    const w = await opened('lbr', 0);
    const main = (): Organ => w.organs(w.pack).find((one) => one.type === 'main')!;
    for (let i = 0; i < 4; i++) {
      const organ = w.organs(w.pack)[i]!;
      scissor(w.who, w.who.pack!, { thing: w.thing(organ.serial!) });
      w.wait(3.5);
      const brain = w
        .pieces(w.pack)
        .find((one) => one.graphic === 0x1cf0 && one.data['organ'] === i)!;
      assert.equal(w.pickUp(w.mobile, brain), undefined);
      bandage(
        w.who,
        w.pieces(w.pack).find((one) => one.data['part'] === 'blood' && one.graphic !== 0x1765)!,
      );
      const receptacle = w
        .pieces(w.pack)
        .find((one) => one.graphic === 0x9df && one.hue === brain.hue)!;
      drop(w.s.world, w.mobile, brain.serial, 0xffff, 0xffff, 0, receptacle.serial);
    }
    assert.equal(main().brains, 4);
    assert.equal(main().opened, true, 'the core opens');
    const core = w.pieces(w.pack).find((one) => one.kind === MUTATION_CORE)!;
    assert.ok(core && core.fixed, 'the core lies below it');
    assert.equal(scissor(w.who, w.who.pack!, { thing: core }), true);
    assert.ok(core.isWithin(w.who.pack!), "in the cutter's pack");
    assert.ok(!core.fixed);
    assert.ok(w.s.clilocs(w.mobile).includes(1071906));
    w.wait(1.5);
    assert.ok(w.lord.dead, 'dissolved');
    assert.ok(core.exists, 'the core is kept');
  });
});

describe('creature kinds: the second pass', () => {
  test("the juka and meer are of Lord Blackthorn's Revenge, the champions and the Harrower too", async () => {
    const all = await bestiary();
    const since = (key: string): unknown =>
      (all.find((kind) => kind.key === key) as { script?: { since?: unknown } } | undefined)?.script
        ?.since;
    for (const key of [
      'jukawarrior',
      'jukamage',
      'jukalord',
      'meerwarrior',
      'meermage',
      'meercaptain',
      'meereternal',
    ])
      assert.equal(since(key), 'lbr', key);
    for (const key of [
      'exodusminion',
      'exodusoverseer',
      'gargoyledestroyer',
      'gargoyleenforcer',
      'enslavedgargoyle',
    ])
      assert.equal(since(key), 'td', key);
    for (const key of [
      'semidar',
      'mephitis',
      'rikktor',
      'lordoaks',
      'silvani',
      'barracoon',
      'neira',
      'harrower',
      'trueharrower',
      'harrowertentacles',
      'plaguebeastlord',
    ])
      assert.equal(since(key), 'lbr', key);
    // Both sides of the boundary for one champion.
    const champions = all.filter((kind) => kind.key === 'semidar');
    for (const [era, there] of [
      ['td', false],
      ['lbr', true],
    ] as const) {
      const s = scene();
      for (const kind of champions) s.scripts.builtin(kind);
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      assert.equal(
        s.npcs.spawn('semidar', { map: 0, x: 34, y: 30, z: 0 }, 0) !== undefined,
        there,
        `Semidar in ${era}`,
      );
    }
  });

  test("Khaldun's revenant rises from the shard's own creature data, and a hunt ten minutes old no longer counts", async () => {
    const s = scene();
    const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
    // The kind as a running shard has it: its numbers from the extracted data, its script from the game.
    assert.ok(real.creatures['khaldunrevenant'], 'the data names it khaldunrevenant');
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        khaldunrevenant: real.creatures['khaldunrevenant']!,
      },
    };
    for (const kind of (await bestiary()).filter((one) => one.key === 'khaldunrevenant'))
      s.scripts.builtin(kind);
    s.world.setEra('lbr', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const murderer = s.scripts.being(s.person(0x7480, 'Murderer', 2, 2));
    const first = raiseRevenant({ map: 0, x: 60, y: 60, z: 0 }, murderer);
    assert.ok(first, 'one rises');
    assert.equal(first.kind, 'khaldunrevenant');
    assert.ok(hunted(murderer));
    // Far from anyone it does not think, so it has not gone of itself.
    s.clock.advance(601_000);
    assert.ok(!first.gone, 'asleep, with nobody near');
    assert.equal(hunted(murderer), false, 'its ten minutes are up');
    assert.ok(raiseRevenant({ map: 0, x: 60, y: 60, z: 0 }, murderer), 'another may rise');
  });
});
