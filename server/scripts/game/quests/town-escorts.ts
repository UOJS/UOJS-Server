import {
  castsSpells,
  creature,
  system,
  type Being,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';
import { escort, mlQuest, mlQuester } from './_ml-quests.ts';
import { HAIR, bePerson, clothesToCorpse, hue, oneOf, wear } from '../people/_people.ts';
import { healTheYoung } from '../people/townsfolk/_heal-young.ts';

/**
 * Mondain's Legacy's town escorts: Britannia's townsfolk who give a quest of
 * their own, "An escort to Yew" and its eleven like it, and are led as any
 * quest's escort is (game/quests/ml-quests.ts, game/quests/escorts.ts).
 *
 * - Each is bound for one of twelve towns (Yew, Vesper, Trinsic, Skara Brae,
 *   Serpent's Hold, Nujel'm, Moonglow, Minoc, Magincia, Jhelom, Cove,
 *   Britain), chosen as it is first spoken to, never the one it stands in,
 *   and kept; chosen again if it is found standing in it. Double-clicked, it
 *   offers that town's quest; accepted ("Lead on! Payment will be made when
 *   we arrive at Yew!") it follows the player, one escort at a time, five
 *   minutes' rest between them, given up after two minutes out of sight, on
 *   its escort's death, or abandoned from its menu. Brought within the town
 *   (on whichever facet it is led on), the quest is done: 500 gold, ten fame
 *   and 200 Compassion. Now and then it calls out to those coming near ("I
 *   seek a worthy escort." and the like).
 * - The escortable merchant (Item Identification and Arms Lore), mage
 *   (Evaluating Intelligence, Inscription, Magery, Meditation and Resisting
 *   Spells), messenger, seeker of adventure, noble (Parrying, Swordsmanship
 *   and Tactics), bride or groom and wandering healer, each dressed as its
 *   kind is, with 200 to 250 gold (the seeker 100 to 150). The healer is a
 *   healer's match and casts as a mage, raises the virtuous ghosts who come
 *   near, and mends a young player's wounds as a town's healer does.
 *
 * These are their own kinds, beside the townsfolk escorts of every era
 * (game/people/townsfolk/escorts.ts: the noble, the seeker of adventure, the
 * escortable mage and the rest), who go on as they were through game/quests/escorts.ts,
 * asked their destination and paid on arrival: nothing here is one of them,
 * and the two never take each other's words. The mage here is "escortable
 * town mage", the townsfolk's "escortable mage" having that name.
 *
 * Where they stand: the world's spawns place the healer (by Britain's
 * healers). The others have no points of their own in the spawn files, which
 * name the townsfolk escorts alone; so from Mondain's Legacy the world's
 * spawns (game/creatures/world-spawns.ts asks this file's system, "town-escorts") raise
 * beside each of the spawn files' own town escort points (the "TownsPeople"
 * points of the escortable mage, seeker of adventure and noble: Britain,
 * Jhelom and its western isle, Trinsic, Serpent's Hold, Vesper, Nujel'm's
 * two, Moonglow, Skara Brae's two, Yew, and on Felucca Ocllo) one of the
 * same reach and delay, of the six, two at most: on Felucca and Trammel
 * both, where the spawn files have that point. Trammel's Haven is another
 * place, and has none.
 *
 * New Haven has escorts of its own, bound for twelve of its doors: the
 * alchemist, the bard, the warrior, the tailor, the carpenter, the mapmaker,
 * the mage, the inn, the farm, the docks, the bowyer and the bank ("An
 * escort to the New Haven Alchemist" and its eleven like it, 500 gold each).
 * Those doors are marked out here, on Trammel. Its escorts are the same
 * seven kinds and a peasant besides, each a kind of its own ("new haven
 * merchant" and so on). They stand at New Haven's two escort points, two at
 * most at each.
 */

/** The towns, in the order of their quests' words (1072275 on, and 1072289 on for "not yet"). */
const TOWNS = [
  'Yew',
  'Vesper',
  'Trinsic',
  'Skara Brae',
  "Serpent's Hold",
  "Nujel'm",
  'Moonglow',
  'Minoc',
  'Magincia',
  'Jhelom',
  'Cove',
  'Britain',
] as const;
const questOf = (town: string): string => `escort to ${town.toLowerCase().replaceAll("'", '')}`;

for (const [i, town] of TOWNS.entries())
  mlQuest({
    key: questOf(town),
    title: 1072275 + i, // An escort to Yew, and so on
    description: 1072287, // I seek a worthy escort.  I can offer some small pay to any able bodied adventurer who can assist me.  It is imperative that I reach my destination.
    refuse: 1072288, // I wish you would reconsider my offer.  I'll be waiting right here for someone brave enough to assist me.
    uncomplete: 1072289 + i, // We have not yet arrived in Yew.  Let's keep going.
    objectives: [escort(town)],
    rewards: [{ item: 0x0eed, amount: 500, name: 1062577 }],
  });

/** New Haven's twelve doors, in the order of their quests' words (1072314 on, and 1072326 on for "not yet"): the place, its quest's description, and its ground on Trammel. */
const NEW_HAVEN: readonly (readonly [
  place: string,
  description: number,
  ground: readonly (readonly [number, number, number, number])[],
])[] = [
  ['the New Haven Alchemist', 1042769, [[3457, 2564, 9, 9]]],
  [
    'the New Haven Bard',
    1042772,
    [
      [3410, 2598, 11, 9],
      [3408, 2607, 7, 5],
    ],
  ],
  [
    'the New Haven Warrior',
    1042787,
    [
      [3518, 2510, 19, 21],
      [3521, 2531, 22, 22],
      [3521, 2553, 15, 11],
    ],
  ],
  ['the New Haven Tailor', 1042781, [[3492, 2546, 10, 11]]],
  ['the New Haven Carpenter', 1042775, [[3439, 2633, 9, 15]]],
  ['the New Haven Mapmaker', 1042793, [[3490, 2588, 7, 7]]],
  ['the New Haven Mage', 1042790, [[3464, 2488, 27, 16]]],
  [
    'the New Haven Inn',
    1042796,
    [
      [3493, 2513, 17, 9],
      [3503, 2523, 7, 7],
    ],
  ],
  ['the New Haven Farm', 1042799, [[3703, 2567, 40, 110]]],
  [
    'the New Haven Docks',
    1042802,
    [
      [3501, 2587, 26, 30],
      [3512, 2581, 7, 12],
    ],
  ],
  ['the New Haven Bowyer', 1042805, [[3529, 2534, 10, 10]]],
  ['the New Haven Bank', 1042784, [[3479, 2565, 13, 15]]],
];
const NEW_HAVEN_MAP = 1;
const newHavenQuest = (place: string): string =>
  `new haven escort to ${place.toLowerCase().replace('new haven ', '')}`;

for (const [i, [place, description]] of NEW_HAVEN.entries())
  mlQuest({
    key: newHavenQuest(place),
    title: 1072314 + i, // An escort to the New Haven Alchemist in The bottled Imp, and so on
    description,
    refuse: 1072288, // I wish you would reconsider my offer.  I'll be waiting right here for someone brave enough to assist me.
    uncomplete: 1072326 + i, // We have not yet arrived at the New Haven Alchemist in The Bottled Imp. Let's keep going.
    objectives: [escort(place)],
    rewards: [{ item: 0x0eed, amount: 500, name: 1062577 }],
  });

/** Which of New Haven's doors it is bound for, by its quest: chosen once, and again if it is found standing at it. */
function boundInNewHaven(self: Being): readonly string[] {
  const at = { map: self.map, x: self.x, y: self.y };
  const here = (place: string): boolean => self.engine.inPlace(place, at) || self.in(place);
  const places = NEW_HAVEN.map(([place]) => place);
  let place = self.data['escortTo'] as string | undefined;
  if (!place || !places.includes(place) || here(place)) {
    const choices = places.filter((one) => !here(one));
    place = choices[Math.floor(Math.random() * choices.length)] ?? places[0]!;
    self.data['escortTo'] = place;
  }
  return [newHavenQuest(place)];
}

/** Where it is bound, by its quest: chosen once, never the town it stands in, and chosen again if it is found standing there. */
function bound(self: Being): readonly string[] {
  const at = { map: self.map, x: self.x, y: self.y };
  const here = (town: string): boolean => self.engine.inPlace(town, at) || self.in(town);
  let town = self.data['escortTo'] as string | undefined;
  if (!town || !TOWNS.includes(town as (typeof TOWNS)[number]) || here(town)) {
    const choices = TOWNS.filter((one) => !here(one));
    town = choices[Math.floor(Math.random() * choices.length)] ?? 'Britain';
    self.data['escortTo'] = town;
  }
  return [questOf(town)];
}

const colour = (): number => oneOf([hue.blue, hue.green, hue.red, hue.yellow, hue.neutral])();

/** A town escort of a kind: a person of good standing, who fights only whoever attacks it. */
const townEscort = (
  title: string,
  dress: (self: Creature) => void,
  more: Partial<CreatureScript> = {},
): CreatureScript => ({
  name: title,
  bodies: [400, 401],
  hits: [90, 100],
  damage: [1, 8],
  str: 95,
  dex: 95,
  int: 20,
  stepSeconds: 1,
  wrestling: 50,
  tactics: 50,
  aggroRange: 0,
  notoriety: 'innocent',
  gold: [200, 250],
  since: 'ml',
  ...more,
  onSpawn(self) {
    bePerson(self, title, { beard: 0.5 });
    dress(self);
    more.onSpawn?.(self);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

const KINDS: readonly [string, CreatureScript][] = [
  [
    'escortable merchant',
    townEscort(
      'the merchant',
      (self) => {
        wear(self, self.female ? 'plainDress' : 'shirt', self.female ? 0 : colour());
        const low = colour();
        wear(self, 'thighBoots');
        wear(self, 'longPants', low);
        if (!self.female) wear(self, 'bodySash', low);
      },
      { skills: { 'Item Identification': 66, 'Arms Lore': 66 } },
    ),
  ],
  [
    'escortable town mage',
    townEscort(
      'the mage',
      (self) => {
        wear(self, 'robe', colour());
        const low = colour();
        wear(self, 'shortPants', low);
        wear(self, self.female ? 'thighBoots' : 'boots', low);
      },
      {
        skills: {
          'Evaluating Intelligence': 90,
          Inscription: 90,
          Magery: 90,
          Meditation: 90,
          'Resisting Spells': 90,
        },
      },
    ),
  ],
  [
    'escortable messenger',
    townEscort('the messenger', (self) => {
      wear(self, self.female ? 'plainDress' : 'shirt', self.female ? 0 : colour());
      const low = colour();
      wear(self, 'shortPants', low);
      wear(self, self.female ? 'boots' : 'shoes', low);
      // A messenger has one of four styles of hair.
      for (const { thing, layer } of self.worn()) if (layer === 11) thing.remove();
      self.dress(oneOf([HAIR.short, HAIR.pigtails, HAIR.receding, HAIR.krisna]), 11, {
        hue: hue.hair(),
      });
    }),
  ],
  [
    'escortable seeker of adventure',
    townEscort(
      'the seeker of adventure',
      (self) => {
        wear(self, self.female ? 'fancyDress' : 'fancyShirt', colour());
        const low = colour();
        wear(self, 'shortPants', low);
        wear(self, self.female ? 'thighBoots' : 'boots', low);
        if (!self.female) wear(self, 'bodySash', low);
        wear(self, 'cloak', colour());
        wear(self, 'longsword');
      },
      { gold: [100, 150] },
    ),
  ],
  [
    'escortable noble',
    townEscort(
      'the noble',
      (self) => {
        wear(self, self.female ? 'fancyDress' : 'fancyShirt', self.female ? 0 : colour());
        const low = colour();
        wear(self, 'shortPants', low);
        wear(self, self.female ? 'thighBoots' : 'boots', low);
        if (!self.female) wear(self, 'bodySash', low);
        wear(self, 'cloak', colour());
        if (!self.female) wear(self, 'longsword');
      },
      { wrestling: 90, tactics: 90, skills: { Parrying: 90, Swordsmanship: 90 } },
    ),
  ],
  [
    'escortable bride groom',
    townEscort('the groom', (self) => {
      if (self.female) self.rename(self.name.replace('the groom', 'the bride'));
      wear(self, self.female ? 'fancyDress' : 'fancyShirt');
      const low = colour();
      wear(self, 'longPants', low);
      wear(self, self.female ? 'shoes' : 'boots', low);
      for (const { thing, layer } of self.worn()) if (layer === 11) thing.remove();
      self.dress(oneOf([HAIR.short, HAIR.long]), 11, { hue: hue.hair() });
    }),
  ],
  [
    'escortable healer',
    townEscort(
      'the wandering healer',
      (self) => {
        wear(self, 'sandals');
        wear(self, 'robe', hue.yellow());
        wear(self, 'gnarledStaff');
      },
      {
        hits: [304, 400],
        damage: [10, 23],
        str: 352,
        dex: 126,
        int: 252,
        stepSeconds: 0.8,
        wrestling: 80,
        tactics: 91,
        anatomy: 86,
        skills: {
          'Evaluating Intelligence': 91,
          Healing: 86,
          Magery: 91,
          'Resisting Spells': 91,
          Camping: 90,
          'Forensic Evaluation': 90,
          'Spirit Speak': 90,
        },
        resists: {
          physical: [40, 50],
          fire: [40, 50],
          cold: [40, 50],
          poison: [40, 50],
          energy: [40, 50],
        },
        healer: true,
        fame: 1000,
        karma: 10000,
        abilities: [castsSpells()],
        gold: undefined,
        loot: [
          { item: 'bandage', amount: [5, 10] },
          { item: 'heal potion' },
          { item: 'cure potion' },
        ],
        onThink(self) {
          // It mends the young as a town's healer does.
          healTheYoung(self);
          // It raises the virtuous ghosts who come near, with a word for each.
          self.engine
            .service<{
              offerLife(
                healer: Being,
                judge?: (ghost: Being) => { refuse?: string; say?: string } | undefined,
              ): void;
            }>('creatures')
            ?.offerLife(
              self,
              (ghost) =>
                ghost.criminal
                  ? { refuse: 'Thou art a criminal.  I shall not resurrect thee.' } // 501222
                  : ghost.murderer
                    ? {
                        refuse: "Thou'rt not a decent and good person. I shall not resurrect thee.",
                      } // 501223
                    : {
                        say: 'Thou hast strayed from the path of virtue, but thou still deservest a second chance.',
                      }, // 501224
            );
        },
      },
    ),
  ],
];

for (const [kind] of KINDS)
  mlQuester(kind, {
    quests: TOWNS.map(questOf),
    offers: bound,
    escort: true,
    callouts: [1072301, 1072302, 1072303],
  });

/** New Haven's escorts: the town escorts' seven kinds under names of their own, and the peasant. */
const NEW_HAVEN_KINDS: readonly [string, CreatureScript][] = [
  ...KINDS.map(([kind, script]): [string, CreatureScript] => [
    `new haven ${kind.replace('escortable ', '').replace('town ', '')}`,
    script,
  ]),
  [
    'new haven peasant',
    townEscort('the peasant', (self) => {
      wear(self, self.female ? 'plainDress' : 'shirt', self.female ? 0 : colour());
      const low = colour();
      wear(self, 'shortPants', low);
      wear(self, self.female ? 'boots' : 'shoes', low);
    }),
  ],
];
for (const [kind] of NEW_HAVEN_KINDS)
  mlQuester(kind, {
    quests: NEW_HAVEN.map(([place]) => newHavenQuest(place)),
    offers: boundInNewHaven,
    escort: true,
    callouts: [1072301, 1072302, 1072303],
  });

/** The town escorts, and New Haven's, from Mondain's Legacy on. */
export const givers = [...KINDS, ...NEW_HAVEN_KINDS].map(([kind, script]) =>
  creature(kind, script),
);

/** The spawn files' own town escort points ("TownsPeople"), where the town escorts stand beside them: the name, the spot, and whether Trammel has it too. */
const SPOTS: readonly (readonly [
  name: string,
  x: number,
  y: number,
  z: number,
  trammel: boolean,
])[] = [
  ['Britain', 1483, 1760, -2, true],
  ['Jhelom', 1372, 3916, -2, true],
  ["Jhelom's western isle", 1126, 3688, -2, true],
  ['Trinsic', 2068, 2854, 0, true],
  ["Serpent's Hold", 2994, 3451, 16, true],
  ['Vesper', 3041, 827, -3, true],
  ["Nujel'm, by the palace", 3749, 1404, 0, true],
  ["Nujel'm, to the north", 3815, 1217, 0, true],
  ['Moonglow', 4398, 1049, -2, true],
  ['Skara Brae, to the west', 573, 2245, 0, true],
  ['Skara Brae, to the east', 673, 2235, -3, true],
  ['Yew', 631, 883, 0, true],
  ['Ocllo', 3645, 2661, -2, false],
];
const FACETS = ['Felucca', 'Trammel'] as const;

/** A spawn point as the world's spawns have them. */
export interface TownEscortPoint {
  id: string;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  max: number;
  minDelay: number;
  maxDelay: number;
  entries: readonly { kind: string; max: number }[];
  since: 'ml';
}

/** The town escorts' points: two at most of the six (the healer has its own), within twenty paces, back five to ten minutes after one goes. */
export const TOWN_ESCORT_POINTS: readonly TownEscortPoint[] = SPOTS.flatMap(
  ([name, x, y, z, trammel]) =>
    (trammel ? [0, 1] : [0]).map((map): TownEscortPoint => ({
      id: `town-escorts-${map}-${x}-${y}`,
      name: `Town escorts, ${name} (${FACETS[map]})`,
      map,
      x: map === 1 && x === 573 ? 573 : x,
      y: map === 1 && x === 573 ? 2246 : y,
      z,
      range: 20,
      max: 2,
      minDelay: 300,
      maxDelay: 600,
      entries: KINDS.filter(([kind]) => kind !== 'escortable healer').map(([kind]) => ({
        kind: kind.replaceAll(' ', ''),
        max: 1,
      })),
      since: 'ml',
    })),
);

/** New Haven's two escort points: any of its eight kinds. */
export const NEW_HAVEN_POINTS: readonly TownEscortPoint[] = (
  [
    [3471, 2589, 10],
    [3481, 2506, 45],
  ] as const
).map(([x, y, z]) => ({
  id: `new-haven-escorts-${x}-${y}`,
  name: 'New Haven escorts',
  map: NEW_HAVEN_MAP,
  x,
  y,
  z,
  range: 3,
  max: 2,
  minDelay: 300,
  maxDelay: 600,
  entries: NEW_HAVEN_KINDS.map(([kind]) => ({ kind: kind.replaceAll(' ', ''), max: 1 })),
  since: 'ml',
}));

/** Offers the escorts' points to the world's spawns (game/creatures/world-spawns.ts). */
export default system(
  'town-escorts',
  ({ engine, provide, region }) => {
    provide('town-escorts', {
      // New Haven's own only where the shard's map has New Haven.
      spawnPoints: () => [
        ...TOWN_ESCORT_POINTS,
        ...(engine.haven === 'new haven' ? NEW_HAVEN_POINTS : []),
      ],
    });
    // New Haven's doors, which its escorts are led to.
    for (const [place, , ground] of NEW_HAVEN)
      region(
        place,
        ground.map(([x, y, width, height]): [number, number, number, number] => [
          x,
          y,
          width,
          height,
        ]),
        { map: NEW_HAVEN_MAP },
      );
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's town escorts: where the world's spawns raise them, and New Haven's twelve doors its own escorts are led to.",
  },
);
