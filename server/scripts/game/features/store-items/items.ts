import { item, type ItemKind, type Thing } from '@uojs/server/scripting';
import { STORE_DECORATIONS, STORE_SETS } from './_data.ts';
import type { StoreItems } from './index.ts';

/**
 * Endless Journey's Ultima Store items, made by staff (game/features/store-items/index.ts
 * says what they do): the Virtue Shield, the decorative sets and their pieces
 * (their add-on deeds are game/housing/addons.ts's), the decorative
 * guildstones, the Capybara's statuette, the Enchanted Soulstone Vessel and
 * the Pet Whistle. Each is blessed.
 */
const store = (thing: Thing): StoreItems | undefined =>
  thing.engine.service<StoreItems>('store-items');
const bless = (thing: Thing, cliloc: number, weight?: number): void => {
  thing.set('cliloc', cliloc);
  thing.set('blessed', true);
  if (weight !== undefined) thing.set('weight', weight);
};

const decorations: ItemKind[] = STORE_DECORATIONS.map((one) =>
  item(one.key, {
    graphic: one.graphics[0]!,
    ...(one.graphics.length > 1 ? { alsoGraphics: one.graphics.slice(1) } : {}),
    since: 'ej',
    onCreate(thing) {
      bless(thing, one.cliloc, 1);
      if (one.does) thing.set('does', one.does);
    },
    ...(one.does && one.does !== 'well'
      ? { onUse: (thing: Thing, by) => store(thing)?.use(thing, by) }
      : {}),
    ...(one.does === 'well'
      ? { onReceive: (thing: Thing, given: Thing, by) => store(thing)?.receive(thing, given, by) }
      : {}),
    ...(one.does === 'guildstone'
      ? { tooltip: (thing: Thing) => store(thing)?.tooltip(thing) ?? [] }
      : {}),
  }),
);

const sets: ItemKind[] = STORE_SETS.map((set) =>
  item(set.key, {
    graphic: set.graphic,
    since: 'ej',
    onCreate(box) {
      box.set('cliloc', set.cliloc);
      for (const [kind, count] of set.contents)
        for (let i = 0; i < count; i++) box.add(kind, 1, { apart: true });
      if (set.box) {
        const inner = box.add(set.box.graphic, 1, { apart: true });
        for (const [kind, count] of set.box.contents)
          for (let i = 0; i < count; i++) inner?.add(kind, 1, { apart: true });
      }
    },
  }),
);

export default [
  ...decorations,
  ...sets,
  item('virtue shield', {
    graphic: 0x7818,
    since: 'ej',
    armour: 8,
    material: 'Plate',
    resists: { physical: 8, fire: 8, cold: 8, poison: 8, energy: 8 },
    onCreate(shield) {
      bless(shield, 1109616); // Virtue Shield
      shield.set('properties', { spellChanneling: 1, defendChance: 10 });
      shield.set('hits', 255);
      shield.set('maxHits', 255);
      shield.set('artifact', true);
    },
    onEquip: (shield, by) => store(shield)?.equipShield(shield, by),
  }),
  item('capybara statuette', {
    graphic: 0xa57b,
    since: 'ej',
    onCreate: (statuette) => bless(statuette, 1159492), // Capybara
    onUse: (statuette, by) => store(statuette)?.use(statuette, by),
  }),
  item('enchanted soulstone vessel', {
    graphic: 0xa73f,
    since: 'ej',
    onCreate: (vessel) => bless(vessel, 1126839), // Enchanted Soulstone Vessel
    tooltip: (vessel) => store(vessel)?.tooltip(vessel) ?? [],
  }),
  item('pet castle deed', {
    graphic: 0x14f0,
    since: 'ej',
    onCreate(deed) {
      bless(deed, 1159587); // Deed to Pet Castle
      deed.set('uses', 30);
    },
    onUse: (deed, by) => store(deed)?.use(deed, by),
    tooltip: (deed) => store(deed)?.tooltip(deed) ?? [],
  }),
  item('pet castle piece', {
    graphic: 42813,
    since: 'ej',
    onCreate: (piece) => piece.set('cliloc', 1159586), // Pet Castle
    tooltip: (piece) => store(piece)?.tooltip(piece) ?? [],
  }),
  item('pet whistle', {
    graphic: 0xa4e7,
    since: 'ej',
    onCreate: (whistle) => bless(whistle, 1126239), // whistle
    onUse: (whistle, by) => store(whistle)?.use(whistle, by),
    tooltip: (whistle) => store(whistle)?.tooltip(whistle) ?? [],
  }),
];
