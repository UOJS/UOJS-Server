import { creature, system, type Being, type Thing } from '@uojs/server/scripting';
import { chain, mlQuest, mlQuester, obtain, slay, type MlQuests } from '../../quests/_ml-quests.ts';
import { look } from '../../people/_giver.ts';
import { MEN } from '../../people/_people.ts';
import { inEodon } from '../valley-of-eodon/_data.ts';
import { FELUCCA, QUESTS, SOUTH_SEA, SOUTH_SEA_NAME, TRAMMEL, inPits, type Side } from './_data.ts';
import type { MyrmidexThreat } from './index.ts';

/**
 * The Myrmidex Threat's quests, from Time of Legends' Publish 93 (31 May
 * 2016). "Upon victory, players will be able to embark on the quest lines
 * offered by Professor Ellie Rafkin in Sir Geoffrey's Camp or the Barrab
 * Tinker in the Barrab Village": none of them is offered to one who has not
 * pledged to its side and won in the pits (1156778, 1156779;
 * features/myrmidex-threat/index.ts). Their words are the client's (1156751 to
 * 1156841).
 *
 * For the Myrmidex, Yar the Barrab Tinker (Barrab village, 169,1813):
 *
 * - The Zealotry of Zipactriotl: the stasis chamber's four parts, marked as
 *   quest items. Then the Destruction of Zipactriotl: slay it in the Kotl
 *   antechamber (the Idol of Zipactriotl in the Great Pyramid, west of the
 *   moongate). Its reward is the Myrmidex reward bag (features/myrmidex-threat/items.ts).
 * - Hidden Treasures (Carroll the Gemologist, the Shimmering Jewel in
 *   Vesper): a perfect emerald, a white pearl and a brilliant amber, for
 *   "an adeptly drawn treasure map" (of the third level, for any of six
 *   facets) whose chest holds the stasis chamber activator.
 * - The Salty Sea (Bront the Captain, the Horse's Head in Jhelom): ten water
 *   elementals, ten sea serpents, ten deep sea serpents and five krakens in
 *   the South Britannian Sea, for a message in a bottle whose wreck's chest
 *   holds the regulator, "No fishing skill is needed" to fish it up.
 * - A Tinker's Task (Eriathwen the Golem Maker, the Tinker's Guild in
 *   Britain): 500 iron ingots, 25 gears, 5 power crystals and 2 clockwork
 *   assemblies, for the stator.
 * - The power core: the Collector of Oddities in the Lycaeum (Moonglow)
 *   sells it, 101,250 gold. (Its trap training kits are Endless Journey's.)
 *
 * For the Eodonians, Professor Ellie Rafkin (Sir Geoffrey's camp, 261,1742),
 * who sells the Unabridged Atlas of Eodon (62,500 gold):
 *
 * - Exterminating the Infestation: the bottled Myrmidex pheromone, the
 *   bottle of concentrated insecticide and the Myrmidex population report.
 *   Then Insecticide and Regicide: slay the Myrmidex Queen in her lair. Its
 *   reward is the Eodonian reward bag.
 * - Pest Control (Lieutenant Foxx, close by): twenty myrmidex larvae,
 *   fifteen drones and ten warriors in the Valley, for the report.
 * - Getting Even (Yero the Gambler, the Modest Damsel in New Magincia): win
 *   three games each of Chuckle's Luck, Hi-Middle-Lo and Dice Rider at
 *   Fortune's Fire Casino, for the insecticide (1156795 at each win).
 * - Of Vorpals and Lettuces (Alida the Gardener, Delucia): slay a vorpal
 *   bunny in Delucia ("plant a green thorn in the nearby field to summon
 *   it"), for the pheromone.
 *
 * The givers stand where the threat's spawners keep them.
 *
 * Offered as "myrmidex-quests". Told: `myrmidex-quests.casino-win`.
 */

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));
const threatOf = (who: Being) => who.engine.service<MyrmidexThreat>('myrmidex-threat');

