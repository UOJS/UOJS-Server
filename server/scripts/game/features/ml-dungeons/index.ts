import {
  system,
  type Being,
  type DecorationList,
  type ResistKind,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { MlQuests } from '../../quests/_ml-quests.ts';
import type { Teleporters } from '../../world/teleporters.ts';

/**
 * Mondain's Legacy's dungeons, from Mondain's Legacy on: what is so of them
 * beyond their regions (the content folder's, which say where each is), and
 * their ways in.
 *
 * Within any of them (their regions of the sort 'mondain'), a player cannot
 * begin Mark ("Thy spell doth not appear to work...") nor Recall, Gate Travel
 * or Sacred Journey ("You cannot teleport from here to the destination.").
 * Where magic may carry anyone to or from them is the travel rules'
 * (game/magic/magic.ts).
 *
 * Each dungeon may be shut by those who run the shard (a setting each, all
 * open at first): a shut dungeon's ways in take nobody but staff ("~1_SOMETHING~
 * has been temporarily disabled.", 1042753).
 *
 * The ways in, placed when staff ask ([mldungeons, or the panel's World page)
 * from the content folder's decoration and spawns, on the maps the world has:
 * - Sanctuary and the Painted Caves: their stairs, which are the world's
 *   teleporters (game/world/teleporters.ts), opened here while the dungeon is.
 * - Prism of Light, from the stairs north of Lord Blackthorn's castle: only
 *   with a Prism of Light admission ticket in the pack ("No admission without
 *   a ticket.", 1074277), Lefty's reward for "Wonders of the Natural World".
 *   Used within the dungeon the ticket takes its holder out, to the steps
 *   outside, with their pets; dropped, given or put anywhere but its holder's
 *   own pack it is destroyed ("You destroyed the item.") and takes them out
 *   all the same. It is blessed, and lasts a week.
 * - The Palace of Paroxysmus, down the sinkhole: only with a magical rope
 *   (Lucius's reward for "Watch Your Step", blessed, lasting ten minutes) or
 *   an acid proof rope in the pack ("You have no way to lower yourself safely
 *   into the enormous sinkhole.", 1074272). Three times in ten the rope is
 *   eaten away (1075097); otherwise it is weakened (1075098).
 * - Blighted Grove, through the roots of the great tree: only with a bone
 *   machete worn or in the pack ("You are unable to push your way through the
 *   tangling roots of the mighty tree.", 1074275), which four times in ten
 *   snaps (1075007) and otherwise grows dull (1075008). Within, the hollow
 *   tree's holes are climbed down and out of (1074162, 1074163).
 * - Bedlam, by its iron maiden on Malas, used: only for one who has accepted
 *   Master Gnosos's "Not Quite That Easy" (`bedlam`); others press and push
 *   on it to no end (1074276).
 * - The Citadel, by a shimmering crate on Tokuno, used: only for one on
 *   Sarakki's "Black Order Badges" or "Evidence"; others' eyes are playing
 *   tricks on them (1074278).
 * - The Labyrinth, by its teleporter on Malas used within two tiles, and from
 *   its island to the teleporter's side.
 * - The Twisted Weald, by a fairy ring in Ilshenar: only for one on the
 *   Dreadhorn quest; others dance in it to no end (1074274).
 * Each takes the pets standing by along.
 *
 * Within the Citadel are twelve secret walls, used within two tiles to push
 * through to another room (1072790), and two switches. Two of the walls are
 * locked ("This door appears to be locked.") until their switch is thrown
 * (1072739), which may burn the hand with poison (half the time, 4 to 8),
 * and locks them again ten seconds after.
 *
 * The areas within the dungeons, for players and their pets (never staff,
 * the dead or the invulnerable):
 * - Prism of Light's crystal field: an electric wind (1072396, as they come
 *   in) does 2 to 7 energy harm each second; now and then a crystal rises in
 *   it which, stepped on, half the time throws a player through the wall to
 *   6523, 71, -10. It lasts a minute, and is gone once stepped on.
 * - Its icy river: 2 to 4 cold harm each second.
 * - Blighted Grove's poisoned tree: dizzy each second from a lack of clear
 *   air (1074165), a tenth of strength and of intelligence gone (ten at
 *   most), for as long as they stay.
 * - The Palace of Paroxysmus's acid river, every two seconds: deeper to the
 *   east and the south, ⌊√(x−6200)⌋ + ⌊√(y−330)⌋ of poison harm, said in
 *   three strengths (1074565, 1074566 above ten, 1074567 above twenty); and
 *   past 6484, 500 it kills.
 * - Its boss's lair: whoever comes in without the slimy ointment of its
 *   altar is swept away to 6537, 506, -50 and dies; with it they are told so
 *   (1074604), and every two seconds after, should it wear off, the same.
 * - The way into its lost city: 10 to 20 poison harm every half second
 *   (Kodar, who is escorted there, is spared).
 * - Bedlam's poisoned cemetery: 2 to 4 poison harm every five seconds.
 * - The Twisted Weald's desert: players walk there, and may run again once
 *   out of it (staff, and one in an animal form, are left alone); told again
 *   as they come into the game.
 */

/** One of Mondain's Legacy's dungeons: its setting, its name as its entrances say it, and its region's. */
interface Dungeon {
  key: string;
  name: string;
  region: string;
}
export const ML_DUNGEON_LIST: readonly Dungeon[] = [
  { key: 'sanctuary', name: 'Sanctuary', region: 'Sanctuary' },
  { key: 'paintedCaves', name: 'Painted Caves', region: 'Painted Caves' },
  { key: 'prismOfLight', name: 'Prism of Light', region: 'Prism of Light' },
  { key: 'paroxysmus', name: 'Palace of Paroxysmus', region: 'Palace of Paroxysmus' },
  { key: 'blightedGrove', name: 'Blighted Grove', region: 'Blighted Grove' },
  { key: 'bedlam', name: 'Bedlam', region: 'Bedlam' },
  { key: 'citadel', name: 'The Citadel', region: 'TheCitadel' },
  { key: 'labyrinth', name: 'Labyrinth', region: 'Labyrinth' },
  { key: 'twistedWeald', name: 'Twisted Weald', region: 'Twisted Weald' },
];

/** The kinds of the things placed here (features/ml-dungeons/items.ts). */
export const KINDS = {
  pad: 'ml dungeon entrance',
  maiden: 'bedlam iron maiden',
  crate: 'citadel crate',
  labyrinth: 'labyrinth teleporter',
  island: 'labyrinth island teleporter',
  crystal: 'crystal field teleporter',
  wall: 'secret wall',
  switch: 'secret switch',
  ticket: 'prism of light admission ticket',
  magicalRope: 'magical rope',
  acidRope: 'acid proof rope',
  machete: 'bone machete',
} as const;

/** What a way in asks of whoever would pass it, by the decoration's class. */
type Needs = 'ticket' | 'rope' | 'machete' | 'bedlam' | 'black order' | 'dreadhorn';
interface Entrance {
  dungeon: string;
  kind: string;
  /** Where it leads, where the decoration does not say (its PointDest), on its own map unless said. */
  to?: Required<Spot> | { x: number; y: number; z: number };
  needs?: Needs;
  /** What is said as it is passed. */
  says?: number;
  /** Within its dungeon: asked nothing, not even that the dungeon is open. */
  inside?: boolean;
  /** Used (double-clicked) from within this many tiles, rather than stepped on. */
  used?: number;
}
const ENTRANCES: Readonly<Record<string, Entrance>> = {
  SanctuaryTele: { dungeon: 'sanctuary', kind: KINDS.pad, to: { x: 6172, y: 22, z: 0 } },
  PaintedCavesTele: { dungeon: 'paintedCaves', kind: KINDS.pad, to: { x: 6308, y: 892, z: 0 } },
  PrismOfLightTele: {
    dungeon: 'prismOfLight',
    kind: KINDS.pad,
    to: { x: 6474, y: 188, z: 0 },
    needs: 'ticket',
  },
  PrismOfLightTeleFel: {
    dungeon: 'prismOfLight',
    kind: KINDS.pad,
    to: { x: 6474, y: 188, z: 0 },
    needs: 'ticket',
  },
  ParoxysmusTele: {
    dungeon: 'paroxysmus',
    kind: KINDS.pad,
    to: { x: 6222, y: 335, z: 60 },
    needs: 'rope',
  },
  ParoxysmusTeleFel: {
    dungeon: 'paroxysmus',
    kind: KINDS.pad,
    to: { x: 6222, y: 335, z: 60 },
    needs: 'rope',
  },
  BlightedGroveTele: { dungeon: 'blightedGrove', kind: KINDS.pad, needs: 'machete' },
  BlightedGroveTreeInTele: {
    dungeon: 'blightedGrove',
    kind: KINDS.pad,
    says: 1074162, // You notice a hole in the tree and climb down
    inside: true,
  },
  BlightedGroveTreeOutTele: {
    dungeon: 'blightedGrove',
    kind: KINDS.pad,
    says: 1074163, // You find a way to climb back outside the tree
    inside: true,
  },
  TwistedWealdTele: {
    dungeon: 'twistedWeald',
    kind: KINDS.pad,
    to: { map: 2, x: 2189, y: 1253, z: 0 },
    needs: 'dreadhorn',
  },
  BedlamTele: {
    dungeon: 'bedlam',
    kind: KINDS.maiden,
    to: { x: 121, y: 1682, z: 0 },
    needs: 'bedlam',
    used: 2,
  },
  LabyrinthTele: {
    dungeon: 'labyrinth',
    kind: KINDS.labyrinth,
    to: { x: 330, y: 1973, z: 0 },
    used: 2,
  },
  LabyrinthIslandTele: {
    dungeon: 'labyrinth',
    kind: KINDS.island,
    to: { x: 1731, y: 978, z: -80 },
    used: 2,
  },
};
/** The Citadel's crate, which the spawn files keep on Tokuno, and where it leads. */
const CITADEL_CRATE = 'citadeltele';
const CITADEL: Entrance = {
  dungeon: 'citadel',
  kind: KINDS.crate,
  to: { map: 3, x: 107, y: 1883, z: 0 },
  needs: 'black order',
  used: 2,
};
/** The crystal field's crystal, which the spawn files raise now and then. */
const CRYSTAL_SPAWN = 'crystalfieldtele';
const CRYSTAL_THROW = { x: 6523, y: 71, z: -10 };
const CRYSTAL_LASTS = 60;

/** Where the Prism's ticket takes its holder out to. */
const PRISM_STEPS = { x: 3785, y: 1107, z: 20 };
/** Where the Paroxysmus lair's river sweeps whoever comes unprotected. */
const SWEPT_TO = { x: 6537, y: 506, z: -50 };
/** How long a ticket and a magical rope last, in seconds, and what they are called as they go. */
export const LIFESPANS: Readonly<Record<string, { seconds: number; name: number }>> = {
  [KINDS.ticket]: { seconds: 7 * 24 * 60 * 60, name: 1074340 },
  [KINDS.magicalRope]: { seconds: 10 * 60, name: 1074338 },
};
const SWITCH_RELOCKS = 10;

/** What the acid river does at a spot: kills there, or burns so much and says how deep it is. */
export function acidRiver(x: number, y: number): { kills: true } | { harm: number; says: number } {
  if (x > 6484 && y > 500) return { kills: true };
  const harm =
    Math.floor(Math.sqrt(Math.max(0, x - 6200))) + Math.floor(Math.sqrt(Math.max(0, y - 330)));
  return {
    harm,
    // The acid river is much stronger here...; ...has gotten deeper...; ...burns your skin.
    says: harm > 20 ? 1074567 : harm > 10 ? 1074566 : 1074565,
  };
}

interface Combat {
  harm(target: Being, amount: number, kinds: Partial<Record<ResistKind, number>>): void;
}
interface Afflictions {
  curse(
    who: Being,
    stats: readonly ('str' | 'dex' | 'int')[],
    offsets: Readonly<Partial<Record<'str' | 'dex' | 'int', number>>>,
    seconds: number,
  ): boolean;
}
interface Pets {
  bringAlong(master: Being, from: Spot): void;
  petsOf(master: Being): Being[];
}
interface Transformations {
  formOf(who: Being): string | undefined;
}
/** What the peerless system (Paroxysmus's altar) may say of someone: whether its slimy ointment is on them. */
interface Peerless {
  ointment?(who: Being): boolean;
}

export interface MlDungeonsStatus {
  /** How many things are placed: ways in, the Citadel's walls and switches. */
  placed: number;
  /** Each dungeon: whether it is open, its ways in placed here, and the world's teleporters that are its way in. */
  dungeons: { key: string; name: string; open: boolean; entrances: number; teleporters: number }[];
  /** The Citadel's secret walls and switches placed. */
  walls: number;
  switches: number;
  /** The crystal field's crystals standing now. */
  crystals: number;
}

export interface MlDungeons {
  /** Places the ways in, and the Citadel's walls and switches, that are not yet placed: how many things. */
  generate(): number;
  /** Takes away everything placed here: how many things. */
  remove(): number;
  status(): MlDungeonsStatus;
  /** Whether a dungeon is open, by its key, its name or its region's name. */
  isOpen(dungeon: string): boolean;
  /** Asked by the things placed here (features/ml-dungeons/items.ts). */
  step(thing: Thing, who: Being): void;
  use(thing: Thing, who: Being): void;
  useTicket(ticket: Thing, by: Being): void;
  /** The spawn files' kinds that are placed here, not by the world's spawns. */
  kinds(): string[];
}

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const point = (
  text: string | true | undefined,
): { x: number; y: number; z: number } | undefined => {
  if (typeof text !== 'string') return undefined;
  const parts = text
    .replace(/[()\s]/g, '')
    .split(',')
    .map(Number);
  return parts.length === 3 && parts.every(Number.isInteger)
    ? { x: parts[0]!, y: parts[1]!, z: parts[2]! }
    : undefined;
};
const MAPS: Readonly<Record<string, number>> = {
  felucca: 0,
  trammel: 1,
  ilshenar: 2,
  malas: 3,
  tokuno: 4,
};

export default system(
  'ml-dungeons',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    command,
    every,
    after,
    forbid,
    onArrive,
    onLogin,
    onGive,
  }) => {
    const mine = settings(
      Object.fromEntries(
        ML_DUNGEON_LIST.map((one) => [
          one.key,
          {
            label: `${one.name} is open`,
            help: `Whether ${one.name}'s ways in take players in. Staff pass either way.`,
            type: 'boolean' as const,
            default: true,
          },
        ]),
      ),
    ) as Readonly<Record<string, boolean>>;

    const dungeonOf = (said: string): Dungeon | undefined => {
      const low = said.toLowerCase();
      return ML_DUNGEON_LIST.find(
        (one) =>
          one.key.toLowerCase() === low ||
          one.name.toLowerCase() === low ||
          one.region.toLowerCase() === low,
      );
    };
    const isOpen = (dungeon: string): boolean => {
      const one = dungeonOf(dungeon);
      return one !== undefined && mine[one.key] !== false;
    };
    /** Whether a dungeon's way in may take someone at all: open, or they are staff. Says why not. */
    function mayEnter(who: Being, key: string): boolean {
      const one = dungeonOf(key);
      if (!one || isOpen(one.key) || who.staffRank >= 1) return true;
      who.tellCliloc(1042753, undefined, { args: one.name }); // ~1_SOMETHING~ has been temporarily disabled.
      return false;
    }
    const here = (who: Being): Required<Spot> => ({ map: who.map, x: who.x, y: who.y, z: who.z });
    const inRegion = (who: Being, region: string): boolean =>
      engine.placeAt(here(who))?.name === region;

    // ---- what the ways in ask ---------------------------------------------------

    /** Everything in a container, however deep. */
    const within = (container: Thing | undefined): Thing[] =>
      container ? container.contents().flatMap((one) => [one, ...within(one)]) : [];
    const inPack = (who: Being, kinds: readonly string[]): Thing | undefined =>
      within(who.pack).find((thing) => thing.kind !== undefined && kinds.includes(thing.kind));
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');

    /** Whether someone may pass what a way in asks; what that costs (a rope, a machete) is paid, and what is wanting said. */
    function meets(who: Being, needs: Needs | undefined): boolean {
      switch (needs) {
        case undefined:
          return true;
        case 'ticket':
          if (inPack(who, [KINDS.ticket])) return true;
          who.tellCliloc(1074277); // No admission without a ticket.
          return false;
        case 'rope': {
          const rope = inPack(who, [KINDS.magicalRope]) ?? inPack(who, [KINDS.acidRope]);
          if (!rope) {
            who.tellCliloc(1074272); // You have no way to lower yourself safely into the enormous sinkhole.
            return false;
          }
          if (Math.random() < 0.3) {
            who.tellCliloc(1075097); // Your rope is severely damaged by the acidic environment. You're lucky to have made it safely to the ground.
            rope.remove();
          } else who.tellCliloc(1075098); // Your rope has been weakened by the acidic environment.
          return true;
        }
        case 'machete': {
          const machete =
            who.worn().find(({ thing }) => thing.kind === KINDS.machete)?.thing ??
            inPack(who, [KINDS.machete]);
          if (!machete) {
            who.tellCliloc(1074275); // You are unable to push your way through the tangling roots of the mighty tree.
            return false;
          }
          if (0.6 > Math.random())
            who.tellCliloc(1075008); // Your bone handled machete has grown dull but you still manage to force your way past the venomous branches.
          else {
            machete.remove();
            who.tellCliloc(1075007); // Your bone handled machete snaps in half as you force your way through the poisonous undergrowth.
          }
          return true;
        }
        case 'bedlam':
          if (who.saved['bedlam'] === true) return true;
          who.tellCliloc(1074276); // You press and push on the iron maiden, but nothing happens.
          return false;
        case 'black order':
          if (
            quests()?.holds(who, 'black order badges') === true ||
            quests()?.holds(who, 'evidence') === true
          )
            return true;
          who.tellCliloc(1074278); // You realize that your eyes are playing tricks on you. That crate isn't really shimmering.
          return false;
        case 'dreadhorn':
          if (quests()?.holds(who, 'dreadhorn') === true) return true;
          who.tellCliloc(1074274); // You dance in the fairy ring, but nothing happens.
          return false;
      }
    }

    /** Takes someone where a way in leads, with the pets standing by. */
    function carry(who: Being, to: Required<Spot>): boolean {
      const from = here(who);
      if (!engine.teleport(who, to)) return false;
      use<Pets>('pets')?.bringAlong(who, from);
      return true;
    }

    /** Someone has stepped on, or used, one of the things placed here that lead somewhere. */
    function pass(thing: Thing, who: Being, how: 'step' | 'use'): void {
      const name = thing.data['entrance'];
      const entrance = name === 'citadel' ? CITADEL : ENTRANCES[String(name)];
      const to = thing.data['to'] as Required<Spot> | undefined;
      if (!entrance || !to || !who.isPlayer || who.dead) return;
      if ((entrance.used !== undefined) !== (how === 'use')) return;
      if (entrance.used !== undefined) {
        const at = thing.spot;
        if (!at || thing.map !== who.map || who.distanceTo(at) > entrance.used) return;
      }
      if (!entrance.inside && !mayEnter(who, entrance.dungeon)) return;
      if (!meets(who, entrance.needs)) return;
      if (entrance.says !== undefined) who.tellCliloc(entrance.says);
      carry(who, to);
    }

    // The world's teleporters that are a dungeon's way in: open while it is, and Blighted Grove's only to one with a bone machete.
    // Asked now, and again once every system has started, should the teleporters' have started after this.
    const guard = (): void => {
      const teleporters = use<Teleporters>('teleporters');
      teleporters?.guardEntrance('Sanctuary', (who) => mayEnter(who, 'sanctuary'));
      teleporters?.guardEntrance('Painted Caves', (who) => mayEnter(who, 'paintedCaves'));
      teleporters?.guardEntrance(
        'Blighted Grove',
        (who) => mayEnter(who, 'blightedGrove') && meets(who, 'machete'),
      );
    };
    guard();
    after(0, guard);

    // ---- the Prism's ticket -----------------------------------------------------

    /** Takes someone out of the Prism of Light to the steps outside, with every pet of theirs within it. */
    function outOfThePrism(who: Being): void {
      if (!inRegion(who, 'Prism of Light')) return;
      const out = { map: who.map, ...PRISM_STEPS };
      for (const pet of use<Pets>('pets')?.petsOf(who) ?? [])
        if (inRegion(pet, 'Prism of Light')) engine.teleport(pet, out);
      engine.teleport(who, out);
    }
    function useTicket(ticket: Thing, by: Being): void {
      if (!by.pack || !ticket.isWithin(by.pack)) return;
      if (inRegion(by, 'Prism of Light')) outOfThePrism(by);
      else by.tellCliloc(1074840); // This ticket can only be used while you are in the Prism of Light dungeon.
    }
    /** A ticket let go of is destroyed, and takes its holder out of the Prism all the same. */
    function destroyTicket(by: Being, ticket: Thing): string | undefined {
      if (ticket.kind !== KINDS.ticket || !by.isPlayer || by.isStaff) return undefined;
      engine.later(0, () => ticket.exists && ticket.remove());
      outOfThePrism(by);
      return 'You destroyed the item.'; // 500424
    }
    forbid('drop', (by, thing) => destroyTicket(by, thing));
    forbid('put', (by, { thing, into }) =>
      'graphic' in into && by.pack && (into.serial === by.pack.serial || into.isWithin(by.pack))
        ? undefined
        : destroyTicket(by, thing),
    );
    forbid('trade', (by, { thing }) => thing && destroyTicket(by, thing));
    onGive((giver, _receiver, thing) => {
      if (thing.kind !== KINDS.ticket || !giver.isPlayer || giver.isStaff) return undefined;
      giver.tellCliloc(500424); // You destroyed the item.
      outOfThePrism(giver);
      return true;
    });

    // A ticket and a magical rope last only so long, in the pack or put by in the bank.
    every(10, () => {
      const now = Date.now();
      for (const who of shard.players())
        for (const thing of [...within(who.pack), ...within(who.bankBox)]) {
          const expires = thing.data['expires'];
          const life = thing.kind ? LIFESPANS[thing.kind] : undefined;
          if (typeof expires !== 'number' || !life || expires > now) continue;
          who.tellCliloc(1072515, undefined, { args: `#${life.name}` }); // The ~1_name~ expired...
          thing.remove();
        }
    });

    // ---- the travel spells, begun in a dungeon -----------------------------------

    forbid('cast', (caster, spell) => {
      if (!caster.isPlayer || caster.staffRank >= 1) return undefined;
      const name = spell.toLowerCase();
      if (!['mark', 'recall', 'gate travel', 'sacred journey'].includes(name)) return undefined;
      if (engine.placeAt(here(caster))?.type !== 'mondain') return undefined;
      return name === 'mark'
        ? 'Thy spell doth not appear to work...' // 501802
        : 'You cannot teleport from here to the destination.'; // 501035
    });

    // ---- the areas ---------------------------------------------------------------

    /** Whom an area harms: the living players and their pets, not staff nor the invulnerable. */
    const harmed = (who: Being): boolean =>
      !who.dead &&
      !who.gone &&
      !who.invulnerable &&
      !who.isStaff &&
      (who.isPlayer || who.master?.isPlayer === true);
    const burn = (who: Being, amount: number, kind: ResistKind): void => {
      const combat = use<Combat>('combat');
      if (combat) combat.harm(who, amount, { [kind]: 100 });
      else who.damage(amount);
    };
    const acidLook = (who: Being): void => {
      who.effect(0x36b0, { speed: 1, duration: 14 });
      who.sound(0x229);
    };
    const ointed = (who: Being): boolean => use<Peerless>('peerless')?.ointment?.(who) === true;
    const sweep = (who: Being): void => {
      engine.teleport(who, { map: who.map, ...SWEPT_TO });
      who.slay();
    };

    interface Area {
      every: number;
      entered?(who: Being): void;
      pulse(who: Being): void;
    }
    const AREAS: Readonly<Record<string, Area>> = {
      'crystal field': {
        every: 1,
        entered(who) {
          who.sound(0x22f);
          who.tellCliloc(1072396); // An electric wind chills your blood, making it difficult to traverse the cave unharmed.
        },
        pulse: (who) => burn(who, roll(2, 7), 'energy'),
      },
      'icy river': { every: 1, pulse: (who) => burn(who, roll(2, 4), 'cold') },
      'poisoned tree': {
        every: 1,
        pulse(who) {
          who.effect(0x374a, { speed: 1, duration: 17 });
          who.sound(0x1e1);
          who.tellCliloc(1074165, who, { hue: 0x21 }); // You feel dizzy from a lack of clear air
          // A tenth of each, ten at most, reckoned without what the tree has taken already; laid until the next breath.
          const less = (stat: 'str' | 'int'): number =>
            Math.min(10, Math.floor((who[stat] - who.statMod(stat, 'curse')) * 0.1));
          const [str, int] = [less('str'), less('int')];
          if (str > 0 || int > 0)
            use<Afflictions>('afflictions')?.curse(who, ['str', 'int'], { str, int }, 1.5);
        },
      },
      'acid river': {
        every: 2,
        pulse(who) {
          const acid = acidRiver(who.x, who.y);
          if ('kills' in acid) return who.slay();
          acidLook(who);
          who.tellCliloc(acid.says);
          burn(who, acid.harm, 'poison');
        },
      },
      'paroxysmus boss entry': {
        every: 2,
        entered(who) {
          if (ointed(who))
            who.tellCliloc(1074604); // The slimy ointment continues to protect you from the corrosive river.
          else sweep(who);
        },
        pulse(who) {
          if (!ointed(who)) sweep(who);
        },
      },
      'lost city entry': {
        every: 0.5,
        pulse(who) {
          if (who.kind === 'kodar') return;
          acidLook(who);
          burn(who, roll(10, 20), 'poison');
        },
      },
      'poisoned cemetery': {
        every: 5,
        pulse(who) {
          acidLook(who);
          burn(who, roll(2, 4), 'poison');
        },
      },
    };
    const DESERT = 'twisted weald desert';

    /** Who is in an area that does something, by serial: each area by name, with its sort and when it next does it. */
    const inside = new Map<number, Map<string, { type: string; due: number }>>();
    const watched = (who: Being): boolean => who.isPlayer || who.masterSerial !== undefined;

    /** Whether someone walks for the desert: neither staff, nor in an animal form. */
    const walksInDesert = (who: Being): boolean =>
      who.isPlayer && who.staffRank < 1 && who.saved['animalForm'] === undefined;
    function intoDesert(who: Being): void {
      if (!walksInDesert(who)) return;
      who.setSpeed('walk');
      who.data['ml desert walk'] = true;
    }
    function outOfDesert(who: Being): void {
      if (who.data['ml desert walk'] !== true) return;
      delete who.data['ml desert walk'];
      if (who.gone || who.saved['animalForm'] !== undefined) return;
      // A reaper walks of its own (game/magic/spellweaving.ts).
      if (use<Transformations>('transformations')?.formOf(who) === 'reaper form') return;
      who.setSpeed('normal');
    }

    /** Looks again at the areas someone is in: those come into begin, those left end. */
    function look(who: Being): void {
      const had = inside.get(who.serial);
      const now = new Map<string, { type: string; due: number }>();
      if (!who.gone)
        for (const area of engine.areasAt(here(who))) {
          const type = area.type;
          if (type === undefined || (!(type in AREAS) && type !== DESERT)) continue;
          const kept = had?.get(area.name);
          if (kept) {
            now.set(area.name, kept);
            continue;
          }
          const rule = AREAS[type];
          now.set(area.name, { type, due: engine.now() + (rule?.every ?? 0) });
          if (type === DESERT) intoDesert(who);
          else if (harmed(who)) rule?.entered?.(who);
        }
      for (const [name, was] of had ?? [])
        if (!now.has(name) && was.type === DESERT) outOfDesert(who);
      if (now.size > 0) inside.set(who.serial, now);
      else inside.delete(who.serial);
    }

    onArrive((who) => {
      if (watched(who) && (inside.has(who.serial) || engine.placeAt(here(who))?.type === 'mondain'))
        look(who);
    });
    onLogin((who) => {
      inside.delete(who.serial);
      look(who);
    });
    let sweeps = 0;
    every(0.5, () => {
      // Those put into an area rather than walking in are found every two seconds.
      if (++sweeps % 4 === 0)
        for (const who of shard.players())
          if (!inside.has(who.serial) && engine.placeAt(here(who))?.type === 'mondain') look(who);
      const now = engine.now();
      for (const serial of [...inside.keys()]) {
        const who = shard.being(serial);
        if (!who || who.gone) {
          inside.delete(serial);
          continue;
        }
        look(who);
        for (const state of inside.get(serial)?.values() ?? []) {
          const rule = AREAS[state.type];
          // Within half a pulse of when it is due.
          if (!rule || state.due > now + 0.25) continue;
          state.due = now + rule.every;
          if (!harmed(who)) continue;
          who.reveal();
          rule.pulse(who);
          if (who.dead || who.gone) break;
        }
      }
    });

    // ---- placing the ways in -----------------------------------------------------

    const placed = (): number[] => store.get<number[]>('placed') ?? [];
    const openMaps = (): Set<number> =>
      new Set(
        engine
          .maps()
          .filter((map) => map.open)
          .map((map) => map.id),
      );
    /** Whether one of the world's teleporters already starts there: that is the way in, and nothing is placed over it. */
    const teleporterAt = (at: Required<Spot>): boolean =>
      engine
        .teleporters()
        .some(
          (one) =>
            one.from.map === at.map &&
            one.from.x === at.x &&
            one.from.y === at.y &&
            Math.abs(one.from.z - at.z) <= 12,
        );
    const standing = (at: Required<Spot>): boolean =>
      shard
        .thingsAt(at)
        .some(
          (thing) =>
            (Object.values(KINDS) as string[]).includes(thing.kind ?? '') && thing.spot?.z === at.z,
        );

    function make(kind: string, at: Required<Spot>, graphic?: number): Thing | undefined {
      const thing = shard.create(kind, at);
      if (!thing) return undefined;
      if (graphic !== undefined && graphic > 0 && thing.graphic !== graphic)
        engine.setGraphic(thing, graphic);
      thing.place(at);
      thing.setFixed(true);
      return thing;
    }

    function generate(): number {
      const open = openMaps();
      const made: Thing[] = [];
      const walls = new Map<string, Thing>();
      const switches: { thing: Thing; wall: string }[] = [];
      const lists = engine
        .decoration()
        .lists.filter((list: DecorationList) => list.since === undefined || list.since === 'ml');
      for (const list of lists) {
        const entrance = ENTRANCES[list.type];
        const secret = list.type === 'SecretWall' || list.type === 'SecretSwitch';
        if (!entrance && !secret) continue;
        const params = list.params ?? {};
        for (const map of list.maps) {
          if (!open.has(map)) continue;
          for (const [x, y, z] of list.spots) {
            const at = { map, x, y, z };
            if (standing(at)) continue;
            if (entrance) {
              if (entrance.kind === KINDS.pad && teleporterAt(at)) continue;
              const dest = point(params['PointDest']) ?? entrance.to;
              if (!dest) continue;
              const to = {
                map: (dest as { map?: number }).map ?? map,
                x: dest.x,
                y: dest.y,
                z: dest.z,
              };
              if (!open.has(to.map)) continue;
              const thing = make(entrance.kind, at, list.graphic);
              if (!thing) continue;
              thing.set('entrance', list.type);
              thing.set('dungeon', entrance.dungeon);
              thing.set('to', to);
              if (entrance.kind === KINDS.pad) thing.setHidden(true);
              made.push(thing);
            } else if (list.type === 'SecretWall') {
              const dest = point(params['PointDest']);
              const toMap =
                typeof params['MapDest'] === 'string' ? MAPS[params['MapDest'].toLowerCase()] : map;
              const thing = make(KINDS.wall, at, list.graphic);
              if (!thing) continue;
              thing.set('to', dest ? { map: toMap ?? map, ...dest } : undefined);
              thing.set('locked', params['Unlocked'] !== true && params['Unlocked'] !== 'true');
              thing.set('dungeon', 'citadel');
              if (typeof params['ID'] === 'string') walls.set(`${map}:${params['ID']}`, thing);
              made.push(thing);
            } else {
              const thing = make(KINDS.switch, at, list.graphic);
              if (!thing) continue;
              const hue = Number(params['Hue']);
              if (Number.isFinite(hue) && hue > 0) thing.setHue(hue);
              thing.set('dungeon', 'citadel');
              if (typeof params['SecretWall'] === 'string')
                switches.push({ thing, wall: `${map}:${params['SecretWall']}` });
              made.push(thing);
            }
          }
        }
      }
      // Each switch works the wall its file names.
      for (const { thing, wall } of switches) {
        const found = walls.get(wall);
        if (found) thing.set('wall', found.serial);
      }
      // The Citadel's crate, where the spawn files keep it on Tokuno.
      for (const spawn of engine.spawnPoints()) {
        if (!spawn.entries.some((entry) => entry.kind.toLowerCase() === CITADEL_CRATE)) continue;
        const at = { map: spawn.map, x: spawn.x, y: spawn.y, z: spawn.z };
        const to = CITADEL.to as Required<Spot>;
        if (!open.has(at.map) || !open.has(to.map) || standing(at)) continue;
        const thing = make(CITADEL.kind, at);
        if (!thing) continue;
        thing.set('entrance', 'citadel');
        thing.set('dungeon', CITADEL.dungeon);
        thing.set('to', to);
        made.push(thing);
      }
      store.set('placed', [...placed(), ...made.map((thing) => thing.serial)]);
      if (made.length > 0) engine.announce('ml-dungeons.placed', { placed: made.length });
      return made.length;
    }

    function remove(): number {
      let taken = 0;
      for (const serial of [...placed(), ...crystals()]) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      store.set('placed', []);
      store.set('crystals', []);
      if (taken > 0) engine.announce('ml-dungeons.placed', { removed: taken });
      return taken;
    }

    function status(): MlDungeonsStatus {
      const things = placed()
        .map((serial) => shard.thing(serial))
        .filter((thing): thing is Thing => thing?.exists === true);
      const guarded = engine.teleporters().filter((one) => one.requires !== undefined);
      return {
        placed: things.length,
        dungeons: ML_DUNGEON_LIST.map((one) => ({
          key: one.key,
          name: one.name,
          open: isOpen(one.key),
          entrances: things.filter(
            (thing) =>
              thing.data['dungeon'] === one.key &&
              thing.kind !== KINDS.wall &&
              thing.kind !== KINDS.switch &&
              !ENTRANCES[String(thing.data['entrance'])]?.inside,
          ).length,
          teleporters: guarded.filter((t) => t.requires === one.region).length,
        })),
        walls: things.filter((thing) => thing.kind === KINDS.wall).length,
        switches: things.filter((thing) => thing.kind === KINDS.switch).length,
        crystals: crystals().filter((serial) => shard.thing(serial)?.exists).length,
      };
    }

    // ---- the crystal field's crystal ------------------------------------------------

    const crystals = (): number[] => store.get<number[]>('crystals') ?? [];
    /** When each crystal field may next have its crystal, by its spawn point. */
    const nextCrystal = new Map<string, number>();
    every(10, () => {
      const kept = crystals().filter((serial) => {
        const thing = shard.thing(serial);
        if (!thing?.exists) return false;
        if (Number(thing.data['expires'] ?? 0) > Date.now()) return true;
        thing.remove();
        return false;
      });
      if (kept.length !== crystals().length) store.set('crystals', kept);
      // Only while the dungeons' fittings are placed, and the Prism is open.
      if (placed().length === 0 || !isOpen('prismOfLight')) return;
      const open = openMaps();
      const now = engine.now();
      for (const spawn of engine.spawnPoints()) {
        if (!open.has(spawn.map)) continue;
        if (!spawn.entries.some((entry) => entry.kind.toLowerCase() === CRYSTAL_SPAWN)) continue;
        const standingNow = kept.some((serial) => shard.thing(serial)?.data['point'] === spawn.id);
        if (standingNow) continue;
        const due = nextCrystal.get(spawn.id);
        if (due === undefined) {
          nextCrystal.set(spawn.id, now + roll(spawn.minDelay, spawn.maxDelay));
          continue;
        }
        if (due > now) continue;
        nextCrystal.set(spawn.id, now + CRYSTAL_LASTS + roll(spawn.minDelay, spawn.maxDelay));
        const range = Math.max(0, spawn.range);
        const at = {
          map: spawn.map,
          x: spawn.x + roll(-range, range),
          y: spawn.y + roll(-range, range),
          z: spawn.z,
        };
        const thing = make(KINDS.crystal, at);
        if (!thing) continue;
        thing.set('point', spawn.id);
        thing.set('expires', Date.now() + CRYSTAL_LASTS * 1000);
        store.set('crystals', [...crystals(), thing.serial]);
      }
    });
    /** A player stepping on the crystal: half the time thrown through to the far side; either way it is gone. */
    function stepCrystal(crystal: Thing, who: Being): void {
      if (!who.isPlayer) return;
      if (Math.random() < 0.5) carry(who, { map: who.map, ...CRYSTAL_THROW });
      crystal.remove();
    }

    // ---- the Citadel's secret walls and switches ------------------------------------

    function useWall(wall: Thing, who: Being): void {
      const at = wall.spot;
      if (!at || wall.map !== who.map || who.distanceTo(at) > 2) return;
      const to = wall.data['to'] as Required<Spot> | undefined;
      if (wall.data['locked'] === true || !to) return who.tellCliloc(502684, who); // This door appears to be locked.
      if (carry(who, to)) who.tellCliloc(1072790); // The wall becomes transparent, and you push your way through it.
    }

    /** Each switch thrown, by serial, with the mark of its throwing: the lock ten seconds on is for that throw alone. */
    const thrown = new Map<number, number>();
    let throws = 0;
    function setSwitch(switchThing: Thing, on: boolean): void {
      const wall = shard.thing(Number(switchThing.data['wall']));
      if (on !== (switchThing.data['on'] === true))
        engine.setGraphic(switchThing, switchThing.graphic + (on ? 1 : -1));
      switchThing.set('on', on ? true : undefined);
      if (wall?.exists) wall.set('locked', !on);
    }
    function useSwitch(switchThing: Thing, who: Being): void {
      const at = switchThing.spot;
      if (!at || switchThing.map !== who.map || who.distanceTo(at) > 2) return;
      if (!shard.thing(Number(switchThing.data['wall']))?.exists) return;
      const on = switchThing.data['on'] !== true;
      setSwitch(switchThing, on);
      if (on) {
        const mark = ++throws;
        thrown.set(switchThing.serial, mark);
        after(SWITCH_RELOCKS, () => {
          if (thrown.get(switchThing.serial) !== mark) return;
          thrown.delete(switchThing.serial);
          if (switchThing.exists) setSwitch(switchThing, false);
        });
      } else thrown.delete(switchThing.serial);
      if (Math.random() < 0.5) {
        engine.sparkle(here(who), 0x36b0, 0x229);
        burn(who, roll(4, 8), 'poison');
      }
      who.tellCliloc(1072739); // You hear a click behind the wall.
      who.sound(0x3e5);
    }
    // A switch left thrown when the world was saved is found shut again.
    after(0, () => {
      for (const serial of placed()) {
        const thing = shard.thing(serial);
        if (thing?.exists && thing.kind === KINDS.switch && thing.data['on'] === true)
          setSwitch(thing, false);
      }
    });

    function step(thing: Thing, who: Being): void {
      if (thing.kind === KINDS.crystal) return stepCrystal(thing, who);
      if (thing.kind === KINDS.pad) pass(thing, who, 'step');
    }
    function useThing(thing: Thing, who: Being): void {
      if (thing.kind === KINDS.wall) return useWall(thing, who);
      if (thing.kind === KINDS.switch) return useSwitch(thing, who);
      pass(thing, who, 'use');
    }

    // ---- the staff's command -----------------------------------------------------------

    const describeStatus = (): string => {
      const s = status();
      return `Mondain's Legacy's dungeons: ${s.dungeons
        .map(
          (one) =>
            `${one.name} ${one.open ? 'open' : 'shut'} (${one.entrances + one.teleporters} ways in)`,
        )
        .join(
          ', ',
        )}; the Citadel's ${s.walls} secret walls and ${s.switches} switches; ${s.placed} things placed in all.`;
    };
    command('mldungeons', {
      access: 'gm',
      usage: 'mldungeons [remove | status]',
      help: "places the ways into Mondain's Legacy's dungeons and the Citadel's secret walls, for the maps the world has; with remove takes them away; with status says how each dungeon stands",
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of Mondain's Legacy's dungeons' fittings.`);
        if (args[0] === 'status') return by.tell(describeStatus());
        const made = generate();
        by.tell(
          made > 0
            ? `Placed ${made} of Mondain's Legacy's dungeons' fittings.`
            : status().placed > 0
              ? "Mondain's Legacy's dungeons' fittings are already placed."
              : "Nothing was placed: the content folder's decoration has none of the dungeons' fittings for the maps this world has.",
        );
      },
    });

    provide('ml-dungeons', {
      generate,
      remove,
      status,
      isOpen,
      step,
      use: useThing,
      useTicket,
      kinds: () => [CITADEL_CRATE, CRYSTAL_SPAWN],
    } satisfies MlDungeons);
  },
  {
    about:
      "Mondain's Legacy's dungeons: each open or shut, their ways in (the Prism's ticket, the Palace's rope, Blighted Grove's bone machete, Bedlam's and the Citadel's and the Twisted Weald's quests), the Citadel's secret walls, the harm of their crystal field, rivers, poisoned tree and cemetery, the Twisted Weald's desert, and no Mark, Recall or Gate Travel begun within them.",
    since: 'ml',
  },
);
