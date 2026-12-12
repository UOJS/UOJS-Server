import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import { lastingOf, relast } from '../combat/_condition.ts';
import { runicOf } from './_materials.ts';
import {
  NAMES,
  OPTIONS,
  chargesFor,
  materialRow,
  nameOffered,
  nameWeights,
  optionReady,
  optionsColumn,
  reforgeBudget,
  reforgeCount,
  reforgedDurability,
  withoutOption,
  type LootSort,
  type Option,
} from '../items/_loot-revamp.ts';
import type { Crafting } from './crafting.ts';
import type { LootRevamp } from '../items/loot-revamp.ts';
import type { SoulForges } from './soul-forges.ts';

/**
 * Runic Reforging, from High Seas' Publish 74 (31 January 2012): an
 * artificer of 65 Imbuing or more, within two tiles of a soul forge, uses a
 * runic tool on a thing its trade makes to give it the random item
 * generator's properties (game/items/loot-revamp.ts) by the tool's budget, instead of
 * runic crafting's ("Re-Forging requires a non-magical craftable item that
 * is not made from special materials"). Away from a soul forge, or without
 * the skill, the tool crafts as any runic tool does (1152334, 1152333).
 *
 * What may be reforged: a thing of the tool's own trade (or a tinker's
 * cleaver, butcher and skinning knives and pickaxe, and the gargoyles'
 * necklace, earrings and amulets, with a smith's hammer: Publish 85), in
 * the pack, made by a craftsman, of no coloured material (dragon scale
 * armour may be, Publish 81), with no magic, not blessed, not an artifact
 * nor enchanted (1152113; 1152279 for another trade's). A tool on another
 * tool of the same kind and material, both in the pack, combines their
 * charges to a hundred (1152278; 1152274 to 1152277).
 *
 * The menu (1151952) offers the options by Imbuing: Powerful (65: a little
 * more), Structural (85: more, and the thing is Brittle), Fortified (85,
 * with Structural: durability 150), Fundamental (97: much more, and it
 * Cannot Be Repaired, durability 200), Integral (97, with Fundamental: 255),
 * Grand Artifice (100.1: one name, a prefix or a suffix), Inspired Artifice
 * (100.1, with Grand: its name chosen), Exalted Artifice (110.1, with Grand:
 * both names) and Sublime Artifice (110.1, with Exalted: the second chosen).
 * A reforging takes one charge of the tool and one for each option, ten at
 * most. The tool's budget is by its material (dull copper, shadow iron,
 * spined leather and oak 140; copper and ash 350; bronze, yew and horned
 * 500; gold, agapite and heartwood 600; verite and barbed 700; valorite 750),
 * Powerful and Structural 60 more each and Fundamental 100, and Exalted
 * without Sublime 50 more (to 800); its properties as many as the material
 * gives (one or two for the lowest, five for valorite, barbed and
 * heartwood), each of its names' from its tables (by the material and the
 * options) and the rest from 10 to 80 per cent of their ranges. Some names
 * are not to be had with the higher tools and options ("Some names are only
 * available on lower-level runics"). Structural or Fundamental armour is
 * coloured 2500. Its power is a reforged one's: Reforged Minor Magic Item to
 * Reforged Legendary Artifact.
 *
 * Publish 74's notes name two more options, Focused and Concentrated
 * Imbuing; the game's own account of reforging later has neither, nor does
 * the reforging menu the game kept, so a High Seas world, at the era's end,
 * has the nine. Mage Armor is not a reforging's (Publish 81).
 *
 * Told: `runic-reforging.reforged`, `.combined`.
 */

/** What this system offers under the name "runic-reforging". */
export interface RunicReforging {
  /** A runic tool used: true if reforging took it up (by a soul forge, with the skill), false to craft as before. */
  use(tool: Thing, by: Being): boolean;
  /** Why a thing may not be reforged with a tool, by the client's words; nothing if it may. */
  whyNot(by: Being, tool: Thing, thing: Thing): number | undefined;
  /** Reforges a thing with a tool's material and options, as the menu does once its charges are paid: what names it took. */
  reforge(
    thing: Thing,
    material: string,
    options: readonly Option[],
    chosen?: { prefix?: number; suffix?: number },
  ): { prefix: number; suffix: number; budget: number };
}

