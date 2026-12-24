import { item, type Being, type ItemScript, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, pictureWindow, previews, reader, windowKind } from '../../_ui/index.ts';
import {
  MOONSTONE_PLACES,
  POTIONS,
  POTION_GRAPHIC,
  TER_MUR,
  TRIBE_TITLES,
  titleDeedKind,
} from './_data.ts';

/**
 * The Myrmidex Threat's things, from Time of Legends' Publish 93 (31 May
 * 2016; features/myrmidex-threat/quests.ts gives them, features/myrmidex-threat/index.ts
 * and features/valley-of-eodon/eodonian-potions.ts do what they do):
 *
 * - **The stasis chamber's parts**, which the Barrab tinker wants: the power
 *   core (sold by the Collector of Oddities in the Lycaeum, 101,250 gold),
 *   the activator (in the chest of the gemologist's special treasure map),
 *   the regulator (in the chest of the captain's special message in a
 *   bottle) and the stator (the golem maker's reward).
 * - **What Professor Rafkin wants**: the bottled Myrmidex pheromone (the
 *   gardener's), the bottle of concentrated insecticide (the gambler's) and
 *   the Myrmidex population report (Lieutenant Foxx's). She sells the
 *   Unabridged Atlas of Eodon (62,500 gold), which a cartographer makes the
 *   wall map of from recipe 1000.
 * - **The reward bags.** The Myrmidex bag, for Destruction of Zipactriotl:
 *   one of an Eodonian potion's recipe (900 to 905), a reward title token,
 *   the Kotl power core's recipe (455) or a moonstone crystal, each as
 *   likely. The Eodonian bag, for Insecticide and Regicide: one of the
 *   Sakkhran bird of prey statuette, a reward title token, the Eodonian
 *   wall map's recipe (1000) or a raw moonstone deed (tall or short alike).
 * - **The reward title token** (1156719), used from the pack, offers the
 *   eight tribe titles in a window (1156718); the one chosen comes as a deed
 *   for a reward title (1155604), which grants it once from the pack
 *   ("You already have that title!" after) and is shown in the titles menu.
 * - **The moonstone crystal**, "which teleports the player to various
 *   locations in the Valley of Eodon": locked down or secure in a house and
 *   used from two tiles, a window of its twelve places (1156704); not for a
 *   murderer, a criminal, one in a fight with another player or casting,
 *   nor to where one is. Locked down, it is for whom its Set Access says
 *   (its owner alone at first: the houses' `lockedAccess`), and whoever it
 *   carries off arrives hidden and out of war mode.
 * - **The Sakkhran bird of prey statuette** (1156699) is one of the
 *   statuettes (game/items/statuettes-items.ts): "Brown (Common), Greenish Pink (Less
 *   Common), Muttled Green (Rare), and Blackrock (Uber Rare)".
 * - **The Eodonian wall map** hangs as a wall map, either way, and shows the
 *   whole Valley from five tiles (its picture, 49999).
 * - **The Kotl power core** (1124179), the tinker's recipe 455: "5 Workable
 *   Glass, 5 Copper Wire, 100 Iron Ingots, and 5 Moonstone Crystal Shards".
 * - **The Eodonian potions' ingredients**: Myrmidex eggsacs (from drones in
 *   the pits and the Queen), lava berries (from the berry bushes about the
 *   Jukari village), perfect bananas (silverback gorillas of the Great Ape's
 *   cave and the Dragon Turtle's spawn), river moss (by the Urali village)
 *   and blue corn (the Sakkhra's corn field, three ears of corn in ten);
 *   and moonstone crystal shards (warriors in the pits). The six potions
 *   themselves (game/features/valley-of-eodon/eodonian-potions.ts says what each does).
 */

// ---- the windows ---------------------------------------------------------------------------

const ATLAS_WINDOW = windowKind(0x7f44, import.meta.url, 'the Unabridged Atlas of Eodon');
const TOKEN_WINDOW = windowKind(0x7a60, import.meta.url, 'the reward title token');
const MOONSTONE_WINDOW = windowKind(0x7a61, import.meta.url, "a moonstone crystal's destinations");
const WALL_MAP_WINDOW = windowKind(0x7f45, import.meta.url, 'the Eodonian wall map');
const CARD_WINDOW = windowKind(0x7f46, import.meta.url, 'the Card of Semidar');