/** Only to one of a side, victorious in the pits. */
const mayTake =
  (side: Side) =>
  (who: Being): boolean => {
    if (threatOf(who)?.mayQuest(who, side) === true) return true;
    // Said once, though the engine asks more than once as the giver is talked to.
    const now = who.engine.now();
    if (Number(who.data['myrmidexRefusedAt'] ?? -1) === now) return false;
    who.data['myrmidexRefusedAt'] = now;
    // You must pledge allegiance to the Myrmidex (Eodonians) and defeat the Eodonians (Myrmidex) in the Myrmidex Pits before you can embark on this quest. ...
    who.tellCliloc(side === 'myrmidex' ? 1156778 : 1156779);
    return false;
  };

// ---- the Myrmidex's ---------------------------------------------------------------------------

mlQuest({
  key: QUESTS.zealotry,
  title: 1156751, // The Zealotry of Zipactriotl
  description: 1156752,
  refuse: 1156753,
  uncomplete: 1156754,
  complete: 1156755,
  chain: 'myrmidex alliance',
  next: QUESTS.destruction,
  objectives: [
    obtain('stasis chamber power core', 'Stasis Chamber Power Core', 1, { image: 40155 }),
    obtain('stasis chamber activator', 'Stasis Chamber Activator', 1, { image: 40158 }),
    obtain('stasis chamber regulator', 'Stasis Chamber Regulator', 1, { image: 40157 }),
    obtain('stasis chamber stator', 'Stasis Chamber Stator', 1, { image: 40156 }),
  ],
  rewards: [{ name: 1156756 }], // A step closer to destroying Zipactriotl...
  canOffer: mayTake('myrmidex'),
  since: 'tol',
});

mlQuest({
  key: QUESTS.destruction,
  title: 1156757, // The Destruction of Zipactriotl
  description: 1156758,
  refuse: 1156760,
  uncomplete: 1156761,
  complete: 1156762,
  chain: 'myrmidex alliance',
  objectives: [slay('Zipactriotl', 1, 'zipactriotl')],
  rewards: [{ name: 1156756, item: 'myrmidex reward bag' }], // A step closer to destroying Zipactriotl...
  canOffer: (who) => threatOf(who)?.mayQuest(who, 'myrmidex') === true,
  since: 'tol',
});

chain('myrmidex alliance', [QUESTS.zealotry, QUESTS.destruction]);

/** The gemologist's treasure map: of the third level, for one of six facets, its chest holding the activator. */
function hiddenTreasuresMap(who: Being): void {
  const maps = who.engine.service<{
    make(into: Thing, level: number, facet: number): Thing | undefined;
  }>('treasure-maps');
  const facet = [2, 3, 4, 5, TRAMMEL, FELUCCA][random(0, 5)]!;
  const into = who.pack;
  if (!maps || !into) return;
  const map = maps.make(into, 3, facet) ?? maps.make(into, 3, TRAMMEL);
  if (!map) return;
  map.set('chestAlso', 'stasis chamber activator');
  map.set('loreLine', { cliloc: 1156811 }); // *A Special Map Thought to Lead to Lost Kotl Technology*
}

mlQuest({
  key: QUESTS.treasures,
  title: 1156800, // Hidden Treasures
  description: 1156801,
  refuse: 1156804,
  uncomplete: 1156803,
  complete: 1156805,
  objectives: [
    obtain('perfect emerald', 'Perfect Emerald', 1, { image: 0x3194 }),
    obtain('white pearl', 'White Pearl', 1, { image: 0x3196 }),
    obtain('brilliant amber', 'Brilliant Amber', 1, { image: 0x3199 }),
  ],
  rewards: [{ name: 'A Special Treasure Map', give: hiddenTreasuresMap }],
  canOffer: mayTake('myrmidex'),
  since: 'tol',
});

/** The captain's message in a bottle: of the third level, for Trammel or Felucca, its wreck's chest holding the regulator. */
function saltySeaBottle(who: Being): void {
  const bottle = who.give('message in a bottle', 1);
  if (!bottle) return;
  bottle.set('level', 3);
  bottle.set('facet', Math.random() < 0.5 ? TRAMMEL : FELUCCA);
  bottle.set('chestAlso', 'stasis chamber regulator');
  bottle.set('loreLine', { cliloc: 1156806 }); // *Coordinates to a Shipwreck thought to have Lost Kotl Technology*
}

