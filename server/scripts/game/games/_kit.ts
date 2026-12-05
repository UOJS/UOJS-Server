import type { Being, Thing } from '@uojs/server/scripting';
import type { Mounts } from '../creatures/mounts.ts';
import type { Instance } from '../instances/_api.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * A fresh kit: everyone on a run on the same footing. As they come onto the
 * field they are set aside from what they bring with them (cured of poison,
 * out of hiding, off their mount, or refused at the gate while they ride),
 * handed what the run gives them (made as the game's own and blessed, put on
 * if the game says so), and given the game's own health, which stands in for
 * their hit points while they are on the field. As they go, everything is put
 * back as it was: their hits as they came (never below 1, never above what
 * they can have), their stamina and mana if the game asks, what was handed
 * them taken away, and what it took off them put back on.
 *
 * What they came with is saved on the character (`saveKey`), so that one on a
 * field as the shard stops, or as the scripts are read again, comes back into
 * the game as they were: put back as they log in, and handed to the game
 * (`back`) for anything more it does (sending them back where they went in).
 *
 * The game's health is shown in their own hit points, in proportion: full
 * health is all their hits, half is half; one hit while they have fallen. It
 * is shown again each quarter of a second (or each round of the game's own,
 * `pace: false`, then `showAll`), so that the character's own regeneration
 * changes nothing on the field. A moment's grace after each hurt (`grace`)
 * keeps a crowd from landing more than so many touches a second; a ward takes
 * so much off each one, though at least one always lands. Health gone, the
 * game says what comes of it (`fell`): a second wind, or the revive part's
 * fall.
 *
 * A field may be seen by a light and a weather of its own (`light`, `weather`), set as they come on
 * and put back as they go. And someone may take another body for the run (`become`: a beast's,
 * say): their own given back as they go, as they come back after a restart, or when the game says
 * (`ownBody`).
 */

/** What someone came onto the field with, saved on their character until they are put back. */
export interface KitHome {
  map: number;
  x: number;
  y: number;
  z: number;
  hits: number;
  /** Their stamina and mana as they came: kept only where the game puts them back. */
  stam?: number;
  mana?: number;
  /** What was handed to them for the run, by serial: taken away as they go. */
  items?: number[];
  /** How many of each was handed and its graphic, beside `items`: no more than that is taken back. */
  amounts?: number[];
  graphics?: number[];
  /** What they wore where a thing handed to them was put on, by serial and layer: put back on as they go. */
  moved?: { serial: number; layer: number }[];
  /** Their own light as they came, where the field sets one: put back as they go. */
  light?: number;
  /** Whether the field showed them weather of its own: cleared as they go. */
  weather?: boolean;
  /** The body they came in, where the run gave them another (`become`): theirs again as they go. */
  body?: number;
}

/** One thing handed to everyone for the run. */
export interface KitItem {
  /** What it is made as: an item kind, or a graphic. */
  kind: string | number;
  /** Put on as it is handed over (on the layer the client says it is worn on), whatever was there going into the pack. */
  wear?: boolean;
  hue?: number;
  /** How many: one if not said. */
  amount?: number;
}

export interface KitSpec<R, H> {
  /** The game's own health, standing in for hit points while on the field. */
  health?: {
    /** The most health someone on a run has. */
    max(run: R, holder: H): number;
    /** Seconds after a hurt in which no more harm is taken: 0 if not said. */
    grace?: number;
    /** Harm taken off each hurt before it lands (armour, a ward): at least one still lands. */
    ward?(run: R, holder: H): number;
    /** Health gone (it is 0): the game's to say what comes of it (a second wind, the revive part's fall). */
    fell(run: R, holder: H, who: Being | undefined): void;
    /** Whether hurt may be taken now (not while fallen, nor while the field holds still): yes if not said, but not while down. */
    can?(run: R, holder: H): boolean;
    /** Whether they have fallen (the revive part's `down`): shown as one hit. Health at 0 if not said. */
    down?(run: R, holder: H): boolean;
    /** Seconds between showing health again over their hits: 0.25 if not said. False: the game calls `showAll` from its own round. */
    pace?: number | false;
  };
  /** As they come on: cured of poison, out of hiding, off their mount (or refused at the gate while they ride). */
  setAside?: {
    cure?: boolean;
    unhide?: boolean;
    mounted?: 'refuse' | 'dismount';
    /** What one riding is told at the gate (`refuse`): "Dismount first: no mount may pass the gate." if not said. */
    refused?: string;
  };
  /** Things handed to them for the run (made as the game's own, blessed), taken away as they go. */
  items?(run: R, holder: H): readonly KitItem[];
  /** Filled as they come on: their stamina, their mana. */
  fill?: { stamina?: boolean; mana?: boolean };
  /** The light the field is seen by (`setLight`'s level), set as they come on and theirs put back as they go. */
  light?(run: R, holder: H): number | undefined;
  /** The field's weather (the client's type, how thick, how warm), shown as they come on and cleared as they go. */
  weather?(
    run: R,
    holder: H,
  ): readonly [type: number, density: number, temperature: number] | undefined;
  /** Put back as they leave, as they came: stamina, mana (their hits always are). */
  restore?: { stamina?: boolean; mana?: boolean };
  /** Key what they came with is saved under on the character, for a restart mid-run. */
  saveKey: string;
  /**
   * One put back as they log in after a restart mid-run (their hits, stamina, mana and things
   * already put back, the save cleared): anything more the game does, such as sending them back
   * where they went in.
   */
  back?(who: Being, home: KitHome): void;
}

