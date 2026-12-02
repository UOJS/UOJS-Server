import { item, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews } from '../_ui/index.ts';
import type { Disguises } from '../magic/disguises.ts';
import type { NpcGuilds } from '../people/npc-guilds.ts';
import type { Tribes } from '../creatures/tribes.ts';

/**
 * A thief's disguise kit, a pre-AOS item: sold by a thief guildmaster to the
 * guild's own for seven hundred gold (game/people/npc-guilds.ts), and
 * used from the pack by a member of the Thieves' Guild alone (501702).
 *
 * It opens the "THIEF DISGUISE KIT" window: a page of hairstyles (short,
 * pageboy, long, receding, ponytail, two tails, mohawk, topknot, or none)
 * and, for a man, one of beards (vandyke, moustache, two short beards, two
 * long ones, or none), each with its picture. One chosen and applied
 * disguises them for two hours of play: another name, and that hairstyle or
 * beard, which the disguises system (game/magic/disguises.ts) keeps and
 * takes off again. The window comes back after each, for the other to be
 * chosen too; Okay closes it ("Disguises wear off after 2 hours." once one
 * is applied, "You're looking good." if none was).
 *
 * Not while Incognito is on them (501704), while they carry a faction's
 * sigil (1010465), in a necromancer's or an arcanist's form or a ninja's
 * animal form (1061634), in savage paint (1040002), or polymorphed or in
 * any other body than their own (501705); each is looked at again as the
 * disguise is applied. A woman has no beard page, and is offered no
 * receding hair; whoever is not human is offered only what their race may
 * wear (no hair at all), the kit's styles being a human's.
 */

/** One of the window's choices: the hair's graphic (0 for none), its picture and where the picture sits, and its name in the client's words. */
interface Entry {
  graphic: number;
  gump: number;
  offsetY: number;
  cliloc: number;
}
const HAIR: readonly (Entry | null)[] = [
  { graphic: 0x203b, gump: 50700, offsetY: 5, cliloc: 1011052 }, // Short
  { graphic: 0x2045, gump: 60710, offsetY: 3, cliloc: 1011047 }, // Pageboy
  { graphic: 0x203c, gump: 60708, offsetY: -5, cliloc: 1011053 }, // Long
  { graphic: 0x2048, gump: 60901, offsetY: 5, cliloc: 1011048 }, // Receding
  { graphic: 0x203d, gump: 60702, offsetY: -5, cliloc: 1011054 }, // Ponytail
  { graphic: 0x2049, gump: 60707, offsetY: -5, cliloc: 1011049 }, // 2-tails
  { graphic: 0x2044, gump: 50703, offsetY: 5, cliloc: 1011055 }, // Mohawk
  { graphic: 0x204a, gump: 60713, offsetY: 10, cliloc: 1011050 }, // Topknot
  null,
  { graphic: 0, gump: 0, offsetY: 0, cliloc: 1011051 }, // None
];
const BEARDS: readonly (Entry | null)[] = [
  { graphic: 0x204d, gump: 50906, offsetY: 0, cliloc: 1011401 }, // Vandyke
  { graphic: 0x2041, gump: 50808, offsetY: -2, cliloc: 1011062 }, // Mustache
  { graphic: 0x203f, gump: 50802, offsetY: 0, cliloc: 1011060 }, // Short beard
  { graphic: 0x204c, gump: 50905, offsetY: -10, cliloc: 1011061 }, // Long beard
  { graphic: 0x204b, gump: 50904, offsetY: 0, cliloc: 1011060 }, // Short beard
  { graphic: 0x203e, gump: 50801, offsetY: -10, cliloc: 1011061 }, // Long beard
  null,
  { graphic: 0, gump: 0, offsetY: 0, cliloc: 1011051 }, // None
];
const RECEDING = 0x2048;
/** The bodies people have of their own: a human's, an elf's and a gargoyle's, men's and women's. */
const OWN_BODIES = new Set([400, 401, 605, 606, 666, 667]);

/** Whether someone carries a faction's sigil anywhere in their pack. */
function carriesSigil(who: Being): boolean {
  const within = (container: Thing): boolean =>
    container
      .contents()
      .some(
        (thing) =>
          thing.kind === 'faction sigil' ||
          thing.kind === 'vvv sigil' ||
          (thing.isContainer && within(thing)),
      );
  return who.pack !== undefined && within(who.pack);
}

/** Whether someone may use the kit now; they are told why not. */
function mayUse(kit: Thing, by: Being): boolean {
  const engine = by.engine;
  const disguise = engine.service<Disguises>('disguises')?.kind(by);
  const form =
    engine.service<{ formOf(who: Being): string | undefined }>('transformations')?.formOf(by) ??
    engine.service<{ formOf(who: Being): string | undefined }>('moves')?.formOf(by);
  let no: number | undefined;
  if (!by.pack || !kit.isWithin(by.pack))
    no = 1042001; // That must be in your pack for you to use it.
  else if (engine.service<NpcGuilds>('npc-guilds')?.guildOf(by) !== 'thief guildmaster')
    no = 501702; // Only Members of the thieves guild are trained to use this item.
  else if (disguise === 'incognito')
    no = 501704; // You cannot disguise yourself while incognitoed.
  else if (carriesSigil(by))
    no = 1010465; // You cannot disguise yourself while holding a sigil
  else if (form !== undefined)
    no = 1061634; // You cannot disguise yourself while in that form.
  else if (engine.service<Tribes>('tribes')?.painted(by))
    no = 1040002; // You cannot disguise yourself while wearing body paint
  else if (disguise === 'polymorph' || !OWN_BODIES.has(by.body)) no = 501705; // You cannot disguise yourself while polymorphed.
  if (no === undefined) return true;
  by.tellCliloc(no);
  return false;
}

