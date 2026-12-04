import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../../_ui/index.ts';
import type { RaceEquipment } from '../../people/race-equipment.ts';

/**
 * Mannequins, from High Seas: a figure that stands in a house wearing what its
 * owner puts on it, "to store or showcase armor and weapons" (Publish 91, which
 * made its deed one of 2015's holiday gifts; Publish 72 is the first note of
 * it). The mannequin is game/features/mannequins/people.ts, its deed items.ts.
 *
 * - The deed, used from the pack (1042001) by the owner or a co-owner of the
 *   house they stand in (502092, 502096), asks where (1151657): on any floor
 *   of that house, not by a door, where it fits (1151655: "The mannequin
 *   cannot fit there."; Publish 72: never outside a home). It takes no
 *   storage and no vendor's place. It stands facing south, and is its
 *   placer's: they, another character of their account, and staff are its
 *   owner (Publish 74: the house's owner cannot turn out a co-owner's).
 * - Its owner dresses it on its paperdoll, which anyone may open by
 *   double-clicking it, and takes things off it there, from within two tiles
 *   (Publish 75): what it wears is what its people may (a man's, a woman's,
 *   a human's, an elf's or a gargoyle's, as a player's is held to), a
 *   weapon as anyone wields it. Before Endless Journey it takes no talisman;
 *   from it a talisman (Publish 100: "Mannequins and stewards can now equip
 *   talisman"), but nothing "Owned by" anyone (also Publish 100). Nothing
 *   binds to it (Publish 89): only a player binds a talisman.
 * - Its owner's menu: Customize Body from four tiles (1151585: the game's
 *   own window, human, elf or gargoyle, male or female; what it may no
 *   longer wear goes to its owner's pack, 1151641), and from two Switch
 *   Clothes (1151606: with a mannequin of their own people, a human's and an
 *   elf's being one, all either wears that the other may, the rest to the
 *   pack, 1151641; 1151607), Rotate (1151586, an eighth of a turn, 1151587)
 *   and Redeed (1151601: what it wears to the pack, and its deed).
 * - From Endless Journey (Publish 107): Add Description (1159411, from two
 *   tiles), the game's own window (1159409, 1159408), forty-four letters at
 *   most, said in its tooltip ("Description: ~1_MESSAGE~", 1159410); a blank
 *   one takes it away (1159412). The suit's stats (View Suit Stats and the
 *   two comparisons, 1159295 to 1159297) are left out for now: their windows
 *   need pictures cut from the client's art and tooltips on words, which the
 *   canvas has not yet; a system providing `mannequin-suit-stats` (its
 *   `menu(viewer, mannequin)`) puts them on the menu.
 * - Its house pulled down, it is left as its deed where it stood, with what
 *   it wore at its feet, as a house's add-ons are; its house's design begun,
 *   it goes into the moving crate as its deed, with what it wore.
 *
 * Told: `mannequins.placed`, `mannequins.redeeded`, `mannequins.described`.
 * Its own API: the read `mannequins` (all of them, or a house's) and the
 * action `redeed` (by serial: a deed again, into its house's moving crate with
 * what it wore).
 *
 * Left out: a statue's pose sent with its status bar as one asks for it (no
 * note says what the game does).
 */

/** What this system offers under the name "mannequins". */
export interface Mannequins {
  /** A mannequin deed used. */
  useDeed(deed: Thing, by: Being): void;
  /** Whether someone may dress a creature, and (`thing`) put a thing on it: asked by the server for a paperdoll. */
  mayDress(wearer: Being, who: Being, thing?: Thing): boolean;
  /** Whether a being is a mannequin, and whose. */
  isMannequin(who: Being): boolean;
  ownerOf(mannequin: Being): number | undefined;
  /** Whether someone is a mannequin's owner: its placer, another character of their account, or staff. */
  isOwner(mannequin: Being, who: Being): boolean;
  /** The mannequins standing in a house. */
  inHouse(house: number): Creature[];
  /** A house pulled down: its mannequins left as deeds with what they wore. */
  houseFalling(house: number): void;
  /** A house's design begun: its mannequins into the moving crate as deeds. */
  houseRedesigned(house: number): void;
  /** Its description (from Endless Journey): '' for none. */
  descriptionOf(mannequin: Being): string;
  setDescription(mannequin: Being, text: string): void;
  /** What it wears that is its owner's to change: everything but hair, a beard, a pack and a mount. */
  wornBy(who: Being): { thing: Thing; layer: number }[];
  status(): Record<string, unknown>;
}

