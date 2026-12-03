import { item, system, type Thing } from '@uojs/server/scripting';
import { deliver, mlQuest, mlStarter } from './_ml-quests.ts';

/**
 * Lord Denthe's journal and "Last Words" (1073046), of Mondain's Legacy: a
 * blood-stained journal (1073240) lies in the Prism of Light, where the
 * spawn files keep it on Felucca and Trammel (6526, 122, -20, within six
 * tiles), one at a time, laid again thirty to forty days after it is taken.
 * Used from the pack it offers the quest (1074650; refused 1074651): to
 * bring it to Verity, the librarian of Britain (1074652), who gives a large
 * treasure bag for it (1074653, 1072706). Once it is in a pack it crumbles in
 * an hour if it is not delivered (the quest machinery's lifespan, ml-quests.ts).
 *
 * It is laid while the Prism of Light is open (game/features/ml-dungeons/), as its
 * crystals are.
 */

const JOURNAL = 'denthes journal';
const POINT_KIND = 'denthesjournal';
const PRISM = 'prismOfLight';

mlQuest({
  key: 'last words',
  title: 1073046, // Last Words
  description: 1074650,
  refuse: 1074651,
  uncomplete: 1074652,
  complete: 1074653,
  objectives: [deliver(JOURNAL, "lord denthe's journal", 1, 'verity', 'Verity (Britain)')],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});
mlStarter(JOURNAL, { quests: ['last words'], lifespan: 3600 });

interface MlDungeons {
  isOpen(dungeon: string): boolean;
}

const roll = (least: number, most: number): number =>
  least + Math.floor(Math.random() * (most - least + 1));

const journals = system(
  'denthes-journal',
  ({ engine, shard, store, every }) => {
    /** The journal laid at each point, by the point's id. */
    const laid = (): Record<string, number> => store.get<Record<string, number>>('laid') ?? {};
    /**
     * When the next journal is due at each point whose journal was taken, in the engine's seconds:
     * kept with the journals laid, so a restart does not lay a new one before its time.
     */
    const due = (): Record<string, number> => store.get<Record<string, number>>('due') ?? {};
    every(60, () => {
      if (!engine.era.atLeast('ml')) return;
      if (engine.service<MlDungeons>('ml-dungeons')?.isOpen(PRISM) === false) return;
      const now = engine.now();
      const lying = { ...laid() };
      const next = { ...due() };
      let changed = false;
      for (const point of engine.spawnPoints()) {
        if (!point.entries.some((entry) => entry.kind.toLowerCase() === POINT_KIND)) continue;
        if (!engine.maps().some((map) => map.id === point.map)) continue;
        const serial = lying[point.id];
        const journal: Thing | undefined = serial === undefined ? undefined : shard.thing(serial);
        // Still lying where it was laid: nothing to do.
        if (journal?.exists && journal.spot && !journal.holder) continue;
        if (serial !== undefined) {
          delete lying[point.id];
          changed = true;
          next[point.id] = now + roll(point.minDelay, point.maxDelay);
          continue;
        }
        const at = next[point.id];
        if (at !== undefined && at > now) continue;
        const range = Math.max(0, point.range);
        const x = point.x + roll(-range, range);
        const y = point.y + roll(-range, range);
        const z = engine.standableZ({ map: point.map, x, y }) ?? point.z;
        const made = shard.create(JOURNAL, { map: point.map, x, y, z });
        if (!made) continue;
        lying[point.id] = made.serial;
        changed = true;
        delete next[point.id];
      }
      if (!changed) return;
      store.set('laid', lying);
      store.set('due', next);
    });
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's Lord Denthe's journal, laid in the Prism of Light, which starts Last Words: brought to Verity of Britain for a large treasure bag.",
  },
);

export default [
  journals,
  item(JOURNAL, {
    graphic: 0x0ff2,
    since: 'ml',
    onCreate: (journal) => journal.set('cliloc', 1073240), // Lord Denthe's Journal
  }),
];
