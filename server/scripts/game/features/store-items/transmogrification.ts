import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../../_ui/index.ts';

/**
 * Endless Journey's transmogrification potions, Ultima Store items to be had
 * from staff: the robe slot's (Publish 109: "This potion will allow the
 * transfer of properties from one robe slot item to another robe slot item";
 * "Properties cannot be transferred to robe slot items that are imbued" or
 * "have any existing magical properties"), and the head slot's and shield
 * slot's (Publish 110: "Parry items can't be converted to non-parry items or
 * the reverse").
 *
 * Used from the pack (1062334), its window (1159501) says what it does, and
 * sets the source (1159494, 1159498) and the destination (1159495, 1159499),
 * each in the pack (1060640) and of its slot (1159500, 1159559, 1159558):
 * the outer torso, the head, the hand a shield is held in. The destination
 * must be free of magic (1159504): no properties, skill bonuses, slayers or
 * imbuing (the head's and shield's resistances added in the making may stay);
 * not the source itself (1159518), nor of another people's wear (1159560);
 * a shield only for a shield, and a light or other thing of that hand only
 * for one (1159558). Convert! (1159497) asks once more (1159502): then the
 * source is gone, the destination has all that made it what it was (its
 * properties, name, resistances added, durability and an artifact's own
 * powers), keeping its own look, colour, blessing and insurance, and it may
 * never again be imbued, reforged or enhanced; the potion is spent.
 *
 * From Publish 110's notes: a head slot item is true armour (not a hat), it
 * may already have Mage Armor, which it keeps, and source and destination
 * must both allow meditation (Mage Armor, Spell Channeling, or leather or
 * studded) or both block it (1159678).
 *
 * Not followed: the reference's way round (the source taking the
 * destination's look), which the client's words (1159502) say the other way;
 * its head and shield windows' descriptions, each the other's; its head slot
 * that counted only Mage Armor as magic. Siege's refusal is moot here: this
 * server has no Siege rules.
 *
 * Offered as "transmogrification"; told: transmogrification.done.
 */

export interface Transmogrification {
  use(potion: Thing, by: Being): void;
}

type Slot = 'robe' | 'head' | 'shield';
const SLOTS: Readonly<
  Record<Slot, { layer: number; label: number; invalid: number; about: number; hue: number }>
> = {
  robe: { layer: 22, label: 1159503, invalid: 1159500, about: 1159496, hue: 2741 },
  head: { layer: 6, label: 1159569, invalid: 1159559, about: 1159568, hue: 2736 },
  shield: { layer: 2, label: 1159562, invalid: 1159558, about: 1159567, hue: 2732 },
};
/** What makes a thing magical, for the destination that must be free of it. */
const MAGIC = ['properties', 'skillBonuses', 'slayer', 'slayer2', 'damageKinds'] as const;
/** What the destination keeps of its own: its blessing, insurance, weight and where it is. */
const KEPT: ReadonlySet<string> = new Set([
  'blessed',
  'cursed',
  'insured',
  'weight',
  'layer',
  'lockedDown',
  'secure',
  'stealable',
  'stealSlot',
]);
const WINDOW = windowKind(0x7e70, import.meta.url, 'the transmogrification potion'),
  CONFIRM = windowKind(0x7e71, import.meta.url, 'a transmogrification confirmed');

/** An object chosen for the potion: its picture, and the thing whose tooltip it shows. */
export interface ChosenThing {
  graphic: number;
  hue: number;
  serial: number;
}

/**
 * The transmogrification potion: what it does for its slot, the object to
 * take the properties from and the one to put them on, each set by its
 * button, and Convert!
 */
function potionSheet(view: {
  slot: Slot;
  source?: ChosenThing;
  destination?: ChosenThing;
}): Sheet<'source' | 'destination' | 'convert'> {
  const robe = view.slot === 'robe';
  const bottom = robe ? 339 : 411;
  const sheet = new Sheet<'source' | 'destination' | 'convert'>({
    width: 370,
    height: robe ? 520 : 570,
    frame: 0,
    kind: WINDOW,
    at: [100, 100],
  })
    .panel(0, 0, 370, robe ? 520 : 570, 0x6db)
    .cliloc(85, 10, 200, 20, 1114513, { args: '#1159501', color: 0x67d5 }) // Transmogrification Potion
    .item(160, 50, 0x9d83)
    .item(145, 20, 0x376f)
    .cliloc(10, 150, 350, robe ? 180 : 252, 1114513, {
      args: `#${SLOTS[view.slot].about}`,
      color: 0x43ff,
    })
    .button(10, bottom, 'source', [0x15e1, 0x15e5])
    .cliloc(35, bottom, 150, 20, 1159494, 0x7fff) // Set Source Object
    .button(185, bottom, 'destination', [0x15e1, 0x15e5])
    .cliloc(210, bottom, 200, 20, 1159495, 0x7fff); // Set Destination Object
  const shown = (x: number, one: ChosenThing | undefined): void =>
    void (
      one && sheet.item(x, robe ? 375 : 450, one.graphic, { hue: one.hue, properties: one.serial })
    );
  shown(50, view.source);
  shown(250, view.destination);
  return sheet
    .button(150, robe ? 465 : 515, 'convert', [0x47b, 0x47c])
    .cliloc(137, robe ? 445 : 495, 100, 18, 1114513, { args: '#1159497', color: 0x7e00 }); // Convert!
}

