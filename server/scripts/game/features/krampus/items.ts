import { item, type Being, type ItemScript, type Recipe, type Thing } from '@uojs/server/scripting';
import type { KrampusEncounter } from './index.ts';

/**
 * Endless Journey's Krampus encounter (Publishes 103, 107 and 111), its
 * rewards and what they hold (game/features/krampus/index.ts gives them):
 *
 * - **Krampus' Coin Purse**, a bag of gems and gold and a trinket: **dirty
 *   snowballs** (1158833), **Krampus' Punishin' List** "with the name ~1_NAME~
 *   circled" (1158834), a card of Semidar (features/myrmidex-threat/items.ts), or a
 *   **branch** (1158835), gold or silver by its finder's karma.
 * - **The reward title deeds** (1155604) of Nice, Naughty and Punisher
 *   (1158798, 1158797, 1158795), "obtained by defeating Krampus" (1158796).
 * - **The shield orb** (1126890, Publish 111), a smith's of its recipe (357):
 *   75 to 125 Blacksmithy and 100 Magery, eight ingots; it resists poison a
 *   point, asks 20 Strength, and lasts 45 to 60.
 * - **The candy cane** (1031229 to 1031232, red or green), which his minions
 *   may drop: eaten whatever one's hunger, worsening a toothache
 *   (game/features/sorcerers-dungeon/items.ts).
 *
 * And from the first, the **pile of snow** (1005578), whose snow is packed
 * into balls and thrown at one who carries snow to throw back ("You can only
 * throw a snowball at something that can throw one back."); dirty snowballs
 * are such a pile.
 *
 * The whips (game/items/whips.ts) are made by a tinker from Publish 107, of their
 * recipes (466 to 468: "Skill Required: 100.0", "Requires 5 Metal & 10
 * Leather"; one reference server asks 75): `WHIP_RECIPES` here.
 */

const krampus = (thing: Thing): KrampusEncounter | undefined =>
  thing.engine.service<KrampusEncounter>('krampus-encounter');

function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'ej',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

// ---- snow -------------------------------------------------------------------------------------

const SNOW_KINDS = ['pile of snow', 'dirty snowballs'];
/** Whether snow to throw back lies anywhere in a pack, the bags within it too. */
const holdsSnow = (inside: Thing): boolean =>
  inside.contents().some((one) => SNOW_KINDS.includes(one.kind ?? '') || holdsSnow(one));
/** Packed, a snowball waits five seconds before the next. */
const thrown = new Map<number, number>();
function throwSnow(snow: Thing, by: Being): void {
  if (!by.pack || !snow.isWithin(by.pack)) return void by.tellCliloc(1042010); // You must have the object in your backpack to use it.
  if (by.worn().some(({ layer }) => layer === 25)) return void by.tellCliloc(1010097); // You cannot use this while mounted.
  const now = by.engine.now();
  if ((thrown.get(by.serial) ?? 0) > now) return void by.tellCliloc(1005574); // The snow is not ready to be packed yet.  Keep trying.
  by.tellCliloc(1005575); // You carefully pack the snow into a ball...
  by.pickThen((picked) => {
    const target = picked?.being;
    if (target?.is(by)) return by.tellCliloc(1005576); // You can't throw this at yourself.
    if (!target || !target.pack || !holdsSnow(target.pack)) return by.tellCliloc(1005577); // You can only throw a snowball at something that can throw one back.
    if (by.distanceTo(target) > 10) return by.tellCliloc(500446); // That is too far away.
    if ((thrown.get(by.serial) ?? 0) > by.engine.now()) return by.tellCliloc(1005574);
    // Those whose snow is ready again are forgotten, so the list holds only who threw in the last five seconds.
    for (const [serial, ready] of thrown) if (ready <= by.engine.now()) thrown.delete(serial);
    thrown.set(by.serial, by.engine.now() + 5);
    by.sound(0x145);
    by.animate(9, 1);
    by.engine.fly(by, target, 0x36e4, 7, 0);
    target.tellCliloc(1010572); // You have just been hit by a snowball!
    by.tellCliloc(1010573); // You throw the snowball and hit the target!
  });
}

const snow = [
  item('pile of snow', {
    graphic: 0x0913,
    hue: 0x481,
    onCreate(pile) {
      pile.set('cliloc', 1005578); // a pile of snow
      pile.set('blessed', true);
      pile.setHue(0x481);
    },
    onLook: () => ({ cliloc: 1005578 }),
    onUse: throwSnow,
  }),
  named('dirty snowballs', 0x0e74, 1158833, { hue: 1301, onUse: throwSnow }),
];

