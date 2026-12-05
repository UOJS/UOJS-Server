import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Engine, Shard, Spot, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { kit, type KitHome, type KitSpec } from '../scripts/game/games/_kit.ts';
import { revive } from '../scripts/game/games/_revive.ts';

type Run = GameRun<GameHolder>;

interface FakeThing {
  serial: number;
  kind: string | number;
  graphic: number;
  amount: number;
  hue: number;
  exists: boolean;
  data: Record<string, unknown>;
  wornOn: number | undefined;
  holder: Person | undefined;
  set(key: string, value: unknown): void;
  setHue(hue: number): void;
  setAmount(amount: number): void;
  contents(): FakeThing[];
  remove(): void;
}

interface Person {
  serial: number;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  hits: number;
  hitsMax: number;
  stam: number;
  stamMax: number;
  mana: number;
  manaMax: number;
  poisoned: boolean;
  hidden: boolean;
  flying: boolean;
  mounted: boolean;
  gone: boolean;
  dead: boolean;
  body: number;
  ghostBody: number;
  frozen: boolean;
  told: string[];
  saved: Record<string, unknown>;
  pack: FakeThing[];
  wearing: Map<number, FakeThing>;
  setHitsCalls: number;
  setHits(hits: number): void;
  setStam(stam: number): void;
  setMana(mana: number): void;
  cure(): boolean;
  unhide(): void;
  setFlying(on: boolean): void;
  save(key: string, value: unknown): void;
  give(kind: string | number, amount?: number): FakeThing | undefined;
  worn(): { thing: FakeThing; layer: number }[];
  stow(thing: FakeThing): void;
  putOn(thing: FakeThing, layer: number): boolean;
  damage(amount: number): void;
  heal(amount: number): void;
  tell(words: string): void;
  setBody(body?: number): void;
  setFrozen(on: boolean): void;
  hue: number;
  lightLevel: number;
  weather: number[];
  redraws: number;
  setHue(hue?: number): void;
  setLight(level: number): void;
  showWeather(type: number, density: number, temperature: number): void;
  redraw(): void;
}

/** Layers by kind for the things the tests hand over: a robe on the outer torso, a sword in one hand. */
const LAYER: Record<string, number> = { robe: 22, sword: 1, 'old robe': 22 };

