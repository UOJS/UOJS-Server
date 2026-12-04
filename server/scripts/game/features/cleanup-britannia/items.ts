import {
  item,
  type Being,
  type ItemKind,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { PIGMENTS, PIGMENT_GRAPHIC, PIGMENT_USES } from './_data.ts';
import type { CleanupBritannia } from './index.ts';
import type { TownCriers } from '../../people/town-criers.ts';
import { imprisoned } from '../peerless/items-drops.ts';

/**
 * Clean Up Britannia's rewards that are things of their own, from High Seas
 * (game/features/cleanup-britannia/index.ts gives them for points; the sets are
 * game/items/set-pieces.ts's, the deeds of tiles, barding, the dragon's
 * head, the fire pit and the archery butte game/housing/addons-items.ts's, and the
 * scroll of alacrity and the refinement amalgamator their own files'):
 *
 * - The five robes with words on them (Humans & Elves are our friends!,
 *   Gargoyles are our friends!, We are pirates!, Follower of Bane, Queen Dawn
 *   Forever): blessed, of a dyed colour at random.
 * - Things to set about a house: lily pads, four mushrooms, a yucca tree,
 *   bamboo, two elven tapestries, a nest with eggs, the presentation stone,
 *   and the table lamp, lit and put out by using it.
 * - Sherry the Mouse's statue: locked down in a house, asked for the "news"
 *   within twelve tiles by one who sees it, it says the town criers' news of
 *   every town, a line every three seconds ("Some of the latest news!"), or
 *   "I have no news at this time."
 * - The mailbox: a box anyone may drop into, lifted from as the house allows
 *   its secure containers to be, showing full while it holds anything and
 *   saying who sent each thing ("Sent by").
 * - The chests of drawers, plain and footed, which hold things.
 * - Nocturne Earrings (night sight); the five boots of two of a resistance
 *   (Snake Skin, Lava Lizard, Ice Wyrm, Crystal Hydra, Thrasher).
 * - The slayer instruments: Nature's Tears (fey), Primordial Decay
 *   (elemental) and Arachnid Doom, each a drum, a lute or a lap harp by
 *   chance ("Random Drum, Lute or Lap Harp Selected", the rewards' words),
 *   of 450 uses each (Publish 86: "uses increased from 250 to 450").
 * - Publish 86's six talismans: the Lucky Charm, the Soldier's Medal, the
 *   Duelist's Edge, the Necromancer's Phylactery, the Wizard's Curio and the
 *   Mystic's Memento.
 * - The beehive: a honeypot every four hours (the first after a minute), ten
 *   at the most, taken as a jar of honey by using it within two tiles. Locked
 *   down in a house its bees fly about it, gone again when it is let go
 *   (index.ts, told by the houses system).
 * - The pigments, each of its colour and five uses, dyeing an artifact or a
 *   thing of a coloured material in the pack, not locked down.
 * - A Vollem Held in Crystal (Publish 86), a creature imprisoned as the
 *   peerless bosses' are, bonded to whoever breaks it.
 * - The steward deed (Publish 78), the trash barrel staff may set out in
 *   town, and the Cleanup Officer's and steward's own (index.ts).
 */
const cleanup = (by: Being): CleanupBritannia | undefined =>
  by.engine.service<CleanupBritannia>('cleanup-britannia');

/** A thing named by the client's words, from High Seas. */
const named = (
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { weight?: number } = {},
): ItemKind => {
  const { weight, onCreate, ...rest } = more;
  return item(key, {
    graphic,
    since: 'hs',
    ...rest,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (weight !== undefined) thing.set('weight', weight);
      onCreate?.(thing);
    },
  });
};

/** An artifact of the rewards: its look, words, colour and properties. */
const artifact = (
  key: string,
  graphic: number,
  cliloc: number,
  hue: number,
  dressed: {
    properties?: Record<string, number>;
    resists?: Record<string, number>;
    skillBonuses?: Record<string, number>;
  },
  more: Partial<ItemScript> = {},
): ItemKind =>
  item(key, {
    graphic,
    since: 'hs',
    ...more,
    onCreate: (thing) => dressArtifact(thing, { key, cliloc, graphic, hues: [hue], ...dressed }),
  });

// ---- the robes ---------------------------------------------------------------------

const robes = (
  [
    ['humans and elves robe', 1151202],
    ['gargoyles are our friends robe', 1151203],
    ['we are pirates robe', 1151204],
    ['follower of bane robe', 1151205],
    ['queen dawn forever robe', 1151206],
  ] as const
).map(([key, cliloc]) =>
  named(key, 0x1f03, cliloc, {
    onCreate(thing) {
      thing.set('blessed', true);
      // A dyed colour: one of the dye tub's.
      thing.setHue(1302 + Math.floor(Math.random() * 53));
    },
  }),
);

