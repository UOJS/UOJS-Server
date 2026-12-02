import {
  item,
  type Being,
  type ItemKind,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import {
  CARGO_GRAPHICS,
  ORCHID_HUES,
  PALM_TREES,
  RARE_ORCHID_CHANCE,
  RARE_ORCHID_HUES,
} from './_data.ts';
import type { RisingTide } from './index.ts';
import { WHIP_WEAPONS } from '../../items/whips.ts';
import {
  button,
  itemLore,
  pictureWindow,
  previews,
  row,
  text,
  window,
  windowKind,
} from '../../_ui/index.ts';

const HOOKS_MAP_WINDOW = windowKind(0x7f7a, import.meta.url, "Hook's treasure map");

/** The pirate wall map (the game's own window): its picture alone. */
const wallMap = () => pictureWindow({ picture: 0x9ce9, width: 0, height: 0, at: [50, 50] });
/** A fellowship medallion's lore (the game's own window), in its own look. */
const medallionLore = (medallion: { graphic: number; hue: number }) =>
  itemLore({
    at: [100, 100],
    item: { graphic: medallion.graphic, hue: medallion.hue },
    title: { cliloc: 1159248 }, // Fellowship Medallion
    subtitle: { cliloc: 1159033 },
    body: { cliloc: 1159247, color: 0xc63 }, // This is an otherwise unassuming metal medallion ...
  });
/** Hook's treasure map, read: where it came from, and who may make sense of it. */
const hooksMap = () =>
  window<'okay'>(
    { title: "Hook's Treasure Map", width: 320, gap: 'm', kind: HOOKS_MAP_WINDOW },
    text('Purchased from the Black Market', { tone: 'muted' }),
    text(
      'The map likely leads to great treasure, however understanding it is beyond your comprehension.',
      { wrap: true },
    ),
    text('Deciphering it will require one with the reputation as a famed Artifact Hunter.', {
      wrap: true,
    }),
    row(
      { justify: 'end', width: 'grow' },
      button('okay', {
        look: 'okay',
        label: text({ cliloc: 1011036 }, { tone: 'label', width: 80 }), // OKAY
      }),
    ),
  );

previews(
  'rising tide things',
  {
    'the pirate wall map': wallMap,
    'a fellowship medallion': () => medallionLore({ graphic: 0xa429, hue: 0 }),
    "Hook's treasure map": hooksMap,
  },
  {
    description:
      "Rising Tide's things read: the pirate wall map, a fellowship medallion's lore, and Hook's treasure map.",
    file: import.meta.url,
  },
);

/**
 * Rising Tide's things (Endless Journey, Publishes 104 and 110;
 * game/features/rising-tide/index.ts runs the event and sells the rewards):
 *
 * - **Maritime trade cargo** (1158906, "Maritime Trade Cargo Destined for
 *   ~1_CITY~"): its quality and goods on its tooltip (1158903 to 1158905,
 *   1158969), coloured by its goods (a Mythical one 1177). The Black Market
 *   buys it for doubloons, and a City Trade minister's crate takes it for
 *   the city's treasury.
 * - **The rewards**: the title deeds (1155604, used from the pack); the wood
 *   carving of a ship (1158921, or 1158943 with 1158953 until named); the
 *   shoulder parrot, worn on the back, that flies off when used for three to
 *   five seconds and is tired for two minutes after (1158956, 1158957); the
 *   pirate wall map, a picture of its own (0x9CE9) used from two tiles; the
 *   mysterious statue, which a grandmaster carpenter reads (1158937; 1157693
 *   for anyone else); the Triton statue, which a grandmaster tamer redeems for
 *   a Triton (1158954, 1158959); the Whips of Plundering (Hit Explosion 15%,
 *   Hit Mana Leech 81%, Spell Channeling, Luck 100, Damage Increase 70%); the
 *   Fellowship medallions, human and gargish, worn at the neck, whose
 *   double-click tells what they are (1159247); the pirate chest, that opens
 *   and shuts with a use, showing its treasure while locked down or secured;
 *   the peculiar coconut, that grows into one of six palm trees once locked
 *   down (1112573 else); the orchids, of eight colours or by luck one of
 *   eight rare ones; Hook's treasure map, which none can read yet ("not yet
 *   active"); Hook's Shield (Spell Channeling, Defense Chance Increase 15%,
 *   Spell Damage Increase 10%, Faster Casting 1, 10% fire and poison
 *   resistance); and the carpenter's pirate shield, of its recipe.
 */
const tide = (by: Being | Thing): RisingTide | undefined =>
  by.engine.service<RisingTide>('rising-tide');

/** A thing named by the client's words, from Endless Journey. */
function named(
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { weight?: number } = {},
): ItemKind {
  const { weight, ...rest } = more;
  return item(key, {
    graphic,
    since: 'ej',
    onLook: () => ({ cliloc }),
    ...rest,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (weight !== undefined) thing.set('weight', weight);
      rest.onCreate?.(thing);
    },
  });
}