export interface Kit<R, H> {
  /** Why someone may not come through the gate as they are (riding, with `mounted: 'refuse'`): for the gate's `barred`. */
  barred(who: Being): string | undefined;
  /**
   * Someone comes onto a run's field: set aside, taken in (`g.join`, at the spot said), what they
   * came with saved, their things handed over and their health filled. Why not, if they may not
   * come (riding, or refused by the field).
   */
  join(run: R, holder: H, who: Being, at: Parameters<Instance['add']>[1]): string | undefined;
  /** Hurts someone on a run: so much less their ward, at least one. How much they took (0 in their grace, fallen, or when hurt may not be taken). */
  hurt(run: R, holder: H, amount: number, options?: { by?: Being; past?: boolean }): number;
  /** Mends someone, up to their most: how much they were mended. Nothing for one fallen. */
  heal(run: R, holder: H, amount: number): number;
  /** Sets someone's health outright, within 0 and their most (a second wind, rising again), and shows it. */
  set(run: R, holder: H, health: number): void;
  /** Someone's health now (0 if they have none). */
  health(holder: H): number;
  /** The most health someone has now. */
  max(run: R, holder: H): number;
  /** Shows someone's health in their hits: one while fallen. */
  show(run: R, holder: H): void;
  /** Shows everyone's on a run: for a game that does it from its own round (`pace: false`). */
  showAll(run: R): void;
  /** What someone came with, as saved on their character, while they are on a field. */
  home(who: Being | number): KitHome | undefined;
  /** Someone going: their hits (and stamina and mana, if asked) put back, their things taken away, the save cleared. */
  restore(who: Being | number): void;
  /**
   * Someone on a run takes another body (and hue, if said) for the rest of it: theirs kept to be
   * given back as they go, or after a restart as they log in. False if they are not on a run here.
   */
  become(run: R, holder: H, body: number, hue?: number): boolean;
  /** Someone given their own body back mid-run (`become` undone): false if they had none of the run's. */
  ownBody(holder: H): boolean;
  /** The body the run gave someone, if it gave one. */
  bodyOf(holder: H): number | undefined;
}

const REFUSED = 'Dismount first: no mount may pass the gate.';

