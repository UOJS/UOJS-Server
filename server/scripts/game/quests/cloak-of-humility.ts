import {
  creature,
  item,
  system,
  type Being,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import { chain, mlQuest, mlQuester, obtain, type MlQuests } from './_ml-quests.ts';
import {
  QUEST_COLOURS,
  mlQuestSheet,
  previews,
  questWords,
  reader,
  windowKind,
} from '../_ui/index.ts';
import { look, type Colour } from '../people/_giver.ts';

/**
 * The Cloak of Humility, from Mondain's Legacy on: Gareth, the Emissary of
 * the Rise of Britannia, sets a chain of five tasks for one who would follow
 * a truly humble path.
 *
 * 1. "Know Thy Humility": four of seven questions of Humility, each in a
 *    window of its own. A wrong answer ends it (1075713), and Gareth will not
 *    ask again for a day.
 * 2. "Community Service - Museum": a replica of the Shepherd's Crook of
 *    Humility, from the Vesper Museum's collection for 5,000 of one's points
 *    there (game/features/collections/index.ts shows it only to one on this step).
 * 3. "Community Service - Zoo": the For the Life of Britannia sash, from the
 *    Moonglow Zoo's, likewise.
 * 4. "Community Service - Library": the special printing of "Virtue", from
 *    the Arts section of the Britain Library (Zorda's), likewise.
 * 5. "Who's Most Humble": a plain grey cloak and a brass ring to begin with.
 *    Seven humble citizens (Maribel and Dierdre in Britain, Jason and Walton
 *    in Skara Brae, Kevin and Sean in Minoc, Nelson on an isle at sea) each
 *    want one thing and give another, along a chain of their own for each
 *    player: Maribel first, wanting the ring, Sean last, giving the iron
 *    chain that Gareth wants; the five between, and the six things between
 *    the ring and the chain, in an order drawn as the quest is accepted.
 *    They know one only by the plain grey cloak, worn: they greet one coming
 *    near; double-clicked, a citizen not yet dealt with takes what they want
 *    from the pack and gives what they give, or without it tells what they
 *    want, or (half the time) what they would give. Gareth, coming near with
 *    the chain, asks for it. Done, he offers a gold shield, which may be
 *    refused: taken, the cloak and the rest go (1075783, and "visit me
 *    again on the 'morrow"); refused (1075784), the plain grey cloak is one's
 *    own, and walking into the Shrine of Humility on either facet in it, or
 *    with it in the pack, turns it into the Cloak of Humility (1075897).
 *    Resigned, the cloak, the ring and the rest go.
 *
 * The Cloak of Humility is blessed, of the shrine's purple (0x226), and has
 * no properties of its own. It is the first piece of the Virtue Armor Set
 * (1075195, "Cloak of Humility (Virtue Armor Set)"), whose bonuses come only
 * with all eight pieces worn (game/items/item-sets.ts, game/items/_item-sets.ts, which
 * know it by its kind): the other seven (the Breastplate of Justice, the
 * Gauntlets of Valor and the rest, game/items/set-pieces.ts) are the
 * dungeons' virtue artifacts (game/features/virtue-artifacts/index.ts).
 *
 * The humility virtue itself is Time of Legends'; it is not here.
 *
 * Gareth and the citizens stand where staff place them, on Felucca and
 * Trammel alike (`[humility`, the panel's World page, POST /api/world/quests
 * "humility"): spawners that keep each standing, Gareth within five tiles of
 * his spot, the citizens within forty of theirs. Told: `humility.cloak` when a
 * cloak is transformed.
 */

const QUEST_CHAIN = 'cloak of humility';
const CLOAK_LAYER = 20;
const SHRINE = [4273, 3696, 2, 2] as const;
const INFO_WINDOW = windowKind(0x6e20, import.meta.url, 'the Test of Humility');
const ASK_WINDOW = windowKind(0x6e21, import.meta.url, "a humble citizen's words");

// ---- the quests ----

mlQuest({
  key: 'know thy humility',
  title: 1075850, // Know Thy Humility
  description: 1075675,
  refuse: 1075677,
  uncomplete: 1075676,
  complete: 1075714,
  failed: 1075713,
  chain: QUEST_CHAIN,
  next: 'community service museum',
  showDescription: false,
  resignDelay: 86_400,
  objectives: [
    {
      kind: 'questions',
      amount: 4,
      description: 'Answer 4 questions correctly.',
      questions: [
        { question: 1075708, answers: [1075709], wrong: [1075710, 1075711, 1075712] }, // Finish this truism: Humility shows us...
        { question: 1075678, answers: [1075679], wrong: [1075680, 1075681, 1075682] }, // What is the symbol of Humility?
        { question: 1075683, answers: [1075685], wrong: [1075684, 1075686, 1075687] }, // What opposes Humility?
        { question: 1075688, answers: [1075691], wrong: [1075689, 1075690, 1075692] }, // What is the color of Humility?
        { question: 1075693, answers: [1075697], wrong: [1075694, 1075695, 1075696] }, // How doth one find Humility?
        // Which city embodies the need for Humility? Its wrong answers are the three beside its right one.
        { question: 1075698, answers: [1075700], wrong: [1075699, 1075701, 1075702] },
        { question: 1075703, answers: [1075705], wrong: [1075704, 1075706, 1075707] }, // By name, which den of evil challenges one's humility?
      ],
    },
  ],
  rewards: [],
  onAccept: (who) => who.engine.service<MlQuests>('ml-quests')?.ask(who, 'know thy humility'),
  // One who left the game with a question unanswered is asked it again by Gareth.
  onInProgress: (who) => who.engine.service<MlQuests>('ml-quests')?.ask(who, 'know thy humility'),
});

mlQuest({
  key: 'community service museum',
  title: 1075716, // Community Service - Museum
  description: 1075717,
  refuse: 1075719,
  uncomplete: 1075720,
  complete: 1075721,
  chain: QUEST_CHAIN,
  next: 'community service zoo',
  objectives: [obtain('shepherds crook of humility', "Shepherd's Crook of Humility", 1)],
  rewards: [],
});

mlQuest({
  key: 'community service zoo',
  title: 1075722, // Community Service - Zoo
  description: 1075723,
  refuse: 1075725,
  uncomplete: 1075726,
  complete: 1075727,
  chain: QUEST_CHAIN,
  next: 'community service library',
  objectives: [obtain('for the life of britannia sash', 'Life of Britannia Sash', 1)],
  rewards: [],
});

mlQuest({
  key: 'community service library',
  title: 1075728, // Community Service - Library
  description: 1075729,
  refuse: 1075731,
  uncomplete: 1075732,
  complete: 1075733,
  chain: QUEST_CHAIN,
  next: 'whos most humble',
  objectives: [obtain('special printing of virtue', "Special Printing of 'Virtue' Book", 1)],
  rewards: [],
});

mlQuest({
  key: 'whos most humble',
  title: 1075734, // Who's Most Humble
  description: 1075735,
  refuse: 1075737,
  uncomplete: 1075738,
  complete: 1075782,
  chain: QUEST_CHAIN,
  canRefuseReward: true,
  objectives: [obtain('iron chain', 'Iron Chain', 1)],
  rewards: [{ item: 'gold shield', name: 'A Gold Shield' }],
  onAccept(who) {
    give(who, 'plain grey cloak');
    give(who, 'brass ring');
    who.save('humility', { chain: drawChain(), given: [] } satisfies Humility);
    info(who, 1075736); // Excellent. When thou hast satisfied the needs of the most humble, thou wilt be given an item meant for me...
  },
  onResigned(who) {
    takeQuestThings(who, false);
    who.save('humility', undefined);
  },
  onRewarded(who) {
    takeQuestThings(who, false);
    who.save('humility', undefined);
    info(who, 1075783, () => who.tellCliloc(1075787)); // ... visit me again on the 'morrow.
  },
  onRefusedReward(who) {
    takeQuestThings(who, true);
    who.save('humility', undefined);
    info(who, 1075784);
  },
});

chain(QUEST_CHAIN, [
  'know thy humility',
  'community service museum',
  'community service zoo',
  'community service library',
  'whos most humble',
]);
mlQuester('gareth', { quests: ['know thy humility'] });

// ---- the citizens and what they trade ----

/** Who Maribel and the rest are, by kind: their greeting (then the window's words, what they want, what they give, and the trade, the next four). Sean has no words for what he would give. */
const CITIZENS: Readonly<Record<string, number>> = {
  maribel: 1075754,
  dierdre: 1075744,
  kevin: 1075759,
  jason: 1075764,
  walton: 1075739,
  nelson: 1075749,
  sean: 1075769,
};
/** The things along the chain, the ring first and the chain last, each with the client's name for it. */
const THINGS: readonly (readonly [kind: string, cliloc: number])[] = [
  ['brass ring', 1075778],
  ['seasoned skillet', 1075774],
  ['village cauldron', 1075775],
  ['short stool', 1075776],
  ['friendship mug', 1075777],
  ['worn hammer', 1075779],
  ['pair of work gloves', 1075780],
  ['iron chain', 1075788],
];
const clilocOf = (kind: string): number => THINGS.find(([one]) => one === kind)?.[1] ?? 0;

/** What is kept of one player's quest: each citizen, in order, with what they want and give, and those dealt with. */
interface Humility {
  chain: { citizen: string; needs: string; gives: string }[];
  given: string[];
}
const humilityOf = (who: Being): Humility | undefined => {
  const kept = who.saved['humility'] as Humility | undefined;
  return kept && Array.isArray(kept.chain) ? kept : undefined;
};

const shuffle = <T>(list: readonly T[]): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};
/** A chain for one player: Maribel first and Sean last, the five between in any order; the ring first and the iron chain last, the six things between in any order. */
function drawChain(): Humility['chain'] {
  const people = ['maribel', ...shuffle(['dierdre', 'kevin', 'jason', 'walton', 'nelson']), 'sean'];
  const things = [
    THINGS[0]![0],
    ...shuffle(THINGS.slice(1, -1).map(([kind]) => kind)),
    THINGS.at(-1)![0],
  ];
  return people.map((citizen, i) => ({ citizen, needs: things[i]!, gives: things[i + 1]! }));
}

