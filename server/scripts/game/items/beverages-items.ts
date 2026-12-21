import { item, type ItemKind } from '@uojs/server/scripting';
import { DRINKS, VESSELS, WATER_BUTTS, type Beverages } from './beverages.ts';

/**
 * Bottles, jugs, mugs, goblets and pitchers, each graphic a kind named for
 * what it shows untouched ("pitcher of water", "bottle of ale", "goblet"),
 * so that a vendor's wares and the map's own are drink too. Used, each
 * drinks, pours or fills as game/items/beverages.ts says. And the barrel,
 * tub and bucket of water they are filled from.
 */
const beverages = (thing: {
  engine: { service<T extends object>(name: string): T | undefined };
}): Beverages | undefined => thing.engine.service<Beverages>('beverages');

const claimed = new Set<number>();
const groups: { key: string; graphics: number[] }[] = [];
const claim = (key: string, graphics: readonly number[]): void => {
  const fresh = graphics.filter((graphic) => !claimed.has(graphic));
  for (const graphic of fresh) claimed.add(graphic);
  if (fresh.length > 0) groups.push({ key, graphics: fresh });
};
for (const vessel of VESSELS) {
  const noun = vessel.name === 'glass mug' ? 'mug' : vessel.name;
  if (vessel.same) claim(vessel.name, vessel.same);
  if (vessel.emptyGraphics.length > 0)
    claim(vessel.name === 'glass mug' ? 'glass mug' : `empty ${vessel.name}`, vessel.emptyGraphics);
  for (const drink of [...(vessel.untouched ? [vessel.untouched] : []), ...DRINKS])
    claim(`${noun} of ${drink}`, vessel.full?.[drink] ?? []);
}

const kinds: ItemKind[] = groups.map(({ key, graphics }) =>
  item(key, {
    graphic: graphics[0]!,
    alsoGraphics: graphics.slice(1),
    everyOne: true,
    onUse: (thing, by) => beverages(thing)?.use(by, thing),
    onLook: (thing) => beverages(thing)?.nameOf(thing),
    tooltip: (thing) => beverages(thing)?.tooltip(thing),
  }),
);

/** A barrel, tub and bucket of water, for staff to put out: made full. */
const butts: ItemKind[] = WATER_BUTTS.map(({ kind, full, most }) =>
  item(kind, {
    graphic: full,
    since: 'ml',
    onCreate: (thing) => beverages(thing)?.setWater(thing, most),
  }),
);

export default [...kinds, ...butts];