/** The transmogrification asked: You are about to transmogrify..., Yes and No. */
const convertSheet = () =>
  new Sheet<'yes' | 'no'>({ width: 330, height: 240, frame: 0, kind: CONFIRM, at: [100, 100] })
    .panel(0, 0, 330, 240, 0x6db)
    .cliloc(65, 10, 200, 20, 1114513, { args: '#1159501', color: 0x67d5 })
    .cliloc(15, 50, 295, 140, 1159502, 0x72ed) // You are about to transmogrify...
    .button(30, 200, 'yes', [0x867, 0x869])
    .cliloc(33, 180, 100, 50, 1046362, 0x7fff) // Yes
    .button(265, 200, 'no', [0x867, 0x869])
    .cliloc(273, 180, 100, 50, 1046363, 0x7fff); // No

previews(
  'transmogrification potion',
  {
    robe: { draw: () => potionSheet({ slot: 'robe' }), leads: { convert: 'converted' } },
    'a helm, both chosen': {
      draw: () =>
        potionSheet({
          slot: 'head',
          source: { graphic: 0x1412, hue: 0x8a5, serial: 0x40002001 },
          destination: { graphic: 0x140a, hue: 0, serial: 0x40002002 },
        }),
      leads: { convert: 'converted' },
    },
    shield: () => potionSheet({ slot: 'shield' }),
    converted: convertSheet,
  },
  {
    description:
      'A transmogrification potion: the magic of one robe, helm or shield moved onto another that has none, once it is asked.',
    file: import.meta.url,
  },
);