/** Makes one of the quest's things in someone's pack (at their feet if it will not go), marked as the quest's. */
function give(who: Being, kind: string): Thing | undefined {
  const graphic = who.engine.named(kind)?.graphic ?? 0;
  const made = who.pack?.fits(graphic, 1) ? who.pack.add(kind, 1) : who.drop(kind, 1);
  made?.set('humility', who.serial);
  return made;
}

/** Everything someone carries or wears, however deep. */
function carried(who: Being): Thing[] {
  const found: Thing[] = [];
  const look_ = (inside: Thing, depth: number): void => {
    for (const thing of inside.contents()) {
      found.push(thing);
      if (depth < 16 && thing.isContainer) look_(thing, depth + 1);
    }
  };
  if (who.pack) look_(who.pack, 0);
  for (const { thing } of who.worn()) if (!found.includes(thing)) found.push(thing);
  return found;
}
/** The quest's things go; with `keepCloak`, the plain grey cloak is theirs to keep, for the shrine. */
function takeQuestThings(who: Being, keepCloak: boolean): void {
  for (const thing of carried(who)) {
    if (thing.data['humility'] !== who.serial) continue;
    if (keepCloak && thing.kind === 'plain grey cloak') {
      thing.set('humility', undefined);
      thing.set('humilityOwner', who.serial);
    } else thing.remove();
  }
}

