import { client, item, system, type Being, type EraKey, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import { moonPhase } from '../items/clocks.ts';

/**
 * Public moongates.
 *
 * A gate stands in each town that has one, on every map the
 * world has whose era has come: the eight towns of Britannia on Felucca (and
 * Buccaneer's Den), and on Trammel from Renaissance on, with Haven's (on its
 * hill east of the town) until Mondain's Legacy and New Haven's (south-west
 * of it) from then, each only where the map has that Haven; the
 * shrines of Ilshenar from Third Dawn; Luna and Umbra in Malas from Age of
 * Shadows; Isamu-Jima, Makoto-Jima and Homare-Jima on Tokuno from Samurai
 * Empire; the Royal City and the Holy City on Ter Mur from Stygian Abyss;
 * and from Time of Legends the Valley of Eodon's (Publish 90: "The Valley of
 * Eodon has been added to the public moongate system, available from the
 * 'Ter Mur & Eodon' section"), the facet named so from then. The Holy City
 * keeps its gate: the reference server gives the Valley the Holy City's
 * place in the list, which no note says.
 * Magincia's gate is called New Magincia's from High Seas (Publish 70:
 * "Moongate name was changed from Magincia to New Magincia").
 * They are placed when the scripts are read, where
 * none stands yet; one whose town the era no longer has (Haven's, from
 * Mondain's Legacy) is taken away then.
 *
 * Stepping into one, or double-clicking it from beside it, shows the
 * game's "Pick your destination:" window: a button for each facet the world
 * has in its era (the one they stand on first), that facet's gates as round
 * buttons beside it, and OKAY and CANCEL. The gate picked, with OKAY, takes the
 * player there at once, with the pets beside them, out of war mode and out
 * of sight for the moment. The window came in January 2001, within
 * Renaissance's time; before Renaissance (a world of The Second Age, which
 * has Britannia alone) the gates go by the moons instead: the eight of
 * Britannia stand on a ring, clockwise Moonglow, Magincia, Skara Brae,
 * Trinsic, Minoc, Yew, Jhelom and Britain, and a gate sends whoever steps
 * into it as many gates clockwise as Trammel's phase is ahead of Felucca's
 * (none, when they are level: it leads nowhere), the phases a spyglass shows
 * (game/items/clocks.ts). Buccaneer's Den has no gate in The Second Age. Not for a criminal, nor in the heat of battle
 * (a fight with another player, and from Age of Shadows only one they began;
 * one with a creature keeps nobody back), while casting, or from Mondain's
 * Legacy while dragging something; not from further than a step away; not
 * to where they already are.
 *
 * One carrying a town's sigil is offered Felucca's gates alone, and so is a
 * murderer where the shard says so (a setting, on unless it is turned off);
 * the young are not offered Felucca.
 */

interface Town {
  name: string;
  /** Its name in the client's words, for the window; the name itself where the client has no words of the era's for it. */
  cliloc?: number;
  x: number;
  y: number;
  z: number;
  hue?: number;
  /** The eras it stands in, where not every one of its map's. */
  since?: EraKey;
  until?: EraKey;
  /** Which Haven it is of: only where the map has that one. */
  place?: 'old haven' | 'new haven';
}

interface Gates {
  map: number;
  facet: string;
  /**
   * The era its facet opens in, as the world's own list of maps has it. The game asks the world
   * whether a map is open; this is for the window's previews, which have no world.
   */
  since?: EraKey;
  /** The facet's name in the client's words, and as it is shown picked (in green); the name itself where the client has none of the era's. */
  cliloc?: readonly [name: number, picked: number];
  /** What the list calls the facet from a later era: Ter Mur's "Ter Mur & Eodon" from Time of Legends. */
  later?: { since: EraKey; facet: string; cliloc?: readonly [name: number, picked: number] };
  towns: readonly Town[];
}

/** The gates, by map. */
export const GATES: readonly Gates[] = [
  {
    map: 1,
    since: 'uor',
    facet: 'Trammel',
    cliloc: [1012000, 1012012],
    towns: [
      { name: 'Moonglow', cliloc: 1012003, x: 4467, y: 1283, z: 5 },
      { name: 'Britain', cliloc: 1012004, x: 1336, y: 1997, z: 5 },
      { name: 'Jhelom', cliloc: 1012005, x: 1499, y: 3771, z: 5 },
      { name: 'Yew', cliloc: 1012006, x: 771, y: 752, z: 5 },
      { name: 'Minoc', cliloc: 1012007, x: 2701, y: 692, z: 5 },
      { name: 'Trinsic', cliloc: 1012008, x: 1828, y: 2948, z: -20 },
      { name: 'Skara Brae', cliloc: 1012009, x: 643, y: 2067, z: 5 },
      // The client's 1012010 now says New Magincia: Magincia of before is named in words.
      { name: 'Magincia', x: 3563, y: 2139, z: 31, until: 'hs' },
      { name: 'New Magincia', cliloc: 1012010, x: 3563, y: 2139, z: 31, since: 'hs' },
      {
        name: 'Haven',
        cliloc: 1046259,
        x: 3763,
        y: 2771,
        z: 50,
        until: 'ml',
        place: 'old haven',
      },
      {
        name: 'New Haven',
        cliloc: 1078098,
        x: 3450,
        y: 2677,
        z: 25,
        since: 'ml',
        place: 'new haven',
      },
    ],
  },
  {
    map: 0,
    facet: 'Felucca',
    cliloc: [1012001, 1012013],
    towns: [
      { name: 'Moonglow', cliloc: 1012003, x: 4467, y: 1283, z: 5 },
      { name: 'Britain', cliloc: 1012004, x: 1336, y: 1997, z: 5 },
      { name: 'Jhelom', cliloc: 1012005, x: 1499, y: 3771, z: 5 },
      { name: 'Yew', cliloc: 1012006, x: 771, y: 752, z: 5 },
      { name: 'Minoc', cliloc: 1012007, x: 2701, y: 692, z: 5 },
      { name: 'Trinsic', cliloc: 1012008, x: 1828, y: 2948, z: -20 },
      { name: 'Skara Brae', cliloc: 1012009, x: 643, y: 2067, z: 5 },
      { name: 'Magincia', x: 3563, y: 2139, z: 31, until: 'hs' },
      { name: 'New Magincia', cliloc: 1012010, x: 3563, y: 2139, z: 31, since: 'hs' },
      // Not one of the moons' eight: from Renaissance, with the window.
      { name: "Buccaneer's Den", cliloc: 1019001, x: 2711, y: 2234, z: 0, since: 'uor' },
    ],
  },
  {
    map: 2,
    since: 'td',
    facet: 'Ilshenar',
    cliloc: [1012002, 1012014],
    towns: [
      { name: 'Compassion', cliloc: 1012015, x: 1215, y: 467, z: -13 },
      { name: 'Honesty', cliloc: 1012016, x: 722, y: 1366, z: -60 },
      { name: 'Honor', cliloc: 1012017, x: 744, y: 724, z: -28 },
      { name: 'Humility', cliloc: 1012018, x: 281, y: 1016, z: 0 },
      { name: 'Justice', cliloc: 1012019, x: 987, y: 1011, z: -32 },
      { name: 'Sacrifice', cliloc: 1012020, x: 1174, y: 1286, z: -30 },
      { name: 'Spirituality', cliloc: 1012021, x: 1532, y: 1340, z: -3 },
      { name: 'Valor', cliloc: 1012022, x: 528, y: 216, z: -45 },
      { name: 'Chaos', cliloc: 1019000, x: 1721, y: 218, z: 96 },
    ],
  },
  {
    map: 3,
    since: 'aos',
    facet: 'Malas',
    cliloc: [1060643, 1062039],
    towns: [
      { name: 'Luna', cliloc: 1060641, x: 1015, y: 527, z: -65 },
      { name: 'Umbra', cliloc: 1060642, x: 1997, y: 1386, z: -85, hue: 0x497 },
    ],
  },
  {
    map: 4,
    since: 'se',
    facet: 'Tokuno',
    cliloc: [1063258, 1063415],
    towns: [
      { name: 'Isamu-Jima', cliloc: 1063412, x: 1169, y: 998, z: 41 },
      { name: 'Makoto-Jima', cliloc: 1063413, x: 802, y: 1204, z: 25 },
      { name: 'Homare-Jima', cliloc: 1063414, x: 270, y: 628, z: 15 },
    ],
  },
  {
    map: 5,
    since: 'sa',
    // The client's 1113602 now says "Ter Mur & Eodon": Ter Mur of before is named in words.
    facet: 'Ter Mur',
    later: { since: 'tol', facet: 'Ter Mur & Eodon', cliloc: [1113602, 1113604] },
    towns: [
      { name: 'Royal City', cliloc: 1113603, x: 850, y: 3525, z: -38 },
      { name: 'Holy City', cliloc: 1112572, x: 926, y: 3989, z: -36 },
      { name: 'Valley of Eodon', cliloc: 1156262, x: 719, y: 1863, z: 40, since: 'tol' },
    ],
  },
];

/** Britannia's eight gates of the moons, clockwise round their ring: a gate leads as many on as Trammel's phase is ahead of Felucca's. */
export const MOON_RING = [
  'Moonglow',
  'Magincia',
  'Skara Brae',
  'Trinsic',
  'Minoc',
  'Yew',
  'Jhelom',
  'Britain',
] as const;

/** Where the moons send one from a gate of the ring: the gate so many on clockwise, or nothing when the moons are level (or the gate is none of the ring's). */
export function moonGateFrom(town: string, trammel: number, felucca: number): string | undefined {
  const at = MOON_RING.indexOf(town as (typeof MOON_RING)[number]);
  const steps = (((trammel - felucca) % 8) + 8) % 8;
  if (at < 0 || steps === 0) return undefined;
  return MOON_RING[(at + steps) % 8];
}

const KIND = 'public moongate';

interface Pets {
  bringAlong(master: Being, from: { map: number; x: number; y: number; z: number }): void;
}

/** The gate itself: stepped into or used from beside it, it offers the list. */
export const publicMoongate = item(KIND, {
  name: 'a moongate',
  graphic: client.moongate,
  onUse: (gate, who) =>
    who.engine
      .service<{ offer(who: Being, gate: Thing): void }>('public-moongates')
      ?.offer(who, gate),
  onStep: (gate, who) =>
    who.engine
      .service<{ offer(who: Being, gate: Thing): void }>('public-moongates')
      ?.offer(who, gate),
});

// ---- the list ----------------------------------------------------------------------------

/** The list of gates: a window of its own. */
const GATES_WINDOW = windowKind(0x5307, import.meta.url, 'public moongates');

/** Words in the window: the client's by number, or words of the server's where the client has none of the era's. */
export type Label = number | string;

/** A facet's gates as the window shows them: its map, its name (and as it is shown picked), and its towns' names. */
export interface FacetGates {
  map: number;
  name: Label;
  picked: Label;
  towns: readonly Label[];
}

/** What the window answers: OKAY or CANCEL. The gate picked is its round button on. */
export type GatePress = 'okay' | 'cancel';

/** The name of a gate's round button: its facet's map and its place in the facet's list. */
const gateButton = (map: number, town: number): string => `gate:${map}:${town}`;
/** The gate a round button stands for. */
export function gatePicked(checked: readonly string[]): { map: number; town: number } | undefined {
  const [, map, town] = /^gate:(\d+):(\d+)$/.exec(checked[0] ?? '') ?? [];
  return map === undefined || town === undefined
    ? undefined
    : { map: Number(map), town: Number(town) };
}

/**
 * The game's "Pick your destination:" window: on a 380 by 280 frame, a
 * button for each facet (2117), down the left in the facets' own order, each
 * turning to its page; on a facet's page its name in green and its gates as
 * round buttons down the right, numbered by the page and the gate (the
 * page's hundreds); OKAY (1) and CANCEL (0) at the foot. The facet the player
 * stands on is the first page, the one shown first: it changes places with the
 * facet that was first.
 */
export function gatesSheet(view: readonly FacetGates[], here: number): Sheet<GatePress> {
  const sheet = new Sheet<GatePress>({
    width: 380,
    height: 280,
    frame: 5054,
    kind: GATES_WINDOW,
    at: [100, 100],
  });
  const words = (x: number, y: number, width: number, label: Label): void =>
    void (typeof label === 'number'
      ? sheet.cliloc(x, y, width, 20, label)
      : sheet.html(x, y, width, 20, label));
  const pages = [...view];
  const first = pages.findIndex((one) => one.map === here);
  if (first > 0) [pages[0], pages[first]] = [pages[first]!, pages[0]!];
  sheet.button(10, 210, 'okay', [4005, 4007], { id: 1 });
  sheet.cliloc(45, 210, 140, 25, 1011036); // OKAY
  sheet.button(10, 235, 'cancel', [4005, 4007], { id: 0 });
  sheet.cliloc(45, 235, 140, 25, 1011012); // CANCEL
  sheet.cliloc(5, 5, 200, 20, 1012011); // Pick your destination:
  view.forEach((facet, row) => {
    sheet.turn(10, 35 + row * 25, pages.indexOf(facet) + 1, [2117, 2118]);
    words(30, 35 + row * 25, 150, facet.name);
  });
  pages.forEach((facet, index) => {
    const row = view.indexOf(facet);
    sheet.page(index + 1);
    sheet.turn(10, 35 + row * 25, index + 1, [2117, 2118]);
    words(30, 35 + row * 25, 150, facet.picked);
    facet.towns.forEach((town, i) => {
      sheet.radio(200, 35 + i * 25, gateButton(facet.map, i), {
        on: false,
        art: [210, 211],
        id: index * 100 + i,
      });
      words(225, 35 + i * 25, 150, town);
    });
  });
  return sheet;
}

/** A facet's name as the window shows it, picked or not, in an era. */
const facetLabels = (gates: Gates, reached: (key: EraKey) => boolean): [Label, Label] => {
  const later = gates.later && reached(gates.later.since) ? gates.later : undefined;
  const cliloc = later ? later.cliloc : gates.cliloc;
  const facet = later ? later.facet : gates.facet;
  return cliloc ? [cliloc[0], cliloc[1]] : [facet, `<BASEFONT COLOR=#2DDC1B>${facet}</BASEFONT>`];
};

/** The gates as the window has them in an era, every facet of the era open. */
export const gatesIn = (era: EraKey): FacetGates[] => {
  const order: readonly EraKey[] = [
    't2a',
    'uor',
    'td',
    'lbr',
    'aos',
    'se',
    'ml',
    'sa',
    'hs',
    'tol',
    'ej',
  ];
  const reached = (key: EraKey): boolean => order.indexOf(key) <= order.indexOf(era);
  return GATES.filter((gates) => gates.since === undefined || reached(gates.since)).map((gates) => {
    const [name, picked] = facetLabels(gates, reached);
    return {
      map: gates.map,
      name,
      picked,
      towns: gates.towns
        .filter(
          (town) =>
            (town.since === undefined || reached(town.since)) &&
            (town.until === undefined || !reached(town.until)) &&
            town.place !== 'old haven',
        )
        .map((town) => town.cliloc ?? town.name),
    };
  });
};

previews(
  'public moongates',
  {
    'every facet, Time of Legends': () => gatesSheet(gatesIn('tol'), 0),
    'Felucca alone': () =>
      gatesSheet(
        gatesIn('uor').filter((gates) => gates.map === 0),
        0,
      ),
    "for one of the young, Mondain's Legacy": () =>
      gatesSheet(
        gatesIn('ml').filter((gates) => gates.map !== 0),
        1,
      ),
  },
  {
    description:
      "A public moongate's Pick your destination: a page for each facet the world has in its era, its gates to pick from, then OKAY.",
    file: import.meta.url,
  },
);

export default system(
  'public-moongates',
  ({ engine, shard, use, provide, settings }) => {
    const mine = settings({
      murderersFeluccaOnly: {
        label: "Murderers are offered Felucca's gates alone",
        help: 'Whether a public moongate takes a murderer only to the gates of Felucca.',
        type: 'boolean',
        default: true,
      },
    });
    const standing = (town: Town): boolean =>
      (town.since === undefined || engine.era.atLeast(town.since)) &&
      (town.until === undefined || !engine.era.atLeast(town.until)) &&
      (town.place === undefined || town.place === engine.haven);
    const facetOf = (gates: Gates): string =>
      gates.later && engine.era.atLeast(gates.later.since) ? gates.later.facet : gates.facet;
    const open = (): readonly Gates[] =>
      GATES.filter((gates) => engine.maps().some((map) => map.id === gates.map && map.open)).map(
        (gates) => ({ ...gates, towns: gates.towns.filter(standing) }),
      );
    const beside = (who: Being, gate: Thing): boolean => {
      const spot = gate.spot;
      return (
        spot !== undefined && gate.map === who.map && who.distanceTo({ map: who.map, ...spot }) <= 1
      );
    };

    /**
     * In the heat of battle: a fight with another player not yet forgotten;
     * from Age of Shadows only one they began themselves. One with a creature
     * keeps nobody from a gate.
     */
    const heated = (who: Being): boolean =>
      use<{ heatOfBattle(who: Being, aggressedOnly?: boolean): boolean }>('law')?.heatOfBattle(
        who,
        engine.era.atLeast('aos'),
      ) ??
      [
        ...who.quarrels.aggressed.values(),
        ...(engine.era.atLeast('aos') ? [] : who.quarrels.aggressors.values()),
      ].some((quarrel) => quarrel.player || quarrel.serves === true);
    /** Whether someone is offered Felucca's gates alone: one carrying a town's sigil (the factions'), and a murderer where the shard says so. */
    const feluccaOnly = (who: Being): boolean =>
      !who.isStaff &&
      ((mine.murderersFeluccaOnly && who.murderer) ||
        use<{ carriesSigil(who: Being): boolean }>('factions')?.carriesSigil(who) === true);

    /** Why someone may not use a gate now, in the client's words; nothing if they may. */
    function problem(who: Being): number | undefined {
      if (who.isStaff) return undefined;
      if (who.criminal) return 1005561; // Thou'rt a criminal and cannot escape so easily.
      if (heated(who)) return 1005564; // Wouldst thou flee during the heat of battle??
      if (who.casting || who.aiming) return 1049616; // You are too busy to do that at the moment.
      // From Mondain's Legacy nobody is taken while dragging something.
      if (who.carrying && engine.era.atLeast('ml')) return 1071955; // You cannot teleport while dragging an object.
      return undefined;
    }

    /** Says why not: the criminal's and the fighter's refusals in red. */
    const refuse = (who: Being, cliloc: number): void =>
      cliloc === 1005561 || cliloc === 1005564
        ? who.tellCliloc(cliloc, undefined, { hue: 0x22 })
        : who.tellCliloc(cliloc);

    /** Takes someone through to a gate, with their pets, out of war mode and out of sight. */
    function goThrough(who: Being, map: number, town: Town): boolean {
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      who.setWarMode(false);
      if (!engine.teleport(who, { map, x: town.x, y: town.y, z: town.z })) return false;
      use<Pets>('pets')?.bringAlong(who, from);
      who.hide();
      engine.soundAt({ map, x: town.x, y: town.y, z: town.z }, 0x1fe);
      return true;
    }

    /** Before Renaissance: the gate the moons lead to from this one now, if any. */
    function byTheMoons(who: Being, gate: Thing): void {
      const spot = gate.spot;
      const britannia = open().find((gates) => gates.map === gate.map);
      const here = spot && britannia?.towns.find((one) => one.x === spot.x && one.y === spot.y);
      if (!spot || !britannia || !here) return;
      const to = moonGateFrom(here.name, moonPhase(1, spot.x), moonPhase(0, spot.x));
      const town = to && britannia.towns.find((one) => one.name === to);
      if (!town) return; // The moons are level: it leads nowhere.
      engine.soundAt({ map: gate.map!, ...spot }, 0x20e);
      goThrough(who, britannia.map, town);
    }

    function offer(who: Being, gate: Thing): void {
      if (!who.isPlayer || who.dead) return;
      const no = problem(who);
      if (no !== undefined) return refuse(who, no);
      if (!engine.era.atLeast('uor')) return byTheMoons(who, gate);
      engine.soundAt({ map: gate.map, ...(gate.spot ?? { x: who.x, y: who.y }) }, 0x20e);
      // The young are not offered Felucca (game/social/young.ts).
      const young = use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;
      const offered = (): readonly Gates[] =>
        open().filter(
          (gates) => !(young && gates.map === 0) && !(gates.map !== 0 && feluccaOnly(who)),
        );
      const view: FacetGates[] = offered().map((gates) => {
        const [name, picked] = facetLabels(gates, (key) => engine.era.atLeast(key));
        return {
          map: gates.map,
          name,
          picked,
          towns: gates.towns.map((town) => town.cliloc ?? town.name),
        };
      });
      const sheet = gatesSheet(view, who.map);
      sheet.showThen(who, (answer) => {
        if (answer?.pressed !== 'okay') return;
        const picked = gatePicked(answer.checked);
        if (!picked) return;
        const gates = offered().find((one) => one.map === picked.map);
        const town = gates?.towns[picked.town];
        // A facet no longer offered them: a sigil picked up, or a fifth murder, while the list was open.
        if (!gates && open().some((one) => one.map === picked.map)) return who.tellCliloc(1019004); // You are not allowed to travel there.
        if (!gates || !town) return;
        if (who.map === gates.map && who.distanceTo({ map: gates.map, x: town.x, y: town.y }) <= 1)
          return who.tellCliloc(1019003); // You are already there.
        if (!who.isStaff && !beside(who, gate)) return who.tellCliloc(1019002); // You are too far away to use the gate.
        const again = problem(who);
        if (again !== undefined) return refuse(who, again);
        if (!goThrough(who, gates.map, town)) return who.tellCliloc(1019004); // You are not allowed to travel there.
      });
    }

    // A gate no longer of the era (Haven's, from Mondain's Legacy) is taken away.
    for (const gates of GATES)
      for (const town of gates.towns.filter(
        (one) =>
          !standing(one) &&
          // Not where a gate of the era stands under another name (New Magincia's).
          !gates.towns.some((other) => standing(other) && other.x === one.x && other.y === one.y),
      ))
        for (const thing of shard.thingsAt({ map: gates.map, x: town.x, y: town.y, z: town.z }))
          if (thing.kind === KIND) thing.remove();
    // A gate where each should stand, on every open map, unless one stands there already.
    for (const gates of open()) {
      const size = engine.maps().find((map) => map.id === gates.map);
      for (const town of gates.towns) {
        // A map smaller than the game's (a test world) has no room for them.
        if (!size || town.x >= size.width || town.y >= size.height) continue;
        const at = { map: gates.map, x: town.x, y: town.y, z: town.z };
        const there = shard.thingsAt(at).find((thing) => thing.kind === KIND);
        if (there) {
          // One put at the wrong height (sunk into the paving by an earlier server) is set where the game has it.
          if (there.spot?.z !== town.z) there.place(at);
          continue;
        }
        const gate = shard.create(KIND, at);
        if (!gate) continue;
        gate.setFixed(true);
        if (town.hue) gate.setHue(town.hue);
      }
    }

    provide('public-moongates', {
      offer,
      // Each facet as the list names it in the era: Ter Mur's "Ter Mur & Eodon" from Time of Legends.
      gates: () => open().map((gates) => ({ ...gates, facet: facetOf(gates) })),
    });
  },
  "Public moongates: a gate in each town of every facet the world's era has, offering a list of them all (before Renaissance, going by the moons).",
);
