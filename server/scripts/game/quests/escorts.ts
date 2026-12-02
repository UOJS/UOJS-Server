import { system, type Being, type Creature } from '@uojs/server/scripting';
import { sayCliloc } from '../people/_people.ts';
import { payIntoAccount } from '../economy/_bank.ts';

/**
 * Escorts: townsfolk who want taking somewhere, and pay on arrival. The escortable people themselves are
 * people/townsfolk/escorts.ts; this is what they do.
 *
 * - Each is bound for somewhere, chosen when first asked: a town (Cove,
 *   Britain, Jhelom, Minoc, Ocllo, Trinsic, Vesper, Yew, Skara Brae, Nujel'm,
 *   Moonglow or Magincia), or for a seeker of adventure a dungeon (Covetous,
 *   Deceit, Despise, Destard, Hythloth, Shame or Wrong): never the one it
 *   stands in. Those are the lists before Mondain's Legacy; from it on every
 *   escort, a seeker of adventure too, is bound for Cove, Serpent's Hold,
 *   Jhelom or Nujel'm. Where they are is the content folder's regions of
 *   Felucca, on either Britannia (Ocllo is called Haven on Trammel).
 * - Asked within three paces ("destination", or from its menu) it says
 *   where it is going. Told "I will take thee" (or by the menu), it follows
 *   whoever said it: not someone who has an escort already, nor one who set
 *   out with another less than five minutes ago (kept with the character, so
 *   leaving the game does not shorten the rest). It takes no orders, and
 *   counts as a follower (one of a master's hands). From its menu its escort
 *   may also abandon it, and it is gone at once.
 * - Left behind (its escort on another map, more than thirty tiles off,
 *   dead, or gone) it waits where it is; after two minutes of that it gives
 *   up ("Hmmm.  I seem to have lost my master."), its escort is told, and it
 *   is gone five seconds later.
 * - Brought within its destination it thanks its escort and pays them 500
 *   to 1,000 gold (in the pack, else the bank, else at their feet), and they
 *   gain ten fame and Compassion (game/social/virtues.ts): 200, or 400 for a
 *   prisoner freed from a camp. Thirty seconds later it is gone.
 * - A prisoner in a camp (game/world/camps.ts) is in chains and cannot
 *   walk until someone takes it.
 *
 * - From Mondain's Legacy on a quest's giver may be an escort itself
 *   (game/quests/ml-quests.ts): accepting its quest sets it following the
 *   player, bound for the quest's region on whatever map that is. It is led
 *   as any escort is (one at a time, five minutes' rest between them, given up
 *   on after two minutes out of sight), but pays nothing itself: arriving, being
 *   lost or being abandoned ("Abandon Escort", 6102, from its menu) is told to
 *   the quest's system, which says what comes of it.
 *
 * Offered as "escorts": for the escorts' own thinking, their menu, and the
 * camps that hold prisoners.
 */

const TOWNS = [
  'Cove',
  'Britain',
  'Jhelom',
  'Minoc',
  'Ocllo',
  'Trinsic',
  'Vesper',
  'Yew',
  'Skara Brae',
  "Nujel'm",
  'Moonglow',
  'Magincia',
];
const DUNGEONS = ['Covetous', 'Deceit', 'Despise', 'Destard', 'Hythloth', 'Shame', 'Wrong'];
/** From Mondain's Legacy on, every escort, seekers of adventure too, is bound for one of four towns. */
const ML_TOWNS = ['Cove', "Serpent's Hold", 'Jhelom', "Nujel'm"];
const TRAMMEL = 1;
const ASK_RANGE = 3;
const REST_SECONDS = 5 * 60;
const LOST_SECONDS = 2 * 60;

/**
 * What an escort knows: where it is bound, when it last saw its escort, and whether it is done
 * (paid, or given up) and when it goes then (`goneAt`). A quest's escort knows the system whose
 * quest it is (`for`). Times are on the game's clock, which runs on over a restart.
 */
interface Escort {
  bound?: string;
  lastSeen?: number;
  done?: boolean;
  goneAt?: number;
  for?: string;
}

