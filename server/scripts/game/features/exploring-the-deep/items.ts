import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { LIFESPANS } from './_data.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import { SLAYER_GROUPS } from '../../items/_slayers.ts';
import type { ExploringTheDeep } from './index.ts';

/**
 * Exploring the Deep's things, from High Seas on (Publish 83; what they do is
 * game/features/exploring-the-deep/index.ts, which places those that stand in the
 * world):
 *
 * - The special salvage hook (Hepler Paulson's, 1,900 gold).
 * - The quest things, each blessed (but Willem Harte's hat), marked a quest
 *   item and lasting an hour or five: the broken shipwreck remains, the ice
 *   wyrm scale, the five pure reagents, the strongbox key, the Salvager
 *   Suit's plans, the orc engineer's schematics, the aqua gem, Willem's hat,
 *   Mercutio's cutlass, the map to an unknown shipwreck, a locker key (five
 *   minutes) and the winch's four parts.
 * - The Salvager's Suit, blessed: the nictitating lens (and the gargoyles'),
 *   the canvass robe, the aqua pendant and the boots of ballast.
 * - What stands: Cousteau's door and belongings, the Sorcerer's plates, the
 *   reagents' places and the chest, the scrolls and signs, the ladders and
 *   rope, the whirlpool, the storage lockers and their barrels, the winch,
 *   its lever and the cargo hatch.
 * - The Shadowlord's artifacts (their words, 1154472 to 1154476): Abhorrence
 *   and Captain Johne's Blade with Bane, Craven, Equivocation and Pincer, and
 *   the gargoyles' blade, staff and axe.
 */

const deep = (thing: Thing): ExploringTheDeep | undefined =>
  thing.engine.service<ExploringTheDeep>('exploring-the-deep');

/** A thing of the chain, its use and tooltip the system's. */
function thing(key: string, script: Partial<ItemScript> & { graphic: number }, cliloc?: number) {
  return item(key, {
    since: 'hs',
    onUse: (made, by) => deep(made)?.use(made, by),
    tooltip: (made) => deep(made)?.tooltip(made) ?? [],
    ...script,
    onCreate(made) {
      if (cliloc !== undefined) made.set('cliloc', cliloc);
      if (script.hue !== undefined) made.setHue(script.hue);
      script.onCreate?.(made);
    },
  });
}

/** A quest thing: blessed (unless said), a quest item, lasting its while; double-clicked, its words over it. */
function quest(
  key: string,
  graphic: number,
  cliloc: number,
  own: { hue?: number; weight?: number; words?: number; blessed?: boolean } = {},
  more: Partial<ItemScript> = {},
) {
  return thing(
    key,
    {
      graphic,
      ...(own.hue !== undefined ? { hue: own.hue } : {}),
      ...more,
      onCreate(made) {
        if (own.blessed !== false) made.set('blessed', true);
        made.set('questItem', true);
        if (own.weight !== undefined) made.set('weight', own.weight);
        if (own.words !== undefined) made.set('words', own.words);
        const life = LIFESPANS[key];
        // By the real clock, in seconds: it is kept with the thing, and the game's own clock begins again when the shard does.
        if (life) {
          made.set('expires', Date.now() / 1000 + life);
          deep(made)?.lasting(made);
        }
        more.onCreate?.(made);
      },
    },
    cliloc,
  );
}

/** A piece of the Salvager's Suit: blessed, its words over it when double-clicked. */
function suit(
  key: string,
  graphic: number,
  cliloc: number,
  hue: number,
  words: number,
  more: Partial<ItemScript> = {},
) {
  return thing(
    key,
    {
      graphic,
      hue,
      ...more,
      onCreate(made) {
        made.set('blessed', true);
        made.set('words', words);
        more.onCreate?.(made);
      },
    },
    cliloc,
  );
}

/** A slayer of one of the six groups: their super slayer one time in ten, or one of their lesser. */
function randomSlayer(): string | undefined {
  const group = SLAYER_GROUPS[Math.floor(Math.random() * 6)] ?? SLAYER_GROUPS[0];
  if (!group) return undefined;
  if (group.entries.length === 0 || Math.random() < 0.1) return group.super.name;
  return group.entries[Math.floor(Math.random() * group.entries.length)]?.name;
}

