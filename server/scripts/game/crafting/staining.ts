import { system, type Being, type Thing } from '@uojs/server/scripting';
import { colourOf as plantColour, isBright, PLANT_COLOURS } from '../features/plants/_data.ts';
import { mix, mixable, pigmentName, pigmentOf, pigmentWords, unstable } from './_staining.ts';
import { BLANK_BOOKS } from '../items/books.ts';
import { dyable } from '../items/dyes.ts';
import { JEWELS, SA_JEWELS } from '../items/_loot-arms.ts';
import type { Plants } from '../features/plants/index.ts';

/**
 * Staining, from Stygian Abyss on (Publish 60, 8 September 2009: "Allows
 * gardeners, cooks, and alchemists to transform player grown plants ... into
 * natural dyes"), with the clippers, the colours that baskets are woven in,
 * and the silver serpent's venom the colour fixative is made of.
 *
 * - Clippers (crafting/staining-items.ts), sold by tinkers and made by them, are set
 *   from their menu to clip plants (1112282, the first time and until it is
 *   changed) or to cut reeds (1112283). Used on a plant set to decorative
 *   within two paces (1112119 for anything else; Publish 61: "cut any plant
 *   with 'Decorative' in its name"), one its user may tend, they cut it, bowl
 *   and all, into plant clippings or dry reeds of its colour, a use of the
 *   clippers each (1112126 as they break).
 * - A cook (75 to 100) or an alchemist (33 to 83) makes a plant pigment of
 *   clippings and an empty bottle, of the clippings' colour; a cook (65 to
 *   115) or an alchemist (75 to 100) a natural dye of a pigment and colour
 *   fixative (crafting.ts, which keeps the colour: with more than one colour
 *   in the pack the maker points at the one to use). Softened reeds keep the
 *   colour of their dry reeds, and a basket that of its softened reeds
 *   ("Twelve baskets in eighteen hues").
 * - A pigment used on another mixes the two, by the game's chart
 *   (_staining.ts): it takes 75 Alchemy or Cooking (1112214), and 100 for
 *   black or white (1112213). The pigment used is spent, leaving its bottle;
 *   the other becomes the colour they make. Two of a colour are not mixed
 *   (1112242); a bright, dark, ice, rare or other mixed colour is saturated
 *   (1112125).
 * - A natural dye has five uses. Used on a thing in the pack (1060640), it
 *   gives it the dye's colour, if it is of what Publish 60 names: armour of
 *   leather or metal (not bone, wood, stone or dragon scale), weapons,
 *   clothing and all a dye tub dyes (items/dyes.ts, which takes in Publish
 *   61's snake skin boots and masks), bags, chests, boxes and crates,
 *   spellbooks of every school and runebooks, statuettes, artifacts and
 *   things of a coloured material (what the Pigments of Tokuno dye), the
 *   blank books, and jewellery. Else 1042083.
 * - A silver serpent's body holds its venom one time in five (uo.com's
 *   staining page: "roughly 1 in 5"). An empty venom vial used on a silver
 *   serpent within two paces while a snake charmer's charm holds it (Publish
 *   60: "silver serpents can be milked for venom during paralysis") draws off
 *   its venom three times in ten (1112219, else 1112218); a serpent milked
 *   once has no more (1112223). A vial on anything else: 1112221.
 *
 * Left out: the berries Publish 60 names beside plants, which no source says
 * how they were made into pigment; the topiaries the clippers cut in later
 * years.
 *
 * Offered as "staining".
 */

export interface Staining {
  /** The colour of a thing of plants that keeps one: clippings, reeds, a pigment, a dye; nothing for anything else. */
  colourOf(thing: Thing): string | undefined;
  /** Whether what a recipe needs of this carries its colour to what is made. */
  carriesColour(label: string): boolean;
  /** Gives a thing a colour, by its sort: a plant's to clippings and reeds, a pigment's to a pigment or a dye, the hue to anything else. */
  colour(thing: Thing, colour: string): void;
  useClippers(clippers: Thing, by: Being): void;
  usePigment(pigment: Thing, by: Being): void;
  useDye(dye: Thing, by: Being): void;
  useVial(vial: Thing, by: Being): void;
  /** Whether a natural dye would colour a thing. */
  dyeable(thing: Thing): boolean;
}

