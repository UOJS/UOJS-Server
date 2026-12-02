import { client, item, system, type Being, type EraKey, type Thing } from '@uojs/server/scripting';
import { button, column, previews, tabs, window, windowKind, type Laid } from '../_ui/index.ts';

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
 * Stepping into one, or double-clicking it from beside it, shows a list of
 * every gate on every facet the world has in its era; one chosen takes the
 * player there at once, with the pets beside them, out of war mode and out
 * of sight for the moment. Not for a criminal, nor in the heat of battle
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
  /** What the list calls the facet from a later era: Ter Mur's "Ter Mur & Eodon" from Time of Legends. */
  later?: { since: EraKey; facet: string };
  towns: readonly Town[];
}

/** The gates, by map. */
export const GATES: readonly Gates[] = [
  {
    map: 1,
    facet: 'Trammel',
    towns: [
      { name: 'Moonglow', x: 4467, y: 1283, z: 5 },
      { name: 'Britain', x: 1336, y: 1997, z: 5 },
      { name: 'Jhelom', x: 1499, y: 3771, z: 5 },
      { name: 'Yew', x: 771, y: 752, z: 5 },
      { name: 'Minoc', x: 2701, y: 692, z: 5 },
      { name: 'Trinsic', x: 1828, y: 2948, z: -20 },
      { name: 'Skara Brae', x: 643, y: 2067, z: 5 },
      { name: 'Magincia', x: 3563, y: 2139, z: 31, until: 'hs' },
      { name: 'New Magincia', x: 3563, y: 2139, z: 31, since: 'hs' },
      { name: 'Haven', x: 3763, y: 2771, z: 50, until: 'ml', place: 'old haven' },
      { name: 'New Haven', x: 3450, y: 2677, z: 25, since: 'ml', place: 'new haven' },
    ],
  },
  {
    map: 0,
    facet: 'Felucca',
    towns: [
      { name: 'Moonglow', x: 4467, y: 1283, z: 5 },
      { name: 'Britain', x: 1336, y: 1997, z: 5 },
      { name: 'Jhelom', x: 1499, y: 3771, z: 5 },
      { name: 'Yew', x: 771, y: 752, z: 5 },
      { name: 'Minoc', x: 2701, y: 692, z: 5 },
      { name: 'Trinsic', x: 1828, y: 2948, z: -20 },
      { name: 'Skara Brae', x: 643, y: 2067, z: 5 },
      { name: 'Magincia', x: 3563, y: 2139, z: 31, until: 'hs' },
      { name: 'New Magincia', x: 3563, y: 2139, z: 31, since: 'hs' },
      { name: "Buccaneer's Den", x: 2711, y: 2234, z: 0 },
    ],
  },
  {
    map: 2,
    facet: 'Ilshenar',
    towns: [
      { name: 'Compassion', x: 1215, y: 467, z: -13 },
      { name: 'Honesty', x: 722, y: 1366, z: -60 },
      { name: 'Honor', x: 744, y: 724, z: -28 },
      { name: 'Humility', x: 281, y: 1016, z: 0 },
      { name: 'Justice', x: 987, y: 1011, z: -32 },
      { name: 'Sacrifice', x: 1174, y: 1286, z: -30 },
      { name: 'Spirituality', x: 1532, y: 1340, z: -3 },
      { name: 'Valor', x: 528, y: 216, z: -45 },
      { name: 'Chaos', x: 1721, y: 218, z: 96 },
    ],
  },
  {
    map: 3,
    facet: 'Malas',
    towns: [
      { name: 'Luna', x: 1015, y: 527, z: -65 },
      { name: 'Umbra', x: 1997, y: 1386, z: -85, hue: 0x497 },
    ],
  },
  {
    map: 4,
    facet: 'Tokuno',
    towns: [
      { name: 'Isamu-Jima', x: 1169, y: 998, z: 41 },
      { name: 'Makoto-Jima', x: 802, y: 1204, z: 25 },
      { name: 'Homare-Jima', x: 270, y: 628, z: 15 },
    ],
  },
  {
    map: 5,
    facet: 'Ter Mur',
    later: { since: 'tol', facet: 'Ter Mur & Eodon' },
    towns: [
      { name: 'Royal City', x: 850, y: 3525, z: -38 },
      { name: 'Holy City', x: 926, y: 3989, z: -36 },
      { name: 'Valley of Eodon', x: 719, y: 1863, z: 40, since: 'tol' },
    ],
  },
];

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