// ---- for the house -----------------------------------------------------------------

const decoration: ItemKind[] = [
  named('lilly pad', 0xdbc, 1023516, { weight: 1 }),
  named('lilly pads', 0xdbe, 1023518, { weight: 1 }),
  named('mushrooms one', 0x0d0f, 1023340, { weight: 1 }),
  named('mushrooms two', 0x0d12, 1023340, { weight: 1 }),
  named('mushrooms three', 0x0d10, 1023340, { weight: 1 }),
  named('mushrooms four', 0x0d13, 1023340, { weight: 1 }),
  named('yucca tree', 0x0d37, 1023383, { weight: 10 }),
  named('cleanup bamboo', 0x246d, 1029324, { weight: 10 }),
  named('sophisticated elven tapestry', 0x2d70, 1151222, { weight: 1 }),
  named('ornate elven tapestry', 0x2d72, 1031633, { weight: 1 }),
  named('nest with eggs', 0x1ad4, 1026868, { hue: 2415, weight: 2 }),
  named('presentation stone', 0x32f2, 1154745, { weight: 5 }),
  named('cleanup table lamp', 0x49c1, 1151220, {
    alsoGraphics: [0x49c2],
    weight: 1,
    // Lit and put out by using it.
    onUse: (lamp, by) => {
      if (!lamp.spot && !lamp.isWithin(by.pack ?? lamp)) return;
      lamp.engine.setGraphic(lamp, lamp.graphic === 0x49c2 ? 0x49c1 : 0x49c2);
    },
  }),
  named('sherry the mouse statue', 0x20d0, 1080171, {
    weight: 1,
    onCreate: (thing) => thing.set('blessed', true),
  }),
  named('chest of drawers', 0x0a2c, 1022604, { weight: 25 }),
  named('footed chest of drawers', 0x0a30, 1151221, { weight: 25 }),
  // The 12th anniversary's gift first (Stygian Abyss, Publish 61; game/features/anniversary-gifts/items.ts), and Clean Up Britannia's after.
  named('mailbox', 0x4142, 1113927, {
    since: 'sa',
    alsoGraphics: [0x4141, 0x4143, 0x4144],
    weight: 5,
    onReceive: (box, given, by) => cleanup(by)?.mailed(box, given, by),
  }),
  named('beehive', 2330, 1080263, {
    weight: 10,
    onCreate: (hive) => hive.set('honeyAt', Date.now() + 60_000),
    onUse: (hive, by) => cleanup(by)?.useBeehive(hive, by),
    tooltip: (hive) => [
      {
        cliloc: 1080202,
        args: String(
          hive.engine.service<CleanupBritannia>('cleanup-britannia')?.honeypots(hive) ?? 0,
        ),
      },
    ], // Honeypots: ~1_COUNT~
  }),
];

/** Sherry's statue hears "news" within twelve tiles while it is locked down, and says the criers' news of every town. */
export function sherryHears(statue: Thing, by: Being): void {
  const engine = statue.engine;
  if (statue.data['lockedDown'] === undefined || by.dead) return;
  const spot = statue.spot;
  if (!spot || statue.map !== by.map || by.distanceTo(spot) > 12 || !by.lineTo(statue)) return;
  // Until when it is speaking, by the wall clock: kept on the statue, it must not outlast a shard stopped mid-word.
  const speaking = statue.data['speaking'];
  if (typeof speaking === 'number' && speaking > Date.now()) return;
  const news = engine.service<TownCriers>('town-criers')?.news() ?? [];
  if (news.length === 0) return statue.sayCliloc(1005643); // I have no news at this time.
  const piece = news[Math.floor(Math.random() * news.length)]!;
  statue.set('speaking', Date.now() + (1 + piece.lines.length * 3) * 1000);
  statue.sayCliloc(502978); // Some of the latest news!
  piece.lines.forEach((line, i) =>
    engine.later(1 + i * 3, () => {
      if (statue.exists) statue.say(line, 0x3b2);
    }),
  );
  engine.later(1 + piece.lines.length * 3, () => statue.set('speaking', undefined));
}

// ---- to wear ------------------------------------------------------------------------

