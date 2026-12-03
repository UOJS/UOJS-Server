import {
  item,
  system,
  type Being,
  type Creature,
  type EraKey,
  type ItemKind,
  type SystemKind,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import type { Potions } from '../../items/potions.ts';
import type { Pets } from '../../creatures/pets.ts';
import type { HairStylists } from '../../people/hair-stylists.ts';
import type { Statuettes } from '../../items/statuettes.ts';
import { OTHER_STATUETTES } from '../../items/statuettes-items.ts';
import { Sheet, previews, windowKind } from '../../_ui/index.ts';
import type { ParrotPerches } from './parrot-perch.ts';

/**
 * What Mondain's Legacy's peerless leave on their bodies, beside their
 * gold, loot and artifacts: the trophies of each fight. Most are only
 * something to set about a house, each with its own name and look (a few
 * drawn at random as one is made: a tombstone, a mushroom, a tray). Some do
 * more:
 *
 * - The pet parrot asks, double-clicked in its owner's pack, for the parrot
 *   perch to set it on (1072612), and sits there
 *   (game/features/peerless/parrot-perch.ts).
 * - Melisande's fermented wine is a greater explosion potion in a wine
 *   bottle's look: lit, thrown and bursting as one ("It looks explosive.").
 * - Melisande's hair dye, double-clicked in the pack, shows its colour and
 *   asks; used, it dyes the hair (501199) and is gone; one with no hair is
 *   told so (502623).
 * - The five statuettes (the Shimmering Effusion's, its helpers', and the
 *   Tragic Remains of the Travesty) are blessed, and turned on and locked
 *   down in a house cry out as someone passes, as monster statuettes do
 *   (game/items/statuettes.ts): the Effusion's three helpers in its voice.
 * - The five creatures imprisoned in crystal (an albino squirrel, a ferret,
 *   a dog, the grizzled mare, Paroxysmus's swamp dragon), double-clicked in
 *   the pack, warn that the crystal breaks and the creature, bonded, is gone
 *   if released (1075084); broken, the creature comes out its breaker's pet,
 *   bonded at once (1049666), with a hundred in Wrestling, Tactics, Resisting
 *   Spells and Anatomy, and is gone when its master lets it go.
 */

const random = (n: number): number => Math.floor(Math.random() * n);
const oneOf = <T>(from: readonly T[]): T => from[random(from.length)]!;
const between = (low: number, high: number): number => low + random(high - low + 1);

const inPack = (thing: Thing, by: Being): boolean =>
  by.pack !== undefined && thing.isWithin(by.pack);

/** A thing to set about a house: a name and a look, and a colour or a look drawn as it is made. */
function trophy(
  key: string,
  name: string,
  graphic: number,
  more: Partial<ItemScript> & { looks?: readonly number[]; hues?: () => number } = {},
): ItemKind {
  const { looks, hues, ...script } = more;
  return item(key, {
    name,
    graphic,
    since: 'ml',
    ...script,
    onCreate(thing) {
      if (looks) thing.engine.setGraphic(thing, oneOf(looks));
      if (hues) thing.setHue(hues());
      script.onCreate?.(thing);
    },
  });
}

/** The crystal's warning: its own kind, so it never takes another window's place. */
const CRYSTAL_WINDOW = windowKind(0x7f80, import.meta.url, 'a crystal broken');
/** Melisande's hair dye's window. */
const DYE_WINDOW = windowKind(0x7f81, import.meta.url, "Melisande's hair dye");

/** What the warning says: the client's words, their colour (as 15 bits), and its kind. */
export interface WarningView {
  /** The client's words for what is about to happen. */
  text: number;
  /** The colour of its words and of its answers'. */
  color: number;
  kind?: number;
}

/**
 * A warning to confirm, as the game's are drawn: "Warning!" on the quest
 * windows' dark see-through backing and border, the words, a round button to
 * break the crystal (on) and one to close, and the confirm button. It stands
 * for `'confirm'`; it goes on only with Break the crystal on
 * (`answer.on('break')`). The peerless pad's way out is the same window.
 */
export function warningSheet(view: WarningView): Sheet<'confirm'> {
  return new Sheet<'confirm'>({
    width: 348,
    height: 262,
    frame: 0,
    at: [120, 50],
    closable: false,
    ...(view.kind !== undefined ? { kind: view.kind } : {}),
  })
    .tiled(0, 0, 348, 262, 0xa8e)
    .alpha(0, 0, 348, 262)
    .picture(0, 15, 0x27a8)
    .tiled(0, 30, 17, 200, 0x27a7)
    .picture(0, 230, 0x27aa)
    .picture(15, 230, 0x280c)
    .tiled(30, 0, 300, 17, 0x280a)
    .picture(315, 0, 0x280e)
    .picture(15, 244, 0x280c)
    .tiled(30, 244, 300, 17, 0x280a)
    .picture(315, 244, 0x280e)
    .picture(330, 15, 0x27a8)
    .tiled(330, 30, 17, 200, 0x27a7)
    .picture(330, 230, 0x27aa)
    .picture(333, 2, 0x2716)
    .picture(315, 248, 0x2716)
    .picture(2, 248, 0x2716)
    .picture(2, 2, 0x2716)
    .cliloc(25, 25, 200, 20, 1075083, 0x7d00) // <center>Warning!</center>
    .picture(25, 40, 0xbbf)
    .cliloc(25, 55, 300, 120, view.text, view.color)
    .radio(25, 175, 'break', { on: true, art: [0x25f8, 0x25fb] })
    .radio(25, 210, 'close', { art: [0x25f8, 0x25fb] })
    .cliloc(60, 180, 280, 20, 1074976, view.color) // Break the crystal
    .cliloc(60, 215, 280, 20, 1074977, view.color) // Close
    .button(265, 220, 'confirm', [0xf7, 0xf8], { id: 2 });
}

/** The crystal's warning: it breaks, and the creature, bonded, is gone if released. */
const crystalWarning = (): Sheet<'confirm'> =>
  // This statuette will be destroyed when its trapped creature is summoned. The creature will be bonded to you but will disappear if released. <br><br>Do you wish to proceed?
  warningSheet({ text: 1075084, color: 0x7fff, kind: CRYSTAL_WINDOW });

previews(
  'crystal warning',
  { 'a creature in a crystal': crystalWarning },
  {
    description:
      "A peerless trophy's crystal double-clicked: break it to free the creature in it, or leave it.",
    file: import.meta.url,
  },
);

/** A creature imprisoned in a crystal: broken in its owner's pack, it is theirs, bonded, for as long as they keep it. Clean Up Britannia's Vollem Held in Crystal (High Seas) is one too. */
export function imprisoned(
  key: string,
  name: string,
  graphic: number,
  creature: string,
  hue = 0,
  since: EraKey = 'ml',
): ItemKind {
  return item(key, {
    name,
    graphic,
    ...(hue ? { hue } : {}),
    since,
    onUse(thing, by) {
      if (!inPack(thing, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      // This statuette will be destroyed when its trapped creature is summoned. The creature will be bonded to you but will disappear if released. <br><br>Do you wish to proceed?
      crystalWarning().showThen(by, (answer) => {
        if (answer?.pressed !== 'confirm' || !answer.on('break')) return;
        if (!thing.exists || !inPack(thing, by) || by.dead) return;
        release(thing, by, creature);
      });
    },
    tooltip: () => [{ cliloc: 1049646 }], // (summoned)
  });
}

/** The creatures that come out of the crystals, and are gone when let go. */
export const FREED: ReadonlySet<string> = new Set([
  'albinosquirrel',
  'shimmeringferret',
  'travestydog',
  'grizzledmare',
  'paroxysmusswampdragon',
  'vollemheld',
]);

function release(thing: Thing, by: Being, kind: string): void {
  const engine = by.engine;
  const pets = engine.service<Pets>('pets');
  if (!pets) return;
  // What comes out of a crystal is the creature it held, never a paragon.
  const make = () => engine.makeCreature(kind, { map: by.map, x: by.x, y: by.y, z: by.z }, 0);
  const made =
    engine.service<{ notBorn<T>(make: () => T): T }>('paragons')?.notBorn(make) ?? make();
  if (!made) return;
  if (pets.handsFull(by) + pets.slotsOf(made) > pets.hands) {
    engine.remove(made);
    return by.tellCliloc(1049607); // You have too many followers to control that creature.
  }
  pets.adopt(made as Creature, by);
  if (made.masterSerial !== by.serial) return engine.remove(made);
  by.tellCliloc(502799, made); // It seems to accept you as master.
  pets.bond(made);
  by.tellCliloc(1049666); // Your pet has bonded with you!
  for (const skill of ['Wrestling', 'Tactics', 'Resisting Spells', 'Anatomy'])
    made.setSkill(skill, 100);
  const sound = made.natural?.sound;
  engine.sparkle({ map: made.map, x: made.x, y: made.y, z: made.z }, 0x3728, sound ?? 0);
  thing.remove();
}

/** A statuette that is no monster statuette, which cries out all the same: blessed, turned on and off by its house's owner. */
function figure(key: string, name: string, more: Partial<ItemScript> = {}): ItemKind {
  const type = OTHER_STATUETTES.find((one) => one.key === key)!;
  return item(key, {
    name,
    graphic: type.graphic,
    since: 'ml',
    ...more,
    onCreate(thing) {
      thing.set('figure', key);
      thing.set('blessed', true);
      more.onCreate?.(thing);
    },
    onUse(thing, by) {
      by.engine.service<Statuettes>('statuettes')?.use(thing, by);
    },
    tooltip(thing) {
      return [{ cliloc: thing.data['turnedOn'] === true ? 502695 : 502696 }]; // turned on / turned off
    },
  });
}

const PARROT_HUES = [0x3, 0xd, 0x13, 0x1c, 0x21, 0x30, 0x3f, 0x44, 0x59, 0x62, 0x71];
/** A 24-bit colour as the client's windows take it, in 15 bits. */
const c15 = (rgb: number): number =>
  (((rgb >> 19) & 0x1f) << 10) | (((rgb >> 11) & 0x1f) << 5) | ((rgb >> 3) & 0x1f);

/** What the hair dye's window shows: the dye's colour. */
export interface DyeView {
  hue: number;
}

/**
 * Melisande's hair dye, as the game draws it: the dye's picture in its
 * colour, what it does, and Use Permanent Hair Dye with its button.
 */
export function dyeSheet(view: DyeView): Sheet<'dye'> {
  return (
    new Sheet<'dye'>({ width: 340, height: 200, frame: 3600, at: [200, 200], kind: DYE_WINDOW })
      .panel(0, 0, 100, 100, 3600)
      .panel(100, 140, 227, 50, 9270)
      .picture(-39, -23, 50702, Math.max(0, view.hue - 1))
      // This special hair dye is made of a unique mixture of leaves, permanently changing one's hair color until another dye is used.
      .cliloc(110, 25, 205, 80, 1074396, c15(0x0080ff))
      .cliloc(120, 155, 160, 20, 1074395, c15(0x00ffff)) // Use Permanent Hair Dye
      .button(290, 157, 'dye', [0x7538, 0x7539], { id: 1 })
  );
}

previews(
  'melisandes hair dye',
  {
    'a green dye': () => dyeSheet({ hue: 0x480 }),
    'the last shade': () => dyeSheet({ hue: 0x499 }),
  },
  {
    description:
      "Melisande's hair dye double-clicked in the pack: its colour, and the button to use it.",
    file: import.meta.url,
  },
);

function useHairDye(dye: Thing, by: Being): void {
  if (!inPack(dye, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  dyeSheet({ hue: dye.hue }).showThen(by, (answer) => {
    if (answer?.pressed !== 'dye') return;
    if (!dye.exists || !inPack(dye, by)) return by.tellCliloc(1042010); // You must have the object in your backpack to use it.
    const stylists = by.engine.service<HairStylists>('hair-stylists');
    if (!stylists?.hairOf(by).hair) return by.tellCliloc(502623); // You have no hair to dye and you cannot use this.
    stylists.setColour(by, dye.hue, { hair: true });
    by.tellCliloc(501199); // You dye your hair
    dye.remove();
    by.sound(0x4e);
  });
}

const drops: ItemKind[] = [
  // ---- Lady Melisande ----
  trophy('pet parrot', 'pet parrot', 0x20ee, {
    hues: () => oneOf(PARROT_HUES),
    onUse(thing, by) {
      if (!inPack(thing, by)) return by.tellCliloc(1042004); // That must be in your pack for you to use it.
      by.tellCliloc(1072612); // Target the Parrot Perch you wish to place this Parrot upon.
      by.pickThen((picked) => {
        if (!picked || !thing.exists || !inPack(thing, by)) return;
        // The perch is game/features/peerless/parrot-perch.ts's.
        const perches = by.engine.service<ParrotPerches>('parrot-perches');
        if (perches) perches.perch(thing, by, picked.thing);
        else by.tellCliloc(1072614); // You must place the Parrot on a Parrot Perch.
      });
    },
  }), // 1074281
  trophy('eternally corrupt tree', 'Eternally Corrupt Tree', 0x20fa, {
    hues: () => between(0x899, 0x8b0),
  }), // 1072093
  item('melisandes fermented wine', {
    name: "Melisande's Fermented Wine",
    graphic: 0x099b,
    since: 'ml',
    onCreate(thing) {
      thing.set('potion', 'greater explosion potion');
      thing.setHue(oneOf([0xb, 0xf, 0x48d]));
    },
    onUse: (thing, by) => by.engine.service<Potions>('potions')?.drink(by, thing),
    tooltip: () => [{ cliloc: 1074502 }], // It looks explosive.
  }), // 1072114
  trophy('melisandes hair dye', 'Hair Dye', 0x0eff, {
    hues: () => between(0x47e, 0x499),
    onUse: useHairDye,
  }), // 1041088
  imprisoned(
    'albino squirrel imprisoned in crystal',
    'An Albino Squirrel Imprisoned in a Crystal',
    0x1f1c,
    'albinosquirrel',
    0x482,
  ), // 1075004

  // ---- the Monstrous Interred Grizzle ----
  trophy('tombstone of the damned', 'Tombstone of the Damned', 0x0ed7, {
    looks: [0xed7, 0xed8, 0xed9, 0xeda, 0xedb, 0xedc, 0xedd, 0xede],
  }), // 1072123
  trophy('glob of monsterous interred grizzle', 'Glob of Monsterous Interred Grizzle', 0x02f3), // 1072117
  trophy('monsterous interred grizzle maggots', 'Monsterous Interred Grizzle Maggots', 0x2633), // 1075090
  trophy('grizzled skull collection', 'Grizzled Skull collection', 0x21fc), // 1072116
  imprisoned('grizzled mare statuette', 'Grizzled Mare Statuette', 0x2617, 'grizzledmare'), // 1074475

  // ---- the Shimmering Effusion ----
  trophy('shimmering crystals', 'Shimmering Crystals', 0x2206, {
    looks: [
      0x2206, 0x2207, 0x2208, 0x2209, 0x220a, 0x220b, 0x220c, 0x220d, 0x220e, 0x2210, 0x2211,
      0x2212, 0x2213, 0x2214, 0x2215, 0x2216, 0x2217, 0x2218, 0x221a, 0x221b, 0x221c, 0x221d,
      0x221e, 0x221f, 0x2220, 0x2221, 0x2222, 0x2224, 0x2225, 0x2226, 0x2227, 0x2228, 0x2229,
      0x222a, 0x222b, 0x222c,
    ],
  }), // 1075095
  figure('shimmering effusion statuette', 'Shimmering Effusion Statuette'), // 1074503
  figure('corporeal brume statuette', 'Corporeal Brume Statuette'), // 1074506
  figure('mantra effervescence statuette', 'Mantra Effervescence Statuette'), // 1074505
  figure('fetid essence statuette', 'Fetid Essence Statuette'), // 1074504
  imprisoned(
    'ferret imprisoned in crystal',
    'a ferret imprisoned in a crystal',
    0x1f19,
    'shimmeringferret',
  ),

  // ---- the Dread Horn ----
  trophy('tainted mushroom', 'Dread Horn Tainted Mushroom', 0x222e, {
    looks: [0x222e, 0x222f, 0x2230, 0x2231],
  }), // 1075088
  trophy('mangled head of dreadhorn', 'The Mangled Head of Dread Horn', 0x3156, {
    alsoGraphics: [0x3157],
  }), // 1072088
  trophy('horn of the dreadhorn', 'Horn of the Dread', 0x315c, { alsoGraphics: [0x315d] }), // 1072089

  // ---- the Travesty ----
  trophy('orders from minax', 'Orders from Minax', 0x2279, {
    onCreate: (thing) => thing.set('blessed', true),
  }), // 1074639
  trophy('travestys sushi preparations', "Travesty's Sushi Preparations", 0x1e15, {
    looks: [0x1e15, 0x1e16],
  }), // 1075093
  trophy('travestys fine teakwood tray', "Travesty's Fine Teakwood Tray", 0x0991, {
    looks: [0x991, 0x992],
  }), // 1075094
  trophy('travestys collection of shells', "Travesty's Collection of Shells", 0x0fd3), // 1072090
  figure('tragic remains of travesty', 'Tragic Remains of the Travesty', {
    onCreate(thing) {
      thing.engine.setGraphic(thing, between(0x122a, 0x122f));
      thing.setHue(oneOf([0x11e, 0x846]));
    },
  }), // 1074500
  imprisoned('imprisoned dog', 'An Imprisoned Dog', 0x1f1c, 'travestydog', 0x485), // 1075091

  // ---- Chief Paroxysmus ----
  trophy('paroxysmus dinner', "Paroxysmus' Dinner", 0x1e95), // 1072086
  trophy('paroxysmus corroded stein', "Paroxysmus' Corroded Stein", 0x09d6), // 1072083
  trophy('string of parts of paroxysmus victims', "String of Parts of Paroxysmus' Victims", 0x0fd2), // 1072082
  trophy('sweat of paroxysmus', 'Sweat of Paroxysmus', 0x0f01), // 1072081
  imprisoned(
    'paroxysmus swamp dragon statuette',
    "Paroxysmus' Swamp Dragon",
    0x2619,
    'paroxysmusswampdragon',
    0x851,
  ), // 1072084
];

/** The creatures freed from crystals are gone when their masters let them go. */
const freedGo: SystemKind = system(
  'peerless-drops',
  ({ engine, shard, on, after }) => {
    on('pet.released', (data) => {
      const serial = (data['pet'] as { serial?: unknown } | undefined)?.serial;
      if (typeof serial !== 'number') return;
      // Once the letting go is done.
      after(0, () => {
        const pet = shard.being(serial);
        if (pet && !pet.isPlayer && FREED.has(pet.kind) && pet.masterSerial === undefined)
          engine.remove(pet);
      });
    });
  },
  "The peerless bosses' trophies: the creatures freed from their crystals are gone when let go.",
);

export default [...drops, freedGo];
