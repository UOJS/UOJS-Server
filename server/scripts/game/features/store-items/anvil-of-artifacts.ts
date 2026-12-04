import { item, system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { Sheet, facingSheet, previews, windowKind } from '../../_ui/index.ts';
import type { Addons } from '../../housing/addons.ts';
import type { Houses } from '../../housing/houses.ts';

/**
 * Endless Journey's Anvil of Artifacts (Publish 108's Ultima Store, to be had
 * from staff): "allows a player to set the value of all exceptional resist
 * bonuses provided when crafting an exceptional piece of armor" (1159466).
 *
 * - Its deed (anvil of artifacts, fifteen uses, 1060584) asks which way
 *   (1076170: South 1159443, East 1159444) and is placed as an add-on in a
 *   house its user owns or co-owns; chopped by the owner or its placer it
 *   is its deed again, with the uses left.
 * - Used by the house's owner or its placer, in the house (502092), it opens
 *   its window (1159437): the resistances the next exceptional piece of armour
 *   they make shall have (1159447), five for an exceptional piece made with a
 *   plain tool (1159451), which must come to fifteen and a point for every
 *   twenty of the maker's Arms Lore, and five for one made with a runic tool
 *   (1159450), which must come to six and as many more (1152355). OKAY spends
 *   a use and puts the maker under the buff: a magical aura (1159449), a
 *   glow about them.
 * - Under it, a piece of armour (not a shield) that may come out exceptional
 *   takes ten times its materials, and if it is exceptional it has the
 *   resistances chosen in place of random ones, and the buff is gone
 *   (game/crafting/crafting.ts). Used again meanwhile, the anvil shows the buff (1159446)
 *   with REMOVE, which ends it and gives the use back to the anvil if it is
 *   still there and within five tiles (1159440 and 1159448; otherwise 1159438,
 *   1159439).
 *
 * Mended from the reference: the totals are held to what they must equal
 * (the reference only capped each, the runic ones at the plain total), and
 * the Arms Lore that sets them is the same for the window and the check.
 *
 * Offered as "anvil-of-artifacts"; told: anvil-of-artifacts.set, .used.
 */

export interface AnvilOfArtifacts {
  useDeed(deed: Thing, by: Being): void;
  usePiece(piece: Thing, by: Being): void;
  tooltip(thing: Thing): readonly TooltipLine[];
  /** Asked by game/crafting/crafting.ts: whether someone is under the buff. */
  ready(by: Being): boolean;
  /** The resistances chosen for an exceptional piece (the runic table where `runic`), and the buff ended; nothing if there is none. */
  takeResists(by: Being, runic: boolean): Record<string, number> | undefined;
}

const KINDS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
const USES = 15; // Publish 108: "15 charges"
const REFUND_RANGE = 5;
const WINDOW = windowKind(0x7e80, import.meta.url, 'the Anvil of Artifacts'),
  FACING = windowKind(0x7e81, import.meta.url, "the Anvil of Artifacts' facing");
interface Buff {
  anvil: number;
  exceptional: Record<string, number>;
  runic: Record<string, number>;
}

/** The resistances of one of the anvil's two tables, by kind. */
type Resists = Readonly<Record<string, number>>;

/** The Anvil of Artifacts' deed: which way it faces. */
const facingOfAnvil = () =>
  facingSheet<'south' | 'east'>({
    look: 'direction',
    kind: FACING,
    title: 1076170, // Choose Direction
    facings: [
      { value: 'south', cliloc: 1159443 }, // Anvil of Artifacts (South)
      { value: 'east', cliloc: 1159444 }, // Anvil of Artifacts (East)
    ],
  });

/**
 * One of the anvil's two tables of five resistances: its title, the total
 * they must come to (where they are typed), and each kind's words beside a
 * box to type it in (`prefix` names the boxes) or its number.
 */
function resistTable<T>(
  sheet: Sheet<T>,
  y: number,
  title: number,
  total: number | undefined,
  values: Resists,
  prefix: string | undefined,
): void {
  sheet.cliloc(60, y, 125, 18, 1114513, { args: `#${title}`, color: 0x6b55 });
  if (total !== undefined)
    sheet.cliloc(60, y + 18, 125, 18, 1152355, { args: String(total), color: 0x6b55 }); // Total Must Equal ~1_VAL~
  KINDS.forEach((kind, i) => {
    const row = y + (total !== undefined ? 36 : 18) + 18 * i;
    sheet.cliloc(60, row, 125, 18, 1114514, { args: `#${1061158 + i}`, color: 0x6b45 });
    if (prefix) sheet.entry(187, row, 26, `${prefix}${kind}`, String(values[kind] ?? 0));
    else sheet.text(185, row, String(values[kind] ?? 0), 0x9c2);
  });
}

/** The anvil's set: the two tables to fill, each to its total (more with Arms Lore), and OKAY. */
function setSheet(view: {
  totals: { exceptional: number; runic: number };
  typed?: { exceptional: Resists; runic: Resists };
}): Sheet<'okay' | 'cancel'> {
  const sheet = new Sheet<'okay' | 'cancel'>({
    width: 410,
    height: 470,
    frame: 0,
    kind: WINDOW,
    at: [100, 100],
  })
    .panel(0, 0, 410, 470, 0x13be)
    .cliloc(5, 8, 400, 25, 1113302, { args: '#1159437', color: 0x7fff }) // Anvil of Artifacts
    .cliloc(10, 40, 390, 125, 1159447, 0x7fff)
    .button(281, 170, 'okay', [0xfb7, 0xfb8])
    .cliloc(316, 172, 88, 20, 1149935, 0x7fff) // OKAY
    .button(281, 320, 'cancel', [0xfb1, 0xfb3])
    .cliloc(316, 322, 88, 20, 1060051, 0x7fff); // CANCEL
  resistTable(sheet, 170, 1159451, view.totals.exceptional, view.typed?.exceptional ?? {}, 'e:');
  resistTable(sheet, 314, 1159450, view.totals.runic, view.typed?.runic ?? {}, 'r:');
  return sheet;
}

/** The buff in force: the two tables as they were set, and REMOVE (a charge back to the anvil, if near it). */
function buffSheet(buff: { exceptional: Resists; runic: Resists }): Sheet<'remove'> {
  const sheet = new Sheet<'remove'>({
    width: 410,
    height: 390,
    frame: 0,
    kind: WINDOW,
    at: [100, 100],
  })
    .panel(0, 0, 410, 390, 0x13be)
    .cliloc(5, 8, 400, 25, 1113302, { args: '#1159437', color: 0x7fff })
    .cliloc(10, 40, 390, 52, 1159446, 0x7fff) // *CAUTION* You are under the following EXCEPTIONAL ITEM buff...
    .button(281, 97, 'remove', [0xfb7, 0xfb8])
    .cliloc(316, 99, 88, 20, 1149968, 0x7fff); // REMOVE
  resistTable(sheet, 97, 1159451, undefined, buff.exceptional, undefined);
  resistTable(sheet, 223, 1159450, undefined, buff.runic, undefined);
  return sheet;
}

const SAMPLE_BUFF = {
  exceptional: { physical: 5, fire: 4, cold: 3, poison: 2, energy: 3 },
  runic: { physical: 2, fire: 1, cold: 1, poison: 1, energy: 2 },
};
previews(
  'anvil of artifacts',
  {
    facing: facingOfAnvil,
    'its set': () => setSheet({ totals: { exceptional: 17, runic: 8 } }),
    'set again': () => setSheet({ totals: { exceptional: 17, runic: 8 }, typed: SAMPLE_BUFF }),
    'the buff in force': () => buffSheet(SAMPLE_BUFF),
  },
  {
    description:
      "The Anvil of Artifacts: its deed's facing, the resistances an exceptional and a runic piece will have, and the buff in force.",
    file: import.meta.url,
  },
);

const anvilOfArtifacts = system(
  'anvil-of-artifacts',
  ({ engine, shard, provide, use }) => {
    const addons = (): Addons | undefined => use<Addons>('addons');
    const houses = (): Houses | undefined => use<Houses>('houses');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const buffOf = (by: Being): Buff | undefined =>
      by.saved['anvilOfArtifacts'] as Buff | undefined;
    const lore = (by: Being): number => Math.floor(by.baseSkill('Arms Lore') / 20);
    const totals = (by: Being): { exceptional: number; runic: number } => ({
      exceptional: 15 + lore(by),
      runic: 6 + lore(by),
    });
    const usesOf = (piece: Thing): number => Number(piece.data['uses'] ?? USES);
    const houseOf = (thing: Thing): number | undefined =>
      thing.spot && thing.map !== undefined
        ? engine.houseAt({ map: thing.map, ...thing.spot })?.serial
        : undefined;

    function useDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      facingOfAnvil().showThen(by, (answer) => {
        const graphic =
          answer?.pressed === 'south' ? 0xa108 : answer?.pressed === 'east' ? 0xa102 : 0;
        if (!graphic || !deed.exists || !inPack(deed, by)) return;
        by.pickThen(
          (picked) => {
            const spot = picked?.spot;
            if (!spot || !deed.exists || !inPack(deed, by)) return;
            const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
            const at = { map: by.map, x: spot.x, y: spot.y, z };
            const fit = addons()?.fitProblem(by, at, undefined, 0, true);
            if (!fit) return;
            if ('problem' in fit) return by.tellCliloc(fit.problem);
            const piece = shard.create('anvil of artifacts', at);
            if (!piece) return;
            piece.place(at);
            if (piece.graphic !== graphic) engine.setGraphic(piece, graphic);
            piece.set('uses', Number(deed.data['uses'] ?? USES));
            addons()?.adopt([piece], 'anvil of artifacts deed', fit.house, by, {
              answers: 'anvil-of-artifacts',
            });
            deed.remove();
          },
          undefined,
          { ground: true },
        );
      });
    }

    function usePiece(piece: Thing, by: Being): void {
      const house = houseOf(piece);
      if (
        house === undefined ||
        engine.houseAt(by)?.serial !== house ||
        !(by.isStaff || houses()?.owns(by, house) || addons()?.placedBy(piece) === by.serial)
      )
        return by.tellCliloc(502092); // You must be in your house to do this.
      const buff = buffOf(by);
      if (buff) return showBuff(piece, by, buff);
      if (usesOf(piece) <= 0) return;
      showSet(piece, by);
    }

    function showSet(piece: Thing, by: Being, typed?: Buff): void {
      const want = totals(by);
      setSheet({ totals: want, ...(typed ? { typed } : {}) }).showThen(by, (answer) => {
        if (answer?.pressed !== 'okay' || !piece.exists) return;
        const read = (prefix: string): Record<string, number> =>
          Object.fromEntries(
            KINDS.map((kind) => [
              kind,
              Math.max(0, Math.trunc(Number(answer.text[`${prefix}${kind}`] ?? 0)) || 0),
            ]),
          );
        const buff: Buff = { anvil: piece.serial, exceptional: read('e:'), runic: read('r:') };
        const sum = (values: Record<string, number>): number =>
          Object.values(values).reduce((a, b) => a + b, 0);
        // Each table must come to its total.
        if (sum(buff.exceptional) !== want.exceptional || sum(buff.runic) !== want.runic)
          return showSet(piece, by, buff);
        if (usesOf(piece) <= 0) return;
        piece.set('uses', usesOf(piece) - 1);
        by.save('anvilOfArtifacts', buff);
        by.tellCliloc(1159449); // A magical aura surrounds you and you feel that your next attempt to craft an exceptional piece of armor will have favorable bonus resists.
        engine.glow(by, 0x37c4, 1, 35, 580);
        engine.announce('anvil-of-artifacts.set', {
          ...engine.describe(by),
          anvil: piece.serial,
          exceptional: buff.exceptional,
          runic: buff.runic,
        });
      });
    }

    function showBuff(piece: Thing, by: Being, buff: Buff): void {
      buffSheet(buff).showThen(by, (answer) => {
        if (answer?.pressed !== 'remove' || !buffOf(by)) return;
        const anvil = shard.thing(buff.anvil);
        const at =
          anvil?.spot && anvil.map !== undefined ? { map: anvil.map, ...anvil.spot } : undefined;
        if (!anvil?.exists || !at)
          by.tellCliloc(1159438); // A charge could not be refunded ... you must use this charge.
        else if (at.map !== by.map || by.distanceTo(at) > REFUND_RANGE)
          by.tellCliloc(1159439); // ... because the item is not in range.
        else {
          anvil.set('uses', usesOf(anvil) + 1);
          by.save('anvilOfArtifacts', undefined);
          by.tellCliloc(1159440); // A charged has been refunded to your Anvil of Artifacts tool.
          by.tellCliloc(1159448); // The magical aura that surrounded you dissipates and you feel that your exceptional item resist chances have returned to normal.
        }
        void piece;
      });
    }

    function takeResists(by: Being, runic: boolean): Record<string, number> | undefined {
      const buff = buffOf(by);
      if (!buff) return undefined;
      by.save('anvilOfArtifacts', undefined);
      engine.announce('anvil-of-artifacts.used', { ...engine.describe(by), runic });
      return { ...(runic ? buff.runic : buff.exceptional) };
    }

    /** Chopped by its house's owner or its placer: its deed back with the uses left. */
    function chopped(by: Being, piece: Thing): void {
      const house = houseOf(piece);
      if (
        !by.isStaff &&
        !(house !== undefined && houses()?.owns(by, house)) &&
        addons()?.placedBy(piece) !== by.serial
      )
        return by.tellCliloc(1113134); // You can only redeed items in your own house!
      const uses = usesOf(piece);
      if (!addons()?.takeOff(piece)) return;
      by.give('anvil of artifacts deed', 1)?.set('uses', uses);
      by.tellCliloc(500461); // You destroy the item.
    }
    const falling = (pieces: readonly Thing[]): Record<string, unknown> | undefined =>
      pieces[0] ? { uses: usesOf(pieces[0]) } : undefined;

    const tooltip = (thing: Thing): readonly TooltipLine[] => [
      { cliloc: 1060584, args: String(usesOf(thing)) }, // uses remaining: ~1_val~
    ];

    provide('anvil-of-artifacts', {
      useDeed,
      usePiece,
      tooltip,
      ready: (by: Being) => buffOf(by) !== undefined,
      takeResists,
      chopped,
      falling,
    } satisfies AnvilOfArtifacts & Record<string, unknown>);
  },
  {
    about:
      "Endless Journey's Anvil of Artifacts (Publish 108's Ultima Store), to be had from staff: a house add-on that sets the resistances of its user's next exceptional piece of armour, for ten times its materials.",
    since: 'ej',
  },
);

const service = (thing: Thing): AnvilOfArtifacts | undefined =>
  thing.engine.service<AnvilOfArtifacts>('anvil-of-artifacts');

export default [
  anvilOfArtifacts,
  item('anvil of artifacts deed', {
    graphic: 0x14f0,
    since: 'ej',
    onCreate(deed) {
      deed.set('cliloc', 1125242); // anvil of artifacts
      deed.set('blessed', true);
      deed.set('uses', USES);
    },
    onUse: (deed, by) => service(deed)?.useDeed(deed, by),
    tooltip: (deed) => service(deed)?.tooltip(deed) ?? [],
  }),
  item('anvil of artifacts', {
    graphic: 0xa108,
    alsoGraphics: [0xa102],
    since: 'ej',
    onCreate: (piece) => piece.set('cliloc', 1159437), // Anvil of Artifacts
    onUse: (piece, by) => service(piece)?.usePiece(piece, by),
    tooltip: (piece) => service(piece)?.tooltip(piece) ?? [],
  }),
];
