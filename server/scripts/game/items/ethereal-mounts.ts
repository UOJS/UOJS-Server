import {
  item,
  type EraKey,
  type ItemKind,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import type { Mounts } from '../creatures/mounts.ts';

/**
 * Ethereal mounts: a
 * statuette that, used from the pack, is summoned and ridden as a ghostly
 * steed (game/creatures/mounts.ts). Each with its statuette, the mount it is
 * drawn as, its hue, the expansion that brought it, and the client's name
 * for it: the horse, llama and ostard were the first veterans' rewards, the
 * rest came after, the hiryu and reptalon with Stygian Abyss (the rewards
 * are game/features/veteran-rewards/index.ts). Each is blessed.
 *
 * The later ones are solid from the first, as the game gave them: Mondain's
 * Legacy's charger of the fallen and rideable polar bear, High Seas'
 * armoured boura (Publish 69), tiger (Publish 85) and ancient hellhound
 * (Publish 88), and Time of Legends' tarantula (Publish 95), lasher and serpentine
 * dragon (Publish 98.2), and Endless Journey's war boar (Publish 108). An
 * ethereal retouching tool makes any of them see-through, as it makes the
 * others solid (game/features/veteran-rewards/items-reward-items.ts), but for the war boar, which
 * "cannot be altered with the Retouching Tool" (Publish 108).
 *
 * From High Seas the tooltip says which it is: "Mount Hue: Normal" for a
 * solid one, "Mount Hue: Transparent" for a see-through one (1113818, of the
 * retouching tool's words; its value Normal, 1153298, is High Seas').
 */

/** "Mount Hue": Normal for a solid ethereal, Transparent for a see-through one, from High Seas. */
export function mountHueLine(statuette: Thing): TooltipLine[] {
  if (!statuette.engine.era.atLeast('hs')) return [];
  return [{ cliloc: 1113818, args: statuette.data['solid'] === true ? '#1153298' : '#1078520' }]; // Mount Hue: ~1_val~
}
const ETHEREAL = 0x4001;
const ETHEREALS: readonly {
  name: string;
  statuette: number;
  mounted: number;
  hue: number;
  since: EraKey;
  /** Its name by the client's words, where it has its own. */
  cliloc?: number;
  /** Solid from the first. */
  solid?: boolean;
  /** Not to be retouched. */
  fixed?: boolean;
}[] = [
  { name: 'horse', statuette: 0x20dd, mounted: 0x3eaa, hue: 0, since: 'lbr', cliloc: 1041298 },
  { name: 'llama', statuette: 0x20f6, mounted: 0x3eab, hue: 0, since: 'lbr', cliloc: 1041300 },
  { name: 'ostard', statuette: 0x2135, mounted: 0x3eac, hue: 0, since: 'lbr', cliloc: 1041299 },
  {
    name: 'ridgeback',
    statuette: 0x2615,
    mounted: 0x3e9a,
    hue: ETHEREAL,
    since: 'aos',
    cliloc: 1049747,
  },
  {
    name: 'unicorn',
    statuette: 0x25ce,
    mounted: 0x3e9b,
    hue: ETHEREAL,
    since: 'aos',
    cliloc: 1049745,
  },
  {
    name: 'beetle',
    statuette: 0x260f,
    mounted: 0x3e97,
    hue: ETHEREAL,
    since: 'aos',
    cliloc: 1049748,
  },
  {
    name: 'ki-rin',
    statuette: 0x25a0,
    mounted: 0x3e9c,
    hue: ETHEREAL,
    since: 'aos',
    cliloc: 1049746,
  },
  {
    name: 'swamp dragon',
    statuette: 0x2619,
    mounted: 0x3e98,
    hue: ETHEREAL,
    since: 'aos',
    cliloc: 1049749,
  },
  {
    name: 'cu sidhe',
    statuette: 0x2d96,
    mounted: 0x3e91,
    hue: ETHEREAL,
    since: 'ml',
    cliloc: 1080386,
  },
  // The eleventh and twelfth years' rewards, from Stygian Abyss (Publish 61).
  {
    name: 'hiryu',
    statuette: 0x276a,
    mounted: 0x3e94,
    hue: ETHEREAL,
    since: 'sa',
    cliloc: 1113813,
  },
  {
    name: 'reptalon',
    statuette: 0x2d95,
    mounted: 0x3e90,
    hue: ETHEREAL,
    since: 'sa',
    cliloc: 1113812,
  },
  {
    name: 'charger of the fallen',
    statuette: 0x2d9c,
    mounted: 0x3e92,
    hue: ETHEREAL,
    since: 'ml',
    cliloc: 1074816, // Charger of the Fallen Statuette
    solid: true,
  },
  {
    name: 'polar bear',
    statuette: 0x20e1,
    mounted: 0x3ec5,
    hue: ETHEREAL,
    since: 'ml',
    cliloc: 1076159, // Rideable Polar Bear Statuette
    solid: true,
  },
  {
    name: 'boura',
    statuette: 0x46f8,
    mounted: 0x3ec6,
    hue: ETHEREAL,
    since: 'hs',
    cliloc: 1150006, // Rideable Boura Statuette
    solid: true,
  },
  {
    name: 'tiger',
    statuette: 0x9844,
    mounted: 0x3ec8,
    hue: ETHEREAL,
    since: 'hs',
    cliloc: 1154589, // Ethereal Tiger Statuette
    solid: true,
  },
  {
    name: 'ancient hellhound',
    statuette: 0x3ffd,
    mounted: 0x3ec9,
    hue: ETHEREAL,
    since: 'hs',
    cliloc: 1155723, // Ancient Hell Hound Statuette
    solid: true,
  },
  {
    name: 'tarantula',
    statuette: 0x9dd6,
    mounted: 0x3eca,
    hue: ETHEREAL,
    since: 'tol',
    cliloc: 1157081, // Tarantula Statuette
    solid: true,
  },
  {
    name: 'lasher',
    statuette: 0x9e35,
    mounted: 0x3ecb,
    hue: ETHEREAL,
    since: 'tol',
    cliloc: 1157214, // Lasher
    solid: true,
  },
  {
    name: 'serpentine dragon',
    statuette: 0xa010,
    mounted: 0x3ece,
    hue: ETHEREAL,
    since: 'tol',
    cliloc: 1157995, // Ethereal Dragon Statuette
    solid: true,
  },
  {
    name: 'war boar',
    statuette: 0xa554,
    mounted: 0x3ed2,
    hue: ETHEREAL,
    since: 'ej',
    cliloc: 1159423, // War Boar Statuette
    solid: true,
    fixed: true,
  },
];

const ethereals: ItemKind[] = ETHEREALS.map((one) =>
  item(`ethereal ${one.name}`, {
    name: `an ethereal ${one.name} statuette`,
    graphic: one.statuette,
    since: one.since,
    onCreate(statuette) {
      statuette.set('blessed', true);
      if (one.cliloc !== undefined) statuette.set('cliloc', one.cliloc);
      if (one.solid) statuette.set('solid', true);
      if (one.fixed) statuette.set('noRetouch', true);
    },
    onUse(statuette, by) {
      by.engine.service<Mounts>('mounts')?.summonEthereal(by, statuette, one.mounted, one.hue);
    },
    tooltip: mountHueLine,
  }),
);

export default ethereals;