/** The plain grey cloak they wear for the quest, not yet their own. */
const wearsGreyCloak = (who: Being): boolean =>
  who
    .worn()
    .some(
      ({ thing, layer }) =>
        layer === CLOAK_LAYER &&
        thing.kind === 'plain grey cloak' &&
        thing.data['humilityOwner'] === undefined,
    );

/** The quest's words, closed by its one button (QuestInfoGump: "Test of Humility"), on the quest window's frame. */
const infoWindow = (cliloc: number) =>
  mlQuestSheet<'close'>({ kind: INFO_WINDOW, at: [0, 0], height: 440 })
    .add(
      questWords(160, 108, 330, 16, 1075781, QUEST_COLOURS.darkGreen), // Test of Humility
      questWords(98, 156, 312, 180, cliloc, QUEST_COLOURS.lightGreen, true),
    )
    .button(313, 395, 'close', [0x2eec, 0x2eee], { id: 0 });

/** A window of the quest's words, closed by its one button. */
function info(who: Being, cliloc: number, closed?: () => void): void {
  infoWindow(cliloc).showThen(who, () => closed?.());
}

/** A humble citizen's words (HumilityItemQuestGump): their name, and what they say. */
const citizenWindow = (name: string, words: number) =>
  reader({
    kind: ASK_WINDOW,
    width: 350,
    height: 250,
    at: [50, 50],
    frame: 0,
    panel: { art: 2600 },
    title: { x: 100, y: 25, words: name, width: 175, height: 16 },
    body: { x: 40, y: 60, cliloc: words, width: 270, height: 140, color: 1, scroll: true },
  });

