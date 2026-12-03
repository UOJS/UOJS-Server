import {
  system,
  type Being,
  type ResistKind,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { quiverKindOf } from './_quivers.ts';
import { propertyOf } from './_properties.ts';

/**
 * Quivers, from Mondain's Legacy on: the elven quiver and the two minor
 * artifacts among them, the Quiver of Rage and the Quiver of the Elements
 * (_quivers.ts has each one's numbers). A quiver is worn on the cloak's
 * place and holds one pile of arrows or of bolts, five hundred at most.
 *
 * - An archer wearing one shoots what it holds first, and then what is in
 *   their pack.
 * - What it holds weighs less by its weight reduction (the elven quiver's 30
 *   in a hundred, Rage's 25, the Elements' 50).
 * - Every arrow or bolt shot from a bow hits harder by its damage modifier
 *   (10 in a hundred each), after the target's resistances.
 * - The Quiver of Infinity (a heritage item) spares the arrow or bolt of
 *   one shot in five (Lower Ammo Cost 20), so long as there is one to shoot,
 *   and the Lower Ammo Cost of all that is worn adds to it: a quiver's own
 *   (the Despicable Quiver's 30), the Runed Driftwood Bow's 15. With no
 *   quiver worn, that of all that is worn spares a shot from the pack.
 * - The two artifacts change what a bow's shots are made of: Rage's are a
 *   fifth of each kind of harm, and the Elements' all chaos (one kind at random,
 *   arrow by arrow).
 *
 * Its tooltip says how many it holds of how many, its damage modifier, what
 * its shots are made of and its weight reduction. The quivers as things are
 * game/items/quivers-items.ts. Asked by the fight: `takeAmmo(archer, ammo)` (one
 * from the quiver, if it holds that ammunition), `blowKinds(attacker)`.
 * By the panel: `describe`, `notes`.
 */

export interface Quivers {
  quiverOf(who: Being): Thing | undefined;
  takeAmmo(archer: Being, ammo: number): boolean;
  blowKinds(attacker: Being): Partial<Record<ResistKind | 'chaos', number>> | undefined;
  tooltip(thing: Thing): TooltipLine[];
  describe(thing: Thing): Record<string, unknown> | undefined;
  notes(thing: Thing): string[];
}

const CLOAK = 20;
const ARROW = 0x0f3f;
const BOLT = 0x1bfb;

/** Its tooltip's lines for what its shots are made of. */
const KIND_LINES = [
  ['physical', 1060403],
  ['fire', 1060405],
  ['cold', 1060404],
  ['poison', 1060406],
  ['energy', 1060407],
  ['chaos', 1072846],
] as const;

export default system(
  'quivers',
  ({ provide, after, forbid, adjust }) => {
    const kindOf = quiverKindOf;
    /** The quiver someone wears, if they wear one. */
    const quiverOf = (who: Being): Thing | undefined =>
      who.worn().find(({ thing, layer }) => layer === CLOAK && kindOf(thing))?.thing;
    /** What it holds: the arrows or the bolts, and how many in all. */
    const held = (quiver: Thing): { ammo: number | undefined; count: number } => {
      const piles = quiver.contents();
      return {
        ammo: piles[0]?.graphic,
        count: piles.reduce((sum, pile) => sum + pile.amount, 0),
      };
    };

    /** Whether someone carries any of an ammunition, in their pack or anything in it. */
    const carries = (container: Thing | undefined, ammo: number): boolean =>
      container !== undefined &&
      container.contents().some((child) => child.graphic === ammo || carries(child, ammo));

    function takeAmmo(archer: Being, ammo: number): boolean {
      const quiver = quiverOf(archer);
      const pile = quiver?.contents().find((one) => one.graphic === ammo);
      const any = pile !== undefined || carries(archer.pack, ammo);
      // Lower Ammo Cost: so many shots in a hundred take nothing, if there is anything to shoot. It is the quiver
      // kind's own (the Quiver of Infinity's) and that of all that is worn, the quiver's own properties among it
      // (the Despicable Quiver's, a Runed Driftwood Bow's).
      const lower =
        (quiver ? (kindOf(quiver)?.lowerAmmoCost ?? 0) : 0) + propertyOf(archer, 'lowerAmmoCost');
      if (lower > 0 && any && Math.floor(Math.random() * 100) < lower) return true;
      if (pile) {
        pile.consume(1);
        return true;
      }
      return false;
    }

    /** What a bow's shots are made of while a quiver that changes them is worn: Rage's and the Elements'. */
    function blowKinds(attacker: Being): Partial<Record<ResistKind | 'chaos', number>> | undefined {
      if (!attacker.weapon.ranged || attacker.race === 'gargoyle') return undefined;
      const kinds = kindOf(quiverOf(attacker))?.kinds;
      return kinds ? { ...kinds } : undefined;
    }

    // Every shot hits the harder by its damage modifier, once the target's resistances have had their say.
    adjust('damage', (attacker, _target, damage) => {
      if (!attacker.weapon.ranged || attacker.race === 'gargoyle') return;
      const increase = kindOf(quiverOf(attacker))?.damageIncrease ?? 0;
      if (increase > 0) return damage + Math.trunc((damage * increase) / 100);
    });

    /** The quiver something is going into, directly or onto a pile in it. */
    const quiverFor = (into: Being | Thing): Thing | undefined => {
      if ('isPlayer' in into) return undefined;
      if (kindOf(into)) return into;
      const container = into.container;
      return container && kindOf(container) ? container : undefined;
    };

    // A quiver takes only arrows or bolts, one sort at a time, and no more than it holds.
    forbid('put', (_by, { thing, into }) => {
      const quiver = quiverFor(into);
      const kind = kindOf(quiver);
      if (!quiver || !kind) return;
      const inside = held(quiver);
      if (
        (thing.graphic !== ARROW && thing.graphic !== BOLT) ||
        (inside.ammo !== undefined && inside.ammo !== thing.graphic)
      )
        return 'The container can not hold that type of object.'; // 1074836
      if (inside.count + thing.amount > kind.capacity) return 'That quiver cannot hold that many.';
      // It holds one pile: what is put in joins the one there.
      after(0, () => {
        const piles = quiver.contents();
        const [first, ...rest] = piles;
        if (!first) return;
        for (const pile of rest) {
          if (pile.graphic !== first.graphic) continue;
          first.setAmount(first.amount + pile.amount);
          pile.remove();
        }
      });
    });

    function tooltip(thing: Thing): TooltipLine[] {
      const kind = kindOf(thing);
      if (!kind) return [];
      const inside = held(thing);
      const lines: TooltipLine[] = [
        {
          cliloc: inside.ammo === BOLT ? 1075266 : 1075265, // Ammo: ~1_QUANTITY~/~2_CAPACITY~ arrows (bolts)
          args: `${inside.count}\t${kind.capacity}`,
        },
      ];
      if (kind.damageIncrease) lines.push({ cliloc: 1074762, args: String(kind.damageIncrease) }); // Damage modifier: ~1_PERCENT~%
      for (const [key, cliloc] of KIND_LINES) {
        const share = kind.kinds?.[key];
        if (share) lines.push({ cliloc, args: String(share) });
      }
      if (kind.lowerAmmoCost) lines.push({ cliloc: 1075208, args: String(kind.lowerAmmoCost) }); // Lower Ammo Cost ~1_Percentage~%
      if (kind.weightReduction) lines.push({ cliloc: 1072210, args: String(kind.weightReduction) }); // Weight reduction: ~1_PERCENTAGE~%
      return lines;
    }

    function describe(thing: Thing): Record<string, unknown> | undefined {
      const kind = kindOf(thing);
      if (!kind) return undefined;
      const inside = held(thing);
      return {
        holds: inside.count,
        of: inside.ammo === BOLT ? 'bolts' : 'arrows',
        capacity: kind.capacity,
        damageIncrease: kind.damageIncrease,
        weightReduction: kind.weightReduction,
        ...(kind.lowerAmmoCost ? { lowerAmmoCost: kind.lowerAmmoCost } : {}),
        ...(kind.kinds ? { damage: kind.kinds } : {}),
      };
    }

    function notes(thing: Thing): string[] {
      const d = describe(thing);
      if (!d) return [];
      const damage = d['damage'] as Record<string, number> | undefined;
      return [
        `quiver: ${d['holds']} of ${d['capacity']} ${d['of']}, damage +${d['damageIncrease']}%, weight -${d['weightReduction']}%${
          damage
            ? `, shots ${Object.entries(damage)
                .map(([kind, share]) => `${share}% ${kind}`)
                .join(' ')}`
            : ''
        }`,
      ];
    }

    provide('quivers', {
      quiverOf,
      takeAmmo,
      blowKinds,
      tooltip,
      describe,
      notes,
    } satisfies Quivers);
  },
  {
    about:
      "Quivers, from Mondain's Legacy on: worn, they hold the archer's arrows or bolts, lighten them, and make every shot hit harder; two of them change what a bow's shots are made of.",
    since: 'ml',
  },
);
