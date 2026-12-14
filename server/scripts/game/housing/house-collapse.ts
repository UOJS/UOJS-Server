import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import type { Damageable, DamageableOwner } from '../combat/damageable.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';
import type { Houses } from './houses.ts';

/**
 * Endless Journey's house decay with barrels (Publish 108, 24 March 2020:
 * "IDOC"). A house that falls in an Endless Journey world or later
 * (houses.ts says when) is not left open for whoever runs in first:
 *
 * - Its ground is fenced off for an hour (Release 3: "The barrel fence
 *   duration was increased from 30 minutes to an hour"), and nobody may walk,
 *   teleport, recall or gate into it while it is (501284, "You may not
 *   enter."): "No players or pets may enter the fenced area while the
 *   contents are being packed".
 * - What lay in it is packed into barrels standing where it stood, each
 *   holding at most fifty things and a hundred stones, the room a player
 *   must have to break one. What the notes delete is not packed but goes:
 *   commodity deeds, piles of stackable things, goza mats, bank checks, what
 *   is fixed in place and weighs 255 stones or more (water barrels and tubs
 *   among them), veterans' rewards, and what is bound to an account or a
 *   house.
 * - When the fence comes down, barrels may be broken, by players alone,
 *   unarmed ("Barrels can only be attacked by non Endless Journey Accounts
 *   and players must be unarmed"), with room in their pack for "50 items and
 *   100 stones"; every punch does the same, whatever the skill. A broken
 *   barrel's things go to the players within two tiles of it ("Loot is only
 *   given to players within 2 tiles"), each to one of them at random who has
 *   room, the rest left where the barrel stood.
 * - Pets and mounts are kept out of the area as long as a barrel stands
 *   ("Mounts and Pets are restricted from this area"); a rider must dismount.
 * - Barrels stay until broken or until the server is next restarted ("next
 *   server maintenance"), when they go with what is in them.
 *
 * What is ours, where the notes give no number: a barrel stands ten punches;
 * whoever is the owner of nothing in it, a stranger, breaks it as well as
 * the old owner. An Endless Journey account (game/social/endless-accounts.ts) breaks
 * none (1158189).
 *
 * Offered as "house-collapse": `fallen(plan)` for the houses system,
 * `fenced(spot)`, `travelForbidden(how, spot)` for magic, `openSite(id)` for
 * staff (POST /api/world/house-collapse) and `status()`.
 */

/** How long the fence stands, in milliseconds. */
const FENCE_MS = 60 * 60 * 1000;
const BARREL_ITEMS = 50;
const BARREL_STONES = 100;
/** How many punches a barrel stands; every punch does one. */
const BARREL_HITS = 10;
const LOOT_RANGE = 2;
const BARREL = 0x0e77;
/** The iron fence: a post at each corner, a run east to west and one north to south. */
const FENCE_CORNER = 0x0821,
  FENCE_EAST_WEST = 0x0822,
  FENCE_NORTH_SOUTH = 0x0823;
const HEAVY = 255;

interface Site {
  id: number;
  map: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  z: number;
  /** The fallen house's name and owner, for the panel. */
  name: string;
  owner: number;
  fellAt: number;
  /** When the fence comes down, in milliseconds since 1970; nothing once it has. */
  fencedUntil?: number;
  fence: number[];
  barrels: number[];
  /** How many things were packed, and how many went. */
  packed: number;
  deleted: number;
}

export interface CollapseStatus {
  open: boolean;
  sites: {
    id: number;
    name: string;
    owner: number;
    map: number;
    x: number;
    y: number;
    fellAt: string;
    fencedUntil: string | null;
    barrels: number;
    packed: number;
    deleted: number;
  }[];
}

export interface HouseCollapse {
  /** A house has just fallen in an Endless Journey world: its ground, by tiles, and what it was. */
  fallen(plan: {
    map: number;
    z: number;
    tiles: readonly { x: number; y: number }[];
    name: string;
    owner: number;
  }): void;
  /** Whether a spot is fenced off now. */
  fenced(spot: Spot): boolean;
  travelForbidden(how: string, spot: Spot): string | undefined;
  /** Staff: takes a site's fence down now, its barrels open to be broken. False for no such site, or one already open. */
  openSite(id: number): boolean;
  status(): CollapseStatus;
}

