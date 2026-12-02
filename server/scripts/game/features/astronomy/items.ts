import { item, type ItemScript, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { ORRERY_OFF, ORRERY_ON, TELESCOPE, UNCHARTED_HUE } from './_data.ts';
import type { Astronomy } from './index.ts';

/**
 * Endless Journey's astronomy (Publish 101), its things; what each does is
 * game/features/astronomy/index.ts's:
 *
 * - **The telescope** (1125284), a tinker's of the telescope recipe (465:
 *   95 to 196 Tinkering, 25 ingots, workable glass and sextant parts) or the
 *   21st anniversary's gift: locked down in a house and used from within two
 *   tiles by whoever its access level lets (its owner's, unless set), it
 *   shows the night sky at its right ascension and declination.
 * - **The star chart** (1158493), a cartographer's (a blank map, 0 to 60
 *   Cartography): "An Indecipherable Star Chart" (1158743) until it charts a
 *   constellation seen through a telescope; then it says who charted it and
 *   its name (1158500, 1158501), and is named from its window.
 * - **The brass orrery** (1125363), the 21st anniversary's other gift:
 *   "activated and deactivated by double clicking", locked down or not.
 * - **The constellation ledger** (1158520), Willebrord's record of every
 *   constellation discovered, and his **primer** (1158515, "Looking to the
 *   Heavens: A Primer on Britannian Astronomy"), which comes too with the
 *   anniversary's telescope.
 * - **The Astronomer title deed** (1155604, "Astronomer", 1158523), his
 *   reward for a discovery with the telescope recipe.
 *
 * A gift telescope or orrery is "From the personal study of" someone
 * (1158477).
 */

const astronomy = (thing: Thing): Astronomy | undefined =>
  thing.engine.service<Astronomy>('astronomy');

/** "From the personal study of ~1_NAME~", where it is from one. */
const study = (thing: Thing): TooltipLine[] =>
  typeof thing.data['study'] === 'string' ? [{ cliloc: 1158477, args: thing.data['study'] }] : [];

function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'ej',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

export default [
  named('personal telescope', TELESCOPE, 1125284, {
    alsoGraphics: [TELESCOPE + 1],
    onUse: (telescope, by) => astronomy(telescope)?.useTelescope(telescope, by),
    tooltip: study,
  }),
  named('star chart', 0xa1e4, 1158743, {
    alsoGraphics: [0xa1e5],
    onCreate: (chart) => chart.setHue(UNCHARTED_HUE),
    onUse: (chart, by) => astronomy(chart)?.readChart(chart, by),
    tooltip: (chart) => astronomy(chart)?.chartTooltip(chart) ?? [],
  }),
  named('brass orrery', ORRERY_OFF, 1125363, {
    alsoGraphics: [ORRERY_ON],
    onUse: (orrery, by) => astronomy(orrery)?.toggleOrrery(orrery, by),
    tooltip: study,
  }),
  named('constellation ledger', 0x0ff4, 1158520, {
    onUse: (ledger, by) => astronomy(ledger)?.showLedger(ledger, by),
  }),
  named('primer on britannian astronomy', 0x0ff0, 1158515, {
    hue: 298,
    onUse: (primer, by) => astronomy(primer)?.readPrimer(primer, by),
  }),
  named('astronomer title deed', 0x14f0, 1155604, {
    onUse: (deed, by) => astronomy(deed)?.useTitleDeed(deed, by),
    tooltip: () => [{ cliloc: 1114057, args: '#1158523' }], // ~1_val~: Astronomer
  }),
];
