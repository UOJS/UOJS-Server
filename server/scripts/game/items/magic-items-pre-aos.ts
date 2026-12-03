import { system, type Being, type Loot, type Thing } from '@uojs/server/scripting';
import {
  ACCURACY_WORDS,
  DAMAGE_WORDS,
  DURABILITY_WORDS,
  PROTECTION_WORDS,
  oldMagicOf,
  oldProtectionBonus,
  type OldMagic,
} from './_old-magic.ts';
import { JEWELS, lootArms, lootInstruments } from './_loot-arms.ts';
import { SLAYERS, lootSlayer } from './_slayers.ts';

/**
 * Magic arms before Age of Shadows, as creatures' loot packs and treasure
 * chests make them.
 *
 * A magic thing from a creature is a weapon, a bow, armour, a shield or a
 * "jewel", by the pack's weights, each from the loot lists of these days
 * (_loot-arms.ts): armour may be a hat, which stays plain, and a jewel is
 * any of the arms and hats alike, as it is before Age of Shadows. A weapon is made accurate four times in
 * five, of some damage three in five and durable two in five, each to a
 * level drawn from the pack's intensity (one half the time, two a quarter,
 * and so on to five); and one in twenty is silver, which slays the undead.
 * One with nothing else, one in twenty, is a slayer by the creature whose
 * body it lies in (_slayers.ts, `lootSlayer`): a lich's or a bone knight's one
 * of the slayers of orcs, ogres, trolls and their like, a daemon's or a
 * balron's of the elementals', a blood elemental's of the daemons', a
 * dragon's of the spiders' and a terathan avenger's or matriarch's of the
 * reptiles'; silver from any other. A loot pack's instrument (drums, a harp,
 * a lap harp, a lute or a tambourine) is always a slayer, chosen the same way. Armour and shields
 * are of some protection four times in five and durable two in five. A
 * treasure chest's arms are any of the arms and hats alike, of any level of
 * each, none to five, alike.
 *
 * Its magic is not known until it is identified (Item Identification): till
 * then it is called a magic thing. What each level does is told in
 * game/items/_old-magic.ts. Offered as "magic-items", in place of the Age
 * of Shadows one.
 */
type Kind = 'weapon' | 'ranged' | 'armour' | 'shield' | 'jewel';
/** The longest name a thing may have. */
const NAME_MOST = 60;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

/** A level from the intensity, low far oftener than high. */
function oldBonus(intensity: readonly [number, number]): number {
  let roll = between(Math.min(...intensity), Math.max(...intensity));
  for (const [level, width] of [
    [1, 50],
    [2, 25],
    [3, 14],
    [4, 8],
  ] as const) {
    if (roll < width) return level;
    roll -= width;
  }
  return 5;
}

export interface OldMagicItems {
  make(
    into: Thing,
    magic: NonNullable<Loot['magic']>,
    killer?: Being,
    exact?: boolean,
  ): Thing | undefined;
  /** Makes a loot pack's instrument that slays in a creature's body: by the creature's kind, silver for most. */
  instrument(into: Thing, killer?: Being): Thing | undefined;
  /** Makes a treasure chest's arms in it: a weapon, armour or a shield, each magic of any level alike. */
  treasure(into: Thing): Thing | undefined;
  kindOf(thing: Thing): Kind | undefined;
  /** Names a thing by its magic, as it is known: "a magic longsword" till it is identified. */
  name(thing: Thing): void;
  /** Identifies a thing: its magic is known, and it is named by it. */
  identify(thing: Thing): void;
}

