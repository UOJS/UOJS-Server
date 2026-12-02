import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Tribes } from './tribes.ts';

/**
 * What the savage tribe's guise is made of and taken off with:
 *
 * - A tribal berry, which savage women and shamans carry now and then.
 * - Savage kin paint, which a cook makes of a tribal berry and an open sack
 *   of flour at 80 Cooking (the Cooking list, game/crafting/crafting.ts). Used from the
 *   pack it paints its user as a savage for about a week
 *   (game/creatures/tribes.ts): not while they carry a faction's sigil, nor
 *   while Incognito or Polymorph is on them, nor if they are already in
 *   another guise or wear an orcish kin mask. It does not pile up before
 *   Mondain's Legacy.
 * - An oil cloth, which a tailor makes: used on a weapon one carries it
 *   wipes off two doses of poison; used on oneself it wipes away savage paint,
 *   and is used up doing so. Firebombs (Samurai Empire) are left out. From
 *   Endless Journey it polishes a rough meteorite of the Treasures of Khaldun
 *   (game/features/treasures-of-khaldun/items.ts), and is not used up.
 */

const TRIBAL_BERRY = item('tribal berry', { name: 'tribal berry', graphic: 0x09d0, hue: 6 });

/** Whether someone carries a faction's sigil anywhere in their pack. */
function carriesSigil(who: Being): boolean {
  const within = (container: Thing): boolean =>
    container
      .contents()
      .some(
        (thing) =>
          thing.kind === 'faction sigil' ||
          thing.kind === 'vvv sigil' ||
          (thing.isContainer && within(thing)),
      );
  return who.pack !== undefined && within(who.pack);
}

const SAVAGE_KIN_PAINT = item('savage kin paint', {
  name: 'savage kin paint',
  graphic: 0x09ec,
  hue: 2101,
  onUse(paint, by) {
    if (!by.pack || !paint.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const disguise = by.engine
      .service<{ kind(who: Being): 'incognito' | 'polymorph' | 'kit' | undefined }>('disguises')
      ?.kind(by);
    if (carriesSigil(by)) return by.tellCliloc(1010465); // You cannot disguise yourself while holding a sigil
    if (disguise === 'incognito') return by.tellCliloc(501698); // You cannot disguise yourself while incognitoed.
    if (disguise === 'polymorph') return by.tellCliloc(501699); // You cannot disguise yourself while polymorphed.
    const tribes = by.engine.service<Tribes>('tribes');
    if (!tribes) return;
    const masked = by.worn().some(({ thing, layer }) => layer === 6 && thing.graphic === 0x141b);
    if (tribes.painted(by) || masked || (by.body !== 400 && by.body !== 401))
      return by.tellCliloc(501605); // You are already disguised.
    tribes.paint(by);
    by.tellCliloc(1042537); // You now bear the markings of the savage tribe.  Your body paint will last about a week or you can remove it with an oil cloth.
    paint.consume(1);
  },
});

const OIL_CLOTH = item('oil cloth', {
  name: 'oil cloth',
  graphic: 0x175d,
  hue: 2001,
  onUse(cloth, by) {
    if (!by.pack || !cloth.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    by.tellCliloc(1005424); // Select the item you wish to use the cloth on.
    by.pickThen(
      (picked) => {
        if (!cloth.exists || !by.pack || !cloth.isWithin(by.pack)) return by.tellCliloc(1042001);
        const thing = picked?.thing;
        // From Endless Journey, a rough meteorite is polished with it (game/features/treasures-of-khaldun/items.ts); the cloth is not used up.
        if (
          thing &&
          by.engine
            .service<{ polish(meteorite: Thing, by: Being): boolean }>('treasures-of-khaldun')
            ?.polish(thing, by)
        )
          return;
        if (thing) {
          if (!thing.holder?.is(by)) return by.tellCliloc(1005425); // You may only wipe down items you are holding or carrying.
          if (!thing.arms?.weapon) return by.tellCliloc(1005426); // The cloth will not work on that.
          const charges = Number(thing.data['poisonCharges'] ?? 0);
          if (charges <= 0) return by.tellCliloc(1005422, by); // Hmmmm... this does not need to be cleaned.
          const left = charges < 2 ? 0 : charges - 2;
          thing.set('poisonCharges', left > 0 ? left : undefined);
          if (left <= 0) thing.set('poison', undefined);
          return by.tellCliloc(left > 0 ? 1005423 : 1010497); // You have removed some of the caustic substance, but not all. / You have cleaned the item.
        }
        if (picked?.being?.is(by)) {
          const tribes = by.engine.service<Tribes>('tribes');
          if (!tribes?.painted(by)) return by.tellCliloc(1005422, by); // Hmmmm... this does not need to be cleaned.
          tribes.unpaint(by);
          by.tellCliloc(1040006); // You wipe away all of your body paint.
          cloth.consume(1);
          return;
        }
        by.tellCliloc(1005426); // The cloth will not work on that.
      },
      undefined,
      { ground: false },
    );
  },
});

export default [TRIBAL_BERRY, SAVAGE_KIN_PAINT, OIL_CLOTH];
