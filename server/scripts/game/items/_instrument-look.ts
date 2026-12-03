import type { LookLabel, Thing } from '@uojs/server/scripting';
import { slayerOfName } from './_slayers.ts';

/**
 * What a bard's instrument shows over itself when clicked, before Age of Shadows, as the game showed a
 * piece of equipment then (the client puts the parts together in brackets): its name by number, "crafted
 * by" its maker, and what it is: blessed or cursed, exceptional, that it replenishes its uses, and each of
 * its slayers by title ("orc slaying"). One with a name of its own says that name first, as a label of its
 * own, and then the rest under 1041000 (nothing); with nothing more to say, only its name. From Age of
 * Shadows on its tooltip says all of this, and a click shows its name alone.
 *
 * The instruments' kind (game/skills/instruments.ts) takes it as its `onLook`. Not a script itself: a
 * file whose name begins with an underscore is a helper for the scripts beside it.
 */
export function instrumentLook(thing: Thing): LookLabel | readonly LookLabel[] | undefined {
  const era = thing.engine.era;
  if (era.atLeast('aos')) return undefined;
  const attributes: { cliloc: number }[] = [];
  if (thing.data['blessed'] === true)
    attributes.push({ cliloc: 1038021 }); // blessed
  else if (thing.data['cursed'] === true) attributes.push({ cliloc: 1049643 }); // cursed
  if (thing.data['quality'] === 'exceptional') attributes.push({ cliloc: 1018303 }); // exceptional
  // One that gets its uses back (the Flute of Renewal's kind) keeps when it last did.
  if (typeof thing.data['replenishedAt'] === 'number') attributes.push({ cliloc: 1070928 }); // Replenish Charges
  for (const key of ['slayer', 'slayer2']) {
    const name = thing.data[key];
    const found =
      typeof name === 'string' ? slayerOfName(name, (one) => era.atLeast(one)) : undefined;
    if (found) attributes.push({ cliloc: found.slayer.title });
  }
  const maker = thing.data['maker'];
  const crafter = typeof maker === 'string' && maker !== '' ? maker : undefined;
  const info = (name: number): LookLabel => ({
    equipment: { name, ...(crafter !== undefined ? { crafter } : {}), attributes },
  });
  if (!thing.named) return info(thing.label);
  if (attributes.length === 0 && crafter === undefined) return thing.name;
  return [thing.name, info(1041000)];
}