/** The game's kind for the window, kept for players' client positions. */
const WINDOW = windowKind(0x7a12, import.meta.url, 'Runic Crafting Options');
const SKILL_LEAST = 65;
/** What a smith's hammer reforges besides its own trade's: the tinker's knives and pickaxe, the gargoyles' jewels. */
const ALSO_SMITHS = new Set([
  0x0ec3, 0x0ec2, 0x13f6, 0x13f7, 0x0ec4, 0x0ec5, 0x0e86, 0x0e85, 0x4210, 0x4213, 0x4d0b,
]);
/** And a mason's mallet and chisel the gargoyles' stone amulet. */
const ALSO_MASONS = new Set([0x4d0a]);
const WHITE = 0x6f7b;
const GREEN = 0x4bb2;
const GREY = 0x7652;
const YELLOW = 0x6b55;

/** What the reforging menu shows: each option (whether it may be chosen now, and whether it is), the names chosen where they are asked, the charges. */
interface ReforgeView {
  options: readonly { key: Option; cliloc: number; ready: boolean; on: boolean }[];
  /** The client's words for the prefix chosen, where Inspired Artifice asks for one; the suffix's, where Sublime does. */
  prefix?: number;
  suffix?: number;
  /** The charges the options take, and the tool's. */
  charges: number;
  uses: number;
}

/** What the menu's buttons stand for: an option to choose or drop, a name to choose, the help, reforging, closing. */
type ReforgePress = { option: Option } | 'prefix' | 'suffix' | 'help' | 'reforge' | 'close';

/**
 * Runic Crafting Options, as the game's: each option (its button where it
 * may be chosen, lit where it is, its words white, green or grey), the
 * prefix and suffix to choose where they are asked, the charges needed and
 * the tool's, REFORGE ITEM, CLOSE and HELP.
 */
function optionsSheet(view: ReforgeView): Sheet<ReforgePress> {
  const sheet = new Sheet<ReforgePress>({
    width: 370,
    height: 440,
    frame: 83,
    kind: WINDOW,
    at: [100, 100],
  }).cliloc(10, 10, 350, 18, 1114513, { color: 0x4bb7, args: '#1151952' }); // Runic Crafting Options
  view.options.forEach((option, i) => {
    const y = 40 + i * 25;
    if (option.ready)
      sheet.button(15, y, { option: option.key }, option.on ? [4006, 4006] : [4005, 4005], {
        id: 100 + i,
      });
    sheet.cliloc(55, y, 250, 20, option.cliloc, option.ready ? (option.on ? GREEN : WHITE) : GREY);
  });
  if (view.prefix !== undefined)
    sheet
      .button(15, 305, 'prefix', [4005, 4007], { id: 1 })
      .cliloc(55, 305, 250, 20, 1152087, WHITE)
      .cliloc(190, 305, 170, 20, view.prefix, 0x5757);
  if (view.suffix !== undefined)
    sheet
      .button(15, 330, 'suffix', [4005, 4007], { id: 2 })
      .cliloc(55, 330, 250, 20, 1152088, WHITE)
      .cliloc(190, 330, 170, 20, view.suffix, 0x5757);
  return sheet
    .cliloc(10, 363, 140, 22, 1114514, { color: GREEN, args: '#1152078' }) // CHARGES NEEDED:
    .text(160, 363, String(view.charges), 0x113)
    .cliloc(10, 385, 140, 22, 1114514, { color: WHITE, args: '#1152077' }) // TOOL CHARGES:
    .text(160, 385, String(view.uses), 0x44e)
    .button(10, 412, 'close', [4017, 4018], { id: 0 })
    .cliloc(45, 410, 200, 20, 1060675, WHITE) // CLOSE
    .button(330, 363, 'reforge', [4014, 4016], { id: 3 })
    .cliloc(190, 363, 135, 22, 1114514, { color: WHITE, args: '#1152080' }) // REFORGE ITEM
    .button(330, 412, 'help', [4011, 4013], { id: 4 })
    .cliloc(185, 412, 140, 18, 1114514, { color: WHITE, args: '#1149735' }); // HELP
}

