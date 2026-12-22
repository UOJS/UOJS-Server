import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { HOUSE_TYPES, type Houses } from './houses.ts';
import { useKeyOn } from '../items/keys.ts';

/**
 * What housing is bought, opened and run with (game/housing/houses.ts): a deed for each classic house; from Age of Shadows on the
 * architect's placement tool; a house's keys before Age of Shadows, and a
 * key ring to carry them on; and the house sign, which opens the house's menu.
 */
const houses = (by: Being): Houses | undefined => by.engine.service<Houses>('houses');

const deeds: ItemKind[] = HOUSE_TYPES.map((type) =>
  item(type.deed, {
    name: `deed to a ${type.deed.replace(/ deed$/, '')}`,
    graphic: 0x14f0,
    onUse: (deed, by) => houses(by)?.useDeed(deed, by),
  }),
);

const placementTool = item('house placement tool', {
  name: 'a house placement tool',
  graphic: 0x14f6,
  onCreate(tool) {
    tool.set('cliloc', 1060651); // a house placement tool
    tool.set('blessed', true);
    tool.set('weight', 3);
  },
  onUse: (tool, by) => houses(by)?.usePlacementTool(tool, by),
});

/**
 * A gold key, to a house's doors by its value. Used, it asks what to use it on, as any key does (game/items/keys.ts):
 * a door of its house is locked or unlocked with it, before Age of Shadows; itself, to be given a description.
 */
const houseKey = item('house key', {
  graphic: 0x100e,
  onUse(key, by) {
    let carried = false;
    for (let at: Thing | undefined = key; at && !carried; at = at.container)
      carried = at.holder?.is(by) === true;
    if (!carried) return by.tellCliloc(501661); // That key is unreachable.
    if (!Number(key.data['keyValue'] ?? 0)) return by.tell('This key is blank.');
    useKeyOn(key, by);
  },
  // Its description, after its name.
  onLook(key) {
    const description = key.data['description'];
    return typeof description === 'string' && description ? `a key (${description})` : undefined;
  },
});

/** Up to twenty keys on a ring, a house's or a chest's (items/keys.ts): a key dropped on it goes on; used, it gives them all back. */
const keyRing = item('key ring', {
  graphic: 0x1011,
  onReceive(ring, key, by) {
    if (key.kind !== 'house key' && key.kind !== 'key') return false;
    const keys = (ring.data['keys'] as number[] | undefined) ?? [];
    const value = Number(key.data['keyValue'] ?? 0);
    if (!value) {
      by.tellCliloc(501689); // Only non-blank keys can be put on a keyring.
      return false;
    }
    if (keys.length >= 20) {
      by.tellCliloc(1008138); // This keyring is full.
      return false;
    }
    ring.set('keys', [...keys, value]);
    ring.set('houses', [
      ...((ring.data['houses'] as number[] | undefined) ?? []),
      Number(key.data['house'] ?? 0),
    ]);
    // What each key was, and a chest key's description, to be given back as it was.
    const kinds = (ring.data['kinds'] as string[] | undefined) ?? keys.map(() => 'house key');
    ring.set('kinds', [...kinds, key.kind]);
    const descriptions =
      (ring.data['descriptions'] as (string | null)[] | undefined) ?? keys.map(() => null);
    const description = key.data['description'];
    ring.set('descriptions', [
      ...descriptions,
      typeof description === 'string' ? description : null,
    ]);
    by.tellCliloc(501691); // You put the key on the keyring.
    return true;
  },
  onUse(ring, by) {
    const keys = (ring.data['keys'] as number[] | undefined) ?? [];
    const housesOf = (ring.data['houses'] as number[] | undefined) ?? [];
    if (keys.length === 0) return by.tell('The keyring is empty.');
    const kinds = (ring.data['kinds'] as string[] | undefined) ?? [];
    const descriptions = (ring.data['descriptions'] as (string | null)[] | undefined) ?? [];
    keys.forEach((value, i) => {
      const kind = kinds[i] === 'key' ? 'key' : 'house key';
      const key = by.give(kind, 1);
      key?.set('keyValue', value);
      if (kind === 'house key') key?.set('house', housesOf[i] ?? 0);
      if (descriptions[i]) key?.set('description', descriptions[i]);
    });
    ring.set('keys', undefined);
    ring.set('houses', undefined);
    ring.set('kinds', undefined);
    ring.set('descriptions', undefined);
    by.tellCliloc(501685); // You open the keyring.
  },
});

/** The sign before a house, and the shop signs it may be changed for (from Mondain's Legacy the library's and the beekeeper's too). */
const SIGNS = [0x0bd1, 0x0bd2, ...Array.from({ length: 108 }, (_, i) => 0x0ba3 + i), 2966, 3140];
const houseSign = item('house sign', {
  graphic: SIGNS[0]!,
  alsoGraphics: SIGNS.slice(1),
  everyOne: true,
  onUse(sign: Thing, by: Being) {
    if (by.engine.houseOf(sign)) houses(by)?.useSign(sign, by);
  },
  onLook: (sign) => sign.engine.service<Houses>('houses')?.signLook(sign),
  tooltip: (sign) => sign.engine.service<Houses>('houses')?.signTooltip(sign),
});

export default [...deeds, placementTool, houseKey, keyRing, houseSign];