/** Things of plants that keep the plant's colour, and the pigments and dyes made of them. */
const OF_PLANTS = ['plant clippings', 'dry reeds', 'softened reeds'];
const OF_PIGMENT = ['plant pigment', 'natural dye'];
const CARRY = [...OF_PLANTS, 'plant pigment'];
const BOTTLE = 0x0f0e;
const VENOM_CHANCE = 0.2;
const MILK_CHANCE = 0.3;
const SPELLBOOKS = new Set([0x0efa, 0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50, 0x2d9d]);
const CORPSE = 0x2006;
const CLIPPINGS = 0x4022;
/** Armour a natural dye will not colour, by what it is made of. */
const UNDYED_ARMOUR = new Set(['Bone', 'Wood', 'Stone', 'Dragon']);
/** Worn as jewels: rings, bracelets, earrings. */
const JEWEL_LAYERS = new Set([8, 14, 18]);
const MODES = { clippings: 'plant clippings', reeds: 'dry reeds' } as const;

export default system(
  'staining',
  ({ engine, shard, provide, use, onDeath }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const plants = (): Plants | undefined => use<Plants>('plants');

    /** What a thing is, of these: plant clippings are a plain resource, known by their look. */
    const sortOf = (thing: Thing): string =>
      thing.kind ?? (thing.graphic === CLIPPINGS ? 'plant clippings' : '');

    function colourOf(thing: Thing): string | undefined {
      if (OF_PLANTS.includes(sortOf(thing)))
        return PLANT_COLOURS[String(thing.data['plantHue'])]
          ? String(thing.data['plantHue'])
          : 'plain';
      if (OF_PIGMENT.includes(sortOf(thing))) return pigmentName(thing.data['pigment']);
      return undefined;
    }

    function colour(thing: Thing, name: string): void {
      const kind = sortOf(thing);
      if (OF_PLANTS.includes(kind)) {
        const plant = PLANT_COLOURS[name] ? name : 'plain';
        thing.set('plantHue', plant);
        thing.setHue(plantColour(plant).hue);
        return thing.rename(
          `${isBright(plant) ? 'bright ' : ''}${plantColour(plant).words} ${kind}`,
        );
      }
      if (OF_PIGMENT.includes(kind)) {
        const pigment = pigmentName(name);
        thing.set('pigment', pigment);
        thing.setHue(pigmentOf(pigment).hue);
        return thing.rename(pigmentWords(pigment, kind));
      }
      // Anything else made of them (a basket) takes the colour they show.
      thing.setHue(PLANT_COLOURS[name] ? plantColour(name).hue : pigmentOf(name).hue);
    }

    const inPack = (by: Being, thing: Thing): boolean =>
      !!by.pack && thing.exists && thing.isWithin(by.pack);
    const within = (by: Being, thing: Thing, range: number): boolean => {
      if (thing.holder) return thing.holder.is(by);
      return thing.spot !== undefined && thing.map === by.map && by.distanceTo(thing.spot) <= range;
    };

    /** A thing given into the pack on a pile of its very colour, where there is one. */
    function giveColoured(by: Being, kind: string, name: string): Thing | undefined {
      const made = by.pack?.add(kind, 1, { apart: true });
      if (!made) return undefined;
      colour(made, name);
      const pile = by.pack
        ?.contents()
        .find(
          (one) =>
            one.serial !== made.serial &&
            sortOf(one) === kind &&
            one.hue === made.hue &&
            colourOf(one) === colourOf(made) &&
            !one.questItem,
        );
      if (!pile) return made;
      pile.setAmount(pile.amount + made.amount);
      made.remove();
      return pile;
    }

    // ---- the clippers ------------------------------------------------------------------

    const modeOf = (by: Being): keyof typeof MODES =>
      by.saved['clippers'] === 'reeds' ? 'reeds' : 'clippings';

    function useClippers(clippers: Thing, by: Being): void {
      if (!inPack(by, clippers)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(1112118); // What plant do you wish to use these clippers on?
      by.pickThen((picked) => {
        const plant = picked?.thing;
        if (!inPack(by, clippers)) return;
        if (!plant || plants()?.isDecorative(plant) !== true) return by.tellCliloc(1112119); // You may only use these clippers on decorative plants.
        if (!within(by, plant, 2)) return by.tellCliloc(500446); // That is too far away.
        if (!plants()?.mayTend(plant, by)) return by.tellCliloc(1061856); // You must have the item in your backpack or locked down in order to use it.
        const name = String(plants()?.stateOf(plant)?.hue ?? 'plain');
        const kind = MODES[modeOf(by)];
        by.sound(0x248);
        plant.remove();
        giveColoured(by, kind, name);
        const left = Number(clippers.data['uses'] ?? 1) - 1;
        if (left > 0) clippers.set('uses', left);
        else {
          by.tellCliloc(1112126); // Your clippers break as you use up the last charge..
          clippers.remove();
        }
      });
    }

    /** The clippers' menu, carried: what they are set to cut. */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'clippers' || !thing.holder?.is(viewer)) return [];
      const set = (mode: keyof typeof MODES): void => {
        const already = modeOf(viewer) === mode;
        viewer.save('clippers', mode);
        if (mode === 'clippings')
          viewer.tellCliloc(already ? 1112284 : 1112285); // You are already set to make plant clippings / You are now set to make plant clippings
        else viewer.tellCliloc(already ? 1112287 : 1112286); // You are already set to cut reeds. / You are now set to cut reeds.
      };
      return [
        { cliloc: 1112282, range: 0, run: () => set('clippings') }, // Set to clip plants
        { cliloc: 1112283, range: 0, run: () => set('reeds') }, // Set to cut reeds
      ];
    }

    // ---- mixing pigments ---------------------------------------------------------------

    function usePigment(pigment: Thing, by: Being): void {
      if (!within(by, pigment, 2)) return by.tellCliloc(500446); // That is too far away.
      if (!mixable(colourOf(pigment))) return by.tellCliloc(1112125); // This pigment is saturated and cannot be mixed further.
      by.tellCliloc(1112123); // Which plant pigment do you wish to mix this with?
      by.pickThen((picked) => {
        const other = picked?.thing;
        if (!pigment.exists || !within(by, pigment, 2)) return;
        if (!other || other.kind !== 'plant pigment' || !within(by, other, 2))
          return by.tellCliloc(1112124); // You may only mix this with another non-saturated plant pigment.
        const used = colourOf(pigment)!;
        const on = colourOf(other)!;
        const skill = Math.max(by.baseSkill('Alchemy'), by.baseSkill('Cooking'));
        if (skill < 75 && !by.isStaff) return by.tellCliloc(1112214); // You lack the alchemy or cooking skills to mix plant pigments.
        if ((unstable(used) || unstable(on)) && skill < 100 && !by.isStaff)
          return by.tellCliloc(1112213); // You lack the alchemy or cooking skills to mix so unstable a pigment.
        if (used === on) return by.tellCliloc(1112242); // You decide not to waste pigments by mixing two identical colors.
        const made = mixable(on) ? mix(used, on) : undefined;
        if (!made) return by.tellCliloc(1112125); // This pigment is saturated and cannot be mixed further.
        const becomes = other.amount > 1 ? other.split(1) : other;
        if (!becomes) return;
        colour(becomes, made);
        pigment.consume(1);
        by.give(BOTTLE, 1);
        by.sound(0x240);
      });
    }

    // ---- natural dyes ------------------------------------------------------------------

    function dyeable(thing: Thing): boolean {
      if (thing.graphic === CORPSE || OF_PIGMENT.includes(thing.kind ?? '')) return false;
      if (dyable(thing)) return true;
      const arms = thing.arms;
      if (arms?.weapon) return true;
      if (arms?.armour !== undefined)
        return !UNDYED_ARMOUR.has(engine.armourMaterial(thing.graphic) ?? '');
      if (thing.isContainer) return true;
      if (SPELLBOOKS.has(thing.graphic) || thing.kind === 'runebook') return true;
      if (thing.data['statuette'] !== undefined) return true;
      // Endless Journey's brass orrery (Publish 101: "natural dyes").
      if (thing.kind === 'brass orrery') return true;
      if (thing.data['artifact'] === true || typeof thing.data['material'] === 'string')
        return true;
      if (BLANK_BOOKS[thing.graphic]) return true;
      return (
        (thing.wornOn !== undefined && JEWEL_LAYERS.has(thing.wornOn)) ||
        JEWELS.includes(thing.graphic) ||
        SA_JEWELS.includes(thing.graphic)
      );
    }

    function useDye(dye: Thing, by: Being): void {
      if (!within(by, dye, 2)) return by.tellCliloc(500446); // That is too far away.
      by.tellCliloc(1112139); // Select the item you wish to dye.
      by.pickThen((picked) => {
        const thing = picked?.thing;
        if (!dye.exists || !within(by, dye, 2)) return;
        if (!thing) return by.tellCliloc(1042083); // You cannot dye that.
        // The Horn of Plenty's formal dining table, placed, is dyed whole (game/features/huntmaster/index.ts).
        const table = use<{
          dyeTable(thing: Thing, by: Being, hue: number): boolean | undefined;
        }>('huntmaster')?.dyeTable(thing, by, pigmentOf(colourOf(dye)).hue);
        if (table === false) return;
        if (table === true) {
          by.sound(0x23e);
          const uses = Number(dye.data['uses'] ?? 1) - 1;
          if (uses > 0) dye.set('uses', uses);
          else dye.remove();
          return;
        }
        // A holiday gift that takes a natural dye, in the pack or where it stands in a house (game/features/holiday-gifts/index.ts).
        const gift = use<{
          dyePlaced(thing: Thing, by: Being, hue: number, how: string): boolean | undefined;
        }>('holiday-gifts')?.dyePlaced(thing, by, pigmentOf(colourOf(dye)).hue, 'natural');
        if (gift === false) return;
        if (gift === true) {
          by.sound(0x23e);
          const uses = Number(dye.data['uses'] ?? 1) - 1;
          if (uses > 0) dye.set('uses', uses);
          else dye.remove();
          return;
        }
        if (!inPack(by, thing)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
        if (!dyeable(thing)) return by.tellCliloc(1042083); // You cannot dye that.
        thing.setHue(pigmentOf(colourOf(dye)).hue);
        by.sound(0x23e);
        const left = Number(dye.data['uses'] ?? 1) - 1;
        if (left > 0) dye.set('uses', left);
        else dye.remove();
      });
    }

    // ---- the silver serpent's venom ----------------------------------------------------

    function useVial(vial: Thing, by: Being): void {
      if (!inPack(by, vial)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(1112222); // Which creature do you wish to extract resources from?
      by.pickThen((picked) => {
        const serpent = picked?.being;
        if (!inPack(by, vial)) return;
        if (!serpent || serpent.isPlayer || serpent.kind !== 'silverserpent' || serpent.dead)
          return by.tellCliloc(1112221); // You may only use this on a silver serpent.
        if (by.distanceTo(serpent) > 2) return by.tellCliloc(500446); // That is too far away.
        if (serpent.data['milked'] === true) return by.tellCliloc(1112223); // This serpent has already been drained of all its venom.
        const charmer = use<{ charmerOf?(snake: Being): number | undefined }>(
          'sa-peerless',
        )?.charmerOf?.(serpent);
        if (charmer === undefined || Math.random() >= MILK_CHANCE) return by.tellCliloc(1112218); // You handle the creature but fail to harvest any resources from it.
        serpent.data['milked'] = true;
        vial.consume(1);
        by.give('silver serpent venom') ?? by.drop('silver serpent venom');
        by.tellCliloc(1112219); // You skillfully extract additional resources from the creature.
      });
    }

    onDeath((victim) => {
      if (!sa() || victim.isPlayer || victim.kind !== 'silverserpent') return;
      if (victim.master !== undefined || victim.summoned || Math.random() >= VENOM_CHANCE) return;
      shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === CORPSE)
        .at(-1)
        ?.add('silver serpent venom', 1);
    });

    provide('staining', {
      colourOf,
      carriesColour: (label: string) => sa() && CARRY.includes(label),
      colour,
      useClippers,
      usePigment,
      useDye,
      useVial,
      dyeable,
      thingMenu,
    } satisfies Staining & Record<string, unknown>);
  },
  {
    since: 'sa',
    about:
      "Stygian Abyss's staining: clippers cut decorative plants into clippings and reeds of their colour, cooks and alchemists make pigments of them and natural dyes of the pigments, pigments mix by the game's chart, baskets keep their reeds' colour, and silver serpents give the venom the fixative is made of.",
  },
);