/** Runic Crafting Help: the game's words for it, scrolling, and CLOSE. */
function helpSheet(): Sheet<'close'> {
  return new Sheet<'close'>({ width: 370, height: 440, frame: 83, kind: WINDOW, at: [100, 100] })
    .cliloc(10, 10, 350, 18, 1114513, { color: 0x4bb7, args: '#1151966' }) // Runic Crafting Help
    .cliloc(10, 40, 353, 365, 1151965, { color: 0xffe0, scroll: true })
    .button(10, 412, 'close', [4017, 4019], { id: 0 })
    .cliloc(45, 412, 100, 20, 1060675, WHITE); // CLOSE
}

/** Item Name Selection: each of the names (its button where it is offered, lit where it is chosen; its words white, green or yellow) and CLOSE. */
function namesSheet(
  names: readonly { cliloc: number; offered: boolean; on: boolean }[],
): Sheet<{ name: number } | 'close'> {
  const sheet = new Sheet<{ name: number } | 'close'>({
    width: 370,
    height: 440,
    frame: 83,
    kind: WINDOW,
    at: [100, 100],
  }).cliloc(10, 10, 350, 18, 1114513, { color: 0x4bb7, args: '#1152089' }); // Runic Crafting - Item Name Selection
  names.forEach((name, i) => {
    const y = 50 + i * 25;
    if (name.offered)
      sheet.button(15, y, { name: i + 1 }, name.on ? [4006, 4006] : [4005, 4005], {
        id: 101 + i,
      });
    sheet.cliloc(55, y, 250, 20, name.cliloc, name.offered ? (name.on ? GREEN : WHITE) : YELLOW);
  });
  return sheet
    .cliloc(45, 412, 100, 20, 1060675, WHITE) // CLOSE
    .button(10, 412, 'close', [4017, 4019], { id: 0 });
}

/** The options as a grandmaster artificer of 120 sees them, these chosen. */
const sampleOptions = (chosen: readonly Option[]): ReforgeView['options'] =>
  OPTIONS.map((option) => ({
    key: option.key,
    cliloc: option.cliloc,
    ready: optionReady(chosen, option.key),
    on: chosen.includes(option.key),
  }));

previews(
  'runic reforging',
  {
    'none chosen': {
      draw: () => optionsSheet({ options: sampleOptions([]), charges: 1, uses: 50 }),
      leads: { help: 'help' },
    },
    'names asked': {
      draw: () => {
        const chosen: Option[] = ['powerful', 'grand', 'inspired', 'exalted', 'sublime'];
        return optionsSheet({
          options: sampleOptions(chosen),
          prefix: NAMES[0]!.menu,
          suffix: 1062648, // None Selected
          charges: chargesFor(chosen),
          uses: 20,
        });
      },
      leads: { prefix: 'item names', suffix: 'item names', help: 'help' },
    },
    'item names': {
      draw: () =>
        namesSheet(
          NAMES.map((name, i) => ({ cliloc: name.menu, offered: i % 4 !== 3, on: i === 0 })),
        ),
      leads: (pressed) => (typeof pressed === 'object' ? 'names asked' : undefined),
    },
    help: { draw: () => helpSheet(), leads: { close: 'none chosen' } },
  },
  {
    description:
      "High Seas' Runic Reforging: a runic tool's options by a soul forge, the names chosen, and its help.",
    file: import.meta.url,
  },
);

