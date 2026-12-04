import {
  effectiveEntries,
  system,
  type Being,
  type Shape,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Pets } from '../../creatures/pets.ts';
import { fillTreasure, findIn } from './_data.ts';
import { questCount } from '../../_ui/index.ts';
import {
  quest,
  randomBrightHue,
  type Objective,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';

/**
 * Emino's Undertaking, the quest of a new ninja
 * at the ninja's dojo on Malas and in the cave below it, from Samurai Empire
 * on (offered until Mondain's Legacy's Publish 44 ended it), on the quest engine (game/quests/quests.ts): the quest, its objectives and
 * conversations, its people (features/dojo-quests/people-emino.ts), its things
 * (features/dojo-quests/items.ts), and the regions that run it ("Ninja start
 * location").
 *
 * It is offered to a ninja (profession 7) on no quest who steps into the
 * dojo's grounds (QuestOfferRegion, 407,807 24x14); it is a tutorial, never
 * offered again once taken, done or cancelled. Stepping onto the dojo's
 * shrine (CancelQuestRegion, 374,801 4x3) while on it asks whether to cancel
 * it, and does not let them on. Leaving the grounds (407-431 x 801-830) the
 * first time explains the radar map. Then:
 *
 * - Daimyo Emino sends them to Elite Ninja Zoel, who sends them into the
 *   cave (its stairs lead from 384,810 to 403,1167): reaching its far end
 *   (406,1141) is done;
 * - past the magical guardians' barrier (404-409,1140), which lets nobody
 *   northward but one who is hidden (the first try tells them so, 1063181),
 *   to the green tile (412,1123), which leads back to the dojo;
 * - Emino gives a note for Zoel, leather ninja pants and mitts; the note to
 *   Zoel (handed to him) sends them through the blue tile in Emino's
 *   courtyard to the inn of the cave, where they overhear the enshrouded
 *   figure (400-407 x 1092-1098), and back through it to tell Emino: a bag
 *   of ten lesser heal potions, a leather ninja hood and jacket;
 * - through the white tile (stepping on it is done) along the trapped
 *   hallway to the chest that holds Emino's katana (393,989), of which one
 *   other thing may be taken, and Emino will know (a second is refused,
 *   1063247); leaving its room southward (below 992) is done;
 * - kill three henchmen in the great chamber, and hand Emino the katana (by
 *   talking to him): a kama of one magic property (10 to 30; 10 to 20 for
 *   one who took from the chest), and the quest is done.
 *
 * A lost note is written again by Emino; a lost katana is told of by him,
 * and the chest gives another. While the henchmen are still to be killed
 * Emino says to go on. Emino and Zoel offer to raise a ghost who comes
 * within four tiles. The hidden figures in the inn's cells say one of two
 * things to whoever comes within three. The tiles lead pets close beside
 * their master along with them, as teleporters do. Every reward
 * goes into the pack; what will not fit is refused (1046260).
 *
 * The guardians' barrier lets a creature through northward only when its
 * master (or its summoner) is north of it and within four tiles; a wild one
 * never. Jun and Chiyo, the Hiding and Stealth teachers, are Mondain's Legacy's (New Haven's quest givers), not
 * Samurai Empire's, and are left out.
 *
 * The world's spawns place its people (Emino, Zoel, the hidden figures and
 * the enshrouded figure), and no henchmen at all. "[emino" (admins) raises
 * what is not yet there: the quest's things from its decoration file
 * "Malas/emino's undertaking quest.cfg" (the barrier, the three tiles and the
 * katana's chest, which the world's [decorate leaves out); a spawner for each
 * of the quest's people at its point in the spawn files, unless one stands
 * there already; and a
 * spawner of four henchmen in the great chamber (410,1015, inferred from the
 * quest's words and the cave as the map has it), two minutes to come back.
 * With "[emino remove" and "[emino status"; also as the "emino" service.
 */

export interface Emino {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; people: number; things: number; spawners: number; on: number };
  useChest(chest: Thing, by: Being): void;
  stepTeleporter(tile: Thing, who: Being, colour: 'green' | 'blue' | 'white'): void;
}

interface MagicItems {
  enchant(
    thing: Thing,
    kind: string,
    magic: { properties: number; intensity: readonly [number, number] },
    luck?: number,
    crafted?: boolean,
    exact?: boolean,
  ): void;
}

