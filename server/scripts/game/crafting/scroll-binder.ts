import { item, type Being, type Thing } from '@uojs/server/scripting';
import { confirm, confirmSheet, previews, windowKind, type ConfirmOptions } from '../_ui/index.ts';

/**
 * Stygian Abyss's scroll binder (1113135), a scribe's, of wood pulp
 * (crafting.ts): it binds lower scrolls into the next higher one (Publish 60:
 * "Allows lower level Powerscrolls, Stat Scrolls, and Scrolls of
 * Transcendence into their next higher level versions"). It is cursed.
 *
 * Used from the pack on a scroll in the pack, an empty binder takes the scroll
 * and is a binder of its sort from then on; each scroll that matches it
 * (1113143 for one that does not) is bound in, used up:
 * - scrolls of power of one skill and value: eight of 105 make one of 110,
 *   twelve of 110 one of 115, ten of 115 one of 120;
 * - stat scrolls of one value: six of +5 (230) make one of +10, eight of +10
 *   one of +15, eight of +15 one of +20, five of +20 one of +25;
 * - scrolls of transcendence of one skill: their points are added up to 2.0,
 *   or past it to 5.0, and give a scroll of that many. One that would bind
 *   it past 5.0 is asked about first (1113147): the points over are lost.
 * The highest of a sort (120, +25, 5.0) is never bound (1113144). A binder
 * used on another of the same sort pours its scrolls into it, and what is
 * over the upgrade is kept in the other. Its tooltip says how far it has got.
 *
 * Its data: `binds` ('power', 'stat' or 'transcendence'), `skill`, `value`
 * (the scrolls' value), `needed` and `has`.
 */

type Sort = 'power' | 'stat' | 'transcendence';

/** How many scrolls of power, or stat scrolls, of each value make the next. */
const POWER_NEEDED: Readonly<Record<number, number>> = { 105: 8, 110: 12, 115: 10 };
const STAT_NEEDED: Readonly<Record<number, number>> = { 230: 6, 235: 8, 240: 8, 245: 5 };
const tenths = (points: number): number => Math.round(points * 10) / 10;

const sortOf = (scroll: Thing): Sort | undefined =>
  scroll.kind === 'power scroll'
    ? 'power'
    : scroll.kind === 'stat cap scroll'
      ? 'stat'
      : scroll.kind === 'scroll of transcendence'
        ? 'transcendence'
        : undefined;

const binds = (binder: Thing): Sort | undefined => binder.data['binds'] as Sort | undefined;
const skillOf = (thing: Thing): string => String(thing.data['skill'] ?? '');
const valueOf = (thing: Thing): number => Number(thing.data['value'] ?? 0);
const hasOf = (binder: Thing): number => Number(binder.data['has'] ?? 0);
const neededOf = (binder: Thing): number => Number(binder.data['needed'] ?? 0);

/** The question before a scroll of transcendence is bound past the cap of 5. */
const EXCEED_CAP: ConfirmOptions = {
  title: { cliloc: 1113146 }, // Binding Scrolls of Transcendence
  text: { cliloc: 1113147 }, // Binding this SoT will exceed the cap of 5, some points will be lost. Proceed?
  kind: windowKind(0x7dc1, import.meta.url, 'binding past the cap'),
};

previews(
  'scroll binder',
  { 'past the cap': () => confirmSheet(EXCEED_CAP) },
  {
    description:
      "Stygian Abyss's scroll binder: the question before a scroll of transcendence is bound past 5.0.",
    file: import.meta.url,
  },
);

/** The upgraded scroll, into the pack (or at its owner's feet). */
function give(by: Being, kind: string, data: Record<string, unknown>): void {
  const made = by.give(kind) ?? by.drop(kind);
  for (const [key, value] of Object.entries(data)) made?.set(key, value);
  by.tellCliloc(1113145); // You've completed your binding and received an upgraded version of your scroll!
}

/** The scroll of a sort one step up from a binder's. */
function upgrade(by: Being, binder: Thing): void {
  const sort = binds(binder);
  if (sort === 'power')
    give(by, 'power scroll', { skill: skillOf(binder), value: valueOf(binder) + 5 });
  else if (sort === 'stat') give(by, 'stat cap scroll', { value: valueOf(binder) + 5 });
  else give(by, 'scroll of transcendence', { skill: skillOf(binder), value: neededOf(binder) });
}

/** An empty binder takes its first scroll, and its sort from it. */
function begin(by: Being, binder: Thing, scroll: Thing): void {
  const sort = sortOf(scroll);
  if (!sort) return by.tellCliloc(1113142); // You may only bind powerscrolls, stats scrolls or scrolls of transcendence.
  const value = valueOf(scroll);
  if (sort === 'transcendence') {
    if (tenths(value) >= 5) return by.tellCliloc(1113144); // This scroll is already the highest of its type and cannot be bound.
    binder.set('binds', sort);
    binder.set('skill', skillOf(scroll));
    binder.set('has', tenths(value));
    binder.set('needed', tenths(value) >= 2 ? 5 : 2);
    scroll.consume(1);
    return;
  }
  const needed = (sort === 'power' ? POWER_NEEDED : STAT_NEEDED)[value];
  if (needed === undefined) return by.tellCliloc(1113144); // This scroll is already the highest of its type and cannot be bound.
  binder.set('binds', sort);
  if (sort === 'power') binder.set('skill', skillOf(scroll));
  binder.set('value', value);
  binder.set('needed', needed);
  binder.set('has', 1);
  scroll.consume(1);
}

