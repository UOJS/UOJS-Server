import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * Magic wands, as they are in these eras:
 * a wand of a spell, with so many charges, that casts the spell when used in
 * hand (502641 if it is not), at no cost in mana or reagents, without words
 * or a wait, and never fizzling; then it must recharge four seconds before
 * another wand is used (1070860). Empty, it says so (1019073). A wand of
 * identification, used on arms, makes their magic known (and before Age of
 * Shadows says what they are), for a charge, and needs no recharging.
 *
 * Each is a mace to fight with too (with the magic wand's numbers), of one of the four looks of a wand. Before Age of Shadows a wand
 * found is unidentified until Item Identification (or a wand of
 * identification) makes it known; then it is named by its spell and charges.
 * From Age of Shadows on a wand of a spell also channels spells, casts a
 * quarter second slower, and is a mage weapon (spell channelling, faster
 * casting -1 and Mage Weapon -20 to -29 skill), and its tooltip says its charges.
 * From Mondain's Legacy on the six newer wands (magic arrow, harm, fireball,
 * lightning, heal and greater heal) are made with up to 109 charges.
 *
 * Wands are found: before Age of Shadows any of the eleven, from it any but
 * identification, from Mondain's Legacy on only the six newer ones (see
 * `lootPack('wands')`). They are put in the dungeons'
 * treasure chests, and in no creature's loot pack.
 */

const GRAPHICS = [0x0df2, 0x0df3, 0x0df4, 0x0df5];
const RECHARGE_SECONDS = 4;

/** The most charges one of the newer wands is made with from Mondain's Legacy on. */
const ML_MOST_CHARGES = 109;

/** Each wand: its spell, its charges, its name in words, and the tooltip line that counts its charges. */
const WANDS: readonly {
  key: string;
  spell?: string;
  charges: readonly [number, number];
  /** One of the six newer wands: up to 109 charges from Mondain's Legacy on. */
  newer?: true;
  effect: string;
  cliloc: number;
}[] = [
  { key: 'clumsy wand', spell: 'Clumsy', charges: [5, 30], effect: 'clumsiness', cliloc: 1017326 },
  {
    key: 'feeblemind wand',
    spell: 'Feeblemind',
    charges: [5, 30],
    effect: 'feeblemind',
    cliloc: 1017327,
  },
  { key: 'weakness wand', spell: 'Weaken', charges: [5, 30], effect: 'weakness', cliloc: 1017328 },
  {
    key: 'mana drain wand',
    spell: 'Mana Drain',
    charges: [5, 30],
    effect: 'mana drain',
    cliloc: 1017339,
  },
  {
    key: 'magic arrow wand',
    spell: 'Magic Arrow',
    charges: [5, 30],
    newer: true,
    effect: 'magic arrow',
    cliloc: 1060492,
  },
  {
    key: 'harm wand',
    spell: 'Harm',
    charges: [5, 30],
    newer: true,
    effect: 'harm',
    cliloc: 1017334,
  },
  {
    key: 'fireball wand',
    spell: 'Fireball',
    charges: [5, 15],
    newer: true,
    effect: 'fireball',
    cliloc: 1060487,
  },
  {
    key: 'lightning wand',
    spell: 'Lightning',
    charges: [5, 20],
    newer: true,
    effect: 'lightning',
    cliloc: 1060491,
  },
  {
    key: 'heal wand',
    spell: 'Heal',
    charges: [10, 25],
    newer: true,
    effect: 'healing',
    cliloc: 1017329,
  },
  {
    key: 'greater heal wand',
    spell: 'Greater Heal',
    charges: [1, 5],
    newer: true,
    effect: 'greater healing',
    cliloc: 1017330,
  },
  { key: 'identification wand', charges: [25, 175], effect: 'identification', cliloc: 1017350 },
];

/** The wands found as loot, by era: before Age of Shadows all eleven, from it all but identification, from Mondain's Legacy on the six newer. */
export const WAND_KINDS: readonly string[] = WANDS.map((wand) => wand.key);
export const AOS_WAND_KINDS: readonly string[] = WANDS.filter((wand) => wand.spell).map(
  (wand) => wand.key,
);
export const ML_WAND_KINDS: readonly string[] = WANDS.filter((wand) => wand.newer).map(
  (wand) => wand.key,
);

const between = (least: number, most: number): number =>
  least + Math.floor(Math.random() * (most - least + 1));
const chargesOf = (wand: Thing): number =>
  Math.max(0, Math.floor(Number(wand.data['charges'] ?? 0)));

function use(wand: Thing, by: Being, kind: (typeof WANDS)[number]): void {
  const now = by.engine.now();
  // When they may next use a wand, by the game's clock.
  if (Number(by.data['wandReadyAt'] ?? 0) > now) return by.tellCliloc(1070860); // You must wait a moment for the wand to recharge.
  if (!by.inHands.some((held) => held.serial === wand.serial)) return by.tellCliloc(502641); // You must equip this item to use it.
  if (chargesOf(wand) <= 0) return by.tellCliloc(1019073); // This item is out of charges.
  if (kind.spell) {
    if (by.cast(kind.spell, { wand })) by.data['wandReadyAt'] = now + RECHARGE_SECONDS;
    return;
  }
  // Identification: arms, whose magic becomes known.
  by.pickThen(
    (picked) => {
      const thing = picked?.thing;
      if (
        !thing ||
        !wand.exists ||
        chargesOf(wand) <= 0 ||
        !by.inHands.some((held) => held.serial === wand.serial)
      )
        return;
      if (thing.arms || thing.data['wand'] !== undefined || WAND_KINDS.includes(thing.kind ?? '')) {
        const magic = by.engine.service<{ identify?(thing: Thing): void }>('magic-items');
        if (magic?.identify && thing.arms) magic.identify(thing);
        else thing.set('identified', true);
      }
      // Before Age of Shadows, what it is is said.
      if (!by.engine.era.atLeast('aos')) by.tell(thing.name);
      const left = chargesOf(wand) - 1;
      wand.set('charges', left);
      if (left === 0) by.tellCliloc(1019073); // This item is out of charges.
    },
    undefined,
    { ground: false },
  );
}

const wands = WANDS.map((kind) =>
  item(kind.key, {
    name: 'a magic wand',
    graphic: GRAPHICS[0]!,
    alsoGraphics: GRAPHICS.slice(1),
    onCreate(wand) {
      wand.set('wand', kind.effect);
      const [least, most] = kind.charges;
      wand.set(
        'charges',
        between(least, kind.newer && wand.engine.era.atLeast('ml') ? ML_MOST_CHARGES : most),
      );
      const look = GRAPHICS[Math.floor(Math.random() * GRAPHICS.length)]!;
      if (look !== wand.graphic) wand.engine.setGraphic(wand, look);
      // From Age of Shadows on, a wand of a spell channels spells, is slow to cast with, and is a mage weapon.
      if (kind.spell && wand.engine.era.atLeast('aos'))
        wand.set('properties', {
          spellChanneling: 1,
          castSpeed: -1,
          mageWeapon: 30 - between(1, 10),
        });
    },
    onUse: (wand, by) => use(wand, by, kind),
    onLook(wand) {
      if (wand.engine.era.atLeast('aos')) return undefined;
      return wand.data['identified'] === true
        ? `a magic wand of ${kind.effect} (${chargesOf(wand)} charges)`
        : 'a magic wand (unidentified)';
    },
    tooltip: (wand): TooltipLine[] => [{ cliloc: kind.cliloc, args: String(chargesOf(wand)) }],
  }),
);

export default wands;
