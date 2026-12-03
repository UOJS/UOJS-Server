import { system, type Being, type Creature } from '@uojs/server/scripting';
import {
  COMMONS_BOUNDS,
  COMMONS_MAP,
  COMMONS_PEOPLE,
  COMMONS_REGION,
  DECORATION_GONE,
  inCommons,
  type CommonsStatus,
} from './_data.ts';

/**
 * Britain Commons, from Endless Journey on (Publish 99, 5 April 2018): the
 * open square south-east of the First Bank of Britain on Trammel, which the
 * era's map draws (_data.ts says what is there). This system:
 *
 * - marks it out as a region, "Britain Commons", inside Britain's own (so
 *   guarded, and a town, as Britain is): `being.in('Britain Commons')`;
 * - places its people, each kept where it stands and unable to walk: the
 *   banker at the hall's desk and the stable master by the stable's hitching
 *   post. They are placed at once in a world of the era with Trammel open,
 *   and by "[britaincommons place", the panel or the API; "remove" takes them
 *   away;
 * - says which places of the decoration of before the hall was built over on
 *   Trammel (`decorationGone`, asked by game/world/decoration.ts), which are not
 *   decorated there from the era and are taken away as the decoration is
 *   asked again. Felucca keeps them, with its buildings.
 *
 * The forge and anvil by the ore carts, the statue and the stable's fittings
 * are the map's own: a smith works at them as at any forge and anvil
 * (game/crafting/crafting.ts finds the map's fixtures). The pub is the tavern beside it,
 * whose people Britain had already.
 *
 * Offered as "britain-commons".
 */

export interface BritainCommons {
  /** Whether a spot is in the Commons. */
  inCommons(at: { map: number; x: number; y: number }): boolean;
  /** Whether a place of a decoration file is gone on a map in the world's era (game/world/decoration.ts asks). */
  decorationGone(file: string, map: number, x: number, y: number): boolean;
  place(): number;
  remove(): number;
  status(): CommonsStatus;
  staff(action: string): string | { error: string };
}

interface Placed {
  spawners: number[];
}

const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');

export default system(
  'britain-commons',
  ({ engine, shard, store, provide, command, after, every, onSpawn, region }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    const trammelOpen = (): boolean =>
      engine.maps().some((map) => map.id === COMMONS_MAP && map.open);
    const ofEra = (): boolean => ej() && trammelOpen();
    const placed = (): Placed | undefined => store.get<Placed>('placed');

    if (ej())
      region(COMMONS_REGION, COMMONS_BOUNDS, {
        map: COMMONS_MAP,
      });

    /** One of the Commons' people standing now, by its key. */
    const personOf = (key: string): Being | undefined =>
      shard.everyone().find((who) => !who.isPlayer && who.data['britainCommons'] === key);

    /** Whether staff took the people away: kept, so that nothing places them again until staff do. */
    const removedByStaff = (): boolean => store.get<boolean>('removed') === true;

    function place(): number {
      if (placed() || !ofEra()) return 0;
      store.delete('removed');
      const spawners = COMMONS_PEOPLE.map(
        (person) =>
          engine.addSpawner({
            kind: person.kind,
            count: 1,
            map: COMMONS_MAP,
            x: person.x,
            y: person.y,
            z: person.z,
            range: 0,
            respawnSeconds: 60,
          }).id,
      );
      store.set('placed', { spawners } satisfies Placed);
      shard.emit('placed', { made: spawners.length });
      return spawners.length;
    }

    function remove(): number {
      let taken = 0;
      for (const id of placed()?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      for (const person of COMMONS_PEOPLE) {
        const left = personOf(person.key);
        if (left && !left.isPlayer) [taken] = [taken + 1, engine.remove(left)];
      }
      const was = placed();
      store.delete('placed');
      store.set('removed', true);
      if (was) shard.emit('removed', { taken });
      return taken;
    }

    // Each comes to stand where it is put, facing as it should, and stays.
    onSpawn((creature: Creature) => {
      if (!ofEra() || !inCommons(creature)) return;
      const person = COMMONS_PEOPLE.find(
        (one) =>
          bare(one.kind) === bare(creature.kind) && one.x === creature.x && one.y === creature.y,
      );
      if (!person) return;
      creature.data['cantWalk'] = true;
      creature.data['britainCommons'] = person.key;
      creature.face(person.facing);
    });

    function decorationGone(file: string, map: number, x: number, y: number): boolean {
      return (
        ej() &&
        map === COMMONS_MAP &&
        DECORATION_GONE.some((one) => one.file === file && one.x === x && one.y === y)
      );
    }

    function status(): CommonsStatus {
      return {
        era: ofEra(),
        placed: placed() !== undefined,
        removed: removedByStaff(),
        map: COMMONS_MAP,
        region: COMMONS_REGION,
        bounds: COMMONS_BOUNDS,
        people: COMMONS_PEOPLE.map((person) => {
          const who = personOf(person.key);
          return {
            key: person.key,
            kind: person.kind,
            x: person.x,
            y: person.y,
            z: person.z,
            serial: who?.serial ?? null,
            standing: who !== undefined,
          };
        }),
        decorationGone: ej() ? DECORATION_GONE.length : 0,
      };
    }

    function staff(action: string): string | { error: string } {
      if (action === 'place') {
        if (!ofEra())
          return { error: 'Britain Commons is of Endless Journey on, and on Trammel: not here.' };
        if (placed()) return 'The Commons’ people are placed already.';
        return `Placed the Commons’ people: ${place()} spawners.`;
      }
      if (action === 'remove') return `Took away the Commons’ people: ${remove()} things.`;
      return { error: `There is no "${action}": place or remove.` };
    }

    command('britaincommons', {
      access: 'admin',
      usage: 'britaincommons [place | remove | status]',
      help: "places Britain Commons' banker and stable master on Trammel; remove takes them away; status says how it stands",
      run(by, args) {
        const action = args[0] ?? 'status';
        if (action === 'status') {
          const s = status();
          return by.tell(
            `Britain Commons: ${s.era ? 'of the era' : 'not of the era'}; ${s.placed ? 'placed' : 'not placed'}; ${s.people.filter((one) => one.standing).length} of ${s.people.length} people standing.`,
          );
        }
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    // Of themselves the people are placed at a start, and as Trammel opens, unless staff took them away.
    if (ofEra()) after(1, () => void (removedByStaff() || place()));
    // Trammel opened while the shard runs: its Commons' people come within a minute.
    let wasOfEra = ofEra();
    every(60, () => {
      const now = ofEra();
      if (now && !wasOfEra && !removedByStaff()) place();
      wasOfEra = now;
    });

    provide('britain-commons', {
      inCommons,
      decorationGone,
      place,
      remove,
      status,
      staff,
    } satisfies BritainCommons);
  },
  {
    about:
      'Britain Commons, from Endless Journey (Publish 99): the open square of Trammel Britain south-east of the First Bank, marked out as a region inside Britain, its banker at the hall’s desk and stable master by the hitching post, standing still, and the decoration of before that its hall was built over taken away on Trammel.',
    since: 'ej',
  },
);
