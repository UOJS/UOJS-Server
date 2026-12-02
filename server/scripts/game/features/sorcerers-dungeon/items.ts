import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { ELF_NAMES } from './_data.ts';
import type { SorcerersDungeon } from './index.ts';

/**
 * The Treasures of the Sorcerer's Dungeon's things, from Time of Legends
 * (Publish 98; what they do is game/features/sorcerers-dungeon/index.ts):
 *
 * - The cursed jack o' lantern (1157626) Jack the Pumpkin King leaves about
 *   his attackers: cut with a blade, or it hatches an undead.
 * - The Researcher's rewards: Jack's Bag of Tricks (1157656), the Serpent's
 *   Jawbone (1157654), the Jack in the Box (1157655: wound, a sound, and
 *   nine seconds on it springs open for five; then twenty seconds before it
 *   may be wound again, 501789), the Shackled Heart of the Pumpkin King
 *   (1157653: "Thou shall know the pain of a chained heart...", 1157631,
 *   and its user bleeds on the floor five times two seconds apart, harming
 *   nobody; "You are already bleeding!", 1157630, while it runs), and the
 *   deed for a reward title (1155604). The Sterling Silver Ring and the
 *   Talons and Boots of Escaping are the Treasures of Doom's and Kotl City's.
 * - What the bag gives: rancid reindeer meat (1157634, "*It smells
 *   terrible!*"), a glass candy cane (1157636), the severed ears of an elf
 *   named one of four (1157637, "*You hear the faint jingle of cheery
 *   bells...*"), a suspicious gift box (1157639, "Uh oh..."), an insulting
 *   doll (1157641, one of five insults), and spiked egg nog (1157647: locked
 *   down in a house, its owner, its locker or staff drinking it, "Ouch!", and
 *   a minute between: six wounds two seconds apart of 1 to 10 energy,
 *   with the bleeding icon, 1060757 and 1060167); and the sweets, lollipops,
 *   wrapped candy, jellybeans, taffy and nougat swirl, eaten whatever one's
 *   hunger (1077387), each worsening a toothache.
 *
 * Their words are the client's from these years, each over the thing.
 */

const sorcerers = (thing: Thing): SorcerersDungeon | undefined =>
  thing.engine.service<SorcerersDungeon>('sorcerers-dungeon');

/** A thing named by the client's words. */
function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'tol',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

const inPack = (thing: Thing, by: Being): boolean =>
  by.pack !== undefined && thing.isWithin(by.pack);
/** Used from the pack: says its line over it. */
const sayFromPack =
  (line: () => number) =>
  (thing: Thing, by: Being): void => {
    if (inPack(thing, by)) by.tellCliloc(line(), thing);
  };
const where = (thing: Thing, by: Being) => {
  const at = thing.holder ?? thing.spot;
  return {
    map: thing.map ?? by.map,
    x: at?.x ?? by.x,
    y: at?.y ?? by.y,
    z: at?.z ?? by.z,
  };
};
const reach = (thing: Thing, by: Being): number => {
  if (thing.holder?.is(by)) return 0;
  const at = thing.spot;
  return at && thing.map === by.map ? by.distanceTo({ map: by.map, ...at }) : Infinity;
};

const BLOOD = [0x122a, 0x122b, 0x122c, 0x122d, 0x122e];
/** Blood on the floor under someone, which goes in time as anything lying does. */
function bleedFloor(who: Being): void {
  who.sound(0x133);
  who.drop(BLOOD[Math.floor(Math.random() * BLOOD.length)]!, 1);
}

/** The hearts bleeding someone now, by the heart's serial. */
const heartsBleeding = new Set<number>();
/** The jack in the boxes wound, by serial, until when (the game's clock). */
const wound = new Map<number, number>();
/** The egg nog's next use, by serial (the game's clock). */
const nogNext = new Map<number, number>();
/** Lets go of the times that have passed, that neither list keeps a thing long gone. */
const forgetPast = (times: Map<number, number>, now: number): void => {
  for (const [serial, until] of times) if (until <= now) times.delete(serial);
};

const JACK_SHUT = 0x9f64,
  JACK_OPEN = 0x9f65;

