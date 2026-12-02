/**
 * Windows for scripts: import from here, `'../_ui/index.ts'` from a domain's
 * folder such as `items/`, `'../../_ui/index.ts'` from a feature's.
 *
 * - layout.ts: a window as a tree of boxes, laid out by the server
 *   (`window`, `column`, `row`, `grid`, `text`, `button`, `list`, ...);
 * - theme.ts: how a window looks, by named tokens over the client's art and
 *   colours (`standard`, `parchment`, `stone`, ... and the shard's);
 * - widgets.ts: boxes made of boxes (`menu`, `tabs`, `tree`, `dataTable`);
 * - dialogs.ts: windows that ask one thing and wait (`notice`, `error`,
 *   `ask`, `pickFrom`, `pickHue`, `pickSkill`, `pickPicture`, `pickFacing`,
 *   a themed confirmation and number picker);
 * - components.ts: the windows that recur in their classic looks (a
 *   confirmation, Set Access, a number picker, tabs, a table, pages of a
 *   list), laid out on it;
 * - classic.ts: more of the game's own windows, placed part for part as it
 *   sends them (`stoneConfirm`, `reader`, `itemLore`, `selectionGrid`,
 *   `selectList`, `rewardsList`, `facingSheet`, ...);
 * - quest-windows.ts: the quest windows, placed as the game sends them
 *   (`questOffer`, `questConversation`, `conversationOffer`, `questLog`,
 *   `questLogUpdated`, `questItemInfo`, `mlQuestSheet`, ...);
 * - circuit.ts: the circuit puzzle's rules, board and buttons;
 * - previews.ts: windows drawn from sample state, for the panel and the
 *   tests (`previews`, `sample`);
 * - checker.ts: the layout checker, what the client would draw wrongly in a
 *   window (`checkWindow`, `checkPreview`, `checkAll`, `checkTheme`);
 * - live.ts: a window drawn again from its state as it is answered (`live`),
 *   or for many players at once (`liveGroup`);
 * - kinds.ts: the kinds of window scripts claim, and their clashes;
 * - slots.ts: places in one script's window that others fill;
 * - sheet.ts: the parts placed by hand, which every window comes to.
 */
export * from './circuit.ts';
export * from './classic.ts';
export * from './components.ts';
export * from './dialogs.ts';
export * from './layout.ts';
export * from './kinds.ts';
export * from './live.ts';
export * from './previews.ts';
export * from './quest-windows.ts';
export * from './sheet.ts';
export * from './slots.ts';
export * from './theme.ts';
export * from './widgets.ts';
export * from './checker.ts';
export { themeSample } from './component-previews.ts';
