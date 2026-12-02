import { item, type Being, type Thing } from '@uojs/server/scripting';
import {
  BLACKTHORN_CREST,
  CREST_SETS,
  crestKind,
  type CrestPiece,
  type CrestSet,
} from './_data.ts';

/**
 * Castle Blackthorn's dungeon's things, from High Seas on (Publishes 84
 * and 85; game/features/blackthorn/index.ts):
 *
 * - The artifacts bearing the crest of Blackthorn the Agents of the Crown
 *   give for Minax's: "identical (in nearly all cases) to other artifacts
 *   currently available", in other looks. Fifteen likenesses (the Rune
 *   Beetle Carapace, the Quiver of Infinity, the Shroud of the Condemned,
 *   the Mystic's Garb, Night Eyes, the Mace and Shield glasses, Folded
 *   Steel, the Cloaks of Silence, Power, Life and Death, the Conjurer's
 *   Garb, the Royal Britannian garb, the Tangle and the Crimson Cincture),
 *   each on the garments, hats, belts or chests of its kind: a robe, a
 *   hooded robe, the gargish robes, dresses, kimonos and the epaulettes; the
 *   hats and helms; the belts and aprons. Each is named "~1_ITEM~ bearing
 *   the crest of Blackthorn" (1154548), an artifact, with its likeness's
 *   colour and properties. The strength some ask is not kept (a garment
 *   here has no strength of its own to ask).
 * - The deed for a decorative shard shield (1153729), blessed: one of
 *   twenty-seven shields chosen in its window, hung on a wall of one's
 *   house; chopped with an axe it is a deed again (game/housing/addons-items.ts).
 * - Two paintings of Blackthorn (1023744).
 */

const OWN_CREST = 'crest';

function dressCrest(thing: Thing, set: CrestSet, piece: CrestPiece): void {
  thing.setHue(set.hue);
  if (Object.keys(set.properties).length > 0) thing.set('properties', { ...set.properties });
  if (set.skillBonuses) thing.set('skillBonuses', { ...set.skillBonuses });
  if (set.baseResists) {
    // Its likeness's resistances in place of what its look resists.
    const own = thing.arms?.resists ?? thing.engine.resistsOf(thing.graphic);
    const resists: Record<string, number> = {};
    for (const [kind, value] of Object.entries(set.baseResists)) {
      const left = value - (own?.[kind as keyof typeof own] ?? 0);
      if (left !== 0) resists[kind] = left;
    }
    if (Object.keys(resists).length > 0) thing.set('resists', resists);
  }
  if (set.durability) {
    thing.set('hits', set.durability);
    thing.set('maxHits', set.durability);
  }
  thing.set('artifact', true);
  thing.set(OWN_CREST, 'blackthorn');
  thing.set('crestOf', set.key);
  thing.set('nameLine', {
    cliloc: BLACKTHORN_CREST,
    args: `#${piece.label ?? thing.label}`,
  });
}

const crests = CREST_SETS.flatMap((set) =>
  set.pieces.map((piece) =>
    item(crestKind(set, piece), {
      graphic: piece.graphic,
      hue: set.hue,
      since: 'hs',
      onCreate(thing) {
        dressCrest(thing, set, piece);
      },
    }),
  ),
);

interface Blackthorn {
  useShieldDeed(deed: Thing, by: Being): void;
}
const service = (by: Being): Blackthorn | undefined =>
  by.engine.service<Blackthorn>('blackthorn-dungeon');

export default [
  ...crests,
  item('decorative shard shield deed', {
    graphic: 0x14f0,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1153729); // Deed for a Decorative Shard Shield
      thing.set('blessed', true);
    },
    onUse(thing, by) {
      service(by)?.useShieldDeed(thing, by);
    },
  }),
  item('blackthorn painting', {
    graphic: 0x4c62,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1023744);
      thing.set('artifact', true);
    },
  }),
  item('second blackthorn painting', {
    graphic: 0x4c64,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1023744);
      thing.set('artifact', true);
    },
  }),
];