export default system(
  'magic-items',
  ({ engine, provide }) => {
    function kindOf(thing: Thing): Kind | undefined {
      const arms = thing.arms;
      if (arms?.weapon) return arms.weapon.ranged ? 'ranged' : 'weapon';
      if (arms?.armour !== undefined) return thing.wornOn === 2 ? 'shield' : 'armour';
      return JEWELS.includes(thing.graphic) ? 'jewel' : undefined;
    }

    /**
     * A new thing of a sort, by weight, from the loot lists (_loot-arms.ts):
     * armour may be a hat, and a jewel is any of the arms or hats alike
     * (before Age of Shadows a loot pack makes no magic jewel). What it turned out to be is its
     * sort: `hat` for a hat, which has no magic.
     */
    function newThing(
      into: Thing,
      weights: Readonly<Record<Kind, number>>,
    ): { made: Thing; kind: Kind | 'hat' } | undefined {
      const arms = lootArms(engine, into.map);
      const all = [...arms.weapon, ...arms.ranged, ...arms.armour, ...arms.hat, ...arms.shield];
      const graphics: Record<Kind, number[]> = {
        weapon: arms.weapon,
        ranged: arms.ranged,
        armour: [...arms.armour, ...arms.hat],
        shield: arms.shield,
        jewel: all,
      };
      const kinds = (Object.keys(graphics) as Kind[]).filter(
        (kind) => graphics[kind].length > 0 && (weights[kind] ?? 0) > 0,
      );
      let roll = random(kinds.reduce((sum, kind) => sum + weights[kind], 0));
      const drawn = kinds.find((one) => (roll -= weights[one]) < 0);
      const list = drawn ? graphics[drawn] : [];
      const graphic = list[random(list.length)];
      if (!drawn || graphic === undefined) return undefined;
      const before = new Set(into.contents().map((thing) => thing.serial));
      into.add(graphic, 1);
      const made = into.contents().find((thing) => !before.has(thing.serial));
      if (!made) return undefined;
      const kind = (['weapon', 'ranged', 'armour', 'shield', 'hat'] as const).find((sort) =>
        arms[sort].includes(graphic),
      );
      return kind ? { made, kind } : undefined;
    }

    function apply(thing: Thing, magic: OldMagic): void {
      const kept: OldMagic = Object.fromEntries(
        Object.entries(magic).filter(([, level]) => typeof level === 'number' && level > 0),
      );
      if (Object.keys(kept).length === 0) return;
      thing.set('oldMagic', kept);
      if (kept.protection)
        thing.set(
          'armourBonus',
          (Number(thing.data['armourBonus']) || 0) + oldProtectionBonus(kept.protection),
        );
      name(thing);
    }

    function make(into: Thing, magic: NonNullable<Loot['magic']>): Thing | undefined {
      const fresh = newThing(
        into,
        // Without a pack's weights, any of the arms and hats alike.
        magic.kinds ?? { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 },
      );
      if (!fresh) return undefined;
      const { made, kind } = fresh;
      const level = (): number => oldBonus(magic.intensity);
      if (kind === 'weapon' || kind === 'ranged') {
        const old: OldMagic = {};
        if (random(100) < 80) old.accuracy = level();
        if (random(100) < 60) old.damage = level();
        if (random(100) < 40) old.durability = level();
        if (random(100) < 5) made.set('slayer', 'silver');
        // One with no magic at all may be a slayer by the creature whose body it lies in.
        else if (!old.accuracy && !old.damage && !old.durability && random(100) < 5)
          made.set('slayer', lootSlayer(into.data['creature'] as string | undefined));
        apply(made, old);
        if (made.data['slayer'] !== undefined && !made.data['oldMagic']) name(made);
      } else if (kind === 'armour' || kind === 'shield') {
        const old: OldMagic = {};
        if (random(100) < 80) old.protection = level();
        if (random(100) < 40) old.durability = level();
        apply(made, old);
      }
      return made;
    }

    /**
     * A loot pack's instrument that slays: one of the loot instruments, a slayer by the creature whose
     * body it lies in (one of its group's, or silver for any other creature), of plain quality.
     */
    function instrument(into: Thing): Thing | undefined {
      const kinds = lootInstruments(engine);
      const made = into.add(kinds[random(kinds.length)]!, 1, { apart: true });
      if (!made) return undefined;
      made.set('slayer', lootSlayer(into.data['creature'] as string | undefined));
      return made;
    }

    function treasure(into: Thing): Thing | undefined {
      // Any of the arms or hats alike (a hat has no magic).
      const fresh = newThing(into, { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 });
      if (!fresh) return undefined;
      const { made, kind } = fresh;
      if (kind === 'weapon' || kind === 'ranged')
        apply(made, { damage: random(6), accuracy: random(6), durability: random(6) });
      else if (kind !== 'hat') apply(made, { protection: random(6), durability: random(6) });
      return made;
    }

    /** "a magic longsword", or once known "a durable, supremely accurate longsword of vanquishing". */
    function name(thing: Thing): void {
      const old = oldMagicOf(thing);
      const plain = String(thing.data['plainName'] ?? (thing.name || 'item'));
      if (thing.data['plainName'] === undefined) thing.set('plainName', plain);
      const magic = Object.keys(old).length > 0 || thing.data['slayer'] !== undefined;
      if (!magic) return;
      if (thing.data['identified'] !== true) return thing.rename(`magic ${plain}`);
      const durable = old.durability ? DURABILITY_WORDS[old.durability - 1] : undefined;
      const accurate = old.accuracy ? ACCURACY_WORDS[old.accuracy - 1] : undefined;
      const of = [
        old.damage ? DAMAGE_WORDS[old.damage - 1] : undefined,
        old.protection ? PROTECTION_WORDS[old.protection - 1] : undefined,
      ].filter(Boolean);
      // Its slayer by name: "of silver", "of orc slaying".
      const slain = thing.data['slayer'];
      const silver = typeof slain === 'string' && SLAYERS.has(slain) ? slain : undefined;
      const called = (words: {
        durable?: string | undefined;
        silver?: string | undefined;
      }): string => {
        const before = [words.durable, accurate].filter(Boolean).join(', ');
        const after = [...of, words.silver].filter(Boolean).join(' and ');
        return `${before ? `${before} ` : ''}${plain}${after ? ` of ${after}` : ''}`;
      };
      // A name is at most sixty letters: what it is made of goes first, then how lasting it is.
      const choices = [called({ durable, silver }), called({ silver }), called({})];
      thing.rename(
        choices.find((one) => one.length <= NAME_MOST) ?? choices.at(-1)!.slice(0, NAME_MOST),
      );
    }

    function identify(thing: Thing): void {
      thing.set('identified', true);
      name(thing);
    }

    provide('magic-items', {
      make,
      instrument,
      treasure,
      kindOf,
      name,
      identify,
    } satisfies OldMagicItems);
  },
  {
    about:
      'Magic arms before Age of Shadows: weapons of ruin to vanquishing, accuracy and durability, armour of defense to invulnerability, silver; unknown till identified.',
    until: 'aos',
  },
);
