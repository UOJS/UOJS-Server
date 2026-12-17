import {
  item,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { deedable, fill } from '../../economy/commodity-deed.ts';
import {
  Sheet,
  clientPages,
  confirmSheet,
  confirmThen,
  previews,
  sample,
  windowKind,
  type ConfirmOptions,
} from '../../_ui/index.ts';
import { bankBalance, payFromBank, payIntoAccountOf, payIntoBank } from '../../economy/_bank.ts';
import type { AuctionSafes, PublicSafeOwner } from '../../housing/auction-safe.ts';
import type { NewMagincia } from '../new-magincia/index.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';

/**
 * Endless Journey's account vaults (July 2018, between Publishes 100 and
 * 101; Publish 101 added the receipt and the manager's count).
 *
 * - A vault is storage of 125 items shared by every character of an account
 *   on the shard ("A vault provides shared storage of 125 items across all
 *   characters for a specific account on a shard", uo.com's Vaults page).
 *   It is rented from a Vault Manager in one of nine banks: Britain Commons'
 *   City Vault, the Bank of Delucia, New Haven Bank, the Bank of Minoc, the
 *   Bank of Moonglow, the Trinsic Royal Bank, the Bank of Yew, the Bank of
 *   Wind and the Royal City Bank (1158316), in Trammel and Ter Mur. An
 *   account may rent one vault at each ("Only one vault can be rented at
 *   each vault manager location"; "You may only rent one vault at a time at
 *   this location.", 1158080).
 * - The manager's menu: Open Vault (1157734), which brings its renter to the
 *   vault and opens it with their bank box, the manager saying how many
 *   items and stones it holds (1158644, Publish 101); Rent Vault (1157733);
 *   Claim Vault (1157735), which forfeits the time left and puts what the
 *   vault holds in the renter's backpack, in a chest, if there is room
 *   (1158037, 1158079); Vault Actions (1157978): the account's vault
 *   tokens, the vault rent account, the account's gold and platinum, gold
 *   put into the rent account or taken out of it in thousands (1157979,
 *   1157980, 1158009), and the locations; and Vault Locations (1158143),
 *   how many vaults stand free at each. A criminal may not open a vault
 *   (1158195), nor rent one. A rented vault is "Storage Vault # n"
 *   (1157999); renting gives a receipt of where it is, when it was rented
 *   and when its rent is next due (1158649, 1158647, 1158648; Publish 101),
 *   whose chest takes its renter to it.
 * - For an Endless Journey account (game/social/endless-accounts.ts: "This option is
 *   only available to Endless Journey accounts.", 1158007), whose bank box
 *   holds twenty things and over that is not to be taken from, with the
 *   vault and the bank box open from the manager a click on
 *   something in the bank box moves it to the vault, or to the backpack:
 *   the window beside them says which ("Deposit to Vault", 1158473 and
 *   1158474), and a pile asks how many (uo.com's "Vaults with Endless
 *   Journey & Auctions"). "An item has been placed in your vault." (1158471)
 * - The rent is a month's, thirty days, paid at once for the first and then
 *   from the vault rent account, which holds at most 6,000 gold (1157981),
 *   or from a vault token the account has redeemed (three at most, 1158194).
 *   Unpaid, the vault is past due: its renter is told by mail (1158041) and
 *   has 168 hours to pay or to claim it (uo.com); then its contents are put
 *   up for auction in Britain Commons' auction gazebo (1158097: "auctioned
 *   off to the highest bidder at the newly constructed auction gazebo"), and
 *   the renter told so (1158053). While it waits for a free auction vault
 *   it cannot be claimed (1158146). Each auction lasts eight hours; its
 *   winner has three days to claim the vault's contents, which go to their
 *   backpack, or if they will not fit into storage for three hours, from
 *   which they go into the backpack one by one as room is made; the
 *   commodities in it become commodity deeds (uo.com). What is not bid on,
 *   or not claimed, is lost (1158078).
 *
 * What is ours, or left out:
 *
 * - The live game rented a vault for a vault token bought in the Ultima
 *   Store, which this server does not have. Its client also has a vault
 *   rented for gold: "Do you wish to rent a storage vault for 1,000 gold a
 *   month?" (1158063), a rent account "capped at 6,000 gold" (1157981) in
 *   thousands (1158009), past due "after 24 hours" (1158052). So the rent
 *   here is gold, from the bank, by the shard's settings: 1,000 a month, a
 *   rent account of 6,000, and the token's 168 hours past due. A vault
 *   token is still an item (staff give it: the store's are to be had from
 *   staff), each a month's rent.
 * - Where in each bank the vaults stand, and how many, no source says; the
 *   client's art has a vault 4 high ("Resolved issue where players couldn't
 *   access all parts of a vault that were located at higher vault
 *   positions", Publish 101), so here they stand in stacks of four against
 *   a wall near the manager: three stacks at a bank, six in Britain
 *   Commons' City Vault, by this server's choice of tile. The Royal City
 *   Bank's place is not in this server's data: staff place its manager and
 *   vaults ("[vaults add royal-city", "[vaults manager royal-city"). The
 *   twelve auction vaults of the gazebo stand where they stood (the client's
 *   map has the gazebo; the spots as the forks have them).
 * - Claiming gives back what the rent account held, to the bank; the live
 *   game's word is only that the time left is forfeit.
 * - "Only Endless Journey account players may rent vaults." (1158144) was
 *   the test centre's; the vaults were for every account when they went
 *   live. Left out.
 * - The vault is the shard's own, as account gold is: kept with the world,
 *   never sent to a login service that shares accounts across shards.
 *
 * Offered as "account-vaults"; its events are `account-vaults.rented`,
 * `.charged`, `.deposited`, `.withdrawn`, `.past-due`, `.claimed`,
 * `.auctioned`, `.freed`, `.token`, `.prize` and `.lost`.
 */

const VAULT_SOUTH = 0x9fe7;
const VAULT_EAST = 0x9fe8;
const CHEST = 0x0e42;
const AUCTION_VAULT = 0x9c19;
/** How many vaults stand one on another on a tile, and how high each is (its art's height). */
const STACK = 4;
const STEP = 4;
/** The most a vault holds: the client's 125 items, of any weight. */
const MOST_ITEMS = 125;
const NO_WEIGHT_LIMIT = 1_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MOST_TOKENS = 3;
/** Gold is put in and taken out of the rent account in thousands (1158009). */
const THOUSAND = 1000;
/** How long a winner who could not carry their prize has to make room (uo.com). */
const STORAGE_HOURS = 3;
const MENU_RANGE = 8;
/** How near a vault is opened by double-click: three tiles, as the vault's own reach. */
const REACH = 3;
const KIND = {
  actions: windowKind(0x7a30, import.meta.url, 'Vault Actions'),
  locations: windowKind(0x7a31, import.meta.url, 'Vault Locations'),
  receipt: windowKind(0x7a32, import.meta.url, 'the vault receipt'),
  rent: windowKind(0x7a33, import.meta.url, 'a vault rented'),
  claim: windowKind(0x7a34, import.meta.url, 'a vault claimed'),
  transfer: windowKind(0x7a35, import.meta.url, 'Deposit to Vault'),
  contents: windowKind(0x7a36, import.meta.url, 'Vault Contents'),
} as const;

type Facing = 'south' | 'east';

/** A bank that rents vaults: where its manager stands, and the tiles its vaults stand on. */
export interface VaultLocation {
  key: string;
  name: string;
  /** The client's word for its city, for the windows and the mail. */
  cliloc: number;
  map: number;
  manager?: readonly [number, number, number];
  vaults?: readonly (readonly [number, number, number, Facing])[];
}

/** The nine banks of 1158316, each with this server's places for its manager and vaults (but Royal City's, which staff place). */
export const LOCATIONS: readonly VaultLocation[] = [
  {
    key: 'britain-commons',
    name: 'Britain Commons',
    cliloc: 1011028, // Britain
    map: 1,
    manager: [1452, 1705, 5],
    vaults: [1450, 1451, 1452, 1453, 1454, 1455].map((x) => [x, 1702, 5, 'south'] as const),
  },
  {
    key: 'delucia',
    name: 'Bank of Delucia',
    cliloc: 1011058,
    map: 1,
    manager: [5271, 3974, 37],
    vaults: [3972, 3973, 3974].map((y) => [5269, y, 37, 'east'] as const),
  },
  {
    key: 'new-haven',
    name: 'New Haven Bank',
    cliloc: 1078342,
    map: 1,
    manager: [3490, 2567, 20],
    vaults: [
      [3488, 2566, 20, 'south'],
      [3489, 2565, 20, 'south'],
      [3490, 2565, 20, 'south'],
    ],
  },
  {
    key: 'minoc',
    name: 'Bank of Minoc',
    cliloc: 1011031,
    map: 1,
    manager: [2505, 547, 0],
    vaults: [2504, 2505, 2506].map((x) => [x, 544, 0, 'south'] as const),
  },
  {
    key: 'moonglow',
    name: 'Bank of Moonglow',
    cliloc: 1011344,
    map: 1,
    manager: [4466, 1153, 0],
    vaults: [4463, 4464, 4465].map((x) => [x, 1152, 0, 'south'] as const),
  },
  {
    key: 'trinsic',
    name: 'Trinsic Royal Bank',
    cliloc: 1011029,
    map: 1,
    manager: [1814, 2833, 0],
    vaults: [1810, 1811, 1812].map((x) => [x, 2832, 0, 'south'] as const),
  },
  {
    key: 'yew',
    name: 'Bank of Yew',
    cliloc: 1011032,
    map: 1,
    manager: [651, 812, 0],
    vaults: [
      [650, 810, 0, 'south'],
      [652, 810, 0, 'south'],
      [648, 812, 0, 'east'],
    ],
  },
  {
    key: 'wind',
    name: 'Bank of Wind',
    cliloc: 1078263,
    map: 1,
    manager: [5351, 74, 25],
    vaults: [5348, 5349, 5350].map((x) => [x, 72, 25, 'south'] as const),
  },
  { key: 'royal-city', name: 'Royal City Bank', cliloc: 1112571, map: 5 },
];

/** The auction gazebo's twelve auction vaults, in Britain Commons (Trammel), numbered as they stand. */
const AUCTION_SPOTS: readonly (readonly [number, number, number])[] = [1465, 1467, 1469].flatMap(
  (x) => [1720, 1722, 1724, 1726].map((y) => [x, y, 0] as const),
);

/** What a vault knows of itself, in its data. Times in milliseconds since 1970. */
interface VaultData {
  location: string;
  index: number;
  account?: string;
  rentedAt?: number;
  rentDue?: number;
  /** The vault rent account, in gold. */
  balance?: number;
  /** Past due: when its contents go to auction. */
  pastDue?: number;
  /** Past its time, waiting for an auction vault to be free. */
  awaiting?: boolean;
}

interface Storage {
  chest: number;
  winner: number;
  until: number;
}

/** What the system offers. */
export interface AccountVaults {
  /** Whether vaults are rented: Endless Journey on, by the setting. */
  on(): boolean;
  /** The vaults an account rents on this shard. */
  vaultsOf(account: string): Thing[];
  /** Rents a vault to someone at a location, as Rent Vault does once agreed: paid, unless `free`. Why not, by the client's words, or nothing. */
  rent(
    by: Being,
    location: string,
    options?: { free?: boolean; vault?: Thing },
  ): number | undefined;
  /** Puts gold from the bank into a vault's rent account: why not, or nothing. */
  deposit(by: Being, vault: Thing, amount: number): number | undefined;
  /** Takes gold out of a vault's rent account into the bank: why not, or nothing. */
  withdraw(by: Being, vault: Thing, amount: number): number | undefined;
  /** Claims the vault: its contents into the pack, in a chest. Why not, or nothing. */
  claim(by: Being, vault: Thing): number | undefined;
  /** Opens a vault to its renter as Open Vault does (beside it, with the bank box). Why not, or nothing. */
  open(by: Being, vault: Thing, manager?: Being): number | undefined;
  /** Runs the rent: charges what is due, makes past due what is not paid, auctions what is past its time. */
  tick(): void;
  /** Lays out the managers, vaults and auction vaults not yet placed: how many things. */
  place(): number;
  /** Takes away the managers and the vaults nobody rents: how many things. Rented vaults stay. */
  unplace(): number;
  status(): unknown;
  staff(action: string, body: Record<string, unknown>): string | { error: string; code?: number };
}

const counted = (n: number): string => n.toLocaleString('en-US');
const dateOf = (ms: number | undefined): string => {
  if (ms === undefined) return '';
  const d = new Date(ms);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
};
const locationOfKey = (key: unknown): VaultLocation | undefined =>
  LOCATIONS.find((one) => one.key === key);

// ---- the windows, drawn from plain values -------------------------------------------------

/**
 * Rent Vault, asked: for one vault token, for 1,000 gold a month (the
 * client's words), or for the shard's own rent in the script's.
 */
function rentConfirm(rent: number | 'token'): ConfirmOptions {
  return {
    look: 'reward',
    kind: KIND.rent,
    // Do you wish to rent a storage vault for one vault token / 1,000 gold a month? ...
    text:
      rent === 'token'
        ? { cliloc: 1158064 }
        : rent === 1000
          ? { cliloc: 1158063 }
          : `Do you wish to rent a storage vault for ${counted(rent)} gold a month? You will need to keep your vault account balance up to date or risk losing your vault contents.`,
  };
}

/** Claim Vault, asked. */
const CLAIM_CONFIRM: ConfirmOptions = {
  look: 'reward',
  kind: KIND.claim,
  // Are you sure you want to claim this vault? Doing so will forfeit any rental time remaining and place your vault contents in your backpack.
  text: { cliloc: 1158037 },
};

/** The window beside the open vault and bank box: whether a click moves into the vault (lit) or the pack. */
function transferSheet(toVault: boolean): Sheet<'toggle'> {
  return new Sheet<'toggle'>({
    width: 230,
    height: 50,
    frame: 0,
    kind: KIND.transfer,
    at: [400, 420],
  })
    .panel(0, 0, 230, 50, 9270)
    .button(15, 15, 'toggle', toVault ? [4006, 4005] : [4005, 4006], {
      tooltip: 1158474, // Items removed from your bank box will been placed in your available vault space.
    })
    .cliloc(55, 17, 160, 20, 1158473, toVault ? 0x7fff : 0x4e73); // Deposit to Vault
}

/** What Vault Actions shows, as plain values. */
export interface ActionsView {
  tokens: number;
  /** The rent account's gold, or past due. */
  balance: number | 'past due';
  /** The account's gold, platinum and all, in gold. */
  gold: number;
  /** When the rent is due, as the client is told a date. */
  due: string;
}

/** Vault Actions (1157978): the tokens, the rent account, the account's gold, and what may be done. */
function actionsSheet(view: ActionsView): Sheet<'deposit' | 'withdraw' | 'locations'> {
  const label = 0x90d;
  const sheet = new Sheet<'deposit' | 'withdraw' | 'locations'>({
    width: 440,
    height: 270,
    frame: 0,
    kind: KIND.actions,
    at: [500, 100],
  });
  sheet
    .panel(0, 0, 440, 270, 0x2454)
    .cliloc(10, 10, 420, 18, 1114513, { args: '#1157978' }) // Vault Actions
    .cliloc(10, 33, 165, 18, 1157990, label) // Vault Tokens:
    .text(185, 33, String(view.tokens), 0)
    .cliloc(10, 51, 165, 18, 1157985, label); // Vault Rent Account:
  if (view.balance === 'past due')
    sheet.cliloc(185, 51, 165, 18, 1158081); // Past Due
  else sheet.text(185, 51, counted(view.balance), 0);
  return (
    sheet
      .cliloc(10, 69, 165, 18, 1156044, label) // Total Gold:
      .text(185, 69, counted(view.gold % 1_000_000_000), 0)
      .cliloc(10, 87, 165, 18, 1156045, label) // Total Platinum:
      .text(185, 87, counted(Math.floor(view.gold / 1_000_000_000)), 0)
      .cliloc(10, 105, 420, 18, 1158648, { args: view.due, color: label }) // Vault Rent Due Date: ~1_DATE~
      // Transfers gold from the player's bank to the vault rent account; capped at 6,000 gold. ...
      .button(15, 141, 'deposit', [0xfa5, 0xfa6], { tooltip: 1157981 })
      .cliloc(55, 141, 360, 22, 1157979, label) // Deposit Gold into Vault Rent Account
      // Transfers gold from the vault rent account to the bank; capped at 6,000 gold.
      .button(15, 174, 'withdraw', [0xfa5, 0xfa6], { tooltip: 1157982 })
      .cliloc(55, 174, 360, 22, 1157980, label) // Withdraw Gold from Vault Rent Account
      .button(15, 207, 'locations', [0xfa5, 0xfa6])
      .cliloc(55, 207, 360, 22, 1158143, label) // Vault Locations
  );
}

/** Vault Locations (1158143): each bank's city (the client's words), and how many vaults stand free there. */
function locationsSheet(places: readonly { cliloc: number; free: number }[]): Sheet<never> {
  const height = 106 + places.length * 20;
  const sheet = new Sheet<never>({
    width: 304,
    height,
    frame: 0,
    kind: KIND.locations,
    at: [150, 200],
  });
  sheet.panel(0, 0, 304, height, 0x24a4).cliloc(35, 10, 250, 20, 1114513, { args: '#1158143' }); // Vault Locations
  places.forEach((one, i) => {
    const y = 50 + i * 20;
    sheet
      .cliloc(55, y, 100, 18, 1114514, { args: `#${one.cliloc}` })
      .text(159, y, counted(one.free), 0);
  });
  return sheet;
}

/** What the receipt shows, as plain values. */
export interface ReceiptView {
  /** The vault, whose tooltip its chest shows. */
  vault: number;
  index: number;
  /** The client's word for its city. */
  city: number;
  rented: string;
  due: string;
}

/** The receipt (Publish 101): where the vault is, when it was rented and when its rent is due; its chest takes its renter there. */
function receiptSheet(view: ReceiptView): Sheet<'go'> {
  return new Sheet<'go'>({ width: 300, height: 130, frame: 0, kind: KIND.receipt, at: [50, 100] })
    .picture(0, 0, 0x9bf2)
    .button(12, 15, 'go', [0x930, 0x930])
    .item(12, 15, CHEST, { properties: view.vault })
    .cliloc(70, 15, 200, 18, 1158649) // Vault Receipt
    .cliloc(70, 35, 200, 18, 1157999, { args: String(view.index) }) // Storage Vault # ~1_token~
    .cliloc(70, 55, 200, 18, 1114514, { args: `#${view.city}` })
    .cliloc(70, 75, 200, 18, 1158647, { args: view.rented }) // Last Vault Purchase: ~1_DATE~
    .cliloc(70, 95, 200, 18, 1158648, { args: view.due }); // Vault Rent Due Date: ~1_DATE~
}

/** One thing in a vault on show: its picture, and the thing whose tooltip it shows. */
export interface ShownThing {
  graphic: number;
  hue: number;
  serial: number;
}

/** Vault Contents (1158005), on the chest on show at an auction vault: what it holds, 30 to a page the client turns. */
function contentsSheet(things: readonly ShownThing[]): Sheet<never> {
  const sheet = new Sheet<never>({
    width: 420,
    height: 360,
    frame: 0,
    kind: KIND.contents,
    at: [100, 100],
  });
  sheet
    .panel(0, 0, 420, 360, 9270)
    .cliloc(10, 10, 400, 18, 1114513, { args: '#1158005', color: 0x7fff }); // Vault Contents
  return clientPages(
    sheet,
    things,
    30,
    (on, page) =>
      page.rows.forEach(({ item: one, slot }) =>
        on.item(20 + (slot % 6) * 65, 40 + Math.floor(slot / 6) * 55, one.graphic, {
          hue: one.hue,
          properties: one.serial,
        }),
      ),
    {
      previous: { x: 20, y: 320, art: [0xfae, 0xfaf] },
      next: { x: 380, y: 320, art: [0xfa5, 0xfa6] },
    },
  );
}

const SAMPLE_DUE = '2/14/2026';
const sampleThings = (count: number): ShownThing[] =>
  sample
    .goods(count)
    .map((good, i) => ({ graphic: good.graphic, hue: good.hue, serial: 0x40001000 + i }));
previews(
  'vault rented',
  {
    'for gold': () => confirmSheet(rentConfirm(1000)),
    'for a token': () => confirmSheet(rentConfirm('token')),
    "for the shard's rent": () => confirmSheet(rentConfirm(2500)),
  },
  {
    description: "A vault manager's Rent Vault: a month's rent, or a vault token.",
    file: import.meta.url,
  },
);
previews(
  'vault claimed',
  { asked: () => confirmSheet(CLAIM_CONFIRM) },
  {
    description:
      "A vault manager's Claim Vault: the time left is given up, and what the vault holds goes into the pack in a chest.",
    file: import.meta.url,
  },
);
previews(
  'vault transfer',
  { 'into the vault': () => transferSheet(true), 'into the pack': () => transferSheet(false) },
  {
    description:
      "Beside an Endless Journey account's open vault and bank box: whether a click on something in the bank moves it into the vault or the pack.",
    file: import.meta.url,
  },
);
previews(
  'vault actions',
  {
    'paid up': {
      draw: () => actionsSheet({ tokens: 2, balance: 6000, gold: 1_250_000_000, due: SAMPLE_DUE }),
      leads: { locations: { window: 'vault locations', preview: 'every bank' } },
    },
    'past due': () => actionsSheet({ tokens: 0, balance: 'past due', gold: 400, due: SAMPLE_DUE }),
  },
  {
    description:
      "Vault Actions: an account's vault tokens, its vault's rent account and when the rent is due, the account's gold, and the rent account's gold put in and taken out.",
    file: import.meta.url,
  },
);
previews(
  'vault locations',
  {
    'every bank': () =>
      locationsSheet(LOCATIONS.map((one, i) => ({ cliloc: one.cliloc, free: (i * 5) % 13 }))),
  },
  {
    description: 'Vault Locations: how many vaults stand free at each bank.',
    file: import.meta.url,
  },
);
previews(
  'vault receipt',
  {
    rented: () =>
      receiptSheet({
        vault: 0x40001234,
        index: 7,
        city: 1011028,
        rented: '1/15/2026',
        due: SAMPLE_DUE,
      }),
  },
  {
    description:
      "A vault's receipt: where it is, when it was rented and when its rent is due; its chest takes its renter there.",
    file: import.meta.url,
  },
);
previews(
  'vault contents',
  {
    'a few things': () => contentsSheet(sampleThings(8)),
    'over two pages': () => contentsSheet(sampleThings(40)),
    empty: () => contentsSheet([]),
  },
  {
    description:
      'Vault Contents, on the chest on show at an auction vault: what it holds, to look at.',
    file: import.meta.url,
  },
);

/** How many things a container holds, however deep. */
function itemsIn(thing: Thing): number {
  let n = 0;
  for (const one of thing.contents()) n += 1 + (one.isContainer ? itemsIn(one) : 0);
  return n;
}
/** What a container's contents weigh, not itself. */
const stonesIn = (thing: Thing): number =>
  thing.contents().reduce((sum, one) => sum + one.weight, 0);

const accountVaults = system(
  'account-vaults',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    every,
    after,
    command,
    forbid,
    onArrive,
    onLogout,
    onPacket,
  }) => {
    const mine = settings({
      on: {
        label: 'Account vaults',
        help: "Endless Journey's vaults (2018): storage of 125 items for every character of an account on the shard, rented from a Vault Manager at nine banks.",
        type: 'boolean',
        default: true,
      },
      rent: {
        label: "A month's rent of a vault",
        help: "The live game's was a vault token from the Ultima Store, which this server does not have; its client's own words for a vault rented for gold say 1,000 gold a month (1158063).",
        type: 'number',
        default: 1000,
        min: 1,
        max: 100_000_000,
        unit: 'gold',
      },
      days: {
        label: 'Days a month of rent lasts',
        help: 'Thirty, as the vault token says.',
        type: 'number',
        default: 30,
        min: 1,
        max: 365,
        unit: 'days',
      },
      most: {
        label: 'The most a vault rent account holds',
        help: "6,000 gold, the client's own words say (1157981): six months at 1,000.",
        type: 'number',
        default: 6000,
        min: 1000,
        max: 1_000_000_000,
        step: 1000,
        unit: 'gold',
      },
      graceHours: {
        label: 'Hours a vault is past due before its contents are auctioned',
        help: "168, as the live game's were (uo.com); the client's words for a vault rented for gold say 24 (1158052).",
        type: 'number',
        default: 168,
        min: 1,
        max: 2160,
        unit: 'hours',
      },
      auctionHours: {
        label: "Hours an unpaid vault's auction lasts",
        help: 'Eight, as uo.com says.',
        type: 'number',
        default: 8,
        min: 1,
        max: 168,
        unit: 'hours',
      },
      auctionStart: {
        label: "An unpaid vault's starting bid",
        type: 'number',
        default: 1000,
        min: 0,
        max: 1_000_000_000,
        unit: 'gold',
      },
    });
    const on = (): boolean => mine.on && engine.era.atLeast('ej');
    const safes = () => use<AuctionSafes>('auction-safe');
    const mail = () => use<NewMagincia>('new-magincia');

    // ---- the vaults and their records ------------------------------------------------

    const serials = (): number[] => store.get<number[]>('vaults') ?? [];
    const allVaults = (): Thing[] =>
      serials().flatMap((serial) => {
        const thing = shard.thing(serial);
        return thing?.exists && thing.kind === 'account vault' ? [thing] : [];
      });
    const dataOf = (vault: Thing): VaultData => ({
      location: String(vault.data['location'] ?? ''),
      index: Number(vault.data['index'] ?? 0),
      ...(typeof vault.data['account'] === 'string' ? { account: vault.data['account'] } : {}),
      ...(typeof vault.data['rentedAt'] === 'number' ? { rentedAt: vault.data['rentedAt'] } : {}),
      ...(typeof vault.data['rentDue'] === 'number' ? { rentDue: vault.data['rentDue'] } : {}),
      ...(typeof vault.data['balance'] === 'number' ? { balance: vault.data['balance'] } : {}),
      ...(typeof vault.data['pastDue'] === 'number' ? { pastDue: vault.data['pastDue'] } : {}),
      ...(vault.data['awaiting'] === true ? { awaiting: true } : {}),
    });
    const accountOfVault = (vault: Thing): string | undefined =>
      typeof vault.data['account'] === 'string' ? vault.data['account'] : undefined;
    const balanceOf = (vault: Thing): number => Number(vault.data['balance'] ?? 0);
    const vaultsOf = (account: string): Thing[] =>
      allVaults().filter((vault) => accountOfVault(vault) === account);
    const vaultAt = (account: string, location: string): Thing | undefined =>
      allVaults().find(
        (vault) => accountOfVault(vault) === account && vault.data['location'] === location,
      );
    const freeAt = (location: string): Thing[] =>
      allVaults()
        .filter((vault) => vault.data['location'] === location && !accountOfVault(vault))
        .sort((a, b) => Number(a.data['index']) - Number(b.data['index']));
    /** The vault a thing is in, however deep. */
    const vaultAround = (thing: Thing): Thing | undefined => {
      for (let at: Thing | undefined = thing; at; at = at.container)
        if (at.kind === 'account vault') return at;
      return undefined;
    };
    const mayAccess = (by: Being, vault: Thing): boolean =>
      by.isStaff || (by.account !== undefined && accountOfVault(vault) === by.account);

    /** Shows a rented vault's name, "Storage Vault # n" (1157999), or its art's when free. */
    function nameVault(vault: Thing): void {
      vault.set(
        'nameLine',
        accountOfVault(vault) ? { cliloc: 1157999, args: String(vault.data['index']) } : undefined,
      );
    }

    /** A vault made free: its renter's records gone. */
    function free(vault: Thing): void {
      for (const key of ['account', 'rentedAt', 'rentDue', 'balance', 'pastDue', 'awaiting'])
        vault.set(key, undefined);
      nameVault(vault);
    }

    // ---- who is told ----------------------------------------------------------------

    /** Mail to every character of an account on the shard, in the game or as they come in. */
    function tellAccount(
      account: string,
      body: number | string,
      args?: string,
      expires?: number,
    ): void {
      for (const serial of engine.charactersOf(account))
        mail()?.message(serial, {
          title: 1158081, // Rent Past Due
          body,
          ...(args !== undefined ? { args } : {}),
          expires: expires ?? Date.now() + 7 * DAY,
        });
    }
    const cityOf = (vault: Thing): string =>
      `#${locationOfKey(vault.data['location'])?.cliloc ?? 1011028}`;

    // ---- where a manager is ------------------------------------------------------------

    /** The location a manager keeps: the one whose manager's place he stands by, else the nearest vault's. */
    function locationOfManager(manager: Being): VaultLocation | undefined {
      const placed = LOCATIONS.find(
        (one) =>
          one.manager &&
          one.map === manager.map &&
          Math.max(Math.abs(one.manager[0] - manager.x), Math.abs(one.manager[1] - manager.y)) <= 3,
      );
      if (placed) return placed;
      const near = allVaults()
        .filter((vault) => vault.map === manager.map && vault.spot)
        .map((vault) => ({ vault, d: manager.distanceTo({ map: vault.map!, ...vault.spot! }) }))
        .filter(({ d }) => d <= 20)
        .sort((a, b) => a.d - b.d)[0];
      return near ? locationOfKey(near.vault.data['location']) : undefined;
    }
    const isManager = (who: Being): boolean => !who.isPlayer && who.kind === 'vaultmanager';
    /** Every vault manager in the world: only vault managers are looked at, not every creature. */
    const allManagers = (): Creature[] =>
      engine.creaturesOfKind((kind) => kind === 'vaultmanager').filter(isManager);

    // ---- renting -------------------------------------------------------------------------

    const tokensOf = (account: string): number =>
      Math.max(0, Math.min(MOST_TOKENS, Number(store.get<number>(`tokens:${account}`) ?? 0)));
    const setTokens = (account: string, n: number): void =>
      n > 0
        ? store.set(`tokens:${account}`, Math.min(MOST_TOKENS, n))
        : store.delete(`tokens:${account}`);
    const period = (): number => mine.days * DAY;

    function rent(
      by: Being,
      location: string,
      options: { free?: boolean; vault?: Thing } = {},
    ): number | undefined {
      const account = by.account;
      if (!on() || !account) return 1061637; // You are not allowed to access this.
      if (by.criminal) return 1158195; // Thou art a criminal and cannot access thy vault.
      if (vaultAt(account, location)) return 1158080; // You may only rent one vault at a time at this location.
      const chosen = options.vault;
      const vault =
        chosen?.exists && !accountOfVault(chosen) && chosen.data['location'] === location
          ? chosen
          : freeAt(location)[0];
      if (!vault) return 1158145; // There are no available vault locations at this time. Please try again later.
      const token = !options.free && tokensOf(account) > 0;
      if (!options.free && !token && !payFromBank(by, mine.rent)) return 1019022; // You do not have enough gold.
      if (token) setTokens(account, tokensOf(account) - 1);
      const now = Date.now();
      vault.set('account', account);
      vault.set('rentedAt', now);
      vault.set('rentDue', now + period());
      vault.set('balance', undefined);
      vault.set('pastDue', undefined);
      vault.set('awaiting', undefined);
      nameVault(vault);
      engine.announce('account-vaults.rented', {
        ...engine.describe(by),
        account,
        vault: vault.serial,
        location,
        index: dataOf(vault).index,
        paid: options.free ? 0 : token ? 'token' : mine.rent,
        rentDue: now + period(),
      });
      return undefined;
    }

    /** Rent Vault, from a manager or a free vault: asked, and agreed to. */
    function offerRent(
      by: Being,
      location: VaultLocation | undefined,
      manager?: Being,
      chosen?: Thing,
    ): void {
      const account = by.account;
      if (!location || !account) return;
      if (vaultAt(account, location.key)) return by.tellCliloc(1158080, manager); // You may only rent one vault at a time at this location.
      if (by.criminal) return by.tellCliloc(1158195, manager);
      if (freeAt(location.key).length === 0) return by.tellCliloc(1158145, manager); // There are no available vault locations at this time.
      const token = tokensOf(account) > 0;
      if (!token && bankBalance(by) < mine.rent) return by.tellCliloc(1019022, manager); // You do not have enough gold.
      confirmThen(by, rentConfirm(token ? 'token' : mine.rent), (yes) => {
        if (!yes) return;
        const why = rent(by, location.key, chosen ? { vault: chosen } : {});
        if (why !== undefined) return by.tellCliloc(why, manager);
        const vault = vaultAt(account, location.key);
        if (!vault) return;
        by.tellCliloc(1158065); // You may add additional funds to you vault account by using the Vault Actions menu.
        showActions(by, vault);
        showReceipt(by, vault);
      });
    }

    // ---- opening ---------------------------------------------------------------------------

    /** Where one stands to use a vault: before it, else beside it. */
    function standBy(vault: Thing): Required<Spot> | undefined {
      const at = vault.spot;
      const map = vault.map;
      if (!at || map === undefined) return undefined;
      const facing: Facing = vault.graphic === VAULT_EAST ? 'east' : 'south';
      const floor = Number(vault.data['floor'] ?? at.z ?? 0);
      const tries: [number, number][] = [
        facing === 'east' ? [1, 0] : [0, 1],
        [1, 1],
        [-1, 1],
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ];
      for (const [dx, dy] of tries) {
        const spot = { map, x: at.x + dx, y: at.y + dy };
        // The floor's own height where one fits on it: the lowest place to stand may be the ground beneath.
        const z = engine.canFit({ ...spot, z: floor }) ? floor : engine.standableZ(spot);
        if (z !== undefined && Math.abs(z - floor) <= 4 && !vaultStanding(map, spot.x, spot.y))
          return { ...spot, z };
      }
      return undefined;
    }
    const vaultStanding = (map: number, x: number, y: number): boolean =>
      shard
        .thingsAt({ map, x, y })
        .some((thing) => thing.kind === 'account vault' || thing.kind === 'auction safe');

    /** The bank box's click to move: whose, to which vault, and whether into it or the pack. */
    const transfers = new Map<number, { vault: number; toVault: boolean; x: number; y: number }>();

    function open(by: Being, vault: Thing, manager?: Being): number | undefined {
      if (!on()) return undefined;
      if (!by.isStaff && !mayAccess(by, vault)) return 1061637; // You are not allowed to access this.
      if (by.criminal && !by.isStaff) return 1158195; // Thou art a criminal and cannot access thy vault.
      const at = vault.spot;
      if (!at || vault.map === undefined) return undefined;
      // A double-click reaches three tiles; Open Vault at the manager brings anyone more than two away.
      if (
        by.map !== vault.map ||
        by.distanceTo({ map: vault.map, ...at }) > (manager ? 2 : REACH)
      ) {
        // Open Vault brings its renter to the vault.
        const to = manager ? standBy(vault) : undefined;
        if (!to) return 1158510; // You are too far away to open your vault.
        engine.teleport(by, to);
      }
      by.lookIn(vault);
      engine.openBank(by);
      const barker =
        manager ??
        by
          .nearby(MENU_RANGE)
          .find((one) => isManager(one) && locationOfManager(one)?.key === vault.data['location']);
      // Vault container has ~1_VAL~ items, ~2_VAL~ stones (Publish 101).
      if (barker)
        by.tellCliloc(1158644, barker, {
          args: `${itemsIn(vault)}\t${stonesIn(vault)}`,
          hue: 0x3b2,
        });
      // The bank box's click to move is an Endless Journey account's (1158007).
      if (use<EndlessAccounts>('endless-accounts')?.isEndless(by) === true) {
        transfers.set(by.serial, { vault: vault.serial, toVault: true, x: by.x, y: by.y });
        showTransfer(by);
      }
      return undefined;
    }

    /** The window beside the open vault and bank box: whether a click moves to the vault or the pack. */
    function showTransfer(by: Being): void {
      const state = transfers.get(by.serial);
      if (!state) return;
      transferSheet(state.toVault).showThen(by, (answer) => {
        // A window of an earlier opening, put away by a later one, ends nothing.
        const now = transfers.get(by.serial);
        if (!now || now !== state) return;
        if (answer?.pressed !== 'toggle') {
          transfers.delete(by.serial);
          return;
        }
        now.toVault = !now.toVault;
        showTransfer(by);
      });
    }

    /** A click on something in the bank box, with the vault open from the manager: it is moved. True if it was. */
    function clicked(by: Being, serial: number): boolean {
      const state = transfers.get(by.serial);
      if (!state) return false;
      const bank = by.bankIfAny;
      const thing = shard.thing(serial);
      const vault = shard.thing(state.vault);
      if (!bank || !thing || thing.serial === bank.serial || !thing.isWithin(bank)) return false;
      if (!vault?.exists || by.x !== state.x || by.y !== state.y || !mayAccess(by, vault)) {
        transfers.delete(by.serial);
        return false;
      }
      const into = state.toVault ? vault : by.pack;
      if (!into) return false;
      const move = (what: Thing): void => {
        if (!into.canHold(what)) return by.tellCliloc(1080017); // That container cannot hold more items.
        what.putIn(into);
        if (state.toVault) {
          by.tellCliloc(1158471); // An item has been placed in your vault.
          engine.announce('account-vaults.deposited', {
            ...engine.describe(by),
            vault: vault.serial,
            item: what.serial,
          });
        }
      };
      if (thing.stackable && thing.amount > 1) {
        by.tellCliloc(1155866); // Enter amount to withdraw:
        by.promptThen((text) => {
          const n = Math.floor(Number((text ?? '').trim().replaceAll(',', '')));
          if (!thing.exists || !Number.isInteger(n) || n <= 0) return;
          // Answered after they stepped away, or after the vault was closed or given up: nothing moves.
          if (transfers.get(by.serial) !== state || !vault.exists || !mayAccess(by, vault)) return;
          if (!thing.isWithin(bank)) return;
          if (n >= thing.amount) return move(thing);
          const part = thing.split(n);
          if (part) move(part);
        });
        return true;
      }
      move(thing);
      return true;
    }
    // A single click (the client's look, 0x09) on something in the bank box.
    onPacket(0x09, (player, packet) => {
      if (packet.length < 5 || !transfers.has(player.serial)) return false;
      const serial =
        ((packet[1]! << 24) | (packet[2]! << 16) | (packet[3]! << 8) | packet[4]!) >>> 0;
      return clicked(player, serial);
    });
    // A step away closes the bank box, and ends the moving; so does leaving the game, which answers no window.
    onArrive((who) => {
      const state = transfers.get(who.serial);
      if (state && (who.x !== state.x || who.y !== state.y)) transfers.delete(who.serial);
    });
    onLogout((who) => void transfers.delete(who.serial));

    // ---- the rent account ------------------------------------------------------------------

    const amountOf = (text: string | undefined): number | undefined => {
      const n = Number((text ?? '').trim().replaceAll(',', ''));
      return Number.isSafeInteger(n) && n > 0 ? n : undefined;
    };

    /** A month's rent from the rent account, or a token: true if paid, and the rent then due a month on. */
    function charge(vault: Thing, from: number): boolean {
      const account = accountOfVault(vault);
      if (!account) return false;
      let paid: number | 'token';
      if (tokensOf(account) > 0) {
        setTokens(account, tokensOf(account) - 1);
        paid = 'token';
      } else if (balanceOf(vault) >= mine.rent) {
        const left = balanceOf(vault) - mine.rent;
        vault.set('balance', left > 0 ? left : undefined);
        paid = mine.rent;
      } else return false;
      vault.set('rentDue', from + period());
      vault.set('pastDue', undefined);
      vault.set('awaiting', undefined);
      engine.announce('account-vaults.charged', {
        account,
        vault: vault.serial,
        paid,
        balance: balanceOf(vault),
        rentDue: from + period(),
      });
      return true;
    }

    /** An account's credit come in: each of its past-due vaults not yet awaiting auction is paid if it can be. */
    function rescue(account: string): void {
      const now = Date.now();
      for (const vault of vaultsOf(account))
        if (vault.data['pastDue'] !== undefined && vault.data['awaiting'] !== true)
          charge(vault, now);
    }

    function deposit(by: Being, vault: Thing, amount: number): number | undefined {
      if (!mayAccess(by, vault) || !accountOfVault(vault)) return 1061637;
      if (!Number.isSafeInteger(amount) || amount <= 0) return 1155867; // The amount entered is invalid...
      if (amount % THOUSAND !== 0) return 1158009; // The amount entered is invalid. The amount must be a multiple of 1000 gold.
      if (balanceOf(vault) + amount > mine.most || bankBalance(by) < amount) return 1155867;
      if (!payFromBank(by, amount)) return 1155867;
      vault.set('balance', balanceOf(vault) + amount);
      engine.announce('account-vaults.deposited', {
        ...engine.describe(by),
        vault: vault.serial,
        gold: amount,
        balance: balanceOf(vault),
      });
      // Past due, and now enough: the rent is paid, a month from now.
      if (vault.data['pastDue'] !== undefined && !vault.data['awaiting']) charge(vault, Date.now());
      return undefined;
    }

    function withdraw(by: Being, vault: Thing, amount: number): number | undefined {
      if (!mayAccess(by, vault) || !accountOfVault(vault)) return 1061637;
      if (!Number.isSafeInteger(amount) || amount <= 0) return 1155867;
      if (amount % THOUSAND !== 0) return 1158009;
      if (amount > balanceOf(vault)) return 1155867;
      const left = balanceOf(vault) - amount;
      vault.set('balance', left > 0 ? left : undefined);
      payIntoBank(by, amount, 'vault');
      engine.announce('account-vaults.withdrawn', {
        ...engine.describe(by),
        vault: vault.serial,
        gold: amount,
        balance: left,
      });
      return undefined;
    }

    // ---- the windows ------------------------------------------------------------------------

    /** Vault Actions (1157978): the tokens, the rent account, the account's gold, and what may be done. */
    function showActions(by: Being, vault: Thing): void {
      if (!accountOfVault(vault) || !mayAccess(by, vault)) return;
      const gold = Math.max(
        0,
        (by.account ? engine.accountGold(by.account) : undefined) ?? bankBalance(by),
      );
      const account = by.account;
      actionsSheet({
        tokens: account ? tokensOf(account) : 0,
        balance: vault.data['pastDue'] !== undefined ? 'past due' : balanceOf(vault),
        gold,
        due: dateOf(dataOf(vault).rentDue),
      }).showThen(by, (answer) => {
        if (!answer || !vault.exists) return;
        if (answer.pressed === 'locations') return showLocations(by);
        const putting = answer.pressed === 'deposit';
        by.tellCliloc(putting ? 1155865 : 1155866); // Enter amount to deposit: / Enter amount to withdraw:
        by.promptThen((text) => {
          if (text === undefined) return showActions(by, vault);
          const amount = amountOf(text) ?? 0;
          const why = putting ? deposit(by, vault, amount) : withdraw(by, vault, amount);
          by.tellCliloc(why ?? 1153188); // Transaction successful:
          showActions(by, vault);
        });
      });
    }

    /** Vault Locations (1158143): how many vaults stand free at each bank. */
    function showLocations(by: Being): void {
      const shown = LOCATIONS.filter((one) => mapOpen(one.map));
      locationsSheet(
        shown.map((one) => ({ cliloc: one.cliloc, free: freeAt(one.key).length })),
      ).showThen(by, () => undefined);
    }

    /** The receipt (Publish 101): where the vault is, when it was rented and when its rent is due; its chest takes its renter there. */
    function showReceipt(by: Being, vault: Thing): void {
      const data = dataOf(vault);
      const location = locationOfKey(data.location);
      receiptSheet({
        vault: vault.serial,
        index: data.index,
        city: location?.cliloc ?? 1011028,
        rented: dateOf(data.rentedAt),
        due: dateOf(data.rentDue),
      }).showThen(by, (answer) => {
        if (answer?.pressed !== 'go' || !vault.exists || !vault.spot || vault.map !== by.map)
          return;
        if (by.distanceTo({ map: vault.map, ...vault.spot }) > 100) return;
        // Nobody is brought to a vault they may not open: the dead, and a criminal (who is told so).
        if (by.dead) return;
        if (by.criminal && !by.isStaff) return by.tellCliloc(1158195); // Thou art a criminal and cannot access thy vault.
        // Nor is it a way out of a fight with another player, as no other travel is (a fight with a monster holds no one).
        if (!by.isStaff && [...by.quarrels.aggressed.values()].some((quarrel) => quarrel.player))
          return by.tellCliloc(1005564); // Wouldst thou flee during the heat of battle??
        const to = standBy(vault);
        if (to) engine.teleport(by, to);
        open(by, vault);
      });
    }

    // ---- claiming ---------------------------------------------------------------------------

    /** A chest of a vault's number, made where it may be filled. */
    function chestFor(index: number, at: Required<Spot>): Thing | undefined {
      const chest = shard.create('vault chest', at);
      if (!chest) return undefined;
      chest.set('nameLine', { cliloc: 1157997, args: String(index) }); // Vault # ~1_token~
      chest.set('vaultIndex', index);
      chest.setHolds(NO_WEIGHT_LIMIT);
      return chest;
    }
    /** A vault chest's name in words, for where the client's words want a name: "Vault # 3" (1157997's own). */
    const chestName = (chest: Thing): string => `Vault # ${String(chest.data['vaultIndex'] ?? '')}`;
    const spotOf = (thing: Thing): Required<Spot> => ({
      map: thing.map ?? 0,
      x: thing.spot?.x ?? 0,
      y: thing.spot?.y ?? 0,
      z: thing.spot?.z ?? 0,
    });

    function claim(by: Being, vault: Thing): number | undefined {
      const account = accountOfVault(vault);
      if (!account || (!by.isStaff && by.account !== account)) return 1158034; // You don’t have a vault to claim.
      if (vault.data['awaiting'] === true) return 1158146; // You are unable to claim this vault. This vault is awaiting auction.
      const pack = by.pack;
      const data = dataOf(vault);
      const chest = chestFor(data.index, { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!chest) return 1158079; // You cannot currently unpack this vault or claim this item, as doing so would overload you!
      for (const one of vault.contents()) one.putIn(chest, one.inside);
      // Into the pack, or, when the pack cannot take it, the bank box, which takes it whatever it holds.
      if (pack && pack.canHold(chest)) chest.putIn(pack);
      else chest.putIn(by.bankBox);
      // What the rent account held goes back to the bank.
      const kept = balanceOf(vault);
      if (kept > 0) payIntoBank(by, kept, 'vault');
      free(vault);
      engine.announce('account-vaults.claimed', {
        ...engine.describe(by),
        account,
        vault: vault.serial,
        location: data.location,
        chest: chest.serial,
        refunded: kept,
      });
      return undefined;
    }

    function offerClaim(by: Being, manager: Being): void {
      const location = locationOfManager(manager);
      const vault = location && by.account ? vaultAt(by.account, location.key) : undefined;
      if (!vault) return by.tellCliloc(1158034, manager); // You don’t have a vault to claim.
      if (vault.data['awaiting'] === true) return by.tellCliloc(1158146, manager);
      confirmThen(by, CLAIM_CONFIRM, (yes) => {
        if (!yes || !vault.exists) return;
        const why = claim(by, vault);
        if (why !== undefined) by.tellCliloc(why, manager);
      });
    }

    // ---- the rent running out ------------------------------------------------------------------

    /** Past its time: what it holds is put up at a free auction vault, and the vault is free. False if none was free. */
    function lapse(vault: Thing): boolean {
      const account = accountOfVault(vault);
      if (!account) return true;
      const data = dataOf(vault);
      const contents = vault.contents();
      let auctionedAt: number | undefined;
      if (contents.length > 0) {
        const safe = auctionVaults().find((one) => safes()?.free(one));
        if (!safe) {
          // None free: it waits, and cannot be claimed meanwhile.
          vault.set('awaiting', true);
          return false;
        }
        const chest = chestFor(data.index, spotOf(safe));
        if (!chest) return false;
        for (const one of contents) one.putIn(chest, one.inside);
        chest.set('auctioned', true);
        if (
          !safes()?.startPublic(safe, chest, {
            startBid: mine.auctionStart,
            minutes: mine.auctionHours * 60,
            description: 'Contents of an unpaid vault.',
          })
        ) {
          for (const one of chest.contents()) one.putIn(vault, one.inside);
          chest.remove();
          vault.set('awaiting', true);
          return false;
        }
        auctionedAt = safe.serial;
        // Your vault contents have been put up for auction and no longer can be claimed. This vault was located in ~1_CITY~.
        tellAccount(account, 1158053, cityOf(vault));
      }
      // What little the rent account held goes back to the account's gold, where there is account gold.
      const kept = balanceOf(vault);
      const first = engine.charactersOf(account)[0];
      if (kept > 0 && first !== undefined) payIntoAccountOf(engine, first, kept, 'vault');
      free(vault);
      engine.announce('account-vaults.auctioned', {
        account,
        vault: vault.serial,
        location: data.location,
        items: contents.length,
        safe: auctionedAt ?? null,
      });
      return true;
    }

    function pastDue(vault: Thing, now: number): void {
      const account = accountOfVault(vault);
      if (!account) return;
      vault.set('pastDue', now + mine.graceHours * HOUR);
      // Rent is past due for your Vault and your items will be lost after 168 hours unless you claim your Vault...
      if (mine.graceHours === 168) tellAccount(account, 1158041, cityOf(vault), now + 7 * DAY);
      else if (mine.graceHours === 24) tellAccount(account, 1158052, undefined, now + DAY);
      else
        tellAccount(
          account,
          `Rent is past due for your Vault and your items will be lost after ${mine.graceHours} hours unless you claim your Vault from the Vault Manager.`,
          undefined,
          now + mine.graceHours * HOUR,
        );
      engine.announce('account-vaults.past-due', {
        account,
        vault: vault.serial,
        until: now + mine.graceHours * HOUR,
      });
    }

    function tick(): void {
      // With the setting off nothing is charged and nothing lapses: the vaults wait as they are.
      if (!on()) return;
      const now = Date.now();
      for (const vault of allVaults()) {
        if (!accountOfVault(vault)) continue;
        const data = dataOf(vault);
        if (data.awaiting) lapse(vault);
        else if (data.pastDue !== undefined) {
          // A token or gold come since is the rent paid; only then does the vault lapse.
          if (!charge(vault, now) && now >= data.pastDue) lapse(vault);
        } else if (data.rentDue !== undefined && now >= data.rentDue) {
          // Each month due is charged in its turn, from when it fell due.
          let due = data.rentDue;
          while (due <= now && charge(vault, due)) due += period();
          if (due <= now) pastDue(vault, now);
        }
      }
      tickStorage(now);
    }
    every(60, tick);

    // ---- the auction vaults ------------------------------------------------------------------

    const auctionVaults = (): Thing[] =>
      (store.get<number[]>('auctionVaults') ?? [])
        .map((serial) => shard.thing(serial))
        .filter((thing): thing is Thing => thing?.exists === true && thing.kind === 'auction safe');

    /** The winner claims an unpaid vault's contents: into their pack, or put by for three hours. */
    function auctionClaim(safe: Thing, chest: Thing, by: Being): boolean {
      chest.set('auctioned', undefined);
      // The commodities become commodity deeds.
      for (const one of chest.contents()) {
        if (one.isContainer || !deedable(one)) continue;
        const deed = chest.add('commodity deed', 1, { apart: true });
        if (deed && !fill(deed, one)) deed.remove();
      }
      if (by.pack && by.pack.canHold(chest)) {
        chest.setFixed(false);
        chest.putIn(by.pack);
        // A reward of ~1_ITEM~ has been placed in your backpack.
        by.tellCliloc(1152339, undefined, { args: chestName(chest) });
        engine.announce('account-vaults.prize', {
          ...engine.describe(by),
          safe: safe.serial,
          chest: chest.serial,
          stored: false,
        });
        return true;
      }
      // Kept hidden at the safe for three hours, going into the pack as room is made.
      chest.setFixed(true);
      chest.setHidden(true);
      const kept = store.get<Storage[]>('storage') ?? [];
      store.set('storage', [
        ...kept,
        { chest: chest.serial, winner: by.serial, until: Date.now() + STORAGE_HOURS * HOUR },
      ]);
      by.tellCliloc(1158079); // You cannot currently unpack this vault or claim this item, as doing so would overload you!
      engine.announce('account-vaults.prize', {
        ...engine.describe(by),
        safe: safe.serial,
        chest: chest.serial,
        stored: true,
      });
      return true;
    }

    function auctionUnsold(safe: Thing, chest: Thing | undefined, why: string): void {
      if (chest?.exists) chest.remove();
      engine.announce('account-vaults.lost', { safe: safe.serial, why });
    }

    function tickStorage(now: number): void {
      const kept = store.get<Storage[]>('storage') ?? [];
      if (kept.length === 0) return;
      const left: Storage[] = [];
      for (const one of kept) {
        const chest = shard.thing(one.chest);
        if (!chest?.exists) continue;
        const winner = shard.being(one.winner);
        const pack = winner?.pack;
        if (winner && pack) {
          for (const thing of chest.contents()) if (pack.canHold(thing)) thing.putIn(pack);
          if (chest.contents().length === 0) {
            // Everything is theirs: the empty chest goes with it, or is gone, and is kept no longer.
            chest.setHidden(false);
            chest.setFixed(false);
            if (pack.canHold(chest)) {
              chest.putIn(pack);
              winner.tellCliloc(1152339, undefined, { args: chestName(chest) });
            } else chest.remove();
            continue;
          }
        }
        if (now >= one.until) {
          chest.remove();
          engine.announce('account-vaults.lost', { chest: one.chest, why: 'storage' });
          continue;
        }
        left.push(one);
      }
      store.set('storage', left);
    }

    /** Vault Contents (1158005), on the chest on show at an auction vault: what it holds, to look at. */
    function showContents(by: Being, chest: Thing): void {
      contentsSheet(
        chest.contents().map((one) => ({ graphic: one.graphic, hue: one.hue, serial: one.serial })),
      ).showThen(by, () => undefined);
    }

    // ---- laying out ------------------------------------------------------------------------

    const mapOpen = (map: number): boolean =>
      engine.maps().some((one) => one.id === map && one.open);
    // The height given where one may stand at it: the lowest place to stand may be the ground under a bank's floor,
    // and is 0 while the map is not yet read (a laying at start-up once put a stack under the floor, out of reach).
    const floorAt = (map: number, x: number, y: number, hint: number): number => {
      if (engine.canFit({ map, x, y, z: hint })) return hint;
      const z = engine.standableZ({ map, x, y });
      return z !== undefined && Math.abs(z - hint) <= 10 ? z : hint;
    };

    /** A vault made at a spot, of a location, numbered after the others there. */
    function makeVault(
      location: VaultLocation,
      at: Required<Spot>,
      facing: Facing,
      floor: number,
    ): Thing | undefined {
      const vault = shard.create('account vault', at);
      if (!vault) return undefined;
      // Made on the floor; one of a stack stands on the one below.
      vault.place(at);
      if (facing === 'east') engine.setGraphic(vault, VAULT_EAST);
      vault.setFixed(true);
      vault.setHolds(NO_WEIGHT_LIMIT);
      const used = allVaults()
        .filter((one) => one.data['location'] === location.key)
        .map((one) => Number(one.data['index'] ?? 0));
      vault.set('location', location.key);
      vault.set('index', Math.max(0, ...used) + 1);
      vault.set('floor', floor);
      store.set('vaults', [...serials(), vault.serial]);
      return vault;
    }

    function place(): number {
      if (!engine.era.atLeast('ej')) return 0;
      let made = 0;
      const spawners = store.get<Record<string, number>>('spawners') ?? {};
      for (const location of LOCATIONS) {
        if (!mapOpen(location.map)) continue;
        for (const [x, y, z, facing] of location.vaults ?? []) {
          const floor = floorAt(location.map, x, y, z);
          const heights = Array.from({ length: STACK }, (_, k) => floor + k * STEP);
          const column = (): Thing[] =>
            shard
              .thingsAt({ map: location.map, x, y })
              .filter((thing) => thing.kind === 'account vault');
          // Vaults off the stack's heights (laid on a floor misread): taken away where nobody rents them,
          // else moved, with all in them, onto a height free in the stack.
          for (const stray of column().filter((one) => !heights.includes(one.spot?.z ?? NaN))) {
            if (!accountOfVault(stray) && stray.contents().length === 0) {
              stray.remove();
              continue;
            }
            // A free height, else that of one in the stack nobody rents with nothing in it, which it takes the place of.
            const free =
              heights.find((vz) => !column().some((one) => one.spot?.z === vz)) ??
              column().find(
                (one) =>
                  heights.includes(one.spot?.z ?? NaN) &&
                  !accountOfVault(one) &&
                  one.contents().length === 0,
              );
            if (free === undefined) continue;
            const z = typeof free === 'number' ? free : free.spot!.z;
            if (typeof free !== 'number') free.remove();
            stray.place({ map: location.map, x, y, z });
            stray.set('floor', floor);
          }
          // Those kept where they stand (a stack misread by less than a vault's height) are of this floor now.
          for (const one of column()) if (one.data['floor'] !== floor) one.set('floor', floor);
          store.set(
            'vaults',
            allVaults().map((vault) => vault.serial),
          );
          for (const vz of heights) {
            const standing = column().some((thing) => thing.spot?.z === vz);
            if (standing) continue;
            if (makeVault(location, { map: location.map, x, y, z: vz }, facing, floor)) made++;
          }
        }
        if (location.manager) {
          const [x, y, z] = location.manager;
          const at = { map: location.map, x, y, z: floorAt(location.map, x, y, z) };
          const id = spawners[location.key];
          const existing = engine
            .spawners(location.map)
            .find(
              (one) =>
                (id !== undefined && one.id === id) ||
                (one.kind === 'vaultmanager' && one.x === x && one.y === y),
            );
          if (!existing) {
            spawners[location.key] = engine.addSpawner({
              kind: 'vaultmanager',
              count: 1,
              ...at,
              range: 0,
              respawnSeconds: 60,
            }).id;
            made++;
          } else spawners[location.key] = existing.id;
        }
      }
      store.set('spawners', spawners);
      // The auction gazebo's auction vaults.
      if (mapOpen(1) && safes()) {
        const kept = auctionVaults();
        AUCTION_SPOTS.forEach(([x, y, z], i) => {
          const index = i + 1;
          if (kept.some((one) => Number(one.data['vaultIndex']) === index)) return;
          const safe = safes()?.placePublic(
            { map: 1, x, y, z: floorAt(1, x, y, z) },
            'account-vaults',
            { cliloc: 1158004, args: String(index) }, // Auction Vault # ~1_token~
          );
          if (!safe) return;
          engine.setGraphic(safe, AUCTION_VAULT);
          safe.set('vaultIndex', index);
          kept.push(safe);
          made++;
        });
        store.set(
          'auctionVaults',
          kept.map((one) => one.serial),
        );
      }
      if (made > 0) engine.announce('account-vaults.placed', { placed: made });
      return made;
    }

    function unplace(): number {
      let taken = 0;
      const spawners = store.get<Record<string, number>>('spawners') ?? {};
      for (const id of Object.values(spawners)) if (engine.removeSpawner(id)) taken++;
      store.delete('spawners');
      for (const vault of allVaults())
        if (!accountOfVault(vault) && vault.contents().length === 0) {
          vault.remove();
          taken++;
        }
      store.set(
        'vaults',
        allVaults().map((vault) => vault.serial),
      );
      for (const safe of auctionVaults())
        if (safes()?.free(safe)) {
          safe.remove();
          taken++;
        }
      store.set(
        'auctionVaults',
        auctionVaults().map((safe) => safe.serial),
      );
      return taken;
    }

    if (engine.era.atLeast('ej')) after(1, () => void (mine.on && place()));

    // ---- what is forbidden ----------------------------------------------------------------------

    /** The chest of an unpaid vault on show at an auction, or put by for its winner. */
    const auctioned = (thing: Thing): boolean => {
      for (let at: Thing | undefined = thing; at; at = at.container)
        if (at.kind === 'vault chest' && (at.data['auctioned'] === true || at.hidden)) return true;
      return false;
    };
    forbid('lift', (by, thing) => {
      if (by.isStaff) return undefined;
      const vault = vaultAround(thing);
      if (vault && vault.serial !== thing.serial && !mayAccess(by, vault)) return true;
      return auctioned(thing) && thing.kind !== 'vault chest' ? true : undefined;
    });
    forbid('use', (by, thing) => {
      if (by.isStaff) return undefined;
      const vault = vaultAround(thing);
      if (vault && vault.serial !== thing.serial && !mayAccess(by, vault)) return true;
      // An unpaid vault's contents on show are looked at with Vault Contents, not opened.
      return auctioned(thing) ? true : undefined;
    });
    forbid('put', (by, offer) => {
      if (by.isStaff || !('kind' in offer.into) || 'isPlayer' in offer.into) return undefined;
      const into = offer.into as Thing;
      const vault = vaultAround(into);
      if (vault && !mayAccess(by, vault))
        return "That is not your container, you can't store things here.";
      if (vault && by.criminal) return true;
      return auctioned(into) ? true : undefined;
    });
    // A vault token bound to one account goes to nobody of another.
    forbid('trade', (by, offer) => {
      const { thing, to } = offer;
      if (!thing) return undefined;
      const bound = (one: Thing): boolean =>
        one.kind === 'vault token' &&
        typeof one.data['account'] === 'string' &&
        one.data['account'] !== to.account;
      return bound(thing) || thing.contents().some(bound) ? true : undefined;
    });

    // ---- tokens ------------------------------------------------------------------------------------

    function redeemToken(token: Thing, by: Being): void {
      if (!by.pack || !token.isWithin(by.pack)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const account = by.account;
      if (!account) return;
      const bound = token.data['account'];
      if (typeof bound === 'string' && bound !== account) return by.tellCliloc(1071296); // This item is Account Bound and your character is not bound to it...
      if (tokensOf(account) >= MOST_TOKENS) return by.tellCliloc(1158194); // You cannot increase the number of vault credits on this character.
      setTokens(account, tokensOf(account) + 1);
      token.remove();
      // You have increased your storage vault credit on this character. Your total credit count is now ~1_VAL~...
      by.tellCliloc(1158193, undefined, { args: String(tokensOf(account)) });
      engine.announce('account-vaults.token', {
        ...engine.describe(by),
        account,
        tokens: tokensOf(account),
      });
      rescue(account);
    }

    // ---- the menus ---------------------------------------------------------------------------------

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (!on() || !isManager(target) || !viewer.isPlayer || viewer.dead) return [];
      const location = locationOfManager(target);
      if (!location) return [];
      const vault = viewer.account ? vaultAt(viewer.account, location.key) : undefined;
      return [
        {
          cliloc: 1157734, // Open Vault
          range: MENU_RANGE,
          enabled: vault !== undefined && !viewer.criminal,
          run: () => {
            if (!vault) return;
            const why = open(viewer, vault, target);
            if (why !== undefined) viewer.tellCliloc(why, target);
          },
        },
        {
          cliloc: 1157733, // Rent Vault
          range: MENU_RANGE,
          enabled: vault === undefined,
          run: () => offerRent(viewer, location, target),
        },
        {
          cliloc: 1157735, // Claim Vault
          range: MENU_RANGE,
          enabled: vault !== undefined,
          run: () => offerClaim(viewer, target),
        },
        {
          cliloc: 1157978, // Vault Actions
          range: MENU_RANGE,
          enabled: vault !== undefined,
          run: () => vault && showActions(viewer, vault),
        },
        { cliloc: 1158143, range: MENU_RANGE, run: () => showLocations(viewer) }, // Vault Locations
      ];
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'vault chest' || thing.data['auctioned'] !== true || !thing.spot)
        return [];
      return [{ cliloc: 1158005, range: 2, run: () => showContents(viewer, thing) }]; // Vault Contents
    }

    /** A vault double-clicked: its renter opens it, staff look in, and a free one may be rented. */
    function useVault(vault: Thing, by: Being): void {
      if (!on()) return;
      if (by.isStaff) return by.lookIn(vault);
      const account = by.account;
      if (!account) return;
      const location = String(vault.data['location'] ?? '');
      if (!accountOfVault(vault)) {
        if (vaultAt(account, location)) return by.tellCliloc(1158080); // You may only rent one vault at a time at this location.
        const manager = by
          .nearby(MENU_RANGE * 2)
          .find((one) => isManager(one) && locationOfManager(one)?.key === location);
        return offerRent(by, locationOfKey(location), manager, vault);
      }
      const why = open(by, vault);
      if (why !== undefined) by.tellCliloc(why);
    }

    function vaultTooltip(vault: Thing): TooltipLine[] {
      const data = dataOf(vault);
      if (!data.account) return [];
      return [
        { cliloc: 1114514, args: `#${locationOfKey(data.location)?.cliloc ?? 1011028}` },
        { cliloc: 1158647, args: dateOf(data.rentedAt) }, // Last Vault Purchase: ~1_DATE~
        { cliloc: 1158648, args: dateOf(data.rentDue) }, // Vault Rent Due Date: ~1_DATE~
        ...(data.pastDue !== undefined ? [{ cliloc: 1158081 }] : []), // Rent Past Due
      ];
    }

    // ---- staff ---------------------------------------------------------------------------------------

    function describeVault(vault: Thing) {
      const data = dataOf(vault);
      return {
        serial: vault.serial,
        location: data.location,
        index: data.index,
        map: vault.map ?? null,
        x: vault.spot?.x ?? null,
        y: vault.spot?.y ?? null,
        z: vault.spot?.z ?? null,
        facing: vault.graphic === VAULT_EAST ? 'east' : 'south',
        account: data.account ?? null,
        rentedAt: data.rentedAt ?? null,
        rentDue: data.rentDue ?? null,
        balance: data.balance ?? 0,
        pastDue: data.pastDue ?? null,
        awaiting: data.awaiting === true,
        items: itemsIn(vault),
        stones: stonesIn(vault),
      };
    }

    function status() {
      const vaults = allVaults();
      // Each manager's location is worked out once, not once for every location.
      const managersBy = new Map<string, number>();
      for (const manager of allManagers()) {
        const key = locationOfManager(manager)?.key;
        if (key !== undefined) managersBy.set(key, (managersBy.get(key) ?? 0) + 1);
      }
      const tokens = store
        .keys()
        .filter((key) => key.startsWith('tokens:'))
        .map((key) => ({ account: key.slice('tokens:'.length), tokens: tokensOf(key.slice(7)) }))
        .filter((one) => one.tokens > 0);
      return {
        on: on(),
        rent: mine.rent,
        days: mine.days,
        most: mine.most,
        graceHours: mine.graceHours,
        auctionHours: mine.auctionHours,
        auctionStart: mine.auctionStart,
        mostItems: MOST_ITEMS,
        locations: LOCATIONS.map((location) => ({
          key: location.key,
          name: location.name,
          map: location.map,
          laidOut: location.vaults !== undefined,
          managers: managersBy.get(location.key) ?? 0,
          vaults: vaults.filter((vault) => vault.data['location'] === location.key).length,
          free: vaults.filter(
            (vault) => vault.data['location'] === location.key && !accountOfVault(vault),
          ).length,
        })),
        vaults: vaults.map(describeVault),
        auctionVaults: auctionVaults().map((safe) => {
          const auction = safes()?.auctionOf(safe);
          return {
            serial: safe.serial,
            index: Number(safe.data['vaultIndex'] ?? 0),
            map: safe.map ?? null,
            x: safe.spot?.x ?? null,
            y: safe.spot?.y ?? null,
            free: safes()?.free(safe) ?? false,
            auction: auction ?? null,
          };
        }),
        storage: (store.get<Storage[]>('storage') ?? []).map((one) => ({
          ...one,
          items: (() => {
            const chest = shard.thing(one.chest);
            return chest ? itemsIn(chest) : 0;
          })(),
        })),
        tokens,
      };
    }

    function staff(
      action: string,
      body: Record<string, unknown>,
    ): string | { error: string; code?: number } {
      if (!engine.era.atLeast('ej'))
        return { error: 'Account vaults are from Endless Journey on.', code: 409 };
      if (action === 'place')
        return `Placed ${place()} of the vault managers, vaults and auction vaults.`;
      if (action === 'remove')
        return `Took away ${unplace()} of the vault managers, the vaults nobody rents and the free auction vaults.`;
      if (action === 'tokens') {
        const account = String(body['account'] ?? '');
        const n = Math.floor(Number(body['tokens']));
        if (
          !account ||
          (engine.charactersOf(account).length === 0 &&
            engine.accountCreated(account) === undefined)
        )
          return { error: 'There is no such account.' };
        if (!Number.isInteger(n) || n < 0 || n > MOST_TOKENS)
          return { error: `An account holds from 0 to ${MOST_TOKENS} vault tokens.`, code: 400 };
        setTokens(account, n);
        engine.announce('account-vaults.token', { account, tokens: n, by: 'staff' });
        rescue(account);
        // A past-due vault of the account may have taken one for its rent.
        const left = tokensOf(account);
        return `${account} now has ${left} vault token${left === 1 ? '' : 's'}${left < n ? ` (${n - left} paid past-due rent)` : ''}.`;
      }
      const serial = Number(body['vault']);
      const vault = Number.isInteger(serial) ? shard.thing(serial) : undefined;
      if (!vault?.exists || vault.kind !== 'account vault')
        return { error: 'There is no account vault of that serial.' };
      if (action === 'assign') {
        const account = String(body['account'] ?? '');
        if (
          !account ||
          (engine.charactersOf(account).length === 0 &&
            engine.accountCreated(account) === undefined)
        )
          return { error: 'There is no such account.' };
        if (accountOfVault(vault)) return { error: 'That vault is rented already.', code: 409 };
        const location = String(vault.data['location'] ?? '');
        if (vaultAt(account, location))
          return { error: 'That account rents a vault at that location already.', code: 409 };
        const days = body['days'] === undefined ? mine.days : Math.floor(Number(body['days']));
        if (!Number.isInteger(days) || days < 1)
          return { error: 'Days must be a whole number from 1.', code: 400 };
        const now = Date.now();
        vault.set('account', account);
        vault.set('rentedAt', now);
        vault.set('rentDue', now + days * DAY);
        nameVault(vault);
        engine.announce('account-vaults.rented', {
          account,
          vault: vault.serial,
          location,
          paid: 0,
          by: 'staff',
          rentDue: now + days * DAY,
        });
        return `Vault # ${String(vault.data['index'])} at ${locationOfKey(location)?.name ?? location} is ${account}'s for ${days} days.`;
      }
      if (!accountOfVault(vault)) return { error: 'Nobody rents that vault.', code: 409 };
      if (action === 'balance') {
        const gold = Math.floor(Number(body['balance']));
        if (!Number.isSafeInteger(gold) || gold < 0)
          return { error: 'The balance is whole gold from none up.', code: 400 };
        vault.set('balance', gold > 0 ? gold : undefined);
        if (vault.data['pastDue'] !== undefined && !vault.data['awaiting'])
          charge(vault, Date.now());
        return `Its rent account holds ${counted(balanceOf(vault))} gold.`;
      }
      if (action === 'due') {
        const days = Number(body['days']);
        if (!Number.isFinite(days) || days < 0)
          return { error: 'Days must be a number from 0.', code: 400 };
        vault.set('rentDue', Date.now() + Math.round(days * DAY));
        vault.set('pastDue', undefined);
        vault.set('awaiting', undefined);
        return `Its rent is due ${dateOf(Date.now() + Math.round(days * DAY))}.`;
      }
      if (action === 'past-due') {
        if (vault.data['pastDue'] !== undefined)
          return { error: 'That vault is past due already.', code: 409 };
        pastDue(vault, Date.now());
        return 'It is past due; its renter has been told.';
      }
      if (action === 'auction') {
        if (vault.contents().length === 0) {
          lapse(vault);
          return 'It held nothing, and is free.';
        }
        return lapse(vault)
          ? 'Its contents are up for auction, and the vault is free.'
          : 'No auction vault is free: it waits for one.';
      }
      if (action === 'release') {
        // The rental ended: what it held to the bank box of the account's first character, in a chest.
        const account = accountOfVault(vault)!;
        const first = engine.charactersOf(account)[0];
        const box =
          first !== undefined
            ? (shard.being(first)?.bankBox ?? engine.bankBoxOf(first))
            : undefined;
        if (vault.contents().length > 0) {
          if (!box)
            return {
              error: 'The account has no character with a bank box to take what it holds.',
              code: 409,
            };
          const chest = chestFor(dataOf(vault).index, spotOf(vault));
          if (!chest) return { error: 'No chest could be made.', code: 409 };
          for (const one of vault.contents()) one.putIn(chest, one.inside);
          chest.putIn(box);
        }
        const kept = balanceOf(vault);
        if (kept > 0 && first !== undefined) payIntoAccountOf(engine, first, kept, 'vault');
        free(vault);
        engine.announce('account-vaults.freed', { account, vault: vault.serial, by: 'staff' });
        return "The vault is free; what it held is in the bank box of the account's first character.";
      }
      return { error: `There is no vault action "${action}".`, code: 400 };
    }

    command('vaults', {
      usage: 'vaults [place | remove | add <location> [east] | manager <location>]',
      help: 'staff: the account vaults, laid out or taken away, a vault or a manager put where you stand',
      access: 'gm',
      run(by, args) {
        const sub = args[0]?.toLowerCase();
        if (!engine.era.atLeast('ej')) return by.tell('Account vaults come with Endless Journey.');
        if (sub === 'place' || sub === 'remove') {
          const said = staff(sub, {});
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        if (sub === 'add' || sub === 'manager') {
          const location = locationOfKey(args[1]?.toLowerCase());
          if (!location)
            return by.tell(`Which location? ${LOCATIONS.map((one) => one.key).join(', ')}.`);
          if (sub === 'manager') {
            engine.addSpawner({
              kind: 'vaultmanager',
              count: 1,
              map: by.map,
              x: by.x,
              y: by.y,
              z: by.z,
              range: 0,
              respawnSeconds: 60,
            });
            return by.tell(`A Vault Manager of ${location.name} will stand here.`);
          }
          const facing: Facing = args[2]?.toLowerCase() === 'east' ? 'east' : 'south';
          const here = shard
            .thingsAt({ map: by.map, x: by.x, y: by.y })
            .filter((thing) => thing.kind === 'account vault');
          const z =
            here.length > 0 ? Math.max(...here.map((one) => one.spot?.z ?? by.z)) + STEP : by.z;
          const vault = makeVault(location, { map: by.map, x: by.x, y: by.y, z }, facing, by.z);
          return by.tell(
            vault
              ? `Vault # ${String(vault.data['index'])} of ${location.name} stands here.`
              : 'No vault could be made.',
          );
        }
        const s = status();
        for (const one of s.locations)
          by.tell(
            `${one.name}: ${one.vaults} vaults, ${one.free} free, ${one.managers} manager${one.managers === 1 ? '' : 's'}.`,
          );
        by.tell(
          `${s.vaults.filter((one) => one.account).length} rented; ${s.auctionVaults.filter((one) => !one.free).length} auctions running.`,
        );
      },
    });

    provide('account-vaults', {
      on,
      vaultsOf,
      rent,
      deposit,
      withdraw,
      claim,
      open,
      tick,
      place,
      unplace,
      status,
      staff,
      describeVault,
      menu,
      thingMenu,
      useVault,
      vaultTooltip,
      redeemToken,
      auctionClaim,
      auctionUnsold,
      clicked,
      lapse,
    } satisfies AccountVaults & PublicSafeOwner & Record<string, unknown>);
  },
  {
    about:
      "Endless Journey's account vaults (2018): storage of 125 items shared by an account's characters on the shard, rented for gold from a Vault Manager at nine banks, paid from a rent account or a vault token, and auctioned in Britain Commons when the rent goes unpaid.",
    since: 'ej',
  },
);

