import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Time of Legends' currency wall safe (Publish 90): a deed tinkers make
 * (twenty iron ingots, in Miscellaneous), hung on a wall of one's own house,
 * holding up to 100,000,000 gold for those of the house it lets in (co-owners
 * at first), for "offline transactions between players with security
 * access". Gold goes in and out only through the secure account.
 * game/economy/account-gold.ts has its rules.
 */
type Safes = {
  placeSafe(deed: Thing, by: Being): void;
  useSafe(safe: Thing, by: Being): void;
};
const safes = (by: Being): Safes | undefined => by.engine.service<Safes>('account-gold');

export default [
  item('wall safe deed', {
    graphic: 0x14f0,
    since: 'tol',
    onCreate: (deed) => deed.set('cliloc', 1155857), // Currency Wall Safe
    onUse: (deed, by) => safes(by)?.placeSafe(deed, by),
  }),
  item('wall safe', {
    graphic: 0x8b8f,
    alsoGraphics: [0x8b90],
    reach: 3,
    since: 'tol',
    onCreate: (safe) => safe.set('cliloc', 1119751), // Wall Safe
    onUse: (safe, by) => safes(by)?.useSafe(safe, by),
    tooltip: (safe) => [
      { cliloc: 1155859, args: Number(safe.data['held'] ?? 0).toLocaleString('en-US') }, // Gold Deposited: ~1_AMOUNT~
    ],
  }),
];
