import { system, type Being } from '@uojs/server/scripting';
import { Sheet, previews, type PreviewTarget } from '../_ui/index.ts';

/**
 * Changing one's hair: the hair stylist's services, and the windows that hair
 * dye and a hair restyling deed open (people/hair-items.ts).
 *
 * - The hair stylist (people/townsfolk/custom-hairstylist.ts),
 *   asked "vendor buy" or from its menu, offers what its customer's bank can
 *   pay for: a new hairstyle or a new beard (50,000 gold each; no beard for a
 *   woman), hair and beard dyed in the usual colours (50 gold) or the bright
 *   ones (500,000), or the hair only or the beard only (30,000 in the usual,
 *   500,000 in the bright). The gold comes from the bank when the change is
 *   made; choosing what one has already costs nothing and changes nothing.
 * - A new style is chosen from pictures of them: going bald loses one's hair
 *   colour; a new beard takes the hair's colour.
 * - A colour is chosen from a range of them (twelve ranges of the
 *   usual colours, eight of the bright), then one of the range.
 * - Hair dye, from the pack, dyes hair and beard in one of the usual colours,
 *   and is used up. A hair restyling deed, from the pack, gives a new style
 *   of hair for nothing, and is used up.
 *
 * An elf, from Mondain's Legacy on, is offered the elves' eight styles (two
 * of them a man's or a woman's by the customer's sex) and going bald, and
 * of the services only a new hairstyle and the two dyes of all one's hair:
 * an elf grows no beard. The restyling deed shows an elf the same styles. A
 * gargoyle, who has horns and no hair, is turned away ("I shall not treat
 * with scum like thee!").
 *
 * Offered as "hair-stylists", for the dye and the deed.
 */

const HAIR = 11,
  BEARD = 16;

/** The ranges of colours for hair: the first hue of each and how many. */
export const REGULAR: readonly (readonly [start: number, count: number])[] = [
  [1602, 26],
  [1628, 27],
  [1502, 32],
  [1302, 32],
  [1402, 32],
  [1202, 24],
  [2402, 29],
  [2213, 6],
  [1102, 8],
  [1110, 8],
  [1118, 16],
  [1134, 16],
];
export const BRIGHT: readonly (readonly [start: number, count: number])[] = [
  [12, 10],
  [32, 5],
  [38, 8],
  [54, 3],
  [62, 10],
  [81, 2],
  [89, 2],
  [1153, 2],
];

/** The hairstyles for the stylist's window: each style's picture, where the picture sits in its box, and the hair; 0 for bald. */
const STYLES: readonly {
  gump: readonly [female: number, male: number];
  x: number;
  y: number;
  item: readonly [female: number, male: number];
}[] = [
  { gump: [50700, 50700], x: -67, y: -40, item: [0x203b, 0x203b] },
  { gump: [60710, 60710], x: -67, y: -42, item: [0x2045, 0x2045] },
  { gump: [50703, 50703], x: -67, y: -35, item: [0x2044, 0x2044] },
  { gump: [60701, 60701], x: -67, y: -50, item: [0x203c, 0x203c] },
  { gump: [60900, 60900], x: -67, y: -40, item: [0x2047, 0x2047] },
  { gump: [60713, 60713], x: -63, y: -40, item: [0x204a, 0x204a] },
  { gump: [60702, 60702], x: -67, y: -50, item: [0x203d, 0x203d] },
  { gump: [1836, 1836], x: -87, y: -62, item: [0x2049, 0x2049] },
  { gump: [1841, 60901], x: -68, y: -40, item: [0x2046, 0x2048] },
  { gump: [0, 0], x: 0, y: 0, item: [0, 0] },
];
/** The elves' hairstyles, as the others are; the one with no picture and no hair is an empty place before Bald. */
const ELF_STYLES: typeof STYLES = [
  { gump: [0xedf5, 0xc6e5], x: -67, y: -40, item: [0x2fc0, 0x2fc0] },
  { gump: [0xedf6, 0xc6e6], x: -62, y: -42, item: [0x2fc1, 0x2fc1] },
  { gump: [0xedf7, 0xc6e7], x: -67, y: -40, item: [0x2fc2, 0x2fc2] },
  { gump: [0xeddc, 0xc6cc], x: -67, y: -45, item: [0x2fce, 0x2fce] },
  { gump: [0xeddd, 0xc6cd], x: -67, y: -40, item: [0x2fcf, 0x2fcf] },
  { gump: [0xeddf, 0xc6cf], x: -63, y: -40, item: [0x2fd1, 0x2fd1] },
  { gump: [0xedda, 0xc6e4], x: -67, y: -43, item: [0x2fcc, 0x2fbf] },
  { gump: [0xedde, 0xc6cb], x: -64, y: -48, item: [0x2fd0, 0x2fcd] },
  { gump: [-1, -1], x: 0, y: 0, item: [-1, -1] },
  { gump: [0, 0], x: 0, y: 0, item: [0, 0] },
];
/** The services an elf is offered, by their names in the client's words: a new hairstyle and the two dyes of all one's hair. */
const ELF_SERVICES = new Set([1018357, 1018359, 1018360]);
const BEARDS: readonly { gump: number; x: number; y: number; item: number }[] = [
  { gump: 50800, x: -67, y: -50, item: 0x2040 },
  { gump: 50904, x: -67, y: -47, item: 0x204b },
  { gump: 50906, x: -67, y: -50, item: 0x204d },
  { gump: 50801, x: -67, y: -55, item: 0x203e },
  { gump: 50802, x: -67, y: -47, item: 0x203f },
  { gump: 50905, x: -67, y: -55, item: 0x204c },
  { gump: 50808, x: -67, y: -48, item: 0x2041 },
  { gump: 0, x: 0, y: 0, item: 0 },
];

