import { item, type Being, type Thing } from '@uojs/server/scripting';
import { GATES } from '../world/public-moongates.ts';

/**
 * An enchanted sextant, which the new players' quests give (Dark Tides,
 * Uzeraan's Turmoil) to find the way to a bank: used, it says over itself
 * which way the nearest public moongate lies and which way the nearest bank.
 *
 * Far off (over 300 tiles) it names the direction of a town; nearer, the
 * direction of the gate or the bank; within five tiles, that it is beside
 * it. It knows the banks of Trammel, Felucca and Malas, Trammel's Haven's
 * being the Haven of before's until Mondain's Legacy and New Haven's from it;
 * in Ilshenar its magic fails, and elsewhere it finds nothing. The moongates
 * are the public moongates' own, those standing in the world's era.
 */

const TRAMMEL_BANKS: readonly (readonly [number, number])[] = [
  [652, 820],
  [1813, 2825],
  [3734, 2149],
  [2503, 552],
  [3764, 1317],
  [587, 2146],
  [1655, 1606],
  [1425, 1690],
  [4471, 1156],
  [1317, 3773],
  [2881, 684],
  [2731, 2192],
  [2880, 3472],
  [1897, 2684],
  [5346, 74],
  [5275, 3977],
  [5669, 3131],
];
const FELUCCA_BANKS: readonly (readonly [number, number])[] = [
  [652, 820],
  [1813, 2825],
  [3734, 2149],
  [2503, 552],
  [3764, 1317],
  [3695, 2511],
  [587, 2146],
  [1655, 1606],
  [1425, 1690],
  [4471, 1156],
  [1317, 3773],
  [2881, 684],
  [2731, 2192],
  [2880, 3472],
  [1897, 2684],
  [5346, 74],
  [5275, 3977],
  [5669, 3131],
];
const MALAS_BANKS: readonly (readonly [number, number])[] = [
  [996, 519],
  [2048, 1345],
];
/** Haven's bank on Trammel: the Haven of before's, and New Haven's (the middle of its bank). */
const HAVEN_BANK = [3620, 2617] as const;
const NEW_HAVEN_BANK = [3485, 2572] as const;
const BANKS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: FELUCCA_BANKS,
  1: TRAMMEL_BANKS,
  3: MALAS_BANKS,
};
const ILSHENAR = 2;
const LONG = 300;
const SHORT = 5;
const LABEL_HUE = 0x482;
const BANK_HUE = 0x5aa;

/** The direction from one spot to another: 0 is north, and round by the east to 7. */
export function directionTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const rx = (dx - dy) * 44;
  const ry = (dx + dy) * 44;
  const ax = Math.abs(rx);
  const ay = Math.abs(ry);
  if ((ay >> 1) - ax >= 0) return ry > 0 ? 3 : 7;
  if ((ax >> 1) - ay >= 0) return rx > 0 ? 1 : 5;
  if (rx >= 0 && ry >= 0) return 2;
  if (rx >= 0 && ry < 0) return 0;
  if (rx < 0 && ry < 0) return 6;
  return 4;
}

/** The nearest of some places, as the crow flies, and how far. */
function nearest(
  from: Being,
  places: readonly (readonly [number, number])[],
): { x: number; y: number; distance: number } | undefined {
  let best: { x: number; y: number; distance: number } | undefined;
  for (const [x, y] of places) {
    const distance = Math.hypot(x - from.x, y - from.y);
    if (!best || distance < best.distance) best = { x, y, distance };
  }
  return best;
}

function use(sextant: Thing, by: Being): void {
  const at = sextant.holder ?? sextant.spot;
  if (!at || by.distanceTo(at) > 2) return by.tellCliloc(1019045, by); // I can't reach that.
  if (by.map === ILSHENAR) return by.tellCliloc(1061684, sextant, { hue: LABEL_HUE }); // The magic of the sextant fails...
  // Trammel's, Felucca's and Malas's gates: on Tokuno it finds none.
  const standing =
    by.engine
      .service<{ gates(): readonly { map: number; towns: readonly { x: number; y: number }[] }[] }>(
        'public-moongates',
      )
      ?.gates() ?? GATES;
  const gates =
    standing
      .find((one) => one.map === by.map && one.map <= 3)
      ?.towns.map((town) => [town.x, town.y] as const) ?? [];
  const gate = nearest(by, gates);
  // The sextant fails to find a Moongate nearby. / A moongate is * from here / There is a Moongate * of here. / You are next to a Moongate at the moment.
  const moonMessage = !gate
    ? 1048021
    : gate.distance > LONG
      ? 1046449 + directionTo(by, gate)
      : gate.distance > SHORT
        ? 1048010 + directionTo(by, gate)
        : 1048018;
  by.tellCliloc(moonMessage, sextant, { hue: LABEL_HUE });
  const banks =
    by.map === 1
      ? [...TRAMMEL_BANKS, by.engine.era.atLeast('ml') ? NEW_HAVEN_BANK : HAVEN_BANK]
      : (BANKS[by.map] ?? []);
  const bank = nearest(by, banks);
  // The sextant fails to find a Bank nearby. / A town is * from here / There is a city Bank * of here. / You are next to a Bank at the moment.
  const bankMessage = !bank
    ? 1048020
    : bank.distance > LONG
      ? 1046462 + directionTo(by, bank)
      : bank.distance > SHORT
        ? 1048002 + directionTo(by, bank)
        : 1048019;
  by.tellCliloc(bankMessage, sextant, { hue: BANK_HUE });
}

export default item('enchanted sextant', {
  name: 'an enchanted sextant',
  graphic: 0x1058,
  onUse: use,
  onLook: () => ({ cliloc: 1046226 }), // an enchanted sextant
});
