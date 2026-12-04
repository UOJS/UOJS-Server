import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import type { BuffIcons } from '../../combat/_buff-icons.ts';
import { COSTUME_OF, type HalloweenCostumes } from '../../items/halloween-costumes.ts';

/**
 * The Mystical Polymorph Totem (1158780), from Endless Journey (Publish 103,
 * the Ultima Store: "this totem can be combined with a single standard
 * Halloween costume to change the user's appearance without using an
 * equipment slot. Can be dyed with regular, pigment, and natural dyes"), to
 * be had from staff, as the store's other things are.
 *
 * - Blessed. Used from the pack (1060640 otherwise), it first asks for the
 *   costume to take in (1158781: "Please be aware that this selection
 *   cannot be undone"), which must be in the pack too: the costume is used
 *   up, and the totem keeps its creature's shape, in the costume's colour,
 *   and says it ("a ~1_name~ costume", 1158707). One costume a totem, for
 *   good.
 * - Bound to a costume, used, its user takes that shape (not while riding or
 *   flying, nor in another shape, as a costume asks: 1010097, 1158010) for
 *   eight hours, with its icon ("You have been transformed into a
 *   ~1_NAME~.", 1158017), the totem standing dark (0xA20B); used again, or
 *   the hours up, or the totem put down or out of the pack, they are
 *   themselves again with a sparkle, and the totem lit (0xA276). The hours
 *   run on while they are out of the game and over a restart; coming in
 *   within them, they take the shape again. A shape taken over it holds
 *   while it lasts, and theirs comes back after, as a costume's does
 *   (game/items/halloween-costumes.ts).
 * - Dyed with dye tubs and natural dyes (game/items/dyes.ts) and Clean Up
 *   Britannia's pigments.
 *
 * Its weight is the server's own, one stone: the client's 255 for its look
 * marks a thing that is not to be moved, and no source gives it one.
 * Told: `polymorph-totem.bound`, `polymorph-totem.changed` (`on`).
 */

const LIT = 0xa276,
  DARK = 0xa20b;
const HOURS = 8 * 3600;
/** The bodies a player has of their own. */
const OWN_BODIES = new Set([400, 401, 605, 606, 666, 667]);

export interface PolymorphTotem {
  use(totem: Thing, by: Being): void;
  /** The shape someone has from a totem, until when (the world's clock), if they have one. */
  shapeOf(who: Being): { totem: number; body: number; until: number } | undefined;
  /** Ends a totem's shape on someone. */
  end(who: Being): void;
}

const service = (thing: Thing): PolymorphTotem | undefined =>
  thing.engine.service<PolymorphTotem>('polymorph-totem');

const totem = item('mystical polymorph totem', {
  graphic: LIT,
  alsoGraphics: [DARK],
  since: 'ej',
  onCreate(thing) {
    thing.set('cliloc', 1158780); // Mystical Polymorph Totem
    thing.set('blessed', true);
    thing.set('weight', 1);
  },
  onUse: (thing, by) => service(thing)?.use(thing, by),
  tooltip: (thing) =>
    typeof thing.data['costumeName'] === 'string'
      ? [{ cliloc: 1158707, args: thing.data['costumeName'] }] // a ~1_name~ costume
      : [],
});

