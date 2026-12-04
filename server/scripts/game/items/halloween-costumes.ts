import { item, system, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import type { Mounts } from '../creatures/mounts.ts';

/**
 * The Halloween costumes, from Stygian Abyss: by Publish 63 (17 December
 * 2009) players had them, Sarah the Trader in Moonglow trading "your
 * Halloween costumes for some of the exotic ones she brought with her", and
 * the costumes counted among the cosmetic changes of shape, below the
 * goblins' ring and pole and above Incognito and savage paint. Five are the
 * client's "halloween costume"s (skeleton, gazer, bloodworm, dream wraith and
 * shadow wyrm, 1113996 to 1114009), the rest its exotic "costume"s (1114222
 * to 1114287).
 *
 * - A costume is a mask held in the hand (0x19BC, the client's "Halloween
 *   Mask", worn on the one-handed layer): four stones, Spell Channeling, ten
 *   strength to wear. Put on, its player wearer takes its creature's shape
 *   (the shadow wyrm's in its own colour), and their own back as it comes
 *   off. Not while riding or flying (1010097), nor in another shape already
 *   (1158010).
 * - Hurt, its wearer drops it into their pack, and is themselves again.
 * - A shape taken over it (a spell's, a form's: Publish 63 has them come
 *   first) holds while it lasts; when it ends, the wearer is the costume's
 *   creature again, as long as they still wear it. Coming into the game in
 *   it, they are its creature again.
 * - A mannequin or anyone else not a player holds one without taking its
 *   shape.
 * - The Acid Elemental of the Stygian Abyss gives the terathan warrior's as
 *   one of its own artifacts (game/creatures/named/acid-elemental-renowned.ts);
 *   staff make any of them by name. From Endless Journey a Mystical Polymorph
 *   Totem takes one in (game/features/store-items/polymorph-totem.ts).
 *
 * Left out, for want of a source: how else players came by them (Halloween
 * 2009's red crystallized essence, "used to make stable monster costumes",
 * 1114022, and Sarah the Trader's trades and points, 1114246 to 1114283: no
 * source gives her wares or prices); the dragon wolf and sabre-toothed
 * tiger costumes of the reference servers, which the client has no words for
 * and no note names.
 */

/** One costume: its key, the client's words, the creature's name (the totem's tooltip says it) and its body. */
export interface Costume {
  readonly key: string;
  readonly cliloc: number;
  readonly creature: string;
  readonly body: number;
  /** The colour it gives its wearer, where it gives one: their own if not said. */
  readonly hue?: number;
}

const c = (creature: string, cliloc: number, body: number, hue?: number): Costume => ({
  key: `${creature} costume`,
  cliloc,
  creature,
  body,
  ...(hue !== undefined ? { hue } : {}),
});

export const COSTUMES: readonly Costume[] = [
  c('skeleton', 1113996, 50),
  c('gazer', 1114004, 22),
  c('bloodworm', 1114006, 287),
  c('dream wraith', 1114008, 740),
  c('shadow wyrm', 1114009, 106, 0),
  c('zombie', 1114222, 3),
  c('mongbat', 1114223, 39),
  c('fire elemental', 1114224, 15),
  c('wisp', 1114225, 58),
  c('giant toad', 1114226, 80),
  c('gore fiend', 1114227, 305),
  c('terathan warrior', 1114228, 70),
  c('ophidian warrior', 1114229, 86),
  c('ophidian matriarch', 1114230, 87),
  c('solen warrior', 1114231, 782),
  c('wolf spider', 1114232, 736),
  c('maddening horror', 1114233, 721),
  c('cyclops', 1114234, 75),
  c('centaur', 1114235, 101),
  c('pixie', 1114236, 128),
  c('minotaur', 1114237, 263),
  c('titan', 1114238, 76),
  c('exodus minion', 1114239, 757),
  c('skittering hopper', 1114240, 302),
  c('lady of the snow', 1114241, 252),
  c('oni', 1114242, 241),
  c('ethereal warrior', 1114243, 123),
  c('giant pixie', 1114244, 176),
  c('drake', 1114245, 60),
  c('wanderer of the void', 1114286, 316),
  c('satyr', 1114287, 271),
];
/** Each costume by its kind's key. */
export const COSTUME_OF: ReadonlyMap<string, Costume> = new Map(
  COSTUMES.map((one) => [one.key, one]),
);

const MASK = 0x19bc;
/** The bodies a player has of their own: a human's, an elf's or a gargoyle's. */
const OWN_BODIES = new Set([400, 401, 605, 606, 666, 667]);

/** What the "halloween-costumes" system offers. */
export interface HalloweenCostumes {
  /** Why someone may not take on a shape now (riding, flying, in another shape), in words; nothing if they may. */
  whyNot(who: Being): string | undefined;
  /** Puts a shape on someone (a costume's, a totem's): its body, and its colour if it has one. */
  takeShape(who: Being, body: number, hue?: number): void;
  /** Gives someone back their own shape, if they are in that one. */
  loseShape(who: Being, body: number): void;
  /** The costume someone wears, if any. */
  costumeOf(who: Being): { thing: Thing; costume: Costume } | undefined;
}

const service = (thing: Thing): HalloweenCostumes | undefined =>
  thing.engine.service<HalloweenCostumes>('halloween-costumes');

const kinds: ItemKind[] = COSTUMES.map((costume) =>
  item(costume.key, {
    graphic: MASK,
    alsoGraphics: [0x19bd],
    armourStrength: 10,
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', costume.cliloc);
      thing.set('weight', 4);
      thing.set('properties', { spellChanneling: 1 });
    },
    onEquip(thing, by) {
      if (by.isPlayer) service(thing)?.takeShape(by, costume.body, costume.hue);
    },
    onUnequip(thing, by) {
      if (by.isPlayer) service(thing)?.loseShape(by, costume.body);
    },
  }),
);

