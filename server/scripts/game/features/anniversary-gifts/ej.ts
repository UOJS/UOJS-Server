import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { CAULDRON, HARP_SOUNDS, LAMPPOST, RELIEF_FACINGS, turnedLook } from './_data-ej.ts';
import { facingDialog, previews, windowKind } from '../../_ui/index.ts';

/**
 * What Endless Journey's anniversary gifts do (features/anniversary-gifts/items-ej.ts;
 * index.ts gives them):
 *
 * - The copper gifts, the silver plated tome and the opals turn between
 *   their looks from their menu (Rotate, 1151586): in one's pack, or locked
 *   down in a house its owner or a co-owner stands in (the tome "Can be
 *   turned in 4 directions").
 * - The silver plated lamppost is lit, as the one of four looks it was
 *   delivered as, and put out again, double-clicked from within two paces.
 * - The opal standing harp, double-clicked from within three paces, plays a
 *   note.
 * - The copper ship relief's deed, used from the pack, asks which way it
 *   faces (south or east) and where, in a house one owns or co-owns: two
 *   pieces either side of where it is aimed, named for the deed's ship, and
 *   antique if it was. The bubbling cauldron's deed asks where: its pot and
 *   its brew, of the deed's colour. Chopped by the house's owner or co-owner,
 *   or whoever placed it, each is its deed again, as it was (game/housing/addons.ts).
 *
 * Offered as "anniversary-gifts-ej".
 */

export interface AnniversaryGiftsEj {
  toggleLamp(lamp: Thing): void;
  playHarp(harp: Thing, by: Being): void;
  useReliefDeed(deed: Thing, by: Being): void;
  useCauldronDeed(deed: Thing, by: Being): void;
}

type Menu = { cliloc: number; range: number; run: () => void }[];
const ROTATE = 1151586;
const ANTIQUE_HUE = 2951;
const RELIEF_FACING_WINDOW = windowKind(0x7f47, import.meta.url, "the copper ship relief's facing");

/** Which way the copper ship relief is to face: South or East, in the client's words. */
const reliefFacingSheet = () =>
  facingDialog({
    kind: RELIEF_FACING_WINDOW,
    title: 'Copper Ship Relief',
    text: 'Which way shall it face?',
  });

previews(
  'copper ship relief facing',
  { 'south or east': () => reliefFacingSheet() },
  {
    description:
      "Endless Journey's copper ship relief deed, used from the pack: which way it faces.",
    file: import.meta.url,
  },
);

