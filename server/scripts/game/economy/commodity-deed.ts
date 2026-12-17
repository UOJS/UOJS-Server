import { client, item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * A commodity deed: bought from a banker, and used in one's bank box. Used empty, it asks for a
 * pile in the bank box to fill it with (1047029), and holds the whole pile
 * from then on, saying how much of what (1115599); used filled, it is
 * redeemed, and the pile is back in the bank box (1047031) and the deed gone.
 * Outside the bank box it does neither (1047026, 1047024; from Mondain's
 * Legacy 1080526). It is blessed. From Mondain's Legacy a veteran's
 * commodity deed box (game/features/veteran-rewards/items-reward-items.ts), secured in a house, does as
 * the bank box for a deed in it and the piles beside it (1080525 while it is
 * not secured).
 *
 * What fills one is a commodity of these eras: the
 * raw stuff of crafting (ingots, logs and boards, hides and leather, cloth
 * and its fibres, reagents, feathers and shafts, arrows and bolts, granite,
 * bandages, bones; and arcane gems). Blank scrolls, empty bottles, potions
 * and spell scrolls are too from Mondain's Legacy on, and so are the
 * resources of Mondain's Legacy and after, each from when it is in the
 * world: the peerless ingredients and gems, dragons' scales, zoogi fungus,
 * elven fletchings and clockwork assemblies; Stygian Abyss's imbuing
 * ingredients and essences, and its sand and crushed glass; High Seas'
 * workable glass, wire and saltpeter; Time of Legends' pelts, scutes and
 * dark father's blood, and Exodus's gold dust; Endless Journey's ethereal
 * sand, live rock and ocean sapphires. A galleon's hold (High Seas) is left
 * out.
 *
 * The pile itself is not kept; what it was is kept on the deed (its graphic, colour, amount, scripted kind and its own data), and
 * it is made afresh on redeeming.
 */
export const DEED_GRAPHIC = 0x14f0;
const EMPTY_HUE = 0x47;
const FILLED_HUE = 0x592;

/** The commodities of these eras, by graphic. */
export const COMMODITIES: ReadonlySet<number> = new Set([
  0x1bf2, // ingots, of every metal
  0x1bdd,
  0x1be0,
  0x1bd7,
  0x1bd8, // logs, boards
  0x1078,
  0x1079,
  0x1081,
  0x1082, // hides, leather
  0x0f95,
  0x0f96,
  0x0f97,
  0x0f98,
  0x0f99,
  0x0f9a,
  0x0f9b,
  0x0f9c,
  0x1766,
  0x1767,
  0x175d, // bolts of cloth, cloth, uncut cloth
  0x0df8,
  0x101f,
  0x0df9,
  0x0e1d,
  0x0e1e,
  0x0e1f,
  0x0fa0, // wool, cotton, yarn, thread
  0x0f7a,
  0x0f7b,
  0x0f84,
  0x0f85,
  0x0f86,
  0x0f88,
  0x0f8c,
  0x0f8d, // the mage's reagents
  0x0f78,
  0x0f7d,
  0x0f8a,
  0x0f8e,
  0x0f8f,
  0x0f90, // the necromancer's reagents
  0x1bd1,
  0x1bd4,
  0x0f3f,
  0x1bfb, // feathers, shafts, arrows, bolts
  0x1779,
  0x0e21,
  0x0f7e,
  0x0f25, // granite, bandages, bones, amber
  0x1ea7, // arcane gems
]);

/** The resources of Mondain's Legacy and after that fill a deed, from Mondain's Legacy on, by kind (some share a look with what may not). */
export const LATER_COMMODITIES: ReadonlySet<string> = new Set([
  // Mondain's Legacy: the peerless ingredients and the gems with them.
  'blight',
  'corruption',
  'scourge',
  'putrefaction',
  'taint',
  'muculent',
  'lard of paroxysmus',
  'dread horn mane',
  'pristine dread horn',
  'diseased bark',
  'grizzled bones',
  'eye of the travesty',
  'captured essence',
  'bark fragment',
  'parasitic plant',
  'luminescent fungi',
  'switch item',
  'dark sapphire',
  'turquoise',
  'perfect emerald',
  'ecru citrine',
  'white pearl',
  'fire ruby',
  'blue diamond',
  'brilliant amber',
  // Dragons' scales, zoogi fungus, elven fletchings, clockwork assemblies, dragon's blood.
  'red scales',
  'yellow scales',
  'black scales',
  'green scales',
  'white scales',
  'blue scales',
  'medusa light scales',
  'medusa dark scales',
  'zoogi fungus',
  'elven fletching',
  'clockwork assembly',
  'dragon blood',
  // Stygian Abyss: what Imbuing takes, and what its crafters do.
  'magical residue',
  'enchanted essence',
  'relic fragment',
  'essence achievement',
  'essence balance',
  'essence control',
  'essence diligence',
  'essence direction',
  'essence feeling',
  'essence order',
  'essence passion',
  'essence persistence',
  'essence precision',
  'essence singularity',
  'boura pelt',
  'lodestone',
  'fey wings',
  'faery dust',
  'void orb',
  'void essence',
  'void core',
  'crystal shards',
  'crystalline blackrock',
  'crushed glass',
  'arcanic rune stone',
  'bottle ichor',
  'chaga mushroom',
  'daemon claw',
  'delicate scales',
  'goblin blood',
  'lava serpent crust',
  'raptor teeth',
  'reflective wolf eye',
  'seed of renewal',
  'silver snake skin',
  'slith tongue',
  'spider carapace',
  'toxic venom sac',
  'undying flesh',
  'vial of vitriol',
  'vile tentacles',
  'medusa blood',
  'scouring toxin',
  'silver serpent venom',
  'tribal berry',
  'sand',
  'lucky coin',
  // High Seas.
  'workable glass',
  'saltpeter',
  'iron wire',
  'silver wire',
  'gold wire',
  'copper wire',
  // Time of Legends.
  'blood of the dark father',
  'tiger pelt',
  'white tiger pelt',
  'black tiger pelt',
  'dragon turtle scute',
  'gold dust',
  // Endless Journey.
  'ethereal sand',
  'live rock',
  'ocean sapphire',
]);

const BLANK_SCROLL = 0x0ef3;
const EMPTY_BOTTLE = 0x0f0e;

/**
 * A later resource whose kind is plain (a graphic and colour, with no script of its own: the blood
 * of the Dark Father) is known by those, as its items carry no kind.
 */
function plainCommodity(pile: Thing): boolean {
  for (const name of LATER_COMMODITIES) {
    const named = pile.engine.named(name);
    // Only one of a colour of its own: a plain kind of a bare graphic (an apple's, a vial's) is known by its kind already, and its graphic is others' too.
    if (named && named.kind === undefined && named.hue !== undefined)
      if (named.graphic === pile.graphic && named.hue === pile.hue) return true;
  }
  return false;
}

/** Whether a pile may fill a deed: a commodity of every era, or from Mondain's Legacy on a blank scroll, an empty bottle, a potion, a spell scroll or a later resource. */
export function deedable(pile: Thing): boolean {
  if (COMMODITIES.has(pile.graphic)) return true;
  const engine = pile.engine;
  if (!engine.era.atLeast('ml')) return false;
  return (
    LATER_COMMODITIES.has(pile.madeAs ?? pile.kind ?? '') ||
    plainCommodity(pile) ||
    pile.graphic === BLANK_SCROLL ||
    pile.graphic === EMPTY_BOTTLE ||
    engine.scrollSpell(pile) !== undefined ||
    engine.service<{ potionOf(thing: Thing): unknown }>('potions')?.potionOf(pile) !== undefined
  );
}

/** What a filled deed holds. */
export interface Commodity {
  graphic: number;
  hue: number;
  amount: number;
  /** The scripted kind it was made as, if any: an ingot of a metal. */
  kind?: string;
  /** What it knew of itself, if anything. */
  data?: Record<string, unknown>;
  /** The client's word for it, for the deed to say. */
  label: number;
}

export const commodityOf = (deed: Thing): Commodity | undefined => {
  const held = deed.data['commodity'];
  return held && typeof held === 'object' ? (held as Commodity) : undefined;
};

const bankOf = (by: Being): Thing | undefined =>
  by.worn().find(({ layer }) => layer === client.layers.bank)?.thing;

/** The veteran's commodity deed box a deed is in, at any depth. */
function deedBoxOf(deed: Thing): Thing | undefined {
  for (let at = deed.container; at; at = at.container)
    if (at.kind === 'commodity deed box') return at;
  return undefined;
}
/** Whether a commodity deed box is secured in a house. */
const secured = (box: Thing): boolean => typeof box.data['secure'] === 'string';

/** Fills a deed with a pile, which then leaves the world. False if it is not a commodity, or the deed is full. */
export function fill(deed: Thing, pile: Thing): boolean {
  if (commodityOf(deed) || !deedable(pile) || pile.isContainer || !pile.movable) return false;
  const data = Object.fromEntries(
    Object.entries(pile.data).filter(([key]) => key !== 'kind' && key !== 'name'),
  );
  const held: Commodity = {
    graphic: pile.graphic,
    hue: pile.hue,
    amount: pile.amount,
    label: pile.label,
    ...(pile.madeAs ? { kind: pile.madeAs } : {}),
    ...(Object.keys(data).length > 0 ? { data } : {}),
  };
  deed.set('commodity', held);
  deed.setHue(FILLED_HUE);
  pile.remove();
  return true;
}

/** Puts what a deed holds back into a container, and the deed is gone. False if it held nothing. */
export function redeem(deed: Thing, into: Thing): boolean {
  const held = commodityOf(deed);
  if (!held) return false;
  // A pile of its own: its colour and what it knew of itself are its alone, not a pile's already there.
  const pile = into.add(held.kind ?? held.graphic, held.amount, { apart: true });
  if (pile && held.hue && pile.hue !== held.hue) pile.setHue(held.hue);
  for (const [key, value] of Object.entries(held.data ?? {})) pile?.set(key, value);
  deed.remove();
  return true;
}

export default item('commodity deed', {
  name: 'a commodity deed',
  graphic: DEED_GRAPHIC,
  hue: EMPTY_HUE,
  onCreate: (deed) => deed.set('blessed', true),
  onUse(deed, by) {
    const box = bankOf(by);
    const inBank = box !== undefined && deed.isWithin(box);
    // From Mondain's Legacy a veteran's commodity deed box does as the bank box, once it is secured.
    const deedBox = deedBoxOf(deed);
    const ml = by.engine.era.atLeast('ml');
    const into = inBank ? box : deedBox && secured(deedBox) ? deedBox : undefined;
    if (deedBox && !inBank && !secured(deedBox)) return by.tellCliloc(1080525); // The commodity deed box must be secured before you can use it.
    if (commodityOf(deed)) {
      if (!into) return by.tellCliloc(ml ? 1080526 : 1047024); // That must be in your bank box or commodity deed box to use it. / To claim the resources ....
      redeem(deed, into);
      by.refreshStatus();
      return by.tellCliloc(1047031); // The commodity has been redeemed.
    }
    if (!into) return by.tellCliloc(ml ? 1080526 : 1047026); // ... or commodity deed box ... / That must be in your bank box to use it.
    by.tellCliloc(1047029); // Target the commodity to fill this deed with.
    by.pickThen(
      (picked) => {
        if (!deed.exists) return;
        if (commodityOf(deed)) return by.tellCliloc(1047028); // The commodity deed has already been filled.
        const pile = picked?.thing;
        if (!pile) return by.tellCliloc(1047027); // That is not a commodity the bankers will fill a commodity deed with.
        const bank = bankOf(by);
        const inBox = deedBoxOf(deed);
        const allowed =
          (bank !== undefined && deed.isWithin(bank) && pile.isWithin(bank)) ||
          (inBox !== undefined && secured(inBox) && pile.isWithin(inBox));
        if (!allowed) return by.tellCliloc(ml ? 1080526 : 1047026);
        by.tellCliloc(fill(deed, pile) ? 1047030 : 1047027); // The commodity deed has been filled. / That is not a commodity...
      },
      undefined,
      { ground: false },
    );
  },
  onLook(deed) {
    const held = commodityOf(deed);
    return held ? { cliloc: 1115599, args: `${held.amount}\t#${held.label}` } : { cliloc: 1047016 }; // ~1_AMOUNT~ ~2_COMMODITY~ / a commodity deed
  },
  tooltip(deed) {
    const held = commodityOf(deed);
    // What it holds, and filled; or unfilled.
    return held
      ? [{ cliloc: 1115599, args: `${held.amount}	#${held.label}` }, { cliloc: 1060747 }]
      : [{ cliloc: 1060748 }];
  },
});
