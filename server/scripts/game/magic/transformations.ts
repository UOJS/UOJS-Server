import { system, type Being, type ResistKind } from '@uojs/server/scripting';
import type { BuffArgs, BuffIcons, BuffKind } from '../combat/_buff-icons.ts';

/**
 * The forms a spell turns someone into: a necromancer's (Horrific Beast,
 * Lich Form, Vampiric Embrace, Wraith Form, from Age of Shadows on) and an
 * arcanist's (Reaper Form, Ethereal Voyage, from Mondain's Legacy on). One
 * person is in one such form at most: taking on another undoes the first,
 * and casting the one already taken undoes it. A form changes the body (or
 * only the colour), lays what it gives on its wearer (resistances under the
 * form's own name, properties as `laid <name>` in their data), and ends at
 * death or on leaving the game, as it ends when it is undone; whoever laid it
 * is told it has ended (`ended`), however it ends. Its icons by the status
 * bar (`icons`) are shown as it is taken and taken away as it ends, however
 * it ends.
 *
 * Not the ninja's Animal Form, which is a stance of the moves system
 * (game/combat/moves.ts) and bars these spells while it lasts.
 *
 * Offered to the rest of the game as "transformations".
 */

/** A form, as the spell that gives it describes it. */
export interface Shape {
  /** The spell's name, lower case: "lich form", "reaper form". */
  readonly key: string;
  /** What its resistances and properties are kept under, for the school: "necromancer form", "arcane form". */
  readonly source: string;
  /** The body taken; none to keep one's own. */
  readonly body?: number;
  readonly hue?: number;
  readonly resists?: Readonly<Partial<Record<ResistKind, number>>>;
  /** Properties laid on the wearer while it lasts (game/items/_properties.ts). */
  readonly laid?: Readonly<Record<string, number>>;
  /** True for a form that cannot ride: a rider is put down from their mount as they take it. */
  readonly unseats?: boolean;
  readonly sound?: number;
  /** The icons by the status bar shown while it lasts, each with what fills its description (game/combat/buff-icons.ts). */
  readonly icons?: readonly { readonly kind: BuffKind; readonly args?: BuffArgs }[];
  /** Told once it has ended, however it ended (undone, replaced, death): by whose serial, and who, unless they have left the game. */
  ended?(serial: number, who: Being | undefined): void;
}

export interface Transformations {
  /** The form someone is in, by its key, if any. */
  formOf(who: Being): string | undefined;
  /** The form someone is in, whole. */
  shapeOf(who: Being): Shape | undefined;
  /** Takes on a form: any form already taken is undone first, as is said to whoever laid it. */
  take(who: Being, shape: Shape): void;
  /** Undoes whatever form someone is in, giving back their own body and colour. False if they were in none. */
  undo(who: Being): boolean;
}

interface Mounts {
  dismount(rider: Being): unknown;
  isMounted(who: Being): boolean;
}

export default system(
  'transformations',
  ({ shard, provide, use, onDeath, onLogout }) => {
    const forms = new Map<number, Shape>();
    /** The icons by the status bar, from Mondain's Legacy on (game/combat/buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    /** Takes a form's icons away from someone, still in the game or only just gone from it. */
    const hideIcons = (who: Being, shape: Shape): void => {
      if (shape.icons?.length) icons()?.hide(who, ...shape.icons.map((one) => one.kind));
    };

    function undo(who: Being): boolean {
      const shape = forms.get(who.serial);
      if (!shape) return false;
      forms.delete(who.serial);
      hideIcons(who, shape);
      if (!who.gone) {
        if (shape.resists) who.setResistMod(shape.source, undefined);
        delete who.data[`laid ${shape.source}`];
        who.setBody();
        who.setHue();
        who.redraw();
        who.recomputeStats();
      }
      shape.ended?.(who.serial, who.gone ? undefined : who);
      return true;
    }

    function take(who: Being, shape: Shape): void {
      undo(who);
      if (shape.unseats && use<Mounts>('mounts')?.isMounted(who))
        use<Mounts>('mounts')?.dismount(who);
      forms.set(who.serial, shape);
      if (shape.resists && Object.keys(shape.resists).length > 0)
        who.setResistMod(shape.source, shape.resists);
      who.data[`laid ${shape.source}`] = { ...(shape.laid ?? {}) };
      if (shape.body) who.setBody(shape.body);
      if (shape.hue) who.setHue(shape.hue);
      if (shape.sound !== undefined) who.sound(shape.sound);
      who.redraw();
      who.recomputeStats();
      for (const one of shape.icons ?? [])
        icons()?.show(who, one.kind, one.args ? { args: one.args } : {});
    }

    onDeath((victim) => void undo(victim));
    onLogout(({ serial }) => {
      const shape = forms.get(serial);
      forms.delete(serial);
      if (!shape) return;
      // Gone from the world: nothing is put back on them, but their icons go and whoever laid the form hears that it ended.
      const who = shard.being(serial);
      if (who) hideIcons(who, shape);
      shape.ended?.(serial, undefined);
    });

    provide('transformations', {
      formOf: (who: Being) => forms.get(who.serial)?.key,
      shapeOf: (who: Being) => forms.get(who.serial),
      take,
      undo,
    } satisfies Transformations);
  },
  {
    about:
      "The forms spells turn people into: a necromancer's from Age of Shadows on, an arcanist's from Mondain's Legacy on. One at a time.",
    since: 'aos',
  },
);
