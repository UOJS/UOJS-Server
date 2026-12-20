export interface ClientVersion {
  readonly major: number;
  readonly minor: number;
  readonly revision: number;
  readonly patch: number;
}

export function clientVersion(
  major: number,
  minor: number,
  revision: number,
  patch: number,
): ClientVersion {
  return { major, minor, revision, patch };
}

export function versionAtLeast(version: ClientVersion, min: ClientVersion): boolean {
  if (version.major !== min.major) return version.major > min.major;
  if (version.minor !== min.minor) return version.minor > min.minor;
  if (version.revision !== min.revision) return version.revision > min.revision;
  return version.patch >= min.patch;
}

export function formatVersion(version: ClientVersion | undefined): string {
  if (!version) return 'unknown';
  return `${version.major}.${version.minor}.${version.revision}.${version.patch}`;
}

/** Protocol changes that packets are gated on. */
export const ProtocolChange = {
  /** 4.0.0a: a spellbook's contents may be sent as one set of bits (0xBF 0x1B) in place of an item for each spell. */
  newSpellbook: clientVersion(4, 0, 0, 1),
  /**
   * 5.0.0a: the client reads gumps sent compressed (0xDD, the layout and the
   * lines each deflated with zlib) as well as the plain 0xB0.
   */
  compressedGumps: clientVersion(5, 0, 0, 1),
  /** 5.0.2b: the client draws buff and debuff icons (0xDF); an older one does not know the packet. */
  buffIcons: clientVersion(5, 0, 2, 2),
  /** Drop request (0x08) gained a grid index byte. */
  dropGridIndex: clientVersion(6, 0, 1, 7),
  /** Supported features (0xB9) widened from 16 to 32 bits. */
  extendedFeatures: clientVersion(6, 0, 14, 2),
  /** Character list (0xA9) starting cities carry coordinates, map and a cliloc. */
  newCharacterList: clientVersion(7, 0, 13, 0),
  /** Stygian Abyss: items on the ground are sent with packet 0xF3 where older clients get 0x1A. */
  worldItemSA: clientVersion(7, 0, 0, 0),
  /** High Seas: 0xF3 and the container-open packet (0x24) each grew by two bytes. */
  highSeas: clientVersion(7, 0, 9, 0),
  /**
   * Time of Legends' client (7.0.45.65, the least the expansion asks
   * for): the first to show its content, the Valley of Eodon in
   * its map files, and the first whose secure trade (0x6F) may offer gold and
   * platinum from the account, as Publish 90's account gold does.
   */
  timeOfLegends: clientVersion(7, 0, 45, 65),
  /**
   * Endless Journey's client (7.0.61.0, the least the expansion asks
   * for). No packet changes with it: what the era adds is the
   * content of later clients' files (Britain Commons in the map, the contest
   * castles and keeps among the multis), which the client folder is asked for.
   */
  endlessJourney: clientVersion(7, 0, 61, 0),
  /**
   * A client known to hold the Enchanted Soulstone Vessel's own container window
   * (gump 0x9D54). The vessel came with Publish 110 (March 2021), whose client
   * build is not recorded; Publish 111 gave that window a large form, and
   * Publish 116's client, 7.0.98.3, is the first that can be named as having it.
   * An older client is shown a backpack's window, which every client has.
   */
  soulstoneVesselGump: clientVersion(7, 0, 98, 3),
  /**
   * A player's own status bar (0x11) may be layout 6: fifteen more figures after the tithing points (the
   * resistance caps, hit and defense chance, swing speed, damage, and the casting figures), which the
   * longer status window of this client shows.
   */
  extendedStatus: clientVersion(7, 0, 30, 0),
  /** Mobile incoming (0x78) always carries a hue for each worn item. */
  newMobileIncoming: clientVersion(7, 0, 33, 1),
  /** Character creation moved to packet 0xF8 with a fourth starting skill. */
  fourSkillCreation: clientVersion(7, 0, 16, 0),
  /** A map shown on its own (0xF5 in place of 0x90) says which facet it is of. */
  mapFacet: clientVersion(7, 0, 13, 0),
} as const;

/** A client that sent no version is treated as older than every gate. */
export function supports(version: ClientVersion | undefined, change: ClientVersion): boolean {
  return version !== undefined && versionAtLeast(version, change);
}