/** One of the Shadowlord's artifacts. */
function artifact(
  key: string,
  graphic: number,
  cliloc: number,
  own: Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue: number; slays?: boolean },
) {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue], durability: 255, ...own };
  return item(key, {
    graphic,
    since: 'hs',
    onCreate(thing) {
      dressArtifact(thing, made);
      if (own.slays) {
        const slayer = randomSlayer();
        if (slayer) thing.set('slayer', slayer);
      }
    },
  });
}

const CROSSBOW = 0xf50,
  SCIMITAR = 0x13b6,
  GLASS_SWORD = 0x90c,
  DUAL_POINTED_SPEAR = 0x904,
  GNARLED_STAFF = 0x13f8,
  GARGISH_GNARLED_STAFF = 0x48b8,
  BATTLE_AXE = 0xf47,
  GARGISH_BATTLE_AXE = 0x48b0;

const johnes = (key: string, graphic: number) =>
  artifact(key, graphic, 1154475, {
    hue: 2124,
    slays: true,
    properties: { hitChance: 15, defendChance: 15, swingSpeed: 30, damageIncrease: 60, bane: 1 },
    damageKinds: { poison: 75, cold: 25 },
  });
const equivocation = (key: string, graphic: number) =>
  artifact(key, graphic, 1154473, {
    hue: 1365,
    slays: true,
    properties: {
      balanced: 1,
      hitChance: 10,
      regenHits: 6,
      brittle: 1,
      swingSpeed: 35,
      damageIncrease: 50,
      hitCurse: 15,
    },
    damageKinds: { physical: 50, poison: 50 },
  });
const pincer = (key: string, graphic: number) =>
  artifact(key, graphic, 1154476, {
    hue: 2500,
    slays: true,
    properties: { balanced: 1, hitLeechHits: 87, regenStam: 6, regenMana: 6, damageIncrease: 40 },
    skillBonuses: { Lumberjacking: 10 },
    damageKinds: { physical: 30, fire: 70 },
  });

