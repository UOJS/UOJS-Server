import {
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { turned } from '../../world/_ships.ts';
import { Sheet, previews, windowKind } from '../../_ui/index.ts';
import {
  BLAB,
  BLAB_RANGE,
  BLAB_SECONDS,
  BOUNTY,
  BOUNTY_FALLBACK,
  BROUGHT_IN_RANGE,
  CHASE,
  CAPTIVE_SAYS,
  CAPTURED_REWARDS,
  EJ_CAPTURED_REWARDS,
  CREW,
  CREW_CHECK_SECONDS,
  DECAY_RETRY_SECONDS,
  DECAY_SECONDS,
  HELPER_RANGE,
  HOLD,
  LOITER_SECONDS,
  PIRATE_NAME_LINE,
  PLAN_PARTS,
  POLE_OFFSET,
  RESUME_SECONDS,
  SMUGGLERS_LIQUORS,
  SPAWN_MINUTES,
  SPAWN_TRIES,
  TARGET_SHIP_RANGE,
  WOMEN_NAMES,
  ZONES,
  mayBind,
  nameArgs,
  pirateName,
  shares,
  shootSeconds,
  shouldMove,
  steerFor,
  type NpcSort,
  type PirateName,
  type Zone,
} from './_data.ts';
import type { MlQuests } from '../../quests/_ml-quests.ts';

/**
 * High Seas' pirate and merchant ships (Publish 68, 12 October 2010: "NPC
 * Pirate and Merchant Ships", "Unique Crews and loot", "Pirate bounty
 * board"; in Tokuno's waters from Publish 76, 15 June 2012), and the
 * professional bounty quest of the Sea Market's officers.
 *
 * - **At sea.** Every fifteen minutes each stretch of sea they sail
 *   (_data.ts: off Jhelom and Moonglow for pirates, the Britain bay
 *   and the eastern isles for merchants, on Felucca and Trammel; Tokuno's
 *   waters) is looked at, and one with fewer than its facet's number (one,
 *   by the settings) has a ship put out where it fits: a pirate's Orc
 *   galleon, or a merchant's Gargoyle or Tokuno galleon, with a cannon of
 *   one size (light or heavy) on every pad, its captain and three to five
 *   crew aboard (the first of a pirate's "the orc captain"), its hold
 *   filled, and one of its zone's courses to sail, slowly, over and over.
 * - **A pirate** goes for the weakest within twenty-five tiles; a merchant
 *   fights only those who set on him. In a fight (the captain's or any of
 *   his crew's), the captain looks for the ship of the one he fights
 *   within twenty-five tiles: a pirate steers for it from 35 tiles to 10, a
 *   merchant away from it within 25, turning as the galleon turns (its
 *   `turnSeconds`); nearer or further, the ship heaves to, and two minutes
 *   later takes up its course. Out of a fight and stopped, it takes it up
 *   again in thirty to forty-five seconds. Each cannon fires, with nobody's
 *   hand on it, whenever its shot would find that ship (a cannonball) or
 *   the one fought (grapeshot), every twenty seconds less two and a half for
 *   each of the crew alive, and up to three more; not once the captain and
 *   his crew are all dead (Publish 68.3). A ship struck (cannons' `whenHit`)
 *   turns its captain and crew on the one who fired. Every half hour the
 *   crew are put back aboard where they have strayed.
 * - **Taking one.** A pirate's or a merchant's hold is open to anyone
 *   aboard (game/world/boats.ts, Publish 68.2) and its ship anyone's enemy. Its hold:
 *   seven to fourteen magic weapons, armour and jewels of the random item
 *   generator (a budget of 100 to 700), a swab, a ramrod, matches, shot,
 *   powder and fuse cord, five to twenty-five thousand gold, now and then
 *   fish steaks, wire, ore or ingots, wood and leather of a kind, a cannon's
 *   deed four times in five, one time in forty a permanent boat paint (or
 *   on a merchant's a white cloth dye tub, Publish 69), Armor Refinement's
 *   components (Publish 81), and in a pirate's now and then a seventh level
 *   treasure map. Fifteen minutes after its captain dies (or is taken), the
 *   ship sinks, once no player is aboard, and any of its crew left with it;
 *   a captain bound on a player's ship stays (Publish 68.1).
 * - **The bounty board** at the Sea Market lists the pirate captains at
 *   sea, by the names the client gives them ("~1_val~ ~2_val~ ~3_val~") and
 *   their bounties (1,000 to 10,000 gold), five to a page. The market's
 *   people (a shopkeeper, a quest giver or a galleon's pilot within four
 *   tiles) tell a player at the market or the Tokuno Docks where one of
 *   their facet's pirates is, once a minute ("Listen carefully to the NPCs
 *   (at the Sea Market only) for clues for finding pirates").
 * - **The bounty quest.** The Sea Market's officer gives it to one who owns
 *   a galleon (1116751 otherwise; 1116752 if it is scuttled): a binding
 *   rope in the pack and a binding pole at the bow of their galleon. A pirate
 *   captain down to a tenth of his health is tied up with the rope (1116720,
 *   1116756, 1116721), stops fighting, and is bound beside the pole, where
 *   nobody may harm him, saying something now and then; or, killed, he leaves
 *   one with the quest and a right to his loot a death certificate naming
 *   him. With the captain bound and the ship within 75 tiles of the
 *   officer, or a certificate in the pack, the officer pays the bounty,
 *   shared among those of the hunter's party or with a right to the loot who
 *   were within nineteen tiles (1149825; one not in the game has it given to
 *   the captain, 1149837); for a captain alive, each has besides five to ten
 *   flame or frost cannonballs (1149840) or a ruined part of an Orc ship's
 *   plans (1149838), and the captive is taken away. Eight parts make an Orc
 *   ship's deed (1116785 to 1116788). Docking or losing the galleon ends the
 *   quest, and the captive with it.
 *
 * Where the reference code errs it is not followed: a certificate paid 7,523 gold, its
 * captain's bounty having gone from the board with him (here it carries his
 * bounty); its merchants fled by turning back and forth across the bearing
 * of what they fled; its holds' silver and gold wire never came; and a
 * pirate ship whose captain was bound stayed at sea for good.
 *
 * Kept: each NPC ship (its sort, zone, captain, crew, bounty and the
 * pirate's name) and each bounty hunter's quest (their galleon, pole and
 * rope, a captive, the helpers). Their captains, crews and captives are
 * saved, as every creature is, and are there as the server starts: a ship
 * sails on, and a captive is bound again beside the pole. One kept without
 * its people (saved before creatures were) is crewed again, or sunk and put
 * out afresh where that cannot be. Offered as "npc-ships".
 */

/** What is kept of each NPC ship. */
interface NpcShip {
  sort: NpcSort;
  zone?: string;
  /** The galleon's deed. */
  deed: string;
  captain: number;
  crew: number[];
  /** A pirate's bounty, and his name in the client's words. */
  bounty?: number;
  name?: PirateName;
  /** Since when, in milliseconds since 1970. */
  since: number;
  /** When it sinks, its captain gone: in milliseconds since 1970. */
  sinksAt?: number;
  /** Why it sinks: its captain killed, taken by a bounty hunter, or lost from it otherwise. */
  sinking?: 'killed' | 'taken' | 'lost';
}

/** What is kept of a bounty hunter's quest. */
interface Hunt {
  ship: number;
  pole?: number;
  rope?: number;
  /** A pirate captain bound on their galleon: who he is, and what he looked like, to be bound again when the server starts. */
  captive?: {
    serial: number;
    bounty: number;
    name: PirateName;
    shown: string;
    female: boolean;
  };
  helpers: number[];
}

const QUEST = 'professional bounty';
const BOARD_KIND = windowKind(0x4262, import.meta.url, "the pirates' bounty board");

/** What the bounty board shows: the pirates from the one at its top, five of them, and how many there are. */
interface BoardView {
  /** The place on the list of the pirate at its top: the buttons' numbers carry it. */
  first: number;
  /** The five (or fewer) shown, from `first` on: each a name and a bounty. */
  shown: readonly { name: PirateName; bounty: number }[];
  /** Whether there are any on the list at all: with none, no buttons. */
  any: boolean;
}

/**
 * The bounty board: WANTED FOR PIRACY, the notice to all sailors, five
 * pirates' names and rewards, and the arrows that move the list up and down
 * a line. The arrows' numbers carry the place on the list (1 and 500 more
 * than it), as the game's own board numbers them.
 */
function bountyBoard(view: BoardView): Sheet<'up' | 'down'> {
  const [dark, light] = [19686, 19884];
  const sheet = new Sheet<'up' | 'down'>({
    width: 420,
    height: 400,
    frame: 0,
    kind: BOARD_KIND,
    at: [20, 20],
  })
    .alpha(50, 50, 50, 50)
    .picture(0, 0, 5400)
    .cliloc(150, 37, 190, 16, 1116689, dark) // WANTED FOR PIRACY
    .cliloc(150, 320, 190, 16, 1116703, dark) // WANTED DEAD OR ALIVE
    .cliloc(180, 135, 200, 16, 1116704, light) // Notice to all sailors
    .cliloc(130, 150, 300, 16, 1116705, light) // There be a bounty on these lowlifes!
    .cliloc(150, 170, 300, 16, 1116706, light) // See officers fer information.
    .cliloc(195, 190, 300, 16, 1116707, light); // ********
  view.shown.slice(0, 5).forEach((one, i) => {
    const y = 210 + i * 16;
    sheet
      .cliloc(110, y, 400, 16, PIRATE_NAME_LINE + i, { color: light, args: nameArgs(one.name) })
      .cliloc(280, y, 125, 16, 1116696 + i, { color: light, args: String(one.bounty) }); // Reward: ~1_val~
  });
  if (view.any)
    sheet
      .button(362, 115, 'up', [2084, 2084], { id: 1 + view.first })
      .button(362, 342, 'down', [2085, 2085], { id: 500 + view.first });
  return sheet;
}

/** Made-up pirates for the board's previews, each of the client's words. */
const SAMPLE_PIRATES = Array.from({ length: 7 }, (_, i) => ({
  name: { adjective: 1116631 + i, noun: 1116651 + i * 2, name: 1116671 + i },
  bounty: 5000 + i * 1250,
}));
const sampleBoard = (count: number, first: number): BoardView => ({
  first,
  shown: SAMPLE_PIRATES.slice(0, count).slice(first, first + 5),
  any: count > 0,
});
previews(
  'bounty board',
  {
    'no pirates': () => bountyBoard(sampleBoard(0, 0)),
    'three pirates': () => bountyBoard(sampleBoard(3, 0)),
    'seven pirates, from the top': {
      draw: () => bountyBoard(sampleBoard(7, 0)),
      leads: { down: 'seven pirates, a line down' },
    },
    'seven pirates, a line down': {
      draw: () => bountyBoard(sampleBoard(7, 1)),
      leads: { up: 'seven pirates, from the top' },
    },
  },
  {
    description:
      'High Seas: a bounty board at the Sea Market, listing the pirate captains at sea and the bounty on each.',
    file: import.meta.url,
  },
);
const OFFICER = 'seamarketofficer';
/** The bounty boards' places at the Sea Market, on Felucca and Trammel. */
const BOARDS = [
  { map: 0, x: 4544, y: 2298, z: -1 },
  { map: 1, x: 4544, y: 2298, z: -1 },
];
const PIRATE_CREW = ['orcish crew mage', 'orcish crew bomber', 'orcish crew archer'] as const;
const MERCHANT_CREW = ['merchant crew', 'merchant crew', 'merchant crew mage'] as const;

export interface NpcShips {
  /** Puts a pirate's or a merchant's ship out at a spot of open water (or anywhere in its zone): its serial. */
  spawn(
    sort: NpcSort,
    at: { map: number; x: number; y: number },
    zone?: string,
  ): number | undefined;
  /** Whether a ship is a pirate's or a merchant's. */
  isNpcShip(ship: number): boolean;
  useBoard(board: Thing, by: Being): void;
  useRope(rope: Thing, by: Being): void;
  usePlans(plans: Thing, by: Being): void;
  certificateLines(certificate: Thing): TooltipLine[];
  planLines(plans: Thing): TooltipLine[];
  /** A pirate captain's name line, for his tooltip. */
  nameLine(who: Being): TooltipLine | undefined;
  status(): unknown;
}

interface BoatsForNpcs {
  launchFor(
    deed: string,
    at: { map: number; x: number; y: number },
    facing?: number,
    roomToTurn?: boolean,
  ): number | undefined;
  setOwner(ship: number, owner: number): void;
  setCourse(ship: number, points: readonly (readonly [number, number])[]): void;
  followCourse(ship: number, slow?: boolean): void;
  sailWay(ship: number, relative: number): void;
  turnBy(ship: number, quarters: number): boolean;
  stopShip(ship: number): void;
  isMoving(ship: number): boolean;
  sinkShip(ship: number): void;
  shipInfo(ship: number):
    | {
        type: { deed: string; sort: string; turnSeconds?: number; name: string };
        facing: number;
        owner: number;
        map: number;
        x: number;
        y: number;
        z: number;
      }
    | undefined;
  shipOf(who: Being): number | undefined;
  holdOf(ship: number): number | undefined;
  aboard(ship: number): Being[];
  find(serial: number): number | undefined;
  describe(ship: number): Record<string, unknown> | undefined;
  status(): unknown;
}
interface CannonsForNpcs {
  arm(ship: number, size: 'light' | 'heavy'): number;
  ready(cannon: number, sort?: string): boolean;
  fire(cannon: number, by?: Being): boolean;
  targets(cannon: number): { ships: number[]; beings: Being[] };
  whenHit(handler: (ship: number, by: Being | undefined, damage: number) => void): void;
  of(ship: number): number[];
}

export default system(
  'npc-ships',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    settings,
    command,
    onDeath,
    onLogout,
    forbid,
    nameAs,
  }) => {
    const mine = settings({
      sail: {
        label: 'Pirates and merchants sail',
        help: "Whether pirate and merchant ships are put out on the seas (every fifteen minutes, where a stretch of sea has fewer than its facet's number).",
        type: 'boolean',
        default: true,
      },
      perTrammel: {
        label: 'Ships to each stretch of sea on Trammel',
        type: 'number',
        default: 1,
        min: 0,
        max: 10,
      },
      perFelucca: {
        label: 'Ships to each stretch of sea on Felucca',
        type: 'number',
        default: 1,
        min: 0,
        max: 10,
      },
      perTokuno: {
        label: "Ships to each stretch of Tokuno's sea",
        type: 'number',
        default: 1,
        min: 0,
        max: 10,
      },
    });
    const boats = (): BoatsForNpcs | undefined => use<BoatsForNpcs>('boats');
    const cannons = (): CannonsForNpcs | undefined => use<CannonsForNpcs>('cannons');
    const quests = (): (MlQuests & { resign(who: Being, key: string): void }) | undefined =>
      use('ml-quests');
    const random = (n: number): number => Math.floor(Math.random() * n);
    const between = (least: number, most: number): number => least + random(most - least + 1);
    const oneOf = <T>(list: readonly T[]): T => list[random(list.length)]!;
    /** The game's clock, in milliseconds: what the NPC ships do from moment to moment is timed by it. */
    const now = (): number => engine.now() * 1000;
    /** The time in the world outside, in milliseconds: when a ship sinks is kept by it, so that a restart neither puts it off nor brings it on. */
    const wall = (): number => engine.wallClock() * 1000;

    // ---- what is kept ------------------------------------------------------------------

    const shipOf = (ship: number): NpcShip | undefined => store.get<NpcShip>(`ship:${ship}`);
    const saveShip = (ship: number, data: NpcShip): void => store.set(`ship:${ship}`, data);
    const npcShips = (): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('ship:'))
        .map((key) => Number(key.slice(5)));
    const huntOf = (who: number): Hunt | undefined => store.get<Hunt>(`hunt:${who}`);
    const saveHunt = (who: number, hunt: Hunt | undefined): void =>
      hunt ? store.set(`hunt:${who}`, hunt) : store.delete(`hunt:${who}`);
    const hunts = (): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('hunt:'))
        .map((key) => Number(key.slice(5)));
    /**
     * One of the ships' people by a serial kept: a captain, a crewman or a captive, who each bear the mark
     * given them here. They are saved, and are there after a restart under the same serials.
     */
    const creatureOf = (serial: number | undefined): Creature | undefined => {
      const one = shard.creature(serial);
      if (!one || one.gone || one.dead) return undefined;
      return one.data['npcShip'] !== undefined || one.data['captive'] === true ? one : undefined;
    };
    /** Whose ship a creature is the captain or one of the crew of. */
    const crewOf = (who: Being): number | undefined => {
      const ship = who.data['npcShip'];
      return typeof ship === 'number' && shipOf(ship) ? ship : undefined;
    };
    /** The NPC ship whose captain someone is. */
    const captainOf = (who: Being): number | undefined => {
      const ship = crewOf(who);
      return ship !== undefined && shipOf(ship)?.captain === who.serial ? ship : undefined;
    };
    const isCaptive = (who: Being): boolean => who.data['captive'] === true;

    /** What each NPC ship is doing now, not kept. */
    interface Mind {
      nextMove: number;
      resumeAt?: number;
      shots: Map<number, number>;
      targetShip?: number;
      /** Who it last fought, or was struck by, or (a pirate) set its sights on: kept while near enough, as a creature's own fight is only within its sight. */
      foe?: number;
      nextCrewCheck: number;
    }
    const minds = new Map<number, Mind>();
    const mindOf = (ship: number): Mind => {
      let mind = minds.get(ship);
      if (!mind)
        minds.set(
          ship,
          (mind = {
            nextMove: 0,
            shots: new Map(),
            nextCrewCheck: now() + CREW_CHECK_SECONDS * 1000,
          }),
        );
      return mind;
    };

    // ---- putting a ship out ---------------------------------------------------------------

    /** A spot on a ship's deck, so far from its middle as it faces north, where one can stand. */
    function deckSpot(
      ship: number,
      dx: number,
      dy: number,
    ): { map: number; x: number; y: number; z: number } | undefined {
      const info = boats()?.shipInfo(ship);
      if (!info) return undefined;
      const [tx, ty] = turned(dx, dy, info.facing);
      const at = { map: info.map, x: info.x + tx, y: info.y + ty };
      const z = engine.standableZ(at);
      return z === undefined ? undefined : { ...at, z };
    }

    function spawn(
      sort: NpcSort,
      at: { map: number; x: number; y: number },
      zoneKey?: string,
    ): number | undefined {
      if (!engine.era.atLeast('hs')) return undefined;
      const service = boats();
      if (!service) return undefined;
      const zone = ZONES.find((one) => one.key === zoneKey);
      const deed =
        sort === 'pirate'
          ? 'orc ship deed'
          : Math.random() < 0.5
            ? 'gargoyle ship deed'
            : 'tokuno ship deed';
      // Somewhere in its zone where it fits with room to come about, tried 25 times; or at the spot said.
      let ship: number | undefined;
      if (zone) {
        for (let i = 0; i < SPAWN_TRIES && ship === undefined; i++) {
          const [x, y, w, h] = zone.rect;
          ship = service.launchFor(
            deed,
            { map: zone.map, x: x + random(w), y: y + random(h) },
            0,
            true,
          );
        }
      } else ship = service.launchFor(deed, at);
      if (ship === undefined) return undefined;
      const spot = deckSpot(ship, 0, -1);
      const captain = spot
        ? shard.spawn(sort === 'pirate' ? 'pirate captain' : 'merchant captain', spot)
        : undefined;
      if (!captain) {
        service.sinkShip(ship);
        return undefined;
      }
      service.setOwner(ship, captain.serial);
      captain.data['npcShip'] = ship;
      const record: NpcShip = {
        sort,
        ...(zone ? { zone: zone.key } : {}),
        deed,
        captain: captain.serial,
        crew: [],
        since: Date.now(),
      };
      if (sort === 'pirate') {
        const murderers = shard
          .players()
          .filter((one) => one.murderer)
          .map((one) => one.name);
        record.name = pirateName(
          [Math.random(), Math.random(), Math.random(), Math.random()],
          murderers,
        );
        record.bounty = between(BOUNTY[0], BOUNTY[1]);
        if (
          typeof record.name.name === 'number' &&
          WOMEN_NAMES.has(record.name.name) &&
          !captain.female
        )
          captain.setBody(401);
      }
      // Three to five crew, about the middle of the deck.
      const count = between(CREW[0], CREW[1]);
      for (let i = 0; i < count; i++) {
        const place = deckSpot(ship, oneOf([-1, 1]), oneOf([-1, 0, 1])) ?? spot;
        const kind = oneOf(sort === 'pirate' ? PIRATE_CREW : MERCHANT_CREW);
        const man = place ? (shard.spawn(kind, place) as Creature | undefined) : undefined;
        if (!man) continue;
        man.data['npcShip'] = ship;
        if (i === 0 && sort === 'pirate') man.rename(`${man.name} the orc captain`);
        record.crew.push(man.serial);
      }
      saveShip(ship, record);
      cannons()?.arm(ship, Math.random() < 0.5 ? 'heavy' : 'light');
      fillHold(ship, sort);
      // One of its zone's courses, over and over.
      const courses = zone?.courses ?? [];
      if (courses.length > 0) {
        service.setCourse(ship, oneOf(courses));
        service.followCourse(ship, true);
      }
      keepAboard(ship);
      emit('spawned', {
        ship,
        sort,
        zone: zone?.key ?? null,
        kind: deed,
        captain: captain.serial,
        crew: record.crew.length,
        bounty: record.bounty ?? null,
        map: at.map,
      });
      return ship;
    }

    /** Fills a pirate's or a merchant's hold, as _data.ts says. */
    function fillHold(ship: number, sort: NpcSort): void {
      const hold = shard.thing(boats()?.holdOf(ship) ?? 0);
      if (!hold) return;
      const add = (kind: string | number, amount: number): Thing | undefined =>
        engine.named(String(kind)) || typeof kind === 'number' ? hold.add(kind, amount) : undefined;
      // Magic arms and jewels of the random item generator, each of a budget of 100 to 700.
      const magic = use<{
        make(
          into: Thing,
          magic: { properties: number; intensity: readonly [number, number] },
        ): Thing | undefined;
      }>('magic-items');
      const revamp = use<{
        clear(thing: Thing): void;
        generate(thing: Thing, options: { budget: number }): void;
      }>('loot-revamp');
      for (let i = between(HOLD.items[0], HOLD.items[1]); i > 0; i--) {
        const made = magic?.make(hold, { properties: 1, intensity: [0, 100] });
        if (made && revamp) {
          revamp.clear(made);
          revamp.generate(made, { budget: between(HOLD.budget[0], HOLD.budget[1]) });
        }
      }
      // From Endless Journey, its own supplies (Publish 104).
      const ej = engine.era.atLeast('ej');
      for (const [kind, [least, most]] of ej ? HOLD.ejSupplies : HOLD.supplies)
        add(kind, between(least, most));
      if (Math.random() < HOLD.cache.chance) smugglersCache(hold);
      if (Math.random() < 0.1) {
        const [name, colour] = oneOf(HOLD.fish);
        const steaks = hold.add(0x097b, 5, { apart: true });
        steaks?.rename(name);
        steaks?.setHue(colour);
      }
      hold.add('gold', between(HOLD.gold[0], HOLD.gold[1]));
      if (Math.random() < 0.5) add(oneOf(HOLD.wire), between(1, 5));
      const half = (pair: readonly [string, string]): string => pair[Math.random() < 0.5 ? 0 : 1];
      add(half(oneOf(HOLD.metals)), between(HOLD.pile[0], HOLD.pile[1]));
      add(half(oneOf(HOLD.woods)), between(HOLD.pile[0], HOLD.pile[1]));
      add(half(oneOf(HOLD.leathers)), between(HOLD.pile[0], HOLD.pile[1]));
      add(oneOf(ej ? HOLD.ejShot : HOLD.shot), between(5, 10));
      if (Math.random() < HOLD.deed)
        add(
          ej
            ? oneOf(HOLD.ejDeeds)
            : Math.random() < 0.5
              ? 'heavy ship cannon deed'
              : 'light ship cannon deed',
          1,
        );
      if (Math.random() < HOLD.rare)
        add(
          sort === 'merchant' && Math.random() < 0.5
            ? 'white cloth dye tub'
            : 'permanent boat paint',
          1,
        );
      use<{ roll(into: Thing, rolls: number, chance: number): boolean }>('armour-refinement')?.roll(
        hold,
        HOLD.refinements[0],
        HOLD.refinements[1],
      );
      const info = boats()?.shipInfo(ship);
      if (sort === 'pirate' && info && Math.random() < HOLD.map)
        use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
          'treasure-maps',
        )?.make(hold, 7, info.map);
      // While Rising Tide runs, maritime trade cargo: two, and on a pirate's Orc ship three or four (game/features/rising-tide/index.ts).
      use<{ stockHold(hold: Thing, orc: boolean): number }>('rising-tide')?.stockHold(
        hold,
        sort === 'pirate',
      );
    }

    /** The captain and crew still with a ship. */
    const crewAlive = (data: NpcShip): Creature[] =>
      data.crew.flatMap((serial) => creatureOf(serial) ?? []);
    const captainAlive = (data: NpcShip): Creature | undefined => {
      const man = creatureOf(data.captain);
      return man && !isCaptive(man) ? man : undefined;
    };

    /** Puts anyone of a ship's own who has strayed from it back on its deck, and has each keep to it. */
    function keepAboard(ship: number): void {
      const data = shipOf(ship);
      const info = boats()?.shipInfo(ship);
      if (!data || !info) return;
      const everyone = [captainAlive(data), ...crewAlive(data)].filter(
        (one): one is Creature => one !== undefined,
      );
      for (const man of everyone) {
        if (boats()?.shipOf(man) !== ship) {
          const spot = deckSpot(ship, oneOf([-1, 1]), oneOf([-1, 0, 1]));
          if (spot) man.moveTo(spot);
        }
        man.setHome({ map: info.map, x: info.x, y: info.y, z: man.z }, 2);
      }
    }

    // ---- at sea: the captain's mind -----------------------------------------------------

    function think(ship: number): void {
      const data = shipOf(ship);
      const service = boats();
      const info = service?.shipInfo(ship);
      if (!data || !service || !info) return;
      const mind = mindOf(ship);
      const t = now();
      const captain = captainAlive(data);
      const crew = crewAlive(data);
      // The ship is lost without its captain.
      if (!captain) {
        if (data.sinksAt === undefined) startSinking(ship, data, 'lost');
        if (crew.length > 0) fireAll(ship, data, mind, foeOf(ship, data, mind, captain, crew), t);
        return;
      }
      // With its captain off its deck (on a boarder's ship, or moved by a spell), it waits for him: stopped, and
      // firing nothing, until he is back aboard or brought back at the next crew check.
      if (service.shipOf(captain) !== ship) {
        if (service.isMoving(ship)) service.stopShip(ship);
        if (mind.nextCrewCheck <= t) {
          keepAboard(ship);
          mind.nextCrewCheck = t + CREW_CHECK_SECONDS * 1000;
        }
        return;
      }
      // Its captain aboard, a ship once given up as lost (by a start that gave up on it) is his again.
      if (data.sinking === 'lost' && data.sinksAt !== undefined) {
        const { sinksAt: _sinksAt, sinking: _sinking, ...rest } = data;
        saveShip(ship, rest);
      }
      // Each keeps to the deck as it sails.
      for (const man of [captain, ...crew])
        man.setHome({ map: info.map, x: info.x, y: info.y, z: man.z }, 2);
      if (mind.nextCrewCheck <= t) {
        keepAboard(ship);
        mind.nextCrewCheck = t + CREW_CHECK_SECONDS * 1000;
      }
      const focus = foeOf(ship, data, mind, captain, crew);
      if (!focus) {
        mind.targetShip = undefined;
        // Out of a fight: back on its course, after a while stopped.
        if (!service.isMoving(ship)) {
          if (mind.resumeAt === undefined)
            mind.resumeAt = t + between(RESUME_SECONDS[0], RESUME_SECONDS[1]) * 1000;
          else if (mind.resumeAt <= t) resume(ship);
        } else mind.resumeAt = undefined;
        return;
      }
      // The ship of the one fought, if near enough to matter.
      const theirs = service.shipOf(focus);
      mind.targetShip =
        theirs !== undefined && theirs !== ship && distance(info, focus) <= TARGET_SHIP_RANGE
          ? theirs
          : undefined;
      const scuttled = service.describe(ship)?.['scuttled'] === true;
      if (mind.nextMove <= t && !scuttled) {
        const aim = mind.targetShip !== undefined ? service.shipInfo(mind.targetShip) : undefined;
        const point = aim ?? { x: focus.x, y: focus.y };
        if (shouldMove(data.sort, distance(info, point))) {
          const way = steerFor(info.facing, info, point, data.sort === 'pirate');
          if (way && 'turn' in way) {
            service.stopShip(ship);
            service.turnBy(ship, way.turn);
            mind.nextMove = t + (info.type.turnSeconds ?? 1) * 1000;
          } else if (way) {
            service.sailWay(ship, way.sail);
            mind.nextMove = t + 1000;
          }
          mind.resumeAt = undefined;
        } else {
          // Too near or too far: it heaves to, and takes up its course in two minutes if nothing comes of it.
          if (service.isMoving(ship)) service.stopShip(ship);
          mind.resumeAt = t + LOITER_SECONDS * 1000;
          mind.nextMove = t + 1000;
        }
      }
      fireAll(ship, data, mind, focus, t);
    }

    const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
      Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

    /**
     * Who the ship fights: whom its captain or crew fight; or else whom it
     * last fought or was struck by, while within 35 tiles; or else, a
     * pirate's, the weakest player its captain sees within twenty-five.
     */
    function foeOf(
      ship: number,
      data: NpcShip,
      mind: Mind,
      captain: Creature | undefined,
      crew: Creature[],
    ): Being | undefined {
      const info = boats()?.shipInfo(ship);
      const fought = focusOf(captain, crew);
      if (fought) {
        mind.foe = fought.serial;
        return fought;
      }
      const kept = mind.foe !== undefined ? shard.being(mind.foe) : undefined;
      if (
        kept &&
        info &&
        !kept.dead &&
        !kept.gone &&
        kept.map === info.map &&
        distance(info, kept) <= CHASE[1] &&
        boats()?.shipOf(kept) !== ship
      )
        return kept;
      mind.foe = undefined;
      if (data.sort !== 'pirate' || !captain) return undefined;
      // Its lookout sees further than a creature's eye: anyone within twenty-five tiles, as the game's pirate captains perceive.
      const prey = captain
        .nearby(TARGET_SHIP_RANGE)
        .filter(
          (one) =>
            one.isPlayer &&
            !one.dead &&
            !one.hidden &&
            !one.isStaff &&
            boats()?.shipOf(one) !== ship &&
            engine.forbidden('harm', captain, one) === undefined,
        )
        .sort((a, b) => a.hits - b.hits)[0];
      if (prey) mind.foe = prey.serial;
      return prey;
    }

    /** Who the captain fights, or else the nearest of those his crew fight. */
    function focusOf(captain: Creature | undefined, crew: Creature[]): Being | undefined {
      const live = (one: Being | undefined): Being | undefined =>
        one && !one.dead && !one.gone ? one : undefined;
      const own = live(captain?.target);
      if (own) return own;
      let best: Being | undefined;
      let bestDistance = 25;
      for (const man of crew) {
        const target = live(man.target);
        if (!target || target.map !== man.map) continue;
        const d = man.distanceTo(target);
        if (d < bestDistance) [best, bestDistance] = [target, d];
      }
      return best;
    }

    /** Every cannon whose time has come and whose shot would find the ship fought (a cannonball) or the one fought (grapeshot). */
    function fireAll(
      ship: number,
      data: NpcShip,
      mind: Mind,
      focus: Being | undefined,
      t: number,
    ): void {
      const guns = cannons();
      if (!guns || (!focus && mind.targetShip === undefined)) return;
      const alive = crewAlive(data).length;
      for (const cannon of guns.of(ship)) {
        if ((mind.shots.get(cannon) ?? 0) > t) continue;
        let fired = false;
        if (
          mind.targetShip !== undefined &&
          boats()?.describe(mind.targetShip)?.['scuttled'] !== true
        ) {
          guns.ready(cannon, 'cannonball');
          if (guns.targets(cannon).ships.includes(mind.targetShip)) fired = guns.fire(cannon);
        }
        if (!fired && focus) {
          guns.ready(cannon, 'grapeshot');
          if (guns.targets(cannon).beings.some((one) => one.is(focus))) fired = guns.fire(cannon);
        }
        if (fired) mind.shots.set(cannon, t + shootSeconds(alive, Math.random()) * 1000);
      }
    }

    /** Back on its course: a little to one side first, to clear what may have stopped it. */
    function resume(ship: number): void {
      const service = boats();
      const mind = mindOf(ship);
      mind.resumeAt = undefined;
      if (!service) return;
      const course = service.describe(ship)?.['course'] as {
        nav: number;
        points: unknown[];
      } | null;
      if (!course || course.points.length === 0) return;
      // A course done is begun again.
      if (course.nav < 0) {
        const data = shipOf(ship);
        const zone = ZONES.find((one) => one.key === data?.zone);
        service.setCourse(ship, (course.points as [number, number][]) ?? zone?.courses[0] ?? []);
      }
      service.followCourse(ship, true);
      if (!service.isMoving(ship)) {
        // Stopped at once: it stands off a tile or two to one side and tries again.
        const side = Math.random() < 0.5 ? 2 : 6;
        service.sailWay(ship, side);
        after(2, () => {
          if (!shipOf(ship)) return;
          service.stopShip(ship);
          service.followCourse(ship, true);
        });
      }
    }

    /** A liquor smuggler's cache in a hold: its bottles and jugs, and one or two of the smugglers' own liquors. */
    function smugglersCache(hold: Thing): Thing | undefined {
      const cache = hold.add(oneOf(HOLD.cache.graphics), 1, { apart: true });
      if (!cache) return undefined;
      cache.set('nameLine', { cliloc: HOLD.cache.cliloc });
      const drinks = ['ale', 'cider', 'liquor', 'wine'] as const;
      for (let i = between(HOLD.cache.drinks[0], HOLD.cache.drinks[1]); i > 0; i--) {
        const drink = oneOf(drinks);
        const jug = Math.random() < 0.5;
        const made = cache.add(jug ? HOLD.cache.jug : HOLD.cache.bottles[drink], 1, {
          apart: true,
        });
        // A jug looks the same whatever is in it, and a bottle of ale as one of cider: each says what it holds.
        made?.set('content', drink);
      }
      for (let i = Math.random() < 0.5 ? 2 : 1; i > 0; i--) {
        const liquor = oneOf(SMUGGLERS_LIQUORS);
        const made = cache.add(liquor.graphic, 1, { apart: true });
        if (!made) continue;
        made.setHue(liquor.hue);
        made.set('content', liquor.drink);
        made.set('quantity', 5);
        made.set('nameLine', { cliloc: liquor.cliloc });
      }
      return cache;
    }

    /** Its captain gone: the ship sinks in fifteen minutes, once nobody is aboard. */
    function startSinking(ship: number, data: NpcShip, why: NonNullable<NpcShip['sinking']>): void {
      saveShip(ship, { ...data, sinksAt: wall() + DECAY_SECONDS * 1000, sinking: why });
      boats()?.stopShip(ship);
    }

    /**
     * A ship that was saved, but whose captain and crew were not (saved before creatures were, or
     * taken away meanwhile): a captain and crew of its sort are put aboard it again as the server
     * starts, its pirate keeping his name and bounty, and it sails on. One whose captain is there
     * (saved, as creatures are) is left as it is; one whose captain was killed or taken goes on
     * sinking.
     */
    function crewAgain(ship: number): boolean {
      const data = shipOf(ship);
      const service = boats();
      if (!data || !service?.shipInfo(ship)) return false;
      if (creatureOf(data.captain)) return false;
      if (data.sinking === 'killed' || data.sinking === 'taken') return false;
      const spot = deckSpot(ship, 0, -1);
      const captain = spot
        ? shard.spawn(data.sort === 'pirate' ? 'pirate captain' : 'merchant captain', spot)
        : undefined;
      if (!captain) return false;
      service.setOwner(ship, captain.serial);
      captain.data['npcShip'] = ship;
      if (
        data.name &&
        typeof data.name.name === 'number' &&
        WOMEN_NAMES.has(data.name.name) &&
        !captain.female
      )
        captain.setBody(401);
      const crew: number[] = [];
      const count = Math.max(
        CREW[0],
        Math.min(CREW[1], data.crew.length || between(CREW[0], CREW[1])),
      );
      for (let i = 0; i < count; i++) {
        const place = deckSpot(ship, oneOf([-1, 1]), oneOf([-1, 0, 1])) ?? spot;
        const kind = oneOf(data.sort === 'pirate' ? PIRATE_CREW : MERCHANT_CREW);
        const man = place ? (shard.spawn(kind, place) as Creature | undefined) : undefined;
        if (!man) continue;
        man.data['npcShip'] = ship;
        if (i === 0 && data.sort === 'pirate') man.rename(`${man.name} the orc captain`);
        crew.push(man.serial);
      }
      const { sinksAt: _sinks, sinking: _why, ...kept } = data;
      saveShip(ship, { ...kept, captain: captain.serial, crew });
      keepAboard(ship);
      resume(ship);
      return true;
    }
    function sinkNow(ship: number, why: string): void {
      const data = shipOf(ship);
      store.delete(`ship:${ship}`);
      minds.delete(ship);
      if (data) {
        for (const serial of data.crew) {
          const man = creatureOf(serial);
          if (man) engine.remove(man);
        }
        // A captain still aboard goes down with it; one bound on a player's ship stays.
        const captain = creatureOf(data.captain);
        if (captain && !isCaptive(captain)) engine.remove(captain);
      }
      if (boats()?.shipInfo(ship)) boats()?.sinkShip(ship);
      emit('sunk', { ship, sort: data?.sort ?? null, why });
    }

    every(1, () => {
      if (!engine.era.atLeast('hs')) return;
      for (const ship of npcShips()) {
        const data = shipOf(ship);
        if (!data) continue;
        // Sunk by other means (staff, the boats system): its people go with it.
        if (!boats()?.shipInfo(ship)) {
          sinkNow(ship, 'sunk');
          continue;
        }
        if (data.sinksAt !== undefined && data.sinksAt <= wall()) {
          if ((boats()?.aboard(ship).length ?? 0) > 0) {
            saveShip(ship, { ...data, sinksAt: wall() + DECAY_RETRY_SECONDS * 1000 });
            continue;
          }
          sinkNow(ship, 'decayed');
          continue;
        }
        engine.attempt('npc ship', () => think(ship));
      }
    });

    // A ship struck turns its captain and crew on whoever fired.
    let listening = false;
    function listen(): void {
      const guns = cannons();
      if (listening || !guns) return;
      listening = true;
      guns.whenHit((ship, by) => {
        const data = shipOf(ship);
        if (!data || !by || by.dead) return;
        mindOf(ship).foe = by.serial;
        const captain = captainAlive(data);
        if (captain) {
          use<{ harmful(by: Being, to: Being): void }>('law')?.harmful(by, captain);
          if (!captain.target) captain.attack(by);
        }
        for (const man of crewAlive(data)) if (!man.target) man.attack(by);
      });
    }
    after(0, listen);

    // ---- the spawner -------------------------------------------------------------------

    let minutes = 0;
    const most = (map: number): number =>
      map === 1 ? mine.perTrammel : map === 0 ? mine.perFelucca : map === 4 ? mine.perTokuno : 0;
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const inZone = (zone: Zone): number =>
      npcShips().filter(
        (ship) => shipOf(ship)?.zone === zone.key && shipOf(ship)?.sinksAt === undefined,
      ).length;
    /** Each stretch of sea with fewer than its number has a ship put out. */
    function spawnRound(): number {
      let made = 0;
      for (const zone of ZONES) {
        if (!open(zone.map) || inZone(zone) >= most(zone.map)) continue;
        if (
          spawn(zone.sort, { map: zone.map, x: zone.rect[0], y: zone.rect[1] }, zone.key) !==
          undefined
        )
          made++;
      }
      return made;
    }
    every(60, () => {
      if (!engine.era.atLeast('hs') || !mine.sail) return;
      minutes++;
      if (minutes < SPAWN_MINUTES) return;
      minutes = 0;
      spawnRound();
    });

    // ---- deaths --------------------------------------------------------------------------

    onDeath((victim) => {
      const ship = crewOf(victim);
      const data = ship !== undefined ? shipOf(ship) : undefined;
      if (ship === undefined || !data) return;
      if (data.captain !== victim.serial) {
        saveShip(ship, { ...data, crew: data.crew.filter((one) => one !== victim.serial) });
        return;
      }
      const captive = isCaptive(victim);
      // Killed, the ship sinks: from when it began to if it was already lost, and never crewed again after a restart.
      if (!captive) {
        const now = shipOf(ship)!;
        if (now.sinksAt === undefined) startSinking(ship, now, 'killed');
        else if (now.sinking !== 'killed') saveShip(ship, { ...now, sinking: 'killed' });
      }
      emit('captainKilled', {
        ship,
        sort: data.sort,
        captain: victim.serial,
        bounty: data.bounty ?? null,
      });
      if (data.sort !== 'pirate') return;
      // One with the quest and a right to his loot has a death certificate, naming him and his bounty.
      after(0, () => {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        const hunters = rights
          .map((serial) => shard.being(serial))
          .filter(
            (one): one is Being =>
              one !== undefined &&
              one.isPlayer &&
              !one.gone &&
              quests()?.holds(one, QUEST) === true,
          );
        const hunter = hunters.length > 0 ? oneOf(hunters) : undefined;
        if (hunter) {
          const certificate = hunter.give('death certificate', 1);
          if (certificate && data.name) {
            certificate.set('pirate', data.name);
            certificate.set('bounty', data.bounty ?? BOUNTY_FALLBACK);
            certificate.set('helpers', helpersFor(victim, hunter, rights));
          }
          emit('certificate', { by: hunter.serial, ship, captain: victim.serial });
        }
        // Its bounty comes off the board.
        const now = shipOf(ship);
        if (now) saveShip(ship, { ...now, bounty: undefined });
      });
    });

    /** Those within nineteen tiles of a captain who share his bounty: the hunter's party, and those with a right to his loot. */
    function helpersFor(captain: Being, hunter: Being, rights?: readonly number[]): number[] {
      const loot =
        rights ??
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(captain) ??
        [];
      const parties = use<{ together(who: Being, other: number): boolean }>('parties');
      return captain
        .nearby(HELPER_RANGE)
        .filter(
          (one) =>
            one.isPlayer &&
            !one.is(hunter) &&
            (parties?.together(one, hunter.serial) === true || loot.includes(one.serial)),
        )
        .map((one) => one.serial);
    }

    // ---- names -----------------------------------------------------------------------------

    function nameLine(who: Being): TooltipLine | undefined {
      const ship = crewOf(who);
      const data = ship !== undefined ? shipOf(ship) : undefined;
      if (data?.captain === who.serial && data.name)
        return { cliloc: PIRATE_NAME_LINE, args: nameArgs(data.name) };
      const name = who.data['pirateName'] as PirateName | undefined;
      return name ? { cliloc: PIRATE_NAME_LINE, args: nameArgs(name) } : undefined;
    }
    nameAs((who) => (isCaptive(who) ? { after: '[Captured Captain]' } : undefined));

    // ---- the bounty board --------------------------------------------------------------------

    /** The pirate captains with bounties on them, at sea or bound. */
    function bounties(): { captain: number; name: PirateName; bounty: number; map: number }[] {
      const list: { captain: number; name: PirateName; bounty: number; map: number }[] = [];
      for (const ship of npcShips()) {
        const data = shipOf(ship);
        const man = data ? creatureOf(data.captain) : undefined;
        if (!data || data.sort !== 'pirate' || !data.name || data.bounty === undefined || !man)
          continue;
        list.push({ captain: data.captain, name: data.name, bounty: data.bounty, map: man.map });
      }
      for (const who of hunts()) {
        const captive = huntOf(who)?.captive;
        const man = captive ? creatureOf(captive.serial) : undefined;
        if (captive && man && !list.some((one) => one.captain === captive.serial))
          list.push({
            captain: captive.serial,
            name: captive.name,
            bounty: captive.bounty,
            map: man.map,
          });
      }
      return list;
    }

    function useBoard(board: Thing, by: Being, index = 0): void {
      if (!engine.era.atLeast('hs')) return;
      const list = bounties();
      const first = Math.max(0, Math.min(index, list.length - 1));
      bountyBoard({
        first,
        shown: list.slice(first, first + 5),
        any: list.length > 0,
      }).showThen(by, (answer) => {
        if (!answer || !board.exists) return;
        if (answer.pressed === 'up') useBoard(board, by, first - 1);
        else if (answer.pressed === 'down') useBoard(board, by, first + 1);
      });
    }

    function placeBoards(): number {
      let made = 0;
      const placed = store.get<number[]>('boards') ?? [];
      for (const spot of BOARDS) {
        if (!open(spot.map)) continue;
        if (placed.some((serial) => shard.thing(serial)?.map === spot.map)) continue;
        const board = shard.create('bounty board', spot);
        if (!board) continue;
        board.setFixed(true);
        placed.push(board.serial);
        made++;
      }
      store.set(
        'boards',
        placed.filter((serial) => shard.thing(serial)?.exists),
      );
      return made;
    }
    function removeBoards(): number {
      let taken = 0;
      for (const serial of store.get<number[]>('boards') ?? []) {
        const board = shard.thing(serial);
        if (board?.exists) {
          board.remove();
          taken++;
        }
      }
      store.delete('boards');
      return taken;
    }

    // ---- the Sea Market's people speak of the pirates ----------------------------------------

    const blabbed = new Map<number, number>();
    onLogout((who) => void blabbed.delete(who.serial));
    every(5, () => {
      if (!engine.era.atLeast('hs')) return;
      const list = bounties();
      if (list.length === 0) return;
      const t = now();
      for (const who of shard.players()) {
        if (who.dead || !(who.in('the Sea Market') || who.in('the Tokuno Docks'))) continue;
        if ((blabbed.get(who.serial) ?? 0) > t) continue;
        const ours = list.filter((one) => one.map === who.map);
        if (ours.length === 0) continue;
        const teller = who
          .nearby(BLAB_RANGE)
          .find(
            (one) =>
              !one.isPlayer &&
              !one.dead &&
              (one.shop !== undefined || one.kind === 'galleonpilot' || one.kind === OFFICER),
          );
        if (!teller) continue;
        const pirate = oneOf(ours);
        const man = creatureOf(pirate.captain);
        if (!man) continue;
        const where =
          use<{ coordinates(at: { map: number; x: number; y: number }): string | undefined }>(
            'fishing',
          )?.coordinates({ map: man.map, x: man.x, y: man.y }) ?? '?????';
        const named =
          typeof pirate.name.name === 'number' ? `#${pirate.name.name}` : pirate.name.name;
        who.tellCliloc(between(BLAB[0], BLAB[1]), teller, { args: `${named}\t${where}` });
        blabbed.set(who.serial, t + BLAB_SECONDS * 1000);
      }
    });

    // ---- the bounty quest ----------------------------------------------------------------------

    /** Someone's galleon on the water, if they have one. */
    function galleonOf(who: Being): number | undefined {
      const list =
        (
          boats()?.status() as
            { ships?: { serial: number; owner: number; sort: string }[] } | undefined
        )?.ships ?? [];
      return list.find((one) => one.owner === who.serial && one.sort === 'galleon')?.serial;
    }
    /** Why the officer will not give someone the quest: no galleon (1116751), or a wrecked one (1116752). */
    function noQuest(who: Being): number | undefined {
      const ship = galleonOf(who);
      if (ship === undefined) return 1116751; // The ship you are captaining could not take on a pirate ship.  Bring a warship if you want this quest.
      if (boats()?.describe(ship)?.['scuttled'] === true) return 1116752; // Your ship is a mess!  Fix it first and then we can talk about catching pirates.
      return undefined;
    }

    /** The quest taken: a rope in the pack, and a pole at the bow of their galleon. */
    function accept(who: Being): void {
      const ship = galleonOf(who);
      if (ship === undefined) return;
      const hunt: Hunt = { ship, helpers: [] };
      const rope = who.give('binding rope', 1);
      if (rope) {
        rope.set('hunter', who.serial);
        hunt.rope = rope.serial;
      }
      const pole = makePole(ship);
      if (pole) hunt.pole = pole.serial;
      saveHunt(who.serial, hunt);
      emit('accepted', { by: who.serial, ship });
    }
    function makePole(ship: number): Thing | undefined {
      const info = boats()?.shipInfo(ship);
      if (!info) return undefined;
      const offset = POLE_OFFSET[info.type.deed] ?? 2;
      const spot = deckSpot(ship, 0, -offset) ?? {
        map: info.map,
        ...(() => {
          const [x, y] = turned(0, -offset, info.facing);
          return { x: info.x + x, y: info.y + y };
        })(),
        z: info.z + 5,
      };
      const pole = shard.create('binding pole', spot);
      if (!pole) return undefined;
      pole.setFixed(true);
      pole.set('ship', ship);
      engine.setHouseFitting(ship, pole, true);
      return pole;
    }
    /** The quest given up or done: the rope, the pole and a captive go. */
    function endHunt(who: number, keepCaptive = false): void {
      const hunt = huntOf(who);
      if (!hunt) return;
      for (const serial of [hunt.rope, hunt.pole]) {
        const thing = serial !== undefined ? shard.thing(serial) : undefined;
        if (thing?.exists) {
          if (thing.kind === 'binding pole') engine.setHouseFitting(hunt.ship, thing, false);
          thing.remove();
        }
      }
      if (hunt.captive && !keepCaptive) {
        const man = creatureOf(hunt.captive.serial);
        if (man) engine.remove(man);
      }
      saveHunt(who, undefined);
    }

    function useRope(rope: Thing, by: Being): void {
      if (!rope.holder?.is(by) || !engine.era.atLeast('hs')) return;
      const hunt = huntOf(by.serial);
      if (!hunt || hunt.captive) return;
      by.tellCliloc(1116720); // Who do you want to tie up?
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          if (!target || by.distanceTo(target) > 2) return;
          const ship = captainOf(target);
          const data = ship !== undefined ? shipOf(ship) : undefined;
          if (!data || data.sort !== 'pirate' || target.dead)
            return by.tell('They cannot by bound by that!');
          if (isCaptive(target)) return by.tell('That pirate is already bound to a ship!');
          if (!mayBind(target.hits, target.hitsMax)) return by.tellCliloc(1116756); // The pirate seems to have too much fight left to be bound.
          if (boats()?.shipOf(target) !== ship) return by.tell('They cannot by bound by that!');
          bind(by, target as Creature, ship!, data);
        },
        undefined,
        { ground: false },
      );
    }

    function bind(by: Being, captain: Creature, ship: number, data: NpcShip): void {
      const hunt = huntOf(by.serial);
      if (!hunt || !data.name) return;
      captain.stopFighting();
      captain.setWarMode(false);
      captain.data['captive'] = true;
      captain.data['pirateName'] = data.name;
      by.tellCliloc(1116721); // You begin binding the pirate.
      hunt.captive = {
        serial: captain.serial,
        bounty: data.bounty ?? BOUNTY_FALLBACK,
        name: data.name,
        shown: captain.name,
        female: captain.female,
      };
      hunt.helpers = helpersFor(captain, by);
      saveHunt(by.serial, hunt);
      // His ship is lost without him.
      if (data.sinksAt === undefined) startSinking(ship, data, 'taken');
      captain.setFrozen(true);
      // Disarmed, his weapon into his pack.
      for (const { thing, layer } of captain.worn())
        if ((layer === 1 || layer === 2) && captain.pack) thing.putIn(captain.pack);
      emit('bound', { by: by.serial, captain: captain.serial, ship, bounty: hunt.captive.bounty });
      after(2.5, () => {
        const rope = hunt.rope !== undefined ? shard.thing(hunt.rope) : undefined;
        if (rope?.exists) rope.remove();
        by.tell('Your crew uses the rope to bind the captain to the front of your galleon.');
        const now = huntOf(by.serial);
        if (now) saveHunt(by.serial, { ...now, rope: undefined });
        toPole(captain, hunt);
      });
    }

    /** A captive put beside the pole, a tile from it. */
    function toPole(captain: Creature, hunt: Hunt): void {
      const pole = hunt.pole !== undefined ? shard.thing(hunt.pole) : undefined;
      if (!pole?.spot) return;
      for (let i = 0; i < 20; i++) {
        const [dx, dy] = [between(-1, 1), between(-1, 1)];
        if (dx === 0 && dy === 0) continue;
        const at = { map: pole.map ?? 0, x: pole.spot.x + dx, y: pole.spot.y + dy };
        const z = engine.standableZ(at);
        if (z === undefined) continue;
        captain.moveTo({ ...at, z });
        break;
      }
      captain.setFrozen(true);
      captain.setHome({ map: captain.map, x: captain.x, y: captain.y, z: captain.z }, 0);
    }

    // Nobody harms a bound captain (Publish 68.3: "Players will no longer be able to kill captured Pirates from other players boats").
    forbid('harm', (by, target) =>
      isCaptive(target) ? 'They cannot be harmed.' : isCaptive(by) ? 'You are bound.' : undefined,
    );

    // A captive says something now and then to those near.
    every(60, () => {
      for (const who of hunts()) {
        const captive = huntOf(who)?.captive;
        const man = captive ? creatureOf(captive.serial) : undefined;
        if (!man || !man.nearby(7).some((one) => one.isPlayer)) continue;
        for (const listener of man.watchers())
          listener.tellCliloc(between(CAPTIVE_SAYS[0], CAPTIVE_SAYS[1]), man);
      }
    });

    /** Whether someone's quest is done: their captive near enough the officer, or a certificate in their pack. */
    function certificateOf(who: Being): Thing | undefined {
      const walk = (where: Thing | undefined): Thing | undefined => {
        for (const thing of where?.contents() ?? []) {
          if (thing.kind === 'death certificate' && thing.data['pirate']) return thing;
          if (thing.isContainer) {
            const found = walk(thing);
            if (found) return found;
          }
        }
        return undefined;
      };
      return walk(who.pack);
    }
    function broughtIn(who: Being): boolean {
      const captive = huntOf(who.serial)?.captive;
      const man = captive ? creatureOf(captive.serial) : undefined;
      return (
        man !== undefined &&
        engine
          .creatures()
          .some(
            (one) =>
              one.kind === OFFICER &&
              one.map === man.map &&
              one.distanceTo(man) <= BROUGHT_IN_RANGE,
          )
      );
    }
    every(2, () => {
      const ml = quests();
      if (!ml) return;
      for (const who of shard.players()) {
        if (!ml.holds(who, QUEST)) continue;
        const hunt = huntOf(who.serial);
        // Without a pole (the galleon docked or sunk), the quest is lost.
        const pole = hunt?.pole !== undefined ? shard.thing(hunt.pole) : undefined;
        if (!hunt || !pole?.exists) {
          ml.resign(who, QUEST);
          endHunt(who.serial);
          who.tell('Your bounty hunt is over: your ship is gone.');
          continue;
        }
        const held = ml.held(who).find((q) => q.key === QUEST);
        const done = broughtIn(who) || certificateOf(who) !== undefined ? 1 : 0;
        if (held && held.objectives[0]?.progress !== done) ml.progress(who, QUEST, 0, done);
      }
    });

    /** Whether the hunter has, now, what the officer pays for: the pirate bound and brought near him, or a death certificate in the pack. */
    const canTurnIn = (who: Being): boolean =>
      (broughtIn(who) && huntOf(who.serial)?.captive !== undefined) ||
      certificateOf(who) !== undefined;

    /** The officer pays: the bounty shared, and for a captain alive, something besides; the captive taken away. */
    function reward(who: Being): void {
      const hunt = huntOf(who.serial);
      const captured = broughtIn(who) && hunt?.captive !== undefined;
      const certificate = captured ? undefined : certificateOf(who);
      // The quest is ended only with one or the other at hand (`canTurnIn`, asked as it is turned in); never paid for nothing.
      if (!captured && !certificate) return endHunt(who.serial);
      const total = captured
        ? hunt!.captive!.bounty
        : Number(certificate?.data['bounty'] ?? BOUNTY_FALLBACK);
      const helpers = (
        captured
          ? hunt!.helpers
          : Array.isArray(certificate?.data['helpers'])
            ? (certificate!.data['helpers'] as number[])
            : []
      ).filter((serial) => serial !== who.serial);
      certificate?.remove();
      const everyone = [who.serial, ...helpers];
      const each = shares(total, everyone.length);
      for (const serial of everyone) {
        const one = shard.being(serial);
        if (one && !one.gone && one.isPlayer) {
          one.give('gold', each);
          if (captured) {
            const kind = oneOf(engine.era.atLeast('ej') ? EJ_CAPTURED_REWARDS : CAPTURED_REWARDS);
            const made = one.give(kind, kind === 'ruined ship plans' ? 1 : between(5, 10));
            if (made && kind === 'ruined ship plans') {
              const part = between(1, PLAN_PARTS);
              made.set('part', part);
              made.set('joined', [part]);
            }
            one.tellCliloc(kind === 'ruined ship plans' ? 1149838 : 1149840); // Here is something special! ... / Here is some special cannon ammunition.  It's imported!
          }
          one.tellCliloc(1149825, undefined, { args: `${total}\t${each}` }); // Here's your share of the ~1_val~ reward money, you get ~2_val~ gold.  You've earned it!
        } else {
          who.give('gold', each);
          for (const other of everyone) {
            const told = shard.being(other);
            if (other !== serial && told && !told.gone)
              told.tellCliloc(1149837, undefined, {
                args: `${each}\t${shard.nameOf(serial) ?? '?'}\t${who.name}`,
              }); // ~1_val~ gold is for ~2_val~, I can't find them so I'm giving this to Captain ~3_val~.
          }
        }
      }
      emit('rewarded', { by: who.serial, total, each, helpers: helpers.length, captured });
      endHunt(who.serial);
    }

    // ---- an Orc ship's plans ---------------------------------------------------------------------

    const joinedOf = (plans: Thing): number[] => {
      const joined = plans.data['joined'];
      if (Array.isArray(joined)) return (joined as number[]).slice().sort((a, b) => a - b);
      const part = Number(plans.data['part'] ?? 1);
      return [part];
    };
    function usePlans(plans: Thing, by: Being): void {
      if (!plans.holder?.is(by)) return;
      by.tellCliloc(1116785); // Target another piece of ship plans to combine.
      by.pickThen(
        (picked) => {
          const other = picked?.thing;
          if (!other || !plans.exists) return;
          if (!other.holder?.is(by)) return by.tell('That must be in your pack to combine.');
          if (other.kind !== 'ruined ship plans' || other.serial === plans.serial)
            return by.tellCliloc(1116786); // These do not fit together.
          combine(plans, other, by);
        },
        undefined,
        { ground: false },
      );
    }
    function combine(plans: Thing, other: Thing, by: Being): void {
      const mineParts = joinedOf(plans);
      const theirs = joinedOf(other);
      if (theirs.some((part) => mineParts.includes(part))) return by.tellCliloc(1116787); // This part is already attached.
      other.remove();
      by.sound(0x249);
      const joined = [...mineParts, ...theirs].sort((a, b) => a - b);
      if (joined.length >= PLAN_PARTS) {
        plans.remove();
        by.give('orc ship deed', 1);
        by.tellCliloc(1116788); // You have completed a deed for an Orc Ship!
        emit('orcShip', { by: by.serial });
        return;
      }
      plans.set('joined', joined);
      usePlans(plans, by);
    }
    function planLines(plans: Thing): TooltipLine[] {
      const joined = joinedOf(plans);
      const lines: TooltipLine[] = [{ cliloc: 1116747 }]; // Orc Ship
      if (joined.length === 1)
        lines.push({ cliloc: 1116776, args: `${joined[0]}\t${PLAN_PARTS}` }); // Part ~1_val~ of ~2_val~
      else {
        lines.push({ cliloc: 1116777, args: `${joined.length}\t${PLAN_PARTS}` }); // Parts ~1_val~ of ~2_val~
        lines.push({ cliloc: 1114057, args: `Contains Parts ${joined.join(', ')}` });
      }
      return lines;
    }
    function certificateLines(certificate: Thing): TooltipLine[] {
      const name = certificate.data['pirate'] as PirateName | undefined;
      return name ? [{ cliloc: PIRATE_NAME_LINE, args: nameArgs(name) }] : [];
    }

    // ---- when the server starts -------------------------------------------------------------------

    // A ship's people are saved with it, and it sails on (taking up its course again a little after, as one stopped
    // does). One left without its captain is crewed again, and sails on as it was (its hold, its pirate's name and
    // bounty); one whose captain was killed or taken goes on sinking.
    let crewed = 0;
    for (const ship of npcShips()) {
      const data = shipOf(ship);
      const captain = data ? creatureOf(data.captain) : undefined;
      // Its people are there (saved, or the scripts only read again).
      if (captain && captain.data['npcShip'] === ship) continue;
      if (data && (data.sinking === 'killed' || data.sinking === 'taken')) continue;
      if (
        engine.era.atLeast('hs') &&
        engine.attempt('npc ship crewed again', () => crewAgain(ship))
      ) {
        crewed++;
        continue;
      }
      // Nowhere on its deck for a captain (or not of the era): sunk, to be put out afresh.
      store.delete(`ship:${ship}`);
      if (boats()?.shipInfo(ship)) boats()?.sinkShip(ship);
    }
    if (crewed > 0) shard.log(`${crewed} NPC ships, saved without their people, crewed again.`);
    // A captive is bound again beside the pole, as he was: held there again (being held is not saved), or made
    // again where he was not saved.
    for (const who of hunts()) {
      const hunt = huntOf(who);
      const captive = hunt?.captive;
      if (!hunt || !captive) continue;
      const there = creatureOf(captive.serial);
      if (there) {
        there.setFrozen(true);
        continue;
      }
      const pole = hunt.pole !== undefined ? shard.thing(hunt.pole) : undefined;
      if (!pole?.exists || !pole.spot) {
        saveHunt(who, { ...hunt, captive: undefined });
        continue;
      }
      const man = shard.spawn('pirate captain', { map: pole.map ?? 0, ...pole.spot }) as
        Creature | undefined;
      if (!man) continue;
      man.data['captive'] = true;
      man.data['pirateName'] = captive.name;
      man.rename(captive.shown);
      if (captive.female !== man.female) man.setBody(captive.female ? 401 : 400);
      for (const { thing, layer } of man.worn())
        if ((layer === 1 || layer === 2) && man.pack) thing.putIn(man.pack);
      const next: Hunt = { ...hunt, captive: { ...captive, serial: man.serial } };
      saveHunt(who, next);
      toPole(man, next);
    }

    // ---- staff, the panel and the API --------------------------------------------------------------

    function describeShip(ship: number): Record<string, unknown> | undefined {
      const data = shipOf(ship);
      const info = boats()?.shipInfo(ship);
      if (!data || !info) return undefined;
      const captain = creatureOf(data.captain);
      return {
        serial: ship,
        sort: data.sort,
        zone: data.zone ?? null,
        kind: info.type.name,
        map: info.map,
        x: info.x,
        y: info.y,
        facing: ['north', 'east', 'south', 'west'][info.facing],
        captain: captain
          ? {
              serial: captain.serial,
              name: captain.name,
              hits: captain.hits,
              hitsMax: captain.hitsMax,
              captive: isCaptive(captain),
            }
          : null,
        pirateName: data.name ?? null,
        crew: crewAlive(data).length,
        bounty: data.bounty ?? null,
        fighting:
          focusOf(captainAlive(data), crewAlive(data))?.name ??
          (minds.get(ship)?.foe !== undefined ? shard.nameOf(minds.get(ship)!.foe!) : null) ??
          null,
        moving: boats()?.isMoving(ship) ?? false,
        sinksAt: data.sinksAt !== undefined ? new Date(data.sinksAt).toISOString() : null,
        sinking: data.sinking ?? null,
        since: new Date(data.since).toISOString(),
      };
    }

    function status(): unknown {
      return {
        highSeas: engine.era.atLeast('hs'),
        sail: mine.sail,
        zones: ZONES.map((zone) => ({
          key: zone.key,
          sort: zone.sort,
          map: zone.map,
          rect: zone.rect,
          publish: zone.publish,
          ships: inZone(zone),
          most: most(zone.map),
          open: open(zone.map),
        })),
        ships: npcShips().flatMap((ship) => describeShip(ship) ?? []),
        bounties: bounties().map((one) => ({
          captain: one.captain,
          name: one.name,
          bounty: one.bounty,
          map: one.map,
        })),
        hunts: hunts().map((who) => {
          const hunt = huntOf(who)!;
          return {
            hunter: who,
            hunterName: shard.nameOf(who) ?? null,
            ship: hunt.ship,
            captive: hunt.captive
              ? { serial: hunt.captive.serial, bounty: hunt.captive.bounty }
              : null,
            helpers: hunt.helpers.length,
          };
        }),
        boards: (store.get<number[]>('boards') ?? []).length,
      };
    }

    /** Staff's hand: put out a ship (in a zone, or at a spot), sink one, sink them all, a round of the spawner, the boards. */
    function staff(action: {
      act: string;
      sort?: NpcSort;
      zone?: string;
      map?: number;
      x?: number;
      y?: number;
      serial?: number;
    }): string | { error: string } {
      if (!engine.era.atLeast('hs'))
        return { error: 'Pirates and merchants sail from High Seas on.' };
      switch (action.act) {
        case 'spawn': {
          const zone = ZONES.find((one) => one.key === action.zone);
          const sort = zone?.sort ?? action.sort ?? 'pirate';
          if (
            !zone &&
            (action.map === undefined || action.x === undefined || action.y === undefined)
          )
            return { error: 'Say a zone, or a map, x and y.' };
          const made = spawn(
            sort,
            { map: zone?.map ?? action.map!, x: action.x ?? 0, y: action.y ?? 0 },
            zone?.key,
          );
          return made !== undefined
            ? `A ${sort}'s ship (0x${made.toString(16)}) has been put out.`
            : { error: 'No ship would fit there.' };
        }
        case 'sink': {
          const ship =
            action.serial !== undefined
              ? (boats()?.find(action.serial) ?? action.serial)
              : undefined;
          if (ship === undefined || !shipOf(ship))
            return { error: "That is no pirate's or merchant's ship." };
          sinkNow(ship, 'staff');
          return 'It was sunk.';
        }
        case 'clear': {
          const all = npcShips();
          for (const ship of all) sinkNow(ship, 'staff');
          return `${all.length} ship${all.length === 1 ? ' was' : 's were'} sunk.`;
        }
        case 'round':
          return `${spawnRound()} ship${'s'} put out.`;
        case 'boards':
          return `${placeBoards()} bounty board${'s'} placed.`;
        case 'unboards':
          return `${removeBoards()} bounty board${'s'} taken away.`;
      }
      return { error: 'Say what to do: spawn, sink, clear, round, boards or unboards.' };
    }

    command('npcships', {
      access: 'admin',
      usage: 'npcships [spawn pirate|merchant | round | clear | boards]',
      help: "says how the pirates and merchants stand; spawn puts one out where you stand at sea (or ahead of you), round fills every stretch of sea, clear sinks them all, boards places the Sea Market's bounty boards",
      run(by, args) {
        if (args[0] === 'spawn') {
          const said = staff({
            act: 'spawn',
            sort: args[1] === 'merchant' ? 'merchant' : 'pirate',
            map: by.map,
            x: by.x,
            y: by.y,
          });
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        if (args[0] && ['round', 'clear', 'boards', 'unboards'].includes(args[0])) {
          const said = staff({ act: args[0] });
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        by.tell(JSON.stringify(status()));
      },
    });

    function emit(type: string, data: Record<string, unknown>): void {
      shard.emit(type, data);
    }

    provide('npc-ships', {
      spawn,
      isNpcShip: (ship: number) => shipOf(ship) !== undefined,
      sortOf: (ship: number) => shipOf(ship)?.sort,
      useBoard: (board: Thing, by: Being) => useBoard(board, by),
      useRope,
      usePlans,
      certificateLines,
      planLines,
      nameLine,
      status,
      // The quest's (game/features/sea-market/quests.ts).
      noQuest,
      accept,
      canTurnIn,
      reward,
      resigned: (who: Being) => endHunt(who.serial),
      // The Sea Market's, the panel's and the API's.
      placeBoards,
      removeBoards,
      describeShip,
      staff,
      think,
    } satisfies NpcShips & Record<string, unknown>);
  },
  {
    since: 'hs',
    about:
      "High Seas' pirate and merchant ships: put out on the seas of Felucca, Trammel and Tokuno, sailing their courses, hunting or fleeing and firing their cannons, their captains, crews and holds; the Sea Market's bounty board, its people's talk of the pirates, and the professional bounty quest with its binding rope and pole, death certificates and rewards, and the Orc ship's plans.",
  },
);
