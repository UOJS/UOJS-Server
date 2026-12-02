import { item, type ItemKind, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from './_artifacts.ts';
import { ITEM_SETS, type ItemSet, type SetPiece } from './_item-sets.ts';
import { dressQuiver } from './_quivers.ts';
import type { Quivers } from './quivers.ts';

/**
 * The pieces of Mondain's Legacy's item sets (game/items/_item-sets.ts
 * lists them, game/items/item-sets.ts says what a whole set does), from
 * that expansion on: each a thing of its own, made on the plain thing it is
 * (a piece of Greymist Armor leather arms, Swiftflight a bow) and given its
 * name, colour and properties as it is made.
 *
 * - The pieces of elven armour (Darkwood, Hunter's Garb, the Elven Leafweave)
 *   are for elves only ("Elves Only").
 * - Feathernock is a quiver, as an elven quiver is (game/items/quivers.ts).
 * - The virtue pieces are blessed, of the shrine's purple, and as lasting as
 *   artifacts are; their looks are their own, and no plain thing has them.
 *   The Cloak of Humility is its quest's (quests/cloak-of-humility.ts).
 * - The Darkwood pieces are a carpenter's, made of boards and one of the
 *   peerless bosses' leavings each (the trade's own recipes); of a coloured
 *   wood, its colour and what the set has of it (game/items/item-sets.ts).
 * - The virtue armour pieces come from the dungeons' virtue artifacts
 *   (game/features/virtue-artifacts/index.ts).
 * - From High Seas, Clean Up Britannia's sets (game/features/cleanup-britannia/index.ts):
 *   the replicas, of a hundred durability and taking no powder of fortifying;
 *   the Fisherman's, each piece adding to bait (`baitBonus`); the Virtuoso's,
 *   each piece used while the set is whole doubling a bard's mastery bonus
 *   for a minute (game/skills/masteries.ts); and the rest.
 */

function dress(thing: Thing, set: ItemSet, piece: SetPiece): void {
  dressArtifact(thing, { ...piece, hues: [piece.hue ?? 0] });
  thing.set('itemSet', set.key);
  if (piece.elfOnly) thing.set('elfOnly', true);
  if (piece.blessed) thing.set('blessed', true);
  if (piece.weight !== undefined) thing.set('weight', piece.weight);
  if (piece.noFortify) thing.set('noFortify', true);
  if (piece.baitBonus !== undefined) thing.set('baitBonus', piece.baitBonus);
  if (piece.sort === 'quiver') dressQuiver(thing, piece.key);
}

function kindOf(set: ItemSet, piece: SetPiece): ItemKind {
  const script: ItemScript = {
    graphic: piece.graphic,
    since: set.since ?? 'ml',
    onCreate: (thing) => dress(thing, set, piece),
  };
  // A look no plain thing has: its own armour's numbers, and its other way round.
  if (piece.armour) {
    script.armour = piece.armour.rating;
    script.material = piece.armour.material;
    if (piece.baseResists)
      script.resists = {
        physical: piece.baseResists['physical'] ?? 0,
        fire: piece.baseResists['fire'] ?? 0,
        cold: piece.baseResists['cold'] ?? 0,
        poison: piece.baseResists['poison'] ?? 0,
        energy: piece.baseResists['energy'] ?? 0,
      };
  }
  if (piece.alsoGraphics) script.alsoGraphics = piece.alsoGraphics;
  // A Virtuoso's piece, used while worn with its set whole, doubles a bard's mastery bonus for a minute (game/skills/masteries-items.ts).
  if (set.key === 'virtuoso') {
    script.onUse = (thing, by) =>
      by.engine
        .service<{ virtuoso(by: unknown, piece: unknown): void }>('masteries')
        ?.virtuoso(by, thing);
    script.tooltip = () => [{ cliloc: 1151571 }]; // Mastery Bonus Cooldown: 15 min.
  }
  if (piece.sort === 'quiver') {
    script.alsoGraphics = [0x3171];
    script.tooltip = (thing) => thing.engine.service<Quivers>('quivers')?.tooltip(thing) ?? [];
  }
  return item(piece.key, script);
}

export default ITEM_SETS.flatMap((set) =>
  set.pieces.filter((piece) => !piece.elsewhere).map((piece) => kindOf(set, piece)),
);