previews(
  'test of humility',
  {
    'the shrine': () => infoWindow(1075784),
    'come back tomorrow': () => infoWindow(1075783),
  },
  {
    description: "The Cloak of Humility: Gareth's words on the quest, on the quest window's frame.",
    file: import.meta.url,
  },
);
previews(
  'humble citizen',
  { Maribel: () => citizenWindow('Maribel', CITIZENS['maribel']! + 1) },
  {
    description:
      'The Cloak of Humility: a humble citizen, double-clicked by one on the quest in the grey cloak without what they want.',
    file: import.meta.url,
  },
);

// ---- who they are ----

const gareth = creature(
  'gareth',
  look({
    name: 'Gareth',
    title: 'the Emissary of the RBC',
    hue: 0x83ea,
    hair: [0x2049, 'hair'],
    wears: [
      [0x170b, 3, 0], // boots
      [0x1efd, 5, 6], // a fancy shirt
      [0x1539, 4, 0], // long pants
      [0x1541, 17, 0], // a body sash
    ],
  }),
);
const citizen = (
  kind: string,
  name: string,
  title: string,
  female: boolean,
  wears: readonly (readonly [number, number, Colour])[],
) =>
  creature(
    kind,
    look({
      name,
      title,
      female,
      hair: ['random', 'hair'],
      wears,
    }),
  );
/**
 * The three of the seven who are the quest's alone. Maribel, Jason, Kevin and Sean keep a shop
 * too, and are the townsfolk of those names (people/townsfolk), one person each: the
 * quest plays their part by their kind.
 */
const citizens = [
  citizen('dierdre', 'Dierdre', 'the Beggar', true, [
    [0x170d, 3, 0], // sandals
    [0x1efd, 5, 0], // a fancy shirt
    [0x1f01, 22, 0], // a plain dress
  ]),
  citizen('nelson', 'Nelson', 'the Shepherd', false, [
    [0x170d, 3, 0], // sandals
    [0x1f03, 22, 'green'], // a robe
    [0x0e81, 2, 0], // a shepherd's crook
  ]),
  citizen('walton', 'Walton', 'the Horse Trainer', false, [
    [0x170b, 3, 0], // boots
    [0x1efd, 5, 0], // a fancy shirt
    [0x1f7b, 17, 1109], // a doublet
    [0x1539, 4, 'blue'], // long pants
  ]),
];

/** Where they stand, on Felucca and on Trammel alike, and how far they wander. */
const PLACES: readonly { kind: string; x: number; y: number; z: number; range: number }[] = [
  { kind: 'gareth', x: 2023, y: 2841, z: 20, range: 5 },
  { kind: 'dierdre', x: 1442, y: 1600, z: 20, range: 40 },
  { kind: 'jason', x: 610, y: 2197, z: 0, range: 40 },
  { kind: 'kevin', x: 2464, y: 439, z: 15, range: 40 },
  { kind: 'maribel', x: 1443, y: 1701, z: 0, range: 40 },
  { kind: 'nelson', x: 3441, y: 2623, z: 36, range: 40 },
  { kind: 'sean', x: 2442, y: 471, z: 15, range: 40 },
  { kind: 'walton', x: 610, y: 2197, z: 0, range: 40 },
];

