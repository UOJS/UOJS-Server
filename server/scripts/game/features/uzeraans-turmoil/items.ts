import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Haven } from './index.ts';

/**
 * The things of Uzeraan's Turmoil, the new player's quest in Haven
 * (game/features/uzeraans-turmoil/index.ts). What each does for the quest is the quest
 * line's, which these hand on to:
 *
 * - the scroll of power Schmendrick's apprentice carried, of ancient
 *   markings, the fertile dirt, the vial of blood and the daemon bone: while
 *   the quest needs them they go only into the top of the pack, never to
 *   another player, and stay with them at death;
 * - the chest in the hut north of the mansion that holds the vials, a metal
 *   chest that opens as any other for whoever has no need of a vial;
 * - the body of Schmendrick's apprentice in the mines, a lantern burning
 *   beside it;
 * - the magical teleporter in the mansion's hall, which leads where the
 *   quest is going;
 * - the Horn of Retreat Uzeraan gives, of ten charges, which opens a
 *   Sanctuary Gate back to the mansion for whoever played it, for ten
 *   seconds;
 * - the magical wizard's hat Uzeraan gives a mage: resists of 5 fire, 9
 *   cold, 5 poison and 5 energy, five less strength and dexterity and five
 *   more intelligence, 20 to 30 durability.
 *
 * The apprentice's body is the body alone, with nothing else in it to find
 * but the scroll.
 */

const haven = (who: Being): Haven | undefined => who.engine.service<Haven>('haven');

const charges = (thing: Thing): number =>
  Math.max(0, Math.floor(Number(thing.data['charges'] ?? 0)));

export default [
  item('schmendrick scroll of power', {
    name: 'a scroll with ancient markings',
    graphic: 0x0e34,
    hue: 0x34d,
    since: 'aos',
    onLook: () => ({ cliloc: 1049118 }), // a scroll with ancient markings
  }),
  item('quest fertile dirt', { name: 'fertile dirt', graphic: 0x0f81, since: 'aos' }),
  item('quest daemon blood', { name: 'daemon blood', graphic: 0x0f7d, since: 'aos' }),
  item('quest daemon bone', { name: 'daemon bone', graphic: 0x0f80, since: 'aos' }),
  item('daemon blood chest', {
    name: 'a metal chest',
    graphic: 0x09ab,
    since: 'aos',
    onUse: (chest, by) => haven(by)?.useBloodChest(chest, by),
  }),
  item('schmendrick apprentice corpse', {
    name: "the remains of a wizard's apprentice",
    graphic: 0x2006,
    since: 'aos',
    onUse: (corpse, by) => haven(by)?.searchApprentice(corpse, by),
    onLook: (corpse) =>
      typeof corpse.data['apprentice'] === 'string'
        ? { cliloc: 1049144, args: corpse.data['apprentice'] }
        : { cliloc: 1049145 }, // the remains of ~1_NAME~ the apprentice / the remains of a wizard's apprentice
  }),
  item('uzeraan turmoil teleporter', {
    name: 'a magical teleporter',
    graphic: 0x1822,
    hue: 0x482,
    since: 'aos',
    onStep: (teleporter, who) => haven(who)?.stepTeleporter(teleporter, who),
    onLook: () => ({ cliloc: 1049382 }), // a magical teleporter
  }),
  item('uzeraan turmoil horn', {
    name: 'Horn of Retreat',
    graphic: 0x0fc4,
    hue: 0x482,
    since: 'aos',
    onCreate: (horn) => horn.set('charges', 10),
    onUse: (horn, by) => haven(by)?.useHorn(horn, by),
    onLook: () => ({ cliloc: 1049117 }), // Horn of Retreat
    tooltip: (horn) => [{ cliloc: 1060741, args: String(charges(horn)) }], // charges: ~1_val~
  }),
  item('uzeraan turmoil horn gate', {
    name: 'Sanctuary Gate',
    graphic: 0x0f6c,
    passing: true,
    since: 'aos',
    onStep: (gate, who) => haven(who)?.useHornGate(gate, who),
    onUse: (gate, by) => haven(by)?.useHornGate(gate, by),
    onLook: () => ({ cliloc: 1049114 }), // Sanctuary Gate
  }),
  item('magic wizards hat', {
    name: "a magical wizard's hat",
    graphic: 0x1718,
    onCreate(hat) {
      hat.set('properties', { strBonus: -5, dexBonus: -5, intBonus: 5 });
      // What the hat resists beyond what any wizard's hat does.
      const own = hat.arms?.resists;
      const base = { fire: 5, cold: 9, poison: 5, energy: 5 } as const;
      const resists: Record<string, number> = {};
      for (const [kind, value] of Object.entries(base)) {
        const more = value - (own?.[kind as keyof typeof base] ?? 0);
        if (more !== 0) resists[kind] = more;
      }
      if (Object.keys(resists).length > 0) hat.set('resists', resists);
      const hits = 20 + Math.floor(Math.random() * 11);
      hat.set('hits', hits);
      hat.set('maxHits', hits);
    },
    onLook: () => ({ cliloc: 1041072 }), // a magical wizard's hat
  }),
];