/** The Unabridged Atlas of Eodon: its page, and what it says (1156723) scrolling over it. */
const atlasSheet = () =>
  reader({
    width: 500,
    height: 680,
    frame: 0,
    at: [100, 50],
    kind: ATLAS_WINDOW,
    picture: { picture: 30236, x: 0, y: 0 },
    body: { x: 115, y: 35, cliloc: 1156723, width: 350, height: 600, color: 1, scroll: true },
  });

/**
 * The reward title token's window, as the game sends it: 300 by 350 on 9270,
 * "Select a reward title deed:" (1156718), and a button beside each tribe's
 * title, the client's 1 to 8. Each stands for the title's place in the list.
 */
function titleTokenSheet(titles: readonly (readonly [cliloc: number, title: string])[]) {
  const sheet = new Sheet<number>({
    kind: TOKEN_WINDOW,
    width: 300,
    height: 350,
    frame: 0,
    at: [50, 50],
  })
    .panel(0, 0, 300, 350, 9270)
    .cliloc(0, 25, 300, 16, 1154645, { color: 0xffff, args: '#1156718' }); // Select a reward title deed:
  titles.forEach(([cliloc], i) =>
    sheet
      .button(23, 68 + i * 20, i, [1209, 1210], { id: i + 1 })
      .cliloc(50, 65 + i * 20, 240, 20, cliloc, 0xffff),
  );
  return sheet;
}

/**
 * A moonstone crystal's window, as the game sends it: 370 by 308 on 0x1400,
 * "Select your destination:" (1156704), and a button beside each place, the
 * client's 1 to 12. Each stands for its place's words.
 */
function moonstoneSheet(places: readonly (readonly [cliloc: number, ...unknown[]])[]) {
  const sheet = new Sheet<number>({
    kind: MOONSTONE_WINDOW,
    width: 370,
    height: 308,
    frame: 0,
    at: [100, 100],
  })
    .panel(0, 0, 370, 308, 0x1400)
    .cliloc(10, 10, 350, 18, 1114513, { color: 0x56ba, args: '#1156704' }); // Select your destination:
  places.forEach(([cliloc], i) =>
    sheet
      .button(10, 41 + i * 20, cliloc, [0x4b9, 0x4ba], { id: i + 1 })
      .cliloc(50, 41 + i * 20, 150, 20, cliloc, 0x7fff),
  );
  return sheet;
}

/** The Eodonian wall map: the whole Valley, its picture alone. */
const wallMapSheet = () =>
  pictureWindow({ picture: 49999, width: 600, height: 600, at: [0, 0], kind: WALL_MAP_WINDOW });

/** A Card of Semidar: its picture alone. */
const cardSheet = (picture: number) =>
  pictureWindow({ picture, width: 400, height: 500, at: [100, 100], kind: CARD_WINDOW });

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

/** A thing known by the client's words for it. */
const named = (
  kind: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { weight?: number } = {},
) => {
  const { weight, onCreate, ...rest } = more;
  return item(kind, {
    graphic,
    since: 'tol',
    onLook: () => ({ cliloc }),
    ...rest,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (weight !== undefined) thing.set('weight', weight);
      onCreate?.(thing);
    },
  });
};

// ---- the quests' things ---------------------------------------------------------------------

