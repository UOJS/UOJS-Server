import {
  button,
  column,
  confirmSheet,
  item,
  list,
  previews,
  progress,
  row,
  text,
  window,
  windowKind,
  type ConfirmOptions,
  type Laid,
  type ThemeRef,
} from '../_ui/index.ts';
import type { WareStanding } from './_api.ts';

/** A ware as its row shows it: as it stands, without what it was bought for, with its price as it is read. */
export type ShownWare = Omit<WareStanding, 'count' | 'spent'> & { price: string };

/**
 * The window of a shop (`declareShop`), drawn from a plain view so that the
 * panel's Windows page can draw it from samples: what they have of the
 * shop's currency across the top, a tab for each group of its wares, and
 * each ware with its picture, its name and a line about it, what it costs
 * (in the bad tone where they have too little) and its button: Buy, or
 * Owned, the highest rank had, or Locked with why.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

const OWNER = import.meta.url;
export const KIND_SHOP = windowKind(0x7cc0, OWNER, 'Shops: a shop');
export const KIND_SHOP_CONFIRM = windowKind(0x7cc1, OWNER, 'Shops: a purchase asked about');

/** Everything a shop's window shows. */
export interface ShopView {
  title: string;
  /** What the currency is called, and its picture. */
  currency: string;
  graphic: number;
  hue?: number;
  /** What they have, as it is to be read. */
  balance: string;
  /** The groups of wares, and which is open. */
  groups: readonly string[];
  group: number;
  page: number;
  /** The wares of the group open. */
  wares: readonly ShownWare[];
}

/** What a shop's buttons stand for: a group's tab, a ware to buy, or a page. */
export type ShopPress = { tab: number } | { buy: string } | { page: number };

/** The scroll a ware with no picture of its own is shown as. */
export const SCROLL = 0x0ef3;

/** A shop's window, at a group and a page. */
export function shopSheet(view: ShopView, theme?: ThemeRef): Laid<ShopPress> {
  return window<ShopPress>(
    {
      title: view.title,
      width: 540,
      height: 520,
      gap: 'm',
      kind: KIND_SHOP,
      name: 'shop',
      ...(theme !== undefined ? { theme } : {}),
    },
    row(
      { gap: 'm', align: 'center', width: 'grow', pad: 's', surface: 'header', name: 'balance' },
      item(view.graphic, { box: [40, 40], ...(view.hue !== undefined ? { hue: view.hue } : {}) }),
      column(
        { gap: 'xs', grow: 1 },
        text(`Your ${view.currency}`, { size: 'small', tone: 'muted' }),
        text(view.balance, { tone: 'gold' }),
      ),
    ),
    view.groups.length > 1 &&
      row(
        { gap: 'm', name: 'groups' },
        view.groups.map((group, i) =>
          button<ShopPress>(
            { tab: i },
            {
              look: i === view.group ? 'lit' : 'pick',
              label: group,
              labelTone: i === view.group ? 'lit' : 'label',
            },
          ),
        ),
      ),
    list<ShownWare, ShopPress>({
      items: view.wares,
      page: view.page,
      rowHeight: 52,
      height: 'grow',
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (ware) => [
        item(ware.graphic, {
          box: [44, 44],
          ...(ware.hue !== undefined ? { hue: ware.hue } : {}),
        }),
        column(
          { gap: 'xs', grow: 1 },
          row(
            { gap: 's', align: 'center', width: 'grow' },
            text(ware.name, { tone: 'heading', crop: true, grow: 1 }),
            ware.rank &&
              progress(ware.rank[0], ware.rank[1], { width: 64, fill: 'fill', label: 'count' }),
          ),
          text(ware.state === 'locked' ? (ware.reason ?? 'Locked.') : (ware.describe ?? ''), {
            tone: ware.state === 'locked' ? 'bad' : 'muted',
            crop: true,
            width: 'grow',
          }),
        ),
        ware.state === 'owned'
          ? text('Owned', { tone: 'good', width: 90, name: 'state' })
          : ware.state === 'most'
            ? text('Highest', { tone: 'good', width: 90, name: 'state' })
            : ware.state === 'locked'
              ? text('Locked', { tone: 'bad', width: 90, name: 'state' })
              : button<ShopPress>(
                  { buy: ware.key },
                  {
                    label: ware.price,
                    labelTone: ware.state === 'short' ? 'bad' : 'gold',
                    width: 90,
                  },
                ),
      ],
      empty: text('Nothing is for sale here.', { tone: 'muted' }),
    }),
  );
}

/** The question before a ware is bought. */
export const buyQuestion = (
  ware: { name: string; graphic: number; hue?: number },
  cost: string,
  theme?: ThemeRef,
): ConfirmOptions => ({
  title: 'Buy this?',
  text: `${ware.name}, for ${cost}.`,
  kind: KIND_SHOP_CONFIRM,
  item: { graphic: ware.graphic, ...(ware.hue !== undefined ? { hue: ware.hue } : {}) },
  ...(theme !== undefined ? { theme } : {}),
});

// ---- previews ---------------------------------------------------------------------------------

const SAMPLE: ShopView = {
  title: 'The Quartermaster',
  currency: 'pit tokens',
  graphic: 0x2ff7,
  hue: 0x0501,
  balance: '340',
  groups: ['Supplies', 'Upgrades', 'Honours'],
  group: 0,
  page: 0,
  wares: [
    {
      key: 'bandages',
      name: 'Twenty bandages',
      group: 'Supplies',
      graphic: 0x0e21,
      describe: 'Into your pack, or your bank box if it is full.',
      cost: 40,
      price: '40',
      state: 'buy',
    },
    {
      key: 'cloak',
      name: 'A cloak of the pit',
      group: 'Supplies',
      graphic: 0x1515,
      hue: 0x0485,
      describe: 'Worn by those who have bled there.',
      cost: 600,
      price: '600',
      state: 'short',
    },
    {
      key: 'purse',
      name: 'A deeper purse',
      group: 'Supplies',
      graphic: 0x0e76,
      describe: 'Two tokens more for every win.',
      cost: 150,
      price: '150',
      state: 'buy',
      rank: [2, 5],
    },
    {
      key: 'gilded',
      name: 'Gilded name',
      group: 'Supplies',
      graphic: SCROLL,
      cost: 200,
      price: '200',
      state: 'owned',
    },
    {
      key: 'banner',
      name: "A champion's banner",
      group: 'Supplies',
      graphic: 0x15ae,
      cost: 900,
      price: '900',
      state: 'locked',
      reason: 'Needs Champion of the Pit.',
    },
  ],
};

previews(
  'shop',
  {
    'some to buy, some not': {
      draw: () => shopSheet(SAMPLE),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'buy' in pressed
          ? 'asked before buying'
          : undefined,
    },
    'one group, nothing for sale': () =>
      shopSheet({ ...SAMPLE, groups: ['Wares'], wares: [], balance: '0' }),
    'many, the last page': () =>
      shopSheet({
        ...SAMPLE,
        page: 9,
        wares: Array.from({ length: 14 }, (_, i) => ({
          ...SAMPLE.wares[i % SAMPLE.wares.length]!,
          key: `w${i}`,
        })),
      }),
    'asked before buying': () => confirmSheet(buyQuestion(SAMPLE.wares[0]!, '40 pit tokens')),
  },
  {
    description:
      "A shop of a game mode's own (currencies/_api.ts, `declareShop`): what one has of its currency, its wares by group, each with its price and Buy, Owned, Highest or Locked.",
    file: import.meta.url,
  },
);