/** Takes up a fresh kit for a game's runs. */
export function kit<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: KitSpec<R, H>,
): Kit<R, H> {
  const { engine, shard, every, onLogin, use } = g.tools;
  const health = spec.health;

  /** Each one's health and what they were handed, while on a run. */
  interface State {
    run: R;
    health: number;
    graceUntil: number;
    /** The hits last shown, so that they are sent only when they change. */
    shown: number;
    home: KitHome;
    restored: boolean;
  }
  const states = new WeakMap<H, State>();
  /** Those on a run (not put back yet), by serial. */
  const onField = new Map<number, H>();
  const ofRun = new WeakMap<R, Set<H>>();
  /** The bodies the run gave, by holder. */
  const bodies = new WeakMap<H, { body: number; hue?: number }>();

  const being = (serial: number): Being | undefined => {
    const one = shard.being(serial);
    return one && !one.gone ? one : undefined;
  };
  const mounts = (): Mounts | undefined => use<Mounts>('mounts');
  const riding = (who: Being): boolean => mounts()?.isMounted(who) === true || who.flying === true;

  const barred = (who: Being): string | undefined =>
    spec.setAside?.mounted === 'refuse' && riding(who)
      ? (spec.setAside.refused ?? REFUSED)
      : undefined;

  const maxOf = (run: R, holder: H): number => (health ? health.max(run, holder) : 0);
  const downOf = (run: R, holder: H, state: State): boolean =>
    health?.down ? health.down(run, holder) : state.health <= 0;

  function show(run: R, holder: H): void {
    const state = states.get(holder);
    if (!health || !state || state.restored) return;
    const one = being(holder.serial);
    if (!one) return;
    const most = maxOf(run, holder);
    const hits = downOf(run, holder, state)
      ? 1
      : Math.max(1, Math.round((state.health / Math.max(1, most)) * Math.max(1, one.hitsMax)));
    if (hits === state.shown && one.hits === hits) return;
    state.shown = hits;
    one.setHits(hits);
  }

  const showAll = (run: R): void => {
    for (const holder of g.present(run)) if (!holder.offline) show(run, holder);
  };

  /** Hands someone their things: made in their pack (else at their feet), blessed, the game's own, put on if asked. */
  function handOver(run: R, holder: H, who: Being, home: KitHome): void {
    const items = spec.items?.(run, holder) ?? [];
    for (const item of items) {
      const amount = Math.max(1, item.amount ?? 1);
      const made: Thing | undefined =
        who.give(item.kind, amount) ??
        shard.create(item.kind, { map: who.map, x: who.x, y: who.y, z: who.z }, amount);
      if (!made) continue;
      made.set('blessed', true);
      made.set('gameKit', g.spec.system);
      if (item.hue !== undefined) made.setHue(item.hue);
      // The field's own as well: should anything be missed as they go, it goes as the field ends.
      run.instance.keep(made);
      (home.items ??= []).push(made.serial);
      (home.amounts ??= []).push(made.amount);
      (home.graphics ??= []).push(made.graphic);
      const layer = made.wornOn;
      if (!item.wear || layer === undefined) continue;
      const there = who.worn().find((one) => one.layer === layer);
      if (there) {
        who.stow(there.thing);
        (home.moved ??= []).push({ serial: there.thing.serial, layer });
      }
      if (!who.putOn(made, layer) && there) {
        // It would not go on: what was there goes back.
        who.putOn(there.thing, layer);
        home.moved!.pop();
      }
    }
  }

  function join(
    run: R,
    holder: H,
    who: Being,
    at: Parameters<Instance['add']>[1],
  ): string | undefined {
    const aside = spec.setAside ?? {};
    if (aside.mounted === 'refuse' && riding(who)) return aside.refused ?? REFUSED;
    if (aside.mounted === 'dismount' && riding(who)) {
      if (who.flying) who.setFlying(false);
      else mounts()?.dismount(who);
    }
    if (aside.cure && who.poisoned) who.cure();
    if (aside.unhide && who.hidden) who.unhide();
    // Where they were, and as they were, before they were taken in.
    const home: KitHome = { map: who.map, x: who.x, y: who.y, z: who.z, hits: who.hits };
    if (spec.restore?.stamina) home.stam = who.stam;
    if (spec.restore?.mana) home.mana = who.mana;
    const refused = g.join(run, who, at, holder);
    if (refused) return refused;
    const state: State = { run, health: 0, graceUntil: 0, shown: 0, home, restored: false };
    states.set(holder, state);
    onField.set(holder.serial, holder);
    let mine = ofRun.get(run);
    if (!mine) ofRun.set(run, (mine = new Set()));
    mine.add(holder);
    handOver(run, holder, who, home);
    const light = spec.light?.(run, holder);
    if (light !== undefined) {
      home.light = who.lightLevel;
      who.setLight(light);
    }
    const weather = spec.weather?.(run, holder);
    if (weather) {
      home.weather = true;
      who.showWeather(weather[0], weather[1], weather[2]);
    }
    who.save(spec.saveKey, home);
    if (spec.fill?.stamina) who.setStam(who.stamMax);
    if (spec.fill?.mana) who.setMana(who.manaMax);
    if (health) {
      state.health = maxOf(run, holder);
      show(run, holder);
    }
    return undefined;
  }

  function hurt(
    run: R,
    holder: H,
    amount: number,
    options: { by?: Being; past?: boolean } = {},
  ): number {
    if (amount <= 0 || holder.left) return 0;
    if (!health) {
      const one = being(holder.serial);
      if (!one) return 0;
      one.damage(Math.round(amount), options.by);
      return Math.round(amount);
    }
    const state = states.get(holder);
    if (!state || state.restored || downOf(run, holder, state)) return 0;
    if (health.can && !health.can(run, holder)) return 0;
    // A moment's grace after each touch: however many crowd round, only so many land a second.
    const now = engine.now();
    if (now < state.graceUntil && !options.past) return 0;
    state.graceUntil = now + (health.grace ?? 0);
    const harm = Math.max(1, Math.round(amount) - (health.ward?.(run, holder) ?? 0));
    state.health -= harm;
    if (state.health <= 0) {
      state.health = 0;
      health.fell(run, holder, being(holder.serial));
    }
    show(run, holder);
    return harm;
  }

  function heal(run: R, holder: H, amount: number): number {
    if (amount <= 0 || holder.left) return 0;
    if (!health) {
      const one = being(holder.serial);
      if (!one) return 0;
      const before = one.hits;
      one.heal(Math.round(amount));
      return one.hits - before;
    }
    const state = states.get(holder);
    if (!state || state.restored || downOf(run, holder, state)) return 0;
    const before = state.health;
    state.health = Math.min(maxOf(run, holder), state.health + amount);
    show(run, holder);
    return state.health - before;
  }

  function set(run: R, holder: H, value: number): void {
    const state = states.get(holder);
    if (!health || !state || state.restored) return;
    state.health = Math.max(0, Math.min(maxOf(run, holder), value));
    show(run, holder);
  }

  /** Everything someone carries and wears, in their pack's bags too. */
  function belongings(who: Being): Thing[] {
    const out: Thing[] = [];
    const walk = (things: readonly Thing[]): void => {
      for (const thing of things) {
        out.push(thing);
        walk(thing.contents());
      }
    };
    walk(who.worn().map((one) => one.thing));
    return out;
  }

  /**
   * Puts back what was handed to someone, and puts on again what it took off them. Only as many as
   * were handed are taken: a pile of the kit's they put their own onto is left with their own, no
   * longer the kit's, and a pile split off the kit's (which keeps its mark) is taken too.
   */
  function takeBack(who: Being | undefined, home: KitHome): void {
    const owed = new Map<number, number>();
    const pieces = new Map<number, Thing>();
    (home.items ?? []).forEach((serial, i) => {
      const thing = shard.thing(serial);
      if (thing?.exists) pieces.set(serial, thing);
      // Saved before amounts were kept: all of it is taken, as it was then.
      const handed = home.amounts?.[i] ?? Infinity;
      const graphic = home.graphics?.[i] ?? thing?.graphic;
      if (graphic !== undefined) owed.set(graphic, (owed.get(graphic) ?? 0) + handed);
    });
    if (who)
      for (const thing of belongings(who))
        if (thing.data.gameKit === g.spec.system && !pieces.has(thing.serial))
          pieces.set(thing.serial, thing);
    for (const thing of pieces.values()) {
      if (!thing.exists) continue;
      const left = owed.get(thing.graphic) ?? 0;
      if (thing.amount <= left) {
        owed.set(thing.graphic, left - thing.amount);
        thing.remove();
      } else {
        // More than was handed: theirs put onto it. The rest stays, theirs, no longer the kit's.
        owed.set(thing.graphic, 0);
        if (left > 0) thing.setAmount(thing.amount - left);
        thing.set('blessed', undefined);
        thing.set('gameKit', undefined);
      }
    }
    if (!who) return;
    for (const { serial, layer } of home.moved ?? []) {
      const thing = shard.thing(serial);
      if (!thing?.exists || thing.holder?.serial !== who.serial) continue;
      if (who.worn().some((one) => one.layer === layer)) continue;
      who.putOn(thing, layer);
    }
  }

  /** Someone's own body, light and weather again, where the run changed them. */
  function looksBack(who: Being, home: KitHome): void {
    if (home.body !== undefined) {
      who.setBody();
      who.setHue();
      who.redraw();
    }
    if (home.light !== undefined) who.setLight(home.light);
    if (home.weather) who.showWeather(0xfe, 0, 20);
  }

  /** Someone's hits, stamina and mana put back as they came, and the save cleared. */
  function putBack(who: Being, home: KitHome): void {
    takeBack(who, home);
    looksBack(who, home);
    who.setHits(Math.min(who.hitsMax, Math.max(1, home.hits)));
    if (spec.restore?.stamina && home.stam !== undefined)
      who.setStam(Math.min(who.stamMax, Math.max(0, home.stam)));
    if (spec.restore?.mana && home.mana !== undefined)
      who.setMana(Math.min(who.manaMax, Math.max(0, home.mana)));
    who.save(spec.saveKey, undefined);
  }

  function restore(whoOrSerial: Being | number): void {
    const serial = typeof whoOrSerial === 'number' ? whoOrSerial : whoOrSerial.serial;
    const holder = onField.get(serial);
    const state = holder && states.get(holder);
    if (!holder || !state || state.restored) return;
    state.restored = true;
    onField.delete(serial);
    const who = being(serial);
    if (who) putBack(who, state.home);
    else {
      // Not in the world: their things go now; the rest is put back as they come back (the save is kept).
      takeBack(undefined, state.home);
    }
  }

  function become(run: R, holder: H, body: number, hue?: number): boolean {
    const state = states.get(holder);
    const who = being(holder.serial);
    if (!state || state.restored || state.run !== run || !who) return false;
    if (state.home.body === undefined) {
      state.home.body = who.body;
      who.save(spec.saveKey, state.home);
    }
    bodies.set(holder, hue === undefined ? { body } : { body, hue });
    who.setBody(body);
    if (hue !== undefined) who.setHue(hue);
    who.redraw();
    return true;
  }
  function ownBody(holder: H): boolean {
    const state = states.get(holder);
    if (!state || state.home.body === undefined || !bodies.has(holder)) return false;
    bodies.delete(holder);
    const who = being(holder.serial);
    if (who) {
      who.setBody();
      who.setHue();
      who.redraw();
    }
    return true;
  }

  const homeOf = (who: Being | number): KitHome | undefined => {
    const serial = typeof who === 'number' ? who : who.serial;
    const holder = onField.get(serial);
    return holder ? states.get(holder)?.home : undefined;
  };

  // One who was on a field as the shard stopped (or the scripts were read again) comes back as they were.
  onLogin((player) => {
    // Back in time to a run still under way: the run's body, light and weather again (none of them is saved).
    const on = onField.get(player.serial);
    const state = on && states.get(on);
    if (on && state && !state.restored && g.inRun(player)) {
      const looks = bodies.get(on);
      if (looks) {
        player.setBody(looks.body);
        if (looks.hue !== undefined) player.setHue(looks.hue);
        player.redraw();
      }
      const light = spec.light?.(state.run, on);
      if (light !== undefined) player.setLight(light);
      const weather = spec.weather?.(state.run, on);
      if (weather) player.showWeather(weather[0], weather[1], weather[2]);
      return;
    }
    const home = player.saved[spec.saveKey] as KitHome | undefined;
    if (!home || g.inRun(player) || g.watchingOf(player) !== undefined) return;
    putBack(player, home);
    spec.back?.(player, home);
  });

  if (health && health.pace !== false)
    every(health.pace ?? 0.25, () => {
      for (const run of [...g.runs.values()]) {
        if (run.ending || !ofRun.get(run)?.size) continue;
        engine.attempt(`${g.spec.system} kit, field ${run.field.number}`, () => showAll(run));
      }
    });

  const standing = (run: R): H[] =>
    g.present(run).filter((h) => {
      const state = states.get(h);
      return state !== undefined && !state.restored;
    });

  g.part({
    name: 'kit',
    line: (run) => {
      const on = standing(run);
      if (on.length === 0) return null;
      if (!health) return `${on.length} on the field`;
      let have = 0;
      let most = 0;
      for (const h of on) {
        have += states.get(h)!.health;
        most += maxOf(run, h);
      }
      return `${on.length} on the field, health ${most > 0 ? Math.round((have / most) * 100) : 0}%`;
    },
    view: (run) => {
      const on = standing(run);
      return {
        on: on.length,
        ...(health
          ? {
              health: on.map((h) => ({
                serial: h.serial,
                health: Math.round(states.get(h)!.health),
                max: Math.round(maxOf(run, h)),
              })),
            }
          : {}),
        ...(spec.items
          ? {
              items: on.map((h) => ({
                serial: h.serial,
                items: (states.get(h)!.home.items ?? []).filter((s) => shard.thing(s)?.exists)
                  .length,
              })),
            }
          : {}),
      };
    },
    left: (_run, holder) => restore(holder.serial),
    ended: (run) => {
      for (const holder of ofRun.get(run) ?? []) restore(holder.serial);
      ofRun.delete(run);
    },
  });

  return {
    barred,
    join,
    hurt,
    heal,
    set,
    health: (holder) => states.get(holder)?.health ?? 0,
    max: maxOf,
    show,
    showAll,
    home: homeOf,
    restore,
    become,
    ownBody,
    bodyOf: (holder) => bodies.get(holder)?.body,
  };
}