const MANNEQUIN = 'mannequin';
const DEED = 'mannequin deed';
const BODY_WINDOW = windowKind(0x6e50, import.meta.url, "a mannequin's body");
const DESCRIPTION_WINDOW = windowKind(0x6e51, import.meta.url, "a mannequin's description");
/** The data it keeps: whose it is (serial and account), and the house it stands in. */
const OWNER = 'mannequinOwner',
  ACCOUNT = 'mannequinAccount',
  HOUSE = 'mannequinHouse',
  DESCRIPTION = 'mannequinDescription';
const MOST_DESCRIPTION = 44;
const TALISMAN_LAYER = 9;
/** Layers that are not clothes: hair, a beard, a pack, a mount and the bank. */
const NOT_CLOTHES = new Set([11, 16, 21, 25, 29]);
/** A mannequin's bodies, by its people and sex. */
const BODIES = {
  human: { male: 400, female: 401 },
  elf: { male: 605, female: 606 },
  gargoyle: { male: 666, female: 667 },
} as const;
type People = keyof typeof BODIES;
const peopleOf = (body: number): { people: People; female: boolean } => {
  for (const [people, bodies] of Object.entries(BODIES) as [People, (typeof BODIES)[People]][])
    if (body === bodies.male || body === bodies.female)
      return { people, female: body === bodies.female };
  return { people: 'human', female: false };
};

// ---- the windows ----------------------------------------------------------------------------------

type BodyChoice = People | 'male' | 'female';
const LIT = 0x1cff,
  PLAIN = 0x7fff;

/**
 * Customize Body, as the game draws it: 300 by 130 on 0x13BE, two dark
 * patches seen through, "CUSTOMIZE BODY" (1151582) above, the three peoples
 * on the left and male and female on the right, each with its button before
 * it, what the mannequin is now lit.
 */
function bodySheet(body: number): Sheet<BodyChoice> {
  const { people, female } = peopleOf(body);
  return new Sheet<BodyChoice>({
    kind: BODY_WINDOW,
    width: 300,
    height: 130,
    frame: 0,
    at: [50, 50],
  })
    .panel(0, 0, 300, 130, 0x13be)
    .tiled(10, 10, 280, 20, 0xa40)
    .tiled(10, 40, 280, 80, 0xa40)
    .alpha(10, 10, 280, 110)
    .cliloc(10, 12, 280, 18, 1151582, PLAIN) // <center>CUSTOMIZE BODY</center>
    .cliloc(45, 52, 180, 18, 1072255, people === 'human' ? LIT : PLAIN) // Human
    .button(10, 50, 'human', [0xfa5, 0xfa7], { id: 1 })
    .cliloc(45, 72, 180, 18, 1072256, people === 'elf' ? LIT : PLAIN) // Elf
    .button(10, 70, 'elf', [0xfa5, 0xfa7], { id: 2 })
    .cliloc(45, 92, 180, 18, 1029613, people === 'gargoyle' ? LIT : PLAIN) // Gargoyle
    .button(10, 90, 'gargoyle', [0xfa5, 0xfa7], { id: 3 })
    .cliloc(205, 52, 180, 18, 1015327, female ? PLAIN : LIT) // Male
    .button(170, 50, 'male', [0xfa6, 0xfa6], { id: 4 })
    .cliloc(205, 72, 180, 18, 1015328, female ? LIT : PLAIN) // Female
    .button(170, 70, 'female', [0xfa5, 0xfa7], { id: 5 });
}