// ---- the things ----

const thing = (kind: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) =>
  item(kind, {
    graphic,
    since: 'ml',
    ...more,
    onCreate(made) {
      made.set('cliloc', cliloc);
      more.onCreate?.(made);
    },
  });
export const items = [
  thing('plain grey cloak', 0x1515, 1075789),
  thing('brass ring', 0x108a, 1075778),
  thing('seasoned skillet', 0x097f, 1075774),
  thing('village cauldron', 0x0974, 1075775, {
    alsoGraphics: [0x0975],
    onCreate: (made) => {
      if (Math.random() < 0.5) made.engine.setGraphic(made, 0x0975);
    },
  }),
  thing('short stool', 0x0a2a, 1075776),
  thing('friendship mug', 0x0995, 1075777),
  thing('worn hammer', 0x102a, 1075779),
  thing('pair of work gloves', 0x13c6, 1075780),
  thing('iron chain', 0x1a07, 1075788),
  item('gold shield', { name: 'a gold shield', graphic: 0x1bc4, hue: 0x501, since: 'ml' }),
  thing('cloak of humility', 0x2b04, 1075195, {
    alsoGraphics: [0x2b05],
    hue: 0x226,
    onCreate: (made) => {
      made.set('blessed', true);
      made.set('weight', 6);
      made.set('artifact', true);
    },
  }),
];
export { gareth, citizens };

// ---- the citizens, Gareth and the shrine ----

interface Humble {
  generate(): number;
  remove(): number;
  status(): unknown;
}

