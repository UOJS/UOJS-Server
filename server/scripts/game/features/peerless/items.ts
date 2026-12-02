import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * The peerless altars' keys and fixtures, from Mondain's Legacy on
 * (game/features/peerless/index.ts does what they do).
 *
 * The pieces of each altar's offering: blessed, each with a week to live,
 * counted ten seconds at a time while the world runs, which their tooltip
 * shows in weeks, days, hours, minutes or seconds; gone with a puff when it
 * is up ("The ~1_name~ expired..."). The librarian's key (Cohenn's
 * Misplaced), the dryad's blessing (the Frightened Dryad's Bound to the
 * Land), the Black Order's three keys (each from its sect's leader), the
 * Palace's legs, torso and skull (one of three from a corrosive slime, one
 * time in ten) and the Putrefier's spleen, the Prism's six crystals, and the
 * Twisted Weald's six (Gnaw's fang, Irk's brain, Lady Lissith's silk, Lady
 * Sabrix's eye, and the blighted cotton and thorny briar that grow in the
 * Weald).
 *
 * The master keys an altar hands its owner once the offering is complete:
 * blessed, ten minutes to live (the Prism's eight), and showing the facet of
 * their altar. Double-clicked in the pack within its dungeon, one asks its
 * party within twenty-five tiles whether they would go to the master of the
 * realm. The Palace of Paroxysmus's sixteen are slimy ointment, rubbed on to
 * walk the acid river five minutes, by the owner's party.
 *
 * The fixtures: the altars (the Prism's unseen, its six pillars taking a
 * crystal each), the pads out of each boss's room, the Palace's iron gate,
 * and the Monstrous Interred Grizzle's infernal ooze.
 */

interface PeerlessItems {
  track(thing: Thing): void;
  keyTooltip(thing: Thing): TooltipLine[];
  useMasterKey(thing: Thing, by: Being): void;
  useOintment(thing: Thing, by: Being): void;
  offer(altar: Thing, given: Thing, by: Being): boolean;
  offerAtPillar(pillar: Thing, given: Thing, by: Being): boolean;
  stepPad(pad: Thing, who: Being): void;
  useGate(gate: Thing, by: Being): void;
  stepOoze(ooze: Thing, who: Being): void;
}
const peerless = (thing: Thing): PeerlessItems | undefined =>
  thing.engine.service<PeerlessItems>('peerless');

/** A piece of an offering, by its look and the client's name for it. */
const piece = (
  kind: string,
  name: string,
  graphic: number,
  options: { hue?: number; alsoGraphics?: readonly number[]; label: number },
) =>
  item(kind, {
    name,
    graphic,
    ...(options.hue !== undefined ? { hue: options.hue } : {}),
    ...(options.alsoGraphics ? { alsoGraphics: options.alsoGraphics } : {}),
    since: 'ml',
    onCreate(thing) {
      thing.set('label', options.label);
      if (options.alsoGraphics) {
        const looks = [graphic, ...options.alsoGraphics];
        thing.engine.setGraphic(thing, looks[Math.floor(Math.random() * looks.length)]!);
      }
      peerless(thing)?.track(thing);
    },
    tooltip: (thing) => peerless(thing)?.keyTooltip(thing) ?? [],
    // What grows in the Twisted Weald stays where it grew until it is picked.
    onDecay: (thing) => (thing.data['grown'] === true ? false : undefined),
  });

const pieces = [
  piece('librarians key', "librarian's key", 0x0ff3, { label: 1074347 }),
  piece('dryads blessing', "Dryad's Blessing", 0x021c, { hue: 0x0488, label: 1074345 }),
  piece('tiger claw key', 'tiger claw key', 0x2002, { hue: 105, label: 1074342 }),
  piece('serpent fang key', 'serpent fang key', 0x2002, { hue: 53, label: 1074341 }),
  piece('dragon flame key', 'dragon flame key', 0x2002, { hue: 42, label: 1074343 }),
  piece('coagulated legs', 'coagulated legs', 0x1cdf, { label: 1074327 }),
  piece('partially digested torso', 'partially digested torso', 0x1d9f, { label: 1074326 }),
  piece('gelatanous skull', 'gelatanous skull', 0x1ae0, { label: 1074328 }),
  piece('spleen of the putrefier', 'spleen of the putrefier', 0x1cee, { label: 1074329 }),
  piece('jagged crystals', 'jagged crystals', 0x223e, { hue: 0x2b2, label: 1074265 }),
  piece('broken crystals', 'broken crystals', 0x2247, { hue: 0x2b2, label: 1074261 }),
  piece('pieces of crystal', 'pieces of crystal', 0x2245, { hue: 0x2b2, label: 1074263 }),
  piece('crushed crystals', 'crushed crystals', 0x223c, { hue: 0x47e, label: 1074262 }),
  piece('scattered crystals', 'scattered crystals', 0x2248, { hue: 0x47e, label: 1074264 }),
  piece('shattered crystals', 'shattered crystals', 0x223f, { hue: 0x47e, label: 1074266 }),
  piece('blighted cotton', 'blighted cotton', 0x02db, { hue: 0x35, label: 1074331 }),
  piece('gnaws fang', "Gnaw's fang", 0x10e8, { hue: 0x174, label: 1074332 }),
  piece('irks brain', "Irk's brain", 0x1cf0, { hue: 0x453, label: 1074335 }),
  piece('lissiths silk', "Lissith's silk", 0x2001, { hue: 0x4fb, label: 1074333 }),
  piece('sabrixs eye', "Sabrix's eye", 0x0f87, { hue: 0x480, label: 1074336 }),
  piece('thorny briar', 'thorny briar', 0x3020, {
    hue: 0x214,
    alsoGraphics: [0x3021, 0x3022, 0x3023, 0x3024],
    label: 1074334,
  }),
];

/** A master key: the altar it opens, and its facet, are written on it as it is handed over. */
const master = (
  kind: string,
  name: string,
  graphic: number,
  options: { hue?: number; label: number; ointment?: boolean },
) =>
  item(kind, {
    name,
    graphic,
    ...(options.hue !== undefined ? { hue: options.hue } : {}),
    since: 'ml',
    onCreate(thing) {
      thing.set('label', options.label);
      peerless(thing)?.track(thing);
    },
    onUse(thing, by) {
      if (options.ointment) peerless(thing)?.useOintment(thing, by);
      else peerless(thing)?.useMasterKey(thing, by);
    },
    tooltip: (thing) => peerless(thing)?.keyTooltip(thing) ?? [],
  });

const masters = [
  master('bedlam key', 'master key', 0x0ff3, { label: 1074348 }),
  master('blighted grove key', "dryad's curse", 0x021c, { label: 1074346 }),
  master('citadel key', 'black order key', 0x1012, { hue: 0x489, label: 1074344 }),
  master('paroxysmus key', 'slimy ointment', 0x0efb, {
    hue: 0x497,
    label: 1074330,
    ointment: true,
  }),
  master('prism of light key', 'master key', 0x0e27, { label: 1074348 }),
  master('twisted weald key', 'Essence of Wind', 0x0e26, { hue: 0x481, label: 1075802 }),
];

const fixtures = [
  // An altar takes the pieces dropped on it; its look is its dungeon's, set as it is placed.
  item('peerless altar', {
    name: 'altar',
    graphic: 0x207e,
    since: 'ml',
    onReceive: (altar, given, by) => peerless(altar)?.offer(altar, given, by) ?? false,
  }),
  item('prism of light pillar', {
    name: 'pedestal', // 1024643
    graphic: 0x207d,
    since: 'ml',
    onReceive: (pillar, given, by) => peerless(pillar)?.offerAtPillar(pillar, given, by) ?? false,
  }),
  // The way out of a boss's room: asked first, unless a ghost.
  item('peerless teleporter', {
    name: 'teleporter',
    graphic: 0x1bc3,
    since: 'ml',
    ghosts: true,
    onStep: (pad, who) => peerless(pad)?.stepPad(pad, who),
  }),
  item('paroxysmus iron gate', {
    name: 'iron gate',
    graphic: 0x0857,
    since: 'ml',
    onUse: (gate, by) => peerless(gate)?.useGate(gate, by),
  }),
  // The Grizzle's acid: a pool that burns, or eats at what is worn; never saved.
  item('infernal ooze', {
    name: 'infernal ooze',
    graphic: 0x122a,
    hue: 0x95,
    since: 'ml',
    passing: true,
    onStep: (ooze, who) => peerless(ooze)?.stepOoze(ooze, who),
  }),
];

export default [...pieces, ...masters, ...fixtures];
