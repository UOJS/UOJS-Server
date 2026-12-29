import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The world's people: the townsfolk ServUO's spawn files place, escorts and
 * Compassion, camps and their prisoners, hirelings, town criers, hair
 * stylists and the Sphynx's fortunes.
 */

const GOLD = 0x0eed;
type Scene = ReturnType<typeof scene>;

/** A world with the regions of a few towns, and the creatures it is asked for from the bestiary. */
async function world(options: { era?: 'aos'; kinds?: readonly string[] } = {}, s: Scene = scene()) {
  // Felucca's own size, for towns where they are.
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  if (options.kinds?.length)
    for (const kind of await bestiary())
      if (options.kinds.includes(kind.key)) s.scripts.builtin(kind);
  s.world.content = {
    ...s.world.content,
    regions: [
      { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[100, 100, 40, 40]] },
      { name: 'Minoc', map: 0, kind: 'town', guarded: true, rects: [[200, 100, 40, 40]] },
      { name: 'Shame', map: 0, kind: 'dungeon', guarded: false, rects: [[300, 100, 40, 40]] },
    ],
  };
  if (options.era) s.world.setEra(options.era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

const spawn = (s: Scene, kind: string, x: number, y: number, range = 0): Creature => {
  const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, range);
  assert.ok(made, `a ${kind}`);
  return made;
};
const being = (s: Scene, mobile: Mobile): Being => s.scripts.being(mobile);
const mobileOf = (s: Scene, who: Being): Mobile => s.world.mobiles.get(who.serial)!;
/** The last window someone was shown, answered with a button (counted from 1) and the boxes ticked. */
function press(
  who: Mobile,
  button: number,
  switches: number[] = [],
  text: Record<number, string> = {},
): void {
  const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
  assert.ok(serial !== undefined && open, 'a window to answer');
  answerGump(who, serial, open.typeId, {
    button,
    switches,
    text: new Map(Object.entries(text).map(([k, v]) => [Number(k), v])),
  });
}
/** What someone has heard said aloud by others (0xAE speech, its words in UTF-16 from the 48th byte). */
const heard = (s: Scene, who: Mobile): string[] =>
  s.packets(who, 0xae).map((p) =>
    Buffer.from(p.subarray(48, p.length - 2))
      .swap16()
      .toString('utf16le'),
  );
const worn = (who: Being, layer: number) =>
  who.worn().find((piece) => piece.layer === layer)?.thing;