/**
 * Add Description, as the game draws it: 400 by 300 on 0xA28, "Mannequin"
 * (1159409) above what to do (1159408, in a scrolling box), a box to type in
 * framed below it, OKAY and CANCEL.
 */
function descriptionSheet(): Sheet<'ok' | 'cancel'> {
  return new Sheet<'ok' | 'cancel'>({
    kind: DESCRIPTION_WINDOW,
    width: 450,
    height: 350,
    frame: 0,
    at: [0, 0],
  })
    .panel(50, 50, 400, 300, 0xa28)
    .cliloc(50, 70, 400, 20, 1159409, 0) // <CENTER>Mannequin</CENTER>
    .cliloc(75, 95, 350, 145, 1159408, { color: 0, back: true, scroll: true }) // Enter the description to add to the mannequin...
    .button(125, 300, 'ok', [0x81a, 0x81b], { id: 1 })
    .button(320, 300, 'cancel', [0x819, 0x818], { id: 0 })
    .tiled(75, 245, 350, 40, 0xdb0)
    .tiled(76, 245, 350, 2, 0x23c5)
    .tiled(75, 245, 2, 40, 0x23c3)
    .tiled(75, 285, 350, 2, 0x23c5)
    .tiled(425, 245, 2, 42, 0x23c3)
    .entry(78, 246, 343, 'description', '', { hue: 0x4ff, limit: MOST_DESCRIPTION, height: 37 });
}

previews(
  'mannequins',
  {
    'customize body, a human man': () => bodySheet(400),
    'customize body, an elven woman': () => bodySheet(606),
    'add description': () => descriptionSheet(),
  },
  {
    description: "A mannequin's owner's windows: Customize Body, and Add Description.",
    file: import.meta.url,
  },
);

type Menu = { cliloc: number; range: number; run: () => void }[];

