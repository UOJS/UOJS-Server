import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { AMMO, CANNONS, EJ_AMMO, EJ_CANNONS, NITER_GRAPHICS, PUMPKIN_CANNON } from './_cannons.ts';
import type { Cannons } from './cannons.ts';

/**
 * High Seas' cannons and what they are worked with (game/world/cannons.ts):
 * the light and heavy ship cannons and their deeds, their ammunition and
 * powder charges, the fuse cord that primes them and the matches that light
 * it, the ramrod and the swab; and what the powder is made of (saltpeter,
 * charcoal, potash, black powder, matchcord) and the niter deposits that
 * saltpeter is mined from.
 *
 * Endless Journey's in their place (Publish 104): the culverin, carronade and
 * blundercannon and their deeds, each cannon a magazine that takes what is
 * dropped on it, and the cannonball, grapeshot, flame and frost cannonballs
 * and powder charge of no size, the grapeshot and the powder charge in their
 * new looks ("Powder charge and grapeshot received new tileart"). High Seas'
 * light and heavy ones are until Endless Journey: a world that comes to it
 * has them remade (cannons.ts). The swab, the matchcord and the matches stay,
 * though nothing is swabbed and matchcord makes nothing now: a match still
 * fires a cannon, and Clean Up Britannia takes all three.
 */
const cannons = (by: Being): Cannons | undefined => by.engine.service<Cannons>('cannons');

/** A thing that weighs what it does, not what its look does. */
const weighing =
  (stones: number) =>
  (thing: Thing): void =>
    thing.set('weight', stones);

const deeds: ItemKind[] = Object.values(CANNONS).map((type) =>
  item(type.deed, {
    name: `a ${type.size} ship cannon deed`,
    graphic: 0x14f2,
    hue: type.size === 'light' ? 1117 : 1118,
    since: 'hs',
    until: 'ej',
    onUse: (deed, by) => cannons(by)?.useDeed(deed, by),
  }),
);

const shipCannons: ItemKind[] = Object.values(CANNONS).map((type) =>
  item(type.kind, {
    name: `a ${type.size} ship cannon`,
    graphic: type.graphics[0],
    alsoGraphics: type.graphics.slice(1),
    since: 'hs',
    until: 'ej',
    // Worked from three tiles off.
    reach: 3,
    onUse: (cannon, by) => cannons(by)?.useCannon(cannon, by),
    tooltip: (cannon) => cannon.engine.service<Cannons>('cannons')?.tooltip(cannon) ?? [],
  }),
);

/** Endless Journey's deeds: the culverin's (1095793), the carronade's (1095794) and the blundercannon's, each of its colour. */
const EJ_DEEDS: Readonly<Record<string, { cliloc: number; hue: number }>> = {
  'culverin deed': { cliloc: 1095793, hue: 1117 },
  'carronade deed': { cliloc: 1095794, hue: 1118 },
  'blundercannon deed': { cliloc: 1158942, hue: 1126 },
  // Forsaken Foes' (Publish 106), the Fellowship Shop's.
  'pumpkin cannon deed': { cliloc: 1159232, hue: 1192 },
};
const ejDeeds: ItemKind[] = [...Object.values(EJ_CANNONS), PUMPKIN_CANNON].map((type) =>
  item(type.deed, {
    name: `a ${type.kind} deed`,
    graphic: 0x14f2,
    hue: EJ_DEEDS[type.deed]!.hue,
    since: 'ej',
    onLook: () => ({ cliloc: EJ_DEEDS[type.deed]!.cliloc }),
    onUse: (deed, by) => cannons(by)?.useDeed(deed, by),
  }),
);

/** Endless Journey's cannons: each a magazine, worked from two tiles off; the blundercannon named by its own words (1158942). */
const ejCannons: ItemKind[] = [...Object.values(EJ_CANNONS), PUMPKIN_CANNON].map((type) =>
  item(type.kind, {
    name: type.kind === 'blundercannon' ? 'a blundercannon' : `a ${type.kind}`,
    graphic: type.graphics[0],
    alsoGraphics: type.graphics.slice(1),
    since: 'ej',
    reach: 2,
    ...(type.kind === 'blundercannon' ? { onLook: () => ({ cliloc: 1158942 }) } : {}),
    // Forsaken Foes' pumpkin cannon, by its words (1159232).
    ...(type === PUMPKIN_CANNON ? { onLook: () => ({ cliloc: 1159232 }) } : {}),
    onUse: (cannon, by) => cannons(by)?.useCannon(cannon, by),
    onReceive: (cannon, given, by) => cannons(by)?.magazineReceive(cannon, given, by) ?? false,
    tooltip: (cannon) => cannon.engine.service<Cannons>('cannons')?.tooltip(cannon) ?? [],
  }),
);