/** The game's clock and the little of the world a kit touches, with one run on it. */
function world() {
  let now = 0;
  const timers: { at: number; every?: number; run: () => void }[] = [];
  const advance = (seconds: number): void => {
    const until = now + seconds;
    for (;;) {
      const next = timers.filter((t) => t.at <= until + 1e-9).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every !== undefined) next.at += next.every;
      else timers.splice(timers.indexOf(next), 1);
      next.run();
    }
    now = until;
  };
  const engine = {
    now: () => now,
    attempt: <T>(_label: string, call: () => T) => call(),
    later: (seconds: number, run: () => void) => void timers.push({ at: now + seconds, run }),
    standableZ: () => 0,
    lineOfSight: () => true,
    effect: () => {},
    soundAt: () => {},
  } as unknown as Engine;

  let serials = 0x4000_0000;
  const things = new Map<number, FakeThing>();
  const graphics = new Map<string | number, number>();
  const thing = (kind: string | number, amount = 1): FakeThing => {
    if (!graphics.has(kind))
      graphics.set(kind, typeof kind === 'number' ? kind : 0x1000 + graphics.size);
    const one: FakeThing = {
      serial: ++serials,
      kind,
      graphic: graphics.get(kind)!,
      amount,
      hue: 0,
      exists: true,
      data: {},
      wornOn: typeof kind === 'string' ? LAYER[kind] : undefined,
      holder: undefined,
      set(key, value) {
        this.data[key] = value;
      },
      setHue(hue) {
        this.hue = hue;
      },
      setAmount(amount) {
        this.amount = amount;
      },
      contents: () => [],
      remove() {
        this.exists = false;
        if (this.holder) {
          const i = this.holder.pack.indexOf(this);
          if (i >= 0) this.holder.pack.splice(i, 1);
          for (const [layer, worn] of this.holder.wearing)
            if (worn === this) this.holder.wearing.delete(layer);
        }
        this.holder = undefined;
      },
    };
    things.set(one.serial, one);
    return one;
  };
  const ground: FakeThing[] = [];

  const beings = new Map<number, Person>();
  const person = (serial: number, more: Partial<Person> = {}): Person => {
    const one: Person = {
      serial,
      name: `Person ${serial}`,
      map: 1,
      x: 1400,
      y: 1600,
      z: 0,
      hits: 60,
      hitsMax: 80,
      stam: 30,
      stamMax: 90,
      mana: 20,
      manaMax: 70,
      poisoned: false,
      hidden: false,
      flying: false,
      mounted: false,
      gone: false,
      dead: false,
      body: 0x190,
      ghostBody: 0x192,
      frozen: false,
      told: [],
      saved: {},
      pack: [],
      wearing: new Map(),
      setHitsCalls: 0,
      setHits(hits) {
        this.hits = Math.max(0, Math.min(this.hitsMax, hits));
        this.setHitsCalls++;
      },
      setStam(stam) {
        this.stam = Math.max(0, Math.min(this.stamMax, stam));
      },
      setMana(mana) {
        this.mana = Math.max(0, Math.min(this.manaMax, mana));
      },
      cure() {
        const was = this.poisoned;
        this.poisoned = false;
        return was;
      },
      unhide() {
        this.hidden = false;
      },
      setFlying(on) {
        this.flying = on;
      },
      save(key, value) {
        if (value === undefined) delete this.saved[key];
        else this.saved[key] = structuredClone(value);
      },
      give(kind, amount = 1) {
        const made = thing(kind, amount);
        made.holder = this;
        this.pack.push(made);
        return made;
      },
      worn() {
        // Their pack is worn too, as a backpack is: what it holds is what they carry.
        const pack = { contents: () => this.pack, data: {} } as unknown as FakeThing;
        return [
          ...[...this.wearing].map(([layer, worn]) => ({ thing: worn, layer })),
          { thing: pack, layer: 21 },
        ];
      },
      stow(item) {
        for (const [layer, worn] of this.wearing) if (worn === item) this.wearing.delete(layer);
        if (!this.pack.includes(item)) this.pack.push(item);
        item.holder = this;
      },
      putOn(item, layer) {
        if (this.wearing.has(layer)) return false;
        const i = this.pack.indexOf(item);
        if (i >= 0) this.pack.splice(i, 1);
        this.wearing.set(layer, item);
        item.holder = this;
        return true;
      },
      damage(amount) {
        this.hits = Math.max(0, this.hits - amount);
      },
      heal(amount) {
        this.hits = Math.min(this.hitsMax, this.hits + amount);
      },
      tell(words) {
        this.told.push(words);
      },
      setBody(body) {
        this.body = body ?? 0x190;
      },
      setFrozen(on) {
        this.frozen = on;
      },
      hue: 0,
      lightLevel: 0,
      weather: [],
      redraws: 0,
      setHue(hue) {
        this.hue = hue ?? 0;
      },
      setLight(level) {
        this.lightLevel = level;
      },
      showWeather(type, density, temperature) {
        this.weather = [type, density, temperature];
      },
      redraw() {
        this.redraws++;
      },
      ...more,
    };
    beings.set(serial, one);
    return one;
  };

  const shard = {
    being: (serial: number) => beings.get(serial),
    thing: (serial: number) => things.get(serial),
    create: (kind: string | number, _at: Spot, amount = 1) => {
      const made = thing(kind, amount);
      ground.push(made);
      return made;
    },
  } as unknown as Shard;

  const dismounted: number[] = [];
  const mounts = {
    isMounted: (who: Person) => who.mounted || who.flying,
    dismount: (who: Person) => {
      who.mounted = false;
      dismounted.push(who.serial);
      return undefined;
    },
  };
  const logins: ((player: Being) => void)[] = [];
  const tools = {
    engine,
    shard,
    every: (seconds: number, run: () => void) =>
      void timers.push({ at: now + seconds, every: seconds, run }),
    after: (seconds: number, run: () => void) => {
      const timer = { at: now + seconds, run };
      timers.push(timer);
      return () => timers.splice(timers.indexOf(timer), 1);
    },
    onLogin: (handler: (player: Being) => void) => void logins.push(handler),
    use: (name: string) => (name === 'mounts' ? mounts : undefined),
  } as unknown as SystemTools;

  const kept: number[] = [];
  const instanceIn = new Set<number>();
  let refuse: string | undefined;
  const run: Run = {
    id: 1,
    field: { number: 1 },
    instance: {
      room: { map: 1 },
      keep: (made: FakeThing) => void kept.push(made.serial),
    } as unknown as Run['instance'],
    holders: [],
    began: 0,
    ending: false,
  };
  const runs = new Map([[1, run]]);
  const parts: GamePart<Run, GameHolder>[] = [];
  const watching = new Set<number>();
  const onRun = (serial: number) => run.holders.find((h) => h.serial === serial && !h.left);
  const g = {
    spec: { system: 'test' },
    tools,
    runs,
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    join: (r: Run, who: Person, at: Spot, holder: GameHolder) => {
      if (refuse) return refuse;
      r.holders.push(holder);
      instanceIn.add(who.serial);
      Object.assign(who, { x: at.x, y: at.y, map: 1 });
      return undefined;
    },
    holderOf: (who: Being | number) => {
      const holder = onRun(typeof who === 'number' ? who : who.serial);
      return holder ? { run, holder } : undefined;
    },
    inRun: (who: Being | number) => onRun(typeof who === 'number' ? who : who.serial) !== undefined,
    watchingOf: (who: Being | number) =>
      watching.has(typeof who === 'number' ? who : who.serial) ? run : undefined,
    end: (r: Run, outcome: string) => {
      r.ending = true;
      for (const h of r.holders) h.left ??= outcome;
      for (const part of parts) part.ended?.(r);
      runs.delete(r.id);
    },
    leave: (r: Run, holder: GameHolder, outcome: string) => {
      holder.left = outcome;
      for (const part of parts) part.left?.(r, holder);
    },
  } as unknown as Game<Run, GameHolder, string> & {
    leave(r: Run, holder: GameHolder, outcome: string): void;
  };
  const holderFor = (being: Person): GameHolder => ({
    serial: being.serial,
    name: being.name,
    owner: `account ${being.serial}`,
  });
  const at = { map: 1, x: 5000, y: 600, z: 0 };
  return {
    g,
    run,
    person,
    holderFor,
    at,
    advance,
    parts,
    things,
    ground,
    kept,
    dismounted,
    watching,
    login: (who: Person) => {
      for (const handler of logins) handler(who as unknown as Being);
    },
    refuse: (words: string | undefined) => {
      refuse = words;
    },
  };
}

