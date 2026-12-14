import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AccountStore, type AccountRecord } from '../src/accounts/account-store.ts';
import { EventBus } from '../src/events.ts';
import { creature, system } from '../src/scripting/index.ts';
import { placeAt } from '../src/world/law.ts';
import { scene } from './support/scene.ts';

/** What is asked for at every turn is remembered, and must follow what it came of. */

const spot = { map: 0, x: 40, y: 40, z: 0 };

describe('answers the server remembers', () => {
  test('an event goes only to those who listen for its type, in the order they began', () => {
    const bus = new EventBus();
    const heard: string[] = [];
    bus.subscribe((event) => void heard.push(`all ${event.type}`));
    const stop = bus.subscribe(() => void heard.push('exact'), ['a.b']);
    bus.subscribe(() => void heard.push('under'), ['a.*']);
    bus.emit('a.b');
    bus.emit('c.d');
    assert.deepEqual(heard, ['all a.b', 'exact', 'under', 'all c.d']);
    stop();
    heard.length = 0;
    bus.subscribe(() => void heard.push('late'), ['a.b']);
    bus.emit('a.b');
    assert.deepEqual(heard, ['all a.b', 'under', 'late']);
  });

  test('one who stops listening as an event is told hears no more of it, and one who begins hears only the next', () => {
    const bus = new EventBus();
    const heard: string[] = [];
    let stop = (): void => undefined;
    let begun = false;
    bus.subscribe(() => {
      stop();
      if (!begun) bus.subscribe(() => void heard.push('begun'), ['a']);
      begun = true;
    });
    stop = bus.subscribe(() => void heard.push('stopped'));
    bus.emit('a');
    assert.deepEqual(heard, []);
    bus.emit('a');
    assert.deepEqual(heard, ['begun']);
  });

  test('a character is found on its account, and no more once it is off it', () => {
    const account = (username: string, characters: (number | null)[]): AccountRecord =>
      ({ username, characters, banned: false }) as unknown as AccountRecord;
    const one = account('One', [1, null]);
    const two = account('Two', [2]);
    const accounts = new AccountStore([one, two], () => undefined);
    assert.equal(accounts.ofCharacter(2), two);
    assert.equal(accounts.ofCharacter(1), one);
    assert.equal(accounts.ofCharacter(3), undefined);
    one.characters[0] = null;
    assert.equal(accounts.ofCharacter(1), undefined);
    one.characters[1] = 3;
    assert.equal(accounts.ofCharacter(3), one);
    two.characters[0] = null;
    one.characters[0] = 2;
    assert.equal(accounts.ofCharacter(2), one);
  });

  test('creatures a script has marked are listed as they are marked, unmarked, put back and gone', async () => {
    const s = scene();
    await s.scripts.load(null);
    const { engine } = s.scripts;
    const make = () => s.scripts.being(s.npcs.spawn('orc', spot, 4)!);
    const [a, b, c] = [make(), make(), make()];
    a.data['mine'] = 1;
    const listed = (from = engine): number[] => from.creaturesWith('mine').map((one) => one.serial);
    assert.deepEqual(listed(), [a.serial], 'one marked before anyone asked');
    b.data['mine'] = { since: 2 };
    c.data['other'] = true;
    assert.deepEqual(listed(), [a.serial, b.serial]);
    delete a.data['mine'];
    assert.deepEqual(listed(), [b.serial]);
    c.data['mine'] = true;
    const again = s.restart();
    again.scripts.engine.creaturesWith('mine');
    await again.scripts.load(null);
    assert.deepEqual(listed(again.scripts.engine).sort(), [b.serial, c.serial].sort());
    const back = again.world.mobiles.get(b.serial)!;
    again.npcs.remove(back);
    assert.deepEqual(listed(again.scripts.engine), [c.serial]);
    // A handle kept on one that is gone, and written to, brings nothing back.
    again.scripts.being(back).data['mine'] = 1;
    assert.deepEqual(listed(again.scripts.engine), [c.serial]);
  });

  test("a creature's nature is its kind's, but for one made stronger; and follows a changed setting", async () => {
    const s = scene();
    s.scripts.builtin(creature('kept brute', { basedOn: 'orc', aggroRange: 8 }));
    await s.scripts.load(null);
    const orc = () => s.scripts.being(s.npcs.spawn('keptbrute', spot, 4)!);
    const strong = orc();
    const before = strong.natural;
    assert.ok(before);
    strong.setBoost({ speed: 2 });
    assert.equal(strong.natural!.swingSeconds, before.swingSeconds / 2);
    assert.equal(orc().natural!.swingSeconds, before.swingSeconds, 'nobody else is quicker');
    strong.setBoost(undefined);
    assert.deepEqual(strong.natural, before);
    s.scripts.setSetting('creature:keptbrute', 'aggroRange', 3);
    assert.equal(strong.natural!.aggroRange, 3, 'a changed setting is seen at once');
  });

  test('a setting and the era are read as they now are', async () => {
    let read = (): unknown => undefined;
    const s = scene();
    s.scripts.builtin(
      system('kept-test', ({ settings }) => {
        const mine = settings({
          size: { type: 'number', default: 1, byEra: { ej: 5 }, label: 'Size', help: 'Its size.' },
        });
        read = () => mine.size;
      }),
    );
    await s.scripts.load(null);
    const { engine } = s.scripts;
    assert.equal(read(), 1);
    s.scripts.setSetting('system:kept-test', 'size', 3);
    assert.equal(read(), 3);
    s.scripts.setSetting('system:kept-test', 'size', undefined);
    assert.equal(read(), 1);
    assert.equal(engine.era.atLeast('ej'), false);
    s.world.setEra('ej', { by: 'a test', backup: null });
    assert.equal(read(), 5);
    assert.equal(engine.era.atLeast('ej'), true);
  });

  test('a place is found by kind, map and era', () => {
    const s = scene();
    const rects = [[0, 0, 100, 100]] as const;
    s.world.content = {
      ...s.world.content,
      regions: [
        { name: 'Later', kind: 'dungeon', map: 0, rects, since: 'ej' },
        { name: 'Cave', kind: 'dungeon', map: 0, rects },
        { name: 'Town', map: 0, rects },
      ] as never,
    };
    const at = { map: 0, x: 5, y: 5 };
    assert.equal(placeAt(s.world, at, 'dungeon')?.name, 'Cave');
    assert.equal(placeAt(s.world, at, 'town')?.name, 'Town');
    assert.equal(placeAt(s.world, { ...at, map: 1 }, 'town'), undefined);
    s.world.setEra('ej', { by: 'a test', backup: null });
    assert.equal(placeAt(s.world, at, 'dungeon')?.name, 'Later');
  });
});