/** What the system whose quest an escort is on is told of it. */
export interface QuestEscortOwner {
  /** Brought within the region it was bound for: it has said so, and is gone five seconds later. */
  escortArrived(escort: Creature, escorter: Being): void;
  /** Left out of sight two minutes: it is about to give up, and is gone five seconds later. */
  escortLost(escort: Creature, escorter: Being | undefined): void;
  /** Let go by its escort from its menu: it is gone at once. */
  escortAbandoned(escort: Creature, by: Being): void;
}

interface Pets {
  adopt(
    pet: Creature,
    master: Being,
    loyalty?: number,
    id?: number,
    terms?: { escort?: boolean },
  ): void;
  release(pet: Creature, why: 'released' | 'wild'): void;
  order(pet: Creature, what: 'follow' | 'stay', target?: Being): void;
  handsFull(master: Being): number;
  slotsOf(creature: Being): number;
  readonly hands: number;
}

export interface Escorts {
  /** Whether a creature is one that may be escorted. */
  isEscort(who: Being): boolean;
  /** Where an escort is bound, choosing if it has not yet; nothing once it is done. */
  destination(escort: Creature): string | undefined;
  /** An escort's thought: whether its escort is still with it, and whether it has arrived. */
  think(escort: Creature): void;
  /** Someone asks where it is going. True if it answered. */
  ask(escort: Creature, by: Being): boolean;
  /** Someone offers to take it. True if it goes with them. */
  take(escort: Creature, by: Being): boolean;
  /** Chains an escort where it stands, a prisoner, until someone takes it. */
  imprison(escort: Creature): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  /**
   * Why someone may not set out with a quest's escort now, as the escort
   * would say it (the client's words by number, or words of its own); 'theirs'
   * if it is already theirs; nothing if they may.
   */
  leadProblem(escort: Creature, by: Being): number | string | undefined;
  /** Sets a quest's escort following someone, bound for a region by name, for the quest of a system (`owner`, told what becomes of it). */
  lead(escort: Creature, by: Being, region: string, owner: string): boolean;
  /** Lets a quest's escort go: it follows nobody, and is gone so many seconds later. */
  dismiss(escort: Creature, seconds: number): void;
  /** The escort someone is taking now, if any. */
  escortOf(by: Being): Creature | undefined;
}

