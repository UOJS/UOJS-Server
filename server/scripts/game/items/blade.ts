import { item, type Being, type Creature, type Picked, type Thing } from '@uojs/server/scripting';
import { hidesKind } from '../crafting/_materials.ts';
import { TAINTED_WOOL, type Cloth } from '../crafting/cloth.ts';
import type { Quests } from '../quests/_quests.ts';

/**
 * A blade for carving: a dagger, a butcher's knife, a skinning knife, a
 * cleaver, and any sword (a broadsword, a katana, a kryss, a lance and the
 * rest, in every era). Used on the body of a creature, it gets from it what such a
 * creature yields: meat, hides, feathers, left in the body to be taken.
 * A body is carved once. What each creature yields is said in its script
 * (`carves`); the fight leaves that with the body when the creature dies.
 * A bird's meat is a raw bird and a sheep's a raw leg of lamb, where its kind
 * says so (`meatKind`). From Age of Shadows on, the hides of some beasts are
 * spined, horned or barbed, as their kind says (`hideKind`), and a dragon's
 * kind gives its scales, of the colour its kind says: one colour, the colour
 * of the body it has (a dragon red or yellow), one drawn from a few (an
 * ancient wyrm), or so many of every colour ("You cut away some scales, but
 * they remain on the corpse."). From Stygian Abyss on some bodies give
 * dragon's blood ("Some blood is left on the corpse.") and a boura's or a
 * kepetch's its fur, of its colour; living, such a beast is shorn of its fur
 * once, into the pack of whoever shears it, and its body then has none. From Stygian Abyss on a
 * rotworm's meat is raw rotworm meat, which a cook stews; from Endless Journey a dinosaur's is raw
 * dino ribs and a sea serpent's body gives five raw serpent steaks, which a cook barbecues. Medusa's body gives
 * her dark scales and now and then her blood; from Time of Legends a wild
 * tiger's its pelts and the Dragon Turtle's and its hatchling's their scutes, and Medusa living her light scales. A sheep's body still in its
 * fleece gives three of tainted wool besides; a living
 * sheep is shorn (game/crafting/cloth.ts), and a barded swamp dragon's owner
 * cuts its barding off (game/creatures/dragon-barding.ts).
 */
const RAW_RIBS = 0x09f1,
  FUR = 0x1875,
  RAW_BIRD = 0x09b9,
  RAW_LAMB_LEG = 0x1609,
  HIDES = 0x1079,
  FEATHERS = 0x1bd1;
const REACH = 2;
/** The colours a dragon's scales come in: each is the item "<colour> scales" (catalogue/resources.ts). */
const SCALE_COLOURS = ['red', 'yellow', 'black', 'green', 'white', 'blue'] as const;
type ScaleColour = (typeof SCALE_COLOURS)[number];
type Scales = {
  amount: number;
  colour: ScaleColour | 'all' | readonly ScaleColour[];
  byBody?: Readonly<Record<number, ScaleColour>>;
};
/** The colours of scales one body gives: every colour, the colour of the body it showed, its kind's one colour, or one drawn from its kind's few. */
export function scaleColours(scales: Scales, body: number): readonly ScaleColour[] {
  if (scales.colour === 'all') return SCALE_COLOURS;
  const byBody = scales.byBody?.[body];
  if (byBody) return [byBody];
  if (typeof scales.colour === 'string') return [scales.colour];
  const drawn = scales.colour[Math.floor(Math.random() * scales.colour.length)];
  return drawn ? [drawn] : [];
}
/** What is kept on a living beast shorn of its fur, so that it is shorn once and its body has none. */
export const FUR_GATHERED = 'furGathered';

/** Shears a living boura or kepetch of its fur, from Stygian Abyss on: once, into the shearer's pack. True if it was such a beast. */
function shearFur(by: Being, beast: Being): boolean {
  const fur = beast.natural?.carves?.fur;
  if (!fur || !(fur.amount > 0) || !by.engine.era.atLeast('sa')) return false;
  const kepetch = beast.kind?.includes('kepetch') === true;
  if (by.distanceTo(beast) > REACH) {
    by.tellCliloc(500446); // That is too far away.
    return true;
  }
  if (beast.data[FUR_GATHERED] === true) {
    // The boura glares at you and will not let you shear its fur. / The Kepetch nimbly escapes your attempts to shear its mane.
    by.tellCliloc(kepetch ? 1112358 : 1112354, beast);
    return true;
  }
  const pack = by.pack;
  if (!pack?.fits(FUR, fur.amount)) {
    // You would not be able to place the gathered boura fur in your backpack! / ...kepetch fur...
    by.tellCliloc(kepetch ? 1112359 : 1112352);
    return true;
  }
  // A pile of its own, of the beast's colour.
  const made = pack.add('fur', fur.amount, { apart: true });
  if (!made) return true;
  if (fur.hue) made.setHue(fur.hue);
  beast.data[FUR_GATHERED] = true;
  by.tellCliloc(kepetch ? 1112360 : 1112353); // You place the gathered boura fur into your backpack. / ...kepetch fur...
  return true;
}

