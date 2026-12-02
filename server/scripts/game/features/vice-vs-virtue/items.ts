import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import {
  BANNER_KINDS,
  POTIONS,
  TRAPS,
  VICE_HUE,
  VIRTUE_HUE,
  type PotionKind,
  type TrapKind,
} from './_data.ts';
import { pictureWindow, previews, windowKind } from '../../_ui/index.ts';

/**
 * Vice vs Virtue's things, from High Seas (Publish 86; game/features/vice-vs-virtue/index.ts
 * says what each does, and is asked for it): the battle's sigil and traps,
 * a turret, and what the Silver Traders give: potions and their kegs, the
 * Essence of Courage, the war steeds' statuettes, Vice's and Virtue's hair
 * dye and robes, trap kits, cannon turret plans, mana spikes, the Forged
 * Royal Pardon, the morph earrings and the banners. Each says "VvV Item"
 * (1154937) as the system marks it.
 */

interface Hooks {
  useKeg(thing: Thing, by: Being): void;
  drink(thing: Thing, by: Being): void;
  useTrapKit(thing: Thing, by: Being): void;
  useTurretPlans(thing: Thing, by: Being): void;
  useManaSpike(thing: Thing, by: Being): void;
  useStatuette(thing: Thing, by: Being): void;
  usePardon(thing: Thing, by: Being): void;
  useHairDye(thing: Thing, by: Being): void;
  useSigil(thing: Thing, by: Being): void;
}
const vvv = (by: Being): Hooks | undefined => by.engine.service<Hooks>('vvv');

const sigil = item('vvv sigil', {
  graphic: 0x99c7,
  hue: 2721,
  since: 'hs',
  onLook: () => ({ cliloc: 1123391 }), // Sigil
  onUse: (thing, by) => vvv(by)?.useSigil(thing, by),
});

const trap = item('vvv trap', {
  graphic: 8600,
  since: 'hs',
  onLook: (thing) => ({
    cliloc: TRAPS[thing.data['trap'] as TrapKind]?.name ?? 1154944,
  }),
});

const turret = item('vvv cannon turret', {
  graphic: 16920,
  since: 'hs',
  onLook: () => ({ cliloc: 1155503 }),
  tooltip: (thing) => [{ cliloc: 1155506, args: String(thing.data['shots'] ?? 0) }], // Shots Remaining: ~1_VAL~
});

const keg = item('vvv potion keg', {
  graphic: 6870,
  since: 'hs',
  onCreate: (thing) => thing.set('charges', 10),
  // A Batch of ~1_ITEMS~
  onLook: (thing) => ({
    cliloc: 1155535,
    args: `#${POTIONS[thing.data['potion'] as PotionKind]?.cliloc ?? 1155543}`,
  }),
  onUse: (thing, by) => vvv(by)?.useKeg(thing, by),
});

const potions: ItemKind[] = (Object.keys(POTIONS) as PotionKind[]).map((kind) =>
  item(`${kind} potion`, {
    graphic: 3849,
    hue: POTIONS[kind].hue,
    since: 'hs',
    onCreate: (thing) => thing.set('potion', kind),
    onLook: () => ({ cliloc: POTIONS[kind].cliloc }),
    onUse: (thing, by) => vvv(by)?.drink(thing, by),
  }),
);

const essence = item('essence of courage', {
  graphic: 3838,
  hue: 2718,
  since: 'hs',
  onLook: () => ({ cliloc: 1155554 }), // Essence of Courage
});

const statuette = item('vvv steed statuette', {
  graphic: 8484,
  hue: VIRTUE_HUE,
  since: 'hs',
  onLook: (thing) => ({ cliloc: thing.data['steed'] === 'ostard' ? 1155546 : 1155545 }), // War Ostard / War Horse
  onUse: (thing, by) => {
    if (thing.data['steed'] === 'ostard' && thing.graphic !== 8501)
      by.engine.setGraphic(thing, 8501);
    vvv(by)?.useStatuette(thing, by);
  },
});

