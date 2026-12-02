import { system, type Being, type Thing } from '@uojs/server/scripting';
import { RARE_FISH, TROPHY_PIECES, rareFish } from '../skills/_sea-fish.ts';

/**
 * The taxidermy kit and the trophies it makes, in every era.
 *
 * A carpenter of 90 (as learnt) uses the kit from the pack (1042594, then
 * 1042595) on the body of a brown bear, great hart, gorilla, orc, polar
 * bear or troll, or on a big fish; from Stygian Abyss on also a red herring
 * or a mud puppy; from High Seas on a rare or legendary fish, crab or
 * lobster (Publish 68, and Publish 68.3 for the crabs and lobsters). It takes
 * ten boards (1042598) and the kit (1042278, 1042602), and the fish too; a
 * body once visited is not again (1042596). It makes a trophy deed: who
 * caught the fish and its weight where it is twenty stones or more, and
 * when it was caught (1070857, 1070858).
 *
 * The deed is used in the house of which one is an owner or co-owner, by a
 * wall to the north or the west (facing one of them where both are,
 * 1042626 where neither), and hangs the trophy there; the fish of High Seas
 * as a marlin's or dragonfish's mount, a board, or a crab's or lobster's
 * mount, coloured as the fish was. An axe takes it down again, for its deed,
 * by its owner or whoever hung it (game/housing/addons.ts).
 *
 * Offered as "taxidermy".
 */

export interface Taxidermy {
  useKit(kit: Thing, by: Being): void;
  useDeed(deed: Thing, by: Being): void;
  chopped(by: Being, piece: Thing): void;
}

/** The trophies of before: what each is of, the look it hangs as facing north (west is seven on), and the deed's and the trophy's words. */
const TROPHIES: readonly {
  of: string;
  north: number;
  deed: number;
  addon: number;
  since?: 'sa';
}[] = [
  { of: 'brownbear', north: 0x1e60, deed: 1041093, addon: 1041107 },
  { of: 'greathart', north: 0x1e61, deed: 1041095, addon: 1041109 },
  { of: 'big fish', north: 0x1e62, deed: 1041096, addon: 1041110 },
  { of: 'gorilla', north: 0x1e63, deed: 1041091, addon: 1041105 },
  { of: 'orc', north: 0x1e64, deed: 1041090, addon: 1041104 },
  { of: 'polarbear', north: 0x1e65, deed: 1041094, addon: 1041108 },
  { of: 'troll', north: 0x1e66, deed: 1041092, addon: 1041106 },
  { of: 'red herring', north: 0x1e62, deed: 1113567, addon: 1113569, since: 'sa' },
  { of: 'mud puppy', north: 0x1e62, deed: 1113568, addon: 1113570, since: 'sa' },
];
const BOARDS = [0x1bd7, 0x1bd8];
const CORPSE = 0x2006;

