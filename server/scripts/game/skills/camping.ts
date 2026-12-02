import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { agreed, confirmDialog, previews, windowKind, type ConfirmOptions } from '../_ui/index.ts';

/**
 * Camping: kindling, campfires and bedrolls, in every era.
 *
 * Kindling, double-clicked within two paces, is lit with Camping (checked
 * from nothing to a hundred: 501696 on failing): where it lies, if it lies
 * on the ground, or else on a free tile beside the camper that they can see,
 * north, west, south or east (501695 if there is none). Nobody lights a fire
 * in a dungeon. One piece of kindling is used; what is left of a pile on the
 * ground goes into the pack.
 *
 * The campfire burns for a minute, dies down for half a minute, is out for
 * ten seconds and is gone; it is never saved. While it burns, each player
 * within seven tiles is told it would take a few moments to secure their
 * camp (500620), and after thirty seconds near it that the camp is now
 * secure (500621). Walking off, or the fire going out, loses the camp.
 *
 * A bedroll lying on the ground is unrolled by a double-click (lengthways
 * from where the camper stands) and rolled up by another. Rolled up in a
 * secure camp, it offers to log the camper out (a gump, for ten
 * seconds): if they go on, the bedroll goes into their pack and they leave
 * the game at once, without lingering (game/world/logout.ts). Either way the camp is
 * then to be made again.
 *
 * Offered as "camping".
 */

export const CAMPFIRE = { burning: 0x0de3, dying: 0x0de9, out: 0x0dea } as const;
export const BEDROLL = { rolled: 0x0a57, northSouth: 0x0a55, eastWest: 0x0a56 } as const;
/** How near a campfire someone must be to make a secure camp. */
const SECURE_RANGE = 7;
const REACH = 2;

export interface Camping {
  /** Lights a piece of kindling into a campfire, as a double-click on it does. */
  light(by: Being, kindling: Thing): void;
  /** Whether someone's camp is secure now. */
  secure(who: Being): boolean;
  /** A bedroll double-clicked: unrolled or rolled up, and the offer to sleep. */
  useBedroll(by: Being, bedroll: Thing): void;
}

interface Camper {
  fire: number;
  /** When they came to the fire, by the game's clock in seconds. */
  since: number;
  safe: boolean;
}

const CAMP_WINDOW = windowKind(0x7d45, import.meta.url, 'logging out via camping');

/** Whether to sleep in the camp and leave the game: CONTINUE agrees. It closes by itself after ten seconds. */
const CAMP_QUESTION: ConfirmOptions = {
  title: 'Logging out via camping',
  text: 'Using a bedroll in the safety of a camp will log you out of the game safely. If this is what you wish to do choose CONTINUE and you will be logged out. Otherwise, select the CANCEL button to avoid logging out at this time. The camp will remain secure for 10 seconds at which time this window will close and you not be logged out.',
  yes: { cliloc: 1011011 }, // CONTINUE
  kind: CAMP_WINDOW,
  closeAfter: 10,
};
/** The question, in the shard's theme. */
const campSheet = () => confirmDialog(CAMP_QUESTION);

previews(
  'camping logout',
  { asked: campSheet },
  {
    description: 'A bedroll used, rolled up, in a secure camp: to sleep there and leave the game.',
    file: import.meta.url,
  },
);

