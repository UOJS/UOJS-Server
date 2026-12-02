import {
  item,
  type Being,
  type ItemKind,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';

/**
 * Bulk order deeds (game/features/bulk-orders/index.ts), and the clothing bless
 * deed a tailor's order may bring: used on a piece of clothing worn or
 * carried, it blesses it, so that it stays with its owner when they die.
 *
 * A deed is blessed, and a stone in weight; its tooltip says what it asks
 * (exceptional, a material), how many to make, and how many of each thing
 * are made.
 */
interface Orders {
  useDeed(deed: Thing, by: Being): void;
  deedTooltip(deed: Thing): TooltipLine[];
}
const orders = (of: Being | Thing): Orders | undefined => of.engine.service<Orders>('bulk-orders');
const deed = (kind: string): ItemKind =>
  item(kind, {
    graphic: 0x14ef,
    alsoGraphics: [0x2258],
    onCreate(made) {
      made.set('blessed', true);
      made.set('weight', 1);
    },
    onUse: (made, by) => orders(by)?.useDeed(made, by),
    tooltip: (made) => orders(made)?.deedTooltip(made) ?? [],
  });
const small = deed('small bulk order');
const large = deed('large bulk order');

const blessDeed = item('clothing bless deed', {
  name: 'a clothing bless deed',
  graphic: 0x14f0,
  onUse(deed, by) {
    if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    by.tellCliloc(1005018); // What would you like to bless? (Clothes Only)
    by.pickThen(
      (picked) => {
        const thing = picked?.thing;
        if (!thing || !deed.exists) return;
        if (!thing.holder?.is(by)) return by.tellCliloc(500509); // You cannot bless that object
        if (thing.arms || thing.wornOn === undefined || thing.isContainer)
          return by.tellCliloc(1045113); // You can only bless clothing!
        if (thing.data['blessed'] === true) return by.tellCliloc(1045113);
        // A cursed thing, and from High Seas a Prized one (Publish 86), cannot be blessed.
        const prized = (thing.data['properties'] as Record<string, unknown> | undefined)?.[
          'prized'
        ];
        if (thing.data['cursed'] === true || (by.engine.era.atLeast('hs') && prized))
          return by.tellCliloc(1045114); // You can not bless that item
        thing.set('blessed', true);
        by.tellCliloc(1010026); // You bless the item....
        deed.consume(1);
      },
      undefined,
      { ground: false },
    );
  },
});

export default [small, large, blessDeed];
