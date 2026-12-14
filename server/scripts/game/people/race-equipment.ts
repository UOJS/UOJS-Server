import { system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Who may wear what, by the peoples, and by whether they are women.
 *
 * - In every era, the women's armour is put on by a woman only ("Only
 *   females can wear this."): the female plate, leather and studded chests,
 *   the leather and studded bustiers, the leather skirt and shorts, and the
 *   elves' female leaf, hide and elven plate chests; and from Time of
 *   Legends the tiger pelt bustier ("The tiger pelt bustier cannot be
 *   quipped by males", Publish 90) and the dragon turtle hide bustier, and
 *   so Aloron's and Darden's bustiers made on them.
 * - From Mondain's Legacy on, what is the elves' own (the leaf, hide and
 *   woodland armour, the circlets and the elven robes and boots, by the
 *   catalogue's `race`, and an artifact marked `elfOnly`) is put on by an
 *   elf only ("Only Elves may use this.").
 * - From Stygian Abyss on, what is the gargoyles' own (the gargish arms,
 *   armour, cloth and jewels) is put on by a gargoyle only ("Only gargoyles
 *   can wear this."); and a gargoyle puts on no weapon, armour or clothing
 *   made for the other peoples ("Gargoyles can't wear this."), but those
 *   that say otherwise (the catalogue's `gargoyles`: robes, the pickaxe and
 *   the shepherd's crook, the fukiya) and jewels, which every people wears.
 *   So no gargoyle holds a bow: they cannot use weapons that take Archery.
 *
 * What a kind of item says of itself is laid over what its graphic says
 * (an artifact made on a robe may say gargoyles wear it). Staff wear what
 * they will, and creatures what they are dressed in. A player found coming
 * into the game wearing what they may not (their race changed, or the era
 * moved on) has it put in their pack, and is told so.
 *
 * - From High Seas, one wearing the morph earrings (a Vice vs Virtue
 *   reward) wears what any people's is; taking them off puts in the pack
 *   what they may not wear without them (features/vice-vs-virtue/items.ts).
 *
 * Offered as "race-equipment": `mayWear(who, thing)`, why not in words, or
 * nothing if they may; `putAway(who)`, which puts in the pack what they may
 * not (asked by the server as a player is made a woman or a man); and `fits(race, female, thing)`, the same asked of one
 * of a people (a mannequin dressed as one, game/features/mannequins/index.ts).
 */

/** The client's words. */
const Says = {
  women: 'Only females can wear this.', // 1010388
  elves: 'Only Elves may use this.', // 1072203
  gargoyles: 'Only gargoyles can wear this.', // 1111707
  notGargoyles: "Gargoyles can't wear this.", // 1111708
} as const;

/** The client's numbers for where things are worn: only what is on these is a thing put on (not hair, a pack or a mount). */
const WORN = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 17, 18, 19, 20, 22, 23, 24]);

/** The women's armour, by its looks (each turned either way): what only a woman puts on. */
const WOMENS = new Set([
  // The leather shorts, the studded, plate and leather chests, the leather skirt, and the leather and studded bustiers.
  0x1c00,
  0x1c01, 0x1c02, 0x1c03, 0x1c04, 0x1c05, 0x1c06, 0x1c07, 0x1c08, 0x1c09, 0x1c0a, 0x1c0b, 0x1c0c,
  0x1c0d,
  // The elves' female elven plate, hide and leaf chests (Mondain's Legacy's).
  0x2b6d, 0x3164, 0x2b79, 0x3170, 0x2fcb, 0x3181,
]);
/** Time of Legends' bustiers: the tiger pelt's and the dragon turtle hide's. */
const TOL_WOMENS = new Set([0x7823, 0x782b]);

export interface RaceEquipment {
  mayWear(who: Being, thing: Thing): string | undefined;
  putAway(who: Being): void;
  fits(race: 'human' | 'elf' | 'gargoyle', female: boolean, thing: Thing): string | undefined;
}

export default system(
  'race-equipment',
  ({ engine, provide, forbid, onLogin }) => {
    const ml = (): boolean => engine.era.atLeast('ml');
    const sa = (): boolean => engine.era.atLeast('sa');
    const tol = (): boolean => engine.era.atLeast('tol');

    function mayWear(who: Being, thing: Thing): string | undefined {
      if (!who.isPlayer || who.isStaff) return undefined;
      if (!who.female && (WOMENS.has(thing.graphic) || (tol() && TOL_WOMENS.has(thing.graphic))))
        return Says.women;
      if (
        thing.kind !== 'morph earrings' &&
        who.worn().some(({ thing: one }) => one.kind === 'morph earrings')
      )
        return undefined;
      return peopleFit(who.race, thing);
    }
    /** Whether one of a people may wear a thing, as far as the peoples go. */
    function peopleFit(people: string, thing: Thing): string | undefined {
      const { race, gargoyles } = thing.wearers;
      const only = thing.data['elfOnly'] === true ? 'elf' : race;
      if (only === 'elf' && ml() && people !== 'elf') return Says.elves;
      if (only === 'gargoyle' && sa() && people !== 'gargoyle') return Says.gargoyles;
      if (people === 'gargoyle' && sa() && only !== 'gargoyle' && !gargoyles)
        return Says.notGargoyles;
      return undefined;
    }
    function fits(
      people: 'human' | 'elf' | 'gargoyle',
      female: boolean,
      thing: Thing,
    ): string | undefined {
      if (!female && (WOMENS.has(thing.graphic) || (tol() && TOL_WOMENS.has(thing.graphic))))
        return Says.women;
      return peopleFit(people, thing);
    }

    forbid('equip', (by, thing) => mayWear(by, thing));

    /** What they may not wear goes into the pack, and they are told why. */
    function putAway(who: Being): void {
      for (const { layer, thing } of who.worn()) {
        if (!WORN.has(layer)) continue;
        const why = mayWear(who, thing);
        if (why === undefined) continue;
        who.stow(thing);
        who.tell(why);
      }
    }
    onLogin(putAway);

    provide('race-equipment', { mayWear, putAway, fits } satisfies RaceEquipment);
  },
  {
    about:
      "Who may wear what: the women's armour in every era, the elves' own from Mondain's Legacy, the gargoyles' own and what gargoyles may not put on from Stygian Abyss.",
  },
);