export default system(
  'camping',
  ({ engine, shard, store, provide, use, every }) => {
    /** The fires burning, by serial, with when each was lit; kept in the store too, so that reading the scripts again does not leave one burning for ever. */
    const fires = new Map<number, number>(store.get<[number, number][]>('fires') ?? []);
    const keepFires = (): void => store.set('fires', [...fires]);
    /** Each player's camp, by serial: one at a time. */
    const campers = new Map<number, Camper>();
    /** Those asked whether to sleep, and how to take the question away. */
    const asking = new Map<number, () => void>();

    const reachable = (by: Being, thing: Thing): boolean => {
      if (thing.holder) return thing.holder.is(by);
      return thing.spot !== undefined && thing.map === by.map && by.distanceTo(thing.spot) <= REACH;
    };

    /** Where a fire may be lit: on the kindling's own spot, or a free tile beside the camper that they can see. */
    function fireSpot(by: Being, kindling: Thing): Spot | undefined {
      if (engine.placeAt(by)?.kind === 'dungeon') return undefined;
      const lies = kindling.spot;
      if (lies && !kindling.holder) return { map: by.map, x: lies.x, y: lies.y, z: lies.z ?? by.z };
      const free: Spot[] = [];
      for (const [dx, dy] of [
        [0, -1],
        [-1, 0],
        [0, 1],
        [1, 0],
      ] as const) {
        const at = { map: by.map, x: by.x + dx, y: by.y + dy, z: by.z };
        const z = engine.standableZ(at);
        if (z === undefined) continue;
        const spot = { ...at, z };
        if (shard.at(spot).length === 0 && by.lineTo(spot)) free.push(spot);
      }
      return free[Math.floor(Math.random() * free.length)];
    }

    function light(by: Being, kindling: Thing): void {
      if (!reachable(by, kindling)) return by.tellCliloc(1019045, by); // I can't reach that.
      const at = fireSpot(by, kindling);
      if (!at) return by.tellCliloc(501695); // There is not a spot nearby to place your campfire.
      if (!by.checkSkill('Camping', by.skill('Camping') / 100)) return by.tellCliloc(501696); // You fail to ignite the campfire.
      const wasOnGround = !kindling.holder;
      kindling.consume(1);
      if (kindling.exists && wasOnGround && by.pack) kindling.putIn(by.pack);
      const fire = shard.create('campfire', at);
      if (!fire) return;
      fire.setFixed(true);
      fires.set(fire.serial, engine.now());
      keepFires();
    }

    const fireOf = (camper: Camper): Thing | undefined => shard.thing(camper.fire);
    /** Whether someone is still at their camp: the fire burning (or dying down) and within reach. */
    function stillThere(who: Being, camper: Camper): boolean {
      const fire = fireOf(camper);
      const lies = fire?.spot;
      return (
        fire !== undefined &&
        fire.exists &&
        fire.graphic !== CAMPFIRE.out &&
        lies !== undefined &&
        fire.map === who.map &&
        who.distanceTo(lies) <= SECURE_RANGE
      );
    }

    function leaveCamp(serial: number): void {
      campers.delete(serial);
    }

    // Once a second: each fire burns down, and those near it make camp.
    every(1, () => {
      const now = engine.now();
      for (const [serial, lit] of fires) {
        const fire = shard.thing(serial);
        // Gone, or lit before the server last started (whose clock begins again): it is over.
        const age = now - lit;
        if (!fire?.exists || age < 0 || age >= 100) {
          fires.delete(serial);
          keepFires();
          if (fire?.exists && fire.madeAs === 'campfire') fire.remove();
          continue;
        }
        const graphic = age >= 90 ? CAMPFIRE.out : age >= 60 ? CAMPFIRE.dying : CAMPFIRE.burning;
        if (fire.graphic !== graphic) engine.setGraphic(fire, graphic);
      }
      for (const [serial, camper] of campers) {
        const who = shard.being(serial);
        if (!who?.connected || !stillThere(who, camper)) {
          leaveCamp(serial);
          continue;
        }
        if (!camper.safe && now - camper.since >= 30) {
          camper.safe = true;
          who.tellCliloc(500621); // The camp is now secure.
        }
      }
      for (const serial of fires.keys()) {
        const fire = shard.thing(serial);
        const lies = fire?.spot;
        if (!fire || !lies || fire.graphic === CAMPFIRE.out || fire.map === undefined) continue;
        for (const who of engine.beingsNear({ ...lies, map: fire.map }, SECURE_RANGE)) {
          if (!who.isPlayer || !who.connected || campers.has(who.serial)) continue;
          campers.set(who.serial, { fire: serial, since: now, safe: false });
          who.tellCliloc(500620); // You feel it would take a few moments to secure your camp.
        }
      }
    });

    function secure(who: Being): boolean {
      const camper = campers.get(who.serial);
      return camper !== undefined && camper.safe && stillThere(who, camper);
    }

    function useBedroll(by: Being, bedroll: Thing): void {
      if (bedroll.holder || bedroll.container || !bedroll.spot) return;
      if (!reachable(by, bedroll)) return by.tellCliloc(1019045, by); // I can't reach that.
      if (bedroll.graphic !== BEDROLL.northSouth && bedroll.graphic !== BEDROLL.eastWest) {
        // Unrolled lengthways from the camper: north or south of it, or east or west.
        const lies = bedroll.spot;
        const [dx, dy] = [lies.x - by.x, lies.y - by.y];
        engine.setGraphic(
          bedroll,
          Math.abs(dy) >= Math.abs(dx) ? BEDROLL.northSouth : BEDROLL.eastWest,
        );
        return;
      }
      engine.setGraphic(bedroll, BEDROLL.rolled);
      if (asking.has(by.serial) || !secure(by)) return;
      const camper = campers.get(by.serial);
      let answered = false;
      // The camp stays secure for the question for ten seconds; then the window closes, told as a
      // close, and the camp is to be made again.
      const close = campSheet().showThen(by, (answer) => {
        answered = true;
        asking.delete(by.serial);
        // The question was for this camp: one made since is another's.
        if (campers.get(by.serial) !== camper) return;
        const safe = secure(by);
        leaveCamp(by.serial);
        const near =
          bedroll.exists &&
          !bedroll.holder &&
          !bedroll.container &&
          bedroll.spot !== undefined &&
          bedroll.map === by.map &&
          by.distanceTo(bedroll.spot) <= REACH;
        if (!agreed(answer, CAMP_QUESTION) || !safe || !near || !by.pack) return;
        bedroll.putIn(by.pack);
        use<{ campedOut(who: Being): void }>('logout')?.campedOut(by);
        by.logOut();
      });
      if (!answered) asking.set(by.serial, close);
    }

    provide('camping', { light, secure, useBedroll } satisfies Camping);
  },
  'Camping: kindling lit into a campfire, a camp made secure beside it, and a bedroll to sleep in and leave the game at once.',
);
