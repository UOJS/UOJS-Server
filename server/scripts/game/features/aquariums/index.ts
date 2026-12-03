import { system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { Sheet, facingDialog, previews, windowKind } from '../../_ui/index.ts';
import type { Addons } from '../../housing/addons.ts';
import type { Beverages } from '../../items/beverages.ts';
import type { Houses } from '../../housing/houses.ts';
import {
  AQUARIUM_RECIPE_PRICES,
  DEAD_FISH,
  DECORATIONS,
  EVALUATION_SECONDS,
  FISH_HUES,
  FOOD,
  GASP_SECONDS,
  HATCHLINGS,
  MOST_ITEMS,
  VACATION_DAYS,
  WATER,
  ancientCatch,
  aquariumTypeOf,
  creatureOf,
  foodWords,
  mostLive,
  netCatch,
  newFood,
  newWater,
  nextFood,
  nextWater,
  rewardOf,
  waterWords,
  type AquariumType,
  type Tending,
} from './_data.ts';

/**
 * The aquariums: Mondain's Legacy's (sold by fishermen, north or east) and,
 * from Endless Journey (Publish 106, 17 September 2019), the elegant
 * aquariums a grandmaster carpenter makes of the fisherman's recipes (small,
 * wall mounted and large: "Small Aquarium (~375k GP): 20 Wood, 2 Workable
 * Glass, 5 Sand, 1 Live Rock", the wall's 50, 4, 10 and 3, the large's 100,
 * 8, 20 and 5) and the ancient creatures caught with the ancient aquarium net
 * that an ancient SOS's chest holds, with live rock (game/skills/fishing.ts).
 *
 * - **A tank** is placed from its deed in a house its user owns or co-owns,
 *   as an add-on is (game/housing/addons.ts); chopped by the house's owner or whoever
 *   placed it, it is its deed again. From High Seas (Publish 80's moving
 *   barrels: "it is no longer necessary to remove the fish") the deed keeps
 *   the tank as it was, creatures and all; before it what was in it is left
 *   on the floor.
 * - **What is in it**: thirty things at most, creatures and decorations
 *   ("The maximum contents of the aquarium is 30"). A creature is dropped on
 *   it alive, or in its fish bowl (the bowl comes back); a decoration is one
 *   of the tank's rewards. Its co-owners (and staff) look in it and take
 *   things out ("Examine Aquarium"): a creature into an empty bowl in the
 *   pack (1074511), or gasping into the pack (1074512).
 * - **Food and water**: each has five states (food dead, starving, hungry,
 *   full and overfed; water dead, dying, unhealthy, healthy and strong).
 *   Aquarium food and pitchers of water (a unit each) are given it; its
 *   tooltip says what was given, what keeps it as it is and what would make it
 *   better. Every other day its states are reckoned: given less than keeps
 *   it, a state worse; as much as improves it, a state better; and the next
 *   needs are drawn. Short of full food and strong water, it keeps fewer live
 *   creatures (thirty less the shortfall to the power 1.75).
 * - **The days between**: kept full and strong, a new creature may hatch (a
 *   time in two hundred for each live one: brine shrimp, coral, a full moon
 *   fish, a sea horse or a flake fish, a time in twenty of a rare colour and
 *   half the rest of another); a time in a hundred one dies ("An unfortunate
 *   accident..."); and any beyond what it may keep die.
 * - **Its events** ("The tank looks healthier today", and the rest) wait to
 *   be viewed, one at a time; **a reward** waits after each reckoning with a
 *   live creature in it: one of nine decorations, the more creatures the
 *   further down the list.
 * - **An aquarium flake sphere** dropped on it keeps it seven days as it is
 *   (1074428), its days going by in place of its reckonings; it may be
 *   cancelled.
 * - **A creature out of water**, neither in a tank nor a bowl, gasps for
 *   five minutes (1074507) and dies.
 * - **The aquarium fishing net** is cast into water within six tiles:
 *   with Fishing under 10 the creatures are too quick (1074487) and the net is
 *   kept; otherwise a creature by the fisher's skill (_data.ts), into an
 *   empty fish bowl in the pack (1074489), else into the pack, where it
 *   flops about and dies (1074490). **The ancient net** brings up the ancient
 *   creatures from 50 Fishing, the Common from 50, Uncommon 80, Rare 100,
 *   Exceedingly Rare 105 and Exotic 115, each tier half as likely as the one
 *   below it.
 *
 * Staff have a tank's menu's GM entries (add food or water, reckon it now,
 * fill its food and water), and `POST /api/world/aquarium` (reckon, feed,
 * water, fill, vacation, empty). Told: aquariums.placed, .evaluated,
 * .reward, .caught, .hatched and .died.
 *
 * Not followed from the reference servers: the ancient net drawing evenly
 * from every creature its fisher has opened (an expert's Exotic catch likelier
 * than a Common one); a "very unusual" creature that stops being so once
 * dead. Left out: the aquarium book's text (the fisherman's "new aquarium
 * book" is a plain book), and the Mondain's Legacy registration check.
 */

/** What this system offers under the name "aquariums". */
export interface Aquariums {
  useDeed(deed: Thing, by: Being): void;
  examine(piece: Thing, by: Being): void;
  receive(piece: Thing, given: Thing, by: Being): boolean;
  tooltip(piece: Thing): readonly TooltipLine[];
  /** A creature has come into the world out of water: it gasps. */
  caught(fish: Thing): void;
  fishTooltip(fish: Thing): readonly TooltipLine[];
  intoBowl(bowl: Thing, given: Thing, by: Being): boolean;
  bowlTooltip(bowl: Thing): readonly TooltipLine[];
  useNet(net: Thing, by: Being): void;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  /** Asked by game/housing/addons.ts: a tank chopped, and the house it stands in falling. */
  chopped(by: Being, piece: Thing): void;
  falling(pieces: readonly Thing[], by: number): Record<string, unknown> | void;
  /** Reckons a tank now, as its day comes. */
  evaluate(piece: Thing): void;
  stateOf(piece: Thing): Tank | undefined;
  status(): unknown;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
}

/** One thing in a tank. */
export interface Held {
  kind: string;
  graphic: number;
  hue: number;
  dead?: boolean;
}
/** A tank, as its first piece keeps it. */
export interface Tank {
  deed: string;
  food: Tending;
  water: Tending;
  vacation: number;
  events: number[];
  reward: boolean;
  evaluateDay: boolean;
  /** When it is next reckoned, in milliseconds of the game's clock. */
  next: number;
  held: Held[];
}

const TANK = 'aquarium';
const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
const isCreature = (held: Held): boolean => creatureOf(held.kind) !== undefined;
const live = (tank: Tank): number => tank.held.filter((one) => isCreature(one) && !one.dead).length;
const dead = (tank: Tank): number => tank.held.filter((one) => isCreature(one) && one.dead).length;
/** "Very unusual": a creature of a look beyond the first twenty's. */
const unusual = (held: { graphic: number }): boolean => held.graphic > 0x3b0f;

// ---- the windows ---------------------------------------------------------------------------

const VIEW_WINDOW = windowKind(0x7f49, import.meta.url, 'what is in an aquarium');
const FACING_WINDOW = windowKind(0x7f4a, import.meta.url, "an aquarium's facing");

/** One thing in a tank as its window shows it: its picture, its name and what is said of it. */
export interface HeldView {
  graphic: number;
  hue: number;
  name: number;
  words: number;
}

/** What is in a tank, as its window shows it, and whether the one looking may take things out. */
export interface AquariumView {
  held: readonly HeldView[];
  access: boolean;
}

/**
 * What is said of an aquarium creature, in its tank's window and its tooltip alike: very unusual by
 * its look, else of unusual colour if it has any hue at all (its kind's own too), else plain; dead or alive.
 */
export function creatureWords(dead: boolean, graphic: number, hue: number | undefined): number {
  if (unusual({ graphic })) return dead ? 1074424 : 1074422; // A very unusual [dead/live] aquarium creature
  if (hue) return dead ? 1074425 : 1074423; // A [dead/live] aquarium creature of unusual color
  return dead ? 1073623 : 1073622; // A [dead/live] aquarium creature
}

/** A thing in a tank as its window shows it: a creature dead or alive, of a colour or very unusual, or a decoration. */
export function heldView(held: Held): HeldView {
  const creature = creatureOf(held.kind);
  const name =
    creature?.cliloc ?? DECORATIONS.find((one) => one.key === held.kind)?.cliloc ?? 1073634;
  const words = creature ? creatureWords(held.dead === true, held.graphic, held.hue) : 1073634; // An aquarium decoration
  return { graphic: held.dead ? DEAD_FISH : held.graphic, hue: held.hue, name, words };
}

/**
 * An aquarium's window, as the game sends it: 350 by 323 on 0xE10, one thing
 * to a page the client turns, its picture, its place ("2/5"), its name and
 * what is said of it, and Remove for one who may take it out; or "The
 * aquarium is empty."
 */
function aquariumSheet(view: AquariumView): Sheet<{ remove: number }> {
  const sheet = new Sheet<{ remove: number }>({
    width: 350,
    height: 323,
    frame: 0,
    kind: VIEW_WINDOW,
  }).panel(0, 0, 350, 323, 0xe10);
  if (view.held.length === 0) sheet.text(20, 140, 'The aquarium is empty.', 0x481);
  view.held.forEach((held, i) => {
    sheet
      .page(i + 1)
      .item(150, 80, held.graphic, { hue: held.hue })
      .text(20, 195, `${i + 1}/${view.held.length}`, 0x481)
      .cliloc(20, 217, 250, 20, held.name, 0x7fff)
      .cliloc(20, 239, 315, 20, held.words, 0x7fff);
    if (view.access)
      sheet
        .button(235, 200, { remove: i }, [0x845, 0x846])
        .cliloc(260, 198, 60, 26, 1073838, 0x7fff); // Remove
    if (i + 1 < view.held.length) sheet.turn(195, 280, i + 2, [0xfa5, 0xfa7]);
    if (i > 0) sheet.turn(45, 280, i, [0xfae, 0xfaf]);
  });
  return sheet;
}

/** The client's words for the ways a tank may face. */
const WAY_WORDS: Readonly<Record<string, number>> = {
  North: 1075389,
  East: 1075387,
  South: 1075386,
  West: 1075390,
};

/** Which way a tank is to face, its ways by their place in its list. */
const facingSheet = (type: AquariumType) =>
  facingDialog<number>({
    kind: FACING_WINDOW,
    text: 'Which way should it face?',
    facings: type.facings.map((one, i) => ({
      value: i,
      label: WAY_WORDS[one.name] !== undefined ? { cliloc: WAY_WORDS[one.name]! } : one.name,
    })),
  });

const sampleHeld: readonly Held[] = [
  { kind: 'minoc blue fish', graphic: 0x3afe, hue: 0 },
  { kind: 'minoc blue fish', graphic: 0x3afe, hue: 0x8a, dead: true },
  { kind: 'fish bones', graphic: 0x3b0c, hue: 0 },
];
previews(
  'aquarium',
  {
    empty: () => aquariumSheet({ held: [], access: true }),
    'its owner looks in': () => aquariumSheet({ held: sampleHeld.map(heldView), access: true }),
    'another looks in': () => aquariumSheet({ held: sampleHeld.map(heldView), access: false }),
  },
  {
    description:
      "An aquarium's Examine, from Mondain's Legacy: what is in it, one to a page, and Remove for its co-owners.",
    file: import.meta.url,
  },
);
previews(
  'aquarium facing',
  { 'south or east': () => facingSheet(aquariumTypeOf('wall mounted aquarium deed')!) },
  {
    description:
      "Endless Journey's wall mounted and large elegant aquariums' deeds: which way it faces.",
    file: import.meta.url,
  },
);

export default system(
  'aquariums',
  ({ engine, shard, store, provide, use, every, after }) => {
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;
    const ml = (): boolean => engine.era.atLeast('ml');
    const addons = (): Addons | undefined => use<Addons>('addons');
    const emit = (type: string, data: Record<string, unknown>): void => shard.emit(type, data);

    const tankOf = (piece: Thing): { head: Thing; tank: Tank } | undefined => {
      const head = addons()
        ?.piecesOf(piece)
        .find((one) => one.data[TANK] !== undefined);
      const tank = head?.data[TANK] as Tank | undefined;
      return head && tank ? { head, tank } : undefined;
    };
    const keep = (head: Thing, tank: Tank): void => head.set(TANK, { ...tank });
    const tanksKept = (): number[] => store.get<number[]>('tanks') ?? [];
    const remember = (serial: number): void =>
      store.set('tanks', [...new Set([...tanksKept(), serial])]);
    const forget = (serial: number): void =>
      store.set(
        'tanks',
        tanksKept().filter((one) => one !== serial),
      );

    /** Its co-owners and staff may feed it and take from it. */
    function hasAccess(by: Being, piece: Thing): boolean {
      if (by.isStaff) return true;
      const house = piece.spot
        ? engine.houseAt({ map: piece.map ?? by.map, ...piece.spot })
        : undefined;
      return house !== undefined && (use<Houses>('houses')?.coOwns(by, house.serial) ?? false);
    }
    const near = (piece: Thing, by: Being, range = 2): boolean =>
      piece.spot !== undefined &&
      piece.map === by.map &&
      by.distanceTo({ map: by.map, ...piece.spot }) <= range;

    // ---- placing and taking up --------------------------------------------------------------------------

    function newTank(deed: string): Tank {
      return {
        deed,
        food: newFood(Math.random(), Math.random()),
        water: newWater(Math.random()),
        vacation: 0,
        events: [],
        reward: false,
        evaluateDay: false,
        next: clock() + EVALUATION_SECONDS * 1000,
        held: [],
      };
    }

    function useDeed(deed: Thing, by: Being): void {
      const type = aquariumTypeOf(deed.kind);
      if (!type || !ml()) return;
      if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (type.facings.length === 1) return place(deed, by, type, 0);
      facingSheet(type).showThen(by, (answer) => {
        const chosen = answer?.pressed;
        if (chosen !== undefined && deed.exists) place(deed, by, type, chosen);
      });
    }

    function place(deed: Thing, by: Being, type: AquariumType, facing: number): void {
      const parts = type.facings[facing]?.parts ?? [];
      by.pickThen((picked) => {
        const spot = picked?.spot;
        const fit = addons();
        if (!spot || !deed.exists || !fit) return;
        if (!deed.holder?.is(by)) return by.tellCliloc(1042001);
        const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
        let house: number | undefined;
        for (const part of parts) {
          const found = fit.fitProblem(
            by,
            { map: by.map, x: spot.x + part.dx, y: spot.y + part.dy, z },
            undefined,
            0,
            true,
          );
          if ('problem' in found) return by.tellCliloc(found.problem);
          if (house !== undefined && found.house !== house) return by.tellCliloc(500269); // You cannot build that there.
          house = found.house;
        }
        if (house === undefined) return;
        const made: Thing[] = [];
        for (const part of parts) {
          const at = { map: by.map, x: spot.x + part.dx, y: spot.y + part.dy, z };
          const piece = shard.create('aquarium piece', at);
          if (!piece) {
            for (const done of made) done.remove();
            return by.tellCliloc(500269);
          }
          // Made on the ground, then put on the floor it was aimed at.
          piece.place(at);
          engine.setGraphic(piece, part.graphic);
          piece.set('cliloc', type.since === 'ej' ? type.cliloc : 1125918);
          made.push(piece);
        }
        const head = made[0]!;
        // A deed that kept its tank (from High Seas) gives it back as it was.
        const kept = deed.data['tank'] as Tank | undefined;
        const tank: Tank = kept ? { ...kept, deed: type.deed } : newTank(type.deed);
        if (kept) tank.next = clock() + EVALUATION_SECONDS * 1000;
        head.set(TANK, tank);
        fit.adopt(made, type.deed, house, by, { answers: 'aquariums' });
        remember(head.serial);
        deed.consume(1);
        emit('placed', {
          ...engine.describe(by),
          aquarium: type.deed.replace(/ deed$/, ''),
          house,
        });
      }, 'Where would you place it?');
    }

    /** Takes a tank up for its deed: what it held kept with it from High Seas, else left on the floor. */
    function takeUp(head: Thing, tank: Tank, into: (deed: string) => Thing | undefined): void {
      const at = head.spot && head.map !== undefined ? { map: head.map, ...head.spot } : undefined;
      const keeps = engine.era.atLeast('hs');
      if (!keeps && at)
        for (const held of tank.held) makeHeld(held, (what) => shard.create(what, at));
      forget(head.serial);
      addons()?.takeOff(head);
      const deed = into(tank.deed);
      if (deed && keeps) deed.set('tank', { ...tank, events: [], reward: false });
    }

    function chopped(by: Being, piece: Thing): void {
      const found = tankOf(piece);
      if (!found) return;
      const house = piece.spot
        ? engine.houseAt({ map: piece.map ?? by.map, ...piece.spot })
        : undefined;
      const owner = house !== undefined && (use<Houses>('houses')?.owns(by, house.serial) ?? false);
      if (!owner && addons()?.placedBy(piece) !== by.serial && !by.isStaff)
        return by.tellCliloc(1113134); // You can only redeed items in your own house!
      engine.soundAt({ map: by.map, ...(piece.spot ?? { x: by.x, y: by.y, z: by.z }) }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      takeUp(found.head, found.tank, (deed) => by.give(deed, 1));
    }

    function falling(pieces: readonly Thing[]): Record<string, unknown> | void {
      const head = pieces.find((one) => one.data[TANK] !== undefined);
      const tank = head?.data[TANK] as Tank | undefined;
      if (!head || !tank) return;
      forget(head.serial);
      if (engine.era.atLeast('hs')) return { tank: { ...tank, events: [], reward: false } };
      const at = head.spot && head.map !== undefined ? { map: head.map, ...head.spot } : undefined;
      if (at) for (const held of tank.held) makeHeld(held, (what) => shard.create(what, at));
    }

    // ---- what is in it --------------------------------------------------------------------------------

    /** A thing in a tank made a thing again, by a maker of things (into a pack, onto the floor). */
    function makeHeld(held: Held, make: (what: string) => Thing | undefined): Thing | undefined {
      const thing = make(held.kind);
      if (!thing) return undefined;
      if (thing.graphic !== held.graphic) engine.setGraphic(thing, held.graphic);
      if (held.hue !== thing.hue) thing.setHue(held.hue);
      if (held.dead) killFish(thing);
      return thing;
    }
    const heldOf = (thing: Thing): Held => ({
      kind: thing.kind ?? '',
      graphic: thing.graphic,
      hue: thing.hue,
      ...(thing.data['dead'] === true ? { dead: true } : {}),
    });

    function addCreature(head: Thing, tank: Tank, held: Held, by?: Being): boolean {
      const most = mostLive(tank.food.state, tank.water.state);
      if (tank.held.length >= MOST_ITEMS || live(tank) >= most || held.dead) {
        by?.tellCliloc(1073633); // The aquarium cannot hold the creature.
        return false;
      }
      keep(head, { ...tank, held: [...tank.held, held] });
      by?.tellCliloc(1073632, undefined, { args: `#${creatureOf(held.kind)?.cliloc ?? 0}` }); // You add the following creature to your aquarium: ~1_FISH~
      return true;
    }

    function receive(piece: Thing, given: Thing, by: Being): boolean {
      const found = tankOf(piece);
      if (!found) return false;
      const { head, tank } = found;
      if (!hasAccess(by, piece)) {
        by.tellCliloc(1073821); // You do not have access to that item for use with the aquarium.
        return false;
      }
      if (tank.vacation > 0) {
        by.tellCliloc(1074427); // The aquarium is in vacation mode.
        return false;
      }
      // A creature in its bowl: the bowl comes back empty.
      if (given.kind === 'fish bowl') {
        const inBowl = given.data['fish'] as Held | undefined;
        if (!inBowl || !addCreature(head, tank, inBowl, by)) return false;
        given.set('fish', undefined);
        by.sound(0x42);
        return false;
      }
      if (creatureOf(given.kind)) {
        if (!addCreature(head, tank, heldOf(given), by)) return false;
        stopGasping(given);
        by.sound(0x42);
        return true;
      }
      if (given.kind === 'aquarium flake sphere') {
        keep(head, { ...tank, vacation: VACATION_DAYS });
        by.tellCliloc(1074428, undefined, { args: String(VACATION_DAYS) }); // The aquarium will be in vacation mode for ~1_DAYS~ days
        return true;
      }
      if (given.kind === 'aquarium food') {
        keep(head, { ...tank, food: { ...tank.food, added: tank.food.added + 1 } });
        by.tellCliloc(1074259, undefined, { args: '1' }); // ~1_NUM~ unit(s) of food have been added to the aquarium.
        by.sound(0x42);
        return true;
      }
      const drink = use<Beverages>('beverages')?.stateOf(given);
      if (drink) {
        pourWater(head, tank, given, by);
        return false;
      }
      if (DECORATIONS.some((one) => one.key === given.kind)) {
        if (tank.held.length >= MOST_ITEMS) {
          by.tellCliloc(1073636); // The decoration will not fit in the aquarium.
          return false;
        }
        keep(head, { ...tank, held: [...tank.held, heldOf(given)] });
        by.tellCliloc(1073635, undefined, {
          args: `#${Number(given.data['cliloc'] ?? given.label)}`,
        }); // You add the following decoration to your aquarium: ~1_NAME~
        by.sound(0x42);
        return true;
      }
      by.tellCliloc(1073822); // The aquarium cannot hold that item.
      return false;
    }

    function pourWater(head: Thing, tank: Tank, vessel: Thing, by: Being): boolean {
      const drinks = use<Beverages>('beverages');
      const state = drinks?.stateOf(vessel);
      if (!drinks || !state || state.drink !== 'water' || state.quantity <= 0) {
        by.tellCliloc(500840); // Can't pour that in there.
        return false;
      }
      drinks.fill(vessel, state.quantity > 1 ? 'water' : undefined, state.quantity - 1);
      keep(head, { ...tank, water: { ...tank.water, added: tank.water.added + 1 } });
      by.sound(0x4e);
      by.tellCliloc(1074260, undefined, { args: '1' }); // ~1_NUM~ unit(s) of water have been added to the aquarium.
      return true;
    }
    // A pitcher poured onto a tank from its own menu.
    use<Beverages>('beverages')?.onPour((by, vessel, into) => {
      const found = tankOf(into);
      if (!found || into.kind !== 'aquarium piece') return false;
      if (!hasAccess(by, into)) {
        by.tellCliloc(1073821);
        return true;
      }
      pourWater(found.head, found.tank, vessel, by);
      return true;
    });

    function takeOut(head: Thing, at: number, by: Being): boolean {
      const tank = head.data[TANK] as Tank | undefined;
      const held = tank?.held[at];
      if (!tank || !held) return false;
      if (isCreature(held)) {
        const bowl = emptyBowl(by);
        if (bowl && !held.dead) {
          bowl.set('fish', held);
          by.tellCliloc(1074511); // You put the creature into a fish bowl.
        } else {
          const made = by.pack
            ? makeHeld(held, (what) => by.pack!.add(what, 1, { apart: true }))
            : undefined;
          if (!made) {
            by.tellCliloc(1074514); // You have no place to put it.
            return false;
          }
          by.tellCliloc(1074512); // You put the gasping creature into your pack.
        }
      } else {
        const made = by.pack
          ? makeHeld(held, (what) => by.pack!.add(what, 1, { apart: true }))
          : undefined;
        if (!made) {
          by.tellCliloc(1074514); // You have no place to put it.
          return false;
        }
        by.tellCliloc(1074513); // You put the item into your pack.
      }
      keep(head, { ...tank, held: tank.held.filter((_, i) => i !== at) });
      return true;
    }

    // ---- looking at it ---------------------------------------------------------------------------------

    function examine(piece: Thing, by: Being): void {
      const found = tankOf(piece);
      if (!found || !by.isPlayer) return;
      if (!near(piece, by)) return void by.tellCliloc(1019045); // I can't reach that.
      by.sound(0x5a4);
      show(found.head, by, hasAccess(by, piece));
    }

    function show(head: Thing, by: Being, access: boolean): void {
      const tank = head.data[TANK] as Tank | undefined;
      if (!tank) return;
      const view: AquariumView = { held: tank.held.map(heldView), access };
      aquariumSheet(view).showThen(by, (answer) => {
        if (!answer || !head.exists) return;
        if (!near(head, by, 3) || !hasAccess(by, head)) return;
        if (takeOut(head, answer.pressed.remove, by)) show(head, by, true);
      });
    }

    function tooltip(piece: Thing): readonly TooltipLine[] {
      const tank = tankOf(piece)?.tank;
      if (!tank) return [];
      const lines: TooltipLine[] = [];
      if (tank.vacation > 0) lines.push({ cliloc: 1074430, args: String(tank.vacation) }); // Vacation days left: ~1_DAYS
      if (tank.events.length > 0) lines.push({ cliloc: 1074426, args: String(tank.events.length) }); // ~1_NUM~ event(s) to view!
      if (tank.reward) lines.push({ cliloc: 1074362 }); // A reward is available!
      lines.push({
        cliloc: 1074247, // Live Creatures: ~1_NUM~ / ~2_MAX~
        args: `${live(tank)}\t${mostLive(tank.food.state, tank.water.state)}`,
      });
      if (dead(tank) > 0) lines.push({ cliloc: 1074248, args: String(dead(tank)) }); // Dead Creatures: ~1_NUM~
      const decorations = tank.held.length - live(tank) - dead(tank);
      if (decorations > 0) lines.push({ cliloc: 1074249, args: String(decorations) }); // Decorations: ~1_NUM~
      lines.push({ cliloc: 1074250, args: `#${foodWords(tank.food.state)}` }); // Food state: ~1_STATE~
      lines.push({ cliloc: 1074251, args: `#${waterWords(tank.water.state)}` }); // Water state: ~1_STATE~
      const { food, water } = tank;
      if (food.state === FOOD.dead)
        lines.push({ cliloc: 1074577, args: `${food.added}\t${food.improve}` });
      else if (food.state === FOOD.overfed)
        lines.push({ cliloc: 1074577, args: `${food.added}\t${food.maintain}` });
      else
        lines.push({ cliloc: 1074253, args: `${food.added}\t${food.maintain}\t${food.improve}` }); // Food Added: ~1_CUR~ Feed: ~2_NEED~ Improve: ~3_GROW~
      if (water.state === WATER.dead)
        lines.push({ cliloc: 1074578, args: `${water.added}\t${water.improve}` });
      else if (water.state === WATER.strong)
        lines.push({ cliloc: 1074578, args: `${water.added}\t${water.maintain}` });
      else
        lines.push({
          cliloc: 1074254,
          args: `${water.added}\t${water.maintain}\t${water.improve}`,
        }); // Water Added: ~1_CUR~ Maintain: ~2_NEED~ Improve: ~3_GROW~
      return lines;
    }

    // ---- the reckoning -------------------------------------------------------------------------------

    function kill(tank: Tank, count: number): Tank {
      let held = [...tank.held];
      const events = [...tank.events];
      for (let n = 0; n < count; n++) {
        const living = held.flatMap((one, i) => (isCreature(one) && !one.dead ? [i] : []));
        if (living.length === 0) break;
        const at = pick(living);
        held = held.map((one, i) => (i === at ? { ...one, dead: true } : one));
        events.push(1074366); // An unfortunate accident has left a creature floating upside-down.  It is starting to smell.
      }
      return { ...tank, held, events };
    }

    function evaluate(piece: Thing): void {
      const found = tankOf(piece);
      if (!found) return;
      const { head } = found;
      let tank: Tank = { ...found.tank, next: clock() + EVALUATION_SECONDS * 1000 };
      const before = live(tank);
      if (tank.vacation > 0) tank.vacation -= 1;
      else if (tank.evaluateDay) {
        const events: number[] = [];
        const { food, water } = tank;
        if (
          (food.added < food.maintain && food.state !== FOOD.overfed && food.state !== FOOD.dead) ||
          (food.added >= food.improve && food.state === FOOD.full)
        )
          events.push(1074368); // The tank looks worse than it did yesterday.
        if (
          (food.added >= food.improve && food.state !== FOOD.full && food.state !== FOOD.overfed) ||
          (food.added < food.maintain && food.state === FOOD.overfed)
        )
          events.push(1074367); // The tank looks healthier today.
        if (water.added < water.maintain && water.state !== WATER.dead) events.push(1074370); // This tank can use more water.
        if (water.added >= water.improve && water.state !== WATER.strong) events.push(1074369); // The water looks clearer today.
        tank = {
          ...tank,
          events,
          food: nextFood(food, Math.random()),
          water: nextWater(water, Math.random()),
          reward: tank.reward || live(tank) > 0,
        };
      } else {
        const most = mostLive(tank.food.state, tank.water.state);
        const optimal = tank.food.state === FOOD.full && tank.water.state === WATER.strong;
        if (
          optimal &&
          live(tank) < most &&
          tank.held.length < MOST_ITEMS &&
          Math.random() < 0.005 * live(tank)
        ) {
          const born = pick(HATCHLINGS);
          const hue =
            Math.random() < 0.05
              ? pick(FISH_HUES)
              : Math.random() < 0.5
                ? 0x100 + random(0x3e5 - 0x100 + 1)
                : 0;
          const graphic = born.graphics ? pick(born.graphics) : born.graphic;
          tank = {
            ...tank,
            held: [...tank.held, { kind: born.key, graphic, hue }],
            events: [...tank.events, born.message],
          };
          emit('hatched', { aquarium: head.serial, creature: born.key });
        }
        if (live(tank) < most) {
          if (Math.random() < 0.01) tank = kill(tank, 1);
        } else tank = kill(tank, live(tank) - most);
      }
      tank.evaluateDay = !tank.evaluateDay;
      keep(head, tank);
      if (live(tank) < before) emit('died', { aquarium: head.serial, count: before - live(tank) });
      emit('evaluated', {
        aquarium: head.serial,
        food: tank.food.state,
        water: tank.water.state,
        live: live(tank),
      });
    }

    function tick(): void {
      for (const serial of tanksKept()) {
        const head = shard.thing(serial);
        const tank = head?.data[TANK] as Tank | undefined;
        if (!head?.exists || !tank) {
          forget(serial);
          continue;
        }
        if (tank.next <= clock()) evaluate(head);
      }
      gaspTick();
    }
    every(30, tick);

    function giveReward(head: Thing, by: Being): void {
      const tank = head.data[TANK] as Tank | undefined;
      if (!tank?.reward) return;
      const reward = rewardOf(live(tank), Math.random());
      const made = by.pack?.add(reward.key, 1, { apart: true });
      if (!made) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      by.tellCliloc(1074360, undefined, { args: `#${reward.cliloc}` }); // You receive a reward: ~1_REWARD~
      by.sound(0x5a3);
      keep(head, { ...tank, reward: false });
      emit('reward', { ...engine.describe(by), aquarium: head.serial, reward: reward.key });
    }

    function viewEvent(head: Thing, by: Being): void {
      const tank = head.data[TANK] as Tank | undefined;
      const event = tank?.events[0];
      if (!tank || event === undefined) return;
      by.tellCliloc(event);
      if (event === 1074366) by.sound(0x5a2);
      keep(head, { ...tank, events: tank.events.slice(1) });
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (
        thing.kind === 'fish bowl' &&
        thing.data['fish'] &&
        viewer.pack &&
        thing.isWithin(viewer.pack)
      )
        return [{ cliloc: 6242, range: 3, run: () => outOfBowl(thing, viewer) }]; // Remove creature
      if (thing.kind !== 'aquarium piece' || viewer.dead) return [];
      const found = tankOf(thing);
      if (!found) return [];
      const { head, tank } = found;
      const menu: { cliloc: number; range: number; run: () => void }[] = [
        { cliloc: 6235, range: 2, run: () => examine(thing, viewer) }, // Examine Aquarium
      ];
      if (hasAccess(viewer, thing)) {
        if (tank.reward) menu.push({ cliloc: 6237, range: 2, run: () => giveReward(head, viewer) }); // Collect Reward
        if (tank.events.length > 0)
          menu.push({ cliloc: 6239, range: 2, run: () => viewEvent(head, viewer) }); // View events
        if (tank.vacation > 0)
          menu.push({
            cliloc: 6240, // Cancel vacation mode
            range: 2,
            run: () => {
              const now = head.data[TANK] as Tank | undefined;
              if (!now) return;
              keep(head, { ...now, vacation: 0 });
              viewer.tellCliloc(1074429); // Vacation mode has been cancelled.
            },
          });
      }
      if (viewer.isStaff) {
        const change = (to: (tank: Tank) => Tank) => () => {
          const now = head.data[TANK] as Tank | undefined;
          if (now) keep(head, to(now));
        };
        menu.push(
          {
            cliloc: 6231,
            range: 12,
            run: change((t) => ({ ...t, food: { ...t.food, added: t.food.added + 1 } })),
          }, // GM Add Food
          {
            cliloc: 6232,
            range: 12,
            run: change((t) => ({ ...t, water: { ...t.water, added: t.water.added + 1 } })),
          }, // GM Add Water
          { cliloc: 6233, range: 12, run: () => evaluate(head) }, // GM Force Evaluate
          { cliloc: 6234, range: 12, run: () => show(head, viewer, true) }, // GM Open Container
          {
            cliloc: 6236, // GM Fill Food and Water
            range: 12,
            run: change((t) => ({
              ...t,
              food: { ...t.food, added: t.food.maintain },
              water: { ...t.water, added: t.water.maintain },
            })),
          },
        );
      }
      return menu;
    }

    // ---- creatures out of water, and bowls ----------------------------------------------------------

    const gasping = (): number[] => store.get<number[]>('gasping') ?? [];
    function caught(fish: Thing): void {
      if (fish.data['dead'] === true) return;
      fish.set('gaspsUntil', clock() + GASP_SECONDS * 1000);
      store.set('gasping', [...new Set([...gasping(), fish.serial])]);
    }
    function stopGasping(fish: Thing): void {
      fish.set('gaspsUntil', undefined);
      store.set(
        'gasping',
        gasping().filter((one) => one !== fish.serial),
      );
    }
    function killFish(fish: Thing): void {
      fish.set('dead', true);
      fish.set('gaspsUntil', undefined);
      engine.setGraphic(fish, DEAD_FISH);
      store.set(
        'gasping',
        gasping().filter((one) => one !== fish.serial),
      );
    }
    function gaspTick(): void {
      const left: number[] = [];
      for (const serial of gasping()) {
        const fish = shard.thing(serial);
        const until = Number(fish?.data['gaspsUntil'] ?? 0);
        if (!fish?.exists || !until || fish.data['dead'] === true) continue;
        if (until <= clock()) {
          killFish(fish);
          continue;
        }
        left.push(serial);
      }
      if (left.length > 0) store.set('gasping', left);
      else store.delete('gasping');
    }

    function fishTooltip(fish: Thing): readonly TooltipLine[] {
      const isDead = fish.data['dead'] === true;
      const graphic = creatureOf(fish.kind)?.graphic ?? fish.graphic;
      const words = creatureWords(isDead, graphic, fish.hue);
      return [
        { cliloc: words },
        ...(!isDead && fish.data['gaspsUntil'] !== undefined ? [{ cliloc: 1074507 }] : []), // Gasping for air
      ];
    }

    const emptyBowl = (by: Being): Thing | undefined =>
      (by.pack?.contents() ?? []).find((one) => one.kind === 'fish bowl' && !one.data['fish']);

    function intoBowl(bowl: Thing, given: Thing, by: Being): boolean {
      if (!by.pack || !bowl.isWithin(by.pack)) {
        by.tellCliloc(502436); // That is not accessible.
        return false;
      }
      if (!creatureOf(given.kind) || given.data['dead'] === true || bowl.data['fish']) {
        by.tellCliloc(1074836); // The container can not hold that type of object.
        return false;
      }
      bowl.set('fish', heldOf(given));
      stopGasping(given);
      return true;
    }
    function outOfBowl(bowl: Thing, by: Being): void {
      const held = bowl.data['fish'] as Held | undefined;
      if (!held || !by.pack) return;
      const made = makeHeld(held, (what) => by.pack!.add(what, 1, { apart: true }));
      if (!made) return void by.tellCliloc(1074496); // There is no room in your pack for the creature.
      bowl.set('fish', undefined);
      by.tellCliloc(1074495); // The creature has been removed from the fish bowl.
    }
    function bowlTooltip(bowl: Thing): readonly TooltipLine[] {
      const held = bowl.data['fish'] as Held | undefined;
      const creature = held ? creatureOf(held.kind) : undefined;
      return creature ? [{ cliloc: 1074494, args: `#${creature.cliloc}` }] : []; // Contains: ~1_CREATURE~
    }

    // ---- the nets ------------------------------------------------------------------------------------

    /** The nets in the water now, by serial (not kept: a restart finds none cast). */
    const cast = new Set<number>();

    function useNet(net: Thing, by: Being): void {
      if (cast.has(net.serial)) return;
      if (!net.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(1010484); // Where do you wish to use the net?
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !net.exists || cast.has(net.serial)) return;
          const at = { map: by.map, x: spot.x, y: spot.y };
          if (by.distanceTo(at) > 6) return by.tellCliloc(500976); // You need to be closer to the water to fish!
          const water = use<{ isWater(at: { map: number; x: number; y: number }): boolean }>(
            'fishing',
          )?.isWater(at);
          if (!water) return by.tellCliloc(1074491); // You can only use this net in water!
          cast.add(net.serial);
          by.animate(12);
          engine.sparkle({ ...at, z: spot.z ?? -5 }, 0x352d, 0x364);
          by.tellCliloc(1074492); // You plunge the net into the water...
          after(5, () => {
            cast.delete(net.serial);
            if (!net.exists || by.gone) return;
            finishNet(net, by);
          });
        },
        undefined,
        { ground: true },
      );
    }

    function finishNet(net: Thing, by: Being): void {
      const fishing = by.skill('Fishing');
      if (fishing < 10) return void by.tellCliloc(1074487); // The creatures are too quick for you!
      const caughtOne =
        net.kind === 'ancient aquarium fishing net' && engine.era.atLeast('ej')
          ? ancientCatch(fishing, Math.random(), Math.random(), Math.random())
          : netCatch(fishing, Math.random(), Math.random());
      if (!caughtOne) return void by.tellCliloc(1074487);
      const bowl = emptyBowl(by);
      if (bowl) {
        bowl.set('fish', {
          kind: caughtOne.key,
          graphic: caughtOne.graphic,
          hue: caughtOne.hue ?? 0,
        } satisfies Held);
        by.tellCliloc(1074489); // A live creature jumps into the fish bowl in your pack!
      } else {
        const fish = by.pack?.add(caughtOne.key, 1, { apart: true });
        if (!fish) return void by.tellCliloc(1074488); // You could not hold the creature.
        by.sound(0x5a2);
        by.tellCliloc(1074490); // A live creature flops around in your pack before running out of air.
        killFish(fish);
      }
      net.consume(1);
      emit('caught', {
        ...engine.describe(by),
        creature: caughtOne.key,
        ancient: net.kind === 'ancient aquarium fishing net',
        bowl: bowl !== undefined,
      });
    }

    // ---- staff --------------------------------------------------------------------------------------

    function describe(head: Thing): Record<string, unknown> {
      const tank = head.data[TANK] as Tank;
      return {
        serial: head.serial,
        deed: tank.deed,
        map: head.map ?? null,
        x: head.spot?.x ?? null,
        y: head.spot?.y ?? null,
        food: tank.food,
        water: tank.water,
        live: live(tank),
        dead: dead(tank),
        most: mostLive(tank.food.state, tank.water.state),
        held: tank.held.map((one) => ({ kind: one.kind, dead: one.dead === true, hue: one.hue })),
        vacation: tank.vacation,
        events: tank.events.length,
        reward: tank.reward,
        next: new Date(tank.next).toISOString(),
      };
    }

    function status(): unknown {
      return {
        era: ml(),
        elegant: engine.era.atLeast('ej'),
        tanks: tanksKept().flatMap((serial) => {
          const head = shard.thing(serial);
          return head?.exists && head.data[TANK] ? [describe(head)] : [];
        }),
        recipes: engine.era.atLeast('ej')
          ? AQUARIUM_RECIPE_PRICES.map(([recipe, price]) => ({ recipe, price }))
          : [],
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!ml()) return { error: 'Aquariums are from Mondain’s Legacy on.' };
      const head = typeof body['serial'] === 'number' ? shard.thing(body['serial']) : undefined;
      const found = head ? tankOf(head) : undefined;
      if (!found) return { error: 'There is no such aquarium.' };
      const { tank } = found;
      switch (action) {
        case 'evaluate':
          evaluate(found.head);
          return 'The aquarium is reckoned.';
        case 'feed':
          keep(found.head, { ...tank, food: { ...tank.food, added: tank.food.added + 1 } });
          return 'A unit of food is added.';
        case 'water':
          keep(found.head, { ...tank, water: { ...tank.water, added: tank.water.added + 1 } });
          return 'A unit of water is added.';
        case 'fill':
          keep(found.head, {
            ...tank,
            food: { ...tank.food, added: tank.food.maintain },
            water: { ...tank.water, added: tank.water.maintain },
          });
          return 'Its food and water are given as it needs.';
        case 'vacation': {
          const days = Math.max(
            0,
            Math.min(VACATION_DAYS, Math.trunc(Number(body['days'] ?? VACATION_DAYS))),
          );
          keep(found.head, { ...tank, vacation: days });
          return `Vacation mode for ${days} days.`;
        }
        case 'empty':
          keep(found.head, { ...tank, held: [] });
          return 'The aquarium is emptied.';
        default:
          return { error: 'Say the action: evaluate, feed, water, fill, vacation or empty.' };
      }
    }

    provide('aquariums', {
      useDeed,
      examine,
      receive,
      tooltip,
      caught,
      fishTooltip,
      intoBowl,
      bowlTooltip,
      useNet,
      thingMenu,
      chopped,
      falling,
      evaluate,
      stateOf: (piece: Thing) => tankOf(piece)?.tank,
      status,
      staff,
    } satisfies Aquariums);
  },
  {
    about:
      "Aquariums: Mondain's Legacy's, sold by fishermen, with their creatures, food, water, rewards and fishing nets; from Endless Journey (Publish 106) the elegant aquariums carpenters make of the fisherman's recipes, and the ancient creatures of the ancient aquarium net.",
    since: 'ml',
    // Pouring a pitcher into a tank is a hook it adds to the beverages system: that must be up first.
    after: ['beverages'],
  },
);
