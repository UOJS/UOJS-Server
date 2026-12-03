import {
  creature,
  item,
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { directionOf } from '../npc-ships/_data.ts';

/**
 * Mondain's Legacy's parrot perch, and the pet parrot that sits on it.
 *
 * - **The perch** is a carpenter's (100 boards, 50 to 85 Carpentry): a
 *   blessed deed, "A deed for a Parrot Perch" (1072619), placed in a house
 *   by one who owns or co-owns it as any add-on is, a single stand (0x2FB6).
 *   Taken down by the house's owner or whoever placed it, it is a deed again
 *   (1113134 for anyone else), and its parrot goes with it: "Includes a pet
 *   Parrot named ~1_NAME~" (1072624, or 1072620) and its age in weeks
 *   (1072626, 1072627). Placed again, the parrot is back on it.
 * - **The pet parrot**, Lady Melisande's trophy (1074281): double-clicked in
 *   the pack it asks for a perch (1072612); aimed at one within two tiles
 *   (1072613) of a house where one owns or co-owns it (1072618), with no
 *   parrot on it yet (1072616), it sits there, of its colour, twelve above
 *   the stand. Aimed at anything else: 1072614.
 * - **Perched**, it cannot be hurt and never moves. One time in twenty it
 *   repeats what is said near it. Given a parrot wafer (a cook's, from
 *   dough: 1032246) it eats it and says one of its six lines (1072602 to
 *   1072607). Its tooltip says its age in weeks.
 *
 * Kept: the parrot is a saved creature; the perch keeps its serial, and the
 * deed what the parrot was (its name, colour and when it was born).
 * Offered as "parrot-perches".
 */

const PERCH = 0x2fb6;
const DEED = 0x14f0;
const WAFER = 0x2fd6;
const PARROT_BODY = 0x11a;
const KIND = 'perchedparrot';
const WEEK_MS = 7 * 86_400_000;

/** What a parrot is, kept with its perch's deed while it is off the perch. */
export interface KeptParrot {
  name?: string;
  hue: number;
  /** When it was born, in milliseconds since 1970. */
  birth: number;
}

/** What this system offers under the name "parrot-perches". */
export interface ParrotPerches {
  /** A pet parrot aimed at something: on a perch it sits, or why not. */
  perch(parrot: Thing, by: Being, target: Thing | undefined): void;
  /** A parrot's age, for its tooltip. */
  beingTooltip(who: Being): readonly TooltipLine[];
}

const weeksOf = (birth: number): number => Math.floor((Date.now() - birth) / WEEK_MS);
const ageLines = (birth: number): TooltipLine[] => {
  const weeks = weeksOf(birth);
  if (weeks === 1) return [{ cliloc: 1072626 }]; // 1 week old
  return weeks > 1 ? [{ cliloc: 1072627, args: String(weeks) }] : []; // ~1_AGE~ weeks old
};

interface Fit {
  fitProblem(
    by: Being,
    at: { map: number; x: number; y: number; z: number },
    wall?: { dx: number; dy: number },
    raised?: number,
    anyFloor?: boolean,
  ): { problem: number } | { house: number };
  adopt(
    pieces: readonly Thing[],
    deed: string,
    house: number,
    by: Being | number,
    options: { answers: string; deedData?: Record<string, unknown> },
  ): void;
  takeOff(piece: Thing): { deed: string; by: number; house: number } | undefined;
  placedBy(piece: Thing): number | undefined;
}

const perches = system(
  'parrot-perches',
  ({ engine, shard, use, provide, onGive }) => {
    const addons = (): Fit | undefined => use<Fit>('addons');
    const houses = () =>
      use<{ owns(by: Being, house: number): boolean; coOwns(by: Being, house: number): boolean }>(
        'houses',
      );
    const parrotOf = (perch: Thing): Creature | undefined => {
      const serial = perch.data['parrot'];
      const found = typeof serial === 'number' ? shard.creature(serial, KIND) : undefined;
      return found && !found.dead && !found.gone ? found : undefined;
    };

    /** A parrot set on its perch, twelve above the stand. */
    function seat(perch: Thing, kept: KeptParrot): Creature | undefined {
      const at = perch.spot;
      if (!at || perch.map === undefined) return undefined;
      const spot = { map: perch.map, x: at.x, y: at.y, z: (at.z ?? 0) + 12 };
      const parrot = shard.spawn('perched parrot', spot);
      if (!parrot) return undefined;
      engine.teleport(parrot, spot);
      if (kept.hue) parrot.setHue(kept.hue);
      if (kept.name) parrot.rename(kept.name);
      parrot.data['birth'] = kept.birth;
      perch.set('parrot', parrot.serial);
      return parrot;
    }

    /** Takes a perch's parrot off it, for its deed: what it was. */
    function unseat(perch: Thing): KeptParrot | undefined {
      const parrot = parrotOf(perch);
      perch.set('parrot', undefined);
      if (!parrot) return undefined;
      const kept: KeptParrot = {
        hue: parrot.hue,
        birth: Number(parrot.data['birth'] ?? Date.now()),
        ...(parrot.name !== 'a pet parrot' ? { name: parrot.name } : {}),
      };
      engine.remove(parrot);
      return kept;
    }

    function useDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.pickThen(
        (picked) => {
          const fit = addons();
          const spot = picked?.spot;
          if (!spot || !fit || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
          const at = {
            map: by.map,
            x: spot.x,
            y: spot.y,
            z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
          };
          const found = fit.fitProblem(by, at, undefined, 0, true);
          if ('problem' in found) return by.tellCliloc(found.problem);
          const piece = shard.create(PERCH, at);
          if (!piece) return by.tellCliloc(500269); // You cannot build that there.
          piece.place(at);
          piece.set('parrotPerch', true);
          fit.adopt([piece], 'parrot perch', found.house, by, { answers: 'parrot-perches' });
          const kept = deed.data['parrot'] as KeptParrot | undefined;
          if (kept) seat(piece, kept);
          deed.consume(1);
        },
        'Where would you place it?',
        { ground: true },
      );
    }

    function perch(parrot: Thing, by: Being, target: Thing | undefined): void {
      if (!target || target.data['parrotPerch'] !== true) return by.tellCliloc(1072614); // You must place the Parrot on a Parrot Perch.
      const at = target.spot;
      if (!at || target.map !== by.map || by.distanceTo({ map: by.map, ...at }) > 2)
        return by.tellCliloc(1072613); // You must be closer to the Parrot Perch to place the Parrot upon it.
      const house = engine.houseAt({ map: by.map, x: at.x, y: at.y, z: at.z ?? by.z });
      if (!house || !(houses()?.coOwns(by, house.serial) ?? false)) return by.tellCliloc(1072618); // Parrots can only be placed on Parrot Perches in houses where you are an owner or co-owner.
      if (parrotOf(target)) return by.tellCliloc(1072616); // That Parrot Perch already has a Parrot.
      if (!seat(target, { hue: parrot.hue, birth: Date.now() })) return;
      parrot.remove();
    }

    function chopped(by: Being, piece: Thing): void {
      const fit = addons();
      if (!fit) return;
      const house = piece.spot
        ? engine.houseAt({ map: piece.map ?? by.map, ...piece.spot })
        : undefined;
      const owner = house !== undefined && (houses()?.owns(by, house.serial) ?? false);
      if (!owner && fit.placedBy(piece) !== by.serial && !by.isStaff) return by.tellCliloc(1113134); // You can only redeed items in your own house!
      engine.soundAt({ map: by.map, ...(piece.spot ?? { x: by.x, y: by.y, z: by.z }) }, 0x3b3);
      const kept = unseat(piece);
      if (!fit.takeOff(piece)) return;
      by.tellCliloc(500461); // You destroy the item.
      const deed = by.give('parrot perch', 1);
      if (deed && kept) deed.set('parrot', kept);
    }

    /** The house comes down: the parrot goes into the deed left on its floor. */
    function falling(pieces: readonly Thing[]): Record<string, unknown> | void {
      const piece = pieces.find((one) => one.data['parrotPerch'] === true);
      const kept = piece ? unseat(piece) : undefined;
      if (kept) return { parrot: kept };
    }

    // A parrot wafer given to a perched parrot: it eats it and talks.
    onGive((giver, receiver, thing) => {
      if (receiver.kind !== KIND || thing.kind !== 'parrot wafer') return undefined;
      thing.consume(1);
      const line = 1072602 + Math.floor(Math.random() * 6);
      // I just flew in from ~1_CITYNAME~ and boy are my wings tired! / Wind in the sails! ... / I'm just a house pet!
      receiver.sayCliloc(
        line,
        line === 1072602 ? { args: `#${1012003 + Math.floor(Math.random() * 8)}` } : undefined,
      );
      receiver.sound(0xbf + Math.floor(Math.random() * 5));
      if (giver.x !== receiver.x || giver.y !== receiver.y)
        receiver.face(directionOf(giver.x - receiver.x, giver.y - receiver.y));
      return true;
    });

    provide('parrot-perches', {
      perch,
      useDeed,
      chopped,
      falling,
      beingTooltip: (who: Being): readonly TooltipLine[] =>
        who.kind === KIND ? ageLines(Number(who.data['birth'] ?? Date.now())) : [],
    } satisfies ParrotPerches & Record<string, unknown>);
  },
  {
    about:
      "Mondain's Legacy's parrot perch, a carpenter's add-on, and Lady Melisande's pet parrot that sits on it.",
    since: 'ml',
  },
);

const service = (thing: Thing) =>
  thing.engine.service<{ useDeed(deed: Thing, by: Being): void }>('parrot-perches');

export default [
  perches,
  item('parrot perch', {
    name: 'A deed for a Parrot Perch',
    graphic: DEED,
    since: 'ml',
    onCreate(deed) {
      deed.set('cliloc', 1072619); // A deed for a Parrot Perch
      deed.set('blessed', true);
    },
    onUse: (deed, by) => service(deed)?.useDeed(deed, by),
    tooltip(deed) {
      const kept = deed.data['parrot'] as KeptParrot | undefined;
      if (!kept) return [];
      return [
        kept.name
          ? { cliloc: 1072624, args: kept.name } // Includes a pet Parrot named ~1_NAME~
          : { cliloc: 1072620 }, // Includes a pet Parrot
        ...ageLines(kept.birth),
      ];
    },
  }),
  item('parrot wafer', {
    name: 'parrot wafers',
    graphic: WAFER,
    since: 'ml',
    onCreate: (wafer) => wafer.set('cliloc', 1032246), // parrot wafer
  }),
  creature('perched parrot', {
    name: 'a pet parrot',
    bodies: [PARROT_BODY],
    hits: [1, 5],
    damage: [0, 0],
    str: 3,
    dex: 27,
    int: 2,
    wrestling: 4,
    tactics: 4,
    skills: { 'Resisting Spells': 4 },
    resists: { physical: [2, 2], fire: [0, 0], cold: [0, 0], poison: [0, 0], energy: [0, 0] },
    aggroRange: 0,
    invulnerable: true,
    sound: 0xbf,
    since: 'ml',
    onSpawn(self) {
      self.data['cantWalk'] = true;
      self.setTitle('the parrot');
    },
    // Anyone who owns or co-owns the house it sits in may name it from its health bar.
    mayRename(self, by) {
      const house = self.engine.houseAt({ map: self.map, x: self.x, y: self.y, z: self.z });
      if (!house) return false;
      const houses = self.engine.service<{ coOwns(by: Being, house: number): boolean }>('houses');
      return houses?.coOwns(by, house.serial) ?? false;
    },
    // One time in twenty it says again what it hears.
    onSpeech(self, speaker, text) {
      if (speaker.is(self) || Math.random() >= 0.05) return;
      self.say(text);
      self.sound(0xc0);
    },
  }),
];