/** Each ammunition's look and colour, and what a shot of it weighs. */
const AMMO_LOOKS: Readonly<Record<string, { graphic: number; weight: number }>> = {
  cannonball: { graphic: 16932, weight: 1 },
  grapeshot: { graphic: 16869, weight: 3.5 },
  flame: { graphic: 17601, weight: 1 },
  frost: { graphic: 16939, weight: 1 },
};
/** The client's words for each, where they name it alone. */
const AMMO_LABELS: Readonly<Record<string, number>> = {
  'light cannonball': 1116266,
  'heavy cannonball': 1116267,
  'light grapeshot': 1116030,
  'heavy grapeshot': 1116166,
  // Endless Journey's: the cannonball's words are the light one's, said anew.
  cannonball: 1116266,
  grapeshot: 1116030,
  'flame cannonball': 1116759,
  'frost cannonball': 1116762,
};

const ammunition: ItemKind[] = AMMO.map((ammo) => {
  const look = AMMO_LOOKS[ammo.sort]!;
  const label = AMMO_LABELS[ammo.kind];
  // Heavy grapeshot weighs twice the light.
  const weight = ammo.sort === 'grapeshot' && ammo.size === 'heavy' ? 7 : look.weight;
  return item(ammo.kind, {
    name: ammo.kind,
    graphic: look.graphic,
    since: 'hs',
    until: 'ej',
    onCreate: weighing(weight),
    ...(label ? { onLook: () => ({ cliloc: label }) } : {}),
  });
});

/** Endless Journey's: the grapeshot in its new look (0xA2BF). */
const ejAmmunition: ItemKind[] = EJ_AMMO.map((ammo) => {
  const look = AMMO_LOOKS[ammo.sort]!;
  const label = AMMO_LABELS[ammo.kind];
  return item(ammo.kind, {
    name: ammo.kind,
    graphic: ammo.sort === 'grapeshot' ? 0xa2bf : look.graphic,
    since: 'ej',
    onCreate: weighing(look.weight),
    ...(label ? { onLook: () => ({ cliloc: label }) } : {}),
  });
});

/** A thing worked by name and look alone, of a colour and the client's words for it. */
const supply = (
  key: string,
  graphic: number,
  options: { hue?: number; label?: number; weight?: number; until?: 'ej'; since?: 'ej' } = {},
): ItemKind =>
  item(key, {
    name: key,
    graphic,
    since: options.since ?? 'hs',
    ...(options.until ? { until: options.until } : {}),
    ...(options.hue ? { hue: options.hue } : {}),
    ...(options.weight !== undefined ? { onCreate: weighing(options.weight) } : {}),
    ...(options.label ? { onLook: () => ({ cliloc: options.label! }) } : {}),
  });

const supplies: ItemKind[] = [
  supply('light powder charge', 16932, { hue: 2031, label: 1116159, until: 'ej' }),
  supply('heavy powder charge', 16932, { hue: 2031, label: 1116160, until: 'ej' }),
  // Endless Journey's one powder charge, in its new look (0xA2BE).
  supply('powder charge', 0xa2be, { label: 1116160, since: 'ej' }),
  supply('fuse cord', 0x1420, { hue: 1164, label: 1116305 }),
  supply('matchcord', 0x1421, { hue: 1171, label: 1095184 }),
  supply('black powder', 0x423a, { hue: 1109, label: 1095826 }),
  supply('saltpeter', 0x423a, { hue: 1150, label: 1116302 }),
  supply('charcoal', 0x423a, { hue: 1190, label: 1116303 }),
  supply('potash', 0x423a, { hue: 1102, label: 1116319 }),
  supply('ramrod', 0x4246, { label: 1095838 }),
  item('swab', {
    name: 'swab',
    graphic: 0x4248,
    alsoGraphics: [0x4249],
    since: 'hs',
    onLook: () => ({ cliloc: 1095840 }),
  }),
];

/** Matches: one lit from a bundle, which burns an hour; a lit one lights a primed cannon's fuse. */
const matches = item('matches', {
  name: 'matches',
  graphic: 3947,
  since: 'hs',
  onLook: () => ({ cliloc: 1116112 }),
  onUse: (match, by) => cannons(by)?.useMatch(match, by),
});

/** A niter deposit, uncovered by a miner: mined for saltpeter until it is spent. */
const niter = item('niter deposit', {
  name: 'a niter deposit',
  graphic: NITER_GRAPHICS[0],
  alsoGraphics: NITER_GRAPHICS.slice(1),
  since: 'hs',
  onLook: (deposit) => {
    const size = deposit.engine.service<Cannons>('cannons')?.niterSizeOf(deposit);
    return size ? { cliloc: 1149912, args: size } : undefined; // a ~1_SIZE~ deposit of niter
  },
});

export default [
  ...deeds,
  ...shipCannons,
  ...ejDeeds,
  ...ejCannons,
  ...ammunition,
  ...ejAmmunition,
  ...supplies,
  matches,
  niter,
];
