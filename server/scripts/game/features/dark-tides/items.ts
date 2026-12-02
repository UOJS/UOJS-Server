import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { DarkTides } from './index.ts';

/**
 * The things of Dark Tides, the necromancer's quest (index.ts): what each does is the quest line's, which these hand
 * on to.
 *
 * - the magical teleporters by Mardoth, in Maabus's tomb and outside the
 *   Vault of Secrets, which lead where the quest is going;
 * - the pieces of Maabus's coffin, which Animate Dead wakes;
 * - the energy barrier of the Crystal Cave, and the unseen barrier of the
 *   Vault of Secrets, which the quest line keeps the wrong people from
 *   crossing;
 * - the box of scrolls in the Crystal Cave, with the Scroll of Calling among
 *   them;
 * - the Scroll of Abraxus and the Calling of Kronus;
 * - the Horn of Retreat Mardoth gives, and the Sanctuary Gate it opens;
 * - the moongate the paladin comes through.
 */

const darkTides = (who: Being): DarkTides | undefined =>
  who.engine.service<DarkTides>('dark-tides');

const teleporter = item('dark tides teleporter', {
  name: 'a magical teleporter',
  graphic: 0x1822,
  hue: 0x482,
  onStep: (thing, who) => darkTides(who)?.stepTeleporter(thing, who),
  onLook: () => ({ cliloc: 1049382 }), // a magical teleporter
});

/** One piece of the coffin: its graphic changes as Maabus rises from it and lies down again. */
const coffinPiece = item('maabus coffin component', {
  name: 'a coffin',
  graphic: 0x1c2b,
});

const caveBarrier = item('crystal cave barrier', {
  name: 'an energy barrier',
  graphic: 0x3967,
});

const vaultBarrier = item('vault of secrets barrier', {
  name: 'a barrier',
  graphic: 0x49e,
});

const scrollBox = item('kronus scroll box', {
  name: 'a metal box',
  graphic: 0x0e80,
  onUse: (thing, by) => darkTides(by)?.useScrollBox(thing, by),
});

const kronusScroll = item('kronus scroll', {
  name: 'Calling of Kronus',
  graphic: 0x227a,
  hue: 0x44e,
  onUse: (thing, by) => darkTides(by)?.useKronusScroll(thing, by),
  onLook: () => ({ cliloc: 1060149 }), // Calling of Kronus
});

const abraxusScroll = item('scroll of abraxus', {
  name: 'Scroll of Abraxus',
  graphic: 0x227b,
  onUse: (thing, by) => darkTides(by)?.useAbraxusScroll(thing, by),
  onLook: () => ({ cliloc: 1028827 }), // Scroll of Abraxus
});

const charges = (thing: Thing): number =>
  Math.max(0, Math.floor(Number(thing.data['charges'] ?? 0)));

const horn = item('dark tides horn', {
  name: 'Horn of Retreat',
  graphic: 0x0fc4,
  hue: 0x482,
  onCreate: (thing) => thing.set('charges', 10),
  onUse: (thing, by) => darkTides(by)?.useHorn(thing, by),
  onLook: () => ({ cliloc: 1049117 }), // Horn of Retreat
  tooltip: (thing) => [{ cliloc: 1060741, args: String(charges(thing)) }], // charges: ~1_val~
});

const hornGate = item('horn of retreat moongate', {
  name: 'Sanctuary Gate',
  graphic: 0x0f6c,
  passing: true,
  onStep: (thing, who) => darkTides(who)?.useHornGate(thing, who),
  onUse: (thing, by) => darkTides(by)?.useHornGate(thing, by),
  onLook: () => ({ cliloc: 1049114 }), // Sanctuary Gate
});

const paladinGate = item('summoned paladin moongate', {
  name: 'a moongate',
  graphic: 0x0f6c,
  hue: 0x482,
  passing: true,
});

export default [
  teleporter,
  coffinPiece,
  caveBarrier,
  vaultBarrier,
  scrollBox,
  kronusScroll,
  abraxusScroll,
  horn,
  hornGate,
  paladinGate,
];
