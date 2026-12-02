import { item, system, type Being, type Creature, type Thing } from '@uojs/server/scripting';

/**
 * Niporailem the Thief's gold and his spectral armour, from Stygian Abyss on
 * (his powers are his own script's, creatures/monsters/void/niporailem.ts).
 *
 * The pile of gold he throws into the pack of whoever he fights is a
 * hundred stones of it ("Niporailem's Treasure"). Put down on the ground or
 * into anything but its holder's own pack, or a quarter of an hour after it
 * was thrown, it is treasure sand ("To carry the burden of greed!"),
 * twenty-five stones. Treasure sand is not blessed (Publish 61), and falls
 * to the corpse.
 *
 * Offered as "niporailem": `thrown(pile)` (his script calls it), `status()`
 * for the panel and `GET /api/world` (`terMur.niporailem`).
 */

const TREASURE = 0x0eef;
const SAND = 0x11ea;
export const TREASURE_KIND = "niporailem's treasure";
/** How long a thrown pile is gold before it is sand, in seconds. */
const TREASURE_SECONDS = 15 * 60;

/** A pile of Niporailem's gold made treasure sand: lighter, and called so. */
export function toSand(pile: Thing, by?: Being): void {
  if (pile.graphic === SAND || !pile.exists) return;
  pile.engine.setGraphic(pile, SAND);
  pile.set('cliloc', 1112113); // Treasure Sand
  pile.set('weight', 25);
  by?.tellCliloc(1112112); // To carry the burden of greed!
}

const treasure = item(TREASURE_KIND, {
  graphic: TREASURE,
  alsoGraphics: [SAND],
  since: 'sa',
  onCreate(pile) {
    pile.set('cliloc', 1112115); // Niporailem's Treasure
    pile.set('weight', 100);
  },
  onDrop(pile, by) {
    toSand(pile, by);
  },
});

/** The spectral armour he has called up that is still about. */
export function helpersOf(self: Creature): Being[] {
  const serials = (self.data['helpers'] as number[] | undefined) ?? [];
  return self.engine
    .creatures()
    .filter((one) => serials.includes(one.serial) && !one.dead && !one.gone);
}

export interface NiporailemService {
  /** A pile of his gold just thrown: sand a quarter of an hour on. */
  thrown(pile: Thing): void;
  /** Whether he is about, his health, the spectral armour he has called up, and how many of his piles are still gold. */
  status(): unknown;
}

/** Keeps his thrown piles to become sand in time, and makes sand of one put anywhere but its holder's own pack. */
const keeper = system(
  'niporailem',
  ({ engine, shard, store, provide, forbid, every }) => {
    forbid('put', (by, { thing, into }) => {
      if (thing.kind !== TREASURE_KIND || thing.graphic === SAND) return undefined;
      const ownPack =
        !('isPlayer' in into) && by.pack !== undefined && into.serial === by.pack.serial;
      if (!ownPack) toSand(thing, by);
      return undefined;
    });
    const piles = (): Record<string, number> => store.get<Record<string, number>>('piles') ?? {};
    every(30, () => {
      const now = Date.now();
      const kept: Record<string, number> = {};
      for (const [serial, at] of Object.entries(piles())) {
        const pile = shard.thing(Number(serial));
        if (!pile?.exists || pile.graphic === SAND) continue;
        if (now - at >= TREASURE_SECONDS * 1000) toSand(pile);
        else kept[serial] = at;
      }
      store.set('piles', kept);
    });
    provide('niporailem', {
      thrown(pile) {
        store.set('piles', { ...piles(), [String(pile.serial)]: Date.now() });
      },
      status() {
        const him = engine
          .creaturesOfKind((kind) => kind === 'niporailem')
          .find((one) => !one.dead);
        return {
          about: him !== undefined,
          ...(him
            ? {
                map: him.map,
                x: him.x,
                y: him.y,
                hits: him.hits,
                hitsMax: him.hitsMax,
                spectralArmour: helpersOf(him).length,
              }
            : {}),
          goldPiles: Object.keys(piles()).length,
        };
      },
    } satisfies NiporailemService);
  },
  {
    since: 'sa',
    about:
      "Niporailem the Thief's gold, from Stygian Abyss on: the piles he throws become treasure sand a quarter of an hour on, or when put down anywhere but their holder's own pack.",
  },
);

export default [treasure, keeper];
