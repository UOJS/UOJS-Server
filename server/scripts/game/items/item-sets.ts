import {
  system,
  type Being,
  type ResistKind,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { materialNamed } from '../crafting/_materials.ts';
import { gearOf, propertiesOf } from './_properties.ts';
import {
  ITEM_SET,
  ITEM_SETS,
  SET_LINES,
  SET_OF_PIECE,
  SET_RESIST_LINES,
  type ItemSet,
  type SetPiece,
} from './_item-sets.ts';

/**
 * Mondain's Legacy's item sets, from that expansion on (_item-sets.ts lists
 * the twelve and their pieces; game/items/set-pieces.ts makes the pieces).
 *
 * Every piece has its own properties, worn alone. Once every piece of a set
 * is worn at once (or, for one with more pieces than are worn at once, as
 * Clean Up Britannia's sets of High Seas have, as many as it needs: six of
 * the Knight's ten), the set is whole: "The magic of your armor combines to
 * assist you!", with a sound and a sparkle, and while it stays whole its
 * wearer has the set's own bonus too, given once (its properties, a skill
 * and more of each resistance; the Virtue Armor Set's resistances for every
 * piece), and each piece mends itself by the set's self repair besides any
 * of its own. The pieces turn the set's colour while it is whole (the virtue
 * pieces keep theirs). A piece taken off, or gone, breaks the set: the bonus
 * is gone and every piece has its own colour again.
 *
 * From Time of Legends, Aloron's and Darden's armour of the Valley of Eodon:
 * whole, each piece resists more (as the Virtue Armor Set's do), and the set
 * is a slayer its wearer's blows have, doubling them on its creatures (the
 * Dinosaur slayer's and the Myrmidex slayer's, `slayersOf`, asked by
 * game/combat/combat-rules-aos.ts); every piece says "Dinosaur Slayer" or "Myrmidex
 * Slayer".
 *
 * A piece's tooltip says "Part of an Armor Set (5 pieces)" ("Part of a
 * Weapon/Armor Set" where a weapon is one of them); worn whole, "Full Armor
 * Set Present" and the set's totals (its bonus and what the pieces worn give
 * of each); otherwise, after the rest, "Only when full set is present:" and
 * what the set would add.
 *
 * The bonus is laid on the wearer as spells lay properties (`laid set
 * <key>`, _properties.ts), with the skill and resistances as their own mods,
 * and worked out again whenever what they wear changes and as they enter the
 * game. Told: `item-sets.completed` and `item-sets.broken`.
 *
 * Where we part from the game's own reckoning: a whole set's resistances are
 * what each piece worn resists plus the set's bonus (not one piece's times
 * the pieces, which is the same only where every piece resists alike: the
 * Plate of Honor's helm does not); the totals a tooltip shows are worked out
 * the same way.
 *
 * A carpenter's Darkwood piece of a coloured wood is of its colour, and has
 * of the wood only what the set's pieces have of it (`madeOf`, asked by
 * game/crafting/crafting.ts).
 *
 * Offered as "item-sets": `setOf(thing)`, `worn(things)`, `wornBy(who)`,
 * `selfRepair(thing)`, `madeOf(thing, material)`, `headLines(thing)`, `tailLines(thing)`, `give(to,
 * set, piece?)`, `refresh(who)`, `slayersOf(who)`, `status()`.
 */

export interface WornSet {
  key: string;
  name: string;
  pieces: number;
  worn: { serial: number; kind: string }[];
  whole: boolean;
}

export interface ItemSets {
  /** The set a thing is a piece of, and which piece. */
  setOf(thing: Thing): { set: ItemSet; piece: SetPiece } | undefined;
  /** The sets among these things (what someone wears), each with its pieces among them and whether it is whole. */
  worn(things: readonly Thing[]): WornSet[];
  wornBy(who: Being): WornSet[];
  /** What a piece mends itself by for its set, while its set is whole. */
  selfRepair(thing: Thing): number;
  /** A piece made of a material by a craftsman, where it takes it its own way: a Darkwood piece its wood. Whether it did. */
  madeOf(thing: Thing, material: string): boolean;
  /** A piece's tooltip lines after its name, and at its end. */
  headLines(thing: Thing): TooltipLine[];
  tailLines(thing: Thing): TooltipLine[];
  /** Makes pieces of a set in someone's pack (or at their feet): one by its kind, or all of them. */
  give(to: Being, set: string, piece?: string): Thing[];
  /** Works out again what someone's sets give them. */
  refresh(who: Being): void;
  /** The slayers of the sets someone wears whole (Time of Legends' Aloron's and Darden's), by name (_slayers.ts). */
  slayersOf(who: Being): readonly string[];
  status(): Record<string, unknown>;
}

/** What a Darkwood piece has of the woods that give it anything. */
const DARKWOOD_WOODS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  bloodwood: { regenHits: 2 },
  heartwood: { luck: 40 },
  yew: { regenHits: 1 },
};
const RESISTS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];
const WHOLE = 'setWhole';
const OWN_HUE = 'hueOutOfSet';

