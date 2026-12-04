import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { DOOM_REWARD_ARTIFACTS, MANUSCRIPTS, WING_ARMOR_OF_LIGHT } from './_data.ts';
import type { TreasuresOfDoom } from './index.ts';

/**
 * The Treasures of Doom's things, from High Seas on (Publish 87; what they do
 * is game/features/treasures-of-doom/index.ts):
 *
 * - The ancient clay vase (1155625), blessed, which lies in Doom to be
 *   stolen, and is cut open with a blade; the ancient parchment (1155627)
 *   in it, blessed, a pile; the antique documents kit (1155630), blessed;
 *   the prophetic manuscript (1155631) a scribe makes of them, read from the
 *   pack, "By: Owain the Blind Prophet".
 * - Carey's rewards: the Lantern of Light (lit and put out from within two
 *   paces, never burning out), the Tincture of Silver (1155619, blessed: an
 *   hour's silver slaying for a weapon, spellbook or instrument), the deed
 *   for a reward title (1155604), and the Crook of Humility, the Scepter of
 *   Pride, the Cloak of Light, the Boots of Escaping and the Sterling Silver
 *   Ring (its second skill bonus chosen with a double-click: "Double Click
 *   to Set Skill Bonus" until it is). The Cloak of Light is altered by a
 *   grandmaster tailor at a soul forge into the Wing Armor of Light
 *   (1155683), its gargoyle form.
 * - What stands while the event runs: the plaque in the dungeon (1155662),
 *   the worn wooden sign by the sarcophagus, and the monastery's moongate.
 */

const doom = (thing: Thing): TreasuresOfDoom | undefined =>
  thing.engine.service<TreasuresOfDoom>('treasures-of-doom');

/** A thing named by the client's words, blessed unless said. */
function named(
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { blessed?: boolean } = {},
) {
  const { blessed, ...script } = more;
  return item(key, {
    graphic,
    since: 'hs',
    ...script,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (blessed !== false) thing.set('blessed', true);
      if (script.hue !== undefined) thing.setHue(script.hue);
      script.onCreate?.(thing);
    },
    onLook: () => ({ cliloc }),
  });
}

const near = (thing: Thing, by: Being, range: number): boolean => {
  const lies = thing.holder ?? thing.spot;
  return (
    lies !== undefined && (!thing.holder || thing.holder.is(by)) && by.distanceTo(lies) <= range
  );
};

const LANTERN_UNLIT = 0xa25,
  LANTERN_LIT = 0xa22;

const things = [
  named('ancient clay vase', 0x42b3, 1155625, { hue: 2676 }),
  named('ancient parchment', 0x2269, 1155627, {
    onUse(parchment, by) {
      if (by.pack && parchment.isWithin(by.pack)) by.tellCliloc(1155628, by); // *The parchment appears heavily worn and in need of restoration by a skilled Scribe...*
    },
  }),
  named('antique documents kit', 0x1ebb, 1155630),
  named('prophetic manuscript', 0x42bf, 1155631, {
    blessed: false,
    onCreate(manuscript) {
      if (manuscript.data['index'] === undefined)
        manuscript.set('index', Math.floor(Math.random() * MANUSCRIPTS.count));
    },
    onUse: (manuscript, by) => doom(manuscript)?.readManuscript(manuscript, by),
    tooltip: (manuscript) => [
      { cliloc: MANUSCRIPTS.title + Number(manuscript.data['index'] ?? 0) },
      { cliloc: 1154760, args: `#${MANUSCRIPTS.author}` }, // By: ~1_NAME~
    ],
  }),
  item('lantern of light', {
    graphic: LANTERN_UNLIT,
    alsoGraphics: [LANTERN_LIT],
    since: 'hs',
    onCreate(lantern) {
      lantern.set('cliloc', 1155598);
    },
    onUse(lantern, by) {
      if (!near(lantern, by, 2)) return;
      const lit = lantern.graphic === LANTERN_LIT;
      lantern.engine.setGraphic(lantern, lit ? LANTERN_UNLIT : LANTERN_LIT);
      const where = lantern.holder ?? { map: lantern.map ?? by.map, ...lantern.spot! };
      lantern.engine.soundAt(
        { map: where.map, x: where.x, y: where.y, z: where.z ?? 0 },
        lit ? 0x3be : 0x47,
      );
    },
  }),
  named('tincture of silver', 0x183b, 1155619, {
    hue: 1900,
    onUse: (tincture, by) => doom(tincture)?.useTincture(tincture, by),
    tooltip: () => [
      { cliloc: 1155620 }, // When Applied:
      { cliloc: 1155621, args: '#1155622' }, // 200% Damage Increase towards Monsters of ~1_NAME~ : Undead Vulnerability
    ],
  }),
  named('doom reward title deed', 0x14ef, 1155604, {
    blessed: false,
    onUse: (deed, by) => doom(deed)?.useDeed(deed, by),
    tooltip: (deed) =>
      deed.data['title'] !== undefined
        ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] // ~1_NOTHING~
        : [],
  }),
  // What stands while the event runs.
  named('doom plaque', 0x4b20, 1155662, {
    blessed: false,
    hue: 2500,
    onUse: (plaque, by) => doom(plaque)?.usePlaque(plaque, by),
  }),
  item('doom sign', {
    graphic: 0xbd0,
    since: 'hs',
    onUse: (sign, by) => doom(sign)?.useSign(sign, by),
  }),
  item('doom monastery moongate', {
    graphic: 0x4bcb,
    hue: 2676,
    since: 'hs',
    onCreate(gate) {
      gate.setHue(2676);
    },
    onUse: (gate, by) => by.engine.enterGate(by, gate),
    onStep: (gate, by) => by.engine.enterGate(by, gate),
  }),
];

/** The rewards that are arms, clothes and a ring, each an artifact. */
const artifacts = DOOM_REWARD_ARTIFACTS.map((artifact) =>
  item(artifact.key, {
    graphic: artifact.graphic,
    since: 'hs',
    onCreate(thing) {
      dressArtifact(thing, artifact);
      if (artifact.talismanSlayer) thing.set('talismanSlayer', artifact.talismanSlayer);
      // The cloak is altered by a tailor at a soul forge into its gargoyle form (game/crafting/crafting.ts).
      if (artifact.key === 'cloak of light') {
        thing.set('alterTo', WING_ARMOR_OF_LIGHT.key);
        thing.set('alterTrade', 'Tailoring');
      }
    },
    ...(artifact.key === 'sterling silver ring'
      ? {
          onUse: (ring: Thing, by: Being) => doom(ring)?.useRing(ring, by),
          tooltip: (ring: Thing) =>
            ring.data['ringSkill'] === undefined ? [{ cliloc: 1155609 }] : [], // Double Click to Set Skill Bonus
        }
      : {}),
  }),
);

/** The Cloak of Light altered into a gargoyle's: worn on the cloak's layer, by gargoyles only. */
const wingArmor = item(WING_ARMOR_OF_LIGHT.key, {
  graphic: WING_ARMOR_OF_LIGHT.graphic,
  alsoGraphics: [0x45a5],
  race: 'gargoyle',
  since: 'hs',
  onCreate: (thing) => dressArtifact(thing, WING_ARMOR_OF_LIGHT),
});

export default [...things, ...artifacts, wingArmor];
