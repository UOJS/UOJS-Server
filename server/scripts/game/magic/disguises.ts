import { system, type Being } from '@uojs/server/scripting';
import type { BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Going about as someone, or something, else: Incognito, Polymorph and a
 * thief's disguise kit.
 *
 * Incognito gives another name and another colour of skin for a while.
 * Polymorph gives another body (for a while, or from Mondain's Legacy on
 * until it is cast again). Nobody is under two of these, or under one twice.
 * Death ends any of them. Leaving the game ends Incognito and Polymorph:
 * neither is saved, and the server keeps a character's own name, body and
 * skin apart from what they are seen as.
 *
 * Unlike pre-AOS Incognito, hair and beard are left as they are: an
 * item's colour is saved with it, and a disguise must not outlast the
 * server stopping.
 *
 * A disguise kit (items/disguise-kit.ts) gives another name, and another
 * hairstyle or beard (as the kit's window chooses, in the hair's own
 * colour), for two hours of play: the time runs only while its wearer is in
 * the game, so it is saved with them (`disguiseKit`), with the hair and beard
 * they had before, which are given back when it ends. Used again while it
 * lasts, the kit changes what else is chosen, gives another name, and begins
 * the two hours again.
 * Death ends it, as staff may. From Mondain's Legacy on it has its buff icon
 * (Disguised), counting down. The events `disguises.kit` and
 * `disguises.ended` tell of it.
 *
 * Offered to the rest of the game under the name "disguises".
 */

/** What someone may be going about as. */
export type DisguiseKind = 'incognito' | 'polymorph' | 'kit';

/** What this system offers under the name "disguises". */
export interface Disguises {
  /** What someone is going about as, if they are disguised. */
  kind(who: Being): DisguiseKind | undefined;
  /** Gives someone another name and skin for so many seconds. */
  incognito(who: Being, seconds: number): void;
  /** Gives someone another body, by the client's number for it, for so many seconds, or (with none) until it is ended. */
  polymorph(who: Being, body: number, seconds?: number): void;
  /**
   * Disguises someone with a kit, for two hours of play: another name, and
   * the hairstyle or the beard chosen (a graphic; 0 for none). Used again
   * while it lasts, the two hours begin again.
   */
  disguiseWithKit(who: Being, change: { hair?: number; beard?: number }): void;
  /** The seconds of play a kit's disguise has left on someone in the game, if they wear one. */
  kitLeft(who: Being): number | undefined;
  /** Ends a disguise; `quietly`, without saying so. */
  end(who: Being, quietly?: boolean): void;
}

interface Disguise {
  kind: DisguiseKind;
  /** Told apart from an earlier disguise, so that the end of one is not the end of the next. */
  mark: number;
}

/** What is saved of a kit's disguise: the name it gives, what the kit put on and what it took off (graphic and colour, 0 for none), and the seconds of play it has left. */
interface KitSaved {
  name: string;
  hair?: { put: number; had: number; hue: number };
  beard?: { put: number; had: number; hue: number };
  left: number;
}

/** How long a kit's disguise lasts, in seconds of play. */
export const KIT_SECONDS = 2 * 60 * 60;
const HAIR_LAYER = 11,
  BEARD_LAYER = 16;

const MEN = [
  'Aldric',
  'Bertram',
  'Cedric',
  'Dunstan',
  'Edmund',
  'Godfrey',
  'Hugh',
  'Jasper',
  'Leofric',
  'Osric',
  'Piers',
  'Roland',
  'Tobias',
  'Wymond',
];
const WOMEN = [
  'Adela',
  'Beatrix',
  'Cecily',
  'Edith',
  'Frideswide',
  'Gunnora',
  'Isolde',
  'Joan',
  'Mabel',
  'Odette',
  'Rohese',
  'Sibyl',
  'Thea',
  'Ysolt',
];
/** The colours of skin the client gives people. */
const SKIN: readonly [from: number, count: number] = [0x83ea, 57];
/**
 * What a Polymorph's icon calls each shape, from Mondain's Legacy on: the
 * client's word for it by number where it has one ("#1028476" is a dog),
 * and "a" or "an" before it.
 */
const SHAPE_WORDS: ReadonlyMap<number, readonly [article: string, word: string]> = new Map([
  [0xd0, ['a', 'chicken']],
  [0xd9, ['a', '#1028476']],
  [0xe1, ['a', '#1028482']],
  [0xd6, ['a', '#1028450']],
  [0x1d, ['a', '#1028437']],
  [0xd3, ['a', '#1028472']],
  [0xd4, ['a', '#1028478']],
  [0xd5, ['a', '#1018276']],
  [0x190, ['a', '#1028454']],
  [0x191, ['a', '#1028455']],
  [0x33, ['a', 'slime']],
  [0x11, ['an', '#1018110']],
  [0x21, ['a', '#1018128']],
  [0x04, ['a', '#1018097']],
  [0x01, ['an', '#1018094']],
  [0x36, ['a', '#1018147']],
  [0x02, ['an', '#1018111']],
  [0x09, ['a', '#1018103']],
]);
const pick = <T>(from: readonly T[]): T | undefined =>
  from[Math.floor(Math.random() * from.length)];

export default system(
  'disguises',
  ({ engine, shard, provide, use, every, onDeath, onLogin, onLogout }) => {
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    let marks = 0;
    const of = (who: Being): Disguise | undefined => who.data['disguise'] as Disguise | undefined;
    /** Each kit's disguise on someone in the game: when (by the game's clock) its time began to run this time, and what it had left then. */
    const running = new Map<number, { since: number; left: number; mark: number }>();
    const kitOf = (who: Being): KitSaved | undefined => {
      const saved = who.saved['disguiseKit'];
      return saved && typeof saved === 'object' ? (saved as KitSaved) : undefined;
    };
    const leftOf = (serial: number): number | undefined => {
      const run = running.get(serial);
      return run ? Math.max(0, run.left - (engine.now() - run.since)) : undefined;
    };

    function begin(who: Being, kind: Disguise['kind'], seconds: number | undefined): number {
      const mark = ++marks;
      who.data['disguise'] = { kind, mark } satisfies Disguise;
      if (seconds === undefined) return mark;
      engine.later(seconds, () => {
        if (of(who)?.mark === mark) end(who);
      });
      return mark;
    }

    function end(who: Being, quietly = false): void {
      const disguise = of(who);
      if (!disguise) return;
      delete who.data['disguise'];
      if (disguise.kind === 'kit') {
        running.delete(who.serial);
        icons()?.hide(who, 'disguised');
        if (!who.gone) restoreHair(who);
        if (!who.gone) who.save('disguiseKit', undefined);
        shard.emit('ended', { serial: who.serial, name: who.name });
      } else icons()?.hide(who, disguise.kind);
      if (who.gone) return;
      who.setAlias();
      who.setHue();
      // The dead have a body of their own already, and are given their living one back when they rise.
      if (!who.dead) {
        if (disguise.kind === 'polymorph') who.setBody();
        who.redraw();
        if (!quietly)
          who.tell(
            disguise.kind === 'polymorph'
              ? 'You return to your own shape.'
              : 'Your disguise wears off.',
          );
      }
    }

    // ---- the disguise kit ----

    const wornAt = (who: Being, layer: number) =>
      who.worn().find((piece) => piece.layer === layer)?.thing;

    /** Puts a hairstyle (or beard) on someone, in place of what they have: 0 for none. */
    function wear(who: Being, layer: number, graphic: number, hue: number): void {
      wornAt(who, layer)?.remove();
      if (graphic !== 0) who.dress(graphic, layer, { hue });
    }

    /** Gives back the hair and beard a kit took off, unless what it put on has since been changed (by a stylist). */
    function restoreHair(who: Being): void {
      const kit = kitOf(who);
      if (!kit) return;
      for (const [part, layer] of [
        [kit.hair, HAIR_LAYER],
        [kit.beard, BEARD_LAYER],
      ] as const) {
        if (!part) continue;
        if ((wornAt(who, layer)?.graphic ?? 0) === part.put) wear(who, layer, part.had, part.hue);
      }
    }

    /** Lets a kit's disguise run on someone in the game, for the time it has left: its name, its timer, its icon. */
    function run(who: Being, kit: KitSaved): void {
      const mark = begin(who, 'kit', undefined);
      running.set(who.serial, { since: engine.now(), left: kit.left, mark });
      who.setAlias(kit.name);
      // Out of the game its time stands still: the timer of a time before they left does nothing.
      engine.later(kit.left, () => {
        if (!who.gone && running.get(who.serial)?.mark === mark) end(who);
      });
      icons()?.show(who, 'disguised', { seconds: kit.left });
    }

    function disguiseWithKit(who: Being, change: { hair?: number; beard?: number }): void {
      const before = kitOf(who);
      const kit: KitSaved = {
        ...(before ?? {}),
        name: pick(who.female ? WOMEN : MEN) ?? who.name,
        left: KIT_SECONDS,
      };
      for (const [which, layer] of [
        ['hair', HAIR_LAYER],
        ['beard', BEARD_LAYER],
      ] as const) {
        const graphic = change[which];
        if (graphic === undefined) continue;
        // What they had before the kit is remembered the first time only.
        const had = kit[which] ?? {
          had: wornAt(who, layer)?.graphic ?? 0,
          hue: wornAt(who, layer)?.hue ?? 0,
        };
        kit[which] = { put: graphic, had: had.had, hue: had.hue };
        wear(who, layer, graphic, 0);
      }
      who.save('disguiseKit', kit);
      run(who, kit);
      who.redraw();
      shard.emit('kit', { serial: who.serial, name: kit.name, seconds: KIT_SECONDS });
    }

    /** Writes down, for each kit's disguise on someone in the game, the time it has left. */
    function writeDown(
      serial: number,
      save: (kit: KitSaved) => void,
      kit: KitSaved | undefined,
    ): void {
      const left = leftOf(serial);
      if (kit && left !== undefined) save({ ...kit, left: Math.ceil(left) });
    }

    // A kit's disguise comes back with its wearer, its time running again; one whose time ran out goes.
    function resume(who: Being): void {
      const kit = kitOf(who);
      if (!kit || running.has(who.serial)) return;
      if (who.dead || !(kit.left > 0)) {
        restoreHair(who);
        who.save('disguiseKit', undefined);
        return;
      }
      run(who, kit);
      who.redraw();
    }
    onLogin(resume);
    onLogout(({ serial }) => {
      const books = engine.character(serial);
      writeDown(
        serial,
        (kit) => books?.save('disguiseKit', kit),
        books?.saved['disguiseKit'] as KitSaved | undefined,
      );
      running.delete(serial);
    });
    // Its time is written down now and then, so that the server stopping loses little of it.
    every(60, () => {
      for (const serial of running.keys()) {
        const who = shard.being(serial);
        if (who) writeDown(serial, (kit) => who.save('disguiseKit', kit), kitOf(who));
      }
    });
    // Read again, the scripts take up the kits' disguises of those in the game.
    for (const who of shard.players()) {
      if (of(who)?.kind === 'kit') delete who.data['disguise'];
      resume(who);
    }

    // Death ends a disguise.
    onDeath((victim) => end(victim));

    provide('disguises', {
      kind: (who) => of(who)?.kind,
      end,
      disguiseWithKit,
      kitLeft: (who) => (of(who)?.kind === 'kit' ? leftOf(who.serial) : undefined),
      incognito(who, seconds) {
        who.setAlias(pick(who.female ? WOMEN : MEN));
        who.setHue(SKIN[0] + Math.floor(Math.random() * SKIN[1]));
        who.redraw();
        begin(who, 'incognito', seconds);
        icons()?.show(who, 'incognito', { seconds });
      },
      polymorph(who, body, seconds) {
        who.setBody(body);
        who.redraw();
        begin(who, 'polymorph', seconds);
        const words = SHAPE_WORDS.get(body);
        icons()?.show(who, 'polymorph', {
          ...(seconds === undefined ? {} : { seconds }),
          ...(words ? { args: words } : {}),
        });
      },
    } satisfies Disguises);
  },
  'Going about as someone or something else: the spells Incognito and Polymorph.',
);