const transmogrification = system(
  'transmogrification',
  ({ engine, shard, provide }) => {
    const slotOf = (potion: Thing): Slot | undefined => potion.data['slot'] as Slot | undefined;
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.exists && thing.isWithin(by.pack);
    const has = (thing: Thing, key: string): boolean => {
      const value = thing.data[key];
      if (value === undefined || value === null || value === false || value === '') return false;
      return typeof value !== 'object' || Object.keys(value).length > 0;
    };
    const propertiesOf = (thing: Thing): Record<string, unknown> =>
      (thing.data['properties'] as Record<string, unknown> | undefined) ?? {};
    /** Whether a thing is magic, for a destination: robes count their resistances too; a helm's Mage Armor does not count (Publish 110). */
    const magical = (thing: Thing, slot: Slot): boolean =>
      MAGIC.some((key) =>
        key === 'properties' && slot === 'head'
          ? Object.entries(propertiesOf(thing)).some(
              ([name, value]) => name !== 'mageArmour' && value !== undefined && value !== 0,
            )
          : has(thing, key),
      ) ||
      has(thing, 'imbued') ||
      (slot === 'robe' && has(thing, 'resists'));
    /** Whether a piece allows meditation: Mage Armor, Spell Channeling, or armour of a kind that hinders it less than in full. */
    const medable = (thing: Thing): boolean => {
      const properties = propertiesOf(thing);
      return (
        Boolean(properties['mageArmour']) ||
        Boolean(properties['spellChanneling']) ||
        (thing.arms?.meditation ?? 1) < 1
      );
    };
    const isShield = (thing: Thing): boolean =>
      thing.arms?.armour !== undefined && thing.arms.weapon === undefined;
    // A head slot item is true armour only, not a hat (Publish 110); a shield slot item is no weapon.
    const ofSlot = (thing: Thing, slot: Slot): boolean =>
      thing.wornOn === SLOTS[slot].layer &&
      (slot !== 'shield' || thing.arms?.weapon === undefined) &&
      (slot !== 'head' || thing.arms?.armour !== undefined);

    const picked = (potion: Thing, which: 'source' | 'destination'): Thing | undefined => {
      const thing = shard.thing(Number(potion.data[which] ?? 0));
      return thing?.exists ? thing : undefined;
    };

    /** Why the pair will not do, if it will not; for a destination, whether it is free of magic too. */
    function problem(potion: Thing, slot: Slot, by: Being): number | undefined {
      const source = picked(potion, 'source');
      const destination = picked(potion, 'destination');
      if (!source || !destination) return undefined;
      if (source.serial === destination.serial) return 1159518; // You may not set the source and destination objects to the same object!
      if (source.wearers.race !== destination.wearers.race) return 1159560; // You may not set ... different race requirements.
      if (slot === 'shield' && isShield(source) !== isShield(destination))
        return SLOTS.shield.invalid; // That is not a valid shield-slot item.
      // Publish 110: both must allow meditation, or both block it.
      if (slot === 'head' && medable(source) !== medable(destination)) return 1159678; // Both source and destination objects must allow the use of the meditation skill (medable) or both block the meditation skill (non-medable).
      void by;
      return undefined;
    }

    function use(potion: Thing, by: Being): void {
      const slot = slotOf(potion);
      if (!slot) return;
      if (!inPack(potion, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const source = picked(potion, 'source');
      const destination = picked(potion, 'destination');
      potionSheet({
        slot,
        ...(source
          ? { source: { graphic: source.graphic, hue: source.hue, serial: source.serial } }
          : {}),
        ...(destination
          ? {
              destination: {
                graphic: destination.graphic,
                hue: destination.hue,
                serial: destination.serial,
              },
            }
          : {}),
      }).showThen(by, (answer) => {
        if (!potion.exists) return;
        if (answer?.pressed === 'source' || answer?.pressed === 'destination')
          return choose(potion, by, slot, answer.pressed);
        if (answer?.pressed === 'convert') return confirm(potion, by, slot);
      });
    }

    function choose(potion: Thing, by: Being, slot: Slot, which: 'source' | 'destination'): void {
      potion.set(which, undefined);
      by.tellCliloc(which === 'source' ? 1159498 : 1159499); // Target the object that you wish to transfer properties FROM... / TO...
      by.pickThen(
        (got) => {
          const thing = got?.thing;
          if (!thing || !potion.exists) return;
          if (!inPack(potion, by) || !inPack(thing, by)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
          if (!ofSlot(thing, slot)) return by.tellCliloc(SLOTS[slot].invalid);
          if (which === 'destination') {
            if (magical(thing, slot)) return by.tellCliloc(1159504); // The destination item must be free of any magical properties.
            if (thing.data['transmogrified'] === true)
              return by.tell('This item has already been transmogrified.');
          }
          potion.set(which, thing.serial);
          const why = problem(potion, slot, by);
          if (why !== undefined) {
            potion.set(which, undefined);
            return by.tellCliloc(why);
          }
          use(potion, by);
        },
        undefined,
        { ground: false },
      );
    }

    function confirm(potion: Thing, by: Being, slot: Slot): void {
      if (!inPack(potion, by)) return by.tellCliloc(1062334);
      const source = picked(potion, 'source');
      const destination = picked(potion, 'destination');
      if (!source || !destination) return;
      if (!inPack(source, by) || !inPack(destination, by)) return by.tellCliloc(1062334);
      if (magical(destination, slot)) return by.tellCliloc(1159504);
      convertSheet().showThen(by, (answer) => {
        if (answer?.pressed !== 'yes' || !potion.exists) return;
        if (!inPack(potion, by) || !inPack(source, by) || !inPack(destination, by))
          return by.tellCliloc(1062334);
        if (magical(destination, slot)) return by.tellCliloc(1159504);
        if (problem(potion, slot, by) !== undefined) return;
        transmogrify(source, destination, slot);
        by.sound(491);
        engine.announce('transmogrification.done', {
          ...engine.describe(by),
          slot,
          from: source.serial,
          to: destination.serial,
        });
        source.remove();
        potion.remove();
      });
    }

    /**
     * The destination takes all that makes the source what it is (its magic, name, added
     * resistances, durability, an artifact's own powers), keeping its own look, blessing,
     * insurance and place.
     */
    function transmogrify(source: Thing, destination: Thing, slot: Slot): void {
      // A helm's own Mage Armor is not taken from it (Publish 110).
      const mageArmour = slot === 'head' ? propertiesOf(destination)['mageArmour'] : undefined;
      for (const [key, value] of Object.entries(source.data))
        if (!KEPT.has(key) && value !== undefined) destination.set(key, structuredClone(value));
      if (mageArmour) destination.set('properties', { ...propertiesOf(destination), mageArmour });
      if (source.givenName) destination.rename(source.givenName);
      destination.set('transmogrified', true);
    }

    provide('transmogrification', { use } satisfies Transmogrification);
  },
  {
    about:
      "Endless Journey's transmogrification potions (Publishes 109 and 110), to be had from staff: a robe, head or shield slot item's properties moved onto another of its slot free of magic, which is then never imbued, reforged or enhanced.",
    since: 'ej',
  },
);

const potion = (slot: Slot) =>
  item(`${slot} transmogrification potion`, {
    graphic: 0xa1e9,
    hue: SLOTS[slot].hue,
    since: 'ej',
    onCreate(thing) {
      thing.set('cliloc', 1159501); // Transmogrification Potion
      thing.set('slot', slot);
    },
    onUse: (thing, by) =>
      thing.engine.service<Transmogrification>('transmogrification')?.use(thing, by),
    tooltip: () => [{ cliloc: SLOTS[slot].label }],
  });

export default [transmogrification, potion('robe'), potion('head'), potion('shield')];