const inSouthSea = { region: SOUTH_SEA_NAME };
mlQuest({
  key: QUESTS.saltySea,
  title: 1156807, // The Salty Sea
  description: 1156808,
  refuse: 1156812,
  uncomplete: 1156813,
  complete: 1156814,
  objectives: [
    slay('Water Elemental', 10, 'waterelemental', inSouthSea),
    slay('Sea Serpent', 10, 'seaserpent', inSouthSea),
    slay('Deep Sea Serpent', 10, 'deepseaserpent', inSouthSea),
    slay('Kraken', 5, 'kraken', inSouthSea),
  ],
  rewards: [{ name: 'A Special Message in a Bottle', give: saltySeaBottle }],
  canOffer: mayTake('myrmidex'),
  since: 'tol',
});

mlQuest({
  key: QUESTS.tinker,
  title: 1156815, // A Tinker's Task
  description: 1156816,
  refuse: 1156817,
  uncomplete: 1156818,
  complete: 1156819,
  objectives: [
    obtain('iron ingot', 'Iron Ingot', 500, { image: 0x1bf2 }),
    obtain('gears', 'Gears', 25, { image: 0x1053 }),
    obtain('power crystal', 'Power Crystal', 5, { image: 0x1f1c }),
    obtain('clockwork assembly', 'Clockwork assembly', 2, { image: 0x1ea8 }),
  ],
  rewards: [{ name: 'Stasis Chamber Stator', item: 'stasis chamber stator' }],
  canOffer: mayTake('myrmidex'),
  since: 'tol',
});

// ---- the Eodonians' --------------------------------------------------------------------------

mlQuest({
  key: QUESTS.infestation,
  title: 1156763, // Exterminating the Infestation
  description: 1156764,
  refuse: 1156767,
  uncomplete: 1156768,
  complete: 1156769,
  chain: 'eodonian alliance',
  next: QUESTS.regicide,
  objectives: [
    obtain('bottled myrmidex pheromone', 'Bottled Myrmidex Pheromone', 1, { image: 3836 }),
    obtain('bottle of concentrated insecticide', 'Bottle of Concentrated Insecticide', 1, {
      image: 22344,
    }),
    obtain('myrmidex population report', 'Myrmidex Population Report', 1, {
      image: 18098,
      hue: 467,
    }),
  ],
  rewards: [{ name: 1156766 }], // A step closer to destroying the Myrmidex Queen...
  canOffer: mayTake('eodonians'),
  since: 'tol',
});

mlQuest({
  key: QUESTS.regicide,
  title: 1156770, // Insecticide and Regicide
  description: 1156771,
  refuse: 1156767,
  uncomplete: 1156773,
  complete: 1156774,
  chain: 'eodonian alliance',
  objectives: [slay('Myrmidex Queen', 1, 'myrmidexqueen')],
  rewards: [{ name: 1156766, item: 'eodonian reward bag' }], // A step closer to destroying the Myrmidex Queen...
  canOffer: (who) => threatOf(who)?.mayQuest(who, 'eodonians') === true,
  since: 'tol',
});

chain('eodonian alliance', [QUESTS.infestation, QUESTS.regicide]);

// "They've got to be Myrmidex in the Valley - stay out of the Myrmidex Pits!" (1156788)
const inValley = { which: (victim: Being) => inEodon(victim) && !inPits(victim) };
mlQuest({
  key: QUESTS.pests,
  title: 1156785, // Pest Control
  description: 1156776,
  refuse: 1156787,
  uncomplete: 1156788,
  complete: 1156789,
  objectives: [
    slay('Myrmidex Larvae', 20, 'myrmidexlarvae', inValley),
    slay('Myrmidex Drone', 15, 'myrmidexdrone', inValley),
    slay('Myrmidex Warrior', 10, 'myrmidexwarrior', inValley),
  ],
  rewards: [{ name: 'Myrmidex Population Report', item: 'myrmidex population report' }],
  canOffer: mayTake('eodonians'),
  since: 'tol',
});

