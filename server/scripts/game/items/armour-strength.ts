import { system, type Being, type Thing } from '@uojs/server/scripting';
import { ARMOUR_STRENGTH } from './_armour-strength.ts';

/**
 * The strength plain armour asks, in every era: a piece of armour or a
 * shield is not put on by one too weak for it ("You are not strong enough to
 * equip that.", 500213). Each piece's strength is its graphic's
 * (_armour-strength.ts): a platemail tunic's sixty before Age of Shadows and
 * ninety-five from it. From Age of Shadows on the piece's own Lower
 * Requirements takes its per cent off. Staff wear what they will, and only
 * players are asked; and who may not wear it at all for their people or
 * their sex is told that first. A kind of armour that says a strength of its own
 * (`armourStrength` on its script) is asked that by the server besides.
 *
 * Offered to the rest of the game as "armour-strength", for a tooltip's line.
 */
export interface ArmourStrength {
  /** The strength a piece of armour or a shield asks by its graphic in the world's era, less its Lower Requirements; nothing for what asks none. */
  of(thing: { graphic: number; data: Readonly<Record<string, unknown>> }): number | undefined;
}

export default system(
  'armour-strength',
  ({ engine, forbid, provide }) => {
    function of(thing: {
      graphic: number;
      data: Readonly<Record<string, unknown>>;
    }): number | undefined {
      const asks = ARMOUR_STRENGTH.get(thing.graphic);
      if (!asks) return undefined;
      const aos = engine.era.atLeast('aos');
      const needs = aos ? asks[1] : asks[0];
      if (!(needs > 0)) return undefined;
      const lower = aos
        ? Number(
            (thing.data['properties'] as Record<string, unknown> | undefined)?.[
              'lowerRequirements'
            ] ?? 0,
          )
        : 0;
      const lowered = Math.trunc((needs * (100 - Math.min(100, Math.max(0, lower || 0)))) / 100);
      return lowered > 0 ? lowered : undefined;
    }

    forbid('equip', (by, thing) => {
      if (!by.isPlayer || by.isStaff || thing.arms?.weapon) return undefined;
      // Who may wear it at all is asked first: a gargoyle is told a human's plate is not for gargoyles, not that it is too heavy (game/people/race-equipment.ts).
      if (
        engine
          .service<{ mayWear(who: Being, thing: Thing): string | undefined }>('race-equipment')
          ?.mayWear(by, thing) !== undefined
      )
        return undefined;
      const needs = of(thing);
      return needs !== undefined && by.str < needs ? { cliloc: 500213 } : undefined;
    });

    provide('armour-strength', { of } satisfies ArmourStrength);
  },
  'The strength each piece of plain armour and each shield asks of its wearer, in every era.',
);
