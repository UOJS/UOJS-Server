import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { TreasuresOfTokuno } from '../features/treasures-of-tokuno/index.ts';

/**
 * The two artifacts Mondain's Legacy's quests give, from that expansion on
 * (game/quests/britannia.ts):
 *
 * - The Amulet of Righteousness, Natalie's for "Guilty": a silver necklace,
 *   blessed, of a stone's weight, with a hundred uses. Used in its owner's
 *   pack, it asks for someone within twelve paces and calls a bolt of
 *   lightning down on them, a use the less: a sight that harms nobody. With
 *   none left, "This item is out of charges." Away from the pack, "This item
 *   must be in your backpack to be used."
 * - Bleach, the end of "Unfading Memories": pigments of no colour, blessed,
 *   with ten uses, that take the colour from an artifact or a thing of a
 *   coloured material as the Pigments of Tokuno colour one
 *   (game/features/treasures-of-tokuno/index.ts).
 */

const SILVER_NECKLACE = 0x1f08;
const PIGMENTS = 0x0eff;
const AMULET_USES = 100;
const BLEACH_USES = 10;
const AMULET_REACH = 12;

const usesOf = (thing: Thing): number => Number(thing.data['uses'] ?? 0);

function callLightning(amulet: Thing, by: Being): void {
  if (!by.pack || !amulet.isWithin(by.pack)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
  by.pickThen(
    (picked) => {
      const target = picked?.being;
      if (!target || !amulet.exists) return;
      if (by.map !== target.map || by.distanceTo(target) > AMULET_REACH || !by.lineTo(target))
        return by.tellCliloc(500446); // That is too far away.
      if (usesOf(amulet) <= 0) return by.tellCliloc(1042544); // This item is out of charges.
      target.lightning();
      amulet.set('uses', usesOf(amulet) - 1);
    },
    undefined,
    { ground: false },
  );
}

export default [
  item('amulet of righteousness', {
    graphic: SILVER_NECKLACE,
    since: 'ml',
    onCreate: (thing) => {
      thing.set('cliloc', 1075313); // Amulet of Righteousness
      thing.set('artifact', true);
      thing.set('blessed', true);
      thing.set('weight', 1);
      if (thing.data['uses'] === undefined) thing.set('uses', AMULET_USES);
    },
    onLook: () => ({ cliloc: 1075313 }),
    onUse: callLightning,
    tooltip: (thing) => [{ cliloc: 1060584, args: String(usesOf(thing)) }], // uses remaining: ~1_val~
  }),
  item('bleach', {
    graphic: PIGMENTS,
    since: 'ml',
    onCreate: (thing) => {
      thing.set('cliloc', 1075375); // Bleach
      thing.set('artifact', true);
      thing.set('blessed', true);
      if (thing.data['uses'] === undefined) thing.set('uses', BLEACH_USES);
    },
    onLook: () => ({ cliloc: 1075375 }),
    onUse: (thing, by) =>
      by.engine.service<TreasuresOfTokuno>('treasures-of-tokuno')?.usePigments(thing, by),
    tooltip: (thing) => [{ cliloc: 1060584, args: String(usesOf(thing)) }], // uses remaining: ~1_val~
  }),
];
