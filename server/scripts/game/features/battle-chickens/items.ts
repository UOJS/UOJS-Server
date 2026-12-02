import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Stygian Abyss's battle chicken breeding, its things (index.ts says
 * what each does):
 *
 * - The chicken lizard egg (1112462 to 1112468 by how it is), which a bonded
 *   chicken lizard lays now and then and a wild one may carry: grown in an
 *   incubator three days, watered daily, and hatched by breaking its shell.
 * - The incubator (1112479), a carpenter's, which holds six eggs and keeps
 *   them growing while it is locked down or secured in a house.
 * - The chicken coop (1112570), a carpenter's: locked down or secured in a
 *   house, it keeps three chickens, chicken lizards or battle chicken
 *   lizards, apart from the stables.
 * - The scale collar (1112480), a tinker's, thrown over a newly hatched
 *   battle chicken lizard to hold it while it is tamed.
 */

interface BattleChickens {
  useEgg(egg: Thing, by: Being): void;
  useCollar(collar: Thing, by: Being): void;
}
const service = (thing: Thing): BattleChickens | undefined =>
  thing.engine.service<BattleChickens>('battle-chickens');

const EGG = 0x41bd;
const egg = item('chicken lizard egg', {
  graphic: EGG,
  alsoGraphics: [0x41be, 0x41bf],
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112462); // a moist chicken lizard egg
    thing.set('weight', 1);
  },
  onUse: (thing, by) => service(thing)?.useEgg(thing, by),
});

const incubator = item('incubator', {
  graphic: 0x407c,
  alsoGraphics: [0x407d],
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112479); // an incubator
  },
});

const coop = item('chicken coop', {
  graphic: 0x4513,
  alsoGraphics: [0x4514],
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112570); // a chicken coop
    thing.set('weight', 20);
  },
});

const collar = item('scale collar', {
  graphic: 0x108b,
  hue: 2125,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112480); // a scale collar
  },
  onUse: (thing, by) => service(thing)?.useCollar(thing, by),
});

export default [egg, incubator, coop, collar];
