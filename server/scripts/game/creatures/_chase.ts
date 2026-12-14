/**
 * How long a wild creature takes over a step while it is after someone, or
 * runs from them. One with a master, or summoned, goes at the pace the pets
 * script gives it, and one a game mode steers at the mode's.
 *
 * From Age of Shadows on it goes by how nimble the creature is: eight tenths
 * of a second a step for the clumsiest, down to four tenths (a player's walk)
 * at 150 dexterity. A paragon's is from six tenths to two. Those in `FIXED`
 * have a pace of their own. The wearier one is, the nearer it comes to the
 * slowest.
 *
 * Before it each kind is slow, middling, quick or very quick, and the worse
 * it is hurt the slower it goes.
 *
 * A kind's script, or staff on the panel, may say it outright
 * (`chaseSeconds`): it is then always that.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** A step quicker than this is run, not walked: what a step takes a player on foot. */
export const RUNS_BELOW_MS = 400;

const CLUMSIEST = 25;
const NIMBLEST = 150;
/** Seconds a step, from the quickest to the slowest, from Age of Shadows on. */
const WILD = [0.4, 0.8] as const;
const PARAGON = [0.2, 0.6] as const;

/** Kinds with a pace of their own, from Age of Shadows on. */
const FIXED: ReadonlyMap<string, number> = new Map([
  ['demonknight', 0.38],
  ['fleshrenderer', 0.3],
  ['impaler', 0.38],
  ['mephitis', 0.3],
  ['miasma', 0.3],
  ['rikktor', 0.35],
  ['semidar', 0.3],
  ['vorpalbunny', 0.2],
]);

const kinds = (names: string): ReadonlySet<string> => new Set(names.trim().split(/\s+/));

/** Before Age of Shadows: seconds a step, unhurt, and the kinds that go at it. */
const EARLIER: readonly (readonly [number, ReadonlySet<string>])[] = [
  [
    0.7,
    kinds(`
  antlion arcticogrelord bogle bogthing boneknight crystalelemental darknightcreeper
  earthelemental ettin frostooze frosttroll gazerlarva ghoul golem headlessone juggernaut
  jwilson moundofmaggots mummy ogre ogrelord plaguebeast quagmire rat restlesssoul
  rottingcorpse serado sewerrat skeleton slime walrus yamandon zombie
`),
  ],
  [
    0.55,
    kinds(`
  abysmalhorror acidelemental agapiteelemental alligator ancientlich arcanedaemon
  bakekitsune beetle betrayer bird blackbear blacksoleninfiltratorqueen
  blacksoleninfiltratorwarrior blacksolenqueen blacksolenwarrior blacksolenworker
  bloodelemental boar bogling bonedemon bonemagi brigand bronzeelemental brownbear bull
  bullfrog cat centaur chaosdaemon chicken comwarhorse copperelemental cougar cow crane
  cursed cyclops daemon deathwatchbeetle deathwatchbeetlehatchling deepseaserpent
  desertostard devourer direwolf dog dolphin doppleganger dragon drake dullcopperelemental
  eagle eldergazer enslavedgargoyle evilmage evilmagelord executioner exodusminion
  exodusoverseer fireelemental firegargoyle firesteed fleshgolem forestostard frenziedostard
  frostspider gaman gargoyle gargoyledestroyer gargoyleenforcer gazer giantrat giantserpent
  giantspider gianttoad gibberling goat goldenelemental golemcontroller gorefiend gorilla
  greathart greywolf grimmochdrummel grizzlybear guardian harpy harrower hellcat hellhound
  hind hordeminion horse iceelemental icefiend iceserpent icesnake imp impaler jackrabbit
  jukalord jukamage jukawarrior kappa kazekemono khaldunsummoner khaldunzealot kirin kraken
  lavalizard lavaserpent lavasnake lichlord lizardman llama lysandergathenwale meercaptain
  meereternal meermage meerwarrior minaxwarhorse moloch mongbat morgbergen mountaingoat oni
  orc orcbomber orcbrute orccaptain orcishlord orcishmage packhorse packllama panther
  patchworkskeleton pig plaguespawn polarbear predatorhellcat rabbit ratman ratmanarcher
  ratmanmage ravager redsoleninfiltratorqueen redsoleninfiltratorwarrior redsolenqueen
  redsolenwarrior redsolenworker revenantlion ridablellama ridgeback savage savageridgeback
  scaledswampdragon scorpion seaserpent serpentinedragon shade shadowfiend
  shadowironelemental shadowknight shadowwisp shadowwyrm sheep silversteed skeletaldragon
  skeletalknight skeletalmage skeletalmount skitteringhopper slwarhorse snake snowleopard
  spectralarmour spectre stonegargoyle stoneharpy strongmongbat summoneddaemon
  summonedearthelemental summonedfireelemental summonedwaterelemental swampdragon
  swamptentacle tavarasewel tbwarhorse terathanavenger terathandrone terathanmatriarch
  terathanwarrior timberwolf titan treefellow troll tsukiwolf unicorn valoriteelemental
  vampirebat veriteelemental wailingbanshee wandererofthevoid waterelemental whippingvine
  whitewolf wraith wyvern yomotsuelder yomotsupriest yomotsuwarrior
`),
  ],
  [
    0.275,
    kinds(`
  barracoon eliteninja energyvortex factionberserker factiondeathknight factiondragoon
  factionhenchman factionknight factionmercenary factionnecromancer factionpaladin
  factionsorceress factionwizard fandancer firebeetle fleshrenderer khaldunrevenant
  leviathan mephitis neira pixie rikktor semidar silverserpent vorpalbunny
`),
  ],
];
/** And any other kind's. */
const EARLIER_QUICK = 0.4;
/** How much longer a step takes one all but dead, before Age of Shadows. */
const EARLIER_HURT = 0.8;