/**
 * The meat of the beasts whose meat is their own, by the creature's kind, and the expansion it is of: from
 * Endless Journey the dinosaurs' raw dino ribs (Publish 106: "harvested from dinosaurs with a bladed object").
 */
const DINO_RIBS = { kind: 'raw dino ribs', since: 'ej' } as const;
const MEATS: Readonly<Record<string, { kind: string; since: 'sa' | 'ej' }>> = {
  rotworm: { kind: 'raw rotworm meat', since: 'sa' },
  ...Object.fromEntries(
    [
      'raptor',
      'allosaurus',
      'anchisaur',
      'archaeosaurus',
      'dimetrosaur',
      'gallusaurus',
      'najasaurus',
      'reptalon',
      'saurosaurus',
      'triceratops',
    ].map((kind) => [kind, DINO_RIBS]),
  ),
};
/**
 * What a few bodies give besides, by the creature's kind, from the era each came with: Medusa's dark
 * scales (one to five) and, one time in five, her blood, from Stygian Abyss on; from Time of Legends
 * the Valley of Eodon's pelts and scutes ("You cut away some pelts, but they remain on the corpse."):
 * four of a wild tiger's colour, eighteen dragon turtle scutes from the Dragon Turtle, four from a
 * hatchling. A tiger's or a hatchling's only while it was no one's (its script marks its body
 * `unowned`).
 */
const pelts =
  (kind: string, amount: number, wildOnly = true) =>
  (body: Thing, by: Being): void => {
    if (wildOnly && body.data['unowned'] !== true) return;
    // You cut away some pelts, but they remain on the corpse. / ...some scoots...
    by.tellCliloc(kind === 'dragon turtle scute' ? 1156198 : 1156197);
    body.add(kind, amount);
  };
const EXTRAS: Readonly<
  Record<string, { since: 'sa' | 'tol' | 'ej'; carve: (body: Thing, by: Being) => void }>
> = {
  // From Endless Journey a sea serpent's five raw serpent steaks (Publish 106: "harvested from sea serpents with a bladed object").
  seaserpent: {
    since: 'ej',
    carve(body) {
      body.add('raw serpent steak', 5);
    },
  },
  medusa: {
    since: 'sa',
    carve(body) {
      body.add('medusa dark scales', 1 + Math.floor(Math.random() * 5))?.setHue(2223);
      if (Math.random() < 0.2) body.add('medusa blood', 1);
    },
  },
  wildtiger: { since: 'tol', carve: pelts('tiger pelt', 4) },
  wildwhitetiger: { since: 'tol', carve: pelts('white tiger pelt', 4) },
  wildblacktiger: { since: 'tol', carve: pelts('black tiger pelt', 4) },
  dragonturtle: { since: 'tol', carve: pelts('dragon turtle scute', 18, false) },
  dragonturtlehatchling: { since: 'tol', carve: pelts('dragon turtle scute', 4) },
};
/** The living creatures a blade harvests from, from Stygian Abyss on: Medusa's light scales (her script). */
const HARVESTED = new Set(['medusa']);