const questThings = [
  named('stasis chamber power core', 40155, 1156623),
  named('stasis chamber activator', 40158, 1156624),
  named('stasis chamber regulator', 40157, 1156626),
  named('stasis chamber stator', 40156, 1156628),
  named('bottled myrmidex pheromone', 3836, 1156620),
  named('bottle of concentrated insecticide', 22344, 1156617),
  named('myrmidex population report', 18098, 1156775, { hue: 467 }),
  named('unabridged atlas of eodon', 7185, 1156721, {
    hue: 2007,
    onUse(atlas, by) {
      if (!by.pack || !atlas.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      void atlasSheet().show(by);
    },
  }),
];

// ---- the potions and what they are made of ------------------------------------------------------

const drink = (thing: Thing, by: Being): void =>
  void by.engine
    .service<{ drink(by: Being, thing: Thing): void }>('eodonian-potions')
    ?.drink(by, thing);

const potions = POTIONS.map((potion) =>
  named(potion.kind, POTION_GRAPHIC, potion.cliloc, { hue: potion.hue, onUse: drink }),
);

/** Picking what grows: it comes to the pack, said over the picker (1156736), and the plant is gone (or a stalk has fewer ears). */
function pick(plant: Thing, by: Being, what: string | number, cliloc: number, reach: number): void {
  const at = plant.spot;
  if (!by.isPlayer || by.dead || !at || by.map !== plant.map || by.distanceTo(at) > reach)
    return by.tellCliloc(1019045, by); // I can't reach that.
  by.give(what, 1) ?? by.drop(what, 1);
  // You harvest: ~1_val~
  by.tellCliloc(1156736, by, { hue: 1154, args: `#${cliloc}` });
  by.engine.service<{ picked(plant: Thing): void }>('eodonian-potions')?.picked(plant);
}

/** A plain ear of corn, by its graphic. */
const EAR_OF_CORN = 0xc81;

const ingredients = [
  named('myrmidex eggsac', 10248, 1156725, { hue: 1272 }),
  named('moonstone crystal shard', 40118, 1124142),
  named('lava berry', 22326, 1156727, { hue: 1955 }),
  named('perfect banana', 5922, 1156730, { hue: 1119 }),
  named('river moss', 22333, 1156731, { hue: 1272 }),
  named('blue corn', 3201, 1156733, { hue: 1284 }),
  named('lava berry bush', 0xdc4, 1156735, {
    alsoGraphics: [0xdc5],
    hue: 2075,
    onUse: (bush, by) => pick(bush, by, 'lava berry', 1156727, 2),
  }),
  named('river moss patch', 3378, 1156731, {
    hue: 1272,
    onUse: (moss, by) => pick(moss, by, 'river moss', 1156731, 2),
  }),
  item('sakkhra corn stalk', {
    graphic: 3197,
    since: 'tol',
    onLook: () => ({ cliloc: 1035639 }), // corn stalk
    onCreate: (stalk) => stalk.set('ears', random(1, 4)),
    onUse(stalk, by) {
      const blue = Math.random() >= 0.7;
      pick(stalk, by, blue ? 'blue corn' : EAR_OF_CORN, blue ? 1156733 : 1156737, 3);
    },
  }),
];

// ---- the rewards --------------------------------------------------------------------------

/** The runs of colour a quest's reward bag is of (one time in two hundred, none). */
const BAG_HUES: readonly (readonly [number, number])[] = [
  [0x385, 0x3e9],
  [0x4b0, 0x4e6],
  [0x514, 0x54a],
  [0x578, 0x5ae],
  [0x5dc, 0x612],
  [0x640, 0x676],
  [0x6a5, 0x6da],
  [0x708, 0x774],
];
const bagHue = (): number => {
  if (Math.random() < 0.005) return 0;
  const [least, most] = BAG_HUES[Math.floor(Math.random() * BAG_HUES.length)]!;
  return random(least, most);
};

/** What the Myrmidex bag holds, by a roll of four. */
export function fillMyrmidexBag(
  bag: Thing,
  roll = Math.floor(Math.random() * 4),
): Thing | undefined {
  if (roll === 0) {
    const scroll = bag.add('recipe scroll');
    scroll?.set('recipe', random(900, 905));
    return scroll;
  }
  if (roll === 1) return bag.add('reward title token');
  if (roll === 2) {
    const scroll = bag.add('recipe scroll');
    scroll?.set('recipe', 455);
    return scroll;
  }
  return bag.add('moonstone crystal');
}
/** What the Eodonian bag holds, by a roll of four. */
export function fillEodonianBag(
  bag: Thing,
  roll = Math.floor(Math.random() * 4),
): Thing | undefined {
  if (roll === 0) return bag.add('sakkhran bird of prey statuette');
  if (roll === 1) return bag.add('reward title token');
  if (roll === 2) {
    const scroll = bag.add('recipe scroll');
    scroll?.set('recipe', 1000);
    return scroll;
  }
  return bag.add(Math.random() < 0.5 ? 'raw moonstone large deed' : 'raw moonstone small deed');
}

const bag = (kind: string, fill: (bag: Thing) => unknown) =>
  item(kind, {
    graphic: 0x0e75,
    since: 'tol',
    onCreate(made) {
      made.setHue(bagHue());
      fill(made);
    },
  });

/** Grants a reward title once: the collections' titles where they run, else kept on the character. */
function grantTitle(deed: Thing, by: Being): void {
  if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  const title = String(deed.data['title'] ?? '');
  if (!title) return;
  const titles = by.engine.service<{ grantTitle(who: Being, title: number | string): boolean }>(
    'collections',
  );
  const held = Array.isArray(by.saved['rewardTitles'])
    ? (by.saved['rewardTitles'] as unknown[])
    : [];
  const granted = titles
    ? titles.grantTitle(by, title)
    : !held.includes(title) && (by.save('rewardTitles', [...held, title]), true);
  if (!granted) return by.tellCliloc(1073626); // You already have that title!
  by.tellCliloc(1155605, undefined, { args: title }); // Thou hath been bestowed the title ~1_TITLE~!
  by.engine.announce('myrmidex-threat.title', { ...by.engine.describe(by), title });
  deed.remove();
}

const titleDeeds = TRIBE_TITLES.map(([, title]) =>
  item(titleDeedKind(title), {
    graphic: 0x14f0,
    since: 'tol',
    onCreate(deed) {
      deed.set('cliloc', 1155604); // A Deed for a Reward Title
      deed.set('title', title);
    },
    onLook: () => ({ cliloc: 1155604 }),
    onUse: grantTitle,
    tooltip: () => [{ cliloc: 1114057, args: title }], // ~1_val~
  }),
);

const titleToken = item('reward title token', {
  graphic: 18098,
  hue: 467,
  since: 'tol',
  onCreate: (token) => token.set('cliloc', 1156719), // Reward Title Scroll
  onLook: () => ({ cliloc: 1156719 }),
  onUse(token, by) {
    if (!by.isPlayer || !by.pack || !token.isWithin(by.pack)) return;
    titleTokenSheet(TRIBE_TITLES).showThen(by, (answer) => {
      const chosen = answer ? TRIBE_TITLES[answer.pressed] : undefined;
      if (!chosen || !token.exists || !by.pack || !token.isWithin(by.pack)) return;
      const deed = by.give(titleDeedKind(chosen[1]), 1);
      if (deed) token.remove();
    });
  },
});

/**
 * In the heat of battle: at odds with another player they struck at. A fight
 * with a creature that is nobody's keeps no one from the crystal.
 */
const inBattle = (who: Being): boolean =>
  who.engine
    .service<{ heatOfBattle(who: Being, aggressedOnly?: boolean): boolean }>('law')
    ?.heatOfBattle(who, true) ??
  [...who.quarrels.aggressed.values()].some((quarrel) => quarrel.player);

/** Whether someone may use a crystal locked down in a house, by the access its owner has set for it (the owner alone at first). */
const mayUseCrystal = (crystal: Thing, by: Being): boolean =>
  crystal.engine
    .service<{ lockedAccess(by: Being, thing: Thing): boolean }>('houses')
    ?.lockedAccess(by, crystal) ?? true;

/** Where a moonstone crystal may not take someone, and why, by the client's words. */
function moonstoneProblem(
  crystal: Thing,
  by: Being,
  to?: { x: number; y: number },
): number | undefined {
  const at = crystal.spot;
  if (!at || by.map !== crystal.map || by.distanceTo(at) > 2) return 500295; // You are too far away to do that.
  if (crystal.data['lockedDown'] === undefined && crystal.data['secure'] === undefined)
    return 502692; // This must be in a house and be locked down to work.
  if (!mayUseCrystal(crystal, by)) return 1061637; // You are not allowed to access this.
  if (by.murderer) return 1019004; // You are not allowed to travel there.
  if (by.criminal) return 1005561; // Thou'rt a criminal and cannot escape so easily.
  if (inBattle(by)) return 1005564; // Wouldst thou flee during the heat of battle??
  if (by.casting) return 1049616; // You are too busy to do that at the moment.
  if (to && by.map === TER_MUR && Math.max(Math.abs(by.x - to.x), Math.abs(by.y - to.y)) <= 1)
    return 1019003; // You are already there.
  return undefined;
}
const moonstoneCrystal = named('moonstone crystal', 0x9cbb, 1124143, {
  weight: 10,
  onUse(crystal, by) {
    if (!by.isPlayer || by.dead) return;
    const at = crystal.spot;
    if (!at || by.map !== crystal.map || by.distanceTo(at) > 2) return by.tellCliloc(500295); // You are too far away to do that.
    if (crystal.data['lockedDown'] === undefined && crystal.data['secure'] === undefined)
      return by.tellCliloc(502692); // This must be in a house and be locked down to work.
    if (!mayUseCrystal(crystal, by)) return by.tellCliloc(1061637); // You are not allowed to access this.
    moonstoneSheet(MOONSTONE_PLACES).showThen(by, (answer) => {
      const place = MOONSTONE_PLACES.find(([cliloc]) => cliloc === answer?.pressed);
      if (!place || by.gone || by.dead || !crystal.exists) return;
      const [, x, y, z] = place;
      const problem = moonstoneProblem(crystal, by, { x, y });
      if (problem !== undefined)
        return by.tellCliloc(
          problem,
          undefined,
          problem === 1005561 || problem === 1005564 ? { hue: 0x22 } : undefined,
        );
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      by.engine.sparkle(from, 0x3728, 496);
      if (!by.engine.teleport(by, { map: TER_MUR, x, y, z })) return;
      // They arrive out of the fight and out of sight.
      by.setWarMode(false);
      by.hide();
      by.engine
        .service<{ bringAlong(master: Being, from: Spot): void }>('pets')
        ?.bringAlong(by, from);
      by.engine.soundAt({ map: TER_MUR, x, y, z }, 0x1fe);
    });
  },
});

const wallMap = named('eodonian wall map', 40253, 1156690, {
  alsoGraphics: [40252],
  reach: 5,
  onUse(map, by) {
    const at = map.spot ?? map.holder;
    if (!at || (map.spot && (by.map !== map.map || by.distanceTo(map.spot) > 5))) return;
    void wallMapSheet().show(by);
  },
});

/**
 * The Card of Semidar (1156395), turned either way: one of six, each its own
 * picture from three tiles (39904 on) and its line (1156396 to 1156399 for
 * Dupre, Nystul, Shamino and Juo'nar; Professor Rafkin 1156562; Minax
 * 1156981), each as likely: the reference server draws only the first four.
 * Its Krampus card (1158799, its picture 39914) is Endless Journey's, of
 * Krampus' Coin Purse (game/features/krampus/index.ts), and drawn from nothing else.
 */
const SEMIDAR_CARDS: readonly (readonly [picture: number, line: number])[] = [
  [39904, 1156396],
  [39905, 1156397],
  [39906, 1156398],
  [39907, 1156399],
  [39908, 1156562],
  [39909, 1156981],
  [39914, 1158799],
];
const cardOfSemidar = named('card of semidar', 0x9c14, 1156395, {
  alsoGraphics: [0x9c15],
  reach: 3,
  onCreate: (card) => card.set('card', Math.floor(Math.random() * (SEMIDAR_CARDS.length - 1))),
  tooltip: (card) => [{ cliloc: SEMIDAR_CARDS[Number(card.data['card'] ?? 0)]?.[1] ?? 1156396 }],
  onUse(card, by) {
    const at = card.spot;
    if (at && (by.map !== card.map || by.distanceTo(at) > 3)) return;
    const [picture] = SEMIDAR_CARDS[Number(card.data['card'] ?? 0)] ?? SEMIDAR_CARDS[0]!;
    void cardSheet(picture).show(by);
  },
});

previews(
  'myrmidex threat readings',
  {
    'the Unabridged Atlas of Eodon': () => atlasSheet(),
    'the Eodonian wall map': () => wallMapSheet(),
    ...Object.fromEntries(
      SEMIDAR_CARDS.map(([picture, line]) => [
        `a Card of Semidar (${line})`,
        () => cardSheet(picture),
      ]),
    ),
  },
  {
    description:
      "The Myrmidex Threat's things to look at, from Time of Legends: the atlas used from the pack, the wall map from five tiles, a Card of Semidar from three.",
    file: import.meta.url,
  },
);
previews(
  'reward title token',
  { "the tribes' titles": () => titleTokenSheet(TRIBE_TITLES) },
  {
    description:
      "The Myrmidex Threat's reward title token, used from the pack: a title's deed to choose.",
    file: import.meta.url,
  },
);
previews(
  'moonstone crystal',
  { destinations: () => moonstoneSheet(MOONSTONE_PLACES) },
  {
    description:
      'A moonstone crystal locked down in a house, used from two tiles: the places of the Valley of Eodon it takes one to.',
    file: import.meta.url,
  },
);

const rewards = [
  cardOfSemidar,
  bag('myrmidex reward bag', fillMyrmidexBag),
  bag('eodonian reward bag', fillEodonianBag),
  titleToken,
  ...titleDeeds,
  moonstoneCrystal,
  wallMap,
  named('kotl power core', 40147, 1124179),
];

export default [...questThings, ...potions, ...ingredients, ...rewards];