/** Whether the kit's choice fits who would wear it: a human's styles, a man's receding hair and beards. */
function fits(by: Being, entry: Entry, beard: boolean): boolean {
  if (entry.graphic === 0) return true;
  if (by.race !== 'human') return false;
  if (beard) return !by.female;
  return !(by.female && entry.graphic === RECEDING);
}

/** What the kit's window shows: whether a beard page is offered, and which of each page's choices fit who would wear them. */
interface KitView {
  /** A man of the human race: both pages. */
  beards: boolean;
  /** The hair's choices that fit them, and the beards' (by their place in the lists). */
  hair: readonly boolean[];
  beard: readonly boolean[];
}

const viewOf = (by: Being): KitView => ({
  beards: !by.female && by.race === 'human',
  hair: HAIR.map((entry) => entry !== null && fits(by, entry, false)),
  beard: BEARDS.map((entry) => entry !== null && fits(by, entry, true)),
});

/** The window, opening on the hair's page or the beards'. Okay and Apply; each choice a round button by its page and place. */
function kitSheet(view: KitView, startAtHair: boolean): Sheet<'okay' | 'apply'> {
  // Laid out as the client's own, from its top left corner (100, 10).
  const sheet = new Sheet<'okay' | 'apply'>({ width: 400, height: 385, frame: 2600, at: [150, 60] })
    .cliloc(0, 15, 400, 35, 1011045) // <center>THIEF DISGUISE KIT</center>
    .button(40, 343, 'okay', [4005, 4007])
    .cliloc(72, 345, 90, 35, 1011036) // OKAY
    .button(157, 343, 'apply', [4005, 4007])
    .cliloc(189, 345, 90, 35, 1011046); // APPLY
  const draw = (
    beard: boolean,
    page: number,
    next: number | undefined,
    nextCliloc: number,
  ): void => {
    sheet.page(page);
    if (next !== undefined)
      sheet
        .turn(55, 310, next, beard ? [252, 253] : [250, 251])
        .cliloc(80, 310, 150, 35, nextCliloc);
    const fitting = beard ? view.beard : view.hair;
    (beard ? BEARDS : HAIR).forEach((entry, i) => {
      if (!entry || !fitting[i]) return;
      const x = (i % 2) * 205;
      const y = Math.floor(i / 2) * 55;
      if (entry.gump !== 0)
        sheet
          .panel(120 + x, 50 + y, 50, 50, 2620)
          .picture(53 + x, 5 + y + entry.offsetY, entry.gump);
      sheet
        .cliloc(40 + x, 62 + y, 80, 35, entry.cliloc)
        .radio(18 + x, 63 + y, `${beard ? 'beard' : 'hair'} ${i}`, { art: [208, 209] });
    });
  };
  if (!view.beards) draw(false, 1, undefined, 0);
  else if (startAtHair) {
    draw(false, 1, 2, 1011056);
    draw(true, 2, 1, 1011059);
  } else {
    draw(true, 1, 2, 1011059);
    draw(false, 2, 1, 1011056);
  }
  return sheet;
}

function open(kit: Thing, by: Being, startAtHair: boolean, used: boolean): void {
  kitSheet(viewOf(by), startAtHair).showThen(by, (answer) => {
    if (!answer || answer.pressed === 'okay') {
      if (answer) by.tellCliloc(used ? 501706 : 501707); // Disguises wear off after 2 hours. / You're looking good.
      return;
    }
    const picked = answer.checked.find((id) => id.startsWith('hair ') || id.startsWith('beard '));
    if (!picked) return;
    const beard = picked.startsWith('beard ');
    const entry = (beard ? BEARDS : HAIR)[Number(picked.slice(beard ? 6 : 5))];
    if (!entry || !fits(by, entry, beard) || by.dead || !kit.exists || !mayUse(kit, by)) return;
    by.engine
      .service<Disguises>('disguises')
      ?.disguiseWithKit(by, beard ? { beard: entry.graphic } : { hair: entry.graphic });
    open(kit, by, !beard, true);
  });
}

/** Every choice fits a man; a woman has no receding hair and no beards. */
const MAN: KitView = {
  beards: true,
  hair: HAIR.map((e) => e !== null),
  beard: BEARDS.map((e) => e !== null),
};
const WOMAN: KitView = {
  beards: false,
  hair: HAIR.map((e) => e !== null && e.graphic !== RECEDING),
  beard: BEARDS.map(() => false),
};

previews(
  'thief disguise kit',
  {
    "a man's, the hair first": () => kitSheet(MAN, true),
    "a man's, the beards first": () => kitSheet(MAN, false),
    "a woman's": () => kitSheet(WOMAN, true),
    'not human: only none': () =>
      kitSheet({ beards: false, hair: HAIR.map((e) => e?.graphic === 0), beard: [] }, true),
  },
  {
    description: "A thief's disguise kit, used from the pack by a member of the Thieves' Guild.",
    file: import.meta.url,
  },
);

export default item('disguise kit', {
  name: 'disguise kit',
  graphic: 0x0e05,
  everyOne: true,
  onLook: () => ({ cliloc: 1041078 }), // a disguise kit
  onUse(kit, by) {
    if (mayUse(kit, by)) open(kit, by, true, false);
  },
});
