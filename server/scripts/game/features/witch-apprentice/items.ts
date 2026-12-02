import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Beverages } from '../../items/beverages.ts';
import type { Maps } from '../../items/maps.ts';

/**
 * The things of the Witch's Apprentice (game/features/witch-apprentice/index.ts),
 * and the plain map the imp gives.
 *
 * - The charred corpse of the Hag's apprentice: examined from within two
 *   paces, it is the quest's to say what is found.
 * - The magic flute, played from the pack, draws Zeefzorpul out of hiding.
 * - A bottle of magical moonfire brew: the Hag's brew, a keepsake.
 * - Grizelda's Extra Strength Hangover Cure: twenty mouthfuls, each of which
 *   sobers whoever drinks it; asked for once more when empty, it is thrown away.
 * - The imp's map: an ordinary map showing where he hides, pinned.
 */
interface WitchThings {
  examineCorpse(corpse: Thing, by: Being): void;
  playFlute(flute: Thing, by: Being): void;
}
const quest = (by: Being): WitchThings | undefined =>
  by.engine.service<WitchThings>('quest-witch-apprentice');
const inPack = (thing: Thing, by: Being): boolean => !!by.pack && thing.isWithin(by.pack);

const corpse = item('hag apprentice corpse', {
  name: 'a charred corpse',
  graphic: 0x2006,
  since: 'aos',
  // Gone seven minutes after it is found, as a corpse is (the quest keeps that clock).
  onUse: (thing, by) => quest(by)?.examineCorpse(thing, by),
});

const flute = item('magic flute', {
  name: 'magic flute',
  graphic: 0x1421,
  hue: 0x8ab,
  since: 'aos',
  onCreate: (thing) => thing.set('cliloc', 1055051), // magic flute
  onLook: () => ({ cliloc: 1055051 }),
  onUse(thing, by) {
    if (!inPack(thing, by)) return by.tellCliloc(1042292, thing); // You must have the object in your backpack to use it.
    by.sound(0x3d);
    quest(by)?.playFlute(thing, by);
  },
});

const moonfireBrew = item('moonfire brew', {
  name: 'a bottle of magical moonfire brew',
  graphic: 0x0f04,
  since: 'aos',
  onCreate: (thing) => thing.set('cliloc', 1055065), // a bottle of magical moonfire brew
  onLook: () => ({ cliloc: 1055065 }),
});

const hangoverCure = item('hangover cure', {
  name: "Grizelda's Extra Strength Hangover Cure",
  graphic: 0x0e2b,
  hue: 0x2d,
  since: 'aos',
  onCreate(thing) {
    thing.set('cliloc', 1055060); // Grizelda's Extra Strength Hangover Cure
    thing.set('uses', 20);
  },
  onLook: () => ({ cliloc: 1055060 }),
  onUse(thing, by) {
    if (!inPack(thing, by)) return by.tellCliloc(1042038, thing); // You must have the object in your backpack to use it.
    const uses = typeof thing.data['uses'] === 'number' ? thing.data['uses'] : 20;
    if (uses <= 0) {
      thing.remove();
      return by.tellCliloc(501201); // There wasn't enough left to have any effect.
    }
    by.sound(0x2d6);
    by.tellCliloc(501206); // An awful taste fills your mouth.
    if ((by.engine.service<Beverages>('beverages')?.bacOf(by) ?? 0) > 0) {
      by.save('bac', 0);
      by.tellCliloc(501204); // You are now sober!
    }
    thing.set('uses', uses - 1);
  },
});

/** A plain map, as the imp's map is: a map like any other, opened from within two paces. */
const mapItem = item('map item', {
  name: 'a map',
  graphic: 0x14ec,
  since: 'aos',
  onUse: (map, by) => by.engine.service<Maps>('maps')?.open(map, by),
});

export default [corpse, flute, moonfireBrew, hangoverCure, mapItem];