export default system(
  'house-collapse',
  ({ engine, shard, store, provide, use, forbid, every }) => {
    const open = (): boolean => engine.era.atLeast('ej');
    const damageable = (): Damageable | undefined => use<Damageable>('damageable');
    const sites = (): Site[] =>
      store
        .keys()
        .filter((key) => key.startsWith('site:'))
        .map((key) => store.get<Site>(key)!)
        .filter(Boolean);
    const save = (site: Site): void => store.set(`site:${site.id}`, site);
    const covers = (site: Site, spot: Spot): boolean =>
      (spot.map ?? 0) === site.map &&
      spot.x >= site.minX &&
      spot.x <= site.maxX &&
      spot.y >= site.minY &&
      spot.y <= site.maxY;
    const siteAt = (spot: Spot): Site | undefined => sites().find((one) => covers(one, spot));
    const packing = (site: Site): boolean =>
      site.fencedUntil !== undefined && Date.now() < site.fencedUntil;
    const fenced = (spot: Spot): boolean => {
      const site = siteAt(spot);
      return site !== undefined && packing(site);
    };

    // ---- what is not packed ------------------------------------------------------------------

    /** What a falling house's barrels do not take: it goes. */
    function doomed(thing: Thing): boolean {
      const kind = thing.kind ?? '';
      if (kind === 'commodity deed' || kind === 'bank check' || /goza/.test(kind)) return true;
      if (thing.stacks) return true;
      if (typeof thing.data['rewardYear'] === 'number') return true;
      // Bound to an account (a soulstone, a lighthouse's deed), or to the house.
      if (typeof thing.data['account'] === 'string' || thing.data['houseOnly'] === true)
        return true;
      if (thing.weight >= HEAVY) return true;
      return false;
    }

    const countIn = (thing: Thing): number =>
      1 + thing.contents().reduce((sum, one) => sum + countIn(one), 0);

    // ---- falling -------------------------------------------------------------------------------

    function fallen(plan: {
      map: number;
      z: number;
      tiles: readonly { x: number; y: number }[];
      name: string;
      owner: number;
    }): void {
      if (!open() || plan.tiles.length === 0) return;
      const xs = plan.tiles.map((tile) => tile.x);
      const ys = plan.tiles.map((tile) => tile.y);
      const site: Site = {
        id: Number(store.get<number>('next') ?? 1),
        map: plan.map,
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
        z: plan.z,
        name: plan.name,
        owner: plan.owner,
        fellAt: Date.now(),
        fencedUntil: Date.now() + FENCE_MS,
        fence: [],
        barrels: [],
        packed: 0,
        deleted: 0,
      };
      store.set('next', site.id + 1);
      // What lies loose on its ground, as the fallen house left it.
      const things = new Map<number, Thing>();
      for (const tile of plan.tiles)
        for (const thing of shard.thingsAt({ map: plan.map, x: tile.x, y: tile.y }))
          if (thing.movable && !thing.hidden && !thing.holder && !thing.container)
            things.set(thing.serial, thing);
      // The ground the barrels stand on, in order across the plot.
      const ground = plan.tiles
        .map((tile) => ({ ...tile, z: engine.standableZ({ map: plan.map, ...tile }) }))
        .filter((tile): tile is { x: number; y: number; z: number } => tile.z !== undefined);
      let barrel: Thing | undefined;
      let items = 0;
      let stones = 0;
      const fresh = (): Thing | undefined => {
        const at = ground[site.barrels.length % Math.max(1, ground.length)];
        const spot = at
          ? { map: plan.map, x: at.x, y: at.y, z: at.z }
          : { map: plan.map, x: site.minX, y: site.minY, z: plan.z };
        const made = shard.create(BARREL, spot);
        if (!made) return undefined;
        made.place(spot);
        made.setFixed(true);
        made.set('collapseBarrel', site.id);
        made.setHolds(1_000_000);
        damageable()?.make(made, { hits: BARREL_HITS, owner: 'house-collapse' });
        site.barrels.push(made.serial);
        items = 0;
        stones = 0;
        return made;
      };
      for (const thing of things.values()) {
        if (doomed(thing)) {
          thing.remove();
          site.deleted += 1;
          continue;
        }
        const count = countIn(thing);
        const weight = thing.weight;
        if (!barrel || items + count > BARREL_ITEMS || stones + weight > BARREL_STONES) {
          // A thing too big for an empty barrel has one of its own.
          barrel = items === 0 && barrel ? barrel : fresh();
        }
        if (!barrel || !thing.putIn(barrel)) continue;
        items += count;
        stones += weight;
        site.packed += 1;
      }
      // The fence, a tile out from the plot all round.
      const post = (x: number, y: number, graphic: number): void => {
        const at = { map: plan.map, x, y };
        const z = engine.standableZ(at) ?? plan.z;
        const piece = shard.create(graphic, { ...at, z });
        if (!piece) return;
        piece.place({ ...at, z });
        piece.setFixed(true);
        piece.set('collapseFence', site.id);
        site.fence.push(piece.serial);
      };
      const [x0, y0, x1, y1] = [site.minX - 1, site.minY - 1, site.maxX + 1, site.maxY + 1];
      for (let x = x0; x <= x1; x++) {
        const corner = x === x0 || x === x1;
        post(x, y0, corner ? FENCE_CORNER : FENCE_EAST_WEST);
        post(x, y1, corner ? FENCE_CORNER : FENCE_EAST_WEST);
      }
      for (let y = y0 + 1; y < y1; y++) {
        post(x0, y, FENCE_NORTH_SOUTH);
        post(x1, y, FENCE_NORTH_SOUTH);
      }
      save(site);
      // Whoever stood in it is put outside the fence.
      for (const who of engine.beingsNear(
        { map: plan.map, x: (site.minX + site.maxX) >> 1, y: (site.minY + site.maxY) >> 1 },
        Math.max(site.maxX - site.minX, site.maxY - site.minY) + 2,
      ))
        if (covers(site, who)) {
          const out = { map: plan.map, x: who.x, y: site.maxY + 2 };
          engine.teleport(who, { ...out, z: engine.standableZ(out) ?? plan.z });
        }
      engine.announce('house.collapsed', {
        house: plan.name,
        owner: plan.owner,
        map: plan.map,
        x: (site.minX + site.maxX) >> 1,
        y: (site.minY + site.maxY) >> 1,
        barrels: site.barrels.length,
        packed: site.packed,
        deleted: site.deleted,
      });
    }

    // ---- the fence coming down, and the barrels ------------------------------------------------

    function unfence(site: Site): void {
      for (const serial of site.fence) shard.thing(serial)?.remove();
      const { fencedUntil: _, ...rest } = site;
      void _;
      save({ ...rest, fence: [] });
    }

    function tidy(): void {
      for (const site of sites()) {
        if (site.fencedUntil !== undefined && Date.now() >= site.fencedUntil) unfence(site);
        const standing = site.barrels.filter((serial) => shard.thing(serial)?.exists === true);
        if (standing.length === 0 && site.fencedUntil === undefined)
          store.delete(`site:${site.id}`);
        else if (standing.length !== site.barrels.length) {
          const now = store.get<Site>(`site:${site.id}`);
          if (now) save({ ...now, barrels: standing });
        }
      }
    }
    every(30, tidy);

    // ---- the trade ministers' word of houses in danger -----------------------------------------

    /**
     * "City Trade Ministers will reveal the location of structures in danger
     * of collapsing when a player approaches" (Release 3: "The Trade Minister
     * IDOC location notification enter range cooldown was reduced from 30 to 5
     * seconds"). The client has no words for it, so the minister's are ours.
     */
    const MINISTER_RANGE = 6;
    const MINISTER_COOLDOWN = 5;
    const near = new Map<number, Set<number>>();
    const toldAt = new Map<number, number>();
    every(1, () => {
      if (!open()) return;
      const ministers = engine
        .creaturesOfKind((kind) => kind.replace(/[^a-z]/g, '') === 'trademinister')
        .filter((one) => !one.dead);
      if (ministers.length === 0) return;
      // Every house is looked over for it, so only once someone has come up to a minister.
      let found: { name: string; map: number; x: number; y: number }[] | undefined;
      const danger = () => (found ??= use<Pick<Houses, 'inDanger'>>('houses')?.inDanger() ?? []);
      const now = engine.now();
      for (const minister of ministers) {
        const before = near.get(minister.serial) ?? new Set<number>();
        const here = new Set<number>();
        for (const who of engine.beingsNear(minister, MINISTER_RANGE)) {
          if (!who.isPlayer || who.dead) continue;
          here.add(who.serial);
          if (before.has(who.serial)) continue;
          if (now - (toldAt.get(who.serial) ?? -Infinity) < MINISTER_COOLDOWN) continue;
          if (danger().length === 0) continue;
          toldAt.set(who.serial, now);
          const where = (house: { map: number; x: number; y: number }): string =>
            use<{ coordinates(at: { map: number; x: number; y: number }): string | undefined }>(
              'fishing',
            )?.coordinates(house) ?? `${house.x}, ${house.y}`;
          for (const house of danger().slice(0, 5))
            who.tell(
              `${minister.name}: A structure is in danger of collapsing at ${where(house)} (${engine.mapName(house.map)}).`,
            );
        }
        near.set(minister.serial, here);
      }
    });

    /** Whether someone may break a barrel; why not, if not. */
    function punchProblem(by: Being, barrel: Thing): string | undefined {
      const site = sites().find((one) => one.id === barrel.data['collapseBarrel']);
      if (!site) return 'That cannot be broken.';
      if (packing(site)) return 'The contents are still being packed.';
      if (!by.isPlayer) return 'That cannot be broken.';
      if (use<EndlessAccounts>('endless-accounts')?.isEndless(by) === true) return '#1158189'; // Endless Journey accounts cannot use this feature.
      if (by.weapon.thing) return 'You must be unarmed to break the barrel.';
      const pack = by.pack;
      if (!pack) return 'You need room in your backpack for 50 items and 100 stones.';
      const inside = pack.contents().reduce((sum, one) => sum + countIn(one), 0);
      const limit = engine.era.atLeast('ml') ? 550 : 400;
      if (inside + BARREL_ITEMS > 125 || pack.weight + BARREL_STONES > limit)
        return 'You need room in your backpack for 50 items and 100 stones.';
      return undefined;
    }

    const owner: DamageableOwner = {
      struck(thing, by) {
        if (!by) return 0;
        const problem = punchProblem(by, thing);
        if (problem) {
          if (problem.startsWith('#')) by.tellCliloc(Number(problem.slice(1)));
          else by.tell(problem);
          damageable()?.stop(by);
          return 0;
        }
        return 1;
      },
      destroyed(thing, by) {
        const spot =
          thing.spot && thing.map !== undefined ? { map: thing.map, ...thing.spot } : undefined;
        if (!spot) return thing.remove();
        const near = engine
          .beingsNear(spot, LOOT_RANGE)
          .filter((one) => one.isPlayer && !one.dead && one.pack);
        const given: Record<number, number> = {};
        for (const one of [...thing.contents()]) {
          const takers = near.filter((who) => who.pack!.canHold(one));
          const who = takers[Math.floor(Math.random() * takers.length)];
          if (who && one.putIn(who.pack!)) given[who.serial] = (given[who.serial] ?? 0) + 1;
          else one.place(spot);
        }
        engine.soundAt(spot, 0x3e);
        thing.remove();
        engine.announce('house.barrel.broken', {
          ...(by ? engine.describe(by) : {}),
          site: Number(thing.data['collapseBarrel']),
          given,
        });
        tidy();
      },
    };

    // ---- the rules -------------------------------------------------------------------------

    forbid('step', (who, to) => {
      const site = siteAt(to);
      if (!site || covers(site, who)) return undefined;
      if (packing(site)) return { cliloc: 501284 }; // You may not enter.
      if (who.worn().some(({ layer }) => layer === 25))
        return 'Mounts are not allowed in this area.';
      return undefined;
    });
    forbid('creatureStep', (who, to) => {
      const site = siteAt(to);
      if (!site || covers(site, who)) return undefined;
      return packing(site) || who.masterSerial !== undefined ? true : undefined;
    });
    forbid('use', (by, thing) =>
      thing.data['collapseBarrel'] !== undefined && !by.isStaff
        ? 'You must break the barrel open.'
        : undefined,
    );
    forbid('put', (by, { into }) =>
      'graphic' in into && into.data['collapseBarrel'] !== undefined && !by.isStaff
        ? 'You cannot put that there.'
        : undefined,
    );

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (how !== 'recallTo' && how !== 'gateTo' && how !== 'teleportTo') return undefined;
      return fenced(spot) ? 'You cannot teleport from here to the destination.' : undefined;
    }

    // ---- the server starting: the barrels of before go -----------------------------------------

    for (const site of sites()) {
      for (const serial of [...site.barrels, ...site.fence]) shard.thing(serial)?.remove();
      store.delete(`site:${site.id}`);
    }

    function status(): CollapseStatus {
      return {
        open: open(),
        sites: sites().map((site) => ({
          id: site.id,
          name: site.name,
          owner: site.owner,
          map: site.map,
          x: (site.minX + site.maxX) >> 1,
          y: (site.minY + site.maxY) >> 1,
          fellAt: new Date(site.fellAt).toISOString(),
          fencedUntil:
            site.fencedUntil !== undefined ? new Date(site.fencedUntil).toISOString() : null,
          barrels: site.barrels.filter((serial) => shard.thing(serial)?.exists === true).length,
          packed: site.packed,
          deleted: site.deleted,
        })),
      };
    }

    function openSite(id: number): boolean {
      const site = sites().find((one) => one.id === id);
      if (!site || site.fencedUntil === undefined) return false;
      unfence(site);
      return true;
    }

    provide('house-collapse', {
      fallen,
      fenced,
      travelForbidden,
      openSite,
      status,
      ...owner,
    } satisfies HouseCollapse & DamageableOwner);
  },
  {
    about:
      "Endless Journey's house decay with barrels (Publish 108): a fallen house's ground fenced off for an hour while what lay in it is packed into barrels, which unarmed players then break for what is inside.",
    since: 'ej',
  },
);