/** The casino's three games, by the casino's name for each, its line in the window and its name in the word of a win. */
const GAMES: readonly (readonly [game: string, line: number, name: string])[] = [
  ['chuckles', 1156792, "Chuckles' Luck"], // Win 3 Games of "Chuckle's Luck" at the Fortune's Fire Casino
  ['hi-middle-low', 1156793, 'Hi-Middle-Low'], // Win 3 games of "Hi-Middle-Lo" at the Fortune's Fire Casino
  ['dice-rider', 1156794, 'Dice Rider'], // Win 3 games of "Dice Rider" at the Fortune's Fire Casino
];
const WINS = 3;
mlQuest({
  key: QUESTS.gettingEven,
  title: 1156790, // Getting Even
  description: 1156791,
  refuse: 1156796,
  uncomplete: 1156797,
  complete: 1156798,
  objectives: GAMES.map(([, line]) => ({
    kind: 'simple' as const,
    description: line,
    amount: WINS,
  })),
  rewards: [
    { name: 'A Bottle Of Concentrated Insecticide', item: 'bottle of concentrated insecticide' },
  ],
  canOffer: mayTake('eodonians'),
  since: 'tol',
});

mlQuest({
  key: QUESTS.vorpals,
  title: 1156780, // Of Vorpals and Lettuces
  description: 1156781,
  refuse: 1156782,
  uncomplete: 1156783,
  complete: 1156784,
  objectives: [slay('Vorpal Bunny', 1, 'vorpalbunny', { region: 'Delucia' })],
  rewards: [{ name: 'Bottled Myrmidex Pheromone', item: 'bottled myrmidex pheromone' }],
  canOffer: mayTake('eodonians'),
  since: 'tol',
});

mlQuester('yar', { quests: [QUESTS.zealotry] });
mlQuester('carroll', { quests: [QUESTS.treasures] });
mlQuester('bront', { quests: [QUESTS.saltySea] });
mlQuester('eriathwen', { quests: [QUESTS.tinker] });
mlQuester('ellierafkin', { quests: [QUESTS.infestation] });
mlQuester('foxx', { quests: [QUESTS.pests], callouts: [1156619] }); // Fall in now! These Myrmidex aren't going to slay themselves! ...
mlQuester('yero', { quests: [QUESTS.gettingEven] });
mlQuester('alida', { quests: [QUESTS.vorpals] });

// ---- who gives them ---------------------------------------------------------------------------