// ---- the purse's trinkets -----------------------------------------------------------------------

const trinkets = [
  // Named in words, as the client has no number for it.
  item('krampus coin purse', {
    graphic: 0x0e76,
    since: 'ej',
    onCreate: (purse) => purse.rename("Krampus' Coin Purse"),
  }),
  named('punishin list', 0x46ae, 1158834, {
    alsoGraphics: [0x46af],
    hue: 0x21,
  }),
  named('krampus branch', 3458, 1158835, {
    alsoGraphics: [3473],
    onCreate: (branch) => {
      if (Math.random() < 0.5) branch.engine.setGraphic(branch, 3473);
    },
  }),
];

// ---- the titles -----------------------------------------------------------------------------------

const deeds = [
  named('krampus reward title deed', 0x14f0, 1155604, {
    onUse: (deed, by) => krampus(deed)?.useTitleDeed(deed, by),
    tooltip: (deed) =>
      deed.data['title'] !== undefined
        ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] // ~1_val~
        : [],
  }),
];

// ---- the shield orb ---------------------------------------------------------------------------------

const shieldOrb = named('shield orb', 0xa772, 1126890, {
  armour: 0,
  armourStrength: 20,
  resists: { physical: 0, fire: 0, cold: 0, poison: 1, energy: 0 },
  material: 'Plate',
  gargoyles: false,
  onCreate(orb) {
    orb.set('weight', 1);
    const most = 45 + Math.floor(Math.random() * 16);
    orb.set('hits', most);
    orb.set('maxHits', most);
  },
});

// ---- the candy cane -----------------------------------------------------------------------------------

/** Red and green, each one way and the other: its look and its name. */
const CANES: readonly (readonly [graphic: number, cliloc: number])[] = [
  [0x2bdd, 1031229],
  [0x2bde, 1031230],
  [0x2bdf, 1031231],
  [0x2be0, 1031232],
];
const candyCane = item('candy cane', {
  graphic: 0x2bdd,
  alsoGraphics: [0x2bde, 0x2bdf, 0x2be0],
  onCreate(cane) {
    const [graphic, cliloc] = CANES[Math.floor(Math.random() * CANES.length)]!;
    cane.engine.setGraphic(cane, graphic);
    cane.set('cliloc', cliloc);
    cane.set('blessed', true);
  },
  onLook: (cane) => ({ cliloc: Number(cane.data['cliloc'] ?? 1031229) }),
  onUse(cane, by) {
    if (!by.pack || !cane.isWithin(by.pack) || by.dead) return;
    by.sound(0x3a + Math.floor(Math.random() * 3));
    if (by.body >= 400) by.animate(34, 5);
    cane.consume(1);
    const sweets = by.engine.service<{ sweetEaten(who: Being): void }>('sorcerers-dungeon');
    if (sweets) sweets.sweetEaten(by);
    else by.tellCliloc(1077387); // You feel as if you could eat as much as you wanted!
  },
});

export default [...snow, ...trinkets, ...deeds, shieldOrb, candyCane];

// ---- the whips' and the shield orb's recipes ----------------------------------------------------------

const IRON = [0x1bf2, 0x1bef];
const LEATHER = [0x1081, 0x1082];
/** The whips, a tinker's from Publish 107 ("Crafted via Tinkering -> Miscellaneous"), each of its recipe. */
export const WHIP_RECIPES: readonly Recipe[] = (
  [
    ['barbed whip', 0xa289, 466],
    ['spiked whip', 0xa292, 467],
    ['bladed whip', 0xa28b, 468],
  ] as const
).map(([label, graphic, recipe]): Recipe => ({
  label,
  graphic,
  alsoGraphics: [graphic + 1],
  group: 'Miscellaneous',
  skill: [100, 150],
  needs: [
    { label: 'iron ingot', graphics: IRON, amount: 5 },
    { label: 'leather', graphics: LEATHER, amount: 10 },
  ],
  alsoSkills: [],
  all: false,
  plain: false,
  since: 'ej',
  recipe,
}));
/** The shield orb, a smith's from Publish 111 ("New blacksmith crafting recipe available as Krampus loot"). */
export const SHIELD_ORB_RECIPE: Recipe = {
  label: 'shield orb',
  graphic: 0xa772,
  group: 'Shields',
  skill: [75, 125],
  needs: [{ label: 'iron ingot', graphics: IRON, amount: 8 }],
  alsoSkills: [{ skill: 'Magery', min: 100, max: 100 }],
  all: false,
  plain: false,
  since: 'ej',
  recipe: 357,
};
