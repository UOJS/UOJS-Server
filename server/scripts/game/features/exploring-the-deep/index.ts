import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import { propertyOf } from '../../items/_properties.ts';
import type { Damageable } from '../../combat/damageable.ts';
import { previews, reader, windowKind } from '../../_ui/index.ts';
import {
  ANSHU,
  BARREL_HITS,
  BOSSES,
  CAMP,
  CAMP_AT,
  CRAFTSMEN,
  HATCH,
  HATCH_TILES,
  HOOK,
  HOUSE,
  ICE_CRYSTALS,
  ICE_CRYSTAL_LOOKS,
  ILSHENAR,
  LADDERS,
  LAKESIDE,
  LEVER,
  LIFESPANS,
  LOCKERS,
  LOCKER_RESTART_MINUTES,
  MALAS,
  NOTE,
  PADS,
  PEOPLE,
  PLACES,
  PLATE_X,
  PLATE_Z,
  REAGENTS,
  SAY,
  SCROLLS,
  SHADOWLORD,
  SHADOWLORD_ARTIFACTS,
  SHADOWLORD_THROWS,
  SIGNS,
  SORCERERS_CHEST,
  STEPS,
  STORIES,
  SUIT,
  TITLE,
  TRAMMEL,
  WHIRLPOOL,
  WINCH,
  WINCH_PARTS,
  WINCH_SCENERY,
  WRECK_DOORS,
  inRect,
  stepIndex,
  stepOf,
  type Rect,
  type Page,
  type Step,
} from './_data.ts';

/**
 * Exploring the Deep, from High Seas on (Publish 83, 12 September 2013: "A
 * New Quest & Encounter have been added. Visit Hepler the Salvager Master at
 * the Sons of the Sea in Trinsic"). A chain of errands that ends in the wreck
 * of the BMV Ararat, at the bottom of Gravewater Lake in Malas:
 *
 * 1. **Hepler Paulson**, the salvage master in Trinsic, sells the special
 *    salvage hook (1,900 gold) and asks for the remains of a shipwreck. The
 *    hook, cast into deep water, sinks for some seventeen seconds and brings
 *    up the remains three times in ten, the deep's creatures (two to five
 *    sea serpents, deep sea serpents, water elementals or krakens, for half
 *    an hour) three times in ten, or nothing; it is spent either way.
 * 2. The remains given him, he sends them to **Cousteau Perron's house** in
 *    Britain, whose door opens to them alone ("You knock on the door but
 *    there is no answer..."): a book of frost creatures, a pair of pants and
 *    a tunic for the cold, all three looked at, tell them where she is.
 * 3. **Cousteau Perron**, the master tinker, at her camp in the frozen north,
 *    asks for an **ice wyrm's scale**: the ice wyrm comes to one of that step
 *    who goes into its lair in Ice.
 * 4. The scale given, she tells of the Salvager's Suit's plans in the
 *    **Sorcerer's Dungeon** in Ilshenar: five pure reagents, each found in
 *    the dungeon (one at a time to a character), each laid on its plate by
 *    its clue, call up **Anshu, the Master Instructor**; slain, his
 *    strongbox key (to each who fought him on that step) opens the chest by
 *    the plates, which holds the plans. The plates are laid again ten
 *    minutes after he is gone.
 * 5. The plans given her, she writes down the four craftsmen who make the
 *    suit's pieces, each for a thing of a creature that comes to one of that
 *    step who goes where it is: **Josef Skimmons** (Buccaneer's Den) the
 *    nictitating lens for the orc engineer's schematics (the Orc Cave by Yew,
 *    ten minutes); **Madeline Harte** (Jhelom) the canvass robe for her son
 *    Willem's hat (the obsidian wyvern, in Destard); **Zalia** the gypsy
 *    gemologist (Ilshenar) the aqua pendant for an aqua gem (the djinn, who
 *    calls up efreets); **Champ Huthwait** (Vesper) the boots of ballast for
 *    Mercutio's cutlass (Mercutio the Unsavory and his brigands, in ruins
 *    southwest of Vesper).
 * 6. Back to Hepler with the four pieces: the map to an unknown shipwreck.
 * 7. **Gravewater Lake**: under its water go only those of that step wearing
 *    all four pieces, on foot (not mounted or flying), with no follower but
 *    a paralithode (1154411, 1154412, 1154325, 1154413); no magic there, in
 *    the wreck or Cousteau's house. The whirlpool at its bottom takes them to
 *    the wreck, and the first time they reach it so, their reward title
 *    "Salvager of the Deep" (1154505, 1155605). In the wreck, four storage
 *    lockers each hold a part of its winch; each locker stands in barrels,
 *    eight about it (one of wood, seven that turn to iron when broken) and
 *    seventy-two in a square about those, one of which hides the locker's
 *    key (five minutes' life); a broken barrel may burst, give off poison or
 *    let out a sea snake, ship rat or ship bat. The four parts on the winch,
 *    its lever lowers the cargo hatch for half an hour and the **Shadowlord**
 *    (Astaroth, Faulinei or Nosfentor) rises in the hold: three hours to
 *    slay him; his five artifacts, two with Bane, to each who fought him by
 *    a chance of their luck (75 in 5,000 and one more for every 15 luck).
 *
 * Quest things last an hour or five and are told on their tooltips; a quest
 * thing's creature gives it to each who fought it on its step (or their
 * bank). The way the game wrote it had faults not followed here: Hepler showed
 * one between steps that he had been given the remains; nobody could enter
 * the lake with a paralithode and none of the suit, nor did one need the
 * step; the diabolical seaweed pulled no player; Anshu gave his key to one
 * of anyone, and the plans were had without the step; a barrel's burst
 * struck once from every tile it covered and its least harm was its most;
 * the key was always in the same few barrels; the Shadowlord's drains threw
 * everyone about at once; the whirlpool killed one not fully suited, and
 * gave the title to whoever used it.
 *
 * Kept: what is placed (spawners and things), each locker's barrels, the
 * winch's parts, the plates. Saved on a character: the step
 * (`exploringTheDeep`); the title among their reward titles. Offered as
 * "exploring-the-deep". Told: exploring-the-deep.step, .boss, .salvaged,
 * .shadowlord, .artifact, .title.
 */

interface Placed {
  spawners: number[];
  things: number[];
  lockers: { serial: number; part: string; barrels: number[]; restartAt?: number }[];
  plates: { serial: number; kind: string }[];
  winch?: number;
  hatch: number[];
  door?: number;
}

interface Pets {
  petsOf(master: Being): Being[];
  bringAlong(master: Being, from: Spot): void;
}
interface Mounts {
  isMounted(who: Being): boolean;
}
interface Collections {
  grantTitle(who: Being, title: number): boolean;
}

export interface ExploringTheDeep {
  /** A blow at one of the wreck's barrels, and its breaking (asked by "damageable"). */
  struck(thing: Thing, by: Being | undefined, amount: number): number;
  destroyed(thing: Thing, by: Being | undefined): void;
  /** A character's step in the chain. */
  stepOf(who: Being): Step;
  setStep(who: Being, step: Step): void;
  /** One of the chain's people has been double-clicked. */
  talk(person: Being, by: Being): void;
  /** One of the chain's things has been double-clicked. */
  use(thing: Thing, by: Being): void;
  /** One of the chain's things has had something dropped on it. */
  receive(thing: Thing, given: Thing, by: Being): boolean | undefined;
  /** One of the chain's things has been stepped on. */
  stepOn(thing: Thing, who: Being): void;
  /** Its tooltip lines. */
  tooltip(thing: Thing): readonly { cliloc: number; args?: string }[];
  /** A quest thing that lasts only so long has been made: its time is kept wherever it goes (items.ts). */
  lasting(thing: Thing): void;
  /** A creature of the chain thinks: the diabolical seaweed's pull, the djinn's efreets, the shadowlord's reflection. */
  think(self: Creature): void;
  /** The Shadowlord has drained life: a dark wisp for each, and a chance of a throw. */
  drained(self: Creature, victims: readonly Being[]): void;
  travelForbidden(how: string, spot: Spot): string | undefined;
  generate(): number;
  remove(): number;
  staff(action: string): string | { error: string };
  status(): Record<string, unknown>;
  describe(saved: Readonly<Record<string, unknown>>): {
    step: Step;
    stepNumber: number;
    of: number;
    title: boolean;
  };
  thingMenu(viewer: Being, thing: Thing): never[];
  menu(viewer: Being, target: Being): never[];
}

