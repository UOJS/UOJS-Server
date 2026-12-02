import { client, item, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Books } from '../../items/books.ts';
import type { Crafting } from '../../crafting/crafting.ts';
import type { Food } from '../../items/food.ts';
import type { Gathering } from '../../crafting/gathering.ts';
import {
  NEW_HAVEN_ARTIFACT,
  SATCHELS,
  SATCHEL_HUES,
  TINKERS_EXTRA,
  makeRecharging,
  rechargedUses,
  usesNow,
} from './_rewards.ts';
import { SPELLBOOK } from '../../magic/spellbook.ts';

/**
 * What New Haven's quests give, from Mondain's Legacy on (the numbers are in
 * game/features/new-haven/_rewards.ts): each apprentice's reward, blessed, and
 * the craftsmen's satchels and keepsakes.
 *
 * The satchels are backpacks of one of twelve colours, each holding what its
 * trade's apprentice starts with: the fletcher's ten feathers and fletcher's
 * tools, the chef's sack of flour and skillet, the smith's ten iron ingots
 * and smith's hammer, the lumberjack's fifteen gold and hatchet, the
 * carpenter's ten boards and dovetail saw, the miner's two pickaxes, and the
 * tinker's tools with three springs, axles or hinges, a key or scissors.
 */

const random = (n: number): number => Math.floor(Math.random() * n);

/** An apprentice's reward of arms, armour or a jewel: made on its plain thing, named, dressed and blessed. */
const artifact = (key: string): ItemScript => {
  const found = NEW_HAVEN_ARTIFACT.get(key)!;
  return {
    graphic: found.graphic,
    since: 'ml',
    onCreate(made) {
      dressArtifact(made, found);
      made.set('blessed', true);
    },
  };
};

/** Things laid in a container as it is made. */
function fill(made: Thing, what: readonly (readonly [string | number, number])[]): void {
  for (const [thing, amount] of what) made.add(thing, amount);
}

/** A craftsman's satchel of New Haven, by its kind. */
const satchel = (kind: string): ItemScript => ({
  graphic: 0x0e75,
  since: 'ml',
  onCreate(made) {
    made.setHue(SATCHEL_HUES[random(SATCHEL_HUES.length)]!);
    fill(made, SATCHELS[kind] ?? []);
    if (kind === 'tinkers satchel') fill(made, [TINKERS_EXTRA[random(TINKERS_EXTRA.length)]!]);
  },
});

/** "uses remaining: ~1_val~". */
const usesLine = (tool: Thing) => [
  {
    cliloc: 1060584,
    args: String(usesNow(tool) ?? Number(tool.data['uses'] ?? 0)),
  },
];