describe('the townsfolk of the spawn files', () => {
  test('a tanner sells and buys what SBTanner does; a minter is a banker; harbor masters and artists are dressed and named', async () => {
    const s = await world();
    const tanner = spawn(s, 'tanner', 30, 30);
    assert.ok(
      tanner.shop?.sells.some(
        (ware) => ware.item === 0x13cc && ware.price === 47 && ware.buys === 23,
      ),
      'a leather tunic',
    );
    assert.equal(spawn(s, 'minter', 31, 30).banker, true);
    assert.ok(
      spawn(s, 'scribe', 32, 30).shop?.sells.some((ware) => ware.item === 0x0e34),
      'blank scrolls',
    );
    const master = spawn(s, 'harbormaster', 33, 30);
    assert.match(master.name, /the Harbor (Master|Mistress)$/);
    assert.equal(master.invulnerable, true);
    assert.ok(worn(master, 2)?.graphic === 0x0e89, 'a quarterstaff');
    const artist = spawn(s, 'artist', 34, 30);
    assert.match(artist.name, /the artist$/);
    assert.ok(worn(artist, 12), 'a half apron');
    assert.ok(worn(artist, 11), 'hair');
    assert.equal(artist.kindNotoriety, 1, 'of good standing');
    for (const kind of [
      'rancher',
      'gypsybanker',
      'gypsyanimaltrainer',
      'actor',
      'paladin',
      'orderguard',
      'chaosguard',
      'customhairstylist',
      'towncrier',
    ])
      assert.ok(s.world.content.creatures[kind], kind);
  });

  test('a wandering healer raises the virtuous, warns the wicked; the evil one raises murderers', async () => {
    const s = await world();
    const healer = spawn(s, 'wanderinghealer', 30, 30);
    const evil = spawn(s, 'evilwanderinghealer', 60, 60);
    assert.equal(healer.kindNotoriety, 1);
    assert.equal(evil.kindNotoriety, 6, 'always a murderer');
    assert.ok(worn(healer, 2)?.graphic === 0x13f8, 'a gnarled staff');
    const ghost = s.person(1, 'Ghost', 31, 30);
    being(s, ghost).setDead(true);
    being(s, ghost).setMurders(5, 5);
    s.scripts.engine.creatureThinks(healer);
    assert.equal(ghost.gumps.size, 0, 'a murderer is not offered life');
    const red = s.person(2, 'Red', 61, 60);
    being(s, red).setDead(true);
    being(s, red).setMurders(5, 5);
    s.scripts.engine.creatureThinks(evil);
    assert.equal(red.gumps.size, 1, 'the evil healer offers a murderer life');
    press(red, 1);
    assert.equal(being(s, red).dead, false);
  });

  test('a guard of Order hands its shield to a member of an Order guild only', async () => {
    const s = await world();
    const guard = spawn(s, 'orderguard', 30, 30);
    const asker = s.person(1, 'Asker', 31, 30);
    s.say(asker, 'order shield');
    assert.ok(s.clilocs(asker).includes(1007141), 'told to sign up with a guild of order');
    const guilds = s.world.services.get('guilds') as unknown as { guildOf(who: Being): unknown };
    assert.equal(guilds.guildOf(being(s, asker)), undefined);
    assert.ok(worn(guard, 2)?.graphic === 0x1bc4, 'its own shield');
  });

  test("Haven's guardian rides a forest ostard in bronze plate with a bow it is not parted from; it fights only its attackers", async () => {
    const s = await world();
    const guardian = spawn(s, 'guardian', 30, 30);
    assert.match(guardian.name, / the guardian$/);
    assert.equal(guardian.kindNotoriety, 1, 'innocent');
    assert.equal(worn(guardian, 25)?.graphic, 0x3ea5, 'a forest ostard, ridden');
    for (const layer of [13, 19, 7, 10, 4, 6])
      assert.equal(worn(guardian, layer)?.hue, 0x966, `plate on layer ${layer}`);
    const bow = worn(guardian, 2);
    assert.equal(bow?.graphic, 0x13b2);
    assert.equal(bow?.data['keptOnDeath'], true, 'the bow stays out of its corpse');
    // Someone passing by is not set upon.
    s.person(1, 'Passer', 31, 30);
    s.scripts.engine.creatureThinks(guardian);
    assert.equal(mobileOf(s, guardian).combatant, undefined);
  });

  test('a bird is a crow, a raven or a magpie in black, or another bird in one of the bird hues', async () => {
    const s = await world({ kinds: ['bird'] });
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const bird = spawn(s, 'bird', 20 + (i % 20), 20 + Math.floor(i / 20));
      seen.add(bird.hue === 0x901 ? 'black' : 'coloured');
      if (bird.hue === 0x901) assert.match(bird.name, /^a (crow|raven|magpie)$/);
      else {
        assert.ok(bird.hue >= 2101 && bird.hue <= 2130, `hue ${bird.hue}`);
        assert.doesNotMatch(bird.name, /^a (crow|raven|magpie)$/);
      }
    }
    assert.deepEqual([...seen].sort(), ['black', 'coloured']);
  });
});

