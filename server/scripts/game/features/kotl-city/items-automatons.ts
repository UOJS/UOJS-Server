import { item, type Thing } from '@uojs/server/scripting';
import type { KotlAutomatons } from './automatons.ts';

/**
 * The Kotl automaton's heads, from Time of Legends (Publish 94; what they do
 * is game/features/kotl-city/automatons.ts):
 *
 * - the inoperative automaton head (1157002), of Kotl City's chests and
 *   automatons, which a Kotl automaton head is made of;
 * - the Kotl automaton head a tinker makes (recipe 458), blessed and of its
 *   metal's colour, "Rebuilt ~1_MATTYPE~ Automaton Head" (1157022): used by a
 *   grandmaster tinker, it becomes a Kotl automaton;
 * - the broken automaton head of a fallen automaton, blessed, "~1_NAME~'s
 *   Broken ~2_TYPE~ Automaton Head" (1157046), mended with a tinker's tools.
 */

const automatons = (thing: Thing): KotlAutomatons | undefined =>
  thing.engine.service<KotlAutomatons>('kotl-automatons');
const HEADS = [0x9db1, 0x9db2] as const;

export default [
  item('inoperative automaton head', {
    graphic: HEADS[0],
    alsoGraphics: [HEADS[1]],
    since: 'tol',
    onCreate: (head) => head.set('cliloc', 1157002),
    onLook: () => ({ cliloc: 1157002 }), // Inoperative Automaton Head
  }),
  item('kotl automaton head', {
    graphic: HEADS[0],
    alsoGraphics: [HEADS[1]],
    since: 'tol',
    onCreate: (head) => head.set('blessed', true),
    onLook: (head) => automatons(head)?.nameOf(head),
    onUse: (head, by) => automatons(head)?.activate(head, by),
  }),
  item('broken automaton head', {
    graphic: HEADS[0],
    alsoGraphics: [HEADS[1]],
    since: 'tol',
    onCreate(head) {
      head.set('blessed', true);
      head.set('weight', 1);
    },
    onLook: (head) => automatons(head)?.nameOf(head),
  }),
];
