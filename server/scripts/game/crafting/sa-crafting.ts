import { item, type ItemKind, type Thing } from '@uojs/server/scripting';
import type { Food } from '../items/food.ts';
import type { Pets } from '../creatures/pets.ts';

/**
 * Stygian Abyss's things that the trades make or use and that are more than
 * their look: each is its own kind, by its client's words, so that what is
 * made is what the recipe names and what a recipe asks for is only that
 * (game/crafting/crafting.ts asks for a named kind by its kind, not by its
 * look). Several share a look with older things: abyssal cloth is cloth to
 * look at, wood pulp dough, dry reeds a bundle of shafts, colour fixative a
 * flask, and the silver serpent's venom the same vial as the glassblower's
 * empty venom vial (crafting/staining-items.ts).
 *
 * - Abyssal cloth (a tailor's, of 110 Tailoring, for Imbuing), wood pulp (a
 *   cook's, of bark; a scribe makes blank scrolls of it), colour fixative
 *   (an alchemist's or a cook's, of a silver serpent's venom and wine),
 *   crystal dust (an alchemist's, of crystalline fragments), dry and
 *   softened reeds (an alchemist's or a tinker's, who has read the book of
 *   basket weaving, of dry reeds and scouring toxin: what baskets are woven
 *   of), and the silver serpent's venom.
 * - Raw rotworm meat, carved from a rotworm's body, and the bowl of rotworm
 *   stew a cook makes of it over a fire, once taught by its recipe scroll
 *   (500, from Jaacar's reward box for "Bad Company"): eaten, it fills by one.
 * - The elixir of rebirth, an alchemist's of Medusa's blood: used from the
 *   pack on a bonded pet's ghost within two paces, once its body is gone, it
 *   brings it back to life as a veterinarian would (game/creatures/pets.ts),
 *   and is used up.
 * - Jaacar's reward box, which holds the rotworm stew's recipe scroll.
 * - The Ter Mur style candelabra a tinker makes: used from within two paces,
 *   it is lit or put out, with the sound of it. It never burns out.
 */

/** A thing of Stygian Abyss's named by its client's words: its number, look, colour and weight. */
const named = (
  kind: string,
  cliloc: number,
  graphic: number,
  more: { hue?: number; weight?: number; alsoGraphics?: readonly number[] } = {},
): ItemKind =>
  item(kind, {
    graphic,
    ...(more.alsoGraphics ? { alsoGraphics: more.alsoGraphics } : {}),
    ...(more.hue !== undefined ? { hue: more.hue } : {}),
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.weight !== undefined) thing.set('weight', more.weight);
    },
  });

const materials: ItemKind[] = [
  named('abyssal cloth', 1113350, 0x1767, { hue: 2075, alsoGraphics: [0x1765] }),
  named('wood pulp', 1113136, 0x103d),
  named('color fixative', 1112135, 0x182d, { hue: 473, weight: 1 }),
  named('crystal dust', 1112328, 0x4009, { hue: 2103 }),
  named('dry reeds', 1112248, 0x1bd5),
  named('softened reeds', 1112249, 0x4006),
  named('silver serpent venom', 1112173, 0x0e24, { hue: 1155 }),
  named('raw rotworm meat', 1031705, 0x2db9, { weight: 0.1 }),
];

/** The bowl of rotworm stew: food, eaten as any is (game/items/food.ts). */
const stew = item('bowl of rotworm stew', {
  graphic: 0x2dba,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1031706); // bowl of rotworm stew
    thing.set('weight', 2);
  },
  onUse(thing, by) {
    const spot = thing.spot;
    if (!thing.holder?.is(by) && (!spot || by.distanceTo(spot) > 1)) return by.tellCliloc(500446); // That is too far away.
    by.engine.service<Food>('food')?.eat(by, thing);
  },
});

/** The elixir of rebirth: a bonded pet's ghost brought back to life. */
const elixir = item('elixir of rebirth', {
  graphic: 0x24e2,
  hue: 0x48e,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112762); // elixir of rebirth
  },
  onUse(elixir, by) {
    const inPack = (): boolean => !!by.pack && elixir.exists && elixir.isWithin(by.pack);
    if (!inPack()) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
    by.tellCliloc(1112763); // Which pet do you wish to revive?
    by.pickThen((picked) => {
      if (!inPack()) return by.tellCliloc(1062334);
      const pet = picked?.being;
      if (!pet || pet.isPlayer || !pet.dead) return by.tellCliloc(1112764); // This may only be used to resurrect dead pets.
      if (pet.master === undefined) return by.tellCliloc(1112764);
      if (by.distanceTo(pet) > 2) return by.tellCliloc(501042); // Target is not close enough.
      if (by.dead) return by.tellCliloc(501040); // The resurrecter must be alive.
      const pets = by.engine.service<Pets>('pets');
      if (!pets?.resurrectPet(pet, by)) return by.tellCliloc(1112764);
      elixir.consume(1);
    });
  },
});

/** The recipe scroll Jaacar gives: the bowl of rotworm stew's. */
const ROTWORM_STEW = 500;

/** Jaacar's reward box, for "Bad Company": a wooden box of his colour holding the rotworm stew's recipe scroll. */
const jaacarBox = item('jaacar reward box', {
  name: 'Jaacar Reward Box',
  graphic: 0x09aa,
  hue: 1266,
  since: 'sa',
  onCreate(box: Thing) {
    box.add('recipe scroll', 1)?.set('recipe', ROTWORM_STEW);
  },
});

/** The Ter Mur style candelabra: unlit, and lit. */
const [UNLIT_CANDELABRA, LIT_CANDELABRA] = [0x4039, 0x40be];
const candelabra = item('ter mur style candelabra', {
  graphic: UNLIT_CANDELABRA,
  alsoGraphics: [LIT_CANDELABRA],
  everyOne: true,
  since: 'sa',
  onUse(light, by) {
    const where =
      light.holder ?? (light.spot ? { map: light.map ?? by.map, ...light.spot } : undefined);
    if (!where || by.distanceTo(where) > 2) return;
    const lit = light.graphic === LIT_CANDELABRA;
    light.engine.setGraphic(light, lit ? UNLIT_CANDELABRA : LIT_CANDELABRA);
    light.engine.soundAt(
      { map: where.map, x: where.x, y: where.y, z: where.z },
      lit ? 0x3be : 0x47,
    );
  },
});

export default [...materials, stew, elixir, jaacarBox, candelabra];