export default system(
  'humility',
  ({ engine, shard, store, provide, use, region, onArrive, onUseBeing, command }) => {
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const onQuest = (who: Being): boolean => quests()?.holds(who, 'whos most humble') === true;
    const greetingOf = (npc: Being): number | undefined =>
      npc.isPlayer ? undefined : CITIZENS[npc.kind];

    /** A citizen double-clicked by one on the quest in the grey cloak: a trade, or what they want. */
    function useCitizen(who: Being, npc: Being): void {
      const greeting = greetingOf(npc)!;
      const kept = humilityOf(who);
      const mine = kept?.chain.find((one) => one.citizen === npc.kind);
      if (!kept || !mine || kept.given.includes(npc.kind)) return;
      const wanted = carried(who).find(
        (one) => one.kind === mine.needs && one.data['humility'] === who.serial,
      );
      if (wanted) {
        wanted.remove();
        const next = give(who, mine.gives);
        // The iron chain is what Gareth wants: it counts toward the quest.
        if (next && mine.gives === 'iron chain') quests()?.claim(who, next);
        who.save('humility', { ...kept, given: [...kept.given, npc.kind] } satisfies Humility);
        if (npc.kind === 'sean')
          who.tellCliloc(greeting + 3, npc, { args: `#${clilocOf(mine.needs)}` });
        else
          who.tellCliloc(greeting + 4, npc, {
            args: `#${clilocOf(mine.needs)}\t#${clilocOf(mine.gives)}`,
          });
        return;
      }
      // Without it: a window of their words, and, closed, what they want or what they would give.
      citizenWindow(npc.name, greeting + 1).showThen(who, () => {
        if (npc.gone) return;
        if (Math.random() < 0.5 || npc.kind === 'sean')
          who.tellCliloc(greeting + 2, npc, { args: `#${clilocOf(mine.needs)}` });
        else who.tellCliloc(greeting + 3, npc, { args: `#${clilocOf(mine.gives)}` });
      });
    }
    onUseBeing((by, target) => {
      if (greetingOf(target) === undefined || !by.isPlayer || by.dead) return;
      if (by.distanceTo(target) > 3) return;
      if (!onQuest(by) || !wearsGreyCloak(by)) return;
      useCitizen(by, target);
      return true;
    });

    // Coming near: a citizen greets one on the quest in the grey cloak, now and then; Gareth asks for the chain.
    const spokeAt = new Map<number, number>();
    const ready = (npc: Being, seconds: number): boolean => {
      const now = engine.now();
      if ((spokeAt.get(npc.serial) ?? -Infinity) + seconds > now) return false;
      spokeAt.set(npc.serial, now);
      return true;
    };
    onArrive((who) => {
      if (!who.isPlayer || who.dead || !onQuest(who)) return;
      for (const npc of who.nearby(8)) {
        if (npc.isPlayer) continue;
        const greeting = greetingOf(npc);
        if (greeting !== undefined) {
          if (who.distanceTo(npc) <= 3 && wearsGreyCloak(who) && ready(npc, 5))
            who.tellCliloc(greeting, npc);
        } else if (npc.kind === 'gareth') {
          const chained = who.pack
            ?.contents()
            .some((one) => one.kind === 'iron chain' && one.questItem);
          if (chained && ready(npc, 10)) who.tellCliloc(1075773, npc); // Gareth asks for the iron chain.
        }
      }
    });

    // The Shrine of Humility, on Felucca and Trammel: the grey cloak, one's own, becomes the Cloak of Humility.
    const shrine = (who: Being): void => {
      if (!who.isPlayer || who.dead) return;
      const cloak = carried(who).find(
        (one) => one.kind === 'plain grey cloak' && one.data['humilityOwner'] === who.serial,
      );
      if (!cloak || !who.pack) return;
      who.tellCliloc(1075897); // As you near the shrine a strange energy envelops you. Suddenly, your cloak is transformed into the Cloak of Humility!
      const made = who.pack.add('cloak of humility', 1) ?? who.drop('cloak of humility', 1);
      cloak.remove();
      shard.emit('cloak', { ...engine.describe(who), serial: made?.serial ?? null });
    };
    for (const map of [0, 1])
      region(`the Shrine of Humility (${map === 0 ? 'Felucca' : 'Trammel'})`, [SHRINE], {
        map,
        onEnter: shrine,
      });

    // ---- placing Gareth and the citizens (for staff) ----

    interface Built {
      spawners: number[];
    }
    const built = (): Built | undefined => store.get<Built>('built');
    const open = (): number[] =>
      engine
        .maps()
        .filter((one) => one.open && (one.id === 0 || one.id === 1))
        .map((one) => one.id);

    function generate(): number {
      const b: Built = built() ?? { spawners: [] };
      let made = 0;
      for (const map of open()) {
        const standing = engine.spawners(map);
        for (const place of PLACES) {
          if (
            standing.some(
              (one) => one.kind === place.kind && one.x === place.x && one.y === place.y,
            )
          )
            continue;
          b.spawners.push(engine.addSpawner({ ...place, count: 1, map, respawnSeconds: 300 }).id);
          made++;
        }
      }
      if (made > 0) store.set('built', b);
      return made;
    }
    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const id of b.spawners) if (engine.removeSpawner(id)) taken++;
      store.delete('built');
      return taken;
    }
    function status(): unknown {
      const kinds = new Set(PLACES.map((one) => one.kind));
      return {
        raised: built() !== undefined,
        people: engine.creatures().filter((one) => !one.gone && kinds.has(one.kind)).length,
        spawners: built()?.spawners.length ?? 0,
        on: shard
          .players()
          .filter((who) => onQuest(who))
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            given: humilityOf(who)?.given ?? [],
          })),
      };
    }

    command('humility', {
      access: 'admin',
      usage: 'humility [remove | status]',
      help: 'places Gareth and the seven humble citizens of the Cloak of Humility on Felucca and Trammel, as spawners; with remove takes them away; with status says how it stands',
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of the Cloak of Humility's spawners.`);
        if (args[0] === 'status') return by.tell(JSON.stringify(status()));
        by.tell(`Placed ${generate()} of the Cloak of Humility's spawners.`);
      },
    });

    provide('humility', { generate, remove, status } satisfies Humble & Record<string, unknown>);
  },
  {
    since: 'ml',
    about:
      "The Cloak of Humility's quest, from Mondain's Legacy on: Gareth's questions, the three community services, the seven humble citizens and their trades, the gold shield, and the Shrine of Humility's change of the grey cloak.",
  },
);
