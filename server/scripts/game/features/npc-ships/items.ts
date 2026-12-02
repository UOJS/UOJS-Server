import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * The things of High Seas' pirate hunting (game/features/npc-ships/index.ts): the
 * Sea Market's bounty board, the binding rope a bounty hunter ties a
 * beaten pirate captain up with and the binding pole he is bound to on the
 * hunter's galleon, the death certificate that proves one killed, the
 * ruined plans of an Orc ship that make its deed in eight parts, and the
 * wire a pirate's or a merchant's hold carries.
 */
interface NpcShips {
  useBoard(board: Thing, by: Being): void;
  useRope(rope: Thing, by: Being): void;
  usePlans(plans: Thing, by: Being): void;
  certificateLines(certificate: Thing): TooltipLine[];
  planLines(plans: Thing): TooltipLine[];
}
const npcShips = (by: { engine: Being['engine'] }): NpcShips | undefined =>
  by.engine.service<NpcShips>('npc-ships');

export default [
  item('bounty board', {
    name: 'a bounty board',
    graphic: 7774,
    since: 'hs',
    onUse: (board, by) => npcShips(by)?.useBoard(board, by),
  }),
  item('binding rope', {
    name: 'a binding rope',
    graphic: 5368,
    since: 'hs',
    onLook: () => ({ cliloc: 1116717 }),
    onUse: (rope, by) => npcShips(by)?.useRope(rope, by),
  }),
  item('binding pole', {
    name: 'a binding pole',
    graphic: 5696,
    since: 'hs',
    onLook: () => ({ cliloc: 1116718 }),
  }),
  item('death certificate', {
    name: 'a death certificate',
    graphic: 0x14f0,
    since: 'hs',
    onLook: () => ({ cliloc: 1116716 }),
    tooltip: (thing) => npcShips(thing)?.certificateLines(thing) ?? [],
  }),
  item('ruined ship plans', {
    name: 'ruined ship plans',
    graphic: 5360,
    since: 'hs',
    onLook: () => ({ cliloc: 1116784 }),
    onUse: (plans, by) => npcShips(by)?.usePlans(plans, by),
    tooltip: (thing) => npcShips(thing)?.planLines(thing) ?? [],
  }),
  // Wire, as a pirate's or a merchant's hold has it.
  item('iron wire', { name: 'iron wire', graphic: 0x1876, since: 'hs' }),
  item('silver wire', { name: 'silver wire', graphic: 0x1877, since: 'hs' }),
  item('gold wire', { name: 'gold wire', graphic: 0x1878, since: 'hs' }),
  item('copper wire', { name: 'copper wire', graphic: 0x1879, since: 'hs' }),
];
