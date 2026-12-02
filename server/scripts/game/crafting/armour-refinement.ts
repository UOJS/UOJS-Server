import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import {
  AMALGAMATE,
  ARMOUR_TYPES,
  RAW_MATERIAL,
  RAW_NEEDED,
  REFINE_LEVELS,
  REFINE_SHOPKEEPERS,
  REFINE_TOWNS,
  REFINE_TRADES,
  bonusChangeChance,
  foundLevel,
  type ArmourType,
  type RefineKind,
  type RefineTrade,
} from '../items/_loot-revamp.ts';
import {
  COMPONENT_GRAPHIC,
  REFINEMENT_GRAPHIC,
  dressRefinement as dress,
} from './armour-refinement-items.ts';

/**
 * Armor Refinement, from High Seas' Publish 81 (16 April 2013): a way to
 * move a piece of armour's caps. A refinement "Reinforcing" raises the most
 * of a resistance a point and lowers that of Defense Chance Increase a
 * point; a "Deflecting" one the other way (uo.com: "These change only the
 * cap"). Each refinement of what someone wears counts: a resistance's most
 * is held between 65 and 75 (an elf's energy five more), Defense Chance
 * Increase's at most 70 (game/combat/combat-rules-aos.ts).
 *
 * - Components are found in treasure map chests (two rolls, more from the
 *   fifth level), in Felucca's smiths', tailors' and carpenters' shop
 *   containers, and three times in a champion's body, each a tenth of the
 *   time; they are of a trade's armour (a smith's ringmail, chainmail,
 *   plate, samurai plate, gargish plate or dragon; a tailor's studded
 *   leather, studded samurai, hide or bone; a carpenter's woodland or
 *   gargish stone), Reinforcing or Deflecting, and of a level: Defense (one
 *   change), Protection (one, with a chance of two), Hardening (two),
 *   Fortification (three) or Invulnerability (four), each above Defense with
 *   five in a hundred of one more.
 * - A grandmaster of the trade (Blacksmithy, Tailoring, Carpentry) makes a
 *   component into a refinement with twenty of its raw material: malleable
 *   alloy (from a blacksmith), leather braid (a tailor), a solvent flask (a
 *   carpenter), each 50 gold.
 * - Anyone may apply a refinement, at the trade's shop in its towns (an
 *   armor refiner's place: Britain or Cove for a smith's, Trinsic or Ocllo
 *   for a tailor's, Yew or Jhelom for a carpenter's), within twelve tiles of
 *   one of its shopkeepers: its window chooses which resistance each change
 *   is of (no two the same), and it goes onto a piece of its armour in the
 *   pack that does not let its wearer meditate, in place of any refinement
 *   before ("Re-refining overwrites the previous refinement").
 * - The refinement amalgamator (Publish 83; a Clean Up Britannia reward of
 *   10,000 points, the points system being part 9's) makes two Defense
 *   components one Protection, three Protection one Hardening, four
 *   Hardening one Fortification, five Fortification one Invulnerability.
 *
 * Told: `armour-refinement.crafted`, `.refined` and `.amalgamated`. Read in
 * the item read (`refined`) and set by staff with POST /api/items/loot
 * (`refine`).
 */

/** What a component or a refinement is: Reinforcing or Deflecting, of a trade's armour, of a level. */
export interface Refinement {
  kind: RefineKind;
  trade: RefineTrade;
  armour: ArmourType;
  level: number;
}

/** What this system offers under the name "armour-refinement". */
export interface ArmourRefinement {
  /** A component of a trade's armour at random, made into a container. */
  component(into: Thing, refinement?: Partial<Refinement>): Thing | undefined;
  /** Rolls so many times for a component in a container, each by the chance: true if one came. */
  roll(into: Thing, rolls: number, chance: number): boolean;
  /** Uses of the items (crafting/armour-refinement-items.ts). */
  craft(component: Thing, by: Being): void;
  open(refinement: Thing, by: Being): void;
  amalgamate(tool: Thing, by: Being): void;
  /** Whether a piece of armour may take a refinement of a type: its kind, and not meditable. */
  fits(armour: Thing, type: ArmourType): boolean;
  /** Sets a piece's refinement, by resistance (each a whole number, nothing to clear it): for staff. */
  set(armour: Thing, refined: Partial<Record<string, number>>): string | undefined;
  /** What a piece's refinement adds to each resistance's most. */
  refinedOf(armour: Thing): Record<string, number>;
}

