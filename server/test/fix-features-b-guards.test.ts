import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import {
  COMBOS,
  guardFights,
  offenceSpell,
  waysOf,
  type GuardHands,
} from '../scripts/game/features/factions/_guard-mind.ts';
import { scene, withLuck } from './support/scene.ts';

/** Dice that roll as told, one after another, the last again once they run out. */
function withRolls<T>(rolls: readonly number[], run: () => T): T {
  const real = Math.random;
  let next = 0;
  Math.random = () => rolls[Math.min(next++, rolls.length - 1)]!;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

async function guards() {
  const s = scene();
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Bandages pile up, as the client's own files have them (the test's have none of them).
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === 0x0e21 ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const being = (serial: number): Being => s.scripts.being(s.world.mobiles.get(serial)!);
  let x = 100;
  const spawn = (kind: string, at = { x: (x += 20), y: 100 }): Creature => {
    const made = s.npcs.spawn(kind, { map: 0, x: at.x, y: at.y, z: 0 }, 0);
    assert.ok(made, `${kind} was not made`);
    return being(made.serial) as Creature;
  };
  /** Hands that only watch: what was cast at whom, what was drunk, what bandaged. */
  const watching = () => {
    const done: string[] = [];
    const hands: GuardHands = {
      cast: (_self, spell, at) => {
        done.push(`cast ${spell} at ${'serial' in at ? at.serial : '?'}`);
        return true;
      },
      drink: (_self, potion) => {
        done.push(`drink ${potion.kind}`);
        potion.consume(1);
      },
      bandage: (_self, bandage) => {
        done.push(`bandage ${bandage.kind}`);
        return true;
      },
    };
    return { done, hands };
  };
  /** Takes every potion of a kind out of a guard's pack, or puts one in. */
  const potions = (guard: Creature, kind: string, keep: number): void => {
    for (const thing of guard.pack!.contents()) if (thing.kind === kind) thing.remove();
    for (let i = 0; i < keep; i++) guard.give(kind, 1);
  };
  /** A bandaging service of the test's own: whether one is at work, and when it ends. */
  const bandaging = (endsAt: number | undefined): string[] => {
    const begun: string[] = [];
    s.world.services.set('bandaging', {
      begin: (healer: Being) => {
        begun.push(healer.name);
        return true;
      },
      endsAt: () => endsAt,
    } as never);
    return begun;
  };
  /** A player two tiles from a guard. */
  const foe = (near: Creature): Being => s.scripts.being(s.person(9, 'Foe', near.x + 2, 100));
  return { s, spawn, watching, potions, bandaging, foe };
}

describe('Faction guards: what each is made with', () => {
  test('a paladin carries 30 to 40 bandages and 6 to 12 of the greater potions; a henchman 10 to 20 and 1 to 4 plain ones', async () => {
    const { spawn } = await guards();
    const count = (guard: Creature, test: (thing: Thing) => boolean): number =>
      guard
        .pack!.contents()
        .filter(test)
        .reduce((sum, thing) => sum + thing.amount, 0);
    const paladin = spawn('factionpaladin');
    const bandages = count(paladin, (t) => t.kind === 'bandage');
    assert.ok(bandages >= 30 && bandages <= 40, `${bandages} bandages`);
    const strong = count(paladin, (t) => /^(greater|total) /.test(t.kind ?? ''));
    assert.ok(strong >= 6 && strong <= 12, `${strong} potions`);
    const henchman = spawn('factionhenchman');
    const plain = count(henchman, (t) => (t.kind ?? '').endsWith('potion'));
    assert.ok(plain >= 1 && plain <= 4, `${plain} potions`);
    assert.equal(
      count(henchman, (t) => /^(greater|total) /.test(t.kind ?? '')),
      0,
    );
    assert.deepEqual(waysOf(paladin.kind), ['magic', 'melee', 'smart', 'curse', 'bless']);
    assert.deepEqual(waysOf('factionhenchman'), ['melee']);
    assert.deepEqual(waysOf('faction necromancer'), ['magic', 'smart', 'bless', 'curse']);
  });

  test('a guard that falls leaves no body to loot', async () => {
    const { s, spawn, foe } = await guards();
    const guard = spawn('factionknight');
    const near = foe(guard);
    guard.slay();
    const bodies = s.scripts.engine.thingsNear(near, 4).filter((thing) => thing.graphic === 0x2006);
    assert.deepEqual(bodies, []);
  });
});

