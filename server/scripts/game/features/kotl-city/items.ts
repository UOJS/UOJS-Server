import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import {
  BANNERS,
  DOCK,
  DOOR_GRAPHIC,
  ENERGY_TILE,
  JOURNALS,
  KOTL_HUE,
  bannerCliloc,
} from './_data.ts';
import type { KotlCity } from './index.ts';

/**
 * The Treasures of Kotl City's things, from Time of Legends (Publish 94; what
 * they do is game/features/kotl-city/index.ts):
 *
 * - What stands in the city: the door to the Time Room (a metal door of
 *   2591), the circuit's switches (1124182), the Wheels of Time (1157032),
 *   the energy tiles, the power core docks of the docking stations, the regal
 *   chests (hidden, locked and trapped) and the automaton statues (1124395).
 * - (The stasis chamber power core that powers a docking station, and is part
 *   of a Kotl automaton head, is the Myrmidex Threat's: features/myrmidex-threat/items.ts.)
 * - Dr. Spector's journals and the histories of the Great Work, read from the
 *   pack.
 * - Hal's rewards: the deed for a reward title (1155604), the tribal banners
 *   (each turned from the pack between facing west and north), Katalkotl's
 *   Ring (its third skill bonus chosen with a double-click: "Double Click to
 *   Set Skill Bonus" until it is) and the Talons of Escaping. The skeletal
 *   hangman's and the Kotl sacrificial altar's deeds are the add-ons'
 *   (game/housing/addons-items.ts); the hangman's lower piece names whoever placed it (1156983).
 */

const kotl = (thing: Thing): KotlCity | undefined => thing.engine.service<KotlCity>('kotl-city');
const TOL = 'tol' as const;

/** A thing named by the client's words. */
function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: TOL,
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

const fixtures = [
  item('kotl door', {
    graphic: DOOR_GRAPHIC,
    alsoGraphics: [DOOR_GRAPHIC + 1],
    since: TOL,
    onUse: (door, by) => kotl(door)?.useDoor(door, by),
  }),
  named('kotl switch', 0x9cde, 1124182, {
    alsoGraphics: [0x9d0b],
    onUse: (thing, by) => kotl(thing)?.useSwitch(thing, by),
  }),
  named('wheels of time', 0x9cef, 1157032, {
    hue: 2655,
    onUse: (wheels, by) => kotl(wheels)?.useWheels(wheels, by),
  }),
  item('kotl energy tile', {
    graphic: ENERGY_TILE,
    hue: KOTL_HUE,
    since: TOL,
    onCreate: (tile) => tile.setHue(KOTL_HUE),
    onStep: (tile, who) => kotl(tile)?.stepTile(tile, who),
  }),
  item('power core dock', {
    graphic: DOCK,
    since: TOL,
    onReceive: (dock, given, by) => kotl(dock)?.dock(dock, given, by) ?? false,
  }),
  item('kotl regal chest', {
    graphic: 0x4d0c,
    alsoGraphics: [0x4d0d],
    since: TOL,
    onCreate(chest) {
      chest.set('lockable', true);
    },
  }),
  named('automaton statue', 0x9db3, 1124395, {
    alsoGraphics: [0x9db4],
    onCreate(statue) {
      if (Math.random() < 0.5) statue.engine.setGraphic(statue, 0x9db4);
    },
  }),
];

const things = [
  ...JOURNALS.map((journal) =>
    item(journal.kind, {
      graphic: 0x0fbe,
      since: TOL,
      onLook: () => ({ cliloc: journal.title }),
      tooltip: () => [{ cliloc: journal.title }],
      onUse: (book, by) => kotl(book)?.readJournal(book, by),
    }),
  ),
  named('kotl reward title deed', 0x14ef, 1155604, {
    onUse: (deed, by) => kotl(deed)?.useTitleDeed(deed, by),
    tooltip: (deed) =>
      deed.data['title'] !== undefined
        ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] // ~1_NOTHING~
        : [],
  }),
  item('tribal banner', {
    graphic: BANNERS[0]!.west,
    alsoGraphics: BANNERS.flatMap((one) => [one.west, one.west - 1]),
    since: TOL,
    onLook: (banner) => ({ cliloc: bannerCliloc(banner.graphic) }),
    onUse: (banner, by) => kotl(banner)?.turnBanner(banner, by),
  }),
  item('katalkotls ring', {
    graphic: 0x1f09,
    since: TOL,
    onCreate: (ring) =>
      dressArtifact(ring, {
        key: 'katalkotls ring',
        cliloc: 1156989, // Katalkotl's Ring
        graphic: 0x1f09,
        hues: [2591],
        properties: { regenHits: 5, regenMana: 3, spellDamage: 20 },
        skillBonuses: { 'Resisting Spells': 10, Meditation: 10 },
      }),
    onUse: (ring: Thing, by: Being) => kotl(ring)?.useRing(ring, by),
    tooltip: (ring: Thing) => (ring.data['ringSkill'] === undefined ? [{ cliloc: 1155609 }] : []), // Double Click to Set Skill Bonus
  }),
  item('talons of escaping', {
    graphic: 0x41d8,
    since: TOL,
    onCreate: (talons) =>
      dressArtifact(talons, {
        key: 'talons of escaping',
        cliloc: 1155682, // Talons of Escaping
        graphic: 0x41d8,
        hues: [0],
        properties: { dexBonus: 4, regenStam: 1 },
      }),
  }),
  // The skeletal hangman's lower piece, facing south and east: it names whoever placed it.
  ...(
    [
      ['skeletal hangman', 0x9d38],
      ['skeletal hangman east', 0x9d3a],
    ] as const
  ).map(([key, graphic]) =>
    item(key, {
      graphic,
      since: TOL,
      onLook(piece) {
        const name = kotl(piece)?.hangmanName(piece);
        return name ? { cliloc: 1156983, args: name } : { cliloc: 1156982 }; // ~1_NAME~ / Skeletal Hangman
      },
    }),
  ),
];

export default [...fixtures, ...things];