/** What a blade is used on: a corpse is carved, and the rest as each says. */
export function cutWith(by: Being, blade: Thing, picked: Picked | undefined): void {
  // A plague beast lord held for dissection is cut open; one of its organs is too delicate for a blade
  // (game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts).
  const plague = by.engine.service<{
    carve(by: Being, blade: Thing, target: { being?: Being; thing?: Thing }): boolean | undefined;
  }>('plague-beast-dissection');
  if (plague?.carve(by, blade, { being: picked?.being, thing: picked?.thing })) return;
  if (picked?.being && by.engine.service<Cloth>('cloth')?.shear(by, picked.being)) return;
  // A barded swamp dragon's owner cuts its barding off, from Age of Shadows on (game/creatures/dragon-barding.ts).
  if (
    picked?.being &&
    by.engine
      .service<{ strip(by: Being, dragon: Being): boolean }>('dragon-barding')
      ?.strip(by, picked.being)
  )
    return;
  // Medusa's living scales, from Stygian Abyss on (her script says how many and how often).
  const living = picked?.being;
  if (living && !living.dead && HARVESTED.has(living.kind) && by.engine.era.atLeast('sa')) {
    (living as Creature).order('carve', by);
    return;
  }
  // A living boura or kepetch is shorn of its fur, from Stygian Abyss on.
  if (living && !living.dead && !living.isPlayer && shearFur(by, living)) return;
  const body = picked?.thing;
  // Something of the map's own cut for a quest, within reach: the Witch's Apprentice's red mushrooms (BladedItemTarget, on a StaticTarget).
  const spot = picked?.spot;
  if (!body && !picked?.being && spot && by.distanceTo(spot) <= REACH) {
    by.engine
      .service<Quests>('quests')
      ?.gather(by, { what: 'cut', at: { map: by.map, x: spot.x, y: spot.y }, tool: blade });
    return;
  }
  if (!body) return;
  // A fish is carved into steaks (game/skills/sea-fishing.ts).
  if (
    body.graphic !== 0x2006 &&
    (body.holder?.is(by) || (body.spot && by.distanceTo(body.spot) <= REACH)) &&
    by.engine.service<{ carve(by: Being, thing: Thing): boolean }>('sea-fishing')?.carve(by, body)
  )
    return;
  // An ancient clay vase in the pack is cut open (game/features/treasures-of-doom/items.ts).
  if (
    body.graphic !== 0x2006 &&
    by.engine
      .service<{ carve(by: Being, thing: Thing): boolean }>('treasures-of-doom')
      ?.carve(by, body)
  )
    return;
  // A heap of unholy bones in Doom is hacked at, and now and then destroyed (game/features/doom/index.ts).
  if (
    body.graphic !== 0x2006 &&
    by.engine.service<{ carve(by: Being, thing: Thing): boolean }>('doom')?.carve(by, body)
  )
    return;
  // A cursed jack o' lantern Jack the Pumpkin King left is cut (game/features/sorcerers-dungeon/items.ts).
  if (
    by.engine
      .service<{ carve(by: Being, thing: Thing): boolean }>('sorcerers-dungeon')
      ?.carve(by, body)
  )
    return;
  if (body.graphic !== 0x2006) return by.tellCliloc(500494); // You can't use a bladed item on that.
  carveBody(by, body);
}

/**
 * Carves a body, with a blade or an axe: what its creature yields, left in it,
 * once. Too far off, or nothing to carve, it says so.
 */