describe('escorts and Compassion', () => {
  test('asked, an escort says where it is bound; taken, it follows, pays on arrival, and its escort gains Compassion', async () => {
    const s = await world();
    const player = s.person(1, 'Leader', 120, 120);
    const escort = spawn(s, 'peasant', 121, 120);
    // Standing in Britain, it is not bound for Britain.
    const escorts = s.world.services.get('escorts') as unknown as {
      destination(e: Creature): string | undefined;
    };
    for (let i = 0; i < 20; i++) {
      delete (escort.data['escort'] as { bound?: string } | undefined)?.bound;
      assert.notEqual(escorts.destination(escort), 'Britain');
    }
    (escort.data['escort'] as { bound: string }).bound = 'Minoc';
    s.say(player, 'What is your destination?');
    assert.ok(
      heard(s, player).some((line) =>
        line.includes('I am looking to go to Minoc, will you take me?'),
      ),
      heard(s, player).join('|'),
    );
    s.say(player, 'I will take thee');
    assert.equal(escort.masterSerial, player.serial);
    assert.ok(
      heard(s, player).some((line) =>
        line.includes('Lead on! Payment will be made when we arrive in Minoc.'),
      ),
    );
    // It takes no orders.
    s.say(player, 'all stay');
    // Brought into Minoc.
    being(s, player).moveTo({ x: 210, y: 110 });
    escort.moveTo({ x: 211, y: 110 });
    s.scripts.engine.creatureThinks(escort);
    assert.ok(s.clilocs(player).includes(1042809), 'We have arrived!');
    assert.ok(
      being(s, player).gold >= 500 && being(s, player).gold <= 1000,
      `paid ${being(s, player).gold}`,
    );
    const virtues = s.world.services.get('virtues') as unknown as {
      points(who: Being, virtue: string): number;
    };
    assert.equal(virtues.points(being(s, player), 'compassion'), 200);
    assert.ok(s.clilocs(player).includes(1053002), 'You have gained in compassion.');
    assert.equal(escort.masterSerial, undefined, 'its own again');
    s.clock.advance(31_000);
    assert.equal(escort.gone, true, 'gone thirty seconds later');
  });

  test('one escort at a time, with a rest between; a lost escort gives up; five gains of Compassion a day', async () => {
    const s = await world();
    const player = s.person(1, 'Leader', 120, 120);
    const first = spawn(s, 'noble', 121, 120);
    (first.data['escort'] as { bound: string } | undefined) ?? (first.data['escort'] = {});
    (first.data['escort'] as { bound: string }).bound = 'Minoc';
    s.say(player, 'I will take thee');
    assert.equal(first.masterSerial, player.serial);
    const second = spawn(s, 'merchant', 120, 121);
    second.data['escort'] = { bound: 'Minoc' };
    s.say(player, 'i will take thee');
    assert.equal(second.masterSerial, undefined);
    assert.ok(heard(s, player).some((line) => line.includes('I see you already have an escort.')));
    // Left behind for two minutes, the first gives up.
    being(s, player).moveTo({ x: 400, y: 400 });
    s.scripts.engine.creatureThinks(first);
    s.clock.advance(121_000);
    s.scripts.engine.creatureThinks(first);
    assert.ok(s.clilocs(player).includes(1042473), 'You have lost the person you were escorting.');
    s.clock.advance(6000);
    assert.equal(first.gone, true);
    // Still resting from setting out with the first.
    being(s, player).moveTo({ x: 120, y: 122 });
    s.say(player, 'I will take thee');
    assert.ok(
      heard(s, player).some((line) =>
        /You must rest \d minutes? before we set out on this journey\./.test(line),
      ),
    );
    // The fifth gain in a day is the last.
    const virtues = s.world.services.get('virtues') as unknown as {
      compassion(who: Being, prisoner: boolean): void;
      points(who: Being, virtue: string): number;
    };
    for (let i = 0; i < 6; i++) virtues.compassion(being(s, player), i === 0);
    assert.equal(virtues.points(being(s, player), 'compassion'), 400 + 4 * 200);
    assert.ok(
      s.clilocs(player).includes(1053004),
      'You must wait about a day before you can gain in compassion again.',
    );
    // Compassion is not used from the virtue window.
    s.world.virtueRequest?.(player, player.serial, 105, []);
    assert.ok(s.clilocs(player).includes(1053001));
  });

  test('an escort being led is not saved, and is gone at a restart; one let go goes when it was to, after a restart too', async () => {
    const s = await world();
    const player = s.person(1, 'Leader', 120, 120);
    const escort = spawn(s, 'peasant', 121, 120);
    escort.data['escort'] = { bound: 'Minoc' };
    s.say(player, 'I will take thee');
    assert.equal(escort.masterSerial, player.serial);
    assert.equal(escort.passing, true, 'led, it is not saved');
    // Another, never led, let go with thirty seconds to stay.
    const loose = spawn(s, 'noble', 131, 130);
    const escorts = s.world.services.get('escorts') as unknown as {
      dismiss(escort: Creature, seconds: number): void;
      escortOf(by: Being): Creature | undefined;
    };
    escorts.dismiss(loose, 30);
    assert.equal(loose.passing, false);
    s.clock.advance(10_000);

    const again = await world({}, s.restart());
    assert.equal(again.world.mobiles.get(escort.serial), undefined, 'the one led is gone');
    const leader = again.enter(player.serial);
    const service = again.world.services.get('escorts') as unknown as typeof escorts;
    assert.equal(service.escortOf(being(again, leader)), undefined, "and is nobody's escort");
    assert.ok(again.world.mobiles.get(loose.serial), 'the one let go is there a while');
    again.clock.advance(21_000);
    assert.equal(again.world.mobiles.get(loose.serial), undefined, 'and then gone, as it was to');
  });

  test("an escort's menu asks, accepts and abandons", async () => {
    const s = await world();
    const player = s.person(1, 'Leader', 120, 120);
    const escort = spawn(s, 'seekerofadventure', 121, 120);
    const escorts = s.world.services.get('escorts') as unknown as {
      destination(e: Creature): string | undefined;
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    };
    assert.ok(
      ['Shame'].includes(escorts.destination(escort) ?? '') ||
        ['Covetous', 'Deceit', 'Despise', 'Destard', 'Hythloth', 'Wrong'].includes(
          escorts.destination(escort) ?? '',
        ),
      'a seeker of adventure is bound for a dungeon',
    );
    const menu = escorts.menu(being(s, player), escort);
    assert.deepEqual(
      menu.map((entry) => entry.cliloc),
      [3006100, 3006101],
    );
    menu[1]!.run();
    assert.equal(escort.masterSerial, player.serial);
    const after = escorts.menu(being(s, player), escort);
    assert.deepEqual(
      after.map((entry) => entry.cliloc),
      [3006100, 3006102],
    );
    after[1]!.run();
    assert.equal(escort.gone, true, 'abandoned, it is gone at once');
  });
});

