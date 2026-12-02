import { item, type ItemKind, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import {
  FORM_TALISMANS,
  GEAR_WORDS,
  HERITAGE_ADDONS,
  HERITAGE_ARTIFACTS,
  TRACK,
  type HeritageArtifact,
} from './_data.ts';
import { dressQuiver } from '../../items/_quivers.ts';
import { useBandage } from '../../skills/bandaging.ts';
import type { HeritageItems } from './index.ts';
import type { Quivers } from '../../items/quivers.ts';
import { SPELLBOOK } from '../../magic/spellbook.ts';

/**
 * The heritage items, from Mondain's Legacy on (game/features/heritage-items/_data.ts
 * lists them and dates them, game/features/heritage-items/index.ts says what they do):
 *
 * - The Heritage Token, blessed: used from the pack, the window of the
 *   collection to choose one of.
 * - The arms and armour, blessed and as lasting as artifacts are: the Royal
 *   Leggings of Embers (plate legs of embers' red, Mage Armor, Self Repair
 *   10, Lower Requirements 100; 15 physical, 25 fire, 15 poison and energy),
 *   Shamino's Best Crossbow (a repeating crossbow: Hit Chance 15, Damage 40,
 *   Self Repair 10, Lower Requirements 100), the Holy Sword (a longsword of
 *   silver slaying: Damage 40, Use Best Weapon Skill, Self Repair 10, Lower
 *   Requirements 100), the Ancient Samurai Helm (Defense Chance 15, Mage
 *   Armor, Self Repair 10, Lower Requirements 100; 15, 10, 10, 15, 10),
 *   Dupre's Shield (5 more hit points, Hit Point Regeneration 1, Parrying
 *   5), the Ossian Grimoire (a necromancer's book: Necromancy 10, Mana
 *   Regeneration 1, Faster Casting 1, Increased Karma Loss 5) and the Quiver
 *   of Infinity (Defense Chance 5; it lightens its arrows by 30 in a hundred
 *   and spares one shot in five, game/items/quivers-items.ts).
 * - The four Talismans of the Fey, blessed, worn as a talisman: each lets a
 *   ninja take the form of its creature (game/combat/moves.ts), "Talisman of the Fey:
 *   <its creature>".
 * - The Rose of Trinsic, blessed: a petal grows on it every four hours, ten
 *   at most, picked from two paces; a petal eaten from the pack gives five
 *   strength for five minutes ("You have eaten one of these recently...",
 *   1062927, while it lasts).
 * - The Tapestry of Sosaria: used from two paces, its picture.
 * - Dawn's Music Box, with four common songs, and its gears, one more song
 *   each, which the golems, betrayers and juggernauts may leave.
 * - The enhanced bandage, the Fountain of Life's: a bandage that heals as if
 *   its healer had ten points more Healing (game/skills/bandaging.ts), and takes no dye.
 * - The fireworks wand of the 10th anniversary's gift: a hundred charges,
 *   each a firework launched.
 * - The deeds of the house decorations, blessed, and their pieces.
 */

const heritage = (thing: Thing): HeritageItems | undefined =>
  thing.engine.service<HeritageItems>('heritage-items');

/** Blessed, and named by the client's words. */
function blessed(thing: Thing, cliloc: number, weight?: number): void {
  thing.set('cliloc', cliloc);
  thing.set('blessed', true);
  if (weight !== undefined) thing.set('weight', weight);
}

function artifactKind(one: HeritageArtifact): ItemKind {
  const script: ItemScript = {
    graphic: one.graphic,
    since: 'ml',
    onCreate(thing) {
      dressArtifact(thing, {
        key: one.key,
        cliloc: one.cliloc,
        graphic: one.graphic,
        hues: [one.hue],
        ...(one.properties ? { properties: one.properties } : {}),
        ...(one.skillBonuses ? { skillBonuses: one.skillBonuses } : {}),
        ...(one.baseResists ? { baseResists: one.baseResists } : {}),
        ...(one.slayer ? { slayer: one.slayer } : {}),
        durability: 255,
      });
      thing.set('blessed', true);
      if (one.weight !== undefined) thing.set('weight', one.weight);
      if (one.key === 'quiver of infinity') dressQuiver(thing, one.key);
    },
  };
  // Looks no plain thing has: the helm's and the shield's own armour.
  if (one.key === 'samurai helm') {
    script.alsoGraphics = [0x236d];
    script.armour = 0;
    script.material = 'Plate';
    script.resists = { physical: 15, fire: 10, cold: 10, poison: 15, energy: 10 };
  }
  if (one.key === 'dupres shield') {
    script.armour = 15;
    script.material = 'Plate';
    script.resists = { physical: 1, fire: 0, cold: 0, poison: 0, energy: 1 };
  }
  if (one.key === 'ossian grimoire') Object.assign(script, SPELLBOOK);
  if (one.key === 'quiver of infinity')
    script.tooltip = (thing) => thing.engine.service<Quivers>('quivers')?.tooltip(thing) ?? [];
  return item(one.key, script);
}

const token = item('heritage token', {
  graphic: 0x367a,
  since: 'ml',
  onCreate: (thing) => blessed(thing, 1076596, 5), // A Heritage Token
  tooltip: () => [{ cliloc: 1070998, args: '#1076595' }], // Use this to redeem<br>Your Heritage Items
  onUse: (thing, by) => heritage(thing)?.useToken(thing, by),
});

const talismans = FORM_TALISMANS.map(([kind, , words]) =>
  item(kind, {
    graphic: 0x2f59,
    since: 'ml',
    onCreate(thing) {
      thing.set('blessed', true);
      thing.set('weight', 1);
      thing.set('nameLine', { cliloc: 1075200, args: `#${words}` }); // Talisman of the Fey:<br>~1_name~
    },
  }),
);

const rose = item('rose of trinsic', {
  graphic: 0x234d,
  alsoGraphics: [0x234c],
  since: 'ml',
  onCreate(thing) {
    blessed(thing, 1062913, 1); // Rose of Trinsic
    thing.set('petals', 0);
    heritage(thing)?.track(thing);
  },
  tooltip: (thing) => [{ cliloc: 1062925, args: String(Number(thing.data['petals'] ?? 0)) }], // Petals:  ~1_COUNT~
  onUse: (thing, by) => heritage(thing)?.pickPetals(thing, by),
});

const petal = item('rose of trinsic petal', {
  graphic: 0x1021,
  hue: 0xe,
  since: 'ml',
  onCreate(thing) {
    thing.set('cliloc', 1062926); // Petal of the Rose of Trinsic
    thing.set('weight', 1);
  },
  onUse: (thing, by) => heritage(thing)?.eatPetal(thing, by),
});

const tapestry = item('tapestry of sosaria', {
  graphic: 0x234e,
  alsoGraphics: [0x234f],
  since: 'ml',
  onCreate(thing) {
    thing.set('cliloc', 1062917); // The Tapestry of Sosaria
    thing.set('weight', 1);
  },
  onUse: (thing, by) => heritage(thing)?.viewTapestry(thing, by),
});

const musicBox = item('dawns music box', {
  graphic: 0x2af9,
  alsoGraphics: [0x2afd],
  since: 'ml',
  onCreate(thing) {
    thing.set('cliloc', 1075198); // Dawn's Music Box
    thing.set('weight', 1);
    heritage(thing)?.fillMusicBox(thing);
  },
  tooltip: (thing) => heritage(thing)?.musicBoxTooltip(thing) ?? [],
  onUse: (thing, by) => heritage(thing)?.useMusicBox(thing, by),
});

const gear = item('dawns music gear', {
  graphic: 0x1053,
  alsoGraphics: [0x1054],
  since: 'ml',
  onCreate(thing) {
    thing.set('weight', 1);
    // Made by staff with no song of its own: a common one.
    if (thing.data['track'] === undefined) heritage(thing)?.setGearTrack(thing);
  },
  onLook(thing) {
    const track = TRACK.get(Number(thing.data['track']));
    return track ? { cliloc: GEAR_WORDS[track[2]] } : undefined;
  },
  tooltip: (thing) => {
    const track = TRACK.get(Number(thing.data['track']));
    return track ? [{ cliloc: track[1] }] : [];
  },
  onUse: (thing, by) => heritage(thing)?.useGear(thing, by),
});

const enhancedBandage = item('enhanced bandage', {
  graphic: 0x0e21,
  hue: 0x8a5,
  since: 'ml',
  // High Seas' client names it (1152441); before, it is a bandage that says it is enhanced.
  onCreate: (thing) => {
    if (thing.engine.era.atLeast('hs')) thing.set('cliloc', 1152441); // enhanced bandage
  },
  tooltip: () => [{ cliloc: 1075216 }], // these bandages have been enhanced
  onUse: (thing, by) => useBandage(thing, by),
});

const fireworksWand = item('fireworks wand', {
  graphic: 0x0df2,
  since: 'ml',
  onCreate(thing) {
    blessed(thing, 1041424, 1); // a fireworks wand
    thing.set('charges', 100);
  },
  tooltip: (thing) => [{ cliloc: 1060741, args: String(Number(thing.data['charges'] ?? 0)) }], // charges: ~1_val~
  onUse: (thing, by) => heritage(thing)?.launch(thing, by),
});

const deeds = HERITAGE_ADDONS.map((type) =>
  item(type.deed, {
    graphic: 0x14f0,
    since: 'ml',
    onCreate(thing) {
      blessed(thing, type.cliloc);
      if (type.way === 'fountain of life' && thing.data['charges'] === undefined)
        thing.set('charges', 10);
    },
    tooltip: (thing) =>
      type.way === 'fountain of life'
        ? [{ cliloc: 1075217, args: String(Number(thing.data['charges'] ?? 0)) }] // ~1_val~ charges remaining
        : [],
    onUse: (thing, by) => heritage(thing)?.useDeed(thing, by),
  }),
);

/** A piece of a placed decoration, and the first piece of one that holds things: what each does is its decoration's. */
const pieceHooks: Partial<ItemScript> = {
  since: 'ml',
  onUse: (thing, by) => heritage(thing)?.usePiece(thing, by),
  onStep: (thing, who) => heritage(thing)?.stepped(thing, who),
  onReceive: (thing, given, by) => heritage(thing)?.receive(thing, given, by),
  tooltip: (thing) => heritage(thing)?.pieceTooltip(thing) ?? [],
};
const piece = item('heritage piece', { graphic: 0x14f0, ...pieceHooks });
const holder = item('heritage holder', {
  graphic: 0x2a9b,
  alsoGraphics: [0x2a9c, 0x2068, 0x207a, 0x0a3c, 0x0a44, 0x2ac0, 0x2ac3],
  ...pieceHooks,
});

export default [
  token,
  ...HERITAGE_ARTIFACTS.map(artifactKind),
  ...talismans,
  rose,
  petal,
  tapestry,
  musicBox,
  gear,
  enhancedBandage,
  fireworksWand,
  ...deeds,
  piece,
  holder,
];
