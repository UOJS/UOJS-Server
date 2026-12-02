import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import { dressQuiver } from '../../items/_quivers.ts';
import { CLASSIC_SLAYER_GROUPS } from '../../items/_slayers.ts';
import type { Despise } from './index.ts';

/**
 * Despise's things (High Seas, Publish 78), what they do the despise
 * system's (game/features/despise/index.ts):
 *
 * - The wisp orb (1153273), blessed, from a stone ankh of Despise: one's
 *   own, and gone if dropped, put where it is not one's own, or carried out
 *   of Despise. Its colour says how its creature stands: none (1910), in a
 *   fight (1931), following (1912), defensive (1917), aggressive (1914).
 * - A putrid heart (1153424), which a bound creature's kill gives its
 *   master; double-clicked, a Dungeon Crystal Point of Despise each.
 * - The good and the evil stone ankh, and the gates between the levels.
 * - The Final Battle's artifacts, as the publish lists them: Compassion's
 *   Eye, the Unicorn Mane Woven Sandals and Talons (Night Sight and two
 *   percent of a random eater), the Despicable Quiver (the publish's
 *   "Unforgiven Quiver"), the Unforgiven Veil, and Hailstorm for each people
 *   (with the random super slayer the publish gives it). The quiver's Lower
 *   Ammo Cost is left out with that property.
 */
const despise = (thing: Thing): Despise | undefined => thing.engine.service<Despise>('despise');
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const LASTING = 255;
const EATERS = [
  'eaterKinetic',
  'eaterFire',
  'eaterCold',
  'eaterPoison',
  'eaterEnergy',
  'eaterDamage',
];
const RESISTS = ['physical', 'fire', 'cold', 'poison', 'energy'];

function artifact(
  key: string,
  graphic: number,
  cliloc: number,
  own: Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue: number },
  more: (thing: Thing) => void = () => undefined,
  extra: Partial<ItemScript> = {},
): ReturnType<typeof item> {
  return item(key, {
    graphic,
    since: 'hs',
    ...extra,
    onCreate(thing) {
      dressArtifact(thing, { key, graphic, cliloc, hues: [own.hue], ...own });
      more(thing);
      thing.set('despiseArtifact', key);
    },
  });
}

/** One of the eaters, two percent, at random. */
const randomEater = (thing: Thing): void =>
  thing.set('properties', {
    ...((thing.data['properties'] as Record<string, number>) ?? {}),
    [pick(EATERS)]: 2,
  });
/** Ten more of one resistance, at random. */
const randomResist = (thing: Thing): void => {
  const resists = { ...((thing.data['resists'] as Record<string, number>) ?? {}) };
  const kind = pick(RESISTS);
  resists[kind] = (resists[kind] ?? 0) + 10;
  thing.set('resists', resists);
};
const randomSuperSlayer = (thing: Thing): void =>
  thing.set('slayer', pick(CLASSIC_SLAYER_GROUPS.map((group) => group.super.name)));

const hailstorm = {
  hue: 2714,
  properties: {
    hitLightning: 15,
    hitColdArea: 100,
    hitLeechMana: 30,
    hitChance: 20,
    swingSpeed: 25,
    damageIncrease: 50,
  },
  damageKinds: { cold: 100 },
  durability: LASTING,
};

export default [
  item('wisp orb', {
    graphic: 0x2100,
    hue: 1910,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1153273); // Wisp Orb
      thing.set('blessed', true);
    },
    onUse(thing, by) {
      despise(thing)?.useOrb(thing, by);
    },
    onDrop(thing, by) {
      despise(thing)?.orbLost(thing, by);
    },
    tooltip: (thing) => despise(thing)?.orbTooltip(thing) ?? [],
  }),
  item('putrid heart', {
    graphic: 0xf91,
    hue: 2599,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1153424); // Putrid Heart
    },
    onUse(thing, by) {
      despise(thing)?.useHearts(thing, by);
    },
    // Where its look does not pile up, it keeps its count and is called by it.
    onLook(thing) {
      const count = Number(thing.data['hearts'] ?? 0);
      return !thing.stackable && count > 1 ? `${count} putrid hearts` : undefined;
    },
  }),
  item('despise ankh', {
    graphic: 0x4,
    alsoGraphics: [0x2],
    since: 'hs',
    onUse(thing, by) {
      despise(thing)?.useAnkh(thing, by);
    },
  }),
  item('despise gate', {
    graphic: 3948,
    since: 'hs',
    onUse(thing, by) {
      despise(thing)?.stepGate(thing, by);
    },
    onStep(thing, who) {
      despise(thing)?.stepGate(thing, who);
    },
  }),

  artifact('compassions eye', 0x108a, 1153288, {
    hue: 1174,
    properties: {
      intBonus: 10,
      manaBonus: 10,
      regenMana: 2,
      luck: 250,
      spellDamage: 20,
      lowerReagentCost: 20,
    },
  }),
  artifact(
    'unicorn mane woven sandals',
    0x170d,
    1153289,
    { hue: 1154, properties: { nightSight: 1 } },
    randomEater,
  ),
  artifact(
    'unicorn mane woven talons',
    0x41d8,
    1153314,
    { hue: 1154, properties: { nightSight: 1 } },
    randomEater,
  ),
  artifact(
    'despicable quiver',
    0x2b02,
    1153290,
    {
      hue: 2671,
      properties: { dexBonus: 5, reflectPhysical: 5, hitChance: 5 },
      skillBonuses: { Archery: 5 },
    },
    (thing) => {
      dressQuiver(thing, 'elven quiver');
      randomResist(thing);
    },
  ),
  artifact(
    'unforgiven veil',
    0x457e,
    1153291,
    {
      hue: 2671,
      properties: { dexBonus: 5, reflectPhysical: 5, hitChance: 5 },
      skillBonuses: { Throwing: 5 },
      durability: LASTING,
    },
    randomResist,
  ),
  artifact('hailstorm', 0x1405, 1153292, hailstorm, randomSuperSlayer),
  artifact('gargish hailstorm', 0x48be, 1153292, hailstorm, randomSuperSlayer),
];