/** The armour each type is, by graphic (both facings). */
const TYPE_GRAPHICS: Readonly<Record<ArmourType, readonly number[]>> = {
  'studded leather': [
    0x1c0c, 0x1c0d, 0x13dc, 0x13d4, 0x13db, 0x13e2, 0x13d5, 0x13dd, 0x13d6, 0x13da, 0x13e1,
  ],
  'studded samurai': [
    0x27c7, 0x278b, 0x277f, 0x279d, 0x27d2, 0x2812, 0x27d6, 0x27ca, 0x27e8, 0x281d,
  ],
  hide: [
    0x2b74, 0x316b, 0x2b79, 0x3170, 0x2b75, 0x316c, 0x2b76, 0x316d, 0x2b78, 0x316f, 0x2b77, 0x316e,
  ],
  bone: [0x144e, 0x1453, 0x144f, 0x1454, 0x1450, 0x1455, 0x1452, 0x1457],
  ringmail: [0x13ee, 0x13ef, 0x13ec, 0x13ed, 0x13eb, 0x13f2, 0x13f0, 0x13f1],
  chainmail: [0x13bf, 0x13c4, 0x13be, 0x13c3, 0x13bb, 0x13c0],
  platemail: [
    0x1c04, 0x1c05, 0x1410, 0x1417, 0x1415, 0x1416, 0x1414, 0x1418, 0x1413, 0x1411, 0x141a, 0x1412,
    0x140c, 0x1408, 0x140a, 0x140b, 0x140d, 0x1409,
  ],
  'samurai platemail': [
    0x2778, 0x2777, 0x2781, 0x2785, 0x277d, 0x278d, 0x2775, 0x2780, 0x2779, 0x2788, 0x2784, 0x2789,
    0x27c3, 0x27c2, 0x27cc, 0x27d0, 0x27c8, 0x27d8, 0x27c0, 0x27cb, 0x27c4, 0x27d3, 0x27cf, 0x27d4,
  ],
  'gargish platemail': [0x308, 0x30a, 0x30c, 0x30e, 0x307, 0x30d, 0x309, 0x30b],
  dragon: [0x2657, 0x2658, 0x2641, 0x2642, 0x2643, 0x2644, 0x2645, 0x2646, 0x2647, 0x2648],
  woodland: [0x2b6c, 0x3163, 0x2b67, 0x315e, 0x2b6a, 0x3161, 0x2b69, 0x3160, 0x2b6b, 0x3162],
  'gargish stone': [0x284, 0x286, 0x28a, 0x288, 0x283, 0x285, 0x289, 0x287],
};
const SKILL: Readonly<Record<RefineTrade, string>> = {
  blacksmith: 'Blacksmithy',
  tailor: 'Tailoring',
  carpenter: 'Carpentry',
};
const KINDS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
const RESIST_WORD: Readonly<Record<string, number>> = {
  physical: 1061158,
  fire: 1061159,
  cold: 1061160,
  poison: 1061161,
  energy: 1061162,
};
/** Leather and what is like it, which lets its wearer meditate: no refinement for it. */
const MEDITABLE = ['Cloth', 'Leather'];
/** The game's kind for the window, kept for players' client positions. */
const WINDOW = windowKind(0x7a11, import.meta.url, 'Refinement Crafting Options');

/** What the refinement's window shows: the refinement's name line, how many changes it makes, and the resistance chosen for each. */
interface RefineView {
  /** What fills the blanks of its name line (1153967). */
  name: string;
  changes: number;
  /** The resistance chosen for each change, by its key ('physical' ...), '' or nothing for none yet. */
  choices: readonly (string | undefined)[];
}

/** What its buttons stand for: a change to choose the resistance of, refining, and closing. */
type RefinePress = { choose: number } | 'refine' | 'close';

/**
 * Refinement Crafting Options, as the game's: a row for each change (its
 * button, CHOOSE RESIST #n and the one chosen), the count of modifications,
 * REFINE ITEM once each is chosen, and Close.
 */