/** A facet's gates as the list shows them: its map, its name in the era, and its towns' names. */
export interface FacetGates {
  map: number;
  facet: string;
  towns: readonly string[];
}

/** A gate chosen: its facet's map, and its town's place in the facet's list. */
export type GatePress = { map: number; town: number };

/** The list of gates, a tab for each facet, its towns' gates beneath: the one chosen. */
export function gatesSheet(view: readonly FacetGates[]): Laid<GatePress> {
  return window<GatePress>(
    { title: 'Pick your destination:', width: 360, kind: GATES_WINDOW, gap: 'm' },
    tabs<GatePress>({
      side: 'left',
      tabs: view.map((gates) => ({
        title: gates.facet,
        body: column<GatePress>(
          { gap: 's' },
          gates.towns.map((town, i) =>
            button<GatePress>({ map: gates.map, town: i }, { label: town }),
          ),
        ),
      })),
    }),
  );
}

/** The gates as the list has them in an era, every facet open. */
const gatesIn = (era: EraKey): FacetGates[] => {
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
  return GATES.map((gates) => ({
    map: gates.map,
    facet: gates.later && reached(gates.later.since) ? gates.later.facet : gates.facet,
    towns: gates.towns
      .filter(
        (town) =>
          (town.since === undefined || reached(town.since)) &&
          (town.until === undefined || !reached(town.until)),
      )
      .map((town) => town.name),
  }));
};

previews(
  'public moongates',
  {
    'every facet, Time of Legends': () => gatesSheet(gatesIn('tol')),
    'Felucca alone': () => gatesSheet(gatesIn('t2a').filter((gates) => gates.map === 0)),
    "for one of the young, Mondain's Legacy": () =>
      gatesSheet(gatesIn('ml').filter((gates) => gates.map !== 0)),
  },
  {
    description:
      'A public moongate: every gate on every facet the world has in its era, one chosen to step through to.',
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

    function offer(who: Being, gate: Thing): void {
      if (!who.isPlayer || who.dead) return;
      const no = problem(who);
      if (no !== undefined) return refuse(who, no);
      engine.soundAt({ map: gate.map, ...(gate.spot ?? { x: who.x, y: who.y }) }, 0x20e);
      // The young are not offered Felucca (game/social/young.ts).
      const young = use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;
      const offered = (): readonly Gates[] =>
        open().filter(
          (gates) => !(young && gates.map === 0) && !(gates.map !== 0 && feluccaOnly(who)),
        );
      const view = offered().map((gates) => ({
        map: gates.map,
        facet: facetOf(gates),
        towns: gates.towns.map((town) => town.name),
      }));
      gatesSheet(view).showThen(who, (answer) => {
        if (!answer) return;
        const gates = offered().find((one) => one.map === answer.pressed.map);
        const town = gates?.towns[answer.pressed.town];
        // A facet no longer offered them: a sigil picked up, or a fifth murder, while the list was open.
        if (!gates && open().some((one) => one.map === answer.pressed.map))
          return who.tellCliloc(1019004); // You are not allowed to travel there.
        if (!gates || !town) return;
        if (who.map === gates.map && who.distanceTo({ map: gates.map, x: town.x, y: town.y }) <= 1)
          return who.tellCliloc(1019003); // You are already there.
        if (!who.isStaff && !beside(who, gate)) return who.tellCliloc(1019002); // You are too far away to use the gate.
        const again = problem(who);
        if (again !== undefined) return refuse(who, again);
        const from = { map: who.map, x: who.x, y: who.y, z: who.z };
        who.setWarMode(false);
        if (!engine.teleport(who, { map: gates.map, x: town.x, y: town.y, z: town.z }))
          return who.tellCliloc(1019004); // You are not allowed to travel there.
        use<Pets>('pets')?.bringAlong(who, from);
        who.hide();
        engine.soundAt({ map: gates.map, x: town.x, y: town.y, z: town.z }, 0x1fe);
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
  "Public moongates: a gate in each town of every facet the world's era has, offering a list of them all.",
);
