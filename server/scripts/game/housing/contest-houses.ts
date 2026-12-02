import { system, type Thing } from '@uojs/server/scripting';
import {
  CONTEST_HOUSES,
  SIGN,
  SIGN_HANGER,
  SIGN_POST,
  contestHouseOf,
  isContestTeleporter,
  signSpotOf,
  type ContestKind,
} from './_contest-houses.ts';

/**
 * Endless Journey's contest castles and keeps (_contest-houses.ts has the
 * thirty-three designs), placed from the house placement tool's Classic
 * Houses as any classic house is (houses.ts), and to be had in place of a
 * keep or castle with "Securely Replace This House".
 *
 * What a design's multi marks as no part of its fixed structure is made as
 * it stands when the house is raised, and goes with the house: its doors
 * (the later expansions' among them, game/world's door families), its house
 * teleporters, each leading to the other of its look (house-design.ts has
 * what they do), and its other fittings, fixed in place. Its sign hangs from
 * a hanger at the south-west corner of its front, over a post where the
 * design wants one.
 *
 * The placement tool lists only the designs the world's client files have
 * (a client of 2018 has the first; one of late 2019 has them all); the rest
 * are left out of the list, and the panel says which.
 *
 * Offered as "contest-houses": `founded(house)` for the houses system, and
 * `status()` for the API.
 */

export interface ContestHousesStatus {
  /** Whether the world's era has them (from Endless Journey). */
  open: boolean;
  designs: {
    multi: number;
    name: string;
    kind: ContestKind;
    cost: number;
    publish: string;
    /** Whether the world's client files have it. */
    known: boolean;
    /** How many stand. */
    standing: number;
  }[];
}

export interface ContestHouses {
  /** A contest house just raised: its doors, teleporters, fittings and sign. */
  founded(house: number): void;
  /** Whether a design may be placed in this world: of its era, and in its client files. */
  available(multi: number): boolean;
  status(): ContestHousesStatus;
}

export default system(
  'contest-houses',
  ({ engine, shard, provide }) => {
    const open = (): boolean => engine.era.atLeast('ej');
    const known = (multi: number): boolean => engine.multiPieces(multi) !== undefined;

    function founded(houseSerial: number): void {
      const house = engine.allHouses().find((one) => one.serial === houseSerial);
      const design = house && contestHouseOf(house.multi);
      const pieces = house && engine.multiPieces(house.multi);
      if (!house || !design || !pieces) return;
      const at = (dx: number, dy: number, dz: number) => ({
        map: house.map,
        x: house.x + dx,
        y: house.y + dy,
        z: house.z + dz,
      });
      const fit = (thing: Thing | undefined, spot: ReturnType<typeof at>): Thing | undefined => {
        if (!thing) return undefined;
        thing.place(spot);
        thing.setFixed(true);
        engine.setHouseFitting(houseSerial, thing, true);
        return thing;
      };
      const teleporters: Thing[] = [];
      for (const piece of pieces.fittings) {
        const spot = at(piece.x, piece.y, piece.z);
        if (isContestTeleporter(piece.graphic)) {
          const teleporter = fit(shard.create('house teleporter', spot), spot);
          if (!teleporter) continue;
          engine.setGraphic(teleporter, piece.graphic);
          teleporters.push(teleporter);
        } else fit(shard.create(piece.graphic, spot), spot);
      }
      // Each teleporter leads to the other of its look.
      for (const teleporter of teleporters) {
        const other = teleporters.find(
          (one) => one.serial !== teleporter.serial && one.graphic === teleporter.graphic,
        );
        if (other) teleporter.set('target', other.serial);
      }
      const sign = signSpotOf(design.kind);
      const spot = at(sign.x, sign.y, sign.z);
      fit(shard.create(SIGN_HANGER, spot), spot);
      fit(shard.create(SIGN, spot), spot);
      if (design.post) {
        const below = at(sign.x, sign.y - 1, sign.z);
        fit(shard.create(SIGN_POST, below), below);
      }
    }

    function status(): ContestHousesStatus {
      const houses = engine.allHouses();
      return {
        open: open(),
        designs: CONTEST_HOUSES.map((one) => ({
          multi: one.multi,
          name: one.name,
          kind: one.kind,
          cost: one.cost,
          publish: one.publish,
          known: known(one.multi),
          standing: houses.filter((house) => house.multi === one.multi).length,
        })),
      };
    }

    provide('contest-houses', {
      founded,
      available: (multi: number) => open() && contestHouseOf(multi) !== undefined && known(multi),
      status,
    } satisfies ContestHouses);
  },
  {
    about:
      "Endless Journey's thirty-three contest castles and keeps (Publishes 101 to 107), placed from the house placement tool and to be had in place of a keep or castle, with their doors, teleporters and signs.",
    since: 'ej',
  },
);