export default system(
  'runic-reforging',
  ({ engine, shard, provide, use, onLogout }) => {
    const random = (n: number): number => Math.floor(Math.random() * n);
    const between = (least: number, most: number): number =>
      least + random(Math.max(0, most - least) + 1);
    const inPack = (by: Being, thing: Thing): boolean => !!by.pack && thing.isWithin(by.pack);
    const revamp = (): LootRevamp | undefined => use<LootRevamp>('loot-revamp');
    const nearForge = (by: Being): boolean => use<SoulForges>('soul-forges')?.near(by, 2) === true;
    const uses = (tool: Thing): number => Number(tool.data['uses'] ?? 50);

    /** Each artificer's options, by tool, and the names they chose. */
    const contexts = new Map<
      number,
      { options: Map<number, Option[]>; prefix: number; suffix: number }
    >();
    // Kept only while they are in the game.
    onLogout(({ serial }) => void contexts.delete(serial));
    const contextOf = (by: Being) => {
      let found = contexts.get(by.serial);
      if (!found) {
        found = { options: new Map(), prefix: 0, suffix: 0 };
        contexts.set(by.serial, found);
      }
      return found;
    };

    function use_(tool: Thing, by: Being): boolean {
      const skilled = by.skill('Imbuing') >= SKILL_LEAST;
      if (!nearForge(by)) {
        if (skilled) by.tellCliloc(1152334); // You must be near a Soul Forge to re-forge items. Using standard Runic Crafting instead.
        return false;
      }
      if (!skilled) {
        by.tellCliloc(1152333); // You do not have enough Imbuing skill to re-forge items. Using standard Runic Crafting instead.
        return false;
      }
      by.tellCliloc(1152112); // Target the item to reforge.
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing || !tool.exists) return;
          if (runicOf(thing)) return combine(tool, thing, by);
          if (!inPack(by, thing)) return by.tellCliloc(1152271); // The item must be in your backpack to re-forge it.
          const why = whyNot(by, tool, thing);
          if (why !== undefined) return by.tellCliloc(why);
          open(tool, thing, by);
        },
        undefined,
        { ground: false },
      );
      return true;
    }

    function combine(tool: Thing, other: Thing, by: Being): void {
      if (!inPack(by, other) || !inPack(by, tool)) return by.tellCliloc(1152277); // Both tools must be in your backpack in order to combine them.
      if (other.serial === tool.serial) return by.tellCliloc(1010087); // You cannot use that!
      if (other.graphic !== tool.graphic) return by.tellCliloc(1152274); // You may only combine runic tools of the same type.
      if (other.kind !== tool.kind) return by.tellCliloc(1152275); // You may only combine runic tools of the same material.
      const total = uses(tool) + uses(other);
      if (total > 100) return by.tellCliloc(1152276); // The combined charges of the two tools cannot exceed 100.
      tool.set('uses', total);
      other.remove();
      by.tellCliloc(1152278); // You combine the runic tools, consolidating their Uses Remaining.
      shard.emit('combined', { ...engine.describe(by), tool: tool.serial, uses: total });
    }

    /** Whether a thing has any magic: properties, magic resistances, skills, a slayer, a share of other harm. */
    function magical(thing: Thing): boolean {
      const properties = (thing.data['properties'] as Record<string, unknown> | undefined) ?? {};
      for (const [key, value] of Object.entries(properties)) {
        if (!value) continue;
        // An exceptional weapon's Damage Increase from its maker's Arms Lore is no magic.
        if (key === 'damageIncrease' && thing.data['quality'] === 'exceptional') continue;
        return true;
      }
      if (
        thing.data['skillBonuses'] &&
        Object.keys(thing.data['skillBonuses'] as object).length > 0
      )
        return true;
      if (thing.data['slayer']) return true;
      const kinds = thing.data['damageKinds'] as Record<string, number> | undefined;
      if (kinds && Object.entries(kinds).some(([kind, n]) => kind !== 'physical' && n > 0))
        return true;
      const resists = (thing.data['resists'] as Record<string, number> | undefined) ?? {};
      const natural = (thing.data['naturalResists'] as Record<string, number> | undefined) ?? {};
      return Object.entries(resists).some(([kind, n]) => n > (natural[kind] ?? 0));
    }

    function whyNot(by: Being, tool: Thing, thing: Thing): number | undefined {
      const crafting = use<Crafting>('crafting');
      const trade = crafting?.tradeOf(tool);
      const ofTrade =
        !!trade &&
        (crafting!
          .recipes(trade)
          .some(
            (recipe) =>
              recipe.graphic === thing.graphic || recipe.alsoGraphics?.includes(thing.graphic),
          ) ||
          (trade === 'Blacksmithy' && ALSO_SMITHS.has(thing.graphic)) ||
          (trade === 'Masonry' && ALSO_MASONS.has(thing.graphic)));
      if (!ofTrade) return 1152279; // You cannot re-forge that item with this tool.
      const material = thing.data['material'];
      if (
        !revamp()?.sortOf(thing) ||
        thing.data['crafted'] !== true ||
        (typeof material === 'string' && material !== '' && !material.includes('dragon')) ||
        thing.data['blessed'] === true ||
        thing.data['artifact'] === true ||
        // Nor what a transmogrification potion made (game/features/store-items/transmogrification.ts).
        thing.data['transmogrified'] === true ||
        thing.data['faction'] !== undefined ||
        use<{ isEnchanted?(thing: Thing): boolean }>('mysticism')?.isEnchanted?.(thing) === true ||
        magical(thing) ||
        !inPack(by, thing)
      )
        return 1152113; // You cannot reforge that item.
      return undefined;
    }

    const optionsOf = (by: Being, tool: Thing): Option[] => [
      ...(contextOf(by).options.get(tool.serial) ?? []),
    ];
    const mayChoose = (by: Being, option: (typeof OPTIONS)[number]): boolean =>
      by.skill('Imbuing') >= option.skill;

    function open(tool: Thing, thing: Thing, by: Being): void {
      const chosen = optionsOf(by, tool);
      const context = contextOf(by);
      optionsSheet({
        options: OPTIONS.map((option) => ({
          key: option.key,
          cliloc: option.cliloc,
          ready: optionReady(chosen, option.key) && mayChoose(by, option),
          on: chosen.includes(option.key),
        })),
        ...(chosen.includes('inspired') ? { prefix: menuName(context.prefix) } : {}),
        ...(chosen.includes('sublime') ? { suffix: menuName(context.suffix) } : {}),
        charges: chargesFor(chosen),
        uses: uses(tool),
      }).showThen(by, (answer) => answer && answered(tool, thing, by, answer.pressed));
    }
    const menuName = (name: number): number => NAMES[name - 1]?.menu ?? 1062648; // None Selected

    function answered(tool: Thing, thing: Thing, by: Being, pressed: ReforgePress): void {
      if (!tool.exists || !thing.exists || !inPack(by, tool)) return;
      const context = contextOf(by);
      const sort = revamp()?.sortOf(thing);
      const material = runicOf(tool)?.name ?? '';
      if (typeof pressed === 'object') {
        const option = OPTIONS.find((one) => one.key === pressed.option);
        let chosen = optionsOf(by, tool);
        if (option && optionReady(chosen, option.key) && mayChoose(by, option)) {
          if (chosen.includes(option.key)) chosen = withoutOption(chosen, option.key);
          else {
            chosen.push(option.key);
            // A name chosen that the options now bar is forgotten.
            if (sort && context.prefix && !nameOffered(context.prefix, sort, material, chosen))
              context.prefix = 0;
            if (sort && context.suffix && !nameOffered(context.suffix, sort, material, chosen))
              context.suffix = 0;
          }
          context.options.set(tool.serial, chosen);
        }
        return open(tool, thing, by);
      }
      if (pressed === 'prefix' || pressed === 'suffix')
        return names(tool, thing, by, pressed === 'prefix');
      // The help, and back to the options however it is closed.
      if (pressed === 'help') return void helpSheet().showThen(by, () => open(tool, thing, by));
      if (pressed !== 'reforge') return;
      const why = whyNot(by, tool, thing);
      if (why !== undefined) return by.tellCliloc(why);
      if (!nearForge(by)) return by.tellCliloc(1152334);
      const chosen = optionsOf(by, tool);
      const charges = chargesFor(chosen);
      if (uses(tool) < charges) return by.tell('Your runic tool has too few charges for that.');
      if (chosen.includes('inspired') && !context.prefix) return by.tellCliloc(1152287); // Re-forging failed. You did not choose a name! Please try again.
      if (chosen.includes('sublime') && !context.suffix) return by.tellCliloc(1152287);
      const made = reforge(thing, material, chosen, {
        prefix: context.prefix,
        suffix: context.suffix,
      });
      by.tellCliloc(1152286); // You re-forge the item!
      by.sound(0x665);
      const left = uses(tool) - charges;
      if (left <= 0) {
        tool.remove();
        by.tellCliloc(1044038); // You have worn out your tool!
      } else tool.set('uses', left);
      shard.emit('reforged', {
        ...engine.describe(by),
        serial: thing.serial,
        graphic: thing.graphic,
        material,
        options: chosen,
        prefix: NAMES[made.prefix - 1]?.name ?? null,
        suffix: NAMES[made.suffix - 1]?.name ?? null,
        budget: made.budget,
        charges,
      });
    }

    function names(tool: Thing, thing: Thing, by: Being, prefix: boolean): void {
      const context = contextOf(by);
      const chosen = optionsOf(by, tool);
      const sort = revamp()?.sortOf(thing);
      const material = runicOf(tool)?.name ?? '';
      const now = prefix ? context.prefix : context.suffix;
      namesSheet(
        NAMES.map((name, i) => ({
          cliloc: name.menu,
          offered: !!sort && nameOffered(i + 1, sort, material, chosen),
          on: now === i + 1,
        })),
      ).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (
          typeof pressed === 'object' &&
          sort &&
          nameOffered(pressed.name, sort, material, chosen)
        ) {
          if (prefix) context.prefix = pressed.name;
          else context.suffix = pressed.name;
        }
        if (answer && tool.exists && thing.exists) open(tool, thing, by);
      });
    }

    /** A name of the twelve for a chance name, by the generator's weights, not one of those barred nor `not`. */
    function chanceName(
      sort: LootSort,
      material: string,
      chosen: readonly Option[],
      budget: number,
      not: number,
    ): number {
      const table = nameWeights(sort === 'melee' || sort === 'ranged', budget > 600).filter(
        ([name, weight]) => weight > 0 && name !== not && nameOffered(name, sort, material, chosen),
      );
      let roll = between(
        1,
        Math.max(
          1,
          table.reduce((sum, [, weight]) => sum + weight, 0),
        ),
      );
      for (const [name, weight] of table) if ((roll -= weight) <= 0) return name;
      return 0;
    }

    function reforge(
      thing: Thing,
      material: string,
      options: readonly Option[],
      chosen: { prefix?: number; suffix?: number } = {},
    ): { prefix: number; suffix: number; budget: number } {
      const loot = revamp();
      const sort = loot?.sortOf(thing);
      if (!loot || !sort) return { prefix: 0, suffix: 0, budget: 0 };
      let budget = reforgeBudget(material, options);
      let prefix = 0;
      let suffix = 0;
      if (options.includes('grand')) {
        if (options.includes('inspired')) prefix = chosen.prefix ?? 0;
        else if (!options.includes('sublime')) {
          if (options.includes('exalted')) {
            prefix = chanceName(sort, material, options, budget, 0);
            suffix = chanceName(sort, material, options, budget, prefix);
          } else if (Math.random() < 0.5) prefix = chanceName(sort, material, options, budget, 0);
          else suffix = chanceName(sort, material, options, budget, 0);
        }
      }
      if (options.includes('exalted')) {
        if (options.includes('sublime')) suffix = chosen.suffix ?? 0;
        else {
          suffix = chanceName(sort, material, options, budget, prefix);
          budget = Math.min(800, budget + 50);
        }
      }
      // Half the time the names change places.
      if ((prefix || suffix) && Math.random() < 0.5) [prefix, suffix] = [suffix, prefix];
      const [least, most] = reforgeCount(material);
      const lasted = lastingOf(thing);
      loot.reforge(thing, {
        budget,
        count: between(least, most),
        prefix,
        suffix,
        row: materialRow(material),
        column: optionsColumn(options),
        powerful: options.includes('powerful'),
      });
      // What the options leave: Brittle, Cannot Be Repaired, its durability, and armour's colour.
      const properties = {
        ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
      };
      const armour = sort === 'armour' || sort === 'hat' || sort === 'shield';
      if (options.includes('structural')) {
        properties['brittle'] = 1;
        delete properties['durabilityBonus'];
        delete properties['selfRepair'];
        if (armour) thing.setHue(2500);
      }
      if (options.includes('fundamental')) {
        properties['noRepair'] = 1;
        delete properties['selfRepair'];
        if (armour && thing.hue === 0) thing.setHue(2500);
      }
      thing.set('properties', Object.keys(properties).length > 0 ? properties : undefined);
      relast(thing, lasted);
      const durability = reforgedDurability(options);
      if (durability > 0 && thing.arms) {
        thing.set('maxHits', durability);
        thing.set('hits', durability);
      }
      thing.set('itemPower', loot.weigh(thing, true).power);
      thing.set('reforged', true);
      return { prefix, suffix, budget };
    }

    provide('runic-reforging', { use: use_, whyNot, reforge } satisfies RunicReforging);
  },
  {
    about:
      "Runic Reforging, from High Seas' Publish 74: an artificer by a soul forge reforges a craftsman's plain thing with a runic tool, by the generator's budgets and names, with options that make it stronger, Brittle, unrepairable or named.",
    since: 'hs',
  },
);