describe('Faction guards: healing themselves', () => {
  test('hurt, with Healing, it bandages itself when no bandage is at work, and not while one is', async () => {
    const { spawn, watching, bandaging } = await guards();
    const guard = spawn('factionhenchman');
    guard.setHits(guard.hitsMax - 5);
    let { done, hands } = watching();
    bandaging(undefined);
    withLuck(0.99, () => guardFights(guard, waysOf(guard.kind), hands));
    assert.ok(done.includes('bandage bandage'), done.join('; '));
    ({ done, hands } = watching());
    bandaging(guard.engine.now() + 5);
    withLuck(0.99, () => guardFights(guard, waysOf(guard.kind), hands));
    assert.ok(!done.some((one) => one.startsWith('bandage')), done.join('; '));
  });

  test('poisoned: one that blesses casts Cure on itself; one that does not drinks a cure potion, its weapon put away and taken up again', async () => {
    const { spawn, watching, potions, bandaging } = await guards();
    bandaging(undefined);
    const sorceress = spawn('factionsorceress');
    sorceress.setPoison(1);
    let { done, hands } = watching();
    // A greater poison, no bandage at work: Cure, the potion not drunk in its place (a roll of 99).
    withLuck(0.99, () => guardFights(sorceress, waysOf(sorceress.kind), hands));
    assert.ok(done.includes(`cast Cure at ${sorceress.serial}`), done.join('; '));

    const henchman = spawn('factionhenchman');
    potions(henchman, 'cure potion', 1);
    henchman.setPoison(1);
    const weapon = (): Thing | undefined =>
      henchman.worn().find(({ layer }) => layer === 1 || layer === 2)?.thing;
    const held = weapon();
    assert.ok(held, 'the henchman holds his spear');
    ({ done, hands } = watching());
    withLuck(0.99, () => guardFights(henchman, waysOf(henchman.kind), hands));
    assert.ok(done.includes('drink cure potion'), done.join('; '));
    assert.equal(weapon()?.serial, held.serial, 'the spear is back in hand');
  });

  test('a lesser poison with a bandage at work two seconds off is left to the bandage', async () => {
    const { spawn, watching, bandaging } = await guards();
    const guard = spawn('factionsorceress');
    bandaging(guard.engine.now() + 2);
    guard.setPoison(0);
    const { done, hands } = watching();
    withLuck(0.99, () => guardFights(guard, waysOf(guard.kind), hands));
    assert.ok(!done.some((one) => one.includes('Cure')), done.join('; '));
  });

  test('badly hurt, one that blesses casts Greater Heal, or drinks a heal potion first; one that does not drinks one, and then waits for the next', async () => {
    const { spawn, watching, potions, bandaging } = await guards();
    bandaging(undefined);
    const knight = spawn('factionknight');
    potions(knight, 'greater heal potion', 0);
    knight.setHits(knight.hitsMax - 100);
    knight.setMana(50);
    let { done, hands } = watching();
    withLuck(0.4, () => guardFights(knight, waysOf(knight.kind), hands));
    assert.ok(done.includes(`cast Greater Heal at ${knight.serial}`), done.join('; '));

    // With a heal potion to hand: it is drunk in the spell's place (110 > 40), and Greater Heal still cast, being so hurt.
    potions(knight, 'greater heal potion', 1);
    ({ done, hands } = watching());
    withLuck(0.4, () => guardFights(knight, waysOf(knight.kind), hands));
    assert.deepEqual(
      done.filter((one) => !one.startsWith('bandage')),
      ['drink greater heal potion', `cast Greater Heal at ${knight.serial}`],
    );

    const henchman = spawn('factionhenchman');
    potions(henchman, 'heal potion', 2);
    henchman.setHits(henchman.hitsMax - 60);
    ({ done, hands } = watching());
    withLuck(0.2, () => guardFights(henchman, waysOf(henchman.kind), hands));
    assert.ok(done.includes('drink heal potion'), done.join('; '));
    ({ done, hands } = watching());
    withLuck(0.2, () => guardFights(henchman, waysOf(henchman.kind), hands));
    assert.ok(!done.includes('drink heal potion'), 'not another before the wait is up');
  });

  test('a mage near death far from home recalls there, by a rune marked to its home', async () => {
    const { s, spawn, watching, bandaging } = await guards();
    bandaging(undefined);
    const wizard = spawn('factionwizard');
    wizard.setHome({ map: 0, x: 400, y: 400, z: 0 }, 6);
    wizard.setHits(5);
    wizard.setMana(40);
    const { done, hands } = watching();
    withLuck(0.5, () => guardFights(wizard, waysOf(wizard.kind), hands));
    const rune = wizard.pack!.contents().find((thing) => thing.kind === 'recall rune');
    assert.ok(rune, 'a rune in its pack');
    assert.ok(done.includes(`cast Recall at ${rune.serial}`), done.join('; '));
    assert.deepEqual(s.scripts.engine.runeMark(rune), { map: 0, x: 400, y: 400, z: 0 });
  });
});

