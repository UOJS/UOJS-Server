import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { sayCliloc } from '../../people/_people.ts';
import { DOCKING_FEE, type Boats } from '../../world/boats.ts';
import {
  confirmSheet,
  confirmThen,
  previews,
  windowKind,
  type ConfirmOptions,
} from '../../_ui/index.ts';

/** The question before a shipping crate is destroyed, and all in it: OKAY destroys it. */
const DESTROY_CRATE: ConfirmOptions = {
  title: 'Shipping crate',
  text: 'Are you sure you want to destroy your shipping crate and its contents?',
  kind: windowKind(0x7f7b, import.meta.url, 'a shipping crate destroyed'),
};
previews(
  'sea market shipping crate',
  { 'destroyed?': () => confirmSheet(DESTROY_CRATE) },
  {
    description: "The Sea Market's shipping crate: destroying it, and all in it, is asked first.",
    file: import.meta.url,
  },
);

/**
 * The Sea Market, from High Seas (Publish 68): the floating market in the
 * sea east of Britannia (4529, 2296, 45 by 112 tiles, on Felucca and on
 * Trammel alike), and the Tokuno Docks at Zento (650, 1350, 100 by 50, on
 * Tokuno), where the galleons are sold.
 *
 * - **Its people**, which the world's spawns do not have, staff place (and
 *   take away) from the panel or with "[seamarket place": on each facet a
 *   dockmaster by the warehouse, a shipwright who sells the Tokuno and
 *   Gargoyle galleons' deeds and the rowboat's beside the ships of before,
 *   and a boat painter. A shipwright who stands at the Tokuno Docks sells
 *   them too.
 * - **The dockmaster** dry docks a player's ship within 100 tiles of him for
 *   2,500 gold (game/world/boats.ts), and unloads its hold for the same (1116504): its
 *   goods go into a shipping crate in his warehouse (1116542), or the bank if
 *   it is full (1116517), for thirty minutes, one at a time (1116516). Only
 *   its owner opens it (1112589); from its menu it is loaded back into the
 *   ship's hold if the ship is within 300 tiles (1116519), or destroyed
 *   (1116523). Empty, it is gone.
 * - **The boat painter** sells boat paint of eight colours and the paint
 *   remover (game/world/boats.ts paints with them).
 * - **The crab fishers** sell lobster traps and buy the crabs and lobsters
 *   they catch; **the tavern keeper** of the Winds Tavern (an inn, where one
 *   leaves the game at once: game/world/_inns.ts) sells a barkeeper's wares and the fish
 *   pies' seasonings (game/skills/sea-fishing.ts).
 * - **The docks alchemists**, at the market and by the docks of Trinsic,
 *   Vesper, Jhelom, Skara Brae and Papua (and from Endless Journey, Publish
 *   104, of Britain and Moonglow too: a world placed before it has them put
 *   out as the server starts), sell saltpeter
 *   for the cannons' powder (game/world/cannons.ts) beside an alchemist's wares.
 * - **Docking**: a ship left at the Sea Market twenty minutes is carried off
 *   to deeper water by the tide (1149785); its owner is warned each of its
 *   last five minutes (1149787 to 1149791). The setting "Docking time limit"
 *   turns it off.
 * - **Travel**: no house is built at either, nothing may be marked at the
 *   Sea Market, and magic takes one there only onto a ship.
 *
 * Kept: the spawners placed, and each ship's time at the market. Offered as
 * "sea-market".
 */

const SEA_MARKET: readonly [number, number, number, number] = [4529, 2296, 45, 112];
const TOKUNO_DOCKS: readonly [number, number, number, number] = [650, 1350, 100, 50];
const TOKUNO = 4;
/** The dockmaster's warehouse, where his shipping crates are left. */
const WAREHOUSE: readonly [number, number, number, number] = [4561, 2298, 8, 5];
const CRATE_MINUTES = 30;
const CRATE_RANGE = 300;
const DOCK_MINUTES = 20;
/** The client has words for the last five minutes alone (1149787 to 1149791). */
const WARN_MINUTES = 5;

const inRect = ([x, y, w, h]: readonly [number, number, number, number], at: Spot): boolean =>
  at.x >= x && at.y >= y && at.x < x + w && at.y < y + h;