export default [
  // The salvage hook.
  thing(
    'special salvage hook',
    {
      graphic: 0x14f7,
      hue: 2654,
      onCreate: (made) => made.set('weight', 25),
    },
    1154215,
  ),

  // The quest things.
  quest('broken shipwreck remains', 0xc2d, 1154216, { hue: 2969, weight: 25, words: 1154217 }),
  quest('map to an unknown shipwreck', 0x14ed, 1154269, { words: 1154270 }),
  quest('ice wyrm scale', 0x26b2, 1154224, { hue: 2729, weight: 20, words: 1154225 }),
  quest('salvager suit plans', 0x2258, 1154229, { hue: 92, words: 1154230 }),
  quest('orcish schematics', 0x2258, 1154232, { hue: 1945, words: 1154233 }),
  quest('aqua gem', 0x4b48, 1154244, { hue: 1916, words: 1154245 }),
  quest('perfect black pearl', 0xf7a, 1154257),
  quest('bursting brimstone', 0xf7f, 1154258),
  quest('bright daemon blood', 0xf7d, 1154259),
  quest('mighty mandrake', 0xf86, 1154260),
  quest('burly bone', 0xf7e, 1154261),
  quest('strongbox key', 0x410a, 1154227, { hue: 2721 }),
  quest('locker key', 0x410b, 1154227, { hue: 1359 }),
  quest('fly wheel', 0x46fe, 1154427, { hue: 1901 }),
  quest('wire spool', 0x4cdb, 1154428, { hue: 2315 }),
  quest('power core', 0x47e6, 1154429, { hue: 1967 }),
  quest('bearing assembly', 0xe74, 1154430),
  quest(
    'willem hartes hat',
    0x171a,
    1154236,
    { hue: 72, words: 1154237, blessed: false },
    {
      onCreate(made) {
        made.set('resists', { fire: 5, cold: 9, poison: 5, energy: 5 });
        const lasts = 20 + Math.floor(Math.random() * 11);
        made.set('hits', lasts);
        made.set('maxHits', lasts);
      },
    },
  ),
  quest('mercutios cutlass', 0x1441, 1154240, { hue: 2595, words: 1154241 }),

  // The Salvager's Suit.
  suit('nictitating lens', 0x2fb8, 1154234, 1916, 1154235, {
    onCreate(made) {
      const lasts = 50 + Math.floor(Math.random() * 11);
      made.set('hits', lasts);
      made.set('maxHits', lasts);
      made.set('weight', 2);
    },
  }),
  suit('gargish nictitating lens', 0x4644, 1154234, 1916, 1154235, {
    race: 'gargoyle',
    onCreate(made) {
      const lasts = 50 + Math.floor(Math.random() * 11);
      made.set('hits', lasts);
      made.set('maxHits', lasts);
      made.set('weight', 2);
    },
  }),
  suit('canvass robe', 0x1f03, 1154238, 2720, 1154239, {
    gargoyles: true,
  }),
  suit('boots of ballast', 0x170b, 1154242, 2969, 1154243, {
    gargoyles: true,
  }),
  suit('aqua pendant', 0x1088, 1154246, 1916, 1154247),

  // The scrolls and Cousteau's note.
  thing('exploring the deep scroll', { graphic: 0x46af, name: 'a scroll' }),
  thing(
    'cousteaus note',
    { graphic: 0x46b2, onCreate: (made) => made.set('blessed', true) },
    1154262,
  ),

  // Cousteau's house.
  thing('cousteaus house door', { graphic: 0x06a9, name: 'a door' }),
  thing('cousteaus belongings', { graphic: 0x42bf }),

  // The Sorcerer's Dungeon.
  thing('sorcerers plate', { graphic: 0x9d7, hue: 2406 }, 1011199),
  thing('pure reagent source', { graphic: 0xf7a }),
  thing('sorcerers chest', { graphic: 0x9aa, hue: 1912 }, 1023712),

  // The lake and the wreck.
  thing('exploring the deep sign', {
    graphic: 0xbd1,
    onLook: (made) => ({ cliloc: Number(made.data['words'] ?? 0) }),
  }),
  thing('ship ladder', { graphic: 0x08a6, ghosts: true, reach: 2 }),
  thing('gravewater whirlpool', { graphic: 0x3789, hue: 2592, reach: 2 }, 1033459),
  thing('storage locker', { graphic: 0x285e, hue: 2301 }),
  thing('wooden barrel', { graphic: 0x0fae, name: 'barrel' }, 1023703),
  thing('metal barrel', { graphic: 0x0fae, hue: 2301, name: 'barrel' }, 1023703),
  thing('barrel debris', { graphic: 0x0c2f }),
  thing(
    'winch assembly',
    {
      graphic: 0x280e,
      hue: 2101,
      onReceive: (made, given, by) => deep(made)?.receive(made, given, by),
    },
    1154433,
  ),
  thing('winch lever', { graphic: 0x108e }),
  thing('cargo hatch', {
    graphic: 0x07cd,
    hue: 2969,
    onStep: (made, who) => deep(made)?.stepOn(made, who),
  }),

  // The Shadowlord's artifacts.
  artifact('abhorrence', CROSSBOW, 1154472, {
    hue: 1910,
    properties: {
      spellChanneling: 1,
      hitLightning: 35,
      hitLeechMana: 40,
      hitLowerDefend: 20,
      swingSpeed: 35,
      damageIncrease: 50,
      bane: 1,
    },
    damageKinds: { energy: 100 },
  }),
  johnes('captain johnes blade', SCIMITAR),
  johnes('gargish captain johnes blade', GLASS_SWORD),
  artifact('craven', DUAL_POINTED_SPEAR, 1154474, {
    hue: 1365,
    slays: true,
    properties: {
      hitLowerAttack: 40,
      swingSpeed: 26,
      damageIncrease: 35,
      lowerManaCost: 8,
      balanced: 1,
    },
    damageKinds: { physical: 70, cold: 30 },
  }),
  equivocation('equivocation', GNARLED_STAFF),
  equivocation('gargish equivocation', GARGISH_GNARLED_STAFF),
  pincer('pincer', BATTLE_AXE),
  pincer('gargish pincer', GARGISH_BATTLE_AXE),
];
