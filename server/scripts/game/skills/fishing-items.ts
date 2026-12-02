import { item, type Being, type Thing } from '@uojs/server/scripting';
import { BAIT_FOR, hookCondition } from './_sea-fish.ts';

/**
 * What fishing uses and brings up (game/skills/fishing.ts): the fishing
 * pole, the big fish and the four magic fish, the special fishing net, the
 * message in a bottle and the SOS inside it, and the sextant.
 */
interface FishingThings {
  begin(by: Being, pole: Thing): void;
  useNet(net: Thing, by: Being): void;
  openBottle(bottle: Thing, by: Being): void;
  readSos(sos: Thing, by: Being): void;
  eatMagicFish(fish: Thing, by: Being): void;
  sextant(by: Being): void;
}
const fishing = (by: Being): FishingThings | undefined =>
  by.engine.service<FishingThings>('fishing');

/** From High Seas a pole tells its hook and its condition, and what its bait attracts and how much is left (sea-fishing.ts). */
const HOOK_WORDS: Readonly<Record<string, number>> = {
  lava: 1150888,
  dredging: 1150890,
  'junk proof': 1150883,
};
const pole = item('fishing pole', {
  graphic: 0x0dc0,
  alsoGraphics: [0x0dbf],
  everyOne: true,
  onUse: (thing, by) => fishing(by)?.begin(by, thing),
  tooltip(thing) {
    if (!thing.engine.era.atLeast('hs')) return [];
    const lines: { cliloc: number; args?: string }[] = [];
    const hook = thing.data['hook'];
    if (typeof hook === 'string' && HOOK_WORDS[hook]) {
      lines.push({ cliloc: 1150885, args: `#${HOOK_WORDS[hook]}` }); // special hook: ~1_token~
      lines.push({
        cliloc: 1150889,
        args: `#${hookCondition(Number(thing.data['hookUses'] ?? 0))}`,
      }); // Hook condition: ~1_val~
    }
    const bait = BAIT_FOR.find((one) => one.key === thing.data['bait']);
    if (bait) {
      lines.push({ cliloc: 1116468, args: `#${bait.cliloc}` }); // baited to attract: ~1_val~
      lines.push({ cliloc: 1116466, args: String(Number(thing.data['baitUses'] ?? 0)) }); // amount: ~1_val~
    }
    return lines;
  },
});

/** A big fish: as heavy as it is, with who caught it. */
const bigFish = item('big fish', {
  name: 'a big fish',
  graphic: 0x09cc,
  onLook: (fish) =>
    `a big fish (${Number(fish.data['weight'] ?? 20)} stones${fish.data['fisher'] ? `, caught by ${String(fish.data['fisher'])}` : ''})`,
});

const eat = (thing: Thing, by: Being): void => fishing(by)?.eatMagicFish(thing, by);
const magicFish = [
  item('prized fish', { name: 'a prized fish', graphic: 0x0dd6, hue: 51, onUse: eat }),
  item('wondrous fish', { name: 'a wondrous fish', graphic: 0x0dd6, hue: 86, onUse: eat }),
  item('truly rare fish', { name: 'a truly rare fish', graphic: 0x0dd6, hue: 76, onUse: eat }),
  item('peculiar fish', { name: 'a highly peculiar fish', graphic: 0x0dd6, hue: 66, onUse: eat }),
];

/** The colours one special fishing net in a hundred has in place of its own; such a net draws up one or two more. */
const RARE_NET_HUES = [
  0x09b, 0x0cd, 0x0d3, 0x14d, 0x1dd, 0x1e9, 0x1f4, 0x373, 0x451, 0x47f, 0x489, 0x492, 0x4b5, 0x8aa,
];
const net = item('special fishing net', {
  name: 'a special fishing net',
  graphic: 0x0dca,
  hue: 0x8a0,
  onCreate(thing) {
    thing.set('weight', 15);
    if (Math.random() < 0.01)
      thing.setHue(RARE_NET_HUES[Math.floor(Math.random() * RARE_NET_HUES.length)]!);
  },
  onUse: (thing, by) => fishing(by)?.useNet(thing, by),
});
const bottle = item('message in a bottle', {
  name: 'a message in a bottle',
  graphic: 0x099f,
  onUse: (thing, by) => fishing(by)?.openBottle(thing, by),
});
const sos = item('sos', {
  name: 'a waterstained SOS',
  graphic: 0x14ee,
  alsoGraphics: [0x14ed],
  onUse: (thing, by) => fishing(by)?.readSos(thing, by),
});
const sextant = item('sextant', {
  graphic: 0x1057,
  alsoGraphics: [0x1058],
  everyOne: true,
  onUse: (_thing, by) => fishing(by)?.sextant(by),
});

export default [pole, bigFish, ...magicFish, net, bottle, sos, sextant];