/** The stylist's services: what each is called, what it costs, what it changes and with which colours. */
const SERVICES: readonly {
  cliloc: number;
  label: string;
  price: number;
  beard: boolean;
  change: 'style' | 'beard style' | 'colour';
  hair?: boolean;
  facial?: boolean;
  colours?: 'regular' | 'bright';
}[] = [
  { cliloc: 1018357, label: 'New Hair (50,000 gold)', price: 50000, beard: false, change: 'style' },
  {
    cliloc: 1018358,
    label: 'New Beard (50,000 gold)',
    price: 50000,
    beard: true,
    change: 'beard style',
  },
  {
    cliloc: 1018359,
    label: 'Normal Hair Dye (50 gold)',
    price: 50,
    beard: false,
    change: 'colour',
    hair: true,
    facial: true,
    colours: 'regular',
  },
  {
    cliloc: 1018360,
    label: 'Bright Hair Dye (500,000 gold)',
    price: 500000,
    beard: false,
    change: 'colour',
    hair: true,
    facial: true,
    colours: 'bright',
  },
  {
    cliloc: 1018361,
    label: 'Hair Only Dye (30,000 gold)',
    price: 30000,
    beard: false,
    change: 'colour',
    hair: true,
    colours: 'regular',
  },
  {
    cliloc: 1018362,
    label: 'Beard Only Dye (30,000 gold)',
    price: 30000,
    beard: true,
    change: 'colour',
    facial: true,
    colours: 'regular',
  },
  {
    cliloc: 1018363,
    label: 'Bright Hair Only Dye (500,000 gold)',
    price: 500000,
    beard: false,
    change: 'colour',
    hair: true,
    colours: 'bright',
  },
  {
    cliloc: 1018364,
    label: 'Bright Beard Only Dye (500,000 gold)',
    price: 500000,
    beard: true,
    change: 'colour',
    facial: true,
    colours: 'bright',
  },
];

// ---- the windows, as the game sends them ---------------------------------------------------

/** Hair Color Selection Menu: a row of the colour of each range, and a button for it; and Cancel. A button stands for the range's place. */
export function rangesSheet(
  ranges: readonly (readonly [start: number, count: number])[],
): Sheet<number | 'cancel'> {
  const sheet = new Sheet<number | 'cancel'>({ width: 220, height: 100 + ranges.length * 22 });
  sheet.text(55, 15, 'Hair Color Selection Menu');
  ranges.forEach(([start], i) =>
    sheet.text(30, 49 + i * 22, '*****', start - 1).button(107, 50 + i * 22, i),
  );
  return sheet
    .button(30, 60 + ranges.length * 22, 'cancel')
    .text(65, 60 + ranges.length * 22, 'Cancel');
}

