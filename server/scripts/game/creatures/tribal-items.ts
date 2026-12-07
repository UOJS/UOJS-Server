import { item, type Being, type ResistKind, type Spot, type Thing } from '@uojs/server/scripting';
import type { Beverages } from '../items/beverages.ts';
import type { Tribes } from './tribes.ts';

/**
 * What the savage tribe's guise is made of and taken off with:
 *
 * - A tribal berry, which savage women and shamans carry now and then.
 * - Savage kin paint, which a cook makes of a tribal berry and an open sack
 *   of flour at 80 Cooking (the Cooking list, game/crafting/crafting.ts). Used from the
 *   pack it paints its user as a savage for about a week
 *   (game/creatures/tribes.ts): not while they carry a faction's sigil, nor
 *   while Incognito or Polymorph or another form is on them (in an animal
 *   form the words are their own), nor if they are already in another guise
 *   (a body not their people's own: a man's or woman's, an elf's or a
 *   gargoyle's) or wear an orcish kin mask. It does not pile up before
 *   Mondain's Legacy.
 * - An oil cloth, which a tailor makes: used on a weapon one carries it
 *   wipes off two doses of poison; used on oneself it wipes away savage paint,
 *   and is used up doing so. From Samurai Empire, used on a bottle (or jug or
 *   pitcher) of liquor one carries it makes it a firebomb, and is used up. From
 *   Endless Journey it polishes a rough meteorite of the Treasures of Khaldun
 *   (game/features/treasures-of-khaldun/items.ts), and is not used up.
 * - A firebomb, from Samurai Empire: lit from the pack (not while paralyzed or
 *   casting, from Age of Shadows), it counts one, two, three a second apart
 *   and then goes off. Thrown (up to twelve tiles) it bursts where it lands:
 *   4 to 6 fire to everyone its thrower may harm within a tile, and a fire
 *   there for ten seconds that burns whoever steps in (as a fire field does)
 *   and whoever stands in it, 4 to 6 each second. Still in a pack, it goes off
 *   in its carrier's hand, for 4 to 6 fire.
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

/** Each people's own body, a man's and a woman's. */
const OWN_BODY = {
  human: [400, 401],
  elf: [605, 606],
  gargoyle: [666, 667],
} as const;