/** Whether a spot is at the Sea Market (on Felucca or Trammel). */
export const atSeaMarket = (at: Spot): boolean =>
  ((at.map ?? 0) === 0 || at.map === 1) && inRect(SEA_MARKET, at);
const atTokunoDocks = (at: Spot): boolean => at.map === TOKUNO && inRect(TOKUNO_DOCKS, at);

/** Who stands where at the Sea Market: its people, each where it keeps to. */
const PEOPLE: readonly {
  kind: string;
  x: number;
  y: number;
  z: number;
  map?: number;
  since?: 'ej';
}[] = [
  { kind: 'dockmaster', x: 4565, y: 2306, z: -2 },
  { kind: 'shipwright', x: 4551, y: 2304, z: -2 },
  { kind: 'boatpainter', x: 4556, y: 2308, z: -2 },
  // The crab fishers (lobster traps, and the crabs and lobsters bought) and the Winds Tavern's keeper (the fish pies' seasonings): game/skills/sea-fishing.ts.
  { kind: 'crabfisher', x: 4552, y: 2336, z: -2 },
  { kind: 'crabfisher', x: 4552, y: 2378, z: -2 },
  { kind: 'seamarkettavernkeeper', x: 4544, y: 2302, z: -1 },
  // The officer who gives the pirates' bounty quest, by the bounty board (game/features/npc-ships/index.ts, which places the board).
  { kind: 'seamarketofficer', x: 4543, y: 2299, z: -1 },
  // The docks alchemists, who sell the cannons' saltpeter: at the market (a spot of each facet's), and by the towns' docks.
  { kind: 'docksalchemist', x: 4552, y: 2299, z: -1, map: 1 },
  { kind: 'docksalchemist', x: 4540, y: 2321, z: -1, map: 0 },
  // Those of Britain and Moonglow came with Endless Journey (Publish 104: "Alchemists who sell saltpeter were added to
  // the Moonglow and Britain docks").
  { kind: 'docksalchemist', x: 1482, y: 1754, z: -2, since: 'ej' },
  { kind: 'docksalchemist', x: 4406, y: 1049, z: -2, since: 'ej' },
  ...(
    [
      [2061, 2855], // Trinsic
      [3009, 826], // Vesper
      [1373, 3885], // Jhelom
      [641, 2234], // Skara Brae
      [5827, 3258], // Papua
    ] as const
  ).map(([x, y]) => ({ kind: 'docksalchemist', x, y, z: -2 })),
];

export interface SeaMarket {
  /** No house is built here. */
  noHousing(spot: Spot): boolean;
  /** Why magic may not take someone to or mark a spot, if it may not. */
  travelForbidden(
    how: 'mark' | 'recallTo' | 'gateTo',
    spot: Spot,
    ship: boolean,
  ): string | undefined;
  place(): number;
  unplace(): number;
  status(): unknown;
}