const givers = [
  creature(
    'yar',
    look({
      name: 'Yar',
      title: 'the Barrab Tinker',
      hue: 34214,
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x144f, 13, 1828], // bone chest
        [0x2778, 6, 1828], // decorative plate kabuto
        [0x278a, 4, 1828], // leather haidate
        [0x170d, 3, 1828], // sandals
        [0x0fb5, 1, 1828], // sledge hammer
      ],
    }),
  ),
  creature(
    'carroll',
    look({
      name: 'Carroll',
      title: 'the Gemologist',
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x1efd, 5, 0], // fancy shirt
        [0x27a0, 22, 1366], // jin-baori
        [0x1539, 4, 1336], // long pants
        [0x1088, 10, 0], // gold necklace
        [0x1086, 9, 0], // gold bracelet
        [0x108a, 8, 0], // gold ring
        [0x170f, 3, 0], // shoes
      ],
    }),
  ),
  creature(
    'bront',
    look({
      name: 'Bront',
      title: 'the Captain',
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x171b, 6, 0], // tricorne hat
        [0x9985, 17, 0], // epaulette
        [0x1541, 17, 0], // body sash
        [0x2fc6, 5, 0], // elven shirt
        [0x2fb4, 12, 0], // woodland belt
        [0x279c, 4, 0], // tattsuke-hakama
        [0x170d, 3, 0], // sandals
      ],
    }),
  ),
  creature(
    'eriathwen',
    look({
      name: 'Eriathwen',
      title: 'the Golem Maker',
      female: true,
      race: 'elf',
      hue: 0x847e,
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x2fc6, 5, 164], // elven shirt
        [0x2fc3, 4, 1114], // elven pants
        [0x2fc4, 3, 1828], // elven boots
      ],
    }),
  ),
  creature('collector of oddities', {
    ...look({
      name: 'Collector of Oddities',
      title: 'the collector of oddities',
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x1efd, 5, 1156], // fancy shirt
        [0x1f7b, 17, 1316], // doublet
        [0x2fc3, 4, 1151], // elven pants
        [0x1515, 20, 1151], // cloak
        [0x2fc4, 3, 2007], // elven boots
      ],
    }),
    givenNames: MEN,
    sells: [
      { item: 'stasis chamber power core', price: 101250, stock: 500 },
      // From Endless Journey, Publish 105's trap training kits (game/features/treasure-maps/forgotten-treasures.ts).
      { item: 'circuit trap training kit', price: 99375, stock: 500, since: 'ej' },
      { item: 'cylinder trap training kit', price: 99375, stock: 500, since: 'ej' },
      { item: 'slider trap training kit', price: 99375, stock: 500, since: 'ej' },
    ],
  }),
  creature('ellie rafkin', {
    ...look({
      name: 'Ellie Rafkin',
      title: 'the Professor',
      female: true,
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x1efd, 5, 0], // fancy shirt
        [0x1537, 24, 933], // kilt
        [0x1711, 3, 1], // thigh boots
      ],
    }),
    sells: [{ item: 'unabridged atlas of eodon', price: 62500, stock: 500 }],
  }),
  creature(
    'foxx',
    look({
      name: 'Foxx',
      title: 'the Lieutenant',
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x1415, 13, 0], // plate chest
        [0x1411, 4, 0], // plate legs
        [0x1541, 17, 1828], // body sash
        [0x1bc4, 2, 0], // order shield
        [0x0f61, 1, 0], // longsword
      ],
    }),
  ),
  creature(
    'yero',
    look({
      name: 'Yero',
      title: 'the Gambler',
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x152e, 4, 0], // short pants
        [0x170d, 3, 0], // sandals
      ],
    }),
  ),
  creature(
    'alida',
    look({
      name: 'Alida',
      title: 'the Gardener',
      female: true,
      hue: 'skin',
      hair: ['random', 'hair'],
      stats: [100, 100, 25],
      stands: true,
      since: 'tol',
      wears: [
        [0x1517, 5, 0], // shirt
        [0x1539, 4, 1], // long pants
        [0x153b, 12, 263], // half apron
        [0x13c6, 7, 0], // leather gloves
        [0x1713, 6, 0], // floppy hat
      ],
    }),
  ),
];

// ---- the system: the South Britannian Sea, and the casino's wins --------------------------------------

const quests = system(
  'myrmidex-quests',
  ({ engine, shard, use, on, region }) => {
    // The South Britannian Sea, where The Salty Sea's creatures are to be slain, on both Britannias.
    for (const map of [FELUCCA, TRAMMEL]) region(SOUTH_SEA_NAME, [SOUTH_SEA], { map });

    // A game won at Fortune's Fire Casino counts toward Getting Even.
    on('fire-casino.played', (data) => {
      if (!engine.era.atLeast('tol') || Number(data['won'] ?? 0) <= 0) return;
      const index = GAMES.findIndex(([game]) => game === data['game']);
      const who = shard.being(Number(data['serial']));
      const ml = use<MlQuests>('ml-quests');
      if (index < 0 || !who || !ml) return;
      const progress = ml.held(who).find((q) => q.key === QUESTS.gettingEven)?.objectives[
        index
      ]?.progress;
      if (progress === undefined || progress >= WINS) return;
      ml.progress(who, QUESTS.gettingEven, index, progress + 1);
      who.hear(0x5b6);
      // [Quest Event: Getting Even] You have won ~1_count~ of ~2_req~ games of ~3_game~!
      who.tellCliloc(1156795, undefined, { args: `${progress + 1}\t${WINS}\t${GAMES[index]![2]}` });
      engine.announce('myrmidex-quests.casino-win', {
        ...engine.describe(who),
        game: data['game'],
        wins: progress + 1,
      });
    });
  },
  {
    about:
      "The Myrmidex Threat's quests, from Time of Legends: the Barrab tinker's for the Myrmidex, Professor Rafkin's for the Eodonians, and those they send players on.",
    since: 'tol',
    // The sea is named before Jhelom's inn, which is in it, where someone's regions are listed.
    before: ['logout'],
  },
);

export default [...givers, quests];