type W = ReturnType<typeof world>;
const being = (p: Person): Being => p as unknown as Being;

/** A kit with Survivors' own numbers: health 100 (or as said), half a second's grace, a ward of 2. */
function survivors(w: W, more: Partial<KitSpec<Run, GameHolder>> = {}, most = 100) {
  const fell: string[] = [];
  const k = kit(w.g, {
    saveKey: 'survivorsHome',
    setAside: { cure: true, unhide: true, mounted: 'refuse' },
    health: {
      max: () => most,
      grace: 0.5,
      ward: () => 2,
      fell: (_run, h, who) => fell.push(`${h.serial} ${who?.serial}`),
    },
    ...more,
  });
  return { k, fell };
}

const joinOne = (
  w: W,
  k: ReturnType<typeof survivors>['k'],
  serial: number,
  more: Partial<Person> = {},
) => {
  const p = w.person(serial, more);
  const holder = w.holderFor(p);
  const refused = k.join(w.run, holder, being(p), w.at);
  return { p, holder, refused };
};

describe('a fresh kit', () => {
  test('joining saves where they were and their hits, fills health and shows it in full', () => {
    const w = world();
    const { k } = survivors(w);
    const { p, holder, refused } = joinOne(w, k, 1, { hits: 37 });
    assert.equal(refused, undefined);
    assert.deepEqual(p.saved['survivorsHome'], { map: 1, x: 1400, y: 1600, z: 0, hits: 37 });
    assert.deepEqual(k.home(1), { map: 1, x: 1400, y: 1600, z: 0, hits: 37 });
    assert.equal(k.health(holder), 100);
    assert.equal(k.max(w.run, holder), 100);
    assert.equal(p.hits, 80);
    assert.deepEqual(w.run.holders, [holder]);
  });

  test('one refused by the field is not saved, handed nothing, nor given health', () => {
    const w = world();
    const { k } = survivors(w, { items: () => [{ kind: 'sword' }] });
    w.refuse('The party is full.');
    const { p, holder, refused } = joinOne(w, k, 1, { hits: 37 });
    assert.equal(refused, 'The party is full.');
    assert.equal(p.saved['survivorsHome'], undefined);
    assert.equal(p.pack.length, 0);
    assert.equal(k.health(holder), 0);
    assert.equal(p.hits, 37);
  });

  test('poison is cured, hiding ended; one riding is refused at the gate and at the field', () => {
    const w = world();
    const { k } = survivors(w);
    const rider = w.person(9, { mounted: true });
    assert.equal(k.barred(being(rider)), 'Dismount first: no mount may pass the gate.');
    const flier = w.person(8, { flying: true });
    assert.equal(k.barred(being(flier)), 'Dismount first: no mount may pass the gate.');
    assert.equal(k.barred(being(w.person(7))), undefined);
    const refused = k.join(w.run, w.holderFor(rider), being(rider), w.at);
    assert.equal(refused, 'Dismount first: no mount may pass the gate.');
    assert.equal(w.run.holders.length, 0);
    const { p } = joinOne(w, k, 1, { poisoned: true, hidden: true });
    assert.equal(p.poisoned, false);
    assert.equal(p.hidden, false);
  });

  test('the refusal words are the game’s to say, and nothing is set aside unless asked', () => {
    const w = world();
    const k = kit(w.g, { saveKey: 'home', setAside: { mounted: 'refuse', refused: 'No riding.' } });
    assert.equal(k.barred(being(w.person(9, { mounted: true }))), 'No riding.');
    const p = w.person(1, { poisoned: true, hidden: true });
    k.join(w.run, w.holderFor(p), being(p), w.at);
    assert.equal(p.poisoned, true);
    assert.equal(p.hidden, true);
  });

  test('one riding is put on foot as they come on, with `dismount`; one flying brought down', () => {
    const w = world();
    const k = kit(w.g, { saveKey: 'home', setAside: { mounted: 'dismount' } });
    assert.equal(k.barred(being(w.person(9, { mounted: true }))), undefined);
    const rider = w.person(1, { mounted: true });
    assert.equal(k.join(w.run, w.holderFor(rider), being(rider), w.at), undefined);
    assert.equal(rider.mounted, false);
    assert.deepEqual(w.dismounted, [1]);
    const flier = w.person(2, { flying: true });
    k.join(w.run, w.holderFor(flier), being(flier), w.at);
    assert.equal(flier.flying, false);
    assert.deepEqual(w.dismounted, [1]);
  });

  test('hurt less the ward, at least one; grace after each, but a warned strike lands through it', () => {
    const w = world();
    const { k } = survivors(w);
    const { p, holder } = joinOne(w, k, 1);
    assert.equal(k.hurt(w.run, holder, 12.4), 10);
    assert.equal(k.health(holder), 90);
    assert.equal(p.hits, 72); // round(0.9 * 80)
    // In the half second's grace, nothing more lands...
    w.advance(0.25);
    assert.equal(k.hurt(w.run, holder, 50), 0);
    assert.equal(k.health(holder), 90);
    // ...but a warned strike does, and begins the grace again.
    assert.equal(k.hurt(w.run, holder, 2, { past: true }), 1);
    assert.equal(k.health(holder), 89);
    w.advance(0.4);
    assert.equal(k.hurt(w.run, holder, 5), 0);
    w.advance(0.2);
    assert.equal(k.hurt(w.run, holder, 5), 3);
    assert.equal(k.health(holder), 86);
    assert.equal(k.hurt(w.run, holder, 0), 0);
  });

  test('no hurt while the game says not, nor after leaving', () => {
    const w = world();
    let paused = true;
    const { k } = survivors(w, {});
    const k2 = kit(w.g, {
      saveKey: 'other',
      health: { max: () => 50, fell: () => {}, can: () => !paused },
    });
    const p = w.person(1);
    const holder = w.holderFor(p);
    k2.join(w.run, holder, being(p), w.at);
    assert.equal(k2.hurt(w.run, holder, 10), 0);
    paused = false;
    assert.equal(k2.hurt(w.run, holder, 10), 10);
    const one = joinOne(w, k, 2);
    w.g.leave(w.run, one.holder, 'left');
    assert.equal(k.hurt(w.run, one.holder, 10), 0);
  });

  test('health gone hands to `fell` at 0, shown as one hit; a second wind sets it again', () => {
    const w = world();
    const { k, fell } = survivors(w, {}, 20);
    const { p, holder } = joinOne(w, k, 1);
    assert.equal(k.hurt(w.run, holder, 40), 38);
    assert.equal(k.health(holder), 0);
    assert.deepEqual(fell, ['1 1']);
    w.advance(0.25);
    assert.equal(p.hits, 1);
    // Fallen: no more hurt, no mending.
    w.advance(1);
    assert.equal(k.hurt(w.run, holder, 5), 0);
    assert.equal(k.heal(w.run, holder, 5), 0);
    // A second wind: half their health back (not rounded, as the game gives it).
    k.set(w.run, holder, 20 / 2);
    assert.equal(k.health(holder), 10);
    assert.equal(p.hits, 40);
    k.set(w.run, holder, 999);
    assert.equal(k.health(holder), 20);
  });

  test('with the revive part: the fall is the revive part’s, shown as one hit while down', () => {
    const w = world();
    let k!: ReturnType<typeof kit<Run, GameHolder, string>>;
    const falls = revive(w.g, {
      lost: 'fallen',
      freeze: false,
      rose: (run, h) => k.set(run, h, k.max(run, h) * 0.4),
    });
    k = kit(w.g, {
      saveKey: 'home',
      health: {
        max: () => 75,
        down: (run, h) => falls.down(run, h.serial),
        fell: (run, h) => falls.fall(run, h),
      },
    });
    const a = w.person(1);
    const b = w.person(2, { x: 1401 });
    const ha = w.holderFor(a);
    const hb = w.holderFor(b);
    k.join(w.run, ha, being(a), w.at);
    k.join(w.run, hb, being(b), { ...w.at, x: 5001 });
    k.hurt(w.run, ha, 80);
    assert.equal(falls.down(w.run, 1), true);
    assert.equal(a.hits, 1);
    assert.equal(k.hurt(w.run, ha, 5), 0);
    // Raised by the companion beside them: back with 40% of their health, shown.
    w.advance(3.25);
    assert.equal(falls.down(w.run, 1), false);
    assert.equal(k.health(ha), 30);
    assert.equal(a.hits, 32); // round(0.4 * 80)
  });

  test('health is shown in hits again each quarter second, against their own regeneration', () => {
    const w = world();
    const { k } = survivors(w);
    const { p, holder } = joinOne(w, k, 1);
    k.hurt(w.run, holder, 52);
    assert.equal(p.hits, 40);
    const calls = p.setHitsCalls;
    // Nothing changed: nothing sent.
    w.advance(0.25);
    assert.equal(p.setHitsCalls, calls);
    // Their own regeneration put back: at the next quarter second.
    p.hits = 44;
    w.advance(0.2);
    assert.equal(p.hits, 44);
    w.advance(0.05);
    assert.equal(p.hits, 40);
    assert.equal(p.setHitsCalls, calls + 1);
  });

  test('with `pace: false` the game shows it from its own round', () => {
    const w = world();
    const k = kit(w.g, {
      saveKey: 'home',
      health: { max: () => 100, fell: () => {}, pace: false },
    });
    const p = w.person(1);
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    k.hurt(w.run, holder, 50);
    p.hits = 70;
    w.advance(2);
    assert.equal(p.hits, 70);
    k.showAll(w.run);
    assert.equal(p.hits, 40);
  });

  test('mending is up to the most, and says how much', () => {
    const w = world();
    const { k } = survivors(w);
    const { p, holder } = joinOne(w, k, 1);
    k.hurt(w.run, holder, 32);
    assert.equal(k.health(holder), 70);
    assert.equal(k.heal(w.run, holder, 12.5), 12.5);
    assert.equal(k.health(holder), 82.5);
    assert.equal(p.hits, 66);
    assert.equal(k.heal(w.run, holder, 50), 17.5);
    assert.equal(k.health(holder), 100);
    assert.equal(p.hits, 80);
  });

  test('with no game health, hurt and mending are on their own hits', () => {
    const w = world();
    const k = kit(w.g, { saveKey: 'home' });
    const p = w.person(1, { hits: 50 });
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    assert.equal(k.hurt(w.run, holder, 10), 10);
    assert.equal(p.hits, 40);
    assert.equal(k.heal(w.run, holder, 100), 40);
    assert.equal(p.hits, 80);
    assert.equal(k.health(holder), 0);
    const part = w.parts.find((one) => one.name === 'kit')!;
    assert.equal(part.line!(w.run), '1 on the field');
    assert.deepEqual(part.view!(w.run), { on: 1 });
  });

  test('restoring puts their hits back as they came, never below one nor above their most', () => {
    const w = world();
    const { k } = survivors(w);
    const a = joinOne(w, k, 1, { hits: 37 });
    k.hurt(w.run, a.holder, 70);
    k.restore(being(a.p));
    assert.equal(a.p.hits, 37);
    assert.equal(a.p.saved['survivorsHome'], undefined);
    assert.equal(k.home(1), undefined);
    // Again: nothing more.
    a.p.hits = 5;
    k.restore(1);
    assert.equal(a.p.hits, 5);

    const b = joinOne(w, k, 2, { hits: 0 });
    k.restore(2);
    assert.equal(b.p.hits, 1);
    const c = joinOne(w, k, 3, { hits: 70 });
    c.p.hitsMax = 50; // weaker as they go than they came
    k.restore(3);
    assert.equal(c.p.hits, 50);
    // Gone: nothing more is shown on them.
    c.p.hits = 10;
    w.advance(1);
    assert.equal(c.p.hits, 10);
  });

  test('things handed over: the game’s own, blessed, hued, worn if asked, and taken away as they go', () => {
    const w = world();
    const k = kit(w.g, {
      saveKey: 'home',
      items: () => [
        { kind: 'robe', wear: true, hue: 0x481 },
        { kind: 'sword', wear: true },
        { kind: 'bandage', amount: 20 },
      ],
    });
    const p = w.person(1);
    const old = p.give('old robe')!;
    p.putOn(old, 22);
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    const robe = p.wearing.get(22)!;
    const sword = p.wearing.get(1)!;
    assert.equal(robe.kind, 'robe');
    assert.equal(robe.hue, 0x481);
    assert.equal(sword.kind, 'sword');
    assert.deepEqual(robe.data, { blessed: true, gameKit: 'test' });
    // What they wore went into their pack, beside the bandages.
    assert.deepEqual(
      p.pack.map((t) => [t.kind, t.amount]),
      [
        ['old robe', 1],
        ['bandage', 20],
      ],
    );
    const bandages = p.pack[1]!;
    assert.deepEqual(w.kept, [robe.serial, sword.serial, bandages.serial]);
    const home = p.saved['home'] as KitHome;
    assert.deepEqual(home.items, [robe.serial, sword.serial, bandages.serial]);
    assert.deepEqual(home.moved, [{ serial: old.serial, layer: 22 }]);
    const part = w.parts.find((one) => one.name === 'kit')!;
    assert.deepEqual(part.view!(w.run), { on: 1, items: [{ serial: 1, items: 3 }] });

    w.g.leave(w.run, holder, 'left');
    assert.equal(robe.exists, false);
    assert.equal(sword.exists, false);
    assert.equal(bandages.exists, false);
    assert.equal(p.wearing.get(22), old);
    assert.equal(p.wearing.size, 1);
    assert.deepEqual(p.pack, []);
    assert.equal(p.saved['home'], undefined);
  });

  test('only as many as were handed are taken back: theirs put onto a kit pile stays theirs', () => {
    const w = world();
    const k = kit(w.g, { saveKey: 'home', items: () => [{ kind: 'bandage', amount: 20 }] });
    const p = w.person(1);
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    const bandages = p.pack[0]!;
    assert.deepEqual((p.saved['home'] as KitHome).amounts, [20]);
    // Five used, a pile of six split off (keeping the kit's mark), and eight of their own put on the rest.
    bandages.amount = 9 + 8;
    const split = p.give('bandage', 6)!;
    split.set('blessed', true);
    split.set('gameKit', 'test');
    w.g.leave(w.run, holder, 'left');
    // 20 handed, 23 in the two piles: 3 were theirs, and stay, no longer the kit's.
    assert.deepEqual(
      p.pack.map((t) => [t.amount, t.data.blessed, t.data.gameKit]),
      [[3, undefined, undefined]],
    );
  });

  test('a kit pile used up still counts, so a split-off pile of it is taken', () => {
    const w = world();
    const k = kit(w.g, { saveKey: 'home', items: () => [{ kind: 'bandage', amount: 10 }] });
    const p = w.person(1);
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    const split = p.give('bandage', 4)!;
    split.set('gameKit', 'test');
    p.pack[0]!.remove(); // the rest used up
    w.g.leave(w.run, holder, 'left');
    assert.equal(split.exists, false);
    assert.deepEqual(p.pack, []);
  });

  test('with no pack, what is handed over is laid at their feet, and still taken away', () => {
    const w = world();
    const k = kit(w.g, { saveKey: 'home', items: () => [{ kind: 'torch' }] });
    const p = w.person(1);
    p.give = () => undefined;
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    assert.equal(w.ground.length, 1);
    assert.equal(w.ground[0]!.data['blessed'], true);
    k.restore(p as unknown as Being);
    assert.equal(w.ground[0]!.exists, false);
  });

  test('stamina and mana filled as they come on and put back as they came, when asked', () => {
    const w = world();
    const k = kit(w.g, {
      saveKey: 'home',
      fill: { stamina: true, mana: true },
      restore: { stamina: true, mana: true },
    });
    const p = w.person(1, { stam: 30, mana: 20 });
    const holder = w.holderFor(p);
    k.join(w.run, holder, being(p), w.at);
    assert.equal(p.stam, 90);
    assert.equal(p.mana, 70);
    assert.deepEqual(p.saved['home'], {
      map: 1,
      x: 1400,
      y: 1600,
      z: 0,
      hits: 60,
      stam: 30,
      mana: 20,
    });
    p.stam = 3;
    p.mana = 0;
    k.restore(1);
    assert.equal(p.stam, 30);
    assert.equal(p.mana, 20);

    // Not asked: left as the run leaves them, and not saved.
    const plain = kit(w.g, { saveKey: 'plain' });
    const q = w.person(2, { stam: 30, mana: 20 });
    plain.join(w.run, w.holderFor(q), being(q), w.at);
    assert.deepEqual(q.saved['plain'], { map: 1, x: 1400, y: 1600, z: 0, hits: 60 });
    q.stam = 3;
    plain.restore(2);
    assert.equal(q.stam, 3);
    assert.equal(q.mana, 20);
  });

  test('the part says how many are on the field and their health, and shows each', () => {
    const w = world();
    const { k } = survivors(w);
    const part = w.parts.find((one) => one.name === 'kit')!;
    assert.equal(part.line!(w.run), null);
    const a = joinOne(w, k, 1);
    const b = joinOne(w, k, 2);
    joinOne(w, k, 3);
    k.hurt(w.run, a.holder, 42);
    k.hurt(w.run, b.holder, 22);
    assert.equal(part.line!(w.run), '3 on the field, health 80%');
    assert.deepEqual(part.view!(w.run), {
      on: 3,
      health: [
        { serial: 1, health: 60, max: 100 },
        { serial: 2, health: 80, max: 100 },
        { serial: 3, health: 100, max: 100 },
      ],
    });
    w.g.leave(w.run, a.holder, 'left');
    assert.equal(part.line!(w.run), '2 on the field, health 90%');
  });

  test('another body for the run, and the field’s light and weather: theirs again as they go, and the run’s again as they log back in', () => {
    const w = world();
    const { k } = survivors(w, {
      light: () => 2,
      weather: () => [0, 12, 12],
    });
    const a = joinOne(w, k, 1, { lightLevel: 5 });
    assert.equal(a.p.lightLevel, 2);
    assert.deepEqual(a.p.weather, [0, 12, 12]);
    assert.equal(k.bodyOf(a.holder), undefined);
    assert.equal(k.ownBody(a.holder), false);
    assert.equal(k.become(w.run, a.holder, 23, 0x455), true);
    assert.equal(a.p.body, 23);
    assert.equal(a.p.hue, 0x455);
    assert.equal(k.bodyOf(a.holder), 23);
    assert.equal((a.p.saved['survivorsHome'] as { body?: number }).body, 0x190, 'their own kept');
    // Another body again keeps the first of their own.
    assert.equal(k.become(w.run, a.holder, 98), true);
    assert.equal((a.p.saved['survivorsHome'] as { body?: number }).body, 0x190);
    // Out and back mid-run: the run's body, light and weather again.
    a.p.setBody();
    a.p.lightLevel = 0;
    a.p.weather = [];
    w.login(a.p);
    assert.equal(a.p.body, 98);
    assert.equal(a.p.lightLevel, 2);
    assert.deepEqual(a.p.weather, [0, 12, 12]);
    // Their own body given back mid-run, and on going home their light, the weather cleared.
    assert.equal(k.ownBody(a.holder), true);
    assert.equal(a.p.body, 0x190);
    assert.equal(k.become(w.run, a.holder, 23), true);
    k.restore(a.p.serial);
    assert.equal(a.p.body, 0x190);
    assert.equal(a.p.hue, 0);
    assert.equal(a.p.lightLevel, 5);
    assert.equal(a.p.weather[0], 0xfe);
    // One not on the run takes no body.
    assert.equal(k.become(w.run, a.holder, 23), false);
  });

  test('after a restart mid-run with another body: their own body, light and weather as they log in', () => {
    const w = world();
    const { k } = survivors(w, { light: () => 2, weather: () => [0, 12, 12] });
    const a = joinOne(w, k, 1, { lightLevel: 5 });
    k.become(w.run, a.holder, 23);
    const saved = structuredClone(a.p.saved);
    const w2 = world();
    survivors(w2, { light: () => 2, weather: () => [0, 12, 12] });
    const q = w2.person(1, { saved, body: 23, lightLevel: 2 });
    w2.login(q);
    assert.equal(q.body, 0x190);
    assert.equal(q.lightLevel, 5);
    assert.equal(q.weather[0], 0xfe);
    assert.equal(q.saved['survivorsHome'], undefined);
  });

  test('a run ended mid-way puts everyone back; one away keeps the save until they come back', () => {
    const w = world();
    const back: string[] = [];
    const { k } = survivors(w, {
      items: () => [{ kind: 'sword' }],
      back: (who, home) => back.push(`${who.serial} ${home.x},${home.y}`),
    });
    const a = joinOne(w, k, 1, { hits: 37 });
    const b = joinOne(w, k, 2, { hits: 45 });
    const swordB = b.p.pack[0]!;
    k.hurt(w.run, a.holder, 50);
    // B is away from the game as the run ends.
    b.p.gone = true;
    b.holder.offline = true;
    w.g.end(w.run, 'ended');
    assert.equal(a.p.hits, 37);
    assert.equal(a.p.saved['survivorsHome'], undefined);
    assert.equal(a.p.pack.length, 0);
    // Their sword is gone already; their hits are put back as they come back.
    assert.equal(swordB.exists, false);
    assert.notEqual(b.p.saved['survivorsHome'], undefined);
    b.p.gone = false;
    b.p.hits = 80;
    w.login(b.p);
    assert.equal(b.p.hits, 45);
    assert.equal(b.p.saved['survivorsHome'], undefined);
    assert.deepEqual(back, ['2 1400,1600']);
    // One put back already is not touched as they log in again.
    w.login(a.p);
    assert.deepEqual(back, ['2 1400,1600']);
  });

  test('after a restart mid-run: put back as they log in, their things taken away; not while on a run or watching', () => {
    const w = world();
    const back: KitHome[] = [];
    const k = kit(w.g, { saveKey: 'survivorsHome', back: (_who, home) => back.push(home) });
    // As the shard came back: what was saved on them, and the things saved in their pack.
    const p = w.person(1, { hits: 80 });
    const sword = p.give('sword')!;
    const old = p.give('old robe')!;
    const home: KitHome = {
      map: 1,
      x: 1400,
      y: 1600,
      z: 0,
      hits: 0,
      items: [sword.serial],
      moved: [{ serial: old.serial, layer: 22 }],
    };
    p.save('survivorsHome', home);
    // Watching a run: left alone.
    w.watching.add(1);
    w.login(p);
    assert.equal(p.hits, 80);
    w.watching.delete(1);
    w.login(p);
    assert.equal(p.hits, 1);
    assert.equal(sword.exists, false);
    assert.equal(p.wearing.get(22), old);
    assert.equal(p.saved['survivorsHome'], undefined);
    assert.equal(back.length, 1);
    assert.equal(back[0]!.x, 1400);
    void k;

    // One back on the run in time (still on it): left alone.
    const w2 = world();
    const k2 = kit(w2.g, { saveKey: 'survivorsHome' });
    const q = w2.person(2, { hits: 30 });
    k2.join(w2.run, w2.holderFor(q), being(q), w2.at);
    q.hits = 77;
    w2.login(q);
    assert.equal(q.hits, 77);
    assert.notEqual(q.saved['survivorsHome'], undefined);
  });
});