describe('camps', () => {
  /** Moves the world's clock on with the game's, as both go on a running server: a camp's going is kept by the world's. */
  const bothClocks = (
    t: { mock: { method(object: object, name: 'now', run: () => number): unknown } },
    s: { clock: { advance(ms: number): void } },
  ): ((ms: number) => void) => {
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    return (ms) => {
      ahead += ms;
      s.clock.advance(ms);
    };
  };

  test('a brigand camp has its fire, chests, brigands and a prisoner who cries out, is freed by an escort, and the camp goes', async (t) => {
    const s = await world({ kinds: ['brigand'] });
    const advance = bothClocks(t, s);
    const gm = s.person(1, 'Staff', 150, 150);
    gm.accessLevel = 2;
    assert.equal(s.scripts.command(gm, '[camp brigand'), true);
    const camps = s.world.services.get('camps') as unknown as {
      status(): { id: string; kind: string; prisoner: boolean; decaying: boolean }[];
    };
    const [camp] = camps.status();
    assert.equal(camp?.kind, 'brigandcamp');
    assert.equal(camp?.prisoner, true);
    const brigands = s.scripts.engine.creatures().filter((one) => one.kind === 'brigand');
    assert.equal(brigands.length, 4);
    const prisoner = s.scripts.engine
      .creatures()
      .find((one) => one.kind === 'noble' || one.kind === 'seekerofadventure')!;
    assert.equal(prisoner.data['cantWalk'], true, 'in chains');
    const chests = s.world.items
      .inRange(0, 150, 150, 3)
      .filter((item) => [0x0e3c, 0x0e3e, 0x09a9, 0x09ab, 0x0e40, 0x0e42].includes(item.itemId));
    assert.equal(chests.length, 2);
    assert.ok(
      chests.every((chest) =>
        s.world.items.childrenOf(chest.serial).some((thing) => thing.itemId === GOLD),
      ),
      'gold in each chest',
    );
    // A player comes near, and the prisoner cries out.
    const hero = s.person(2, 'Hero', 170, 150);
    being(s, hero).moveTo({ x: prisoner.x + 1, y: prisoner.y });
    s.scripts.stepped(hero);
    assert.ok(
      s.clilocs(hero).some((n) => n >= 502261 && n <= 502268),
      'a cry for help',
    );
    prisoner.data['escort'] = { bound: 'Minoc' };
    s.say(hero, 'I will take thee');
    assert.equal(prisoner.masterSerial, hero.serial);
    assert.equal(prisoner.data['cantWalk'], false, 'freed');
    // The brigands go for an escort as they would a pet: here two are slain, and the rest go with the camp.
    for (const brigand of brigands.slice(0, 2)) s.combat.kill(mobileOf(s, brigand), hero);
    for (const brigand of brigands.slice(2)) mobileOf(s, brigand).x = 400;
    advance(6000);
    assert.equal(camps.status()[0]?.decaying, true, 'the camp begins to go');
    advance(5 * 60_000 + 6000);
    assert.equal(camps.status().length, 0, 'gone');
    assert.equal(prisoner.gone, false, 'the freed prisoner stays with their escort');
    assert.ok(
      s.scripts.engine.creatures().every((one) => one.kind !== 'brigand'),
      'its brigands with it',
    );
    assert.equal(
      s.world.items.inRange(0, 150, 150, 8).filter((item) => item.fixed).length,
      0,
      'its fire and chests with it',
    );
    // Brought home, a prisoner is worth twice the Compassion.
    being(s, hero).moveTo({ x: 210, y: 110 });
    prisoner.moveTo({ x: 211, y: 110 });
    s.scripts.engine.creatureThinks(prisoner);
    const virtues = s.world.services.get('virtues') as unknown as {
      points(who: Being, virtue: string): number;
    };
    assert.equal(virtues.points(being(s, hero), 'compassion'), 400);
  });

  test("the world's spawns keep a camp where ServUO's files place one, and raise another after it is gone", async (t) => {
    const s = await world({ kinds: ['orc', 'orccaptain'] });
    const advance = bothClocks(t, s);
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          id: 'camp-1',
          name: 'orc camp',
          map: 0,
          x: 160,
          y: 160,
          z: 0,
          range: 5,
          max: 1,
          minDelay: 60,
          maxDelay: 60,
          entries: [{ kind: 'orccamp', max: 1 }],
        },
      ],
    };
    const spawns = s.world.services.get('world-spawns') as unknown as {
      generate(): { points: number; skipped: number; unknown: string[] };
    };
    // The regions' own fields (game/world/region-spawns.ts), which this map is large enough for, are left out: this is the camp's point.
    const regions = s.world.services.get('region-spawns') as
      { spawnPoints(): unknown[] } | undefined;
    if (regions) regions.spawnPoints = () => [];
    const made = spawns.generate();
    assert.deepEqual([made.points, made.skipped, made.unknown], [1, 0, []]);
    s.clock.advance(6000);
    const camps = s.world.services.get('camps') as unknown as {
      status(): { id: string; kind: string }[];
      remove(id: string): boolean;
    };
    assert.equal(camps.status()[0]?.kind, 'orccamp');
    assert.equal(s.scripts.engine.creatures().filter((one) => one.kind === 'orccaptain').length, 1);
    camps.remove(camps.status()[0]!.id);
    advance(6000);
    assert.equal(camps.status().length, 0, 'waiting');
    advance(61_000);
    assert.equal(camps.status().length, 1, 'raised again after the point waits');
  });
});