export default system(
  'taxidermy',
  ({ engine, shard, provide, use }) => {
    const addons = () =>
      use<{
        fitProblem(
          by: Being,
          at: Required<{ map: number; x: number; y: number; z: number }>,
          wall?: { dx: number; dy: number },
        ): { problem: number } | { house: number };
        adopt(
          pieces: readonly Thing[],
          deed: string,
          house: number,
          by: Being | number,
          options: { answers: string; deedData?: Record<string, unknown> },
        ): void;
        takeOff(piece: Thing):
          | {
              deed: string;
              by: number;
              house: number;
              hue: number;
              deedData?: Record<string, unknown>;
            }
          | undefined;
        placedBy(piece: Thing): number | undefined;
      }>('addons');
    const houses = () => use<{ coOwns(who: Being, house: number): boolean }>('houses');

    /** The boards in a pack, however deep. */
    const boardsIn = (container: Thing | undefined, depth = 0): Thing[] =>
      depth > 16
        ? []
        : (container?.contents() ?? []).flatMap((thing) =>
            BOARDS.includes(thing.graphic)
              ? [thing]
              : thing.isContainer
                ? boardsIn(thing, depth + 1)
                : [],
          );
    const boards = (by: Being): Thing[] => boardsIn(by.pack);
    const boardCount = (by: Being): number => boards(by).reduce((sum, one) => sum + one.amount, 0);
    function spendBoards(by: Being, count: number): void {
      let left = count;
      for (const pile of boards(by)) {
        if (left <= 0) break;
        const take = Math.min(left, pile.amount);
        pile.consume(take);
        left -= take;
      }
    }

    function useKit(kit: Thing, by: Being): void {
      if (!by.pack || !kit.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (by.baseSkill('Carpentry') < 90) return by.tellCliloc(1042594); // You do not understand how to use this.
      by.tellCliloc(1042595); // Target the corpse to make a trophy out of.
      by.pickThen((picked) => {
        const target = picked?.thing;
        if (!target || !kit.exists) return;
        // From High Seas' Publish 88, a documented hunting permit makes a trophy of its kill (game/features/huntmaster/index.ts).
        if (target.kind === 'hunting permit' && engine.era.atLeast('hs'))
          return use<{ trophyFromPermit(kit: Thing, permit: Thing, by: Being): void }>(
            'huntmaster',
          )?.trophyFromPermit(kit, target, by);
        const corpse = target.graphic === CORPSE;
        const rare = engine.era.atLeast('hs') ? rareFish(target.kind) : undefined;
        const fishKind =
          target.kind === 'big fish' ||
          target.kind === 'red herring' ||
          target.kind === 'mud puppy';
        if (!corpse && !rare && !fishKind) return by.tellCliloc(1042600); // That is not a corpse!
        if (corpse && target.data['taxidermied']) return by.tellCliloc(1042596); // That corpse seems to have been visited by a taxidermist already.
        if (!by.pack || !kit.isWithin(by.pack)) return by.tellCliloc(1042001);
        if (by.baseSkill('Carpentry') < 90) return by.tellCliloc(1042603); // You would not understand how to use the kit.
        const of = corpse ? String(target.data['creature'] ?? '') : (target.kind ?? '');
        const old = TROPHIES.find(
          (one) => one.of === of && (one.since === undefined || engine.era.atLeast(one.since)),
        );
        if (!old && !rare?.trophy) return by.tellCliloc(1042599); // That does not look like something you want hanging on a wall.
        if (boardCount(by) < 10) return by.tellCliloc(1042598); // You do not have enough boards.
        spendBoards(by, 10);
        by.tellCliloc(1042278); // You review the corpse and find it worthy of a trophy.
        by.tellCliloc(1042602); // You use your kit up making the trophy.
        const fished = !corpse;
        const deed = by.give(rare ? 'fish trophy deed' : 'trophy deed', 1);
        if (deed) {
          deed.set('cliloc', rare ? rare.trophy!.deed : old!.deed);
          deed.set('trophy', rare ? rare.key : of);
          if (fished) {
            const weight = Math.trunc(Number(target.data['weight'] ?? target.weight));
            deed.set('fishWeight', weight);
            if (target.data['fisher']) deed.set('fisher', String(target.data['fisher']));
            if (typeof target.data['caught'] === 'number')
              deed.set('caught', target.data['caught']);
          }
        }
        if (fished) target.consume(1);
        else target.set('taxidermied', true);
        kit.consume(1);
        engine.announce('taxidermy.trophy', {
          ...engine.describe(by),
          trophy: rare ? rare.key : of,
        });
      });
    }

    /** A trophy's piece, in its look. */
    function mount(
      graphic: number,
      at: { map: number; x: number; y: number; z: number },
    ): Thing | undefined {
      const piece = shard.create('mounted trophy', at);
      // At the height of the floor it is hung on, upstairs as below.
      piece?.place(at);
      if (piece && piece.graphic !== graphic) engine.setGraphic(piece, graphic);
      return piece;
    }

    function useDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001);
      const house = engine.houseAt(by);
      if (!house || !(houses()?.coOwns(by, house.serial) ?? false)) return by.tellCliloc(502092); // You must be in your house to do this.
      let north = engine.wallAt({ map: by.map, x: by.x, y: by.y - 1, z: by.z });
      let west = engine.wallAt({ map: by.map, x: by.x - 1, y: by.y, z: by.z });
      if (north && west) {
        const facing = by.facing & 7;
        if (facing === 0 || facing === 4) west = false;
        else if (facing === 2 || facing === 6) north = false;
        else return by.tell('Turn to face the wall on which to hang this trophy.');
      }
      if (!north && !west) return by.tellCliloc(1042626); // The trophy must be placed next to a wall.
      const key = String(deed.data['trophy'] ?? '');
      const at = { map: by.map, x: by.x, y: by.y, z: by.z };
      const pieces: Thing[] = [];
      const rare = rareFish(key);
      const lines = (piece: Thing): void => {
        for (const field of ['fishWeight', 'fisher', 'caught', 'trophy'])
          if (deed.data[field] !== undefined) piece.set(field, deed.data[field]);
      };
      if (rare?.trophy) {
        for (const part of TROPHY_PIECES[rare.trophy.style][north ? 'north' : 'west']) {
          const piece = mount(part.graphic, { ...at, x: at.x + part.dx, y: at.y + part.dy });
          if (!piece) continue;
          piece.set('cliloc', rare.trophy.addon);
          if (part.coloured) piece.setHue(rare.hue);
          lines(piece);
          pieces.push(piece);
        }
      } else {
        const old = TROPHIES.find((one) => one.of === key);
        if (!old) return;
        const piece = mount(north ? old.north : old.north + 7, at);
        if (!piece) return;
        piece.set('cliloc', old.addon);
        lines(piece);
        pieces.push(piece);
      }
      if (pieces.length === 0) return;
      for (const piece of pieces) piece.setFixed(true);
      addons()?.adopt(pieces, deed.kind ?? 'trophy deed', house.serial, by, {
        answers: 'taxidermy',
        deedData: { ...deed.data },
      });
      deed.remove();
    }

    /** An axe on a trophy: its deed back, for its house's owner or whoever hung it. */
    function chopped(by: Being, piece: Thing): void {
      const house =
        engine.houseOf(piece) ??
        (piece.spot ? engine.houseAt({ map: piece.map ?? by.map, ...piece.spot }) : undefined);
      const hungBy = addons()?.placedBy(piece);
      if (!house || !((houses()?.coOwns(by, house.serial) ?? false) || hungBy === by.serial)) {
        by.tellCliloc(502092); // You must be in your house to do this.
        return;
      }
      const kept = addons()?.takeOff(piece);
      if (!kept) return;
      const deed = by.give(kept.deed, 1);
      if (deed && kept.deedData)
        for (const [key, value] of Object.entries(kept.deedData)) deed.set(key, value);
    }

    provide('taxidermy', { useKit, useDeed, chopped } satisfies Taxidermy);
  },
  'The taxidermy kit and the trophies it makes of beasts and fish, hung on a house wall and taken down with an axe.',
);

export const TROPHY_FISH = RARE_FISH.filter((fish) => fish.trophy !== undefined).map(
  (fish) => fish.key,
);
