import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { DOOM_ARTIFACTS } from './_artifacts.ts';
import { propertyOf } from '../../items/_properties.ts';
import type { BuffIcons } from '../../combat/_buff-icons.ts';
import type { Pets } from '../../creatures/pets.ts';
import type { LawScript } from '../../law/law.ts';
import { quest, type Quest, type Quests } from '../../quests/_quests.ts';
import { bankBalance, payFromBank } from '../../economy/_bank.ts';
import { Sheet, previews, questCount, windowKind } from '../../_ui/index.ts';

const FERRY_WINDOW = windowKind(0x7f8a, import.meta.url, "Chyloth's ferry");
const EXIT_WINDOW = windowKind(0x7f8b, import.meta.url, "Doom's exit gate");

/**
 * A party's member asked, once its payer has paid the ferryman, whether to
 * cross with them: the game's own window, the payer's name under its
 * heading, Yes or No to pick and OK to answer.
 */
const ferrySheet = (payer: string) =>
  new Sheet<'ok'>({
    width: 395,
    height: 217,
    frame: 0,
    at: [150, 50],
    closable: false,
    kind: FERRY_WINDOW,
  })
    .picture(0, 0, 3600)
    .tiled(0, 14, 15, 200, 3603)
    .tiled(380, 14, 14, 200, 3605)
    .picture(0, 201, 3606)
    .tiled(15, 201, 370, 16, 3607)
    .tiled(15, 0, 370, 16, 3601)
    .picture(380, 0, 3602)
    .picture(380, 201, 3608)
    .tiled(15, 15, 365, 190, 2624)
    .radio(30, 140, 'yes', { on: true, art: [9727, 9730], id: 1 })
    .cliloc(65, 145, 300, 25, 1050050, 0x7fff) // Yes, let's go!
    .radio(30, 175, 'no', { art: [9727, 9730], id: 0 })
    .cliloc(65, 178, 300, 25, 1050049, 0x7fff) // No thanks, I'd rather stay here.
    .cliloc(30, 20, 360, 35, 1050047, 0x7fff) // Another player has paid Chyloth for your passage across lake Mortis:
    .cliloc(30, 105, 345, 40, 1050048, 0x5b2d) // Do you wish to accept their invitation at this time?
    .picture(65, 72, 5605)
    .tiled(80, 90, 200, 1, 9107)
    .tiled(95, 92, 200, 1, 9157)
    .text(90, 70, payer, 1645)
    .button(290, 175, 'ok', [247, 248], { id: 2 })
    .tiled(15, 14, 365, 1, 9107)
    .tiled(380, 14, 1, 190, 9105)
    .tiled(15, 205, 365, 1, 9107)
    .tiled(15, 14, 1, 190, 9105)
    .tiled(0, 0, 395, 1, 9157)
    .tiled(394, 0, 1, 217, 9155)
    .tiled(0, 216, 395, 1, 9157)
    .tiled(0, 0, 1, 217, 9155);
/** The Gauntlet's exit gate used: whether to leave Doom, in the game's warning window (420 by 280). */
const exitSheet = () => {
  const [width, height] = [420, 280];
  return new Sheet<'okay' | 'cancel'>({
    width,
    height,
    at: [(640 - width) / 2, (480 - height) / 2],
    closable: false,
    kind: EXIT_WINDOW,
  })
    .tiled(10, 10, width - 20, 20, 2624)
    .alpha(10, 10, width - 20, 20)
    .cliloc(10, 10, width - 20, 20, 1062108, 0x7800) // Please verify...
    .tiled(10, 40, width - 20, height - 80, 2624)
    .alpha(10, 40, width - 20, height - 80)
    .cliloc(10, 40, width - 20, height - 80, 1062109, { color: 0x7f00, scroll: true }) // You are about to exit Dungeon Doom.  Do you wish to continue?
    .tiled(10, height - 30, width - 20, 20, 2624)
    .alpha(10, height - 30, width - 20, 20)
    .button(10, height - 30, 'okay', [4005, 4007], { id: 1 })
    .cliloc(40, height - 30, 170, 20, 1011036, 0x7fff) // OKAY
    .button(10 + (width - 20) / 2, height - 30, 'cancel', [4005, 4007], { id: 0 })
    .cliloc(40 + (width - 20) / 2, height - 30, 170, 20, 1011012, 0x7fff); // CANCEL
};

previews(
  'doom ferry',
  { invited: () => ferrySheet('Lord Blackthorn') },
  {
    description:
      "Chyloth paid with a golden skull: each of the payer's party in Doom asked to cross too.",
    file: import.meta.url,
  },
);
previews(
  'doom exit',
  { asked: exitSheet },
  { description: "Doom's exit gate used: whether to leave the dungeon.", file: import.meta.url },
);

/**
 * Dungeon Doom, on Malas, with The Summoning quest and Chyloth the ferryman,
 * from Age of Shadows on. Raised by
 * staff with "[doom".
 *
 * The Summoning (Quests/TheSummoning), a quest of the quest engine
 * (game/quests/quests.ts): Victoria, asked from her menu ("Talk"), offers it. She asks
 * for a thousand daemon bones, which every creature killed in Doom carries
 * (by its fame: a dark guardian thirty, the greatest fifty; what is killed in
 * the Gauntlet beyond the lake carries none), and keeps count
 * of what is handed her. Given them all, she calls up the Devourer (a bone
 * demon) at the summoning altar, which glows while it lives; one at a time,
 * and if one is already there she calls another when it is dead and they
 * are near her. Whoever fought it and lives finds a golden skull by opening
 * its corpse, and the quest is done; one who died, or did not fight it, is
 * given another to face. Cancelled, the bones so far go back to the bank.
 * The Devourer is kept through a restart, still at the altar for those who called it.
 * (Having fought the Devourer is what counts, not looting rights on it.)
 *
 * The ferry: the Bell of the Dead calls Chyloth, the ferryman, in eight
 * seconds. Paid a golden skull he carries whoever paid, their pets and the
 * party members in Doom who would come, across Lake Mortis; rung in vain, he
 * is angry, and half a minute later sends a skeletal dragon after the
 * ringer. The far shore's pads lead on into the Gauntlet.
 *
 * The Gauntlet: six rooms, one after another and round again, each with its
 * door, its pentagram and its boss (a darknight creeper, a flesh renderer,
 * an impaler, a shadow knight, an abysmal horror, and the Dark Father, a
 * demon knight): a boss for every five players in the Gauntlet, and a trap
 * for every hundred tiles of the room, while the door is locked. When all
 * are dead the door opens and the next room begins. Whoever fought one of
 * the bosses earns points toward one of thirty-three artifacts, by its fame
 * and their luck, and may win one at once (from Time of Legends' Publish 96
 * one of fifteen equal rewards, rework.ts, which gives the blood of the
 * Dark Father too; and the stealable artifacts are game/features/stealable-artifacts/index.ts'). The Dark Father turns some of
 * each blow back on whoever struck it, and one time in twenty one to three
 * heaps of unholy bones lie about them a second later: each rises five to ten
 * seconds on as one of the undead (a skeleton to a lich lord), unless a blade
 * destroys it first (three times in ten, leaving a little gold). A room whose
 * bosses are kept through a restart goes on as it stood. A healer there raises the dead for
 * 5,000 gold from the bank; a moongate leads out. The healer and Nix, the
 * variety dealer of its supply room, are put back within half a minute if
 * they are gone (killed, or removed by staff).
 *
 * The lever puzzle: four levers pulled in a secret order, with a player on
 * each of the five spots of the circle, sends the one at the centre into the
 * lamp room; a wrong order brings rocks down on them all. The lamp room fills
 * with poison as the minutes pass, and its box calls the Wanderer of the
 * Void. The guardian room locks its doors on whoever comes to its
 * pentagram, fills with gas and with dark guardians, two for each who are
 * there.
 *
 * Kept in the system's store. Offered as "doom".
 */