const SAVAGE_KIN_PAINT = item('savage kin paint', {
  name: 'savage kin paint',
  graphic: 0x09ec,
  hue: 2101,
  // Two stones, as its look's are in the client: a jar of honey of the same look is one (item-weights.ts).
  onCreate: (paint) => paint.set('weight', 2),
  onUse(paint, by) {
    if (!by.pack || !paint.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const disguise = by.engine
      .service<{ kind(who: Being): 'incognito' | 'polymorph' | 'kit' | undefined }>('disguises')
      ?.kind(by);
    if (carriesSigil(by)) return by.tellCliloc(1010465); // You cannot disguise yourself while holding a sigil
    if (disguise === 'incognito') return by.tellCliloc(501698); // You cannot disguise yourself while incognitoed.
    if (disguise === 'polymorph') return by.tellCliloc(501699); // You cannot disguise yourself while polymorphed.
    // A necromancer's, a spellweaver's or a mystic's form, and a ninja's animal form.
    if (
      by.engine.service<{ formOf(who: Being): string | undefined }>('transformations')?.formOf(by)
    )
      return by.tellCliloc(501699); // You cannot disguise yourself while polymorphed.
    if (by.saved['animalForm'] !== undefined) return by.tellCliloc(1061634); // You cannot disguise yourself while in that form.
    const tribes = by.engine.service<Tribes>('tribes');
    if (!tribes) return;
    const masked = by.worn().some(({ thing, layer }) => layer === 6 && thing.graphic === 0x141b);
    if (tribes.painted(by) || masked || by.body !== OWN_BODY[by.race][by.female ? 1 : 0])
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
          if (by.engine.era.atLeast('se')) {
            if (thing.kind === FIREBOMB_KIND) return by.tellCliloc(1060579); // That is already a firebomb!
            if (liquor(thing)) {
              // It keeps its vessel's look and name.
              const [graphic, name] = [thing.graphic, thing.name];
              if (!by.engine.remake(thing, FIREBOMB_KIND)) return;
              by.engine.setGraphic(thing, graphic);
              thing.rename(name);
              by.tellCliloc(1060580); // You prepare a firebomb.
              cloth.consume(1);
              return;
            }
          }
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

/** Whether a thing is a vessel of liquor. */
const liquor = (thing: Thing): boolean =>
  thing.engine.service<Beverages>('beverages')?.stateOf(thing)?.drink === 'liquor';

const FIREBOMB_KIND = 'firebomb';
/** The fire a firebomb leaves: rising, then burning. */
const FIRE = 0x398c;
const FIRE_SECONDS = 10;
const burnFor = (): number => 4 + Math.floor(Math.random() * 3);

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

/** The firebombs lit now, by serial: who lit them, and how far their count has gone. Not kept over a restart. */
const lit = new Map<number, { by: Being; ticks: number }>();

/** A second of a lit firebomb's count: one, two, three, then it goes off where it is. */
function tick(bomb: Thing): void {
  const fuse = lit.get(bomb.serial);
  if (!fuse) return;
  if (!bomb.exists) return void lit.delete(bomb.serial);
  if (fuse.ticks < 3) {
    fuse.ticks++;
    const carrier = bomb.holder;
    if (carrier) carrier.say(String(fuse.ticks), 957);
    else bomb.say(String(fuse.ticks), 957);
    return void bomb.engine.later(1, () => tick(bomb));
  }
  lit.delete(bomb.serial);
  explode(bomb, fuse.by);
}

function explode(bomb: Thing, by: Being): void {
  const engine = bomb.engine;
  const combat = engine.service<Combat>('combat');
  const carrier = bomb.holder;
  const spot = bomb.container ? undefined : bomb.spot;
  const map = bomb.map;
  bomb.remove();
  if (carrier) {
    carrier.tellCliloc(1060583); // The firebomb explodes in your hand!
    combat?.harm(carrier, burnFor(), { fire: 100 });
    return;
  }
  if (!spot || map === undefined) return;
  const at = { map, x: spot.x, y: spot.y, z: spot.z ?? 0 };
  const harmable = (who: Being): boolean =>
    !who.dead &&
    !who.invulnerable &&
    (who.is(by) || engine.forbidden('harm', by, who) === undefined);
  for (const who of engine.beingsNear(at, 1)) {
    if (!harmable(who)) continue;
    if (!who.is(by)) engine.harmed(by, who);
    combat?.harm(who, burnFor(), { fire: 100 }, by);
  }
  // The fire it leaves: whoever steps in burns as in a fire field; whoever stands in it each second, harder.
  const fire = engine.conjure(
    FIRE,
    at,
    { kind: 'fire', by, magery: 0, blocks: false },
    FIRE_SECONDS,
  );
  if (!fire) return;
  for (let second = 2; second <= FIRE_SECONDS; second++)
    engine.later(second, () => {
      if (!fire.exists) return;
      for (const who of engine.beingsNear(at, 0)) {
        if (who.x !== at.x || who.y !== at.y || !harmable(who)) continue;
        combat?.harm(who, burnFor(), { fire: 100 }, by);
      }
    });
}

/** Throws a lit firebomb: it flies a second and lands where it was thrown. */
function throwIt(bomb: Thing, by: Being, picked: { being?: Being; spot?: Spot } | undefined): void {
  if (!picked || !bomb.exists || by.dead || !by.pack || !bomb.isWithin(by.pack)) return;
  const to = picked.being
    ? { map: picked.being.map, x: picked.being.x, y: picked.being.y, z: picked.being.z }
    : picked.spot
      ? { map: by.map, x: picked.spot.x, y: picked.spot.y, z: picked.spot.z ?? by.z }
      : undefined;
  if (!to) return;
  if (by.distanceTo(to) > 12) return by.tellCliloc(500643); // Target is too far away.
  by.reveal();
  bomb.engine.shoot(by, picked.being ?? to, bomb.graphic);
  bomb.engine.later(1, () => void (bomb.exists && bomb.place(to)));
}

const FIREBOMB = item(FIREBOMB_KIND, {
  name: 'a firebomb',
  graphic: 0x099b,
  hue: 1260,
  since: 'se',
  onUse(bomb, by) {
    if (!by.pack || !bomb.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    if (by.engine.era.atLeast('aos') && (by.paralyzed || by.casting)) return by.tellCliloc(1075857); // You cannot use that while paralyzed.
    if (!lit.has(bomb.serial)) {
      lit.set(bomb.serial, { by, ticks: 0 });
      by.engine.later(1, () => tick(bomb));
      by.tellCliloc(1060582); // You light the firebomb.  Throw it now!
    } else by.tellCliloc(1060581); // You've already lit it!  Better throw it now!
    by.pickThen((picked) => throwIt(bomb, by, picked), undefined, {
      ground: true,
      mood: 'harmful',
    });
  },
});

export default [TRIBAL_BERRY, SAVAGE_KIN_PAINT, OIL_CLOTH, FIREBOMB];
