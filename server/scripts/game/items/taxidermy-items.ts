import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Taxidermy } from './taxidermy.ts';

/**
 * The taxidermy kit and its trophy deeds (game/items/taxidermy.ts): the
 * kit, a trophy deed of a beast or a big fish, and from High Seas a fish
 * trophy deed of a rare fish, crab or lobster. What hangs on the wall says
 * who caught the fish, its weight and when.
 */
const taxidermy = (by: Being): Taxidermy | undefined => by.engine.service<Taxidermy>('taxidermy');

/** Who caught it and its weight, where it weighed twenty stones or more, and when. */
export function trophyLines(thing: Thing): TooltipLine[] {
  const lines: TooltipLine[] = [];
  const weight = Number(thing.data['fishWeight'] ?? 0);
  if (weight >= 20) {
    if (thing.data['fisher']) lines.push({ cliloc: 1070857, args: String(thing.data['fisher']) }); // Caught by ~1_fisherman~
    lines.push({ cliloc: 1070858, args: String(weight) }); // ~1_weight~ stones
  }
  const when = thing.data['caught'];
  if (typeof when === 'number')
    lines.push({ cliloc: 1042971, args: `[${new Date(when).toLocaleDateString('en-US')}]` });
  return lines;
}

export default [
  item('taxidermy kit', {
    name: 'a taxidermy kit',
    graphic: 0x1eba,
    onCreate: (thing) => thing.set('cliloc', 1041279),
    onUse: (thing, by) => taxidermy(by)?.useKit(thing, by),
  }),
  item('trophy deed', {
    name: 'a trophy deed',
    graphic: 0x14f0,
    onUse: (thing, by) => taxidermy(by)?.useDeed(thing, by),
    tooltip: trophyLines,
  }),
  item('fish trophy deed', {
    name: 'a fish trophy deed',
    graphic: 0x14f0,
    since: 'hs',
    onUse: (thing, by) => taxidermy(by)?.useDeed(thing, by),
    tooltip: trophyLines,
  }),
  // What hangs on the wall, in whatever look its trophy is.
  item('mounted trophy', {
    name: 'a trophy',
    graphic: 0x1e60,
    tooltip: trophyLines,
  }),
];
