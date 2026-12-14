import { announceItem, removeItem } from './inventory.ts';
import type { ItemRecord } from './item.ts';
import { RACE_BODIES, type Mobile, type Race } from './mobile.ts';
import type { World } from './world.ts';

/**
 * What a character's race says of how they look: their body (a man's or a
 * woman's, alive or a ghost), the hair and beard they may have, and the skin
 * they may be. Asked when a character is made, and when their race is changed
 * (Mondain's Legacy's heritage, which a script offers).
 */

const HAIR_LAYER = 11;
const BEARD_LAYER = 16;

/** The body of a race, for a man or a woman, alive or a ghost. */
export function bodyOfRace(race: Race, female: boolean, dead = false): number {
  const [man, woman, manGhost, womanGhost] = RACE_BODIES[race];
  return dead ? (female ? womanGhost : manGhost) : female ? woman : man;
}

/** The colours a gargoyle's horns may be, as the client offers them. */
export const HORN_HUES: readonly number[] = [
  0x709, 0x70b, 0x70d, 0x70f, 0x711, 0x763, 0x765, 0x768, 0x76b, 0x6f3, 0x6f1, 0x6ef, 0x6e4, 0x6e2,
  0x6e0,
];

/** The colour hair (or horns) may be for a race: a gargoyle's one of the horns' colours, the first if not; anyone else's as asked. */
export function hairHueOfRace(hue: number, race: Race): number {
  const own = hue & 0x3fff;
  if (race !== 'gargoyle') return own;
  return HORN_HUES.includes(own) ? own : HORN_HUES[0]!;
}

/** The hair a character of each race may have; anything else is bald. Buns are a woman's, receding hair a man's. */
export function hairFits(itemId: number, race: Race, female: boolean): boolean {
  if (race === 'human')
    return (
      (female ? itemId !== 0x2048 : itemId !== 0x2046) &&
      ((itemId >= 0x203b && itemId <= 0x203d) || (itemId >= 0x2044 && itemId <= 0x204a))
    );
  if (race === 'elf')
    return (
      !(female ? [0x2fcd, 0x2fbf] : [0x2fcc, 0x2fd0]).includes(itemId) &&
      ((itemId >= 0x2fbf && itemId <= 0x2fc2) || (itemId >= 0x2fcc && itemId <= 0x2fd1))
    );
  return female
    ? [0x4261, 0x4262, 0x4273, 0x4274, 0x4275, 0x42b0, 0x42b1, 0x42aa, 0x42ab].includes(itemId)
    : itemId >= 0x4258 && itemId <= 0x425f;
}

/** The beard a man may have: a human's, or a gargoyle's horns. Women and elves have none. */
export function beardFits(itemId: number, race: Race, female: boolean): boolean {
  if (female || race === 'elf') return false;
  if (race === 'gargoyle') return itemId >= 0x42ad && itemId <= 0x42b0;
  return (itemId >= 0x203e && itemId <= 0x2041) || (itemId >= 0x204b && itemId <= 0x204d);
}

/** The elves' skins, as the client offers them. */
export const ELF_SKINS: readonly number[] = [
  0x4de, 0x76c, 0x835, 0x430, 0x24d, 0x24e, 0x24f, 0x0bf, 0x4a7, 0x361, 0x375, 0x367, 0x3e8, 0x3de,
  0x353, 0x903, 0x76d, 0x384, 0x579, 0x3e9, 0x374, 0x389, 0x385, 0x376, 0x53f, 0x381, 0x382, 0x383,
  0x76b, 0x3e5, 0x51d, 0x3e6,
];

/** A skin a race may have, as kept (with the bit that keeps it from being lit): the one asked, or the race's first if it is not one of theirs. */
export function skinOfRace(hue: number, race: Race): number {
  const own = hue & 0x3fff;
  if (race === 'elf') return (ELF_SKINS.includes(own) ? own : ELF_SKINS[0]!) | 0x8000;
  if (race === 'gargoyle') return (own >= 0x6db && own <= 0x6f3 ? own : 0x6db) | 0x8000;
  return (own >= 1002 && own <= 1058 ? own : 1002) | 0x8000;
}