const things = [
  named("cursed jack o' lantern", 0xc6a, 1157626, { alsoGraphics: [0xc6b, 0xc6c] }),
  named('jacks bag of tricks', 0x9f85, 1157656, {
    onUse: (bag, by) => sorcerers(bag)?.useBag(bag, by),
  }),
  named('serpents jawbone', 0x9f74, 1157654, {
    alsoGraphics: [0x9f75],
    onUse: (jawbone, by) => sorcerers(jawbone)?.useJawbone(jawbone, by),
  }),
  named('decorative jack in the box', JACK_SHUT, 1157655, {
    alsoGraphics: [JACK_OPEN],
    onUse(box, by) {
      const engine = box.engine;
      if ((wound.get(box.serial) ?? 0) > engine.now()) return void by.tellCliloc(501789); // You must wait before trying again.
      forgetPast(wound, engine.now());
      wound.set(box.serial, engine.now() + 20);
      engine.setGraphic(box, JACK_SHUT);
      engine.soundAt(where(box, by), 1661);
      engine.later(9, () => {
        if (!box.exists) return;
        engine.setGraphic(box, JACK_OPEN);
        engine.later(5, () => {
          if (box.exists) engine.setGraphic(box, JACK_SHUT);
        });
      });
    },
  }),
  named('shackled heart of the pumpkin king', 0x4a9c, 1157653, {
    onUse(heart, by) {
      if (heartsBleeding.has(heart.serial)) return void by.tellCliloc(1157630); // You are already bleeding!
      by.tellCliloc(1157631); // Thou shall know the pain of a chained heart...
      by.hear(0x423 + Math.floor(Math.random() * 5));
      heartsBleeding.add(heart.serial);
      const tick = (count: number): void => {
        heart.engine.later(2, () => {
          if (by.dead || by.gone || count >= 5) return void heartsBleeding.delete(heart.serial);
          bleedFloor(by);
          tick(count + 1);
        });
      };
      tick(0);
    },
  }),
  named('sorcerers dungeon reward title deed', 0x14f0, 1155604, {
    onUse: (deed, by) => sorcerers(deed)?.useTitleDeed(deed, by),
    tooltip: (deed) =>
      deed.data['title'] !== undefined
        ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] // ~1_NOTHING~
        : [],
  }),
  // What Jack's Bag of Tricks gives.
  named('rancid reindeer meat', 0x1e90, 1157634, {
    hue: 2707,
    alsoGraphics: [0x1e91],
    onUse: sayFromPack(() => 1157635), // *It smells terrible!*
  }),
  named('glass candy cane', 0x9dc3, 1157636, { hue: 1927, alsoGraphics: [0x9dc4] }),
  item('named severed elf ears', {
    graphic: 0x312d,
    alsoGraphics: [0x312e],
    since: 'tol',
    onCreate(ears) {
      const name = ELF_NAMES[Math.floor(Math.random() * ELF_NAMES.length)]!;
      ears.set('elf', name);
      ears.set('nameLine', { cliloc: 1157637, args: name }); // The Severed Ears of an Elf Named ~1_NAME~
    },
    onUse: sayFromPack(() => 1157638), // *You hear the faint jingle of cheery bells...*
  }),
  named('suspicious gift box', 0x232a, 1157639, {
    hue: 1976,
    onUse: sayFromPack(() => 1157640), // Uh oh...
  }),
  named('insulting doll', 0x48e2, 1157641, {
    hue: 1933,
    alsoGraphics: [0x48e3],
    onUse: sayFromPack(() => 1157642 + Math.floor(Math.random() * 5)),
  }),
  named('spiked egg nog', 0x3bba, 1157647, {
    hue: 2711,
    onUse(nog, by) {
      if (reach(nog, by) > 2) return void by.tellCliloc(1019045); // I can't reach that.
      const house =
        typeof nog.data['lockedDown'] === 'number' && nog.spot && !nog.holder
          ? nog.engine.houseAt({ map: nog.map ?? by.map, ...nog.spot })?.serial
          : undefined;
      if (house === undefined) return void by.tellCliloc(1112573); // This must be locked down or secured in order to use it.
      const owns =
        by.isStaff ||
        nog.data['lockedDown'] === by.serial ||
        nog.engine
          .service<{ owns(by: Being, house: number): boolean }>('houses')
          ?.owns(by, house) === true;
      if (!owns) return;
      drinkNog(nog, by);
    },
  }),
  // The sweets, eaten whatever one's hunger.
  ...(
    [
      ['lollipops', 0x468d, 1096933, [0x468e, 0x468f]],
      ['wrapped candy', 0x469e, 1096950, []],
      ['jellybeans', 0x468c, 1096932, []],
      ['taffy', 0x469d, 1096949, []],
      ['nougat swirl', 0x4690, 1096936, []],
    ] as const
  ).map(([key, graphic, cliloc, also]) =>
    named(key, graphic, cliloc, {
      alsoGraphics: [...also],
      // Lollipops come cherry, orange or lime, each its own look and name.
      ...(also.length > 0
        ? {
            onCreate(sweet: Thing) {
              const which = Math.floor(Math.random() * 3);
              sweet.engine.setGraphic(sweet, graphic + which);
              sweet.set('cliloc', cliloc + which);
            },
          }
        : {}),
      onUse(sweet, by) {
        if (!inPack(sweet, by) || by.dead) return;
        by.sound(0x3a + Math.floor(Math.random() * 3));
        if (by.body >= 400) by.animate(34, 5);
        sweet.consume(1);
        sorcerers(sweet)?.sweetEaten(by);
      },
    }),
  ),
];

interface BuffIcons {
  show(who: Being, kind: string, options?: { seconds?: number; args?: readonly unknown[] }): void;
  hide(who: Being, kind: string): void;
}

/** Spiked egg nog drunk: "Ouch!", then six wounds of energy two seconds apart, a minute before it may be drunk again. */
function drinkNog(nog: Thing, by: Being): void {
  const engine = nog.engine;
  by.tellCliloc(1010571, by, { hue: 0x21 }); // Ouch!
  if ((nogNext.get(nog.serial) ?? 0) > engine.now()) return void by.tellCliloc(1078497); // You cannot use that right now
  forgetPast(nogNext, engine.now());
  nogNext.set(nog.serial, engine.now() + 60);
  const icons = engine.service<BuffIcons>('buff-icons');
  icons?.show(by, 'bleed', { seconds: 12, args: [1, 10, 2] });
  by.tellCliloc(1060757, by, { hue: 0x21 }); // You are bleeding profusely
  by.sound(555);
  engine.glow(by, 0x119a, 244, 25, 0);
  const combat = engine.service<{
    harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
  }>('combat');
  const tick = (count: number): void => {
    engine.later(2, () => {
      if (by.gone) return;
      if (by.dead || count >= 6) {
        icons?.hide(by, 'bleed');
        if (!by.dead) by.tellCliloc(1060167); // The bleeding wounds have healed, you are no longer bleeding!
        return;
      }
      const harm = 1 + Math.floor(Math.random() * 10);
      if (combat) combat.harm(by, harm, { energy: 100 });
      else by.damage(harm);
      bleedFloor(by);
      tick(count + 1);
    });
  };
  tick(0);
}

export default things;
