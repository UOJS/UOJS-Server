import { creature, system } from '@uojs/server/scripting';
import { mlQuest, mlQuester, obtain } from '../../quests/_ml-quests.ts';
import { look } from '../../people/_giver.ts';

/**
 * "A Dish Best Served Cold" (1072372), the blackrock stew recipe quest of
 * High Seas' Publish 69 (16 December 2010): "The Ophidians are attempting to
 * discover the secret to the Bane Chosen's Blackrock Stew! ... Allies of the
 * Ophidians are needed to help with the research, you may find the Ophidian
 * cook in the ancient temple in the northern desert of the Lost Lands."
 *
 * Salis the Ophidian Cook stands there, at 5768,2610,46 on Trammel and on
 * Felucca, put there by a spawner of each once the world is of High Seas.
 * She asks, on the quest engine of Mondain's Legacy (quests/ml-quests.ts),
 * for the arms of a Terathan Avenger (which one avenger in four carries), a
 * bowl of rotworm stew and five small pieces of blackrock, and gives for them
 * the recipe scroll of the blackrock stew (604, "Recipe for blackrock stew",
 * 1150043). It is done once.
 *
 * What the stew is for, the bane dragon's power, is the bane dragon's own and
 * not built here.
 *
 * Taken away by staff (`remove`, "[salis remove"), she stays away, over
 * restarts too, until staff place her again.
 *
 * Offered as "dish-best-served-cold" (`place`, `remove`, `placed`, `removed`); told:
 * dish-best-served-cold.placed, .removed.
 */

const KEY = 'a dish best served cold';
const BLACKROCK_STEW = 604;
/** Where she stands, on each facet that has the Lost Lands. */
const SALIS_AT = { x: 5768, y: 2610, z: 46 };
const FACETS = [1, 0] as const;

mlQuest({
  key: KEY,
  title: 1072372, // A Dish Best Served Cold
  description: 1150011, // Obtain a bowl of rotworm stew, five small pieces of blackrock, and the arms of a Terathan Avenger ...
  refuse: 1150012, // As-s-s you wish, ally. ...
  uncomplete: 1150013, // Have you retrieved the ingredients-s-s? ...
  complete: 1150014, // *** Salis takes the ingredients and slithers to the table to experiment. ...
  objectives: [
    obtain('terathan avenger arms', 'Terathan Avenger Arms', 1, { image: 0x1b9d }),
    obtain('bowl of rotworm stew', 'Bowl of Rotworm Stew', 1, { image: 0x2dba }),
    obtain('small pieceof blackrock', 'Small Pieces of Blackrock', 5, {
      image: 0x0f28,
      hue: 1175,
    }),
  ],
  rewards: [
    {
      name: 1150043, // Recipe for blackrock stew
      give(who) {
        const scroll = who.give('recipe scroll', 1) ?? who.drop('recipe scroll', 1);
        scroll?.set('recipe', BLACKROCK_STEW);
        who.tellCliloc(1074360, undefined, { args: '#1150043' }); // You receive a reward: ~1_REWARD~
      },
    },
  ],
  doneOnce: true,
  since: 'hs',
});

mlQuester('salis', { quests: [KEY], since: 'hs' });

export interface DishBestServedCold {
  /** Puts Salis's spawners where she stands, if they are not there, and lifts a staff removal: how many were put. */
  place(): number;
  /** Takes them away, and her with them, until staff place her again (kept over restarts): how many spawners were taken. */
  remove(): number;
  placed(): boolean;
  /** Whether staff have taken her away, so that the world does not put her back. */
  removed(): boolean;
}

const salisSystem = system(
  'dish-best-served-cold',
  ({ engine, shard, store, provide, after, every, command }) => {
    const ofEra = (): boolean => engine.era.atLeast('hs');
    const open = (id: number): boolean => engine.maps().some((one) => one.id === id && one.open);
    const spawners = (): number[] | undefined => store.get<number[]>('spawners');
    /** Taken away by staff: not put back by the world until staff place her again. Kept over restarts. */
    const removed = (): boolean => store.get<boolean>('removed') === true;
    const setRemoved = (on: boolean): void =>
      on ? store.set('removed', true) : store.delete('removed');

    /** Puts her spawners where she stands; `byStaff` also lifts a staff removal. */
    function place(byStaff = false): number {
      if (!ofEra()) return 0;
      if (byStaff) setRemoved(false);
      if (removed() || spawners()) return 0;
      const made = FACETS.filter(open).map(
        (map) =>
          engine.addSpawner({
            kind: 'salis',
            count: 1,
            map,
            ...SALIS_AT,
            range: 0,
            respawnSeconds: 60,
          }).id,
      );
      if (made.length === 0) return 0;
      store.set('spawners', made);
      shard.emit('placed', { spawners: made.length });
      return made.length;
    }

    function remove(): number {
      setRemoved(true);
      const was = spawners();
      if (!was) return 0;
      let taken = 0;
      for (const id of was) if (engine.removeSpawner(id)) taken++;
      store.delete('spawners');
      shard.emit('removed', { spawners: taken });
      return taken;
    }

    after(1, () => void place());
    every(60, () => void place());

    command('salis', {
      access: 'admin',
      usage: 'salis [place | remove]',
      help: "puts the spawners of Salis the Ophidian Cook in the Lost Lands' temple (Trammel and Felucca); with remove takes them away until placed again; alone says where they are",
      run(by, args) {
        const [what] = args;
        if (what === 'place') return by.tell(`Placed ${place(true)} spawners of Salis.`);
        if (what === 'remove') return by.tell(`Took away ${remove()} spawners of Salis.`);
        const ids = spawners();
        return by.tell(
          ids
            ? `Salis's spawners: ${ids.join(', ')}.`
            : removed()
              ? 'Salis was taken away by staff; "[salis place" puts her back.'
              : 'Salis has no spawners in this world.',
        );
      },
    });

    provide('dish-best-served-cold', {
      place: () => place(true),
      remove,
      placed: () => spawners() !== undefined,
      removed,
    } satisfies DishBestServedCold);
  },
  {
    about:
      'Salis the Ophidian Cook in the Lost Lands, and her quest "A Dish Best Served Cold" (Publish 69): the blackrock stew recipe.',
    since: 'hs',
  },
);

/** Salis, the Ophidian Cook. */
const salis = creature(
  'salis',
  look({
    name: 'Salis',
    title: 'the Ophidian Cook',
    body: 87,
    stats: [100, 100, 25],
    stands: true,
    since: 'hs',
  }),
);

export default [salisSystem, salis];