export function carveBody(by: Being, body: Thing): void {
  const lies = body.spot;
  if (!lies || body.map !== by.map || by.distanceTo(lies) > REACH) return by.tellCliloc(500446); // That is too far away.
  // From High Seas, a Night Terror's body gives one at the Ritual its heart (quests/the-ritual.ts).
  if (by.engine.service<{ carve(by: Being, body: Thing): boolean }>('the-ritual')?.carve(by, body))
    return;
  const yields = body.data['carves'] as
    | {
        meat?: number;
        meatKind?: 'ribs' | 'bird' | 'lamb leg';
        hides?: number;
        feathers?: number;
        scales?: Scales;
        dragonBlood?: number;
        fur?: { amount: number; hue?: number };
        hideKind?: string;
        creature?: string;
      }
    | undefined;
  if (!yields) return by.tellCliloc(500485); // You see nothing useful to carve from the corpse.
  body.set('carves', undefined);
  // Spined, horned or barbed hides from the beasts that have them, from Age of Shadows on.
  const leather = by.engine.era.atLeast('aos') ? yields.hideKind : undefined;
  const meat = yields.creature ? MEATS[yields.creature.replaceAll(' ', '')] : undefined;
  // From Mondain's Legacy on a human skins a tenth more hides, rounded up.
  const hides =
    yields.hides && by.engine.era.atLeast('ml') && by.isPlayer && by.race === 'human'
      ? Math.ceil(yields.hides * 1.1)
      : yields.hides;
  // A bird's meat, a leg of lamb, or ribs.
  const plainMeat =
    yields.meatKind === 'bird'
      ? RAW_BIRD
      : yields.meatKind === 'lamb leg'
        ? RAW_LAMB_LEG
        : RAW_RIBS;
  // While a creature's corpse is shared out, what is carved is the carver's (corpses.ts).
  const carved = (made: Thing | undefined): void => {
    if (made)
      by.engine
        .service<{ carved(corpse: Thing, thing: Thing, carver: Being): void }>('corpses')
        ?.carved(body, made, by);
  };
  for (const [what, amount, told] of [
    // You pluck the bird. The feathers are now on the corpse.
    [FEATHERS, yields.feathers, 500479],
    // You carve some meat, which remains on the corpse.
    [meat && by.engine.era.atLeast(meat.since) ? meat.kind : plainMeat, yields.meat, 500467],
    // You skin it, and the hides are now in the corpse.
    [leather ? hidesKind(leather) : HIDES, hides, 500471],
  ] as const)
    if (amount && amount > 0) {
      carved(body.add(what, amount));
      by.tellCliloc(told);
    }
  // A dragon's scales, from Age of Shadows on: so many of each colour its body gives.
  const scales = by.engine.era.atLeast('aos') ? yields.scales : undefined;
  if (scales && scales.amount > 0) {
    for (const colour of scaleColours(scales, body.amount))
      carved(body.add(`${colour} scales`, scales.amount));
    by.tellCliloc(1079284); // You cut away some scales, but they remain on the corpse.
  }
  // From Stygian Abyss on: dragon's blood, and the fur of a beast that was not shorn while it lived.
  if (by.engine.era.atLeast('sa')) {
    if (yields.dragonBlood && yields.dragonBlood > 0) {
      carved(body.add('dragon blood', yields.dragonBlood));
      by.tellCliloc(1094946); // Some blood is left on the corpse.
    }
    if (yields.fur && yields.fur.amount > 0) {
      const fur = body.add('fur', yields.fur.amount, { apart: true });
      if (fur && yields.fur.hue) fur.setHue(yields.fur.hue);
      carved(fur);
      by.tellCliloc(1112765); // You shear it, and the fur is now on the corpse.
    }
  }
  const extra = yields.creature ? EXTRAS[yields.creature.replaceAll(' ', '')] : undefined;
  if (extra && by.engine.era.atLeast(extra.since)) extra.carve(body, by);
  // A sheep's body is the body it showed: one in its fleece (0xCF) is shorn as it is carved.
  if (body.amount === 0xcf) {
    body.add(TAINTED_WOOL, 3);
    by.tellCliloc(500483); // You shear it, and the wool is now on the corpse.
  }
  by.sound(0x57);
}

/** The swords, each in both its looks: any of them, used, is a blade for carving, as a dagger is. */
const SWORDS = [
  [0x0f5e, 0x0f5f], // broadsword
  [0x0f61, 0x0f60], // longsword
  [0x1441, 0x1440], // cutlass
  [0x13ff, 0x13fe], // katana
  [0x1401, 0x1400], // kryss
  [0x13b6, 0x13b5], // scimitar
  [0x13b8, 0x13b7], // thin longsword
  [0x13b9, 0x13ba], // viking sword
  [0x26bb, 0x26c5], // bone harvester
  [0x26c1, 0x26cb], // crescent blade
  [0x26c0, 0x26ca], // lance
  [0x26ce, 0x26cf], // paladin sword
  [0x27a8, 0x27f3], // bokuto
  [0x27a9, 0x27f4], // daisho
  [0x27a2, 0x27ed], // no-dachi
  [0x27a4, 0x27ef], // wakizashi
  [0x2d35, 0x2d29], // elven machete
  [0x2d33, 0x2d27], // radiant scimitar
  [0x2d32, 0x2d26], // rune blade
  [0x08fe, 0x4072], // blood blade
  [0x090b, 0x4074], // dread sword
  [0x090c, 0x4073], // glass sword
  [0x0907, 0x4076], // shortblade
  [0x0900, 0x4071], // stone war sword
  [0x0908, 0x4075], // gargish talwar
  [0x48c6, 0x48c7], // gargish bone harvester
  [0x48d0, 0x48d1], // gargish daisho
  [0x48ba, 0x48bb], // gargish katana
  [0x48bc, 0x48bd], // gargish kryss
  [0x48ca, 0x48cb], // gargish lance
] as const;

export default item('blade', {
  graphic: 0x0f52,
  alsoGraphics: [0x0f51, 0x13f6, 0x13f7, 0x0ec4, 0x0ec5, 0x0ec3, 0x0ec2, ...SWORDS.flat()],
  everyOne: true,
  onUse(blade, by) {
    by.tellCliloc(1010018); // What do you want to use this item on?
    by.pickThen((picked) => cutWith(by, blade, picked), undefined, { ground: true });
  },
});
