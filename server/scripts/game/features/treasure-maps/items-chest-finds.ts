import { item, type Being, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';

/**
 * The things of Endless Journey's treasure chests (Publish 105, "Forgotten
 * Treasures", game/features/treasure-maps/forgotten-treasures.ts):
 *
 * - the bags a chest's gold, gems and reagents come in (each "a bag", of
 *   its own look; a plain bag where the client has not the art);
 * - the Legendary Mapmaker's Glasses, elven glasses of one to five points
 *   of Cartography, exceptional;
 * - the gargish octopus necklace, the gargoyles' octopus necklace;
 * - the decorations: the three ancient weapons, the hourglass, a piece of a
 *   coffin (Malas's), and the decorative minor artifacts the chests give
 *   besides the paragons' (the Candelabra of Souls, the Admiral's Hearty Rum
 *   and the ancient ship model of the HMS Cape: these three from Samurai
 *   Empire on, when the deepest chests of before began to hold them);
 * - the Shield Engraving Tool, which engraves a shield as the weapon
 *   engraving tool does a weapon (game/features/veteran-rewards/items-reward-items.ts), ten times;
 * - the Circuit, Cylinder and Slider Trap Training Kits, which the Remove
 *   Trap skill is aimed at for their puzzles; used, each says so (1159008).
 *
 * The skull tiled floor is an add-on (game/housing/addons-items.ts), the master skeleton key a
 * skeleton key (game/items/lockpick.ts), the skull weapons and the octopus necklace
 * the catalogue's.
 */

/** A treasure chest's bag: its own look where the client's art has it as a container, a plain bag's otherwise. */
const lootBag = (key: string, graphic: number) =>
  item(key, {
    graphic,
    alsoGraphics: [graphic + 1],
    since: 'ej',
    onCreate(bag) {
      bag.set('cliloc', 1048032); // a bag
      if (!bag.isContainer) bag.engine.setGraphic(bag, 0x0e76);
    },
    onLook: () => ({ cliloc: 1048032 }),
  });

/** A decoration that turns (its other look the next graphic). */
const decoration = (key: string, graphic: number, cliloc: number, artifact = false) =>
  item(key, {
    graphic,
    alsoGraphics: [graphic + 1],
    since: 'ej',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (artifact) thing.set('artifact', true);
    },
    onLook: () => ({ cliloc }),
  });

const used = (_kit: Thing, by: Being): void => by.tellCliloc(1159008); // That appears to be trapped, using the remove trap skill would yield better results...

const kit = (key: string, cliloc: number) =>
  item(key, {
    graphic: 0xa393,
    since: 'ej',
    onCreate: (thing) => thing.set('cliloc', cliloc),
    onLook: () => ({ cliloc }),
    onUse: used,
  });

export default [
  lootBag('bag of gold', 0xa331),
  lootBag('bag of gems', 0xa333),
  lootBag('bag of reagents', 0xa32f),
  item('legendary mapmakers glasses', {
    graphic: 0x2fb8,
    armour: 30,
    resists: { physical: 2, fire: 4, cold: 4, poison: 3, energy: 2 },
    material: 'Leather',
    meditation: 0,
    gargoyles: false,
    since: 'ej',
    onCreate(glasses) {
      dressArtifact(glasses, {
        key: 'legendary mapmakers glasses',
        cliloc: 1159023, // Legendary Mapmaker's Glasses
        graphic: 0x2fb8,
        hues: [0],
        skillBonuses: { Cartography: 1 + Math.floor(Math.random() * 5) },
      });
      glasses.set('quality', 'exceptional');
    },
  }),
  item('gargish octopus necklace', {
    graphic: 0xa34a,
    race: 'gargoyle',
    since: 'ej',
    onCreate: (necklace) => necklace.set('cliloc', 1125826), // gargish octopus necklace
  }),
  decoration('ancient weapon 1', 0xa33b, 1125811, true),
  decoration('ancient weapon 2', 0xa33d, 1125811, true),
  decoration('ancient weapon 3', 0xa33f, 1125811, true),
  decoration('decorative hourglass', 0xa339, 1125809),
  item('coffin piece', {
    graphic: 7481,
    alsoGraphics: [7480, 7479, 7452, 7451, 7450],
    since: 'hs',
    onCreate(piece) {
      const looks = [7481, 7480, 7479, 7452, 7451, 7450];
      piece.engine.setGraphic(piece, looks[Math.floor(Math.random() * looks.length)]!);
      piece.set('cliloc', 1116783); // a coffin
      piece.set('artifact', true);
    },
  }),
  item('candelabra of souls', {
    graphic: 0x0b26,
    since: 'aos',
    onCreate(thing) {
      thing.set('cliloc', 1063478); // Candelabra of Souls
      thing.set('artifact', true);
    },
  }),
  item('admirals hearty rum', {
    graphic: 0x099f,
    hue: 0x66c,
    since: 'aos',
    onCreate(thing) {
      thing.set('cliloc', 1063477); // The Admiral's Hearty Rum
      thing.set('artifact', true);
    },
  }),
  item('ancient ship model of the hms cape', {
    graphic: 0x14f3,
    hue: 0x37b,
    since: 'aos',
    onCreate(thing) {
      thing.set('cliloc', 1063476); // an ancient ship model of the HMS Cape
      thing.set('artifact', true);
    },
  }),
  item('shield engraving tool', {
    graphic: 0x1eb8,
    hue: 1165,
    since: 'ej',
    onCreate(tool) {
      tool.set('cliloc', 1159004); // Shield Engraving Tool
      tool.set('uses', 10);
    },
    onUse: (tool, by) =>
      by.engine
        .service<{ useEngravingTool(tool: Thing, by: Being): void }>('veteran-reward-items')
        ?.useEngravingTool(tool, by),
    tooltip: (tool) => [{ cliloc: 1060584, args: String(Number(tool.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
  }),
  kit('circuit trap training kit', 1159014),
  kit('cylinder trap training kit', 1159015),
  kit('slider trap training kit', 1159016),
];
