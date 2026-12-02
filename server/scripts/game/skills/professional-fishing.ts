import { system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import {
  Sheet,
  confirmSheet,
  confirmThen,
  defaultTheme,
  previews,
  windowKind,
} from '../_ui/index.ts';
import { sayCliloc } from '../people/_people.ts';
import {
  BAIT_FOR,
  CHARYBDIS_BAIT,
  COMMON_FISH,
  ORDERABLE,
  orderableBy,
  pointsFor,
} from './_sea-fish.ts';
import { atSeaMarket } from '../features/sea-market/index.ts';
import { GUIDES } from './professional-fishing-items.ts';

/**
 * The fishmongers' orders, the professional fisher quests, from High Seas
 * (Publish 68, 12 October 2010; Publishes 68.1 to 68.3 for what was mended
 * after): "Fish Monger collects rare fish for rewards."
 *
 * - **The fishmongers** stand at the docks of Britain, Moonglow, Trinsic,
 *   Vesper, Jhelom, Skara Brae and Papua and at the Sea Market, on Felucca
 *   and Trammel, with a docks alchemist where each stands ("Adding 2
 *   alchemist to the docks where you can find the fishmongers", 68.1; the
 *   Sea Market's people, game/features/sea-market/index.ts); staff place the fishmongers
 *   (`[fishmongers place`, the panel's World tools, POST
 *   /api/world/fishmongers), as the world's spawns have none.
 * - **An order**: one with a ship (not a rowboat) within a hundred tiles is
 *   offered one ("Bring yer ship around, I might have some work for ye!",
 *   1116514, otherwise): one to six lines of fish, five to twenty of each,
 *   of what their Fishing reaches (the shore's below 80, the deep sea's and
 *   the crabs' and lobsters' below 106, the dungeons' from then), more lines
 *   the more often they have filled orders before; on a ship of before only
 *   one ("Such a weak vessle can only catch a weak line."). It is to be
 *   delivered to a fishmonger of another port on the same facet (the game's
 *   own may name one of another facet, which no ship reaches). Accepted
 *   (1116508), a fishing crate goes into the ship's hold, which keeps the
 *   ship from being dry docked; the crate leaves the hold for nobody, takes
 *   only the fish of the order and no more of each than it wants ("Fishmonger
 *   quests require exactly the requested amount of fish in the crates",
 *   68.3, 1116461), and keeps what it takes.
 * - **Delivered** with the ship within a hundred tiles of the port's
 *   fishmonger (1116519 when it is not), the order is paid (1116513): the
 *   fish are taken, anything else in the crate goes to the hold, and the
 *   guild's standing grows, by a point a shore fish, two a deep sea fish or
 *   crustacean, three a dungeon fish. Destroying the crate (its menu) gives
 *   up the order, the fish to the pack or the hold, and costs twenty a line.
 * - **The reward**, by the order's points (from 100, 150 and 210 a better
 *   tier: the game's own scripts reach only the second) and by chance:
 *   bait for a rare fish (or Charybdis's, five uses, at the top tier), as
 *   many uses as half the points up to 200, now and then enhanced
 *   (1149588, 1150871); a lava lobster trap, a hook, a fishing pole of one to
 *   a tier more properties, the Oracle of the Sea (1149589); one of the six
 *   fishing guides (1149590); or a power scroll of Fishing, 105 to 120 by
 *   the tier (1149591), or at the top tier permanent boat paint.
 * - **Standing**: "[fishmongerstatus" tells one's reputation with the
 *   guild, from small to enormous.
 *
 * Kept: each player's standing and orders (with the character), and the
 * fishmongers placed. Events fishmongers.accepted, .completed, .resigned.
 * Offered as "professional-fishing".
 */

export interface ProfessionalFishing {
  useCrate(crate: Thing, by: Being): void;
  /** Something dropped on a crate: whether it takes it. */
  fill(crate: Thing, given: Thing, by: Being): boolean;
  crateLines(crate: Thing): TooltipLine[];
  talk(by: Being, monger: Being): void;
  place(): number;
  unplace(): number;
  standing(who: Being): Record<string, unknown>;
  status(): Record<string, unknown>;
}

/** The ports, with the words of their orders' titles and of their deliveries, and where their fishmonger and alchemist stand. */
export const PORTS: readonly {
  name: string;
  title: number;
  delivery: number;
  x: number;
  y: number;
  z: number;
  felucca?: { x: number; y: number };
}[] = [
  {
    name: 'the Sea Market',
    title: 1116507,
    delivery: 1116496,
    x: 4552,
    y: 2299,
    z: -1,
    felucca: { x: 4540, y: 2321 },
  },
  { name: 'Britain', title: 1116728, delivery: 1116497, x: 1482, y: 1754, z: -2 },
  { name: 'Trinsic', title: 1116730, delivery: 1116498, x: 2061, y: 2855, z: -2 },
  { name: 'Moonglow', title: 1116731, delivery: 1116499, x: 4406, y: 1049, z: -2 },
  { name: 'Skara Brae', title: 1116732, delivery: 1116500, x: 641, y: 2234, z: -2 },
  { name: 'Vesper', title: 1116733, delivery: 1116501, x: 3009, y: 826, z: -2 },
  { name: 'Jhelom', title: 1116734, delivery: 1116502, x: 1373, y: 3885, z: -2 },
  { name: 'Papua', title: 1116735, delivery: 1116503, x: 5827, y: 3258, z: -2 },
];
const SHIP_RANGE = 100;
const STATUS = ['a small', 'a fair', 'a moderate', 'a tremendous', 'an outstanding', 'an enormous'];

interface Line {
  fish: string;
  need: number;
  have: number;
}
interface Order {
  id: number;
  /** The giver's port and the port it goes to, on a facet. */
  from: string;
  to: string;
  map: number;
  ship: number;
  crate: number;
  lines: Line[];
}
interface Standing {
  reputation: number;
  /** How many of each fish the next order asks, and how often each has been delivered, by its place in the list. */
  asked: Record<string, number>;
  delivered: Record<string, number>;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
/** The client's words for each fish an order may ask for. */
const FISH_CLILOCS: ReadonlyMap<string, number> = new Map(
  COMMON_FISH.map((fish) => [fish.key, fish.cliloc]),
);

// ---- the windows -------------------------------------------------------------------------

/** What the Quest Offer's buttons are: the order accepted or refused, delivered, or the window closed. */
export type OfferButton = 'accept' | 'refuse' | 'complete' | 'close';

/** What a fishmonger's Quest Offer shows: the giver's port and the port of delivery (the client's words), each line's fish (its words), how many there are and are wanted, what is said, and the buttons. */
export interface OfferView {
  title: number;
  delivery: number;
  lines: readonly { fish: number; have: number; need: number }[];
  words: number;
  buttons: readonly OfferButton[];
}

/**
 * A fishmonger's Quest Offer, as the game sends it on the quest window's
 * dark frame: who gives it, the objective, the fish for each line of the
 * order, where it goes, what is said, the reward, and its buttons.
 */
export function questOfferSheet(view: OfferView): Sheet<OfferButton> {
  const sheet = new Sheet<OfferButton>({ width: 480, height: 540, frame: 0 })
    .panel(0, 0, 480, 540, 9270)
    .cliloc(130, 45, 270, 16, 1049010, 0x7fff) // Quest Offer
    .cliloc(160, 70, 250, 40, view.title, 0x2710)
    .cliloc(98, 120, 312, 16, 1049073, 0x2710) // Objective:
    .cliloc(98, 140, 312, 16, 1116509, 0x15f90) // Fill the crate on your ship with the correct fish.
    .cliloc(98, 156, 312, 16, 1116518, 0x15f90); // Speak with the fishmonger at the port of delivery.
  view.lines.forEach((line, i) =>
    sheet.cliloc(98, 176 + i * 16, 312, 16, 1116453 + i, {
      color: 0x7fff,
      args: `#${line.fish}\t${line.have}\t${line.need}`,
    }),
  );
  sheet
    .cliloc(98, 280, 312, 16, view.delivery, 0x7fff)
    .cliloc(98, 300, 312, 120, view.words, { color: 0x15f90, scroll: true, back: true })
    .cliloc(98, 430, 312, 16, 1072201, 0x2710) // Reward
    .cliloc(98, 446, 312, 16, 1116510, 0x15f90); // A rare reward from the Order of the Dragonfish.
  view.buttons.forEach((one, i) =>
    sheet.button(
      95 + i * 218,
      480,
      one,
      one === 'accept' || one === 'complete' ? [0x2ee0, 0x2ee2] : [0x2ef2, 0x2ef4],
    ),
  );
  return sheet;
}

/** Destroying an order's crate is asked first: a window of its own. */
const CRATE_WINDOW = windowKind(0x5308, import.meta.url, 'fishing crate');

const crateQuestion = () => ({
  title: 'Fishing crate',
  text: 'Destroy the crate and give up the order? It will hurt your standing with the fishmonger guild.',
  kind: CRATE_WINDOW,
  theme: defaultTheme(),
});

const sampleOffer = (lines: number, words: number, buttons: readonly OfferButton[]): OfferView => ({
  title: PORTS[0]!.title,
  delivery: PORTS[1]!.delivery,
  lines: [...FISH_CLILOCS.values()].slice(0, lines).map((fish, i) => ({
    fish,
    have: i * 3,
    need: 10 + i * 2,
  })),
  words,
  buttons,
});

previews(
  'fishmonger quest offer',
  {
    'an order offered': () => questOfferSheet(sampleOffer(1, 1116508, ['accept', 'refuse'])),
    'an order of five lines, under way': () => questOfferSheet(sampleOffer(5, 1116512, ['close'])),
    'an order to deliver': () => questOfferSheet(sampleOffer(3, 1116513, ['complete'])),
  },
  {
    description:
      "A fishmonger's order, from High Seas: its offer, how it goes, and its delivery, in the quest window's look.",
    file: import.meta.url,
  },
);
previews(
  'fishing crate',
  { 'destroy the crate': () => confirmSheet(crateQuestion()) },
  {
    description: "A fishmonger's order given up by destroying its crate, asked first.",
    file: import.meta.url,
  },
);

export default system(
  'professional-fishing',
  ({ engine, shard, store, provide, use, onUseBeing, forbid, command }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const boats = () =>
      use<{
        status(): unknown;
        holdOf?(ship: number): number | undefined;
      }>('boats');

    // ---- the ports' people ----------------------------------------------------------------

    interface Placed {
      spawners: number[];
    }
    function place(): number {
      const placed: Placed = store.get<Placed>('placed') ?? { spawners: [] };
      let made = 0;
      for (const map of [0, 1]) {
        if (!engine.maps().some((one) => one.id === map && one.open)) continue;
        for (const port of PORTS) {
          const spot = map === 0 && port.felucca ? port.felucca : port;
          for (const kind of ['fishmonger'] as const) {
            const at = { map, x: spot.x, y: spot.y };
            if (engine.spawners(map).some((s) => s.kind === kind && s.x === at.x && s.y === at.y))
              continue;
            placed.spawners.push(
              engine.addSpawner({
                kind,
                count: 1,
                ...at,
                z: engine.standableZ(at) ?? port.z,
                range: port.name === 'the Sea Market' ? 0 : 1,
                respawnSeconds: 300,
              }).id,
            );
            made++;
          }
        }
      }
      if (made > 0) store.set('placed', placed);
      return made;
    }
    function unplace(): number {
      const placed = store.get<Placed>('placed');
      let taken = 0;
      for (const id of placed?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      store.delete('placed');
      return taken;
    }
    command('fishmongers', {
      access: 'admin',
      usage: 'fishmongers [place | remove]',
      help: "says how the fishmongers stand; place puts a fishmonger at each port's docks on Felucca and Trammel (remove takes them away)",
      run(by, args) {
        if (args[0] === 'place') return by.tell(`Placed ${place()} of the fishmongers.`);
        if (args[0] === 'remove') return by.tell(`Took away ${unplace()} of the fishmongers.`);
        by.tell(JSON.stringify(status()));
      },
    });
    command('fishmongerstatus', {
      help: 'tells your standing with the fishmongers',
      run(by) {
        const kept = by.saved['fishmongers'] as Standing | undefined;
        if (!kept) return by.tell('You have no reputation with the Fish Mongers.');
        by.tell(
          `You have earned ${statusOf(kept.reputation)} amount of reputation with the Fish Mongers.`,
        );
      },
    });
    const statusOf = (points: number): string =>
      STATUS[
        points < 500
          ? 0
          : points < 1000
            ? 1
            : points < 5000
              ? 2
              : points < 15000
                ? 3
                : points < 50000
                  ? 4
                  : 5
      ]!;

    /** A fishmonger's port: the one whose docks it stands by, or the place it is in. */
    function portOf(monger: Being): string {
      if (atSeaMarket(monger)) return 'the Sea Market';
      const near = PORTS.find((port) => {
        const spot = monger.map === 0 && port.felucca ? port.felucca : port;
        return Math.max(Math.abs(spot.x - monger.x), Math.abs(spot.y - monger.y)) <= 20;
      });
      return near?.name ?? engine.placeAt(monger)?.name ?? 'somewhere';
    }
    const mongers = (): Being[] =>
      engine.creatures().filter((one) => one.kind === 'fishmonger' && !one.dead);

    // ---- standing and orders ----------------------------------------------------------------

    const standingOf = (who: Being): Standing =>
      (who.saved['fishmongers'] as Standing | undefined) ?? {
        reputation: 0,
        asked: {},
        delivered: {},
      };
    const ordersOf = (who: Being): Order[] =>
      (who.saved['fishOrders'] as Order[] | undefined) ?? [];
    const saveOrders = (who: Being, orders: Order[]): void =>
      who.save('fishOrders', orders.length > 0 ? orders : undefined);

    /** Their ship (not a rowboat), the nearest. */
    function shipOf(
      who: Being,
    ): { serial: number; map: number; x: number; y: number; sort: string } | undefined {
      const ships =
        (
          (boats()?.status() as {
            ships?: {
              serial: number;
              owner: number;
              map: number;
              x: number;
              y: number;
              sort: string;
            }[];
          }) ?? {}
        ).ships ?? [];
      return ships
        .filter((ship) => ship.owner === who.serial && ship.sort !== 'rowboat')
        .sort((a, b) => who.distanceTo(a) - who.distanceTo(b))[0];
    }

    /** How many lines an order runs to: one, and more the more often each fish has been delivered (at most 85 in a hundred for each more). */
    function linesFor(standing: Standing, reach: number): number {
      const shares = [0, 0, 0, 0, 0];
      for (let i = 0; i < reach; i++) {
        const done = Math.min(6, standing.delivered[i] ?? 0);
        const add = Math.trunc(100 / reach);
        for (let line = 0; line < Math.min(5, done); line++) shares[line]! += add;
      }
      // Nothing delivered, no more than one line: the game's own reckoning gave one in a hundred more for none.
      for (let line = 4; line >= 0; line--)
        if (shares[line]! > 0 && Math.min(85, shares[line]!) >= random(100)) return line + 2;
      return 1;
    }

    function newOrder(
      who: Being,
      giver: Being,
      ship: { serial: number; map: number; sort: string },
    ): Omit<Order, 'id' | 'crate'> | undefined {
      const from = portOf(giver);
      const taken = new Set(ordersOf(who).map((order) => order.to));
      const ports = [
        ...new Set(
          mongers()
            .filter(
              (one) => one.map === giver.map && portOf(one) !== from && !taken.has(portOf(one)),
            )
            .map(portOf),
        ),
      ];
      if (ports.length === 0) return undefined;
      const standing = standingOf(who);
      const reach = orderableBy(who.baseSkill('Fishing'));
      const count = ship.sort === 'classic' ? 1 : linesFor(standing, reach);
      const chosen = new Set<number>();
      const lines: Line[] = [];
      for (let i = 0; i < count && chosen.size < reach; i++) {
        const index = pick(
          Array.from({ length: reach }, (_, n) => n).filter((n) => !chosen.has(n)),
        );
        chosen.add(index);
        const asked = standing.asked[index] ?? 10;
        lines.push({ fish: ORDERABLE[index]!, need: Math.max(5, Math.min(20, asked)), have: 0 });
      }
      return { from, to: pick(ports), map: giver.map, ship: ship.serial, lines };
    }

    // ---- the windows ------------------------------------------------------------------------

    const titleOf = (port: string): number =>
      PORTS.find((one) => one.name === port)?.title ?? 1116507;
    const deliveryOf = (port: string): number =>
      PORTS.find((one) => one.name === port)?.delivery ?? 1116496;
    const fishWords = (fish: string): number => FISH_CLILOCS.get(fish) ?? 0;

    function window(
      who: Being,
      order: Omit<Order, 'id' | 'crate'>,
      words: number,
      buttons: readonly OfferButton[],
      then: (button: OfferButton | undefined) => void,
    ): void {
      questOfferSheet({
        title: titleOf(order.from),
        delivery: deliveryOf(order.to),
        lines: order.lines.map((line) => ({
          fish: fishWords(line.fish),
          have: line.have,
          need: line.need,
        })),
        words,
        buttons,
      }).showThen(who, (answer) => then(answer?.pressed));
    }

    // ---- talking -----------------------------------------------------------------------------

    function talk(by: Being, monger: Being): void {
      if (!hs() || by.dead) return;
      const say = (cliloc: number): void => sayCliloc(monger, cliloc);
      const ship = shipOf(by);
      if (!ship) return say(1116514); // Bring yer ship around, I might have some work for ye!
      const inRange = ship.map === monger.map && monger.distanceTo(ship) <= SHIP_RANGE;
      const port = portOf(monger);
      const orders = ordersOf(by).sort((a, b) => Number(complete(b)) - Number(complete(a)));
      for (const order of orders) {
        if (order.map !== monger.map) continue;
        if (order.from === port && order.to !== port) {
          window(by, order, 1116512, ['close'], () => undefined); // Aye, partner, how goes the fishin?...
          return;
        }
        if (order.to !== port) continue;
        if (!inRange) return say(1116519); // I can't find your ship! You need to bring it in closer.
        if (!complete(order)) {
          window(by, order, 1116512, ['close'], () => undefined);
          return;
        }
        return window(by, order, 1116513, ['complete'], (button) => {
          if (button === 'complete') deliver(by, order);
        });
      }
      if (!inRange) return say(1116514);
      const offer = newOrder(by, monger, ship);
      if (!offer)
        return by.tell(
          'It seems my fellow fish mongers are on vacation.  Try again later, or perhaps another Facet.',
        );
      if (ship.sort === 'classic') by.tell('Such a weak vessle can only catch a weak line.');
      window(by, offer, 1116508, ['accept', 'refuse'], (button) => {
        if (button !== 'accept') return by.tellCliloc(1116511, monger); // As you wish.  If'n ye change yer mind you know where to find me.
        accept(by, offer);
      });
    }

    const complete = (order: Order): boolean => order.lines.every((line) => line.have >= line.need);

    function accept(by: Being, offer: Omit<Order, 'id' | 'crate'>): void {
      // An offer answered after another for the same port was taken is no offer any more.
      if (ordersOf(by).some((one) => one.to === offer.to && one.map === offer.map)) return;
      const holdSerial = boats()?.holdOf?.(offer.ship);
      const hold = holdSerial !== undefined ? shard.thing(holdSerial) : undefined;
      if (!hold) return by.tellCliloc(1116519);
      const crate = hold.add('fishing crate', 1, { apart: true });
      if (!crate) return by.tell('There is no room in your hold for the crate.');
      const id = Number(store.get<number>('nextOrder') ?? 1);
      store.set('nextOrder', id + 1);
      crate.set('order', id);
      crate.set('owner', by.serial);
      saveOrders(by, [...ordersOf(by), { ...offer, id, crate: crate.serial }]);
      by.tell("You have accepted the order. Its crate is in your ship's hold.");
      engine.announce('fishmongers.accepted', {
        ...engine.describe(by),
        order: id,
        from: offer.from,
        to: offer.to,
        lines: offer.lines.map((line) => ({ fish: line.fish, amount: line.need })),
      });
    }

    function deliver(by: Being, asked: Order): void {
      // The order as it stands now: one delivered or given up since the window opened is paid for no more.
      const order = ordersOf(by).find((one) => one.id === asked.id);
      if (!order || !complete(order)) return;
      const crate = shard.thing(order.crate);
      const hold = crate?.container;
      const standing = standingOf(by);
      let points = 0;
      for (const line of order.lines) {
        const index = ORDERABLE.indexOf(line.fish);
        points += line.need * pointsFor(index);
        const asked = standing.asked[index];
        standing.asked[index] = asked === undefined ? 15 : asked >= 20 ? 10 : asked + 5;
        standing.delivered[index] = (standing.delivered[index] ?? 0) + 1;
      }
      standing.reputation += points;
      by.save('fishmongers', standing);
      if (crate) {
        for (const thing of crate.contents()) {
          if (order.lines.some((line) => line.fish === thing.kind)) thing.remove();
          else if (hold) thing.putIn(hold);
        }
        crate.remove();
      }
      saveOrders(
        by,
        ordersOf(by).filter((one) => one.id !== order.id),
      );
      reward(by, points);
      by.tell(
        points <= 100
          ? 'You have gained a fair amount of reputation with the Fish Mongers.'
          : points <= 150
            ? 'You have gained a good amount of reputation with the Fish Mongers.'
            : 'You have gained a large amount of reputation with the Fish Mongers.',
      );
      engine.announce('fishmongers.completed', {
        ...engine.describe(by),
        order: order.id,
        points,
        reputation: standing.reputation,
      });
    }

    /** What an order is rewarded with, by its points' tier and by chance. */
    function reward(by: Being, points: number): void {
      const tier = points >= 210 ? 4 : points >= 150 ? 3 : points >= 100 ? 2 : 1;
      const roll = Math.random();
      const category = roll < 0.1 ? 4 : roll < 0.25 ? 3 : roll < 0.5 ? 2 : 1;
      const TABLE: readonly (readonly (readonly string[])[])[] = [
        [['bait'], ['lava lobster trap'], ['guide 1', 'guide 2'], ['power scroll', 'fishing pole']],
        [
          ['bait'],
          ['lava hook', 'lava lobster trap', 'junk proof hook'],
          ['guide 1', 'guide 2', 'guide 3', 'fishing pole'],
          ['power scroll', 'oracle of the sea', 'dredging hook'],
        ],
        [
          ['bait'],
          ['lava hook', 'dredging hook', 'junk proof hook', 'fishing pole'],
          ['guide 3', 'guide 4', 'guide 5'],
          ['power scroll', 'oracle of the sea'],
        ],
        [
          ['bait', 'junk proof hook'],
          ['oracle of the sea', 'lava hook', 'fishing pole'],
          ['guide 4', 'guide 5', 'guide 6'],
          ['power scroll', 'permanent boat paint'],
        ],
      ];
      const what = pick(TABLE[tier - 1]![category - 1]!);
      const into = by.pack ?? by.bankBox;
      if (what === 'power scroll') {
        const chance = Math.random();
        const value =
          tier === 4
            ? 120
            : tier === 3
              ? chance < 0.1
                ? 120
                : 115
              : tier === 2
                ? chance < 0.05
                  ? 120
                  : chance < 0.25
                    ? 115
                    : 110
                : chance < 0.01
                  ? 120
                  : chance < 0.05
                    ? 115
                    : chance > 0.25
                      ? 110
                      : 105;
        const scroll = into.add('power scroll', 1, { apart: true });
        scroll?.set('skill', 'Fishing');
        scroll?.set('value', value);
        by.tellCliloc(1149591); // You receive a scroll of power!
      } else if (what.startsWith('guide ')) {
        const guide = GUIDES[Number(what.slice(6)) - 1]!;
        into.add(guide[0], 1, { apart: true });
        by.tellCliloc(1149590); // You receive a rare book.
      } else if (what === 'bait') {
        const bait = into.add('bait', 1, { apart: true });
        if (!bait) return;
        let index: number;
        let enhanced: boolean;
        if (tier === 1) [index, enhanced] = [random(15), Math.random() <= 0.001];
        else if (tier < 4)
          [index, enhanced] = [random(34), Math.random() <= (tier === 2 ? 0.005 : 0.01)];
        else
          [index, enhanced] = [Math.random() < 0.5 ? 35 : 16 + random(19), Math.random() <= 0.05];
        const target = BAIT_FOR[index] ?? BAIT_FOR[0]!;
        bait.set('for', target.key);
        bait.setHue(target.hue);
        if (target.key === CHARYBDIS_BAIT.key) {
          bait.set('uses', 5);
          if (Math.random() <= 0.08) enhanced = true;
          by.tellCliloc(1150871); // You receive charybdis bait
        } else {
          bait.set('uses', Math.max(1, Math.min(200, Math.trunc(points / 2))));
          by.tellCliloc(1149588, undefined, { args: `#${target.cliloc}\t` }); // You receive bait to catch ~1_val~
        }
        if (enhanced) bait.set('enhanced', true);
      } else if (what === 'permanent boat paint') {
        into.add('permanent boat paint', 1, { apart: true });
        by.tell('You recieve permanent boat paint!');
      } else {
        const made = into.add(what === 'fishing pole' ? 0x0dc0 : what, 1, { apart: true });
        if (made && what === 'fishing pole')
          use<{
            enchant(
              thing: Thing,
              kind: string,
              magic: { properties: number; intensity: readonly [number, number] },
              luck?: number,
              crafted?: boolean,
            ): void;
          }>('magic-items')?.enchant(
            made,
            'jewel',
            { properties: 1 + random(tier + 1), intensity: [25, 100] },
            0,
            true,
          );
        by.tellCliloc(1149589); // You receive some rare fishing equipment.
      }
    }

    function resign(by: Being, order: Order): void {
      const crate = shard.thing(order.crate);
      const standing = standingOf(by);
      for (const line of order.lines) {
        const index = ORDERABLE.indexOf(line.fish);
        standing.reputation -= 20;
        const asked = standing.asked[index];
        standing.asked[index] = asked === undefined ? 10 : asked > 10 ? asked - 5 : 5;
      }
      by.save('fishmongers', standing);
      if (crate) {
        // The fish go to the pack, or the hold.
        const hold = crate.container;
        for (const thing of crate.contents()) {
          thing.set('crate', undefined);
          if (!by.pack || !thing.putIn(by.pack)) if (hold) thing.putIn(hold);
        }
        crate.remove();
      }
      saveOrders(
        by,
        ordersOf(by).filter((one) => one.id !== order.id),
      );
      engine.announce('fishmongers.resigned', { ...engine.describe(by), order: order.id });
    }

    // ---- the crate ---------------------------------------------------------------------------

    const orderOfCrate = (crate: Thing): { owner: Being; order: Order } | undefined => {
      const owner = shard.being(Number(crate.data['owner'] ?? 0));
      const order = owner
        ? ordersOf(owner).find((one) => one.id === crate.data['order'])
        : undefined;
      return owner && order ? { owner, order } : undefined;
    };

    function useCrate(crate: Thing, by: Being): void {
      if (crate.data['owner'] !== by.serial && !by.isStaff) return by.tellCliloc(1112589); // This does not belong to you! Find your own!
      by.lookIn(crate);
    }

    function fill(crate: Thing, given: Thing, by: Being): boolean {
      const found = orderOfCrate(crate);
      if (!found || !found.owner.is(by)) return false;
      const line = found.order.lines.find((one) => one.fish === given.kind);
      if (!line) {
        by.tellCliloc(1116461); // This is not needed to fill the order.
        return false;
      }
      const wanted = line.need - line.have;
      if (given.amount > wanted) {
        by.tell(
          wanted > 0
            ? `The order wants only ${wanted} more of those.`
            : 'The order has all it wants of those.',
        );
        return false;
      }
      line.have += given.amount;
      given.set('crate', crate.serial);
      if (!given.putIn(crate)) {
        line.have -= given.amount;
        return false;
      }
      saveOrders(
        by,
        ordersOf(by).map((one) => (one.id === found.order.id ? found.order : one)),
      );
      if (complete(found.order)) {
        by.tellCliloc(1072273, undefined, { hue: 0x23 }); // You've completed a quest!  Don't forget to collect your reward.
        by.hear(0x5b5);
      } else by.hear(0x5b6);
      return true;
    }

    function crateLines(crate: Thing): TooltipLine[] {
      const found = orderOfCrate(crate);
      if (!found) return [];
      return [
        ...found.order.lines.map((line, i) => ({
          cliloc: 1116453 + i,
          args: `#${fishWords(line.fish)}\t${line.have}\t${line.need}`,
        })), // ~1_val~: ~2_val~/~3_val~
        { cliloc: deliveryOf(found.order.to) },
        { cliloc: 1076255 }, // NO-TRADE
      ];
    }

    // What is in a crate of an order stays there; and the crate stays in its hold.
    forbid('lift', (by, thing) => {
      if (by.isStaff) return undefined;
      if (thing.kind === 'fishing crate') return 'That item cannot be moved.';
      const holder = thing.container;
      if (holder?.kind === 'fishing crate' && thing.data['crate'] === holder.serial)
        return 'That is for the order.';
      return undefined;
    });

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'fishing crate') return [];
      const found = orderOfCrate(thing);
      if (!found || !found.owner.is(viewer)) return [];
      return [
        {
          cliloc: 1116522, // Destroy Crate
          range: 3,
          run: () =>
            confirmThen(viewer, crateQuestion(), (sure) => {
              if (sure) resign(viewer, found.order);
            }),
        },
      ];
    }

    onUseBeing((by, target) => {
      if (target.kind !== 'fishmonger' || !hs()) return;
      if (by.distanceTo(target) > 4) return;
      talk(by, target);
      return true;
    });

    function standing(who: Being): Record<string, unknown> {
      const kept = standingOf(who);
      return {
        reputation: kept.reputation,
        status: statusOf(kept.reputation),
        orders: ordersOf(who).map((order) => ({
          id: order.id,
          from: order.from,
          to: order.to,
          map: order.map,
          complete: complete(order),
          lines: order.lines,
        })),
      };
    }

    function status(): Record<string, unknown> {
      const placed = store.get<Placed>('placed');
      return {
        placed: placed?.spawners.length ?? 0,
        ports: PORTS.map((port) => port.name),
        standing: mongers().length,
        orders: shard.players().flatMap((who) =>
          ordersOf(who).map((order) => ({
            who: who.name,
            id: order.id,
            from: order.from,
            to: order.to,
            complete: complete(order),
          })),
        ),
      };
    }

    provide('professional-fishing', {
      useCrate,
      fill,
      crateLines,
      talk,
      place,
      unplace,
      standing,
      status,
      thingMenu,
    } satisfies ProfessionalFishing & Record<string, unknown>);
  },
  {
    since: 'hs',
    about:
      "High Seas' fishmongers and their orders: the professional fisher quests, delivered by ship to another port's fishmonger for the guild's rewards.",
  },
);