const STORY_WINDOW = windowKind(0x4554, import.meta.url, "Exploring the Deep's conversations");
const SCROLL_WINDOW = windowKind(0x7f35, import.meta.url, 'an Exploring the Deep scroll read');

/** A choice whose words take a box wider than the rest's 250, as the game's own window gives it: one line, not cut. */
const WIDE_CHOICES: Readonly<Record<number, number>> = { 1154288: 270 }; // Hepler sent me to ask about Shipwrecks...

/**
 * A conversation of the chain's people, on the scroll: "Exploring the Deep",
 * and its pages, each its words and the choices that turn to another page.
 */
const conversation = (pages: readonly Page[]) =>
  reader({
    width: 454,
    height: 400,
    frame: 0,
    kind: STORY_WINDOW,
    panel: { art: 9380 },
    title: { x: 140, y: 45, cliloc: SAY.header, width: 250, height: 24 },
    pages: pages.map((one) => ({
      body: { x: 107, y: 140, cliloc: one.words, width: 300, height: 150, scroll: true },
      turns: (one.choices ?? []).map((choice, n) => ({
        page: choice.page,
        x: 110,
        y: 300 + n * 24,
        art: [0x4b9, 0x4ba] as const,
        label: {
          x: 145,
          y: 300 + n * 24,
          cliloc: choice.words,
          width: WIDE_CHOICES[choice.words] ?? 250,
          height: 24,
        },
      })),
    })),
  });

/** A scroll's words as it is read: its title, its author (where it has one) and what it says. */
const scrollRead = (view: { title: number; author?: number; words: number }) =>
  reader({
    width: 400,
    height: 340,
    frame: 0,
    kind: SCROLL_WINDOW,
    panel: { art: 9380, x: 6, y: 11, width: 390, height: 324 },
    title: { x: 164, y: 61, cliloc: view.title, width: 250, height: 24 },
    ...(view.author !== undefined
      ? { subtitle: { x: 180, y: 90, cliloc: view.author, width: 250, height: 24 } }
      : {}),
    body: { x: 42, y: 121, cliloc: view.words, width: 323, height: 174, scroll: true },
  });

previews(
  'exploring the deep conversation',
  {
    "Hepler's first words": () => conversation(STORIES['hepler']!),
    "Cousteau's, three pages": () => conversation(STORIES['cousteau']!),
    'a word of thanks': () => conversation(STORIES['heplerSuit']!),
  },
  {
    description:
      'Exploring the Deep: what Hepler Paulson, Cousteau Perron and the craftsmen say, turned page by page as they answer.',
    file: import.meta.url,
  },
);
previews(
  'exploring the deep scroll',
  {
    "a captain's log": () => scrollRead(SCROLLS[0]),
    "Cousteau's note": () => scrollRead(NOTE),
  },
  {
    description: "Exploring the Deep: a scroll found lying about, or Cousteau's note, read.",
    file: import.meta.url,
  },
);
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

