import {
  item,
  type Being,
  type ItemKind,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  ARMOUR_TYPES,
  REFINE_LEVELS,
  type ArmourType,
  type RefineKind,
  type RefineTrade,
} from '../items/_loot-revamp.ts';
import type { ArmourRefinement } from './armour-refinement.ts';

/**
 * Armor Refinement's things, from High Seas (Publish 81, 16 April 2013;
 * game/crafting/armour-refinement.ts says what is done with them): a
 * refinement component as it is found, the refinement a grandmaster makes of
 * it, the three raw materials, and Publish 83's refinement amalgamator.
 * Each says what it is in the client's words: a component "Scour of
 * Hardening", a refinement "Scoured Plating of Hardening", with the armour it
 * is for ("Armor Type: Platemail") and whether it reinforces or deflects.
 * Staff make them with "[add refinement component" (a random one) and the
 * like.
 */

/** A component's and a refinement's look and colour, by kind and trade. */
export const COMPONENT_GRAPHIC: Readonly<
  Record<RefineKind, Readonly<Record<RefineTrade, number>>>
> = {
  reinforcing: { blacksmith: 19673, tailor: 5163, carpenter: 11617 },
  deflecting: { blacksmith: 19672, tailor: 5162, carpenter: 19674 },
};
const COMPONENT_HUE: Readonly<Record<RefineKind, Readonly<Record<RefineTrade, number>>>> = {
  reinforcing: { blacksmith: 2967, tailor: 2587, carpenter: 0 },
  deflecting: { blacksmith: 2506, tailor: 2952, carpenter: 2119 },
};
export const REFINEMENT_GRAPHIC: Readonly<Record<RefineTrade, number>> = {
  blacksmith: 19676,
  tailor: 19675,
  carpenter: 19677,
};
/** The words: a component "Scour"/"Polish", "Cure"/"Wash", "Varnish"/"Gloss"; a refinement "Scoured ... Plating" and so on. */
const COMPONENT_WORD: Readonly<Record<RefineKind, Readonly<Record<RefineTrade, number>>>> = {
  reinforcing: { blacksmith: 1153951, tailor: 1153948, carpenter: 1153952 },
  deflecting: { blacksmith: 1153950, tailor: 1153949, carpenter: 1153953 },
};
const REFINED_WORD: Readonly<Record<RefineKind, Readonly<Record<RefineTrade, number>>>> = {
  reinforcing: { blacksmith: 1153971, tailor: 1153968, carpenter: 1153972 },
  deflecting: { blacksmith: 1153970, tailor: 1153969, carpenter: 1153973 },
};
const REFINED_SUFFIX: Readonly<Record<RefineTrade, number>> = {
  blacksmith: 1153975,
  tailor: 1153974,
  carpenter: 1153976,
};

/** What a component or a refinement is: Reinforcing or Deflecting, of a trade's armour, of a level. */
export interface RefinementOf {
  kind: RefineKind;
  trade: RefineTrade;
  armour: ArmourType;
  level: number;
}
/** Makes a component (or, `made`, a refinement) what it is: its record, its words and its colour. */
export function dressRefinement(thing: Thing, refinement: RefinementOf, made: boolean): void {
  thing.set('refinement', refinement);
  const level = REFINE_LEVELS[refinement.level]!;
  if (made) {
    thing.setHue(refinement.kind === 'reinforcing' ? 2970 : 2953);
    thing.set('nameLine', {
      cliloc: 1153967, // ~1_BONUSTYPE~ ~2_OBJTYPE~ ~3_BONUSLEVEL~
      args: `#${REFINED_WORD[refinement.kind][refinement.trade]}\t#${REFINED_SUFFIX[refinement.trade]}\t#${level.cliloc}`,
    });
  } else {
    thing.setHue(COMPONENT_HUE[refinement.kind][refinement.trade]);
    thing.set('nameLine', {
      cliloc: 1153966, // ~1_OBJTYPE~ ~2_BONUSLEVEL~
      args: `#${COMPONENT_WORD[refinement.kind][refinement.trade]}\t#${level.cliloc}`,
    });
  }
}

const service = (by: Being): ArmourRefinement | undefined =>
  by.engine.service<ArmourRefinement>('armour-refinement');

interface Kept {
  kind: RefineKind;
  armour: ArmourType;
}
/** What a component and a refinement say below their name: the armour they are for, and their bonus. */
function lines(thing: Thing): TooltipLine[] {
  const kept = thing.data['refinement'] as Kept | undefined;
  if (!kept) return [];
  const type = ARMOUR_TYPES.find((one) => one.name === kept.armour);
  return [
    ...(type ? [{ cliloc: 1154002, args: `#${type.cliloc}` }] : []), // Armor Type: ~1_TYPE~
    { cliloc: 1154124, args: kept.kind === 'reinforcing' ? '#1154123' : '#1154122' }, // Bonus Type: ~1_TYPE~
  ];
}
/** Its name as its own words say it, once it is dressed (armour-refinement.ts). */
const look = (thing: Thing): TooltipLine | void => {
  const line = thing.data['nameLine'] as TooltipLine | undefined;
  if (line && typeof line.cliloc === 'number') return line;
};

const raw = (name: string, graphic: number, hue: number, cliloc: number): ItemKind =>
  item(name, {
    graphic,
    hue,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', cliloc),
  });

export default [
  item('refinement component', {
    graphic: 19673,
    since: 'hs',
    onCreate(thing) {
      // Made bare (by "[add"), a smith's reinforcing component of one of its armours at random, at the level found.
      if (thing.data['refinement']) return;
      const types = ARMOUR_TYPES.filter((type) => type.trade === 'blacksmith');
      const roll = Math.random();
      dressRefinement(
        thing,
        {
          kind: 'reinforcing',
          trade: 'blacksmith',
          armour: types[Math.floor(Math.random() * types.length)]!.name,
          level: roll >= 0.95 ? 4 : roll >= 0.8 ? 3 : roll >= 0.7 ? 2 : roll >= 0.5 ? 1 : 0,
        },
        false,
      );
    },
    onUse: (thing, by) => service(by)?.craft(thing, by),
    onLook: look,
    tooltip: lines,
  }),
  item('armour refinement', {
    graphic: 19676,
    since: 'hs',
    onUse: (thing, by) => service(by)?.open(thing, by),
    onLook: look,
    tooltip: lines,
  }),
  raw('malleable alloy', 0x1be9, 2949, 1154005),
  raw('leather braid', 5152, 2968, 1154003),
  raw('solvent flask', 7192, 2969, 1154004),
  item('refinement amalgamator', {
    graphic: 0x9966,
    hue: 1152,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1154340), // Refinement Amalgamator
    onUse: (thing, by) => service(by)?.amalgamate(thing, by),
  }),
];