/** Whether a scroll or another binder is of the very sort a binder binds. */
function matches(binder: Thing, other: Thing, sort: Sort): boolean {
  if (sort !== 'stat' && skillOf(other) !== skillOf(binder)) return false;
  return sort === 'transcendence' || valueOf(other) === valueOf(binder);
}

async function bindScroll(by: Being, binder: Thing, scroll: Thing, sort: Sort): Promise<void> {
  if (sortOf(scroll) !== sort || !matches(binder, scroll, sort)) return by.tellCliloc(1113143); // This scroll does not match the type currently being bound.
  if (sort !== 'transcendence') {
    const has = hasOf(binder) + 1;
    scroll.consume(1);
    if (has >= neededOf(binder)) {
      upgrade(by, binder);
      return binder.remove();
    }
    return binder.set('has', has);
  }
  const value = tenths(valueOf(scroll));
  if (value >= 5) return by.tellCliloc(1113144); // This scroll is already the highest of its type and cannot be bound.
  const total = tenths(hasOf(binder) + value);
  const needed = total > 2 ? 5 : neededOf(binder);
  binder.set('needed', needed);
  if (total > needed) {
    const agreed = await confirm(by, EXCEED_CAP);
    // Both must still be theirs: a scroll handed away while the question stood is not bound.
    const held = (thing: Thing): boolean =>
      thing.exists && !!by.pack && thing.isWithin(by.pack) && !by.gone;
    if (!agreed || !held(binder) || !held(scroll)) return;
  }
  scroll.consume(1);
  if (total >= needed) {
    upgrade(by, binder);
    return binder.remove();
  }
  binder.set('has', total);
}

/** One binder poured into another of its sort: what is over the upgrade stays in the other. */
function pour(by: Being, binder: Thing, other: Thing, sort: Sort): void {
  if (binds(other) !== sort || !matches(binder, other, sort)) return by.tellCliloc(1113143); // This scroll does not match the type currently being bound.
  const total = tenths(hasOf(binder) + hasOf(other));
  if (sort === 'transcendence' && total > 2) binder.set('needed', 5);
  const needed = neededOf(binder);
  if (total < needed) {
    binder.set('has', total);
    return other.remove();
  }
  upgrade(by, binder);
  binder.remove();
  const rest = tenths(total - needed);
  if (rest > 0) other.set('has', rest);
  else other.remove();
}

function useBinder(binder: Thing, by: Being): void {
  const inPack = (thing: Thing): boolean => !!by.pack && thing.exists && thing.isWithin(by.pack);
  if (!inPack(binder)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  const sort = binds(binder);
  by.tellCliloc(
    sort === 'power'
      ? 1113138 // Target the powerscroll you wish to bind.
      : sort === 'stat'
        ? 1113140 // Target the stats scroll you wish to bind.
        : sort === 'transcendence'
          ? 1113139 // Target the scroll of transcendence you wish to bind.
          : 1113141, // Target the scroll you wish to bind.
  );
  by.pickThen((picked) => {
    const target = picked?.thing;
    if (!target || !inPack(binder)) return;
    if (!inPack(target)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
    if (target.serial === binder.serial) return;
    if (!sort) return begin(by, binder, target);
    if (target.kind === 'scroll binder') return pour(by, binder, target, sort);
    void bindScroll(by, binder, target, sort);
  });
}

export default item('scroll binder', {
  graphic: 0x14f0,
  hue: 1636,
  since: 'sa',
  onCreate(binder) {
    binder.set('cliloc', 1113135); // Scroll Binder
    binder.set('cursed', true);
    binder.set('weight', 1);
  },
  onUse: useBinder,
  tooltip(binder) {
    const sort = binds(binder);
    // (Its cursed line is put where the game says it, by the tooltips: game/items/tooltips.ts.)
    const lines: { cliloc: number; args?: string }[] = [];
    if (sort === 'power')
      lines.push({
        cliloc: 1113149, // ~1_bonus~ ~2_type~: ~3_given~/~4_needed~
        args: `${valueOf(binder)}\t${skillOf(binder)}\t${hasOf(binder)}\t${neededOf(binder)}`,
      } as { cliloc: number; args?: string });
    else if (sort === 'stat')
      lines.push({
        cliloc: 1113149,
        args: `+${valueOf(binder) - 225}\t#1049477\t${hasOf(binder)}\t${neededOf(binder)}`,
      } as { cliloc: number; args?: string });
    else if (sort === 'transcendence')
      lines.push({
        // ~1_type~ transcendence: ~2_given~/2.0, or /5.0
        cliloc: neededOf(binder) === 2 ? 1113148 : 1113620,
        args: `${skillOf(binder)}\t${tenths(hasOf(binder))}`,
      } as { cliloc: number; args?: string });
    return lines;
  },
});