const costumes = system(
  'halloween-costumes',
  ({ shard, use, provide, forbid, every, onHurt, onLogin }) => {
    const mounted = (who: Being): boolean => use<Mounts>('mounts')?.isMounted(who) === true;

    function whyNot(who: Being): string | undefined {
      if (mounted(who) || who.flying) return 'You cannot use this while mounted or flying.'; // 1010097
      if (!OWN_BODIES.has(who.body)) return 'You cannot use that item in this form.'; // 1158010
      return undefined;
    }
    forbid('equip', (by, thing) =>
      thing.kind !== undefined && COSTUME_OF.has(thing.kind) && by.isPlayer
        ? whyNot(by)
        : undefined,
    );

    function takeShape(who: Being, body: number, hue?: number): void {
      if (!OWN_BODIES.has(who.body) || who.dead) return;
      who.setBody(body);
      if (hue !== undefined) who.setHue(hue);
      who.redraw();
    }
    function loseShape(who: Being, body: number): void {
      if (who.body !== body) return;
      who.setBody();
      who.setHue();
      who.redraw();
    }
    function costumeOf(who: Being): { thing: Thing; costume: Costume } | undefined {
      for (const { thing } of who.worn()) {
        const costume = thing.kind !== undefined ? COSTUME_OF.get(thing.kind) : undefined;
        if (costume) return { thing, costume };
      }
      return undefined;
    }

    // Hurt, the costume comes off into the pack.
    onHurt((who, _by, amount) => {
      if (!who.isPlayer || amount <= 0) return;
      const worn = costumeOf(who);
      if (worn) who.stow(worn.thing);
    });
    /** One wearing a costume in their own shape takes its shape again: coming into the game, or a stronger shape ended. */
    const again = (who: Being): void => {
      const worn = costumeOf(who);
      if (worn && !mounted(who) && !who.flying) takeShape(who, worn.costume.body, worn.costume.hue);
    };
    onLogin((who) => again(who));
    every(1, () => {
      for (const who of shard.players()) if (OWN_BODIES.has(who.body) && !who.dead) again(who);
    });

    provide('halloween-costumes', {
      whyNot,
      takeShape,
      loseShape,
      costumeOf,
    } satisfies HalloweenCostumes);
  },
  {
    since: 'sa',
    about:
      "The Halloween costumes, from Stygian Abyss: a mask in the hand that gives its player wearer a creature's shape until it comes off or they are hurt.",
  },
);

export default [...kinds, costumes];
