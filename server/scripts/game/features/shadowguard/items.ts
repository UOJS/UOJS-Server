import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { CANALS, DRY_HUE, FLOWS } from './_data.ts';

/**
 * Shadowguard's things, from Time of Legends (game/features/shadowguard/index.ts
 * does what they do):
 *
 * - The lobby's enchanting crystal ball (1156235), where an encounter is
 *   chosen.
 * - The Bar's bottles of liquor (a minute each), thrown at its pirates.
 * - The Orchard's cypresses and their foliage, whose enchanted apples ("An
 *   Enchanted Apple of ~1_TYPE~", half a minute) are thrown at the tree of
 *   the opposite virtue; the withered bones of an adventurer (1156214), and
 *   his tattered book (1156215).
 * - The Armory's cursed suits of armour (1156218), its purifying flames
 *   (1156217), and the phylacteries its ensorcelled armour leaves, corrupt
 *   (1156220) or purified (1156221), a minute each.
 * - The Fountain's spigots (1156275), drains (1156272) and pieces of canal
 *   (1156228, half an hour), of six shapes.
 * - The Belfry's feeding bells (1156232), and the magic drake wings
 *   (1156233, ninety seconds) its drakes leave.
 */

interface ShadowguardItems {
  useBall(ball: Thing, by: Being): void;
  useBottle(bottle: Thing, by: Being): void;
  useTree(tree: Thing, by: Being): void;
  useApple(apple: Thing, by: Being): void;
  readBook(by: Being): void;
  usePhylactery(phylactery: Thing, by: Being): void;
  useSpigot(spigot: Thing, by: Being): void;
  ringBell(bell: Thing, by: Being): void;
  useWing(wing: Thing, by: Being): void;
  canalDropped(canal: Thing): void;
  lifespanTooltip(thing: Thing): TooltipLine[];
}
const service = (thing: Thing): ShadowguardItems | undefined =>
  thing.engine.service<ShadowguardItems>('shadowguard');
const lifespan = (thing: Thing): TooltipLine[] => service(thing)?.lifespanTooltip(thing) ?? [];
const named = (cliloc: number) => (thing: Thing) => thing.set('cliloc', cliloc);

export default [
  item('enchanting crystal ball', {
    graphic: 0x468b,
    since: 'tol',
    onCreate: named(1156235), // An Enchanting Crystal Ball
    onUse: (ball, by) => service(ball)?.useBall(ball, by),
  }),
  item('shadowguard bottle of liquor', {
    graphic: 0x99b,
    since: 'tol',
    onCreate: named(1042961), // a bottle of liquor
    onUse: (bottle, by) => service(bottle)?.useBottle(bottle, by),
    tooltip: lifespan,
  }),
  item('shadowguard cypress', {
    graphic: 3329,
    since: 'tol',
    onUse: (tree, by) => service(tree)?.useTree(tree, by),
  }),
  item('shadowguard foliage', {
    graphic: 0xd96,
    since: 'tol',
    onUse: (foliage, by) => service(foliage)?.useTree(foliage, by),
  }),
  item('shadowguard apple', {
    graphic: 0x9d0,
    since: 'tol',
    onLook: (apple) => ({ cliloc: 1156210, args: String(apple.data['virtue'] ?? '') }), // An Enchanted Apple of ~1_TYPE~
    onUse: (apple, by) => service(apple)?.useApple(apple, by),
    tooltip: lifespan,
  }),
  item('withered bones', {
    graphic: 0xecf,
    since: 'tol',
    onCreate: named(1156214), // The Withered Bones of an Adventurer
  }),
  item('tattered book', {
    graphic: 7712,
    since: 'tol',
    onCreate: named(1156215), // a tattered book
    onUse: (book, by) => service(book)?.readBook(by),
  }),
  item('phylactery', {
    graphic: 17076,
    hue: 2075,
    since: 'tol',
    onCreate: named(1156220), // Corrupt Phylactery
    onUse: (phylactery, by) => service(phylactery)?.usePhylactery(phylactery, by),
    tooltip: lifespan,
  }),
  item('cursed suit of armor', {
    graphic: 0x151a,
    since: 'tol',
    onCreate: named(1156218), // Cursed Suit of Armor
  }),
  item('purifying flames', {
    graphic: 0x19ab,
    since: 'tol',
    onCreate: named(1156217), // Purifying Flames
  }),
  item('shadowguard canal', {
    graphic: CANALS.ns.graphic,
    since: 'tol',
    onCreate(canal) {
      canal.set('cliloc', 1156228); // Canal
      canal.engine.setGraphic(
        canal,
        CANALS[FLOWS[Math.floor(Math.random() * FLOWS.length)]!].graphic,
      );
      canal.setHue(DRY_HUE);
    },
    onDrop: (canal) => service(canal)?.canalDropped(canal),
    tooltip: lifespan,
  }),
  item('shadowguard spigot', {
    graphic: 0x9bf2,
    since: 'tol',
    onCreate: named(1156275), // A Spigot
    onUse: (spigot, by) => service(spigot)?.useSpigot(spigot, by),
  }),
  item('shadowguard drain', {
    graphic: 0x9bff,
    hue: DRY_HUE,
    since: 'tol',
    onCreate: named(1156272), // A Drain
  }),
  item('magic drake wing', {
    graphic: 0x1e85,
    since: 'tol',
    onCreate: named(1156233), // Magic Drake Wing
    onUse: (wing, by) => service(wing)?.useWing(wing, by),
    tooltip: lifespan,
  }),
  item('feeding bell', {
    graphic: 19548,
    since: 'tol',
    onCreate: named(1156232), // Feeding Bell
    onUse: (bell, by) => service(bell)?.ringBell(bell, by),
  }),
];