function refinementSheet(view: RefineView): Sheet<RefinePress> {
  const sheet = new Sheet<RefinePress>({
    width: 400,
    height: 350,
    frame: 83,
    kind: WINDOW,
    at: [50, 50],
  })
    .cliloc(10, 10, 200, 20, 1154094, 0x2710) // Refinement Crafting Options
    .cliloc(10, 35, 380, 20, 1153967, { color: 0x2710, args: view.name });
  for (let i = 0; i < view.changes; i++) {
    const chosen = view.choices[i];
    sheet
      .button(15, 70 + i * 20, { choose: i }, [4005, 4007], { id: 100 + i })
      .cliloc(55, 70 + i * 20, 150, 16, 1154097 + i, 0x7fff) // CHOOSE RESIST #1
      .cliloc(230, 70 + i * 20, 150, 16, chosen ? RESIST_WORD[chosen]! : 1062648, 0x7fff); // None Selected
  }
  const ready =
    view.choices.length >= view.changes && view.choices.slice(0, view.changes).every(Boolean);
  const y = 70 + view.changes * 20 + 50;
  sheet
    .cliloc(10, y, 150, 16, 1154106, 0x7fe0) // MODIFICATIONS:
    .text(170, y, String(view.changes), 0x35);
  if (ready)
    sheet
      .cliloc(230, y, 150, 16, 1154105, 0x7fff) // REFINE ITEM
      .button(360, y, 'refine', [4014, 4016], { id: 1 });
  else sheet.cliloc(230, y, 150, 16, 1154108, 0x7fff); // SELECT RESISTS
  return sheet
    .button(10, 320, 'close', [4017, 4019], { id: 0 })
    .cliloc(50, 320, 100, 16, 3002084, 0x7fff); // Close
}

/** A sample name line: a Reinforcing Hardening refinement of platemail. */
const SAMPLE_NAME = '#1153971\t#1153975\t#1153945';

previews(
  'armour refinement',
  {
    'none chosen': {
      draw: () => refinementSheet({ name: SAMPLE_NAME, changes: 2, choices: [] }),
      leads: (pressed) => (typeof pressed === 'object' ? 'one chosen' : undefined),
    },
    'one chosen': {
      draw: () => refinementSheet({ name: SAMPLE_NAME, changes: 2, choices: ['physical'] }),
      leads: (pressed) => (typeof pressed === 'object' ? 'ready' : undefined),
    },
    ready: () => refinementSheet({ name: SAMPLE_NAME, changes: 2, choices: ['physical', 'fire'] }),
    'five changes': () =>
      refinementSheet({
        name: SAMPLE_NAME,
        changes: 5,
        choices: ['physical', 'fire', 'cold', 'poison', 'energy'],
      }),
  },
  {
    description:
      "High Seas' Armor Refinement: which resistance each change of a refinement is of, at the trade's shop.",
    file: import.meta.url,
  },
);