export default system(
  'exploring-the-deep',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    region,
    forbid,
    every,
    after,
    onGive,
    onHurt,
    onDeath,
    onArrive,
    onLogout,
    command,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    /** Seconds by the real clock, for the times that are kept (on a quest thing, a locker, the plates), which run on while the shard is down. */
    const clock = (): number => Date.now() / 1000;
    /** A kept time that is not of the real clock (one written by the game's own) is of no use after a restart. */
    const REAL = 1_000_000_000;
    const placed = (): Placed =>
      store.get<Placed>('placed') ?? {
        spawners: [],
        things: [],
        lockers: [],
        plates: [],
        hatch: [],
      };
    const keep = (value: Placed): void => store.set('placed', value);
    const tell = (who: Being, cliloc: number): void => who.tellCliloc(cliloc);

    // ---- the step -----------------------------------------------------------------------------

    const stepOfBeing = (who: Being): Step => stepOf(who.saved);
    function setStep(who: Being, step: Step): void {
      who.save('exploringTheDeep', stepIndex(step));
      shard.emit('step', { ...engine.describe(who), step });
    }

    // ---- conversations ------------------------------------------------------------------------

    function story(who: Being, name: string): void {
      const pages = STORIES[name];
      if (pages) conversation(pages).showThen(who, () => {});
    }

    /** A scroll's words, as it is read. */
    function read(who: Being, title: number, author: number | undefined, words: number): void {
      scrollRead({ title, ...(author !== undefined ? { author } : {}), words }).showThen(
        who,
        () => {},
      );
    }

    /** What someone carries (pack, and what is in its bags). */
    function carried(who: Being): Thing[] {
      const out: Thing[] = [];
      const walk = (container: Thing | undefined): void => {
        for (const thing of container?.contents() ?? []) {
          out.push(thing);
          if (thing.isContainer) walk(thing);
        }
      };
      walk(who.pack);
      return out;
    }
    const carries = (who: Being, kind: string): Thing | undefined =>
      carried(who).find((thing) => thing.kind === kind);
    const wearing = (who: Being): number =>
      SUIT.filter((kinds) =>
        who.worn().some(({ thing }) => (kinds as readonly string[]).includes(thing.kind ?? '')),
      ).length;
    const suitCarried = (who: Being): boolean =>
      SUIT.every((kinds) => kinds.some((kind) => carries(who, kind) !== undefined));

    /** A quest thing to someone: their pack, or their bank. */
    function award(who: Being, kind: string): Thing | undefined {
      const made = who.pack?.add(kind, 1) ?? who.bankBox.add(kind, 1);
      if (made) tell(who, SAY.questItem);
      return made;
    }

    // ---- the people ---------------------------------------------------------------------------

    function talk(person: Being, by: Being): void {
      if (!hs() || !by.isPlayer) return;
      const step = stepOfBeing(by);
      switch (person.kind) {
        case 'heplerpaulson': {
          if (use<{ isYoung(who: Being): boolean }>('young')?.isYoung(by)) return tell(by, 502593); // Thou art too young to choose this fate.
          if (step === 'none') {
            setStep(by, 'hepler');
            return story(by, 'hepler');
          }
          if (step === 'hepler') return story(by, 'hepler');
          if (step === 'components' && suitCarried(by)) {
            setStep(by, 'componentsDone');
            award(by, 'map to an unknown shipwreck');
            return story(by, 'heplerSuit');
          }
          if (step === 'componentsDone') return story(by, 'heplerSuit');
          return story(by, 'heplerDone');
        }
        case 'cousteauperron': {
          if (step === 'house') {
            setStep(by, 'cousteau');
            return story(by, 'cousteau');
          }
          if (step === 'cousteau') return story(by, 'cousteau');
          if (step === 'sorcerers') return story(by, 'cousteauScale');
          if (step === 'components') return story(by, 'cousteauPlans');
          return tell(by, SAY.missingOut);
        }
        default: {
          const craftsman = CRAFTSMEN[person.kind];
          if (!craftsman) return;
          if (step !== 'components') return tell(by, SAY.missingOut);
          return story(by, craftsman.story);
        }
      }
    }

    onGive((giver, receiver, thing) => {
      if (!hs() || !giver.isPlayer) return undefined;
      const kind = receiver.kind;
      const step = stepOfBeing(giver);
      const refuse = (): boolean => {
        giver.tellCliloc(SAY.notInterested, receiver);
        return false;
      };
      if (kind === 'heplerpaulson') {
        if (thing.kind !== 'broken shipwreck remains') return refuse();
        if (step === 'hepler') {
          thing.remove();
          setStep(giver, 'heplerDone');
          story(giver, 'heplerDone');
          return true;
        }
        tell(giver, stepIndex(step) >= stepIndex('heplerDone') ? SAY.alreadyDone : SAY.missingOut);
        return false;
      }
      if (kind === 'cousteauperron') {
        if (stepIndex(step) < stepIndex('cousteau')) {
          tell(giver, SAY.missingOut);
          return false;
        }
        if (thing.kind === 'ice wyrm scale' && step === 'cousteau') {
          thing.remove();
          setStep(giver, 'sorcerers');
          story(giver, 'cousteauScale');
          return true;
        }
        if (thing.kind === 'salvager suit plans' && step === 'sorcerers') {
          thing.remove();
          setStep(giver, 'components');
          story(giver, 'cousteauPlans');
          giver.pack?.add(NOTE.kind, 1) ?? giver.bankBox.add(NOTE.kind, 1);
          return true;
        }
        return refuse();
      }
      const craftsman = CRAFTSMEN[kind];
      if (!craftsman) return undefined;
      if (step !== 'components') {
        tell(giver, SAY.missingOut);
        return false;
      }
      if (thing.kind !== craftsman.wants) return refuse();
      thing.remove();
      const piece =
        craftsman.gargish && giver.race === 'gargoyle' ? craftsman.gargish : craftsman.makes;
      giver.pack?.add(piece, 1) ?? giver.bankBox.add(piece, 1);
      story(giver, craftsman.done);
      return true;
    });

    // ---- what comes for those who go looking -------------------------------------------------

    /**
     * Each creature of the chain alive now, by kind: one at a time. Each is saved, with the moment
     * it goes (`data.deepGoneAt`, on the game's clock, which runs on over a restart), so a fight
     * carries on after a restart and the creature still goes when it was to.
     */
    const alive = new Map<string, number>();
    const living = (kind: string): Creature | undefined => {
      const serial = alive.get(kind);
      const one = serial === undefined ? undefined : (shard.being(serial) as Creature | undefined);
      if (one && !one.dead && !one.gone) return one;
      alive.delete(kind);
      return undefined;
    };
    function raise(
      kind: string,
      map: number,
      at: { x: number; y: number; z: number },
      minutes: number,
      jitter = 0,
    ): Creature | undefined {
      if (living(kind)) return undefined;
      const spot = {
        map,
        x: at.x + (jitter ? between(-jitter, jitter) : 0),
        y: at.y + (jitter ? between(-jitter, jitter) : 0),
      };
      const made = engine.makeCreature(kind, { ...spot, z: engine.standableZ(spot) ?? at.z }, 4);
      if (!made) return undefined;
      made.setHome({ map, ...at }, 4);
      alive.set(kind, made.serial);
      made.data['deepGoneAt'] = engine.now() + minutes * 60;
      goesLater(made, minutes * 60);
      shard.emit('boss', { kind, map, ...at });
      return made;
    }
    /** A creature of the chain goes when its time is up, if it still lives. */
    function goesLater(made: Creature, seconds: number): void {
      after(seconds, () => {
        if (made.gone || made.dead) return;
        fought.delete(made.serial);
        engine.remove(made);
        if (made.kind === 'themasterinstructor') platesLater();
      });
    }

    for (const boss of BOSSES)
      region(`exploring the deep: ${boss.name}`, [boss.area], {
        map: boss.map,
        onEnter(who) {
          if (!hs() || !who.isPlayer || stepOfBeing(who) !== boss.step) return;
          raise(boss.kind, boss.map, boss.at, boss.minutes, 5);
        },
      });

    /** Who fought each creature of the chain: the players, by their harm (a pet's is its master's). */
    const FOUGHT = new Set([
      ...BOSSES.map((boss) => boss.kind),
      'themasterinstructor',
      'shadowlord',
    ]);
    const fought = new Map<number, Map<number, number>>();
    onHurt((who, by, amount) => {
      if (who.isPlayer || !FOUGHT.has(who.kind) || amount <= 0) return;
      const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      const done = fought.get(who.serial) ?? new Map<number, number>();
      done.set(player.serial, (done.get(player.serial) ?? 0) + amount);
      fought.set(who.serial, done);
    });
    // As the server starts, the creatures of the chain put back are found again, to go when they were to.
    for (const one of engine.creaturesOfKind((kind) => FOUGHT.has(kind))) {
      const goneAt = one.data['deepGoneAt'];
      if (one.dead || typeof goneAt !== 'number') continue;
      alive.set(one.kind, one.serial);
      goesLater(one, Math.max(0, goneAt - engine.now()));
    }
    const fighters = (victim: Being, killer: Being | undefined): Being[] => {
      const serials = new Set(fought.get(victim.serial)?.keys() ?? []);
      const player = killer?.isPlayer ? killer : killer?.master;
      if (player?.isPlayer) serials.add(player.serial);
      fought.delete(victim.serial);
      return [...serials].flatMap((serial) => {
        const one = shard.being(serial);
        return one?.isPlayer ? [one] : [];
      });
    };

    onDeath((victim, killer) => {
      if (!hs() || victim.isPlayer || !FOUGHT.has(victim.kind)) return;
      if (alive.get(victim.kind) === victim.serial) alive.delete(victim.kind);
      const who = fighters(victim, killer);
      const boss = BOSSES.find((one) => one.kind === victim.kind);
      if (boss) {
        for (const one of who) if (stepOfBeing(one) === boss.step) award(one, boss.drop);
      } else if (victim.kind === 'themasterinstructor') {
        for (const one of who) if (stepOfBeing(one) === 'sorcerers') award(one, 'strongbox key');
        platesLater();
      } else if (victim.kind === 'shadowlord') {
        for (const one of who) {
          const chance = 75 + Math.floor(propertyOf(one, 'luck') / 15);
          if (chance <= random(5000)) continue;
          const kind = SHADOWLORD_ARTIFACTS[random(SHADOWLORD_ARTIFACTS.length)]!;
          const made = one.pack?.add(kind, 1) ?? one.bankBox.add(kind, 1);
          if (!made) continue;
          tell(one, 1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
          shard.emit('artifact', { ...engine.describe(one), artifact: kind });
        }
      }
    });

    // ---- the Shadowlord's ways, the seaweed's pull, the djinn's efreets ---------------------

    function think(self: Creature): void {
      if (!hs()) return;
      if (self.kind === 'diabolicalseaweed') {
        if (!self.ready('pull', 1)) return;
        for (const one of engine.beingsNear(self, 9)) {
          const pulled =
            (one.isPlayer && !one.isStaff) || one.masterSerial !== undefined || one.summoned;
          if (!pulled || one.dead || one.is(self)) continue;
          if (Math.abs(one.x - self.x) < 2 && Math.abs(one.y - self.y) < 2) continue;
          if (engine.forbidden('harm', self, one) !== undefined) continue;
          const to = { map: self.map, x: self.x + between(-1, 1), y: self.y + between(-1, 1) };
          engine.teleport(one, { ...to, z: engine.standableZ(to) ?? self.z });
          one.damage(between(1, 10), self);
        }
      } else if (self.kind === 'djinn') {
        if (!self.ready('efreets', 1)) return;
        for (const one of engine.beingsNear(self, 10)) {
          if (!one.isPlayer || one.isStaff || one.dead || self.mana < 100) continue;
          if (engine.forbidden('harm', self, one) !== undefined) continue;
          self.setMana(self.mana - 50);
          const at = { map: self.map, x: self.x + between(-5, 5), y: self.y + between(-5, 5) };
          const efreet = engine.makeCreature('efreet', { ...at, z: self.z }, 10, undefined, {
            passing: true,
          });
          efreet?.attack(one);
        }
      } else if (self.kind === 'shadowlord') {
        // While his dark wisps are about him, spells are turned back on their casters.
        const wisps = engine
          .beingsNear(self, 20)
          .some((one) => one.kind === 'darkwisp' && !one.dead);
        self.setWard('magicReflect', wisps ? 100 : 0);
      }
    }

    function drained(self: Creature, victims: readonly Being[]): void {
      for (const victim of victims) {
        engine.makeCreature(
          'darkwisp',
          { map: self.map, x: self.x, y: self.y, z: self.z },
          5,
          undefined,
          {
            passing: true,
          },
        );
        // The weaker he is, the likelier a throw.
        if (victim.dead || Math.random() >= 1 - self.hits / self.hitsMax) continue;
        const pick = random(6);
        const throwTo = SHADOWLORD_THROWS[pick];
        const to = throwTo
          ? { map: self.map, x: throwTo[0], y: throwTo[1], z: 0 }
          : { map: self.map, x: self.x, y: self.y, z: self.z };
        engine.teleport(victim, to);
      }
    }

    // ---- the places' rules --------------------------------------------------------------------

    const inPlace = (place: { map: number; rects: readonly Rect[] }, spot: Spot): boolean =>
      (spot.map ?? 0) === place.map && place.rects.some((rect) => inRect(rect, spot.x, spot.y));
    const underwater = (spot: Spot): boolean => inPlace(PLACES.underwater, spot);

    /** Why someone may not go under the lake, in the client's words; nothing if they may. */
    function underwaterProblem(who: Being): number | undefined {
      if (use<Mounts>('mounts')?.isMounted(who) || who.flying) return 1154411; // You must dismount before entering.
      const pets = use<Pets>('pets')?.petsOf(who) ?? [];
      if (pets.some((pet) => pet.kind !== 'paralithode')) return 1154412; // You must leave your pets behind.
      if (stepOfBeing(who) !== 'componentsDone') return SAY.missingOut;
      if (wearing(who) < 4) return 1154413; // You couldn't hope to survive...
      return undefined;
    }

    forbid('step', (who, to) => {
      // The step's spot is said without its map: it is the walker's.
      if (!hs() || who.isStaff || !underwater({ ...to, map: to.map ?? who.map }) || underwater(who))
        return undefined;
      const problem = underwaterProblem(who);
      return problem === undefined ? undefined : { cliloc: problem };
    });
    forbid('creatureStep', (who, to) => {
      if (!hs() || who.isPlayer) return undefined;
      const inside = underwater(who);
      const going = underwater({ ...to, map: to.map ?? who.map });
      if (going && !inside && who.kind !== 'paralithode') return true;
      return undefined;
    });
    // A paralithode out of the lake's water is gone.
    onArrive((who) => {
      if (!hs() || who.isPlayer || who.kind !== 'paralithode' || who.masterSerial === undefined)
        return;
      if (who.data['etdUnderwater'] === true && !underwater(who)) engine.remove(who);
      else if (underwater(who)) who.data['etdUnderwater'] = true;
    });

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs()) return undefined;
      if (
        !inPlace(PLACES.underwater, spot) &&
        !inPlace(PLACES.wreck, spot) &&
        !inPlace(PLACES.house, spot)
      )
        return undefined;
      if (how === 'recallTo' || how === 'gateTo' || how === 'teleportTo')
        return 'You are not allowed to travel there.';
      return 'Thy spell doth not appear to work...';
    }

    // ---- the wreck's ways about ---------------------------------------------------------------

    onArrive((who) => {
      if (!hs() || !who.isPlayer || who.map !== TRAMMEL || !store.get('generated')) return;
      for (const pad of PADS) {
        if (who.x !== pad.from[0] || who.y !== pad.from[1] || Math.abs(who.z - pad.from[2]) > 12)
          continue;
        const from = { map: who.map, x: who.x, y: who.y, z: who.z };
        engine.teleport(who, { map: TRAMMEL, x: pad.to[0], y: pad.to[1], z: pad.to[2] });
        use<Pets>('pets')?.bringAlong(who, from);
        return;
      }
    });

    // ---- the salvage hook ---------------------------------------------------------------------

    function castHook(hook: Thing, by: Being): void {
      if (!by.pack || !hook.isWithin(by.pack)) return tell(by, 1042001); // That must be in your pack for you to use it.
      if (stepOfBeing(by) === 'none') return tell(by, 1154274); // You aren't quite sure what to do with this...
      tell(by, 1154219); // Where do you wish to use this?
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!spot || picked?.being || !hook.exists || !hook.isWithin(by.pack!)) return;
        const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? -5 };
        const deep = use<{ isDeepWater(at: { map: number; x: number; y: number }): boolean }>(
          'fishing',
        )?.isDeepWater(at);
        if (!deep) return tell(by, 1010485); // You can only use this in deep water!
        if (by.distanceTo(at) > 6 || !by.lineTo(at)) return tell(by, 500979); // You cannot see that location.
        hook.consume(1);
        tell(by, 1154220); // You cast the salvage hook...
        for (let tick = 1; tick <= HOOK.ticks; tick++)
          after(tick * HOOK.tickSeconds, () => engine.sparkle(at, 0x352d, tick === 1 ? 0x027 : 0));
        after(HOOK.ticks * HOOK.tickSeconds + 0.5, () => haul(by, at));
      });
    }
    function haul(by: Being, at: { map: number; x: number; y: number; z: number }): void {
      const roll = Math.random();
      if (roll < HOOK.remains) {
        if (by.gone) return;
        award(by, 'broken shipwreck remains');
        tell(by, 1154218); // You pull up the broken remains of a shipwreck!
        shard.emit('salvaged', { ...engine.describe(by), what: 'remains' });
      } else if (roll < HOOK.monsters) {
        const count = between(2, 5);
        for (let i = 0; i < count; i++) {
          const kind = HOOK.creatures[random(HOOK.creatures.length)]!;
          // Up only for a while: not saved.
          const made = engine.makeCreature(
            kind,
            { ...at, x: at.x + between(-2, 2), y: at.y + between(-2, 2) },
            5,
            undefined,
            { passing: true },
          );
          if (!made) continue;
          if (!by.gone && !by.dead) made.attack(by);
          after(
            HOOK.creatureMinutes * 60,
            () => void (!made.gone && !made.dead && engine.remove(made)),
          );
        }
        shard.emit('salvaged', { ...engine.describe(by), what: 'creatures', count });
      }
    }

    // ---- the things ---------------------------------------------------------------------------

    function useThing(thing: Thing, by: Being): void {
      if (!hs()) return;
      const kind = thing.kind ?? '';
      const own =
        typeof thing.data['words'] === 'number' ? (thing.data['words'] as number) : undefined;
      switch (kind) {
        case 'special salvage hook':
          return castHook(thing, by);
        case 'exploring the deep scroll': {
          const scroll = SCROLLS.find((one) => one.kind === thing.data['scroll']);
          if (scroll) return read(by, scroll.title, scroll.author, scroll.words);
          return;
        }
        case NOTE.kind:
          return read(by, NOTE.title, undefined, NOTE.words);
        case 'cousteaus house door':
          return useDoor(thing, by);
        case 'cousteaus belongings':
          return lookAtClue(thing, by);
        case 'sorcerers plate':
          return usePlate(thing, by);
        case 'pure reagent source':
          return takeReagent(thing, by);
        case 'sorcerers chest':
          return tell(by, 1154226); // The chest is locked tight.
        case 'strongbox key':
          return useStrongboxKey(thing, by);
        case 'locker key':
          return useLockerKey(thing, by);
        case 'storage locker':
          return tell(by, 502503); // That is locked.
        case 'wooden barrel':
          // Double-clicked, it is set upon as a creature is (game/combat/damageable.ts).
          return void use<Damageable>('damageable')?.attack(by, thing);
        case 'winch lever':
          return pullLever(thing, by);
        case 'ship ladder':
          return climb(thing, by);
        case 'gravewater whirlpool':
          return whirl(thing, by);
        default:
          if (own !== undefined) return by.tellCliloc(own, by);
      }
    }

    function stepOn(thing: Thing, who: Being): void {
      if (!hs() || !who.isPlayer) return;
      if (thing.kind === 'cargo hatch' && thing.spot && thing.spot.z === HATCH.open)
        engine.teleport(who, { map: TRAMMEL, ...HATCH.fallsTo });
    }

    function receive(thing: Thing, given: Thing, by: Being): boolean | undefined {
      if (!hs()) return undefined;
      if (thing.kind !== 'winch assembly') return undefined;
      const part = given.kind ?? '';
      if (!(WINCH_PARTS as readonly string[]).includes(part)) return false;
      const parts = { ...((thing.data['parts'] as Record<string, boolean>) ?? {}) };
      if (parts[part]) return false;
      parts[part] = true;
      thing.set('parts', parts);
      given.remove();
      void by;
      return true;
    }

    function tooltip(thing: Thing): readonly { cliloc: number; args?: string }[] {
      const kind = thing.kind ?? '';
      const lines: { cliloc: number; args?: string }[] = [];
      if (kind === 'winch assembly') {
        const parts = (thing.data['parts'] as Record<string, boolean>) ?? {};
        for (const part of WINCH_PARTS) {
          const [there, missing] = [
            {
              'fly wheel': 1154448,
              'wire spool': 1154449,
              'power core': 1154450,
              'bearing assembly': 1154451,
            }[part],
            {
              'fly wheel': 1154432,
              'wire spool': 1154434,
              'power core': 1154435,
              'bearing assembly': 1154436,
            }[part],
          ];
          lines.push({ cliloc: parts[part] ? there : missing });
        }
      }
      if (kind === 'storage locker') {
        const locker = LOCKERS.find((one) => one.part === thing.data['part']);
        if (locker) lines.push({ cliloc: 1154425, args: `#${locker.label}` }); // REPLACEMENT PARTS: ~1_PART~
      }
      if (kind === 'sorcerers plate') {
        const reagent = REAGENTS.find((one) => one.kind === thing.data['reagent']);
        if (reagent) lines.push({ cliloc: 1154248, args: `#${reagent.clue}` }); // The Plate is Inscribed: ~1_CLUE~
      }
      if (thing.data['questItem'] === true) lines.push({ cliloc: 1072351 }); // Quest Item
      const expires = thing.data['expires'];
      if (typeof expires === 'number')
        lines.push({
          cliloc: 1072517, // Lifespan: ~1_val~ seconds
          args: String(
            Math.max(0, Math.round(expires >= REAL ? expires - clock() : (LIFESPANS[kind] ?? 0))),
          ),
        });
      return lines;
    }

    /**
     * Quest things last only so long, wherever they are: in the pack, worn,
     * in the bank however deep, on the ground or in a house. Every such
     * thing in the world, by serial: made afresh as the server starts and
     * added to as each is made.
     */
    const lastingThings = new Set<number>();
    after(0, () => {
      for (const one of engine.madeAs(Object.keys(LIFESPANS))) lastingThings.add(one.serial);
    });
    every(10, () => {
      const now = clock();
      for (const serial of [...lastingThings]) {
        const thing = shard.thing(serial);
        if (!thing?.exists) {
          lastingThings.delete(serial);
          continue;
        }
        const expires = thing.data['expires'];
        const life = thing.kind ? LIFESPANS[thing.kind] : undefined;
        if (typeof expires !== 'number' || !life) continue;
        // One whose time was written by the game's own clock begins its while again.
        if (expires < REAL) {
          thing.set('expires', now + life);
          continue;
        }
        if (expires > now) continue;
        thing.holder?.tellCliloc(1072515, undefined, { args: thing.name }); // The ~1_name~ expired...
        lastingThings.delete(serial);
        thing.remove();
      }
    });

    // Cousteau's house: its door opens to those Hepler has sent, and from inside.
    function useDoor(door: Thing, by: Being): void {
      const inside = inPlace(PLACES.house, by);
      if (inside || by.isStaff || stepIndex(stepOfBeing(by)) >= stepIndex('heplerDone')) {
        if (!inside && !by.isStaff) by.tellCliloc(1154223, by); // *You knock on the door but there is no answer. You decide to let yourself in...*
        if (engine.swingDoor(door))
          after(20, () => void (door.exists && engine.doorIsOpen(door) && engine.swingDoor(door)));
        return;
      }
      by.tellCliloc(502503, by); // That is locked.
    }

    /** What each character has looked at in the house, by its clues. */
    const looked = new Map<number, Set<string>>();
    onLogout((who) => void looked.delete(who.serial));
    function lookAtClue(thing: Thing, by: Being): void {
      const clue = HOUSE.clues.find((one) => one.clue === thing.data['clue']);
      if (!clue) return;
      by.tellCliloc(clue.says, by);
      const seen = looked.get(by.serial) ?? new Set<string>();
      seen.add(clue.clue);
      looked.set(by.serial, seen);
      if (seen.size === HOUSE.clues.length && stepOfBeing(by) === 'heplerDone') {
        looked.delete(by.serial);
        setStep(by, 'house');
      }
    }

    // ---- the Sorcerer's Dungeon -------------------------------------------------------------

    function usePlate(plate: Thing, by: Being): void {
      tell(by, 1154254); // What do you wish to put on the plate?
      by.pickThen((picked) => {
        const reagent = picked?.thing;
        if (!reagent || !plate.exists) return;
        if (!by.pack || !reagent.isWithin(by.pack)) return tell(by, 1054107); // This item must be in your backpack.
        if (!REAGENTS.some((one) => one.kind === reagent.kind)) return by.tellCliloc(1154255, by); // *You place the item on the plate but it simply melts away...*
        if (stepOfBeing(by) !== 'sorcerers') return tell(by, SAY.missingOut);
        if (reagent.kind !== plate.data['reagent'] || typeof plate.data['holds'] === 'number')
          return tell(by, 500309); // Nothing Happens.
        by.tellCliloc(1154256, by); // *You place the reagent on the plate and hear an ominous click in the background...*
        const spot = plate.spot!;
        reagent.place({
          map: plate.map ?? ILSHENAR,
          x: spot.x,
          y: spot.y,
          z: (spot.z ?? PLATE_Z) + 1,
        });
        reagent.setFixed(true);
        plate.set('holds', reagent.serial);
        checkPlates();
      });
    }
    function checkPlates(): void {
      const plates = placed()
        .plates.map((one) => shard.thing(one.serial))
        .filter((one) => one?.exists);
      if (plates.length !== REAGENTS.length) return;
      if (!plates.every((one) => typeof one!.data['holds'] === 'number')) return;
      if (!raise('themasterinstructor', ILSHENAR, ANSHU.at, ANSHU.minutes)) return;
      for (const plate of plates) {
        shard.thing(plate!.data['holds'] as number)?.remove();
        plate!.remove();
      }
      keep({ ...placed(), plates: [] });
    }
    /** The plates are laid again ten minutes after Anshu is gone: the moment is kept, by the real clock. */
    function platesLater(): void {
      store.set('platesAt', Date.now() + ANSHU.platesAgain * 60_000);
    }
    const anshuAbout = (): boolean =>
      living('themasterinstructor') !== undefined ||
      engine.creaturesOfKind((kind) => kind === 'themasterinstructor').some((one) => !one.dead);
    // With no plates and no Anshu, the plates are laid when their moment has come (at once, where none was kept).
    every(30, () => {
      if (!hs() || !store.get('generated')) return;
      if (placed().plates.some((one) => shard.thing(one.serial)?.exists) || anshuAbout()) return;
      if ((store.get<number>('platesAt') ?? 0) > Date.now()) return;
      layPlates();
    });
    function layPlates(): void {
      if (!store.get('generated')) return;
      store.delete('platesAt');
      const kept = placed();
      if (kept.plates.some((one) => shard.thing(one.serial)?.exists)) return;
      const plates = REAGENTS.flatMap((reagent) => {
        const plate = shard.create('sorcerers plate', {
          map: ILSHENAR,
          x: PLATE_X,
          y: reagent.plate,
          z: PLATE_Z,
        });
        if (!plate) return [];
        plate.setFixed(true);
        plate.set('reagent', reagent.kind);
        return [{ serial: plate.serial, kind: reagent.kind }];
      });
      keep({ ...placed(), plates });
    }
    function takeReagent(source: Thing, by: Being): void {
      const kind = source.data['reagent'];
      if (typeof kind !== 'string') return;
      if (stepOfBeing(by) !== 'sorcerers') return tell(by, SAY.missingOut);
      if (carries(by, kind)) return tell(by, 1154331); // You already have one of these. You don't need another.
      award(by, kind);
    }
    function useStrongboxKey(key: Thing, by: Being): void {
      if (!by.pack || !key.isWithin(by.pack)) return tell(by, 1054107);
      by.pickThen((picked) => {
        const chest = picked?.thing;
        if (!chest || chest.kind !== 'sorcerers chest' || !key.exists) return tell(by, 501666); // You can't unlock that!
        if (!chest.spot || by.distanceTo({ map: chest.map ?? by.map, ...chest.spot }) > 2)
          return tell(by, 500295); // You are too far away to do that.
        if (stepOfBeing(by) !== 'sorcerers') return tell(by, SAY.missingOut);
        key.remove();
        by.pack?.add('salvager suit plans', 1) ?? by.bankBox.add('salvager suit plans', 1);
        tell(by, 1154228); // You unlock the strongbox and take the plans from within.
      });
    }

    // ---- the wreck's lockers and barrels -----------------------------------------------------

    /** The ring of eight about a locker, and the square of seventy-two about that. */
    const RING: readonly (readonly [number, number])[] = [
      [0, 1],
      [1, 1],
      [1, 0],
      [1, -1],
      [0, -1],
      [-1, -1],
      [-1, 0],
      [-1, 1],
    ];
    const SQUARE: readonly (readonly [number, number])[] = (() => {
      const out: [number, number][] = [];
      for (let x = -4; x <= 4; x++)
        for (let y = 4; y >= -4; y--) if (Math.abs(x) > 1 || Math.abs(y) > 1) out.push([x, y]);
      return out;
    })();

    function barrelsFor(locker: Thing, part: string): number[] {
      const spot = locker.spot!;
      const map = locker.map ?? TRAMMEL;
      const made: number[] = [];
      const wooden = random(RING.length);
      const keyAt = random(SQUARE.length);
      const put = (dx: number, dy: number, data: Record<string, unknown>): void => {
        const at = { map, x: spot.x + dx, y: spot.y + dy };
        const barrel = shard.create('wooden barrel', {
          ...at,
          z: engine.standableZ(at) ?? spot.z ?? 0,
        });
        if (!barrel) return;
        barrel.setFixed(true);
        barrel.set('locker', locker.serial);
        use<Damageable>('damageable')?.make(barrel, {
          hits: BARREL_HITS,
          owner: 'exploring-the-deep',
        });
        for (const [key, value] of Object.entries(data)) barrel.set(key, value);
        made.push(barrel.serial);
      };
      RING.forEach(([dx, dy], i) => put(dx, dy, i === wooden ? {} : { metal: true }));
      SQUARE.forEach(([dx, dy], i) => put(dx, dy, i === keyAt ? { key: part } : {}));
      return made;
    }

    /** A blow at a barrel: its sound; the harm the blow does. */
    function struck(barrel: Thing, _by: Being | undefined, amount: number): number {
      if (barrel.kind !== 'wooden barrel') return 0;
      if (barrel.spot) engine.soundAt({ map: barrel.map ?? TRAMMEL, ...barrel.spot }, 0x13e);
      return amount;
    }
    /** A barrel struck to nothing breaks. */
    function destroyed(barrel: Thing, by: Being | undefined): void {
      if (barrel.kind === 'wooden barrel' && by) shatter(barrel, by);
    }

    function shatter(barrel: Thing, by: Being): void {
      const spot = { map: barrel.map ?? TRAMMEL, ...barrel.spot!, z: barrel.spot!.z ?? 0 };
      const locker = barrel.data['locker'] as number | undefined;
      const key = barrel.data['key'] as string | undefined;
      const metal = barrel.data['metal'] === true;
      forgetBarrel(locker, barrel.serial);
      barrel.remove();
      if (metal) {
        // An iron barrel stands in its place, which nothing breaks.
        const iron = shard.create('metal barrel', spot);
        iron?.setFixed(true);
        if (iron) rememberBarrel(locker, iron.serial);
        return;
      }
      if (key) {
        const made = shard.create('locker key', spot);
        made?.set('part', key);
        return;
      }
      // What is left of it lies half an hour, or until its locker is stood about with barrels again.
      const debris = shard.create('barrel debris', spot, 1, { passing: true });
      debris?.setFixed(true);
      if (debris) {
        rememberBarrel(locker, debris.serial);
        engine.later(30 * 60, () => {
          if (!debris.exists) return;
          forgetBarrel(locker, debris.serial);
          debris.remove();
        });
      }
      switch (random(3)) {
        case 0: {
          // It bursts: those near take the debris.
          const range = between(2, 4);
          const least = Math.max(1, 30 + random(30) - range * 10);
          const most = least + random(100);
          engine.sparkle(spot, 0x36bd, 0x307);
          for (const one of engine.beingsNear(spot, range))
            if (one.isPlayer && !one.isStaff && !one.dead) {
              one.tellCliloc(1154447, one); // *The barrel explodes sending deadly debris hurdling in your direction!*
              one.damage(between(least, most));
            }
          break;
        }
        case 1: {
          // Poison drifts from it.
          const range = between(2, 4);
          engine.sparkle(spot, 0x36b0, 0x229);
          for (const one of engine.beingsNear(spot, range))
            if (one.isPlayer && !one.isStaff && !one.dead) {
              one.tellCliloc(1154446, one); // *Poisonous vapor escapes the barrel!*
              one.poison(3);
            }
          break;
        }
        default: {
          const kind = ['seasnake', 'shiprat', 'shipbat', 'shipbat', 'shiprat', 'seasnake'][
            random(8)
          ];
          if (kind) engine.makeCreature(kind, spot, 5)?.attack(by);
        }
      }
      for (const graphic of [0x1db7, 0x1eb1, 0x1db8, 0x1879])
        // barrel hoops, staves, a lid, copper wire
        if (Math.random() < 0.05) shard.create(graphic, spot);
    }
    function forgetBarrel(locker: number | undefined, serial: number): void {
      const kept = placed();
      const one = kept.lockers.find((l) => l.serial === locker);
      if (!one) return;
      one.barrels = one.barrels.filter((b) => b !== serial);
      keep(kept);
    }
    function rememberBarrel(locker: number | undefined, serial: number): void {
      const kept = placed();
      const one = kept.lockers.find((l) => l.serial === locker);
      if (!one) return;
      one.barrels.push(serial);
      keep(kept);
    }

    function useLockerKey(key: Thing, by: Being): void {
      if (!by.pack || !key.isWithin(by.pack)) return tell(by, 1054107);
      by.pickThen((picked) => {
        const locker = picked?.thing;
        if (!locker || locker.kind !== 'storage locker' || !key.exists) return tell(by, 501666); // You can't unlock that!
        if (!locker.spot || by.distanceTo({ map: locker.map ?? by.map, ...locker.spot }) > 1)
          return tell(by, 500295);
        if (locker.data['part'] !== key.data['part']) return tell(by, 501666);
        const kept = placed();
        const one = kept.lockers.find((l) => l.serial === locker.serial);
        if (!one || one.restartAt !== undefined) return tell(by, 501666);
        key.remove();
        tell(by, 1154228); // *The locker opens with a click*
        award(by, one.part);
        restartLocker(one.serial);
      });
    }
    function restartLocker(serial: number): void {
      const kept = placed();
      const one = kept.lockers.find((l) => l.serial === serial);
      if (!one) return;
      for (const barrel of one.barrels) shard.thing(barrel)?.remove();
      one.barrels = [];
      one.restartAt = clock() + LOCKER_RESTART_MINUTES * 60;
      keep(kept);
    }
    /** Whether a locker's key is still to be had: in a barrel not yet broken, or made and not yet run out or lost. */
    function keyLeft(one: Placed['lockers'][number]): boolean {
      if (one.barrels.some((serial) => shard.thing(serial)?.data['key'] !== undefined)) return true;
      return [...lastingThings].some((serial) => {
        const key = shard.thing(serial);
        return key?.exists === true && key.kind === 'locker key' && key.data['part'] === one.part;
      });
    }
    // A locker opened is stood about with barrels again ten minutes after; so is one whose key has
    // run out or been lost before it was opened, or none could ever be.
    every(30, () => {
      if (!hs()) return;
      for (const one of placed().lockers)
        if (one.restartAt === undefined && one.barrels.length > 0 && !keyLeft(one))
          restartLocker(one.serial);
      const kept = placed();
      let changed = false;
      for (const one of kept.lockers) {
        if (one.restartAt === undefined) continue;
        if (one.restartAt >= REAL && one.restartAt > clock()) continue;
        const locker = shard.thing(one.serial);
        if (!locker?.exists) continue;
        one.barrels = barrelsFor(locker, one.part);
        one.restartAt = undefined;
        changed = true;
      }
      if (changed) keep(kept);
    });

    // ---- the winch, the hatch and the Shadowlord ---------------------------------------------

    function pullLever(lever: Thing, by: Being): void {
      const winch = shard.thing(placed().winch ?? -1);
      const parts = (winch?.data['parts'] as Record<string, boolean>) ?? {};
      if (!winch || !WINCH_PARTS.every((part) => parts[part])) return tell(by, 500309); // Nothing Happens.
      winch.set('parts', {});
      void lever;
      // The hatch comes down over three seconds, and stays open half an hour.
      const tiles = placed()
        .hatch.map((serial) => shard.thing(serial))
        .filter((t) => t?.exists);
      for (const step of [1, 2, 3])
        after(step, () => {
          for (const tile of tiles) {
            const spot = tile!.spot!;
            const z = step === 3 ? HATCH.open : HATCH.z - step * 3;
            tile!.place({ map: TRAMMEL, x: spot.x, y: spot.y, z });
            if (step === 3) tile!.setHue(1);
          }
          engine.sparkle({ map: TRAMMEL, ...HATCH }, 0x36cb, step === 1 ? 0x2 : 0);
        });
      // The moment it shuts is kept (on the game's clock, which runs on over a restart).
      store.set('hatchShutAt', engine.now() + 30 * 60);
      after(30 * 60, shutHatch);
      const lord = raise('shadowlord', TRAMMEL, SHADOWLORD.at, SHADOWLORD.minutes);
      if (lord) {
        const which = random(3);
        lord.setName(['Astaroth', 'Faulinei', 'Nosfentor'][which]!);
        lord.data['shadowlordOf'] = 1154453 + which;
        shard.emit('shadowlord', { ...engine.describe(by), name: lord.name });
      }
    }

    function shutHatch(): void {
      const at = store.get<number>('hatchShutAt');
      // Opened again since this was to shut it: the later moment shuts it.
      if (at !== undefined && at > engine.now() + 1) return;
      store.delete('hatchShutAt');
      for (const serial of placed().hatch) {
        const tile = shard.thing(serial);
        const spot = tile?.exists ? tile.spot : undefined;
        if (!tile || !spot || spot.z === HATCH.z) continue;
        tile.place({ map: TRAMMEL, x: spot.x, y: spot.y, z: HATCH.z });
        tile.setHue(2969);
      }
    }
    // After a restart the hatch shuts when it was to (at once, where no moment was kept).
    after(1, () => {
      if (!hs() || !store.get('generated')) return;
      const left = (store.get<number>('hatchShutAt') ?? 0) - engine.now();
      if (left > 0) after(left, shutHatch);
      else shutHatch();
    });

    // ---- ladders, the rope and the whirlpool --------------------------------------------------

    function climb(ladder: Thing, by: Being): void {
      const spot = ladder.spot;
      if (!spot || by.distanceTo({ map: ladder.map ?? by.map, ...spot }) > 2) return;
      const to = ladder.data['to'] as [number, number, number] | undefined;
      const map = Number(ladder.data['toMap'] ?? TRAMMEL);
      if (!to) return;
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      engine.teleport(by, { map, x: to[0], y: to[1], z: to[2] });
      if (map === by.map) use<Pets>('pets')?.bringAlong(by, from);
    }

    function whirl(pool: Thing, by: Being): void {
      const spot = pool.spot;
      if (!spot || by.distanceTo({ map: pool.map ?? by.map, ...spot }) > 2) return;
      if (wearing(by) < 4) return tell(by, 1154413); // You couldn't hope to survive...
      if (by.criminal) return tell(by, 1005561); // Thou'rt a criminal and cannot escape so easily.
      const [x, y, z] = WHIRLPOOL.to;
      engine.teleport(by, { map: TRAMMEL, x, y, z });
      engine.soundAt({ map: TRAMMEL, x, y, z }, 0x026);
      if (stepOfBeing(by) !== 'componentsDone') return;
      after(1, () => {
        if (by.gone) return;
        // From Endless Journey, one on the Town Cryer's Exploring the Deep has its title by the quest's deed instead.
        if (use<{ salvaged?(who: Being): boolean }>('town-cryer-quests')?.salvaged?.(by)) return;
        const titles = use<Collections>('collections');
        const granted = titles
          ? titles.grantTitle(by, TITLE)
          : !(by.saved['rewardTitles'] as number[] | undefined)?.includes(TITLE) &&
            (by.save('rewardTitles', [...((by.saved['rewardTitles'] as number[]) ?? []), TITLE]),
            true);
        if (!granted) return;
        by.tellCliloc(1155605, undefined, { args: `#${TITLE}` }); // Thou hath been bestowed the title ~1_TITLE~!
        shard.emit('title', { ...engine.describe(by), title: TITLE });
      });
    }

    // ---- placing it all -----------------------------------------------------------------------

    function generate(): number {
      if (!hs()) return 0;
      const open = (map: number): boolean =>
        engine.maps().some((one) => one.id === map && one.open);
      if (store.get('generated') === true) return 0;
      const kept: Placed = { spawners: [], things: [], lockers: [], plates: [], hatch: [] };
      let made = 0;
      const put = (
        what: string | number,
        map: number,
        x: number,
        y: number,
        z: number,
        dress?: (thing: Thing) => void,
      ): Thing | undefined => {
        if (!open(map)) return undefined;
        const thing = shard.create(what, { map, x, y, z });
        if (!thing) return undefined;
        thing.setFixed(true);
        dress?.(thing);
        kept.things.push(thing.serial);
        made++;
        return thing;
      };
      for (const one of PEOPLE) {
        if (!open(one.map)) continue;
        kept.spawners.push(
          engine.addSpawner({
            kind: one.kind,
            count: 1,
            map: one.map,
            x: one.x,
            y: one.y,
            z: one.z,
            range: 1,
            respawnSeconds: 300,
          }).id,
        );
        made++;
      }
      // The Sorcerer's Dungeon's rock mites.
      if (open(ILSHENAR)) {
        kept.spawners.push(
          engine.addSpawner({
            kind: 'rockmite',
            count: 2,
            map: ILSHENAR,
            x: 122,
            y: 10,
            z: -28,
            range: 5,
            respawnSeconds: 300,
          }).id,
        );
        made++;
      }
      // Cousteau's house.
      const door = put('cousteaus house door', TRAMMEL, HOUSE.door.x, HOUSE.door.y, HOUSE.door.z);
      kept.door = door?.serial;
      for (const clue of HOUSE.clues)
        put('cousteaus belongings', TRAMMEL, clue.x, clue.y, clue.z, (thing) => {
          engine.setGraphic(thing, clue.graphic);
          thing.setHue(clue.hue);
          thing.set('clue', clue.clue);
        });
      for (const [graphic, x, y, z] of HOUSE.scenery) put(graphic, TRAMMEL, x, y, z);
      // Cousteau's camp, and the crystals by the ice wyrm's lair.
      for (const [graphic, dx, dy, dz] of CAMP)
        put(graphic, TRAMMEL, CAMP_AT.x + dx, CAMP_AT.y + dy, CAMP_AT.z + dz);
      for (const [x, y, z] of ICE_CRYSTALS)
        put(ICE_CRYSTAL_LOOKS[random(ICE_CRYSTAL_LOOKS.length)]!, TRAMMEL, x, y, z, (thing) =>
          thing.setHue(2729),
        );
      // The scrolls.
      for (const scroll of SCROLLS)
        put(
          'exploring the deep scroll',
          scroll.map,
          scroll.at[0],
          scroll.at[1],
          scroll.at[2],
          (thing) => {
            thing.set('scroll', scroll.kind);
            if (scroll.map === ILSHENAR) engine.setGraphic(thing, 0x46b2);
          },
        );
      // The Sorcerer's Dungeon: the reagents' places and the chest (the plates are laid below).
      for (const reagent of REAGENTS)
        put('pure reagent source', ILSHENAR, reagent.at.x, reagent.at.y, reagent.at.z, (thing) => {
          engine.setGraphic(
            thing,
            {
              'perfect black pearl': 0xf7a,
              'bursting brimstone': 0xf7f,
              'bright daemon blood': 0xf7d,
              'mighty mandrake': 0xf86,
              'burly bone': 0xf7e,
            }[reagent.kind],
          );
          thing.set('reagent', reagent.kind);
        });
      put('sorcerers chest', ILSHENAR, SORCERERS_CHEST.x, SORCERERS_CHEST.y, SORCERERS_CHEST.z);
      // Gravewater Lake: the whirlpool, the sign, the ankh and the hitching post.
      const [wx, wy, wz] = WHIRLPOOL.at;
      put('gravewater whirlpool', MALAS, wx, wy, wz);
      put(LAKESIDE.ankh.graphic, MALAS, LAKESIDE.ankh.x, LAKESIDE.ankh.y, LAKESIDE.ankh.z);
      put(0x2, MALAS, LAKESIDE.ankh.x, LAKESIDE.ankh.y + 1, LAKESIDE.ankh.z);
      put('dungeon hitching post', MALAS, LAKESIDE.post.x, LAKESIDE.post.y, LAKESIDE.post.z);
      for (const sign of SIGNS)
        put('exploring the deep sign', sign.map, sign.at[0], sign.at[1], sign.at[2], (thing) => {
          engine.setGraphic(thing, sign.graphic);
          thing.set('words', sign.words);
        });
      // The wreck.
      for (const ladder of LADDERS)
        put('ship ladder', TRAMMEL, ladder.at[0], ladder.at[1], ladder.at[2], (thing) => {
          engine.setGraphic(thing, ladder.graphic);
          thing.set('to', [...ladder.to]);
          thing.set('toMap', ladder.map);
        });
      for (const [graphic, x, y] of WRECK_DOORS)
        put(graphic, TRAMMEL, x, y, 0, (thing) => thing.setHue(2952));
      for (const [graphic, x, y, z] of WINCH_SCENERY) put(graphic, TRAMMEL, x, y, z);
      const winch = put('winch assembly', TRAMMEL, WINCH.x, WINCH.y, WINCH.z);
      kept.winch = winch?.serial;
      put('winch lever', TRAMMEL, LEVER.x, LEVER.y, LEVER.z);
      if (open(TRAMMEL))
        for (const [dx, dy] of HATCH_TILES) {
          const tile = shard.create('cargo hatch', {
            map: TRAMMEL,
            x: HATCH.x + dx,
            y: HATCH.y + dy,
            z: HATCH.z,
          });
          if (!tile) continue;
          tile.setFixed(true);
          kept.hatch.push(tile.serial);
          made++;
        }
      if (open(TRAMMEL))
        for (const one of LOCKERS) {
          const locker = shard.create('storage locker', {
            map: TRAMMEL,
            x: one.x,
            y: one.y,
            z: one.z,
          });
          if (!locker) continue;
          locker.setFixed(true);
          locker.set('part', one.part);
          kept.lockers.push({
            serial: locker.serial,
            part: one.part,
            barrels: barrelsFor(locker, one.part),
          });
          made++;
        }
      keep(kept);
      store.set('generated', true);
      layPlates();
      made += REAGENTS.length;
      return made;
    }

    function remove(): number {
      const kept = placed();
      let taken = 0;
      for (const id of kept.spawners) if (engine.removeSpawner(id)) taken++;
      const serials = [
        ...kept.things,
        ...kept.hatch,
        ...kept.plates.map((one) => one.serial),
        ...kept.lockers.flatMap((one) => [one.serial, ...one.barrels]),
      ];
      for (const plate of kept.plates) {
        const holds = shard.thing(plate.serial)?.data['holds'];
        if (typeof holds === 'number') shard.thing(holds)?.remove();
      }
      for (const serial of serials) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      for (const kind of [...alive.keys()]) {
        const one = living(kind);
        if (one) engine.remove(one);
      }
      store.delete('placed');
      store.delete('generated');
      store.delete('platesAt');
      return taken;
    }

    function staff(action: string): string | { error: string } {
      if (!hs()) return { error: 'Exploring the Deep is from High Seas on.' };
      if (action === 'place') {
        const made = generate();
        return made > 0
          ? `Placed Exploring the Deep: ${made} people's spawners and things.`
          : 'Exploring the Deep stands already, or its facets are not open.';
      }
      if (action === 'remove')
        return `Took away ${remove()} of Exploring the Deep's spawners and things.`;
      if (action === 'reset') {
        for (const kind of [...alive.keys()]) {
          const one = living(kind);
          if (one) engine.remove(one);
        }
        const kept = placed();
        for (const one of kept.lockers) one.restartAt = clock();
        keep(kept);
        const winch = shard.thing(kept.winch ?? -1);
        winch?.set('parts', {});
        layPlates();
        return "Exploring the Deep's creatures are gone, its lockers and plates are made ready again, and the winch is bare.";
      }
      return { error: 'Say the action: place, remove or reset.' };
    }

    function status(): Record<string, unknown> {
      const kept = placed();
      const steps: Record<string, number> = {};
      for (const who of shard.players()) {
        const step = stepOfBeing(who);
        if (step !== 'none') steps[step] = (steps[step] ?? 0) + 1;
      }
      const winch = shard.thing(kept.winch ?? -1);
      const parts = (winch?.data['parts'] as Record<string, boolean>) ?? {};
      return {
        placed: store.get('generated') === true,
        people: kept.spawners.length,
        things: kept.things.length + kept.hatch.length + kept.plates.length + kept.lockers.length,
        lockers: kept.lockers.map((one) => ({
          part: one.part,
          barrels: one.barrels.length,
          readyInSeconds:
            one.restartAt === undefined ? 0 : Math.max(0, Math.round(one.restartAt - clock())),
        })),
        plates: kept.plates.length,
        winchParts: WINCH_PARTS.filter((part) => parts[part]),
        alive: [...alive.keys()].flatMap((kind) => {
          const one = living(kind);
          return one
            ? [
                {
                  kind,
                  serial: one.serial,
                  name: one.name,
                  hits: one.hits,
                  hitsMax: one.hitsMax,
                  map: one.map,
                  x: one.x,
                  y: one.y,
                },
              ]
            : [];
        }),
        playersBySteps: steps,
      };
    }

    function describe(saved: Readonly<Record<string, unknown>>) {
      const step = stepOf(saved);
      const titles = Array.isArray(saved['rewardTitles'])
        ? (saved['rewardTitles'] as number[])
        : [];
      return {
        step,
        stepNumber: stepIndex(step),
        of: STEPS.length - 1,
        title: titles.includes(TITLE),
      };
    }

    command('exploringthedeep', {
      access: 'gm',
      usage: 'exploringthedeep [place | remove | reset | step <0-7>]',
      help: "says how Exploring the Deep stands; place puts its people and things, remove takes them away, reset readies its lockers and plates; step sets one's own step",
      run(by, args) {
        if (args[0] === 'step') {
          const n = Number(args[1]);
          const step = STEPS[n];
          if (!step) return by.tell('Say a step from 0 to 7.');
          setStep(by, step);
          return by.tell(`Your step in Exploring the Deep is now ${step}.`);
        }
        if (args[0]) {
          const said = staff(args[0]);
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        const now = status();
        by.tell(
          `Exploring the Deep: ${now['placed'] ? 'placed' : 'not placed'}; your step is ${stepOfBeing(by)}.`,
        );
      },
    });

    provide('exploring-the-deep', {
      stepOf: stepOfBeing,
      setStep,
      talk,
      use: useThing,
      receive,
      stepOn,
      tooltip,
      lasting: (thing: Thing) => void lastingThings.add(thing.serial),
      think,
      drained,
      travelForbidden,
      generate,
      remove,
      staff,
      status,
      describe,
      struck,
      destroyed,
      thingMenu: () => [],
      menu: () => [],
    } satisfies ExploringTheDeep);
  },
  {
    since: 'hs',
    about:
      "Exploring the Deep (Publish 83): Hepler Paulson's chain, from the remains of a shipwreck through Cousteau Perron, the Sorcerer's Dungeon and the four craftsmen of the Salvager's Suit, to the wreck of the BMV Ararat under Gravewater Lake and the Shadowlord in its hold.",
  },
);