const EARLIER_PACE = new Map(
  EARLIER.flatMap(([seconds, names]) => [...names].map((name) => [name, seconds] as const)),
);

/** How many times quicker a paragon is for being one (paragons.ts). */
const PARAGON_QUICKER = 1.2;

export interface Chaser {
  readonly kind: string;
  readonly dex: number;
  readonly hits: number;
  readonly hitsMax: number;
  readonly stam: number;
  readonly stamMax: number;
  readonly paragon?: boolean;
  /** How many times quicker than its kind it is (`setBoost`). */
  readonly quicker?: number;
  /** Its kind's own pace, where that is said. */
  readonly chaseSeconds?: number | undefined;
}

/** The share of something gone, from 0 to 1. */
const gone = (now: number, most: number): number =>
  most > 0 ? Math.min(1, Math.max(0, 1 - now / most)) : 0;

/** Milliseconds a step. */
export function chaseMs(who: Chaser, aos: boolean): number {
  const quicker = who.quicker ?? 1;
  if (who.chaseSeconds !== undefined) return Math.round((who.chaseSeconds * 1000) / quicker);
  if (!aos) {
    const unhurt = (EARLIER_PACE.get(who.kind) ?? EARLIER_QUICK) / quicker;
    return Math.round((unhurt + EARLIER_HURT * gone(who.hits, who.hitsMax)) * 1000);
  }
  const slowest = WILD[1];
  const [least, most] = who.paragon ? PARAGON : WILD;
  const nimble = Math.min(NIMBLEST, Math.max(CLUMSIEST, who.dex)) / NIMBLEST;
  // A paragon's range is already the quicker for its being one: only what it has beyond that counts.
  const fresh = who.paragon
    ? (most - (most - least) * nimble) / Math.max(1, quicker / PARAGON_QUICKER)
    : (FIXED.get(who.kind) ?? most - (most - least) * nimble) / quicker;
  return Math.round((fresh + (slowest - fresh) * gone(who.stam, who.stamMax)) * 1000);
}
