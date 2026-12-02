import {
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import type { Addons } from '../../housing/addons.ts';
import type { Houses } from '../../housing/houses.ts';
import {
  Sheet,
  classicConfirm,
  facingDialog,
  optionMenu,
  pictureWindow,
  previews,
  windowKind,
  type Facing,
} from '../../_ui/index.ts';
import {
  GEAR_CHANCE,
  GEAR_DROPPERS,
  HERITAGE_ADDON,
  HERITAGE_CHOICES,
  HOLDS,
  TRACK,
  TRACKS,
  type HeritageAddon,
  type HeritageChoice,
  type HeritageFacing,
  type Rarity,
} from './_data.ts';

/**
 * The heritage items, from Mondain's Legacy on (_data.ts lists and dates
 * them; game/features/heritage-items/items.ts makes them):
 *
 * - The Heritage Token, used from the pack (1062334 otherwise), opens the
 *   collection's window, "Choose your item from the following pages"
 *   (1075576), seven pages of the sixty-seven choices, each its picture,
 *   its name and its words when the pointer rests on it. One chosen asks
 *   "Click "OKAY" to redeem the following promotional item:" (1070972) with
 *   its name; OKAY makes it (all three bone pieces, the three portraits, the
 *   five pixies) in the pack, or the bank where the pack is full, and the
 *   token goes; CANCEL goes back to the window.
 * - The decorations' deeds are blessed and used from the pack: one that may
 *   face more than one way asks which (the ladder's four castle ways, whose
 *   top rests on the keep's or castle's roof, and its four plain ones), and
 *   then where. Each piece must stand in a house its user owns or co-owns,
 *   as every add-on must (game/housing/addons.ts); chopped by its house's owner or whoever
 *   placed it, it goes back to its deed (500461), as it does when its house
 *   comes down. One that faces more than one way is turned by a co-owner's
 *   interior decorator (game/housing/interior-decorator.ts) to its next way of as many
 *   pieces, about the tile it was aimed at, keeping what it holds and does,
 *   if that way fits there.
 * - What they do: the bone throne and couch creak and the bed of nails
 *   groans (a woman's or a man's) under whoever steps on them, and the bed
 *   leaves blood where they shift on it, five seconds long; the creepy
 *   portrait's eyes follow, rising as someone comes within two tiles and
 *   falling as they leave; the haunted mirror shows a face (0x551 to 0x553)
 *   as someone comes within two; the disturbing portrait changes its face
 *   and the unsettling one turns, every three minutes; the portraits and
 *   the pixies make their sounds used from two paces (1019045 from further);
 *   the guillotine and the iron maiden, used from two paces, now and then
 *   take whoever used them in, bloodily, for 7 to 25 of harm ("Hmm... you
 *   suspect that if you used this again, it might hurt.", 501777); the apple
 *   and peach trees bear one to four fruit five minutes after they are
 *   placed and half an hour after they are picked bare (501016; 501017 with
 *   none left; 501015 with no room); the wall torch is lit and put out
 *   (0x3BE); the curtains are drawn and opened from a pace, and dyed with a
 *   dye tub piece by piece by whoever may redeed them.
 * - What holds things, opened by its house's owners and whoever placed it:
 *   the boiling cauldron and the vanity; the Fountain of Life, which takes
 *   only bandages (1075209) and enhances them, ten charges' worth, its
 *   charges filling again each day ("~1_val~ charges remaining", 1075217,
 *   kept on its deed); and the sacrificial altar, open to all, a trash
 *   barrel that empties three minutes after the last thing dropped in
 *   (1010442), or at once with fifty things in it (501478), with flame and
 *   a roar. From High Seas what it destroys counts for Clean Up Britannia
 *   (game/features/cleanup-britannia/index.ts).
 * - The Rose of Trinsic grows a petal every four hours (its first a minute
 *   after it is made), ten at most; used from two paces it gives them all.
 *   A petal eaten from the pack (1042038 otherwise) gives five strength for
 *   five minutes (1062927 while it lasts).
 * - The Tapestry of Sosaria, used from two paces, shows its picture.
 * - Dawn's Music Box plays its songs (1075130, "Choose a track to play"; Stop
 *   Song, 1075207) to whoever uses it from the pack, or locked down in a
 *   house they may enter (1061856, 502436), turning as it plays; its
 *   tooltip counts its common, uncommon and rare tracks (1075234 to
 *   1075236). A gear used on it adds its song (1071961; 1071962 if it has
 *   it; 1071964 on anything else). Golems, betrayers and juggernauts leave a
 *   gear one time in twenty: common three times in four, else uncommon; a
 *   paragon's is rare.
 * - The fireworks wand: a charge a firework (502615), none left 502412.
 *
 * Told: `heritage-items.redeemed` (the character, `choice`, `kinds`), `heritage-items.placed`
 * (`deed`, `house`), `house.addon.redeeded`. Read in `/v1/world`'s `heritageItems`.
 * Staff: POST /api/world/heritage-items gives a player a Heritage Token.
 *
 * Not followed: the music box's "playing a track while one plays stops it"
 * (here the new one plays); the fireworks' rising streak (only the burst is seen here); and the
 * Hearth of the Home Fire's own light (its flames are as the client shows
 * them).
 */

export interface HeritageItems {
  /** A Heritage Token used: its window. */
  useToken(token: Thing, by: Being): void;
  /** A choice of the collection made from a token, by its place in the list: what was made, the token gone; nothing if it could not be. */
  redeem(token: Thing, by: Being, choice: number): Thing[] | undefined;
  /** A decoration's deed used: which way, then where. */
  useDeed(deed: Thing, by: Being): void;
  /** Places a decoration from its deed, facing a way (by its place in its list), at a spot: its pieces, or nothing (said why). */
  placeAt(deed: Thing, by: Being, facing: number, at: Spot): Thing[] | undefined;
  /** The interior decorator's Turn: a placed decoration stands its next way. Nothing if it is no piece of these; false (said why) if it may not. */
  turn(piece: Thing, by: Being): boolean | undefined;
  usePiece(piece: Thing, by: Being): void;
  stepped(piece: Thing, who: Being): void;
  receive(piece: Thing, given: Thing, by: Being): boolean | undefined;
  pieceTooltip(piece: Thing): TooltipLine[];
  chopped(by: Being, piece: Thing): void;
  falling(pieces: readonly Thing[], by: number): Record<string, unknown> | undefined;
  /** A dye tub used on a placed piece: true if dyed, false if refused, nothing if it is no piece of these. */
  dyePlaced(thing: Thing, by: Being, hue: number): boolean | undefined;
  /** Keeps a Rose of Trinsic growing. */
  track(rose: Thing): void;
  pickPetals(rose: Thing, by: Being): void;
  eatPetal(petal: Thing, by: Being): void;
  viewTapestry(tapestry: Thing, by: Being): void;
  fillMusicBox(box: Thing): void;
  musicBoxTooltip(box: Thing): TooltipLine[];
  useMusicBox(box: Thing, by: Being): void;
  /** Plays one of a music box's songs, by the client's music number, or stops it with none. */
  play(box: Thing, by: Being, music: number | undefined): void;
  setGearTrack(gear: Thing, rarity?: Rarity): void;
  useGear(gear: Thing, by: Being): void;
  /** Puts a gear's song into a box: false if it had it already. */
  addSong(gear: Thing, box: Thing, by: Being): boolean;
  launch(wand: Thing, by: Being): void;
  /** For the panel: the collection's choices, how many tokens have been redeemed, the decorations placed that do something, the roses growing. */
  status(): HeritageStatus;
}

export interface HeritageStatus {
  choices: number;
  redeemed: number;
  placed: number;
  roses: number;
}

const TOKEN_WINDOW = windowKind(0x1a01, import.meta.url, 'the Heritage Token');
const CONFIRM_WINDOW = windowKind(0x1a02, import.meta.url, 'a heritage item redeemed');
const MUSIC_WINDOW = windowKind(0x1a03, import.meta.url, "Dawn's Music Box");
const TAPESTRY_WINDOW = windowKind(0x1a04, import.meta.url, 'the Tapestry of Sosaria');
const FACING_WINDOW = windowKind(0x7f40, import.meta.url, "a heritage decoration's facing");

// ---- the windows ---------------------------------------------------------------------------

/** What the token's window answers with: a choice, by its place in the collection, or CANCEL. */
type TokenPress = { choice: number } | 'cancel';

/**
 * The Heritage Token's window, as the game sends it: 520 by 404 on the
 * standard frame, three dark bands under a see-through patch, CANCEL, "Choose
 * your item from the following pages" (1075576), and the choices ten to a
 * page the client turns (Back and Next), each a button with its picture, its
 * name and its words when the pointer rests on it.
 */
function tokenSheet(choices: readonly HeritageChoice[]): Sheet<TokenPress> {
  const sheet = new Sheet<TokenPress>({
    width: 520,
    height: 404,
    frame: 0x13be,
    at: [60, 36],
    kind: TOKEN_WINDOW,
  })
    .tiled(10, 10, 500, 20, 0xa40)
    .tiled(10, 40, 500, 324, 0xa40)
    .tiled(10, 374, 500, 20, 0xa40)
    .alpha(10, 10, 500, 384)
    .button(10, 374, 'cancel', [0xfb1, 0xfb2])
    .cliloc(45, 376, 450, 20, 1060051, 0x7fff) // CANCEL
    .cliloc(14, 12, 500, 20, 1075576, 0x7fff); // Choose your item from the following pages
  const pages = Math.ceil(choices.length / 10);
  choices.forEach((choice, i) => {
    const [page, pos] = [Math.floor(i / 10) + 1, i % 10];
    if (pos === 0) {
      sheet.page(page);
      if (page > 1)
        sheet.turn(300, 374, page - 1, [0xfae, 0xfb0]).cliloc(340, 376, 60, 20, 1011393, 0x7fff); // Back
      if (page < pages)
        sheet.turn(400, 374, page + 1, [0xfa5, 0xfa7]).cliloc(440, 376, 60, 20, 1043353, 0x7fff); // Next
    }
    const x = pos % 2 === 0 ? 14 : 264;
    const y = Math.floor(pos / 2) * 64 + 44;
    sheet
      .button(x, y, { choice: i }, [0x918, 0x919], { tooltip: choice.tooltip })
      .item(x + choice.at[0], y + choice.at[1], choice.art, choice.hue ? { hue: choice.hue } : {})
      .cliloc(x + 84, y, 250, 60, choice.cliloc, 0x7fff);
  });
  return sheet;
}

/** The token's question before a choice is made: "Click "OKAY" to redeem the following:" (1070972) and its name. */
const redeemSheet = (choice: HeritageChoice) =>
  classicConfirm({
    width: 291,
    height: 99,
    frame: 0x13be,
    at: [60, 36],
    kind: CONFIRM_WINDOW,
    parts: [
      { x: 5, y: 6, tiled: 0xa40, width: 280, height: 20 },
      { x: 9, y: 8, cliloc: 1070972, width: 280, height: 20, color: 0x7fff },
      { x: 5, y: 31, tiled: 0xa40, width: 280, height: 40 },
      { x: 9, y: 35, cliloc: choice.cliloc, width: 272, height: 40, color: 0x7fff },
      { x: 180, y: 73, agree: true, art: [0xfb7, 0xfb8] },
      { x: 215, y: 75, cliloc: 1011036, width: 100, height: 20, color: 0x7fff }, // OKAY
      { x: 5, y: 73, agree: false, art: [0xfb1, 0xfb2] },
      { x: 40, y: 75, cliloc: 1060051, width: 100, height: 20, color: 0x7fff }, // CANCEL
    ],
  });

/**
 * The client's words for a way where it is one word (South, East); its name
 * otherwise, the same words measured, so that "South (Castle)" is given the
 * room it takes.
 */
const facingWords = (facing: HeritageFacing) =>
  facing.words !== undefined && !facing.name.includes(' ') ? { cliloc: facing.words } : facing.name;

/**
 * Which way a decoration is to face, its ways by their place in its list:
 * each with its picture where it is a thing of one piece, the rest (a
 * statue of three, the ladder's eight) as words alone.
 */
function facingSheet(type: HeritageAddon) {
  const pictured = type.facings.length <= 4 && type.facings.every((one) => one.parts.length === 1);
  return facingDialog<number>({
    kind: FACING_WINDOW,
    title: { cliloc: type.cliloc },
    text: 'Which way should it face?',
    facings: type.facings.map((facing, i): Facing<number> => ({
      value: i,
      label: facingWords(facing),
      ...(pictured && facing.parts[0] ? { item: { graphic: facing.parts[0].look } } : {}),
    })),
  });
}

/** The Tapestry of Sosaria's picture, alone. */
const tapestrySheet = () =>
  pictureWindow({ picture: 0x2c95, width: 300, height: 300, at: [50, 50], kind: TAPESTRY_WINDOW });

/** What the music box's window answers with: a song, by the client's music number, Stop Song, or CANCEL. */
type SongPress = { music: number } | 'stop' | 'cancel';

/**
 * Dawn's Music Box's window, as the game sends it: 273 by 324 on the
 * standard frame, three dark bands under a see-through patch, CANCEL, "Choose
 * a track to play" (1075130), and its songs ten to a page the client turns,
 * with Stop Song (1075207) after the last.
 */
function musicSheet(tracks: readonly number[]): Sheet<SongPress> {
  return optionMenu<SongPress, SongPress>({
    kind: MUSIC_WINDOW,
    title: 1075130, // Choose a track to play
    cancel: { value: 'cancel' },
    perPage: 10,
    options: [
      ...tracks.map((music) => ({
        value: { music } as SongPress,
        label: { cliloc: TRACK.get(music)?.[1] ?? 1075207 },
      })),
      { value: 'stop', label: { cliloc: 1075207 } }, // Stop Song
    ],
  });
}

const deedOf = (deed: string): HeritageAddon => HERITAGE_ADDON.get(deed)!;
previews(
  'heritage token',
  {
    'the collection': {
      draw: () => tokenSheet(HERITAGE_CHOICES),
      leads: (pressed) =>
        typeof pressed === 'object'
          ? { window: 'heritage redeem', preview: 'a choice' }
          : undefined,
    },
  },
  {
    description:
      "A Heritage Token used from the pack, from Mondain's Legacy: the collection over the pages the client turns.",
    file: import.meta.url,
  },
);
previews(
  'heritage redeem',
  {
    'a choice': {
      draw: () => redeemSheet(HERITAGE_CHOICES[2]!),
      leads: { false: { window: 'heritage token', preview: 'the collection' } },
    },
  },
  {
    description:
      'A choice of the Heritage Token asked once more: OKAY redeems it, CANCEL goes back.',
    file: import.meta.url,
  },
);
previews(
  'heritage facing',
  {
    'south or east': () => facingSheet(deedOf('stone statue deed')),
    'the ladder, eight ways': () => facingSheet(deedOf('house ladder deed')),
  },
  {
    description:
      "A heritage decoration's deed that may face more than one way, used from the pack.",
    file: import.meta.url,
  },
);
previews(
  'tapestry of sosaria',
  { picture: () => tapestrySheet() },
  { description: 'The Tapestry of Sosaria, used from two paces.', file: import.meta.url },
);
previews(
  'dawns music box',
  {
    'four songs': () => musicSheet(TRACKS.slice(0, 4).map(([music]) => music)),
    'two pages': () => musicSheet(TRACKS.slice(0, 12).map(([music]) => music)),
    'no songs': () => musicSheet([]),
  },
  {
    description: "Dawn's Music Box, from the pack or locked down: its songs, and Stop Song.",
    file: import.meta.url,
  },
);
const PETAL_SECONDS = 4 * 3600;
const PETALS_MOST = 10;
const MINUTE = 60;
const DAY = 86_400;
const BLOOD = [0x122c, 0x122d, 0x122e, 0x122f] as const;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

export default system(
  'heritage-items',
  ({ engine, shard, store, provide, use, forbid, every, after, onDeath, onLogin }) => {
    const addons = (): Addons | undefined => use<Addons>('addons');
    const houses = (): Houses | undefined => use<Houses>('houses');
    const ml = (): boolean => engine.era.atLeast('ml');
    // A clock of milliseconds that runs on across restarts, as the game's own does.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;

    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const spotOf = (thing: Thing): Required<Spot> | undefined =>
      thing.spot && thing.map !== undefined
        ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
        : undefined;
    /** How far someone is from a thing: lying about, or carried (by them, nothing). */
    const reach = (thing: Thing, by: Being): number => {
      if (thing.holder?.is(by)) return 0;
      // One kept in a chest on the floor is as far as the chest.
      let outer = thing;
      while (outer.container) outer = outer.container;
      const at = spotOf(outer);
      return at && at.map === by.map ? by.distanceTo(at) : Infinity;
    };
    /** Whoever counts as being there: a player, or staff who are not hidden. */
    const counts = (who: Being): boolean =>
      !who.dead && (who.isPlayer || who.isStaff) && !(who.isStaff && who.hidden);

    // ---- the decorations' heads, kept doing -----------------------------------------------

    const typeOf = (piece: Thing): HeritageAddon | undefined =>
      HERITAGE_ADDON.get(String(piece.data['heritageAddon'] ?? ''));
    const headOf = (piece: Thing): Thing | undefined => {
      if (!typeOf(piece)) return undefined;
      return addons()?.piecesOf(piece)[0] ?? piece;
    };
    const kept = (): number[] => store.get<number[]>('heads') ?? [];
    const keep = (head: Thing): void => {
      if (!kept().includes(head.serial)) store.set('heads', [...kept(), head.serial]);
    };
    const forget = (head: Thing): void => {
      near.delete(head.serial);
      store.set(
        'heads',
        kept().filter((serial) => serial !== head.serial),
      );
    };
    const heads = (): Thing[] => {
      const found: Thing[] = [];
      const left: number[] = [];
      for (const serial of kept()) {
        const head = shard.thing(serial);
        if (!head?.exists || !typeOf(head)) continue;
        found.push(head);
        left.push(serial);
      }
      if (left.length !== kept().length) store.set('heads', left);
      return found;
    };
    /** Its house's owners and co-owners (to redeed it, its owner alone), whoever placed it, and staff. */
    const ownerOrPlacer = (piece: Thing, by: Being, redeed = false): boolean => {
      if (by.isStaff) return true;
      const house = engine.houseOf(piece)?.serial ?? houseAt(piece);
      const own = redeed ? houses()?.owns(by, house ?? -1) : houses()?.coOwns(by, house ?? -1);
      return (house !== undefined && own === true) || addons()?.placedBy(piece) === by.serial;
    };
    const houseAt = (piece: Thing): number | undefined => {
      const at = spotOf(piece);
      return at ? engine.houseAt(at)?.serial : undefined;
    };

    // ---- the token --------------------------------------------------------------------------

    function useToken(token: Thing, by: Being): void {
      if (!ml()) return;
      if (!inPack(token, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      tokenSheet(HERITAGE_CHOICES).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (typeof pressed !== 'object') return;
        const choice = HERITAGE_CHOICES[pressed.choice];
        if (!choice || !token.exists) return;
        if (!inPack(token, by)) return by.tellCliloc(1062334);
        confirm(token, by, pressed.choice, choice);
      });
    }

    function confirm(token: Thing, by: Being, index: number, choice: HeritageChoice): void {
      redeemSheet(choice).showThen(by, (answer) => {
        if (!token.exists) return;
        if (!inPack(token, by)) return by.tellCliloc(1062334);
        if (answer?.pressed === true) redeem(token, by, index);
        else if (answer?.pressed === false) useToken(token, by);
      });
    }

    function redeem(token: Thing, by: Being, index: number): Thing[] | undefined {
      const choice = HERITAGE_CHOICES[index];
      if (!choice || !ml() || !token.exists || !inPack(token, by)) return undefined;
      const made: Thing[] = [];
      for (const kind of choice.kinds) {
        const into = by.pack?.fits(0x14f0, 1) ? by.pack : by.bankBox;
        const one = into?.add(kind, 1, { apart: true });
        if (!one) {
          for (const done of made) done.remove();
          by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
          return undefined;
        }
        made.push(one);
      }
      token.remove();
      store.set('redeemed', (store.get<number>('redeemed') ?? 0) + 1);
      engine.announce('heritage-items.redeemed', {
        ...engine.describe(by),
        choice: index,
        kinds: [...choice.kinds],
      });
      return made;
    }

    // ---- the decorations' deeds -------------------------------------------------------------

    function useDeed(deed: Thing, by: Being): void {
      const type = HERITAGE_ADDON.get(deed.kind ?? '');
      if (!type || !ml()) return;
      if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const go = (facing: number): void => {
        if (!deed.exists || !inPack(deed, by)) return;
        by.pickThen(
          (picked) => {
            const spot = picked?.spot;
            if (spot) placeAt(deed, by, facing, spot);
          },
          undefined,
          { ground: true },
        );
      };
      if (type.facings.length === 1) return go(0);
      facingSheet(type).showThen(by, (answer) => {
        const chosen = answer?.pressed;
        if (chosen !== undefined && type.facings[chosen]) go(chosen);
      });
    }

    function placeAt(deed: Thing, by: Being, index: number, spot: Spot): Thing[] | undefined {
      const type = HERITAGE_ADDON.get(deed.kind ?? '');
      const facing: HeritageFacing | undefined = type?.facings[index];
      if (!type || !facing || !deed.exists) return undefined;
      if (!inPack(deed, by)) return void by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
      let house: number | undefined;
      const seen = new Set<string>();
      for (const part of facing.parts) {
        const at = { map: by.map, x: spot.x + part.dx, y: spot.y + part.dy, z: z + (part.dz ?? 0) };
        const key = `${part.dx},${part.dy},${part.aloft ? part.dz : 0}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (part.aloft) {
          // The top of a castle ladder rests on the keep's roof: in the same house, no more.
          if (engine.houseAt(at)?.serial !== house) return void by.tellCliloc(500269); // You cannot build that there.
          continue;
        }
        const fit = addons()?.fitProblem(by, { ...at, z }, undefined, 0, true);
        if (!fit) return undefined;
        if ('problem' in fit) return void by.tellCliloc(fit.problem);
        if (house !== undefined && fit.house !== house) return void by.tellCliloc(500269);
        house = fit.house;
      }
      if (house === undefined) return undefined;
      const holds = type.way !== undefined && HOLDS.has(type.way);
      const made: Thing[] = [];
      facing.parts.forEach((part, i) => {
        const at = { map: by.map, x: spot.x + part.dx, y: spot.y + part.dy, z: z + (part.dz ?? 0) };
        const thing = shard.create(i === 0 && holds ? 'heritage holder' : 'heritage piece', at);
        if (!thing) return;
        thing.place(at);
        if (thing.graphic !== part.look) engine.setGraphic(thing, part.look);
        thing.set('cliloc', facing.named ?? type.cliloc);
        thing.set('heritageAddon', type.deed);
        if (part.other !== undefined) thing.set('other', part.other);
        made.push(thing);
      });
      if (made.length !== facing.parts.length) {
        for (const done of made) done.remove();
        return void by.tellCliloc(500269);
      }
      const head = made[0]!;
      head.set('facing', index);
      if (type.way === 'fountain of life') {
        head.set('charges', Math.min(10, Number(deed.data['charges'] ?? 10)));
        head.set('rechargeAt', clock() + DAY * 1000);
      }
      if (type.way === 'fruit tree') {
        head.set('fruits', 0);
        head.set('fruitAt', clock() + 5 * MINUTE * 1000);
      }
      if (type.way === 'disturbing portrait' || type.way === 'unsettling portrait')
        head.set('changeAt', clock() + 3 * MINUTE * 1000);
      // The altar is a trash barrel: what goes in is valued for Clean Up Britannia (game/features/cleanup-britannia/index.ts).
      if (type.way === 'sacrificial altar') head.set('trash', true);
      addons()?.adopt(made, type.deed, house, by, { answers: 'heritage-items' });
      deed.remove();
      if (type.way) keep(head);
      engine.announce('heritage-items.placed', { ...engine.describe(by), deed: type.deed, house });
      return made;
    }

    /**
     * The interior decorator's Turn on a placed decoration (game/housing/interior-decorator.ts):
     * it stands again its next way of as many pieces, about where it was aimed,
     * keeping what it holds and does; nothing if it is no decoration of these,
     * false (said why) if it has no other way or that way will not fit.
     */
    function turn(piece: Thing, by: Being): boolean | undefined {
      const head = headOf(piece);
      const type = head && typeOf(head);
      const at = head && spotOf(head);
      if (!head || !type || !at) return undefined;
      const index = Number(head.data['facing'] ?? 0);
      const facing = type.facings[index];
      const pieces = addons()?.piecesOf(head) ?? [head];
      if (!facing || pieces.length !== facing.parts.length) return undefined;
      // The next way of as many pieces: a castle ladder turns among the castle ladders.
      let next: number | undefined;
      for (let step = 1; step < type.facings.length; step++) {
        const j = (index + step) % type.facings.length;
        if (type.facings[j]!.parts.length === facing.parts.length) {
          next = j;
          break;
        }
      }
      const to = next !== undefined ? type.facings[next] : undefined;
      if (next === undefined || !to) {
        by.tellCliloc(1042273); // You cannot turn that.
        return false;
      }
      const first = facing.parts[0]!;
      const origin = { x: at.x - first.dx, y: at.y - first.dy, z: at.z - (first.dz ?? 0) };
      const house = engine.houseAt(at)?.serial;
      const ours = new Set(pieces.map((one) => `${one.spot?.x},${one.spot?.y}`));
      const spots = to.parts.map((part) => ({
        map: at.map,
        x: origin.x + part.dx,
        y: origin.y + part.dy,
        z: origin.z + (part.dz ?? 0),
      }));
      for (const [i, spot] of spots.entries()) {
        if (engine.houseAt(spot)?.serial !== house) {
          by.tellCliloc(500269); // You cannot build that there.
          return false;
        }
        // Where a piece of its own stands it may stand again; elsewhere by the add-ons' rules.
        if (to.parts[i]!.aloft || ours.has(`${spot.x},${spot.y}`)) continue;
        const fit = addons()?.fitProblem(by, { ...spot, z: origin.z }, undefined, 0, true);
        if (!fit || 'problem' in fit) {
          by.tellCliloc(fit && 'problem' in fit ? fit.problem : 500269);
          return false;
        }
      }
      pieces.forEach((one, i) => {
        const part = to.parts[i]!;
        one.place(spots[i]!);
        if (one.graphic !== part.look) engine.setGraphic(one, part.look);
        one.set('other', part.other);
        one.set('cliloc', to.named ?? type.cliloc);
      });
      head.set('facing', next);
      return true;
    }

    function chopped(by: Being, piece: Thing): void {
      const head = headOf(piece);
      const type = head && typeOf(head);
      if (!head || !type) return;
      if (!ownerOrPlacer(head, by, true)) return by.tellCliloc(1113134); // You can only redeed items in your own house!
      const at = spotOf(head);
      const charges = head.data['charges'];
      const taken = addons()?.takeOff(head);
      if (!taken) return;
      forget(head);
      if (at) engine.soundAt(at, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      const deed = by.give(type.deed, 1);
      if (deed && type.way === 'fountain of life') deed.set('charges', Number(charges ?? 10));
      engine.announce('house.addon.redeeded', {
        ...engine.describe(by),
        addon: type.deed.replace(/ deed$/, ''),
        house: taken.house,
      });
    }

    function falling(pieces: readonly Thing[]): Record<string, unknown> | undefined {
      const head = pieces[0] ? headOf(pieces[0]) : undefined;
      const type = head && typeOf(head);
      if (!head || !type) return undefined;
      forget(head);
      return type.way === 'fountain of life'
        ? { charges: Number(head.data['charges'] ?? 10), blessed: true }
        : { blessed: true };
    }

    // ---- what the pieces do ------------------------------------------------------------------

    const soundOf = (type: HeritageAddon): number =>
      type.sounds ? between(type.sounds[0], type.sounds[1]) : 0;
    /** Its look a step on or back: what animates a portrait, a mirror, a torch. */
    const look = (piece: Thing, graphic: number): void => {
      if (piece.exists && piece.graphic !== graphic) engine.setGraphic(piece, graphic);
    };
    /** Blood about a spot: some splashes on the tiles around, gone in three to five seconds. */
    function bleedAround(at: Required<Spot>, least: number, most: number): void {
      const count = between(least, most);
      for (let i = 0; i < count; i++) {
        const x = at.x + between(-1, 1);
        const y = at.y + between(-1, 1);
        const z = engine.standableZ({ map: at.map, x, y }) ?? at.z;
        const blood = shard.create(BLOOD[random(BLOOD.length)]!, { map: at.map, x, y, z }, 1, {
          passing: true,
        });
        if (!blood) continue;
        blood.setFixed(true);
        after(3 + random(3), () => {
          if (blood.exists) blood.remove();
        });
      }
    }
    const scream = (who: Being): void =>
      who.sound(who.female ? between(0x150, 0x153) : between(0x15a, 0x15d));

    function usePiece(piece: Thing, by: Being): void {
      const head = headOf(piece);
      const type = head && typeOf(head);
      if (!head || !type) return;
      const far = reach(piece, by);
      switch (type.way) {
        case 'creepy portrait':
        case 'disturbing portrait':
        case 'unsettling portrait':
        case 'mounted pixie': {
          if (far > 2) return by.tellCliloc(1019045); // I can't reach that.
          const at = spotOf(piece);
          if (at) engine.soundAt(at, soundOf(type));
          return;
        }
        case 'wall torch': {
          if (far > 2) return by.tellCliloc(1019045);
          const turned: Readonly<Record<number, number>> = {
            0x3d98: 0x3d9b,
            0x3d9b: 0x3d98,
            0x3d94: 0x3d97,
            0x3d97: 0x3d94,
          };
          const next = turned[piece.graphic];
          if (next !== undefined) look(piece, next);
          const at = spotOf(piece);
          if (at) engine.soundAt(at, 0x3be);
          return;
        }
        case 'curtains': {
          if (far > 1) return by.tellCliloc(1019045);
          for (const one of addons()?.piecesOf(head) ?? [head]) {
            const other = Number(one.data['other'] ?? 0);
            if (!other) continue;
            one.set('other', one.graphic);
            look(one, other);
          }
          return;
        }
        case 'guillotine':
          return trap(head, by, 'guillotine');
        case 'iron maiden':
          return trap(head, by, 'iron maiden');
        case 'fruit tree':
          return pickFruit(head, piece, by, type);
        case 'sacrificial altar':
        case 'boiling cauldron':
        case 'vanity':
        case 'fountain of life': {
          if (far > 2) return by.tellCliloc(1019045);
          const holder = head;
          if (type.way !== 'sacrificial altar' && !ownerOrPlacer(holder, by))
            return by.tellCliloc(1061637); // You are not allowed to access this.
          by.lookIn(holder);
          return;
        }
        default:
          return;
      }
    }

    /** The guillotine and the iron maiden: one time in two the user is taken in, and hurt. */
    function trap(head: Thing, by: Being, which: 'guillotine' | 'iron maiden'): void {
      const at = spotOf(head);
      if (!at || reach(head, by) > 2) return by.tellCliloc(1019045); // I can't reach that.
      if (Math.random() >= 0.5) return by.tellCliloc(501777); // Hmm... you suspect that if you used this again, it might hurt.
      engine.teleport(by, at);
      const hurt = (): void => {
        if (!head.exists) return;
        bleedAround(at, 3, 7);
        if (!by.gone && !by.dead) {
          scream(by);
          by.tellCliloc(501777);
          by.damage(between(1, 10) + between(1, 10) + 5);
        }
      };
      if (which === 'iron maiden') {
        look(head, 0x124a);
        for (let i = 1; i <= 3; i++)
          after(0.5 * i, () => {
            if (!head.exists) return;
            look(head, 0x124a + i);
            if (i === 3) {
              hurt();
              after(1, () => look(head, 0x1249));
            }
          });
        return;
      }
      after(0.5, () => {
        if (!head.exists) return;
        const south = [0x125e, 0x1269, 0x1260].includes(head.graphic);
        look(head, south ? 0x1269 : 0x1247);
        hurt();
        after(0.5, () => look(head, south ? 0x1260 : 0x1246));
        after(1, () => look(head, south ? 0x125e : 0x1230));
      });
    }

    function pickFruit(head: Thing, piece: Thing, by: Being, type: HeritageAddon): void {
      if (reach(piece, by) > 2) return by.tellCliloc(1019045); // I can't reach that.
      const fruits = Number(head.data['fruits'] ?? 0);
      if (fruits <= 0 || !type.fruit) return by.tellCliloc(501017); // There is no more fruit on this tree
      const fruit = by.pack?.add(type.fruit, 1);
      if (!fruit) return by.tellCliloc(501015); // There is no room in your backpack for the fruit.
      head.set('fruits', fruits - 1);
      if (fruits - 1 === 0) head.set('fruitAt', clock() + 30 * MINUTE * 1000);
      by.tellCliloc(501016); // You pick some fruit and put it in your backpack.
    }

    /** Who stands on the bed of nails, and the blood they leave as they shift on it. */
    const onNails = new Map<number, { left: number; at: string }>();
    function stepped(piece: Thing, who: Being): void {
      const type = typeOf(piece);
      if (!type || !counts(who)) return;
      const at = spotOf(piece);
      if (!at) return;
      if (type.way === 'bone throne') engine.soundAt(at, between(0x54b, 0x54d));
      if (type.way === 'bone couch') engine.soundAt(at, between(0x547, 0x54a));
      if (type.way !== 'bed of nails') return;
      engine.soundAt(at, who.female ? between(0x53b, 0x53d) : between(0x53e, 0x540));
      if (onNails.has(who.serial)) return;
      onNails.set(who.serial, { left: 5, at: '' });
      const tick = (): void => {
        const held = onNails.get(who.serial);
        if (!held || who.gone || who.dead || held.left-- <= 0)
          return void onNails.delete(who.serial);
        const here = `${who.map},${who.x},${who.y},${who.z}`;
        if (here !== held.at) bleedAround({ map: who.map, x: who.x, y: who.y, z: who.z }, 0, 7);
        held.at = here;
        after(1, tick);
      };
      tick();
    }

    // What goes into what holds things: secure for its house's owners, the altar for all, the fountain bandages only.
    forbid('put', (by, { thing, into }) => {
      if (!('graphic' in into)) return undefined;
      const type = typeOf(into);
      if (!type?.way || !HOLDS.has(type.way)) return undefined;
      if (type.way !== 'sacrificial altar' && !ownerOrPlacer(into, by)) return { cliloc: 1061637 }; // You are not allowed to access this.
      if (type.way === 'fountain of life') {
        if (thing.graphic !== 0x0e21) return { cliloc: 1075209 }; // Only bandages may be dropped into the fountain.
        if (into.contents().length >= 125) return { cliloc: 1080017 }; // That container cannot hold more items.
        after(0, () => enhance(into));
      }
      if (type.way === 'sacrificial altar') after(0, () => thrown(into, by));
      return undefined;
    });

    function receive(piece: Thing, given: Thing, by: Being): boolean | undefined {
      const head = headOf(piece);
      const type = head && typeOf(head);
      // What is dropped on a holder's other pieces goes into it.
      if (!head || !type?.way || !HOLDS.has(type.way) || head.serial === piece.serial)
        return undefined;
      const problem = engine.forbidden('put', by, { thing: given, into: head });
      if (problem !== undefined) return false;
      return given.putIn(head);
    }

    /** The Fountain of Life: what bandages it holds are enhanced, as far as its charges go. */
    function enhance(fountain: Thing): void {
      let charges = Number(fountain.data['charges'] ?? 0);
      for (const pile of fountain.contents()) {
        if (charges <= 0) break;
        if (pile.graphic !== 0x0e21 || pile.kind === 'enhanced bandage') continue;
        const count = Math.min(pile.amount, charges);
        charges -= count;
        if (pile.amount > count) pile.setAmount(pile.amount - count);
        else pile.remove();
        // Onto the enhanced bandages there, or a pile of their own.
        const there = fountain.contents().find((one) => one.kind === 'enhanced bandage');
        if (there) there.setAmount(there.amount + count);
        else fountain.add('enhanced bandage', 1)?.setAmount(count);
      }
      fountain.set('charges', charges);
    }

    /** Something thrown on the altar: told it goes in three minutes, or emptied at once with fifty things in it. */
    function thrown(altar: Thing, by: Being): void {
      const cleanup = use<{ empty(barrel: Thing, message?: number): void }>('cleanup-britannia');
      const count = (thing: Thing): number =>
        1 + thing.contents().reduce((sum, one) => sum + count(one), 0);
      const total = altar.contents().reduce((sum, one) => sum + count(one), 0);
      // Clean Up Britannia (High Seas) tells and empties a full one itself.
      if (!cleanup) {
        if (total >= 50) {
          by.tellCliloc(501478); // The trash is full!  Emptying!
          return emptyAltar(altar);
        }
        by.tellCliloc(1010442); // The item will be deleted in three minutes
      }
      altar.set('emptyAt', clock() + 3 * MINUTE * 1000);
    }
    function emptyAltar(altar: Thing): void {
      altar.set('emptyAt', undefined);
      if (altar.contents().length === 0) return;
      const at = spotOf(altar);
      if (at) engine.sparkle({ ...at, z: at.z + 10 }, 0x3709, 0x32e);
      const cleanup = use<{ empty(barrel: Thing, message?: number): void }>('cleanup-britannia');
      if (cleanup) cleanup.empty(altar);
      else for (const thing of altar.contents()) thing.remove();
    }

    function pieceTooltip(piece: Thing): TooltipLine[] {
      const type = typeOf(piece);
      if (type?.way !== 'fountain of life' || headOf(piece)?.serial !== piece.serial) return [];
      return [{ cliloc: 1075217, args: String(Number(piece.data['charges'] ?? 0)) }]; // ~1_val~ charges remaining
    }

    function dyePlaced(thing: Thing, by: Being, hue: number): boolean | undefined {
      const type = typeOf(thing);
      if (!type) return undefined;
      if (type.way !== 'curtains') return false;
      if (!ownerOrPlacer(thing, by)) return false;
      thing.setHue(hue);
      return true;
    }

    // ---- the moments' and the minutes' work ------------------------------------------------

    /** Who was within two tiles of each portrait and mirror at the last look. */
    const near = new Map<number, Set<number>>();
    function watch(head: Thing, type: HeritageAddon): void {
      const at = spotOf(head);
      if (!at) return;
      const now = new Set(
        engine
          .beingsNear(at, 2)
          .filter((who) => counts(who) && who.map === at.map)
          .map((who) => who.serial),
      );
      const before = near.get(head.serial) ?? new Set<number>();
      near.set(head.serial, now);
      const base = head.graphic;
      for (const serial of now) {
        if (before.has(serial)) continue;
        if (type.way === 'creepy portrait' && (base === 0x2a69 || base === 0x2a6d))
          for (let i = 0; i < 3; i++) after(0.5 * i, () => look(head, base + i + 1));
        if (type.way === 'haunted mirror' && (base === 0x2a7b || base === 0x2a7d)) {
          engine.soundAt(at, soundOf(type));
          look(head, base + 1);
        }
      }
      for (const serial of before) {
        if (now.has(serial)) continue;
        if (type.way === 'creepy portrait' && (base === 0x2a6c || base === 0x2a70))
          for (let i = 0; i < 3; i++) after(0.5 * i, () => look(head, base - i - 1));
        if (type.way === 'haunted mirror' && (base === 0x2a7c || base === 0x2a7e))
          look(head, base - 1);
      }
    }
    every(0.5, () => {
      if (!ml()) return;
      for (const head of heads()) {
        const type = typeOf(head)!;
        if (type.way === 'creepy portrait' || type.way === 'haunted mirror') watch(head, type);
      }
    });

    every(5, () => {
      if (!ml()) return;
      const now = clock();
      for (const head of heads()) {
        const type = typeOf(head)!;
        switch (type.way) {
          case 'fruit tree': {
            const at = Number(head.data['fruitAt'] ?? 0);
            if (Number(head.data['fruits'] ?? 0) === 0 && at && now >= at) {
              head.set('fruits', between(1, 4));
              head.set('fruitAt', undefined);
            }
            break;
          }
          case 'disturbing portrait':
          case 'unsettling portrait': {
            if (now < Number(head.data['changeAt'] ?? 0)) break;
            head.set('changeAt', now + 3 * MINUTE * 1000);
            const g = head.graphic;
            if (type.way === 'disturbing portrait')
              look(head, g < 0x2a61 ? between(0x2a5d, 0x2a60) : between(0x2a61, 0x2a64));
            else look(head, g === 0x2a65 || g === 0x2a67 ? g + 1 : g - 1);
            break;
          }
          case 'fountain of life': {
            if (now < Number(head.data['rechargeAt'] ?? 0)) break;
            head.set('rechargeAt', now + DAY * 1000);
            head.set('charges', 10);
            enhance(head);
            break;
          }
          case 'sacrificial altar': {
            const at = Number(head.data['emptyAt'] ?? 0);
            if (at && now >= at) emptyAltar(head);
            break;
          }
          default:
            break;
        }
      }
      // The roses grow.
      const roses: number[] = [];
      for (const serial of store.get<number[]>('roses') ?? []) {
        const rose = shard.thing(serial);
        if (!rose?.exists || rose.kind !== 'rose of trinsic') continue;
        roses.push(serial);
        grow(rose, now);
      }
      store.set('roses', roses);
    });

    // ---- the Rose of Trinsic, the tapestry --------------------------------------------------

    function track(rose: Thing): void {
      const roses = store.get<number[]>('roses') ?? [];
      if (!roses.includes(rose.serial)) store.set('roses', [...roses, rose.serial]);
      if (rose.data['petalAt'] === undefined) rose.set('petalAt', clock() + MINUTE * 1000);
    }
    function grow(rose: Thing, now: number): void {
      let petals = Number(rose.data['petals'] ?? 0);
      let at = Number(rose.data['petalAt'] ?? 0);
      if (petals >= PETALS_MOST || !at) return;
      while (petals < PETALS_MOST && now >= at) {
        petals++;
        at += PETAL_SECONDS * 1000;
      }
      rose.set('petals', petals);
      rose.set('petalAt', petals >= PETALS_MOST ? undefined : at);
    }
    function pickPetals(rose: Thing, by: Being): void {
      if (!ml()) return;
      if (reach(rose, by) > 2) return by.tellCliloc(1019045); // I can't reach that.
      const petals = Number(rose.data['petals'] ?? 0);
      if (petals <= 0) return;
      const pack = by.pack;
      if (!pack) return;
      // Into their pack, or at their feet if it has no room for them.
      if (!pack.fits(0x1021, petals)) by.drop('rose of trinsic petal', petals);
      else if (engine.stacks(0x1021)) pack.add('rose of trinsic petal', petals);
      else for (let i = 0; i < petals; i++) pack.add('rose of trinsic petal', 1, { apart: true });
      rose.set('petals', 0);
      rose.set('petalAt', clock() + PETAL_SECONDS * 1000);
      track(rose);
    }
    /**
     * A petal's strength lasts its five minutes whether or not its eater stays: when it ends is
     * kept with them ("rosePetalUntil", by the clock that runs on across restarts), and it is
     * laid on them again as they come back while it lasts.
     */
    const PETAL = 'laid rose of trinsic petal';
    const petalUntil = (who: Being): number => Number(who.saved['rosePetalUntil'] ?? 0);
    function layPetal(who: Being, until: number): void {
      who.data[PETAL] = { strBonus: 5 };
      refresh(who);
      after(Math.max(0, (until - clock()) / 1000), () => {
        // Gone from the game: it is ended as they come back. Eaten again since: that one's end is its own.
        if (who.gone || petalUntil(who) !== until) return;
        who.save('rosePetalUntil', undefined);
        delete who.data[PETAL];
        refresh(who);
      });
    }
    function eatPetal(petal: Thing, by: Being): void {
      if (!ml()) return;
      if (!inPack(petal, by)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      if (by.data[PETAL] !== undefined) return by.tellCliloc(1062927); // You have eaten one of these recently and eating another would provide no benefit.
      by.sound(0x1ee);
      const until = clock() + 5 * MINUTE * 1000;
      by.save('rosePetalUntil', until);
      layPetal(by, until);
      petal.consume(1);
    }
    onLogin((who) => {
      const until = petalUntil(who);
      if (!until) return;
      if (until > clock()) layPetal(who, until);
      else who.save('rosePetalUntil', undefined);
    });
    const refresh = (who: Being): void =>
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);

    function viewTapestry(tapestry: Thing, by: Being): void {
      if (reach(tapestry, by) > 2) return by.tellCliloc(1019045); // I can't reach that.
      tapestrySheet().showThen(by, () => undefined);
    }

    // ---- Dawn's Music Box and its gears ----------------------------------------------------

    const tracksOf = (box: Thing): number[] => {
      const kept = box.data['tracks'];
      return Array.isArray(kept) ? kept.filter((one): one is number => TRACK.has(one)) : [];
    };
    const randomTrack = (rarity: Rarity): number => {
      const list = TRACKS.filter((track) => track[2] === rarity);
      return list[random(list.length)]![0];
    };
    function fillMusicBox(box: Thing): void {
      if (tracksOf(box).length > 0) return;
      const tracks: number[] = [];
      while (tracks.length < 4) {
        const one = randomTrack('common');
        if (!tracks.includes(one)) tracks.push(one);
      }
      box.set('tracks', tracks);
    }
    function musicBoxTooltip(box: Thing): TooltipLine[] {
      const lines: TooltipLine[] = [];
      for (const [rarity, cliloc] of [
        ['common', 1075234],
        ['uncommon', 1075235],
        ['rare', 1075236],
      ] as const) {
        const count = tracksOf(box).filter((one) => TRACK.get(one)?.[2] === rarity).length;
        if (count > 0) lines.push({ cliloc, args: String(count) }); // ~1_NUMBER~ Common Tracks
      }
      return lines;
    }
    /** Whether someone may play a box: in their pack, or locked down in a house they may enter. */
    function mayPlay(box: Thing, by: Being, unlocked: number): boolean {
      const locked = typeof box.data['lockedDown'] === 'number';
      if (!inPack(box, by) && !locked) {
        by.tellCliloc(1061856); // You must have the item in your backpack or locked down in order to use it.
        return false;
      }
      if (locked && !inPack(box, by) && !by.isStaff) {
        const house = engine.houseOf(box)?.serial ?? houseAt(box);
        if (house === undefined || houses()?.hasAccess(by, house) !== true) {
          by.tellCliloc(unlocked);
          return false;
        }
      }
      return true;
    }
    function useMusicBox(box: Thing, by: Being): void {
      if (!ml() || !mayPlay(box, by, 502436)) return; // That is not accessible.
      musicSheet(tracksOf(box)).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (!box.exists || pressed === undefined || pressed === 'cancel') return;
        if (!mayPlay(box, by, 502691)) return; // You must be the owner to use this.
        if (pressed === 'stop') return play(box, by, undefined);
        if (tracksOf(box).includes(pressed.music)) play(box, by, pressed.music);
      });
    }
    /** What each box plays, by serial: its own look, and how far through its turning. */
    const turning = new Map<number, { look: number; run: number }>();
    function play(box: Thing, by: Being, music: number | undefined): void {
      const was = turning.get(box.serial);
      if (was) {
        turning.delete(box.serial);
        look(box, was.look);
      }
      by.playMusic(music);
      if (music === undefined) return;
      const own = was?.look ?? box.graphic;
      const run = (was?.run ?? 0) + 1;
      turning.set(box.serial, { look: own, run });
      for (let i = 1; i <= 4; i++)
        after(0.5 * i, () => {
          if (turning.get(box.serial)?.run !== run) return;
          if (i < 4) look(box, own + i);
          else {
            look(box, own);
            turning.delete(box.serial);
          }
        });
    }
    function setGearTrack(gear: Thing, rarity: Rarity = 'common'): void {
      gear.set('track', randomTrack(rarity));
    }
    function addSong(gear: Thing, box: Thing, by: Being): boolean {
      const music = Number(gear.data['track']);
      const tracks = tracksOf(box);
      if (!TRACK.has(music) || tracks.includes(music)) {
        by.tellCliloc(1071962); // This song track is already in the musicbox.
        return false;
      }
      box.set('tracks', [...tracks, music]);
      gear.remove();
      by.tellCliloc(1071961); // This song has been added to the musicbox.
      return true;
    }
    function useGear(gear: Thing, by: Being): void {
      if (!ml()) return;
      by.pickThen(
        (picked) => {
          const box = picked?.thing;
          if (!gear.exists) return;
          if (!box || box.kind !== 'dawns music box') return by.tellCliloc(1071964); // Gears can only be put into a musicbox.
          if (reach(box, by) > 2) return by.tellCliloc(500446); // That is too far away.
          addSong(gear, box, by);
        },
        undefined,
        { ground: false },
      );
    }
    // Golems, betrayers and juggernauts may leave a gear: one in twenty.
    onDeath((victim) => {
      if (!ml() || victim.isPlayer || !GEAR_DROPPERS.has(victim.kind)) return;
      if (victim.masterSerial !== undefined || victim.summoned) return;
      if (Math.random() >= GEAR_CHANCE) return;
      const rarity: Rarity =
        victim.data['paragon'] === true ? 'rare' : Math.random() < 0.75 ? 'common' : 'uncommon';
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      const gear = body?.add('dawns music gear', 1);
      if (gear) setGearTrack(gear, rarity);
    });

    // ---- the fireworks wand -----------------------------------------------------------------

    function launch(wand: Thing, by: Being): void {
      const charges = Number(wand.data['charges'] ?? 0);
      if (charges <= 0) return by.tellCliloc(502412); // There are no charges left on that item.
      wand.set('charges', charges - 1);
      by.tellCliloc(502615); // You launch a firework!
      const from = spotOf(wand) ?? { map: by.map, x: by.x, y: by.y, z: by.z };
      const at = {
        map: from.map,
        x: from.x + between(-2, 2),
        y: from.y + between(-2, 2),
        z: from.z + 42,
      };
      after(1, () => engine.sparkle(at, 0x373a + 0x10 * random(4), 0x11b + random(4)));
    }

    function status(): HeritageStatus {
      return {
        choices: HERITAGE_CHOICES.length,
        redeemed: store.get<number>('redeemed') ?? 0,
        placed: heads().length,
        roses: (store.get<number[]>('roses') ?? []).length,
      };
    }

    provide('heritage-items', {
      useToken,
      redeem,
      useDeed,
      placeAt,
      turn,
      usePiece,
      stepped,
      receive,
      pieceTooltip,
      chopped,
      falling,
      dyePlaced,
      track,
      pickPetals,
      eatPetal,
      viewTapestry,
      fillMusicBox,
      musicBoxTooltip,
      useMusicBox,
      play,
      setGearTrack,
      useGear,
      addSong,
      launch,
      status,
    } satisfies HeritageItems);
  },
  {
    about:
      "The heritage items, from Mondain's Legacy on: the Heritage Token (the 10th and 15th anniversaries' gifts) and the sixty-seven things it chooses among, the 7th and 8th anniversaries' arms and treasures, the Talismans of the Fey and the house decorations, with what each does.",
    since: 'ml',
  },
);