export default system(
  'anniversary-gifts-ej',
  ({ engine, shard, provide, use }) => {
    const houses = () => use<{ coOwns(who: Being, house: number): boolean }>('houses');
    const addons = () =>
      use<{
        fitProblem(
          by: Being,
          at: Required<Spot>,
          wall?: { dx: number; dy: number },
          raised?: number,
          anyFloor?: boolean,
        ): { problem: number } | { house: number };
        adopt(
          pieces: readonly Thing[],
          deed: string,
          house: number,
          by: Being | number,
          options: { answers: string; deedData?: Record<string, unknown> },
        ): void;
        takeOff(
          piece: Thing,
        ):
          | { deed: string; by: number; house: number; deedData?: Record<string, unknown> }
          | undefined;
        placedBy(piece: Thing): number | undefined;
      }>('addons');

    /** Whether someone may turn a thing: theirs in their pack, or in a house they own or co-own. */
    function mayTurn(viewer: Being, thing: Thing): boolean {
      if (viewer.pack && thing.isWithin(viewer.pack)) return true;
      const house = engine.houseOf(thing);
      return (
        house !== undefined && (viewer.isStaff || houses()?.coOwns(viewer, house.serial) === true)
      );
    }
    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (!viewer.isPlayer || turnedLook(thing.kind, thing.graphic) === undefined) return [];
      if (!mayTurn(viewer, thing)) return [];
      return [
        {
          cliloc: ROTATE,
          range: 2,
          run: () => {
            const to = thing.exists ? turnedLook(thing.kind, thing.graphic) : undefined;
            if (to !== undefined && mayTurn(viewer, thing)) engine.setGraphic(thing, to);
          },
        },
      ];
    }

    function toggleLamp(lamp: Thing): void {
      const lit = Number(lamp.data['litLook'] ?? LAMPPOST.lit[0]);
      const on = lamp.graphic === LAMPPOST.unlit;
      engine.setGraphic(lamp, on ? lit : LAMPPOST.unlit);
      lamp.set('lit', on || undefined);
    }

    function playHarp(_harp: Thing, by: Being): void {
      by.sound(HARP_SOUNDS[Math.floor(Math.random() * HARP_SOUNDS.length)]!);
    }

    /** Where in a house someone may place pieces, each spot: the house's serial, or nothing (and they are told why). */
    function fit(by: Being, spots: readonly Required<Spot>[]): number | undefined {
      let house: number | undefined;
      for (const spot of spots) {
        const found = addons()?.fitProblem(by, spot, undefined, 0, true);
        if (!found) return undefined;
        if ('problem' in found) {
          by.tellCliloc(found.problem);
          return undefined;
        }
        if (house !== undefined && found.house !== house) {
          by.tellCliloc(500269); // You cannot build that there.
          return undefined;
        }
        house = found.house;
      }
      return house;
    }
    const inPack = (deed: Thing, by: Being): boolean =>
      by.pack !== undefined && deed.isWithin(by.pack);

    function useReliefDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      reliefFacingSheet().showThen(by, (answer) => {
        const chosen = answer?.pressed;
        if (chosen === undefined || !deed.exists || !inPack(deed, by)) return;
        const pieces = RELIEF_FACINGS[chosen];
        by.tellCliloc(1062838); // Where would you like to place this decoration?
        by.pickThen((picked) => {
          const spot = picked?.spot ?? (picked?.thing?.spot ? { ...picked.thing.spot } : undefined);
          if (!spot || !deed.exists || !inPack(deed, by)) return;
          const z = spot.z ?? by.z;
          const spots = pieces.map((one) => ({
            map: by.map,
            x: spot.x + one.dx,
            y: spot.y + one.dy,
            z,
          }));
          const house = fit(by, spots);
          if (house === undefined) return;
          const antique = deed.data['antique'] === true;
          const made = spots.map((at, i) => {
            const piece = shard.create('copper ship relief', at);
            if (!piece) return undefined;
            piece.place(at);
            engine.setGraphic(piece, pieces[i]!.graphic);
            piece.set('giftName', deed.data['giftName']);
            if (antique) {
              piece.set('antique', true);
              piece.setHue(ANTIQUE_HUE);
            }
            return piece;
          });
          if (made.some((one) => !one)) return void made.forEach((one) => one?.remove());
          addons()?.adopt(made as Thing[], 'copper ship relief deed', house, by, {
            answers: 'anniversary-gifts-ej',
            deedData: { giftName: deed.data['giftName'], ...(antique ? { antique: true } : {}) },
          });
          deed.remove();
        });
      });
    }

    function useCauldronDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      by.tellCliloc(1062838); // Where would you like to place this decoration?
      by.pickThen((picked) => {
        const spot = picked?.spot ?? (picked?.thing?.spot ? { ...picked.thing.spot } : undefined);
        if (!spot || !deed.exists || !inPack(deed, by)) return;
        const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? by.z };
        const house = fit(by, [at]);
        if (house === undefined) return;
        const hue = Number(deed.data['cauldronHue'] ?? deed.hue);
        const pot = shard.create('silver plated bubbling cauldron', at);
        const brew = shard.create('silver plated bubbling cauldron', at);
        if (!pot || !brew) return void (pot?.remove(), brew?.remove());
        engine.setGraphic(pot, CAULDRON.pot);
        engine.setGraphic(brew, CAULDRON.brew);
        brew.setHue(hue);
        addons()?.adopt([pot, brew], 'silver plated bubbling cauldron deed', house, by, {
          answers: 'anniversary-gifts-ej',
          deedData: { cauldronHue: hue },
        });
        deed.remove();
      });
    }

    /** An axe on a relief or a cauldron: its deed back, as it was, for its house's owner or co-owner or whoever placed it. */
    function chopped(by: Being, piece: Thing): void {
      const house = engine.houseOf(piece);
      if (!(
        (house && houses()?.coOwns(by, house.serial)) ||
        addons()?.placedBy(piece) === by.serial
      ))
        return by.tellCliloc(502092); // You must be in your house to do this.
      const kept = addons()?.takeOff(piece);
      if (!kept) return;
      const deed = by.give(kept.deed, 1);
      for (const [key, value] of Object.entries(kept.deedData ?? {})) deed?.set(key, value);
      if (deed && typeof kept.deedData?.['cauldronHue'] === 'number')
        deed.setHue(kept.deedData['cauldronHue']);
      if (deed && kept.deedData?.['antique'] === true) deed.setHue(ANTIQUE_HUE);
    }

    provide('anniversary-gifts-ej', {
      toggleLamp,
      playHarp,
      useReliefDeed,
      useCauldronDeed,
      chopped,
      thingMenu,
    } satisfies AnniversaryGiftsEj & Record<string, unknown>);
  },
  {
    about:
      "What Endless Journey's 22nd, 23rd and 24th anniversary gifts do: the copper, tome and opal gifts turned, the lamppost lit, the harp played, the ship relief and bubbling cauldron placed in a house from their deeds.",
    since: 'ej',
  },
);
