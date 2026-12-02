import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { declareInstance, instancesOf, type Instance } from '@uojs/server/instances';
import { play, teleportFlash } from '@uojs/server/fx';

/**
 * An example of instances (`@uojs/server/instances`): the Sunken Crypt, a
 * dungeon run for a party. A crypt door, placed by staff ("[crypt place"),
 * takes whoever uses it in with their party members near the door, into a
 * crypt of their own: braziers, bones, skeletons that come in waves, and at
 * its far end the Hollow King (examples/creatures/hollow-king.ts, fought as
 * an encounter). Slay him within half an hour and a way out opens beside his
 * throne, with a chest of his treasure for each who is still there.
 *
 * What the instance library does for it, and what this file need not:
 * - six crypts in all, each a copy of its own: a seventh party waits;
 * - each who goes in is taken to the way in, their pets near them with them,
 *   and kept in the crypt (no walking out, no Recall or Gate Travel);
 * - one who leaves the game is kept a place for five minutes; one gone
 *   longer is put out, and finds themselves back by the door as they return;
 * - everything made for a crypt (its braziers, bones, skeletons, the king)
 *   is taken away as it ends;
 * - as it ends (the time up, the last one gone, the scripts read again, or a
 *   restart), everyone is sent back to where they went in.
 *
 * Staff see each crypt open on the panel's World page and end it, or put
 * someone out; in the game, "[instance list", "[instance end <id>".
 *
 * The crypts are laid out on empty ground east of the world's main lands on
 * Felucca. Choose ground empty on your own shard, and the place of the door.
 */

/** What a crypt keeps while it is open: its king, its waves, and whether he has fallen. */
interface Crypt {
  king: number;
  wave: number;
  nextWave: number;
  won: boolean;
}

const SIZE = 30;
const WAVE_EVERY = 45;

declareInstance<Crypt>({
  name: 'sunken crypt',
  title: 'the Sunken Crypt',
  rooms: {
    map: 0,
    origin: { x: 5904, y: 1600 },
    size: { width: SIZE, height: SIZE },
    count: 6,
    gap: 24,
    across: 3,
  },
  entry: { dx: Math.floor(SIZE / 2), dy: SIZE - 4 },
  most: 6,
  lasts: 30 * 60,
  away: 5 * 60,
  build(crypt) {
    // Braziers about the walls, and bones on the floor.
    for (let d = 0; d < SIZE; d += 6)
      for (const [dx, dy] of [
        [d, 0],
        [d, SIZE - 1],
        [0, d],
        [SIZE - 1, d],
      ] as const)
        crypt.create(0x0e31, crypt.spot(dx, dy));
    for (let i = 0; i < 25; i++)
      crypt.create(
        0x0eca + Math.floor(Math.random() * 9),
        crypt.spot(
          2 + Math.floor(Math.random() * (SIZE - 4)),
          2 + Math.floor(Math.random() * (SIZE - 4)),
        ),
      );
    // The king on his throne at the far end; the way out by the way in, for those who would give up.
    const [king] = crypt.spawn('hollow king', crypt.spot(Math.floor(SIZE / 2), 4));
    crypt.exit(crypt.spot(Math.floor(SIZE / 2) + 2, SIZE - 3), { name: 'the way back up' });
    crypt.data.king = king?.serial ?? 0;
    crypt.data.wave = 0;
    crypt.data.nextWave = 20;
    crypt.data.won = false;
  },
  onEnter(crypt, who) {
    who.tell('The crypt door grinds shut behind you. Somewhere ahead, a king stirs.');
    crypt.tell(`${who.name} has come into ${crypt.title}.`);
  },
  onLeave(crypt, who) {
    crypt.tell(`${who?.name ?? 'One of you'} has left the crypt.`);
  },
  onTick(crypt) {
    const elapsed = crypt.timeLeft() === null ? 0 : 30 * 60 - crypt.timeLeft()!;
    if (crypt.data.won) return;
    // Slain: the way out by his throne, a chest for each still here.
    const king = crypt.beings().length > 0 ? kingOf(crypt) : undefined;
    if (crypt.data.king && !king) {
      crypt.data.won = true;
      crypt.tell('The Hollow King is no more. A way out opens beside his throne.');
      const throne = crypt.spot(Math.floor(SIZE / 2), 5);
      crypt.exit(throne, { name: 'the way out', hue: 0x0501 });
      for (const who of crypt.beings()) who.give(0x0e40);
      return;
    }
    // Waves of his guard, ever more, while he lives.
    if (elapsed >= crypt.data.nextWave) {
      crypt.data.wave++;
      crypt.data.nextWave = elapsed + WAVE_EVERY;
      const where = crypt.spot(Math.floor(SIZE / 2), Math.floor(SIZE / 2));
      for (const skeleton of crypt.spawn('skeleton', where, 2 + crypt.data.wave)) {
        const foe = crypt.beings()[0];
        if (foe) skeleton.attack(foe);
      }
      crypt.tell(`The dead stir: wave ${crypt.data.wave}.`);
    }
  },
  onEnd(crypt, why) {
    if (why === 'time' && !crypt.data.won)
      crypt.tell('The crypt floods with black water, and you are swept back up.');
  },
  file: import.meta.url,
});

/** The king, if he is still in the crypt and alive. */
const kingOf = (crypt: Instance<Crypt>): Being | undefined => {
  const king = crypt
    .beings()[0]
    ?.nearby(60)
    .find((one) => one.serial === crypt.data.king);
  return king && !king.dead ? king : undefined;
};

interface Parties {
  membersOf(who: Being): Being[];
}

/** The crypt door: whoever uses it goes in with their party members near the door. */
export const door = item('crypt door', {
  name: 'a crypt door',
  graphic: 0x0675,
  hue: 0x0455,
  reach: 2,
  onUse(thing: Thing, by: Being) {
    const instances = instancesOf(thing.engine);
    if (!instances) return by.tell('The door will not open.');
    if (by.dead) return by.tell('The dead may not go in.');
    const party = (thing.engine.service<Parties>('parties')?.membersOf(by) ?? [by]).filter(
      (one) => one.is(by) || (one.map === by.map && by.distanceTo(one) <= 8 && !one.dead),
    );
    const opened = instances.open('sunken crypt', [by, ...party.filter((one) => !one.is(by))]);
    if ('error' in opened) return by.tell(opened.error);
    play(thing.engine, teleportFlash(), thing);
  },
});

export default system(
  'sunken-crypt',
  ({ engine, shard, store, command }) => {
    command('crypt', {
      access: 'gm',
      usage: 'crypt place | remove',
      help: "places the Sunken Crypt's door where you click, or takes it away",
      run(by, args) {
        const what = args[0]?.toLowerCase();
        if (what === 'remove') {
          const door = shard.thing(store.get<number>('door') ?? 0);
          if (!door) return by.tell('There is no crypt door.');
          door.remove();
          store.delete('door');
          return by.tell('The crypt door is taken away.');
        }
        if (what !== 'place') return by.tell('Say place or remove.');
        by.pickThen(
          (picked) => {
            const spot = picked?.spot;
            if (!spot) return;
            const door = shard.create('crypt door', { map: by.map, ...spot });
            if (!door) return by.tell('The door could not be placed.');
            door.setFixed(true);
            store.set('door', door.serial);
            play(engine, teleportFlash(), door);
            by.tell('The crypt door stands where you clicked.');
          },
          'Where should the crypt door stand?',
          { ground: true },
        );
      },
    });
  },
  'The Sunken Crypt: an example of instances, a dungeon run for a party with the Hollow King at its end.',
);
