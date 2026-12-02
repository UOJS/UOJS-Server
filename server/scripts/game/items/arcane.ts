import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * Arcane clothing and arcane gems (Publish 16, the days of Lord Blackthorn's
 * Revenge).
 *
 * Four things may be arcane: a cloak, a robe, a pair of thigh boots and a pair
 * of leather gloves. Arcane, each holds so many charges of so many at most
 * and takes the arcane look (the client's arcane cloak, robe, thigh boots and
 * gloves, which are otherwise the same things: the gloves are still leather
 * armour) and the arcane colour, 2117. A mage who wears arcane things casts
 * without the reagents they lack: a spell is paid for from the charges of
 * all they wear together, first piece first: a Magery spell takes as many charges as
 * its circle (a single one from Samurai Empire on), a Necromancy spell one
 * (magic.ts asks `spendArcaneCharges` once the reagents are found wanting).
 * A piece whose charges are spent loses its colour until it is recharged.
 * Its tooltip says "arcane charges: 12 / 20" (1061837); before Age of
 * Shadows its name says as much.
 *
 * An arcane gem, used from the pack on something in the pack:
 * - on an arcane piece with no charges left, recharges it, by the user's
 *   Tailoring: a fifth of it, from sixteen up to twenty-four charges, all of
 *   them if that is as many as it holds. It gets its colour back.
 * - on an exceptional robe, cloak, pair of thigh boots or leather gloves,
 *   with sixty Tailoring or more, makes it arcane, with that many charges:
 *   it is then of plain quality and the gem's user its maker, armour loses
 *   what being exceptional gave it, it is no longer blessed, and it turns the
 *   arcane colour. An artifact's gloves cannot be (1049690).
 * The gem is used up either way. Golems, juka and golem controllers carry
 * them, and a golem controller wears arcane clothing of twenty charges.
 *
 * It is in every era. Left out: the Vice vs Virtue wands, which are arcane
 * too, are of a later age; and imbued and reforged gloves, which a gem
 * refuses, are not of these eras. A piece's colour is put by once, when its
 * charges first run out, and given back when it is charged again, so it is
 * never lost for good.
 */

export const ARCANE_HUE = 2117;
const GEM = 0x1ea7;
/** Tailoring at which a gem first makes something arcane. */
const TAILORING_TO_MAKE = 60;

/** Each thing that may be arcane: its arcane look, its name in that look, and the plain looks it may be made from. */
const PIECES = [
  { key: 'arcane cloak', graphic: 0x26ad, plain: [0x1515, 0x1530] },
  { key: 'arcane robe', graphic: 0x26ae, plain: [0x1f03, 0x1f04] },
  { key: 'arcane thigh boots', graphic: 0x26af, plain: [0x1711, 0x1712] },
  { key: 'arcane gloves', graphic: 0x26b0, plain: [0x13c6, 0x13ce] },
] as const;

const pieceOf = (thing: Thing) =>
  PIECES.find(
    (piece) =>
      piece.graphic === thing.graphic || (piece.plain as readonly number[]).includes(thing.graphic),
  );
const whole = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/** How many charges a thing holds now, and at most. */
export function arcaneCharges(thing: Thing): { charges: number; most: number } {
  return { charges: whole(thing.data['arcaneCharges']), most: whole(thing.data['arcaneMost']) };
}

/** Whether a thing is arcane: it can hold charges. */
export const isArcane = (thing: Thing): boolean => arcaneCharges(thing).most > 0;

/** Sets a piece's charges; spent to none, it loses its colour (kept to be given back). */
function setCharges(thing: Thing, charges: number): void {
  const before = arcaneCharges(thing).charges;
  thing.set('arcaneCharges', charges);
  if (charges === 0 && before > 0) {
    thing.set('arcaneHue', thing.hue);
    thing.setHue(0);
  }
}

/**
 * Makes a robe, cloak, pair of thigh boots or leather gloves arcane, with so
 * many charges, all of them full: the arcane look and colour. False for
 * anything else.
 */
export function makeArcane(thing: Thing, charges: number): boolean {
  const piece = pieceOf(thing);
  if (!piece || charges <= 0) return false;
  if (thing.graphic !== piece.graphic) thing.engine.setGraphic(thing, piece.graphic);
  thing.set('arcaneMost', charges);
  thing.set('arcaneCharges', charges);
  thing.set('arcaneHue', undefined);
  thing.setHue(ARCANE_HUE);
  return true;
}