/** A range's shades: a box to tick beside each, sixteen to a column, the button to dye with them, and one to cancel. */
export function shadesSheet(start: number, count: number, button: string): Sheet<'dye' | 'cancel'> {
  const hues = Array.from({ length: count }, (_, j) => start + j);
  const columns = Math.ceil(count / 16);
  const sheet = new Sheet<'dye' | 'cancel'>({
    width: Math.max(300, 60 + columns * 80 + 80),
    height: 370,
  });
  sheet.text(20, 15, 'Hair Color Selection Menu');
  hues.forEach((hue, j) =>
    sheet
      .check(20 + Math.floor(j / 16) * 80, 45 + (j % 16) * 17, `hue ${hue}`)
      .text(40 + Math.floor(j / 16) * 80, 45 + (j % 16) * 17, '*****', hue - 1),
  );
  return sheet
    .button(20, 330, 'dye')
    .text(55, 331, button)
    .button(20 + columns * 80 + 40, 330, 'cancel');
}

/** The styles a new hairstyle or beard is chosen from: each one's picture, where it sits, and its hair. */
function styleEntries(
  beard: boolean,
  female: boolean,
  elf = false,
): { gump: number; x: number; y: number; item: number }[] {
  return beard
    ? BEARDS.map((one) => ({ gump: one.gump, x: one.x, y: one.y, item: one.item }))
    : (elf ? ELF_STYLES : STYLES).map((one) => ({
        gump: one.gump[female ? 0 : 1],
        x: one.x,
        y: one.y,
        item: one.item[female ? 0 : 1],
      }));
}

/** New Hairstyle or New Beard: a box to tick beside the picture of each style (and None or Bald), Ok and Cancel. */
export function styleSheet(beard: boolean, female: boolean, elf = false): Sheet<'ok' | 'cancel'> {
  const columns = beard ? 2 : 3;
  const entries = styleEntries(beard, female, elf);
  const rows = Math.ceil((entries.length - 1) / columns);
  const height = beard ? 70 : 65;
  const bottom = 90 + rows * height + (beard ? 0 : 20);
  const sheet = new Sheet<'ok' | 'cancel'>({ width: 81 + columns * 123, height: bottom + 50 });
  sheet.text(50, 15, beard ? 'New Beard' : 'New Hairstyle');
  entries.forEach((entry, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    // An empty place.
    if (entry.gump < 0) return;
    if (entry.gump !== 0)
      sheet
        .check(40 + col * 123, 70 + row * height, `style ${i}`)
        .panel(87 + col * 123, 50 + row * height, 50, 50, 2620)
        .picture(87 + col * 123 + entry.x, 50 + row * height + entry.y, entry.gump);
    else {
      const y = beard ? 70 + row * height : 50 + rows * height;
      sheet.check(40 + col * 123, y, `style ${i}`).text(60 + col * 123, y, beard ? 'None' : 'Bald');
    }
  });
  return sheet
    .button(45, bottom, 'ok')
    .text(77, bottom, 'Ok')
    .button(columns * 123 - 90, bottom - 5, 'cancel')
    .text(columns * 123 - 58, bottom - 5, 'Cancel');
}

/** The stylist's services the customer's bank can pay for: a button for each, standing for its place among them all. */
export function servicesSheet(offered: readonly (typeof SERVICES)[number][]): Sheet<number> {
  const sheet = new Sheet<number>({ width: 450, height: 100 + offered.length * 25 });
  sheet.text(50, 30, 'Choose your hairstyle change:');
  offered.forEach((service, i) =>
    sheet.button(50, 65 + i * 25, SERVICES.indexOf(service)).text(90, 65 + i * 25, service.label),
  );
  return sheet;
}

/** Where each of the stylist's services leads: to the styles, or to the colours. */
const serviceLeads = (pressed: unknown): PreviewTarget | undefined => {
  const service = typeof pressed === 'number' ? SERVICES[pressed] : undefined;
  if (!service) return undefined;
  if (service.change === 'style') return 'a new hairstyle';
  if (service.change === 'beard style') return 'a new beard';
  return {
    window: 'hair colour',
    preview: service.colours === 'bright' ? 'the bright ranges' : 'the usual ranges',
  };
};

previews(
  'hair stylist',
  {
    'every service': { draw: () => servicesSheet(SERVICES), leads: serviceLeads },
    'for a woman of 60,000 gold': {
      draw: () => servicesSheet(SERVICES.filter((one) => one.price <= 60_000 && !one.beard)),
      leads: serviceLeads,
    },
    'a new hairstyle': () => styleSheet(false, false),
    "a new hairstyle, a woman's": () => styleSheet(false, true),
    "a new hairstyle, an elf's": () => styleSheet(false, false, true),
    'a new beard': () => styleSheet(true, false),
  },
  {
    description:
      "The hair stylist's services, and the pictures of the styles a new hairstyle or beard is chosen from.",
    file: import.meta.url,
  },
);
previews(
  'hair colour',
  {
    'the usual ranges': {
      draw: () => rangesSheet(REGULAR),
      leads: (pressed) => (typeof pressed === 'number' ? 'a range of 32 shades' : undefined),
    },
    'the bright ranges': {
      draw: () => rangesSheet(BRIGHT),
      leads: (pressed) => (typeof pressed === 'number' ? 'a range of 6 shades' : undefined),
    },
    'a range of 32 shades': () => shadesSheet(1502, 32, 'Dye my hair this color!'),
    'a range of 6 shades': () => shadesSheet(2213, 6, 'Dye my hair this color!'),
  },
  {
    description:
      "The colours for hair, a range then a shade of it: hair dye, and the stylist's dyes.",
    file: import.meta.url,
  },
);

