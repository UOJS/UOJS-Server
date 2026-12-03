import { system, type Being, type Thing } from '@uojs/server/scripting';
import { MALAS, type Stealable } from './_doom.ts';
import { STEALABLE_REGIONS, type StealableRegion } from './_data.ts';

/**
 * The dungeons' stealable artifacts (their things, places and times are in
 * _data.ts and _doom.ts), each dungeon's from the
 * era that brought it: laid in its place, fixed, to be stolen by a thief of
 * 100 Stealing from beside it (game/skills/thievery.ts asks this system for it, which
 * gives it into their pack); once taken, back in its place after its own
 * while, drawn between its least and most.
 *
 * Doom's are laid while Doom is raised (game/features/doom/index.ts) and taken away with it,
 * one stolen still coming back at its own time when Doom is raised again;
 * from Time of Legends six more, and four stand elsewhere (those standing in
 * the old places are moved). The other dungeons' (the Yomotsu Mines and the
 * Fan Dancer's Dojo, Bedlam, the Abyss and the Underworld, the BMV Ararat,
 * Castle Blackthorn, the Valley of Eodon) are placed by staff, as the world's
 * other fixtures are, and kept up from then on; their map must be open.
 *
 * Kept in the system's store; offered as "stealable-artifacts". Event
 * `stolen` (`stealables.stolen`: `region`, `artifact`), and for Doom's
 * `doom.stolen` as before.
 */

