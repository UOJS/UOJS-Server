import { item, type ItemKind } from '@uojs/server/scripting';
import { POTIONS, type Potions } from './potions.ts';

/**
 * The potions, each a kind of its own on the graphic its family shares (a
 * heal potion's bottle is yellow whatever its strength). Double-clicked, it
 * is drunk, or lit if it is an explosion potion: game/items/potions.ts
 * says what each does. Mondain's Legacy's three, which alchemists make from a
 * recipe scroll (the darkglow and parasitic poisons, and invisibility), are
 * of their own colours and named by the client's words for them.
 */
const potions: ItemKind[] = Object.entries(POTIONS).map(([name, potion]) =>
  item(name, {
    ...(potion.cliloc === undefined ? { name } : {}),
    graphic: potion.graphic,
    ...(potion.since ? { since: potion.since } : {}),
    ...(potion.cliloc !== undefined || potion.hue !== undefined
      ? {
          onCreate(thing) {
            if (potion.cliloc !== undefined) thing.set('cliloc', potion.cliloc);
            if (potion.hue !== undefined) thing.setHue(potion.hue);
          },
        }
      : {}),
    onUse(thing, by) {
      by.engine.service<Potions>('potions')?.drink(by, thing);
    },
  }),
);

export default potions;