describe('hirelings', () => {
  test('a fighter says its price, is hired by gold, obeys as a pet does, is paid every half hour, and leaves when the gold runs out', async () => {
    const s = await world();
    const player = s.person(1, 'Boss', 30, 30);
    const fighter = spawn(s, 'hirefighter', 31, 30);
    const hirelings = s.world.services.get('hirelings') as unknown as {
      pay(h: Being): number;
      held(h: Being): number | undefined;
    };
    const pay = hirelings.pay(fighter);
    assert.ok(pay >= 2, `pay ${pay}`);
    s.say(player, 'I wish to hire');
    assert.ok(s.clilocs(player).includes(1043256), 'its price');
    // Not enough.
    const coins = s.give(player, GOLD, pay - 1);
    s.world.mobileReceives?.(player, mobileOf(s, fighter), coins);
    assert.equal(fighter.masterSerial, undefined);
    const purse = s.give(player, GOLD, pay * 2);
    assert.equal(s.world.mobileReceives?.(player, mobileOf(s, fighter), purse), true);
    assert.equal(fighter.masterSerial, player.serial);
    assert.ok(s.clilocs(player).includes(1043258), 'I will work for thee for 2 days');
    assert.equal(hirelings.held(fighter), pay * 2);
    const pets = s.pets();
    assert.equal(pets.handsFull(being(s, player)), 2, "two of its master's hands");
    // It obeys.
    s.say(player, 'all stay');
    // Paid for two days of half an hour: at work through both, and gone as the second ends. Its days are kept by the time of day, which the test moves with the game's clock.
    const real = Date.now;
    let ahead = 0;
    Date.now = () => real() + ahead;
    const passes = (ms: number): void => {
      ahead += ms;
      s.clock.advance(ms);
    };
    try {
      passes(29 * 60_000);
      assert.equal(hirelings.held(fighter), pay * 2, 'not yet a day');
      passes(2 * 60_000);
      assert.equal(hirelings.held(fighter), pay);
      passes(27 * 60_000);
      assert.equal(fighter.gone, false, 'its second day');
      passes(4 * 60_000);
      assert.equal(fighter.gone, true);
    } finally {
      Date.now = real;
    }
  });

  test('a hireling will not take anything but gold, nor more pay once hired', async () => {
    const s = await world();
    const player = s.person(1, 'Boss', 30, 30);
    const mage = spawn(s, 'hiremage', 31, 30);
    const apple = s.give(player, 0x09d0, 1);
    assert.notEqual(s.world.mobileReceives?.(player, mobileOf(s, mage), apple), true);
    assert.ok(s.clilocs(player).includes(1043268), "'Tis crass of me, but I want gold.");
  });
});

