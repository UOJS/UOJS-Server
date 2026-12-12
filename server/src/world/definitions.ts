import { inEra, type EraKey } from './eras.ts';

export interface MapDefinition {
  id: number;
  name: string;
  /** Number in the client file names: map{n}LegacyMUL.uop, staidx{n}.mul, statics{n}.mul. */
  fileIndex: number;
  width: number;
  height: number;
  /**
   * Trammel's rules (ServUO's TrammelRules): anyone walks through anyone at no
   * cost in stamina, no player may harm another or another's pet or anyone
   * innocent, nor help a creature that is nobody's, nor loot what would be a
   * crime to. Without them (Felucca's rules) anything goes, and a player at
   * full stamina pushes past others for ten of it.
   */
  trammelRules?: boolean;
  /** The expansion that brought it: nobody travels there in a world of an earlier era. Every era, if not said. */
  since?: EraKey;
}

export interface StartCity {
  city: string;
  building: string;
  /** Cliloc number of the description shown by 7.0.13+ clients. */
  description: number;
  map: number;
  x: number;
  y: number;
  z: number;
  /** The eras it is offered in, where not every one. */
  since?: EraKey;
  until?: EraKey;
  /**
   * Offered first to a client that is told where each city is (7.0.13 on): the one a player who
   * takes the first offered begins in. An older client places each city on its map and reads its
   * words by where it is in the list, so to it the list is sent in the order it is written.
   */
  first?: boolean;
}

/**
 * The game's maps, each from the expansion that brought it: Trammel (a copy
 * of Britannia with Trammel's rules) with Renaissance, Ilshenar with
 * Third Dawn, Malas with Age of Shadows, Tokuno with Samurai Empire, Ter
 * Mur (the gargoyles' land, map5LegacyMUL.uop or map5.mul with statics5 and
 * staidx5) with Stygian Abyss (as ServUO's MapDefinitions has them). A map
 * whose files the client folder lacks is left out when the server starts.
 */
export const DEFAULT_MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    since: 'uor',
  },
  {
    id: 2,
    name: 'Ilshenar',
    fileIndex: 2,
    width: 2304,
    height: 1600,
    trammelRules: true,
    since: 'td',
  },
  {
    id: 3,
    name: 'Malas',
    fileIndex: 3,
    width: 2560,
    height: 2048,
    trammelRules: true,
    since: 'aos',
  },
  {
    id: 4,
    name: 'Tokuno',
    fileIndex: 4,
    width: 1448,
    height: 1448,
    trammelRules: true,
    since: 'se',
  },
  {
    id: 5,
    name: 'Ter Mur',
    fileIndex: 5,
    width: 1280,
    height: 4096,
    trammelRules: true,
    since: 'sa',
  },
];

/**
 * Where new characters may start: the nine cities and Haven, on Trammel (a
 * city's map is Felucca where Trammel is not yet open). Haven's inn before
 * Age of Shadows is Buckler's Hideaway; from it, Uzeraan's Mansion; and from
 * Mondain's Legacy, whose era brought New Haven in place of the Haven of
 * before, New Haven, at its bank (the client's words for it, 1150168, are
 * shown by 7.0.13 and later), offered first to those clients: the city a
 * player who takes the first offered begins in, as ServUO's list has it and as
 * Publish 70 (High Seas) says, where everyone may choose and New Haven is
 * "still the default". From Stygian Abyss, the Royal City of Ter Mur, at its inn (1150169), where a
 * gargoyle begins whichever city it chose.
 */
export const DEFAULT_START_CITIES: readonly StartCity[] = [
  { city: 'Yew', building: 'The Empath Abbey', description: 1075072, map: 1, x: 633, y: 858, z: 0 },
  { city: 'Minoc', building: 'The Barnacle', description: 1075073, map: 1, x: 2476, y: 413, z: 15 },
  {
    city: 'Britain',
    building: 'Sweet Dreams Inn',
    description: 1075074,
    map: 1,
    x: 1496,
    y: 1628,
    z: 10,
  },
  {
    city: 'Moonglow',
    building: 'The Scholars Inn',
    description: 1075075,
    map: 1,
    x: 4408,
    y: 1168,
    z: 0,
  },
  {
    city: 'Trinsic',
    building: "The Traveler's Inn",
    description: 1075076,
    map: 1,
    x: 1845,
    y: 2745,
    z: 0,
  },
  {
    city: 'Magincia',
    building: 'The Great Horns Tavern',
    description: 1075077,
    map: 1,
    x: 3734,
    y: 2222,
    z: 20,
  },
  {
    city: 'Jhelom',
    building: 'The Mercenary Inn',
    description: 1075078,
    map: 1,
    x: 1374,
    y: 3826,
    z: 0,
  },
  {
    city: 'Skara Brae',
    building: "The Falconer's Inn",
    description: 1075079,
    map: 1,
    x: 618,
    y: 2234,
    z: 0,
  },
  {
    city: 'Vesper',
    building: 'The Ironwood Inn',
    description: 1075080,
    map: 1,
    x: 2771,
    y: 976,
    z: 0,
  },
  {
    city: 'Haven',
    building: "Buckler's Hideaway",
    description: 0,
    map: 1,
    x: 3667,
    y: 2625,
    z: 0,
    // Ocllo on Trammel was named Haven with Publish 5, when Trammel came (Renaissance).
    since: 'uor',
    until: 'aos',
  },
  {
    city: 'Haven',
    building: "Uzeraan's Mansion",
    description: 0,
    map: 1,
    x: 3618,
    y: 2591,
    z: 0,
    since: 'aos',
    until: 'ml',
  },
  {
    city: 'New Haven',
    building: 'New Haven Bank',
    description: 1150168,
    map: 1,
    x: 3503,
    y: 2574,
    z: 14,
    since: 'ml',
    first: true,
  },
  {
    city: 'Royal City',
    building: 'Royal City Inn',
    description: 1150169,
    map: 5,
    x: 738,
    y: 3486,
    z: -19,
    since: 'sa',
  },
];

/** The city a gargoyle begins in, where it is offered: Ter Mur's Royal City, the gargoyles' own. */
export const GARGOYLE_START_CITY = 'Royal City';

/** The configured city each one offered on Felucca in Trammel's place was made from. */
const offeredFrom = new WeakMap<object, object>();

/** The configured city an offered one stands for: itself, or the one it was made from. */
export function configuredStartCity<C extends object>(city: C): C {
  return (offeredFrom.get(city) as C | undefined) ?? city;
}

/**
 * The start cities offered now: those of the world's era, each on its map if
 * that map is open. A city of Trammel is on Felucca where Trammel is not (as
 * before Trammel, the same land); one of another map that is not open (Ter
 * Mur, where the client folder lacks its files) is not offered.
 */
export function startCitiesNow<C extends Pick<StartCity, 'map' | 'since' | 'until' | 'first'>>(
  cities: readonly C[],
  world: { era: EraKey; mapOpen(id: number): boolean },
  /** The client is told where each city is (7.0.13 on): a city marked `first` is offered first. */
  placed = false,
): C[] {
  const now = cities
    .filter((city) => inEra(city, world.era))
    .filter((city) => world.mapOpen(city.map) || city.map === 0 || city.map === 1)
    .map((city) => {
      if (world.mapOpen(city.map)) return city;
      const felucca = { ...city, map: 0 };
      offeredFrom.set(felucca, city);
      return felucca;
    });
  return placed ? [...now.filter((city) => city.first), ...now.filter((city) => !city.first)] : now;
}