const KEY = 'eminos undertaking';
const MALAS = 3;
const NINJA = 7;

type Rect = readonly [x: number, y: number, width: number, height: number];
const inRect = (r: Rect, at: { map?: number | undefined; x: number; y: number }): boolean =>
  at.map === MALAS && at.x >= r[0] && at.x < r[0] + r[2] && at.y >= r[1] && at.y < r[1] + r[3];
const rectShape = (r: Rect): Shape => [r[0], r[1], r[2], r[3]];

/** The "Ninja start location" and the "Ninja cave". */
const START: Rect = [360, 795, 80, 40];
const CAVE: Rect = [360, 960, 100, 215];
const OFFER: Rect = [407, 807, 24, 14];
const CANCEL: Rect = [374, 801, 4, 3];

const at = (x: number, y: number, z: number): Required<Spot> => ({ map: MALAS, x, y, z });
const CAVE_END = at(406, 1141, 0);
const PAST_GUARDIANS = at(412, 1123, 0);
const TO_GREEN = at(410, 1125, 0),
  TO_BLUE = at(411, 1116, 0),
  TO_WHITE = at(411, 1085, 0);

const PEOPLE = new Set(['emino', 'zoel', 'hiddenfigure', 'enshroudedfigure']);
/** The great chamber's henchmen, which the spawn files place nowhere (inferred). */
const HENCHMEN = { kind: 'henchman', count: 4, x: 410, y: 1015, z: 0, range: 10 };
const HENCHMEN_BACK = 120;
const DECORATION_FILE = "Malas/emino's undertaking quest.cfg";
const DECORATION_KINDS: Readonly<Record<string, string>> = {
  GuardianBarrier: 'guardian barrier',
  GreenNinjaQuestTeleporter: 'green ninja quest teleporter',
  BlueNinjaQuestTeleporter: 'blue ninja quest teleporter',
  WhiteNinjaQuestTeleporter: 'white ninja quest teleporter',
  EminosKatanaChest: 'eminos katana chest',
};

const CHEST = 'eminos katana chest';
const BARRIER = 'guardian barrier';
const BAG = 0x0e76;
const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const random = (n: number): number => Math.floor(Math.random() * n);
const professionOf = (who: Being): number => Number(who.saved['profession'] ?? 0);