export interface HairStylists {
  /** The hair and beard someone has, by graphic and colour. */
  hairOf(who: Being): {
    hair?: { graphic: number; hue: number };
    beard?: { graphic: number; hue: number };
  };
  /** Gives someone a style of hair (0 is bald) or beard, keeping their colour; a new beard takes the hair's. */
  setStyle(who: Being, layer: 'hair' | 'beard', graphic: number): void;
  /** Colours someone's hair, beard, or both. */
  setColour(who: Being, hue: number, which: { hair?: boolean; beard?: boolean }): void;
  /** Asks someone for a colour from the ranges. */
  chooseColour(
    who: Being,
    colours: 'regular' | 'bright',
    then: (hue: number | undefined) => void,
    button?: string,
  ): void;
  /** Asks someone for a style of hair or beard from pictures of them: its graphic, 0 for none. */
  chooseStyle(who: Being, beard: boolean, then: (graphic: number | undefined) => void): void;
  /** The stylist's window of services, for a customer. */
  offer(stylist: Being, customer: Being): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
}

export default system(
  'hair-stylists',
  ({ engine, provide, use, onSpeech }) => {
    const wornAt = (who: Being, layer: number) =>
      who.worn().find((piece) => piece.layer === layer)?.thing;
    const hairOf = (who: Being): ReturnType<HairStylists['hairOf']> => {
      const hair = wornAt(who, HAIR);
      const beard = wornAt(who, BEARD);
      return {
        ...(hair ? { hair: { graphic: hair.graphic, hue: hair.hue } } : {}),
        ...(beard ? { beard: { graphic: beard.graphic, hue: beard.hue } } : {}),
      };
    };

    function setStyle(who: Being, which: 'hair' | 'beard', graphic: number): void {
      const layer = which === 'hair' ? HAIR : BEARD;
      const old = wornAt(who, layer);
      const colour = which === 'beard' && !old ? (wornAt(who, HAIR)?.hue ?? 0) : (old?.hue ?? 0);
      old?.remove();
      if (graphic !== 0) who.dress(graphic, layer, { hue: colour });
      who.redraw();
    }

    function setColour(who: Being, hue: number, which: { hair?: boolean; beard?: boolean }): void {
      if (which.hair) wornAt(who, HAIR)?.setHue(hue);
      if (which.beard) wornAt(who, BEARD)?.setHue(hue);
    }

    /** A colour from a range: first the range, then the colour, a page of the window each. */
    function chooseColour(
      who: Being,
      colours: 'regular' | 'bright',
      then: (hue: number | undefined) => void,
      button = 'Dye my hair this color!',
    ): void {
      const ranges = colours === 'bright' ? BRIGHT : REGULAR;
      rangesSheet(ranges).showThen(who, (answer) => {
        const range = typeof answer?.pressed === 'number' ? ranges[answer.pressed] : undefined;
        if (!range) return then(undefined);
        const [start, count] = range;
        shadesSheet(start, count, button).showThen(who, (picked) => {
          const chosen =
            picked?.pressed === 'dye'
              ? picked.checked.find((id) => id.startsWith('hue '))
              : undefined;
          then(chosen ? Number(chosen.slice(4)) : undefined);
        });
      });
    }

    /** A style from pictures of them. */
    function chooseStyle(
      who: Being,
      beard: boolean,
      then: (graphic: number | undefined) => void,
    ): void {
      // An elf chooses among the elves' styles, where there are elves.
      const elf = !beard && who.race === 'elf' && engine.era.atLeast('ml');
      const entries = styleEntries(beard, who.female, elf);
      styleSheet(beard, who.female, elf).showThen(who, (answer) => {
        const chosen =
          answer?.pressed === 'ok'
            ? answer.checked.find((id) => id.startsWith('style '))
            : undefined;
        const entry = chosen ? entries[Number(chosen.slice(6))] : undefined;
        then(entry && entry.item >= 0 ? entry.item : undefined);
      });
    }

    /** The bank, as trade keeps it: its gold and its checks. */
    const bank = () =>
      use<{ balance(owner: Being): number; takeFromBank(owner: Being, amount: number): boolean }>(
        'trade',
      );
    const balanceOf = (who: Being): number => bank()?.balance(who) ?? who.bankBox.gold;
    /** Pays the stylist from the bank. */
    const payFromBank = (who: Being, price: number): boolean =>
      price <= 0 || (bank()?.takeFromBank(who, price) ?? who.bankBox.takeGold(price));
    const cannotAfford = (stylist: Being, who: Being): void => who.tellCliloc(1042293, stylist); // You cannot afford my services for that style.
    const decided = (stylist: Being, who: Being): void => who.tellCliloc(1013009, stylist); // You decide not to change your hairstyle.

    function offer(stylist: Being, customer: Being): void {
      // A gargoyle has horns, not hair: the stylist will not serve one.
      if (customer.race === 'gargoyle' && engine.era.atLeast('sa'))
        return customer.tellCliloc(501522, stylist); // I shall not treat with scum like thee!
      const balance = balanceOf(customer);
      // An elf has no beard to style or dye, and is offered the three services that are of all one's hair.
      const elf = customer.race === 'elf' && engine.era.atLeast('ml');
      const affordable = SERVICES.filter(
        (service) =>
          balance >= service.price &&
          (!service.beard || !customer.female) &&
          (!elf || ELF_SERVICES.has(service.cliloc)),
      );
      servicesSheet(affordable).showThen(customer, (answer) => {
        const service = typeof answer?.pressed === 'number' ? SERVICES[answer.pressed] : undefined;
        if (!service || customer.gone || stylist.gone) return;
        if (service.beard && customer.female) return customer.tellCliloc(1010639, stylist); // You cannot place facial hair on a woman!
        if (balanceOf(customer) < service.price) return cannotAfford(stylist, customer);
        if (service.change === 'colour') {
          return chooseColour(customer, service.colours ?? 'regular', (hue) => {
            if (hue === undefined) return decided(stylist, customer);
            const { hair, beard } = hairOf(customer);
            if (!((service.hair && hair) || (service.facial && beard)))
              return customer.tellCliloc(502623, stylist); // You cannot use this. You have no hair to dye.
            if (!payFromBank(customer, service.price)) return cannotAfford(stylist, customer);
            setColour(customer, hue, {
              hair: service.hair === true,
              beard: service.facial === true,
            });
          });
        }
        const beard = service.change === 'beard style';
        chooseStyle(customer, beard, (graphic) => {
          if (graphic === undefined) return decided(stylist, customer);
          const now = hairOf(customer)[beard ? 'beard' : 'hair']?.graphic ?? 0;
          // What they have already: nothing changes, and nothing is paid.
          if (graphic === now) return;
          if (!payFromBank(customer, service.price)) return cannotAfford(stylist, customer);
          setStyle(customer, beard ? 'beard' : 'hair', graphic);
          engine.announce('hair.styled', {
            who: engine.describe(customer),
            by: engine.describe(stylist),
            graphic,
            beard,
            price: service.price,
          });
        });
      });
    }

    const isStylist = (who: Being): boolean => !who.isPlayer && who.kind === 'customhairstylist';

    // "Vendor buy" to a stylist (or "<name> buy"): its window of services.
    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.toLowerCase();
      const buying = keywords.includes(0x3c) || /\bvendor buy\b/.test(said) || /\bbuy\b/.test(said);
      if (!buying) return;
      const stylist = speaker
        .nearby(12)
        .find(
          (one) =>
            isStylist(one) &&
            (/\bvendor buy\b/.test(said) ||
              keywords.includes(0x3c) ||
              said.startsWith(`${one.name.split(' ')[0]?.toLowerCase()} `)),
        );
      if (stylist) offer(stylist, speaker);
    });

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!isStylist(target) || viewer.dead) return [];
      return [{ cliloc: 3006103, range: 12, run: () => offer(target, viewer) }]; // Buy
    }

    provide('hair-stylists', {
      hairOf,
      setStyle,
      setColour,
      chooseColour,
      chooseStyle,
      offer,
      menu,
    } satisfies HairStylists);
  },
  'Hair stylists, hair dye and hair restyling deeds: new styles of hair and beard, and new colours, for gold.',
);