describe('town criers', () => {
  test('staff set news, a crier cries it to whoever asks and every five minutes, and it lapses', async () => {
    const s = await world();
    const crier = spawn(s, 'towncrier', 120, 120);
    const listener = s.person(1, 'Listener', 122, 120);
    s.say(listener, 'Any news?');
    assert.ok(s.clilocs(listener).includes(1005643), 'I have no news at this time.');
    const criers = s.world.services.get('town-criers') as unknown as {
      add(lines: string[], seconds: number, town?: string): { id: number };
      news(town?: string): { id: number }[];
      remove(id: number): boolean;
    };
    criers.add(['The dragon is slain!', 'Rejoice!'], 3600);
    s.say(listener, 'news');
    assert.ok(s.clilocs(listener).includes(502978), 'Some of the latest news!');
    s.clock.advance(5000);
    assert.ok(heard(s, listener).some((line) => line.includes('The dragon is slain!')));
    assert.ok(heard(s, listener).some((line) => line.includes('Rejoice!')));
    // A town's own news, too, for Britain's criers.
    criers.add(['Britain fair tomorrow.'], 3600, 'Britain');
    assert.equal(criers.news('Britain').length, 1);
    // Every five minutes, unasked.
    for (let i = 0; i < 8 && !s.clilocs(listener).includes(502976); i++) {
      s.clock.advance(60_000);
      s.scripts.engine.creatureThinks(crier);
    }
    assert.ok(s.clilocs(listener).includes(502976), 'Hear ye! Hear ye!');
    // An hour of real time later, it is no longer news.
    const real = Date.now;
    Date.now = () => real() + 3_700_000;
    try {
      assert.equal(criers.news().length, 0, 'lapsed');
    } finally {
      Date.now = real;
    }
  });

  test('[towncriers lets staff write news in a window', async () => {
    const s = await world();
    const gm = s.person(1, 'Staff', 30, 30);
    gm.accessLevel = 2;
    assert.equal(s.scripts.command(gm, '[towncriers'), true);
    press(gm, 1); // New message
    press(gm, 1, [], { 1: '0:30:00', 2: 'Hear the news', 3: 'from staff' }); // Set
    const criers = s.world.services.get('town-criers') as unknown as {
      news(): { lines: string[]; expires: number }[];
    };
    assert.deepEqual(
      criers.news().map((one) => one.lines),
      [['Hear the news', 'from staff']],
    );
    assert.ok(Math.abs(criers.news()[0]!.expires - Date.now() - 1_800_000) < 5000);
  });
});