interface Slot {
  serial?: number;
  /** When an empty one is laid again, milliseconds since 1970. */
  nextAt?: number;
}
export interface RegionStatus {
  key: string;
  name: string;
  since: string;
  /** Doom's: whether Doom is raised; another's: whether staff placed it. */
  placed: boolean;
  standing: number;
  total: number;
  items: {
    kind: string;
    since: string;
    map: number;
    standing: boolean;
    at: { x: number; y: number; z: number };
    backInHours?: number;
  }[];
}
export interface StealableArtifacts {
  /** Lays those missing that are due in the regions laid (or, with `now`, every one missing at once), of one region or all. How many were laid. */
  lay(now?: boolean, region?: string): number;
  /** Staff: a region placed (every one of the era, but Doom's, which is Doom's), laying its things now. How many. */
  place(region?: string): number;
  /** Takes away every one standing of a region (or all), no longer kept up. How many. */
  remove(region?: string): number;
  /** A stealable artifact was stolen (game/skills/thievery.ts): given to the thief. True if given. */
  stolen(thing: Thing, by: Being): boolean;
  /** Each region of the era. */
  status(): RegionStatus[];
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const KEEPER = 'stealable-artifacts';

export default system(
  KEEPER,
  ({ engine, shard, store, provide, use, every, command }) => {
    const slots = (): Record<string, Slot> => store.get<Record<string, Slot>>('slots') ?? {};
    const save = (all: Record<string, Slot>): void => store.set('slots', all);
    const placedRegions = (): string[] => store.get<string[]>('placed') ?? [];
    const doomRaised = (): boolean =>
      use<{ status(): { raised: boolean } }>('doom')?.status().raised === true;
    const mapOpen = (id: number): boolean => engine.maps().some((map) => map.id === id && map.open);
    const ofEra = (one: { since: Parameters<typeof engine.era.atLeast>[0] }): boolean =>
      engine.era.atLeast(one.since);
    const regionsOfEra = (): StealableRegion[] => STEALABLE_REGIONS.filter(ofEra);
    const regionNamed = (key: string): StealableRegion | undefined =>
      STEALABLE_REGIONS.find((one) => one.key === key);
    const isPlaced = (region: StealableRegion): boolean =>
      region.withDoom ? doomRaised() : placedRegions().includes(region.key);
    const mapOf = (one: Stealable): number => one.map ?? MALAS;
    const slotKey = (region: StealableRegion, index: number): string => `${region.key}:${index}`;
    const placeOf = (one: Stealable) => {
      const [x, y, z] = engine.era.atLeast('tol') && one.tol ? one.tol : one.at;
      return { map: mapOf(one), x, y, z };
    };
    const standing = (slot: Slot | undefined): Thing | undefined => {
      const thing = slot?.serial !== undefined ? shard.thing(slot.serial) : undefined;
      return thing?.exists && thing.data['stealable'] === KEEPER ? thing : undefined;
    };

    function layOne(region: StealableRegion, index: number): boolean {
      const one = region.entries[index];
      if (!one || !ofEra(one) || !mapOpen(mapOf(one))) return false;
      const at = placeOf(one);
      const made = shard.create(one.kind, at);
      if (!made) return false;
      made.place(at);
      made.setFixed(true);
      made.set('stealable', KEEPER);
      made.set('stealSlot', slotKey(region, index));
      save({ ...slots(), [slotKey(region, index)]: { serial: made.serial } });
      return true;
    }

    function lay(now = false, only?: string): number {
      let laid = 0;
      const all = slots();
      for (const region of regionsOfEra()) {
        if ((only && region.key !== only) || !isPlaced(region)) continue;
        region.entries.forEach((one, index) => {
          if (!ofEra(one)) return;
          const slot = all[slotKey(region, index)];
          const there = standing(slot);
          if (there) {
            // From Time of Legends it stands in its new place.
            const at = placeOf(one);
            const spot = there.spot;
            if (spot && (spot.x !== at.x || spot.y !== at.y || spot.z !== at.z)) there.place(at);
            return;
          }
          if (!now && (slot?.nextAt ?? 0) > Date.now()) return;
          if (layOne(region, index)) laid++;
        });
      }
      return laid;
    }

    function place(only?: string): number {
      const wanted = regionsOfEra()
        .filter((one) => !one.withDoom && (!only || one.key === only))
        .map((one) => one.key);
      store.set('placed', [...new Set([...placedRegions(), ...wanted])]);
      // What was stolen before it was taken away comes back when its while is up, not at once.
      return wanted.reduce((sum, key) => sum + lay(false, key), 0);
    }

    function remove(only?: string): number {
      let taken = 0;
      const all = slots();
      for (const [key, slot] of Object.entries(all)) {
        if (only && !key.startsWith(`${only}:`)) continue;
        const there = standing(slot);
        if (there) {
          there.remove();
          taken++;
        }
        // One stolen keeps the time it comes back at, for when the place is laid again.
        if ((slot.nextAt ?? 0) > Date.now()) all[key] = { nextAt: slot.nextAt! };
        else delete all[key];
      }
      save(all);
      store.set('placed', only ? placedRegions().filter((key) => key !== only) : []);
      return taken;
    }

    function stolen(thing: Thing, by: Being): boolean {
      const key = String(thing.data['stealSlot'] ?? '');
      const [regionKey, index] = [
        key.slice(0, key.lastIndexOf(':')),
        Number(key.slice(key.lastIndexOf(':') + 1)),
      ];
      const region = regionNamed(regionKey);
      const one = region?.entries[index];
      if (!region || !one || !by.pack) return false;
      thing.setFixed(false);
      thing.set('stealable', undefined);
      thing.set('stealSlot', undefined);
      if (!thing.putIn(by.pack)) {
        thing.setFixed(true);
        thing.set('stealable', KEEPER);
        thing.set('stealSlot', key);
        return false;
      }
      const [low, high] = one.minutes;
      save({ ...slots(), [key]: { nextAt: Date.now() + between(low, high) * 60_000 } });
      engine.announce('stealables.stolen', {
        ...engine.describe(by),
        region: region.key,
        artifact: one.kind,
      });
      if (region.withDoom)
        engine.announce('doom.stolen', { ...engine.describe(by), artifact: one.kind });
      return true;
    }

    every(60, () => {
      lay();
      // Doom taken away takes its stealables.
      const doom = regionNamed('doom')!;
      const all = slots();
      if (
        !doomRaised() &&
        Object.keys(all).some((key) => key.startsWith('doom:') && all[key]?.serial !== undefined)
      )
        remove(doom.key);
    });

    const status = (): RegionStatus[] =>
      regionsOfEra().map((region) => {
        const all = slots();
        const items = region.entries.filter(ofEra).map((one) => {
          const slot = all[slotKey(region, region.entries.indexOf(one))];
          const there = standing(slot);
          const at = placeOf(one);
          return {
            kind: one.kind,
            since: one.since,
            map: at.map,
            standing: there !== undefined,
            at: { x: at.x, y: at.y, z: at.z },
            ...(there || slot?.nextAt === undefined
              ? {}
              : {
                  backInHours: Math.max(0, Math.round((slot.nextAt - Date.now()) / 360_000) / 10),
                }),
          };
        });
        return {
          key: region.key,
          name: region.name,
          since: region.since,
          placed: isPlaced(region),
          standing: items.filter((one) => one.standing).length,
          total: items.length,
          items,
        };
      });

    command('stealables', {
      access: 'admin',
      usage: 'stealables [place | remove | lay | status] [region]',
      help: "places the dungeons' stealable artifacts of the era (or one dungeon's: yomotsu, fan dancer, bedlam, abyss, underworld, ararat, blackthorn, eodon; Doom's come with [doom); with remove takes them away; with lay lays those missing now; with status says how many stand",
      run(by: Being, args) {
        const region = args.slice(1).join(' ') || undefined;
        if (region && !regionNamed(region)) return by.tell(`There is no region "${region}".`);
        if (args[0] === 'remove') return by.tell(`Took away ${remove(region)} stealables.`);
        if (args[0] === 'lay') return by.tell(`Laid ${lay(true, region)} stealables.`);
        if (args[0] === 'place') return by.tell(`Placed ${place(region)} stealables.`);
        by.tell(
          status()
            .map(
              (one) =>
                `${one.name}: ${one.placed ? `${one.standing} of ${one.total}` : 'not placed'}`,
            )
            .join('; '),
        );
      },
    });

    provide(KEEPER, { lay, place, remove, stolen, status } satisfies StealableArtifacts);
  },
  {
    about:
      "The dungeons' stealable artifacts: Doom's (Age of Shadows; Publish 96's), Tokuno's dungeons' (Samurai Empire), Bedlam's (Mondain's Legacy), the Abyss's and the Underworld's (Stygian Abyss), the Ararat's and Castle Blackthorn's (High Seas), the Valley of Eodon's (Time of Legends).",
    since: 'aos',
  },
);