export default system(
  'item-sets',
  ({ engine, shard, onLogin, onGearChange, use, provide }) => {
    const setOf = (thing: Thing): { set: ItemSet; piece: SetPiece } | undefined =>
      thing.kind ? SET_OF_PIECE.get(thing.kind) : undefined;
    /** How many pieces make a set whole: all, or as many as it says where it has more than are worn at once. */
    const piecesOf = (set: ItemSet): number => set.needed ?? set.pieces.length;
    const whole = (thing: Thing): boolean => thing.data[WHOLE] === true;

    function worn(things: readonly Thing[]): WornSet[] {
      const found = new Map<string, Thing[]>();
      for (const thing of things) {
        const of = setOf(thing);
        if (!of) continue;
        // Two of one piece make it no more whole.
        const list = found.get(of.set.key) ?? [];
        if (!list.some((one) => one.kind === thing.kind)) list.push(thing);
        found.set(of.set.key, list);
      }
      return [...found].map(([key, pieces]) => {
        const set = ITEM_SET.get(key)!;
        const needed = piecesOf(set);
        return {
          key,
          name: set.name,
          pieces: needed,
          worn: pieces.map((one) => ({ serial: one.serial, kind: one.kind ?? '' })),
          whole: pieces.length >= needed && engine.era.atLeast(set.since ?? 'ml'),
        };
      });
    }
    const wornBy = (who: Being): WornSet[] => worn(gearOf(who));

    /** A piece of a whole set: its colour the set's, and marked so. */
    function mark(thing: Thing, set: ItemSet): void {
      if (whole(thing)) return;
      thing.set(WHOLE, true);
      if (set.hue === undefined) return;
      thing.set(OWN_HUE, thing.hue);
      thing.setHue(set.hue);
    }
    /** A piece no longer of a whole set: its own colour again. */
    function unmark(thing: Thing): void {
      if (!whole(thing)) return;
      const own = thing.data[OWN_HUE];
      thing.set(WHOLE, undefined);
      if (typeof own === 'number') {
        thing.set(OWN_HUE, undefined);
        thing.setHue(own);
      }
    }

    /** The sets someone's gear made whole last, by key, with the pieces. */
    const wasWhole = (who: Being): Record<string, number[]> =>
      (who.data['item sets'] as Record<string, number[]> | undefined) ?? {};

    function apply(who: Being, quiet = false): void {
      if (who.gone || !engine.era.atLeast('ml')) return;
      const gear = gearOf(who);
      const now = new Map(wornBy(who).map((one) => [one.key, one]));
      const before = wasWhole(who);
      const after: Record<string, number[]> = {};
      let changed = false;
      for (const set of ITEM_SETS) {
        const wearing = now.get(set.key);
        const pieces = wearing?.whole
          ? wearing.worn.map((one) => gear.find((thing) => thing.serial === one.serial)!)
          : [];
        const was = before[set.key] ?? [];
        // Pieces of it marked whole that are no longer part of it whole, worn or not.
        for (const serial of was)
          if (!pieces.some((one) => one.serial === serial)) {
            const thing = shard.thing(serial);
            if (thing) unmark(thing);
          }
        for (const thing of gear)
          if (setOf(thing)?.set === set && whole(thing) && !pieces.includes(thing)) unmark(thing);
        if (pieces.length > 0) {
          for (const piece of pieces) mark(piece, set);
          after[set.key] = pieces.map((one) => one.serial);
          lay(who, set, pieces.length);
          if (was.length === 0) {
            changed = true;
            if (!quiet) {
              who.sound(0x1f7);
              who.effect(0x376a, { speed: 9, duration: 32 });
              who.tellCliloc(1072391); // The magic of your armor combines to assist you!
              engine.announce('item-sets.completed', { ...engine.describe(who), set: set.key });
            }
          }
        } else if (was.length > 0 || who.data[`laid set ${set.key}`] !== undefined) {
          lift(who, set);
          changed = true;
          if (was.length > 0 && !quiet)
            engine.announce('item-sets.broken', { ...engine.describe(who), set: set.key });
        }
      }
      if (Object.keys(after).length > 0) who.data['item sets'] = after;
      else delete who.data['item sets'];
      // What the bonus does to the body: its stats, hit points and night sight.
      if (!changed && Object.keys(after).length === 0) return;
      const properties = use<{ refresh(who: Being): void }>('item-properties');
      if (properties) properties.refresh(who);
      else who.recomputeStats();
    }

    /** A whole set's bonus on its wearer. */
    function lay(who: Being, set: ItemSet, pieces: number): void {
      who.data[`laid set ${set.key}`] = { ...(set.properties ?? {}) };
      for (const [skill, amount] of Object.entries(set.skills ?? {}))
        who.setSkillMod(`set ${set.key}`, skill, amount);
      if (set.resists) {
        const times = set.perPiece ? pieces : 1;
        who.setResistMod(
          `set ${set.key}`,
          Object.fromEntries(RESISTS.map((kind) => [kind, (set.resists?.[kind] ?? 0) * times])),
        );
      }
    }
    function lift(who: Being, set: ItemSet): void {
      delete who.data[`laid set ${set.key}`];
      for (const skill of Object.keys(set.skills ?? {}))
        who.setSkillMod(`set ${set.key}`, skill, undefined);
      if (set.resists) who.setResistMod(`set ${set.key}`, undefined);
    }

    onLogin((who) => apply(who, true));
    onGearChange((who) => apply(who));

    // ---- the tooltip ---------------------------------------------------------------

    /** What a piece resists of a kind: its armour's, or as clothing its look's and its own. */
    function resistOf(thing: Thing, kind: ResistKind): number {
      if (thing.arms?.resists) return thing.arms.resists[kind];
      const own = thing.data['resists'] as Record<string, number> | undefined;
      return (engine.resistsOf(thing.graphic)?.[kind] ?? 0) + (own?.[kind] ?? 0);
    }

    /** What the set says: its bonus, while not whole; while whole, the totals with what its pieces worn give. */
    function setLines(thing: Thing, set: ItemSet, piece: SetPiece): TooltipLine[] {
      const full = whole(thing);
      const wearer = thing.holder;
      const pieces = full && wearer ? gearOf(wearer).filter((one) => setOf(one)?.set === set) : [];
      const lines: TooltipLine[] = [];
      for (const [key, total, part] of SET_LINES) {
        const bonus = set.properties?.[key] ?? 0;
        if (bonus === 0) continue;
        const value = full
          ? bonus + pieces.reduce((sum, one) => sum + (propertiesOf(one)[key] ?? 0), 0)
          : bonus;
        lines.push({ cliloc: full ? total : part, args: String(value) });
      }
      if (!full && set.properties?.['nightSight']) lines.push({ cliloc: 1060441 }); // night sight
      const skills = engine.skillNames();
      for (const [skill, amount] of Object.entries(set.skills ?? {}))
        if (skills.includes(skill))
          lines.push({ cliloc: 1072502, args: `#${1044060 + skills.indexOf(skill)}\t${amount}` }); // ~1_skill~ ~2_val~ (total)
      if (set.resists) {
        for (const [kind, part, total] of SET_RESIST_LINES) {
          const bonus = set.resists[kind];
          if (bonus === 0) continue;
          if (!full) {
            lines.push({ cliloc: part, args: String(bonus) });
            continue;
          }
          const value =
            pieces.reduce((sum, one) => sum + resistOf(one, kind), 0) +
            bonus * (set.perPiece ? pieces.length : 1);
          lines.push({ cliloc: total, args: String(value) });
        }
      }
      if (piece.selfRepair && !propertiesOf(thing)['selfRepair'])
        lines.push({ cliloc: 1060450, args: String(piece.selfRepair) }); // self repair ~1_val~
      return lines;
    }

    function headLines(thing: Thing): TooltipLine[] {
      const of = setOf(thing);
      if (!of || !engine.era.atLeast('ml')) return [];
      const { set, piece } = of;
      const lines: TooltipLine[] = [
        // Part of a Weapon/Armor Set (~1_val~ pieces) / Part of an Armor Set (~1_val~ pieces)
        { cliloc: set.mixed ? 1073491 : 1072376, args: String(piecesOf(set)) },
      ];
      // A set that slays says so on every piece: "Dinosaur Slayer".
      if (set.slayerCliloc !== undefined) lines.push({ cliloc: set.slayerCliloc });
      if (whole(thing)) {
        lines.push({ cliloc: set.mixed ? 1073492 : 1072377 }); // Full Weapon/Armor Set Present / Full Armor Set Present
        lines.push(...setLines(thing, set, piece));
      }
      return lines;
    }
    function tailLines(thing: Thing): TooltipLine[] {
      const of = setOf(thing);
      if (!of || whole(thing) || !engine.era.atLeast('ml')) return [];
      return [{ cliloc: 1072378 }, ...setLines(thing, of.set, of.piece)]; // <br>Only when full set is present:
    }

    function selfRepair(thing: Thing): number {
      return whole(thing) ? (setOf(thing)?.piece.selfRepair ?? 0) : 0;
    }

    /**
     * A Darkwood piece made of a coloured wood: the wood's colour and name,
     * and only what the set's pieces have of it (none of what the wood gives
     * other armour): bloodwood two Hit Point Regeneration, yew one, heartwood
     * forty Luck.
     */
    function madeOf(thing: Thing, material: string): boolean {
      if (setOf(thing)?.set.key !== 'darkwood') return false;
      const wood = materialNamed(material);
      if (wood?.sort !== 'wood') return false;
      thing.setHue(wood.hue);
      thing.set('material', wood.name);
      const more = DARKWOOD_WOODS[wood.name];
      if (more)
        thing.set('properties', {
          ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
          ...more,
        });
      return true;
    }

    function give(to: Being, key: string, kind?: string): Thing[] {
      const set = ITEM_SET.get(key);
      if (!set) return [];
      const pieces = kind ? set.pieces.filter((one) => one.key === kind) : set.pieces;
      return pieces.flatMap((piece) => {
        const made = to.give(piece.key, 1) ?? to.drop(piece.key, 1);
        return made ? [made] : [];
      });
    }

    provide('item-sets', {
      setOf,
      worn,
      wornBy,
      selfRepair,
      madeOf,
      headLines,
      tailLines,
      give,
      refresh: (who: Being) => apply(who, true),
      slayersOf: (who: Being) =>
        wornBy(who).flatMap((one) => {
          const slayer = one.whole ? ITEM_SET.get(one.key)?.slayer : undefined;
          return slayer ? [slayer] : [];
        }),
      status: () => ({
        // The sets of the world's era: Clean Up Britannia's from High Seas.
        sets: ITEM_SETS.filter((set) => engine.era.atLeast(set.since ?? 'ml')).map((set) => ({
          key: set.key,
          name: set.name,
          needed: set.needed ?? set.pieces.length,
          hue: set.hue ?? null,
          mixed: set.mixed === true,
          properties: { ...(set.properties ?? {}) },
          skills: { ...(set.skills ?? {}) },
          resists: set.resists ? { ...set.resists } : null,
          perPiece: set.perPiece === true,
          slayer: set.slayer ?? null,
          pieces: set.pieces.map((piece) => ({
            kind: piece.key,
            elfOnly: piece.elfOnly === true,
            selfRepair: piece.selfRepair ?? 0,
          })),
        })),
      }),
    } satisfies ItemSets);

    // Whoever is in the game when the scripts are read wears what they wear.
    for (const who of shard.everyone()) apply(who, true);
  },
  {
    about:
      "Mondain's Legacy's item sets, from that expansion on: the twelve sets' bonus while every piece is worn, their colour, their self repair and what their tooltips say.",
    since: 'ml',
  },
);