const MALAS = 3;
/** What the Gauntlet's healers ask to raise the dead, from the bank. */
const HEALER_PRICE = 5000;
type Rect = readonly [x: number, y: number, width: number, height: number];
const DOOM: Rect = [256, 0, 256, 304];
const GAUNTLET: Rect = [256, 304, 256, 256];
const LAMP_ROOM: Rect = [465, 92, 10, 10];
const GUARDIAN_ROOM: Rect = [355, 5, 20, 20];
const inside = (r: Rect, spot: { x: number; y: number; map?: number }): boolean =>
  (spot.map ?? MALAS) === MALAS &&
  spot.x >= r[0] &&
  spot.y >= r[1] &&
  spot.x < r[0] + r[2] &&
  spot.y < r[1] + r[3];
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const dice = (count: number, sides: number, bonus = 0): number =>
  Array.from({ length: count }, () => 1 + random(sides)).reduce((a, b) => a + b, bonus);
const at = (x: number, y: number, z: number): Required<Spot> => ({ map: MALAS, x, y, z });

const EXIT = at(2350, 1270, -85);
const FERRY_LANDING = at(408, 251, 2);
const BELL = at(417, 246, 23);
const ALTAR = at(441, 205, -1);
const LAMP_ENTRY = at(467, 96, -1);
const PUZZLE_OUT = at(353, 172, -1);
const GUARDIAN_OUT = at(344, 172, -1);

/** The Gauntlet's six rooms, in order: each boss, where it rises, its door (and whether it runs east to west), its pentagram, and its floor. */
const ROOMS: readonly {
  boss: string;
  spawn: readonly [number, number];
  door?: readonly [number, number, boolean];
  pentagram: readonly [number, number];
  area: Rect;
}[] = [
  {
    boss: 'darknight creeper',
    spawn: [491, 456],
    door: [473, 432, true],
    pentagram: [417, 426],
    area: [473, 412, 39, 60],
  },
  {
    boss: 'flesh renderer',
    spawn: [482, 520],
    door: [468, 496, false],
    pentagram: [426, 422],
    area: [448, 496, 56, 48],
  },
  {
    boss: 'impaler',
    spawn: [406, 538],
    door: [408, 504, false],
    pentagram: [432, 430],
    area: [376, 504, 64, 48],
  },
  {
    boss: 'shadow knight',
    spawn: [335, 512],
    door: [360, 478, false],
    pentagram: [424, 439],
    area: [300, 478, 72, 64],
  },
  {
    boss: 'abysmal horror',
    spawn: [326, 433],
    door: [360, 429, true],
    pentagram: [416, 435],
    area: [300, 408, 60, 56],
  },
  { boss: 'demon knight', spawn: [423, 430], pentagram: [423, 430], area: [392, 392, 72, 96] },
];
const WAITING = 0,
  IN_PROGRESS = 0x676,
  DONE = 0x455;
/** Creature kinds are known by their names without spaces ("demonknight"). */
const bare = (kind: string | undefined): string => (kind ?? '').replace(/ /g, '');
const BOSSES = new Set(ROOMS.map((room) => bare(room.boss)));

/** Pads that carry whoever steps on them: across the lake to the Gauntlet, and the Gauntlet's one-way doors. */
const PADS: readonly (readonly [x: number, y: number, to: Required<Spot>])[] = [
  ...[407, 408, 409].map((x) => [x, 254, at(428, 318, -1)] as const),
  ...[427, 428, 429].map((x) => [x, 321, at(422, 327, -1)] as const),
  [390, 407, at(394, 405, -1)],
  [471, 428, at(474, 428, -1)],
  [462, 494, at(462, 498, -1)],
  [403, 502, at(399, 506, -1)],
  [357, 476, at(356, 480, -1)],
  [361, 433, at(357, 434, -1)],
];

const LEVERS: readonly (readonly [number, number, number])[] = [
  [316, 64, 5],
  [323, 58, 5],
  [332, 63, 5],
  [323, 71, 5],
];
const CIRCLE: readonly (readonly [number, number])[] = [
  [324, 64],
  [316, 65],
  [324, 58],
  [332, 64],
  [323, 72],
];
const LAMP_PADS: readonly (readonly [number, number])[] = [
  [468, 92],
  [469, 92],
  [470, 92],
];
const GAS_POISON = [1, 2, 3, 4, 5, 5]; // Lesser … Lethal, by the lamp room's level (the afflictions' levels count from one)
/** The colour of the lamp room's gas, by its level. */
const GAS_HUE = [0xa6, 0xaa, 0xac, 0xa8, 0xa4, 0xac];

interface Built {
  things: number[];
  /** The summoning altar's nine stones, an abattoir's (the altar is an abattoir add-on). */
  altar?: number[];
  doors: (readonly number[])[];
  pentagrams: number[][];
  levers: number[];
  statues: number[];
  guardianDoors: number[];
  /** The Gauntlet's healer and Nix, by serial: kept through a restart, put back when they are gone. */
  healer?: number;
  nix?: number;
}

interface Rooms {
  current: number;
  states: number[];
  bosses: number[];
  spawned: number;
  traps: number[];
  /** The start of the shard its bosses were made in (`engine.run`): they are kept through a restart, but serials kept from a start before creatures were kept are no longer theirs. */
  run?: number;
}

export interface Doom {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; room: number; bosses: number; lamp: boolean; guardians: number };
  /** Whether a spot is in one of the Gauntlet's rooms while Doom is raised, where it is less dark than the rest of the dungeon (a light level of 12; see game/world/light-cycle.ts). */
  inGauntletRoom(spot: Spot): boolean;
}

