import { item } from '@uojs/server/scripting';
import type { Crafting } from '../crafting/crafting.ts';

/**
 * An alter service contract, from Stygian Abyss on: written on a blank scroll
 * by a grandmaster of a trade that alters (a smith, carpenter, tailor or
 * tinker), it lets whoever holds it alter one thing of that trade into a
 * gargoyle's at a soul forge, as its writer would, and is used up
 * (game/crafting/crafting.ts). It says whose and which trade's it is, and it
 * is always of exceptional make.
 */
const TRADES: Readonly<Record<string, string>> = {
  Blacksmithy: 'Blacksmithing',
  Carpentry: 'Carpentry',
  Tailoring: 'Tailoring',
  Tinkering: 'Tinkering',
};

export default item('alter service contract', {
  graphic: 0x14f0,
  hue: 0x1bc,
  since: 'sa',
  onCreate(contract) {
    contract.set('weight', 1);
  },
  onUse(contract, by) {
    by.engine.service<Crafting>('crafting')?.useAlterContract(contract, by);
  },
  tooltip: (contract) => [
    // An alter service contract (~1_SKILL_NAME~)
    { cliloc: 1094795, args: TRADES[String(contract.data['trade'] ?? '')] ?? '' },
    ...(typeof contract.data['maker'] === 'string'
      ? [{ cliloc: 1050043, args: contract.data['maker'] }]
      : []), // crafted by ~1_NAME~
    { cliloc: 1060636 }, // exceptional
  ],
});