const near = (thing: Thing, by: Being, range: number): boolean => {
  if (thing.holder?.is(by)) return true;
  const root = thing.spot;
  return root !== undefined && thing.map === by.map && by.distanceTo(root) <= range;
};
const fixedInHouse = (thing: Thing): boolean =>
  !thing.holder &&
  (typeof thing.data['lockedDown'] === 'number' || thing.data['secure'] !== undefined);

/** A Whip of Plundering, on its whip: its properties, an artifact. */
const plundering = (key: string, graphic: number, cliloc: number, on: string): ItemKind =>
  item(key, {
    graphic,
    alsoGraphics: [graphic + 1],
    since: 'ej',
    weapon: WHIP_WEAPONS[on]!,
    onCreate(thing) {
      dressArtifact(thing, {
        key,
        cliloc,
        graphic,
        hues: [0],
        properties: {
          hitExplosion: 15,
          hitLeechMana: 81,
          spellChanneling: 1,
          luck: 100,
          damageIncrease: 70,
        },
      });
      thing.set('weight', 5);
      thing.set('madeOn', on);
    },
  });

export default [
  item('maritime trade cargo', {
    graphic: CARGO_GRAPHICS[0],
    alsoGraphics: [CARGO_GRAPHICS[1]],
    since: 'ej',
    onCreate: (cargo) => tide(cargo)?.makeCargo(cargo),
    onLook: (cargo) => tide(cargo)?.cargoName(cargo),
    tooltip: (cargo) => tide(cargo)?.cargoTooltip(cargo) ?? [],
  }),
  named('rising tide title deed', 0x14ef, 1155604, {
    onUse: (deed, by) => tide(by)?.useTitleDeed(deed, by),
    tooltip: (deed) =>
      typeof deed.data['title'] === 'number'
        ? [{ cliloc: 1114057, args: `#${deed.data['title']}` }]
        : [], // ~1_val~
  }),
  item('decorative wood carving', {
    graphic: 0x4c26,
    alsoGraphics: [0x4c27],
    hue: 2968,
    since: 'ej',
    onLook: (carving) =>
      typeof carving.data['shipName'] === 'string'
        ? { cliloc: 1158921, args: carving.data['shipName'] } // Wood Carving of ~1_name~
        : { cliloc: 1158943 }, // Wood Carving of [Ship's Name]
    tooltip: (carving) =>
      typeof carving.data['shipName'] === 'string' ? [] : [{ cliloc: 1158953 }], // Named with a random famous ship, or if yer lucky - named after you!
  }),
  item('shoulder parrot', {
    graphic: 0xa2ca,
    alsoGraphics: [0xa2cb, 0xa2cc],
    since: 'ej',
    onCreate: (parrot) => parrot.set('blessed', true),
    onLook: (parrot) =>
      typeof parrot.data['master'] === 'string'
        ? { cliloc: 1158958, args: parrot.data['master'] } // ~1_NAME~ Parrot
        : { cliloc: 1158928 }, // Shoulder Parrot
    onUse: (parrot, by) => tide(by)?.flyParrot(parrot, by),
  }),
  named('pirate wall map', 0xa2c8, 1158938, {
    alsoGraphics: [0xa2c9],
    onUse(map, by) {
      if (!near(map, by, 2)) return;
      void wallMap().show(by);
    },
  }),
  named('mysterious statue', 0xa2c6, 1158935, {
    alsoGraphics: [0xa2c7],
    weight: 5,
    onUse: (statue, by) => tide(by)?.readStatue(statue, by),
  }),
  named('triton statue', 0xa2d8, 1158929, {
    hue: 2713,
    onUse: (statue, by) => tide(by)?.redeemTriton(statue, by),
    tooltip: () => [{ cliloc: 1158954 }], // *Redeemable for a pet*<br>*Requires Grandmaster Taming to Claim Pet*
  }),
  plundering('spiked whip of plundering', 0xa292, 1158925, 'spiked whip'),
  plundering('bladed whip of plundering', 0xa28b, 1158924, 'bladed whip'),
  plundering('barbed whip of plundering', 0xa289, 1158923, 'barbed whip'),
  ...(
    [
      ['fellowship medallion', 0xa429],
      ['gargish fellowship medallion', 0xa42a],
    ] as const
  ).map(([key, graphic]) =>
    named(key, graphic, 1159248, {
      weight: 1,
      ...(key.startsWith('gargish') ? { race: 'gargoyle' as const } : { gargoyles: false }),
      onUse(medallion, by) {
        void medallionLore(medallion).show(by);
      },
    }),
  ),
  named('pirate chest', 0xa639, 1015097, {
    alsoGraphics: [0xa63a, 0xa63b, 0xa63c],
    weight: 2,
    onUse: (chest, by) => tide(by)?.usePirateChest(chest, by),
  }),
  named('peculiar coconut', 0xa73e, 1159572, {
    alsoGraphics: [...PALM_TREES],
    onLook: (coconut) => ({ cliloc: coconut.graphic === 0xa73e ? 1159572 : 1159580 }), // Peculiar Coconut / palm tree
    onUse(coconut, by) {
      if (coconut.graphic !== 0xa73e) return;
      if (!fixedInHouse(coconut)) return by.tellCliloc(1112573); // This must be locked down or secured in order to use it.
      by.engine.setGraphic(coconut, PALM_TREES[Math.floor(Math.random() * PALM_TREES.length)]!);
      coconut.set('weight', 5);
      coconut.set('cliloc', 1159580);
    },
  }),
  ...([0xa648, 0xa647, 0xa646] as const).map((graphic, i) =>
    named(`orchid ${i + 1}`, graphic, 1159575, {
      onCreate(orchid) {
        const hues = Math.random() < RARE_ORCHID_CHANCE ? RARE_ORCHID_HUES : ORCHID_HUES;
        orchid.setHue(hues[Math.floor(Math.random() * hues.length)]!);
      },
    }),
  ),
  named('hooks treasure map', 0x14ed, 1159641, {
    hue: 2721,
    onUse(map, by) {
      if (!near(map, by, 2)) return;
      void hooksMap().show(by);
    },
  }),
  item('hooks shield', {
    graphic: 0xa649,
    alsoGraphics: [0xa64a],
    since: 'ej',
    armour: 8,
    // It asks twenty strength of whoever takes it up.
    armourStrength: 20,
    resists: { physical: 0, fire: 0, cold: 0, poison: 0, energy: 0 },
    material: 'Wood',
    gargoyles: false,
    onCreate(shield) {
      dressArtifact(shield, {
        key: 'hooks shield',
        cliloc: 1159584,
        graphic: 0xa649,
        hues: [0],
        properties: { spellChanneling: 1, defendChance: 15, spellDamage: 10, castSpeed: 1 },
        resists: { fire: 10, poison: 10 },
        durability: 255,
      });
      shield.set('weight', 8);
    },
  }),
  // The carpenter's, of recipe 172 (game/crafting/crafting.ts).
  item('pirate shield', {
    graphic: 0xa649,
    alsoGraphics: [0xa64a],
    since: 'ej',
    armour: 8,
    armourStrength: 20,
    resists: { physical: 0, fire: 0, cold: 0, poison: 1, energy: 0 },
    material: 'Wood',
    gargoyles: false,
    onCreate(shield) {
      shield.set('cliloc', 1126593); // shield
      shield.set('weight', 8);
      const most = 50 + Math.floor(Math.random() * 16);
      shield.set('hits', most);
      shield.set('maxHits', most);
    },
  }),
];