type Vaults = {
  useVault(vault: Thing, by: Being): void;
  vaultTooltip(vault: Thing): TooltipLine[];
  redeemToken(token: Thing, by: Being): void;
};
const vaults = (thing: Thing): Vaults | undefined => thing.engine.service<Vaults>('account-vaults');

/** An account vault: a container of 125 items, standing in a bank. */
const vault = item('account vault', {
  graphic: VAULT_SOUTH,
  alsoGraphics: [VAULT_EAST],
  since: 'ej',
  reach: REACH,
  onUse: (thing, by) => vaults(thing)?.useVault(thing, by),
  tooltip: (thing) => vaults(thing)?.vaultTooltip(thing) ?? [],
});

/** A vault token (the Ultima Store's): a month's rent of a vault, for an account. */
const token = item('vault token', {
  graphic: 0x2aaa,
  since: 'ej',
  onCreate: (thing) => {
    thing.set('cliloc', 1070997); // a promotional token
    thing.set('blessed', true);
  },
  onUse: (thing, by) => vaults(thing)?.redeemToken(thing, by),
  // Use this to redeem<br>your Storage Vault Credit (Account-Bound)
  tooltip: () => [{ cliloc: 1070998, args: '#1158192' }],
});

/** A wooden chest of a vault's contents: claimed, or up for auction. */
const chest = item('vault chest', {
  graphic: CHEST,
  alsoGraphics: [0x0e43],
  since: 'ej',
});

export default [accountVaults, vault, token, chest];
