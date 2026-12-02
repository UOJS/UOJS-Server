import { item, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { DECORATIONS, SA_STEALABLE_ARMS } from './_data.ts';

/**
 * The dungeons' stealable artifacts beyond Doom's (game/features/stealable-artifacts/items-doom.ts),
 * laid by game/features/stealable-artifacts/index.ts: decorations of a rarity,
 * which their tooltip says ("artifact rarity ~1_val~", 1061078) but for
 * Castle Blackthorn's and the Valley of Eodon's, each ten stones, by the
 * client's words or their own name; and the Abyss's and the Underworld's
 * arms and armour, made as artifacts are, the Staff of Resonance with one
 * resonance of five at twenty.
 */

const rarity = (value: number) => (): readonly { cliloc: number; args: string }[] => [
  { cliloc: 1061078, args: String(value) }, // artifact rarity ~1_val~
];
const RESONANCES = [
  'resonanceKinetic',
  'resonanceFire',
  'resonanceCold',
  'resonancePoison',
  'resonanceEnergy',
] as const;

export default [
  ...DECORATIONS.map((one) =>
    item(one.kind, {
      graphic: one.graphic,
      since: one.since,
      ...(one.name ? { name: one.name } : {}),
      onCreate: (thing: Thing) => {
        if (one.cliloc !== undefined) thing.set('cliloc', one.cliloc);
        if (one.hue !== undefined) thing.setHue(one.hue);
        thing.set('artifact', true);
        thing.set('weight', 10);
      },
      ...(one.quiet ? {} : { tooltip: rarity(one.rarity) }),
    }),
  ),
  ...SA_STEALABLE_ARMS.map((one) =>
    item(one.key, {
      graphic: one.graphic,
      since: 'sa',
      onCreate: (thing) => {
        dressArtifact(thing, one);
        if (one.resonance !== undefined)
          thing.set('properties', {
            ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
            [RESONANCES[Math.floor(Math.random() * RESONANCES.length)]!]: one.resonance,
          });
      },
    }),
  ),
];