describe('Faction guards: summoned creatures', () => {
  test('one of 95 intelligence holds fast or dispels a summoned creature at it; one of less does not', async () => {
    const { s, spawn, watching, bandaging } = await guards();
    bandaging(undefined);
    const sorceress = spawn('factionsorceress');
    sorceress.setMana(100);
    const summoned = s.npcs.spawn('skeleton', { map: 0, x: sorceress.x + 3, y: 100, z: 0 }, 0)!;
    const creature = s.scripts.being(summoned) as Creature;
    creature.setSummoned(true);
    sorceress.attack(creature);
    let { done, hands } = watching();
    withLuck(0.5, () => guardFights(sorceress, waysOf(sorceress.kind), hands));
    assert.ok(done.includes(`cast Dispel at ${creature.serial}`), done.join('; '));
    ({ done, hands } = watching());
    withLuck(0.3, () => guardFights(sorceress, waysOf(sorceress.kind), hands));
    assert.ok(done.includes(`cast Paralyze at ${creature.serial}`), done.join('; '));

    const berserker = spawn('factionberserker', { x: creature.x + 3, y: 100 });
    assert.ok(berserker.int < 95);
    berserker.attack(creature);
    ({ done, hands } = watching());
    withLuck(0.5, () => guardFights(berserker, waysOf(berserker.kind), hands));
    assert.ok(!done.some((one) => one.includes('Dispel')), done.join('; '));
  });
});