export default system(
  'escorts',
  ({ engine, shard, use, provide, onSpeech, onArrive, on, every }) => {
    const pets = (): Pets | undefined => use<Pets>('pets');
    const isEscort = (who: Being): boolean => !who.isPlayer && who.data['escortable'] === true;
    /** A quest's escort, while it is on its way. */
    const questLed = (who: Being): boolean =>
      !who.isPlayer && typeof (who.data['escort'] as Escort | undefined)?.for === 'string';
    const ownerOf = (state: Escort): QuestEscortOwner | undefined =>
      state.for ? use<QuestEscortOwner>(state.for) : undefined;
    const stateOf = (escort: Being): Escort => {
      const known = escort.data['escort'] as Escort | undefined;
      if (known) return known;
      const fresh: Escort = {};
      escort.data['escort'] = fresh;
      return fresh;
    };
    /** Whom each player is escorting, by serial. */
    const escorting = new Map<number, number>();
    /** Where the escort is bound, under its name on this map. */
    const called = (place: string, map: number): string =>
      place === 'Ocllo' && map === TRAMMEL ? 'Haven' : place;
    /** Whether a spot is within a place: in Felucca's region of that name, on either Britannia (and on no other map, where the same spot is somewhere else). */
    const within = (place: string, at: Being): boolean =>
      at.map <= TRAMMEL && engine.inPlace(place, { map: 0, x: at.x, y: at.y });

    /**
     * When someone last set out with an escort is kept with them, by the real
     * clock: leaving the game does not shorten the rest, nor a restart lengthen it.
     */
    const setOut = (by: Being): void => by.save('lastEscortAt', engine.wallClock());
    /** The seconds of rest someone still owes before setting out again: below nought, none. */
    const restLeft = (by: Being): number => {
      const last = by.saved['lastEscortAt'];
      return typeof last === 'number' ? last + REST_SECONDS - engine.wallClock() : -1;
    };

    function destination(escort: Creature): string | undefined {
      const state = stateOf(escort);
      if (state.done) return undefined;
      if (state.bound || state.for) return state.bound;
      const places = engine.era.atLeast('ml')
        ? ML_TOWNS
        : escort.kind === 'seekerofadventure'
          ? DUNGEONS
          : TOWNS;
      const possible = places.filter((place) => !within(place, escort));
      state.bound = possible[Math.floor(Math.random() * possible.length)];
      return state.bound;
    }

    /** Whoever is escorting it, if they are still with it; one who has been away too long is given up on. */
    function escorterOf(escort: Creature): Being | undefined {
      const master = escort.master;
      if (escort.masterSerial === undefined) return undefined;
      const state = stateOf(escort);
      const now = engine.now();
      const away =
        !master ||
        master.gone ||
        master.map !== escort.map ||
        master.distanceTo(escort) > 30 ||
        master.dead;
      if (away) {
        if (now - (state.lastSeen ?? now) >= LOST_SECONDS) {
          engine.attempt('escorts, a quest escort lost', () =>
            ownerOf(state)?.escortLost(escort, master),
          );
          master?.tellCliloc(1042473); // You have lost the person you were escorting.
          sayCliloc(escort, 1005653); // Hmmm.  I seem to have lost my master.
          giveUp(escort, master);
          return undefined;
        }
        if (escort.data['escortOrder'] !== 'stay') pets()?.order(escort, 'stay');
        escort.data['escortOrder'] = 'stay';
        return master;
      }
      if (escort.data['escortOrder'] !== 'follow') follow(escort);
      state.lastSeen = now;
      return master;
    }

    /** It follows its escort, out of its chains if it was a prisoner. */
    function follow(escort: Creature): void {
      escort.data['escortOrder'] = 'follow';
      pets()?.order(escort, 'follow');
      escort.data['cantWalk'] = false;
    }

    /** It goes with nobody now, and is gone a while later. */
    function giveUp(escort: Creature, master: Being | undefined, seconds = 5): void {
      const state = stateOf(escort);
      state.done = true;
      if (master) escorting.delete(master.serial);
      else
        for (const [player, serial] of escorting)
          if (serial === escort.serial) escorting.delete(player);
      if (escort.masterSerial !== undefined) pets()?.release(escort, 'released');
      // When it goes is kept with it, so that one saved meanwhile still goes after a restart.
      state.goneAt = engine.now() + seconds;
      escort.after(seconds, () => escort.remove());
    }

    function ask(escort: Creature, by: Being): boolean {
      const place = destination(escort);
      if (!place || by.dead) return false;
      const escorter = escorterOf(escort);
      if (!escorter) {
        escort.say(`I am looking to go to ${called(place, by.map)}, will you take me?`);
        return true;
      }
      if (escorter.is(by)) {
        escort.say(`Lead on! Payment will be made when we arrive in ${called(place, by.map)}.`);
        return true;
      }
      return false;
    }

    function take(escort: Creature, by: Being): boolean {
      const place = destination(escort);
      if (!place || by.dead || !by.isPlayer || escorterOf(escort)) return false;
      const current = shard.being(escorting.get(by.serial) ?? 0);
      if (current && !current.gone && current.masterSerial === by.serial) {
        escort.say('I see you already have an escort.');
        return false;
      }
      const rest = restLeft(by);
      if (rest >= 0) {
        const minutes = Math.ceil(rest / 60);
        escort.say(
          `You must rest ${minutes} minute${minutes === 1 ? '' : 's'} before we set out on this journey.`,
        );
        return false;
      }
      const helpers = pets();
      if (!helpers) return false;
      // A follower like any other: it takes one of its escort's hands, and will not go with one who has none free (saying nothing).
      if (helpers.handsFull(by) + helpers.slotsOf(escort) > helpers.hands && !by.isStaff)
        return false;
      helpers.adopt(escort, by, 100, undefined, { escort: true });
      setOut(by);
      escorting.set(by.serial, escort.serial);
      stateOf(escort).lastSeen = engine.now();
      follow(escort);
      escort.say(`Lead on! Payment will be made when we arrive in ${called(place, by.map)}.`);
      engine.announce('escort.taken', {
        escort: engine.describe(escort),
        by: engine.describe(by),
        destination: place,
      });
      return true;
    }

    /** Whether it has been brought where it was going: then it pays, and its escort gains for it. A quest's escort leaves that to its quest. */
    function arrived(escort: Creature): boolean {
      const place = destination(escort);
      const state = stateOf(escort);
      // A quest's escort is bound for a region of the map it is on, a town's or one a script marked out.
      const there =
        place !== undefined &&
        (state.for
          ? engine.inPlace(place, { map: escort.map, x: escort.x, y: escort.y }) || escort.in(place)
          : within(place, escort));
      if (!place || !there) return false;
      const escorter = escorterOf(escort);
      if (!escorter) return false;
      sayCliloc(escort, 1042809, escorter.name); // We have arrived! I thank thee, ~1_PLAYER_NAME~! I have no further need of thy services. Here is thy pay.
      if (state.for) {
        giveUp(escort, escorter, 5);
        engine.attempt('escorts, a quest escort arrived', () =>
          ownerOf(state)?.escortArrived(escort, escorter),
        );
        engine.announce('escort.arrived', {
          escort: engine.describe(escort),
          by: engine.describe(escorter),
          destination: place,
          gold: 0,
          prisoner: false,
          quest: true,
        });
        return true;
      }
      const prisoner = escort.data['prisoner'] === true;
      const gold = 500 + Math.floor(Math.random() * 501);
      if (escorter.pack?.fits(0x0eed, gold)) escorter.give('gold', gold);
      // From Time of Legends, into the account.
      else if (payIntoAccount(escorter, gold)) escorter.refreshStatus();
      else if (escorter.bankBox.fits(0x0eed, gold)) escorter.bankBox.add('gold', gold);
      else
        shard.create(
          'gold',
          { map: escorter.map, x: escorter.x, y: escorter.y, z: escorter.z },
          gold,
        );
      giveUp(escort, escorter, 30);
      use<{ awardFame(who: Being, offset: number, tell?: boolean): void }>('fame')?.awardFame(
        escorter,
        10,
        true,
      );
      use<{ compassion(who: Being, prisoner: boolean): void }>('virtues')?.compassion(
        escorter,
        prisoner,
      );
      engine.announce('escort.arrived', {
        escort: engine.describe(escort),
        by: engine.describe(escorter),
        destination: place,
        gold,
        prisoner,
      });
      return true;
    }

    function think(escort: Creature): void {
      if (stateOf(escort).done) return;
      escorterOf(escort);
      if (escort.gone) return;
      arrived(escort);
    }

    function imprison(escort: Creature): void {
      escort.data['prisoner'] = true;
      escort.data['cantWalk'] = true;
      escort.setHome(escort, 0);
    }

    // It looks about it each step it takes.
    onArrive((who) => {
      if ((isEscort(who) || questLed(who)) && !stateOf(who).done && who.masterSerial !== undefined)
        arrived(who as Creature);
    });

    // A quest's escort has no thinking of its own to call `think`: every second it is asked whether its escort is still with it.
    every(1, () => {
      for (const serial of [...escorting.values()]) {
        const escort = shard.being(serial) as Creature | undefined;
        if (escort && !escort.gone && questLed(escort)) think(escort);
      }
    });

    // The scripts read again, the escorts being taken are found again by their masters. (One being
    // taken is not saved, as a summoned creature is not: it is gone at a restart.) One that was done,
    // paying or giving up, goes when it was to, after a restart too where it was saved.
    for (const one of engine.creatures()) {
      if (!isEscort(one) && !questLed(one) && !(one.data['escort'] as Escort | undefined)?.done)
        continue;
      const state = stateOf(one);
      if (state.done) {
        const left = (state.goneAt ?? 0) - engine.now();
        if (left > 0) one.after(left, () => one.remove());
        else one.remove();
      } else if (one.masterSerial !== undefined) escorting.set(one.masterSerial, one.serial);
    }

    // Spoken to within three paces.
    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.toLowerCase();
      const asking = keywords.includes(0x1d) || said.includes('destination');
      const taking = keywords.includes(0x1e) || said.includes('i will take thee');
      if (!asking && !taking) return;
      for (const escort of engine.beingsNear(speaker, ASK_RANGE).filter(isEscort) as Creature[]) {
        if (escort.dead || !destination(escort)) continue;
        if (taking ? take(escort, speaker) : ask(escort, speaker)) return;
      }
    });

    // One whose escort leaves the game is waited for, as for one who wandered off; one who dies is mourned no more than that.
    on('mobile.death', (data) => {
      const victim = data['victim'] as { serial?: number } | undefined;
      if (victim?.serial === undefined) return;
      for (const [player, serial] of escorting)
        if (serial === victim.serial) escorting.delete(player);
    });

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      // A quest's escort: its escort may abandon it, which fails the quest.
      if (questLed(target) && !viewer.dead && target.masterSerial === viewer.serial) {
        const escort = target as Creature;
        if (stateOf(escort).done) return [];
        return [
          {
            cliloc: 6102, // Abandon Escort
            range: ASK_RANGE,
            run: () => {
              const state = stateOf(escort);
              engine.attempt('escorts, a quest escort abandoned', () =>
                ownerOf(state)?.escortAbandoned(escort, viewer),
              );
              abandon(escort, viewer);
            },
          },
        ];
      }
      if (!isEscort(target) || viewer.dead) return [];
      const escort = engine.creatures().find((one) => one.serial === target.serial);
      if (!escort || !destination(escort)) return [];
      const escorter = escorterOf(escort);
      const entries: { cliloc: number; range: number; run: () => void }[] = [];
      if (!escorter || escorter.is(viewer))
        entries.push({ cliloc: 3006100, range: ASK_RANGE, run: () => void ask(escort, viewer) }); // Ask Destination
      if (!escorter)
        entries.push({ cliloc: 3006101, range: ASK_RANGE, run: () => void take(escort, viewer) }); // Accept Escort
      else if (escorter.is(viewer))
        entries.push({ cliloc: 3006102, range: ASK_RANGE, run: () => abandon(escort, viewer) }); // Abandon Escort
      return entries;
    }

    /** Its escort lets it go: it is gone at once, as OSI seems to have it. */
    function abandon(escort: Creature, by: Being): void {
      escorting.delete(by.serial);
      engine.announce('escort.abandoned', {
        escort: engine.describe(escort),
        by: engine.describe(by),
      });
      escort.remove();
    }

    // ---- a quest's escort (ml-quests.ts) ----

    function leadProblem(escort: Creature, by: Being): number | string | undefined {
      const state = stateOf(escort);
      if (state.done) return 500898; // I am sorry, but I do not wish to go anywhere.
      if (escort.masterSerial !== undefined)
        return escort.masterSerial === by.serial ? 'theirs' : 500897; // I am already being led!
      if (by.map !== escort.map || by.distanceTo(escort) > 5) return 500348; // I am too far away to do that.
      const current = shard.being(escorting.get(by.serial) ?? 0);
      if (current && !current.gone && current.masterSerial === by.serial) return 500896; // I see you already have an escort.
      const rest = restLeft(by);
      if (rest >= 0) {
        const minutes = Math.ceil(rest / 60);
        return `You must rest ${minutes} minute${minutes === 1 ? '' : 's'} before we set out on this journey.`;
      }
      return undefined;
    }

    function lead(escort: Creature, by: Being, region: string, owner: string): boolean {
      const helpers = pets();
      if (!helpers || !by.isPlayer || escort.masterSerial !== undefined) return false;
      // It takes none of its escort's hands.
      helpers.adopt(escort, by, 100, undefined, { escort: true });
      escort.data['escort'] = {
        bound: region,
        for: owner,
        lastSeen: engine.now(),
      } satisfies Escort;
      setOut(by);
      escorting.set(by.serial, escort.serial);
      follow(escort);
      engine.announce('escort.taken', {
        escort: engine.describe(escort),
        by: engine.describe(by),
        destination: region,
        quest: true,
      });
      return true;
    }

    function escortOf(by: Being): Creature | undefined {
      const escort = shard.being(escorting.get(by.serial) ?? 0) as Creature | undefined;
      return escort && !escort.gone && escort.masterSerial === by.serial ? escort : undefined;
    }

    provide('escorts', {
      isEscort,
      destination,
      think,
      ask,
      take,
      imprison,
      menu,
      leadProblem,
      lead,
      dismiss: (escort: Creature, seconds: number) => giveUp(escort, escort.master, seconds),
      escortOf,
    } satisfies Escorts);
  },
  'Escorts: townsfolk to be taken to a town or a dungeon, who pay on arrival and earn their escort Compassion.',
);
