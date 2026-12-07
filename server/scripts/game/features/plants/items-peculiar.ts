import { item, type Being, type Thing } from '@uojs/server/scripting';
import { seedName } from './_data.ts';

/**
 * What the peculiar plants give (game/features/plants/index.ts): the cocoa tree's
 * cocoa pulp (1080530), from Mondain's Legacy's Publish 55, which a cook
 * makes into cocoa butter and cocoa liquor; and the sugar canes' sack of
 * sugar (1080003), of the chocolatiers' recipes, which the sugar canes give
 * from Stygian Abyss's Publish 64; and the poppy patch's poppies dust
 * (1095223), Publish 57's "resource from an existing peculiar seed that will
 * identify any type of seed" (18 December 2008).
 *
 * Poppies dust comes with eight charges. Used from the pack, it asks what to
 * identify (500343): a seed not yet known for what it grows into is shown it,
 * the whole pile at once, for a charge; one already known is told so
 * (1114369). Aimed at another poppies dust, it pours its charges into that one
 * and is gone (1158448).
 */

const charges = (thing: Thing): number => Number(thing.data['charges'] ?? 0);

function useDust(dust: Thing, by: Being): void {
  if (!by.pack || !dust.isWithin(by.pack)) return by.tellCliloc(1042664); // You must have the object in your backpack to use it.
  if (charges(dust) <= 0) return by.tellCliloc(1019073); // This item is out of charges.
  by.tellCliloc(500343); // What do you wish to appraise and identify?
  by.pickThen(
    (picked) => {
      const target = picked?.thing;
      if (!target || !dust.exists || charges(dust) <= 0) return;
      if (!by.pack || !dust.isWithin(by.pack)) return by.tellCliloc(1042664); // You must have the object in your backpack to use it.
      if (!by.canReach(target)) return;
      if (target.madeAs === 'poppies dust' && target.serial !== dust.serial) {
        target.set('charges', charges(target) + charges(dust));
        dust.remove();
        return by.tellCliloc(1158448); // You combine the charges on the items.
      }
      if (target.madeAs !== 'seed') return;
      if (target.data['showType'] === true) return by.tellCliloc(1114369, undefined, { hue: 946 }); // This seed has already been identified.
      target.set('showType', true);
      target.rename(seedName(target.data['plantType'], target.data['plantHue'], true));
      dust.set('charges', charges(dust) - 1);
    },
    undefined,
    { ground: false },
  );
}

export default [
  item('cocoa pulp', {
    graphic: 0x0f7c,
    hue: 537,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1080530); // cocoa pulp
    },
  }),
  item('sack of sugar', {
    graphic: 0x1039,
    hue: 1121,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1080003); // Sack of sugar
      thing.set('weight', 1); // a stone, where a sack of flour's look is five
    },
  }),
  item('poppies dust', {
    graphic: 0x0c4d,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1095223); // poppies dust
      thing.set('weight', 1);
      if (thing.data['charges'] === undefined) thing.set('charges', 8);
    },
    onUse: useDust,
    tooltip: (thing) => [{ cliloc: 1060741, args: String(charges(thing)) }], // charges: ~1_val~
  }),
];