const wearables: ItemKind[] = [
  artifact('nocturne earrings', 0x1f07, 1080189, 0x3e5, { properties: { nightSight: 1 } }),
  ...(
    [
      ['snake skin boots', 1080122, 0x7d9, 'poison'],
      ['boots of the lava lizard', 1151207, 0x674, 'fire'],
      ['boots of the ice wyrm', 1151208, 0x482, 'cold'],
      ['boots of the crystal hydra', 1151209, 0x47e, 'energy'],
      ['boots of the thrasher', 1151210, 0x497, 'physical'],
    ] as const
  ).map(([key, cliloc, hue, resist]) =>
    artifact(key, 0x170b, cliloc, hue, { resists: { [resist]: 2 } }),
  ),
  ...(
    [
      [
        'lucky charm',
        0x2f5b,
        1154725,
        1923,
        { regenHits: 1, regenStam: 1, regenMana: 1, luck: 150 },
        {},
      ],
      [
        'soldiers medal',
        0x2f5b,
        1154726,
        1902,
        { hitChance: 5, regenStam: 2, damageIncrease: 20 },
        { Tactics: 10 },
      ],
      [
        'duelists edge',
        0x2f58,
        1154727,
        1902,
        { regenStam: 2, hitChance: 5, damageIncrease: 20 },
        { Anatomy: 10 },
      ],
      [
        'necromancers phylactery',
        0x2f5a,
        1154728,
        1912,
        { regenMana: 1, lowerReagentCost: 10, spellDamage: 5 },
        { 'Spirit Speak': 10 },
      ],
      [
        'wizards curio',
        0x2f58,
        1154729,
        1912,
        { regenMana: 1, lowerReagentCost: 10, spellDamage: 5 },
        { 'Evaluating Intelligence': 10 },
      ],
      [
        'mystics memento',
        0x2f5b,
        1154730,
        1912,
        { regenMana: 1, lowerReagentCost: 10, spellDamage: 5 },
        { Focus: 10 },
      ],
    ] as const
  ).map(([key, graphic, cliloc, hue, properties, skillBonuses]) =>
    artifact(key, graphic, cliloc, hue, {
      properties: { ...properties },
      ...(Object.keys(skillBonuses).length > 0
        ? { skillBonuses: { ...(skillBonuses as Record<string, number>) } }
        : {}),
    }),
  ),
];

// ---- the slayer instruments ------------------------------------------------------------

const DRUM_USES = 450;
/** What a slayer instrument may be: a drum, a lute or a lap harp. */
const DRUM_LOOKS = [0x0e9c, 0x0eb3, 0x0eb2] as const;
const play = (thing: Thing, by: Being): void =>
  by.engine.service<{ play(instrument: Thing, by: Being): void }>('barding')?.play(thing, by);
const drums: ItemKind[] = (
  [
    ['natures tears', 1154373, 2075, 'fey', 5],
    ['primordial decay', 1154723, 1927, 'elemental ban', 4],
    ['arachnid doom', 1154724, 1944, 'arachnid doom', 4],
  ] as const
).map(([key, cliloc, hue, slayer, weight]) =>
  item(key, {
    graphic: 0x0e9c,
    hue,
    since: 'hs',
    onCreate(drum) {
      const look = DRUM_LOOKS[Math.floor(Math.random() * DRUM_LOOKS.length)]!;
      if (look !== drum.graphic) drum.engine.setGraphic(drum, look);
      drum.set('cliloc', cliloc);
      drum.set('slayer', slayer);
      drum.set('uses', DRUM_USES);
      drum.set('weight', weight);
    },
    onUse: play,
    tooltip: (drum) => [{ cliloc: 1060584, args: String(Number(drum.data['uses'] ?? DRUM_USES)) }], // uses remaining: ~1_val~
  }),
);

// ---- the pigments ---------------------------------------------------------------------

const pigments: ItemKind[] = PIGMENTS.map((one) =>
  item(one.key, {
    graphic: PIGMENT_GRAPHIC,
    hue: one.hue,
    since: 'hs',
    onCreate(pot) {
      pot.set('cliloc', one.cliloc);
      pot.set('uses', PIGMENT_USES);
      pot.set('cleanupPigment', true);
    },
    onUse: (pot, by) => cleanup(by)?.usePigment(pot, by),
    tooltip: (pot) => [{ cliloc: 1060584, args: String(Number(pot.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
  }),
);

// ---- the rest ---------------------------------------------------------------------------

const others: ItemKind[] = [
  imprisoned(
    'vollem held in crystal',
    'A Vollem Held in Crystal',
    0x1f19,
    'vollemheld',
    1154,
    'hs',
  ),
  named('steward deed', 0x14f0, 1153344, {
    onCreate: (deed) => deed.set('blessed', true),
    onUse: (deed, by) => cleanup(by)?.useStewardDeed(deed, by),
  }),
  // A trash barrel staff may set out where they will: "Trash - Keep Britannia Clean".
  item('cleanup trash barrel', {
    name: 'Trash - Keep Britannia Clean',
    graphic: 0x0fae,
    hue: 2500,
    since: 'hs',
    onCreate: (barrel) => barrel.setFixed(true),
  }),
];

export default [...robes, ...decoration, ...wearables, ...drums, ...pigments, ...others];