export default system(
  'armour-refinement',
  ({ engine, shard, provide, onDeath }) => {
    const random = (n: number): number => Math.floor(Math.random() * n);
    const record = (thing: Thing): Refinement | undefined => {
      const kept = thing.data['refinement'];
      return kept && typeof kept === 'object' ? (kept as Refinement) : undefined;
    };
    const inPack = (by: Being, thing: Thing): boolean => !!by.pack && thing.isWithin(by.pack);

    function component(into: Thing, wanted: Partial<Refinement> = {}): Thing | undefined {
      const kind = wanted.kind ?? (random(2) === 0 ? 'reinforcing' : 'deflecting');
      const trade = wanted.trade ?? REFINE_TRADES[random(3)]!;
      const types = ARMOUR_TYPES.filter((type) => type.trade === trade);
      const armour = wanted.armour ?? types[random(types.length)]!.name;
      const level = wanted.level ?? foundLevel(Math.random());
      const made = into.add('refinement component', 1, { apart: true });
      if (!made) return undefined;
      engine.setGraphic(made, COMPONENT_GRAPHIC[kind][trade]);
      dress(made, { kind, trade, armour, level }, false);
      return made;
    }
    function roll(into: Thing, rolls: number, chance: number): boolean {
      for (let i = 0; i < rolls; i++)
        if (Math.random() <= chance) {
          component(into);
          return true;
        }
      return false;
    }

    // A champion's body: three rolls of a tenth (as the game has it from Stygian Abyss's champions, given here from Publish 81).
    onDeath((victim) => {
      // (A death that is only a change of form gives nothing.)
      if (victim.isPlayer || victim.noKillAwards || victim.data['championOf'] === undefined) return;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y })
        .filter((thing) => thing.graphic === 0x2006)
        .sort((a, b) => b.serial - a.serial)[0];
      if (body) roll(body, 3, 0.1);
    });

    /** Whether someone stands at a trade's refining place: in its towns, within twelve tiles of one of its shopkeepers. */
    function atShop(by: Being, trade: RefineTrade): boolean {
      const town = engine.placeAt({ map: by.map, x: by.x, y: by.y })?.name;
      if (!town || !REFINE_TOWNS[trade].includes(town)) return false;
      return by
        .nearby(12)
        .some((one) => !one.isPlayer && REFINE_SHOPKEEPERS[trade].includes(one.kind));
    }
    /** The client's words for one away from the place: two of its own for each trade. */
    const notAtShop = (trade: RefineTrade): number =>
      ({
        blacksmith: [1154012, 1154009],
        tailor: [1154011, 1154008],
        carpenter: [1154013, 1154010],
      })[trade][random(2)]!;

    function craft(thing: Thing, by: Being): void {
      const refinement = record(thing);
      if (!refinement) return;
      if (!inPack(by, thing)) return by.tellCliloc(1054107); // This item must be in your backpack.
      const skill = SKILL[refinement.trade];
      if (by.skill(skill) < 100) return by.tellCliloc(1153981, undefined, { args: skill }); // Only a Grandmaster ~1_PROFESSION~ would know what to do with this.
      const raw = RAW_MATERIAL[refinement.trade];
      if (count(by, raw) < RAW_NEEDED) return by.tellCliloc(1153978); // You lack the required quantity of raw materials to craft the Armor Refinement.
      spend(by, raw, RAW_NEEDED);
      const made = by.give('armour refinement', 1);
      if (!made) return;
      engine.setGraphic(made, REFINEMENT_GRAPHIC[refinement.trade]);
      dress(made, refinement, true);
      // How many changes it makes: its level's, perhaps one more, chosen once.
      const changes =
        REFINE_LEVELS[refinement.level]!.changes +
        (random(100) < bonusChangeChance(refinement.level) ? 1 : 0);
      made.set('changes', Math.min(5, changes));
      made.set('choices', []);
      by.tellCliloc(1153979, by); // *You carefully and skillfully craft an Armor Refinement*
      thing.consume(1);
      shard.emit('crafted', { ...engine.describe(by), refinement, changes });
    }

    function piles(by: Being, kind: string): Thing[] {
      const found: Thing[] = [];
      const look = (container: Thing): void => {
        for (const thing of container.contents()) {
          if (thing.kind === kind) found.push(thing);
          else if (thing.isContainer) look(thing);
        }
      };
      if (by.pack) look(by.pack);
      return found;
    }
    const count = (by: Being, kind: string): number =>
      piles(by, kind).reduce((sum, pile) => sum + pile.amount, 0);
    function spend(by: Being, kind: string, amount: number): void {
      for (const pile of piles(by, kind)) {
        if (amount <= 0) return;
        const taken = Math.min(amount, pile.amount);
        pile.consume(taken);
        amount -= taken;
      }
    }

    const choicesOf = (thing: Thing): string[] => {
      const kept = thing.data['choices'];
      return Array.isArray(kept) ? kept.map(String) : [];
    };

    function open(thing: Thing, by: Being): void {
      const refinement = record(thing);
      if (!refinement) return;
      if (!inPack(by, thing)) return by.tellCliloc(1054107); // This item must be in your backpack.
      if (!atShop(by, refinement.trade)) return by.tellCliloc(notAtShop(refinement.trade));
      refinementSheet({
        name: (thing.data['nameLine'] as { args?: string } | undefined)?.args ?? '',
        changes: Math.max(1, Number(thing.data['changes'] ?? 1)),
        choices: choicesOf(thing),
      }).showThen(by, (answer) => answer && answered(thing, by, answer.pressed));
    }

    function answered(thing: Thing, by: Being, pressed: RefinePress): void {
      if (!thing.exists) return;
      const refinement = record(thing);
      if (!refinement) return;
      if (typeof pressed === 'object') {
        const at = pressed.choose;
        const choices = choicesOf(thing);
        const old = choices[at];
        // A slot not yet chosen takes the first resistance no other has; a chosen one the next round.
        const next = old
          ? KINDS[(KINDS.indexOf(old as (typeof KINDS)[number]) + 1) % 5]!
          : (KINDS.find((kind) => !choices.includes(kind)) ?? 'physical');
        // No two the same: the one that had it takes the old one's place.
        const other = choices.findIndex((one, i) => i !== at && one === next);
        if (other >= 0) choices[other] = old ?? '';
        choices[at] = next;
        thing.set('choices', choices);
        return open(thing, by);
      }
      if (pressed !== 'refine') return;
      by.tellCliloc(1153985); // Target the armor you wish to apply this Refinement.
      by.pickThen(
        (picked) => {
          const armour = picked?.thing;
          if (!thing.exists) return;
          if (!armour || armour.arms?.armour === undefined || armour.arms.weapon)
            return by.tellCliloc(1153991); // You can only refine non-medable armor.
          if (!inPack(by, armour)) return by.tellCliloc(1054107); // This item must be in your backpack.
          const props = armour.data['properties'] as Record<string, unknown> | undefined;
          if (props?.['mageArmour']) return by.tellCliloc(1153986); // You cannot refine this piece of armor!
          if (!fits(armour, refinement.armour)) return by.tellCliloc(1153987); // The type of armor you have selected is not compatible with this Refinement Tool.
          if (!atShop(by, refinement.trade)) return by.tellCliloc(notAtShop(refinement.trade));
          const changes = Math.max(1, Number(thing.data['changes'] ?? 1));
          const value = refinement.kind === 'reinforcing' ? 1 : -1;
          const refined: Record<string, number> = {};
          for (const kind of choicesOf(thing).slice(0, changes))
            if (kind) refined[kind] = (refined[kind] ?? 0) + value;
          armour.set('refined', refined);
          by.tellCliloc(1153980, by); // *You carefully apply the Refinement to the armor*
          thing.remove();
          shard.emit('refined', {
            ...engine.describe(by),
            serial: armour.serial,
            graphic: armour.graphic,
            refined,
          });
        },
        undefined,
        { ground: false },
      );
    }

    function fits(armour: Thing, type: ArmourType): boolean {
      if (MEDITABLE.includes(engine.armourMaterial(armour.graphic) ?? '')) return false;
      return TYPE_GRAPHICS[type].includes(armour.graphic);
    }

    function amalgamate(tool: Thing, by: Being): void {
      if (!inPack(by, tool)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
      const taken: number[] = [];
      let first: Thing | undefined;
      const next = (): void => {
        by.tellCliloc(1154351); // Target the refinement you wish to combine.
        by.pickThen(
          (picked) => {
            const thing = picked?.thing;
            const of = thing ? record(thing) : undefined;
            if (!thing || !of || thing.kind !== 'refinement component')
              return by.tellCliloc(1154457); // This is not a refinement.
            if (!inPack(by, thing)) return by.tellCliloc(1060640);
            if (!first) {
              if (of.level >= 4) return by.tellCliloc(1154353); // You can't upgrade this refinement.
              first = thing;
              return next();
            }
            const base = record(first);
            if (
              !base ||
              thing.serial === first.serial ||
              taken.includes(thing.serial) ||
              of.kind !== base.kind ||
              of.trade !== base.trade ||
              of.armour !== base.armour ||
              of.level !== base.level
            )
              return by.tellCliloc(1154354); // This refinement does not match the type currently being combined.
            taken.push(thing.serial);
            const needed = AMALGAMATE[base.level]! - 1;
            const still = taken.filter((serial) => {
              const one = shard.thing(serial);
              return one?.exists && inPack(by, one);
            });
            if (still.length >= needed) {
              for (const serial of still) shard.thing(serial)?.remove();
              dress(first, { ...base, level: base.level + 1 }, false);
              by.tellCliloc(1154352); // You've completed the amalgamation and received an upgraded version of your refinement.
              shard.emit('amalgamated', {
                ...engine.describe(by),
                serial: first.serial,
                level: REFINE_LEVELS[base.level + 1]!.name,
              });
              return;
            }
            by.tellCliloc(1154360); // You place the refinement into the amalgamator.
            next();
          },
          undefined,
          { ground: false },
        );
      };
      next();
    }

    function refinedOf(armour: Thing): Record<string, number> {
      const kept = armour.data['refined'];
      const found: Record<string, number> = {};
      if (kept && typeof kept === 'object')
        for (const [kind, value] of Object.entries(kept as Record<string, unknown>))
          if (typeof value === 'number' && value !== 0) found[kind] = value;
      return found;
    }
    function set(armour: Thing, refined: Partial<Record<string, number>>): string | undefined {
      if (armour.arms?.armour === undefined || armour.arms.weapon)
        return 'Only armour may be refined.';
      const clean: Record<string, number> = {};
      for (const [kind, value] of Object.entries(refined)) {
        if (!(KINDS as readonly string[]).includes(kind))
          return `There is no resistance "${kind}".`;
        if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > 5)
          return 'Each refinement is a whole number from -5 to 5.';
        if (value !== 0) clean[kind] = value;
      }
      if (Object.values(clean).reduce((sum, n) => sum + Math.abs(n), 0) > 5)
        return 'A refinement makes five changes at the most.';
      armour.set('refined', Object.keys(clean).length > 0 ? clean : undefined);
      return undefined;
    }

    provide('armour-refinement', {
      component,
      roll,
      craft,
      open,
      amalgamate,
      fits,
      set,
      refinedOf,
    } satisfies ArmourRefinement);
  },
  {
    about:
      "Armor Refinement, from High Seas' Publish 81: components found in treasure, shops' containers and champions, made into refinements by grandmaster crafters, that move a piece of armour's resistance and defence caps; and Publish 83's refinement amalgamator.",
    since: 'hs',
  },
);
