import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The things of the Collector's quest (game/features/collector/index.ts).
 *
 * - Enchanted paints, Tomas O'Neerlan's: blessed, and kept in the pack while
 *   the quest lasts; used, they capture the image of a creature.
 * - A painted image of a creature, which shows its figurine when looked at
 *   from within two paces.
 * - A section of an obsidian statue, Elwood's reward: used on another in the
 *   pack, the two go together, a partially reconstructed statue until ten
 *   sections are one, a statue of someone (by chance its maker); a partial
 *   statue may be taken apart again from its menu.
 */
interface CollectorThings {
  usePaints(paints: Thing, by: Being): void;
  viewImage(image: Thing, by: Being): void;
  useObsidian(obsidian: Thing, by: Being): void;
}
const quest = (by: Being): CollectorThings | undefined =>
  by.engine.service<CollectorThings>('quest-collector');

const paints = item('enchanted paints', {
  graphic: 0x0fc1,
  since: 'aos',
  onCreate: (thing) => thing.set('blessed', true),
  onUse: (thing, by) => quest(by)?.usePaints(thing, by),
});

const paintedImage = item('painted image', {
  name: 'a painted image',
  graphic: 0x0ff3,
  hue: 0x8fd,
  since: 'aos',
  onUse: (thing, by) => quest(by)?.viewImage(thing, by),
});

const obsidian = item('obsidian', {
  name: 'a section of an obsidian statue', // 1055137
  graphic: 0x1ea7,
  alsoGraphics: [0x1f13, 0x12cb],
  hue: 0x497,
  since: 'aos',
  onUse: (thing, by) => quest(by)?.useObsidian(thing, by),
});

export default [paints, paintedImage, obsidian];