const hairDye = item('vvv hair dye', {
  graphic: 3838,
  hue: VIRTUE_HUE,
  since: 'hs',
  onLook: (thing) => ({ cliloc: thing.hue === VICE_HUE ? 1155539 : 1155538 }),
  onUse: (thing, by) => vvv(by)?.useHairDye(thing, by),
});

const trapKit = item('vvv trap kit', {
  graphic: 7866,
  since: 'hs',
  onLook: (thing) => ({ cliloc: TRAPS[thing.data['trap'] as TrapKind]?.cliloc ?? 1154944 }),
  onUse: (thing, by) => vvv(by)?.useTrapKit(thing, by),
});

const turretPlans = item('cannon turret plans', {
  graphic: 5360,
  since: 'hs',
  onLook: () => ({ cliloc: 1155503 }), // Plans for a Cannon Turret
  onUse: (thing, by) => vvv(by)?.useTurretPlans(thing, by),
});

const manaSpike = item('mana spike', {
  graphic: 2308,
  since: 'hs',
  onLook: () => ({ cliloc: 1155508 }), // Mana Spike
  onUse: (thing, by) => vvv(by)?.useManaSpike(thing, by),
});

const pardon = item('forged royal pardon', {
  graphic: 18098,
  hue: 0x21,
  since: 'hs',
  onLook: () => ({ cliloc: 1155524 }), // Forged Royal Pardon
  onUse: (thing, by) => vvv(by)?.usePardon(thing, by),
});

const robe = item('vvv robe', {
  graphic: 0x2684,
  hue: VIRTUE_HUE,
  since: 'hs',
  onLook: (thing) => ({ cliloc: thing.hue === VICE_HUE ? 1155533 : 1155532 }),
});

/** Morph earrings: while worn, the peoples' own arms and clothes may be worn by any (people/race-equipment.ts). */
const morphEarrings = item('morph earrings', {
  graphic: 0x1087,
  since: 'hs',
  onLook: () => ({ cliloc: 1094746 }), // Morph Earrings
  onUnequip: (_thing, by) => {
    const rules = by.engine.service<{ mayWear(who: Being, thing: Thing): string | undefined }>(
      'race-equipment',
    );
    by.engine.later(0, () => {
      let moved = false;
      for (const { thing } of by.worn())
        if (rules?.mayWear(by, thing) && thing.wornOn !== 11 && thing.wornOn !== 16) {
          by.stow(thing);
          moved = true;
        }
      if (moved) by.tellCliloc(500647); // Some equipment has been moved to your backpack.
    });
  },
});

/** A banner double-clicked: its picture. */
const BANNER_WINDOW = windowKind(0x7a17, import.meta.url, 'a Vice vs Virtue banner');
const bannerWindow = () =>
  pictureWindow({ kind: BANNER_WINDOW, picture: 30575, width: 400, height: 500, at: [50, 50] });
previews(
  'vvv banner',
  { banner: () => bannerWindow() },
  {
    description: 'Vice vs Virtue (High Seas): a banner of the Silver Traders, double-clicked.',
    file: import.meta.url,
  },
);

const banner = item('vvv banner', {
  graphic: 39351,
  since: 'hs',
  onCreate: (thing) => thing.set('banner', 'compassion'),
  onLook: (thing) => ({
    cliloc: BANNER_KINDS.find(([key]) => key === thing.data['banner'])?.[2] ?? 1123375,
  }),
  onUse: (thing, by) => {
    const kind = BANNER_KINDS.find(([key]) => key === thing.data['banner']);
    if (kind && thing.graphic !== kind[1] && thing.graphic !== kind[1] + 1)
      by.engine.setGraphic(thing, kind[1]);
    const at = thing.spot;
    if (!at || by.distanceTo({ map: thing.map ?? by.map, ...at }) > 2) return;
    bannerWindow().showThen(by, () => {});
  },
});

export default [
  sigil,
  trap,
  turret,
  keg,
  ...potions,
  essence,
  statuette,
  hairDye,
  trapKit,
  turretPlans,
  manaSpike,
  pardon,
  robe,
  morphEarrings,
  banner,
];