export default system(
  'sea-market',
  ({ engine, shard, store, provide, use, region, every, after, settings, command }) => {
    const mine = settings({
      dockLimit: {
        label: 'Docking time limit',
        help: 'Whether a ship left at the Sea Market twenty minutes is carried off to deeper water by the tide.',
        type: 'boolean',
        default: true,
      },
    });
    const boats = ():
      (Boats & { describe(ship: number): Record<string, unknown> | undefined }) | undefined =>
      use('boats');

    region('the Sea Market', [SEA_MARKET], { map: 0 });
    region('the Sea Market', [SEA_MARKET], { map: 1 });
    region('the Tokuno Docks', [TOKUNO_DOCKS], { map: TOKUNO });

    // ---- its people ----------------------------------------------------------------------

    interface Placed {
      spawners: number[];
    }
    const facets = (): number[] =>
      engine
        .maps()
        .filter((map) => map.open && (map.id === 0 || map.id === 1))
        .map((map) => map.id);
    function place(): number {
      const placed: Placed = store.get<Placed>('placed') ?? { spawners: [] };
      let made = 0;
      for (const map of facets())
        for (const one of PEOPLE) {
          if (one.map !== undefined && one.map !== map) continue;
          if (one.since && !engine.era.atLeast(one.since)) continue;
          if (
            engine.spawners(map).some((s) => s.kind === one.kind && s.x === one.x && s.y === one.y)
          )
            continue;
          const z = engine.standableZ({ map, x: one.x, y: one.y }) ?? one.z;
          placed.spawners.push(
            engine.addSpawner({
              kind: one.kind,
              count: 1,
              map,
              x: one.x,
              y: one.y,
              z,
              range: 2,
              respawnSeconds: 300,
            }).id,
          );
          made++;
        }
      if (made > 0) store.set('placed', placed);
      // And the bounty boards (game/features/npc-ships/index.ts).
      made += use<{ placeBoards(): number }>('npc-ships')?.placeBoards() ?? 0;
      return made;
    }
    // A world come to Endless Journey has its two new docks alchemists put out beside those placed before.
    if (engine.era.atLeast('ej') && store.get<Placed>('placed')) after(1, () => void place());
    function unplace(): number {
      const placed = store.get<Placed>('placed');
      let taken = 0;
      for (const id of placed?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      store.delete('placed');
      taken += use<{ removeBoards(): number }>('npc-ships')?.removeBoards() ?? 0;
      return taken;
    }
    command('seamarket', {
      access: 'admin',
      usage: 'seamarket [place | remove]',
      help: 'says how the Sea Market stands; place puts its dockmaster, shipwright, boat painter and docks alchemists on Felucca and Trammel (remove takes them away)',
      run(by, args) {
        if (args[0] === 'place') return by.tell(`Placed ${place()} of the Sea Market's people.`);
        if (args[0] === 'remove')
          return by.tell(`Took away ${unplace()} of the Sea Market's people.`);
        by.tell(JSON.stringify(status()));
      },
    });

    // ---- the dockmaster's shipping crates ---------------------------------------------------

    const crateOf = (owner: number): Thing | undefined => {
      const serial = store.get<number>(`crate:${owner}`);
      const crate = serial !== undefined ? shard.thing(serial) : undefined;
      if (serial !== undefined && !crate?.exists) store.delete(`crate:${owner}`);
      return crate?.exists ? crate : undefined;
    };

    function unload(by: Being, master: Being): void {
      const service = boats();
      const owned = service?.status() as
        | {
            ships: {
              serial: number;
              owner: number;
              sort: string;
              map: number;
              x: number;
              y: number;
            }[];
          }
        | undefined;
      // Their ship, not a rowboat, as a dockmaster finds one.
      const ship = owned?.ships.find((one) => one.owner === by.serial && one.sort !== 'rowboat');
      if (crateOf(by.serial)) return by.tellCliloc(1116516); // Thou must return thy current shipping crate before I can retrieve another shipment for you.
      const trade = use<{
        balance(who: Being): number;
        takeFromBank(who: Being, amount: number): boolean;
      }>('trade');
      if (by.gold < DOCKING_FEE && (trade?.balance(by) ?? 0) < DOCKING_FEE)
        return by.tellCliloc(1116506, master, { args: String(DOCKING_FEE) }); // The price is ~1_price~ and I will accept nothing less!
      if (
        !ship ||
        ship.map !== master.map ||
        master.distanceTo({ map: ship.map, x: ship.x, y: ship.y }) > 50
      )
        return sayCliloc(master, 502581); // I cannot find the ship!
      const holdSerial = (
        service as unknown as { holdOf?(ship: number): number | undefined }
      ).holdOf?.(ship.serial);
      const hold = holdSerial !== undefined ? shard.thing(holdSerial) : undefined;
      const goods = hold?.contents() ?? [];
      if (!hold || goods.length === 0) return by.tell('Your hold is empty!');
      // The crate first, and then the fee: nothing is paid for a crate that could not be made.
      const spot = warehouseSpot(master.map);
      const crate = spot
        ? shard.create('shipping crate', spot)
        : engine.showBankBox(by)?.add('shipping crate', 1);
      if (!crate) return;
      if (!by.pay(DOCKING_FEE) && !trade?.takeFromBank(by, DOCKING_FEE)) {
        crate.remove();
        return by.tellCliloc(1116506, master, { args: String(DOCKING_FEE) });
      }
      crate.set('owner', by.serial);
      crate.set('ownerName', by.name);
      crate.set('ship', ship.serial);
      // Only a crate in the warehouse has its thirty minutes; one put in the bank stays until it is emptied.
      if (spot) crate.set('expires', Date.now() + CRATE_MINUTES * 60000);
      crate.rename(`${by.name}'s shipping crate`);
      if (spot) crate.setFixed(true);
      let stuck = false;
      for (const thing of goods) if (!thing.movable || !thing.putIn(crate)) stuck = true;
      store.set(`crate:${by.serial}`, crate.serial);
      if (spot)
        by.tellCliloc(1116542, undefined, { args: String(CRATE_MINUTES) }); // Yer ship has been unloaded to a crate inside this here warehouse.  You have ~1_time~ minutes to get yer goods or it be gone.
      else {
        sayCliloc(master, 1116517); // Arrrgh!  My dock has no more room.  Please come back later.
        by.tell('Your shipping crate has been placed in your bank box.');
      }
      if (stuck) by.tell('We were unable to pack up one or more of the items in your cargo hold.');
      shard.emit('unloaded', {
        ship: ship.serial,
        owner: by.serial,
        crate: crate.serial,
        items: goods.length,
      });
    }

    /** A free spot in the warehouse, where no crate stands yet; tried 45 times. */
    function warehouseSpot(map: number): Required<Spot> | undefined {
      const [x, y, w, h] = WAREHOUSE;
      for (let i = 0; i < 45; i++) {
        const at = {
          map,
          x: x + Math.floor(Math.random() * w),
          y: y + Math.floor(Math.random() * h),
        };
        if (shard.thingsAt(at).some((thing) => thing.isContainer && !thing.movable)) continue;
        const z = engine.standableZ(at);
        if (z !== undefined) return { ...at, z };
      }
      return undefined;
    }

    function useCrate(crate: Thing, by: Being): void {
      if (crate.data['owner'] !== by.serial && !by.isStaff) return by.tellCliloc(1112589); // This does not belong to you! Find your own!
      by.lookIn(crate);
    }

    function loadShip(crate: Thing, by: Being): void {
      const ship = Number(crate.data['ship'] ?? 0);
      const info = boats()?.describe(ship);
      const holdSerial = (
        boats() as unknown as { holdOf?(ship: number): number | undefined }
      )?.holdOf?.(ship);
      const hold = holdSerial !== undefined ? shard.thing(holdSerial) : undefined;
      if (
        !info ||
        !hold ||
        info['map'] !== by.map ||
        by.distanceTo({ map: by.map, x: Number(info['x']), y: Number(info['y']) }) > CRATE_RANGE
      )
        return by.tellCliloc(1116519); // I can't find your ship! You need to bring it in closer.
      for (const thing of crate.contents()) thing.putIn(hold);
      by.tell('Your hold has been loaded from the shipping crate.');
      if (crate.contents().length === 0) {
        store.delete(`crate:${crate.data['owner']}`);
        crate.remove();
      }
    }

    function destroyCrate(crate: Thing, by: Being): void {
      confirmThen(by, DESTROY_CRATE, (sure) => {
        if (!sure || !crate.exists) return;
        store.delete(`crate:${crate.data['owner']}`);
        crate.remove();
      });
    }

    // A crate in the warehouse lasts thirty minutes; any crate goes once it is empty. One in a bank box is kept,
    // as it was never told a time.
    every(60, () => {
      for (const key of store.keys()) {
        if (!key.startsWith('crate:')) continue;
        const crate = shard.thing(store.get<number>(key) ?? 0);
        if (!crate?.exists) {
          store.delete(key);
          continue;
        }
        const expires = Number(crate.data['expires'] ?? 0);
        const lapsed = !crate.container && expires > 0 && expires <= Date.now();
        if (crate.contents().length === 0 || lapsed) {
          store.delete(key);
          crate.remove();
        }
      }
    });

    // ---- docking time ------------------------------------------------------------------------

    every(60, () => {
      if (!mine.dockLimit) return;
      const service = boats();
      const list =
        (
          service?.status() as
            | {
                ships: {
                  serial: number;
                  owner: number;
                  map: number;
                  x: number;
                  y: number;
                  moving: boolean;
                }[];
              }
            | undefined
        )?.ships ?? [];
      const here = new Set<number>();
      for (const ship of list) {
        if (!atSeaMarket(ship)) continue;
        here.add(ship.serial);
        const owner = shard.being(ship.owner);
        if (owner?.isStaff) continue;
        const since = store.get<number>(`docked:${ship.serial}`);
        if (since === undefined) {
          if (ship.moving) continue;
          store.set(`docked:${ship.serial}`, Date.now());
          owner?.tell(`You can only dock your boat here for ${DOCK_MINUTES} minutes.`);
          continue;
        }
        const left = since + DOCK_MINUTES * 60000 - Date.now();
        if (left > 0) {
          const minutes = Math.ceil(left / 60000);
          if (minutes <= WARN_MINUTES && owner && !owner.gone)
            owner.tellCliloc(1149787 + (minutes - 1));
          continue;
        }
        if (
          (
            service as unknown as {
              carryOff?(
                ship: number,
                rects: readonly (readonly [number, number, number, number])[],
              ): boolean;
            }
          ).carryOff?.(ship.serial, offshore())
        )
          store.delete(`docked:${ship.serial}`);
      }
      for (const key of store.keys())
        if (key.startsWith('docked:') && !here.has(Number(key.slice(7)))) store.delete(key);
    });
    /** The waters about the Sea Market a ship is carried off to: a hundred tiles out on each side. */
    const offshore = (): (readonly [number, number, number, number])[] => {
      const [x, y, w, h] = SEA_MARKET;
      return [
        [x - 100, y - 100, w + 200, 100],
        [x - 100, y, 100, h + 100],
        [x, y + h, w + 100, 100],
        [x + w, y, 100, h],
      ];
    };

    // ---- menus -------------------------------------------------------------------------------

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (viewer.dead || target.kind !== 'dockmaster') return [];
      return [{ cliloc: 1116504, range: 5, run: () => unload(viewer, target) }]; // Retrieve Hold
    }
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (
        thing.kind !== 'shipping crate' ||
        (thing.data['owner'] !== viewer.serial && !viewer.isStaff)
      )
        return [];
      return [
        { cliloc: 1116522, range: 3, run: () => destroyCrate(thing, viewer) }, // Destroy Crate
        ...(thing.contents().length > 0
          ? [{ cliloc: 1116521, range: 3, run: () => loadShip(thing, viewer) }] // Load Ship from Crate
          : []),
      ];
    }

    function status(): unknown {
      const placed = store.get<Placed>('placed');
      return {
        placed: placed?.spawners.length ?? 0,
        people: PEOPLE.map((one) => one.kind),
        dockLimit: mine.dockLimit,
        crates: store
          .keys()
          .filter((key) => key.startsWith('crate:'))
          .map((key) => {
            const crate = shard.thing(store.get<number>(key) ?? 0);
            return {
              owner: shard.nameOf(Number(key.slice(6))) ?? key.slice(6),
              items: crate?.contents().length ?? 0,
              expires:
                crate && crate.data['expires']
                  ? new Date(Number(crate.data['expires'])).toISOString()
                  : null,
            };
          }),
        docked: store
          .keys()
          .filter((key) => key.startsWith('docked:'))
          .map((key) => ({
            ship: Number(key.slice(7)),
            since: new Date(store.get<number>(key) ?? 0).toISOString(),
          })),
      };
    }

    provide('sea-market', {
      noHousing: (spot: Spot) => atSeaMarket(spot) || atTokunoDocks(spot),
      travelForbidden: (how: 'mark' | 'recallTo' | 'gateTo', spot: Spot, ship: boolean) => {
        if (!atSeaMarket(spot)) return undefined;
        if (how === 'mark') return 'Thy spell doth not appear to work...';
        return ship ? undefined : 'You are not allowed to travel there.';
      },
      place,
      unplace,
      status,
      menu,
      thingMenu,
      useCrate,
    } satisfies SeaMarket & Record<string, unknown>);
  },
  {
    since: 'hs',
    about:
      "High Seas' Sea Market and the Tokuno Docks: the market's dockmaster, shipwright and boat painter, the docks alchemists who sell saltpeter, the dockmaster's unloading of holds into shipping crates, the docking time limit, and the travel and housing rules there.",
  },
);