describe('Faction guards: spells at a foe', () => {
  test('a smart mage begins the shorter combination and goes through it: Paralyze, Explosion, Poison, Energy Bolt', async () => {
    const { spawn, watching, bandaging, foe } = await guards();
    bandaging(undefined);
    const wizard = spawn('factionwizard');
    wizard.setMana(100);
    const them = foe(wizard);
    wizard.attack(them);
    const spells: string[] = [];
    for (let turn = 0; turn < 5; turn++) {
      const { done, hands } = watching();
      withLuck(0.1, () => guardFights(wizard, waysOf(wizard.kind), hands));
      spells.push(...done.filter((one) => one.startsWith('cast')));
    }
    assert.deepEqual(spells.slice(0, 4), [
      `cast Paralyze at ${them.serial}`,
      `cast Explosion at ${them.serial}`,
      `cast Poison at ${them.serial}`,
      `cast Energy Bolt at ${them.serial}`,
    ]);
    assert.equal(COMBOS.simple.entries.length, 4);
  });

  test('one that is not smart takes the longer, and Poison is passed over on a foe already poisoned', async () => {
    const { spawn, watching, bandaging, foe } = await guards();
    bandaging(undefined);
    const sorceress = spawn('factionsorceress');
    sorceress.setMana(140);
    const them = foe(sorceress);
    them.setPoison(2);
    sorceress.attack(them);
    const spells: string[] = [];
    for (let turn = 0; turn < 6; turn++) {
      const { done, hands } = watching();
      withLuck(0.1, () => guardFights(sorceress, waysOf(sorceress.kind), hands));
      spells.push(
        ...done.filter((one) => one.startsWith('cast')).map((one) => one.split(' at ')[0]!),
      );
    }
    assert.deepEqual(spells.slice(0, 5), [
      'cast Paralyze',
      'cast Explosion',
      'cast Explosion',
      'cast Energy Bolt',
      'cast Energy Bolt',
    ]);
  });

  test('short of the mana a combination asks, a spell of harm by its circle; too little for that, nothing', async () => {
    const { spawn, watching, bandaging, foe } = await guards();
    bandaging(undefined);
    const wizard = spawn('factionwizard');
    const them = foe(wizard);
    wizard.attack(them);
    wizard.setMana(75);
    let { done, hands } = watching();
    // 20 > 10 begins one, 80 > 10 a combination, which 75 mana does not reach: a spell of harm (a roll of 0.1 of 18: Magic Arrow).
    withLuck(0.1, () => guardFights(wizard, waysOf(wizard.kind), hands));
    assert.deepEqual(
      done.filter((one) => one.startsWith('cast')),
      [`cast Magic Arrow at ${them.serial}`],
    );
    wizard.setMana(60);
    ({ done, hands } = watching());
    withLuck(0.1, () => guardFights(wizard, waysOf(wizard.kind), hands));
    assert.deepEqual(
      done.filter((one) => one.startsWith('cast')),
      [],
    );
    // Its circles: Magery 110 and 20 make nine, eighteen sides to the roll; the last six are Flame Strike.
    assert.equal(
      withLuck(0.99, () => offenceSpell(wizard)),
      'Flame Strike',
    );
    assert.equal(
      withLuck(0, () => offenceSpell(wizard)),
      'Magic Arrow',
    );
    // One time in five it begins, and one of those in five not a combination: a spell of harm then.
    wizard.setMana(200);
    ({ done, hands } = watching());
    withRolls([0.1, 0.9, 0.99], () => guardFights(wizard, waysOf(wizard.kind), hands));
    assert.deepEqual(
      done.filter((one) => one.startsWith('cast')),
      [`cast Flame Strike at ${them.serial}`],
    );
  });

  test('now and then a blessing on itself: Bless where two stats are unraised; one that does not bless drinks a strength potion', async () => {
    const { spawn, watching, potions, bandaging, foe } = await guards();
    bandaging(undefined);
    const berserker = spawn('factionberserker');
    const them = foe(berserker);
    berserker.setMana(80);
    berserker.attack(them);
    let { done, hands } = watching();
    withLuck(0.01, () => guardFights(berserker, waysOf(berserker.kind), hands));
    assert.deepEqual(
      done.filter((one) => one.startsWith('cast')),
      [`cast Bless at ${berserker.serial}`],
    );
    const henchman = spawn('factionhenchman', { x: berserker.x + 1, y: 101 });
    potions(henchman, 'strength potion', 1);
    henchman.setMana(80);
    henchman.attack(them);
    ({ done, hands } = watching());
    withLuck(0.01, () => guardFights(henchman, waysOf(henchman.kind), hands));
    assert.ok(done.includes('drink strength potion'), done.join('; '));
  });

  test('now and then, for one that curses, Poison on a foe not poisoned, or a curse', async () => {
    const { spawn, watching, bandaging, foe } = await guards();
    bandaging(undefined);
    const knight = spawn('factiondeathknight');
    const them = foe(knight);
    knight.setMana(80);
    // Already blessed, so the blessing passes by.
    knight.setStatMod('str', 'buff', 10);
    knight.setStatMod('dex', 'buff', 10);
    knight.attack(them);
    let { done, hands } = watching();
    withLuck(0.01, () => guardFights(knight, waysOf(knight.kind), hands));
    assert.deepEqual(
      done.filter((one) => one.startsWith('cast')),
      [`cast Poison at ${them.serial}`],
    );
    them.setPoison(1);
    ({ done, hands } = watching());
    withLuck(0.01, () => guardFights(knight, waysOf(knight.kind), hands));
    // Strength and dexterity not lowered, and a fighter: Curse.
    assert.deepEqual(
      done.filter((one) => one.startsWith('cast')),
      [`cast Curse at ${them.serial}`],
    );
  });

  test('a fighter low on stamina, casting nothing, drinks a refresh potion', async () => {
    const { spawn, watching, potions, bandaging } = await guards();
    bandaging(undefined);
    const henchman = spawn('factionhenchman');
    potions(henchman, 'refresh potion', 1);
    henchman.setStam(5);
    const { done, hands } = watching();
    withLuck(0.99, () => guardFights(henchman, waysOf(henchman.kind), hands));
    assert.ok(done.includes('drink refresh potion'), done.join('; '));
  });

  test('nothing is begun while a spell is being cast or not yet recovered from', async () => {
    const { spawn, watching, bandaging } = await guards();
    bandaging(undefined);
    const sorceress = spawn('factionsorceress');
    sorceress.setPoison(2);
    sorceress.setSpellReadyAt(sorceress.engine.now() + 2);
    const { done, hands } = watching();
    withLuck(0.99, () => guardFights(sorceress, waysOf(sorceress.kind), hands));
    assert.ok(!done.some((one) => one.startsWith('cast')), done.join('; '));
  });

  test('with the game’s own hands, a poisoned sorceress begins casting Cure', async () => {
    const { s, spawn, bandaging } = await guards();
    bandaging(undefined);
    const sorceress = spawn('factionsorceress');
    sorceress.setMana(100);
    sorceress.setPoison(2);
    withLuck(0.99, () => guardFights(sorceress, waysOf(sorceress.kind)));
    assert.equal(sorceress.casting, true);
    withLuck(0, () => s.clock.advance(3000));
    assert.equal(sorceress.poisoned, false, 'cured');
  });
});
