import { item, system, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { collectionOfBox, collectionOfRep } from '../collections/_data.ts';
import { writeCheck } from '../../economy/bank-check.ts';

/**
 * The Deluxe Starter Pack (1158368), from Endless Journey: the Ultima
 * Store's (Publish 99, 5 April 2018), to be had here from staff as the other
 * store items are (made by name, "[add deluxe starter pack" or the API's
 * POST /api/items/create `kind`). A token; used from the pack, it is spent
 * and gives, as Publish 99 lists them ("All items are account and shard
 * bound": each says Account Bound, 1155526, and Shard Bound, 1155536, and is
 * of no use to another account, 1151920):
 *
 * - **A Runic Atlas** ("pre-loaded with recall runes to Britannia's Vaults,
 *   Banks, and Points of Interest") and **a Runic Hunter's Atlas** (1158355:
 *   "allows recalling to a variety of hunting grounds friendly to the
 *   training adventurer, complete with location descriptions and tips",
 *   and takes no runes of its own, 1158336). No source gives where their
 *   runes lead, so both come without runes: the first is a runic atlas as
 *   any other, the second holds none.
 * - **A full complement of full spellbooks**: Magery's sixty-four,
 *   Necromancy's seventeen, Chivalry's ten and Mysticism's sixteen spells
 *   written in, and the books of Bushido and Ninjitsu, which hold theirs.
 * - **A Deluxe Journeyman's Armor token** (1158372): used, "A Bag of
 *   Journeyman's Armor" (1158370), the gargish set for a gargoyle and the
 *   other for anyone else (game/items/_item-sets.ts has their numbers).
 * - **A Community Collection Point Award token** (1158363), worth 500,000
 *   points (1158366): used, it asks for a collection's donation box or a
 *   section of the Britain Library, and gives its user so many of that
 *   collection's points (1158364), and is spent.
 * - **A Dungeon Point Award token** (1158362): used, 100 of Blackthorn's
 *   points (1158359), 1,000 Dungeon Crystal Points of Despise (1153423) and
 *   1,000 of the Void Pool of Covetous's (1158361), and is spent.
 * - **100,000 gold** "into your currency account" (game/economy/account-gold.ts), or
 *   where account gold is not in use a bank check for it in the bank box.
 *
 * Left out: the Token of Skill Alacrity ("an increased rate of skill gain
 * for an entire week" for its user and their party): no source says how
 * much the rate is. Publish 99's later "Adjusted gold available in the
 * Deluxe Starter pack token" says no new sum, so the list's 100,000 stands.
 *
 * Told: `starter-pack.redeemed` (the character, `account`).
 */

export interface StarterPack {
  redeem(token: Thing, by: Being): boolean;
  useArmourToken(token: Thing, by: Being): boolean;
  useCollectionToken(token: Thing, by: Being): void;
  /** Gives a Community Collection Point Award token's points to a collection by its box or representative: whether it was spent. */
  awardCollection(token: Thing, by: Being, at: Being | Thing): boolean;
  useDungeonToken(token: Thing, by: Being): boolean;
}

const TOKEN = 0x2aaa;
export const STARTER_GOLD = 100_000;
export const COLLECTION_POINTS = 500_000;
export const DUNGEON_POINTS = { blackthorn: 100, despise: 1000, covetous: 1000 } as const;
/** The spells written in each full spellbook: Magery's, Necromancy's, Chivalry's, Mysticism's. */
const BOOKS: readonly (readonly [kind: string, spells: readonly number[]])[] = [
  ['spellbook', range(1, 64)],
  ['necromancer spellbook', range(101, 117)],
  ['book of chivalry', range(201, 210)],
  ['book of bushido', []],
  ['book of ninjitsu', []],
  ['mysticism book', range(678, 693)],
];
function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const pack = (thing: Thing): StarterPack | undefined =>
  thing.engine.service<StarterPack>('starter-pack');

const token = (key: string, cliloc: number, use: (token: Thing, by: Being) => void): ItemKind =>
  item(key, {
    graphic: TOKEN,
    since: 'ej',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
    },
    onUse: use,
  });