export default system(
  'mannequins',
  ({ engine, shard, provide, use, api, onCreatureRestored }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    interface Houses {
      coOwns(by: Being, house: number): boolean;
      dropInCrate(house: number, thing: Thing | { gold: number }): void;
    }
    const houses = (): Houses | undefined => use<Houses>('houses');

    const isMannequin = (who: Being): boolean =>
      !who.isPlayer && who.kind === MANNEQUIN && typeof who.data[OWNER] === 'number';
    const ownerOf = (who: Being): number | undefined =>
      isMannequin(who) ? (who.data[OWNER] as number) : undefined;
    function isOwner(mannequin: Being, who: Being): boolean {
      if (!isMannequin(mannequin) || !who.isPlayer) return false;
      if (who.isStaff || who.serial === ownerOf(mannequin)) return true;
      const account = mannequin.data[ACCOUNT];
      return typeof account === 'string' && account !== '' && who.account === account;
    }
    const all = (): Creature[] => engine.creatures().filter((one) => isMannequin(one));
    const inHouse = (house: number): Creature[] => all().filter((one) => one.data[HOUSE] === house);
    const descriptionOf = (who: Being): string =>
      typeof who.data[DESCRIPTION] === 'string' ? (who.data[DESCRIPTION] as string) : '';

    /** What one wears that may be put on, taken off or swapped. */
    const wornBy = (who: Being): { thing: Thing; layer: number }[] =>
      who.worn().filter(({ layer }) => !NOT_CLOTHES.has(layer));

    /** Whether a thing is "Owned by" someone: its tooltip says so, by name. */
    function ownedBy(thing: Thing): boolean {
      const lines =
        engine
          .service<{ item(thing: Thing): readonly { cliloc: number; args?: string }[] }>('tooltips')
          ?.item(thing) ?? [];
      return lines.some((line) => line.cliloc === 1072304 && line.args !== 'Nobody'); // Owned by ~1_name~
    }

    /** Why a mannequin of a body may not wear a thing, or nothing if it may. */
    function whyNot(mannequin: Being, thing: Thing, layer?: number): string | undefined {
      const { people, female } = peopleOf(mannequin.body);
      const fit = use<RaceEquipment>('race-equipment')?.fits(people, female, thing);
      if (fit !== undefined) return fit;
      const at = layer ?? thing.wornOn;
      if (at === TALISMAN_LAYER && !ej()) return 'The mannequin cannot wear that.';
      if (ej() && ownedBy(thing)) return 'The mannequin cannot wear that.';
      return undefined;
    }

    function mayDress(wearer: Being, who: Being, thing?: Thing): boolean {
      if (!isMannequin(wearer) || who.dead || !isOwner(wearer, who)) return false;
      if (who.distanceTo(wearer) > 2) return false;
      if (!thing) return true;
      const why = whyNot(wearer, thing);
      if (why !== undefined) who.tell(why);
      return why === undefined;
    }

    function standStill(made: Creature): void {
      made.setFrozen(true);
      made.setHome({ map: made.map, x: made.x, y: made.y, z: made.z }, 0);
    }
    onCreatureRestored((made) => {
      if (isMannequin(made)) standStill(made);
    });

    // ---- placing ----------------------------------------------------------------------------

    function useDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const house = engine.houseAt(by);
      if (!house) return by.tellCliloc(502092); // You must be in your house to do this.
      if (!(houses()?.coOwns(by, house.serial) ?? by.serial === house.owner))
        return by.tellCliloc(502096); // You must own the house to do this.
      by.tellCliloc(1151657); // Where do you wish to place this?
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!spot || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
        const at = {
          map: by.map,
          x: spot.x,
          y: spot.y,
          z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
        };
        // On any floor of the house, not by a door: as a steward is placed.
        const fit = use<{
          fitProblem(
            by: Being,
            at: Required<Spot>,
            wall?: { dx: number; dy: number },
            raised?: number,
            anyFloor?: boolean,
          ): { problem: number } | { house: number };
        }>('addons')?.fitProblem(by, at, undefined, 0, true);
        if (!fit || 'problem' in fit || fit.house !== house.serial) return by.tellCliloc(1151655); // The mannequin cannot fit there.
        const made = engine.makeCreature(MANNEQUIN, at, 0);
        if (!made) return by.tellCliloc(1151655);
        made.data[OWNER] = by.serial;
        made.data[ACCOUNT] = by.account ?? '';
        made.data[HOUSE] = house.serial;
        made.face(4);
        standStill(made);
        deed.remove();
        engine.announce('mannequins.placed', {
          ...engine.describe(by),
          mannequin: made.serial,
          house: house.serial,
          ...at,
        });
      }, 'Where do you wish to place this?');
    }

    // ---- the owner's menu -----------------------------------------------------------------------

    /** What it wears that it may wear no longer (its body changed) goes into its owner's pack. */
    function shedWhatDoesNotFit(mannequin: Creature, by: Being): void {
      let off = 0;
      for (const { thing, layer } of wornBy(mannequin)) {
        if (whyNot(mannequin, thing, layer) === undefined) continue;
        if (by.pack) thing.putIn(by.pack);
        off++;
      }
      // ~1_COUNT~ items could not be swapped between you and the mannequin...
      if (off > 0) by.tellCliloc(1151641, undefined, { args: String(off), hue: 0x22 });
    }

    function customize(mannequin: Creature, by: Being, chosen: BodyChoice): void {
      const now = peopleOf(mannequin.body);
      const people = chosen === 'male' || chosen === 'female' ? now.people : chosen;
      const female = chosen === 'male' ? false : chosen === 'female' ? true : now.female;
      mannequin.setBody(female ? BODIES[people].female : BODIES[people].male);
      shedWhatDoesNotFit(mannequin, by);
    }

    /** Clothes are switched with a mannequin of one's own people, a human's and an elf's being one. */
    const switchable = (by: Being, mannequin: Being): boolean =>
      (by.race === 'gargoyle') === (peopleOf(mannequin.body).people === 'gargoyle');

    function switchClothes(by: Being, mannequin: Creature): void {
      const theirs = wornBy(mannequin);
      const mine = wornBy(by);
      const pack = by.pack;
      if (!pack) return;
      for (const { thing } of [...theirs, ...mine]) thing.putIn(pack);
      let failed = 0;
      const raceRule = use<RaceEquipment>('race-equipment');
      for (const { thing, layer } of theirs)
        if (raceRule?.mayWear(by, thing) !== undefined || !by.putOn(thing, layer)) failed++;
      for (const { thing, layer } of mine)
        if (whyNot(mannequin, thing, layer) !== undefined || !mannequin.putOn(thing, layer))
          failed++;
      // ~1_COUNT~ items could not be swapped between you and the mannequin...
      if (failed > 0) by.tellCliloc(1151641, undefined, { args: String(failed), hue: 0x22 });
      by.tellCliloc(1151607); // You quickly swap clothes with the mannequin.
    }

    /** It goes, a deed again, and what it wore: into someone's pack, or a house's moving crate. */
    function redeed(mannequin: Creature, into: { pack: Thing } | { crate: number }): void {
      const serial = mannequin.serial;
      const house = mannequin.data[HOUSE];
      const things = wornBy(mannequin).map(({ thing }) => thing);
      for (const thing of things) {
        if ('pack' in into) thing.putIn(into.pack);
        else houses()?.dropInCrate(into.crate, thing);
      }
      engine.remove(mannequin);
      if ('pack' in into) into.pack.add(DEED, 1);
      else {
        const deed = shard.create(DEED, { map: mannequin.map, x: mannequin.x, y: mannequin.y });
        if (deed) houses()?.dropInCrate(into.crate, deed);
      }
      engine.announce('mannequins.redeeded', { mannequin: serial, house, things: things.length });
    }

    function describe(by: Being, mannequin: Creature): void {
      descriptionSheet().showThen(by, (answer) => {
        if (answer?.pressed !== 'ok' || mannequin.gone) return;
        setDescription(mannequin, answer.typed('description'));
        by.tellCliloc(1159412); // Updated
      });
    }
    function setDescription(mannequin: Being, text: string): void {
      const said = text.trim().slice(0, MOST_DESCRIPTION);
      if (said === '') delete mannequin.data[DESCRIPTION];
      else mannequin.data[DESCRIPTION] = said;
      engine.announce('mannequins.described', { mannequin: mannequin.serial, description: said });
    }

    function menu(viewer: Being, target: Being): Menu {
      if (!isMannequin(target) || !isOwner(target, viewer)) return [];
      const mannequin = target as Creature;
      const stats =
        use<{ menu(viewer: Being, mannequin: Creature): Menu }>('mannequin-suit-stats')?.menu(
          viewer,
          mannequin,
        ) ?? [];
      return [
        ...(ej() && !viewer.dead
          ? [
              ...stats,
              { cliloc: 1159411, range: 2, run: () => describe(viewer, mannequin) }, // Add Description
            ]
          : []),
        {
          cliloc: 1151585, // Customize Body
          range: 4,
          run: () =>
            void bodySheet(mannequin.body).showThen(viewer, (answer) => {
              if (!answer || mannequin.gone) return;
              customize(mannequin, viewer, answer.pressed);
            }),
        },
        ...(viewer.dead
          ? []
          : [
              ...(switchable(viewer, mannequin)
                ? [{ cliloc: 1151606, range: 2, run: () => switchClothes(viewer, mannequin) }] // Switch Clothes
                : []),
              {
                cliloc: 1151586, // Rotate
                range: 2,
                run: () => {
                  mannequin.face((mannequin.facing + 1) & 7);
                  viewer.tellCliloc(1151587); // You rotate the mannequin a little bit.
                },
              },
              {
                cliloc: 1151601, // Redeed
                range: 2,
                run: () => viewer.pack && redeed(mannequin, { pack: viewer.pack }),
              },
            ]),
      ];
    }

    const beingTooltip = (who: Being): { cliloc: number; args?: string }[] =>
      isMannequin(who) && ej() && descriptionOf(who) !== ''
        ? [{ cliloc: 1159410, args: descriptionOf(who) }] // Description: ~1_MESSAGE~
        : [];

    // ---- the house --------------------------------------------------------------------------------

    function houseFalling(house: number): void {
      for (const mannequin of inHouse(house)) {
        const at = { map: mannequin.map, x: mannequin.x, y: mannequin.y, z: mannequin.z };
        for (const { thing } of wornBy(mannequin)) thing.place(at);
        const serial = mannequin.serial;
        engine.remove(mannequin);
        shard.create(DEED, at);
        engine.announce('mannequins.redeeded', { mannequin: serial, house, fallen: true });
      }
    }
    function houseRedesigned(house: number): void {
      for (const mannequin of inHouse(house)) redeed(mannequin, { crate: house });
    }

    function status(): Record<string, unknown> {
      return {
        mannequins: all().map((one) => ({
          serial: one.serial,
          owner: ownerOf(one),
          ownerName: shard.nameOf(ownerOf(one) ?? 0) ?? null,
          house: one.data[HOUSE] ?? null,
          body: one.body,
          description: descriptionOf(one),
          wears: wornBy(one).map(({ thing, layer }) => ({
            serial: thing.serial,
            layer,
            name: thing.name,
          })),
          map: one.map,
          x: one.x,
          y: one.y,
          z: one.z,
        })),
      };
    }

    api({
      reads: {
        mannequins: {
          summary:
            "The mannequins standing in houses: whose each is, its house, body, description and what it wears; a house's alone if `house` is said.",
          params: {
            house: { label: 'House serial', type: 'serial', optional: true },
          },
          read: ({ house }) => {
            const listed = status()['mannequins'] as { house: unknown }[];
            return typeof house === 'number' ? listed.filter((one) => one.house === house) : listed;
          },
        },
      },
      actions: {
        redeed: {
          summary:
            "Makes a mannequin a deed again, into its house's moving crate with what it wore.",
          params: { serial: { label: 'Mannequin serial', type: 'serial' } },
          run: ({ serial }) => {
            const found = all().find((one) => one.serial === serial);
            if (!found) return { error: 'There is no such mannequin.', status: 404 };
            const house = found.data[HOUSE];
            if (typeof house !== 'number')
              return { error: 'That mannequin stands in no house.', status: 409 };
            redeed(found, { crate: house });
            return "The mannequin is a deed again, in its house's moving crate.";
          },
        },
      },
      events: {
        placed: 'A mannequin was placed: who placed it, `mannequin` (serial), `house` and where.',
        redeeded:
          'A mannequin was made a deed again: `mannequin`, `house`, and `fallen` when its house was pulled down.',
        described: "A mannequin's description was set: `mannequin` and `description`.",
      },
    });

    provide('mannequins', {
      useDeed,
      mayDress,
      isMannequin,
      ownerOf,
      isOwner,
      inHouse,
      houseFalling,
      houseRedesigned,
      descriptionOf,
      setDescription,
      wornBy,
      status,
      menu,
      beingTooltip,
    } satisfies Mannequins & Record<string, unknown>);
  },
  {
    since: 'hs',
    about:
      "Mannequins, from High Seas: placed from their deed in one's house, dressed by their owner on the paperdoll, their bodies chosen, clothes swapped, turned and made deeds again; from Endless Journey a description (Publish 107).",
  },
);
