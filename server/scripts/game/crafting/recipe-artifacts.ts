import { client, item } from '@uojs/server/scripting';
import { RECIPE_ARTIFACTS, dressRecipeArtifact } from './_recipe-artifacts.ts';
import { dressArtifact } from '../items/_artifacts.ts';
import { SPELLBOOK } from '../magic/spellbook.ts';

/**
 * What Mondain's Legacy's recipe scrolls teach that is a thing of its own,
 * from that expansion on (game/crafting/_recipes.ts lists them all; the
 * trades make them for one who has learnt how, game/crafting/crafting.ts):
 *
 * - The arms, armour and jewels, each made on the plain thing it is and
 *   given its name, colour and properties as it is made
 *   (game/crafting/_recipe-artifacts.ts). A coloured metal or leather then
 *   colours it as it colours anything made of it.
 * - Scrapper's Compendium, a scribe's: a mage's spellbook, empty, of 25 Spell
 *   Damage Increase, 10 Lower Mana Cost, Faster Casting 1 and Faster Cast
 *   Recovery 1.
 * - The hovering wisp, an alchemist's, of four captured essences: a thing to
 *   look at.
 *
 * The quivers are game/items/quivers-items.ts, the potions game/items/potions-items.ts,
 * the furniture and statues game/housing/elven-furniture.ts, the acid proof
 * rope game/features/ml-dungeons/items.ts.
 */
export default [
  ...RECIPE_ARTIFACTS.map((one) =>
    item(one.key, {
      graphic: one.graphic,
      since: 'ml',
      onCreate: (thing) => dressRecipeArtifact(thing, one),
    }),
  ),
  item('scrappers compendium', {
    graphic: client.spellbook,
    since: 'ml',
    ...SPELLBOOK,
    onCreate: (book) =>
      dressArtifact(book, {
        key: 'scrappers compendium',
        cliloc: 1072940, // Scrapper's Compendium
        graphic: client.spellbook,
        hues: [0x494],
        properties: { spellDamage: 25, lowerManaCost: 10, castSpeed: 1, castRecovery: 1 },
      }),
  }),
  item('hovering wisp', {
    graphic: 0x2100,
    since: 'ml',
    onCreate: (wisp) => wisp.set('cliloc', 1072881), // hovering wisp
  }),
];