/**
 * Pays for a spell from the charges of the arcane things someone wears, all
 * together: false, and nothing spent, if they hold fewer than it takes.
 */
export function spendArcaneCharges(who: Being, amount: number): boolean {
  const worn = who
    .worn()
    .map(({ thing }) => thing)
    .filter(isArcane);
  if (worn.reduce((sum, thing) => sum + arcaneCharges(thing).charges, 0) < amount) return false;
  let owed = amount;
  for (const thing of worn) {
    const { charges } = arcaneCharges(thing);
    if (charges > owed) {
      setCharges(thing, charges - owed);
      break;
    }
    owed -= charges;
    setCharges(thing, 0);
  }
  return true;
}

/** How many charges a gem gives in someone's hands: a fifth of their Tailoring, from sixteen to twenty-four. */
const chargesBy = (by: Being): number =>
  Math.min(24, Math.max(16, Math.trunc(by.skill('Tailoring') / 5)));

const ONLY_ON =
  'You can only use this on exceptionally crafted robes, thigh boots, cloaks, or leather gloves.';

function useGem(gem: Thing, by: Being): void {
  const inPack = (thing: Thing): boolean => by.pack !== undefined && thing.isWithin(by.pack);
  if (!inPack(gem)) return by.tellCliloc(1042010); // You must have the object in your backpack to use it.
  by.pickThen(
    (picked) => {
      if (!gem.exists || !inPack(gem)) return by.tellCliloc(1042010); // You must have the object in your backpack to use it.
      const thing = picked?.thing;
      const piece = thing && pieceOf(thing);
      if (!thing || !piece) return by.tell(ONLY_ON);
      if (!inPack(thing)) return by.tell('You may only target items in your backpack.');
      const charges = chargesBy(by);
      if (isArcane(thing)) {
        const { charges: left, most } = arcaneCharges(thing);
        if (left > 0) return by.tell('This item still has charges left.');
        thing.setHue(
          typeof thing.data['arcaneHue'] === 'number' ? thing.data['arcaneHue'] : ARCANE_HUE,
        );
        thing.set('arcaneHue', undefined);
        if (charges >= most) {
          thing.set('arcaneCharges', most);
          by.tell('Your skill in tailoring allows you to fully recharge the item.');
        } else {
          thing.set('arcaneCharges', charges);
          by.tell('You are only able to restore some of the charges.');
        }
        gem.consume(1);
        return;
      }
      if (by.skill('Tailoring') < TAILORING_TO_MAKE)
        return by.tell('You do not have enough skill in tailoring to use this.');
      if (thing.data['quality'] !== 'exceptional') return by.tell(ONLY_ON);
      // Armour that is an artifact will not take it.
      if (thing.arms && thing.data['artifact'] === true) return by.tellCliloc(1049690); // Arcane gems cannot be used on that type of leather.
      // Nor will armour that has been imbued, from Stygian Abyss on (game/crafting/imbuing-items.ts).
      if (
        thing.arms &&
        typeof thing.data['timesImbued'] === 'number' &&
        thing.data['timesImbued'] > 0
      )
        return by.tellCliloc(1049690);
      // Plain quality now, and the gem's user its maker; armour keeps none of what being exceptional gave it.
      thing.set('quality', undefined);
      thing.set('maker', by.name);
      if (thing.arms) {
        thing.set('resists', undefined);
        thing.set('armourBonus', undefined);
      }
      thing.set('blessed', undefined);
      makeArcane(thing, charges);
      thing.rename(`${piece.key} (crafted by ${by.name})`);
      gem.consume(1);
    },
    undefined,
    { ground: false },
  );
}

/** Each arcane look: what it says of its charges. */
const pieces = PIECES.map((piece) =>
  item(piece.key, {
    graphic: piece.graphic,
    everyOne: true,
    sameAs: piece.plain[0],
    onLook(thing) {
      if (thing.engine.era.atLeast('aos') || !isArcane(thing)) return undefined;
      const { charges, most } = arcaneCharges(thing);
      return `${thing.givenName ?? piece.key} (arcane charges: ${charges} / ${most})`;
    },
    tooltip(thing): TooltipLine[] {
      if (!isArcane(thing)) return [];
      const { charges, most } = arcaneCharges(thing);
      return [{ cliloc: 1061837, args: `${charges}\t${most}` }]; // arcane charges: ~1_val~ / ~2_val~
    },
  }),
);

const gem = item('arcane gem', {
  name: 'arcane gem',
  graphic: GEM,
  onUse: useGem,
});

export default [...pieces, gem];
