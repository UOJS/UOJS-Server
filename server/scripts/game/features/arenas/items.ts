import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The fittings of High Seas' duelling arenas (game/features/arenas/index.ts), from
 * Publish 73 (17 November 2011):
 *
 * - the arena stone (1115878), at each arena's entrance, of hue 1194: used,
 *   it opens the arena's menu;
 * - an arena exit banner (1116111), two on each arena's wall: used, it asks
 *   whether one would leave the arena; a ghost beside one is offered life
 *   and put out;
 * - the arena gate (1115879), of hue 1194, which opens beside the stone when
 *   a duel is about to begin and takes its duellists in, walked into or used
 *   from a tile away. It is never kept: a duel does not outlast a restart.
 *
 * What each does is the system's.
 */

interface Arenas {
  useStone(stone: Thing, by: Being): void;
  useBanner(banner: Thing, by: Being): void;
  enterGate(gate: Thing, by: Being): void;
}
const arenas = (who: Being): Arenas | undefined => who.engine.service<Arenas>('arenas');

const stone = item('arena stone', {
  graphic: 0xedd,
  hue: 1194,
  since: 'hs',
  reach: 10,
  onCreate: (thing) => thing.set('cliloc', 1115878),
  onLook: () => ({ cliloc: 1115878 }), // Arena Stone
  onUse: (thing, by) => arenas(by)?.useStone(thing, by),
});

const banner = item('arena exit banner', {
  graphic: 17099,
  since: 'hs',
  reach: 3,
  ghosts: true,
  onCreate: (thing) => thing.set('cliloc', 1116111),
  onLook: () => ({ cliloc: 1116111 }), // Arena Exit Banner
  onUse: (thing, by) => arenas(by)?.useBanner(thing, by),
});

const gate = item('arena gate', {
  graphic: 0xf6c,
  hue: 1194,
  since: 'hs',
  passing: true,
  onCreate: (thing) => thing.set('cliloc', 1115879),
  onLook: () => ({ cliloc: 1115879 }), // Arena Gate
  onUse: (thing, by) => arenas(by)?.enterGate(thing, by),
  onStep: (thing, who) => arenas(who)?.enterGate(thing, who),
});

export default [stone, banner, gate];