export default system(
  'emino',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    after,
    command,
    onArrive,
    onGive,
    onHandle,
    onLogout,
    forbid,
    region,
  }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    const mine = (who: Being): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === KEY ? q : undefined;
    };
    const open = (q: Quest, key: string): Objective | undefined => {
      const o = q.find(key);
      return o && !o.completed ? o : undefined;
    };
    const noRoom = (who: Being): void => who.tellCliloc(1046260); // You need to clear some space in your inventory to continue with the quest.  Come back here when you have more space in your inventory.
    const fits = (who: Being, graphic: number): boolean => who.pack?.fits(graphic, 1) === true;
    /** EminosUndertakingQuest.HasLostNoteForZoel and HasLostEminosKatana. */
    const lostNote = (q: Quest): boolean =>
      q.inProgress('give zoel note') && !findIn(q.who.pack, 'note for zoel');
    const lostKatana = (q: Quest): boolean =>
      q.inProgress('give emino sword') && !findIn(q.who.pack, 'eminos katana');
    const near = (q: Quest, spot: Required<Spot>, range: number): boolean =>
      q.who.map === MALAS && q.who.distanceTo(spot) <= range;

    // ---- the quest ------------------------------------------------------------------

    quest({
      key: KEY,
      name: 1063173, // Emino's Undertaking
      offer: 1063174, // Your value as a Ninja must be proven. Find Daimyo Emino and accept the test he offers.
      picture: 0x15d5,
      tutorial: true,
      restartDelay: Infinity,
      since: 'se',
      // Offered no more from Mondain's Legacy: Publish 44 (30 April 2007) ended the profession quests, new players starting in New Haven.
      canOffer: (who) => professionOf(who) === NINJA && !engine.era.atLeast('ml'),
      conversations: {
        accept: { message: 1049092, onRead: (q) => void q.addObjective('find emino begin') }, // <I><U>Important Quest Information</U></I> ...
        'find zoel': { message: 1063175, onRead: (q) => void q.addObjective('find zoel') }, // Ah, another fledgling unfurls its wings. Welcome to my ...
        radar: { message: 1063033, logged: false }, // To view the surrounding area, you should learn about the Radar Map...
        'enter cave': { message: 1063177, onRead: (q) => void q.addObjective('enter cave') }, // <I>Zoel studies your face as you approach him. Wryly, he says:</I> ...
        'sneak past guardians': {
          message: 1063180, // A glowing archway stands before you. ...
          onRead: (q) => void q.addObjective('sneak past guardians', { taught: false }),
        },
        'need to hide': { message: 1063181 }, // You'll need to hide in order to pass through the door. ...
        'use teleporter': {
          message: 1063182, // ...the special tile is known as a teleporter...
          onRead: (q) => void q.addObjective('use teleporter'),
        },
        'give zoel note': {
          message: 1063184, // <I>Daimyo Emino smiles as you approach him:</I> ...
          onRead: (q) => void q.addObjective('give zoel note'),
        },
        'lost note': { message: 1063187, logged: false }, // You have lost my note? I will scribe another for you. Try not to lose this one.
        'gain inn information': {
          message: 1063189, // <I>Zoel quickly grabs the scroll from your ...
          onRead: (q) => void q.addObjective('gain inn information'),
        },
        'return from inn': {
          message: 1063196, // You quietly approach the door and see ...
          onRead: (q) => void q.addObjective('return from inn'),
        },
        'search for sword': {
          message: 1063199, // <I>Daimyo Emino frowns as you relay the information. ...
          onRead: (q) => void q.addObjective('search for sword'),
        },
        'hallway walk': {
          message: 1063201, // A narrow hallway greets the teleporter. ...
          onRead: (q) => void q.addObjective('hallway walk', { stolenTreasure: false }),
        },
        'return sword': {
          message: 1063203, // The lid of the chest refuses to budge at first, ...
          onRead: (q) => void q.addObjective('return sword'),
        },
        'slay henchmen': {
          message: 1063205, // Screams echo through the chamber as you walk ...
          onRead: (q) => void q.addObjective('slay henchmen'),
        },
        'continue slay henchmen': { message: 1063208, logged: false }, // Continue killing the henchmen!
        'give emino sword': {
          message: 1063211, // Go to Daimyo Emino. Go back through the chamber the way you came. ...
          onRead: (q) => void q.addObjective('give emino sword'),
        },
        'lost sword': { message: 1063212, logged: false }, // What? You have returned without the sword? You need to go back and get it again!
        'earn gifts': { message: 1063216, onRead: (q) => q.complete() }, // Beyond this path lies Zento City, your future home. ...
        'earn less gifts': { message: 1063217, onRead: (q) => q.complete() }, // You have earned these gifts for returning the sword. ...
      },
      objectives: {
        'find emino begin': {
          message: 1063174, // Your value as a Ninja must be proven. Find Daimyo Emino and accept the test he offers.
          onComplete: (o) => o.quest.addConversation('find zoel'),
        },
        'find zoel': {
          message: 1063176, // Find Elite Ninja Zoel immediately!
          onComplete: (o) => o.quest.addConversation('enter cave'),
        },
        'enter cave': {
          message: 1063179, // Enter the cave and walk through it. You will be tested as you travel along the path.
          check: (o) => void (near(o.quest, CAVE_END, 2) && o.complete()),
          onComplete: (o) => o.quest.addConversation('sneak past guardians'),
        },
        'sneak past guardians': {
          message: 1063261, // Use your Ninja training to move invisibly past the magical guardians.
          check: (o) => void (near(o.quest, PAST_GUARDIANS, 3) && o.complete()),
          onComplete: (o) => o.quest.addConversation('use teleporter'),
        },
        'use teleporter': {
          message: 1063183, // The special tile is known as a teleporter. ...
          onComplete: (o) => o.quest.addConversation('give zoel note'),
        },
        'give zoel note': {
          message: 1063185, // Bring the note to Elite Ninja Zoel and speak with him again.
          onComplete: (o) => o.quest.addConversation('gain inn information'),
        },
        'gain inn information': {
          message: 1063190, // Take the Blue Teleporter Tile from Daimyo Emino's ...
          check(o) {
            const who = o.quest.who;
            if (who.map === MALAS && who.x > 399 && who.x < 408 && who.y > 1091 && who.y < 1099)
              o.complete();
          },
          onComplete: (o) => o.quest.addConversation('return from inn'),
        },
        'return from inn': {
          message: 1063197, // Go back through the blue teleporter and tell Daimyo Emino what you've overheard.
          onComplete: (o) => o.quest.addConversation('search for sword'),
        },
        'search for sword': {
          message: 1063200, // Take the white teleporter and check the chests for the sword. ...
          onComplete: (o) => o.quest.addConversation('hallway walk'),
        },
        'hallway walk': {
          message: 1063202, // Walk through the hallway being careful ...
          onComplete: (o) => o.quest.addConversation('return sword'),
        },
        'return sword': {
          message: 1063204, // Take the sword and bring it back to Daimyo Emino.
          check(o) {
            const who = o.quest.who;
            if (who.map !== MALAS || who.y > 992) o.complete();
          },
          onComplete: (o) => o.quest.addConversation('slay henchmen'),
        },
        'slay henchmen': {
          message: 1063206, // Kill three henchmen.
          max: 3,
          renderProgress: (o) =>
            o.completed
              ? undefined
              : questCount({ heading: 1063207, count: o.progress, of: o.max }), // Henchmen killed:
          onKill(o, victim) {
            if (bare(victim.kind) === 'henchman') o.setProgress(o.progress + 1);
          },
          onComplete: (o) => o.quest.addConversation('give emino sword'),
        },
        'give emino sword': {
          message: 1063210, // You have proven your fighting skills. Bring the Sword to Daimyo Emino immediately. ...
        },
      },
      onAccept: (q) => q.addConversation('accept'),
      check(q) {
        if (q.data['sentRadar'] === true) return;
        const who = q.who;
        if (who.map === MALAS && who.x >= 407 && who.x <= 431 && who.y >= 801 && who.y <= 830)
          return;
        q.set('sentRadar', true);
        q.addConversation('radar');
      },
      // NoteForZoel and EminosKatana.CanDrop: never while they are on the quest.
      needs: (_q, thing) => thing.kind === 'note for zoel' || thing.kind === 'eminos katana',
    });

    // ---- Emino (Emino.OnTalk) and Zoel ------------------------------------------------

    function eminoTalks(who: Being): void {
      const q = mine(who);
      if (!q) return;
      if (lostNote(q)) {
        if (!fits(who, 0x14ef) || !who.give('note for zoel', 1)) return noRoom(who);
        return q.addConversation('lost note');
      }
      if (lostKatana(q)) return q.addConversation('lost sword');
      const begin = open(q, 'find emino begin');
      if (begin) return begin.complete();
      const teleported = open(q, 'use teleporter');
      if (teleported) {
        if (!fits(who, 0x14ef) || !who.give('note for zoel', 1)) return noRoom(who);
        teleported.complete();
        who.give(0x2791, 1); // leather ninja pants
        who.give(0x2792, 1); // leather ninja mitts
        return;
      }
      const inn = open(q, 'return from inn');
      if (inn) {
        if (!fits(who, BAG)) return noRoom(who);
        const bag = who.give(BAG, 1);
        if (!bag) return noRoom(who);
        bag.setHue(randomBrightHue());
        for (let i = 0; i < 10; i++) bag.add('lesser heal potion', 1);
        bag.add(0x278e, 1); // leather ninja hood
        bag.add(0x2793, 1); // leather ninja jacket
        return inn.complete();
      }
      if (q.inProgress('slay henchmen')) return q.addConversation('continue slay henchmen');
      const sword = open(q, 'give emino sword');
      if (!sword) return;
      const katana = findIn(who.pack, 'eminos katana');
      if (!katana) return;
      const stolen = q.find('hallway walk')?.data['stolenTreasure'] === true;
      if (!fits(who, 0x27ad)) return noRoom(who);
      const kama = who.give(0x27ad, 1);
      if (!kama) return noRoom(who);
      use<MagicItems>('magic-items')?.enchant(
        kama,
        'weapon',
        { properties: 1, intensity: [10, stolen ? 20 : 30] },
        0,
        false,
        true,
      );
      katana.remove();
      sword.complete();
      q.addConversation(stolen ? 'earn less gifts' : 'earn gifts');
    }

    after(0, () => {
      const q = quests();
      if (!q) return;
      q.quester('emino', {
        talkNumber: 0,
        canTalk: (_npc, who) => mine(who) !== undefined,
        autoTalkRange: () => 2,
        talk: (_npc, who) => eminoTalks(who),
      });
      q.quester('zoel', {
        talkNumber: 0,
        canTalk: (_npc, who) => mine(who) !== undefined,
        autoTalkRange: () => 2,
        talk(_npc, who) {
          const mineQ = mine(who);
          if (mineQ) open(mineQ, 'find zoel')?.complete();
        },
      });
      // HiddenFigure.OnTalk: a word of its own, to whoever comes near.
      q.quester('hidden figure', {
        talkNumber: 0,
        autoTalkRange: () => 3,
        talk(npc, who) {
          const says = Number(npc.data['says'] ?? 0) || (random(2) === 0 ? 1063191 : 1063192);
          who.tellCliloc(says, npc, { hue: 0x3b2 }); // They won't find me here. / Ah, a quiet hideout.
        },
      });
    });

    // Zoel.OnDragDrop: the note.
    onGive((giver, receiver, thing) => {
      if (bare(receiver.kind) !== 'zoel' || thing.kind !== 'note for zoel') return undefined;
      const q = mine(giver);
      const o = q && open(q, 'give zoel note');
      if (!o) return undefined;
      thing.remove();
      o.complete();
      return true;
    });

    // ---- the quest's things ------------------------------------------------------------

    /** Moves someone, and the pets close beside them, to a spot (BaseCreature.TeleportPets). */
    function carry(who: Being, to: Required<Spot>): void {
      const pets =
        use<Pets>('pets')
          ?.petsOf(who)
          .filter((pet) => pet.map === who.map && who.distanceTo(pet) <= 3) ?? [];
      engine.teleport(who, to);
      for (const pet of pets) engine.teleport(pet, to);
    }

    /** The Green, Blue and White NinjaQuestTeleporter's GetDestination. */
    function stepTeleporter(_tile: Thing, who: Being, colour: 'green' | 'blue' | 'white'): void {
      if (!who.isPlayer) return;
      const q = mine(who);
      let to: Required<Spot> | undefined;
      if (q && colour === 'green' && q.find('use teleporter')) to = TO_GREEN;
      else if (q && colour === 'blue' && q.find('gain inn information')) to = TO_BLUE;
      else if (q && colour === 'white') {
        const o = q.find('search for sword');
        if (o) {
          if (!o.completed) o.complete();
          to = TO_WHITE;
        }
      }
      if (!to) return who.tellCliloc(1063198); // You stand on the strange floor tile but nothing happens.
      carry(who, to);
    }

    const reaches = (by: Being, thing: Thing): boolean => {
      const spot = thing.holder ?? (thing.spot ? { ...thing.spot, map: thing.map } : undefined);
      return spot !== undefined && by.distanceTo(spot) <= 2;
    };

    /** EminosKatanaChest.OnDoubleClick: the katana, for one who is to find it; and the chest opens as any other. */
    function useChest(chest: Thing, by: Being): void {
      if (!reaches(by, chest)) return by.tellCliloc(1019045); // I can't reach that.
      const q = by.isPlayer ? mine(by) : undefined;
      if (q && lostKatana(q)) {
        if (!fits(by, 0x13ff) || !by.give('eminos katana', 1)) noRoom(by);
      } else if (q) {
        const o = open(q, 'hallway walk');
        if (o) {
          if (!fits(by, 0x13ff) || !by.give('eminos katana', 1)) noRoom(by);
          else {
            fillTreasure(chest);
            o.complete();
          }
        }
      }
      by.lookIn(chest);
    }

    const inChest = (thing: Thing): boolean => thing.container?.kind === CHEST;
    // EminosKatanaChest.CheckLift: one walking the hallway may take one thing; nobody else anything.
    forbid('lift', (by, thing) => {
      if (!inChest(thing) || by.isStaff) return undefined;
      const o = mine(by)?.find('hallway walk');
      if (!o) return true;
      return o.data['stolenTreasure'] === true
        ? { cliloc: 1063247 } // The guard is watching you carefully!  It would be unwise to remove another item from here.
        : undefined;
    });
    forbid('put', (by, { into }) =>
      !by.isStaff && 'graphic' in into && into.kind === CHEST ? true : undefined,
    );
    forbid('use', (by, thing) => (!by.isStaff && inChest(thing) ? true : undefined));
    onHandle((by, _thing, how, from) => {
      if (how === 'lift' && from?.kind === CHEST)
        mine(by)?.find('hallway walk')?.set('stolenTreasure', true);
    });

    // ---- the regions (Regions.xml: "Ninja start location") and the guardians' barrier --

    region('emino offer', [rectShape(OFFER)], {
      map: MALAS,
      onEnter(who) {
        const engineQ = quests();
        if (!who.isPlayer || !engineQ || engineQ.of(who)) return;
        if (engineQ.canOffer(who, KEY).ok) engineQ.offer(who, KEY);
      },
    });
    forbid('step', (who, to) => {
      const spot = { map: to.map ?? who.map, x: to.x, y: to.y };
      if (inRect(CANCEL, spot)) {
        const q = mine(who);
        if (!q) return undefined;
        if (!quests()?.askingToCancel(who)) q.beginCancel();
        return { quiet: true };
      }
      // GuardianBarrier.OnMoveOver: nobody passes northward but a hidden ninja on the quest.
      if (!inRect(CAVE, spot)) return undefined;
      const barrier = shard
        .thingsAt({ map: MALAS, x: spot.x, y: spot.y })
        .find((thing) => thing.kind === BARRIER);
      if (!barrier?.spot || barrier.spot.y >= who.y || who.isStaff) return undefined;
      const q = mine(who);
      const o = q?.find('sneak past guardians');
      if (q && o) {
        if (who.hidden) return undefined;
        if (o.data['taught'] !== true) {
          o.set('taught', true);
          q.addConversation('need to hide');
        }
      }
      return { quiet: true };
    });
    // The barrier for creatures: one crosses northward only if it has a master (a pet's, or a summoner) who is north of it and
    // within four tiles of it. A wild one does not cross; the cancelling ground is a player's.
    forbid('creatureStep', (who, to) => {
      const spot = { map: to.map ?? who.map, x: to.x, y: to.y };
      if (!inRect(CAVE, spot)) return undefined;
      const barrier = shard.thingsAt(spot).find((thing) => thing.kind === BARRIER)?.spot;
      if (!barrier || barrier.y >= who.y) return undefined;
      const master = who.master;
      const near =
        master !== undefined &&
        master.map === who.map &&
        barrier.y >= master.y &&
        master.distanceTo({ x: barrier.x, y: barrier.y }) <= 4;
      return near ? undefined : true;
    });

    // ---- Emino and Zoel raise the dead (OnMovement) -----------------------------------

    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onLogout((who) => void lastSpot.delete(who.serial));
    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (!who.dead || who.frozen) return;
      for (const npc of who.nearby(4)) {
        const kind = bare(npc.kind);
        if ((kind !== 'emino' && kind !== 'zoel') || npc.isPlayer) continue;
        const was =
          before &&
          before.map === npc.map &&
          Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= 4;
        if (was || !npc.lineTo(who)) continue;
        if (engine.standableZ({ map: who.map, x: who.x, y: who.y, z: who.z }) === undefined) {
          who.tellCliloc(502391); // Thou can not be resurrected there!
          continue;
        }
        npc.face(directionTo(npc, who));
        who.sound(0x214);
        who.effect(0x376a, { speed: 10, duration: 16 });
        engine.offerResurrection(npc, who, () => {
          if (who.dead && !npc.gone && who.distanceTo(npc) <= 8) engine.resurrect(who);
        });
        break;
      }
    });

    // ---- raising it (for staff) -------------------------------------------------------

    interface Built {
      things: number[];
      spawners: number[];
    }
    const built = (): Built | undefined => store.get<Built>('built');
    const malasOpen = (): boolean =>
      engine.era.atLeast('se') && engine.maps().some((map) => map.id === MALAS && map.open);
    const ours = (spot: { map?: number | undefined; x: number; y: number }): boolean =>
      inRect(START, spot) || inRect(CAVE, spot);

    function generate(): number {
      if (built() || !malasOpen()) return 0;
      const b: Built = { things: [], spawners: [] };
      for (const list of engine.decoration().lists) {
        const kind = DECORATION_KINDS[list.type];
        if (list.file !== DECORATION_FILE || !kind) continue;
        for (const [x, y, z] of list.spots) {
          const spot = at(x, y, z);
          if (shard.thingsAt(spot).some((thing) => thing.kind === kind)) continue;
          const thing = shard.create(kind, spot);
          if (!thing) continue;
          thing.place(spot);
          thing.setFixed(true);
          if (kind === BARRIER) thing.setHidden(true);
          if (kind === CHEST) fillTreasure(thing);
          b.things.push(thing.serial);
        }
      }
      const spawners = engine.spawners(MALAS);
      for (const point of engine.spawnPoints()) {
        if (point.map !== MALAS || !ours(point)) continue;
        for (const entry of point.entries) {
          const kind = bare(entry.kind);
          if (!PEOPLE.has(kind)) continue;
          if (
            spawners.some(
              (one) =>
                one.x === point.x &&
                one.y === point.y &&
                effectiveEntries(one).some((entry) => !entry.item && entry.kind === kind),
            )
          )
            continue;
          b.spawners.push(
            engine.addSpawner({
              kind,
              count: entry.max,
              map: MALAS,
              x: point.x,
              y: point.y,
              z: point.z,
              range: Math.max(1, point.range),
              respawnSeconds: Math.max(1, Math.round((point.minDelay + point.maxDelay) / 2)),
            }).id,
          );
        }
      }
      b.spawners.push(
        engine.addSpawner({ ...HENCHMEN, map: MALAS, respawnSeconds: HENCHMEN_BACK }).id,
      );
      store.set('built', b);
      return b.things.length + b.spawners.length;
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of b.things) {
        const thing = shard.thing(serial);
        if (thing) [taken] = [taken + 1, thing.remove()];
      }
      for (const id of b.spawners) if (engine.removeSpawner(id)) taken++;
      store.delete('built');
      return taken;
    }

    function status(): {
      raised: boolean;
      people: number;
      things: number;
      spawners: number;
      on: number;
    } {
      const b = built();
      return {
        raised: b !== undefined,
        people: engine
          .creatures()
          .filter((one) => one.map === MALAS && PEOPLE.has(bare(one.kind)) && ours(one)).length,
        things: b?.things.filter((serial) => shard.thing(serial)?.exists).length ?? 0,
        spawners: b?.spawners.length ?? 0,
        on: shard.players().filter((who) => mine(who)).length,
      };
    }

    command('emino', {
      access: 'admin',
      usage: 'emino [remove | status]',
      help: "raises what Emino's Undertaking needs at the ninja's dojo on Malas and in its cave: the guardians' barrier, the green, blue and white tiles and the katana's chest, spawners for Emino, Zoel and the inn's figures where none stands, and the cave's henchmen; with remove takes them away; with status says how it stands",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of Emino's Undertaking's things and spawners.`);
        if (args[0] === 'status') {
          const s = status();
          return by.tell(
            s.raised
              ? `Emino's Undertaking: ${s.people} people standing, ${s.things} things, ${s.spawners} spawners; ${s.on} players on the quest.`
              : `Emino's Undertaking is not raised (${s.people} of its people stand, from the world's spawns).`,
          );
        }
        if (built()) return by.tell("Emino's Undertaking is already raised.");
        if (!malasOpen())
          return by.tell(
            "Emino's Undertaking is at the ninja's dojo on Malas, from Samurai Empire on, which this world does not have.",
          );
        by.tell(`Raised ${generate()} of Emino's Undertaking's things and spawners.`);
      },
    });

    provide('emino', {
      generate,
      remove,
      status,
      useChest,
      stepTeleporter,
    } satisfies Emino & Record<string, unknown>);
  },
  {
    about:
      "Emino's Undertaking, the new ninja's quest at the ninja's dojo on Malas, from Samurai Empire on.",
    since: 'se',
    // Nothing goes into the katana chest; what a thing does where it may not go (a ticket destroyed, a treasure gone to sand) is done first.
    after: ['houses', 'ml-dungeons', 'ml-quests', 'mysticism', 'niporailem'],
  },
);

/** The direction from one spot to another: 0 is north, and round by the east to 7. */
function directionTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const rx = (to.x - from.x - (to.y - from.y)) * 44;
  const ry = (to.x - from.x + (to.y - from.y)) * 44;
  const ax = Math.abs(rx);
  const ay = Math.abs(ry);
  if ((ay >> 1) - ax >= 0) return ry > 0 ? 3 : 7;
  if ((ax >> 1) - ay >= 0) return rx > 0 ? 1 : 5;
  if (rx >= 0 && ry >= 0) return 2;
  if (rx >= 0 && ry < 0) return 0;
  if (rx < 0 && ry < 0) return 6;
  return 4;
}