/** How someone is to look, as asked: their skin, and their hair and beard by graphic (0 for none) and colour. */
export interface Looks {
  hue: number;
  hair: number;
  hairHue: number;
  beard: number;
  beardHue: number;
}

const wornOn = (world: World, mobile: Mobile, layer: number): ItemRecord | undefined =>
  world.items
    .childrenOf(mobile.serial)
    .find((item) => item.place.kind === 'equipped' && item.place.layer === layer);

/** Puts hair (or a beard) on someone, or takes it off: what does not fit their race is taken off. */
function setGrowth(
  world: World,
  mobile: Mobile,
  layer: number,
  graphic: number,
  hue: number,
  fits: boolean,
): void {
  const worn = wornOn(world, mobile, layer);
  if (graphic === 0 || !fits) {
    if (worn) removeItem(world, worn);
    return;
  }
  if (worn) {
    world.items.setItemId(worn, graphic);
    world.items.setHue(worn, hue & 0x3fff);
    announceItem(world, worn);
  } else
    announceItem(
      world,
      world.items.create(
        graphic,
        { kind: 'equipped', parent: mobile.serial, layer },
        1,
        hue & 0x3fff,
      ),
    );
}

/**
 * Makes a character one of another race: their body (alive or a ghost) is
 * that race's, their skin one of theirs, and hair or a beard their race may
 * not have is taken off. With `looks`, they take the skin, hair and beard
 * asked (each only as the race allows). Kept with the character. The
 * caller shows the change.
 */
export function changeRace(world: World, mobile: Mobile, race: Race, looks?: Looks): void {
  mobile.race = race;
  mobile.record.race = race;
  // Only a gargoyle has wings: one who is no longer one is on the ground.
  if (race !== 'gargoyle') mobile.flying = false;
  const body = bodyOfRace(race, mobile.female, mobile.dead);
  // The saved body is the living one, which they are given back as they are raised.
  mobile.record.body = bodyOfRace(race, mobile.female);
  mobile.body = body;
  const hue = skinOfRace(looks?.hue ?? mobile.record.hue, race);
  mobile.record.hue = hue;
  mobile.hue = hue;
  const hair = wornOn(world, mobile, HAIR_LAYER);
  const beard = wornOn(world, mobile, BEARD_LAYER);
  const hairGraphic = looks ? looks.hair : (hair?.itemId ?? 0);
  const beardGraphic = looks ? looks.beard : (beard?.itemId ?? 0);
  setGrowth(
    world,
    mobile,
    HAIR_LAYER,
    hairGraphic,
    hairHueOfRace(looks ? looks.hairHue : (hair?.hue ?? 0), race),
    hairFits(hairGraphic, race, mobile.female),
  );
  setGrowth(
    world,
    mobile,
    BEARD_LAYER,
    beardGraphic,
    hairHueOfRace(looks ? looks.beardHue : (beard?.hue ?? 0), race),
    beardFits(beardGraphic, race, mobile.female),
  );
  if (!mobile.npc) world.changes.character(mobile.serial);
}

/**
 * Makes a character a woman or a man: their body (alive or a ghost) is their
 * race's for one, and hair or a beard they may then not have is taken off.
 * Their skin stays as it is. One in another shape for a while (a spell's, a
 * disguise's) keeps it, and has their new body when it ends. Kept with the
 * character. The caller shows the change.
 */
export function changeGender(
  world: World,
  mobile: Mobile,
  female: boolean,
  inAnotherShape = false,
): void {
  const own = mobile.record.body;
  const shaped =
    inAnotherShape ||
    (mobile.body !== own && mobile.body !== bodyOfRace(mobile.race, mobile.female, true));
  mobile.female = female;
  mobile.record.female = female;
  mobile.record.body = bodyOfRace(mobile.race, female);
  if (!shaped) mobile.body = bodyOfRace(mobile.race, female, mobile.dead);
  for (const [layer, fits] of [
    [HAIR_LAYER, hairFits],
    [BEARD_LAYER, beardFits],
  ] as const) {
    const worn = wornOn(world, mobile, layer);
    if (worn && !fits(worn.itemId, mobile.race, female)) removeItem(world, worn);
  }
  if (!mobile.npc) world.changes.character(mobile.serial);
}
