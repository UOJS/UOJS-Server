import { system, type Being, type Creature } from '@uojs/server/scripting';
import { LAYER, between, hue, oneOf } from './_people.ts';

/**
 * The people who keep shop on Ter Mur, from Stygian Abyss on, are
 * gargoyles: a shopkeeper, banker or healer of the towns that comes into the
 * world on Ter Mur (the Royal City's, the Holy City's, the refugees' camps')
 * is made one as it comes, keeping its trade and title. A man is a gargoyle
 * man (body 666) and a woman a gargoyle woman (667), with a gargoyle's skin
 * (0x6DB to 0x6F3) and horns of the gargoyles' colours (a man's own horns,
 * and half the time a beard of them), a gargoyle's name, and in place of its
 * clothes a gargish cloth chest and kilt, one time in two with cloth legs as
 * well, each of a colour of the townsfolk's. What it holds it keeps.
 *
 * Its wares are its trade's (the shopkeepers' scripts): on Ter Mur a smith,
 * a tailor and a tanner sell the gargoyles' goods in place of their own
 * (people/shopkeepers/_stygian-wares.ts).
 *
 * The Valley of Eodon, in the same map, is Time of Legends' and of other
 * people: nobody there is made a gargoyle.
 */

/** Ter Mur's map. */
const TER_MUR = 5;
/** The Valley of Eodon, in Ter Mur's map: x and y, from and to. */
const EODON = { x1: 0, x2: 1087, y1: 1344, y2: 2495 };
/** The gargoyles' bodies, a man's and a woman's. */
const MAN = 666;
const WOMAN = 667;
/** The healers that are no townsfolk's shopkeepers, but keep the towns all the same. */
const HEALERS = new Set(['healer', 'wanderinghealer', 'evilwanderinghealer']);

/** The gargoyles' names, a man's and a woman's (the client's own lists of them). */
export const GARGOYLE_NAMES = {
  men: [
    'Anmanivas',
    "Au'Rek",
    'Bolesh',
    'Draxinusom',
    'Foranamo',
    "Ga'Kop",
    "G'Krill",
    "Hir'Roffe",
    'Inwisloklem',
    'Naxatilor',
    "Sai'Gem",
    "Sin'Vraal",
    'Teregus',
    'Valkadesh',
    'Zoterios',
  ],
  women: [
    'Ansikart',
    "Ane'Ska",
    'Artaios',
    'Aurvidlem',
    'Betra',
    'Forskis',
    'Inmanilem',
    'Khalora',
    'Quaeven',
    'Runeb',
    'Silamo',
    "Sil'Cor",
    "Tir'Pena",
    "T'Lem",
    "Zu'Teika",
  ],
} as const;

/** A gargoyle's horns as hair: a man's eight, a woman's nine; and the four a man may have as a beard. */
export const HORNS = {
  men: [0x4258, 0x4259, 0x425a, 0x425b, 0x425c, 0x425d, 0x425e, 0x425f],
  women: [0x4261, 0x4262, 0x4273, 0x4274, 0x4275, 0x42b0, 0x42b1, 0x42aa, 0x42ab],
  beards: [0x42ad, 0x42ae, 0x42af, 0x42b0],
} as const;
/** The colours a gargoyle's horns may be. */
export const HORN_HUES = [
  0x709, 0x70b, 0x70d, 0x70f, 0x711, 0x763, 0x765, 0x768, 0x76b, 0x6f3, 0x6f1, 0x6ef, 0x6e4, 0x6e2,
  0x6e0,
] as const;
/** A gargoyle's gargish cloth, by its graphic: a man's and a woman's chest, kilt and legs. */
const CLOTH = {
  men: { chest: 0x406, kilt: 0x408, legs: 0x40a },
  women: { chest: 0x405, kilt: 0x407, legs: 0x409 },
} as const;
/** The layers a person's clothes and hair are on, which a gargoyle's take the place of. */
const CLOTHES_LAYERS = new Set<number>([
  LAYER.shoes,
  LAYER.pants,
  LAYER.shirt,
  LAYER.helm,
  LAYER.gloves,
  LAYER.neck,
  LAYER.hair,
  LAYER.waist,
  LAYER.innerTorso,
  LAYER.facialHair,
  LAYER.middleTorso,
  LAYER.arms,
  LAYER.cloak,
  LAYER.outerTorso,
  LAYER.outerLegs,
]);

/** Whether a creature is one of the towns' people who is made a gargoyle on Ter Mur: a person who keeps a shop or the bank, or a healer. */
export function keepsTown(who: Being): boolean {
  if (who.isPlayer || (who.body !== 400 && who.body !== 401)) return false;
  return who.shop !== undefined || who.banker || HEALERS.has(who.kind);
}

/** Whether a spot is Ter Mur's own, not the Valley of Eodon's. */
export function onTerMur(at: { map: number; x: number; y: number }): boolean {
  return (
    at.map === TER_MUR &&
    !(at.x >= EODON.x1 && at.x <= EODON.x2 && at.y >= EODON.y1 && at.y <= EODON.y2)
  );
}

/** Makes one of the towns' people a gargoyle, as on Ter Mur: body, skin, horns, name and clothes. */
export function makeGargoyle(self: Creature): void {
  const woman = self.body === 401 || self.female;
  // The title it keeps: what follows its given name ("Alys the blacksmith" is "the blacksmith").
  const at = self.name.indexOf(' the ');
  const title = at >= 0 ? self.name.slice(at + 1) : '';
  for (const { thing, layer } of self.worn())
    if (CLOTHES_LAYERS.has(layer) && !thing.isContainer) thing.remove();
  self.setBody(woman ? WOMAN : MAN);
  self.setHue(between(0x6db, 0x6f3) | 0x8000);
  const horns = oneOf(HORN_HUES);
  self.dress(oneOf(woman ? HORNS.women : HORNS.men), LAYER.hair, { hue: horns });
  if (!woman && Math.random() < 0.5)
    self.dress(oneOf(HORNS.beards), LAYER.facialHair, { hue: horns });
  const cloth = woman ? CLOTH.women : CLOTH.men;
  if (Math.random() < 0.5) self.dress(cloth.legs, LAYER.pants, { hue: hue.nondyed() });
  self.dress(cloth.kilt, LAYER.outerLegs, { hue: hue.nondyed() });
  self.dress(cloth.chest, LAYER.innerTorso, { hue: hue.nondyed() });
  const name = oneOf(woman ? GARGOYLE_NAMES.women : GARGOYLE_NAMES.men);
  self.rename(title ? `${name} ${title}` : name);
  self.redraw();
}

export default system(
  'gargish-vendors',
  ({ engine, onSpawn }) => {
    onSpawn((creature) => {
      if (!engine.era.atLeast('sa') || !keepsTown(creature) || !onTerMur(creature)) return;
      makeGargoyle(creature);
    });
  },
  {
    since: 'sa',
    about:
      "From Stygian Abyss on, the towns' shopkeepers, bankers and healers who come into the world on Ter Mur are gargoyles, keeping their trades.",
  },
);