/** A craftsman's tool of a reward: it opens its trade's list as any does. */
const opensTrade = (tool: Thing, by: Parameters<NonNullable<ItemScript['onUse']>>[1]): void => {
  if (!tool.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  by.engine.service<Crafting>('crafting')?.open(by, tool);
};

export default [
  item('bulwark leggings', artifact('bulwark leggings')),
  item('arms of armstrong', artifact('arms of armstrong')),
  item('bracelet of resilience', artifact('bracelet of resilience')),
  item('tunic of guarding', artifact('tunic of guarding')),
  item('healers touch', artifact('healers touch')),
  item('churchills war mace', artifact('churchills war mace')),
  item('gloves of safeguarding', artifact('gloves of safeguarding')),
  item('philosophers hat', artifact('philosophers hat')),
  item('the dragons tail', artifact('the dragons tail')),
  item('jockles quicksword', artifact('jockles quicksword')),
  item('twilight jacket', artifact('twilight jacket')),
  item('ember staff', artifact('ember staff')),
  item('ring of the savant', artifact('ring of the savant')),
  item('recaros riposte', artifact('recaros riposte')),
  item('heartseeker', artifact('heartseeker')),
  item('silver serpent blade', artifact('silver serpent blade')),
  item('clasp of concentration', artifact('clasp of concentration')),
  item('escutcheon de ariadne', artifact('escutcheon de ariadne')),
  item('walkers leggings', artifact('walkers leggings')),

  // The tinker's apprentice's: tinker's tools of 500 uses.
  item('amelias toolbox', {
    graphic: 0x1eb8,
    since: 'ml',
    onCreate(made) {
      made.set('cliloc', 1077749);
      made.setHue(1895);
      made.set('uses', 500);
      made.set('blessed', true);
    },
    onUse: opensTrade,
    tooltip: usesLine,
  }),
  // The smith's apprentice's: an ancient smithy hammer of +10 Blacksmithy that recharges.
  item('hammer of hephaestus', {
    graphic: 0x13e4,
    since: 'ml',
    onCreate(made) {
      made.set('cliloc', 1077740);
      made.set('skillBonuses', { Blacksmithy: 10 });
      made.set('weight', 8);
      made.set('blessed', true);
      makeRecharging(made, 20, 1);
    },
    onUse(tool, by) {
      if (!tool.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (rechargedUses(tool) === 0) return by.tellCliloc(1072306); // You must wait a moment for it to recharge.
      by.engine.service<Crafting>('crafting')?.open(by, tool);
    },
    tooltip: usesLine,
  }),
  // The miner's apprentice's: a pickaxe of +10 Mining that recharges.
  item('jacobs pickaxe', {
    graphic: 0x0e86,
    since: 'ml',
    onCreate(made) {
      made.set('cliloc', 1077758);
      made.set('skillBonuses', { Mining: 10 });
      made.set('blessed', true);
      makeRecharging(made, 20, 10);
    },
    onUse(tool, by) {
      if (!tool.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (rechargedUses(tool) === 0) return by.tellCliloc(1072306); // You must wait a moment for it to recharge.
      by.engine.service<Gathering>('gathering')?.begin(by, tool);
    },
    tooltip: usesLine,
  }),
  // The scribe's apprentice's: the first four circles of Magery, a slayer of the undead.
  item('hallowed spellbook', {
    graphic: client.spellbook,
    since: 'ml',
    ...SPELLBOOK,
    onCreate(made) {
      made.set('cliloc', 1077620);
      made.set('slayer', 'silver');
      made.set('blessed', true);
      made.engine.setSpells(
        made,
        Array.from({ length: 32 }, (_, i) => i + 1),
      );
    },
  }),
  // The necromancers' apprentice's: every spell of Necromancy.
  item('complete necromancer spellbook', {
    graphic: 0x2253,
    since: 'ml',
    ...SPELLBOOK,
    onCreate(made) {
      made.engine.setSpells(
        made,
        made.engine
          .spells()
          .filter((spell) => spell.id >= 101 && spell.id < 200)
          .map((spell) => spell.id),
      );
    },
  }),
  // The ninja's apprentice's: twenty smoke bombs in a bag.
  item('bag of smoke bombs', {
    graphic: 0x0e76,
    since: 'ml',
    onCreate(made) {
      for (let i = 0; i < 20; i++) made.add('smoke bomb', 1, { apart: true });
    },
  }),
  // The spirit speaker's apprentice's: fifty of each of the necromancers' reagents.
  item('bag of necro reagents', {
    graphic: 0x0e76,
    since: 'ml',
    onCreate(made) {
      fill(made, [
        ['bat wing', 50],
        ['grave dust', 50],
        ['daemon blood', 50],
        ['nox crystal', 50],
        ['pig iron', 50],
      ]);
    },
  }),

  item('fletchers satchel', satchel('fletchers satchel')),
  item('chefs satchel', satchel('chefs satchel')),
  item('smiths satchel', satchel('smiths satchel')),
  item('lumberjacks satchel', satchel('lumberjacks satchel')),
  item('carpenters satchel', satchel('carpenters satchel')),
  item('miners quest satchel', satchel('miners quest satchel')),
  item('tinkers satchel', satchel('tinkers satchel')),

  // The seamstress's keepsakes, for the fancy dress.
  item('old ring', {
    graphic: 0x108a,
    since: 'ml',
    onCreate(made) {
      made.set('cliloc', 1075524);
      made.setHue(0x222);
    },
  }),
  item('old necklace', {
    graphic: 0x1085,
    since: 'ml',
    onCreate(made) {
      made.set('cliloc', 1075525);
      made.setHue(0x222);
    },
  }),
  // The scribe's: a blank book of twenty pages, bound in red leather.
  item('red leather book', {
    graphic: 0x0ff2,
    since: 'ml',
    onCreate(made) {
      made.setHue(0x485);
      made.engine
        .service<Books>('books')
        ?.write(made, { writable: true, pages: Array.from({ length: 20 }, () => []) });
    },
    onUse: (book, by) => by.engine.service<Books>('books')?.open(book, by),
  }),
  // The fisherman's: a fish steak by another name, as filling.
  item('peppercorn fishsteak', {
    graphic: 0x097b,
    since: 'ml',
    onCreate: (made) => made.set('cliloc', 1075557),
    onUse(thing, by) {
      const carried = thing.holder?.is(by) === true;
      const spot = thing.spot;
      if (
        !carried &&
        (!spot || by.distanceTo({ map: by.map, x: spot.x, y: spot.y, z: spot.z }) > 1)
      )
        return by.tellCliloc(500446); // That is too far away.
      by.engine.service<Food>('food')?.eat(by, thing);
    },
  }),
];
