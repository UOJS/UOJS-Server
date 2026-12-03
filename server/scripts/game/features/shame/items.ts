import { item, type Being, type Thing } from '@uojs/server/scripting';
import { propertiesOf } from '../../items/_properties.ts';
import type { Shame } from './index.ts';

/**
 * High Seas' revamped Shame's things (Publish 73; game/features/shame/index.ts):
 *
 * - The crystal of Shame (1151624), which the dungeon's creatures leave:
 *   used from the pack, it is spent for a point of the dungeon's each.
 * - The Guardian's Altar (1151636) of each of the first three levels.
 * - The three parts the guardians leave, quartz grit (1151808), corrosive
 *   ash (1151809) and a cursed oilstone (1151810): any one used with the
 *   other two in the pack forms the Whetstone of Enervation (1151812; else
 *   "You do not have a required component", 1151813).
 * - The Whetstone of Enervation (1151811): used on an exceptional weapon in
 *   the pack, never imbued, it takes away its Damage Increase (1151814) and
 *   is spent; anything else, 1046439.
 */

const service = (by: Being): Shame | undefined => by.engine.service<Shame>('shame');
const inPack = (thing: Thing, by: Being): boolean =>
  by.pack !== undefined && thing.isWithin(by.pack);

const PARTS = [
  { kind: 'quartz grit', cliloc: 1151808 },
  { kind: 'corrosive ash', cliloc: 1151809 },
  { kind: 'cursed oilstone', cliloc: 1151810 },
] as const;

/** The parts, each in the pack, or the one that is missing. */
function formWhetstone(thing: Thing, by: Being): void {
  if (!inPack(thing, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  // The other parts anywhere in the pack, in a bag within it too.
  const within = (container: Thing): Thing[] =>
    container.contents().flatMap((one) => [one, ...(one.isContainer ? within(one) : [])]);
  const held = within(by.pack!);
  const found = PARTS.map((part) =>
    part.kind === thing.kind ? thing : held.find((one) => one.kind === part.kind),
  );
  const missing = PARTS.find((_, i) => !found[i]);
  if (missing) return by.tellCliloc(1151813, undefined, { args: `#${missing.cliloc}` }); // You do not have a required component: ~1_val~
  for (const part of found) part!.consume(1);
  by.give('whetstone of enervation', 1);
  // You have managed to form the items into a rancid smelling, crag covered, hardened lump. In a moment of prescience, you realize what it must be named. The Whetstone of Enervation!
  by.tellCliloc(1151812);
}

function useWhetstone(stone: Thing, by: Being): void {
  if (!inPack(stone, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  by.pickThen((picked) => {
    const weapon = picked?.thing;
    // Nothing chosen (the cursor put away): nothing said.
    if (!picked || !stone.exists || !inPack(stone, by)) return;
    if (!weapon || !weapon.arms?.weapon) return by.tellCliloc(1046439); // Invalid target.
    if (!inPack(weapon, by)) return by.tellCliloc(1042001);
    const imbued = typeof weapon.data['timesImbued'] === 'number' && weapon.data['timesImbued'] > 0;
    if (imbued || weapon.data['quality'] !== 'exceptional') return by.tellCliloc(1046439);
    if ((propertiesOf(weapon)['damageIncrease'] ?? 0) <= 0) return by.tellCliloc(1046439);
    const kept = { ...((weapon.data['properties'] as Record<string, unknown> | undefined) ?? {}) };
    delete kept['damageIncrease'];
    weapon.set('properties', kept);
    by.tellCliloc(1151814); // You have removed the damage increase from this weapon.
    stone.consume(1);
  });
}

export default [
  item('shame crystal', {
    graphic: 16395,
    hue: 2611,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151624), // Crystal of Shame
    onUse: (thing, by) => service(by)?.useCrystal(thing, by),
  }),
  item('guardians altar', {
    graphic: 13801,
    hue: 2619,
    since: 'hs',
    reach: 3,
    onCreate: (thing) => thing.set('cliloc', 1151636), // Guardian's Altar
    onUse: (thing, by) => service(by)?.useAltar(thing, by),
  }),
  item('quartz grit', {
    graphic: 0x423a,
    hue: 1151,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151808), // Quartz Grit
    onUse: formWhetstone,
  }),
  item('corrosive ash', {
    graphic: 0x423a,
    hue: 1360,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151809), // Corrosive Ash
    onUse: formWhetstone,
  }),
  item('cursed oilstone', {
    graphic: 0x0f8b,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151810), // Cursed Oilstone
    onUse: formWhetstone,
  }),
  item('whetstone of enervation', {
    graphic: 0x1368,
    hue: 1458,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1151811), // Whetstone of Enervation
    onUse: useWhetstone,
  }),
];