const totems = system(
  'polymorph-totem',
  ({ engine, shard, store, use, provide, every, onLogin, api }) => {
    const costumes = (): HalloweenCostumes | undefined =>
      use<HalloweenCostumes>('halloween-costumes');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    type Shape = { totem: number; body: number; hue?: number; until: number; name: string };
    const shapes = (): Record<string, Shape> => store.get<Record<string, Shape>>('shapes') ?? {};
    const keep = (serial: number, shape: Shape | undefined): void => {
      const all = { ...shapes() };
      if (shape) all[serial] = shape;
      else delete all[serial];
      store.set('shapes', all);
    };
    const shapeOf = (who: Being): Shape | undefined => shapes()[who.serial];

    function bind(totemThing: Thing, by: Being): void {
      by.tellCliloc(1158781); // Target the costume that you wish to merge with this Mystical Polymorph Totem...
      by.pickThen((picked) => {
        const costumeThing = picked?.thing;
        if (!totemThing.exists || !by.pack || !totemThing.isWithin(by.pack))
          return by.tellCliloc(1060640); // The item must be in your backpack to use it.
        const costume = costumeThing?.kind ? COSTUME_OF.get(costumeThing.kind) : undefined;
        if (!costumeThing || !costume || totemThing.data['costumeBody'] !== undefined) return;
        if (!costumeThing.isWithin(by.pack)) return by.tellCliloc(1060640);
        totemThing.set('costumeName', costume.creature);
        totemThing.set('costumeBody', costume.body);
        totemThing.set('costumeHue', costumeThing.hue);
        costumeThing.remove();
        shard.emit('bound', {
          ...engine.describe(by),
          totem: totemThing.serial,
          costume: costume.key,
        });
      });
    }

    function begin(who: Being, totemThing: Thing, shape: Shape): void {
      costumes()?.takeShape(who, shape.body, shape.hue);
      engine.setGraphic(totemThing, DARK);
      const left = Math.max(0, Math.round(shape.until - engine.wallClock()));
      icons()?.show(who, 'mystical polymorph totem', { seconds: left, args: [shape.name] });
    }

    function end(who: Being): void {
      const shape = shapeOf(who);
      if (!shape) return;
      keep(who.serial, undefined);
      const thing = shard.thing(shape.totem);
      if (thing?.exists) engine.setGraphic(thing, LIT);
      if (who.gone) return;
      costumes()?.loseShape(who, shape.body);
      engine.sparkle({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x3728, 250);
      icons()?.hide(who, 'mystical polymorph totem');
      shard.emit('changed', { ...engine.describe(who), totem: shape.totem, on: false });
    }

    function useTotem(totemThing: Thing, by: Being): void {
      if (!by.pack || !totemThing.isWithin(by.pack)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
      const body = totemThing.data['costumeBody'];
      if (typeof body !== 'number') return bind(totemThing, by);
      if (shapeOf(by)?.totem === totemThing.serial) return end(by);
      const why = costumes()?.whyNot(by);
      if (why !== undefined) return by.tell(why);
      if (shapeOf(by)) end(by);
      const hue = totemThing.data['costumeHue'];
      const shape: Shape = {
        totem: totemThing.serial,
        body,
        ...(typeof hue === 'number' ? { hue } : {}),
        until: engine.wallClock() + HOURS,
        name: String(totemThing.data['costumeName'] ?? ''),
      };
      keep(by.serial, shape);
      begin(by, totemThing, shape);
      shard.emit('changed', { ...engine.describe(by), totem: totemThing.serial, on: true });
    }

    /** Whether a shape still holds: its hours not up, its totem in its user's pack. */
    const holds = (who: Being, shape: Shape): Thing | undefined => {
      const thing = shard.thing(shape.totem);
      return shape.until > engine.wallClock() &&
        thing?.exists &&
        who.pack &&
        thing.isWithin(who.pack)
        ? thing
        : undefined;
    };
    onLogin((who) => {
      const shape = shapeOf(who);
      if (!shape) return;
      const thing = holds(who, shape);
      if (thing && OWN_BODIES.has(who.body)) begin(who, thing, shape);
      else if (!thing) end(who);
    });
    every(1, () => {
      for (const [serial, shape] of Object.entries(shapes())) {
        const who = shard.being(Number(serial));
        if (!who || who.gone || !who.isPlayer) {
          // Out of the game: only the hours count, and the totem is lit again when they are up.
          if (shape.until <= engine.wallClock()) {
            keep(Number(serial), undefined);
            const thing = shard.thing(shape.totem);
            if (thing?.exists) engine.setGraphic(thing, LIT);
          }
          continue;
        }
        if (!holds(who, shape)) end(who);
        // A stronger shape over it ended: theirs again.
        else if (OWN_BODIES.has(who.body) && !who.dead)
          costumes()?.takeShape(who, shape.body, shape.hue);
      }
    });

    api({
      reads: {
        shapes: {
          summary:
            "Who has a Mystical Polymorph Totem's shape now: the character, the totem, the costume's creature, the body and until when (seconds since 1970).",
          read: () =>
            Object.entries(shapes()).map(([serial, shape]) => ({
              serial: Number(serial),
              name: shard.nameOf(Number(serial)) ?? null,
              totem: shape.totem,
              costume: shape.name,
              body: shape.body,
              until: shape.until,
            })),
        },
      },
      events: {
        bound: 'A totem took in a costume: the character, `totem` and `costume` (its kind).',
        changed: "Someone took a totem's shape or left it: the character, `totem` and `on`.",
      },
    });

    provide('polymorph-totem', {
      use: useTotem,
      shapeOf: (who: Being) => {
        const shape = shapeOf(who);
        return shape ? { totem: shape.totem, body: shape.body, until: shape.until } : undefined;
      },
      end,
    } satisfies PolymorphTotem);
  },
  {
    since: 'ej',
    about:
      "Endless Journey's Mystical Polymorph Totem (Publish 103): bound to a Halloween costume, it gives its user the costume's shape for eight hours without wearing it.",
  },
);

export default [totem, totems];