export default system(
  'doom',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    command,
    onArrive,
    onDeath,
    onGive,
    onHandle,
    onLogin,
    onLogout,
    onHurt,
  }) => {
    const built = (): Built | undefined => store.get<Built>('built');
    const rooms = (): Rooms =>
      store.get<Rooms>('rooms') ?? {
        current: 0,
        states: ROOMS.map(() => WAITING),
        bosses: [],
        spawned: 0,
        traps: [],
      };
    const saveRooms = (r: Rooms): void => store.set('rooms', r);
    const open = (): boolean =>
      engine.era.atLeast('aos') && engine.maps().some((map) => map.id === MALAS && map.open);
    const pets = (): Pets | undefined => use<Pets>('pets');
    const playersIn = (r: Rect): Being[] =>
      shard.players().filter((who) => inside(r, who) && !who.dead);

    /** Moves someone, and their pets beside them, to a spot. */
    function carry(who: Being, to: Required<Spot>): void {
      const following =
        pets()
          ?.petsOf(who)
          .filter((pet) => pet.map === who.map && who.distanceTo(pet) <= 12) ?? [];
      engine.teleport(who, to);
      for (const pet of following) engine.teleport(pet, to);
    }

    // ---- daemon bones and the Summoning ---------------------------------------------

    /** What a creature killed in Doom carries of daemon bones (TheSummoningQuest.GetDaemonBonesFor). */
    const bonesFor = (victim: Being): number => {
      if (victim.master || victim.summoned) return 0;
      if (bare(victim.kind) === 'darkguardian') return 30;
      const fame = victim.natural?.fame ?? 0;
      return fame < 1500 ? dice(2, 5, -1) : fame < 20000 ? dice(2, 4, 8) : 50;
    };
    const corpseOf = (victim: Being): Thing | undefined =>
      shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);

    const quests = (): Quests | undefined => use<Quests>('quests');
    /** The Devourer at the altar now, if one stands there (SummoningAltar.Daemon): one at a time, whoever called it. */
    const daemon = (): Being | undefined => {
      const one = shard.creature(
        store.get<number>('devourer'),
        'bone demon',
        store.get<number>('devourerRun'),
      );
      return one && !one.dead ? one : undefined;
    };
    /** The altar's stones glow while the Devourer lives (SummoningAltar.CheckDaemon). */
    const altarHue = (): void => {
      const hue = daemon() ? 0x66d : 0;
      for (const serial of built()?.altar ?? []) shard.thing(serial)?.setHue(hue);
    };
    /** What is known of each Devourer that has died: its body, and who fought it. */
    const fallen = new Map<number, { corpse: number | undefined; fought: Set<number> }>();
    const victoriaOf = (q: Quest): Being | undefined => {
      const serial = q.data['victoria'];
      const one = typeof serial === 'number' ? shard.creature(serial, 'victoria') : undefined;
      if (one && !one.dead) return one;
      // One killed is made afresh by her spawner, and is then another: whichever Victoria stands in Doom.
      return shard
        .everyone()
        .find((other) => other.kind === 'victoria' && !other.dead && inside(DOOM, other));
    };

    /** VanquishDaemonConversation's reading: the Devourer is called to the altar, unless one is there already. */
    function summonFor(q: Quest): void {
      const victoria = victoriaOf(q);
      if (!victoria || !built()) {
        q.who.tell('Internal error: unable to find Victoria. Quest unable to continue.');
        return q.cancel();
      }
      if (daemon()) {
        victoria.say('The devourer has already been summoned.');
        return q.set('waitForSummon', true);
      }
      const devourer = shard.spawn('bone demon', ALTAR);
      if (!devourer) return q.set('waitForSummon', true);
      store.set('devourer', devourer.serial);
      store.set('devourerRun', engine.run);
      altarHue();
      q.addObjective('vanquish daemon', { daemon: devourer.serial });
    }

    quest({
      key: 'the summoning',
      name: 1050025, // The Summoning
      offer: 1050020, // <I>Victoria turns to you and smiles...</I> Chyloth, eh?  He is the ferry man of lake <I>Mortis</I>...
      picture: 0x15b5,
      restartDelay: 0,
      since: 'aos',
      conversations: {
        accept: { message: 1050027, onRead: (q) => void q.addObjective('collect bones') }, // You have accepted Victoria's help.  She requires 1000 Daemon bones to summon the devourer...
        vanquish: { message: 1050021, onRead: summonFor }, // Well done brave soul.   I shall summon the beast to the circle of stones just South-East of here...
      },
      objectives: {
        'collect bones': {
          message: 1050026, // Find 1000 Daemon bones and hand them to Victoria as you find them.
          max: 1000,
          // Victoria has accepted the Daemon bones, but the requirement is not yet met.
          renderMessage: (o) => (o.progress > 0 && o.progress < o.max ? 1050028 : undefined),
          renderProgress: (o) =>
            o.progress > 0 && o.progress < o.max
              ? questCount({ heading: 1050019, count: o.progress, of: o.max, hue: 100 }) // Number of bones collected:
              : undefined,
          onComplete(o) {
            const victoria = victoriaOf(o.quest);
            if (!victoria) {
              o.quest.who.tell(
                'Internal error: unable to find Victoria. Quest unable to continue.',
              );
              return o.quest.cancel();
            }
            if (!daemon()) return o.quest.addConversation('vanquish');
            victoria.say(
              'The devourer has already been summoned. Return when the devourer has been slain and I will summon it for you.',
            );
            o.quest.set('waitForSummon', true);
          },
        },
        'vanquish daemon': {
          message: 1050037, // Go forth and vanquish the devourer that has been summoned!
          check(o) {
            const one = shard.creature(Number(o.data['daemon']), 'bone demon');
            if (!one || one.dead) o.complete();
          },
          onComplete(o) {
            altarHue();
            const who = o.quest.who;
            const end = fallen.get(Number(o.data['daemon']));
            if (who.dead) {
              who.tellCliloc(1050033); // The devourer lies dead, unfortunately so do you.  You cannot claim your reward while dead.  You will need to face him again.
              return o.quest.set('waitForSummon', true);
            }
            // Whoever fought it has earned it, looting rights or not.
            if (!end?.fought.has(who.serial)) {
              who.tellCliloc(1050034); // The devourer lies dead.  Unfortunately you did not sufficiently prove your worth in combating the devourer...
              return o.quest.set('waitForSummon', true);
            }
            who.tellCliloc(1050035); // The devourer lies dead.  Search his corpse to claim your prize!
            if (end.corpse !== undefined) o.set('corpse', end.corpse);
          },
        },
      },
      onAccept: (q) => q.addConversation('accept'),
      // The Devourer gone, and Victoria near, she calls another (TheSummoningQuest.Slice).
      check(q) {
        if (q.data['waitForSummon'] !== true) return;
        const victoria = victoriaOf(q);
        if (!victoria || daemon() || victoria.map !== q.who.map || q.who.distanceTo(victoria) > 8)
          return;
        q.set('waitForSummon', undefined);
        q.addConversation('vanquish');
      },
      onCancel(q) {
        const bones = q.objectives.find((o) => o.key === 'collect bones')?.progress ?? 0;
        if (bones <= 0) return;
        q.who.bankBox.add('daemon bone', bones);
        q.who.tellCliloc(1050030); // The Daemon bones that you have thus far given to Victoria have been returned to you.
      },
    });

    // Victoria offers it from her menu's "Talk" (Victoria.OnTalk), in Doom.
    after(0, () =>
      quests()?.quester('victoria', {
        talkNumber: 6159,
        canTalk: (npc) => inside(DOOM, npc),
        talk(npc, who) {
          const q = quests();
          if (!q || q.of(who) || !q.canOffer(who, 'the summoning').ok) return;
          q.focus(npc, who);
          q.offer(who, 'the summoning', { victoria: npc.serial });
        },
      }),
    );

    // The golden skull is found on the Devourer's corpse by whoever earned it (Corpse.OnDoubleClick).
    onHandle((by, thing, how) => {
      if (how !== 'use') return;
      const q = quests()?.of(by);
      if (q?.key !== 'the summoning') return;
      const o = q.find('vanquish daemon');
      if (!o?.completed || o.data['corpse'] !== thing.serial) return;
      const skull = by.give('golden skull', 1);
      if (!skull) return by.tellCliloc(1050023); // You find a golden skull, but your backpack is too full to carry it.
      o.set('corpse', undefined);
      by.tellCliloc(1050022); // For your valor in combating the devourer, you have been awarded a golden skull.
      q.complete();
    });

    // Bones given before the quest engine: given back, as cancelling the quest gives them back.
    onLogin((who) => {
      const old = who.saved['summoning'] as { bones?: number } | undefined;
      if (!old) return;
      who.save('summoning', undefined);
      if ((old.bones ?? 0) > 0) {
        who.bankBox.add('daemon bone', old.bones!);
        who.tellCliloc(1050030); // The Daemon bones that you have thus far given to Victoria have been returned to you.
      }
    });

    onGive((giver, receiver, thing) => {
      if (receiver.kind === 'chyloth') return payFerry(giver, receiver as Creature, thing);
      if (receiver.kind !== 'victoria' || thing.kind !== 'daemon bone') return undefined;
      const q = quests()?.of(giver);
      if (q?.key !== 'the summoning') return undefined;
      // Victoria.OnDragDrop.
      const o = q.find('collect bones');
      if (!o || o.completed) {
        giver.tellCliloc(1050038, receiver); // You have already given me all the Daemon bones necessary to weave the spell.  Keep these for a later time.
        return false;
      }
      const need = o.max - o.progress;
      if (thing.amount < need) {
        o.setProgress(o.progress + thing.amount);
        thing.consume(thing.amount);
        q.showLogUpdated();
        return true;
      }
      const all = thing.amount === need;
      thing.consume(need);
      o.complete();
      if (all) return true;
      giver.tellCliloc(1050038, receiver); // You have already given me all the Daemon bones necessary to weave the spell.  Keep these for a later time.
      return false;
    });

    // ---- deaths in Doom ------------------------------------------------------------------

    onDeath((victim, killer) => {
      if (victim.isPlayer || victim.noKillAwards || !inside([256, 0, 256, 560], victim)) return;
      const corpse = corpseOf(victim);
      // Daemon bones are of Doom itself: what falls in the Gauntlet carries none.
      const bones = inside(DOOM, victim) ? bonesFor(victim) : 0;
      if (corpse && bones > 0) corpse.add('daemon bone', bones);
      // The Devourer: its body, and who fought it, for the quests of those who called it.
      // (Asked by the serial kept, dead or not: it is dying as this is asked.)
      const called = shard.creature(
        store.get<number>('devourer'),
        'bone demon',
        store.get<number>('devourerRun'),
      );
      if (called?.is(victim)) {
        const fought = new Set<number>();
        for (const serial of victim.quarrels.aggressors.keys())
          fought.add(shard.being(serial)?.masterSerial ?? serial);
        const last = killer?.master ?? killer;
        if (last) fought.add(last.serial);
        fallen.set(victim.serial, { corpse: corpse?.serial, fought });
        store.delete('devourer');
        store.delete('devourerRun');
        altarHue();
      }
      // A boss of the Gauntlet: those who fought it may earn an artifact.
      if (BOSSES.has(bare(victim.kind)) && inside(GAUNTLET, victim)) {
        // Whoever fought it (and whoever struck the last blow) rolls, each for themselves.
        // A pet's part in it is its master's.
        const rollers = new Set<number>();
        for (const serial of victim.quarrels.aggressors.keys())
          rollers.add(shard.being(serial)?.masterSerial ?? serial);
        const last = killer?.master ?? killer;
        if (last) rollers.add(last.serial);
        for (const serial of rollers) {
          const who = shard.being(serial);
          if (who?.isPlayer && !who.dead) artifactRoll(who, victim.natural?.fame ?? 0);
        }
      }
    });

    // ---- artifacts --------------------------------------------------------------------

    function artifactRoll(who: Being, fame: number): void {
      if (!engine.era.atLeast('aos')) return;
      const luck = Math.max(0, propertyOf(who, 'luck'));
      const points =
        Number(who.saved['doomPoints'] ?? 0) + (fame * (1 + Math.sqrt(luck) / 100)) / 2;
      const chance = 0.000863316841 * Math.pow(10, 0.00000425531915 * points);
      if (Math.random() >= chance) return who.save('doomPoints', points);
      who.save('doomPoints', 0);
      // From Time of Legends' Publish 96 the reward is one of fifteen equal ones (rework.ts).
      const rework = use<{ active(): boolean; reward(who: Being): unknown }>('doom-rework');
      if (rework?.active()) return void rework.reward(who);
      const artifact = DOOM_ARTIFACTS[random(DOOM_ARTIFACTS.length)]!;
      let made = who.give(artifact.graphic, 1);
      let where = 1062317; // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      if (!made) {
        made = who.bankBox.fits(artifact.graphic, 1)
          ? (who.bankBox.add(artifact.graphic, 1), who.bankBox.contents().at(-1))
          : undefined;
        where = 1079730; // The item has been placed into your bank box.
      }
      if (!made) {
        made = who.drop(artifact.graphic, 1);
        where = 1072523; // You find an artifact, but your backpack and bank are too full to hold it.
      }
      if (!made) return;
      dressArtifact(made, artifact);
      // The Dryad Bow has one skill of six, at five points or one time in four ten.
      if (artifact.key === 'the dryad bow')
        made.set('skillBonuses', {
          [['Archery', 'Healing', 'Resisting Spells', 'Peacemaking', 'Chivalry', 'Ninjitsu'][
            random(6)
          ]!]: random(4) === 0 ? 10 : 5,
        });
      who.sound(0x5b4);
      who.tellCliloc(where);
      engine.announce('doom.artifact', { ...engine.describe(who), artifact: artifact.key });
    }

    // The Dark Father turns some of each blow back on whoever struck it, and one time in twenty,
    // a second later, one to three heaps of unholy bones lie about them.
    // A Dark Father already turning a blow back turns no second one from it: two of them striking
    // each other trade one blow each, not blows without end.
    const reflecting = new Set<number>();
    onHurt((who, by) => {
      if (bare(who.kind) !== 'demonknight' || !by || by.is(who) || !inside(GAUNTLET, who)) return;
      if (reflecting.has(who.serial)) return;
      reflecting.add(who.serial);
      try {
        by.damage(between(8, 20), who);
        engine.shoot(who, by, 0x0eca);
        who.sound(0x491);
        if (random(100) < 5) engine.later(1, () => by.gone || layBones(by));
      } finally {
        reflecting.delete(who.serial);
      }
    });

    /** One to three heaps of unholy bones within a tile of someone, in their own look: each rises as one of the undead five to ten seconds on, unless it is destroyed first (items.ts). */
    function layBones(about: Being): void {
      for (let i = 0, n = between(1, 3); i < n; i++) {
        const x = about.x + between(-1, 1);
        const y = about.y + between(-1, 1);
        const z = engine.standableZ({ map: about.map, x, y, z: about.z });
        if (z === undefined || Math.abs(z - about.z) > 16) continue;
        const bone = shard.create('unholy bone', { map: about.map, x, y, z }, 1, { passing: true });
        if (!bone) continue;
        engine.setGraphic(bone, 0x0eca + random(9));
        bone.setHue(0);
        bone.rename('unholy bones');
      }
    }

    /** A blade on a heap of unholy bones: three times in ten it is destroyed, leaving 25 to 100 gold. True if the thing was one. */
    function carve(by: Being, thing: Thing): boolean {
      if (thing.kind !== 'unholy bone' || !thing.spot || !thing.exists) return false;
      const spot = {
        map: thing.map ?? by.map,
        x: thing.spot.x,
        y: thing.spot.y,
        z: thing.spot.z ?? by.z,
      };
      if (by.map !== spot.map || by.distanceTo(spot) > 2) {
        by.tellCliloc(500446); // That is too far away.
        return true;
      }
      engine.sparkle(spot, 0x3728, 0x48f);
      if (Math.random() >= 0.3) {
        by.tellCliloc(1114323); // You damage the bone pile.
        return true;
      }
      by.tellCliloc(1114322); // You destroy the bone pile.
      shard.create('gold', spot, between(25, 100));
      thing.remove();
      return true;
    }

    // ---- the ferry -----------------------------------------------------------------------

    let ferry: { chyloth?: number; ringer?: number; paid?: boolean; until: number } = { until: 0 };

    function ringBell(bell: Thing, by: Being): void {
      if (!bell.spot || by.distanceTo(bell.spot) > 2) return by.tellCliloc(1019045); // I can't reach that.
      const now = engine.now();
      if (ferry.chyloth !== undefined && shard.being(ferry.chyloth)) return by.tellCliloc(1050010); // The ferry man has already been summoned.  There is no need to ring for him again.
      if (now < ferry.until) return by.tellCliloc(1050017); // The ferryman has recently been summoned already.  You decide against ringing the bell again so soon.
      ferry = { ringer: by.serial, until: now + 50 };
      engine.soundAt(BELL, 0x100);
      after(8, () => {
        // The ferryman, and the dragon he may send, are of the moment: gone at a restart.
        const chyloth = shard.spawn('chyloth', { ...BELL, z: BELL.z - 16 }, { passing: true });
        if (!chyloth) return;
        ferry.chyloth = chyloth.serial;
        chyloth.effect(0x3728, { speed: 10, duration: 10 });
        after(4, () => {
          const ringer = shard.being(by.serial);
          if (ferry.paid || !shard.being(chyloth.serial)) return;
          if (ringer) ringer.tellCliloc(1050013, chyloth, { args: ringer.name }); // You have summoned me in vain ~1_NAME~!  Only the dead may cross!
          ringer?.tellCliloc(1050014, chyloth); // Why have you disturbed me, mortal?!?
          after(30, () => {
            const still = shard.being(by.serial);
            if (
              ferry.paid ||
              !still ||
              still.dead ||
              !inside(DOOM, still) ||
              !shard.being(chyloth.serial)
            )
              return;
            still.tellCliloc(1050015, chyloth); // Feel the wrath of my legions!!!
            chyloth.say('MUHAHAHAHA HAHAH HAHA');
            const dragon = shard.spawn(
              'skeletal dragon',
              { map: still.map, x: still.x + 1, y: still.y, z: still.z },
              { passing: true },
            );
            dragon?.attack(still);
          });
        });
        after(40, () => {
          const gone = shard.being(chyloth.serial);
          if (gone) engine.remove(gone);
          ferry.chyloth = undefined;
        });
      });
    }

    function payFerry(by: Being, chyloth: Creature, thing: Thing): boolean {
      if (thing.kind !== 'golden skull' || ferry.paid) return false;
      ferry.paid = true;
      by.tellCliloc(1050046, chyloth, { args: by.name }); // Very well, ~1_NAME~, I accept your token. You may cross.
      after(4, () => {
        const gone = shard.being(chyloth.serial);
        if (gone) engine.remove(gone);
        ferry = { until: engine.now() + 10 };
        const payer = shard.being(by.serial);
        if (!payer || payer.dead) return;
        carry(payer, FERRY_LANDING);
        // The payer's party may come too, if they are in Doom.
        const party = use<{ membersOf(who: Being): Being[] }>('parties')?.membersOf(payer) ?? [];
        for (const mate of party) {
          if (mate.is(payer) || !inside(DOOM, mate)) continue;
          ferrySheet(payer.name).showThen(mate, (answer) => {
            if (answer?.pressed !== 'ok' || !answer.on('yes')) {
              mate.tellCliloc(1050052); // You have declined their invitation.
              return payer.tellCliloc(1050053, undefined, { args: mate.name }); // ~1_NAME~ has declined your invitation.
            }
            if (!inside(DOOM, mate)) return mate.tellCliloc(1050051); // The invitation has been revoked.
            payer.tellCliloc(1050054, undefined, { args: mate.name }); // ~1_NAME~ has accepted your invitation.
            carry(mate, FERRY_LANDING);
          });
        }
      });
      return true;
    }

    // ---- the Gauntlet's rooms -----------------------------------------------------------

    function setRoomHue(index: number, hue: number): void {
      const b = built();
      for (const serial of [...(b?.doors[index] ?? []), ...(b?.pentagrams[index] ?? [])])
        shard.thing(serial)?.setHue(hue);
    }

    function lockDoors(index: number, locked: boolean): void {
      for (const serial of built()?.doors[index] ?? []) {
        const door = shard.thing(serial);
        if (!door) continue;
        if (locked && engine.doorIsOpen(door)) engine.swingDoor(door);
        door.set('locked', locked || undefined);
      }
    }

    function startRoom(index: number): void {
      const r = rooms();
      const room = ROOMS[index]!;
      r.current = index;
      r.states[index] = IN_PROGRESS;
      r.bosses = [];
      r.spawned = 0;
      r.run = engine.run;
      // A trap for each hundred tiles of the floor.
      const traps: number[] = [];
      const [x, y, w, h] = room.area;
      for (let i = 0, n = Math.trunc((w * h) / 100); i < n; i++) {
        const roll = random(100);
        const kind =
          roll < 22
            ? 'gauntlet saw trap'
            : roll < 44
              ? 'gauntlet spike trap'
              : roll < 66
                ? 'gauntlet gas trap'
                : roll < 88
                  ? 'gauntlet fire column'
                  : 'gauntlet mushroom';
        const trap = shard.create(kind, at(x + random(w), y + random(h), -1));
        if (!trap) continue;
        trap.setFixed(true);
        if (kind === 'gauntlet fire column' || kind === 'gauntlet mushroom') trap.setHue(0x451);
        // Saws and spikes lie one way or the other; the gas comes from a wall's vent.
        const look =
          kind === 'gauntlet saw trap'
            ? [0x11ac, 0x11b1]
            : kind === 'gauntlet spike trap'
              ? [0x119a, 0x11a0]
              : kind === 'gauntlet gas trap'
                ? [0x113c, 0x1147]
                : undefined;
        if (look) engine.setGraphic(trap, look[random(2)]!);
        traps.push(trap.serial);
      }
      r.traps = traps;
      saveRooms(r);
      setRoomHue(index, IN_PROGRESS);
      lockDoors(index, true);
      topUp();
    }

    /** One of the room's bosses, living, by a kept serial: its kind and where it stands say it is still that one. */
    const bossOf = (r: Rooms, serial: number): Creature | undefined => {
      const one = shard.creature(serial, bare(ROOMS[r.current]!.boss));
      return one && !one.dead && inside(GAUNTLET, one) ? one : undefined;
    };

    /** As many bosses as five players to one in the Gauntlet would have; the dead are not replaced. */
    function topUp(): void {
      const r = rooms();
      const room = ROOMS[r.current]!;
      const wanted = Math.max(1, Math.ceil(playersIn(GAUNTLET).length / 5));
      while (r.spawned < wanted) {
        const boss = shard.spawn(room.boss, at(room.spawn[0], room.spawn[1], -1));
        r.spawned++;
        if (boss) r.bosses.push(boss.serial);
      }
      saveRooms(r);
    }

    function finishRoom(): void {
      const r = rooms();
      const index = r.current;
      for (const serial of r.traps) shard.thing(serial)?.remove();
      r.traps = [];
      r.states[index] = DONE;
      saveRooms(r);
      setRoomHue(index, DONE);
      lockDoors(index, false);
      const next = (index + 1) % ROOMS.length;
      // Round again: every room is reset first.
      if (rooms().states[next] === DONE) {
        const reset = rooms();
        reset.states = ROOMS.map(() => WAITING);
        saveRooms(reset);
        ROOMS.forEach((_, i) => setRoomHue(i, WAITING));
      }
      startRoom(next);
    }

    every(1, () => {
      if (!built()) return;
      const r = rooms();
      if (r.states[r.current] !== IN_PROGRESS) return;
      // The shard has started again since the room's bosses were made. They are kept, and the room
      // goes on as it stood; only bosses of a start before creatures were kept are lost, and those come again.
      if (r.run !== engine.run) {
        const kind = bare(ROOMS[r.current]!.boss);
        const standing = r.bosses.filter((serial) => {
          const one = shard.creature(serial, kind, r.run);
          return one !== undefined && !one.dead && inside(GAUNTLET, one);
        });
        if (standing.length === 0) {
          r.bosses = [];
          r.spawned = 0;
        }
        r.run = engine.run;
        saveRooms(r);
      }
      topUp();
      const now = rooms();
      if (now.spawned > 0 && now.bosses.every((serial) => !bossOf(now, serial))) finishRoom();
    });

    // ---- the Gauntlet's traps --------------------------------------------------------

    function trapStepped(trap: Thing, who: Being): void {
      if (who.dead || who.isStaff) return;
      const spot = trap.spot;
      if (!spot) return;
      const where = { map: trap.map ?? MALAS, ...spot };
      switch (trap.kind) {
        case 'gauntlet saw trap':
          engine.sparkle(where, trap.graphic + 1, 0x21c);
          return who.damage(between(5, 15));
        case 'gauntlet spike trap':
          engine.sparkle(where, trap.graphic + 1, 0x22e);
          return who.damage(between(1, 6) * 6);
        case 'gauntlet gas trap':
          if (!who.isPlayer) return;
          engine.sparkle(where, 0x113a, 0x231);
          return void who.poison(1);
        case 'gauntlet fire column':
          engine.sparkle(where, 0x3709, 0x225);
          return who.damage(between(10, 40));
      }
    }

    // A mushroom puffs at whoever comes within two tiles.
    const puffed = new Map<number, number>();
    function nearMushrooms(who: Being): void {
      for (const serial of rooms().traps) {
        const trap = shard.thing(serial);
        if (trap?.kind !== 'gauntlet mushroom' || !trap.spot || who.distanceTo(trap.spot) > 2)
          continue;
        if ((puffed.get(serial) ?? 0) > engine.now()) continue;
        puffed.set(serial, engine.now() + 2);
        engine.setGraphic(trap, 0x1126);
        engine.soundAt({ map: MALAS, ...trap.spot }, 0x306);
        who.damage(dice(2, 4));
        after(2, () => shard.thing(serial) && engine.setGraphic(trap, 0x1125));
      }
    }

    // ---- pads, the lamp room's exits and the morphing stones ---------------------------

    onArrive((who) => {
      if (who.map !== MALAS || who.dead || !inside([256, 0, 256, 560], who)) return;
      const pad = PADS.find(([x, y]) => who.x === x && who.y === y);
      if (pad && who.isPlayer) return carry(who, pad[2]);
      if (inside(GAUNTLET, who)) nearMushrooms(who);
      if (who.isPlayer && LAMP_PADS.some(([x, y]) => who.x === x && who.y === y)) {
        // Only a quarrel with another player holds them: one with a monster does not.
        if (use<LawScript>('law')?.heatOfBattle(who)) return who.tellCliloc(1005564); // Wouldst thou flee during the heat of battle??
        return carry(who, PUZZLE_OUT);
      }
      if (inside(LAMP_ROOM, who)) lampRoomEntered(who);
      if (who.isPlayer) guardianCheck(who);
    });

    // The supply room's stones stir while anyone stands within three tiles of them.
    every(1, () => {
      for (const serial of built()?.things ?? []) {
        const stone = shard.thing(serial);
        const active = stone?.data['active'];
        if (!stone?.spot || typeof active !== 'number') continue;
        const near = engine
          .beingsNear({ map: MALAS, ...stone.spot }, 3)
          .some((who) => who.isPlayer && !who.dead);
        const look = near ? active : 0x029f;
        if (stone.graphic !== look) engine.setGraphic(stone, look);
      }
    });

    // ---- the lever puzzle and the lamp room ---------------------------------------------

    let secret = shuffled();
    let pulls: number[] = [];
    let pullTimer: (() => void) | undefined;
    let puzzleBusy = false;
    let lamp: { winner: number; ticks: number; level: number } | undefined;

    function shuffled(): number[] {
      const order = [0, 1, 2, 3];
      for (let i = order.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
      return order;
    }

    const tellNear = (spot: Required<Spot>, cliloc: number, args?: string): void => {
      for (const who of engine.beingsNear(spot, 12))
        if (who.isPlayer)
          who.tellCliloc(cliloc, undefined, args !== undefined ? { args } : undefined);
    };

    function pullLever(lever: Thing, by: Being): void {
      const index = built()?.levers.indexOf(lever.serial) ?? -1;
      if (index < 0 || !lever.spot || by.distanceTo(lever.spot) > 2) return;
      if (puzzleBusy) return by.tellCliloc(1060001); // You throw the switch, but the mechanism cannot be engaged again so soon.
      engine.setGraphic(lever, lever.graphic === 0x108e ? 0x108f : 0x108e);
      engine.soundAt({ map: MALAS, ...lever.spot }, 0x3e8);
      pulls.push(index);
      pullTimer?.();
      if (pulls.length < 4) {
        pullTimer = after(30, () => {
          tellNear(at(324, 64, -1), 1062053); // The puzzle resets…
          resetLevers();
        });
        return;
      }
      pullTimer = undefined;
      const standing = CIRCLE.map(([x, y]) =>
        shard.players().find((who) => !who.dead && who.map === MALAS && who.x === x && who.y === y),
      );
      if (standing.some((who) => !who)) {
        tellNear(at(324, 64, -1), 1050004); // The circle is the key…
        return resetLevers();
      }
      const right = pulls.filter((pull, i) => pull === secret[i]).length;
      if (right === 4) {
        secret = shuffled();
        const centre = standing[0]!;
        centre.lightning();
        centre.sound(0x244);
        carry(centre, LAMP_ENTRY);
        startLamp(centre);
      } else {
        tellNear(
          at(324, 64, -1),
          right === 0 ? 1050009 : right === 1 ? 1050007 : 1050008,
          right > 1 ? String(right) : undefined,
        );
        rocks(standing as Being[]);
      }
      resetLevers();
    }

    function resetLevers(): void {
      pulls = [];
      for (const serial of built()?.levers ?? []) {
        const lever = shard.thing(serial);
        if (lever && lever.graphic !== 0x108e) engine.setGraphic(lever, 0x108e);
      }
    }

    function rocks(players: Being[]): void {
      for (const who of players) {
        who.setParalyzed(true);
        use<BuffIcons>('buff-icons')?.show(who, 'paralyze', { seconds: 2 });
        after(2, () => shard.being(who.serial)?.setParalyzed(false));
        who.tell('You are pinned down by the weight of the boulder!!!');
        who.damage(between(80, 169));
        who.tell('A speeding rock hits you in the head!');
        for (let i = 0, n = between(6, 15); i < n; i++) {
          const spot = {
            map: MALAS,
            x: who.x + between(-10, 10),
            y: who.y + between(-10, 10),
            z: who.z,
          };
          engine.sparkle(spot, 0x1363 + random(12), 0x307);
          for (const near of engine.beingsNear(spot, 2)) {
            if (!near.isPlayer || near.dead) continue;
            near.damage(between(25, 54));
            near.tell('OUCH!');
          }
        }
      }
    }

    function startLamp(winner: Being): void {
      puzzleBusy = true;
      lamp = { winner: winner.serial, ticks: 0, level: 0 };
    }

    const mayStay = (who: Being): boolean =>
      who.isStaff ||
      bare(who.kind) === 'wandererofthevoid' ||
      (lamp !== undefined && (who.serial === lamp.winner || who.master?.serial === lamp.winner));

    function lampRoomEntered(who: Being): void {
      if (mayStay(who)) return;
      after(0.25, () => {
        const still = shard.being(who.serial);
        if (still && inside(LAMP_ROOM, still)) carry(still, PUZZLE_OUT);
      });
    }

    every(5, () => {
      if (!lamp) return;
      const there = engine
        .beingsNear(at(469, 96, -1), 7)
        .filter((who) => inside(LAMP_ROOM, who) && !who.dead);
      const players = there.filter((who) => who.isPlayer);
      lamp.ticks++;
      // Seventy-one breaths of the gas (near six minutes), and the room takes whoever is left.
      if (lamp.ticks >= 71 || players.length === 0) {
        for (const who of there) if (!who.isStaff) who.slay(who);
        lamp = undefined;
        puzzleBusy = false;
        return;
      }
      if (lamp.ticks % 12 === 0 && lamp.level < 5) {
        lamp.level++;
        const said = [1050001, 1050003, 1050056, 1050057, 1062091][lamp.level - 1]!;
        const hue = lamp.level === 5 ? 0x23f3 : 0x485;
        for (const who of players) who.tellCliloc(said, undefined, { hue });
      }
      const hue = GAS_HUE[lamp.level]!;
      for (let i = 0; i <= lamp.level; i++)
        engine.effect({ graphic: 0x36b0, hue, at: at(465 + random(10), 92 + random(10), -1) });
      for (const who of there) {
        if (who.isStaff) continue;
        // At its worst the gas burns everyone in the room every other breath.
        if (lamp.level === 5 && lamp.ticks % 2 === 0) {
          if (who.isPlayer) who.tellCliloc(1062092); // Your body reacts violently from the pain.
          who.damage(between(15, 34));
        }
        // The gas is thin in the first minute and poisons nobody; from then on, one breath in three.
        if (lamp.level > 0 && random(3) === 0) who.poison(GAS_POISON[lamp.level]!);
      }
    });

    function useLampBox(box: Thing, by: Being): void {
      if (!box.spot || by.distanceTo(box.spot) > 3 || !puzzleBusy) return;
      const alive = engine
        .beingsNear(LAMP_ENTRY, 8)
        .some((who) => bare(who.kind) === 'wandererofthevoid' && !who.dead);
      if (alive) return;
      // Of the lamp room's moment: gone at a restart.
      const wanderer = shard.spawn('wanderer of the void', LAMP_ENTRY, { passing: true });
      if (!wanderer) return;
      by.tellCliloc(1060002, wanderer); // I am the guardian of…
      after(5, () => by.tellCliloc(1060003)); // You try to pry the box open...
    }

    // ---- the guardian room -------------------------------------------------------------

    let guardians: { serials: number[]; until?: number } = { serials: [] };
    let guardiansReadyAt = 0;

    function guardianCheck(who: Being): void {
      if (guardians.serials.length > 0 || engine.now() < guardiansReadyAt || !built()) return;
      if (Math.max(Math.abs(who.x - 364.5), Math.abs(who.y - 14.5)) > 4 || who.map !== MALAS)
        return;
      const b = built()!;
      for (const serial of b.guardianDoors) {
        const door = shard.thing(serial);
        if (!door) continue;
        if (engine.doorIsOpen(door)) engine.swingDoor(door);
        door.set('locked', true);
      }
      engine.soundAt(at(355, 14, -1), 0x241);
      const there = shard.everyone().filter((one) => inside(GUARDIAN_ROOM, one) && !one.dead);
      for (const one of there) if (one.isPlayer) one.tellCliloc(1050000); // The locks on the door click loudly and you begin to hear a faint hissing near the walls.
      const count = Math.max(
        1,
        2 * there.filter((one) => one.isPlayer || one.master?.isPlayer).length,
      );
      for (let i = 0; i < count; i++) {
        // Of the room's moment, tracked only while the server runs: gone at a restart.
        const guardian = shard.spawn('dark guardian', at(365, 15, -1), { passing: true });
        if (!guardian) continue;
        guardian.attack(who);
        guardians.serials.push(guardian.serial);
      }
    }

    every(3, () => {
      if (guardians.serials.length === 0) return;
      const players = shard.players().filter((who) => inside(GUARDIAN_ROOM, who) && !who.dead);
      const alive = guardians.serials.filter(
        (serial) => shard.being(serial) && !shard.being(serial)!.dead,
      );
      if (players.length === 0 || alive.length === 0) {
        for (const serial of alive) engine.remove(shard.being(serial)!);
        guardians = { serials: [] };
        guardiansReadyAt = engine.now() + between(15, 60);
        for (const serial of built()?.guardianDoors ?? [])
          shard.thing(serial)?.set('locked', undefined);
        return;
      }
      for (let i = 0, n = between(5, 12); i < n; i++)
        engine.sparkle(at(356 + random(19), 5 + random(20), -1), 0x36b0, 0x231);
      for (const who of players) if (!who.poisoned) who.poison(4);
    });

    // Doors left locked when the world was saved, their guardians gone with it, are found open to all again.
    after(0, () => {
      for (const serial of built()?.guardianDoors ?? [])
        shard.thing(serial)?.set('locked', undefined);
    });

    // A ghost in the guardian room or the lamp room is put out, with their body.
    onDeath((victim) => {
      if (!victim.isPlayer) return;
      if (inside(GUARDIAN_ROOM, victim)) {
        after(3, () => {
          const ghost = shard.being(victim.serial);
          const body = corpseOf(victim);
          if (ghost) carry(ghost, GUARDIAN_OUT);
          body?.place(GUARDIAN_OUT);
        });
      } else if (inside(LAMP_ROOM, victim))
        after(
          0.25,
          () => shard.being(victim.serial) && carry(shard.being(victim.serial)!, PUZZLE_OUT),
        );
    });

    onLogin((who) => {
      if (inside(LAMP_ROOM, who) && !mayStay(who)) carry(who, PUZZLE_OUT);
    });

    // ---- the Gauntlet's healer --------------------------------------------------------

    const offered = new Map<number, number>();
    onLogout(({ serial }) => void offered.delete(serial));
    function healerThinks(healer: Being): void {
      for (const ghost of engine.beingsNear(healer, 4)) {
        if (
          !ghost.isPlayer ||
          !ghost.dead ||
          !ghost.connected ||
          (offered.get(ghost.serial) ?? 0) > engine.now()
        )
          continue;
        offered.set(ghost.serial, engine.now() + 15);
        ghost.sound(0x214);
        // The window of a healer who asks a fee: five thousand gold, from the bank, paid only if they choose to.
        engine.offerResurrection(
          healer,
          ghost,
          () => {
            if (Math.abs(ghost.x - healer.x) > 6 || Math.abs(ghost.y - healer.y) > 6) return;
            if (
              engine.standableZ({ map: ghost.map, x: ghost.x, y: ghost.y, z: ghost.z }) ===
              undefined
            )
              return ghost.tellCliloc(502391); // Thou can not be resurrected there!
            if (!payFromBank(ghost, HEALER_PRICE)) return ghost.tellCliloc(1060020); // Unfortunately, you do not have enough cash in your bank to cover the cost of the healing.
            ghost.tellCliloc(1060398, undefined, { args: String(HEALER_PRICE) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
            ghost.tellCliloc(1060022, undefined, { args: String(bankBalance(ghost)) }); // You have ~1_AMOUNT~ gold in cash remaining in your bank box.
            ghost.sound(0x214);
            ghost.effect(0x376a, { speed: 10, duration: 16 });
            engine.resurrect(ghost);
          },
          { price: HEALER_PRICE },
        );
      }
    }

    // ---- exit --------------------------------------------------------------------------

    function useExitGate(gate: Thing, by: Being): void {
      if (!gate.spot || by.distanceTo(gate.spot) > 1) return;
      exitSheet().showThen(by, (answer) => {
        if (answer?.pressed === 'okay' && gate.exists && gate.spot && by.distanceTo(gate.spot) <= 1)
          carry(by, EXIT);
      });
    }

    // ---- raising it all -------------------------------------------------------------

    function place(what: string | number, spot: Required<Spot>, hue = 0, name?: string): number {
      const thing = shard.create(what, spot);
      if (!thing) return 0;
      thing.place(spot);
      thing.setFixed(true);
      if (hue) thing.setHue(hue);
      if (name) thing.rename(name);
      return thing.serial;
    }

    /** A pair of metal doors. */
    function doorSet(x: number, y: number, eastToWest: boolean, hue: number): number[] {
      const hi = place(eastToWest ? 0x067f : 0x0675, at(x, y, -1), hue);
      const lo = place(
        eastToWest ? 0x067d : 0x0677,
        at(x + (eastToWest ? 0 : 1), y + (eastToWest ? 1 : 0), -1),
        hue,
      );
      return [hi, lo].filter(Boolean);
    }

    function pentagram(x: number, y: number): number[] {
      const tiles = [0x0fe6, 0x0fe7, 0x0fe8, 0x0fe9, 0x0fea, 0x0feb, 0x0fec, 0x0fed, 0x0fee];
      return tiles
        .map((graphic, i) => place(graphic, at(x + (i % 3) - 1, y + Math.floor(i / 3) - 1, -1)))
        .filter(Boolean);
    }

    /** The Gauntlet's healer and Nix stand where they belong, kept through a restart: one gone (killed, or removed by staff) is put back. */
    const PEOPLE = [
      ['healer', 'gauntlet healer', at(387, 400, -1), undefined],
      ['nix', 'variety dealer', at(492, 369, -1), 'Nix'],
    ] as const;
    function people(): void {
      const b = built();
      if (!b || !open()) return;
      let changed = false;
      for (const [key, kind, spot, name] of PEOPLE) {
        const known = shard.creature(b[key], kind);
        if (known && !known.dead) continue;
        // One raised before each was kept by name is among the fixtures.
        const old = b.things
          .map((serial) => shard.creature(serial, kind))
          .find((one) => one !== undefined && !one.dead);
        const one = old ?? shard.spawn(kind, spot);
        if (!one) continue;
        if (!old && name) one.rename(name);
        b[key] = one.serial;
        changed = true;
      }
      if (changed) store.set('built', b);
    }
    after(0, people);
    every(30, people);

    function generate(): number {
      if (built()) return 0;
      if (!open()) return 0;
      const things: number[] = [];
      const b: Built = {
        things,
        doors: [],
        pentagrams: [],
        levers: [],
        statues: [],
        guardianDoors: [],
      };
      ROOMS.forEach((room) => {
        b.doors.push(room.door ? doorSet(room.door[0], room.door[1], room.door[2], 0) : []);
        b.pentagrams.push(pentagram(room.pentagram[0], room.pentagram[1]));
      });
      things.push(place('bell of the dead', BELL, 0x835));
      // The summoning altar, where Victoria calls the Devourer, as Doom's decoration lays it.
      const ABATTOIR = [
        [0x120e, -1, -1],
        [0x120f, 0, -1],
        [0x1210, 1, -1],
        [0x1215, -1, 0],
        [0x1216, 0, 0],
        [0x1211, 1, 0],
        [0x1214, -1, 1],
        [0x1213, 0, 1],
        [0x1212, 1, 1],
      ] as const;
      b.altar = ABATTOIR.map(([graphic, dx, dy]) =>
        place(graphic, at(ALTAR.x + dx, ALTAR.y + dy, ALTAR.z)),
      ).filter(Boolean);
      things.push(place('doom exit gate', at(433, 326, 4), 0x44e));
      things.push(...doorSet(393, 404, true, 0x44e));
      for (const serial of things.slice(-2)) shard.thing(serial)?.set('locked', true);
      // The supply room: a strip of black floor, and two stones that stir when someone is near.
      for (let x = 434; x <= 478; x++)
        for (const y of [371, 372]) things.push(place(0x0524, at(x, y, -1), 1));
      things.push(
        place('doom morph stone', at(433, 371, -1), 0x44e),
        place('doom morph stone', at(433, 372, -1), 0x44e),
      );
      shard.thing(things.at(-2)!)?.set('active', 0x116);
      shard.thing(things.at(-1)!)?.set('active', 0x115);
      LEVERS.forEach(([x, y, z]) => b.levers.push(place('doom lever', at(x, y, z), 0x66d)));
      b.statues.push(place(0x12d8, at(319, 70, 18), 0x44e), place(0x12d9, at(329, 60, 18), 0x44e));
      things.push(place('doom lamp box', at(469, 96, 6)));
      b.guardianDoors.push(place(0x1fed + 4, at(355, 14, -1)), place(0x1fed, at(355, 15, -1)));
      things.push(...pentagram(365, 15));
      store.set('built', b);
      people();
      saveRooms({
        current: 0,
        states: ROOMS.map(() => WAITING),
        bosses: [],
        spawned: 0,
        traps: [],
      });
      startRoom(0);
      return (
        things.length +
        b.altar.length +
        b.doors.flat().length +
        b.pentagrams.flat().length +
        b.levers.length +
        b.statues.length +
        b.guardianDoors.length
      );
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      const r = rooms();
      for (const serial of r.bosses) {
        const boss = bossOf(r, serial);
        if (boss) engine.remove(boss);
      }
      for (const serial of r.traps) shard.thing(serial)?.remove();
      for (const serial of [
        ...b.things,
        ...(b.altar ?? []),
        ...b.doors.flat(),
        ...b.pentagrams.flat(),
        ...b.levers,
        ...b.statues,
        ...b.guardianDoors,
        ...(b.healer !== undefined ? [b.healer] : []),
        ...(b.nix !== undefined ? [b.nix] : []),
      ]) {
        // A serial kept from a start before creatures were kept may be someone else's now: only what stands in Doom is Doom's.
        const being = shard.creature(serial);
        if (being && being.map === MALAS && inside([256, 0, 256, 560], being))
          [taken] = [taken + 1, engine.remove(being)];
        const thing = shard.thing(serial);
        if (thing) [taken] = [taken + 1, thing.remove()];
      }
      store.delete('built');
      store.delete('rooms');
      return taken;
    }

    const status = (): {
      raised: boolean;
      room: number;
      bosses: number;
      lamp: boolean;
      guardians: number;
    } => {
      const r = rooms();
      return {
        raised: built() !== undefined,
        room: r.current + 1,
        bosses: r.bosses.filter((serial) => bossOf(r, serial)).length,
        lamp: lamp !== undefined,
        guardians: guardians.serials.length,
      };
    };

    command('doom', {
      access: 'admin',
      usage: 'doom [remove | status]',
      help: "raises Dungeon Doom on Malas (the Gauntlet's doors, pentagrams and healer, the ferry's bell, the lever puzzle, the guardian room); with remove takes it away; with status says how it stands",
      run(by: Being, args) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} of Doom's fixtures.`);
        if (args[0] === 'status') {
          const s = status();
          return by.tell(
            s.raised
              ? `Doom: Gauntlet room ${s.room}, ${s.bosses} bosses standing; the lamp room ${s.lamp ? 'in use' : 'empty'}; ${s.guardians} guardians.`
              : 'Doom is not raised.',
          );
        }
        if (built()) return by.tell('Doom is already raised.');
        if (!open())
          return by.tell(
            'Doom is on Malas, which this world does not have open (it comes with Age of Shadows).',
          );
        by.tell(`Raised ${generate()} of Doom's fixtures.`);
      },
    });

    const inGauntletRoom = (spot: Spot): boolean =>
      built() !== undefined && ROOMS.some((room) => inside(room.area, spot));

    provide('doom', {
      generate,
      remove,
      status,
      inGauntletRoom,
      ringBell,
      pullLever,
      useLampBox,
      useExitGate,
      trapStepped,
      healerThinks,
      carve,
    } satisfies Doom & Record<string, unknown>);
  },
  "Dungeon Doom: the Summoning, the ferry across Lake Mortis, the Gauntlet's rooms and artifacts, the lever puzzle and lamp room, the guardian room.",
);
