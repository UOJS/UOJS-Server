import { system, type Being, type Engine, type EraKey, type Spot } from '@uojs/server/scripting';

/**
 * Teleporters, from the content folder's teleporters.json: the
 * stairs into and out of dungeons, and the ways between facets (into Doom,
 * and the rest).
 *
 * A player who steps onto one (within twelve of its height) is taken at once
 * to where it leads, with the pets standing by them. Creatures are not
 * taken, nor from Mondain's Legacy a player dragging something ("You cannot
 * teleport while dragging an object."). One that leads to a map the world
 * does not have, or whose era has not come, does nothing; nor does one that
 * came with a later expansion than the world's era (Mondain's Legacy's
 * dungeons), asked at every step, since the era may change while the world
 * runs.
 *
 * The way down into Khaldun on Trammel, from the camp before it, is Endless
 * Journey's (the Treasures of Khaldun's, Publish 101).
 *
 * Some are a dungeon's way in where going in asks something of whoever
 * steps on it (Blighted Grove's bone machete), or that the dungeon be open
 * (Sanctuary's, the Painted Caves'). Those do nothing until that dungeon's
 * script says who may pass (`guardEntrance`: game/features/ml-dungeons/index.ts).
 */
interface Pets {
  bringAlong(master: Being, from: Spot): void;
}

export interface Teleporters {
  /** Opens the teleporters that are a dungeon's way in (by the dungeon's name) to whoever `mayPass` lets through; telling those it stops why is `mayPass`'s to do. */
  guardEntrance(dungeon: string, mayPass: (who: Being) => boolean): void;
}

type Pad = ReturnType<Engine['teleporters']>[number];

/**
 * Ways of a later era than the content says: the way down into Khaldun on
 * Trammel from the camp before it, opened with Endless Journey's Treasures of
 * Khaldun (Publish 101), before which Trammel's Khaldun stood shut.
 */
const laterThanItsData = (pad: Pad): EraKey | undefined =>
  pad.from.map === 1 && pad.from.y === 3787 && pad.from.x >= 6011 && pad.from.x <= 6014
    ? 'ej'
    : undefined;

export default system(
  'teleporters',
  ({ engine, use, provide, onArrive }) => {
    /** Each teleporter by its map and tile; a tile may have more than one, at different heights. */
    let indexed: ReadonlyMap<string, readonly Pad[]> | undefined;
    const index = (): ReadonlyMap<string, readonly Pad[]> => {
      if (indexed) return indexed;
      const built = new Map<string, Pad[]>();
      for (const one of engine.teleporters()) {
        const key = `${one.from.map},${one.from.x},${one.from.y}`;
        built.set(key, [...(built.get(key) ?? []), one]);
      }
      return (indexed = built);
    };
    const entrances = new Map<string, (who: Being) => boolean>();

    onArrive((who) => {
      if (!who.isPlayer) return;
      const here = index().get(`${who.map},${who.x},${who.y}`);
      const found = here?.find(
        (one) =>
          Math.abs(one.from.z - who.z) <= 12 &&
          (one.since === undefined || engine.era.atLeast(one.since)) &&
          (laterThanItsData(one) === undefined || engine.era.atLeast(laterThanItsData(one)!)) &&
          (one.until === undefined || !engine.era.atLeast(one.until)),
      );
      if (!found) return;
      // No teleporter takes one carrying a trade order (game/features/city-loyalty/city-trades.ts).
      if (engine.service<{ carrying(who: Being): boolean }>('city-trades')?.carrying(who)) return;
      if (found.requires !== undefined) {
        const mayPass = entrances.get(found.requires);
        if (!mayPass?.(who)) return;
      }
      // Nor, from Mondain's Legacy, one dragging something.
      if (who.carrying && engine.era.atLeast('ml')) return who.tellCliloc(1071955); // You cannot teleport while dragging an object.
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (!engine.teleport(who, found.to)) return;
      use<Pets>('pets')?.bringAlong(who, from);
    });

    provide('teleporters', {
      guardEntrance: (dungeon, mayPass) => {
        entrances.set(dungeon, mayPass);
      },
    } satisfies Teleporters);
  },
  'Teleporters: dungeon stairs and the ways between facets, from the content folder, taking a player who steps on one where it leads.',
);
