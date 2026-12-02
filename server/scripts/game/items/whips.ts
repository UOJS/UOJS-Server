import { item, type ItemKind, type WeaponNumbers } from '@uojs/server/scripting';

/**
 * Endless Journey's whips (Publish 103, December 2018, with the Krampus
 * encounter: "Whips (bladed, spiked, barbed)"): one-handed, of 20 strength,
 * 13 to 17 harm and a swing of three and a quarter seconds, each with
 * Whirlwind Attack for its second move.
 *
 * - The barbed whip (1125641) is a mace's, with Concussion Blow;
 * - the bladed whip (1125643) a sword's, with Bleed Attack;
 * - the spiked whip (1125634) a fencer's, with Armor Pierce.
 *
 * Rising Tide's Whips of Plundering (game/features/rising-tide/items.ts) are made on them.
 */
/** A whip's numbers as a weapon, by its kind. */
export const WHIP_WEAPONS: Readonly<Record<string, WeaponNumbers>> = Object.fromEntries(
  (
    [
      ['barbed whip', 'Mace Fighting', 'ConcussionBlow', 9],
      ['bladed whip', 'Swordsmanship', 'BleedAttack', 9],
      ['spiked whip', 'Fencing', 'ArmorPierce', 10],
    ] as const
  ).map(([key, skill, first, action]): [string, WeaponNumbers] => [
    key,
    {
      skill,
      damage: [13, 17],
      speed: 30,
      strength: 20,
      action,
      hitSound: 0x23b,
      missSound: 0x23a,
      aos: {
        damage: [13, 17],
        speed: 30,
        strength: 20,
        abilities: [first, 'WhirlwindAttack'],
        ml: { damage: [13, 17], seconds: 3.25, strength: 20 },
      },
    },
  ]),
);

const whip = (key: string, graphic: number, cliloc: number): ItemKind =>
  item(key, {
    graphic,
    alsoGraphics: [graphic + 1],
    since: 'ej',
    weapon: WHIP_WEAPONS[key]!,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      thing.set('weight', 5);
      // Of 30 to 60 durability, whole.
      const most = 30 + Math.floor(Math.random() * 31);
      thing.set('hits', most);
      thing.set('maxHits', most);
    },
  });

export default [
  whip('barbed whip', 0xa289, 1125641),
  whip('bladed whip', 0xa28b, 1125643),
  whip('spiked whip', 0xa292, 1125634),
];
