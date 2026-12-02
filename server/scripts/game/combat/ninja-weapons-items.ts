import { item, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { usesOf, type NinjaWeapons } from './ninja-weapons.ts';

/**
 * A ninja's throwing weapons and what they throw, from Samurai Empire on
 * (game/combat/ninja-weapons.ts says how they work): the leather ninja belt,
 * worn at the waist, which throws shuriken; the fukiya, a blowgun, which
 * shoots fukiya darts. Every item of their graphics is one, as a vendor's
 * are. Each says in its tooltip how many it holds and, if poisoned, the
 * poison and its charges (1060584, and 1062412 on).
 *
 * A shuriken or a pile of darts is one thing holding so many (`uses`), not a
 * heap: one bought or found holds one.
 */
const service = (thing: Thing): NinjaWeapons | undefined =>
  thing.engine.service<NinjaWeapons>('ninja-weapons');

function tooltip(thing: Thing): TooltipLine[] {
  const lines: TooltipLine[] = [{ cliloc: 1060584, args: String(usesOf(thing)) }]; // uses remaining: ~1_val~
  const level = thing.data['poison'];
  const charges = Number(thing.data['poisonCharges'] ?? 0);
  if (typeof level === 'number' && charges > 0)
    lines.push({ cliloc: 1062412 + level, args: String(charges) }); // ~poison~ poison charges: ~1_val~
  return lines;
}

const belt = item('leather ninja belt', {
  graphic: 0x2790,
  alsoGraphics: [0x27db],
  everyOne: true,
  since: 'se',
  onUse: (thing, by) => service(thing)?.use(thing, by),
  onEquip: (_thing, by) => by.tellCliloc(1070785), // Double click this item each time you wish to throw a shuriken.
  tooltip,
});

const fukiya = item('fukiya', {
  graphic: 0x27aa,
  alsoGraphics: [0x27f5],
  everyOne: true,
  since: 'se',
  onUse: (thing, by) => service(thing)?.use(thing, by),
  tooltip,
});

const shuriken = item('shuriken', {
  graphic: 0x27ac,
  alsoGraphics: [0x27f7],
  everyOne: true,
  since: 'se',
  tooltip,
});

const darts = item('fukiya darts', {
  graphic: 0x2806,
  everyOne: true,
  since: 'se',
  tooltip,
});

export default [belt, fukiya, shuriken, darts];