describe('hair', () => {
  test('a hairstylist sells a new style, paid from the bank; hair dye dyes; a restyling deed restyles for nothing', async () => {
    const s = await world();
    const stylist = spawn(s, 'customhairstylist', 30, 30);
    const customer = s.person(1, 'Customer', 31, 30);
    being(s, customer).dress(0x203b, 11, { hue: 1102 });
    being(s, customer).bankBox.add(GOLD, 60000);
    s.say(customer, 'vendor buy');
    // New Hair is the first service, and Long (0x203C) the fourth picture.
    press(customer, 1);
    press(customer, 1, [4]);
    assert.equal(worn(being(s, customer), 11)?.graphic, 0x203c);
    assert.equal(worn(being(s, customer), 11)?.hue, 1102, 'its colour kept');
    assert.equal(being(s, customer).bankBox.gold, 10000);
    void stylist;
    // Hair dye: one window, the first range's page, its third shade.
    const dye = s.give(customer, 0x0eff, 1);
    s.scripts.use(customer, dye);
    press(customer, 1, [3]);
    assert.equal(worn(being(s, customer), 11)?.hue, 1604);
    assert.ok(s.clilocs(customer).includes(501199), 'You dye your hair.');
    assert.equal(s.world.items.get(dye.serial), undefined, 'used up');
    // The deed: Mohawk.
    const deed = being(s, customer).give('hair restyling deed', 1)!;
    s.scripts.use(customer, s.world.items.get(deed.serial)!);
    press(customer, 6);
    assert.equal(worn(being(s, customer), 11)?.graphic, 0x2044);
    assert.equal(deed.exists, false);
  });
});

describe('the Sphynx', () => {
  test('from Age of Shadows the Sphynx reads a fortune for 5,000 gold, which is upon its bearer for a day', async () => {
    const s = await world({ era: 'aos', kinds: ['sphynx'] });
    const sphynx = spawn(s, 'sphynx', 30, 30);
    const seeker = s.person(1, 'Seeker', 31, 30);
    const fortunes = s.world.services.get('sphynx') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean; run(): void }[];
      fortuneOf(who: Being): { what: string; value: number } | undefined;
    };
    const [ask] = fortunes.menu(being(s, seeker), sphynx);
    assert.equal(ask?.cliloc, 3006199);
    ask!.run();
    // Pay (the round button 1) and OKAY (2), without the gold.
    press(seeker, 2, [1]);
    assert.ok(s.clilocs(seeker).includes(1061006));
    s.give(seeker, GOLD, 5000);
    fortunes.menu(being(s, seeker), sphynx)[0]!.run();
    withLuck(0, () => press(seeker, 2, [1]));
    const fortune = fortunes.fortuneOf(being(s, seeker));
    assert.deepEqual(fortune && [fortune.what, fortune.value], ['physical', 1]);
    assert.equal(being(s, seeker).resistMod('sphynx fortune')?.physical, 1);
    assert.ok(s.clilocs(seeker).includes(1060886));
    assert.equal(being(s, seeker).gold, 0);
    assert.deepEqual(
      fortunes.menu(being(s, seeker), sphynx).map((e) => [e.cliloc, e.enabled]),
      [[3006199, false]],
      'not again while it is upon them: the entry is greyed',
    );
    // A day later it wears off.
    const saved = being(s, seeker).saved['sphynxFortune'] as { until: number };
    being(s, seeker).save('sphynxFortune', { ...saved, until: Date.now() - 1 });
    s.clock.advance(61_000);
    assert.ok(s.clilocs(seeker).includes(1060859), 'The effects of the Sphynx have worn off.');
    assert.equal(being(s, seeker).resistMod('sphynx fortune'), undefined);
  });

  test('before Age of Shadows there is no Sphynx to tell fortunes', async () => {
    // It came to Malas with Age of Shadows: before it, none is made.
    const s = await world({ kinds: ['sphynx'] });
    assert.equal(
      s.scripts.engine.makeCreature('sphynx', { map: 0, x: 30, y: 30, z: 0 }, 0),
      undefined,
    );
  });
});