const kinds: ItemKind[] = [
  token('deluxe starter pack', 1158368, (t, by) => void pack(t)?.redeem(t, by)),
  token('deluxe journeymans armor token', 1158372, (t, by) => void pack(t)?.useArmourToken(t, by)),
  item('community collection point award token', {
    graphic: TOKEN,
    since: 'ej',
    onCreate(thing) {
      thing.set('cliloc', 1158363); // Community Collection Point Award Token (Account-Bound)
      thing.set('points', COLLECTION_POINTS);
    },
    onUse: (t, by) => pack(t)?.useCollectionToken(t, by),
    // To redeem this token visit the Vesper Museum, Moonglow Zoo, or Britain Library collection of your choice. ...
    tooltip: (t) => [
      { cliloc: 1158366, args: String(Number(t.data['points'] ?? COLLECTION_POINTS)) },
    ],
  }),
  token('dungeon point award token', 1158362, (t, by) => void pack(t)?.useDungeonToken(t, by)),
];

const starterPack = system(
  'starter-pack',
  ({ engine, provide, use, forbid }) => {
    /** Binds a thing to an account and the shard, as everything of the pack is. */
    function bind(thing: Thing, account: string): void {
      thing.set('account', account);
      thing.set('accountBound', true);
      thing.set('shardBound', true);
    }
    const boundAway = (thing: Thing, by: Being): boolean =>
      thing.data['accountBound'] === true &&
      typeof thing.data['account'] === 'string' &&
      thing.data['account'] !== by.account &&
      !by.isStaff;
    /** Whether a token may be used: carried, and of their account. */
    function usable(t: Thing, by: Being): boolean {
      if (!by.pack || !t.isWithin(by.pack)) {
        by.tellCliloc(1062334); // This item must be in your backpack to be used.
        return false;
      }
      if (boundAway(t, by)) {
        by.tellCliloc(1158367); // This account bound item can only be used by the account it was redeemed on.
        return false;
      }
      return true;
    }
    /** Into the pack, or the bank box where the pack is full. */
    function give(by: Being, kind: string): Thing | undefined {
      return (
        (by.pack?.fits(TOKEN, 1) ? by.pack.add(kind, 1, { apart: true }) : undefined) ??
        by.bankBox.add(kind, 1, { apart: true })
      );
    }

    function redeem(t: Thing, by: Being): boolean {
      if (!usable(t, by) || by.account === undefined) return false;
      const account = by.account;
      const made: Thing[] = [];
      const atlas = give(by, 'runic atlas');
      if (atlas) made.push(atlas);
      const hunters = give(by, 'runic atlas');
      if (hunters) {
        hunters.set('cliloc', 1158355); // Runic Hunter's Atlas
        hunters.set('takesNoRunes', true);
        made.push(hunters);
      }
      for (const [kind, spells] of BOOKS) {
        const book = give(by, kind);
        if (!book) continue;
        if (spells.length > 0) engine.setSpells(book, spells);
        book.set('blessed', true);
        made.push(book);
      }
      for (const kind of [
        'deluxe journeymans armor token',
        'community collection point award token',
        'dungeon point award token',
      ]) {
        const one = give(by, kind);
        if (one) made.push(one);
      }
      for (const one of made) bind(one, account);
      const gold = use<{ deposit(who: Being, amount: number, why: string): boolean }>(
        'account-gold',
      );
      if (!gold?.deposit(by, STARTER_GOLD, 'deluxe starter pack')) {
        const check = writeCheck(by.bankBox, STARTER_GOLD);
        if (check) bind(check, account);
      }
      t.remove();
      engine.announce('starter-pack.redeemed', { ...engine.describe(by), account });
      return true;
    }

    function useArmourToken(t: Thing, by: Being): boolean {
      if (!usable(t, by) || by.account === undefined) return false;
      const sets = use<{ give(to: Being, set: string, piece?: string): Thing[] }>('item-sets');
      const bag = give(by, 'bag');
      if (!sets || !bag) return false;
      bag.set('cliloc', 1158370); // A Bag of Journeyman's Armor
      bind(bag, by.account);
      for (const piece of sets.give(
        by,
        by.race === 'gargoyle' ? 'gargish journeyman' : 'journeyman',
      )) {
        bind(piece, by.account);
        piece.putIn(bag);
      }
      t.remove();
      return true;
    }

    function useCollectionToken(t: Thing, by: Being): void {
      if (!usable(t, by)) return;
      by.pickThen((picked) => {
        const at = picked?.being ?? picked?.thing;
        if (!at || !t.exists || by.gone) return;
        awardCollection(t, by, at);
      });
    }
    function awardCollection(t: Thing, by: Being, at: Being | Thing): boolean {
      if (!usable(t, by)) return false;
      const def =
        'graphic' in at
          ? collectionOfBox(at.kind)
          : at.isPlayer
            ? undefined
            : collectionOfRep(at.kind ?? '');
      if (!def) {
        by.tellCliloc(1158366, undefined, {
          args: String(Number(t.data['points'] ?? COLLECTION_POINTS)),
        }); // To redeem this token visit ...
        return false;
      }
      const where =
        'graphic' in at
          ? at.spot && at.map !== undefined && !at.holder
            ? { map: at.map, ...at.spot }
            : undefined
          : at;
      if (!where || by.distanceTo(where) > 3) {
        by.tellCliloc(500446); // That is too far away.
        return false;
      }
      const points = Number(t.data['points'] ?? COLLECTION_POINTS);
      use<{ addPlayerPoints(who: Being, key: string, points: number): void }>(
        'collections',
      )?.addPlayerPoints(by, def.key, points);
      by.tellCliloc(1158364, undefined, { args: String(points) }); // You have been awarded ~1_val~ community collection points! ...
      t.remove();
      engine.announce('starter-pack.collection-points', {
        ...engine.describe(by),
        collection: def.key,
        points,
      });
      return true;
    }

    function useDungeonToken(t: Thing, by: Being): boolean {
      if (!usable(t, by)) return false;
      type Points = { addPoints(who: Being, amount: number): number };
      const blackthorn = use<Points>('blackthorn-dungeon');
      const despise = use<Points>('despise');
      const covetous = use<Points>('void-pool');
      if (blackthorn) {
        const total = blackthorn.addPoints(by, DUNGEON_POINTS.blackthorn);
        by.tellCliloc(1158359, undefined, { args: `${DUNGEON_POINTS.blackthorn}\t${total}` }); // You have been awarded ~1_VAL~ Blackthorn Turnin points. Your total is now ~2_val~.
      }
      if (despise) {
        despise.addPoints(by, DUNGEON_POINTS.despise);
        by.tellCliloc(1153423, undefined, { args: String(DUNGEON_POINTS.despise) }); // You have gained ~1_AMT~ Dungeon Crystal Points of Despise.
      }
      if (covetous) {
        const total = covetous.addPoints(by, DUNGEON_POINTS.covetous);
        by.tellCliloc(1158361, undefined, { args: `${DUNGEON_POINTS.covetous}\t${total}` }); // You have been awarded ~1_val~ Covetous points. Your total is ~2_val~.
      }
      t.remove();
      return true;
    }

    // What is bound to an account is of no use to another, nor given or traded to one.
    const refused = (by: Being): string => {
      by.tellCliloc(1151920); // This item is Account Bound, you are not permitted to take this action.
      return ' ';
    };
    const boundWithin = (thing: Thing, to: Being): boolean =>
      boundAway(thing, to) || thing.contents().some((one) => boundWithin(one, to));
    forbid('use', (by, thing) =>
      thing.data['accountBound'] === true && boundAway(thing, by) ? refused(by) : undefined,
    );
    forbid('equip', (by, thing) => (boundAway(thing, by) ? refused(by) : undefined));
    forbid('trade', (by, { to, thing }) =>
      thing && to.isPlayer && boundWithin(thing, to) ? refused(by) : undefined,
    );
    forbid('put', (by, { thing, into }) =>
      !('graphic' in into) && into.isPlayer && boundWithin(thing, into) ? refused(by) : undefined,
    );

    provide('starter-pack', {
      redeem,
      useArmourToken,
      useCollectionToken,
      awardCollection,
      useDungeonToken,
    } satisfies StarterPack);
  },
  {
    since: 'ej',
    about:
      "Endless Journey's Deluxe Starter Pack (Publish 99), from staff: the runic atlases, six full spellbooks, the Journeyman's Armor, the collection and dungeon point tokens and 100,000 gold, all bound to the account and shard.",
  },
);

export default [...kinds, starterPack];
